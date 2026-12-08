// iPhone の音（expo-audio を使う）。sound.js から audio.native.js を通して使う
// ※ expo-audio が package.json に入るまでは、どこからも読みこまれない（読みこむとアプリが作れなくなるので）
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { SFX_FILES, BGM_FILES } from './soundFiles.js';

// よく鳴る音は、同じ音を重ねて鳴らせるように何こか用意する
const COPIES = { pop: 3, coin: 3, tick: 3, hit: 2, beam: 2, combo: 2 };

export function createBackend() {
  // マナーモード（消音）のときは鳴らさない・ほかのアプリの音楽は止めない
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});

  const pool = {};
  for (const [k, src] of Object.entries(SFX_FILES)) {
    const n = COPIES[k] || 1;
    pool[k] = { list: Array.from({ length: n }, () => createAudioPlayer(src)), i: 0 };
  }
  const loops = {}; // BGM は使うときに作る

  return {
    play(name, vol) {
      const p = pool[name];
      if (!p) return;
      const pl = p.list[p.i];
      p.i = (p.i + 1) % p.list.length;
      pl.volume = vol;
      // 前に鳴らしたところから始まらないように、最初にもどしてから鳴らす
      pl.seekTo(0).then(() => pl.play()).catch(() => {});
    },
    loop(name, vol) {
      let pl = loops[name];
      if (!pl) {
        pl = createAudioPlayer(BGM_FILES[name]);
        pl.loop = true;
        loops[name] = pl;
      }
      pl.volume = vol;
      pl.seekTo(0).then(() => pl.play()).catch(() => {});
    },
    stopLoop(name) {
      const pl = loops[name];
      if (pl) pl.pause();
    },
  };
}
