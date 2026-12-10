import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";

test("public landing contains the business profile verification tag in its head", async () => {
  const html = await readFile(new URL("../public/landing-primary/index.html", import.meta.url), "utf8");
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  assert.match(head, /<meta\s+name="business-profile-verification"\s+content="8RJ6JWwCpgdIfyWXCGRNEa4_mIfWFRzVGigXIg6l9t8"\s*\/?\s*>/i);
});
