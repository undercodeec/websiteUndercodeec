import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../src/app/admin/crm/leads/page.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/app/admin/crm/leads/pipeline.module.css', import.meta.url), 'utf8');

test('pipeline bounds the board and gives each stage a keyboard-accessible scroll region', () => {
  assert.match(page, /className=\{`crm-kanban-stack \$\{styles\.stack\}`\}[\s\S]*?role="region"[\s\S]*?aria-label=\{`Leads en \$\{STAGE_META\[stage\]\.label\}`\}[\s\S]*?tabIndex=\{0\}/);
  assert.match(css, /\.board:global\(\.crm-kanban\)\s*\{[^}]*height:\s*clamp\(/);
  assert.match(css, /\.column:global\(\.crm-kanban-column\)\s*\{[^}]*min-height:\s*0;[^}]*display:\s*flex;/);
  assert.match(css, /\.stack:global\(\.crm-kanban-stack\)\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/);
  assert.match(css, /\.stack > \*\s*\{\s*flex-shrink:\s*0;/);
});

test('mobile list remains labeled, focusable and independently scrollable', () => {
  assert.match(page, /className=\{`crm-lead-mobile-list \$\{styles\.mobileList\}`\} aria-label="Lista de leads" tabIndex=\{0\}/);
  assert.match(css, /\.mobileList:global\(\.crm-lead-mobile-list\)\s*\{[^}]*max-height:\s*clamp\([^}]*overflow-y:\s*auto;/);
  assert.match(css, /\.mobileList > \*\s*\{\s*flex-shrink:\s*0;/);
  assert.match(css, /\.stack:focus-visible,\s*\.mobileList:focus-visible/);
});
