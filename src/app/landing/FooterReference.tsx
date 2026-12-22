import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import LandingText from "./LandingText";
import styles from "./LandingPage.module.css";
import footer from "./FooterReference.module.css";

export default function FooterReference() {
  return <footer className={styles.footer} data-footer>
    <div className={footer.wrapper}>
      <div className={styles.footerMotion} aria-hidden="true"><div><span><LandingText text="Tu próxima idea empieza aquí." mode="words" duration={1} /> <span className={styles.footerMotionLogo} aria-hidden="true" />&nbsp;</span><span><LandingText text="Tu próxima idea empieza aquí." mode="words" duration={1} /> <span className={styles.footerMotionLogo} aria-hidden="true" />&nbsp;</span></div></div>
      <div className={footer.inner}>
        <div className={styles.footerCards}>
          <Link href="/contacto" data-reveal-item><span><LandingText text="01 / CONVERSEMOS" mode="words" duration={1} /></span><strong><LandingText text="Cuéntanos tu idea" mode="words" duration={1} /></strong><ArrowUpRight size={25} aria-hidden="true" /></Link>
          <Link href="/servicios" data-reveal-item><span><LandingText text="02 / SOLUCIONES" mode="words" duration={1} /></span><strong><LandingText text="Explora servicios" mode="words" duration={1} /></strong><ArrowUpRight size={25} aria-hidden="true" /></Link>
          <Link href="/nuestra-trayectoria" data-reveal-item><span><LandingText text="03 / NOSOTROS" mode="words" duration={1} /></span><strong><LandingText text="Conoce Undercode" mode="words" duration={1} /></strong><ArrowUpRight size={25} aria-hidden="true" /></Link>
          <Link href="/blog" data-reveal-item><span><LandingText text="04 / IDEAS" mode="words" duration={1} /></span><strong><LandingText text="Explora el blog" mode="words" duration={1} /></strong><ArrowUpRight size={25} aria-hidden="true" /></Link>
        </div>
        <div className={styles.footerTop}><Link href="/" className={styles.footerBrand} data-reveal-item>undercode<span>.</span></Link><p><LandingText text="Ideas digitales hechas para avanzar." mode="words" duration={1} /></p><Link href="/contacto" data-reveal-item><LandingText text="Hablemos" mode="words" duration={1} /> <ArrowUpRight size={17} /></Link></div>
        <div className={styles.footerBottom}><span><LandingText text="© Undercode" mode="words" duration={1} /></span><div><Link href="/servicios"><LandingText text="Servicios" mode="words" duration={1} /></Link><Link href="/nuestra-trayectoria"><LandingText text="Nosotros" mode="words" duration={1} /></Link><Link href="/politicas-playconsole"><LandingText text="Políticas" mode="words" duration={1} /></Link></div></div>
      </div>
    </div>
  </footer>;
}
