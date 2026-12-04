"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  Clock3,
  Inbox,
  LockKeyhole,
  MessageCircle,
  MoreHorizontal,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  UserRound,
  UserRoundCheck,
  X,
} from "lucide-react";
import {
  HERMES_CONVERSATION_READ_EVENT,
  HERMES_CUSTOMER_MESSAGE_EVENT,
  HERMES_PAYMENT_REVIEW_EVENT,
  hermesApi,
} from "@/lib/hermes/api";
import { useCrmSession } from '../_components/CrmSession';
import OriginBadge from '../_components/OriginBadge';
import AttributionDetails from '../_components/AttributionDetails';
import { ORIGIN_OPTIONS } from '@/lib/hermes/meta-attribution.mjs';
import { inboxMediaKind } from '@/lib/hermes/inbox-media.mjs';
import { createPaymentMutationLocks } from '@/lib/hermes/payment-mutation-lock.mjs';
import { presentHermesIncident } from "@/lib/hermes/incidents.mjs";
import { startHumanTakeover } from "@/lib/hermes/human-takeover.mjs";
import { activateInboxContextModal } from "@/lib/hermes/inbox-context-modal.mjs";
import {
  conversationActivityAt,
  createInboxRequestGuard,
  inboxPageWithinTotal,
  sortInboxConversations,
} from "@/lib/hermes/inbox-order.mjs";
import {
  activeHandoff,
  CONVERSATION_STATUS,
  HANDOFF_REASON,
  HANDOFF_STATUS,
  SENDER_META,
  STAGE_META,
} from "../_components/constants";
import {
  apiErrorMessage,
  contactName,
  contactPhone,
  formatDate,
  initials,
  lastMessage,
  relativeDate,
} from "../_components/format";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SearchField,
  StageBadge,
  Toast,
} from "../_components/Ui";

const RESOLUTION_OPTIONS = [
  {
    value: "RETURN_TO_HERMES",
    label: "Devolver a Hermes",
    description: "Resuelve el handoff y reactiva la atención automática.",
    icon: RotateCcw,
  },
  {
    value: "CLOSE_CONVERSATION",
    label: "Cerrar conversación",
    description: "Resuelve el handoff y da por terminada la conversación.",
    icon: Check,
  },
  {
    value: "KEEP_HUMAN",
    label: "Mantener control humano",
    description: "Registra el avance y conserva la conversación en atención humana.",
    icon: UserRoundCheck,
  },
];

const FEEDBACK_REASONS = {
  REPETITION: "Repetición",
  WRONG_FACT: "Dato incorrecto",
  MISSED_INTENT: "No entendió la intención",
  NO_NEXT_STEP: "Faltó un siguiente paso",
  TONE: "Tono inadecuado",
  OTHER: "Otro motivo",
};

