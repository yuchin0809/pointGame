// ゲームの中身（動き・当たり判定・ステージの進み方）
// 画面（React Native）とは切りはなしてあるので、node でテストできる
import {
  ENEMY_TYPES, STAGE, bossOf, hpScale, coinValue, playerStats,
  COMBO, comboMul, tierOf, RUSH, GOLD, NO_DAMAGE_RATE, BEAM, METEOR, modsOf, MODS,
  ELITE, traitsOf, TRAITS, allyOf, ALLY,
} from './data.js';

const has = (w, m) => w.mods.includes(m); // このステージに「くせ」m があるか
const hasTrait = (e, t) => !!(e.traits && e.traits.includes(t)); // ボスが特性 t を持っているか

// 決まった順番の乱数（テストで同じ結果を出すため）
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAYER_R = 13; // 自機の当たり判定（見た目より小さめでやさしく）
const MAX_BULLETS = 160;
const MAX_FX = 140; // 演出の粒の上限（多すぎると重くなる。iPhone でボス撃破の画面がカクついたので 220 → 140）
// ボスを倒したあとの流れ（本当の秒数）：ヒットストップ → 連鎖爆発 → 静寂 → 大爆発 → 花火とコメの雨 → 集計
const HITSTOP = 0.2;
const CHAIN_END = 1.75; // ここまで連鎖爆発
const FINISH_TIME = 2.2; // ここで大爆発（CHAIN_END〜ここまでが静寂）
const AFTER_TIME = 1.8; // 大爆発のあとの花火・コメの雨
const CLEAR_TIME = AFTER_TIME + 3.6; // 集計を見せ終わるまで（タップでとばせる）
export const AFTER = AFTER_TIME; // 画面（Play.js）が集計を出しはじめる時間
const DEAD_TIME = 2.0;
// 動画でコンティニュー：負けたあと、この秒数のあいだボタンを出して待つ（押さなければそのまま終わり）
export const CONT_WAIT = 10;

export function createWorld({ width, height, stage, save, seed = Date.now() }) {
  const stats = playerStats(save);
  const mods = modsOf(stage); // ステージ11からの「ステージのくせ」（31からは2つ、51からは3つ…）
  const mod = mods[0] || null;
  const ally = allyOf(save); // 格納庫で買った味方スキル { orbit: 2, guard: 1, ... }
  return {
    W: width,
    H: height,
    stage,
    stats,
    rng: makeRng(seed),
    vrng: makeRng(seed ^ 0x9e3779b9), // 見た目（紙ふぶきなど）用の乱数。ゲームの進み方に影響しないよう分けている
    t: 0, // ゲームの時間（スローのときはゆっくり進む）
    rt: 0, // 本当の時間（演出用）
    player: { x: width / 2, y: height - 120, hp: stats.maxHp, inv: 0, fireT: 0, subT: [0.2, 0.4], power: 0 },
    targetX: width / 2,
    bullets: [],
    ebullets: [],
    beams: [], // ボスのビーム（予告 → 発射）
    emitters: [], // うずまき弾を出しつづけるもの
    enemies: [],
    coins: [],
    items: [],
    fx: [],
    queue: [], // これから出てくる敵 { at, e }
    wave: 0,
    waveT: 0,
    phase: 'waves', // waves → warning → boss → clear ／ dead
    phaseT: 0,
    boss: null,
    nextId: 1,
    coinsGot: 0,
    bonus: 0, // クリアボーナス（coinsGot にふくまれる）
    kills: 0,
    score: 0,
    done: null, // 終わったら { cleared } が入る

    // ---- 気持ちよさの仕組み ----
    best: save.best || 0,
    bestShown: false,
    combo: 0,
    comboT: 99, // 前に倒してからの秒数
    maxCombo: 0,
    comboBump: 0, // コンボの数字をポンとふくらませる
    rushBase: 0, // ここから RUSH.at コンボでRUSH
    rush: 0, // RUSHの残り秒数（0ならRUSHではない）
    rushLevel: 0, // 0=なし 1=RUSH 2=SUPER RUSH
    rushCount: 0,
    rushScore: 0,
    hurtCount: 0,
    goldCount: 0, // このステージで出した金ピーマンの数
    goldKilled: false,
    omen: 0, // 金ピーマンの前ぶれ（星が金色になる）
    bossLow: false,
    clearScore0: 0, // クリア集計の数え上げのスタート
    tally: [], // クリア集計の行
    ndBonus: 0, // ノーダメージボーナス
    skip: false, // クリア集計をタップでとばす

    // ---- ステージのくせ（ステージ11から。data.js の MODS）----
    mods,
    mod,
    modShown: false,
    rushAt: mods.includes('fever') ? 10 : RUSH.at, // 何コンボでRUSHか
    rushTime: RUSH.time + (mods.includes('fever') ? 3 : 0),
    rushMax: RUSH.maxTime + (mods.includes('fever') ? 3 : 0),
    scoreMul: mods.includes('speed') ? 1.5 : 1,
    speedMul: mods.includes('speed') ? 1.3 : 1,
    coinMul: mods.includes('giant') ? 3 : 1,
    goldMax: mods.includes('gold') ? 3 : 1,
    goldChance: (mods.includes('gold') ? 0.5 : GOLD.chance) + 0.03 * (ally.lucky || 0),
    meteorT: 2,
    traits: traitsOf(stage), // ボスの特性（ステージ21から）

    // ---- 味方スキル（data.js の ALLY。格納庫でコメを使って買ったもの）----
    ally,
    orbA: 0, // 回転おにぎりの角度
    guardOn: !!ally.guard, // おこげバリア（1回防ぐ）
    guardT: 0,
    regenT: 0,
    droneT: 0,
    drone: { x: width / 2 + 50, y: height - 90 },
    laserT: 4, // 次のレーザーまで
    laser: 0, // レーザーの残り秒数
    bombs: ally.bomb || 0, // 緊急おこげボムの残り

    // ---- 動画でコンティニュー（Play.js が contOffer を毎コマ書く）----
    contOffer: false, // いまコンティニューの動画を出せるか（アプリの continueAd.ready）
    waiting: false, // 負けたあと、コンティニューするか待っているところ
    waitT: 0,
    adOpen: false, // ボタンが押されて、動画を見ているところ（待ち時間を止める）
    continued: false, // もうコンティニューした（1回のプレイで1回まで）
    deadFrom: null, // やられたときの場面（コンティニューしたらここにもどる）

    // ---- 画面の演出（Play.js が見て描く）----
    slow: 0, // スローの残り秒数
    slowRate: 1,
    shake: 0, // 画面のゆれの強さ
    flash: null, // { color, a } 画面全体が光る
    slam: null, // 大きい文字 { text, sub, color, t, life }
    dark: 0, // 暗転のこさ
    darkTarget: 0,
    buzzQ: [], // 振動のお願い（Play.js が取り出してふるわせる）
    sndQ: [], // 音のお願い（Play.js が取り出して sound.js で鳴らす）
    chainT: 0, // 連鎖爆発の間かく
    fireworkT: 0,
    rainT: 0,
  };
}

// ---------- 演出のお願い（画面には描かず、world に書いておくだけ） ----------
function addFx(w, o) {
  if (w.fx.length < MAX_FX) w.fx.push({ id: w.nextId++, t: 0, ...o });
}
function flash(w, color, a) {
  if (!w.flash || w.flash.a < a) w.flash = { color, a };
}
function shake(w, amp) {
  w.shake = Math.max(w.shake, amp);
}
function slam(w, text, sub, color, life = 1.5) {
  w.slam = { id: w.nextId++, text, sub, color, t: 0, life };
}
function slowmo(w, secs, rate) {
  w.slow = Math.max(w.slow, secs);
  w.slowRate = rate;
}
// 振動のお願い。kind で振動のしかたが変わる（haptics.js）
// 振動（と、同じ名前の効果音）のお願い。ボス撃破・RUSH などは、ふるえるときに音も鳴る
function buzz(w, kind) {
  w.buzzQ.push(kind);
  w.sndQ.push(kind);
}
// 効果音だけのお願い（ザコを倒した・コメを拾った など）
function sound(w, name) {
  w.sndQ.push(name);
}
// 紙ふぶき・火花・吸いこまれる光
function burst(w, kind, x, y, n, power = 1, hue = null) {
  const r = w.vrng;
  for (let i = 0; i < n; i++) {
    const h = hue == null ? r() * 360 : hue + (r() - 0.5) * 30;
    if (kind === 'confetti') {
      const a = -Math.PI * (0.1 + r() * 0.8);
      const sp = (250 + r() * 550) * power;
      addFx(w, { kind, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 520, drag: 1.4, life: 1.6 + r() * 1.2, size: 6 + r() * 6, hue: h, rot: r() * 6, spin: (r() - 0.5) * 18 });
    } else if (kind === 'spark') {
      const a = r() * Math.PI * 2;
      const sp = (150 + r() * 600) * power;
      addFx(w, { kind, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 80, drag: 3, life: 0.35 + r() * 0.5, size: 2 + r() * 2.5, hue: h });
    } else if (kind === 'ember') {
      const a = r() * Math.PI * 2;
      const d = 160 + r() * 160;
      addFx(w, { kind, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, tx: x, ty: y, life: 0.5 + r() * 0.4, size: 3 + r() * 3, hue: h });
    }
  }
}
function popText(w, x, y, text, o = {}) {
  addFx(w, { kind: 'text', x, y, life: 0.8, text, ...o });
}

// ---------- 敵を出す ----------
function makeEnemy(w, type, x, y, extra = {}) {
  const def = ENEMY_TYPES[type] || ENEMY_TYPES.pepper;
  const big = has(w, 'giant');
  const hp = Math.round(def.hp * hpScale(w.stage) * (1 + 0.04 * w.wave) * (big ? 1.8 : 1));
  const e = {
    id: w.nextId++, type, x, y, vx: 0, vy: def.speed * (big ? 0.75 : 1), hp, maxHp: hp, r: def.r * (big ? 1.3 : 1),
    boss: false, t: 0, flash: 0, pattern: 'straight', baseX: x, amp: 0, scale: big ? 1.4 : 1,
    fireT: 1 + w.rng() * 2, shoots: !!def.shoots, spread: !!def.spread, wave: w.wave, ...extra,
  };
  if (def.ai) e.ai = def.ai;
  if (w.speedMul !== 1) { e.vy *= w.speedMul; e.vx *= w.speedMul; }
  // エリート：ステージ25から、ときどき（「精鋭」のくせなら全員。全員なので、1体ずつは少し弱め）
  const allElite = has(w, 'elite');
  if (type !== 'gold' && (allElite || (w.stage >= ELITE.from && w.rng() < ELITE.chance(w.stage)))) {
    e.elite = true;
    e.hp = e.maxHp = Math.round(e.hp * (allElite ? ELITE.modHp : ELITE.hp));
    if (!allElite) e.vy *= ELITE.speed;
  }
  return e;
}
// 大群のザコ：小さくて弱い
function makeSmall(w, x, y, extra) {
  const e = makeEnemy(w, 'pepper', x, y, extra);
  e.hp = e.maxHp = Math.max(1, Math.round(e.hp * 0.4));
  e.r = 12;
  e.scale = 0.7;
  return e;
}

function pickType(w) {
  const ok = Object.keys(ENEMY_TYPES).filter((k) => ENEMY_TYPES[k].minStage <= w.stage);
  const t = ok[Math.floor(w.rng() * ok.length)];
  // 弾を撃つ敵ばかりにならないように、撃つ敵は半分の確率でピーマンに入れかえる
  const d = ENEMY_TYPES[t];
  return (d.shoots || d.ai === 'snipe' || d.ai === 'bounce') && w.rng() < 0.5 ? 'pepper' : t;
}

