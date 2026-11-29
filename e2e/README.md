# e2e
`src/` の各ページを Playwright で開いて確かめるテスト。ファイル名の `2-` は「グループ2」の名残(グループ1の `api-tests/` は今は無い)。

2026-09-29: g1〜g4 のテスト(2-3・2-4・2-7・2-9・2-10・2-20)は b1/g/e2e へ移した(ab-32)。ba・bb・a2 のテスト(2-1・2-2・2-14〜2-18)は今は無い。

| ファイル | 見るもの |
|---|---|
| `2-5-m4-radar-chart.test.js` | `m4` のレーダーチャートの集計 |
| `2-6-n1-n2-google-one-tap.test.js` | `m1` のログイン状態の保持 |
| `2-8-persistent-session.test.js` | `common/auth.js` のログインを覚える・ログアウト |
| `2-11-common-login-data-regression.test.js` | `common/config.js` に寄せた後のログインと読み |
| `2-12-google-client-id-migration.test.js` | Google のクライアント ID を1か所から読む |
| `2-13-login-required.test.js` | ログインしていないときの幕(ab-162) |
| `2-19-nav-smoke.test.js` | `nav.yml` の全ページ(開くだけ: ローカルの404・スクリプトエラーなし) |
| `2-21-m1-score-firestore.test.js` | `m1` の毎日のスコア(Firestore) |
| `2-22-top-today-panel.test.js` | トップの「今日の運勢と得点」 |
| `2-23-m1-score-check.test.js` | `m1` のチェック項目の点 |
| `2-24-m4-now-panel.test.js` | `m4` の「今の状態」 |
| `2-25-m2-x5-visits-firestore.test.js` | `m2` の訪問(Firestore) |
| `2-25-m4-flow-recent.test.js` | `m4` の流れ・最近 |
| `2-26-m6-map-play.test.js` | `m6` 地図あそび |
| `2-27-m7-cobol.test.js` | `m7` COBOL 入門 |
| `2-28-m8-here.test.js` | `m8`「ここに来た」 |
| `2-29-read-login-banner.test.js` | 読めないときの「読むためにログイン」の帯 |
| `2-30-m3-af.test.js` | `m3` の af(書く・読む・閉じる、ab-161) |
| `2-31-last-updated.test.js` | 公開のときに作る「最終更新」 |
| `2-32-week-score.test.js` | 週の得点の式 |
| `2-33-m9-asuken.test.js` | `m9`「打倒あすけん」 |
| `2-34-daily-bonus.test.js` | 日々記録の点 |
| `2-40-m12-bb.test.js` | `m12`(メモ2、bb) |
| `2-41-m13-ita.test.js` | `m13`(板) |

テストの部品: `serve-static.js`(リポジトリのルートを配る静的サーバー)・`listen-safe.js`(Chrome が拒む番号を避ける)・`firebase-stub.js`(Firebase SDK の差し替え)・`test-owner.js`(テスト用の持ち主)。

## 実行
初回のみ依存パッケージをインストール。
```
npm ci
npx playwright install --with-deps chromium
```
```
node --test
```
Node.js 組み込みのテストランナーがリポジトリ全体から `*.test.js`・`*.test.mjs` を探すため、パス指定は不要。各テストは `serve-static.js` で静的サーバーを立て、Google 認証・Firebase は `page.route()` で差し替えるので、別に何かを起動しておく必要はない。CI では PR のとき `.github/workflows/test.yml`、main への push のとき `.github/workflows/pages.yml` の `test` ジョブ(公開の前)で実行される。
