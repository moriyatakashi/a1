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
test("トップの公開済みa2入口はログイン前から表示し、既存一覧は認証後のみ", () => {
  const html = readFileSync(new URL("../index.template.html", import.meta.url), "utf8");
  const login = html.indexOf('<div id="login-gate">');
  const content = html.indexOf('<div id="content" style="display:none;">');
  const home = html.indexOf('<p class="input-home">');
  assert.ok(home > html.indexOf("<h1>") && home < login && login < content);
  const beforeLogin = html.slice(html.indexOf("<h1>"), login);
  const links = [...beforeLogin.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.equal(links.length, 1, "公開するリンクはa2トップのみ");
  assert.equal(links[0][1], "https://moriyatakashi.github.io/a2/");
  assert.ok(links[0][2].startsWith("入力は a2"));
  assert.ok(links[0][0].includes("min-height:44px"));
  assert.ok(!html.slice(content).includes('<p class="input-home">'), "二重表示しない");
});
