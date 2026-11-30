// 2026-11-30(b1 ah-205): 門の6桁(m14)。6桁を入れて「確かめる」→ a1-lane の totp-check に ID トークンと一緒に渡し、OK / NG を出す。
// マスタの口は偽物に差し替え、Firebase のログインはスタブ(ID トークンは test-id-token)
import { test } from "node:test";
import assert from "node:assert/strict";
import { routeFirebaseStub } from "./firebase-stub.js";
import { chromium } from "playwright";
import { serveStatic } from "./serve-static.js";
import { FAKE_GOOGLE_CREDENTIAL, useTestOwner } from "./test-owner.js";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const LANE = "https://asia-northeast2-ab01-9f35a.cloudfunctions.net/a1-lane";

async function openM14(answer, act) {
  const server = await serveStatic(MIME);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await useTestOwner(page);
    const errors = [];
    const calls = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
    await routeFirebaseStub(page, {}, {});
    await page.route(LANE, async (route) => {
      const body = JSON.parse(route.request().postData() || "{}");
      calls.push(body);
      const [status, data] = answer(body);
      await route.fulfill({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(data) });
    });
    await page.goto(`http://localhost:${server.address().port}/src/m14/`);
    await page.evaluate((cred) => window.handleCredentialResponse({ credential: cred }), FAKE_GOOGLE_CREDENTIAL);
    await page.waitForSelector("#code", { state: "visible" });
    const out = await act(page);
    return { ...out, calls, errors };
  } finally {
    await browser.close();
    server.close();
  }
}

async function enter(page, code) {
  await page.fill("#code", code);
  await page.click("#btnCheck");
  await page.waitForFunction(() => {
    const t = document.getElementById("result").textContent;
    return t && !/確かめています/.test(t);
  });
  return { result: await page.textContent("#result"), cls: await page.getAttribute("#result", "class"), left: await page.inputValue("#code") };
}

test("m14: 合えば OK を出し、ID トークンと6桁を totp-check に渡す(鍵は送らない)", async () => {
  const { result, cls, left, calls, errors } = await openM14(() => [200, { ok: true, result: "ok" }], (page) => enter(page, "123 456"));
  assert.match(result, /OK 合いました/);
  assert.match(cls, /\bok\b/);
  assert.equal(left, "");   // 同じ6桁は2回通らないので空に戻す
  assert.deepEqual(calls, [{ action: "totp-check", id_token: "test-id-token", code: "123456" }]);
  assert.deepEqual(errors, []);
});

test("m14: 違えば NG と残りの回数を出す", async () => {
  const { result, cls } = await openM14(() => [200, { ok: false, result: "ng", left: 3 }], (page) => enter(page, "000000"));
  assert.match(result, /NG 違いました\(あと 3 回/);
  assert.match(cls, /\bng\b/);
});

test("m14: 止まっているときは、いつまでかを出す", async () => {
  const { result } = await openM14(() => [200, { ok: false, result: "locked", until: "2026-11-30T12:30:00+00:00" }], (page) => enter(page, "000000"));
  assert.match(result, /止まっています\(21:30 まで/);
});

test("m14: マスタが断ったら、ログインし直すように出す", async () => {
  const { result } = await openM14(() => [403, { error: "invalid id_token" }], (page) => enter(page, "000000"));
  assert.match(result, /持ち主のアカウント/);
});

test("m14: 6桁でなければマスタを呼ばない", async () => {
  const { result, calls } = await openM14(() => [200, { ok: true, result: "ok" }], (page) => enter(page, "12345"));
  assert.match(result, /6桁の数字を入れてください/);
  assert.deepEqual(calls, []);
});
