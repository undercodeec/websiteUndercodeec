"use client";

import { useEffect, useRef } from "react";
import styles from "./HeaderAnimatedText.module.css";

/** Home navigation rolls individual letters upward in a random stagger. */
export default function HeaderAnimatedText({ text }: { text: string }) {
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const characters = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-nav-character]") ?? []);
    const order = characters.map((_, index) => index);
    for (let index = order.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
    }
    order.forEach((index, sequence) => characters[index].style.setProperty("--nav-delay", `${sequence * 30}ms`));
  }, [text]);

  return <span ref={root} className={styles.text}>
    <span className={styles.srOnly}>{text}</span>
    <span aria-hidden="true">{text.split(/(\s+)/).map((word, wordIndex) => /^\s+$/.test(word) ? word :
      <span className={styles.word} key={wordIndex}>{Array.from(word).map((character, index) =>
        <span className={styles.clip} key={index}><span className={styles.character} data-nav-character>{character}<span className={styles.copy}>{character}</span></span></span>
      )}</span>
    )}</span>
  </span>;
}
