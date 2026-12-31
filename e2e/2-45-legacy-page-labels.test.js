// W-42: 表示名を役割に合わせ、旧試行URLはそのまま残す。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("旧a2のWiki/課題入口と沢の旧試行を見分けられる", () => {
  const wiki = read("a2/index.html");
  const sawa = read("sawa/index.html");
  assert.match(wiki, /<title>路歴（Wiki・課題）<\/title>/);
  assert.match(wiki, /<h1>路歴（Wiki・課題）<\/h1>/);
  for (const id of ["chira-panel", "issues-panel"]) assert.ok(wiki.includes('id="' + id + '"'));
  assert.match(sawa, /<title>沢の旧試行<\/title>/);
  assert.match(sawa, /<h1>沢の旧試行<\/h1>/);
  assert.match(sawa, /現行の本人用 a2 とは別の入口/);
  for (const p of ["sawa-preview", "sawa-auth", "sawa-list-demo", "sawa-list"]) {
    assert.ok(sawa.includes('href="./' + p + '/"'));
  }
});
test("旧試行への戻り先は名前だけ変更", () => {
  for (const p of ["sawa-auth", "sawa-list-demo", "sawa-list"]) {
    assert.match(read("sawa/" + p + "/index.html"), /<a href="\.\.\/">沢の旧試行に戻る<\/a>/);
  }
});
test("gcloudの調査ページを過去の記録と明示する", () => {
  const html = read("a5/index.html");
  assert.match(html, /<title>旧調査記録｜gcloud<\/title>/);
  assert.match(html, /<h1>旧調査記録｜gcloud<\/h1>/);
  assert.match(html, /2026年12月9日時点の調査記録/);
  assert.match(html, /現時点の接続状況や可否を示すものではありません/);
});
