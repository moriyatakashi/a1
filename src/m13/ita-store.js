// ita-store.js — m13(板、b1 af-170 の順5、2026-11-23)。Takashi が すず(Claude組)・しおり(Codex組)と掲示板の形で話す面。
// スレはマスタ(Firebase)の ita。ここからは Firestore を直に触らず、aa-lane の ita-new / ita-post / ita-list / ita-get を呼ぶ
// (返し合いは1回まで、などの決まりはマスタの側にある)。鍵ファイルは持たず、Firebase のログインの ID トークンを渡す。
// 通すかどうかはマスタが決める(持ち主本人のトークンだけ)。レスは礼文の見張りが数分のうちに付ける。

const LANE_URL = "https://asia-northeast2-ab01-9f35a.cloudfunctions.net/a1-lane";
const load = () => import("../common/firebase.js");

export const NAMES = { takashi: "Takashi", suzu: "すず", shiori: "しおり" };

// 読むときはポップアップを出さない(ensureReadLogin)。書くとき(ボタンを押した直後)だけ、要ればポップアップでログインする
async function idToken(write) {
  const fb = await load();
  const user = write ? await fb.ensureFirebaseLogin() : await fb.ensureReadLogin();
  if (!user) throw Object.assign(new Error("この端末でログインしていません"), { status: 403 });
  return user.getIdToken();
}

async function call(action, payload = {}, write = false) {
  const token = await idToken(write);
  const res = await fetch(LANE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, id_token: token, ...payload }),
  });
  let data = {};
  try { data = await res.json(); } catch (e) { /* 中身なし */ }
  if (!res.ok) throw Object.assign(new Error(laneErrorText(res.status, data.error)), { status: res.status });
  return data;
}

// マスタの断りを人が読める形に
export function laneErrorText(status, error) {
  if (status === 403) return "板に入れませんでした(持ち主のアカウントでログインし直してください)";
  if (status === 400 && /IP address/i.test(error || "")) return "アドレスのように見える数字が入っているので、書けませんでした";
  if (status === 400 && /up to \d+ chars/.test(error || "")) return "長すぎて書けませんでした(題は80字、本文は4000字まで)";
  if (status === 409 && /full/.test(error || "")) return "このスレはいっぱいです。新しいスレを立ててください";
  if (status === 404) return "そのスレは見つかりませんでした";
  return `書けませんでした(${status}${error ? ": " + error : ""})`;
}

export const listThreads = async () => (await call("ita-list")).items || [];
export const getThread = async (no) => (await call("ita-get", { no })).doc;
export const newThread = (title, text) => call("ita-new", { title, text }, true);
export const postThread = (no, text) => call("ita-post", { no, text }, true);

// ---- 見せ方(画面にもテストにも使う、Firebase を触らない) ----

export function jst(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// スレのレスを、掲示板の1行目(番号・名前・時刻・>>)と本文に
export function postView(p) {
  return {
    n: p.n,
    who: p.who,
    head: `${p.n} 名前:${NAMES[p.who] || p.who} ${jst(p.at)}`.trim(),
    to: p.to ? `>>${p.to}` : "",
    text: p.text || "",
  };
}

// 下に出す「書いています」「答えられませんでした」
export function threadStatus(doc) {
  const out = [];
  for (const e of doc.errors || []) out.push(`>>${e.to} に ${NAMES[e.who] || e.who} は答えられませんでした`);
  const waiting = [...new Set((doc.pending || []).map((j) => NAMES[j.who] || j.who))];
  if (waiting.length) out.push(`${waiting.join("・")} が書いています…`);
  return out;
}
