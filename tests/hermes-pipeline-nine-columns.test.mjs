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
    const css = [base, moduleCss, theme].join('\n');
    const columns = stages.map((stage) => `<div class="crm-kanban-column column"><header>${stage}</header><div class="crm-kanban-stack stack" ${withModule ? 'tabindex="0"' : ''}>${'<div style="height:100px;flex-shrink:0"><a href="#">fixture</a></div>'.repeat(12)}</div></div>`).join('');
    await page.setContent(`<style>${css}</style><main class="crm-root"><section class="crm-kanban board" tabindex="0">${columns}</section><section class="crm-lead-mobile-list mobileList"><label>Mover etapa<select><option>Nuevo</option></select></label></section></main>`);
    const result = await page.locator('.crm-kanban').evaluate((board) => {
      const columns = [...board.children];
      const stacks = columns.map((column) => column.querySelector('.stack'));
      stacks[0].scrollTop = 120;
      board.scrollLeft = 300;
      return { tops: columns.map((column) => column.getBoundingClientRect().top), widths: columns.map((column) => column.getBoundingClientRect().width), scrollWidth: board.scrollWidth, clientWidth: board.clientWidth, scrollLeft: board.scrollLeft, first: stacks[0].scrollTop, second: stacks[1].scrollTop };
    });
    assert.equal(new Set(result.tops).size, 1);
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
    assert.equal(await page.locator('.crm-kanban').isVisible(), false);
    assert.equal(await page.locator('.crm-lead-mobile-list select').isVisible(), true);
    await page.locator('.crm-lead-mobile-list select').focus();
    const outline = () => page.locator('.crm-lead-mobile-list select').evaluate((element) => {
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
  assert.match(pageSource, /if \(canMoveLeadStage\(leads\.find\(\(lead\) => lead\.id === draggedId\), stage\)\) changeStage\(draggedId, stage\)/);
  assert.match(pageSource, /LEAD_STAGES\.filter\(\(stage\) => stage === lead\.stage \|\| canMoveLeadStage\(lead, stage\)\)/);
  assert.equal((pageSource.match(/<StageSelect lead=\{lead\}/g) || []).length, 2);
  assert.match(pageSource, /onChange=\{\(event\) => changeStage\(lead\.id, event\.target\.value\)\}/);
});

test('theme supplies standalone horizontal and vertical scrolling and visible focus', () => {
  assert.equal(stages.length, 9);
  assert.match(theme, /\.crm-root \.crm-kanban\s*\{[^}]*height:\s*clamp\([^}]*grid-auto-flow:\s*column;[^}]*grid-auto-columns:\s*minmax\(238px/);
  assert.match(theme, /\.crm-root \.crm-kanban-column\s*\{[^}]*min-height:\s*0;[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
  assert.match(theme, /\.crm-root \.crm-kanban-stack\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/);
  assert.match(theme, /\.crm-lead-mobile-list select:focus-visible[\s\S]*?outline:\s*3px solid #245fca/);
  assert.match(theme, /@media \(forced-colors: active\)[\s\S]*?\.crm-lead-mobile-list select:focus-visible[\s\S]*?outline:\s*3px solid Highlight/);
});
