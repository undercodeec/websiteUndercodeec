"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import LandingText from "./LandingText";
import HeaderAnimatedText from "./HeaderAnimatedText";
import {
  ArrowRight, ArrowUpRight, Globe2, Layers3, Mouse, Play,
  Megaphone, Menu, Smartphone, X,
} from "lucide-react";
import styles from "./LandingPage.module.css";
import heroStyles from "./HeroReference.module.css";
import servicesStyles from "./ServicesIntro.module.css";
import FooterReference from "./FooterReference";
import LandingChat from "./LandingChat";
import LandingContactForm from "./LandingContactForm";
import TestimonialsSection from "./TestimonialsSection";
import "./LandingEntrance.module.css";

const cases = [
  {
    id: "web", title: "Desarrollo Web", description: "Creamos sitios y tiendas online que hacen que tu marca se vea, se entienda y se recuerde.",
    href: "/servicios", label: "Diseño web y e-commerce", icon: Globe2,
    preview: "web", accent: "pink",
  },
  {
    id: "software", title: "Software a Medida", description: "Software a medida para organizar procesos, equipos y oportunidades en un solo lugar.",
    href: "/software-para-tu-negocio", label: "CRM, ERP y automatización", icon: Layers3,
    preview: "software", accent: "yellow",
  },
  {
    id: "apps", title: "Aplicaciones Móviles", description: "Aplicaciones móviles pensadas para crear conexiones reales con las personas.",
    href: "/aplicaciones-moviles", label: "Aplicaciones móviles", icon: Smartphone,
    preview: "apps", accent: "cyan",
  },
  {
    id: "marketing", title: "SEO y SEM", description: "Mejoramos tu presencia en buscadores con posicionamiento SEO y campañas digitales.",
    href: "/marketing-para-tu-negocio", label: "SEO y SEM", icon: Globe2,
    preview: "marketing", accent: "purple",
  },
  {
    id: "hosting", title: "Marketing para tu Negocio", description: "Creamos estrategias y campañas digitales para conectar tu marca con más personas.",
    href: "/marketing-para-tu-negocio", label: "Marketing para tu negocio", icon: Megaphone,
    preview: "marketing", accent: "orange",
  },
] as const;

// Keep the active card visible on shorter screens while retaining the stack.
const caseStackStep = () => Math.max(0, Math.min(97, (window.innerHeight - 620) / 4));

/* ══════════════════════════════════════════════════════════════════════════
   ESCENA "MANIFESTO" — AJUSTES EDITABLES
   --------------------------------------------------------------------------
   La estatua (Atlas_0001.png) y el bloque de texto (.manifestoInner) viajan
   juntos: la estatua entra primero desde la izquierda y el div es arrastrado
   justo detrás, pegado a la zona de las cuerdas. Al final salen por la
   derecha en el mismo orden y después sube "nosotros" (.story).

   · Para que el recorrido sea más lento/suave: sube la altura de
     `.manifestoScroll` en LandingPage.module.css (p. ej. 460svh → 560svh).
   · Para mover la posición del div respecto a la estatua: edita los valores
     de abajo (divGapVw, divOffsetYVh y divTiltDeg).
   ══════════════════════════════════════════════════════════════════════════ */
