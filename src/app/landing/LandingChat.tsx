"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { ArrowRight, RotateCcw, Send, Square, X } from "lucide-react";
import LandingText from "./LandingText";
import {
  buildHermesWhatsAppUrl,
  buildHermesWhatsAppUrlWithMessage,
  HERMES_WHATSAPP_LINK_PROPS,
} from "@/components/HermesWhatsAppButton/config.mjs";
import landingStyles from "./LandingPage.module.css";
import styles from "./LandingChat.module.css";

type ChatRole = "user" | "assistant";
type ChatMessage = { id: string; role: ChatRole; content: string; error?: boolean };
type ApiMessage = { role: ChatRole; content: string };

const WELCOME =
  "Hola. Soy el asistente de Undercode. Cuéntame en una frase qué quieres resolver y te ayudo a ordenar tu idea.";
const QUICK_PROMPTS = [
  "Quiero una página web",
  "Necesito software a medida",
  "Quiero lanzar una app",
  "Quiero más clientes con SEO/SEM",
] as const;
const MAX_INPUT = 1_200;
const THINKING_MIN_MS = 650;
const THINKING_JITTER_MS = 250;
const REVEAL_TICK_MS = 40;
const REVEAL_MIN_MS = 850;
const REVEAL_MAX_MS = 3_200;
const REVEAL_MS_PER_CHAR = 14;
const ERROR_FALLBACK =
  "No pude completar la respuesta. Inténtalo de nuevo en un momento o escríbenos por WhatsApp para que el equipo lo revise.";
const ERROR_BY_CODE: Record<string, string> = {
  not_configured:
    "El asistente todavía no está conectado. Puedes enviar tu idea por WhatsApp y la revisamos.",
  rate_limited:
    "Enviamos varios mensajes en muy poco tiempo. Espera unos segundos y vuelve a intentarlo, o envía tu idea por WhatsApp.",
  upstream_busy:
    "El asistente está saturado en este momento. Espera unos segundos y vuelve a intentarlo; tu conversación sigue aquí. También puedes enviar tu idea por WhatsApp para que la revise el equipo.",
  upstream_error: ERROR_FALLBACK,
  invalid_request: "No pude entender ese mensaje. Prueba a escribirlo de otra forma.",
};
// Assistant replies that hand off to a human must render the WhatsApp action.
const CONTACT_REDIRECT_PATTERN =
  /\bwhatsapp\b|wa\.me\/|\/contacto\b|\bp[aá]gina de contacto\b|\bformulario de contacto\b|\bescr[ií]benos\b|\bcont[aá]ctanos\b|\bhabla(?:r)? con (?:el equipo|una persona|nosotros)\b/i;

function buildWhatsAppContext(messages: ChatMessage[], upToIndex?: number) {
  const scoped = typeof upToIndex === "number" ? messages.slice(0, upToIndex) : messages;
  const userMessages = scoped
    .filter((message) => message.role === "user" && message.content.trim())
    .map((message) => message.content.trim().replace(/\s+/g, " "));
  const intro = "Hola, vengo del asistente de Undercode. Quiero conversar sobre este caso:";
  if (userMessages.length === 0) return intro;
  const recent = userMessages.slice(-4).map((text) => (text.length > 320 ? `${text.slice(0, 317)}...` : text));
  const body = recent.length === 1 ? recent[0] : recent.map((text) => `- ${text}`).join("\n");
  return `${intro}\n${body}`.slice(0, 1_200);
}

