# a1
家のページ群。GitHub Pages で公開する静的なページで、データは Firebase(Firestore)から読み書きする。

- `index.template.html` → `index.html`: トップ。一覧は `nav.yml` から `npm run build`(`scripts/build-index.mjs`)で作る
- `src/`: 各ページ(m1〜m13・bc・cost・jobs)。共通の部品は `src/common/`
- `a2/`: Wiki
- `scripts/`: 公開のときの組み立て(キャッシュ避けの `?v=`・最終更新)、地図データの作成、バックアップなど
- `e2e/`: Playwright のテスト(→ [e2e/README.md](e2e/README.md))

テストは `node --test`。main に push すると `.github/workflows/pages.yml` がテストのあとに公開する。
守り(読み書きの許可)は Firestore の Rules にあり、Rules は b1 の側で持つ。ページのログインの幕は表示だけ。
