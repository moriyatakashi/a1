// house-limits.js — トップの「家の枠」の横棒(b1 ah-190、2026-11-17 礼文)。
// houseLimits/{家}_{日付} = {house, date, usedPercent?, amount?, unit?, window?, resetsAt?}(礼文の cron が毎朝1件書く、読みは Takashi 本人だけ)。
// 家ごとにいちばん新しい日の1件を、使った割合(%)の横棒で出す。伊呂波家は同期間のトークン量を比較する。
// 読めない・1件も無いときは出さない。休日の線(af-155)は、決まったら .hlim-track の中に縦線を足す。
import { esc, jstDay } from "./utils.js";
const NAMES = { oi: "大井家", ando: "安藤家" };


// 家ごとに date がいちばん新しく、usedPercent のあるもの。家の順は NAMES の順
export function latestByHouse(docs) {
  const best = {};
  for (const d of docs) {
    if (!d || typeof d.usedPercent !== "number" || !NAMES[d.house]) continue;
    if (!best[d.house] || d.date > best[d.house].date) best[d.house] = d;
  }
  return Object.keys(NAMES).filter((h) => best[h]).map((h) => best[h]);
}

export function renderRows(rows) {
  return rows.map((d) => {
    const pct = Math.max(0, Math.min(100, d.usedPercent));
    const note = [d.window ? `${d.window}の枠` : "", d.resetsAt ? `${d.resetsAt} に戻る` : "", `${d.date} 時点`]
      .filter(Boolean).join("・");
    return `<div class="hlim-row"><span class="hlim-name">${esc(NAMES[d.house])}</span>`
      + `<span class="hlim-track"><span class="hlim-bar" style="width:${pct}%"></span></span>`
      + `<span class="hlim-pct">${esc(pct)}%</span></div><p class="hlim-note">${esc(note)}</p>`;
  }).join("");
}

export function itoMonthTotals(docs, today = jstDay()) {
  const [year, month, day] = today.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
  const current = today.slice(0, 7);
  let currentTotal = 0, previousTotal = 0;
  let currentDays = 0, previousDays = 0;
  for (const row of docs) {
    if (row?.house !== "ito" || row.unit !== "tokens" ||
        !Number.isFinite(row.amount) || row.amount < 0 ||
        typeof row.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
    const prefix = row.date.slice(0, 7);
    if (Number(row.date.slice(8)) > day) continue;
    if (prefix === current) { currentTotal += row.amount; currentDays++; }
    if (prefix === previous) { previousTotal += row.amount; previousDays++; }
  }
  return currentDays || previousDays
    ? { currentTotal, previousTotal, currentDays, previousDays }
    : null;
}

export function renderIto(totals) {
  if (!totals) return "";
  const { currentTotal, previousTotal, currentDays, previousDays } = totals;
  const scale = Math.max(currentTotal, previousTotal, 1);
  const bar = (label, value, days) =>
    `<div class="hlim-row"><span class="hlim-name">${label}</span>`
    + `<span class="hlim-track"><span class="hlim-bar" style="width:${100 * value / scale}%"></span></span>`
    + `<span>${days ? `${value.toLocaleString("ja-JP")} tokens` : "記録なし"}</span></div>`;
  return '<p class="hlim-note">伊呂波家（今日まで／前月の同じ日まで）</p>'
    + bar("今月", currentTotal, currentDays) + bar("前月", previousTotal, previousDays);
}

export async function showHouseLimits(el) {
  const { collection, getDocs } = await import("./sdk/firestore.js");
  const { db, ensureReadLogin } = await import("./firebase.js");
  await ensureReadLogin();
  const snap = await getDocs(collection(db, "houseLimits"));
  const docs = snap.docs.map((d) => d.data());
  const rows = latestByHouse(docs);
  const ito = renderIto(itoMonthTotals(docs));
  if (!rows.length && !ito) return;
  el.innerHTML = `<div class="hlim-head">家の枠</div>${renderRows(rows)}${ito}`;
  el.hidden = false;
}
