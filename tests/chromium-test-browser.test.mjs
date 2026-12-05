import assert from "node:assert/strict";
import test from "node:test";
import { findChromium } from "./chromium-test-browser.mjs";

test("browser discovery prioritizes existing configured and bundled executables", () => {
  const options = { configured: "/configured", bundled: "/bundled", platform: "linux" };
  assert.equal(findChromium({ ...options, exists: () => true }), "/configured");
  assert.equal(findChromium({ ...options, exists: (path) => path === "/bundled" }), "/bundled");
  assert.equal(findChromium({ ...options, exists: () => false }), undefined);
});

test("Windows Chrome fallback is considered only on Windows", () => {
  const options = { configured: "", bundled: "/missing", exists: (path) => path.includes("chrome.exe") };
  assert.equal(findChromium({ ...options, platform: "win32" }), "C:/Program Files/Google/Chrome/Application/chrome.exe");
  assert.equal(findChromium({ ...options, platform: "linux" }), undefined);
});
