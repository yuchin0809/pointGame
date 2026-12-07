// ブラウザ版テストを作る： node build.js → play/ ができる
// react-native の部品を react-native-web（ブラウザ用の同じ部品）に置きかえてまとめる
//
// play/ は GitHub にのせる（今の GitHub Pages の設定のままで遊べるように）。
// ゲームを変えたら、コミットの前に `npm run build` をして play/ も新しくすること。
// 遊べるアドレス： https://yuchin0809.github.io/pointGame/src/game/web/play/
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'play');
mkdirSync(out, { recursive: true });

await esbuild.build({
  entryPoints: [join(here, 'main.js')],
  bundle: true,
  minify: true,
  outfile: join(out, 'game.js'),
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  nodePaths: [join(here, 'node_modules')],
  alias: {
    'react-native': 'react-native-web',
    'expo-secure-store': join(here, 'secure-store-web.js'), // セーブはブラウザの localStorage に
  },
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false' },
  legalComments: 'none',
  logLevel: 'warning',
});

writeFileSync(join(out, 'index.html'), readFileSync(join(here, 'index.html')));
copyFileSync(join(here, '../../../assets/game/icon-180.png'), join(out, 'icon.png')); // 小さいアイコン（ファイルを軽くするため）
console.log('できた → ' + out);
