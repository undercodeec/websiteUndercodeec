import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activateInboxContextModal, watchInboxContextBreakpoint } from '../src/lib/hermes/inbox-context-modal.mjs';

const css = readFileSync(new URL('../src/app/admin/crm/crm.css', import.meta.url), 'utf8');
const page = readFileSync(new URL('../src/app/admin/crm/inbox/page.jsx', import.meta.url), 'utf8');

test('context panel has a bounded, keyboard-accessible vertical scroll area', () => {
  assert.match(page, /<aside id="crm-inbox-context"[^>]*aria-label="Contexto de la conversación"[^>]*tabIndex=\{0\}/);
  assert.match(css, /\.crm-inbox\s*\{[^}]*height:\s*100%;\s*min-height:\s*0;/);
  assert.match(css, /\.crm-context-panel\s*\{[^}]*overflow-y:\s*auto;[^}]*overflow-x:\s*hidden;/);
  assert.match(css, /\.crm-context-panel:focus-visible\s*\{[^}]*outline:/);
});

test('long context values and controls fit within the panel', () => {
  assert.match(css, /\.crm-context-panel\s*\{[^}]*overflow-wrap:\s*anywhere;/);
  assert.match(css, /\.crm-context-summary p\s*\{[^}]*min-width:\s*0;/);
  assert.match(css, /\.crm-context-details dd\s*\{[^}]*min-width:\s*0;/);
  assert.match(css, /\.crm-context-profile strong,\s*\.crm-context-profile > span\s*\{[^}]*max-width:\s*100%/);
  assert.match(css, /\.crm-context-panel input,\s*\.crm-context-panel textarea\s*\{[^}]*max-width:\s*100%/);
  assert.match(css, /\.crm-context-panel \.crm-panel input,\s*\.crm-context-panel \.crm-panel textarea\s*\{[^}]*width:\s*100%/);
  assert.match(css, /\.crm-context-panel \.crm-origin-details-head > \*,\s*\.crm-context-panel \.crm-origin-references li > \*\s*\{[^}]*overflow-wrap:\s*anywhere/);
});

test('small screens can open and close the context without replacing the conversation', () => {
  assert.match(page, /aria-controls="crm-inbox-context"\s+aria-expanded=\{contextOpenFor === selectedId\}/);
  assert.match(page, /Cerrar contexto/);
  assert.match(page, /contextToggleRef\.current \|\| chatPanelRef\.current/);
  assert.match(css, /\.crm-context-panel\.is-open\s*\{[^}]*position:\s*absolute;[^}]*width:\s*min\(100%, 360px\)/);
  assert.match(css, /\.crm-context-toggle\s*\{\s*display:\s*inline-flex;/);
  assert.match(css, /grid-template-columns:\s*320px minmax\(0,1fr\) 280px/);
  assert.match(css, /grid-template-columns:\s*300px minmax\(0,1fr\)/);
  assert.match(css, /grid-template-columns:\s*290px minmax\(0,1fr\)/);
  assert.match(page, /if \(contextOpenFor === selectedId\) closeContext\(\)/);
  assert.match(page, /aria-modal=\{contextVisible && compactContext \? "true" : undefined\}/);
  assert.match(css, /\.crm-reopen-button\s*\{\s*font-size:\s*0;/);
  assert.match(css, /@media \(max-width:1000px\)\s*\{\s*\.crm-inbox\s*\{[^}]*display:\s*block;/);
  assert.match(css, /\.crm-inbox\.has-selection \.crm-chat-panel\s*\{\s*transform:\s*translateX\(0\)/);
  assert.match(page, /ref=\{inboxListRef\} tabIndex=\{-1\}/);
});

test('modal traps keyboard focus, closes on Escape or breakpoint change, and restores prior inert states', () => {
  const handlers = {};
  const doc = { addEventListener: (name, fn) => { handlers[name] = fn; }, removeEventListener: (name) => { delete handlers[name]; } };
  const media = { matches: true, addEventListener: (_, fn) => { handlers.change = fn; }, removeEventListener: () => { delete handlers.change; } };
  const sibling = { inert: false };
  const previouslyInert = { inert: true };
  const first = { getClientRects: () => [1], focus() { doc.activeElement = this; } };
  const last = { getClientRects: () => [1], focus() { doc.activeElement = this; } };
  const panel = { inert: false, focus() { doc.activeElement = this; }, querySelectorAll: () => [first, last], contains: (element) => [panel, first, last].includes(element) };
  const parent = { children: [panel, sibling] };
  const body = { children: [parent, previouslyInert] };
  doc.body = body; panel.parentElement = parent; parent.parentElement = body;
  const closes = [];
  const cleanup = activateInboxContextModal({ panel, document: doc, media, close: (restore) => closes.push(restore) });
  assert.equal(sibling.inert, true);
  assert.equal(doc.activeElement, panel);
  let prevented = false;
  handlers.keydown({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(doc.activeElement, last);
  handlers.keydown({ key: 'Tab', shiftKey: false, preventDefault() {} });
  assert.equal(doc.activeElement, first);
  handlers.keydown({ key: 'Escape', preventDefault() {} });
  media.matches = false; handlers.change();
  assert.deepEqual(closes, [true, false]);
  cleanup();
  assert.equal(sibling.inert, false);
  assert.equal(previouslyInert.inert, true);
  assert.deepEqual(handlers, {});
});

test('breakpoint watcher moves focus out of a desktop panel that becomes hidden', () => {
  let handler;
  const media = { matches: false, addEventListener: (_, fn) => { handler = fn; }, removeEventListener: (_, fn) => { assert.equal(handler, fn); handler = null; } };
  const focused = {};
  const doc = { activeElement: focused };
  const panel = { contains: (element) => element === focused };
  let moved = 0;
  const cleanup = watchInboxContextBreakpoint({ media, document: doc, panel: () => panel, focusCompact: () => { moved++; } });
  handler(); assert.equal(moved, 0);
  media.matches = true; handler(); assert.equal(moved, 1);
  doc.activeElement = {}; handler(); assert.equal(moved, 1);
  cleanup(); assert.equal(handler, null);
});
