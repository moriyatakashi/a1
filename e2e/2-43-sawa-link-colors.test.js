// W-39: 本人ログイン画面を実行せず、実HTMLのスタイルだけで明暗・既訪問の色を検証する。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const files = [
  "../sawa/sawa-auth/index.html",
  "../sawa/sawa-auth/enroll.html",
  "../sawa/sawa-list/index.html",
];

test("沢の3画面のリンク色は明暗でa1共通色に揃う", async () => {
  const browser = await chromium.launch();
  try {
    for (const file of files) {
      const html = readFileSync(new URL(file, import.meta.url), "utf8");
      const style = html.match(/<style>[\s\S]*?<\/style>/)?.[0];
      assert.ok(style, file);
      assert.match(html, /<a href="\.\.?(?:\/)/, file);
      assert.match(style, /a:link,a:visited\{color:#7fa8bd\}/, file);
      assert.match(style, /a:link,a:visited\{color:#0a6c96\}/, file);
      const page = await browser.newPage();
      try {
        await page.route("**/*", route => route.abort());
        await page.setContent(style + '<a href="#back">戻る</a>');
        for (const [colorScheme, expected] of [["dark", "rgb(127, 168, 189)"], ["light", "rgb(10, 108, 150)"]]) {
          await page.emulateMedia({ colorScheme });
          assert.equal(await page.locator("a").evaluate(link => getComputedStyle(link).color), expected, file + " " + colorScheme);
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});
