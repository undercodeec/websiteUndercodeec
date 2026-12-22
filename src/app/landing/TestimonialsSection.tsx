import Image from "next/image";
import testimonials from "@/data/Saas/testimonials.json";
import LandingText from "./LandingText";
import styles from "./TestimonialsSection.module.css";

export default function TestimonialsSection() {
  return <section className={styles.section} aria-labelledby="landing-testimonials-title">
    <div className={styles.header}>
      <p className={styles.eyebrow}><LandingText text="VOCES DE CLIENTES / UNDERCODE" mode="words" duration={1} /></p>
      <h2 id="landing-testimonials-title"><LandingText parts={["La confianza se construye ", { text: "en cada entrega.", accent: true }]} mode="words" /></h2>
      <p className={styles.intro}><LandingText text="Ideas que se transforman en soluciones, contadas por quienes trabajan con ellas." mode="words" duration={1} /></p>
    </div>
    <div className={styles.grid}>
      {testimonials.map((testimonial, index) => <figure key={testimonial.author.name} className={styles.card} data-reveal-item>
        <div className={styles.cardTop}><span><LandingText text={`${String(index + 1).padStart(2, "0")} / EXPERIENCIA`} mode="words" duration={1} /></span><span className={styles.quoteMark} aria-hidden="true">“</span></div>
        <blockquote><LandingText text={testimonial.comment.replace(/^[“”]|[“”]$/g, "")} mode="words" duration={1.4} /></blockquote>
        <figcaption className={styles.author}>
          <div className={styles.logo}><Image src={testimonial.author.image} alt="" width={96} height={96} sizes="72px" /></div>
          <div><strong><LandingText text={testimonial.author.name} mode="words" duration={1} /></strong><span className={styles.authorPosition}><LandingText text={testimonial.author.position} mode="words" duration={1} /></span></div>
        </figcaption>
      </figure>)}
    </div>
  </section>;
}
