// 振動（スマホをふるわせる）。react-native に最初から入っている Vibration を使う（部品を増やさなくていい）
// ・iPhone は1回の振動の長さが決まっていて（約0.4秒）変えられない。なので「何回ふるわせるか・間をどれだけあけるか」で強さを出す
// ・Android とブラウザは、ふるえる長さを決められる（iPhone の Safari は、ブラウザからは振動できない）
// ・もっと細かい「コツッ」という振動を使いたくなったら、ゆうたに expo-haptics を入れてもらって、ここだけ書きかえればいい
import { Vibration, Platform } from 'react-native';

// ios: [0, 間, 間, …] → すぐ1回ふるえて、そのあと「間」ミリ秒ごとにもう1回
// other: [待つ, ふるえる, 待つ, ふるえる, …]（ミリ秒）
// pri: 大事さ。同時にたくさん来たら、大事なほうだけふるわせる
const PATTERNS = {
  tick: { ios: [0], other: [0, 25], pri: 1 }, // 連鎖爆発・花火
  combo: { ios: [0], other: [0, 35], pri: 1 }, // 10コンボごと
  beam: { ios: [0], other: [0, 70], pri: 2 }, // ビーム発射・体当たり
  warn: { ios: [0], other: [0, 60, 120, 60], pri: 2 }, // ボス接近（ドクン、ドクン）
  hit: { ios: [0], other: [0, 110], pri: 3 }, // 当たった
  finish: { ios: [0], other: [0, 160], pri: 4 }, // ボスの体力が0になった瞬間
  rush: { ios: [0, 160], other: [0, 70, 50, 150], pri: 4 }, // 炊きあがりRUSH
  gold: { ios: [0, 160], other: [0, 50, 40, 50, 40, 170], pri: 4 }, // 金ピーマン
  rage: { ios: [0, 180, 180], other: [0, 120, 60, 120, 60, 220], pri: 4 }, // ボスの怒りモード
  super: { ios: [0, 120, 120], other: [0, 70, 40, 70, 40, 240], pri: 5 }, // SUPER RUSH
  death: { ios: [0, 350], other: [0, 400, 120, 300], pri: 6 }, // やられた
  boss: { ios: [0, 90, 90, 90, 400], other: [0, 320, 60, 200, 60, 200, 60, 500], pri: 6 }, // ボス大爆発
};

const now = () => Date.now();
let last = { at: 0, pri: 0 };

export const vibPriority = (kind) => (PATTERNS[kind] ? PATTERNS[kind].pri : 0);

// kinds：このコマで起きたできごと（いくつでも）。いちばん大事な1つだけふるわせる
export function vibrate(kinds) {
  let best = null;
  for (const k of kinds) if (PATTERNS[k] && (!best || PATTERNS[k].pri > PATTERNS[best].pri)) best = k;
  if (!best) return;
  const p = PATTERNS[best];
  const t = now();
  // ふるえている最中は、それより大事なものだけ割りこめる（ずっとブルブルしないように）
  const busyFor = Platform.OS === 'ios' ? 420 : 160;
  if (t - last.at < busyFor && p.pri <= last.pri) return;
  last = { at: t, pri: p.pri };
  try {
    if (Platform.OS === 'ios') {
      if (p.ios.length > 1) Vibration.cancel();
      Vibration.vibrate(p.ios.length > 1 ? p.ios : undefined);
    } else if (Platform.OS === 'web') {
      Vibration.vibrate(p.other.slice(1)); // ブラウザは「ふるえる, 待つ, …」の順
    } else {
      Vibration.vibrate(p.other);
    }
  } catch {
    // 振動できない機械では何もしない
  }
}
