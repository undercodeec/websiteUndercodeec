// Real React/DOM and the production page, bundled with in-memory API/UI fixtures.
// No server, authentication, backend, or network is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const webpack = require('next/dist/compiled/webpack/webpack').webpack;
const root = resolve(import.meta.dirname, '..');
const browserPath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, chromium.executablePath(), ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((p) => [join(p, 'Google/Chrome/Application/chrome.exe'), join(p, 'Microsoft/Edge/Application/msedge.exe')]), '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));

for (const withoutModule of [false, true]) test(`real React preserves focus and request state ${withoutModule ? 'without optional module' : 'as checked out'}`, { timeout: 60000 }, async (t) => {
  if (!browserPath) return t.skip('Chromium executable not found');
  const dir = await mkdtemp(join(process.env.TEMP || tmpdir(), 'pipeline-react-'));
  let browser;
  try {
    let source = await readFile(join(root, 'src/app/admin/crm/leads/page.jsx'), 'utf8');
    if (withoutModule) source = source.replace(/^import\s+styles\s+from\s+['"].*pipeline\.module\.css['"];?\s*$/m, '').replace(/\s*\$\{styles\.[A-Za-z]+\}/g, '');
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    const rewritten = js.replace(/from (["'])([^"']+)\1/g, (whole, quote, path) => {
      if (path === 'react' || path === 'react/jsx-runtime') return whole;
      if (path === '@/lib/hermes/lead-stage-transitions.mjs') return `from ${JSON.stringify(join(root, 'src/lib/hermes/lead-stage-transitions.mjs').replaceAll('\\', '/'))}`;
      return `from ${quote}./mock.js${quote}`;
    });
    await writeFile(join(dir, 'page.js'), rewritten);
    await writeFile(join(dir, 'mock.js'), `
import React from 'react';
export default function Mock(){return null};
export const ArrowUpRight=Mock,Bot=Mock,CalendarDays=Mock,Filter=Mock,GripVertical=Mock,MessageSquareText=Mock,Phone=Mock,RefreshCw=Mock,UserRoundCheck=Mock;
export const ORIGIN_OPTIONS=[];
export const LEAD_STAGES=['NEW','CONTACTED','QUALIFIED','PROPOSAL','NEGOTIATION','PAYMENT_PENDING','PAYMENT_REVIEW','WON','LOST'];
export const STAGE_META=Object.fromEntries(LEAD_STAGES.map(s=>[s,{label:s,short:s,tone:'blue'}]));
export const activeHandoff=()=>false, contactName=c=>c?.name||'Sin nombre', contactPhone=()=>'',initials=()=>'',relativeDate=()=>'',apiErrorMessage=e=>e.message;
export const hermesApi={leads:params=>new Promise((resolve,reject)=>window.requests.push({params,resolve,reject})), updateLead:(id,body)=>new Promise((resolve,reject)=>window.mutations.push({id,body,resolve,reject}))};
export function PageHeader({title,description,actions}){return React.createElement('header',null,title,description,actions)}
export function SearchField({value,onChange,label}){return React.createElement('input',{'aria-label':label,value,onChange:e=>onChange(e.target.value)})}
export function LoadingState(){return React.createElement('div',{role:'status'},'Initial loading')}
export function ErrorState({message,onRetry}){return React.createElement('div',{role:'alert'},message,React.createElement('button',{onClick:onRetry},'Reintentar'))}
export function Toast(){return null}
`);
    await writeFile(join(dir, 'entry.js'), `import React from 'react'; import {createRoot} from 'react-dom/client'; import Page from './page.js'; window.requests=[]; window.mutations=[]; createRoot(document.getElementById('app')).render(React.createElement(Page));`);
    await new Promise((ok, fail) => webpack({ mode: 'development', entry: join(dir, 'entry.js'), output: { path: dir, filename: 'bundle.js' }, resolve: { modules: [join(root, 'node_modules'), 'node_modules'] }, devtool: false }, (err, stats) => err || stats.hasErrors() ? fail(err || new Error(stats.toString({ all: false, errors: true }))) : ok()));
    browser = await chromium.launch({ headless: true, executablePath: browserPath });
    const page = await browser.newPage();
    await page.route('**/*', route => route.abort());
    await page.setContent('<div id="app"></div>');
    await page.addScriptTag({ path: join(dir, 'bundle.js') });
    await page.waitForFunction(() => window.requests.length === 1);
    await page.evaluate(() => window.requests[0].resolve({data: [{id:'fixture-1', stage:'NEW', contact:{name:'Contacto ficticio'}}], total: 1}));
    await page.locator('summary').click();
    const stage = page.locator('label').filter({has: page.locator('span', {hasText: /^Etapa$/})}).locator('select');
    await stage.focus();
    await stage.selectOption('CONTACTED');
    await page.waitForFunction(() => window.requests.length === 2);
    assert.equal(await page.locator('details').evaluate(e => e.open), true);
    assert.equal(await stage.evaluate(e => e === document.activeElement), true);
    assert.equal(await page.getByRole('status').filter({hasText:'Actualizando leads'}).count(), 1);
    assert.ok(await page.getByText('Contacto ficticio').count() > 0);
    const search = page.getByLabel('Buscar leads');
    await search.fill('primero');
    await page.waitForFunction(() => window.requests.length === 3);
    await search.fill('segundo');
    await page.waitForFunction(() => window.requests.length === 4);
    await page.evaluate(() => window.requests[3].resolve({data: [], total: 23}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));
    assert.equal(await page.getByText('No hay leads para estos filtros.', {exact:false}).count(), 1);
    await page.evaluate(() => { window.requests[1].resolve({data: [],total: 91}); window.requests[2].reject(new Error('Error obsoleto')); });
    await page.waitForTimeout(50);
    assert.match(await page.locator('header').first().innerText(), /23 contactos/);
    assert.doesNotMatch(await page.locator('header').first().innerText(), /91 contactos/);
    assert.equal(await page.locator('details').evaluate(e => e.open), true);
    assert.equal(await search.evaluate(e => e === document.activeElement), true);
    assert.equal(await search.inputValue(), 'segundo');
    assert.equal(await page.getByRole('alert').count(), 0);
    await search.fill('error');
    await page.waitForFunction(() => window.requests.length === 5);
    assert.equal(await page.getByRole('status').filter({hasText:'Actualizando leads'}).count(), 1);
    assert.equal(await page.getByText('No hay leads para estos filtros.', {exact:false}).count(), 0);
    await page.evaluate(() => window.requests[4].reject(new Error('Error simulado')));
    await page.getByRole('alert').getByText('Error simulado').waitFor();
    assert.equal(await page.getByText('No hay leads para estos filtros.', {exact:false}).count(), 0);
    assert.equal(await page.locator('details').evaluate(e => e.open), true);
    assert.equal(await search.evaluate(e => e === document.activeElement), true);
    await page.getByRole('button', {name:'Reintentar'}).click();
    await page.waitForFunction(() => window.requests.length === 6);
    assert.equal(await page.getByText('No hay leads para estos filtros.', {exact:false}).count(), 0);
    await page.evaluate(() => window.requests[5].resolve({data:[{id:'fixture-1',stage:'NEW',contact:{name:'Contacto ficticio'}},{id:'fixture-2',stage:'CONTACTED',contact:{name:'Otro ficticio'}}],total:2}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));
    assert.equal(await page.getByRole('alert').count(), 0);
    assert.equal(await page.locator('.crm-kanban-column').count(), 9);

    page.on('dialog', dialog => dialog.accept());
    const boardSelect = page.locator('.crm-kanban-stage-select select').first();
    const blockedCount = () => page.locator('.crm-kanban-stage-select select[aria-disabled="true"], .crm-lead-mobile-list select[aria-disabled="true"]').count();
    const attempt = () => page.locator('.crm-kanban-stage-select select').first().evaluate(el => { el.value = 'CONTACTED'; el.dispatchEvent(new Event('change', {bubbles:true})); });

    // Refresh keeps stale cards visible but cannot write, including failed reads.
    await page.getByRole('button', {name:'Actualizar', exact:true}).click();
    await page.waitForFunction(() => window.requests.length === 7);
    assert.equal(await blockedCount(), 4);
    assert.equal(await page.locator('.crm-kanban .crm-lead-card[draggable="false"]').count(), 2);
    await attempt();
    assert.equal(await page.evaluate(() => window.mutations.length), 0);
    await page.evaluate(() => window.requests[6].reject(new Error('Lectura fallida')));
    await page.getByRole('alert').getByText('Lectura fallida').waitFor();
    assert.equal(await blockedCount(), 4);
    await attempt();
    assert.equal(await page.evaluate(() => window.mutations.length), 0);
    await page.getByRole('button', {name:'Reintentar'}).click();
    await page.waitForFunction(() => window.requests.length === 8);
    assert.equal(await blockedCount(), 4);
    await page.evaluate(() => window.requests[7].resolve({data:[{id:'fixture-1',stage:'NEW',contact:{name:'Contacto ficticio'}},{id:'fixture-2',stage:'CONTACTED',contact:{name:'Otro ficticio'}}],total:2}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));

    // The selector is remounted in a new column; focus follows through write and read.
    await boardSelect.focus();
    await boardSelect.selectOption('CONTACTED');
    await page.waitForFunction(() => window.mutations.length === 1);
    let focused = page.locator('.crm-kanban-stage-select select:focus');
    assert.equal(await focused.inputValue(), 'CONTACTED');
    assert.equal(await blockedCount(), 4);
    await search.fill('despu?s');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.requests.length), 8);
    await page.evaluate(() => window.mutations[0].resolve({stage:'CONTACTED'}));
    await page.waitForFunction(() => window.requests.length === 9);
    assert.equal(await page.evaluate(() => window.requests[8].params.query), 'despu?s');
    assert.equal(await search.evaluate(e => e === document.activeElement), true);
    await page.evaluate(() => window.requests[8].resolve({data:[{id:'fixture-1',stage:'CONTACTED',contact:{name:'Contacto ficticio'}},{id:'fixture-2',stage:'CONTACTED',contact:{name:'Otro ficticio'}}],total:2}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));
    assert.equal(await search.evaluate(e => e === document.activeElement), true);

    // Failure remounts back to the old column and preserves focus across revalidation.
    await boardSelect.focus();
    await boardSelect.selectOption('QUALIFIED');
    await page.waitForFunction(() => window.mutations.length === 2);
    assert.equal(await page.locator('.crm-kanban-stage-select select:focus').inputValue(), 'QUALIFIED');
    await page.evaluate(() => window.mutations[1].reject(new Error('Escritura fallida')));
    await page.waitForFunction(() => window.requests.length === 10);
    focused = page.locator('.crm-kanban-stage-select select:focus');
    assert.equal(await focused.inputValue(), 'CONTACTED');
    assert.equal(await blockedCount(), 4);
    await page.evaluate(() => window.requests[9].resolve({data:[{id:'fixture-1',stage:'CONTACTED',contact:{name:'Contacto ficticio'}},{id:'fixture-2',stage:'CONTACTED',contact:{name:'Otro ficticio'}}],total:2}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));
    assert.equal(await page.locator('.crm-kanban-stage-select select:focus').inputValue(), 'CONTACTED');

    // Filter edits block immediately, before the debounce, and while the read fails.
    await search.fill('filtro nuevo');
    assert.equal(await blockedCount(), 4);
    await attempt();
    assert.equal(await page.evaluate(() => window.mutations.length), 2);
    await page.waitForFunction(() => window.requests.length === 11);
    await page.evaluate(() => window.requests[10].reject(new Error('Revalidaci?n fallida')));
    await page.getByRole('alert').getByText('Revalidaci?n fallida').waitFor();
    assert.equal(await blockedCount(), 4);
    assert.equal(await search.isEnabled(), true);
    await page.getByRole('button', {name:'Reintentar'}).click();
    await page.waitForFunction(() => window.requests.length === 12);
    await page.evaluate(() => window.requests[11].resolve({data:[{id:'fixture-1',stage:'CONTACTED',contact:{name:'Contacto ficticio'}}],total:1}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));
    assert.equal(await blockedCount(), 0);
    await boardSelect.focus();
    await boardSelect.selectOption('QUALIFIED');
    await page.waitForFunction(() => window.mutations.length === 3);
    assert.equal(await page.locator('.crm-kanban-stage-select select:focus').inputValue(), 'QUALIFIED');
    await page.evaluate(() => window.mutations[2].resolve({stage:'QUALIFIED'}));
    await page.waitForFunction(() => window.requests.length === 13);
    assert.equal(await page.locator('.crm-kanban-stage-select select:focus').inputValue(), 'QUALIFIED');
    await page.evaluate(() => window.requests[12].resolve({data:[{id:'fixture-1',stage:'QUALIFIED',contact:{name:'Contacto ficticio'}}],total:1}));
    await page.waitForFunction(() => !document.body.textContent.includes('Actualizando leads'));
    assert.equal(await page.locator('.crm-kanban-stage-select select:focus').inputValue(), 'QUALIFIED');
  } finally {
    await browser?.close();
    await rm(dir, { recursive: true, force: true });
  }
});
