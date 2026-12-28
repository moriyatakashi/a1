// 検索に出したくないページに noindex が入っているか(ab-154、2026-10-09)。
// robots.txt はドメインの一番上にしか効かない(a1 のものは効かず、2026-10-12 に消した)。ページごとの <meta name="robots"> で外す。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const NOINDEX_PAGES = [
  "src/m8/index.html", // ab-159: 保存するだけの自分用ページ
  "src/m10/index.html", // ab-128: 体のデータ(歩数)
  "src/m13/index.html", // b1 af-170: 板(家の話)
  "src/m14/index.html", // b1 ah-205: 門の6桁(トップの一覧にも載せない)
  "src/cost/index.html", // ab-171: 課金の指数(トップの一覧にも載せない)
  "src/jobs/index.html", // 2026-10-17: 処理の様子(トップの一覧にも載せない)
  // 2026-12-26: 見つけてほしいのはトップ・pub/・ikoma/ だけ。残りは検索に出さない
  "src/m1/index.html",
  "src/m2/index.html",
  "src/m3/index.html",
  "src/m4/index.html",
  "src/m5/index.html",
  "src/m6/index.html",
  "src/m7/index.html",
  "src/m12/index.html",
  "a2/index.html",
  "a5/index.html",
  "sawa/index.html",
  "sawa/sawa-auth/index.html",
  "sawa/sawa-preview/index.html",
  "sawa/sawa-auth/enroll.html",
];

for (const page of NOINDEX_PAGES) {
  test(`${page} は検索に出さない(noindex)`, () => {
    const html = readFileSync(new URL(`../../${page}`, import.meta.url), "utf8");
    const head = html.split(/<\/head>/i)[0];
    assert.match(head, /<meta\s+name="robots"\s+content="[^"]*noindex/i);
  });
}