// ボスが呼ぶ子分：弾を撃たない、かんたんなザコだけ（体力も少し少なめ。倒してコンボにするためのもの）
const MINION_TYPES = ['pepper', 'carrot', 'eggplant'];
function makeMinion(w, x, y, o) {
  const ok = MINION_TYPES.filter((k) => ENEMY_TYPES[k].minStage <= w.stage);
  const m = makeEnemy(w, ok[Math.floor(w.rng() * ok.length)], x, y, o);
  m.hp = m.maxHp = Math.max(1, Math.round(m.hp * 0.6));
  return m;
}

const FORMATIONS = ['row', 'snake', 'v', 'dive', 'rain', 'mix'];
// ステージ11からは、新しい出かたも入る（pincer 両わきからはさみうち / escort カボチャと護衛）
const FORMATIONS_2 = FORMATIONS.concat(['pincer', 'pincer', 'escort']);

function spawnWave(w) {
  w.wave += 1;
  w.waveT = 0;
  const { W, rng } = w;
  const at = w.t;
  const add = (delay, e) => w.queue.push({ at: at + delay, e });
  // ステージ1の最初はやさしい形だけ
  const pool = w.stage === 1 && w.wave <= 2 ? ['row', 'v'] : w.stage >= 11 ? FORMATIONS_2 : FORMATIONS;
  let f = pool[Math.floor(rng() * pool.length)];
  if (has(w, 'swarm') && rng() < 0.6) f = 'swarm';
  const margin = 40;

  if (f === 'row') {
    const n = 5;
    const type = w.stage >= 3 && rng() < 0.3 ? 'eggplant' : 'pepper';
    for (let i = 0; i < n; i++) {
      const x = margin + ((W - margin * 2) * i) / (n - 1);
      add(0, makeEnemy(w, type, x, -30, { pattern: 'sway', amp: 14 }));
    }
  } else if (f === 'snake') {
    const cx = W * (0.3 + rng() * 0.4);
    for (let i = 0; i < 7; i++) add(i * 0.32, makeEnemy(w, 'pepper', cx, -30, { pattern: 'sine', amp: W * 0.28, vy: 90 }));
  } else if (f === 'v') {
    const cx = W / 2;
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * 46;
      add(Math.abs(i - 2) * 0.35, makeEnemy(w, 'pepper', cx + off, -30));
    }
  } else if (f === 'dive') {
    const type = ENEMY_TYPES.carrot.minStage <= w.stage ? 'carrot' : 'pepper';
    for (let i = 0; i < 4; i++) add(i * 0.6, makeEnemy(w, type, margin + rng() * (W - margin * 2), -30, { pattern: 'dive' }));
  } else if (f === 'rain') {
    for (let i = 0; i < 7; i++) add(i * 0.45, makeEnemy(w, pickType(w), margin + rng() * (W - margin * 2), -30));
  } else if (f === 'swarm') {
    // 大群：小さいザコが左右から2列のへびになって、どっと来る
    for (let i = 0; i < 14; i++) {
      const left = i % 2 === 0;
      add(Math.floor(i / 2) * 0.22, makeSmall(w, left ? W * 0.3 : W * 0.7, -30, { pattern: 'sine', amp: W * 0.2 * (left ? 1 : -1), vy: 115 }));
    }
  } else if (f === 'pincer') {
    // はさみうち：画面の両わきから、ななめに入ってくる
    for (let i = 0; i < 6; i++) {
      const left = i % 2 === 0;
      add(Math.floor(i / 2) * 0.5, makeEnemy(w, pickType(w), left ? -20 : W + 20, 40 + i * 22, { vx: (left ? 1 : -1) * 120, vy: 55 }));
    }
  } else if (f === 'escort') {
    // 護衛：まん中に固いカボチャ、まわりをレンコンやピーマンが守る
    add(0, makeEnemy(w, 'kabocha', W / 2, -30));
    for (let i = 0; i < 4; i++) {
      const off = (i < 2 ? -1 : 1) * (60 + (i % 2) * 50);
      add(0.25 + (i % 2) * 0.3, makeEnemy(w, w.stage >= 13 && i % 2 ? 'renkon' : 'pepper', W / 2 + off, -30, { vy: 40 }));
    }
  } else {
    // mix：まん中に固いのを1体、まわりに数体
    const mid = w.stage >= 11 && rng() < 0.5 ? 'kabocha' : w.stage >= 4 ? 'shiitake' : w.stage >= 3 ? 'eggplant' : 'pepper';
    add(0, makeEnemy(w, mid, W / 2, -30, { vy: 40 }));
    for (let i = 0; i < 4; i++) add(0.4 + i * 0.3, makeEnemy(w, pickType(w), margin + rng() * (W - margin * 2), -30));
  }
  maybeGold(w);
}

// 金ピーマン：めったに来ない。来る前に「違和感」（星が一瞬金色）
function maybeGold(w) {
  if (w.goldCount >= w.goldMax || w.omen > 0 || w.wave < GOLD.fromWave || w.wave >= STAGE.waves) return;
  if (w.rng() >= w.goldChance) return;
  w.goldCount += 1;
  w.omen = GOLD.omen;
  flash(w, '#ffd400', 0.12);
  const left = w.rng() < 0.5;
  const y = w.H * (0.16 + w.rng() * 0.12);
  const hp = Math.round(GOLD.hp * hpScale(w.stage));
  w.queue.push({
    at: w.t + GOLD.omen,
    e: makeEnemy(w, 'gold', left ? -30 : w.W + 30, y, {
      gold: true, pattern: 'gold', vx: left ? GOLD.speed : -GOLD.speed, vy: 0, baseY: y, hp, maxHp: hp, r: 18, shoots: false, wave: -1,
    }),
  });
}

// 隕石（「流星群」のステージだけ）：ゆっくり回りながら落ちてくる。群れには数えない
function spawnMeteor(w) {
  const hp = Math.round(METEOR.hp * hpScale(w.stage));
  const x = 40 + w.rng() * (w.W - 80);
  w.enemies.push({
    id: w.nextId++, type: 'meteor', meteor: true, x, y: -40, vx: (w.W / 2 - x) * 0.1, vy: 90 + w.rng() * 40,
    hp, maxHp: hp, r: METEOR.r, boss: false, t: 0, flash: 0, pattern: 'straight', scale: 1.3, shoots: false, wave: -1,
  });
}

function spawnBoss(w) {
  const def = bossOf(w.stage);
  const hp = Math.round(STAGE.bossHp * hpScale(w.stage));
  const b = {
    id: w.nextId++, type: def.type, x: w.W / 2, y: -90, vx: 0, vy: 100, hp, maxHp: hp, r: 52,
    boss: true, def, t: 0, flash: 0, fireT: 1.6, atk: 0, pattern: 'boss', shoots: false,
    traits: w.traits, shT: 0, sumT: 0, guardT: 0,
  };
  w.enemies.push(b);
  w.boss = b;
  if (hasTrait(b, 'guards')) spawnGuards(w, b);
  if (hasTrait(b, 'clone')) {
    for (const side of [-1, 1]) {
      const chp = Math.round(hp * 0.1);
      w.enemies.push({
        id: w.nextId++, type: def.type, x: w.W / 2 + side * 110, y: -60, vx: 0, vy: 90, hp: chp, maxHp: chp, r: 26,
        boss: false, decoy: true, side, owner: b, t: 0, flash: 0, pattern: 'decoy', scale: 1.5, fireT: 2 + w.rng(), wave: -1,
      });
    }
  }
}
// 鍋ぶたガード：ボスのまわりを3枚が回る。こわせるけど、しばらくするとまた出てくる
function spawnGuards(w, b) {
  for (let i = 0; i < 3; i++) {
    const ghp = Math.round(b.maxHp * 0.015);
    w.enemies.push({
      id: w.nextId++, type: 'guard', x: b.x, y: b.y, vx: 0, vy: 0, hp: ghp, maxHp: ghp, r: 17,
      boss: false, guardOf: b, ang: (i / 3) * Math.PI * 2, t: 0, flash: 0, pattern: 'guard', wave: -1,
    });
  }
}

// ---------- 弾を撃つ ----------
function shoot(w, x, y, vx, vy, o) {
  if (w.bullets.length >= MAX_BULLETS) return;
  w.bullets.push({ id: w.nextId++, x, y, vx, vy, r: 5, dmg: 10, kind: 'rice', attr: null, pierce: false, hit: null, ...o });
}

