import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const constants = read('../src/app/admin/crm/_components/constants.js');
const pageSource = read('../src/app/admin/crm/leads/page.jsx');
const stages = [...constants.match(/export const LEAD_STAGES = \[([\s\S]*?)\];/)[1].matchAll(/"([A-Z_]+)"/g)].map((m) => m[1]);
const base = read('../src/app/admin/crm/crm.css');
const moduleUrl = new URL('../src/app/admin/crm/leads/pipeline.module.css', import.meta.url);
const theme = read('../src/app/admin/crm/demo-theme.css');
const view = read('../src/app/admin/crm/leads/pipeline-view.css');
const chromiumCandidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  chromium.executablePath(),
  ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((root) => [join(root, 'Google/Chrome/Application/chrome.exe'), join(root, 'Microsoft/Edge/Application/msedge.exe')]),
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable', '/usr/bin/microsoft-edge',
].filter(Boolean);
const executablePath = chromiumCandidates.find((path) => existsSync(path));

for (const withModule of [false, true]) test(`nine columns and accessible scrolling with${withModule ? '' : 'out'} CSS module`, async (t) => {
  assert.equal(stages.length, 9);
  if (withModule && !existsSync(fileURLToPath(moduleUrl))) {
    t.skip('Optional pre-existing CSS module is absent');
    return;
  }
  if (!executablePath) {
    t.skip('Chromium executable not found; visual browser check unavailable');
    return;
  }
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const moduleCss = withModule ? readFileSync(moduleUrl, 'utf8').replace(/:global\(([^)]+)\)/g, '$1') : '';
    const css = [base, moduleCss, theme, view].join('\n');
    const columns = stages.map((stage) => `<div class="crm-kanban-column${withModule ? ' column' : ''}"><header><div><strong>${stage}</strong></div><span>0</span></header><div class="crm-kanban-stack${withModule ? ' stack' : ''}" role="region" aria-label="Leads en ${stage}" tabindex="0"><label class="crm-kanban-stage-select">Mover etapa<select aria-label="Mover etapa"><option>Nuevo</option></select></label>${'<div style="height:100px;flex-shrink:0"><a href="#">fixture</a></div>'.repeat(12)}</div></div>`).join('');
    await page.setContent(`<style>${css}</style><main class="crm-root"><div class="crm-pipeline-page"><section class="crm-kanban${withModule ? ' board' : ''}" tabindex="0">${columns}</section><section class="crm-lead-mobile-list${withModule ? ' mobileList' : ''}"><label>Mover etapa<select><option>Nuevo</option></select></label></section></div></main>`);
    const result = await page.locator('.crm-kanban').evaluate((board) => {
      const columns = [...board.children];
      const stacks = columns.map((column) => column.querySelector('.crm-kanban-stack'));
      stacks[0].scrollTop = 120;
      board.scrollLeft = 300;
      return { tops: columns.map((column) => column.getBoundingClientRect().top), heights: columns.map((column) => column.getBoundingClientRect().height), widths: columns.map((column) => column.getBoundingClientRect().width), scrollWidth: board.scrollWidth, clientWidth: board.clientWidth, scrollLeft: board.scrollLeft, first: stacks[0].scrollTop, second: stacks[1].scrollTop };
    });
    assert.equal(new Set(result.tops).size, 1);
    assert.equal(new Set(result.heights).size, 1);
    assert.ok(result.widths.every((width) => width >= 238));
    assert.ok(result.scrollWidth > result.clientWidth && result.scrollLeft > 0);
    assert.ok(result.first > 0 && result.second === 0);
    await page.locator('.crm-kanban').focus();
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('crm-kanban')), true);
    await page.locator('.crm-kanban').evaluate((board) => { board.scrollLeft = 0; });
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.crm-kanban').scrollLeft > 0);
    const firstStack = page.locator('.crm-kanban-stack').first();
    await firstStack.evaluate((stack) => { stack.scrollTop = 0; });
    await firstStack.locator('a').first().focus();
    await page.keyboard.press('PageDown');
    await page.waitForFunction(() => document.querySelector('.crm-kanban-stack').scrollTop > 0);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('.crm-kanban').isVisible(), true);
    assert.equal(await page.locator('.crm-lead-mobile-list').isVisible(), false);
    const mobileSelect = page.locator('.crm-kanban-stage-select select').first();
    assert.ok(await mobileSelect.evaluate((element) => element.getBoundingClientRect().height) >= 44);
    await mobileSelect.focus();
    const outline = () => mobileSelect.evaluate((element) => {
      const style = getComputedStyle(element);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth), color: style.outlineColor, focus: element.matches(':focus-visible') };
    });
    const normalFocus = await outline();
    assert.ok(normalFocus.focus && normalFocus.style !== 'none' && normalFocus.width >= 3);
    await page.emulateMedia({ forcedColors: 'active' });
    const forcedFocus = await outline();
    assert.ok(forcedFocus.focus && forcedFocus.style !== 'none' && forcedFocus.width >= 3);
    assert.equal(forcedFocus.color, await page.evaluate(() => { const e = document.createElement('i'); e.style.color = 'Highlight'; document.body.append(e); return getComputedStyle(e).color; }));
  } finally {
    await browser.close();
  }
});

