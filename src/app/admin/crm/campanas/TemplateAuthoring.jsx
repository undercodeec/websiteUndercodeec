"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { hermesApi } from "@/lib/hermes/api";
import {
  canPublishTemplate,
  normalizeTemplateDraft,
  templateDraftErrorMessage,
  templateDraftForAssistant,
  templateStatusLabel,
  templateSubmitErrorMessage,
  validateTemplateDraft,
} from "@/lib/hermes/campaign-template-draft.mjs";
import styles from "./template-authoring.module.css";

const statusItems = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.templates)) return response.templates;
  if (Array.isArray(response?.statuses)) return response.statuses;
  return [];
};

export default function TemplateAuthoring({ onSubmitted }) {
  const [message, setMessage] = useState("");
  const [conversation, setConversation] = useState([]);
  const [draft, setDraft] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [asking, setAsking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [statuses, setStatuses] = useState([]);
  const [statusError, setStatusError] = useState("");
  const [uncertainSubmission, setUncertainSubmission] = useState(null);
  const [loadingStatuses, setLoadingStatuses] = useState(true);
  const [publishProfile, setPublishProfile] = useState(null);
  const [checkingPublishRole, setCheckingPublishRole] = useState(true);
  const [publishRoleError, setPublishRoleError] = useState("");
  const submitInFlight = useRef(false);
  const statusRequest = useRef(0);
  const roleRequest = useRef(0);

  const verifyPublishRole = useCallback(async () => {
    const requestId = ++roleRequest.current;
    setCheckingPublishRole(true);
    setPublishProfile(null);
    setPublishRoleError("");
    try {
      const profile = await hermesApi.profile();
      if (requestId === roleRequest.current) setPublishProfile(profile);
    } catch {
      if (requestId === roleRequest.current) setPublishRoleError("No se pudo comprobar el permiso para enviar plantillas.");
    } finally {
      if (requestId === roleRequest.current) setCheckingPublishRole(false);
    }
  }, []);

  useEffect(() => {
    void verifyPublishRole();
    return () => { roleRequest.current += 1; };
  }, [verifyPublishRole]);

  const canSubmit = canPublishTemplate(publishProfile);

  useEffect(() => {
    let active = true;
    const requestId = ++statusRequest.current;
    hermesApi.campaignTemplateStatuses().then((response) => {
      if (active && requestId === statusRequest.current) setStatuses(statusItems(response));
    }).catch((requestError) => {
      if (active && requestId === statusRequest.current) setStatusError(requestError.message || "No se pudieron consultar los estados.");
    }).finally(() => {
      if (active && requestId === statusRequest.current) setLoadingStatuses(false);
    });
    return () => { active = false; };
  }, []);

  const refreshStatuses = async () => {
    const requestId = ++statusRequest.current;
    setLoadingStatuses(true);
    setStatusError("");
    try {
      const response = await hermesApi.campaignTemplateStatuses();
      if (requestId === statusRequest.current) {
        const items = statusItems(response);
        setStatuses(items);
        if (uncertainSubmission && items.some((item) => item.name === uncertainSubmission.name && item.language === uncertainSubmission.language)) {
          setUncertainSubmission(null);
          setReviewing(false);
          setError("La plantilla figura en Meta. Comprueba su estado en el listado antes de crear otra.");
        }
      }
    } catch (requestError) {
      if (requestId === statusRequest.current) setStatusError(requestError.message || "No se pudieron consultar los estados.");
    } finally {
      if (requestId === statusRequest.current) setLoadingStatuses(false);
    }
  };

  const invalidateReview = () => {
    setReviewing(false);
    setConfirmed(false);
    setError("");
  };

  const updateDraft = (field, value) => {
    invalidateReview();
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const askAssistant = async (event) => {
    event.preventDefault();
    const question = message.trim();
    if (!question || asking || submitting) return;
    invalidateReview();
    setSuccess("");
    setAsking(true);
    try {
      const response = await hermesApi.draftCampaignTemplate({ message: question, ...(draft ? { draft: templateDraftForAssistant(draft) } : {}) });
      if (!response?.draft || typeof response?.reply !== "string") throw new Error("Hermes no devolvió un borrador válido. Inténtalo de nuevo.");
      setDraft(normalizeTemplateDraft(response.draft));
      setWarnings(Array.isArray(response.warnings) ? response.warnings : []);
      setConversation((current) => [...current, { role: "operator", text: question }, { role: "assistant", text: response.reply }]);
      setMessage("");
    } catch (requestError) {
      setError(templateDraftErrorMessage(requestError, !!draft));
    } finally {
      setAsking(false);
    }
  };

  const validationError = draft ? validateTemplateDraft(draft) : "";
  const requestReview = () => {
    setError("");
    if (!canSubmit) return setError("Solo un administrador puede enviar plantillas a Meta.");
    if (validationError) return setError(validationError);
    setConfirmed(false);
    setReviewing(true);
  };

  const submitToMeta = async () => {
    if (!canSubmit || !draft || !reviewing || !confirmed || submitInFlight.current || asking) return;
    const payload = normalizeTemplateDraft(draft);
    if (uncertainSubmission?.name === payload.name && uncertainSubmission?.language === payload.language) {
      return setError("El resultado anterior no está confirmado. Consulta los estados de Meta antes de reintentar con este nombre e idioma.");
    }
    const invalid = validateTemplateDraft(payload);
    if (invalid) {
      invalidateReview();
      return setError(invalid);
    }
    submitInFlight.current = true;
    setSubmitting(true);
    setError("");
    try {
      const result = await hermesApi.createCampaignTemplate(payload);
      setSuccess(`Meta recibió “${payload.name}”${result?.id ? ` (ID ${result.id})` : ""}. Estado informado: ${templateStatusLabel(result?.status)}. Solo podrá usarse en campañas cuando aparezca aprobada.`);
      setDraft(null);
      setWarnings([]);
      setConversation([]);
      setMessage("");
      setReviewing(false);
      setConfirmed(false);
      void refreshStatuses();
      onSubmitted?.();
    } catch (requestError) {
      if (requestError.status === 403) {
        setPublishProfile(null);
        setError(templateSubmitErrorMessage(requestError));
      } else if (!requestError.status || requestError.status >= 500 || requestError.status === 408 || requestError.status === 429) {
        setUncertainSubmission({ name: payload.name, language: payload.language });
        setError("Resultado de creación incierto: Meta podría haber recibido la plantilla. Consulta los estados antes de intentar otra vez; no se ha confirmado el rechazo.");
      } else {
        setError(templateSubmitErrorMessage(requestError));
      }
      setConfirmed(false);
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  };

  return <section className={`crm-panel ${styles.panel}`} aria-labelledby="template-author-heading">
    <header className={styles.header}>
      <div>
        <span className="crm-eyebrow">Asistente de redacción</span>
        <h2 id="template-author-heading">Crear plantilla de texto para WhatsApp</h2>
        <p>Este chat ayuda a redactar una plantilla; no es la bandeja de mensajes. Solo un administrador puede enviar el borrador a Meta tras confirmarlo. No incluyas datos reales de clientes en el chat ni en los ejemplos.</p>
      </div>
    </header>

    {error && <p role="alert" className="crm-feedback is-error">{error}</p>}
    {success && <p role="status" className="crm-feedback is-success">{success}</p>}
    {checkingPublishRole && <p role="status">Comprobando permisos para enviar plantillas…</p>}
    {!checkingPublishRole && publishRoleError && <p role="alert">{publishRoleError} El borrador se conserva. <button type="button" className="crm-button is-secondary" onClick={verifyPublishRole}>Reintentar comprobación</button></p>}

    <div className={styles.layout}>
      <div className={styles.chat}>
        <h3>Conversación con el asistente</h3>
        <div className={styles.messages} role="log" aria-label="Conversación para redactar la plantilla" aria-live="polite">
          {conversation.length === 0 && <p>Describe el objetivo, el público y el tono de tu plantilla de texto.</p>}
          {conversation.map((entry, index) => <p key={index} className={entry.role === "operator" ? styles.operator : styles.assistant}>
            <strong>{entry.role === "operator" ? "Tú" : "Asistente"}</strong><span>{entry.text}</span>
          </p>)}
        </div>
        <form onSubmit={askAssistant} className={styles.askForm}>
          <label htmlFor="template-question">Instrucción para el asistente</label>
          <textarea id="template-question" rows={3} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} disabled={asking || submitting} placeholder="Ej.: Redacta un recordatorio cordial de cita con el nombre del cliente…" required />
          <button className="crm-button is-secondary" type="submit" disabled={!message.trim() || asking || submitting}>{asking ? "Redactando…" : draft ? "Mejorar borrador" : "Generar borrador"}</button>
        </form>
      </div>

      <div className={styles.editor}>
        <h3>Borrador editable</h3>
        {!draft ? <p>Solicita un borrador al asistente para editarlo y revisarlo aquí.</p> : <>
          <fieldset disabled={asking || submitting} className={styles.fields}>
            <label htmlFor="template-name">Nombre interno (minúsculas y guiones bajos)</label>
            <input id="template-name" value={draft.name} maxLength={512} onChange={(event) => updateDraft("name", event.target.value)} />
            <div className={styles.fieldRow}>
              <div><label htmlFor="template-language">Idioma</label><input id="template-language" value={draft.language} onChange={(event) => updateDraft("language", event.target.value)} placeholder="es_EC" /></div>
              <div><label htmlFor="template-category">Categoría</label><select id="template-category" value={draft.category} onChange={(event) => updateDraft("category", event.target.value)}><option value="">Selecciona</option><option value="MARKETING">Marketing</option><option value="UTILITY">Utility</option></select></div>
            </div>
            <label htmlFor="template-body">Texto del mensaje</label>
            <textarea id="template-body" rows={6} maxLength={1024} value={draft.body} onChange={(event) => updateDraft("body", event.target.value)} />
            <label htmlFor="template-examples">Ejemplos de variables (uno por línea, en orden)</label>
            <textarea id="template-examples" rows={3} value={draft.examples.join("\n")} onChange={(event) => updateDraft("examples", event.target.value ? event.target.value.split("\n") : [])} placeholder="Un valor para {{1}}, otro para {{2}}…" />
          </fieldset>
          {warnings.length > 0 && <div className={styles.warnings} role="status"><strong>Advertencias del asistente</strong><ul>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
          {validationError && <p role="status" className={styles.validation}>Antes de revisar: {validationError}</p>}
           {!canSubmit && !checkingPublishRole && !publishRoleError && <p role="status">Puedes redactar y editar este borrador, pero solo un administrador puede enviarlo a Meta.</p>}
           {canSubmit && (!reviewing ? <button type="button" className="crm-button is-primary" disabled={asking || submitting || !!validationError} onClick={requestReview}>Revisar antes de enviar a Meta</button> : <div className={styles.review} aria-label="Confirmación de envío a Meta">
            <h4>Confirmar envío a revisión de Meta</h4>
            <p><strong>{draft.name}</strong> · {draft.language} · {draft.category}</p>
            <p className={styles.preview}>{draft.body}</p>
            {draft.examples.length > 0 && <><strong>Ejemplos que recibirá Meta (datos ficticios):</strong><ol>{draft.examples.map((example, index) => <li key={index}>{`{{${index + 1}}}: ${example}`}</li>)}</ol></>}
            <p>Meta debe aprobarla antes de poder usarla en campañas. Esto no envía mensajes a contactos.</p>
            {uncertainSubmission?.name === draft.name && uncertainSubmission?.language === draft.language && <p role="alert">Hay una solicitud anterior de resultado incierto para este nombre e idioma. Comprueba el estado antes de reintentar.</p>}
            <label className={styles.confirm}><input type="checkbox" checked={confirmed} disabled={submitting} onChange={(event) => setConfirmed(event.target.checked)} /> He revisado el texto y autorizo enviar esta plantilla a Meta.</label>
            <div className={styles.actions}><button type="button" className="crm-button is-secondary" disabled={submitting} onClick={invalidateReview}>Seguir editando</button><button type="button" className="crm-button is-primary" disabled={!confirmed || submitting || asking || (uncertainSubmission?.name === draft.name && uncertainSubmission?.language === draft.language)} onClick={submitToMeta}>{submitting ? "Enviando…" : "Confirmar envío a Meta"}</button></div>
           </div>)}
        </>}
      </div>
    </div>

    <div className={styles.statusSection}>
      <div className={styles.statusHeading}><h3>Estados de plantillas en Meta</h3><button type="button" className="crm-button is-secondary" onClick={refreshStatuses} disabled={loadingStatuses}>{loadingStatuses ? "Actualizando…" : "Actualizar estados"}</button></div>
      {statusError && <p role="alert" className="crm-feedback is-error">{statusError}</p>}
      {loadingStatuses && <p role="status">Consultando estados…</p>}
      {!loadingStatuses && !statusError && statuses.length === 0 && <p>No hay estados para mostrar. Las plantillas nuevas pueden tardar en aparecer.</p>}
      {statuses.length > 0 && <ul className={styles.statusList}>{statuses.map((item, index) => <li key={`${item.id || item.name || index}-${item.language || index}`}><strong>{item.name || "Plantilla"}</strong><span>{item.language || ""}</span><span>{templateStatusLabel(item.status)}{String(item.status || "").toUpperCase() === "REJECTED" && item.rejectionReason ? `: ${item.rejectionReason}` : ""}</span></li>)}</ul>}
    </div>
  </section>;
}
