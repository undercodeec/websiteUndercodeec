"use client";

import Link from "next/link";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpRight,
  Bot,
  CalendarDays,
  Filter,
  GripVertical,
  MessageSquareText,
  Phone,
  RefreshCw,
  UserRoundCheck,
} from "lucide-react";
import { hermesApi } from "@/lib/hermes/api";
import { ORIGIN_OPTIONS } from '@/lib/hermes/meta-attribution.mjs';
import OriginBadge from '../_components/OriginBadge';
import styles from './pipeline.module.css';
import { canMoveLeadStage } from "@/lib/hermes/lead-stage-transitions.mjs";
import {
  activeHandoff,
  LEAD_STAGES,
  STAGE_META,
} from "../_components/constants";
import {
  apiErrorMessage,
  contactName,
  contactPhone,
  initials,
  relativeDate,
} from "../_components/format";
import {
  PageHeader,
  SearchField,
  Toast,
} from "../_components/Ui";

const INITIAL_FILTERS = {
  stage: "",
  intent: "",
  hasHandoff: "",
  hermesReplied: "",
  period: "",
  origin: "",
};

function periodStart(period) {
  if (!period) return "";
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  if (period === "7d") date.setDate(date.getDate() - 7);
  if (period === "30d") date.setDate(date.getDate() - 30);
  if (period === "today") return date.toISOString();
  return date.toISOString();
}

