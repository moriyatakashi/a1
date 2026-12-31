// W-44/W-46: srt.html のURLと本文は維持し、携帯画面から横にはみ出さない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

test("srtは320px・390pxの明暗両方で横にはみ出さない", async () => {
  const html = readFileSync(new URL("../srt.html", import.meta.url), "utf8");
  assert.match(html, /name="viewport" content="width=device-width, initial-scale=1"/);
  assert.match(html, /name="robots" content="noindex"/);
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390]) {
      const page = await browser.newPage({viewport: {width, height: 800}});
      try {
        await page.route("**/*", route => route.abort());
        await page.setContent(html);
        for (const colorScheme of ["light", "dark"]) {
          await page.emulateMedia({colorScheme});
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          assert.ok((await page.locator("main").textContent()).trim().length > 0);
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});
