// 2026-11-23(b1 af-170 の順5): 板(m13)。一覧 → スレを読む → 書く・新しいスレを立てる。
// マスタの口(a1-lane の ita-*、11/29 に aa-lane から引っ越し)は偽物に差し替え、Firebase のログインはスタブ(ID トークンは test-id-token)
import { test } from "node:test";
import assert from "node:assert/strict";
import { routeFirebaseStub } from "./firebase-stub.js";
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listenSafe } from "./listen-safe.js";
import { FAKE_GOOGLE_CREDENTIAL, useTestOwner } from "./test-owner.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
function serveStatic() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split("?")[0]);
      if (p.endsWith("/")) p += "index.html";
      fs.readFile(path.join(ROOT, p), (err, data) => {
        if (err) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
        res.end(data);
      });
    });
    listenSafe(server).then(resolve);
  });
}

const LANE = "https://asia-northeast2-ab01-9f35a.cloudfunctions.net/a1-lane";
const DOC = {
  no: 2, title: "雑談", open: true,
  posts: [
    { n: 1, who: "takashi", to: null, round: null, text: "寒いですね", at: "2026-11-23T09:00:00+00:00" },
    { n: 2, who: "suzu", to: 1, round: 0, text: "寒いですね。\n温かくしてください", at: "2026-11-23T09:01:00+00:00" },
  ],
  pending: [{ who: "shiori", to: 1, round: 0 }],
  errors: [],
};

async function openM13(hash, act, { refuse = false } = {}) {
  const server = await serveStatic();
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
      const json = (status, data) => route.fulfill({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(data) });
      if (refuse) return json(403, { error: "invalid id_token" });
      if (body.action === "ita-list") return json(200, { ok: true, items: [{ no: 2, title: "雑談", count: 2, open: true, updatedAt: "2026-11-23T09:01:00+00:00" }] });
      if (body.action === "ita-get") return json(200, { ok: true, doc: DOC });
      if (body.action === "ita-new") return json(200, { ok: true, no: 3 });
      if (body.action === "ita-post") return json(200, { ok: true, no: 2, count: 3, open: true });
      return json(400, { error: "?" });
    });
    await page.goto(`http://localhost:${server.address().port}/src/m13/${hash}`);
    await page.evaluate((cred) => window.handleCredentialResponse({ credential: cred }), FAKE_GOOGLE_CREDENTIAL);
    const out = await act(page);
    return { ...out, calls, errors };
  } finally {
    await browser.close();
    server.close();
  }
}

test("m13: 一覧が出て、ID トークンを付けて ita-list を呼ぶ(鍵は送らない)", async () => {
  const { list, calls, errors } = await openM13("", async (page) => {
    await page.waitForSelector(".ita-row");
    return { list: await page.textContent("#itaList") };
  });
  assert.match(list, /雑談/);
  assert.match(list, /書いています/);
  assert.equal(calls[0].action, "ita-list");
  assert.equal(calls[0].id_token, "test-id-token");
  assert.equal(calls[0].claude_key, undefined);
  assert.deepEqual(errors, []);
});

test("m13: スレを開くと掲示板の形で読め、書いている人が下に出る", async () => {
  const { posts, status, title, errors } = await openM13("#2", async (page) => {
    await page.waitForSelector(".ita-post");
    return { posts: await page.$$eval(".ita-post", (ns) => ns.map((n) => n.innerText)),
      status: await page.textContent("#threadStatus"), title: await page.textContent("#threadTitle") };
  });
  assert.equal(title, "【スレ 2】雑談");
  assert.match(posts[0], /^1 名前:Takashi 11\/23 18:00/);
  assert.match(posts[1], /2 名前:すず 11\/23 18:01 >>1/);
  assert.match(posts[1], /寒いですね。\n温かくしてください/);
  assert.match(status, /しおり が書いています/);
  assert.deepEqual(errors, []);
});

test("m13: 書き込むと ita-post にスレの番号と本文を渡す", async () => {
  const { calls, result, errors } = await openM13("#2", async (page) => {
    await page.waitForSelector(".ita-post");
    await page.fill("#postText", "二行で\n書きます");
    await page.click("#btnPost");
    await page.waitForFunction(() => /書きました/.test(document.getElementById("postResult").textContent));
    return { result: await page.textContent("#postResult") };
  });
  const post = calls.find((c) => c.action === "ita-post");
  assert.deepEqual([post.no, post.text, post.id_token], [2, "二行で\n書きます", "test-id-token"]);
  assert.match(result, /すず・しおり/);
  assert.deepEqual(errors, []);
});

test("m13: 新しいスレを立てると、そのスレへ移る", async () => {
  const { calls, hash, errors } = await openM13("", async (page) => {
    await page.waitForSelector(".ita-row");
    await page.click("#btnNew");
    await page.fill("#newTitle", "山の話");
    await page.fill("#newText", "どこへ行きましょう");
    await page.click("#btnMake");
    await page.waitForFunction(() => location.hash === "#3");
    return { hash: await page.evaluate(() => location.hash) };
  });
  const made = calls.find((c) => c.action === "ita-new");
  assert.deepEqual([made.title, made.text], ["山の話", "どこへ行きましょう"]);
  assert.equal(hash, "#3");
  assert.deepEqual(errors, []);
});

test("m13: マスタが断ったら、ログインし直すように出す", async () => {
  const { list } = await openM13("", async (page) => {
    await page.waitForFunction(() => /ログインし直して/.test(document.getElementById("itaList").textContent));
    return { list: await page.textContent("#itaList") };
  }, { refuse: true });
  assert.match(list, /持ち主のアカウント/);
});
