// ブラウザ版テストを作る： node build.js → dist/ ができる
// react-native の部品を react-native-web（ブラウザ用の同じ部品）に置きかえてまとめる
import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
mkdirSync(dist, { recursive: true });

await esbuild.build({
  entryPoints: [join(here, 'main.js')],
  bundle: true,
  minify: true,
  outfile: join(dist, 'game.js'),
  jsx: 'automatic',
  loader: { '.js': 'jsx', '.wav': 'file' }, // 音のファイルは dist/ にコピーして、その場所を使う
  resolveExtensions: ['.web.js', '.js'], // ./audio → audio.web.js（ブラウザ用の音）
  assetNames: 'sound/[name]-[hash]',
  nodePaths: [join(here, 'node_modules')],
  alias: {
    'react-native': 'react-native-web',
    'expo-secure-store': join(here, 'secure-store-web.js'), // セーブはブラウザの localStorage に
  },
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false' },
  logLevel: 'warning',
});

writeFileSync(join(dist, 'index.html'), readFileSync(join(here, 'index.html')));
copyFileSync(join(here, '../../../assets/game/icon.png'), join(dist, 'icon.png'));
console.log('できた → ' + dist);