const manifestoScene = {
  /** Separación horizontal entre el borde derecho del div y el borde
   *  izquierdo visible de la estatua (la zona de las cuerdas), en % del
   *  ancho de pantalla (vw).
   *  0  = pegado a la estatua · valores mayores = más separado a la izquierda
   *  negativo = lo acerca/solapa un poco con la estatua. */
  divGapVw: 2,
  /** POSICIÓN PERSONALIZADA DE LA ESTATUA (Atlas):
   *  Avance extra de la estatua respecto al div, en % del ancho de pantalla
   *  (vw). 0 = van pegados según divGapVw · positivo = la estatua va más
   *  adelantada a la derecha · negativo = la estatua se acerca al div. */
  imageLeadVw: -23,
  /** Posición vertical del centro de la estatua respecto al centro de la
   *  sección, en % de la altura (svh). Positivo = baja · negativo = sube.
   *  (P. ej. -8 la sube un 8% de la pantalla.) */
  imageOffsetYVh: 8,
  /** Escala de la estatua (1 = tamaño natural según el alto de la sección,
   *  definido con .manifestoImage en el CSS). */
  imageScale: 1,
  /** "ASOMO" DE ENTRADA: cuánto se asoma la estatua por el costado
   *  izquierdo al llegar a la sección, en % del ancho de pantalla (vw),
   *  antes de que el usuario empiece a bajar. 0 = entra desde fuera. */
  entryPeekVw: 12,
  /** Cuánto scroll (0–1) debe hacer el usuario antes de que se oculte
   * el icono de mouse "Desliza". */
  hintFadeProgress: 0.05,
  /** Posición vertical del centro del div respecto al centro de la estatua,
   *  en % de la altura de la sección (svh). Positivo = hacia abajo. */
  divOffsetYVh: 0,
  /** Inclinación (grados) que va tomando el div mientras lo arrastran. */
  divTiltDeg: 1,
  /** Punto del scroll (0–1) en que estatua y div terminan de salir por la derecha. */
  travelEnd: 0.78,
  /** Tramo del scroll (0–1) en que "nosotros" sube tras la salida. */
  liftStart: 0.8,
  liftEnd: 0.96,
  /** Silueta visible dentro del lienzo 1920×1080 (solo cambia si cambia la imagen). */
  silhouetteLeft: 0.0292,
  silhouetteRight: 0.6875,
  canvasAspect: 16 / 9,
} as const;

function ArrowLink({ href, children, light = false, reveal = true }: { href: string; children: string; light?: boolean; reveal?: boolean }) {
  return <Link href={href} className={`${styles.action} ${light ? styles.actionLight : ""}`} data-reveal-item={reveal ? "" : undefined}><LandingText text={children} mode="words" duration={1} /><ArrowRight size={18} aria-hidden="true" /></Link>;
}

function Preview({ kind }: { kind: (typeof cases)[number]["preview"] }) {
  if (kind === "apps") return (
    <div className={styles.phone} aria-hidden="true">
      <div className={styles.phoneTop}><span>9:41</span><span>●●●</span></div>
      <div className={styles.phoneHello}>TU MARCA<br />EN MOVIMIENTO<span aria-hidden="true" /></div>
      <div className={styles.phoneImage} />
      <div className={styles.phoneTabs}><span>Inicio</span><span>Explorar</span><span>Perfil</span></div>
    </div>
  );

  return <div className={styles.mockWindow} aria-hidden="true">
    <div className={styles.mockTop}><span className={styles.mockDots}>● ● ●</span><span>undercode / {kind}</span><span>↗</span></div>
    {kind === "web" && <div className={styles.webMock}><span>ESTUDIO DIGITAL / 001</span><strong>UNA IDEA.<br /><i>INFINITAS</i><br />FORMAS.</strong><div className={styles.webMockCta}>DESCUBRE MÁS <ArrowUpRight size={15} /></div><span className={styles.webMockSun} aria-hidden="true" /></div>}
    {kind === "software" && <div className={styles.softwareMock}><div className={styles.mockSidebar}><span className={styles.mockSidebarLogo} aria-hidden="true" /><span>◫</span><span>◉</span><span>▦</span></div><div className={styles.softwareContent}><small>Panel general / Tu negocio</small><b>Todo conectado.</b><div className={styles.metricRow}><div><small>PROYECTOS</small><strong>En marcha ↗</strong></div><div><small>CONTACTOS</small><strong>En un lugar ↗</strong></div></div><div className={styles.mockBars}><span /><span /><span /><span /><span /><span /><span /></div></div></div>}
    {kind === "marketing" && <div className={styles.marketingMock}><span>ESTRATEGIA / ALCANCE / CRECIMIENTO</span><b>De una idea a<br />muchas miradas.</b><div className={styles.marketingChart}><span /><span /><span /><span /><span /><span /><span /><span /></div><div className={styles.marketingFoot}>CONTENIDO · SEO · CAMPAÑAS ↗</div></div>}
  </div>;
}

function SoftwareVideoPreview() {
  const [showEmbed, setShowEmbed] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setShowEmbed(!reduced.matches);
    update();
    reduced.addEventListener("change", update);
    return () => reduced.removeEventListener("change", update);
  }, []);

  return <div className={styles.socialPreview} aria-label="Publicación de TikTok de software a medida de Undercode">
    {!showEmbed && <Preview kind="software" />}
    {showEmbed && <iframe className={styles.casePreviewEmbed} src="https://www.tiktok.com/player/v1/7722222847086562580?embed_from=webapp_share&music_info=1&description=1&autoplay=1&muted=1" width="325" height="578" title="Crear una aplicación con inteligencia artificial para tu negocio — Undercode en TikTok" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share" allowFullScreen />}
  </div>;
}

