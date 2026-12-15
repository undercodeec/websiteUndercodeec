import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  canPublishTemplate,
  normalizeTemplateDraft,
  templateDraftErrorMessage,
  templateDraftForAssistant,
  templateStatusLabel,
  templateSubmitErrorMessage,
  validateTemplateDraft,
} from "../src/lib/hermes/campaign-template-draft.mjs";

const base = { name: "recordatorio_cita", language: "es_EC", category: "UTILITY", body: "Hola {{1}}, tienes una cita mañana.", examples: ["Ana"] };

test("normalizes only text template fields and trims example values", () => {
  assert.deepEqual(normalizeTemplateDraft({ ...base, name: " recordatorio_cita ", category: "utility", examples: [" Ana "], extra: "not submitted" }), base);
});

test("omits blank name and body only when improving a draft", () => {
  assert.deepEqual(templateDraftForAssistant({ ...base, name: "  ", body: " \n ", examples: [" Ana "], extra: "not submitted" }), {
    language: "es_EC", category: "UTILITY", examples: ["Ana"],
  });
  assert.deepEqual(templateDraftForAssistant(base), base);
  assert.deepEqual(normalizeTemplateDraft({ ...base, body: "" }).body, "");
});

test("only a verified ADMIN profile permits publishing; errors preserve draft feedback", () => {
  assert.equal(canPublishTemplate({ role: "ADMIN" }), true);
  for (const profile of [null, {}, { role: "SALES_AGENT" }, { role: "admin" }]) {
    assert.equal(canPublishTemplate(profile), false);
  }
  assert.match(templateDraftErrorMessage({ status: 503, message: "Service Unavailable" }, true), /IA.*503.*conserva/);
  assert.match(templateDraftErrorMessage({ status: 503 }), /IA.*503.*No se generó/);
  assert.match(templateSubmitErrorMessage({ status: 403, message: "Forbidden" }), /Solo un administrador.*conserva/);
  assert.equal(templateDraftErrorMessage({ status: 400, message: "Error de formato" }), "Error de formato");
});

test("authoring checks the server profile and never offers submit to an unverified role", () => {
  const source = readFileSync(new URL("../src/app/admin/crm/campanas/TemplateAuthoring.jsx", import.meta.url), "utf8");
  assert.match(source, /await hermesApi\.profile\(\)/);
  assert.match(source, /canSubmit && \(!reviewing \?/);
  assert.match(source, /if \(!canSubmit \|\| !draft/);
  assert.match(source, /requestError\.status === 403/);
  assert.match(source, /draft: templateDraftForAssistant\(draft\)/);
});

test("requires a valid name, language, category and nonempty body", () => {
  assert.equal(validateTemplateDraft(base), "");
  for (const invalid of [
    { name: "Nombre con espacios" }, { language: "spanish" },
    { category: "AUTHENTICATION" }, { body: "" },
    { body: "a".repeat(1025) },
  ]) assert.notEqual(validateTemplateDraft({ ...base, ...invalid }), "");
});

test("checks ordered variable examples and rejects skipped or oversized placeholders", () => {
  assert.equal(validateTemplateDraft({ ...base, body: "Hola", examples: [] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, examples: [] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, examples: ["   "] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, body: "Hola {{2}}", examples: ["Ana"] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, body: "Hola {{21}}", examples: ["Ana"] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, body: "Hola {{01}}", examples: ["Ana"] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, body: "Hola {{name}}", examples: ["Ana"] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, body: "Hola {{ 1 }}", examples: ["Ana"] }), "");
  assert.notEqual(validateTemplateDraft({ ...base, body: "Hola {{1}}", examples: ["A".repeat(257)] }), "");
  assert.equal(validateTemplateDraft({ ...base, body: "Hola {{1}}; {{2}} y {{1}}", examples: ["Ana", "martes"] }), "");
});

test("does not mistake pending and rejected Meta templates for approved ones", () => {
  assert.match(templateStatusLabel("PENDING"), /Pendiente/);
  assert.match(templateStatusLabel("IN_REVIEW"), /Pendiente/);
  assert.match(templateStatusLabel("REJECTED"), /Rechazada/);
  assert.match(templateStatusLabel("APPROVED"), /Aprobada/);
});
