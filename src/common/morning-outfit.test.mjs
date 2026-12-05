import assert from "node:assert/strict";
import test from "node:test";
import { outfitText } from "./morning-outfit.mjs";

test("shows only today when yesterday is missing or unchanged", () => {
  assert.equal(outfitText(undefined, "傘いる"), "");
  assert.equal(outfitText("傘いる", undefined), "傘いる");
  assert.equal(outfitText("傘いる", " 傘いる "), "傘いる");
});

test("shows the change from yesterday's outfit", () => {
  assert.equal(outfitText("傘いる（帰り）", "傘いらない"), "昨日: 傘いらない → 今日: 傘いる（帰り）");
});
