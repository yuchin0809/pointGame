// ゲームの中身（動き・当たり判定・ステージの進み方）
// 画面（React Native）とは切りはなしてあるので、node でテストできる
import {
  ENEMY_TYPES, STAGE, bossOf, hpScale, coinValue, playerStats,
  COMBO, comboMul, tierOf, RUSH, GOLD, NO_DAMAGE_RATE,
} from './data.js';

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
const MAX_FX = 220; // 演出の粒の上限（多すぎると重くなる）
const FINISH_TIME = 1.1; // ボスを倒したあとの「タメ」の秒数
const CLEAR_TIME = 3.6; // クリアの集計を見せる秒数（タップでとばせる）
const DEAD_TIME = 2.0;

export function createWorld({ width, height, stage, save, seed = Date.now() }) {
  const stats = playerStats(save);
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
    goldPlanned: false,
    goldKilled: false,
    omen: 0, // 金ピーマンの前ぶれ（星が金色になる）
    bossLow: false,
    clearScore0: 0, // クリア集計の数え上げのスタート
    tally: [], // クリア集計の行
    ndBonus: 0, // ノーダメージボーナス
    skip: false, // クリア集計をタップでとばす

    // ---- 画面の演出（Play.js が見て描く）----
    slow: 0, // スローの残り秒数
    slowRate: 1,
    shake: 0, // 画面のゆれの強さ
    flash: null, // { color, a } 画面全体が光る
    slam: null, // 大きい文字 { text, sub, color, t, life }
    dark: 0, // 暗転のこさ
    darkTarget: 0,
    buzz: 0, // 振動のお願いの回数（Play.js が増えたのを見てふるわせる）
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
function buzz(w) {
  w.buzz += 1;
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
  const hp = Math.round(def.hp * hpScale(w.stage) * (1 + 0.04 * w.wave));
  return {
    id: w.nextId++, type, x, y, vx: 0, vy: def.speed, hp, maxHp: hp, r: def.r,
    boss: false, t: 0, flash: 0, pattern: 'straight', baseX: x, amp: 0,
    fireT: 1 + w.rng() * 2, shoots: !!def.shoots, wave: w.wave, ...extra,
  };
}

function pickType(w) {
  const ok = Object.keys(ENEMY_TYPES).filter((k) => ENEMY_TYPES[k].minStage <= w.stage);
  return ok[Math.floor(w.rng() * ok.length)];
}

const FORMATIONS = ['row', 'snake', 'v', 'dive', 'rain', 'mix'];

function spawnWave(w) {
  w.wave += 1;
  w.waveT = 0;
  const { W, rng } = w;
  const at = w.t;
  const add = (delay, e) => w.queue.push({ at: at + delay, e });
  // ステージ1の最初はやさしい形だけ
  const pool = w.stage === 1 && w.wave <= 2 ? ['row', 'v'] : FORMATIONS;
  const f = pool[Math.floor(rng() * pool.length)];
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
  } else {
    // mix：まん中に固いのを1体、まわりに数体
    const mid = w.stage >= 4 ? 'shiitake' : w.stage >= 3 ? 'eggplant' : 'pepper';
    add(0, makeEnemy(w, mid, W / 2, -30, { vy: 40 }));
    for (let i = 0; i < 4; i++) add(0.4 + i * 0.3, makeEnemy(w, pickType(w), margin + rng() * (W - margin * 2), -30));
  }
  maybeGold(w);
}

