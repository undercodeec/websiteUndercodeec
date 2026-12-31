"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import HeaderAnimatedText from "./HeaderAnimatedText";
import styles from "./SiteHeader.module.css";

export type SiteHeaderLink = {
  href: string;
  label: string;
  badge?: string;
  children?: SiteHeaderLink[];
};

export type SiteHeaderProps = {
  /**
   * "site" (default) keeps the original site navigation (Inicio, Servicios and
   * its dropdown, Nuestra trayectoria, Blog, Contáctanos and Agendar reunión)
   * rendered with the /landing header look. "landing" keeps the in-page
   * anchors used by /landing (#inicio, #servicios, #soluciones, ...).
   */
  variant?: "site" | "landing";
  brandHref?: string;
  links?: SiteHeaderLink[];
  cta?: { href: string; label: string };
  menuId?: string;
  className?: string;
};

const landingConfig: {
  brandHref: string;
  links: SiteHeaderLink[];
  cta: { href: string; label: string };
} = {
  brandHref: "#inicio",
  links: [
    { href: "#servicios", label: "Servicios" },
    { href: "#soluciones", label: "Soluciones" },
    { href: "#nosotros", label: "Nosotros" },
  ],
  cta: { href: "#hablemos", label: "Hablemos" },
};

const siteConfig: {
  brandHref: string;
  links: SiteHeaderLink[];
  cta: { href: string; label: string };
} = {
  brandHref: "/",
  links: [
    { href: "/", label: "Inicio" },
    {
      href: "/servicios",
      label: "Servicios",
      children: [
        { href: "/aplicaciones-moviles", label: "Aplicaciones móviles", badge: "Nuevo" },
        { href: "/marketing-para-tu-negocio", label: "Marketing para tu negocio.", badge: "Hot" },
        { href: "/software-para-tu-negocio", label: "Software para tu negocio" },
      ],
    },
    { href: "/nuestra-trayectoria", label: "Nuestra trayectoria" },
    { href: "/blog", label: "Blog" },
    { href: "/contacto", label: "Contáctanos" },
  ],
  cta: { href: "/#reserva_agenda", label: "Agendar reunión" },
};

function isHashHref(href: string) {
  return href.startsWith("#");
}

export default function SiteHeader({
  variant = "site",
  brandHref,
  links,
  cta,
  menuId,
  className,
}: SiteHeaderProps) {
  const pathname = usePathname();
  const base = variant === "landing" ? landingConfig : siteConfig;
  const resolvedBrandHref = brandHref ?? base.brandHref;
  const resolvedLinks = links ?? base.links;
  const resolvedCta = cta ?? base.cta;
  const resolvedMenuId = menuId ?? (variant === "landing" ? "landing-menu" : "site-header-menu");

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [menuOpen]);

  const isCurrent = (href: string) => {
    if (isHashHref(href) || !pathname) return false;
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const brand = (
    <>
      <Image src="/assets/img/undercode-logo.png" width={34} height={34} alt="" priority />
      <strong>
        undercode<span>.</span>
      </strong>
    </>
  );

  const ctaContent = (
    <>
      <HeaderAnimatedText text={resolvedCta.label} /> <ArrowRight size={18} aria-hidden="true" />
    </>
  );

  const renderLink = (link: SiteHeaderLink, className?: string) =>
    isHashHref(link.href) ? (
      <a
        href={link.href}
        key={link.href}
        className={className}
        aria-current={isCurrent(link.href) ? "page" : undefined}
        onClick={closeMenu}
      >
        <HeaderAnimatedText text={link.label} />
      </a>
    ) : (
      <Link
        href={link.href}
        key={link.href}
        className={className}
        aria-current={isCurrent(link.href) ? "page" : undefined}
        onClick={closeMenu}
      >
        <HeaderAnimatedText text={link.label} />
      </Link>
    );

  return (
    <div
      className={`${styles.header} ${variant === "landing" ? styles.landingVariant : styles.siteVariant}${
        className ? ` ${className}` : ""
      }`}
      role="banner"
      aria-label="Cabecera de Undercode"
    >
      <nav className={styles.nav} aria-label="Navegación principal">
        {isHashHref(resolvedBrandHref) ? (
          <a href={resolvedBrandHref} className={styles.brand} aria-label="Undercode — inicio" onClick={closeMenu}>
            {brand}
          </a>
        ) : (
          <Link href={resolvedBrandHref} className={styles.brand} aria-label="Undercode — inicio" onClick={closeMenu}>
            {brand}
          </Link>
        )}

        <div className={`${styles.navLinks} ${menuOpen ? styles.navLinksOpen : ""}`} id={resolvedMenuId}>
          {resolvedLinks.map((link) =>
            link.children?.length ? (
              <div className={styles.dropdown} key={link.href}>
                {renderLink(link, styles.dropdownToggle)}
                <div className={styles.dropdownMenu}>
                  {link.children.map((child) =>
                    isHashHref(child.href) ? (
                      <a
                        href={child.href}
                        key={child.href}
                        className={styles.dropdownLink}
                        aria-current={isCurrent(child.href) ? "page" : undefined}
                        onClick={closeMenu}
                      >
                        <HeaderAnimatedText text={child.label} />
                        {child.badge && <span className={styles.badge}>{child.badge}</span>}
                      </a>
                    ) : (
                      <Link
                        href={child.href}
                        key={child.href}
                        className={styles.dropdownLink}
                        aria-current={isCurrent(child.href) ? "page" : undefined}
                        onClick={closeMenu}
                      >
                        <HeaderAnimatedText text={child.label} />
                        {child.badge && <span className={styles.badge}>{child.badge}</span>}
                      </Link>
                    )
                  )}
                </div>
              </div>
            ) : (
              renderLink(link)
            )
          )}
        </div>

        <div className={styles.navEnd}>
          {isHashHref(resolvedCta.href) ? (
            <a
              href={resolvedCta.href}
              className={styles.navCta}
              data-reveal-item={variant === "landing" ? "" : undefined}
              onClick={closeMenu}
            >
              {ctaContent}
            </a>
          ) : (
            <Link
              href={resolvedCta.href}
              className={styles.navCta}
              data-reveal-item={variant === "landing" ? "" : undefined}
              onClick={closeMenu}
            >
              {ctaContent}
            </Link>
          )}
          <button
            ref={menuButtonRef}
            type="button"
            className={styles.menuToggle}
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={menuOpen}
            aria-controls={resolvedMenuId}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </nav>
    </div>
  );
}