test('both selectors and drag/drop use the existing stage validation and handler', () => {
  assert.equal(stages.length, 9);
  assert.match(pageSource, /if \(!canMoveLeadStage\(current, nextStage\)\)/);
  assert.match(pageSource, /if \(!mutationInFlight\.current && canMoveLeadStage\(leads\.find\(\(lead\) => lead\.id === draggedId\), stage\)\) changeStage\(draggedId, stage\)/);
  assert.match(pageSource, /LEAD_STAGES\.filter\(\(stage\) => stage === lead\.stage \|\| canMoveLeadStage\(lead, stage\)\)/);
  assert.equal((pageSource.match(/<StageSelect lead=\{lead\}/g) || []).length, 2);
  assert.match(pageSource, /onChange=\{\(event\) => changeStage\(lead\.id, event\.target\.value\)\}/);
});

test('theme supplies standalone horizontal and vertical scrolling and visible focus', () => {
  assert.equal(stages.length, 9);
  assert.match(theme, /\.crm-root \.crm-kanban\s*\{[^}]*height:\s*clamp\([^}]*grid-auto-flow:\s*column;[^}]*grid-auto-columns:\s*minmax\(238px/);
  assert.match(theme, /\.crm-root \.crm-kanban-column\s*\{[^}]*min-height:\s*0;[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
  assert.match(theme, /\.crm-root \.crm-kanban-stack\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/);
  assert.match(theme, /\.crm-kanban-stage-select select:focus-visible[\s\S]*?outline:\s*3px solid #245fca/);
  assert.match(view, /@media \(forced-colors: active\)[\s\S]*?\.crm-kanban-stage-select select:focus-visible[\s\S]*?outline:\s*3px solid Highlight/);
});

test('desktop leads geometry stays compact for empty and loading states, without changing collapsed or other pages', async (t) => {
  if (!executablePath) return t.skip('Chromium executable not found');
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage({ viewport: { width: 1248, height: 540 } });
    const columns = stages.map((stage) => `<div class="crm-kanban-column"><header><div><strong>${stage}</strong></div><span>0</span></header><div class="crm-kanban-stack"></div></div>`).join('');
    await page.setContent(`<style>body{margin:0}${base}\n${theme}\n${view}</style><div class="crm-root"><aside class="crm-sidebar"><div class="crm-brand">Hermes</div></aside><main class="crm-main"><div class="crm-topbar">Barra</div><div class="crm-content"><div class="crm-pipeline-page"><div class="crm-page-header"><div><span class="crm-eyebrow">Pipeline comercial</span><h1>Leads y oportunidades</h1><p>0 contactos observados en esta vista. NEW reúne conversaciones todavía sin señal comercial confirmada.</p></div><div class="crm-page-actions"><button class="crm-button">Actualizar</button></div></div><section class="crm-filter-bar"><label class="crm-search-field"><input aria-label="Buscar leads"></label><details class="crm-pipeline-filters"><summary>Filtros</summary><div class="crm-filter-controls"><label>Etapa <select><option>Todas</option></select></label></div></details></section><p class="crm-pipeline-feedback" role="status">No hay leads para estos filtros.</p><section class="crm-kanban" tabindex="0">${columns}</section></div></div></main></div>`);
    const geometry = await page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect();
      return { sidebar: box('.crm-sidebar').width, topbar: box('.crm-topbar').height, boardY: box('.crm-kanban').top, boardStyle: getComputedStyle(document.querySelector('.crm-kanban')).gridTemplateColumns, columns: [...document.querySelectorAll('.crm-kanban-column')].map(e => ({left:e.getBoundingClientRect().left, width:e.getBoundingClientRect().width})), boardRight:box('.crm-kanban').right };
    });
    assert.equal(geometry.sidebar, 193);
    assert.equal(geometry.topbar, 54);
    assert.ok(geometry.boardY >= 118 && geometry.boardY <= 140, `board top: ${geometry.boardY}`);
    assert.equal(geometry.columns.length, 9);
    assert.ok(geometry.columns[3].left + geometry.columns[3].width <= geometry.boardRight + 1);
    assert.ok(geometry.columns[0].width >= 250 && geometry.columns[0].width <= 270, JSON.stringify(geometry));
    const summary = page.locator('summary');
    const before = await summary.boundingBox();
    await summary.click();
    const after = await summary.boundingBox();
    assert.equal(after.x, before.x);
    assert.equal(after.y, before.y);
    assert.equal(await page.locator('details').evaluate(e => e.open), true);
    await page.locator('.crm-root').evaluate(e => e.classList.add('is-sidebar-collapsed'));
    await page.waitForFunction(() => document.querySelector('.crm-sidebar').getBoundingClientRect().width <= 1);
    assert.ok(await page.locator('.crm-sidebar').evaluate(e => e.getBoundingClientRect().width) <= 1);
    await page.locator('.crm-pipeline-page').evaluate(e => { e.innerHTML = '<div role="status">Cargando</div>'; });
    assert.equal(await page.locator('.crm-topbar').evaluate(e => e.getBoundingClientRect().height), 54);
    await page.locator('.crm-pipeline-page').evaluate(e => e.classList.remove('crm-pipeline-page'));
    await page.locator('.crm-root').evaluate(e => e.classList.remove('is-sidebar-collapsed'));
    await page.waitForFunction(() => document.querySelector('.crm-sidebar').getBoundingClientRect().width === 240);
    assert.equal(await page.locator('.crm-sidebar').evaluate(e => e.getBoundingClientRect().width), 240);
    assert.equal(await page.locator('.crm-topbar').evaluate(e => e.getBoundingClientRect().height), 66);
  } finally { await browser.close(); }
});

