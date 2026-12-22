"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import styles from "./LandingText.module.css";

export type LandingTextPart = string | { text: string; accent?: boolean };

type LandingTextProps = {
  text?: string;
  parts?: LandingTextPart[];
  mode?: "words" | "chars";
  /** Seconds for the word reveal; the character reveal matches the home hero at 1s. */
  duration?: number;
  className?: string;
  staticText?: boolean;
};

type Token =
  | { kind: "space" }
  | { kind: "word"; word: string; accent: boolean };

function tokenize(parts: LandingTextPart[]): Token[] {
  const tokens: Token[] = [];
  parts.forEach((part) => {
    const value = typeof part === "string" ? part : part.text;
    const accent = typeof part === "string" ? false : Boolean(part.accent);
    value.split(/(\s+)/).forEach((chunk) => {
      if (!chunk) return;
      if (/^\s+$/.test(chunk)) tokens.push({ kind: "space" });
      else tokens.push({ kind: "word", word: chunk, accent });
    });
  });
  return tokens;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Text motion taken from the active home:
 * - hero text rolls in by character from below its clip mask (1s, .76/0/.24/1, 25ms random stagger);
 * - scroll text rolls in by word from above its clip mask (2s, power4.inOut, 50ms random stagger);
 * - each block plays its entrance once when it reaches the top 80% of the viewport.
 */
export default function LandingText({
  text = "",
  parts,
  mode = "words",
  duration = 2,
  className,
  staticText = false,
}: LandingTextProps) {
  const root = useRef<HTMLSpanElement>(null);
  const source = parts ?? [text];
  const plain = source.map((part) => (typeof part === "string" ? part : part.text)).join("");
  const tokens = tokenize(source);

  useIsomorphicLayoutEffect(() => {
    if (staticText) return;
    const node = root.current;
    if (!node) return;
    const units = Array.from(node.querySelectorAll<HTMLElement>("[data-text-unit]"));
    if (!units.length) return;

    const order = units.map((_, index) => index);
    for (let index = order.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
    }
    const step = mode === "chars" ? 25 : 50;
    order.forEach((unitIndex, sequence) => {
      units[unitIndex].style.setProperty("--enter-delay", `${sequence * step}ms`);
    });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      node.setAttribute("data-visible", "");
    };
    const observer = !reduced.matches && typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            show();
            observer?.disconnect();
          }
        }, { rootMargin: "0px 0px -20% 0px", threshold: 0 })
      : null;

    if (!observer) show();
    else if (node.getBoundingClientRect().top < window.innerHeight * 0.8) show();
    else observer.observe(node);

    node.setAttribute("data-ready", "");

    const onPreferenceChange = () => {
      if (reduced.matches) show();
    };
    reduced.addEventListener("change", onPreferenceChange);

    return () => {
      observer?.disconnect();
      reduced.removeEventListener("change", onPreferenceChange);
      node.removeAttribute("data-ready");
      node.removeAttribute("data-visible");
    };
  }, [mode, plain, staticText]);

  return <span
    ref={root}
    className={`${styles.text}${className ? ` ${className}` : ""}`}
    data-landing-text
    data-text-mode={mode}
    style={{ "--enter-duration": `${duration}s` } as React.CSSProperties}
  >
    <span className={styles.srOnly}>{plain}</span>
    <span aria-hidden="true">
      {tokens.map((token, tokenIndex) => {
        if (token.kind === "space") return " ";
        if (mode === "words") return <span
          key={tokenIndex}
          className={styles.wordClip}
          data-accent={token.accent ? "" : undefined}
        >
          <span className={styles.unit} data-text-unit>{token.word}</span>
        </span>;
        return <span key={tokenIndex} className={styles.word} data-accent={token.accent ? "" : undefined}>
          {Array.from(token.word).map((character, characterIndex) => <span key={characterIndex} className={styles.charClip}>
            <span className={styles.unit} data-text-unit>{character}</span>
          </span>)}
        </span>;
      })}
    </span>
  </span>;
}
