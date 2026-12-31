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