function InboxMedia({ conversationId, message }) {
  const kind = inboxMediaKind(message);
  const [url, setUrl] = useState('');
  const [mime, setMime] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const open = async () => {
    setLoading(true);
    setError('');
    try {
      const blob = await hermesApi.inboxMedia(conversationId, message.id);
      setMime(blob.type);
      setUrl(URL.createObjectURL(blob));
    } catch (requestError) {
      setError(kind === 'audio'
        ? 'No se pudo cargar el audio. La transcripción sigue visible.'
        : apiErrorMessage(requestError, 'Adjunto no disponible.'));
    } finally {
      setLoading(false);
    }
  };
  return <div className="crm-inbox-media">
    {!url && <button type="button" className="crm-button is-secondary" onClick={open} disabled={loading}>
      {loading ? 'Abriendo…' : kind === 'audio' ? 'Escuchar audio' : `Ver ${kind === 'image' ? 'imagen' : 'PDF'} en Inbox`}
    </button>}
    {url && mime.startsWith('image/') &&
      // Blob URL is fetched with the CRM JWT and must not pass through Next Image optimization.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="Comprobante enviado por el cliente" style={{ maxWidth: '100%', maxHeight: 420 }} />}
    {url && mime === 'application/pdf' && <iframe src={`${url}#toolbar=0`} title="Comprobante PDF" style={{ width: '100%', height: 420, border: 0 }} />}
    {url && kind === 'audio' && mime.startsWith('audio/') && <>
      <audio controls preload="none" src={url}>Tu navegador no puede reproducir este audio.</audio>
      <a href={url} download={`audio-${message.id}`}>Descargar audio</a>
    </>}
    {error && <span role="alert">{error}</span>}
  </div>;
}

export default function InboxPage() {
  const { user } = useCrmSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversationId") || "";
  const initialPriority = searchParams.get("priorityOnly") === "true";
  const [conversations, setConversations] = useState([]);
  const [listMeta, setListMeta] = useState({ total: 0, totalPages: 1 });
  const [selectedId, updateSelectedId] = useState(initialConversationId);
  const [conversation, setConversation] = useState(null);
  const [transfer, setTransfer] = useState(null);
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [selectedProofId, setSelectedProofId] = useState('');
  const [, setPaymentLockVersion] = useState(0);
  const [messages, setMessages] = useState([]);
  const [feedbackResult, setFeedbackResult] = useState(null);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackOpenId, setFeedbackOpenId] = useState("");
  const [feedbackReason, setFeedbackReason] = useState("REPETITION");
  const [feedbackSuggestedReply, setFeedbackSuggestedReply] = useState("");
  const [feedbackSavingId, setFeedbackSavingId] = useState("");
  const [feedbackRequests, setFeedbackRequests] = useState({});
  const [messagePage, setMessagePage] = useState(1);
  const [messagePages, setMessagePages] = useState(1);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [statusFilter, setStatusFilter] = useState("");
  const [originFilter, setOriginFilter] = useState("");
  const [conversationPage, setConversationPage] = useState(1);
  const [priorityOnly, setPriorityOnly] = useState(initialPriority);
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [reply, setReply] = useState("");
  const [resolutionOpen, setResolutionOpen] = useState(false);
  const [takeoverOpen, setTakeoverOpen] = useState(false);
  const [takeoverReason, setTakeoverReason] = useState("CUSTOM");
  const [takeoverDetail, setTakeoverDetail] = useState("");
  const [resolutionAction, setResolutionAction] = useState("RETURN_TO_HERMES");
  const [resolutionText, setResolutionText] = useState("");
  const [toast, setToast] = useState(null);
  const [contextOpenFor, setContextOpenFor] = useState("");
  const [compactContext, setCompactContext] = useState(false);
  const contextPanelRef = useRef(null);
  const contextToggleRef = useRef(null);
  const inboxListRef = useRef(null);
  const chatPanelRef = useRef(null);
  const focusRequestRef = useRef(0);
  const selectedIdRef = useRef(selectedId);
  const selectionGenerationRef = useRef(0);
  const scheduleContextFocus = useCallback((destination) => {
    if (typeof document === "undefined" || !document.hasFocus()) return;
    const active = document.activeElement;
    const target = destination();
    const generation = selectionGenerationRef.current;
    const request = ++focusRequestRef.current;
    requestAnimationFrame(() => {
      if (!document.hasFocus() || focusRequestRef.current !== request || selectionGenerationRef.current !== generation) return;
      if (document.activeElement !== active && document.activeElement !== document.body) return;
      if (target && destination() === target && target.isConnected) target.focus({ preventScroll: true });
    });
  }, []);
  const contextVisible = Boolean(conversation && contextOpenFor && contextOpenFor === selectedId);
  const closeContext = useCallback((restoreFocus = true) => {
    const focusInside = typeof document !== "undefined" && contextPanelRef.current?.contains(document.activeElement);
    const shouldFocus = typeof document !== "undefined" && document.hasFocus() && (focusInside || (restoreFocus && document.activeElement === contextToggleRef.current));
    setContextOpenFor("");
    if (shouldFocus) scheduleContextFocus(() => contextToggleRef.current || chatPanelRef.current || inboxListRef.current);
  }, [scheduleContextFocus]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1200px)');
    const update = () => { setCompactContext(media.matches); closeContext(false); };
    setCompactContext(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [closeContext]);
  useEffect(() => {
    if (!contextVisible || !contextPanelRef.current) return;
    const media = window.matchMedia('(max-width: 1200px)');
    if (!media.matches) return;
    return activateInboxContextModal({ panel: contextPanelRef.current, document, media, close: closeContext });
  }, [contextVisible, closeContext]);
  const messagesEndRef = useRef(null);
  const selectedIdRef = useRef(selectedId);
  const selectionGenerationRef = useRef(0);
  const proofSetRef = useRef(null);
  const paymentLocksRef = useRef(null);
  if (!paymentLocksRef.current) paymentLocksRef.current = createPaymentMutationLocks({
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
    removeItem: (key) => window.localStorage.removeItem(key),
  });
  const proofSelectionGeneration = selectionGenerationRef.current;
  const proofSelectionSet = proofSetRef.current;
  const selectPaymentProof = (messageId) => {
    if (selectedIdRef.current === selectedId && selectionGenerationRef.current === proofSelectionGeneration &&
      proofSetRef.current === proofSelectionSet) setSelectedProofId(messageId);
  };
  const listRequestsRef = useRef(null);
  if (!listRequestsRef.current) listRequestsRef.current = createInboxRequestGuard();
  const detailRequestsRef = useRef(null);
  if (!detailRequestsRef.current) detailRequestsRef.current = createInboxRequestGuard();
  const olderRequestsRef = useRef(null);
  if (!olderRequestsRef.current) olderRequestsRef.current = createInboxRequestGuard();

  const setSelectedId = useCallback((value) => {
    const id = typeof value === "function" ? value(selectedIdRef.current) : value;
    if (id === selectedIdRef.current) return;
    const focusInside = typeof document !== "undefined" && document.hasFocus() && contextPanelRef.current?.contains(document.activeElement);
    focusRequestRef.current += 1;
    setContextOpenFor("");
    // Invalidate synchronously, including A -> B -> A before requests settle.
    selectedIdRef.current = id;
    selectionGenerationRef.current += 1;
    if (focusInside) scheduleContextFocus(() => id ? chatPanelRef.current : inboxListRef.current);
    detailRequestsRef.current.invalidate();
    olderRequestsRef.current.invalidate();
    setConversation(null);
    setTransfer(null);
    setPaymentReference('');
    setPaymentNote('');
    setSelectedProofId('');
    proofSetRef.current = null;
    setMessages([]);
    setReply("");
    setSending(false);
    setDetailError("");
    setDetailLoading(Boolean(id));
    setLoadingOlder(false);
    setMessagePage(1);
    setMessagePages(1);
    updateSelectedId(id);
  }, [scheduleContextFocus]);

  useEffect(() => {
    setSelectedId(initialConversationId);
    setPriorityOnly(initialPriority);
  }, [initialConversationId, initialPriority, setSelectedId]);

  useEffect(() => {
    const onStorage = () => setPaymentLockVersion((version) => version + 1);
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const loadConversations = useCallback(async (quiet = false) => {
    const requests = listRequestsRef.current;
    const requestVersion = requests.next();
    if (!quiet) setListLoading(true);
    setListError("");
    try {
      const result = await hermesApi.conversations({
        page: conversationPage,
        limit: 50,
        query: deferredSearch,
        status: statusFilter,
        origin: originFilter,
        priorityOnly: priorityOnly || "",
      });
      if (!requests.isCurrent(requestVersion)) return;
      const validPage = inboxPageWithinTotal(conversationPage, result?.totalPages);
      if (validPage !== conversationPage) {
        setConversationPage(validPage);
        return; // Reload with the same filters; never accept an out-of-range page.
      }
      const items = sortInboxConversations(result?.data || []);
      setConversations(items);
      setListMeta({
        total: result?.total || 0,
        totalPages: result?.totalPages || 1,
      });
      setSelectedId((current) => current || items[0]?.id || "");
    } catch (requestError) {
      if (!requests.isCurrent(requestVersion)) return;
      setListError(
        apiErrorMessage(requestError, "No se pudieron cargar las conversaciones."),
      );
    } finally {
      if (requests.isCurrent(requestVersion)) setListLoading(false);
    }
  }, [conversationPage, deferredSearch, originFilter, priorityOnly, statusFilter, setSelectedId]);

  const loadConversation = useCallback(async (id, quiet = false) => {
    if (id !== selectedIdRef.current) return;
    const requests = detailRequestsRef.current;
    const requestVersion = requests.next();
    const isCurrent = () => selectedIdRef.current === id && requests.isCurrent(requestVersion);
    olderRequestsRef.current.invalidate();
    setLoadingOlder(false);
    if (!id) {
      setConversation(null);
      setTransfer(null);
      setMessages([]);
      setFeedbackResult(null);
      setFeedbackError("");
      setDetailLoading(false);
      return;
    }
    if (!quiet) setDetailLoading(true);
    setDetailError("");
    try {
      const [detail, history, payment, feedback] = await Promise.all([
        hermesApi.conversation(id),
        hermesApi.messages(id, { page: 1, limit: 50 }),
        hermesApi.transferByConversation(id),
        hermesApi.feedbackForConversation(id)
          .then((value) => ({ value, error: "" }))
          .catch((requestError) => ({
            value: null,
            error: apiErrorMessage(requestError, "No se pudo cargar el feedback."),
          })),
      ]);
      if (!isCurrent()) return;
      olderRequestsRef.current.invalidate();
      setLoadingOlder(false);
      setConversation(detail);
      setTransfer(payment);
      const proofSet = JSON.stringify((payment?.proofMessages || []).map((proof) => proof.messageId).sort());
      if (proofSetRef.current !== proofSet) setSelectedProofId('');
      proofSetRef.current = proofSet;
      setMessages(history?.data || []);
      setFeedbackResult(feedback.value);
      setFeedbackError(feedback.error);
      setMessagePage(1);
      setMessagePages(history?.totalPages || 1);
      if (!quiet) {
        window.setTimeout(
          () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }),
          50,
        );
      }
    } catch (requestError) {
      if (!isCurrent()) return;
      setDetailError(
        apiErrorMessage(requestError, "No se pudo abrir la conversación."),
      );
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadConversations, 120);
    const requests = listRequestsRef.current;
    return () => {
      window.clearTimeout(timer);
      requests.invalidate();
    };
  }, [loadConversations]);

  useEffect(() => {
    loadConversation(selectedId);
    const details = detailRequestsRef.current;
    const older = olderRequestsRef.current;
    return () => { details.invalidate(); older.invalidate(); };
  }, [loadConversation, selectedId]);

  useEffect(() => {
    if (!selectedId || document.visibilityState !== "visible") return;
    window.dispatchEvent(
      new CustomEvent(HERMES_CONVERSATION_READ_EVENT, {
        detail: { conversationId: selectedId },
      }),
    );
  }, [selectedId, messages]);

  useEffect(() => {
    const handleCustomerMessage = (event) => {
      const incoming = event.detail;
      void loadConversations(true);
      if (incoming?.conversationId === selectedId) {
        void loadConversation(selectedId, true).then(() => {
          window.setTimeout(
            () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }),
            30,
          );
        });
      }
    };
    window.addEventListener(HERMES_CUSTOMER_MESSAGE_EVENT, handleCustomerMessage);
    const handlePaymentReview = (event) => {
      if (event.detail?.conversationId === selectedId) void loadConversation(selectedId, true);
      void loadConversations(true);
    };
    window.addEventListener(HERMES_PAYMENT_REVIEW_EVENT, handlePaymentReview);
    return () => {
      window.removeEventListener(HERMES_CUSTOMER_MESSAGE_EVENT, handleCustomerMessage);
      window.removeEventListener(HERMES_PAYMENT_REVIEW_EVENT, handlePaymentReview);
    };
  }, [loadConversation, loadConversations, selectedId]);

  useEffect(() => {
    const refreshQuietly = () => {
      void loadConversations(true);
      if (selectedId) void loadConversation(selectedId, true);
    };
    const interval = window.setInterval(refreshQuietly, 15000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshQuietly();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadConversation, loadConversations, selectedId]);

  const selectConversation = (id) => {
    setTakeoverOpen(false);
    setFeedbackOpenId("");
    setFeedbackResult(null);
    setFeedbackError("");
    setSelectedId(id);
    const params = new URLSearchParams();
    params.set("conversationId", id);
    if (priorityOnly) params.set("priorityOnly", "true");
    router.replace(`/admin/crm/inbox?${params.toString()}`, { scroll: false });
  };

  const refreshAll = async () => {
    await Promise.all([
      loadConversations(),
      selectedId ? loadConversation(selectedId, true) : Promise.resolve(),
    ]);
    setToast({ tone: "success", message: "Inbox actualizado." });
  };

  const submitFeedback = async (messageId, rating, event) => {
    event?.preventDefault();
    if (!selectedId || feedbackSavingId) return;
    const conversationId = selectedId;
    const details = rating === "BAD"
      ? { reasonCode: feedbackReason, suggestedReply: feedbackSuggestedReply.trim() || undefined }
      : {};
    const fingerprint = JSON.stringify({ conversationId, messageId, rating, ...details });
    const prior = feedbackRequests[messageId];
    const requestKey = prior?.fingerprint === fingerprint ? prior.requestKey : crypto.randomUUID();
    setFeedbackRequests((current) => ({ ...current, [messageId]: { fingerprint, requestKey } }));
    setFeedbackSavingId(messageId);
    try {
      await hermesApi.createFeedback({ conversationId, messageId, rating, ...details, requestKey });
      const result = await hermesApi.feedbackForConversation(conversationId);
      if (selectedIdRef.current === conversationId) {
        setFeedbackResult(result);
        setFeedbackOpenId("");
        setFeedbackSuggestedReply("");
        setToast({ tone: "success", message: "Valoración guardada en este mensaje." });
      }
    } catch (requestError) {
      setToast({ tone: "error", message: apiErrorMessage(requestError, "No se pudo guardar la valoración.") });
    } finally {
      setFeedbackSavingId("");
    }
  };

  const loadOlderMessages = async () => {
    if (!selectedId || conversation?.id !== selectedId || detailLoading || loadingOlder || messagePage >= messagePages) return;
    const id = selectedId;
    const requests = olderRequestsRef.current;
    const requestVersion = requests.next();
    const isCurrent = () => selectedIdRef.current === id && requests.isCurrent(requestVersion);
    setLoadingOlder(true);
    try {
      const nextPage = messagePage + 1;
      const result = await hermesApi.messages(id, {
        page: nextPage,
        limit: 50,
      });
      if (!isCurrent()) return;
      setMessages((items) => [...(result?.data || []), ...items]);
      setMessagePage(nextPage);
      setMessagePages(result?.totalPages || messagePages);
    } catch (requestError) {
      if (!isCurrent()) return;
      setToast({
        tone: "error",
        message: apiErrorMessage(requestError, "No se cargaron los mensajes anteriores."),
      });
    } finally {
      if (isCurrent()) setLoadingOlder(false);
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    const content = reply.trim();
    if (!content || !canReplyManually || selectedIdRef.current !== selectedId) return;
    const id = selectedId;
    const selectionGeneration = selectionGenerationRef.current;
    const isCurrent = () => selectedIdRef.current === id && selectionGenerationRef.current === selectionGeneration;
    setSending(true);
    try {
      const message = await hermesApi.reply(id, content);
      if (!isCurrent()) return;
      // A concurrent detail refresh may already include this acknowledged send.
      setMessages((items) => items.some((item) => item.id === message.id) ? items : [...items, message]);
      setReply("");
      setConversation((value) => ({
        ...value,
        updatedAt: new Date().toISOString(),
      }));
      setToast({ tone: "success", message: "Mensaje enviado por WhatsApp." });
      window.setTimeout(
        () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }),
        30,
      );
      loadConversations();
    } catch (requestError) {
      if (!isCurrent()) return;
      const templateRequired =
        requestError?.code === "WHATSAPP_TEMPLATE_REQUIRED";
      setToast({
        tone: "error",
        message: templateRequired
          ? "La ventana de 24 horas se cerró. Debes usar una plantilla aprobada."
          : apiErrorMessage(requestError, "No se pudo enviar el mensaje."),
      });
      if (templateRequired) loadConversation(selectedId, true);
    } finally {
      if (isCurrent()) setSending(false);
    }
  };

  const decidePayment = async (action) => {
    if (selectedId !== selectedIdRef.current || paymentLocksRef.current.locked(selectedId) || actionLoading || !transfer ||
      (action === 'approve' && (!paymentReference.trim() || !selectedProofId ||
        !transfer.proofMessages?.some((proof) => proof.messageId === selectedProofId))) ||
      (action === 'reject' && !paymentNote.trim())) return;
    if (!window.confirm(action === 'approve' ? '¿Confirmar que el comprobante corresponde al pago?' : '¿Rechazar este comprobante?')) return;
    const conversationId = selectedId;
    const generation = selectionGenerationRef.current;
    const isCurrent = () => selectedIdRef.current === conversationId && selectionGenerationRef.current === generation;
    if (!paymentLocksRef.current.begin(conversationId)) { setPaymentLockVersion((version) => version + 1); return; }
    setPaymentLockVersion((version) => version + 1);
    setActionLoading(true);
    try {
      if (action === 'approve') {
        const messageId = selectedProofId;
        await hermesApi.approveTransfer(transfer.id, { expectedStatus: transfer.status,
          reviewedProofMessageId: messageId, contractReference: paymentReference.trim(), reviewNote: paymentNote.trim() });
      } else {
        await hermesApi.rejectTransfer(transfer.id, { expectedStatus: transfer.status, reviewNote: paymentNote.trim() });
      }
      paymentLocksRef.current.finish(conversationId, true);
      setPaymentLockVersion((version) => version + 1);
      await Promise.all([selectedIdRef.current === conversationId ? loadConversation(conversationId, true) : Promise.resolve(), loadConversations(true)]);
      if (!isCurrent()) return;
      setToast({ tone: 'success', message: action === 'approve'
        ? 'Aprobación guardada. Verifica abajo si se envió el aviso al cliente.'
        : 'Rechazo guardado. Verifica abajo si se envió el aviso al cliente.' });
    } catch {
      paymentLocksRef.current.finish(conversationId, false);
      setPaymentLockVersion((version) => version + 1);
      if (isCurrent()) setToast({ tone: 'error', message: 'Resultado incierto. Verifica manualmente la operación antes de desbloquear.' });
      // A timeout or network failure can occur after the server saved the decision.
      await Promise.all([selectedIdRef.current === conversationId ? loadConversation(conversationId, true) : Promise.resolve(), loadConversations(true)]);
    } finally { setActionLoading(false); }
  };

  const startPaymentReview = async () => {
    const id = selectedId;
    if (id !== selectedIdRef.current || actionLoading || !transfer || transfer.status !== 'PROOF_RECEIVED' || !paymentLocksRef.current.begin(id)) return;
    setPaymentLockVersion((version) => version + 1);
    setActionLoading(true);
    try {
      await hermesApi.startTransferReview(transfer.id);
      paymentLocksRef.current.finish(id, true);
      if (selectedIdRef.current === id) await loadConversation(id, true);
    } catch {
      paymentLocksRef.current.finish(id, false);
      if (selectedIdRef.current === id) setToast({ tone: 'error', message: 'Resultado incierto. Verifica manualmente la operación antes de desbloquear.' });
    } finally {
      setPaymentLockVersion((version) => version + 1);
      setActionLoading(false);
    }
  };

  const takeHandoff = async () => {
    const handoff = activeHandoff(conversation);
    if (!handoff) return;
    setActionLoading(true);
    try {
      await hermesApi.takeHandoff(handoff.id);
      await Promise.all([loadConversation(selectedId, true), loadConversations()]);
      setToast({ tone: "success", message: "La atención quedó asignada a ti." });
    } catch (requestError) {
      setToast({
        tone: "error",
        message: apiErrorMessage(requestError, "No se pudo tomar la atención."),
      });
      await Promise.all([loadConversation(selectedId, true), loadConversations(true)]);
    } finally {
      setActionLoading(false);
    }
  };

  const createHandoff = async (event) => {
    event.preventDefault();
    const conversationId = selectedId;
    const detail = takeoverDetail.trim();
    if (!conversationId || !detail || actionLoading) return;
    setActionLoading(true);
    try {
      const result = await startHumanTakeover(hermesApi, {
        conversationId,
        reason: takeoverReason,
        reasonDetail: detail,
        userId: user?.id,
      });
      setTakeoverOpen(false);
      setTakeoverDetail("");
      if (result.assignedElsewhere) {
        setToast({ tone: "error", message: "La atención ya está asignada a otro operador." });
      } else if (result.taken) {
        setToast({ tone: "success", message: "Tomaste la atención. Ya puedes responder si la ventana de 24 horas está abierta." });
      } else {
        setToast({ tone: "error", message: "Se inició el control humano, pero no se pudo confirmar la toma. Revisa el estado del handoff para reintentar." });
      }
    } catch (requestError) {
      setToast({
        tone: "error",
        message: apiErrorMessage(requestError, "No se pudo iniciar el control humano."),
      });
    } finally {
      await Promise.allSettled([loadConversation(conversationId, true), loadConversations(true)]);
      setActionLoading(false);
    }
  };

  const closeConversation = async () => {
    if (!window.confirm("¿Cerrar esta conversación? Hermes dejará de responder.")) {
      return;
    }
    setActionLoading(true);
    try {
      await hermesApi.closeConversation(selectedId);
      await Promise.all([loadConversation(selectedId, true), loadConversations()]);
      setToast({ tone: "success", message: "Conversación cerrada." });
    } catch (requestError) {
      setToast({
        tone: "error",
        message: apiErrorMessage(requestError, "No se pudo cerrar la conversación."),
      });
    } finally {
      setActionLoading(false);
    }
  };

  const reopenConversation = async () => {
    setActionLoading(true);
    try {
      await hermesApi.reopenConversation(selectedId);
      await Promise.all([loadConversation(selectedId, true), loadConversations()]);
      setToast({
        tone: "success",
        message: "Conversación reabierta. Hermes vuelve a atender con el contexto previo.",
      });
    } catch (requestError) {
      setToast({
        tone: "error",
        message: apiErrorMessage(
          requestError,
          "No se pudo reabrir la conversación con Hermes.",
        ),
      });
    } finally {
      setActionLoading(false);
    }
  };

  const resolveHandoff = async (event) => {
    event.preventDefault();
    const handoff = activeHandoff(conversation);
    if (!handoff || !resolutionText.trim()) return;
    setActionLoading(true);
    try {
      await hermesApi.resolveHandoff(
        handoff.id,
        resolutionText.trim(),
        resolutionAction,
      );
      setResolutionOpen(false);
      setResolutionText("");
      await Promise.all([loadConversation(selectedId, true), loadConversations()]);
      const option = RESOLUTION_OPTIONS.find(
        (item) => item.value === resolutionAction,
      );
      setToast({
        tone: "success",
        message: `${option?.label || "Handoff actualizado"} correctamente.`,
      });
    } catch (requestError) {
      setToast({
        tone: "error",
        message: apiErrorMessage(requestError, "No se pudo resolver el handoff."),
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (listLoading && !conversations.length) {
    return <LoadingState label="Abriendo la bandeja de WhatsApp…" />;
  }
  if (listError && !conversations.length) {
    return <ErrorState message={listError} onRetry={() => loadConversations()} />;
  }

  const handoff = activeHandoff(conversation);
  const replyWindow = conversation?.replyWindow;
  const windowOpen = Boolean(
    replyWindow?.isOpen &&
    replyWindow.closesAt &&
    new Date(replyWindow.closesAt).getTime() > Date.now(),
  );
  const incidentPresentation = presentHermesIncident(
    conversation?.hermesIncident,
    conversation?.hermesReviewTask,
  );
  const canReplyManually = Boolean(
    conversation?.id === selectedId && !detailLoading &&
      conversation?.status === "HANDED_OFF" &&
      handoff &&
      handoff.status === "IN_PROGRESS" &&
      handoff.assignedAgentId === user?.id &&
      windowOpen,
  );

  return (
    <div className={`crm-inbox ${selectedId ? "has-selection" : ""}${contextVisible ? "" : " is-desktop-context-hidden"}`}>
      <aside className="crm-inbox-list" ref={inboxListRef} tabIndex={-1}>
        <header className="crm-inbox-list-header">
          <div>
            <span className="crm-eyebrow">WhatsApp</span>
            <h1>Inbox</h1>
          </div>
          <button
            type="button"
            className="crm-icon-button"
            onClick={refreshAll}
            aria-label="Actualizar inbox"
          >
            <RefreshCw size={18} />
          </button>
        </header>

        <div className="crm-inbox-filters">
          <SearchField
            value={search}
            onChange={(value) => { setSearch(value); setConversationPage(1); setSelectedId(''); }}
            placeholder="Buscar contacto…"
            label="Buscar conversaciones"
          />
          <div>
            <label>
              <span className="crm-sr-only">Estado</span>
              <select
                value={statusFilter}
                onChange={(event) => { setStatusFilter(event.target.value); setConversationPage(1); setSelectedId(''); }}
              >
                <option value="">Todos los estados</option>
                <option value="ACTIVE">Hermes activo</option>
                <option value="HANDED_OFF">Control humano</option>
                <option value="PAUSED">Pausadas</option>
                <option value="CLOSED">Cerradas</option>
              </select>
            </label>
            <label>
              <span className="crm-sr-only">Origen</span>
              <select value={originFilter} onChange={(event) => { setOriginFilter(event.target.value); setConversationPage(1); setSelectedId(''); }}>
                <option value="">Todos los orígenes</option>
                {ORIGIN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <button
              type="button"
              className={priorityOnly ? "is-active" : ""}
              onClick={() => { setPriorityOnly((value) => !value); setConversationPage(1); setSelectedId(''); }}
              aria-pressed={priorityOnly}
            >
              <AlertTriangle size={15} />Prioridad
            </button>
          </div>
        </div>

        <div className="crm-inbox-list-meta">
          <span>{listMeta.total} conversaciones</span>
          {priorityOnly && <strong>Handoffs y pagos por revisar</strong>}
        </div>

        <div className="crm-conversation-list">
          {conversations.length === 0 ? (
            <EmptyState
              compact
              title="Sin conversaciones"
              description="No hay resultados para los filtros elegidos."
            />
          ) : (
            conversations.map((item) => {
              const itemHandoff = activeHandoff(item);
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`${selectedId === item.id ? "is-active" : ""} ${
                    itemHandoff ? "is-priority" : ""
                  }`}
                  onClick={() => selectConversation(item.id)}
                >
                  <div className="crm-avatar">{initials(contactName(item.contact))}</div>
                  <div className="crm-conversation-list-copy">
                    <div>
                      <strong>{contactName(item.contact)}</strong>
                      <time>{relativeDate(conversationActivityAt(item))}</time>
                    </div>
                    <p>{lastMessage(item)}</p>
                    <OriginBadge attribution={item.attribution} compact />
                    <span>
                      {itemHandoff ? (
                        <><UserRoundCheck size={13} />Atención humana</>
                      ) : (
                        <><Bot size={13} />{CONVERSATION_STATUS[item.status] || item.status}</>
                      )}
                    </span>
                    {item.paymentReviewTask && <span>Comprobante por validar</span>}
                    {item.hermesIncident && (
                      <span className="crm-hermes-incident-chip">
                        <AlertTriangle size={13} />Incidencia de Hermes
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
        {listMeta.totalPages > 1 && (
          <nav className="crm-origin-pagination" aria-label="Páginas de conversaciones">
            <button type="button" disabled={conversationPage <= 1} onClick={() => { setConversationPage((page) => page - 1); setSelectedId(''); }}>Anterior</button>
            <span>{conversationPage} de {listMeta.totalPages}</span>
            <button type="button" disabled={conversationPage >= listMeta.totalPages} onClick={() => { setConversationPage((page) => page + 1); setSelectedId(''); }}>Siguiente</button>
          </nav>
        )}
      </aside>

      <section className="crm-chat-panel" ref={chatPanelRef} tabIndex={-1}>
        {!selectedId ? (
          <div className="crm-chat-placeholder">
            <div><Inbox size={30} /></div>
            <h2>Selecciona una conversación</h2>
            <p>Abre un contacto para revisar el historial y responder.</p>
          </div>
        ) : detailLoading ? (
          <LoadingState label="Cargando conversación…" />
        ) : detailError ? (
          <ErrorState
            message={detailError}
            onRetry={() => loadConversation(selectedId)}
          />
        ) : conversation ? (
          <>
            <header className="crm-chat-header">
              <button
                type="button"
                className="crm-icon-button crm-chat-back"
                onClick={() => {
                  setSelectedId("");
                  router.replace("/admin/crm/inbox", { scroll: false });
                }}
                aria-label="Volver a conversaciones"
              >
                <ArrowLeft size={19} />
              </button>
              <div className="crm-avatar">{initials(contactName(conversation.contact))}</div>
              <div className="crm-chat-contact">
                <strong>{contactName(conversation.contact)}</strong>
                <span><Phone size={13} />{contactPhone(conversation.contact)}</span>
              </div>
              <div className={`crm-conversation-status is-${conversation.status.toLowerCase()}`}>
                <i aria-hidden="true" />
                {CONVERSATION_STATUS[conversation.status] || conversation.status}
              </div>
              <div className="crm-chat-actions">
                <button type="button" className="crm-icon-button crm-context-toggle" ref={contextToggleRef}
                  aria-label={contextVisible ? "Cerrar contexto de la conversación" : "Ver contexto de la conversación"} title={contextVisible ? "Cerrar contexto" : "Ver contexto"} aria-controls="crm-inbox-context"
                  aria-expanded={contextOpenFor === selectedId}
                  onClick={() => { if (contextOpenFor === selectedId) closeContext(); else { focusRequestRef.current += 1; setContextOpenFor(selectedId); } }}>
                  <UserRound size={19} />
                </button>
                {conversation.status === "CLOSED" ? (
                  <button
                    type="button"
                    className="crm-button is-primary crm-reopen-button"
                    aria-label="Reabrir con Hermes"
                    onClick={reopenConversation}
                    disabled={actionLoading || Boolean(handoff)}
                    title={
                      handoff
                        ? "Resuelve el handoff abierto antes de devolver la conversación a Hermes"
                        : "Hermes vuelve a atender usando el contexto previo"
                    }
                  >
                    <RotateCcw size={15} />
                    Reabrir con Hermes
                  </button>
                ) : (
                  <button
                    type="button"
                    className="crm-icon-button"
                    onClick={closeConversation}
                    disabled={actionLoading || Boolean(handoff)}
                    aria-label="Cerrar conversación"
                    title={
                      handoff
                        ? "Resuelve el handoff para cerrar la conversación"
                        : "Cerrar conversación"
                    }
                  >
                    <MoreHorizontal size={20} />
                  </button>
                )}
              </div>
            </header>

            <div className="crm-conversation-lifecycle-note">
              <LockKeyhole size={14} />
              <span>
                <strong>Cerrar:</strong> Hermes deja de responder. <strong>Reabrir con Hermes:</strong>{" "}
                vuelve a atender usando el contexto previo.
              </span>
            </div>

            {incidentPresentation && (
              <section
                className={`crm-hermes-incident is-${incidentPresentation.tone}`}
                role={incidentPresentation.tone === "review" ? "alert" : "status"}
                aria-label="Incidencia de Hermes"
              >
                <AlertTriangle size={20} aria-hidden="true" />
                <div>
                  <header>
                    <strong>{incidentPresentation.categoryLabel}</strong>
                    <span>{incidentPresentation.statusLabel}</span>
                  </header>
                  <p>{incidentPresentation.summary}</p>
                  <footer>
                    {incidentPresentation.code && (
                      <code>{incidentPresentation.code}</code>
                    )}
                    <span>{incidentPresentation.attemptsLabel}</span>
                    {incidentPresentation.occurredAt && (
                      <time dateTime={incidentPresentation.occurredAt}>
                        {formatDate(incidentPresentation.occurredAt, {
                          withYear: true,
                        })}
                      </time>
                    )}
                  </footer>
                  {incidentPresentation.taskLabel && (
                    <div className="crm-hermes-review-task">
                      <Clock3 size={14} aria-hidden="true" />
                      {incidentPresentation.taskLabel}
                    </div>
                  )}
                </div>
              </section>
            )}

            {handoff && (
              <div className="crm-chat-handoff">
                <ShieldCheck size={19} />
                <div>
                  <strong>{HANDOFF_STATUS[handoff.status] || handoff.status}</strong>
                  <span>
                    {HANDOFF_REASON[handoff.reason] || handoff.reason}
                    {handoff.reasonDetail ? ` · ${handoff.reasonDetail}` : ""}
                  </span>
                </div>
                {(handoff.status === "PENDING" || (handoff.status === "ASSIGNED" && handoff.assignedAgentId === user?.id)) ? (
                  <button
                    type="button"
                    onClick={takeHandoff}
                    disabled={actionLoading}
                  >
                    <UserRoundCheck size={16} />Tomar atención
                  </button>
                ) : handoff.assignedAgentId === user?.id ? (
                  <button
                    type="button"
                    onClick={() => setResolutionOpen(true)}
                    disabled={actionLoading}
                  >
                    Resolver <ChevronDown size={15} />
                  </button>
                ) : (
                  <span>Asignado a {handoff.assignedAgent?.name || "otro operador"}</span>
                )}
              </div>
            )}

            {conversation.status === "ACTIVE" && !handoff && (
              <div className="crm-chat-handoff">
                <ShieldCheck size={19} />
                <div>
                  <strong>Hermes atiende esta conversación</strong>
                  <span>Inicia un handoff para atenderla desde Inbox.</span>
                </div>
                <button type="button" onClick={() => setTakeoverOpen(true)} disabled={actionLoading}>
                  <UserRoundCheck size={16} />Tomar control humano
                </button>
              </div>
            )}

            {feedbackResult?.summary?.total > 0 && (
              <div className="crm-feedback-summary" aria-label="Resumen de valoraciones de esta conversación">
                <strong>Feedback: {feedbackResult.summary.total}</strong>
                <span>Útiles {feedbackResult.summary.good} · Por corregir {feedbackResult.summary.bad}</span>
                {Object.entries(feedbackResult.summary.reasons).map(([code, count]) => (
                  <span key={code}>{FEEDBACK_REASONS[code] || code}: {count}</span>
                ))}
              </div>
            )}
            {feedbackError && (
              <div className="crm-feedback-summary" role="alert">
                <span>{feedbackError}</span>
                <button type="button" onClick={() => loadConversation(selectedId, true)}>Reintentar</button>
              </div>
            )}

            <div className="crm-message-history">
              {messagePage < messagePages && (
                <button
                  type="button"
                  className="crm-load-older"
                  onClick={loadOlderMessages}
                  disabled={loadingOlder}
                >
                  <ArrowDown size={15} />
                  {loadingOlder ? "Cargando…" : "Cargar mensajes anteriores"}
                </button>
              )}
              {messages.length === 0 ? (
                <EmptyState
                  compact
                  title="Sin mensajes"
                  description="Esta conversación todavía no tiene historial."
                />
              ) : (
                messages.map((message, index) => {
                  const sender = SENDER_META[message.sender] || SENDER_META.SYSTEM;
                  const ownFeedback = feedbackResult?.data?.find((item) =>
                    item.messageId === message.id && item.userId === user?.id,
                  );
                  const showDay =
                    index === 0 ||
                    new Date(messages[index - 1].createdAt).toDateString() !==
                      new Date(message.createdAt).toDateString();
                  return (
                    <div key={message.id}>
                      {showDay && (
                        <div className="crm-message-day">
                          {formatDate(message.createdAt, {
                            withYear: true,
                            withTime: false,
                          })}
                        </div>
                      )}
                      <article className={`crm-message is-${sender.className}`}>
                        <div className="crm-message-sender">
                          {message.sender === "HERMES" && <Bot size={14} />}
                          {message.sender === "HUMAN" && <UserRound size={14} />}
                          {sender.label}
                          {message.sentByUser?.name && ` · ${message.sentByUser.name}`}
                        </div>
                        <p>{message.content || `[${message.type || "Mensaje"}]`}</p>
                        {message.attribution?.origin === 'meta_ad' && <OriginBadge attribution={message.attribution} compact />}
                        {inboxMediaKind(message) &&
                          <InboxMedia conversationId={selectedId} message={message} />}
                        {transfer?.proofMessages?.some((proof) => proof.messageId === message.id) &&
                          <label><input type="radio" name="payment-proof" checked={selectedProofId === message.id}
                            onChange={() => selectPaymentProof(message.id)} /> Usar este comprobante para la decisión</label>}
                        <time>{formatDate(message.createdAt)}</time>
                        {message.sender === "HERMES" && message.wamid && feedbackResult && (
                          <div className="crm-message-feedback">
                            {ownFeedback ? (
                              <span>Tu valoración: {ownFeedback.rating === "GOOD" ? "útil" : `corregir · ${FEEDBACK_REASONS[ownFeedback.reasonCode] || ownFeedback.reasonCode}`}</span>
                            ) : (
                              <div className="crm-message-feedback-actions">
                                <button type="button" disabled={Boolean(feedbackSavingId)} onClick={() => submitFeedback(message.id, "GOOD")}>Útil</button>
                                <button type="button" disabled={Boolean(feedbackSavingId)} onClick={() => {
                                  setFeedbackOpenId(message.id);
                                  setFeedbackReason("REPETITION");
                                  setFeedbackSuggestedReply("");
                                }}>Corregir</button>
                              </div>
                            )}
                            {feedbackOpenId === message.id && !ownFeedback && (
                              <form className="crm-message-feedback-form" onSubmit={(event) => submitFeedback(message.id, "BAD", event)}>
                                <label>Motivo
                                  <select value={feedbackReason} onChange={(event) => setFeedbackReason(event.target.value)}>
                                    {Object.entries(FEEDBACK_REASONS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                                  </select>
                                </label>
                                <label>Respuesta sugerida (opcional)
                                  <textarea value={feedbackSuggestedReply} onChange={(event) => setFeedbackSuggestedReply(event.target.value)} maxLength={2000} rows={3} placeholder="Describe una respuesta mejor, sin datos personales innecesarios" />
                                </label>
                                <small>La sugerencia queda en el CRM y no se envía al cliente.</small>
                                <div>
                                  <button type="button" onClick={() => setFeedbackOpenId("")}>Cancelar</button>
                                  <button type="submit" disabled={Boolean(feedbackSavingId)}>{feedbackSavingId === message.id ? "Guardando…" : "Guardar valoración"}</button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}
                      </article>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="crm-reply-box" onSubmit={sendReply}>
              {conversation.status === "CLOSED" ? (
                <div className="crm-reply-window is-closed">
                  <LockKeyhole size={15} />
                  Conversación cerrada. Reábrela para que Hermes vuelva a atender.
                </div>
              ) : handoff?.assignedAgentId && handoff.assignedAgentId !== user?.id ? (
                <div className="crm-reply-window is-closed">
                  <LockKeyhole size={15} />
                  La atención está asignada a otro operador.
                </div>
              ) : !handoff || handoff.status !== "IN_PROGRESS" ? (
                <div className="crm-reply-window is-closed">
                  <LockKeyhole size={15} />
                  La respuesta manual requiere un handoff tomado por un operador.
                </div>
              ) : windowOpen ? (
                <div className="crm-reply-window is-open">
                  <Clock3 size={15} />
                  Ventana abierta hasta {formatDate(replyWindow.closesAt)}
                </div>
              ) : (
                <div className="crm-reply-window is-closed">
                  <LockKeyhole size={15} />
                  Ventana de 24 horas cerrada. El texto libre está bloqueado.
                </div>
              )}
              <div className="crm-reply-compose">
                <textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  placeholder={
                    canReplyManually
                      ? "Escribe una respuesta como operador…"
                      : conversation.status === "CLOSED"
                        ? "La conversación está cerrada"
                        : !windowOpen
                          ? "La ventana de 24 horas está cerrada"
                          : "Toma el handoff para responder manualmente"
                  }
                  maxLength={4096}
                  disabled={!canReplyManually || sending}
                  rows={2}
                  aria-label="Respuesta manual"
                />
                <button
                  type="submit"
                  className="crm-button is-primary"
                  disabled={!reply.trim() || !canReplyManually || sending}
                >
                  <Send size={17} />
                  {sending ? "Enviando…" : "Enviar"}
                </button>
              </div>
              {!windowOpen && conversation.status !== "CLOSED" && (
                <label className="crm-template-placeholder">
                  <span>Plantilla aprobada</span>
                  <select disabled>
                    <option>Se habilitará al configurar plantillas de Meta</option>
                  </select>
                </label>
              )}
            </form>
          </>
        ) : null}
      </section>

      <aside id="crm-inbox-context" ref={contextPanelRef} className={`crm-context-panel${contextVisible ? " is-open" : ""}`} aria-label="Contexto de la conversación" role={contextVisible && compactContext ? "dialog" : undefined} aria-modal={contextVisible && compactContext ? "true" : undefined} tabIndex={0}>
        <button type="button" className="crm-context-close crm-button is-secondary" onClick={() => closeContext()}>Cerrar contexto <X size={16} /></button>
        {conversation ? (
          <>
            <section>
              <span className="crm-context-label">Contacto</span>
              <div className="crm-context-profile">
                <div className="crm-avatar is-large">{initials(contactName(conversation.contact))}</div>
                <strong>{contactName(conversation.contact)}</strong>
                <span>{contactPhone(conversation.contact)}</span>
              </div>
              <dl className="crm-context-details">
                <div><dt>Canal</dt><dd>WhatsApp</dd></div>
                <div><dt>Inicio</dt><dd>{formatDate(conversation.createdAt, { withYear: true })}</dd></div>
                <div><dt>Mensajes</dt><dd>{conversation._count?.messages || messages.length}</dd></div>
              </dl>
            </section>

            <section>
              <span className="crm-context-label">Origen de conversación</span>
              <AttributionDetails attribution={conversation.attribution} />
            </section>

            <section>
              <span className="crm-context-label">Contexto de Hermes</span>
              <div className="crm-context-summary">
                <Bot size={18} />
                <p>{conversation.state?.summary || "Hermes aún no ha generado un resumen."}</p>
              </div>
              <dl className="crm-context-details">
                <div><dt>Intención</dt><dd>{conversation.state?.detectedIntent || "Sin detectar"}</dd></div>
                <div><dt>Objeción</dt><dd>{conversation.state?.lastObjection || "Ninguna"}</dd></div>
                <div><dt>Siguiente paso</dt><dd>{conversation.state?.nextSuggestedAction || "Sin sugerencia"}</dd></div>
              </dl>
            </section>

            {conversation.lead && (
              <section>
                <span className="crm-context-label">Oportunidad</span>
                <div className="crm-context-lead">
                  <StageBadge stage={conversation.lead.stage} meta={STAGE_META} />
                  <strong>{conversation.lead.productOfInterest || "Interés por definir"}</strong>
                  <Link href={`/admin/crm/leads/${conversation.lead.id}`}>
                    Ver ficha <ArrowUpRight size={15} />
                  </Link>
                </div>
              </section>
            )}

            {transfer && (
              <section className="crm-panel">
                <span className="crm-context-label">Transferencia bancaria</span>
                <p>Estado: <strong>{({ PROOF_RECEIVED: 'Comprobante recibido · pendiente', UNDER_REVIEW: 'En revisión humana', APPROVED: 'Pago aprobado', REJECTED: 'Comprobante rechazado', INSTRUCTIONS_SENT: 'Esperando comprobante', INSTRUCTIONS_PREPARED: 'Preparando instrucciones' })[transfer.status] || transfer.status}</strong></p>
                <p>Monto esperado: {transfer.currency} {transfer.amountExpected}</p>
                {paymentLocksRef.current.locked(selectedId) && <div role="alert">
                  <p>Hay una operación sin confirmar. Una actualización puede mostrar un estado anterior mientras el servidor sigue procesándola. Verifica manualmente el resultado y que la operación haya terminado antes de desbloquear.</p>
                  <button type="button" className="crm-button is-secondary" disabled={actionLoading} onClick={() => {
                    if (window.confirm('¿Verificaste por otro medio que la operación terminó y su resultado? Desbloquear permite enviar otra operación.')) {
                      if (!paymentLocksRef.current.resolve(selectedId)) setToast({ tone: 'error', message: 'No se pudo desbloquear. Comprueba el almacenamiento del navegador y que no haya una operación en curso.' });
                      setPaymentLockVersion((version) => version + 1);
                    }
                  }}>Confirmar verificación y desbloquear</button>
                </div>}
                {['APPROVED', 'REJECTED'].includes(transfer.status) &&
                  <p role="status">Aviso por WhatsApp: <strong>{transfer.decisionNotice?.status === 'CONFIRMED'
                    ? 'Enviado y confirmado por Meta'
                    : transfer.decisionNotice?.status === 'SUPPRESSED' || transfer.decisionNotice?.status === 'REJECTED'
                      ? 'No enviado; requiere seguimiento del operador'
                      : transfer.decisionNotice?.status === 'AMBIGUOUS'
                        ? 'Entrega incierta; comprueba el chat antes de contactar de nuevo'
                        : 'Sin confirmación de envío; requiere seguimiento'}</strong></p>}
                {['PROOF_RECEIVED', 'UNDER_REVIEW'].includes(transfer.status) &&
                  <p role="status">El archivo no confirma el pago. Abre el comprobante y comprueba la transferencia antes de decidir; tras la decisión se intentará avisar al cliente por WhatsApp.</p>}
                {transfer.proofMessages?.length > 0 && <p>{transfer.proofMessages.length} comprobante(s) en este chat. Revisa el último adjunto antes de decidir.</p>}
                {['PROOF_RECEIVED', 'UNDER_REVIEW'].includes(transfer.status) && (
                  <div>
                    {transfer.status === 'PROOF_RECEIVED' && <button type="button" className="crm-button is-secondary" disabled={actionLoading || paymentLocksRef.current.locked(selectedId)} onClick={startPaymentReview}>Iniciar revisión</button>}
                    {user?.role === 'ADMIN' && <>
                      <label>Referencia de contrato<input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} maxLength={128} /></label>
                      <label>Nota o motivo de rechazo<textarea value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} maxLength={2000} /></label>
                      <button type="button" className="crm-button is-primary" disabled={actionLoading || paymentLocksRef.current.locked(selectedId) || !paymentReference.trim() || !selectedProofId} onClick={() => decidePayment('approve')}>Aprobar pago</button>
                      <button type="button" className="crm-button is-secondary" disabled={actionLoading || paymentLocksRef.current.locked(selectedId) || !paymentNote.trim()} onClick={() => decidePayment('reject')}>Rechazar</button>
                    </>}
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          <div className="crm-context-placeholder">
            <MessageCircle size={23} />
            <span>El contexto del contacto aparecerá aquí.</span>
          </div>
        )}
      </aside>

      {takeoverOpen && conversation?.status === "ACTIVE" && !handoff && (
        <div className="crm-modal-backdrop" role="presentation">
          <div className="crm-modal" role="dialog" aria-modal="true" aria-labelledby="takeover-title">
            <header>
              <div>
                <span className="crm-eyebrow">Control humano</span>
                <h2 id="takeover-title">Tomar control humano</h2>
              </div>
              <button type="button" className="crm-icon-button" onClick={() => setTakeoverOpen(false)} aria-label="Cerrar">
                <X size={19} />
              </button>
            </header>
            <form onSubmit={createHandoff}>
              <label className="crm-resolution-note">
                <span>Motivo</span>
                <select value={takeoverReason} onChange={(event) => setTakeoverReason(event.target.value)}>
                  <option value="CUSTOM">Atención solicitada</option>
                  <option value="INFO_ERROR">Error de información</option>
                </select>
              </label>
              <label className="crm-resolution-note">
                <span>Detalle interno</span>
                <textarea value={takeoverDetail} onChange={(event) => setTakeoverDetail(event.target.value)}
                  placeholder="Explica por qué un operador atenderá este chat" maxLength={2000} required rows={4} />
              </label>
              <footer>
                <button type="button" className="crm-button is-secondary" onClick={() => setTakeoverOpen(false)}>Cancelar</button>
                <button type="submit" className="crm-button is-primary" disabled={actionLoading || !takeoverDetail.trim()}>
                  {actionLoading ? "Guardando…" : "Iniciar control humano"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {resolutionOpen && handoff && (
        <div className="crm-modal-backdrop" role="presentation">
          <div
            className="crm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resolution-title"
          >
            <header>
              <div>
                <span className="crm-eyebrow">Control humano</span>
                <h2 id="resolution-title">Finalizar atención</h2>
              </div>
              <button
                type="button"
                className="crm-icon-button"
                onClick={() => setResolutionOpen(false)}
                aria-label="Cerrar"
              >
                <X size={19} />
              </button>
            </header>
            <form onSubmit={resolveHandoff}>
              <div className="crm-resolution-options">
                {RESOLUTION_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  return (
                    <label
                      key={option.value}
                      className={resolutionAction === option.value ? "is-selected" : ""}
                    >
                      <input
                        type="radio"
                        name="resolutionAction"
                        value={option.value}
                        checked={resolutionAction === option.value}
                        onChange={() => setResolutionAction(option.value)}
                      />
                      <Icon size={19} />
                      <span><strong>{option.label}</strong><small>{option.description}</small></span>
                    </label>
                  );
                })}
              </div>
              <label className="crm-resolution-note">
                <span>Resumen de la atención</span>
                <textarea
                  value={resolutionText}
                  onChange={(event) => setResolutionText(event.target.value)}
                  placeholder="Describe qué se acordó con el cliente…"
                  maxLength={2000}
                  required
                  rows={4}
                />
              </label>
              <footer>
                <button
                  type="button"
                  className="crm-button is-secondary"
                  onClick={() => setResolutionOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="crm-button is-primary"
                  disabled={actionLoading || !resolutionText.trim()}
                >
                  {actionLoading ? "Guardando…" : "Confirmar acción"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      <Toast
        message={toast?.message}
        tone={toast?.tone}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
