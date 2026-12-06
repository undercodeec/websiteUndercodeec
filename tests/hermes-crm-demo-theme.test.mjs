import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "@playwright/test";
import { browserSkip, executablePath } from "./chromium-test-browser.mjs";

const layout = await readFile(new URL("../src/app/admin/crm/layout.jsx", import.meta.url), "utf8");
const base = await readFile(new URL("../src/app/admin/crm/crm.css", import.meta.url), "utf8");
const theme = await readFile(new URL("../src/app/admin/crm/demo-theme.css", import.meta.url), "utf8");
const luminance = (rgb) => {
  const channels = rgb.match(/\d+(?:\.\d+)?/g).slice(0, 3).map((value) => {
    const normalized = Number(value) / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test("the light skin loads after CRM styles, without replacing the real shell", () => {
  assert.ok(layout.indexOf('import "./crm.css"') < layout.indexOf('import "./demo-theme.css"'));
  assert.match(layout, /<CrmShell>\{children\}<\/CrmShell>/);
  assert.doesNotMatch(theme, /kommo\.com|data:image|\/DEMOS\//i);
});

test("desktop sidebar, stage colors and three-pane inbox keep their geometry", { skip: browserSkip }, async () => {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, reducedMotion: "reduce" });
    await page.setContent(`<div class="crm-root"><aside class="crm-sidebar"><nav class="crm-nav"><a class="crm-nav-entry is-active" href="/admin/crm">Resumen</a></nav></aside><main class="crm-main"><header class="crm-topbar"><div class="crm-topbar-context"><span>Hermes CRM</span><strong>Resumen</strong></div></header><div class="crm-content"><span class="crm-eyebrow">Operaciones</span><button class="crm-button is-primary">Actualizar</button><div class="crm-kanban"><section class="crm-kanban-column is-sky"></section><section class="crm-kanban-column is-red"></section></div><div class="crm-inbox is-desktop-context-hidden"><aside class="crm-inbox-list"></aside><div class="crm-chat-panel"></div><aside class="crm-context-panel"></aside></div></div></main></div>`);
    await page.addStyleTag({ content: base });
    await page.addStyleTag({ content: theme });
    // The real app resets body margins; suppress in-flight CSS transitions in this detached fixture.
    await page.addStyleTag({ content: "body { margin: 0 } .crm-root *, .crm-root { transition: none !important; animation: none !important }" });
    const result = await page.evaluate(() => {
      const side = document.querySelector(".crm-sidebar");
      const root = document.querySelector(".crm-root");
      const columns = [...document.querySelectorAll(".crm-kanban-column")];
      const inbox = document.querySelector(".crm-inbox");
      return {
        sidebar: getComputedStyle(side).backgroundColor,
        sidebarWidth: side.getBoundingClientRect().width,
        active: getComputedStyle(document.querySelector(".crm-nav-entry")).backgroundColor,
        stageColors: columns.map((node) => getComputedStyle(node).borderTopColor),
        inboxColumns: getComputedStyle(inbox).gridTemplateColumns.split(" ").length,
        context: getComputedStyle(document.querySelector(".crm-context-panel")).display,
        pageOverflow: root.scrollWidth > innerWidth + 1,
        eyebrow: getComputedStyle(document.querySelector(".crm-eyebrow")).color,
        primaryText: getComputedStyle(document.querySelector(".crm-button.is-primary")).color,
        primaryBackground: getComputedStyle(document.querySelector(".crm-button.is-primary")).backgroundColor,
        canvas: getComputedStyle(root).backgroundColor,
      };
    });
    assert.equal(result.sidebar, "rgb(255, 255, 255)");
    assert.equal(result.sidebarWidth, 240);
    assert.equal(result.active, "rgb(228, 237, 255)");
    assert.notEqual(result.stageColors[0], result.stageColors[1]);
    assert.equal(result.inboxColumns, 2);
    assert.equal(result.context, "none");
    await page.locator('.crm-inbox').evaluate((el) => el.classList.remove('is-desktop-context-hidden'));
    await page.locator('.crm-context-panel').evaluate((el) => el.classList.add('is-open'));
    assert.equal(await page.locator('.crm-inbox').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length), 3);
    assert.notEqual(await page.locator('.crm-context-panel').evaluate((el) => getComputedStyle(el).display), 'none');
    assert.equal(result.pageOverflow, false);
    assert.ok(contrast(result.eyebrow, result.canvas) >= 4.5);
    assert.ok(contrast(result.primaryText, result.primaryBackground) >= 4.5);
    await page.locator(".crm-button.is-primary").hover();
    const hover = await page.locator(".crm-button.is-primary").evaluate((node) => ({
      text: getComputedStyle(node).color,
      background: getComputedStyle(node).backgroundColor,
    }));
    assert.ok(contrast(hover.text, hover.background) >= 4.5);
  } finally {
    await browser.close();
  }
});

test("inbox context uses the real drawer state", async () => {
  const inboxPage = await readFile(new URL("../src/app/admin/crm/inbox/page.jsx", import.meta.url), "utf8");
  assert.match(inboxPage, /crm-inbox \$\{selectedId \? "has-selection" : ""\}/);
  assert.match(inboxPage, /crm-context-panel\$\{contextVisible \? " is-open" : ""\}/);
});

