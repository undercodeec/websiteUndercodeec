import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

test("root landing skips the visual intro without removing resource preload", () => {
  const html = readFileSync(new URL("../public/landing-primary/index.html", import.meta.url), "utf8");
  const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");

  assert.match(config, /source:\s*"\/"\s*,\s*destination:\s*"\/landing-primary\/index\.html"/);
  assert.doesNotMatch(html, /<[^>]+\s+preloader(?:\s|=|>)/i);
  assert.match(html, /rel="preload"/);
});

test("home initializes without storage on desktop and mobile", { timeout: 60000 }, async () => {
  const root = resolve("public");
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    const file = resolve(root, `.${pathname === "/" ? "/landing-primary/index.html" : pathname}`);
    if (!file.startsWith(`${root}${sep}`)) { res.writeHead(403).end(); return; }
    try {
      const data = await readFile(file);
      const type = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[extname(file)];
      if (type) res.setHeader("Content-Type", type);
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const origin = `http://127.0.0.1:${server.address().port}`;
    for (const width of [375, 1440]) {
      for (const blocked of [false, true]) {
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        try {
          await page.route("**/*", (route) => route.request().url().startsWith(origin) ? route.continue() : route.abort());
          if (blocked) await page.addInitScript(() => {
            for (const key of ["sessionStorage", "localStorage"]) {
              Object.defineProperty(window, key, { configurable: true, get() { throw new DOMException("Blocked", "SecurityError"); } });
            }
          });
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          await page.goto(origin, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(1500);
          const state = await page.evaluate(() => ({
            preloader: !!document.querySelector("[preloader]"),
            ready: document.body.classList.contains("home-content-ready"),
            visible: getComputedStyle(document.body).visibility,
            splitCharacters: document.querySelectorAll("[split-hero] .char").length,
            scrollReady: !!window.SScroll,
          }));
          assert.deepEqual(errors, [], `${width}px blocked=${blocked}: page errors`);
          assert.equal(state.preloader, false);
          assert.equal(state.ready, true);
          assert.equal(state.visible, "visible");
          assert.ok(state.splitCharacters > 0, `${width}px blocked=${blocked}: hero initialized`);
          assert.equal(state.scrollReady, true);
        } finally { await page.close(); }
      }
    }
  } finally {
    await browser?.close();
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});
