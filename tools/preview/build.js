// アプリ全体のブラウザ確認版を作る： node build.js → dist/ ができる
// iPhoneでしか動かない部品（広告・通知・保存・フォント読み込み）は stubs/ のにせものに置きかえる
import * as esbuild from 'esbuild';
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const stub = (f) => join(here, 'stubs', f);
const dist = join(here, 'dist');
mkdirSync(dist, { recursive: true });

await esbuild.build({
  entryPoints: [join(here, 'main.js')],
  bundle: true,
  outfile: join(dist, 'app.js'),
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  nodePaths: [join(here, 'node_modules')],
  alias: {
    'react-native': 'react-native-web',
    'react-native-google-mobile-ads': stub('ads.js'),
    'react-native-safe-area-context': stub('safe-area.js'),
    'expo-notifications': stub('notifications.js'),
    'expo-secure-store': stub('secure-store.js'),
    'expo-font': stub('font.js'),
    '@expo-google-fonts/dela-gothic-one': stub('google-fonts.js'),
    '@expo-google-fonts/zen-kaku-gothic-new': stub('google-fonts.js'),
  },
  define: { 'process.env.NODE_ENV': '"development"', __DEV__: 'true' },
  logLevel: 'warning',
  plugins: [{
    // App.js が読むゲームだけ、確認用の入れ物（stubs/game.js）にはさむ
    name: 'quick-game',
    setup(b) {
      b.onResolve({ filter: /src[\/]game[\/]Game(\.js)?$/ }, (a) => (a.importer.endsWith('App.js') ? { path: stub('game.js') } : undefined));
    },
  }],
});
copyFileSync(join(here, 'index.html'), join(dist, 'index.html'));
console.log('できた → ' + dist);
