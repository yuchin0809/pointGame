# ゲームのブラウザ版（テスト用）

ゲーム部分（`src/game/Game.js`）だけを、パソコンやスマホのブラウザで遊べるようにしたもの。
**アプリ本体とは別物**で、広告もポイントもない。ゲームの手ざわりを確かめたり、友だちに見せたりする用。

## しくみ

- React Native の部品（`View` や `Text`）を、ブラウザ用の同じ部品 `react-native-web` に置きかえて動かしている
- セーブ（`expo-secure-store`）は、ブラウザの `localStorage` に置きかえている（`secure-store-web.js`）
- 下の灰色の帯は「本物のアプリではここに広告バナーが出る」という目印
- ゲームが終わると `onFinish(score, info)` が呼ばれ、アプリの結果画面のまねをして info の中身が表示される（約束どおり動いているかの確認になる）。「もう1回あそぶ」で、クリアしたあとは次のステージへそのまま出撃できる
- ここの `package.json` はブラウザ版のためだけのもの。アプリの `package.json`（ゆうたの担当）とは関係ない

## 自分のパソコンで動かす

```
cd src/game/web
npm install
npm start
```

表示されたアドレス（`http://localhost:3000` など）をブラウザで開く。マウスを押したまま左右に動かすと操作できる。
同じWi-Fiのスマホから、パソコンのIPアドレス:3000 を開けばスマホでも遊べる。

`npm run build` だけなら `dist/` ができる（`dist/` と `node_modules/` は GitHub にはのせない）。

## GitHub Pages で公開する

公開のスイッチ（`.github/workflows/` とリポジトリの設定）は**ゆうたの担当の場所**なので、先輩は自分では入れない（仕様書2章）。
ゆうたに `pages-workflow.yml` の一番上に書いてある手順をお願いする。
公開されると `https://yuchin0809.github.io/pointGame/` のようなアドレスで遊べる。