function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function waitFor(ms: number, signal: AbortSignal) {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

export default function LandingChat() {
  const [active, setActive] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [heroInput, setHeroInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("");
  const heroInputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const nearBottomRef = useRef(true);

  const collapseChat = useCallback(() => {
    abortRef.current?.abort();
    setActive(false);
    requestAnimationFrame(() => {
      heroInputRef.current?.focus({ preventScroll: true });
      // Let the hero scroll controller restore the actions state now that the chat closed.
      window.dispatchEvent(new Event("scroll"));
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        collapseChat();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      cancelAnimationFrame(frame);
    };
  }, [active, collapseChat]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  }, [input, active]);

  useEffect(() => {
    if (!active) return;
    const el = messagesRef.current;
    if (el && nearBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, active, loading]);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
      abortRef.current?.abort();
    },
    [],
  );

  const onMessagesScroll = () => {
    const el = messagesRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
  };

  const stopResponse = () => {
    abortRef.current?.abort();
  };

  const resetChat = () => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setInput("");
    setLoading(false);
    setStreamingId(null);
    setStatusText("");
    nearBottomRef.current = true;
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const sendMessage = useCallback(
    async (override?: string, options?: { baseMessages?: ChatMessage[]; skipUserAppend?: boolean }) => {
      const text = (override ?? input).trim();
      if (!text || loading) return;
      const baseMessages = options?.baseMessages ?? messages;
      const skipUserAppend = options?.skipUserAppend === true;
      const userMessage: ChatMessage = { id: makeId(), role: "user", content: text };
      const assistantId = makeId();
      const assistantMessage: ChatMessage = { id: assistantId, role: "assistant", content: "" };
      const history: ApiMessage[] = [
        ...baseMessages
          .filter((message) => message.content.trim() && !message.error)
          .slice(-8)
          .map(({ role, content }) => ({ role, content })),
        ...(skipUserAppend ? [] : [{ role: "user" as const, content: text }]),
      ];
      const requestId = ++requestIdRef.current;
      const controller = new AbortController();
      abortRef.current = controller;
      const reduceMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      setInput("");
      setMessages((previous) =>
        skipUserAppend ? [...previous, assistantMessage] : [...previous, userMessage, assistantMessage],
      );
      setLoading(true);
      setStreamingId(assistantId);
      setStatusText("El asistente está pensando.");
      nearBottomRef.current = true;

      const setAssistant = (patch: Partial<ChatMessage>) => {
        if (requestIdRef.current !== requestId) return;
        setMessages((previous) =>
          previous.map((message) => (message.id === assistantId ? { ...message, ...patch } : message)),
        );
      };

      let rawText = "";
      let streamEnded = false;
      let readError: unknown = null;

      // Read the real stream in the background; the UI reveals the text at a natural pace.
      const readStream = async () => {
        try {
          const response = await fetch("/api/landing/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: history }),
            signal: controller.signal,
          });
          if (!response.ok) {
            const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
            const code = typeof data?.error === "string" ? data.error : `http_${response.status}`;
            throw new Error(code);
          }
          if (!response.body) throw new Error("upstream_error");
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          const append = (chunk: string) => {
            if (!chunk) return;
            rawText += rawText ? chunk : chunk.replace(/^\s+/, "");
            if (reduceMotion) setAssistant({ content: rawText });
          };
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            append(decoder.decode(value, { stream: true }));
          }
          append(decoder.decode());
        } catch (error) {
          readError = error;
        } finally {
          streamEnded = true;
        }
      };

      const reading = readStream();

      try {
        if (!reduceMotion) {
          const thinkingUntil =
            Date.now() + THINKING_MIN_MS + Math.round(Math.random() * THINKING_JITTER_MS);
          let revealed = 0;
          let revealStartedAt = 0;
          let lastTickAt = 0;
          let credit = 0;
          let pauseUntil = 0;
          let announcedReply = false;

          while (!controller.signal.aborted) {
            if (streamEnded && readError) break;
            const now = Date.now();
            if (now < thinkingUntil) {
              await waitFor(Math.min(REVEAL_TICK_MS, thinkingUntil - now), controller.signal);
              continue;
            }
            if (revealStartedAt === 0) {
              revealStartedAt = now;
              lastTickAt = now;
            }
            const dt = Math.min(140, Math.max(1, now - lastTickAt));
            lastTickAt = now;
            const total = rawText.length;
            const pending = total - revealed;
            if (pending <= 0) {
              if (streamEnded) break;
              await waitFor(REVEAL_TICK_MS, controller.signal);
              continue;
            }
            if (now < pauseUntil) {
              await waitFor(Math.min(REVEAL_TICK_MS, pauseUntil - now), controller.signal);
              continue;
            }

            const elapsed = now - revealStartedAt;
            credit += dt / REVEAL_MS_PER_CHAR;
            let step = Math.floor(credit);
            let target = 0;
            if (streamEnded) {
              target = Math.min(REVEAL_MAX_MS, Math.max(REVEAL_MIN_MS, total * REVEAL_MS_PER_CHAR));
              const remainingMs = Math.max(dt, target - elapsed);
              step = Math.max(step, Math.ceil((pending * dt) / remainingMs));
              if (elapsed < REVEAL_MIN_MS) {
                const minRemaining = Math.max(dt, REVEAL_MIN_MS - elapsed);
                step = Math.min(step, Math.max(1, Math.floor((pending * dt) / minRemaining)));
              }
            } else if (pending > 40) {
              step = Math.max(step, Math.ceil(pending / 12));
            }
            if (step <= 0) {
              await waitFor(REVEAL_TICK_MS, controller.signal);
              continue;
            }
            step = Math.min(step, pending);
            credit = Math.max(0, credit - step);
            revealed += step;
            const slice = rawText.slice(0, revealed);
            setAssistant({ content: slice });
            if (!announcedReply) {
              announcedReply = true;
              setStatusText("El asistente está respondiendo.");
            }
            const lastChar = slice[slice.length - 1];
            let pause = 0;
            if (lastChar === "." || lastChar === "!" || lastChar === "?" || lastChar === "…") pause = 160;
            else if (lastChar === "," || lastChar === ";" || lastChar === ":") pause = 80;
            else if (lastChar === "\n") pause = 100;
            if (pause > 0 && !(streamEnded && target > 0 && elapsed >= target)) {
              pauseUntil = now + pause;
            }
            await waitFor(REVEAL_TICK_MS, controller.signal);
          }
        }

        await reading;
        if (requestIdRef.current !== requestId) return;

        const aborted = (readError as { name?: string } | null)?.name === "AbortError";
        if (aborted) {
          setMessages((previous) => {
            const target = previous.find((message) => message.id === assistantId);
            return target && !target.content.trim()
              ? previous.filter((message) => message.id !== assistantId)
              : previous;
          });
          setStatusText("Respuesta detenida.");
        } else if (readError) {
          const code = readError instanceof Error ? readError.message : "";
          const friendly = ERROR_BY_CODE[code] ?? ERROR_FALLBACK;
          setAssistant({ content: friendly, error: true });
          setStatusText(friendly);
        } else if (!rawText.trim()) {
          setAssistant({ content: ERROR_FALLBACK, error: true });
          setStatusText("No se pudo obtener la respuesta.");
        } else {
          setAssistant({ content: rawText });
          setStatusText("Respuesta lista.");
        }
      } catch (error) {
        if (requestIdRef.current !== requestId) return;
        const code = error instanceof Error ? error.message : "";
        const friendly = ERROR_BY_CODE[code] ?? ERROR_FALLBACK;
        setAssistant({ content: friendly, error: true });
        setStatusText(friendly);
      } finally {
        if (requestIdRef.current === requestId) {
          setLoading(false);
          setStreamingId(null);
          abortRef.current = null;
        }
      }
    },
    [input, loading, messages],
  );

  const retryLast = () => {
    if (loading) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant" || !last.error) return;
    let userIndex = messages.length - 2;
    while (userIndex >= 0 && messages[userIndex].role !== "user") userIndex -= 1;
    if (userIndex < 0) return;
    const text = messages[userIndex].content.trim();
    if (!text) return;
    const baseMessages = messages.slice(0, userIndex + 1).filter((message) => !message.error);
    setMessages(baseMessages);
    void sendMessage(text, { baseMessages, skipUserAppend: true });
  };

  const onComposerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const startChat = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = heroInput.trim();
    setHeroInput("");
    setActive(true);
    if (text) void sendMessage(text);
  };

  const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
  const hasConversation = messages.some((message) => message.role === "user" && message.content.trim());
  const footnoteWhatsAppUrl = hasConversation
    ? buildHermesWhatsAppUrlWithMessage(buildWhatsAppContext(messages))
    : buildHermesWhatsAppUrl();

  return (
    <div
      className={`${landingStyles.heroCapture} ${active ? landingStyles.heroCaptureActive : ""}`}
      data-reveal-item
      data-chat-active={active ? "" : undefined}
    >
      {!active ? (
        <form className={landingStyles.heroCaptureForm} onSubmit={startChat}>
          <span>
            <LandingText text="¿Tienes una idea en mente?" mode="words" duration={1} />
          </span>
          <input
            ref={heroInputRef}
            type="text"
            className={landingStyles.heroInput}
            value={heroInput}
            onChange={(event) => setHeroInput(event.target.value)}
            maxLength={MAX_INPUT}
            placeholder="Escríbela aquí…"
            aria-label="Escribe tu idea para el asistente de Undercode"
            autoComplete="off"
          />
          <button
            type="submit"
            className={`${landingStyles.action} ${landingStyles.heroChatTrigger}`}
            aria-controls="landing-chat-inline"
            aria-expanded={false}
          >
            <LandingText text="Cuéntanos tu idea" mode="words" duration={1} />
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <div id="landing-chat-inline" className={styles.chat} role="region" aria-label="Asistente de Undercode">
          <div className={styles.header}>
            <div className={styles.identity}>
              <span className={styles.avatarWrap} aria-hidden="true">
                <span className={styles.avatar} />
              </span>
              <div>
                <strong id="landing-chat-title">Asistente Undercode</strong>
                <span className={styles.status}>
                  <i className={styles.liveDot} aria-hidden="true" />
                  Asistente IA
                </span>
              </div>
            </div>
            <div className={styles.headerActions}>
              {messages.length > 0 ? (
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={resetChat}
                  aria-label="Nuevo chat"
                  title="Nuevo chat"
                  disabled={loading}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                className={styles.iconButton}
                onClick={collapseChat}
                aria-label="Cerrar chat"
                title="Cerrar chat"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className={styles.fold}>
            <div className={styles.drop}>
              <div
                ref={messagesRef}
                className={styles.messages}
                onScroll={onMessagesScroll}
                aria-busy={loading}
                aria-label="Conversación con el asistente"
              >
                <div className={`${styles.message} ${styles.assistant}`}>
                  <span className={styles.messageAvatar} aria-hidden="true" />
                  <div className={styles.bubble}>
                    <p>{WELCOME}</p>
                  </div>
                </div>
                {messages.length === 0 ? (
                  <div className={styles.suggestions} aria-label="Sugerencias">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          void sendMessage(prompt);
                        }}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                ) : null}
                {messages.map((message, index) => {
                  const isStreamingMessage = loading && message.id === streamingId;
                  const showWhatsApp =
                    message.role === "assistant" &&
                    !isStreamingMessage &&
                    CONTACT_REDIRECT_PATTERN.test(message.content);
                  const whatsAppUrl = showWhatsApp
                    ? buildHermesWhatsAppUrlWithMessage(buildWhatsAppContext(messages, index))
                    : null;
                  return (
                    <div
                      key={message.id}
                      className={`${styles.message} ${
                        message.role === "user" ? styles.user : styles.assistant
                      } ${message.error ? styles.error : ""}`}
                    >
                      {message.role === "assistant" ? (
                        <span className={styles.messageAvatar} aria-hidden="true" />
                      ) : null}
                      <div className={styles.bubble}>
                        {message.content ? (
                          <p>
                            {message.content}
                            {isStreamingMessage ? (
                              <span className={styles.cursor} aria-hidden="true" />
                            ) : null}
                          </p>
                        ) : isStreamingMessage ? (
                          <span className={styles.thinking} aria-hidden="true">
                            <span className={styles.thinkingLabel}>Pensando</span>
                            <span className={styles.thinkingDots}>
                              <i />
                              <i />
                              <i />
                            </span>
                          </span>
                        ) : null}
                        {message.error && !loading && message.id === lastMessageId ? (
                          <button type="button" className={styles.retryButton} onClick={retryLast}>
                            <RotateCcw size={13} aria-hidden="true" />
                            Reintentar
                          </button>
                        ) : null}
                        {whatsAppUrl ? (
                          <a
                            className={styles.whatsappCta}
                            href={whatsAppUrl}
                            {...HERMES_WHATSAPP_LINK_PROPS}
                            title="Abre WhatsApp con el contexto de esta consulta"
                            aria-label="Escribir por WhatsApp con el contexto de esta conversación"
                          >
                            <FaWhatsapp size={16} aria-hidden="true" />
                            Escribir por WhatsApp
                            <ArrowRight size={14} aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className={styles.srOnly} role="status" aria-live="polite">
                {statusText}
              </p>
              <div className={styles.composerWrap}>
                <form
                  className={styles.composer}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendMessage();
                  }}
                >
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={onComposerKeyDown}
                    maxLength={MAX_INPUT}
                    placeholder="Escribe tu idea…"
                    aria-label="Escribe tu mensaje para el asistente"
                    autoComplete="off"
                  />
                  {loading ? (
                    <button
                      type="button"
                      className={styles.sendButton}
                      onClick={stopResponse}
                      aria-label="Detener respuesta"
                      title="Detener respuesta"
                    >
                      <Square size={14} fill="currentColor" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className={styles.sendButton}
                      disabled={!input.trim()}
                      aria-label="Enviar mensaje"
                      title="Enviar mensaje"
                    >
                      <Send size={16} aria-hidden="true" />
                    </button>
                  )}
                </form>
                <div className={styles.footnote}>
                  <span>La IA puede equivocarse.</span>
                  <a href={footnoteWhatsAppUrl} {...HERMES_WHATSAPP_LINK_PROPS}>
                    <FaWhatsapp size={13} aria-hidden="true" />
                    Hablar por WhatsApp
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
