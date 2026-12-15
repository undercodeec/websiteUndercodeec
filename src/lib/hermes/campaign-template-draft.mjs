export function normalizeTemplateDraft(draft) {
  return {
    name: String(draft?.name || "").trim(),
    language: String(draft?.language || "").trim(),
    category: String(draft?.category || "").trim().toUpperCase(),
    body: String(draft?.body || "").trim(),
    examples: Array.isArray(draft?.examples) ? draft.examples.map((example) => String(example).trim()) : [],
  };
}

export function templateDraftForAssistant(draft) {
  const { name, body, ...otherFields } = normalizeTemplateDraft(draft);
  return { ...otherFields, ...(name ? { name } : {}), ...(body ? { body } : {}) };
}

export function canPublishTemplate(profile) {
  return profile?.role === "ADMIN";
}

export function templateDraftErrorMessage(error, hasDraft = false) {
  if (error?.status === 503) return `El servicio de IA no está disponible temporalmente (503). ${hasDraft ? "Tu borrador editado se conserva" : "No se generó un borrador"}; inténtalo más tarde.`;
  return error?.message || "No se pudo generar el borrador.";
}

export function templateSubmitErrorMessage(error) {
  if (error?.status === 403) return "No tienes permiso para enviar plantillas a Meta. Solo un administrador puede publicarlas; tu borrador se conserva.";
  return error?.message || "Meta rechazó la solicitud de creación.";
}

export function validateTemplateDraft(draft) {
  const { name, language, category, body, examples } = normalizeTemplateDraft(draft);
  if (!/^[a-z][a-z0-9_]{0,511}$/.test(name)) return "El nombre debe comenzar con una letra minúscula y contener solo letras minúsculas, números o guiones bajos (máximo 512).";
  if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language)) return "Usa un idioma válido, por ejemplo es o es_EC.";
  if (!["MARKETING", "UTILITY"].includes(category)) return "Selecciona una categoría de texto: MARKETING o UTILITY.";
  if (!body || body.length > 1024 || /[\r\t\n]{3}|[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(body)) return "El cuerpo debe tener entre 1 y 1024 caracteres válidos.";
  const matches = [...body.matchAll(/\{\{([^{}]+)\}\}/g)];
  const residue = body.replace(/\{\{[^{}]+\}\}/g, "");
  if (/[{}]/.test(residue) || matches.some((match) => !/^[1-9][0-9]*$/.test(match[1]))) return "Usa variables numéricas con el formato {{1}}, {{2}}, etc.";
  const placeholders = matches.map((match) => Number(match[1]));
  if (placeholders.length && (Math.max(...placeholders) > 20 || [...new Set(placeholders)].sort((a, b) => a - b).some((value, index) => value !== index + 1))) {
    return "Las variables deben ser consecutivas desde {{1}} (máximo 20).";
  }
  const count = new Set(placeholders).size;
  if (examples.length !== count || examples.some((example) => !example || example.length > 256)) {
    return `Incluye ${count} ejemplo${count === 1 ? "" : "s"} no vacío${count === 1 ? "" : "s"}, uno por cada variable del cuerpo.`;
  }
  return "";
}

export function templateStatusLabel(status) {
  const normalized = String(status || "").toUpperCase();
  if (normalized === "APPROVED") return "Aprobada por Meta";
  if (normalized === "REJECTED") return "Rechazada por Meta; corrige el contenido antes de crear otra plantilla";
  if (normalized === "PENDING" || normalized === "IN_REVIEW") return "Pendiente de aprobación de Meta";
  return normalized || "Estado no disponible";
}