test('mobile filter popup remains inside the content and keyboard reachable with either sidebar state', async (t) => {
  if (!executablePath) return t.skip('Chromium executable not found');
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage();
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      await page.setContent(`<style>body{margin:0}*{box-sizing:border-box}${base}\n${theme}\n${view}</style><div class="crm-root"><aside class="crm-sidebar"><div class="crm-brand">Hermes</div></aside><main class="crm-main"><div class="crm-topbar">Barra</div><div class="crm-content"><div class="crm-pipeline-page"><div class="crm-page-header"><h1>Leads</h1></div><section class="crm-filter-bar"><label class="crm-search-field"><input aria-label="Buscar leads"></label><details class="crm-pipeline-filters"><summary>Filtros</summary><div class="crm-filter-controls"><label><span>Etapa</span><select aria-label="Etapa"><option value="">Todas</option><option value="NEW">Nuevo</option></select></label><label><span>Intención</span><input aria-label="Intención"></label><button type="button">Limpiar</button></div></details></section><section class="crm-kanban" tabindex="0"><div class="crm-kanban-column"><header>NEW</header></div></section></div></div></main></div>`);
      for (const collapsed of [false, true]) {
        await page.locator('.crm-root').evaluate((e, value) => e.classList.toggle('is-sidebar-collapsed', value), collapsed);
        await page.waitForFunction(value => Math.abs(document.querySelector('.crm-main').getBoundingClientRect().left - value) < 1, collapsed ? 0 : 72);
        const summary = page.locator('summary');
        await summary.focus();
        await page.keyboard.press('Enter');
        const panel = page.locator('.crm-filter-controls');
        const bounds = await panel.boundingBox();
        const content = await page.locator('.crm-content').boundingBox();
        assert.ok(bounds.x >= content.x - 1 && bounds.x + bounds.width <= width + 1, JSON.stringify({ width, collapsed, bounds, content }));
        await page.keyboard.press('Tab');
        assert.equal(await page.getByLabel('Etapa').evaluate(e => e === document.activeElement), true);
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.getByLabel('Etapa').inputValue(), 'NEW');
        await page.getByLabel('Intención').click();
        await page.getByLabel('Intención').fill('ficticio');
        assert.equal(await page.getByLabel('Intención').inputValue(), 'ficticio');
        await page.getByRole('button', {name:'Limpiar'}).click();
        await summary.click();
      }
    }
  } finally { await browser.close(); }
});

