// ゲームの中身（動き・当たり判定・ステージの進み方）
// 画面（React Native）とは切りはなしてあるので、node でテストできる
import { ENEMY_TYPES, STAGE, bossOf, hpScale, coinValue, playerStats } from './data.js';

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

export function createWorld({ width, height, stage, save, seed = Date.now() }) {
  const stats = playerStats(save);
  return {
    W: width,
    H: height,
    stage,
    stats,
    rng: makeRng(seed),
    t: 0,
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
  };
}

// ---------- 敵を出す ----------
function makeEnemy(w, type, x, y, extra = {}) {
  const def = ENEMY_TYPES[type];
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
    p.fireT += s.fireInterval;
    const n = s.mainStreams + (p.power > 0 ? 2 : 0);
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

function killEnemy(w, e) {
  e.dead = true;
  w.kills += 1;
  const v = coinValue(w.stage);
  if (e.boss) {
    w.score += 300 * w.stage;
    for (let i = 0; i < 14; i++) dropCoin(w, e.x + (w.rng() - 0.5) * 100, e.y + (w.rng() - 0.5) * 60, v * 2);
    w.fx.push({ id: w.nextId++, kind: 'boom', x: e.x, y: e.y, t: 0, life: 1.2, big: true });
    w.fx.push({ id: w.nextId++, kind: 'text', x: e.x, y: e.y - 40, t: 0, life: 1.6, text: 'ごちそうさま！' });
    w.boss = null;
    w.phase = 'clear';
    w.phaseT = 0;
    w.ebullets = [];
    return;
  }
  w.score += 10 * w.stage;
  dropCoin(w, e.x, e.y, v);
  w.fx.push({ id: w.nextId++, kind: 'boom', x: e.x, y: e.y, t: 0, life: 0.4 });
  if (w.rng() < 0.25) w.fx.push({ id: w.nextId++, kind: 'text', x: e.x, y: e.y - 10, t: 0, life: 0.7, text: POPS[Math.floor(w.rng() * POPS.length)] });
  const r = w.rng();
  if (r < 0.035) w.items.push({ id: w.nextId++, kind: 'furikake', x: e.x, y: e.y, vy: 90 });
  else if (r < 0.055 && w.player.hp < w.stats.maxHp) w.items.push({ id: w.nextId++, kind: 'tea', x: e.x, y: e.y, vy: 90 });
}

function dropCoin(w, x, y, value) {
  w.coins.push({ id: w.nextId++, x, y, vx: (w.rng() - 0.5) * 60, vy: 40 + w.rng() * 40, value });
}

function hurtPlayer(w) {
  const p = w.player;
  if (p.inv > 0 || w.phase === 'dead' || w.phase === 'clear') return;
  p.hp -= 1;
  p.inv = 1.4;
  w.fx.push({ id: w.nextId++, kind: 'text', x: p.x, y: p.y - 40, t: 0, life: 0.8, text: 'あちっ！' });
  if (p.hp <= 0) {
    w.phase = 'dead';
    w.phaseT = 0;
    w.fx.push({ id: w.nextId++, kind: 'boom', x: p.x, y: p.y, t: 0, life: 1.2, big: true });
  }
}

const hitTest = (a, b, extra = 0) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.r + b.r + extra) ** 2;

// ---------- 1コマ進める（dt は秒） ----------
export function step(w, dt) {
  if (w.done) return;
  w.t += dt;
  w.phaseT += dt;
  const { W, H, player: p, stats } = w;

  // 自機：指の位置に向かってすばやく動く
  if (w.phase !== 'dead') {
    w.targetX = Math.max(44, Math.min(W - 44, w.targetX)); // となりの隊員が画面から出ないように
    const dx = w.targetX - p.x;
    const maxMove = 1400 * dt;
    p.x += Math.max(-maxMove, Math.min(maxMove, dx));
    p.inv = Math.max(0, p.inv - dt);
    p.power = Math.max(0, p.power - dt);
    if (w.phase !== 'clear') playerFire(w, dt);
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
  } else if (w.phase === 'clear' && w.phaseT > 2.4) {
    w.score += 100 * w.stage;
    w.bonus = STAGE.clearBonus(w.stage);
    w.coinsGot += w.bonus;
    w.done = { cleared: true };
    return;
  } else if (w.phase === 'dead' && w.phaseT > 1.6) {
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
      if (e.dead || e.gone || e.y < -10) continue;
      if (b.hit && b.hit.has(e.id)) continue;
      if (!hitTest(b, e)) continue;
      let dmg = b.dmg * (e.boss ? stats.bossMul : stats.mobMul);
      if (e.boss && b.attr && b.attr === e.def.weak) dmg *= 2;
      e.hp -= dmg;
      e.flash = 0.08;
      if (e.hp <= 0) killEnemy(w, e);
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
    if (e.dead || e.gone) continue;
    if (hitTest(e, { x: p.x, y: p.y, r: PLAYER_R }, -4)) {
      hurtPlayer(w);
      if (!e.boss) { e.dead = true; w.fx.push({ id: w.nextId++, kind: 'boom', x: e.x, y: e.y, t: 0, life: 0.4 }); }
    }
  }

  // コメ（コイン）とアイテム：近くに来たら吸いよせる。クリア後は全部吸いよせる
  const magnet = w.phase === 'clear' ? 9999 : stats.magnet;
  for (const c of w.coins) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < magnet && w.phase !== 'dead') {
      c.vx = (dx / d) * 600;
      c.vy = (dy / d) * 600;
    } else {
      c.vx *= 0.98;
      c.vy = Math.min(c.vy + 120 * dt, 160);
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (d < 26 && w.phase !== 'dead') { c.gone = true; w.coinsGot += c.value; }
    else if (c.y > H + 20) c.gone = true;
  }
  for (const it of w.items) {
    it.y += it.vy * dt;
    if (Math.hypot(p.x - it.x, p.y - it.y) < 34 && w.phase !== 'dead') {
      it.gone = true;
      if (it.kind === 'furikake') {
        p.power = 8;
        w.fx.push({ id: w.nextId++, kind: 'text', x: p.x, y: p.y - 50, t: 0, life: 1, text: 'ふりかけパワー！' });
      } else {
        p.hp = Math.min(stats.maxHp, p.hp + 1);
        w.fx.push({ id: w.nextId++, kind: 'text', x: p.x, y: p.y - 50, t: 0, life: 1, text: 'ほっ…' });
      }
    } else if (it.y > H + 20) it.gone = true;
  }

  for (const f of w.fx) f.t += dt;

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
  };
}