function nearestEnemy(w, x, y) {
  let best = null;
  let bd = Infinity;
  for (const e of w.enemies) {
    if (e.y < -20) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function fireCrew(w, c, x, y) {
  const d = c.power;
  const o = { dmg: d, attr: c.attr, kind: c.id };
  if (c.shot === 'spread') {
    for (const a of [-0.26, 0, 0.26]) shoot(w, x, y, Math.sin(a) * 520, -Math.cos(a) * 520, { ...o, r: 4 });
  } else if (c.shot === 'big') {
    shoot(w, x, y, 0, -560, { ...o, r: 8 });
  } else if (c.shot === 'homing') {
    shoot(w, x, y, 0, -380, { ...o, r: 6, homing: true });
  } else if (c.shot === 'rapid') {
    shoot(w, x, y, (w.rng() - 0.5) * 60, -640, { ...o, r: 3 });
  } else if (c.shot === 'wave') {
    shoot(w, x, y, 0, -300, { ...o, r: 13, pierce: true, hit: new Set() });
  } else if (c.shot === 'shrimp') {
    shoot(w, x, y, 0, -600, { ...o, r: 9, pierce: true, hit: new Set() });
  }
}

function playerFire(w, dt) {
  const p = w.player;
  const s = w.stats;
  p.fireT -= dt;
  if (p.fireT <= 0) {
    p.fireT += s.fireInterval * (w.rushLevel === 2 ? 0.75 : 1);
    const n = s.mainStreams + (p.power > 0 ? 2 : 0) + (w.rushLevel > 0 ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 10;
      shoot(w, p.x + off, p.y - 24, off * 3, -640, { dmg: s.mainDmg });
    }
  }
  s.crew.forEach((c, i) => {
    if (!c) return;
    p.subT[i] -= dt;
    if (p.subT[i] <= 0) {
      p.subT[i] += c.interval;
      fireCrew(w, c, p.x + (i === 0 ? -32 : 32), p.y - 4);
    }
  });
}

// ---------- 味方スキル（data.js の ALLY）----------
const ORB_R = 46; // 回転おにぎりの回る半径
export function orbPositions(w) {
  const n = w.ally.orbit || 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = w.orbA + (i / n) * Math.PI * 2;
    out.push({ x: w.player.x + Math.cos(a) * ORB_R, y: w.player.y - 6 + Math.sin(a) * ORB_R });
  }
  return out;
}
function stepAlly(w, dt) {
  const p = w.player;
  const a = w.ally;
  const fighting = w.phase === 'waves' || w.phase === 'warning' || w.phase === 'boss';
  // 回転おにぎり：敵の弾を消す・ザコにぶつかるとダメージ
  if (a.orbit) {
    w.orbA += 3.4 * dt;
    for (const o of orbPositions(w)) {
      for (const b of w.ebullets) if (!b.gone && (b.x - o.x) ** 2 + (b.y - o.y) ** 2 < (10 + b.r) ** 2) {
        b.gone = true;
        if (w.vrng() < 0.4) burst(w, 'spark', b.x, b.y, 2, 0.4, 50);
      }
      for (const e of w.enemies) {
        if (e.boss || e.dead || e.dying || e.hidden || e.gold) continue;
        if ((e.orbT || 0) > w.t) continue;
        if ((e.x - o.x) ** 2 + (e.y - o.y) ** 2 < (12 + e.r) ** 2) {
          e.orbT = w.t + 0.3;
          damage(w, e, w.stats.mainDmg * 2.5, null, e.x, e.y);
        }
      }
    }
  }
  // おこげバリア：時間がたつと また張れる
  if (a.guard && !w.guardOn) {
    w.guardT += dt;
    if (w.guardT > Math.max(5, 18 - 2.5 * a.guard)) {
      w.guardOn = true;
      popText(w, p.x, p.y - 44, 'バリア復活', { color: '#ffb347', size: 14, life: 0.6 });
    }
  }
  if (!fighting) return;
  // ぬくもり回復
  if (a.regen && p.hp < w.stats.maxHp) {
    w.regenT += dt;
    if (w.regenT > 42 - 5 * a.regen) {
      w.regenT = 0;
      p.hp += 1;
      popText(w, p.x, p.y - 50, 'ぬくもり回復 +1', { color: '#7dffb3', life: 1 });
      flash(w, '#7dffb3', 0.12);
    }
  }
  // ふりかけドローン：自分のななめ後ろについて、追いかけ弾を撃つ
  if (a.drone) {
    const d = w.drone;
    d.x += (p.x + 52 - d.x) * Math.min(1, dt * 6);
    d.y += (p.y + 20 + Math.sin(w.t * 3) * 6 - d.y) * Math.min(1, dt * 6);
    w.droneT -= dt;
    if (w.droneT <= 0) {
      w.droneT = 0.45;
      shoot(w, d.x, d.y - 10, 0, -420, { dmg: w.stats.mainDmg * (0.6 + 0.2 * a.drone), r: 5, homing: true, kind: 'drone' });
    }
  }
  // 炊きあげレーザー：ときどき、まっすぐ上へ1秒
  if (a.laser) {
    if (w.laser > 0) {
      w.laser -= dt;
      const half = (26 + 4 * a.laser) / 2;
      for (const e of w.enemies) {
        if (e.dead || e.dying || e.hidden || e.y > p.y || e.y < -10) continue;
        if (Math.abs(e.x - p.x) > half + e.r) continue;
        if (blocked(w, e)) continue;
        damage(w, e, w.stats.mainDmg * 14 * (1 + 0.2 * a.laser) * dt, null, e.x, e.y);
      }
    } else {
      w.laserT -= dt;
      if (w.laserT <= 0) {
        w.laserT = 10 - a.laser;
        w.laser = 1;
        flash(w, '#fff6c2', 0.15);
        buzz(w, 'beam');
      }
    }
  }
}

// ---------- 敵の弾 ----------
function enemyShot(w, x, y, angle, speed) {
  w.ebullets.push({ id: w.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 6 });
}
// 敵の弾の速さ：ステージ20までは240まで、そこからは少しずつ（最大320）
const ebSpeed = (w) => Math.min(150 + 6 * w.stage, 240 + Math.min(80, 2 * Math.max(0, w.stage - 20))) * (has(w, 'speed') ? 1.2 : 1);

// ビーム：予告（細い線）→ 発射（極太）。warnOnly は予告の線だけ（体当たりの通り道）
function addBeam(w, o) {
  w.beams.push({ id: w.nextId++, t: 0, angVel: 0, warn: BEAM.warn, fire: BEAM.fire, width: BEAM.width, fired: false, ...o });
}
// プレイヤーがビームの中にいるか（ビームの根元から先だけ）
function inBeam(bm, x, y, extra = 0) {
  const dx = x - bm.ox;
  const dy = y - bm.oy;
  const cx = Math.cos(bm.angle);
  const cy = Math.sin(bm.angle);
  if (dx * cx + dy * cy < 0) return false;
  return Math.abs(dx * cy - dy * cx) < bm.width / 2 + extra;
}
const ATTACK_NAME = {
  beam: 'ビーム！', twin: 'トリプルビーム！', sweep: 'なぎはらえー！', spiral: 'うずまけ！',
  split: 'はじけろ！', charge: '突撃ーっ！', minions: '出てこい、子分！',
  wall: '弾の壁！すき間をくぐれ', homing: '追いかけ弾！', checker: '交互ビーム！',
  stream: 'ねらい連射！', bigball: '巨大弾！', accel: '加速弾！', orbit: '衛星弾！', flower: '花びら弾！',
  bounce: '反射弾！', mines: '機雷！', pull: '吸いこみ！', warp: 'ワープ！', boomerang: 'ブーメラン！',
  wave: '波打ち弾！', cross: 'バッテンビーム！',
};
// 敵の弾を1つ足す（o で種類を足す）
function ebullet(w, x, y, angle, speed, o = {}) {
  w.ebullets.push({ id: w.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 6, ...o });
}

function bossAttack(w, b) {
  const p = w.player;
  const list = b.rage ? b.def.attacks.concat(b.def.rage) : b.def.attacks;
  const kind = list[b.atk % list.length];
  b.atk += 1;
  const sp = ebSpeed(w);
  const toP = Math.atan2(p.y - b.y, p.x - b.x);
  const name = (b.def.names && b.def.names[kind]) || ATTACK_NAME[kind];
  if (name) popText(w, b.x, b.y + 70, name, { color: b.rage ? '#ff5252' : '#ffe14d', size: 18, life: 0.9 });
  const widthUp = BEAM.width + Math.min(w.stage, 10) * 1.5;
  if (kind === 'aim3') {
    const n = w.stage >= 6 || b.rage ? 5 : 3;
    for (let i = 0; i < n; i++) enemyShot(w, b.x, b.y + 30, toP + (i - (n - 1) / 2) * 0.22, sp);
  } else if (kind === 'ring') {
    const n = 10 + Math.min(w.stage, 10);
    const rot = w.rng() * Math.PI;
    for (let i = 0; i < n; i++) enemyShot(w, b.x, b.y, rot + (i / n) * Math.PI * 2, sp * 0.8);
  } else if (kind === 'beam') {
    // プレイヤーのいるほうへ、予告つきの極太ビーム（ななめは少しまで）
    const a = Math.max(Math.PI / 2 - 0.5, Math.min(Math.PI / 2 + 0.5, Math.atan2(p.y - (b.y + 40), p.x - b.x)));
    addBeam(w, { ox: b.x, oy: b.y + 40, angle: a, width: widthUp });
    b.hold = BEAM.warn + BEAM.fire;
  } else if (kind === 'twin') {
    // 画面を5本の道に分けて、3本にビーム。光らない2本の道に逃げる
    const lanes = 5;
    const lw = w.W / lanes;
    const safe1 = Math.floor(w.rng() * lanes);
    const safe2 = (safe1 + 2 + Math.floor(w.rng() * 2)) % lanes;
    for (let i = 0; i < lanes; i++) {
      if (i === safe1 || i === safe2) continue;
      addBeam(w, { ox: lw * (i + 0.5), oy: 0, angle: Math.PI / 2, width: lw * 0.8, warn: BEAM.warn + 0.2 });
    }
    b.hold = BEAM.warn + 0.2 + BEAM.fire;
  } else if (kind === 'sweep') {
    // 片がわから まん中まで なぎはらう。反対がわに逃げればよける
    const side = p.x < w.W / 2 ? -1 : 1; // いる側からはじめる
    const a0 = Math.PI / 2 - side * 0.75;
    const a1 = Math.PI / 2 - side * 0.08;
    const fire = 1.3;
    addBeam(w, { ox: b.x, oy: b.y + 40, angle: a0, angVel: (a1 - a0) / fire, width: widthUp * 0.8, fire, sweepTo: a1 });
    b.hold = BEAM.warn + fire;
  } else if (kind === 'spiral') {
    w.emitters.push({ boss: b, t: 0, life: 1.8, rate: 0.1, acc: 0, rot: w.rng() * Math.PI * 2, rotStep: 0.32, arms: w.stage >= 8 || b.rage ? 3 : 2, speed: sp * 0.75 });
    b.hold = 1.8;
  } else if (kind === 'split') {
    // 大きい弾が、少しすると はじけて円形に広がる
    for (const d of [-0.35, 0, 0.35]) {
      const a = toP + d;
      w.ebullets.push({ id: w.nextId++, x: b.x, y: b.y + 30, vx: Math.cos(a) * sp * 0.7, vy: Math.sin(a) * sp * 0.7, r: 10, split: 0.85 });
    }
  } else if (kind === 'charge') {
    // 体当たり：プレイヤーの上にねらいをつけて（予告の線）→ 一気に突っこむ → もどる
    b.charge = { st: 'wind', t: 0, tx: p.x };
    addBeam(w, { ox: p.x, oy: b.y, angle: Math.PI / 2, width: 96, warnOnly: true, warn: 1.4 });
    b.hold = 0;
  } else if (kind === 'bomb') {
    // ねらった場所（プレイヤーがいた場所）まで飛んで、そこで円形に爆発。着弾地点に印が出る
    const targets = [[p.x, p.y]];
    if (b.rage) targets.push([Math.max(30, Math.min(w.W - 30, p.x + (w.rng() < 0.5 ? -110 : 110))), p.y - 30]);
    for (const [tx, ty] of targets) {
      const x0 = b.x;
      const y0 = b.y + 30;
      const v = sp * 0.85;
      const a = Math.atan2(ty - y0, tx - x0);
      const time = Math.hypot(tx - x0, ty - y0) / v;
      w.ebullets.push({ id: w.nextId++, x: x0, y: y0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 11, split: time, bomb: true });
      addFx(w, { kind: 'mark', x: tx, y: ty, life: time });
    }
  } else if (kind === 'tears') {
    // 空（画面の上）から、涙の弾がぱらぱらふってくる
    w.emitters.push({ boss: b, tears: true, t: 0, life: 1.6, rate: b.rage ? 0.07 : 0.11, acc: 0, speed: sp * 0.8 });
    b.hold = 0.8;
  } else if (kind === 'wall') {
    // 弾の壁：横一列の弾が2回おりてくる。1か所だけ すき間があるので、そこをくぐる
    // 2列（0秒・0.75秒）。次の攻撃まで間をあけて、壁どうしが重ならない（すき間がなくならない）ようにする
    w.emitters.push({ boss: b, wall: true, t: 0, life: 1.2, rate: 0.75, acc: 0.75, speed: sp * 0.7 });
    b.hold = 1.8;
  } else if (kind === 'homing') {
    // 追いかけ弾：少しのあいだ、プレイヤーのほうへ曲がってくる（そのあとは まっすぐ）
    const n = b.rage ? 5 : 4;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.7;
      w.ebullets.push({ id: w.nextId++, x: b.x, y: b.y + 30, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp * 0.6, r: 7, homing: 1.3 });
    }
  } else if (kind === 'checker') {
    // 交互ビーム：5本の道のうち、1・3・5本目 → 2・4本目 の順に光る。光り終わった道へ移る
    const lanes = 5;
    const lw = w.W / lanes;
    const first = w.rng() < 0.5 ? 0 : 1;
    const warn1 = BEAM.warn + 0.2;
    const warn2 = warn1 + BEAM.fire + 0.45;
    for (let i = 0; i < lanes; i++) {
      addBeam(w, { ox: lw * (i + 0.5), oy: 0, angle: Math.PI / 2, width: lw * 0.8, warn: i % 2 === first ? warn1 : warn2 });
    }
    b.hold = warn2 + BEAM.fire;
  } else if (kind === 'stream') {
    // ねらい連射：プレイヤーをねらって、細かい弾を速く連射する
    w.emitters.push({ boss: b, stream: true, t: 0, life: 1.1, rate: b.rage ? 0.09 : 0.11, acc: 0, speed: sp * 0.95 });
    b.hold = 1.1;
  } else if (kind === 'bigball') {
    // 巨大弾：大きくておそい弾。まわりに小さい弾も
    const n = b.rage ? 2 : 1;
    for (let i = 0; i < n; i++) ebullet(w, b.x, b.y + 40, toP + (i - (n - 1) / 2) * 0.5, sp * 0.45, { r: 24, big: true });
    for (let i = 0; i < 8; i++) ebullet(w, b.x, b.y, (i / 8) * Math.PI * 2, sp * 0.6);
  } else if (kind === 'accel') {
    // 加速弾：最初はゆっくり、だんだん速くなる（最初の動きで油断させる）
    const n = 12 + Math.min(w.stage, 12) / 2;
    const rot = w.rng() * Math.PI;
    for (let i = 0; i < n; i++) ebullet(w, b.x, b.y, rot + (i / n) * Math.PI * 2, 30, { acc: 230, max: sp * 1.35 });
  } else if (kind === 'orbit') {
    // 衛星弾：ボスのまわりを少し回ってから、外へ飛んでいく
    const n = b.rage ? 10 : 8;
    for (let i = 0; i < n; i++) w.ebullets.push({ id: w.nextId++, x: b.x, y: b.y, vx: 0, vy: 0, r: 7, orbit: { c: b, ang: (i / n) * Math.PI * 2, rad: 20, t: 1.2, sp: sp * 0.75 } });
  } else if (kind === 'flower') {
    // 花びら弾：右回り・左回りに曲がりながら広がる
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ebullet(w, b.x, b.y, a, sp * 0.7, { curve: 1.1, petal: true });
      ebullet(w, b.x, b.y, a + Math.PI / n, sp * 0.7, { curve: -1.1, petal: true });
    }
  } else if (kind === 'bounce') {
    // 反射弾：左右の壁で2回はね返る
    for (const d of [-0.9, -0.45, 0.45, 0.9]) ebullet(w, b.x, b.y + 30, Math.PI / 2 + d, sp * 0.85, { bounce: 2, bouncy: true });
  } else if (kind === 'mines') {
    // 機雷：画面のあちこちに置いて、少しすると円形に爆発。置く場所に印が出る
    const n = b.rage ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const x = 40 + w.rng() * (w.W - 80);
      const y = w.H * (0.35 + w.rng() * 0.3);
      const time = 1.9 + i * 0.25;
      const a = Math.atan2(y - b.y, x - b.x);
      const d = Math.hypot(x - b.x, y - b.y);
      // 機雷は置く場所まで飛んで、そこで止まる（stopAt 秒で止まる）
      ebullet(w, b.x, b.y + 20, a, d / 0.6, { r: 10, mine: true, stopAt: 0.6, split: time, splitN: 8 });
      addFx(w, { kind: 'mark', x, y, life: time });
    }
  } else if (kind === 'pull') {
    // 吸いこみ：少しのあいだ、ボスのほうへ引っぱられる。そのあとねらい撃ち
    b.pull = 1.6;
    b.hold = 1.6;
    addFx(w, { kind: 'ring', x: b.x, y: b.y, life: 1.6, maxR: 200, color: '#ffe14d', shrink: true });
  } else if (kind === 'warp') {
    // ワープ：消えて、別の場所に出て円形の弾
    addFx(w, { kind: 'ring', x: b.x, y: b.y, life: 0.4, maxR: 90, color: '#c77dff' });
    b.x = 80 + w.rng() * (w.W - 160);
    syncSway(w, b);
    flash(w, '#c77dff', 0.15);
    addFx(w, { kind: 'ring', x: b.x, y: b.y, life: 0.4, maxR: 90, color: '#c77dff' });
    const n = 12 + Math.min(w.stage, 12) / 2;
    for (let i = 0; i < n; i++) ebullet(w, b.x, b.y, (i / n) * Math.PI * 2 + 0.1, sp * 0.75);
    b.hold = 0.5;
  } else if (kind === 'boomerang') {
    // ブーメラン：プレイヤーのほうへ飛んで、止まって、もどってくる
    for (const d of [-0.5, 0, 0.5]) {
      const a = toP + d;
      const v = sp * 1.3;
      ebullet(w, b.x, b.y + 30, a, v, { ax: -Math.cos(a) * v * 0.9, ay: -Math.sin(a) * v * 0.9, boom: true, r: 8 });
    }
  } else if (kind === 'wave') {
    // 波打ち弾：横一列が、そろって左右にゆれながら落ちてくる（すき間の広さは変わらないので、すき間についていけばよけられる）
    const ph = w.rng() * 6;
    for (let i = 0; i < 6; i++) {
      const x = ((i + 0.5) / 6) * w.W;
      ebullet(w, x, b.y + 10, Math.PI / 2, sp * 0.6, { wob: 120, wobT: ph });
    }
  } else if (kind === 'cross') {
    // バッテンビーム：画面の左上と右上から、ななめのビームが交差する。左右のまん中か、下のまん中に逃げる
    const a = Math.atan2(w.H, w.W);
    addBeam(w, { ox: 0, oy: 60, angle: a, width: 40, warn: BEAM.warn + 0.25 });
    addBeam(w, { ox: w.W, oy: 60, angle: Math.PI - a, width: 40, warn: BEAM.warn + 0.25 });
    b.hold = BEAM.warn + 0.25 + BEAM.fire;
  } else if (kind === 'minions') {
    for (let i = 0; i < 3; i++) {
      // 子分はプレイヤーのほうへ来るので、ふつうのザコより少しゆっくり（体当たりをよけられるように）
      const m = makeMinion(w, b.x + (i - 1) * 50, b.y + 40, { vy: 110 });
      const ang = Math.atan2(p.y - m.y, p.x - m.x);
      m.vx = Math.cos(ang) * 45 * w.speedMul;
      w.enemies.push(m);
    }
  } else {
    const n = w.stage <= 2 ? 4 : 6;
    for (let i = 0; i < n; i++) enemyShot(w, b.x + (w.rng() - 0.5) * 90, b.y + 30, Math.PI / 2 + (w.rng() - 0.5) * 0.7, sp * (0.8 + w.rng() * 0.4));
  }
}

