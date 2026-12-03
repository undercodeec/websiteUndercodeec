"use client";

import { useEffect, useRef } from "react";
import "../../../public/landing-primary/css/hero-particles.css";

const SCRIPT_URL = "/landing-primary/js/home-hero-particles.js?v=20261202-particle-fidelity";

export default function HeroParticles() {
  const clipRef = useRef(null);

  useEffect(() => {
    const clip = clipRef.current;
    const hero = clip?.parentElement;
    if (!hero) return undefined;
    const mobileMedia = window.matchMedia("(max-width: 767px)");
    const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

    let cancelled = false;
    let dispose = () => {};
    let frame = 0;
    let idle = 0;
    let timer = 0;
    let loader = null;
    let retries = 0;
    const mount = () => {
      if (!cancelled && !mobileMedia.matches && window.mountHeroParticles) {
        dispose = window.mountHeroParticles(hero, clip);
      }
    };

    const start = () => {
      if (cancelled || mobileMedia.matches || reducedMedia.matches) return;
      if (window.mountHeroParticles) {
        mount();
        return;
      }
      let script = document.querySelector('script[data-hero-particles-loader]');
      if (!script) {
        script = document.createElement("script");
        script.src = retries ? `${SCRIPT_URL}&retry=1` : SCRIPT_URL;
        script.dataset.heroParticlesLoader = "true";
        // Remove failed loaders even when this instance stops listening on mobile.
        script.addEventListener("error", () => script.remove(), { once: true });
        document.head.append(script);
      }
      loader = script;
      script.addEventListener("load", mount, { once: true });
      script.addEventListener("error", onLoadError, { once: true });
    };

    const onLoadError = () => {
      loader?.removeEventListener("load", mount);
      loader?.remove();
      loader = null;
      // Retry a transient script/network failure once; the CSS grid remains visible otherwise.
      if (!cancelled && !mobileMedia.matches && !reducedMedia.matches && retries++ === 0) {
        timer = window.setTimeout(start, 1000);
      }
    };

    const stop = () => {
      window.cancelAnimationFrame(frame);
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
      loader?.removeEventListener("load", mount);
      loader?.removeEventListener("error", onLoadError);
      dispose();
      dispose = () => {};
    };

    const schedule = () => {
      // Paint the heading and controls before downloading the decorative engine.
      frame = window.requestAnimationFrame(() => {
        if ("requestIdleCallback" in window) {
          idle = window.requestIdleCallback(start, { timeout: 1600 });
        } else {
          timer = window.setTimeout(start, 250);
        }
      });
    };
    const onMediaChange = () => {
      if (mobileMedia.matches || reducedMedia.matches) stop();
      else schedule();
    };
    mobileMedia.addEventListener("change", onMediaChange);
    reducedMedia.addEventListener("change", onMediaChange);
    if (!mobileMedia.matches && !reducedMedia.matches) schedule();

    return () => {
      cancelled = true;
      mobileMedia.removeEventListener("change", onMediaChange);
      reducedMedia.removeEventListener("change", onMediaChange);
      stop();
    };
  }, []);

  return (
    <>
      <div ref={clipRef} className="hero-particles" aria-hidden="true">
        <div className="webgpu-container" />
      </div>
      <div className="mobile-hero-grid" aria-hidden="true">
        <div className="mobile-hero-grid__layer mobile-hero-grid__layer--base" />
        <div className="mobile-hero-grid__layer mobile-hero-grid__layer--offset" />
        <span className="mobile-hero-grid__cell mobile-hero-grid__cell--one" />
        <span className="mobile-hero-grid__cell mobile-hero-grid__cell--two" />
        <span className="mobile-hero-grid__cell mobile-hero-grid__cell--three" />
        <span className="mobile-hero-grid__cell mobile-hero-grid__cell--four" />
      </div>
    </>
  );
}
