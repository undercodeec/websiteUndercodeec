// Opt-in browser integration against a LOCAL Next dev server: CRM_NAV_TEST_URL=http://127.0.0.1:3038
// The production build intentionally rejects localhost for /admin; don't weaken that guard for testing.
// All API traffic is fulfilled with synthetic data; no real auth, backend or payments.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { chromium } from "@playwright/test";

const base = process.env.CRM_NAV_TEST_URL;
if (base && !["127.0.0.1", "localhost", "::1"].includes(new URL(base).hostname)) {
  throw new Error("CRM_NAV_TEST_URL must refer to a loopback-only development server");
}
test("real CRM React shell navigates from another route and preserves Inbox deep links", { skip: !base }, async () => {
  const chromeFallback = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    || (existsSync(chromium.executablePath()) ? undefined : (existsSync(chromeFallback) ? chromeFallback : undefined));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const width of [1400, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      await context.addInitScript(() => {
        sessionStorage.setItem("hermesCrmToken", "synthetic-browser-test-only");
        localStorage.setItem("adminToken", "synthetic-browser-test-only");
      });
      const page = await context.newPage();
      const origin = new URL(base).origin;
      const conversation = { id: "synthetic-conversation", status: "ACTIVE", contact: { name: "Contacto ficticio" },
        messages: [], _count: { messages: 0 }, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
      const calls = [];
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        const path = url.pathname;
        if (/\/api\/(hermes|admin)\//.test(path)) {
          calls.push(path + url.search);
          let body = {};
          if (path.endsWith("/auth/profile") || path.endsWith("/api/admin/profile")) body = { id: "synthetic-operator", name: "Operador ficticio", role: "ADMIN" };
          else if (path.endsWith("/conversations/events")) {
            await route.fulfill({ status: 200, contentType: "text/event-stream", body: "" });
            return;
          } else if (/\/conversations\/synthetic-conversation\/messages$/.test(path)) body = { data: [], total: 0, totalPages: 1 };
          else if (/\/conversations\/synthetic-conversation$/.test(path)) body = conversation;
          else if (path.endsWith("/conversations")) body = { data: [conversation], total: 1, totalPages: 1 };
          else if (path.endsWith("/meetings")) body = { data: [], total: 0 };
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
          return;
        }
        if (url.origin !== origin) { await route.abort(); return; }
        // A development server has no host guard; never point this test at production.
        await route.continue();
      });

      await page.goto(`${base}/admin/crm/calendario`);
      await page.getByRole("button", { name: "Comunicaciones" }).waitFor({ timeout: 10000 }).catch(async (error) => {
        throw new Error(`CRM shell absent at ${page.url()}; visible text: ${(await page.locator("body").innerText()).slice(0, 240)}; mocked requests: ${calls.join(", ")}`, { cause: error });
      });
      const all = page.getByRole("status", { name: /Todas las conversaciones: requiere desarrollar la bandeja multicanal/ });
      assert.equal(await all.count(), 1);
      assert.equal(await page.getByRole("link", { name: /Todas las conversaciones/ }).count(), 0);
      const settings = page.getByRole("button", { name: "Opciones de WhatsApp Business" });
      await settings.focus();
      await page.keyboard.press("Enter");
      assert.equal(await settings.getAttribute("aria-expanded"), "true");
      assert.equal(new URL(page.url()).pathname.replace(/\/$/, ""), "/admin/crm/calendario");
      await page.keyboard.press("Space");
      assert.equal(await settings.getAttribute("aria-expanded"), "false");
      const communications = page.getByRole("button", { name: "Comunicaciones" });
      await communications.focus();
      await page.keyboard.press("Space");
      assert.equal(await communications.getAttribute("aria-expanded"), "false");
      // Navigate through the existing WhatsApp route from a different CRM page.
      await page.keyboard.press("Enter");
      const inbox = page.getByRole("link", { name: "WhatsApp Business: Inbox" });
      await inbox.focus();
      assert.equal(await inbox.evaluate((node) => getComputedStyle(node).outlineStyle), "solid");
      await page.keyboard.press("Enter");
      await page.waitForURL((url) => url.pathname.replace(/\/$/, "") === "/admin/crm/inbox");
      assert.equal(await communications.getAttribute("aria-expanded"), "true");
      assert.equal(await inbox.getAttribute("aria-current"), "page");
      await communications.focus();
      await page.keyboard.press("Space");
      assert.equal(await communications.getAttribute("aria-expanded"), "false");
      assert.equal(await communications.evaluate((node) => node.classList.contains("is-active")), true);
      await page.keyboard.press("Enter");
      assert.equal(await inbox.getAttribute("aria-current"), "page");
      for (const label of ["Facebook", "Instagram"]) {
        const unavailable = page.getByRole("img", { name: `${label}: no disponible` });
        assert.equal(await unavailable.getAttribute("href"), null);
      }

      await page.goto(`${base}/admin/crm/inbox?conversationId=synthetic-conversation&priorityOnly=true`);
      await inbox.waitFor();
      assert.equal(await inbox.getAttribute("aria-current"), "page");
      assert.equal(await page.getByRole("button", { name: /Prioridad/ }).getAttribute("aria-pressed"), "true");
      assert.equal(new URL(page.url()).searchParams.get("conversationId"), "synthetic-conversation");
      assert.equal(new URL(page.url()).searchParams.get("priorityOnly"), "true");
      assert.ok(calls.some((path) => path.includes("/conversations") && path.includes("priorityOnly=true")));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await context.close();
    }
  } finally {
    await browser.close();
  }
});