test("inbox context drawer works on tablet and mobile", { skip: browserSkip }, async () => {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const [width, expectedDisplay, expectedColumns] of [[1100, "grid", 2], [390, "block", null]]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
      await page.setContent(`<div class="crm-root"><main class="crm-main"><div class="crm-content"><div class="crm-inbox has-selection"><aside class="crm-inbox-list"></aside><div class="crm-chat-panel"></div><aside id="crm-inbox-context" class="crm-context-panel"></aside></div></div></main></div>`);
      await page.addStyleTag({ content: base });
      await page.addStyleTag({ content: theme });
      await page.addStyleTag({ content: "body { margin: 0 } .crm-root *, .crm-root { transition: none !important; animation: none !important }" });
      const inbox = page.locator(".crm-inbox");
      const context = page.locator(".crm-context-panel");
      assert.equal(await inbox.evaluate((el) => getComputedStyle(el).display), expectedDisplay);
      if (expectedColumns !== null) assert.equal(await inbox.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length), expectedColumns);
      assert.equal(await context.evaluate((el) => getComputedStyle(el).display), "none");
      await context.evaluate((el) => el.classList.add("is-open"));
      assert.equal(await context.evaluate((el) => getComputedStyle(el).display), "block");
      assert.equal(await context.evaluate((el) => getComputedStyle(el).position), "absolute");
      await context.evaluate((el) => el.classList.remove("is-open"));
      assert.equal(await context.evaluate((el) => getComputedStyle(el).display), "none");
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test("context lead link has sufficient contrast against its effective panel background", { skip: browserSkip }, async () => {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, reducedMotion: "reduce" });
    // Disable transitions before either stylesheet is injected: otherwise the
    // browser may sample the link's initial UA blue mid-transition.
    await page.setContent(`<style>.crm-root, .crm-root * { transition: none !important; animation: none !important }</style><div class="crm-root"><main class="crm-main"><div class="crm-content"><div class="crm-inbox"><aside class="crm-inbox-list"></aside><div class="crm-chat-panel"></div><aside class="crm-context-panel"><div class="crm-context-lead"><a href="#lead">Ver lead</a></div><a class="other-link" href="#other" style="color: var(--crm-brand)">Otro enlace</a></aside></div></div></main></div>`);
    await page.addStyleTag({ content: base });
    await page.addStyleTag({ content: theme });
    await page.locator('.crm-context-panel').evaluate((el) => el.classList.add('is-open'));
    const link = page.locator(".crm-context-lead > a");
    const colors = await link.evaluate((el) => {
      let ancestor = el.parentElement;
      while (ancestor && getComputedStyle(ancestor).backgroundColor === "rgba(0, 0, 0, 0)") ancestor = ancestor.parentElement;
      return { foreground: getComputedStyle(el).color, background: getComputedStyle(ancestor).backgroundColor };
    });
    assert.equal(colors.foreground, "rgb(35, 91, 197)");
    assert.equal(colors.background, "rgb(247, 247, 247)");
    assert.ok(contrast(colors.foreground, colors.background) >= 4.5);
    assert.equal(await page.locator(".other-link").evaluate((el) => getComputedStyle(el).color), "rgb(54, 111, 229)");
    await link.hover();
    assert.equal(await link.evaluate((el) => getComputedStyle(el).color), colors.foreground);
  } finally {
    await browser.close();
  }
});

test("the mobile rail remains usable and the login is not themed", { skip: browserSkip }, async () => {
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await page.setContent(`<div class="crm-root"><aside class="crm-sidebar"><nav class="crm-nav"><a class="crm-nav-entry is-active" href="/admin/crm" aria-label="Resumen"><svg width="18" height="18"></svg><span>Resumen</span></a></nav></aside><main class="crm-main"><header class="crm-topbar"></header></main></div><div class="crm-login-page" id="login-sentinel"></div>`);
    await page.addStyleTag({ content: base });
    await page.addStyleTag({ content: theme });
    await page.addStyleTag({ content: "body { margin: 0 } .crm-root *, .crm-root { transition: none !important; animation: none !important }" });
    const sizes = await page.evaluate(() => ({
      rail: document.querySelector(".crm-sidebar").getBoundingClientRect().width,
      main: document.querySelector(".crm-main").getBoundingClientRect().left,
      loginBrand: getComputedStyle(document.querySelector("#login-sentinel")).getPropertyValue("--crm-brand").trim(),
      rootBrand: getComputedStyle(document.querySelector(".crm-root")).getPropertyValue("--crm-brand").trim(),
    }));
    assert.equal(sizes.rail, 72);
    assert.equal(sizes.main, 72);
    assert.notEqual(sizes.loginBrand, sizes.rootBrand);
    await page.locator(".crm-nav-entry").focus();
    assert.equal(await page.locator(".crm-nav-entry").evaluate((el) => getComputedStyle(el).outlineStyle), "solid");
  } finally {
    await browser.close();
  }
});