// ---------- ボスの特性（ステージ21から）----------
function stepTraits(w, e, dt) {
  const tr = e.traits || [];
  if (!tr.length) return;
  // 再生：1.5秒以上攻撃されていないと、1秒に体力の0.5%回復（攻撃しつづければ回復しない）
  if (tr.includes('regen') && e.hp < e.maxHp && w.t - (e.hitAt || 0) > 1.5) {
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.005 * dt);
    if (w.vrng() < dt * 1.2) addFx(w, { kind: 'num', x: e.x + (w.vrng() - 0.5) * 60, y: e.y - 30, vy: -40, life: 0.6, text: '+再生', color: '#5dff7a' });
  }
  // バリア：8秒ごとに2秒間（そのあいだ弾が効かない）
  if (tr.includes('shield')) {
    e.shT += dt;
    const on = e.shT % 8 > 6;
    if (on && !e.shield) popText(w, e.x, e.y + 70, 'バリア！', { color: '#9fd3ff', size: 16, life: 0.7 });
    e.shield = on;
  }
  // 召喚：6.5秒ごとに子分2体
  if (tr.includes('summon')) {
    e.sumT += dt;
    if (e.sumT > 6.5) {
      e.sumT = 0;
      for (const side of [-1, 1]) w.enemies.push(makeMinion(w, e.x + side * 60, e.y + 30, { vy: 120, wave: -1 }));
      popText(w, e.x, e.y + 70, '召喚！', { color: '#ffe14d', size: 16, life: 0.7 });
    }
  }
  // 鍋ぶたガード：全部こわされたら、12秒後にまた出てくる
  if (tr.includes('guards') && !w.enemies.some((g) => g.guardOf === e && !g.dead)) {
    e.guardT += dt;
    if (e.guardT > 12) { e.guardT = 0; spawnGuards(w, e); }
  }
}

// ---------- とくちょうを持つ野菜星人（ステージ15から）----------
function stepAi(w, e, dt) {
  const p = w.player;
  if (e.ai === 'heal') {
    // キュウリ：2.2秒ごとに、まわりの仲間の体力を回復
    e.aiT = (e.aiT || 0) + dt;
    if (e.aiT > 2.2 && e.y > 0) {
      e.aiT = 0;
      let healed = false;
      for (const o of w.enemies) {
        if (o === e || o.boss || o.dead || o.hp >= o.maxHp) continue;
        if (Math.hypot(o.x - e.x, o.y - e.y) < 130) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.25); healed = true; }
      }
      if (healed) addFx(w, { kind: 'ring', x: e.x, y: e.y, life: 0.5, maxR: 130, color: '#5dff7a' });
    }
  } else if (e.ai === 'snipe') {
    // トウガラシ：画面の上で止まって、予告の線 → 速い弾。3回撃ったら下へ去る
    if (e.shots == null) { e.shots = 0; e.aiT = 0; }
    if (e.shots < 3 && e.y > w.H * 0.18) {
      e.vy = 0;
      e.aiT += dt;
      if (e.aiT > 0.6 && e.aim == null) {
        e.aim = Math.atan2(p.y - e.y, p.x - e.x);
        addBeam(w, { ox: e.x, oy: e.y, angle: e.aim, width: 4, warnOnly: true, warn: 0.75, thin: true });
      }
      if (e.aiT > 1.35) {
        enemyShot(w, e.x, e.y + 8, e.aim, ebSpeed(w) * 2.2);
        e.aim = null;
        e.aiT = 0;
        e.shots += 1;
        if (e.shots >= 3) e.vy = 90;
      }
    }
  } else if (e.ai === 'ghost') {
    // モヤシ：1.4秒ごとに消えたり出たり。消えているあいだは弾が当たらない
    e.hidden = Math.floor(e.t / 1.4) % 2 === 1;
  } else if (e.ai === 'bounce') {
    // グリーンピース：壁ではね返る弾をななめに2発
    e.aiT = (e.aiT == null ? 1 + w.rng() : e.aiT) - dt;
    if (e.aiT <= 0 && e.y > 20 && e.y < w.H * 0.55) {
      e.aiT = 2.8;
      for (const d of [-0.7, 0.7]) ebullet(w, e.x, e.y + 10, Math.PI / 2 + d, ebSpeed(w) * 0.8, { bounce: 2, bouncy: true });
    }
  }
}

// ---------- 敵にダメージを与える（自分の弾・レーザー・回転おにぎり・反撃 すべてここを通る）----------
// 弾が当たらない（はじかれる）なら true
function blocked(w, e) {
  if (e.boss && !e.ready && w.stage >= 3) return true; // 登場中のバリア
  if (e.boss && e.shield) return true; // 特性「バリア」
  return false;
}
function damage(w, e, dmg0, attr, x, y) {
  const { stats } = w;
  let dmg = dmg0 * (e.boss ? stats.bossMul : stats.mobMul);
  const weak = e.boss && attr && attr === e.def.weak;
  if (weak) dmg *= 2;
  else if (e.boss && hasTrait(e, 'armor')) dmg *= 0.5; // 装甲
  // 会心の一粒
  if (w.ally.crit && w.rng() < 0.06 + 0.03 * w.ally.crit) {
    dmg *= 3;
    if (w.vrng() < 0.3) addFx(w, { kind: 'num', x, y, vy: -70, life: 0.5, text: '会心!', color: '#ff9f1c' });
  }
  e.hp -= dmg;
  e.flash = 0.08;
  e.hitAt = w.t;
  if (e.boss) {
    w.comboT = Math.min(w.comboT, COMBO.window * 0.5); // ボスに当て続けているあいだは、コンボが切れにくい
    if (weak && w.vrng() < 0.08) addFx(w, { kind: 'num', x, y, vy: -60, life: 0.5, text: '弱点!', color: '#ffe14d' });
    if (!e.rage && e.hp > 0 && e.hp < e.maxHp * 0.5) enterRage(w, e);
    if (!w.bossLow && e.hp < e.maxHp * 0.25) {
      w.bossLow = true;
      popText(w, e.x, e.y + 60, 'あと少し！', { color: '#ff4d6d', size: 24, life: 1.2 });
    }
    if (e.hp <= 0) {
      if (hasTrait(e, 'phase2') && !e.phase2) {
        // 第二形態：1回だけ、体力40%で復活
        e.phase2 = true;
        e.hp = e.maxHp * 0.4;
        w.bossLow = false;
        slam(w, '第二形態！', `${e.def.name}「まだだ…まだ終わらんぞ！」`, '#ff4d6d', 1.6);
        flash(w, '#ffffff', 0.6);
        shake(w, 14);
        slowmo(w, 0.4, 0.25);
        burst(w, 'spark', e.x, e.y, 24, 1.1, 0);
        buzz(w, 'rage');
        if (!e.rage) e.rage = true;
      } else startFinish(w, e);
    }
  } else if (e.hp <= 0) killEnemy(w, e);
}