export default function LeadsPipelinePage() {
  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [draggedId, setDraggedId] = useState("");
  const [dragOverStage, setDragOverStage] = useState("");
  const [toast, setToast] = useState(null);
  const requestSequence = useRef(0);
  const mutationInFlight = useRef(false);
  const mounted = useRef(true);
  const readInFlight = useRef(false);
  const focusTarget = useRef(null);
  const stageNodes = useRef(new Map());
  const [loadedQuery, setLoadedQuery] = useState(null);
  const queryKey = JSON.stringify([page, deferredSearch, filters]);
  const readBlocked = loading || refreshing || Boolean(error) || loadedQuery?.key !== queryKey || loadedQuery?.filters !== filters || search.trim() !== deferredSearch;

  useEffect(() => {
    const cancelFocusRestore = (event) => {
      if (focusTarget.current && (event.type === "pointerdown" || event.target !== document.body) && event.target !== stageNodes.current.get(focusTarget.current)) {
        focusTarget.current = null;
      }
    };
    document.addEventListener("focusin", cancelFocusRestore);
    document.addEventListener("pointerdown", cancelFocusRestore);
    return () => {
      document.removeEventListener("focusin", cancelFocusRestore);
      document.removeEventListener("pointerdown", cancelFocusRestore);
    };
  }, []);

  useLayoutEffect(() => {
    const target = focusTarget.current && stageNodes.current.get(focusTarget.current);
    if (target && document.activeElement === document.body) target.focus({ preventScroll: true });
    if (focusTarget.current && !target) focusTarget.current = null;
  }, [leads]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const loadLeads = useCallback(
    async (refresh = false) => {
      // The mutation reloads the latest filters when it settles.
      if (mutationInFlight.current) return;
      readInFlight.current = true;
      const requestId = ++requestSequence.current;
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");
      try {
        const result = await hermesApi.leads({
          page,
          limit: 100,
          query: deferredSearch,
          stage: filters.stage,
          intent: filters.intent.trim(),
          hasHandoff: filters.hasHandoff,
          hermesReplied: filters.hermesReplied,
          from: periodStart(filters.period),
          origin: filters.origin,
        });
        if (requestId !== requestSequence.current) return;
        setLeads(result?.data || []);
        setTotal(result?.total || 0);
        setLoadedQuery({ key: queryKey, filters });
      } catch (requestError) {
        if (requestId !== requestSequence.current) return;
        setError(apiErrorMessage(requestError, "No se pudieron cargar los leads."));
      } finally {
        if (requestId !== requestSequence.current) return;
        readInFlight.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [deferredSearch, filters, page, queryKey],
  );

  const loadLeadsRef = useRef(loadLeads);
  loadLeadsRef.current = loadLeads;

  useEffect(() => { setPage(1); }, [deferredSearch, filters]);

  useEffect(() => {
    const timer = window.setTimeout(() => loadLeads(), 120);
    return () => {
      window.clearTimeout(timer);
      requestSequence.current += 1;
    };
  }, [loadLeads]);

  const leadsByStage = useMemo(() => {
    const grouped = Object.fromEntries(LEAD_STAGES.map((stage) => [stage, []]));
    leads.forEach((lead) => grouped[lead.stage]?.push(lead));
    return grouped;
  }, [leads]);

  const changeStage = useCallback(
    async (leadId, nextStage, focusKey) => {
      const current = leads.find((lead) => lead.id === leadId);
      if (!current || current.stage === nextStage || updatingId || mutationInFlight.current || readBlocked || readInFlight.current) return;
      if (!canMoveLeadStage(current, nextStage)) {
        setToast({ tone: 'error', message: 'Este cambio de etapa no está disponible. Los pagos se gestionan desde Inbox; una calificación incorrecta requiere corrección auditada.' });
        return;
      }
      const nextLabel = STAGE_META[nextStage]?.short || nextStage;
      if (
        !window.confirm(
          `¿Mover a ${contactName(current.contact)} a la etapa “${nextLabel}”?`,
        )
      ) {
        return;
      }

      const previousStage = current.stage;
      focusTarget.current = focusKey && document.activeElement === stageNodes.current.get(focusKey) ? focusKey : null;
      mutationInFlight.current = true;
      requestSequence.current += 1;
      setLoading(false);
      setRefreshing(false);
      setDraggedId("");
      setDragOverStage("");
      setUpdatingId(leadId);
      setLeads((items) =>
        items.map((lead) =>
          lead.id === leadId
            ? { ...lead, stage: nextStage, updatedAt: new Date().toISOString() }
            : lead,
        ),
      );
      try {
        const updated = await hermesApi.updateLead(leadId, { stage: nextStage });
        setLeads((items) =>
          items.map((lead) =>
            lead.id === leadId ? { ...lead, ...updated } : lead,
          ),
        );
        setToast({ tone: "success", message: `Lead movido a ${nextLabel}.` });
      } catch (requestError) {
        setLeads((items) =>
          items.map((lead) =>
            lead.id === leadId ? { ...lead, stage: previousStage } : lead,
          ),
        );
        setToast({
          tone: "error",
          message: apiErrorMessage(
            requestError,
            "No se pudo cambiar la etapa; restauramos el estado anterior.",
          ),
        });
      } finally {
        mutationInFlight.current = false;
        requestSequence.current += 1;
        if (mounted.current) {
          setUpdatingId("");
          loadLeadsRef.current();
        }
      }
    },
    [leads, updatingId, readBlocked],
  );

  const clearFilters = () => {
    setSearch("");
    setFilters(INITIAL_FILTERS);
  };

  return (
    <div className="crm-pipeline-page">
      <PageHeader
        eyebrow="Pipeline comercial"
        title="Leads y oportunidades"
        description={`${total} contactos observados en esta vista. NEW reúne conversaciones todavía sin señal comercial confirmada.`}
        actions={
          <button
            type="button"
            className="crm-button is-secondary"
            onClick={() => loadLeads(true)}
            disabled={loading || refreshing || Boolean(updatingId)}
          >
            <RefreshCw size={17} className={refreshing ? "crm-spin" : ""} />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
        }
      />

      <section className="crm-filter-bar" aria-label="Filtros del pipeline">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Nombre, teléfono, producto o intención…"
          label="Buscar leads"
        />
        <details className="crm-pipeline-filters">
          <summary>Filtros {Object.values(filters).filter(Boolean).length > 0 && `(${Object.values(filters).filter(Boolean).length})`}</summary>
        <div className="crm-filter-controls">
          <label>
            <span className="crm-sr-only">Etapa</span>
            <select
              value={filters.stage}
              onChange={(event) =>
                setFilters((value) => ({ ...value, stage: event.target.value }))
              }
            >
              <option value="">Todas las etapas</option>
              {LEAD_STAGES.map((stage) => (
                <option key={stage} value={stage}>{STAGE_META[stage].short}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="crm-sr-only">Periodo</span>
            <select
              value={filters.period}
              onChange={(event) =>
                setFilters((value) => ({ ...value, period: event.target.value }))
              }
            >
              <option value="">Cualquier periodo</option>
              <option value="today">Hoy</option>
              <option value="7d">Últimos 7 días</option>
              <option value="30d">Últimos 30 días</option>
            </select>
          </label>
          <label>
            <span className="crm-sr-only">Origen</span>
            <select value={filters.origin} onChange={(event) => setFilters((value) => ({ ...value, origin: event.target.value }))}>
              <option value="">Todos los orígenes</option>
              {ORIGIN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label>
            <span className="crm-sr-only">Handoff</span>
            <select
              value={filters.hasHandoff}
              onChange={(event) =>
                setFilters((value) => ({
                  ...value,
                  hasHandoff: event.target.value,
                }))
              }
            >
              <option value="">Todos los handoffs</option>
              <option value="true">Con handoff</option>
              <option value="false">Sin handoff</option>
            </select>
          </label>
          <label>
            <span className="crm-sr-only">Respuesta de Hermes</span>
            <select
              value={filters.hermesReplied}
              onChange={(event) =>
                setFilters((value) => ({
                  ...value,
                  hermesReplied: event.target.value,
                }))
              }
            >
              <option value="">Respuesta de Hermes</option>
              <option value="true">Hermes respondió</option>
              <option value="false">Sin respuesta de Hermes</option>
            </select>
          </label>
          <label className="crm-intent-filter">
            <span className="crm-sr-only">Intención exacta</span>
            <input
              value={filters.intent}
              onChange={(event) =>
                setFilters((value) => ({ ...value, intent: event.target.value }))
              }
              placeholder="Intención exacta"
            />
          </label>
          <button type="button" className="crm-filter-clear" onClick={clearFilters}>
            <Filter size={16} />
            Limpiar
          </button>
        </div>
        </details>
      </section>

      {updatingId && <p id="pipeline-write-status" className="crm-pipeline-feedback" role="status">Guardando cambio de etapa… Las acciones de etapa y actualización estarán disponibles al terminar.</p>}
      {readBlocked && !error && <p id="pipeline-read-status" className="crm-pipeline-feedback" role="status">Actualizando leads… Los cambios de etapa y el arrastre están pausados hasta disponer de datos actuales.</p>}
      {error && <p id="pipeline-read-status" className="crm-pipeline-feedback">Los cambios de etapa y el arrastre están pausados porque no se pudieron actualizar los datos. Reintenta la lectura.</p>}
      {error && <div className="crm-pipeline-feedback" role="alert">{error} <button type="button" disabled={Boolean(updatingId)} onClick={() => loadLeads()}>Reintentar</button></div>}

      {leads.length === 0 && !loading && !refreshing && !error && (
        <p className="crm-pipeline-feedback" role="status">No hay leads para estos filtros. Limpia los filtros o espera una nueva conversación de WhatsApp.</p>
      )}
        <>
          <section className={`crm-kanban ${styles.board}`} aria-label="Pipeline Kanban" tabIndex={0}>
            {LEAD_STAGES.map((stage) => (
              <div
                key={stage}
                className={`crm-kanban-column ${styles.column} is-${STAGE_META[stage].tone} ${
                  dragOverStage === stage ? "is-drag-over" : ""
                }`}
                onDragOver={(event) => {
                  if (mutationInFlight.current || readBlocked || readInFlight.current) return;
                  const draggedLead = leads.find((lead) => lead.id === draggedId);
                  if (canMoveLeadStage(draggedLead, stage)) {
                    event.preventDefault();
                    setDragOverStage(stage);
                  }
                }}
                onDragLeave={() => setDragOverStage("")}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOverStage("");
                  if (!readBlocked && !readInFlight.current && !mutationInFlight.current && canMoveLeadStage(leads.find((lead) => lead.id === draggedId), stage)) changeStage(draggedId, stage);
                  setDraggedId("");
                }}
              >
                <header>
                  <div>
                    <i aria-hidden="true" />
                    <strong>{STAGE_META[stage].label}</strong>
                  </div>
                  <span>{leadsByStage[stage].length}</span>
                </header>
                <div
                  className={`crm-kanban-stack ${styles.stack}`}
                  role="region"
                  aria-label={`Leads en ${STAGE_META[stage].label}`}
                  tabIndex={0}
                >
                  {leadsByStage[stage].length === 0 ? (
                    canMoveLeadStage(leads.find((lead) => lead.id === draggedId), stage) ? <div className="crm-kanban-empty">Suelta un lead aquí</div> : null
                  ) : (
                    leadsByStage[stage].map((lead) => (
                      <div key={lead.id}>
                        <LeadCard
                          lead={lead}
                          updating={updatingId === lead.id}
                          dragDisabled={Boolean(updatingId) || readBlocked}
                          onDragStart={(event) => {
                            if (mutationInFlight.current || readBlocked || readInFlight.current) event.preventDefault();
                            else setDraggedId(lead.id);
                          }}
                          onDragEnd={() => {
                            setDraggedId("");
                            setDragOverStage("");
                          }}
                        />
                        <StageSelect lead={lead} blocked={Boolean(updatingId) || readBlocked} readBlocked={readBlocked} changeStage={changeStage} className="crm-kanban-stage-select" focusKey={`board:${lead.id}`} stageNodes={stageNodes} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </section>

          <section className={`crm-lead-mobile-list ${styles.mobileList}`} aria-label="Lista de leads" tabIndex={0}>
            {leads.map((lead) => (
              <article key={lead.id}>
                <LeadCard lead={lead} updating={updatingId === lead.id} />
                <StageSelect lead={lead} blocked={Boolean(updatingId) || readBlocked} readBlocked={readBlocked} changeStage={changeStage} focusKey={`mobile:${lead.id}`} stageNodes={stageNodes} />
              </article>
            ))}
          </section>
          {total > 100 && (
            <nav className="crm-origin-pagination" aria-label="Páginas de leads">
              <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</button>
              <span>{page} de {Math.ceil(total / 100)}</span>
              <button type="button" disabled={page >= Math.ceil(total / 100)} onClick={() => setPage((value) => value + 1)}>Siguiente</button>
            </nav>
          )}
        </>

      <Toast
        message={toast?.message}
        tone={toast?.tone}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}

function StageSelect({ lead, blocked, readBlocked, changeStage, className, focusKey, stageNodes }) {
  return (
    <label className={className}>
      <span>Mover etapa</span>
      <select
        aria-label={`Mover etapa de ${contactName(lead.contact)}`}
        aria-disabled={blocked}
        aria-describedby={readBlocked ? "pipeline-read-status" : blocked ? "pipeline-write-status" : undefined}
        ref={(node) => { if (node) stageNodes.current.set(focusKey, node); else stageNodes.current.delete(focusKey); }}
        value={lead.stage}
        onChange={(event) => {
          const nextStage = event.target.value;
          if (blocked) event.target.value = lead.stage;
          else changeStage(lead.id, nextStage, focusKey);
        }}
      >
        {LEAD_STAGES.filter((stage) => stage === lead.stage || canMoveLeadStage(lead, stage)).map((stage) => (
          <option key={stage} value={stage}>{STAGE_META[stage].short}</option>
        ))}
      </select>
    </label>
  );
}

function LeadCard({ lead, updating, dragDisabled, onDragStart, onDragEnd }) {
  const handoff = activeHandoff(lead.conversation);
  const latestMessage = lead.conversation?.messages?.[0];
  return (
    <article
      className={`crm-lead-card ${updating ? "is-updating" : ""}`}
      draggable={Boolean(onDragStart) && !updating && !dragDisabled}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <div className="crm-lead-card-top">
        <div className="crm-avatar">{initials(contactName(lead.contact))}</div>
        <div className="crm-lead-card-name">
          <strong>{contactName(lead.contact)}</strong>
          <span><Phone size={13} />{contactPhone(lead.contact)}</span>
        </div>
        {onDragStart && <GripVertical size={18} className="crm-drag-handle" />}
      </div>

      <div className="crm-lead-card-tags">
        <OriginBadge attribution={lead.attribution} compact />
        {lead.conversation?.state?.detectedIntent && (
          <span><Bot size={13} />{lead.conversation.state.detectedIntent}</span>
        )}
        {handoff && (
          <span className="is-priority"><UserRoundCheck size={13} />Handoff</span>
        )}
      </div>

      <p>{lead.productOfInterest || "Interés todavía no definido"}</p>

      <div className="crm-lead-card-meta">
        <span>
          <MessageSquareText size={14} />
          {latestMessage?.content
            ? latestMessage.content.slice(0, 52)
            : lead.conversation?.state?.summary || "Sin resumen todavía"}
        </span>
        <span>
          <CalendarDays size={14} />
          {lead.nextAction || "Sin próxima acción"}
        </span>
      </div>

      <footer>
        <time>{relativeDate(lead.updatedAt)}</time>
        <Link
          href={`/admin/crm/leads/${lead.id}`}
          aria-label={`Abrir lead de ${contactName(lead.contact)}`}
        >
          Abrir <ArrowUpRight size={15} />
        </Link>
      </footer>
    </article>
  );
}
