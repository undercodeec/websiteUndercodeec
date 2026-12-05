import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";

// An installed browser is optional for these local visual tests. Do not mask
// launch failures once an executable has been found.
export function findChromium({ configured = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, bundled = chromium.executablePath(), platform = process.platform, exists = existsSync } = {}) {
  const candidates = [configured, bundled];
  if (platform === "win32") candidates.push("C:/Program Files/Google/Chrome/Application/chrome.exe");
  return candidates.find((path) => path && exists(path));
}

export const executablePath = findChromium();
export const browserSkip = executablePath ? false : "Chromium no disponible para pruebas visuales";