// 敵の弾の動き（いろいろな種類）
function moveEBullet(w, b, dt) {
  const p = w.player;
  b.age = (b.age || 0) + dt;
  if (b.orbit) {
    // 衛星弾：ボスのまわりを回って、時間が来たら外へ
    const o = b.orbit;
    o.t -= dt;
    o.ang += 3.2 * dt;
    o.rad = Math.min(70, o.rad + 90 * dt);
    if (o.t > 0 && !o.c.dying && !o.c.dead) {
      b.x = o.c.x + Math.cos(o.ang) * o.rad;
      b.y = o.c.y + Math.sin(o.ang) * o.rad;
      return;
    }
    b.vx = Math.cos(o.ang) * o.sp;
    b.vy = Math.sin(o.ang) * o.sp;
    b.orbit = null;
  }
  if (b.acc) {
    // 加速弾
    const sp = Math.hypot(b.vx, b.vy);
    const ns = Math.min(b.max, sp + b.acc * dt);
    b.vx *= ns / sp;
    b.vy *= ns / sp;
  }
  if (b.curve) {
    // 花びら弾：少しずつ曲がる
    const a = Math.atan2(b.vy, b.vx) + b.curve * dt;
    const sp = Math.hypot(b.vx, b.vy);
    b.vx = Math.cos(a) * sp;
    b.vy = Math.sin(a) * sp;
  }
  if (b.ax != null) {
    // ブーメラン：逆向きの力で止まって、もどってくる
    b.vx += b.ax * dt;
    b.vy += b.ay * dt;
  }
  if (b.stopAt != null && b.age > b.stopAt) { b.vx = 0; b.vy = 0; }
  // 湯気フィールド（味方スキル）：近くの弾はゆっくり
  let slow = 1;
  if (w.ally.steam && Math.hypot(b.x - p.x, b.y - p.y) < 70 + 12 * w.ally.steam) slow = 0.55;
  b.x += b.vx * dt * slow;
  b.y += b.vy * dt * slow;
  if (b.wob) b.x += Math.cos((b.age + b.wobT) * 3) * b.wob * dt * slow;
  // はね返る弾（反射弾・くせ「跳弾」）
  if (b.bounce == null && has(w, 'ricochet') && !b.mine && !b.orbit) b.bounce = 1;
  if (b.bounce > 0 && (b.x < 6 || b.x > w.W - 6)) {
    b.x = b.x < 6 ? 6 : w.W - 6;
    b.vx = -b.vx;
    b.bounce -= 1;
  }
}

// 体当たり攻撃の動き
function stepCharge(w, e, dt) {
  const c = e.charge;
  c.t += dt;
  if (c.st === 'wind') {
    e.x += (c.tx - e.x) * Math.min(1, dt * 5);
    if (c.t > 0.75) {
      c.st = 'dash';
      c.t = 0;
      shake(w, 8);
      buzz(w, 'beam');
    }
  } else if (c.st === 'dash') {
    e.y += 820 * dt;
    if (e.y > w.H * 0.72) {
      c.st = 'back';
      c.t = 0;
      shake(w, 12);
      burst(w, 'spark', e.x, e.y + 40, 16, 1, 30);
      addFx(w, { kind: 'ring', x: e.x, y: e.y + 40, life: 0.5, maxR: 120, color: '#ffb347' });
      if (w.stage >= 3 || e.rage) for (let i = 0; i < 8; i++) enemyShot(w, e.x, e.y, Math.PI + (i / 7) * Math.PI, ebSpeed(w) * 0.7);
    }
  } else {
    e.y -= 380 * dt;
    if (e.y <= 150) {
      e.y = 150;
      e.charge = null;
      syncSway(w, e);
    }
  }
}
// 左右のゆれを、いまの場所から続ける（ワープしないように）
function syncSway(w, e) {
  const k = Math.max(-1, Math.min(1, (e.x - w.W / 2) / (w.W / 2 - 70)));
  e.mt = Math.asin(k) / 0.7;
}

// 怒りモード：体力が半分を切ったら
function enterRage(w, e) {
  e.rage = true;
  e.fireT = Math.min(e.fireT, 0.9);
  slam(w, '怒りモード！', `${e.def.name}「${e.def.rageLine}」`, '#ff3b3b', 1.6);
  flash(w, '#ff2040', 0.5);
  shake(w, 12);
  slowmo(w, 0.3, 0.3);
  burst(w, 'spark', e.x, e.y, 20, 1, 0);
  buzz(w, 'rage');
}

// ---------- やられたとき ----------
const POPS = ['シャキッ', 'ポリッ', 'ﾎﾟﾑ', 'ザクッ', 'もぐ'];

const rushMul = (w) => (w.rushLevel === 2 ? RUSH.superScoreMul : w.rushLevel === 1 ? RUSH.scoreMul : 1);

function addScore(w, pts) {
  w.score += pts;
  if (w.rushLevel > 0) w.rushScore += pts;
  // ハイスコアをこえた瞬間
  if (!w.bestShown && w.best > 0 && w.score > w.best) {
    w.bestShown = true;
    popText(w, w.W / 2, 110, 'ハイスコア更新中！', { life: 1.4, color: '#ffd400', size: 20 });
    flash(w, '#ffd400', 0.18);
  }
}

function startRush(w) {
  w.rushLevel = 1;
  w.rush = w.rushTime;
  w.rushCount += 1;
  w.rushScore = 0;
  slam(w, '炊きあがりRUSH!!', `${w.rushTime}秒間 点数とコメ${RUSH.scoreMul}倍！ 倒すと延長`, '#ff4fd8', 1.6);
  flash(w, 'rainbow', 0.7);
  shake(w, 10);
  slowmo(w, 0.35, 0.25);
  burst(w, 'confetti', w.W / 2, w.H * 0.45, 40, 1.1);
  buzz(w, 'rush');
}

function startSuper(w) {
  w.rushLevel = 2;
  w.rush = Math.max(w.rush, w.rushTime);
  slam(w, 'SUPER RUSH!!!', `点数${RUSH.superScoreMul}倍・連射アップ`, 'rainbow', 1.6);
  flash(w, 'rainbow', 0.9);
  shake(w, 14);
  slowmo(w, 0.4, 0.2);
  burst(w, 'confetti', w.W / 2, w.H * 0.45, 50, 1.3);
  buzz(w, 'super');
}

function endRush(w) {
  popText(w, w.W / 2, w.H * 0.3, `RUSH終了  +${w.rushScore}点`, { life: 1.6, color: '#ff9cf0', size: 22 });
  w.rushLevel = 0;
  w.rush = 0;
  w.rushBase = w.combo;
}

function breakCombo(w, why) {
  if (w.combo >= 5) popText(w, w.player.x, w.player.y - 70, why === 'hit' ? `${w.combo}コンボが…` : `${w.combo}コンボ！`, { color: '#9fd3ff', life: 1 });
  w.combo = 0;
  w.rushBase = 0;
}

// ザコ（と金ピーマン）を倒したとき：コンボ → 点数 → RUSH
function addCombo(w, e) {
  w.combo += 1;
  w.comboT = 0;
  w.comboBump = 1;
  w.maxCombo = Math.max(w.maxCombo, w.combo);
  if (w.rushLevel > 0) w.rush = Math.min(w.rushMax, w.rush + RUSH.extend);
  const tier = tierOf(w.combo);
  if (COMBO.milestones.includes(w.combo)) {
    popText(w, w.W / 2, w.H * 0.4, `${w.combo} COMBO!`, { color: tier.color, size: 30, life: 1 });
    flash(w, tier.color, 0.15);
    shake(w, 4);
    buzz(w, 'combo');
  }
  if (w.rushLevel === 0 && w.combo - w.rushBase >= w.rushAt) startRush(w);
  else if (w.rushLevel === 1 && w.combo >= RUSH.superAt) startSuper(w);
  const pts = Math.round((e.gold ? GOLD.score : 10) * w.stage * comboMul(w.combo) * rushMul(w) * w.scoreMul);
  addScore(w, pts);
  if (w.combo >= 3 || w.rushLevel > 0) addFx(w, { kind: 'num', x: e.x, y: e.y - 14, vy: -50, life: 0.6, text: `+${pts}`, color: tier.color });
}

function killEnemy(w, e) {
  e.dead = true;
  w.kills += 1;
  sound(w, 'pop');
  const v = coinValue(w.stage) * (w.rushLevel > 0 ? RUSH.coinMul : 1) * w.coinMul * (e.elite ? ELITE.coins : 1);
  addCombo(w, e);
  // ミニトマト：倒すと弾をばらまく ／ エダマメ：小さい豆に分かれる
  if (e.ai === 'bomb') {
    for (let i = 0; i < 6; i++) enemyShot(w, e.x, e.y, (i / 6) * Math.PI * 2 + 0.3, ebSpeed(w) * 0.55);
    addFx(w, { kind: 'ring', x: e.x, y: e.y, life: 0.35, maxR: 50, color: '#ff3b30' });
  } else if (e.ai === 'split') {
    for (const side of [-1, 1]) {
      const m = makeEnemy(w, 'edamame', e.x + side * 12, e.y, { vx: side * 70, vy: 120, wave: -1 });
      m.ai = null;
      m.hp = m.maxHp = Math.max(1, Math.round(m.hp * 0.3));
      m.r = 10;
      m.scale = 0.6;
      w.enemies.push(m);
    }
  }
  if (e.gold) {
    w.goldKilled = true;
    for (let i = 0; i < GOLD.coins; i++) dropCoin(w, e.x + (w.rng() - 0.5) * 60, e.y + (w.rng() - 0.5) * 30, v * 2, true);
    slam(w, '金ピーマン撃破！', 'コメざくざく！', '#ffd400', 1.4);
    flash(w, '#ffd400', 0.6);
    shake(w, 10);
    slowmo(w, 0.35, 0.2);
    burst(w, 'confetti', e.x, e.y, 30, 0.9, 50);
    burst(w, 'spark', e.x, e.y, 20, 1, 50);
    buzz(w, 'gold');
    return;
  }
  // 隕石・カボチャは、こわすとコメがはじけ飛ぶ
  const many = e.meteor ? METEOR.coins : (ENEMY_TYPES[e.type] && ENEMY_TYPES[e.type].coins) || 0;
  if (many) {
    for (let i = 0; i < many; i++) dropCoin(w, e.x + (w.rng() - 0.5) * 30, e.y, v, true);
    addFx(w, { kind: 'ring', x: e.x, y: e.y, life: 0.4, maxR: 70, color: e.meteor ? '#ff9f1c' : '#ffb347' });
    shake(w, 4);
    buzz(w, 'tick');
  } else dropCoin(w, e.x, e.y, v);
  addFx(w, { kind: 'boom', x: e.x, y: e.y, life: 0.4, color: w.rushLevel > 0 ? '#ff7ef0' : null, big: e.scale > 1.2 });
  burst(w, 'spark', e.x, e.y, w.rushLevel > 0 ? 7 : 4, 0.6, w.rushLevel > 0 ? null : 35);
  if (w.rng() < 0.25) popText(w, e.x, e.y - 10, POPS[Math.floor(w.rng() * POPS.length)], { life: 0.7 });
  const r = w.rng() / (1 + 0.3 * (w.ally.lucky || 0)); // 幸運のおむすび：アイテムが出やすい
  if (r < 0.035) w.items.push({ id: w.nextId++, kind: 'furikake', x: e.x, y: e.y, vy: 90 });
  else if (r < 0.055 && w.player.hp < w.stats.maxHp) w.items.push({ id: w.nextId++, kind: 'tea', x: e.x, y: e.y, vy: 90 });
}

