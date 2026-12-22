const WHATSAPP_NUMBER = "593979046329";
const WHATSAPP_MESSAGE =
  "Hola, quisiera obtener información sobre los servicios de Undercode.";
const HIDDEN_PATH_PREFIXES = ["/admin", "/contratos", "/undercodeec"];
const REFERENCE_PATTERN = /^UC-[A-Z2-7]{22}$/;

export const HERMES_WHATSAPP_LINK_PROPS = {
  target: "_blank",
  rel: "noopener noreferrer",
};

export const buildHermesWhatsAppMessage = (reference) =>
  REFERENCE_PATTERN.test(reference || "")
    ? `${WHATSAPP_MESSAGE} Referencia: ${reference}`
    : WHATSAPP_MESSAGE;

export const buildHermesWhatsAppUrlWithMessage = (message) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

export const buildHermesWhatsAppUrl = (reference) =>
  buildHermesWhatsAppUrlWithMessage(buildHermesWhatsAppMessage(reference));

export const isHermesWhatsAppHiddenPath = (pathname) =>
  HIDDEN_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname?.startsWith(`${prefix}/`),
  );

export const isCommercialWhatsAppTrackingPath = (pathname) =>
  !isHermesWhatsAppHiddenPath(pathname);

export const trackCommercialWhatsAppClick = (tracker, { source, pagePath }) => {
  if (typeof tracker !== "function" || !isCommercialWhatsAppTrackingPath(pagePath)) return;
  tracker("trackCustom", "WhatsAppCommercialClick", {
    source,
    page_path: pagePath || "/",
  });
};