// 金ピーマン：めったに来ない。来る前に「違和感」（星が一瞬金色）
function maybeGold(w) {
  if (w.goldPlanned || w.wave < GOLD.fromWave || w.wave >= STAGE.waves) return;
  if (w.rng() >= GOLD.chance) return;
  w.goldPlanned = true;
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

function spawnBoss(w) {
  const def = bossOf(w.stage);
  const hp = Math.round(STAGE.bossHp * hpScale(w.stage));
  const b = {
    id: w.nextId++, type: def.type, x: w.W / 2, y: -90, vx: 0, vy: 70, hp, maxHp: hp, r: 52,
    boss: true, def, t: 0, flash: 0, fireT: 1.6, atk: 0, pattern: 'boss', shoots: false,
  };
  w.enemies.push(b);
  w.boss = b;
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

// ---------- 敵の弾 ----------
function enemyShot(w, x, y, angle, speed) {
  w.ebullets.push({ id: w.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 6 });
}
const ebSpeed = (w) => Math.min(150 + 6 * w.stage, 240);

function bossAttack(w, b) {
  const p = w.player;
  const kind = b.def.attacks[b.atk % b.def.attacks.length];
  b.atk += 1;
  const sp = ebSpeed(w);
  const toP = Math.atan2(p.y - b.y, p.x - b.x);
  if (kind === 'aim3') {
    const n = w.stage >= 6 ? 5 : 3;
    for (let i = 0; i < n; i++) enemyShot(w, b.x, b.y + 30, toP + (i - (n - 1) / 2) * 0.22, sp);
  } else if (kind === 'ring') {
    const n = 10 + Math.min(w.stage, 10);
    const rot = w.rng() * Math.PI;
    for (let i = 0; i < n; i++) enemyShot(w, b.x, b.y, rot + (i / n) * Math.PI * 2, sp * 0.8);
  } else {
    for (let i = 0; i < 6; i++) enemyShot(w, b.x + (w.rng() - 0.5) * 90, b.y + 30, Math.PI / 2 + (w.rng() - 0.5) * 0.7, sp * (0.8 + w.rng() * 0.4));
  }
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
  w.rush = RUSH.time;
  w.rushCount += 1;
  w.rushScore = 0;
  slam(w, '炊きあがりRUSH!!', `${RUSH.time}秒間 点数とコメ${RUSH.scoreMul}倍！ 倒すと延長`, '#ff4fd8', 1.6);
  flash(w, 'rainbow', 0.7);
  shake(w, 10);
  slowmo(w, 0.35, 0.25);
  burst(w, 'confetti', w.W / 2, w.H * 0.45, 40, 1.1);
  buzz(w);
}

function startSuper(w) {
  w.rushLevel = 2;
  w.rush = Math.max(w.rush, RUSH.time);
  slam(w, 'SUPER RUSH!!!', `点数${RUSH.superScoreMul}倍・連射アップ`, 'rainbow', 1.6);
  flash(w, 'rainbow', 0.9);
  shake(w, 14);
  slowmo(w, 0.4, 0.2);
  burst(w, 'confetti', w.W / 2, w.H * 0.45, 50, 1.3);
  buzz(w);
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
  if (w.rushLevel > 0) w.rush = Math.min(RUSH.maxTime, w.rush + RUSH.extend);
  const tier = tierOf(w.combo);
  if (COMBO.milestones.includes(w.combo)) {
    popText(w, w.W / 2, w.H * 0.4, `${w.combo} COMBO!`, { color: tier.color, size: 30, life: 1 });
    flash(w, tier.color, 0.15);
    shake(w, 4);
  }
  if (w.rushLevel === 0 && w.combo - w.rushBase >= RUSH.at) startRush(w);
  else if (w.rushLevel === 1 && w.combo >= RUSH.superAt) startSuper(w);
  const pts = Math.round((e.gold ? GOLD.score : 10) * w.stage * comboMul(w.combo) * rushMul(w));
  addScore(w, pts);
  if (w.combo >= 3 || w.rushLevel > 0) addFx(w, { kind: 'num', x: e.x, y: e.y - 14, vy: -50, life: 0.6, text: `+${pts}`, color: tier.color });
}

function killEnemy(w, e) {
  e.dead = true;
  w.kills += 1;
  const v = coinValue(w.stage) * (w.rushLevel > 0 ? RUSH.coinMul : 1);
  addCombo(w, e);
  if (e.gold) {
    w.goldKilled = true;
    for (let i = 0; i < GOLD.coins; i++) dropCoin(w, e.x + (w.rng() - 0.5) * 60, e.y + (w.rng() - 0.5) * 30, v * 2, true);
    slam(w, '金ピーマン撃破！', 'コメざくざく！', '#ffd400', 1.4);
    flash(w, '#ffd400', 0.6);
    shake(w, 10);
    slowmo(w, 0.35, 0.2);
    burst(w, 'confetti', e.x, e.y, 30, 0.9, 50);
    burst(w, 'spark', e.x, e.y, 20, 1, 50);
    buzz(w);
    return;
  }
  dropCoin(w, e.x, e.y, v);
  addFx(w, { kind: 'boom', x: e.x, y: e.y, life: 0.4, color: w.rushLevel > 0 ? '#ff7ef0' : null });
  burst(w, 'spark', e.x, e.y, w.rushLevel > 0 ? 7 : 4, 0.6, w.rushLevel > 0 ? null : 35);
  if (w.rng() < 0.25) popText(w, e.x, e.y - 10, POPS[Math.floor(w.rng() * POPS.length)], { life: 0.7 });
  const r = w.rng();
  if (r < 0.035) w.items.push({ id: w.nextId++, kind: 'furikake', x: e.x, y: e.y, vy: 90 });
  else if (r < 0.055 && w.player.hp < w.stats.maxHp) w.items.push({ id: w.nextId++, kind: 'tea', x: e.x, y: e.y, vy: 90 });
}

// ボスの体力が0になった：静寂 → タメ → 爆発（kokoro の告知の流れ）
function startFinish(w, b) {
  b.dying = true;
  w.phase = 'finish';
  w.phaseT = 0;
  w.darkTarget = 0.7; // 暗転
  slowmo(w, FINISH_TIME, 0.15);
  flash(w, '#ffffff', 0.5);
  // 敵の弾は全部「点」に変わる
  for (const eb of w.ebullets) {
    addScore(w, 5 * w.stage);
    burst(w, 'spark', eb.x, eb.y, 2, 0.4, 330);
  }
  if (w.ebullets.length) popText(w, w.W / 2, w.H * 0.55, `弾消し +${5 * w.stage * w.ebullets.length}点`, { color: '#ffb3c7', life: 1.2 });
  w.ebullets = [];
  buzz(w);
}

function explodeBoss(w, b) {
  b.dead = true;
  w.kills += 1;
  const v = coinValue(w.stage) * (w.rushLevel > 0 ? RUSH.coinMul : 1);
  addScore(w, 300 * w.stage);
  for (let i = 0; i < 14; i++) dropCoin(w, b.x + (w.rng() - 0.5) * 100, b.y + (w.rng() - 0.5) * 60, v * 2, true);
  addFx(w, { kind: 'boom', x: b.x, y: b.y, life: 1.2, big: true });
  addFx(w, { kind: 'boom', x: b.x, y: b.y, life: 0.8, big: true, color: '#ffffff' });
  burst(w, 'confetti', b.x, b.y, 60, 1.2);
  burst(w, 'spark', b.x, b.y, 36, 1.4);
  slam(w, 'ごちそうさま！！', `${b.def.name} 撃破`, '#ffe14d', 1.8);
  flash(w, '#ffffff', 1);
  shake(w, 18);
  buzz(w);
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
  p.hp -= 1;
  p.inv = 1.4;
  w.hurtCount += 1;
  popText(w, p.x, p.y - 40, 'あちっ！');
  flash(w, '#ff2040', 0.45);
  shake(w, 9);
  breakCombo(w, 'hit');
  if (p.hp <= 0) {
    w.phase = 'dead';
    w.phaseT = 0;
    if (w.rushLevel > 0) { w.rushLevel = 0; w.rush = 0; }
    addFx(w, { kind: 'boom', x: p.x, y: p.y, life: 1.2, big: true });
    burst(w, 'spark', p.x, p.y, 24, 1, 20);
    slowmo(w, 1.2, 0.3);
    w.darkTarget = 0.4;
    shake(w, 14);
    buzz(w);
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
  }

  // ステージの進み方
  if (w.phase === 'waves') {
    w.waveT += dt;
    const alive = w.enemies.some((e) => e.wave === w.wave) || w.queue.length > 0;
    if (w.wave === 0 ? w.phaseT > 0.8 : (!alive && w.waveT > 1) || w.waveT > STAGE.waveMaxTime) {
      if (w.wave < STAGE.waves) spawnWave(w);
      else if (!alive && w.enemies.length === 0) { w.phase = 'warning'; w.phaseT = 0; }
    }
  } else if (w.phase === 'warning' && w.phaseT > 2.2) {
    w.phase = 'boss';
    w.phaseT = 0;
    spawnBoss(w);
  } else if (w.phase === 'finish') {
    // タメ：ボスがふるえて、光が吸いこまれていく
    const b = w.boss;
    if (b) {
      b.flash = Math.floor(w.phaseT * 20) % 2 === 0 ? 0.05 : 0;
      shake(w, 2 + 8 * (w.phaseT / FINISH_TIME));
      if (w.vrng() < 0.7) burst(w, 'ember', b.x, b.y, 2, 1, 45);
      if (w.phaseT > FINISH_TIME) explodeBoss(w, b);
    }
  } else if (w.phase === 'clear' && (w.phaseT > CLEAR_TIME || w.skip)) {
    // まだ飛んでいるコメも全部もらう
    for (const c of w.coins) w.coinsGot += c.value;
    w.coins = [];
    w.done = { cleared: true };
    return;
  } else if (w.phase === 'dead' && w.phaseT > DEAD_TIME) {
    w.done = { cleared: false };
    return;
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
      if (e.y < 150) e.y += e.vy * dt;
      else {
        e.x = W / 2 + Math.sin(e.t * 0.7) * (W / 2 - 70);
        e.fireT -= dt;
        if (e.fireT <= 0 && w.phase === 'boss') {
          e.fireT = Math.max(1.0, 2.1 - w.stage * 0.05);
          bossAttack(w, e);
        }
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
    e.y += e.vy * dt;
    if (e.pattern === 'sine') e.x = e.baseX + Math.sin(e.t * 2.2) * e.amp;
    else if (e.pattern === 'sway') e.x = e.baseX + Math.sin(e.t * 3) * e.amp;
    else e.x += e.vx * dt;
    if (e.shoots && e.y > 20 && e.y < H * 0.6) {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = 2.4;
        enemyShot(w, e.x, e.y + 10, Math.atan2(p.y - e.y, p.x - e.x), ebSpeed(w));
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
      if (!hitTest(b, e)) continue;
      let dmg = b.dmg * (e.boss ? stats.bossMul : stats.mobMul);
      const weak = e.boss && b.attr && b.attr === e.def.weak;
      if (weak) dmg *= 2;
      e.hp -= dmg;
      e.flash = 0.08;
      if (e.boss) {
        w.comboT = Math.min(w.comboT, COMBO.window * 0.5); // ボスに当て続けているあいだは、コンボが切れにくい
        if (weak && w.vrng() < 0.08) addFx(w, { kind: 'num', x: b.x, y: b.y, vy: -60, life: 0.5, text: '弱点!', color: '#ffe14d' });
        if (!w.bossLow && e.hp < e.maxHp * 0.25) {
          w.bossLow = true;
          popText(w, e.x, e.y + 60, 'あと少し！', { color: '#ff4d6d', size: 24, life: 1.2 });
        }
        if (e.hp <= 0) startFinish(w, e);
      } else if (e.hp <= 0) killEnemy(w, e);
      if (b.pierce) b.hit.add(e.id);
      else { b.gone = true; break; }
    }
  }

  // 敵の弾
  for (const b of w.ebullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y > H + 20 || b.y < -40 || b.x < -20 || b.x > W + 20) b.gone = true;
    else if (hitTest(b, { x: p.x, y: p.y, r: PLAYER_R })) { b.gone = true; hurtPlayer(w); }
  }

  // 体当たり
  for (const e of w.enemies) {
    if (e.dead || e.gone || e.dying || e.gold) continue;
    if (hitTest(e, { x: p.x, y: p.y, r: PLAYER_R }, -4)) {
      hurtPlayer(w);
      if (!e.boss) { e.dead = true; addFx(w, { kind: 'boom', x: e.x, y: e.y, life: 0.4 }); }
    }
  }

  // コメ（コイン）とアイテム：近くに来たら吸いよせる。クリア後は全部吸いよせる
  const magnet = w.phase === 'clear' && w.phaseT > 0.3 ? 9999 : stats.magnet;
  for (const c of w.coins) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < magnet && w.phase !== 'dead') {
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
      if (c.value > coinValue(w.stage)) addFx(w, { kind: 'num', x: c.x, y: c.y - 10, vy: -70, life: 0.45, text: `+${c.value}`, color: '#ffd23f', small: true });
    }
    else if (c.y > H + 20) c.gone = true;
  }
  for (const it of w.items) {
    it.y += it.vy * dt;
    if (Math.hypot(p.x - it.x, p.y - it.y) < 34 && w.phase !== 'dead') {
      it.gone = true;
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
  lines.push({ label: '拾ったコメ', value: `${picked}` });
  if (r.cleared) lines.push({ label: 'クリアボーナス', value: `+${r.bonus}` });
  if (r.ndBonus) lines.push({ label: 'ノーダメージボーナス', value: `+${r.ndBonus}` });
  lines.push({ label: 'スコア', value: `${r.score}点${newBest ? '（新記録！）' : ''}` });
  lines.push({ label: '持っているコメ', value: `${after.coins}` });
  const unlocked = r.cleared && after.maxStage > before.maxStage;
  const note = r.cleared
    ? `${unlocked ? `ステージ${r.stage + 1}に行けるようになった！\n` : ''}「もう1回あそぶ」で ステージ${r.stage + 1}へ そのまま出撃！`
    : 'ヒント：コメで炊飯器や隊員を強化しよう。ボスの弱点の味の隊員を乗せると楽になるよ';
  return {
    title: r.cleared ? 'ほかほか！' : '保温モード…',
    sub: `ステージ${r.stage} ${r.cleared ? 'クリア' : 'しっぱい'}`,
    lines,
    note,
  };
}