// ボスの体力が0になった：ヒットストップ → 連鎖爆発（タメ）→ 静寂 → 大爆発（kokoro の告知の流れ）
function startFinish(w, b) {
  b.dying = true;
  b.charge = null;
  w.phase = 'finish';
  w.phaseT = 0;
  w.chainT = 0;
  w.darkTarget = 0.6; // 暗転
  slowmo(w, FINISH_TIME + 0.2, 0);
  flash(w, '#ffffff', 0.8);
  shake(w, 10);
  // 敵の弾は全部「点」に変わる。ビームもうずまきも消える
  for (const eb of w.ebullets) {
    addScore(w, 5 * w.stage);
    burst(w, 'spark', eb.x, eb.y, 2, 0.4, 330);
  }
  if (w.ebullets.length) popText(w, w.W / 2, w.H * 0.55, `弾消し +${5 * w.stage * w.ebullets.length}点`, { color: '#ffb3c7', life: 1.4, size: 18 });
  w.ebullets = [];
  w.beams = [];
  w.emitters = [];
  popText(w, b.x, b.y + 80, 'ぐ、ぐぉぉ…！', { color: '#fff', size: 18, life: 1.4 });
  buzz(w, 'finish');
}

// タメの間（毎コマ）：ボスのまわりで小さい爆発が連鎖して、だんだん激しく → 最後に静寂
function stepFinish(w, b, rdt) {
  const t = w.phaseT;
  w.slowRate = t < HITSTOP ? 0 : 0.12; // 最初は完全に止まる（ヒットストップ）
  if (t < HITSTOP) return;
  if (t < CHAIN_END) {
    const k = (t - HITSTOP) / (CHAIN_END - HITSTOP); // 0 → 1
    b.flash = Math.floor(t * (12 + 30 * k)) % 2 === 0 ? 0.05 : 0;
    w.chainT -= rdt;
    if (w.chainT <= 0) {
      w.chainT = 0.2 - 0.12 * k; // だんだん間かくが短く
      const x = b.x + (w.vrng() - 0.5) * 110;
      const y = b.y + (w.vrng() - 0.5) * 90;
      addFx(w, { kind: 'boom', x, y, life: 0.45, color: w.vrng() < 0.5 ? '#ffffff' : '#ffb347' });
      burst(w, 'spark', x, y, 3, 0.7, 30 + w.vrng() * 30);
      shake(w, 4 + 10 * k);
      if (w.vrng() < 0.35) flash(w, '#ffffff', 0.12 + 0.2 * k);
      buzz(w, 'tick');
    }
    if (w.vrng() < 0.4) burst(w, 'ember', b.x, b.y, 1, 1, 45); // 光が吸いこまれる（毎コマ出すと重いので少なめ）
    w.darkTarget = 0.6 + 0.2 * k;
  } else {
    // 静寂：真っ暗で、ボスだけ白く光る。ゆれも粒も止まる
    w.darkTarget = 0.93;
    w.shake = 0;
    b.flash = 0;
    b.glow = (t - CHAIN_END) / (FINISH_TIME - CHAIN_END);
    if (t > FINISH_TIME) explodeBoss(w, b);
  }
}

function explodeBoss(w, b) {
  b.dead = true;
  w.kills += 1;
  w.slow = 0;
  const v = coinValue(w.stage) * (w.rushLevel > 0 ? RUSH.coinMul : 1);
  addScore(w, 300 * w.stage);
  // コメ噴水：10粒（1粒を重くして、合計は前の16粒とほぼ同じ。粒が多いとスマホで重い）
  for (let i = 0; i < 10; i++) dropCoin(w, b.x + (w.rng() - 0.5) * 100, b.y + (w.rng() - 0.5) * 60, Math.round(v * 3.2), true);
  addFx(w, { kind: 'boom', x: b.x, y: b.y, life: 1.4, big: true });
  addFx(w, { kind: 'boom', x: b.x, y: b.y, life: 0.9, big: true, color: '#ffffff' });
  // 衝撃波が3重に広がる
  for (let i = 0; i < 3; i++) addFx(w, { kind: 'ring', x: b.x, y: b.y, t: -i * 0.15, life: 0.9, maxR: 260 + i * 60, color: ['#ffffff', '#ffe14d', '#ff7ef0'][i] });
  // 粒は少なめ・大きめ（数が多いとスマホで重い）
  burst(w, 'confetti', b.x, b.y, 32, 1.3);
  burst(w, 'spark', b.x, b.y, 20, 1.6);
  slam(w, 'ごちそうさま！！', `${b.def.name} 撃破！`, '#ffe14d', 2.6);
  flash(w, 'rainbow', 1);
  shake(w, 24);
  buzz(w, 'boss');
  w.darkTarget = 0;
  w.boss = null;
  // 残っているザコもまとめて爆発
  for (const e of w.enemies) if (!e.dead && !e.boss) {
    e.dead = true;
    addFx(w, { kind: 'boom', x: e.x, y: e.y, life: 0.5 });
    dropCoin(w, e.x, e.y, v);
  }
  startClear(w);
}

// 大爆発のあと：花火があがって、空からコメがふってくる
function stepAfter(w, rdt) {
  w.fireworkT -= rdt;
  if (w.fireworkT <= 0 && w.phaseT < AFTER_TIME - 0.3) {
    w.fireworkT = 0.42;
    const x = w.W * (0.15 + w.vrng() * 0.7);
    const y = w.H * (0.12 + w.vrng() * 0.3);
    const hue = w.vrng() * 360;
    burst(w, 'spark', x, y, 12, 1.1, hue);
    addFx(w, { kind: 'ring', x, y, life: 0.5, maxR: 90, color: `hsl(${Math.floor(hue)}, 95%, 65%)` });
    if (w.phaseT < 1) buzz(w, 'tick');
  }
  w.rainT -= rdt;
  if (w.rainT <= 0 && w.phaseT < 1.2) {
    w.rainT = 0.12;
    w.coins.push({ id: w.nextId++, x: 20 + w.vrng() * (w.W - 40), y: -10, vx: 0, vy: 220, value: coinValue(w.stage) });
  }
}

// クリアの集計（ボーナスはここで全部足す。画面では1行ずつ出てくる）
function startClear(w) {
  w.phase = 'clear';
  w.phaseT = 0;
  w.clearScore0 = w.score;
  w.rushLevel = 0;
  w.rush = 0;
  const noDamage = w.hurtCount === 0;
  w.bonus = STAGE.clearBonus(w.stage);
  w.ndBonus = noDamage ? Math.round(w.bonus * NO_DAMAGE_RATE) : 0;
  w.coinsGot += w.bonus + w.ndBonus;
  const clearPts = 100 * w.stage;
  const comboPts = w.maxCombo * 5 * w.stage;
  const ndPts = noDamage ? 200 * w.stage : 0;
  w.score += clearPts + comboPts + ndPts;
  w.tally = [
    { label: 'ステージクリア', value: `+${clearPts}点` },
    { label: `最大 ${w.maxCombo} コンボ`, value: `+${comboPts}点`, color: tierOf(w.maxCombo).color },
    noDamage && { label: 'ノーダメージ！', value: `+${ndPts}点 / +${w.ndBonus}コメ`, color: '#7dffb3' },
    w.rushCount > 0 && { label: '炊きあがりRUSH', value: `${w.rushCount}回`, color: '#ff7ef0' },
    w.goldKilled && { label: '金ピーマン撃破', value: 'ざくざく！', color: '#ffd400' },
    { label: 'クリアボーナス', value: `+${w.bonus}コメ` },
  ].filter(Boolean);
}

function dropCoin(w, x, y, value, burstOut = false) {
  const vx = (w.rng() - 0.5) * (burstOut ? 360 : 60);
  const vy = burstOut ? -150 - w.rng() * 250 : 40 + w.rng() * 40;
  w.coins.push({ id: w.nextId++, x, y, vx, vy, value });
}

function hurtPlayer(w) {
  const p = w.player;
  if (p.inv > 0 || w.phase === 'dead' || w.phase === 'clear' || w.phase === 'finish') return;
  // おこげバリア（味方スキル）：1回だけ防ぐ
  if (w.guardOn) {
    w.guardOn = false;
    w.guardT = 0;
    p.inv = 0.8;
    popText(w, p.x, p.y - 44, 'バリア！', { color: '#ffb347', size: 18 });
    addFx(w, { kind: 'ring', x: p.x, y: p.y, life: 0.4, maxR: 70, color: '#ffb347' });
    shake(w, 4);
    buzz(w, 'tick');
    return;
  }
  // 緊急おこげボム（味方スキル）：やられる攻撃を受けたら、1回だけ自動で画面の弾を全部消す
  if (p.hp <= 1 && w.bombs > 0) {
    w.bombs -= 1;
    p.inv = 2;
    w.hurtCount += 1;
    w.ebullets = [];
    w.beams = w.beams.filter((bm) => bm.warnOnly);
    w.emitters = [];
    for (const e of w.enemies) if (!e.dead && !e.dying && e.y > -10) damage(w, e, w.stats.mainDmg * (e.boss ? 15 : 40), null, e.x, e.y);
    slam(w, '緊急おこげボム！', 'あぶなかった…！', '#ffb347', 1.4);
    flash(w, '#ffffff', 0.8);
    addFx(w, { kind: 'ring', x: p.x, y: p.y, life: 0.7, maxR: Math.max(w.W, w.H), color: '#ffb347' });
    shake(w, 14);
    buzz(w, 'super');
    return;
  }
  p.hp -= 1;
  p.inv = 1.4 + 0.3 * (w.ally.inv || 0);
  w.hurtCount += 1;
  // 反撃のいなほ（味方スキル）：まわりに弾をばらまく
  if (w.ally.revenge) {
    const n = 10 + 2 * w.ally.revenge;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      shoot(w, p.x, p.y, Math.cos(a) * 520, Math.sin(a) * 520, { dmg: w.stats.mainDmg * (1.5 + 0.3 * w.ally.revenge), r: 6, kind: 'revenge' });
    }
  }
  popText(w, p.x, p.y - 40, 'あちっ！');
  flash(w, '#ff2040', 0.45);
  shake(w, 9);
  buzz(w, 'hit');
  breakCombo(w, 'hit');
  if (p.hp <= 0) {
    w.deadFrom = { phase: w.phase, phaseT: w.phaseT };
    w.phase = 'dead';
    w.phaseT = 0;
    if (w.rushLevel > 0) { w.rushLevel = 0; w.rush = 0; }
    addFx(w, { kind: 'boom', x: p.x, y: p.y, life: 1.2, big: true });
    burst(w, 'spark', p.x, p.y, 24, 1, 20);
    slowmo(w, 1.2, 0.3);
    w.darkTarget = 0.4;
    shake(w, 14);
    buzz(w, 'death');
  } else if (p.hp === 1) {
    popText(w, w.W / 2, w.H * 0.5, 'のこりHP 1！', { color: '#ff4d6d', size: 22, life: 1 });
  }
}

const hitTest = (a, b, extra = 0) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.r + b.r + extra) ** 2;

