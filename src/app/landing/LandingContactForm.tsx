"use client";

import { useEffect, useRef, useState } from "react";
import ReactGA from "react-ga4";
import { FaWhatsapp } from "react-icons/fa";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Globe2,
  Layers3,
  Lock,
  Megaphone,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import RecaptchaEnterpriseScript from "@/components/RecaptchaEnterpriseScript";
import {
  buildHermesWhatsAppUrl,
  HERMES_WHATSAPP_LINK_PROPS,
} from "@/components/HermesWhatsAppButton/config.mjs";
import { pushAnalyticsEvent } from "@/lib/analytics/dataLayer.mjs";
import LandingText from "./LandingText";
import styles from "./LandingContactForm.module.css";

type ServiceOption = "web" | "software" | "app" | "marketing" | "otro";

type ContactFormData = {
  name: string;
  email: string;
  phone: string;
  website: string;
  option: ServiceOption | "";
  message: string;
  terms: boolean;
};

type FormStatus = {
  type: "" | "error" | "success";
  message: string;
};

type CaptchaWindow = {
  grecaptcha?: {
    enterprise?: {
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  };
  fbq?: (...args: unknown[]) => void;
};

const INITIAL_FORM: ContactFormData = {
  name: "",
  email: "",
  phone: "",
  website: "",
  option: "",
  message: "",
  terms: false,
};

const SERVICES: ReadonlyArray<{
  value: ServiceOption;
  label: string;
  Icon: typeof Globe2;
}> = [
  { value: "web", label: "Sitio web", Icon: Globe2 },
  { value: "software", label: "Software", Icon: Layers3 },
  { value: "app", label: "App móvil", Icon: Smartphone },
  { value: "marketing", label: "Marketing", Icon: Megaphone },
  { value: "otro", label: "Otro proyecto", Icon: Sparkles },
];

const RECAPTCHA_WAIT_ATTEMPTS = 24;
const RECAPTCHA_WAIT_MS = 150;

async function executeRecaptcha(action: string) {
  if (typeof window === "undefined") return null;
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  if (!siteKey) return null;
  const captchaWindow = window as unknown as CaptchaWindow;
  for (let attempt = 0; attempt < RECAPTCHA_WAIT_ATTEMPTS; attempt += 1) {
    const enterprise = captchaWindow.grecaptcha?.enterprise;
    if (enterprise) {
      try {
        return await enterprise.execute(siteKey, { action });
      } catch (error) {
        console.error("Recaptcha error:", error);
        return null;
      }
    }
    await new Promise((resolve) => window.setTimeout(resolve, RECAPTCHA_WAIT_MS));
  }
  return null;
}

export default function LandingContactForm() {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState<ContactFormData>(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<FormStatus>({ type: "", message: "" });

  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  const closeForm = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scrollTimer = window.setTimeout(() => {
      wrapRef.current?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
    }, 80);
    const focusTimer = window.setTimeout(() => {
      if (nameRef.current) nameRef.current.focus({ preventScroll: true });
      else successRef.current?.focus({ preventScroll: true });
    }, 220);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const handleToggle = () => {
    if (open) closeForm();
    else setOpen(true);
  };

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value, type } = event.target;
    const checked = (event.target as HTMLInputElement).checked;
    setFormData((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (status.type === "error" && status.message) {
      setStatus({ type: "", message: "" });
    }
  };

  const resetSuccess = () => {
    setStatus({ type: "", message: "" });
    window.setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 60);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!formData.terms) {
      setStatus({
        type: "error",
        message: "Acepta los términos y condiciones para continuar.",
      });
      termsRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setStatus({ type: "", message: "" });

    try {
      ReactGA.event({
        category: "Formulario de Contacto",
        action: "Envío del formulario",
        label: "Landing CTA final",
        value: 1,
      });
    } catch {
      // Analytics is optional; never block the lead submission.
    }

    const captchaWindow = window as unknown as CaptchaWindow;
    if (typeof captchaWindow.fbq === "function") {
      captchaWindow.fbq("track", "Contact", {
        content_name: "Landing CTA final",
        value: 1,
        currency: "USD",
      });
    }

    try {
      const token = await executeRecaptcha("CONTACT");
      if (!token) {
        setStatus({
          type: "error",
          message:
            "No pudimos validar la verificación de seguridad. Inténtalo de nuevo en unos segundos.",
        });
        return;
      }

      const backendUrl =
        process.env.NEXT_PUBLIC_API_URL || "https://api.undercodeec.com";
      const response = await fetch(`${backendUrl}/api/send-contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          terms: formData.terms ? "1" : "0",
          "g-recaptcha-response": token,
        }),
      });
      const text = await response.text();
      let result: { status?: string; message?: string };

      try {
        result = JSON.parse(text);
      } catch {
        throw new Error("La respuesta del servidor no es válida.");
      }

      if (!response.ok || result.status !== "success") {
        throw new Error(result.message || "No fue posible enviar el mensaje.");
      }

      pushAnalyticsEvent("generate_lead", {
        form_id: "landing_final_cta",
        lead_type: "contact_form",
        service_interest: formData.option,
        page_path: window.location.pathname || "/landing",
      });
      if (typeof captchaWindow.fbq === "function") {
        captchaWindow.fbq("track", "CompleteRegistration");
      }

      setFormData(INITIAL_FORM);
      setStatus({
        type: "success",
        message:
          "Recibimos tu mensaje. Nuestro equipo se pondrá en contacto contigo pronto.",
      });
      window.setTimeout(
        () => successRef.current?.focus({ preventScroll: true }),
        60,
      );
    } catch (error) {
      console.error("Error al enviar el formulario:", error);
      setStatus({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Ocurrió un error. Inténtalo nuevamente.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSuccess = status.type === "success";

  return (
    <div
      ref={wrapRef}
      className={`${styles.wrap} ${open ? styles.open : ""}`}
      data-state={open ? "open" : "closed"}
    >
      <span className={styles.aura} aria-hidden="true" />
      <div className={styles.shell}>
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          aria-expanded={open}
          aria-controls="landing-contact-panel"
          aria-label={open ? "Cerrar formulario de contacto" : undefined}
          onClick={handleToggle}
        >
          <span className={styles.triggerCopy}>
            <span className={styles.triggerKicker} aria-hidden={!open}>
              {isSuccess
                ? "Contacto / Solicitud recibida"
                : "Contacto / Cuéntanos tu idea"}
            </span>
            <span className={styles.triggerLabel}>
              <LandingText text="Empecemos a conversar" mode="words" duration={1} />
            </span>
          </span>
          <span className={styles.triggerIcon} aria-hidden="true">
            <ArrowRight className={styles.iconArrow} size={18} />
            <X className={styles.iconClose} size={18} />
          </span>
        </button>

        <div
          id="landing-contact-panel"
          className={styles.panel}
          aria-hidden={open ? undefined : true}
          inert={open ? undefined : true}
        >
          <div className={styles.panelClip}>
            <div className={styles.panelInner}>
              <RecaptchaEnterpriseScript />

              {isSuccess ? (
                <div
                  ref={successRef}
                  className={styles.success}
                  role="status"
                  tabIndex={-1}
                >
                  <span className={styles.successIcon} aria-hidden="true">
                    <Check size={28} strokeWidth={2.6} />
                  </span>
                  <p className={styles.successKicker}>Solicitud recibida</p>
                  <h3>Tu idea ya está en camino.</h3>
                  <p className={styles.successText}>{status.message}</p>
                  <div className={styles.successActions}>
                    <button
                      type="button"
                      className={styles.successAgain}
                      onClick={resetSuccess}
                    >
                      Enviar otra idea
                    </button>
                    <a
                      className={styles.successWhats}
                      href={buildHermesWhatsAppUrl()}
                      {...HERMES_WHATSAPP_LINK_PROPS}
                    >
                      <FaWhatsapp size={16} aria-hidden="true" />
                      Escribir por WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <form className={styles.form} onSubmit={handleSubmit}>
                  <div
                    className={styles.formIntro}
                    style={{ "--i": 0 } as React.CSSProperties}
                  >
                    <p className={styles.formTitle}>Cuéntanos sobre tu proyecto</p>
                    <p className={styles.formMeta}>
                      Los campos con <span aria-hidden="true">*</span> son
                      obligatorios
                    </p>
                  </div>

                  <div className={styles.grid}>
                    <label
                      className={styles.field}
                      style={{ "--i": 1 } as React.CSSProperties}
                    >
                      <span className={styles.fieldLabel}>
                        Nombre <em aria-hidden="true">*</em>
                      </span>
                      <input
                        ref={nameRef}
                        type="text"
                        name="name"
                        autoComplete="name"
                        maxLength={120}
                        placeholder="Tu nombre"
                        value={formData.name}
                        onChange={handleChange}
                        required
                      />
                    </label>
                    <label
                      className={styles.field}
                      style={{ "--i": 2 } as React.CSSProperties}
                    >
                      <span className={styles.fieldLabel}>
                        Correo electrónico <em aria-hidden="true">*</em>
                      </span>
                      <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        inputMode="email"
                        maxLength={160}
                        placeholder="tu@empresa.com"
                        value={formData.email}
                        onChange={handleChange}
                        required
                      />
                    </label>
                    <label
                      className={styles.field}
                      style={{ "--i": 3 } as React.CSSProperties}
                    >
                      <span className={styles.fieldLabel}>
                        WhatsApp / Teléfono
                      </span>
                      <input
                        type="tel"
                        name="phone"
                        autoComplete="tel"
                        inputMode="tel"
                        maxLength={40}
                        placeholder="+593 99 000 0000"
                        value={formData.phone}
                        onChange={handleChange}
                      />
                    </label>
                    <label
                      className={styles.field}
                      style={{ "--i": 4 } as React.CSSProperties}
                    >
                      <span className={styles.fieldLabel}>
                        Sitio web <small>(opcional)</small>
                      </span>
                      <input
                        type="url"
                        name="website"
                        autoComplete="url"
                        inputMode="url"
                        maxLength={200}
                        placeholder="https://"
                        value={formData.website}
                        onChange={handleChange}
                      />
                    </label>
                  </div>

                  <fieldset
                    className={styles.services}
                    style={{ "--i": 5 } as React.CSSProperties}
                  >
                    <legend className={styles.servicesLegend}>
                      ¿Qué necesitas? <em aria-hidden="true">*</em>
                    </legend>
                    <div className={styles.chips}>
                      {SERVICES.map(({ value, label, Icon }) => {
                        const active = formData.option === value;
                        return (
                          <label
                            key={value}
                            className={`${styles.chip} ${
                              active ? styles.chipActive : ""
                            }`}
                          >
                            <input
                              type="radio"
                              name="option"
                              value={value}
                              checked={active}
                              onChange={handleChange}
                              required
                            />
                            <Icon size={15} aria-hidden="true" />
                            <span>{label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  <label
                    className={`${styles.field} ${styles.fieldFull}`}
                    style={{ "--i": 6 } as React.CSSProperties}
                  >
                    <span className={styles.fieldLabel}>
                      Mensaje <em aria-hidden="true">*</em>
                    </span>
                    <textarea
                      name="message"
                      rows={4}
                      maxLength={1500}
                      placeholder="Cuéntanos qué quieres lograr, para cuándo y si ya tienes algo avanzado."
                      value={formData.message}
                      onChange={handleChange}
                      required
                    />
                  </label>

                  <label
                    className={styles.terms}
                    style={{ "--i": 7 } as React.CSSProperties}
                  >
                    <input
                      ref={termsRef}
                      type="checkbox"
                      name="terms"
                      checked={formData.terms}
                      onChange={handleChange}
                    />
                    <span>
                      Al enviar, acepto los{" "}
                      <a
                        className={styles.termsLink}
                        href="/politicas-playconsole"
                      >
                        términos y condiciones
                      </a>{" "}
                      y el tratamiento de mis datos para responder esta consulta.
                    </span>
                  </label>

                  {status.type === "error" && status.message ? (
                    <p className={styles.error} role="alert">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{status.message}</span>
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    className={styles.submit}
                    disabled={isSubmitting}
                    style={{ "--i": 8 } as React.CSSProperties}
                  >
                    <span>
                      {isSubmitting ? "Enviando tu idea…" : "Enviar mi idea"}
                    </span>
                    {isSubmitting ? (
                      <span className={styles.spinner} aria-hidden="true" />
                    ) : (
                      <ArrowRight size={18} aria-hidden="true" />
                    )}
                  </button>

                  <p
                    className={styles.privacy}
                    style={{ "--i": 9 } as React.CSSProperties}
                  >
                    <Lock size={12} aria-hidden="true" />
                    Tus datos solo se usan para responder a esta consulta.
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
