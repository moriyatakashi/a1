// ab-162(2026-10-10): Rules の読みを本人だけに絞ったあと、この端末で Firebase にログインしていないと読めない。
// そのとき「読むためにログイン」の帯が出て、押すとログインして読み直すこと(Firebase はスタブ、ネットワークに出ない)。
import { test } from "node:test";
import assert from "node:assert/strict";
import { routeFirebaseStub } from "./firebase-stub.js";
import { chromium } from "playwright";
import { serveStatic } from "./serve-static.js";
import { FAKE_GOOGLE_CREDENTIAL, useTestOwner } from "./test-owner.js";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/json" };
test("m8: Firebase にログインしていない端末で訪問が読めないと、帯が出て、押すと読み直す", async () => {
  const server = await serveStatic(MIME);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ timezoneId: "Asia/Tokyo", geolocation: { latitude: 34.69, longitude: 135.52 }, permissions: ["geolocation"] });
    const page = await context.newPage()
    await useTestOwner(page);
    await page.route("https://accounts.google.com/gsi/client", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
    await page.route("https://nominatim.openstreetmap.org/**", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ address: { state: "大阪府", city: "東大阪市", suburb: "布施" } }) }));
    await routeFirebaseStub(page, {}, { visits: {} });
    // 読みは本人だけ(Rules)、かつ GSI のトークンでの Firebase ログインも通らない端末(保存済みのセッションで開いた、など)
    await page.addInitScript(() => { window.__fsDenyRead = ["visits"]; window.__fsCredentialFails = true; });

    await page.goto(`http://localhost:${server.address().port}/src/m8/`);
    await page.evaluate((cred) => window.handleCredentialResponse({ credential: cred }), FAKE_GOOGLE_CREDENTIAL);
    await page.waitForSelector("#aa-read-login", { state: "visible" });
    assert.match(await page.textContent("#aa-read-login"), /ログインが要ります/);
    const nav = page.waitForEvent("framenavigated");
    await page.click("#aa-read-login button");
    await nav; // ログインできたら読み直す(再読み込み)
  } finally {
    await browser.close();
    server.close();
  }
});