test('board fills available viewport height while pagination and independent column scrolling remain reachable', async (t) => {
  if (!executablePath) return t.skip('Chromium executable not found');
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage();
    const columns = stages.map((stage) => `<div class="crm-kanban-column"><header><div><strong>${stage}</strong></div></header><div class="crm-kanban-stack" role="region" aria-label="Leads en ${stage}" tabindex="0">${'<div style="height:100px;flex-shrink:0"><a href="#">Lead ficticio</a></div>'.repeat(15)}</div></div>`).join('');
    for (const size of [{width:1248,height:540}, {width:1248,height:900}, {width:320,height:360}]) {
      await page.setViewportSize(size);
      await page.setContent(`<style>body{margin:0}*{box-sizing:border-box}${base}\n${theme}\n${view}</style><div class="crm-root"><aside class="crm-sidebar"><div class="crm-brand">Hermes</div></aside><main class="crm-main"><div class="crm-topbar">Barra</div><div class="crm-content"><div class="crm-pipeline-page"><div class="crm-page-header"><div><span class="crm-eyebrow">Pipeline comercial</span><h1>Leads y oportunidades</h1><p>0 contactos observados en esta vista. NEW reúne conversaciones todavía sin señal comercial confirmada.</p></div><div class="crm-page-actions"><button>Actualizar</button></div></div><section class="crm-filter-bar"><label class="crm-search-field"><input aria-label="Buscar leads"></label><details class="crm-pipeline-filters"><summary>Filtros</summary><div class="crm-filter-controls"><select aria-label="Etapa"><option>Todas</option></select></div></details></section><p class="crm-pipeline-feedback" role="status">No hay leads para estos filtros.</p><section class="crm-kanban" tabindex="0">${columns}</section></div></div></main></div>`);
      const board = page.locator('.crm-kanban');
      let b = await board.boundingBox();
      if (size.width > 1000) assert.ok(Math.abs(b.y + b.height - size.height) <= 2, JSON.stringify({size, board:b}));
      assert.ok(b.height >= 240);
      assert.ok(b.height < size.height + 1, JSON.stringify({size, board:b}));
      const scroll = await board.evaluate(e => { const stack = e.querySelector('.crm-kanban-stack'); stack.scrollTop = 100; e.scrollLeft = 300; return {first:stack.scrollTop, other:e.querySelectorAll('.crm-kanban-stack')[1].scrollTop, x:e.scrollLeft}; });
      assert.ok(scroll.first > 0 && scroll.other === 0 && scroll.x > 0, JSON.stringify({size, scroll}));
      await page.locator('summary').click();
      assert.equal(await page.getByLabel('Etapa').isVisible(), true);
      await page.locator('summary').click();
      await page.locator('.crm-pipeline-page').evaluate(e => e.insertAdjacentHTML('beforeend', '<nav class="crm-origin-pagination" aria-label="Páginas de leads"><button>Anterior</button><span>1 de 2</span><button>Siguiente</button></nav>'));
      const next = page.getByRole('button', {name:'Siguiente'});
      await next.focus();
      assert.equal(await next.evaluate(e => e === document.activeElement), true);
      b = await board.boundingBox();
      const nav = await page.locator('.crm-origin-pagination').boundingBox();
      assert.ok(b.y + b.height <= nav.y + 1, JSON.stringify({size, board:b, nav}));
      if (size.width > 1000) assert.ok(nav.y + nav.height <= size.height + 2, JSON.stringify({size, nav}));
      else assert.ok(await next.isVisible()); // Short screens scroll the page rather than clip pagination.
    }
  } finally { await browser.close(); }
});
