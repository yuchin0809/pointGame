// ブラウザ版の音（Web Audio）。sound.js から使う
// ・ブラウザは「画面を1回さわるまで音を出してはいけない」決まりがあるので、さわったら鳴りはじめる
import { SFX_FILES, BGM_FILES } from './soundFiles.js';

export function createBackend() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const buf = {}; // 読みこんだ音
  const loops = {}; // 鳴っているBGM
  const waitLoop = {}; // 読みこみが終わったら鳴らすBGM

  const load = (key, url) =>
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((a) => ctx.decodeAudioData(a))
      .then((b) => {
        buf[key] = b;
        if (waitLoop[key] != null) startLoop(key, waitLoop[key]);
      })
      .catch(() => {});
  for (const [k, url] of Object.entries(SFX_FILES)) load('sfx:' + k, url);
  for (const [k, url] of Object.entries(BGM_FILES)) load('bgm:' + k, url);

  const unlock = () => {
    if (ctx.state === 'suspended') ctx.resume();
  };
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, unlock, { passive: true });

  function startLoop(name, vol) {
    delete waitLoop['bgm:' + name];
    const b = buf['bgm:' + name];
    if (!b) {
      waitLoop['bgm:' + name] = vol;
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = true; // つなぎ目なしでくりかえす
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(ctx.destination);
    src.start();
    loops[name] = src;
  }

  return {
    play(name, vol) {
      const b = buf['sfx:' + name];
      if (!b || ctx.state !== 'running') return;
      const src = ctx.createBufferSource();
      src.buffer = b;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(g).connect(ctx.destination);
      src.start();
    },
    loop(name, vol) {
      if (loops[name]) return;
      startLoop(name, vol);
    },
    stopLoop(name) {
      delete waitLoop['bgm:' + name];
      const src = loops[name];
      if (src) {
        try { src.stop(); } catch { /* もう止まっている */ }
        delete loops[name];
      }
    },
  };
}
