// 実行: node src/game/engine.test.js
// 自動で遊ぶロボットを動かして、ゲームのバランスと「約束」（onFinish の score）を確かめる
import assert from 'node:assert/strict';
import { createWorld, step, applyResult } from './engine.js';
import { newSave, UPGRADES, crewLvCost, CREW, CREW_MAX_LV } from './data.js';

const W = 390;
const H = 640;
const DT = 1 / 60;

// かんたんなロボット：一番下の敵をねらい、近い弾や敵からはよける
function bot(w) {
  const p = w.player;
  let danger = null;
  for (const b of w.ebullets) if (b.y < p.y && p.y - b.y < 110 && Math.abs(b.x - p.x) < 34) danger = b;
  for (const e of w.enemies) if (!e.boss && e.y < p.y && p.y - e.y < 120 && Math.abs(e.x - p.x) < 40) danger = e;
  if (danger) { w.targetX = p.x + (danger.x > p.x ? -90 : 90); return; }
  let target = null;
  for (const e of w.enemies) if (e.y > -10 && (!target || e.y > target.y)) target = e;
  if (target) w.targetX = target.x;
}

function play(save, stage, { seed = 1, useBot = true } = {}) {
  const w = createWorld({ width: W, height: H, stage, save, seed });
  let frames = 0;
  while (!w.done && frames < 60 * 600) {
    if (useBot) bot(w);
    step(w, DT);
    frames++;
  }
  return { w, seconds: frames / 60 };
}

// コメを使って、安いものから順に強化していく
function spendAll(save) {
  let s = structuredClone(save);
  for (;;) {
    const options = [];
    for (const k of Object.keys(UPGRADES)) if (s.upg[k] < UPGRADES[k].max) options.push({ cost: UPGRADES[k].cost(s.upg[k]), buy: () => { s.upg[k] += 1; } });
    for (const c of CREW) {
      if (!s.crew[c.id]) options.push({ cost: c.cost, buy: () => { s.crew[c.id] = 1; if (!s.slots[1]) s.slots[1] = c.id; } });
      else if (s.crew[c.id] < CREW_MAX_LV && s.slots.includes(c.id)) options.push({ cost: crewLvCost(s.crew[c.id]), buy: () => { s.crew[c.id] += 1; } });
    }
    options.sort((a, b) => a.cost - b.cost);
    const o = options[0];
    if (!o || o.cost > s.coins) return s;
    s.coins -= o.cost;
    o.buy();
  }
}

// 1. 新しいデータでステージ1がクリアでき、1〜3分くらいで終わる
{
  const { w, seconds } = play(newSave(), 1);
  assert.ok(w.done.cleared, 'ステージ1はクリアできる');
  assert.ok(seconds > 45 && seconds < 180, `ステージ1は1〜3分くらい（${seconds.toFixed(0)}秒）`);
  assert.ok(w.coinsGot > 50, `ステージ1でコメが拾える（${w.coinsGot}）`);
  console.log(`ステージ1: ${seconds.toFixed(0)}秒 / コメ${w.coinsGot} / スコア${w.score}`);
}

// 2. score はいつも 0 以上の整数（仕様書3章の約束）
for (const seed of [1, 2, 3]) {
  const { w } = play(newSave(), 1, { seed, useBot: false });
  assert.ok(Number.isInteger(w.score) && w.score >= 0, 'score は0以上の整数');
}

// 3. 何もしない（放置）と、ステージ5では負ける
{
  const s = { ...newSave(), maxStage: 5 };
  const { w, seconds } = play(s, 5, { useBot: false });
  assert.equal(w.done.cleared, false, '放置ではステージ5をクリアできない');
  console.log(`放置ステージ5: ${seconds.toFixed(0)}秒で保温モード`);
}

// 4. 強化しながら進めると、先のステージに進める（育成が意味を持つ）
{
  let save = newSave();
  const log = [];
  for (let tries = 0; tries < 40 && save.maxStage <= 10; tries++) {
    const stage = save.maxStage;
    const { w, seconds } = play(save, stage, { seed: 100 + tries });
    save = applyResult(save, { stage, cleared: w.done.cleared, coinsGot: w.coinsGot, score: w.score });
    log.push(`${stage}${w.done.cleared ? '○' : '×'}(${seconds.toFixed(0)}s)`);
    assert.ok(seconds < 200, `1回が長すぎない（ステージ${stage}: ${seconds.toFixed(0)}秒）`);
    save = spendAll(save);
  }
  console.log('育成しながら:', log.join(' '));
  console.log('最後の強さ:', JSON.stringify(save.upg), JSON.stringify(save.crew));
  assert.ok(save.maxStage >= 6, 'ステージ5まではクリアできる');
  assert.ok(log.some((x) => x.includes('×')), 'たまには負ける（強化が必要になる）');
}

// 5. 弱点の味の仲間だと、ボスに2倍効く
{
  const s = { ...newSave(), crew: { ume: 1, shake: 1 }, slots: ['ume', null] };
  const w = createWorld({ width: W, height: H, stage: 1, save: s, seed: 1 }); // ステージ1のボスの弱点は「すっぱい」(うめ)
  w.enemies.push({ id: 999, type: 'pepper', x: 100, y: 100, hp: 1000, maxHp: 1000, r: 50, boss: true, def: { weak: 'sour', attacks: ['aim3'] }, t: 0, flash: 0, fireT: 99, vy: 0 });
  w.bullets.push({ id: 1, x: 100, y: 100, vx: 0, vy: 0, r: 4, dmg: 10, attr: 'sour' });
  w.bullets.push({ id: 2, x: 100, y: 100, vx: 0, vy: 0, r: 4, dmg: 10, attr: 'salty' });
  w.phase = 'boss';
  step(w, 0.0001);
  assert.equal(w.enemies.find((e) => e.id === 999).hp, 1000 - 20 - 10);
}

console.log('ゲームのテスト：全部OK');
