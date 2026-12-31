// 入力入口と従来の戻り先を両方維持。認証・保存や外部通信は行わない。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
for (const path of ["src/m8/index.html","src/m12/index.html"]) {
  test(path + " の入力入口へ戻れるリンク", () => {
    const html = readFileSync(new URL("../" + path, import.meta.url), "utf8");
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.equal(links.filter(m => m[1] === "https://moriyatakashi.github.io/a2/").length, 1);
    const home = links.find(m => m[1] === "https://moriyatakashi.github.io/a2/");
    assert.equal(home[2], "入力入口（a2）");
    assert.ok(home[0].includes("min-height:44px"));
    assert.ok(links.some(m => m[1] === "../../"), "元の戻り先");
  });
}
test("トップ(index.template.html)の頭に「入力は a2」", () => {
  const html = readFileSync(new URL("../index.template.html", import.meta.url), "utf8");
  const content = html.slice(html.indexOf('<div id="content"'));
  const links = [...content.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.equal(links[0][1], "https://moriyatakashi.github.io/a2/", "一覧の先頭");
  assert.ok(links[0][2].startsWith("入力は a2"));
  assert.ok(links[0][0].includes("min-height:44px"));
});
