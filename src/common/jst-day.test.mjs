// jstDay(日本時間の日付)の境界(ah-198、すまの見立て8)。日本の 0 時 = UTC の前日 15 時で日付が変わる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { jstDay, jstHHMM, todayStr } from "./utils.js";

test("jstDay: 日本の 0 時の前後で日付が変わる(ms・Date・ISO のどれで渡しても同じ)", () => {
  const cases = [
    ["2026-11-29T14:59:59.999Z", "2026-11-29"], // 日本 23:59:59
    ["2026-11-29T15:00:00.000Z", "2026-11-30"], // 日本 0:00
    ["2026-12-31T15:00:00.000Z", "2027-01-01"], // 年の変わり目
    ["2028-02-28T15:00:00.000Z", "2028-02-29"], // うるう日
    ["2026-11-30T09:00:00+09:00", "2026-11-30"], // 時刻帯つきの ISO
  ];
  for (const [iso, want] of cases) {
    assert.equal(jstDay(iso), want, iso);
    assert.equal(jstDay(Date.parse(iso)), want, iso + " (ms)");
    assert.equal(jstDay(new Date(iso)), want, iso + " (Date)");
  }
});

test("jstHHMM: 日本時間の時:分。日の変わり目で 23:59 → 00:00", () => {
  assert.equal(jstHHMM("2026-11-29T14:59:59.999Z"), "23:59");
  assert.equal(jstHHMM("2026-11-29T15:00:00.000Z"), "00:00");
  assert.equal(jstHHMM(new Date("2026-11-30T03:05:00Z")), "12:05");
});

test("todayStr: 端末の時刻帯によらず日本時間の今日(ah-198)", () => {
  const before = jstDay();
  const got = todayStr();
  assert.ok(got === before || got > before);
});

test("jstDay: 引数なしは今", () => {
  const before = jstDay(Date.now());
  const got = jstDay();
  assert.ok(got === before || got > before);
});
