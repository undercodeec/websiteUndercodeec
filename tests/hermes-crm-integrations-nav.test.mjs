import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "@playwright/test";

const shell = await readFile(new URL("../src/app/admin/crm/_components/CrmShell.jsx", import.meta.url), "utf8");
const base = await readFile(new URL("../src/app/admin/crm/crm.css", import.meta.url), "utf8");
const theme = await readFile(new URL("../src/app/admin/crm/demo-theme.css", import.meta.url), "utf8");

test("integration entries use existing routes and explicitly unavailable non-links", () => {
  assert.match(shell, /import \{ SiFacebook, SiGoogleads, SiInstagram, SiWhatsapp \} from "react-icons\/si"/);
  assert.match(shell, /href: "\/admin\/crm\/inbox", label: "WhatsApp Business", icon: SiWhatsapp, section: "Integraciones"/);
  assert.match(shell, /href: "\/admin\/crm\/publicidad", label: "Google Ads", icon: SiGoogleads/);
  for (const [label, icon] of [["Facebook", "SiFacebook"], ["Instagram", "SiInstagram"]]) {
    assert.ok(shell.includes(`{ label: "${label}", icon: ${icon}, unavailable: true }`));
  }
  assert.match(shell, /item\.unavailable \? \([\s\S]*?No disponible[\s\S]*?\) : \(\s*<Link/);
  assert.match(shell, /role="img" aria-label=\{`\$\{item\.label\}: no disponible`\}/);
  assert.match(shell, /<LockKeyhole size=\{12\} className="crm-nav-unavailable-badge" aria-hidden="true"/);
  assert.match(shell, /if \(!item\.href\) return false/);
  assert.match(shell, /href: "\/admin\/crm\/origen", label: "Origen de conversaciones"/);
  assert.match(shell, /href: "\/admin\/crm\/campanas", label: "Campañas"/);
  assert.match(shell, /!item\.adminOnly \|\| user\?\.role === "ADMIN"/);
  assert.match(shell, /aria-current=\{active \? "page" : undefined\}/);
});

test("mobile rail keeps disabled items noninteractive and link focus visible", async () => {
  const chromeFallback = "C:/Program Files/Google/Chrome/Application/chrome.exe";
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    || (existsSync(chromium.executablePath()) ? undefined : (existsSync(chromeFallback) ? chromeFallback : undefined));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent('<div class="crm-root"><aside class="crm-sidebar"><nav class="crm-nav"><a class="crm-nav-entry is-active" href="/admin/crm/inbox" aria-label="WhatsApp Business" aria-current="page"><svg width="19" height="19"></svg><span>WhatsApp Business</span></a><span class="crm-nav-entry is-unavailable" role="img" aria-label="Facebook: no disponible" title="Facebook: no disponible"><svg width="19" height="19"></svg><span>Facebook <small>No disponible</small></span><svg class="crm-nav-unavailable-badge" width="12" height="12" aria-hidden="true"></svg></span><span class="crm-nav-entry is-unavailable" role="img" aria-label="Instagram: no disponible" title="Instagram: no disponible"><svg width="19" height="19"></svg><span>Instagram <small>No disponible</small></span><svg class="crm-nav-unavailable-badge" width="12" height="12" aria-hidden="true"></svg></span></nav></aside></div>');
    await page.addStyleTag({ content: base + "\n" + theme });
    assert.equal(await page.locator(".crm-sidebar").evaluate((el) => el.getBoundingClientRect().width), 72);
    for (const label of ["Facebook", "Instagram"]) {
      const entry = page.getByRole("img", { name: `${label}: no disponible` });
      assert.equal(await entry.getAttribute("href"), null);
      const badge = entry.locator(".crm-nav-unavailable-badge");
      assert.equal(await badge.isVisible(), true);
      const appearance = await badge.evaluate((el) => ({ width: el.getBoundingClientRect().width, color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor }));
      assert.ok(appearance.width >= 12);
      assert.equal(appearance.color, "rgb(255, 255, 255)");
      assert.equal(appearance.background, "rgb(53, 67, 84)");
    }
    await page.locator("a").focus();
    assert.equal(await page.locator("a").evaluate((el) => getComputedStyle(el).outlineStyle), "solid");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(".is-unavailable").evaluateAll((els) => els.some((el) => el === document.activeElement)), false);
  } finally {
    await browser.close();
  }
});
