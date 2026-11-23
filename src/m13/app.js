// app.js — m13(板、b1 af-170 の順5、2026-11-23)。スマホから すず・しおり と掲示板の形で話す。
// 一覧 → スレを開く(#3 のように番号を URL に残す)→ 下の欄に書く。「新しいスレ」で題と本文を書いて立てる。
// レスを待っている間(書いています)は 30 秒ごとに読み直す(速くしない。Firestore の読み数、b1 ab-97)。
import "../common/config.js";
import { getThread, listThreads, newThread, postThread, postView, threadStatus, jst } from "./ita-store.js?v=202611231930";

const EVERY = 30000;
let timer = null;

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
}

const $ = (id) => document.getElementById(id);
const currentNo = () => { const m = location.hash.match(/^#(\d+)$/); return m ? Number(m[1]) : 0; };

function stopTimer() { if (timer) { clearTimeout(timer); timer = null; } }

async function showList() {
  stopTimer();
  $("listView").hidden = false;
  $("threadView").hidden = true;
  const box = $("itaList");
  box.textContent = "読み込み中…";
  let items;
  try { items = await listThreads(); } catch (e) { box.textContent = e.message || String(e); return; }
  box.textContent = "";
  if (!items.length) { box.append(el("p", { class: "ita-empty" }, "スレはまだありません")); return; }
  for (const it of items) {
    box.append(el("a", { class: "ita-row", href: `#${it.no}` },
      el("span", { class: "ita-no" }, String(it.no)),
      el("span", { class: "ita-title" }, it.title || "(題なし)"),
      el("span", { class: "ita-meta" }, `(${it.count || 0}) ${jst(it.updatedAt)}${it.open ? " 書いています" : ""}`)));
  }
}

async function showThread(no, { quiet = false } = {}) {
  stopTimer();
  $("listView").hidden = true;
  $("threadView").hidden = false;
  const box = $("itaPosts");
  if (!quiet) box.textContent = "読み込み中…";
  let doc;
  try { doc = await getThread(no); } catch (e) { box.textContent = e.message || String(e); return; }
  if (currentNo() !== no) return;   // 読んでいる間に別の画面へ移った
  $("threadTitle").textContent = `【スレ ${doc.no}】${doc.title || ""}`;
  box.textContent = "";
  for (const p of (doc.posts || []).map(postView)) {
    box.append(el("div", { class: `ita-post ita-${p.who}`, id: `p${p.n}` },
      el("div", { class: "ita-head" }, p.head, p.to ? el("span", { class: "ita-to" }, " " + p.to) : ""),
      el("div", { class: "ita-text" }, p.text)));
  }
  const status = threadStatus(doc);
  $("threadStatus").textContent = status.join("\n");
  if ((doc.pending || []).length) timer = setTimeout(() => { if (currentNo() === no) showThread(no, { quiet: true }); }, EVERY);
}

function route() {
  const no = currentNo();
  if (no) showThread(no); else showList();
}

function init() {
  $("btnNew").addEventListener("click", () => { $("newCard").hidden = !$("newCard").hidden; if (!$("newCard").hidden) $("newTitle").focus(); });
  $("btnReload").addEventListener("click", route);
  $("btnBack").addEventListener("click", () => { location.hash = ""; });
  $("btnMake").addEventListener("click", async () => {
    const title = $("newTitle").value.trim();
    const text = $("newText").value.trim();
    if (!title) { $("newTitle").focus(); return; }
    if (!text) { $("newText").focus(); return; }
    $("btnMake").disabled = true;
    try {
      const r = await newThread(title, text);
      $("newTitle").value = "";
      $("newText").value = "";
      $("newCard").hidden = true;
      $("newResult").textContent = "";
      location.hash = `#${r.no}`;
    } catch (e) {
      $("newResult").textContent = e.message || String(e);
    } finally {
      $("btnMake").disabled = false;
    }
  });
  $("btnPost").addEventListener("click", async () => {
    const no = currentNo();
    const text = $("postText").value.trim();
    if (!no || !text) { $("postText").focus(); return; }
    $("btnPost").disabled = true;
    try {
      await postThread(no, text);
      $("postText").value = "";
      $("postResult").textContent = "書きました。数分のうちに すず・しおり のレスが付きます";
      await showThread(no, { quiet: true });
    } catch (e) {
      $("postResult").textContent = e.message || String(e);
    } finally {
      $("btnPost").disabled = false;
    }
  });
  window.addEventListener("hashchange", () => { $("postResult").textContent = ""; route(); });
  route();
}

window.aaWhenLoggedIn(init);