export default function LandingExperience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeCase, setActiveCase] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    // The activated button is removed on play; restore focus after its click finishes.
    const frame = requestAnimationFrame(() => videoRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  useEffect(() => {
    if (!menuOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); menuButtonRef.current?.focus(); }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [menuOpen]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const hero = root.querySelector<HTMLElement>("[data-hero]");
    const heroArtwork = hero?.querySelector<HTMLElement>("[data-hero-artwork]");
    const cards = [...root.querySelectorAll<HTMLElement>("[data-case]")];
    const manifestoWrap = root.querySelector<HTMLElement>("[data-manifesto-wrap]");
    const manifesto = manifestoWrap?.querySelector<HTMLElement>("[data-manifesto]");
    const manifestoImage = manifesto?.querySelector<HTMLImageElement>("img");
    const manifestoInner = manifesto?.querySelector<HTMLElement>("[data-manifesto-inner]");
    const scrollHint = manifesto?.querySelector<HTMLElement>("[data-scroll-hint]");
    const story = root.querySelector<HTMLElement>("[data-story]");
    const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
    const smoothstep = (value: number) => value * value * (3 - 2 * value);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const actions = hero?.querySelector<HTMLElement>("[data-hero-actions]");
        // The inline chat lives inside the hero actions; keep it interactive while open.
        const chatActive = Boolean(actions?.querySelector("[data-chat-active]"));
        if (actions) actions.inert = !chatActive && !reduced.matches && y >= 390;
        if (hero && !reduced.matches) {
          hero.style.setProperty("--hero-shift", `${Math.min(225, Math.max(0, y - 40))}px`);
          hero.style.setProperty("--hero-title-opacity", String(1 - .7 * Math.min(1, Math.max(0, (y - 400) / 200))));
          hero.style.setProperty("--hero-description-opacity", String(1 - Math.min(1, Math.max(0, (y - 120) / 150))));
          hero.style.setProperty("--hero-action-opacity", chatActive ? "1" : String(1 - Math.min(1, Math.max(0, (y - 260) / 130))));
          const rawWidgetShift = y <= 200 ? y * 1.24 : 248 + (y - 200) * .935;
          let widgetShift = Math.min(435, Math.max(0, rawWidgetShift));
          if (heroArtwork && window.innerWidth <= 760) {
            // On mobile the portrait is narrower than the desktop one. Limit its
            // rise so the feet always overlap the next marquee section by 30px
            // instead of leaving an empty gap above it.
            const artworkTop = parseFloat(getComputedStyle(heroArtwork).top) || 0;
            const availableRise = Math.max(0, artworkTop + heroArtwork.offsetHeight - hero.offsetHeight - 30);
            widgetShift *= Math.min(1, availableRise / 435);
          }
          hero.style.setProperty("--widget-shift", `${widgetShift}px`);
          hero.style.setProperty("--widget-opacity", String(1 - .7 * Math.min(1, Math.max(0, (y - 400) / 200))));
        }
        if (manifestoWrap && manifesto && manifestoImage && manifestoInner && story) {
          if (reduced.matches) {
            manifestoImage.style.transform = "";
            manifestoInner.style.transform = "";
            manifestoInner.style.opacity = "";
            story.style.transform = "";
            if (scrollHint) scrollHint.style.opacity = "";
          } else {
            const distance = Math.max(1, manifestoWrap.offsetHeight - manifesto.offsetHeight);
            const progress = clamp01(-manifestoWrap.getBoundingClientRect().top / distance);
            const viewportWidth = window.innerWidth;
            const imageWidth = manifestoImage.offsetWidth || manifestoImage.offsetHeight * manifestoScene.canvasAspect;
            const silLeft = imageWidth * manifestoScene.silhouetteLeft;
            const silRight = imageWidth * manifestoScene.silhouetteRight;
            const margin = viewportWidth * 0.03;
            const gap = (viewportWidth * manifestoScene.divGapVw) / 100;
            const divWidth = manifestoInner.offsetWidth;
            const divHeight = manifestoInner.offsetHeight;

            // Estatua + div viajan como un solo grupo: la estatua lidera y el div va detrás.
            const travel = clamp01(progress / manifestoScene.travelEnd);
            const imageLead = (viewportWidth * manifestoScene.imageLeadVw) / 100;
            const imageOffsetY = (manifesto.offsetHeight * manifestoScene.imageOffsetYVh) / 100;
            // Al llegar a la sección la estatua asoma un poco por la izquierda.
            // El asomo es el visible real en pantalla (independiente de imageLead).
            const peekPx = (viewportWidth * manifestoScene.entryPeekVw) / 100;
            const imageStart = peekPx - silRight;
            const imageEnd = viewportWidth + margin + gap + divWidth - silLeft;
            const imageX = imageStart + (imageEnd - imageStart) * travel;
            manifestoImage.style.transform = `translate3d(${imageX.toFixed(2)}px, calc(-50% + ${imageOffsetY.toFixed(2)}px), 0) scale(${manifestoScene.imageScale})`;

            // El div queda anclado al recorrido base de la estatua (las cuerdas);
            // imageLead desplaza la imagen respecto al div sin mover el ancla.
            const statueLeft = imageX + silLeft - imageLead;
            const divCenterX = statueLeft - gap - divWidth / 2;
            const divNaturalCenterX = manifestoInner.offsetLeft + divWidth / 2;
            const divCenterY = manifesto.offsetHeight / 2 + (manifesto.offsetHeight * manifestoScene.divOffsetYVh) / 100;
            const divNaturalCenterY = manifestoInner.offsetTop + divHeight / 2;
            const innerX = divCenterX - divNaturalCenterX;
            const innerY = divCenterY - divNaturalCenterY;
            manifestoInner.style.transform = `translate3d(${innerX.toFixed(2)}px, ${innerY.toFixed(2)}px, 0) rotate(${(manifestoScene.divTiltDeg * travel).toFixed(3)}deg)`;

            // Tras salir estatua y div, "nosotros" se eleva sobre la escena fijada.
            const lift = smoothstep(clamp01((progress - manifestoScene.liftStart) / (manifestoScene.liftEnd - manifestoScene.liftStart)));
            const naturalTop = (1 - progress) * distance;
            const hideOffset = Math.max(0, manifesto.offsetHeight - naturalTop);
            const storyY = hideOffset * (1 - lift);
            story.style.transform = storyY > 0.5 ? `translate3d(0, ${storyY.toFixed(2)}px, 0)` : "";
            // El icono "Desliza" se desvanece en cuanto el usuario empieza a bajar.
            if (scrollHint) scrollHint.style.opacity = progress > manifestoScene.hintFadeProgress ? "0" : "";
          }
        }
        let current = 0;
        cards.forEach((card, index) => {
          const sticky = window.innerWidth > 1024;
          const threshold = sticky ? 90 + caseStackStep() * index + 3 : window.innerHeight * .45;
          if (card.getBoundingClientRect().top <= threshold) current = index;
        });
        setActiveCase((previous) => previous === current ? previous : current);
      });
    };
    const onMotionChange = () => {
      onScroll();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    reduced.addEventListener("change", onMotionChange);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      reduced.removeEventListener("change", onMotionChange);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>("[data-reveal-item]")];
    const siblings = new Map<HTMLElement, HTMLElement[]>();
    items.forEach((item) => {
      const parent = item.parentElement;
      if (!parent) return;
      siblings.set(parent, [...(siblings.get(parent) ?? []), item]);
    });
    siblings.forEach((group) => {
      group.forEach((item, index) => item.style.setProperty("--reveal-order", String(index)));
    });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const show = (item: HTMLElement) => item.setAttribute("data-visible", "");
    if (reduced.matches || typeof IntersectionObserver === "undefined") {
      items.forEach(show);
      return () => items.forEach((item) => item.removeAttribute("data-visible"));
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const target = entry.target as HTMLElement;
        if (target.hasAttribute("data-reveal-group")) {
          target.querySelectorAll<HTMLElement>("[data-reveal-item]").forEach(show);
        } else {
          show(target);
        }
        observer.unobserve(target);
      });
    }, { rootMargin: "0px 0px -20% 0px", threshold: 0 });
    const frame = requestAnimationFrame(() => {
      const groups = new Set<HTMLElement>();
      items.forEach((item) => {
        // Items inside a moving group (the marquee) are revealed by the group's
        // own position so horizontally offscreen pills animate with the set.
        const group = item.closest<HTMLElement>("[data-reveal-group]");
        if (group) {
          groups.add(group);
          return;
        }
        if (item.getBoundingClientRect().bottom < 0) show(item);
        else observer.observe(item);
      });
      groups.forEach((group) => {
        if (group.getBoundingClientRect().bottom < 0) {
          group.querySelectorAll<HTMLElement>("[data-reveal-item]").forEach(show);
        } else {
          observer.observe(group);
        }
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      items.forEach((item) => {
        item.removeAttribute("data-visible");
        item.style.removeProperty("--reveal-order");
      });
    };
  }, []);

  const goToCase = (event: React.MouseEvent<HTMLAnchorElement>, index: number, id: string) => {
    event.preventDefault();
    const card = document.getElementById(`caso-${id}`);
    const list = card?.parentElement;
    if (!card || !list) return;
    // Use the normal-flow position, not getBoundingClientRect() on a sticky card:
    // that rect is fixed once stacked and cannot navigate back to earlier cards.
    const flowTop = list.getBoundingClientRect().top + window.scrollY + Array.from(list.children)
      .slice(0, index).reduce((sum, item) => sum + (item as HTMLElement).offsetHeight, 0);
    const offset = window.innerWidth > 1024 ? 90 + caseStackStep() * index : 90;
    let targetTop = flowTop - offset;
    // In a short desktop window the last sticky card can release at the end of
    // the list; scroll far enough to reveal its action rather than stop below it.
    if (window.innerWidth > 1024 && index === list.children.length - 1) {
      const link = card.querySelector<HTMLAnchorElement>("a");
      if (link) {
        const actionBottom = link.getBoundingClientRect().bottom - card.getBoundingClientRect().top;
        targetTop = Math.max(targetTop, flowTop - (window.innerHeight - actionBottom - 16));
      }
    }
    window.history.replaceState(null, "", `#caso-${id}`);
    setActiveCase(index);
    window.scrollTo({ top: targetTop, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  const revealFocusedCase = (event: React.FocusEvent<HTMLAnchorElement>, index: number) => {
    if (window.innerWidth <= 1024 || activeCase === index) return;
    const card = event.currentTarget.closest<HTMLElement>("[data-case]");
    const list = card?.parentElement;
    if (!card || !list) return;
    const flowTop = list.getBoundingClientRect().top + window.scrollY + Array.from(list.children)
      .slice(0, index).reduce((sum, item) => sum + (item as HTMLElement).offsetHeight, 0);
    setActiveCase(index);
    window.scrollTo({ top: flowTop - (90 + caseStackStep() * index), behavior: "instant" });
  };

  return <div ref={rootRef} className={styles.page} data-landing-page data-primary-page>
    <a className={styles.skip} href="#contenido">Saltar al contenido</a>
    <header className={styles.header}>
      <nav className={styles.nav} aria-label="Navegación principal">
        <a href="#inicio" className={styles.brand} aria-label="Undercode — inicio" onClick={() => setMenuOpen(false)}><Image src="/assets/img/undercode-logo.png" width={34} height={34} alt="" priority /><strong>undercode<span>.</span></strong></a>
        <div className={`${styles.navLinks} ${menuOpen ? styles.navLinksOpen : ""}`} id="landing-menu">
          <a href="#servicios" onClick={() => setMenuOpen(false)}><HeaderAnimatedText text="Servicios" /></a>
          <a href="#soluciones" onClick={() => setMenuOpen(false)}><HeaderAnimatedText text="Soluciones" /></a>
          <a href="#nosotros" onClick={() => setMenuOpen(false)}><HeaderAnimatedText text="Nosotros" /></a>
        </div>
        <div className={styles.navEnd}><a href="#hablemos" className={styles.navCta} data-reveal-item><HeaderAnimatedText text="Hablemos" /> <ArrowRight size={18} aria-hidden="true" /></a><button ref={menuButtonRef} type="button" className={styles.menuToggle} onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={menuOpen} aria-controls="landing-menu">{menuOpen ? <X /> : <Menu />}</button></div>
      </nav>
    </header>

    <main id="contenido">
      <div className={`${styles.heroScroll} ${heroStyles.scroll}`}>
        <section id="inicio" className={`${styles.hero} ${heroStyles.hero}`} data-hero aria-labelledby="landing-title">
          <div className={`${styles.heroGrid} ${heroStyles.grid}`} aria-hidden="true" />
          <div className={`${styles.heroContent} ${heroStyles.content}`}>
            <p className={`${styles.heroEyebrow} ${heroStyles.eyebrow}`}><LandingText text="ESTRATEGIA / DISEÑO / TECNOLOGÍA" mode="words" duration={1} /></p>
            <h1 id="landing-title"><LandingText text="Ideas que impulsan." mode="chars" /><br /><span className={styles.heroAccent}><LandingText text="Negocios que avanzan." mode="chars" /></span></h1>
            <p className={heroStyles.description}><LandingText text="Diseñamos sitios web, aplicaciones, software y estrategias digitales que conectan tu marca con nuevas oportunidades." mode="words" duration={1} /></p>
            <div className={styles.heroActions} data-hero-actions><LandingChat /></div>
          </div>
          <div className={heroStyles.artwork} data-hero-artwork aria-hidden="true">
            <Image src="/assets/img/landing/atlas.png" alt="" width={1664} height={2496} sizes="(max-width: 760px) 100vw, (max-width: 1200px) 60vw, 720px" />
          </div>
        </section>
      </div>

      <section className={styles.marquee} aria-label="Especialidades de Undercode" tabIndex={0} data-reveal-group><div className={styles.marqueeTrack}>
        {[0, 1].map((copy) => <div className={styles.marqueeSet} key={copy} aria-hidden={copy === 1}>
          {(["Diseño web", "Software", "Apps móviles", "Marketing digital", "Hosting"] as const).map((item) => <span className={styles.marqueePill} key={item} data-reveal-item>{item}<span className={styles.marqueeStar} aria-hidden="true" /></span>)}
        </div>)}
      </div></section>

      <section id="servicios" className={servicesStyles.section} aria-labelledby="services-intro-title">
        <div className={servicesStyles.layout}>
          <div className={servicesStyles.copy}>
            <p className={servicesStyles.eyebrow}><LandingText text="DE LA IDEA A LO POSIBLE / UNDERCODE" mode="words" duration={1} /></p>
            <h2 id="services-intro-title"><LandingText parts={["Una idea puede ", { text: "cambiarlo todo.", accent: true }]} mode="words" /></h2>
            <p className={servicesStyles.description}><LandingText text="Toda gran solución comienza con una pregunta, una necesidad o un sueño. Unimos creatividad y tecnología para darle forma y convertirla en algo que las personas puedan vivir." mode="words" duration={1} /></p>
          </div>
          <div className={servicesStyles.art} data-reveal-item aria-hidden="true"><Image src="/assets/img/landing/idea-amarilla-mujer-cursor-3d.png" alt="" width={1671} height={941} sizes="(max-width: 760px) 100vw, 55vw" /></div>
        </div>
        <ul className={servicesStyles.steps} aria-label="De la idea a la experiencia digital">
          <li><span className={servicesStyles.stepNumber}><LandingText text="01" mode="words" duration={1} /></span><strong><LandingText text="Imaginar" mode="words" duration={1} /></strong><p><LandingText text="Encontramos posibilidades en cada idea." mode="words" duration={1} /></p></li>
          <li><span className={servicesStyles.stepNumber}><LandingText text="02" mode="words" duration={1} /></span><strong><LandingText text="Diseñar" mode="words" duration={1} /></strong><p><LandingText text="Les damos forma pensando en las personas." mode="words" duration={1} /></p></li>
          <li><span className={servicesStyles.stepNumber}><LandingText text="03" mode="words" duration={1} /></span><strong><LandingText text="Construir" mode="words" duration={1} /></strong><p><LandingText text="Las llevamos al mundo digital." mode="words" duration={1} /></p></li>
          <li><span className={servicesStyles.stepNumber}><LandingText text="04" mode="words" duration={1} /></span><strong><LandingText text="Evolucionar" mode="words" duration={1} /></strong><p><LandingText text="Las acompañamos en cada nueva etapa." mode="words" duration={1} /></p></li>
        </ul>
      </section>

      <section id="soluciones" className={styles.cases} aria-labelledby="cases-title">
        <div className={styles.caseLayout}>
          <div className={styles.caseAside}><div className={styles.caseAsideInner}><p className={styles.kicker}><LandingText text="LO QUE HACEMOS / 01—05" mode="words" duration={1} /></p><h2 id="cases-title"><LandingText text="Soluciones para cada momento de tu negocio." mode="words" /></h2><div className={styles.tabs} role="group" aria-label="Ir a una solución">{cases.map((item, index) => <a href={`#caso-${item.id}`} key={item.id} data-reveal-item onClick={(event) => goToCase(event, index, item.id)} className={activeCase === index ? styles.tabActive : ""} aria-label={`Ir a ${item.label}`} aria-current={activeCase === index ? "location" : undefined}><LandingText text={String(index + 1).padStart(2, "0")} mode="words" duration={1} /></a>)}</div></div></div>
          <div className={styles.caseList}>{cases.map((item, index) => { const Icon = item.icon; return <article key={item.id} data-case data-current={activeCase === index ? "true" : undefined} id={`caso-${item.id}`} className={`${styles.caseCard} ${styles[`case${item.accent.charAt(0).toUpperCase()}${item.accent.slice(1)}`]}`} style={{ "--index": index } as React.CSSProperties}>
            <div className={styles.caseTitle}><span className={styles.caseIcon} data-reveal-item><Icon size={22} aria-hidden="true" /></span><h3><LandingText text={item.title} mode="words" duration={1} /></h3></div>
            <div className={styles.caseBody}><div className={styles.caseDescription}><p><LandingText text={item.description} mode="words" duration={1} /></p><Link href={item.href} className={styles.learnLink} data-reveal-item onFocus={(event) => revealFocusedCase(event, index)}><LandingText text="Conoce más" mode="words" duration={1} /><ArrowRight size={18} aria-hidden="true" /></Link></div><div className={styles.casePreview} data-reveal-item>{item.id === "software" ? <SoftwareVideoPreview /> : <Preview kind={item.preview} />}</div></div>
          </article>; })}</div>
        </div>
      </section>

      <div className={styles.manifestoScroll} data-manifesto-wrap>
        <section className={styles.manifesto} data-manifesto data-reveal aria-labelledby="manifesto-title">
          <Image className={styles.manifestoImage} src="/assets/img/landing/Atlas_0001.png" alt="" width={1920} height={1080} sizes="(max-width: 760px) 170vw, 1600px" aria-hidden="true" />
          <div className={styles.manifestoInner} data-manifesto-inner><p className={styles.kicker}><LandingText text="UNA IDEA. MUCHAS FORMAS DE HACERLA REALIDAD." mode="words" duration={1} staticText /></p><h2 id="manifesto-title"><LandingText parts={["No solo hacemos cosas digitales. ", { text: "Hacemos que las ideas se muevan.", accent: true }]} mode="words" staticText /></h2></div>
          <div className={styles.scrollHint} data-scroll-hint aria-hidden="true"><Mouse size={34} strokeWidth={1.4} /><span className={styles.scrollHintWheel} /><span className={styles.scrollHintLabel}>Desliza</span></div>
        </section>
      </div>

      <section id="nosotros" className={styles.story} data-story aria-labelledby="story-title">
        <div className={styles.storyPreview} data-reveal-item>
          {playing ? <video ref={videoRef} tabIndex={0} className={styles.storyVideo} src="/assets/img/video/video-undercode-ec-1.mp4" controls autoPlay playsInline preload="none" aria-label="Presentación de Undercode" /> : <><span className={styles.storyGrid} aria-hidden="true" /><button type="button" className={styles.storyPlay} onClick={() => setPlaying(true)} aria-label="Reproducir presentación de Undercode"><Play size={27} fill="currentColor" aria-hidden="true" /></button><span><LandingText text="IDEAS DIGITALES HECHAS PARA AVANZAR" mode="words" duration={1} /></span></>}
        </div>
        <div><p className={styles.kicker}><LandingText text="CONOCE NUESTRA HISTORIA" mode="words" duration={1} /></p><h2 id="story-title"><LandingText text="Personas detrás de cada idea." mode="words" /></h2><p><LandingText text="Somos un equipo que une creatividad y tecnología para llevar proyectos del papel al mundo real." mode="words" duration={1} /></p><ArrowLink href="/nuestra-trayectoria">Nuestra trayectoria</ArrowLink></div>
      </section>

      <TestimonialsSection />

      <section id="hablemos" className={styles.finalCta} data-reveal><p className={styles.kicker}><LandingText text="TU PRÓXIMO PASO EMPIEZA AQUÍ" mode="words" duration={1} /></p><h2><LandingText parts={["Hagamos que ", { text: "pase.", accent: true }]} mode="words" /></h2><p><LandingText text="Tu idea merece más que quedarse en una idea." mode="words" duration={1} /></p><LandingContactForm /></section>
    </main>
    <FooterReference />
  </div>;
}
