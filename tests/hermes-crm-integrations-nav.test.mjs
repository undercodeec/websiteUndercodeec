// The real CRM shell is mounted in Chromium with synthetic session/API fixtures.
// No server, Meta account, Hermes backend or external network is contacted.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { chromium } from "@playwright/test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const webpack = require("next/dist/compiled/webpack/webpack").webpack;
const root = resolve(import.meta.dirname, "..");
const chromeFallback = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const executablePath = [process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, chromium.executablePath(), chromeFallback]
  .find((path) => path && existsSync(path));
// The override lets CI validate a selectively staged shell without touching a dirty checkout.
const shell = await readFile(process.env.CRM_NAV_SHELL_SOURCE || join(root, "src/app/admin/crm/_components/CrmShell.jsx"), "utf8");
const inbox = await readFile(join(root, "src/app/admin/crm/inbox/page.jsx"), "utf8");

test("navigation retains the legacy WhatsApp inbox and does not claim Facebook works", () => {
  assert.match(shell, /label: "Comunicaciones", icon: MessagesSquare, group: "communications"/);
  assert.match(shell, /label: "WhatsApp Business", icon: SiWhatsapp, group: "whatsapp", section: "Integraciones"/);
  assert.match(shell, /href: "\/admin\/crm\/publicidad", label: "Google Ads"/);
  assert.match(shell, /href="\/admin\/crm\/inbox"/);
  assert.doesNotMatch(shell, /href="\/admin\/crm\/inbox\/all"|href="\/admin\/crm\/comunicaciones"/);
  assert.match(shell, /Facebook", SiFacebook/);
  assert.match(shell, /Instagram", SiInstagram/);
  assert.match(inbox, /searchParams\.get\("conversationId"\)/);
  assert.match(inbox, /searchParams\.get\("priorityOnly"\) === "true"/);
});

test("actual React navigation retains active route, keyboard and mobile semantics", { timeout: 90000 }, async (t) => {
  if (!executablePath) return t.skip("Chromium executable not found");
  const dir = await mkdtemp(join(process.env.TEMP || tmpdir(), "crm-communications-react-"));
  let browser;
  try {
    const transpiled = ts.transpileModule(shell, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
    }).outputText.replace(/from (["'])([^"']+)\1/g, (whole, quote, module) => {
      if (module === "react" || module === "react/jsx-runtime") return whole;
      return `from ${quote}${module === "next/image" ? "./image.js" : "./mock.js"}${quote}`;
    });
    await writeFile(join(dir, "shell.js"), transpiled);
    await writeFile(join(dir, "image.js"), 'import React from "react";export default function Image(props){return React.createElement("img",props)}');
    await writeFile(join(dir, "mock.js"), `
import React from "react";
export default function Link({href,children,...props}){return React.createElement('a',{href,...props,onClick:e=>{e.preventDefault();props.onClick?.(e);window.navigate(href)}},children)}
function Icon({size=19,...props}){return React.createElement('svg',{width:size,height:size,'aria-hidden':true,...props})}
export const Bell=Icon,BellRing=Icon,BarChart3=Icon,BriefcaseBusiness=Icon,CalendarDays=Icon,ChevronDown=Icon,ChevronRight=Icon,DatabaseZap=Icon,Inbox=Icon,Lightbulb=Icon,LockKeyhole=Icon,MessagesSquare=Icon,Send=Icon,LayoutDashboard=Icon,LogOut=Icon,PanelLeftClose=Icon,PanelLeftOpen=Icon,Rows3=Icon,ShieldCheck=Icon,Tags=Icon,X=Icon;
export const SiFacebook=Icon,SiGoogleads=Icon,SiInstagram=Icon,SiWhatsapp=Icon;
export const HERMES_CONVERSATION_READ_EVENT='read',HERMES_CUSTOMER_MESSAGE_EVENT='customer',HERMES_PAYMENT_REVIEW_EVENT='payment';
export const hermesApi={conversations:async()=>({data:[],total:0})};
export const subscribeHermesEvents=()=>()=>{};
export const customerMessageEventsFromConversations=()=>({events:[],nextMessageIds:new Set()});
export const usePathname=()=>window.currentPath;
export const useCrmSession=()=>({user:{role:window.role,name:'Operador de prueba'},logout:()=>{}});
export const activeHandoff=()=>null,contactName=()=>'',initials=()=>'',relativeDate=()=>'';
`);
    await writeFile(join(dir, "entry.js"), `import React from 'react';import{createRoot}from'react-dom/client';import Shell from './shell.js';
const root=createRoot(document.getElementById('app'));window.currentPath='/admin/crm/leads';window.role='ADMIN';
window.navigate=(url)=>{const parsed=new URL(url,location.href);window.currentPath=parsed.pathname;window.history.pushState(null,'',parsed.pathname+parsed.search);root.render(React.createElement(Shell,null,React.createElement('p',null,'Contenido ficticio')))};
window.navigate(window.currentPath);`);
    await new Promise((ok, fail) => webpack({ mode: "development", entry: join(dir, "entry.js"), output: { path: dir, filename: "bundle.js" }, resolve: { modules: [join(root, "node_modules"), "node_modules"] }, devtool: false },
      (err, stats) => err || stats.hasErrors() ? fail(err || new Error(stats.toString({ all: false, errors: true }))) : ok()));
    browser = await chromium.launch({ executablePath, headless: true });
    for (const width of [1400, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.route("**/*", (route) => route.request().url().startsWith("https://crm.test/")
        ? route.fulfill({ status: 200, contentType: "text/html", body: '<div id="app"></div>' })
        : route.abort());
      await page.goto("https://crm.test/admin/crm/leads");
      await page.addStyleTag({ content: await readFile(join(root, "src/app/admin/crm/crm.css"), "utf8") + "\n" + await readFile(join(root, "src/app/admin/crm/demo-theme.css"), "utf8") });
      await page.addScriptTag({ path: join(dir, "bundle.js") });
      const communications = page.getByRole("button", { name: "Comunicaciones" });
      const settings = page.getByRole("button", { name: "Opciones de WhatsApp Business" });
      const inboxLink = page.getByRole("link", { name: "WhatsApp Business: Inbox" });
      await communications.waitFor({ timeout: 4000 }).catch(async (error) => {
        throw new Error(`CRM shell did not mount: ${pageErrors.join("; ")}; ${await page.locator("body").innerText()}`, { cause: error });
      });
      if (width === 390) {
        assert.equal(Math.round(await page.locator(".crm-sidebar").evaluate((node) => node.getBoundingClientRect().width)), 72);
      }
      assert.equal(await page.getByRole("link", { name: "Todas las conversaciones" }).count(), 0);
      assert.equal(await page.getByRole("status", { name: /Todas las conversaciones/ }).count(), 1);
      const allPlaceholder = page.getByRole("status", { name: /requiere desarrollar la bandeja multicanal/ });
      assert.equal(await allPlaceholder.count(), 1);
      if (width === 390) {
        const badge = allPlaceholder.locator(".crm-nav-unavailable-badge");
        assert.equal(await badge.isVisible(), true);
        assert.ok(await badge.evaluate((node) => node.getBoundingClientRect().width) >= 12);
      }
      await settings.focus();
      await page.keyboard.press("Enter");
      assert.equal(await settings.getAttribute("aria-expanded"), "true");
      assert.equal(await page.evaluate(() => window.currentPath), "/admin/crm/leads");
      await page.keyboard.press("Space");
      assert.equal(await settings.getAttribute("aria-expanded"), "false");
      await communications.focus();
      await page.keyboard.press("Enter");
      assert.equal(await communications.getAttribute("aria-expanded"), "false");
      await page.evaluate(() => window.navigate('/admin/crm/inbox?conversationId=synthetic&priorityOnly=true'));
      await inboxLink.waitFor({ state: "visible" });
      assert.equal(await inboxLink.getAttribute("aria-current"), "page");
      assert.equal(await communications.getAttribute("aria-expanded"), "true");
      assert.match(await page.locator(".crm-topbar-context").innerText(), /WhatsApp Business · Inbox/);
      assert.equal(await page.evaluate(() => location.search), "?conversationId=synthetic&priorityOnly=true");
      await communications.focus();
      await page.keyboard.press("Space");
      assert.equal(await communications.getAttribute("aria-expanded"), "false");
      assert.equal(await communications.getAttribute("class").then((value) => value.includes("is-active")), true);
      await page.keyboard.press("Enter");
      assert.equal(await inboxLink.getAttribute("aria-current"), "page");
      for (const name of ["Facebook: no disponible", "Instagram: no disponible"]) {
        assert.equal(await page.getByRole("img", { name }).count(), 1);
      }
      await page.evaluate(() => { window.role = "SALES_AGENT"; window.navigate('/admin/crm/leads'); });
      assert.equal(await page.getByRole("button", { name: "Comunicaciones" }).count(), 1);
      assert.equal(await page.getByRole("button", { name: "Opciones de WhatsApp Business" }).count(), 1);
      assert.equal(await page.getByRole("link", { name: "Aprendizajes" }).count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      await page.close();
    }
  } finally {
    await browser?.close();
    await rm(dir, { recursive: true, force: true });
  }
});
