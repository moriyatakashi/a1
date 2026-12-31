// W-45: 歩数の実データを読まず、公開停止表示とPages側だけの除外を確認する。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { load } from "js-yaml";

test("歩数のURLは残し、値を表示しない", () => {
  const html = readFileSync(new URL("../ikoma/task1/index.html", import.meta.url), "utf8");
  assert.match(html, /歩数の公開は停止しています。/);
  assert.match(html, /name="robots" content="noindex"/);
  assert.doesNotMatch(html, /steps\.csv|<table\b|<pre\b|<script\b|\d{4}-\d{2}-\d{2}/i);
  // 元ファイルは残す。内容は開かない。
  assert.ok(existsSync(new URL("../ikoma/task1/steps.csv", import.meta.url)));
  for (let i = 2; i <= 5; i++) {
    assert.ok(existsSync(new URL(`../ikoma/task${i}/index.html`, import.meta.url)));
  }
});

test("唯一の除外はPagesの作業コピー内CSVで、アップロードの前", () => {
  const workflow = load(readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8"));
  const steps = workflow.jobs.deploy.steps;
  const index = steps.findIndex(s => s.name === "Exclude paused public step-count CSV");
  const upload = steps.findIndex(s => s.name === "Upload artifact");
  assert.ok(index >= 0 && upload > index);
  assert.equal(steps[index].run.trim(), "rm -f -- ikoma/task1/steps.csv\ntest ! -e ikoma/task1/steps.csv");
  assert.equal(steps[upload].with.path, ".");
});