// ---------- 1コマ進める（dt は秒） ----------
// 演出（粒・光・ゆれ）は本当の時間で、ゲームはスローを反映した時間で動かす
function stepFx(w, rdt) {
  w.rt += rdt;
  for (const f of w.fx) {
    f.t += rdt;
    if (f.kind === 'ember') {
      const k = Math.min(1, rdt * (3 + 12 * (f.t / f.life)));
      f.x += (f.tx - f.x) * k;
      f.y += (f.ty - f.y) * k;
    } else if (f.vx != null || f.vy != null) {
      if (f.drag) {
        const d = Math.exp(-f.drag * rdt);
        f.vx *= d;
        f.vy *= d;
      }
      f.vy = (f.vy || 0) + (f.g || 0) * rdt;
      f.x += (f.vx || 0) * rdt;
      f.y += f.vy * rdt;
      if (f.spin) f.rot += f.spin * rdt;
    }
  }
  if (w.flash) {
    w.flash.a -= rdt * 2.4;
    if (w.flash.a <= 0) w.flash = null;
  }
  w.shake = w.shake < 0.3 ? 0 : w.shake * Math.exp(-7 * rdt);
  if (w.slam) {
    w.slam.t += rdt;
    if (w.slam.t > w.slam.life) w.slam = null;
  }
  w.comboBump = Math.max(0, w.comboBump - rdt * 5);
  w.omen = Math.max(0, w.omen - rdt);
  w.dark += (w.darkTarget - w.dark) * Math.min(1, rdt * 6);
}

export function step(w, rdt) {
  if (w.done) return;
  stepFx(w, rdt);
  let dt = rdt;
  if (w.slow > 0) {
    w.slow -= rdt;
    dt *= w.slowRate;
  }
  w.t += dt;
  w.phaseT += rdt; // 場面の切りかえは本当の秒数で
  const { W, H, player: p, stats } = w;

  // コンボの時間切れ・RUSHの残り時間
  if (w.phase === 'waves' || w.phase === 'boss' || w.phase === 'warning') {
    w.comboT += dt;
    if (w.combo > 0 && w.comboT > COMBO.window) breakCombo(w, 'time');
    if (w.rushLevel > 0) {
      w.rush -= dt;
      if (w.rush <= 0) endRush(w);
    }
  }

  // 自機：指の位置に向かってすばやく動く
  if (w.phase !== 'dead') {
    w.targetX = Math.max(24, Math.min(W - 24, w.targetX));
    const dx = w.targetX - p.x;
    const maxMove = 1400 * dt;
    p.x += Math.max(-maxMove, Math.min(maxMove, dx));
    p.inv = Math.max(0, p.inv - dt);
    p.power = Math.max(0, p.power - dt);
    if (w.phase !== 'clear' && w.phase !== 'finish') playerFire(w, dt);
    stepAlly(w, dt);
  }

  // ステージの進み方
  if (w.phase === 'waves') {
    w.waveT += dt;
    const alive = w.enemies.some((e) => e.wave === w.wave) || w.queue.length > 0;
    if (w.wave === 0 ? w.phaseT > 0.8 : (!alive && w.waveT > 1) || w.waveT > STAGE.waveMaxTime) {
      if (w.wave < STAGE.waves) spawnWave(w);
      else if (!alive && w.enemies.length === 0) { w.phase = 'warning'; w.phaseT = 0; }
    }
  } else if (w.phase === 'warning') {
    // ボス接近：心臓の鼓動のように2回ふるえる
    if (!w.warnBuzz && w.phaseT > 0.05) { w.warnBuzz = 1; buzz(w, 'warn'); }
    if (w.warnBuzz === 1 && w.phaseT > 1.2) { w.warnBuzz = 2; buzz(w, 'warn'); }
    if (w.phaseT > 2.2) {
      w.phase = 'boss';
      w.phaseT = 0;
      spawnBoss(w);
    }
  } else if (w.phase === 'finish') {
    if (w.boss) stepFinish(w, w.boss, rdt);
  } else if (w.phase === 'clear') {
    if (w.phaseT < AFTER_TIME) stepAfter(w, rdt);
    if (w.phaseT > CLEAR_TIME || w.skip) {
      // まだ飛んでいるコメも全部もらう
      for (const c of w.coins) w.coinsGot += c.value;
      w.coins = [];
      w.done = { cleared: true };
      return;
    }
  } else if (w.phase === 'dead' && w.phaseT > DEAD_TIME) {
    // 動画でコンティニューできるなら、ボタンを出して待つ（動画は、ボタンが押されたときだけ出る）
    if (!w.waiting && w.contOffer && !w.continued) w.waiting = true;
    if (!w.waiting) {
      w.done = { cleared: false };
      return;
    }
    if (!w.adOpen) w.waitT += rdt;
    if (w.waitT > CONT_WAIT) {
      w.done = { cleared: false };
      return;
    }
  }

  // ステージのくせの発表（ステージ11から）
  if (w.mods.length && !w.modShown && w.phase === 'waves' && w.phaseT > 0.3) {
    w.modShown = true;
    const m = MODS[w.mod];
    const more = w.mods.slice(1).map((k) => MODS[k].name);
    slam(w, `くせ：${w.mods.map((k) => MODS[k].name).join('＋')}！`, more.length ? `${m.text}　ほか${more.length}つ` : m.text, m.color, 1.8);
    flash(w, m.color, 0.25);
    buzz(w, 'warn');
  }
  // 流星群：群れのあいだ、ときどき隕石がふってくる
  if (has(w, 'meteor') && w.phase === 'waves' && w.wave >= 1 && w.wave < STAGE.waves) {
    w.meteorT -= dt;
    if (w.meteorT <= 0) {
      w.meteorT = METEOR.every * (0.7 + w.rng() * 0.6);
      spawnMeteor(w);
    }
  }

  // 出番が来た敵を出す
  if (w.queue.length) {
    const rest = [];
    for (const q of w.queue) {
      if (q.at <= w.t) {
        if (q.e.pattern === 'dive') {
          const ang = Math.atan2(p.y - q.e.y, p.x - q.e.x);
          q.e.vx = Math.cos(ang) * q.e.vy * 0.9;
        }
        w.enemies.push(q.e);
      } else rest.push(q);
    }
    w.queue = rest;
  }

  // 敵の動き
  for (const e of w.enemies) {
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.boss) {
      if (e.dying) continue;
      if (e.charge) stepCharge(w, e, dt);
      else if (e.y < 150) e.y += e.vy * dt;
      else {
        if (!e.ready) {
          e.ready = true;
          if (w.stage >= 3) popText(w, e.x, e.y + 70, 'バリア解除！', { color: '#9fd3ff', size: 16, life: 0.8 });
        }
        // ビームなどを撃っている間（hold）は、その場で止まる
        if (e.hold > 0) e.hold -= dt;
        else {
          e.mt = (e.mt || 0) + dt;
          e.x = W / 2 + Math.sin(e.mt * 0.7) * (W / 2 - 70);
        }
        // 吸いこみ：プレイヤーをボスのほうへ引っぱる
        if (e.pull > 0) {
          e.pull -= dt;
          if (w.phase === 'boss') p.x += Math.sign(e.x - p.x) * Math.min(Math.abs(e.x - p.x), 95 * dt);
          if (e.pull <= 0) for (let i = -2; i <= 2; i++) enemyShot(w, e.x, e.y + 30, Math.atan2(p.y - e.y, p.x - e.x) + i * 0.2, ebSpeed(w));
        }
        if (w.phase === 'boss') stepTraits(w, e, dt);
        e.fireT -= dt;
        if (e.fireT <= 0 && w.phase === 'boss' && !(e.hold > 0)) {
          // 最初の2体はやさしく（攻撃の間が長い・怒っても速くなりすぎない）
          const easy = w.stage <= 2;
          // ステージ21からは、攻撃の間が少しずつ短くなる（最短0.75秒）
          const base = w.stage <= 20 ? Math.max(1.0, 2.1 - w.stage * 0.05) : Math.max(0.75, 1.1 - 0.01 * (w.stage - 20));
          e.fireT = base * (easy ? 1.25 : 1) * (e.rage ? (easy ? 0.88 : 0.75) : 1) * (hasTrait(e, 'haste') ? 0.75 : 1);
          bossAttack(w, e);
          if (e.hold > 0) e.fireT += e.hold * 0.5;
        }
      }
      continue;
    }
    if (e.pattern === 'guard') {
      // 鍋ぶたガード：ボスのまわりを回る
      const o = e.guardOf;
      if (o.dead || o.dying) { e.dead = true; continue; }
      e.ang += 1.3 * dt;
      e.x = o.x + Math.cos(e.ang) * 95;
      e.y = o.y + Math.sin(e.ang) * 95;
      continue;
    }
    if (e.pattern === 'decoy') {
      // 分身：ボスの左右について、ねらい撃ちしてくる
      const o = e.owner;
      if (o.dead || o.dying) { e.dead = true; continue; }
      if (e.y < 125) e.y += e.vy * dt;
      e.x += (Math.max(40, Math.min(W - 40, W / 2 + e.side * 120 + Math.sin(e.t * 1.3) * 40)) - e.x) * Math.min(1, dt * 3);
      e.fireT -= dt;
      if (e.fireT <= 0 && w.phase === 'boss') {
        e.fireT = 2.6;
        enemyShot(w, e.x, e.y + 20, Math.atan2(p.y - e.y, p.x - e.x), ebSpeed(w) * 0.9);
      }
      continue;
    }
    if (e.pattern === 'gold') {
      e.x += e.vx * dt;
      e.y = e.baseY + Math.sin(e.t * 4) * 26;
      if (e.x < -50 || e.x > W + 50) {
        e.gone = true;
        popText(w, W / 2, e.baseY, '金ピーマンに逃げられた…', { color: '#ffd400', life: 1.2 });
      }
      continue;
    }
    if (e.ai) stepAi(w, e, dt);
    e.y += e.vy * dt;
    if (e.pattern === 'sine') e.x = e.baseX + Math.sin(e.t * 2.2) * e.amp;
    else if (e.pattern === 'sway') e.x = e.baseX + Math.sin(e.t * 3) * e.amp;
    else e.x += e.vx * dt;
    if (e.shoots && e.y > 20 && e.y < H * 0.6) {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.spread ? 3.4 : 2.4) * (e.scale > 1.2 ? 1.4 : 1); // 大きい敵は、ゆっくり撃つ
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        // レンコンは、ねらわずに真下へ3方向（よけやすい）
        if (e.spread) for (const d of [-0.35, 0, 0.35]) enemyShot(w, e.x, e.y + 10, Math.PI / 2 + d, ebSpeed(w) * 0.75);
        else enemyShot(w, e.x, e.y + 10, a, ebSpeed(w));
      }
    }
    if (e.y > H + 40 || e.x < -60 || e.x > W + 60) e.gone = true;
  }

  // 自分の弾
  for (const b of w.bullets) {
    if (b.homing) {
      const t = nearestEnemy(w, b.x, b.y);
      if (t) {
        const sp = Math.hypot(b.vx, b.vy);
        const want = Math.atan2(t.y - b.y, t.x - b.x);
        let cur = Math.atan2(b.vy, b.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cur += Math.max(-6 * dt, Math.min(6 * dt, diff));
        b.vx = Math.cos(cur) * sp;
        b.vy = Math.sin(cur) * sp;
      }
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -30 || b.y > H + 30 || b.x < -30 || b.x > W + 30) { b.gone = true; continue; }
    for (const e of w.enemies) {
      if (e.dead || e.gone || e.dying || e.y < -10) continue;
      if (b.hit && b.hit.has(e.id)) continue;
      if (e.hidden) continue; // 消えているモヤシには当たらない
      if (!hitTest(b, e)) continue;
      // ステージ3からのボスは、登場しきるまでバリア（技を見せる前に倒れてしまわないように）
      // 最初の2体は技が単調なので、バリアなし（バリアがあると戦いが長くなって、はじめての人が負けやすい）
      if (blocked(w, e)) {
        b.gone = true;
        if (w.vrng() < 0.1) burst(w, 'spark', b.x, b.y, 2, 0.4, 200);
        break;
      }
      damage(w, e, b.dmg, b.attr, b.x, b.y);
      if (b.pierce) b.hit.add(e.id);
      else { b.gone = true; break; }
    }
  }

  // 敵の弾（分裂弾は時間がたつと円形にはじける）
  const born = [];
  for (const b of w.ebullets) {
    if (b.homing > 0) {
      // 追いかけ弾：プレイヤーのほうへ少しずつ曲がる
      b.homing -= dt;
      const sp = Math.hypot(b.vx, b.vy);
      let cur = Math.atan2(b.vy, b.vx);
      let diff = Math.atan2(p.y - b.y, p.x - b.x) - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cur += Math.max(-2.4 * dt, Math.min(2.4 * dt, diff));
      b.vx = Math.cos(cur) * sp;
      b.vy = Math.sin(cur) * sp;
    }
    moveEBullet(w, b, dt);
    if (b.split != null) {
      b.split -= dt;
      if (b.split <= 0) {
        b.gone = true;
        const n = b.splitN || 6 + Math.min(w.stage, 6); // はじけたあとの弾の数
        const rot = w.rng() * Math.PI;
        for (let i = 0; i < n; i++) {
          const a = rot + (i / n) * Math.PI * 2;
          born.push({ id: w.nextId++, x: b.x, y: b.y, vx: Math.cos(a) * ebSpeed(w) * 0.65, vy: Math.sin(a) * ebSpeed(w) * 0.65, r: 6 });
        }
        addFx(w, { kind: 'ring', x: b.x, y: b.y, life: 0.35, maxR: 50, color: '#ff9f1c' });
        continue;
      }
    }
    if (b.y > H + 20 || b.y < (b.boom ? -60 : -40) || b.x < -20 || b.x > W + 20) b.gone = true;
    else if (hitTest(b, { x: p.x, y: p.y, r: PLAYER_R })) { b.gone = true; hurtPlayer(w); }
  }
  if (born.length) w.ebullets.push(...born);

  // うずまき弾
  for (const em of w.emitters) {
    em.t += dt;
    em.acc += dt;
    while (em.acc >= em.rate) {
      em.acc -= em.rate;
      if (em.stream) {
        // ねらい連射：1発ずつ、いまのプレイヤーをねらう（少しぶれる）
        enemyShot(w, em.boss.x, em.boss.y + 30, Math.atan2(p.y - em.boss.y, p.x - em.boss.x) + (w.rng() - 0.5) * 0.12, em.speed);
        continue;
      }
      if (em.wall) {
        // 横一列の弾。すき間（90px）を1か所あける
        const gap = 70 + w.rng() * (W - 140);
        for (let x = 12; x < W; x += 26) {
          if (Math.abs(x - gap) < 45) continue;
          w.ebullets.push({ id: w.nextId++, x, y: em.boss.y + 40, vx: 0, vy: em.speed, r: 6, wall: true });
        }
        continue;
      }
      if (em.tears) {
        const a = Math.PI / 2 + (w.rng() - 0.5) * 0.2;
        w.ebullets.push({ id: w.nextId++, x: 20 + w.rng() * (W - 40), y: -10, vx: Math.cos(a) * em.speed, vy: Math.sin(a) * em.speed, r: 6, tear: true });
        continue;
      }
      for (let k = 0; k < em.arms; k++) enemyShot(w, em.boss.x, em.boss.y + 20, em.rot + (k / em.arms) * Math.PI * 2, em.speed);
      em.rot += em.rotStep;
    }
  }
  w.emitters = w.emitters.filter((em) => em.t < em.life && !em.boss.dying && !em.boss.dead);

  // ビーム：予告のあと発射。発射中にふれるとダメージ
  for (const bm of w.beams) {
    bm.t += dt;
    if (bm.warnOnly) {
      if (bm.t > bm.warn) bm.gone = true;
      continue;
    }
    if (bm.t < bm.warn) continue;
    if (!bm.fired) {
      bm.fired = true;
      shake(w, 7);
      flash(w, '#ff2e63', 0.18);
      buzz(w, 'beam');
    }
    bm.angle += bm.angVel * dt;
    if (bm.t > bm.warn + bm.fire) bm.gone = true;
    else if (inBeam(bm, p.x, p.y, PLAYER_R * 0.5)) hurtPlayer(w);
  }
  w.beams = w.beams.filter((bm) => !bm.gone);

  // 体当たり
  for (const e of w.enemies) {
    if (e.dead || e.gone || e.dying || e.gold || e.hidden || e.guardOf) continue;
    if (hitTest(e, { x: p.x, y: p.y, r: PLAYER_R }, -4)) {
      hurtPlayer(w);
      if (!e.boss) { e.dead = true; addFx(w, { kind: 'boom', x: e.x, y: e.y, life: 0.4 }); }
    }
  }

  // コメ（コイン）とアイテム：近くに来たら吸いよせる。クリア後は全部吸いよせる
  const pullAll = w.phase === 'clear' && w.phaseT > 0.3;
  for (const c of w.coins) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    if ((d < stats.magnet || (pullAll && c.y > H * 0.3)) && w.phase !== 'dead') {
      c.vx = (dx / d) * 600;
      c.vy = (dy / d) * 600;
    } else {
      c.vx *= 0.98;
      c.vy = Math.min(c.vy + (c.vy < 0 ? 600 : 120) * dt, 160);
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (d < 26 && w.phase !== 'dead') {
      c.gone = true;
      w.coinsGot += c.value;
      sound(w, 'coin');
      if (c.value > coinValue(w.stage) && w.phase !== 'clear') addFx(w, { kind: 'num', x: c.x, y: c.y - 10, vy: -70, life: 0.45, text: `+${c.value}`, color: '#ffd23f', small: true });
    }
    else if (c.y > H + 20) c.gone = true;
  }
  for (const it of w.items) {
    it.y += it.vy * dt;
    if (Math.hypot(p.x - it.x, p.y - it.y) < 34 && w.phase !== 'dead') {
      it.gone = true;
      sound(w, 'item');
      if (it.kind === 'furikake') {
        p.power = 8;
        popText(w, p.x, p.y - 50, 'ふりかけパワー！', { life: 1, color: '#ffe600' });
        flash(w, '#ffe600', 0.2);
      } else {
        p.hp = Math.min(stats.maxHp, p.hp + 1);
        popText(w, p.x, p.y - 50, 'ほっ…', { life: 1, color: '#7dffb3' });
      }
    } else if (it.y > H + 20) it.gone = true;
  }

  // いらなくなったものを消す
  w.enemies = w.enemies.filter((e) => !e.dead && !e.gone);
  w.bullets = w.bullets.filter((b) => !b.gone);
  w.ebullets = w.ebullets.filter((b) => !b.gone);
  w.coins = w.coins.filter((c) => !c.gone);
  w.items = w.items.filter((i) => !i.gone);
  w.fx = w.fx.filter((f) => f.t < f.life);
}

