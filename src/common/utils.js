// common/utils.js — ba/bb共通のユーティリティ関数・定数

// ba-29: HTMLエスケープ
export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// n4-5対応: createdAtはUTC保存のためJSTへ明示変換して表示する
export function fmtTs(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const jst = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tokyo",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);
  return jst.replace(",", "") + " JST";
}

// ba-32: tagの予約語による分類。「旧仕様」はba-32の語彙追加(ba-16の見直しで新設、
// 確定仕様だったが対象システム消滅/後継スレッドへの委譲で現役でなくなったもの用)。
// 「記録」はba-181(第2版ドラフト、2026-07-30)で追加。活動側(気づき/案件/保留論点、
// いつか閉じる) × 参照側(確定仕様/旧仕様/記録、閉じずに残る)の2軸モデルにおける、
// 「ただの情報(独り言・報告・解説など"だから次こうする"が無いもの)」の置き場。
// まだ確定仕様(ba-32の後継として)には昇格していない試運転中の分類だが、
// 分類の予約語自体はここで先に6つに拡張しておく(ba-181残タスク)。
export const CLASSIFICATIONS = ["案件", "確定仕様", "気づき", "保留論点", "旧仕様", "記録"];

// tagsから予約語を抽出
export function findClassification(tags) {
  const tagArray = Array.isArray(tags) ? tags : [];
  return tagArray.find((t) => CLASSIFICATIONS.includes(t)) || null;
}

// 日本時間の日付(YYYY-MM-DD)。t は ms・Date・ISO 文字列のどれでもよい。端末の時刻帯によらない(ah-198、すまの見立て8)。
// 以前は today-panel・weather・m3・m4・m9・m10・m11 にそれぞれ同じ式があった
export function jstDay(t = Date.now()) {
  return new Date(new Date(t).getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

// 日本時間の時:分(HH:MM)。jstDay と組で使う(m2・m8 の記録の時刻、ah-198)
export function jstHHMM(t = Date.now()) {
  return new Date(new Date(t).getTime() + 9 * 3600000).toISOString().slice(11, 16);
}

// m1/n2共通: 今日の日付をYYYY-MM-DD形式で返す
// 2026-11-30(ah-198、Takashi「直して」): 端末の時刻帯でなく日本時間で数える。日本以外の時刻帯の端末でも日付が変わらない
export function todayStr() {
  return jstDay();
}

// タグ文字列をパース(スペース・カンマ・読点で区切る)
export function parseTags(text) {
  return text
    .split(/[\s,、]+/)
    .map((t) => t.trim().replace(/^#/, ""))
    .filter(Boolean);
}

// b1 ah-52: 一覧の本文は先頭3行か200字の短いほうまで。cut が true なら続きがある(台帳の中身は変えない)。m3・m12 で使う
export const CLIP_LINES = 3, CLIP_CHARS = 200;
export function clipBody(text) {
  const s = String(text || "");
  const short = s.split("\n").slice(0, CLIP_LINES).join("\n").slice(0, CLIP_CHARS);
  return { short, cut: short.length < s.length };
}

// Firestore の読み書きが「本人でない/ログインしていない」で断られたか(m3・m12・bc の文言を分ける)。
// firebase.js の isReadDenied とほぼ同じだが、あちらは status 403 も見る・文言の照合が狭い。ふるまいを変えないため分けたまま
export const isDenied = (e) => !!e && (e.code === "permission-denied" || /PERMISSION_DENIED|insufficient permissions/i.test(e.message || ""));
