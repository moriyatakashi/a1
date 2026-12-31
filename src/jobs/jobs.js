// jobs.js — 毎日の処理の様子(2026-10-17 利尻、Takashi「任せる、作って」)。画面に依らない判定だけ(テストは jobs.test.mjs)。
// 失敗を報告してもらうのではなく、成功の時刻(okAt)を見る: 「来ているはずの成功が来ていない」も止まったとみなす
// (電池切れ・Pi が落ちているなどで処理そのものが動かないと、失敗を書く人がいないため)。
// 記録は 3 通り: jobStatus(礼文の cron が b1/run job で書く)・steps(iPhone)・GitHub Actions の実行結果(a1 の公開レポ)。

export const GRACE_HOURS = 6; // 決まった時刻から遅れてよい幅(動画は時間がかかる・cron の時刻のずれ)

export const CHECKS = [
  { id: "steps", name: "歩数", when: "iPhone 毎晩 23:50", everyHours: 24, source: "steps" },
  { id: "ab-dump", name: "ab の控え", when: "礼文 毎日 2:40", everyHours: 24, source: "job" },
  { id: "night-notice", name: "夜の気づき", when: "礼文 毎日 22:00", everyHours: 24, source: "job" }, // af-116。ok の note が「気づきなし」なら山行記は無し
  // PDF・PDFのページ数・動画は外した(cron は 10/29 に止めた、ah-108。2026-11-07 Takashi)
  // 票の補い・テーマのまとめ・生駒の枠1 は外した(cron も止めた、ah-172。2026-11-09 Takashi)
  // サインイン切れの見張り(b1 infra/pi/login_watch.sh、af-30)。切れていたら ng、見張りが動かなければ late
  { id: "login-rebunrc", name: "礼文のサインイン", when: "礼文 毎日 6:45", everyHours: 24, source: "job" },
  { id: "login-pi2rc", name: "天売のサインイン", when: "天売 毎日 3:05", everyHours: 24, source: "job" },
  { id: "backup", name: "バックアップ", when: "GitHub 毎日 4:00", everyHours: 24, source: "gh", workflow: "balog-backup.yml" },
  { id: "backup-teuri", name: "天売の控え", when: "天売 毎日 3:40、礼文が 6:00 に確かめる", everyHours: 24, source: "job", ngLabel: "届いていない" }, // ah-145
  { id: "cost-weekly", name: "課金の指数", when: "礼文 毎週月曜 2:55", everyHours: 168, source: "job" },
  // 空きが 10% を切ったら ng(b1/run disk check、af-79)。週1で回す
  { id: "disk-rishiri", name: "利尻の空き容量", when: "利尻 毎週月曜", everyHours: 168, source: "job", ngLabel: "空きが少ない" },
  { id: "infra-check", name: "設定の突き合わせ", when: "礼文 毎週日曜 21:20", everyHours: 168, source: "job", ngLabel: "差あり" }, // ac-43
];

// state: ok / ng(失敗が成功より新しい)/ late(来ているはずの成功が来ていない)/ none(まだ一度も記録が無い)/ unknown(読めなかった)
export function judge(check, rec, now) {
  if (!rec || rec.error) return { state: "unknown", note: rec?.error || "" };
  const { okAt, ngAt } = rec;
  const hasOk = okAt !== null && okAt !== undefined && okAt !== "";
  const hasNg = ngAt !== null && ngAt !== undefined && ngAt !== "";
  if (!hasOk && !hasNg) return { state: "none" };
  const parse = (stamp) => {
    if (typeof stamp !== "string") return NaN;
    // jobStatus と Actions はタイムゾーン必須。歩数の既存ローカル時刻表記は維持。
    if (check.source === "job" || check.source === "gh") {
      const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.exec(stamp);
      if (!m) return NaN;
      const [year,month,day,hour,minute,second] = m.slice(1).map(Number);
      if (year < 1000 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
          hour > 23 || minute > 59 || second > 59) return NaN;
    }
    return Date.parse(stamp);
  };
  const okTime = hasOk ? parse(okAt) : null;
  const ngTime = hasNg ? parse(ngAt) : null;
  // 破損、未来の時刻、時差不明は成功扱いも停止扱いもしない。
  if (!Number.isFinite(now) || (hasOk && (!Number.isFinite(okTime) || okTime > now)) ||
      (hasNg && (!Number.isFinite(ngTime) || ngTime > now))) return { state: "unknown" };
  if (hasNg && (!hasOk || ngTime > okTime)) return { state: "ng", note: rec.note || "" };
  const ageH = (now - okTime) / 3600000;
  return ageH > check.everyHours + GRACE_HOURS ? { state: "late" } : { state: "ok" };
}

export const evaluate = (records, now, checks = CHECKS) =>
  checks.map((c) => ({ ...c, ...(records[c.id] || {}), ...judge(c, records[c.id], now) }));

// トップの1行に出すもの。none(まだ始まっていない)・unknown(読めなかった)は出さない
export const alerts = (items) => items.filter((i) => i.state === "ng" || i.state === "late");

// 「見た」の印。同じ失敗(同じ時刻)が続くあいだは出さない。新しく止まったもの・また失敗したものはまた出る
export const alertKey = (i) => `${i.id}@${i.state === "ng" ? i.ngAt : i.okAt || ""}`;
export const hasUnseen = (list, seen) => list.some((i) => !seen.includes(alertKey(i)));

export const STATE_LABEL = { ok: "ok", ng: "失敗", late: "来ていない", none: "まだ記録なし", unknown: "読めなかった" };

// GitHub Actions の実行(新しい順)→ 最後に成功した時刻・最後の実行が失敗ならその時刻
export function fromWorkflowRuns(runs) {
  const done = (runs || []).filter((r) => r && r.status === "completed");
  const ok = done.find((r) => r.conclusion === "success");
  const last = done[0];
  const failed = last && last.conclusion !== "success" && last.conclusion !== "skipped";
  return {
    okAt: ok ? ok.updated_at : null,
    ngAt: failed ? last.updated_at : null,
    note: failed ? `${last.conclusion}(${last.html_url || ""})` : "",
  };
}

// steps/{日付} の at のいちばん新しいものが成功の時刻
export function fromSteps(rows) {
  const at = (rows || []).map((r) => r && r.at).filter((a) => typeof a === "string").sort();
  return { okAt: at.length ? at[at.length - 1] : null, ngAt: null };
}

// jobStatus/{job} = {okAt, ngAt, ngNote}
export const fromJobDoc = (d) => ({ okAt: d?.okAt ?? null, ngAt: d?.ngAt ?? null, note: d?.ngNote || "" });

export function jst(iso) {
  if (!iso) return "—";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  const d = new Date(time + 9 * 3600000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