// ---------- 動画でコンティニュー ----------
// 動画を最後まで見たら（アプリが呼ぶ）：HPを全部もどして、やられた場面から再開。1回のプレイで1回まで
export function revive(w) {
  if (w.done || w.phase !== 'dead' || w.continued || !w.deadFrom) return false;
  const p = w.player;
  w.continued = true;
  w.waiting = false;
  w.adOpen = false;
  sound(w, 'revive');
  w.phase = w.deadFrom.phase;
  w.phaseT = w.deadFrom.phaseT;
  p.hp = w.stats.maxHp;
  p.inv = 3; // 少しのあいだ無敵
  w.darkTarget = 0;
  w.slow = 0;
  // まわりの弾・ビームは消して、ザコは衝撃波でふきとばす（点数・コメはなし）
  w.ebullets = [];
  w.beams = [];
  w.emitters = [];
  for (const e of w.enemies) {
    if (e.boss) {
      e.hold = 0;
      e.fireT = Math.max(e.fireT, 2);
      continue;
    }
    if (e.gold) continue;
    e.dead = true;
    addFx(w, { kind: 'boom', x: e.x, y: e.y, life: 0.4 });
  }
  addFx(w, { kind: 'ring', x: p.x, y: p.y, life: 0.7, maxR: Math.max(w.W, w.H), color: '#7dffb3' });
  burst(w, 'confetti', p.x, p.y, 36, 1.1);
  slam(w, 'コンティニュー！', 'HP全回復！ 少しのあいだ無敵', '#7dffb3', 1.6);
  flash(w, '#ffffff', 0.7);
  shake(w, 10);
  buzz(w, 'rush');
  return true;
}
// コンティニューしない（「あきらめる」が押された）
export function giveUp(w) {
  if (w.phase === 'dead' && !w.done) w.done = { cleared: false };
}

// 結果をセーブデータに足す（ゲーム終了時に1回だけ呼ぶ）
export function applyResult(save, { stage, cleared, coinsGot, score }) {
  return {
    ...save,
    coins: save.coins + coinsGot,
    maxStage: cleared ? Math.max(save.maxStage, stage + 1) : save.maxStage,
    best: Math.max(save.best, score),
    next: cleared ? stage + 1 : null, // クリアしたら、次は格納庫をとばして次のステージへ
  };
}

// アプリの結果画面に出してもらう中身（仕様書3章の info の形）。
// ゲームの中には結果画面を作らず、これを onFinish(score, info) で渡す
export function resultInfo(r, before, after) {
  const picked = r.coinsGot - (r.bonus || 0) - (r.ndBonus || 0);
  const newBest = r.score > before.best;
  const lines = [
    { label: 'たおした野菜星人', value: `${r.kills}体` },
    { label: '最大コンボ', value: `${r.maxCombo || 0}` },
  ];
  if (r.rushCount) lines.push({ label: '炊きあがりRUSH', value: `${r.rushCount}回` });
  if (r.goldKilled) lines.push({ label: '金ピーマン', value: '撃破！' });
  if (r.continued) lines.push({ label: 'コンティニュー', value: '1回' });
  lines.push({ label: '拾ったコメ', value: `${picked}` });
  if (r.cleared) lines.push({ label: 'クリアボーナス', value: `+${r.bonus}` });
  if (r.ndBonus) lines.push({ label: 'ノーダメージボーナス', value: `+${r.ndBonus}` });
  lines.push({ label: 'スコア', value: `${r.score}点${newBest ? '（新記録！）' : ''}` });
  lines.push({ label: '持っているコメ', value: `${after.coins}` });
  const unlocked = r.cleared && after.maxStage > before.maxStage;
  // ステージを進めたことで、格納庫で新しく買えるようになった味方スキル
  const newSkill = unlocked ? ALLY.find((a) => a.unlock > before.maxStage && a.unlock <= after.maxStage) : null;
  const note = r.cleared
    ? `${unlocked ? `ステージ${r.stage + 1}に行けるようになった！` : `つぎは ステージ${r.stage + 1}！`}\n${newSkill ? `格納庫で 味方スキル「${newSkill.name}」が買えるようになった！\n` : ''}下のボタンから そのまま出撃できるよ`
    : 'ヒント：コメで炊飯器や隊員を強化しよう。ボスの弱点の味の隊員を乗せると楽になるよ';
  return {
    cleared: !!r.cleared, // クリアしたら true（アプリが「つぎへ」「もう1回」を見分けるのに使う。2026-12-08 ゆうたから）
    title: r.cleared ? 'ほかほか！' : '保温モード…',
    sub: `ステージ${r.stage} ${r.cleared ? 'クリア' : 'しっぱい'}`,
    lines,
    note,
  };
}
