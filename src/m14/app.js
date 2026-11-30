// app.js — m14(門の6桁、b1 ah-205、2026-11-30 Takashi「やって」)。
// Google Authenticator の「a1 門」の6桁を、マスタ(a1-lane の totp-check)で確かめて OK / NG を出すだけ。ほかの操作にはつながない。
// 鍵ファイルは持たず、Firebase のログインの ID トークンを渡す(m13 の板と同じ形)。通すかどうかはマスタが決める(Takashi 本人のトークンだけ)。
// 間違いの数と止める時刻はマスタの _meta/totp(利尻の run totp と共有)。
import "../common/config.js";

const LANE_URL = "https://asia-northeast2-ab01-9f35a.cloudfunctions.net/a1-lane";
const $ = (id) => document.getElementById(id);

// 空白やハイフンを除いて6桁の数字だけにする。6桁でなければ null
export function normalizeCode(raw) {
  const code = String(raw ?? "").replace(/[\s-]/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

function jstTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
}

// マスタの答えを画面の1行に(run_totp.py の SAY と同じ言い方)
export function resultView(status, data = {}) {
  if (status === 403) return { cls: "ng", text: "通せませんでした(持ち主のアカウントでログインし直してください)" };
  if (status !== 200) return { cls: "ng", text: `確かめられませんでした(${status}${data.error ? ": " + data.error : ""})` };
  switch (data.result) {
    case "ok": return { cls: "ok", text: "OK 合いました(この6桁はもう通りません)" };
    case "ng": return { cls: "ng", text: `NG 違いました(あと ${data.left ?? "?"} 回で30分止まります)` };
    case "locked": return { cls: "ng", text: `止まっています(${jstTime(data.until) || "しばらく"} まで。合っていても通りません)` };
    case "no-seed": return { cls: "ng", text: "種がまだ置かれていません" };
    default: return { cls: "ng", text: "答えが読めませんでした" };
  }
}

async function check(code) {
  const fb = await import("../common/firebase.js");
  const user = await fb.ensureFirebaseLogin();
  if (!user) return { status: 403, data: {} };
  const res = await fetch(LANE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "totp-check", id_token: await user.getIdToken(), code }),
  });
  let data = {};
  try { data = await res.json(); } catch (e) { /* 中身なし */ }
  return { status: res.status, data };
}

function show(view) {
  $("result").className = `mon-result ${view.cls}`;
  $("result").textContent = view.text;
}

function init() {
  const run = async () => {
    const code = normalizeCode($("code").value);
    if (!code) { show({ cls: "ng", text: "6桁の数字を入れてください" }); $("code").focus(); return; }
    $("btnCheck").disabled = true;
    show({ cls: "", text: "確かめています…" });
    try {
      const { status, data } = await check(code);
      show(resultView(status, data));
    } catch (e) {
      show({ cls: "ng", text: `確かめられませんでした(${e.message || e})` });
    } finally {
      $("code").value = "";   // 同じ6桁は2回通らないので、毎回空に戻す
      $("btnCheck").disabled = false;
    }
  };
  $("btnCheck").addEventListener("click", run);
  $("code").addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
  $("code").focus();
}

if (typeof window !== "undefined" && window.aaWhenLoggedIn) window.aaWhenLoggedIn(init);
