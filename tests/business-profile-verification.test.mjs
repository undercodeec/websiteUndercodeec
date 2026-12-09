import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";

test("public landing contains the business profile verification tag in its head", async () => {
  const html = await readFile(new URL("../public/landing-primary/index.html", import.meta.url), "utf8");
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  assert.match(head, /<meta\s+name="business-profile-verification"\s+content="voVo7ymGZR4IFk8o6mwoB2WAR6cccLSDtcg4ESOq8lU"\s*\/?\s*>/i);
});
