import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../src/app/admin/crm/leads/page.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/app/admin/crm/leads/pipeline-view.css', import.meta.url), 'utf8');
const constants = readFileSync(new URL('../src/app/admin/crm/_components/constants.js', import.meta.url), 'utf8');

test('one horizontal row of contiguous stages uses a neutral canvas and colored header rules', () => {
  assert.match(css, /grid-auto-flow:\s*column;\s*grid-auto-columns:\s*max\(240px, calc\(\(100vw - var\(--crm-sidebar-width\)\) \/ 4\)\);\s*gap:\s*0/);
  assert.match(css, /header\s*\{[^}]*background:\s*#f5f5f5;\s*border-bottom:\s*2px solid var\(--stage-color\)/);
  assert.match(css, /max-width:\s*760px[\s\S]*grid-auto-columns:\s*minmax\(240px, 82%\)/);
  assert.match(page, /LEAD_STAGES\.map\(\(stage\) => \(\s*<div\s*key=\{stage\}/);
  const stages = constants.match(/export const LEAD_STAGES\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(stages);
  assert.equal((stages[1].match(/['"][A-Z_]+['"]/g) || []).length, 9);
});

test('empty and filtered results retain the board, feedback and filter controls', () => {
  assert.match(page, /leads\.length === 0 && !loading && !refreshing && !error && \([\s\S]*?role="status"[\s\S]*?No hay leads para estos filtros/);
  assert.match(page, /No hay leads para estos filtros[\s\S]*?<section className=(?:\{`|["'])crm-kanban/);
  assert.match(page, /<details className="crm-pipeline-filters">[\s\S]*?<summary>Filtros/);
  for (const label of ['Etapa', 'Periodo', 'Origen', 'Handoff', 'Respuesta de Hermes', 'Intención exacta']) assert.ok(page.includes(`>${label}</span>`));
  assert.match(page, /label="Buscar leads"/);
  assert.match(page, /onClick=\{clearFilters\}/);
});

test('keyboard, drag, stage permissions and request states remain available', () => {
  assert.match(page, /aria-label="Pipeline Kanban" tabIndex=\{0\}/);
  assert.match(page, /role="region"\s+aria-label=\{`Leads en \$\{STAGE_META\[stage\]\.label\}`\}\s+tabIndex=\{0\}/);
  assert.match(page, /canMoveLeadStage\(lead, stage\)/);
  assert.match(page, /onDragOver=/);
  assert.match(page, /canMoveLeadStage\(leads\.find\(\(lead\) => lead\.id === draggedId\), stage\) \? <div className="crm-kanban-empty">Suelta un lead aquí/);
  assert.match(page, /Mover etapa de \$\{contactName\(lead\.contact\)\}/);
  assert.match(page, /if \(!hasLoaded && loading\) return <div className="crm-pipeline-page"><LoadingState/);
  assert.match(page, /if \(!hasLoaded && error\) return <div className="crm-pipeline-page"><ErrorState/);
  assert.match(page, /disabled=\{loading \|\| refreshing \|\| Boolean\(updatingId\)\}/);
});
