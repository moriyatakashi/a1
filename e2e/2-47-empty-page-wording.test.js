// W-43: 空き枠のHTMLと原文TXTの表記を揃え、未使用のまま保持する。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
for (let i=2; i<=5; i++) {
  test(`空きページ ${i} の表記一致`, () => {
    const dir = new URL(`../ikoma/task${i}/`, import.meta.url);
    const html = readFileSync(new URL("index.html", dir), "utf8");
    const txt = readFileSync(new URL("index.txt", dir), "utf8");
    assert.match(html, /<title>空き<\/title>/);
    const body = html.match(/<pre>([\s\S]*?)<\/pre>/)?.[1];
    assert.equal(body?.trim(), txt.trim());
    assert.equal(txt.trim(), "空き（役目は未定です）");
  });
}
