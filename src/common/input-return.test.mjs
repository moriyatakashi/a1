import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
for (const directory of ["m1","m2","m3"]) {
  test(directory + " retains old back link and adds a2 entry", () => {
    const html = readFileSync(new URL("../" + directory + "/index.html", import.meta.url), "utf8");
    assert.equal((html.match(/href="https:\/\/moriyatakashi\.github\.io\/a2\/"/g) || []).length, 1);
    assert.match(html, /href="https:\/\/moriyatakashi\.github\.io\/a2\/"[^>]*min-height:44px[^>]*>入力入口（a2）<\/a>/);
    assert.match(html, /href="\.\.\/\.\.\/">← 戻る<\/a>/);
  });
}
