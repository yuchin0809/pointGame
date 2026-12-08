// 音（効果音とBGM）を鳴らす係。ゲームの中からは、ここの関数だけを呼ぶ
// ・本当に音を出すのは ./audio（ブラウザは audio.web.js、iPhone は audio.native.js）
// ・iPhone は音の部品 expo-audio で鳴らす（audio.native.js → audio.expo.js）。音を出せなくてもゲームはふつうに動く
// ・iPhone のマナーモード（消音）のときは鳴らない（ゲームの音は、消音スイッチに合わせるのがふつう）
import { createBackend } from './audio';

// 大きさ（0〜1）。BGM は効果音のじゃまにならないよう小さめ
const VOL = {
  pop: 0.32, coin: 0.22, item: 0.5, buy: 0.6, hit: 0.7, beam: 0.45, warn: 0.5, combo: 0.45, rush: 0.6, super: 0.65,
  gold: 0.5, rage: 0.6, tick: 0.35, finish: 0.8, boss: 0.9, death: 0.7, revive: 0.6, jingle_clear: 0.7, jingle_over: 0.6,
};
const BGM_VOL = 0.38;
// 同じ音をつづけて鳴らすときの、最低のあき（ミリ秒）。ザコを一気に倒しても「ポポポポ…」とうるさくならないように
const GAP = { pop: 60, coin: 55, tick: 70, hit: 200, beam: 150, combo: 150 };
// 1コマで鳴らすのは、大事な順に3つまで
const PRI = {
  boss: 9, death: 9, jingle_clear: 9, jingle_over: 9, finish: 8, revive: 8, super: 7, rush: 6, rage: 6, gold: 6, warn: 6,
  hit: 5, beam: 4, buy: 4, combo: 3, item: 3, tick: 2, pop: 1, coin: 0,
};

let backend;
let tried = false;
const get = () => {
  if (!tried) {
    tried = true;
    try {
      backend = createBackend();
    } catch {
      backend = null; // 音を出せない機械なら、音なしで遊ぶ
    }
  }
  return backend;
};

let sfxOn = true;
let bgmOn = true;
let wanted = null; // ゲームが鳴らしたい曲（'stage' / 'boss' / null）
let paused = false; // 動画広告のあいだは止める
let playing = null; // いま鳴っている曲
const lastAt = {};

// 格納庫の「効果音」「BGM」の ON/OFF
// （ゲームを開いたときにも呼ばれるので、ここで音の読みこみを始めておく）
export function soundSettings(save) {
  sfxOn = save.sfx !== false;
  bgmOn = save.bgm !== false;
  get();
  apply();
}

// 効果音を1つ鳴らす
export function sfx(name) {
  if (!sfxOn) return;
  const b = get();
  if (!b) return;
  const now = Date.now();
  if (now - (lastAt[name] || 0) < (GAP[name] ?? 40)) return;
  lastAt[name] = now;
  try {
    b.play(name, VOL[name] ?? 0.5);
  } catch {
    // 鳴らせなくてもゲームは止めない
  }
}

// engine がこのコマで「鳴らして」と言った音をまとめて鳴らす（同じ音は1回、大事な順に3つまで）
export function playQueue(names) {
  if (!names.length || !sfxOn) return;
  const uniq = [...new Set(names)].sort((a, b) => (PRI[b] ?? 0) - (PRI[a] ?? 0));
  for (const n of uniq.slice(0, 3)) sfx(n);
}

// 鳴らしたい曲を伝える（毎コマ呼んでいい。同じ曲なら何もしない）
export function music(name) {
  wanted = name || null;
  apply();
}
export function pauseMusic(p) {
  paused = !!p;
  apply();
}
export function stopMusic() {
  wanted = null;
  apply();
}

function apply() {
  const target = bgmOn && !paused ? wanted : null;
  if (target === playing) return;
  const b = get();
  if (!b) return;
  try {
    if (playing) b.stopLoop(playing);
    if (target) b.loop(target, BGM_VOL);
  } catch {
    // 鳴らせなくてもゲームは止めない
  }
  playing = target;
}
