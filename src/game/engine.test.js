// 実行: node src/game/engine.test.js
// 自動で遊ぶロボットを動かして、ゲームのバランスと「約束」（onFinish の score）を確かめる
import assert from 'node:assert/strict';
import { createWorld, step, applyResult, resultInfo, revive, giveUp, CONT_WAIT } from './engine.js';
import { newSave, UPGRADES, crewLvCost, CREW, CREW_MAX_LV, RUSH, COMBO, BOSSES, BEAM, bossOf, modOf, MODS } from './data.js';

const W = 390;
const H = 640;
const DT = 1 / 60;

// かんたんなロボット：一番下の敵をねらい、近い弾や敵からはよける。ビームの予告を見たら逃げる（人も予告を見てよけるので）
function beamXAt(bm, y) {
  return bm.ox + ((y - bm.oy) * Math.cos(bm.angle)) / Math.max(0.2, Math.sin(bm.angle));
}
function bot(w) {
  const p = w.player;
  // ビーム：いちばん近い「安全な場所」へ
  // もうすぐ撃たれるビームだけを見る（交互ビームは、あとで光る道に先にいてもいい）
  const hot = (x) => w.beams.some((bm) => {
    if (!bm.warnOnly && bm.t < bm.warn - 0.75) return false;
    const a = bm.sweepTo != null ? [bm.angle, bm.sweepTo] : [bm.angle];
    return a.some((ang) => Math.abs(beamXAt({ ...bm, angle: ang }, p.y) - x) < bm.width / 2 + 26);
  });
  if (w.beams.length && hot(p.x)) {
    let best = p.x;
    for (let d = 20; d < w.W; d += 20) {
      if (p.x - d > 24 && !hot(p.x - d)) { best = p.x - d; break; }
      if (p.x + d < w.W - 24 && !hot(p.x + d)) { best = p.x + d; break; }
    }
    w.targetX = best;
    return;
  }
  let danger = null;
  for (const b of w.ebullets) if (b.y < p.y && p.y - b.y < 110 && Math.abs(b.x - p.x) < 34) danger = b;
  for (const e of w.enemies) if (!e.boss && e.y < p.y && p.y - e.y < 120 && Math.abs(e.x - p.x) < 40) danger = e;
  if (danger) { w.targetX = p.x + (danger.x > p.x ? -90 : 90); return; }
  let target = null;
  for (const e of w.enemies) if (e.y > -10 && (!target || e.y > target.y)) target = e;
  if (!target) return;
  // ねらう場所がビームの中なら、ねらわずに今の場所で待つ
  w.targetX = w.beams.length && hot(target.x) ? p.x : target.x;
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
  w.enemies.push({ id: 999, type: 'pepper', x: 100, y: 100, hp: 1000, maxHp: 1000, r: 50, boss: true, ready: true, def: { weak: 'sour', attacks: ['aim3'] }, t: 0, flash: 0, fireT: 99, vy: 0 });
  w.bullets.push({ id: 1, x: 100, y: 100, vx: 0, vy: 0, r: 4, dmg: 10, attr: 'sour' });
  w.bullets.push({ id: 2, x: 100, y: 100, vx: 0, vy: 0, r: 4, dmg: 10, attr: 'salty' });
  w.phase = 'boss';
  step(w, 0.0001);
  assert.equal(w.enemies.find((e) => e.id === 999).hp, 1000 - 20 - 10);
}

// ---------- ここから：コンボ・RUSH・つづけて出撃 ----------

// テスト用：その場で倒れる敵と、それに当たる弾を1組置く
function killOne(w, x = 60, y = 200) {
  const id = 5000 + w.nextId;
  w.enemies.push({ id, type: 'pepper', x, y, vx: 0, vy: 0, hp: 1, maxHp: 1, r: 17, boss: false, t: 0, flash: 0, pattern: 'straight', baseX: x, amp: 0, fireT: 99, shoots: false, wave: w.wave });
  w.bullets.push({ id: id + 1, x, y, vx: 0, vy: 0, r: 4, dmg: 10, kind: 'rice', attr: null, pierce: false, hit: null });
  step(w, 0.0001);
}
function quietWorld() {
  const w = createWorld({ width: W, height: H, stage: 1, save: newSave(), seed: 1 });
  w.phase = 'boss'; // ザコが勝手に出てこないように
  w.player.x = W - 30; // 自分の弾がテスト用の敵（左はし）に当たらないように、右はしへ
  w.targetX = W - 30;
  return w;
}

// 6. つづけて倒すとコンボ。RUSH.at コンボで炊きあがりRUSH、SUPERにも行ける
{
  const w = quietWorld();
  for (let i = 0; i < RUSH.at - 1; i++) killOne(w);
  assert.equal(w.combo, RUSH.at - 1);
  assert.equal(w.rushLevel, 0, 'まだRUSHじゃない');
  killOne(w);
  assert.equal(w.rushLevel, 1, `${RUSH.at}コンボでRUSH`);
  assert.equal(w.rushCount, 1);
  for (let i = w.combo; i < RUSH.superAt; i++) killOne(w);
  assert.equal(w.rushLevel, 2, `${RUSH.superAt}コンボでSUPER RUSH`);
  assert.ok(Number.isInteger(w.score) && w.score > 0, 'コンボ中も score は整数');
}

// 7. コンボは時間切れと、当たったときに切れる。RUSHは時間で終わる
{
  const w = quietWorld();
  for (let i = 0; i < 5; i++) killOne(w);
  step(w, COMBO.window + 0.1);
  assert.equal(w.combo, 0, '時間切れでコンボが切れる');
  for (let i = 0; i < 5; i++) killOne(w);
  w.ebullets.push({ id: 1, x: w.player.x, y: w.player.y, vx: 0, vy: 0, r: 6 });
  step(w, 0.0001);
  assert.equal(w.combo, 0, '当たるとコンボが切れる');
  assert.equal(w.hurtCount, 1);
  for (let i = 0; i < RUSH.at; i++) killOne(w);
  assert.equal(w.rushLevel, 1);
  for (let i = 0; i < 60 * 12; i++) { w.comboT = 0; step(w, 1 / 60); }
  assert.equal(w.rushLevel, 0, 'RUSHは時間で終わる');
}

// 8. ボスを倒す → タメ（finish）→ 爆発 → クリア集計 → タップでとばせる
{
  const w = createWorld({ width: W, height: H, stage: 1, save: newSave(), seed: 1 });
  w.phase = 'boss';
  w.enemies.push({ id: 999, type: 'pepper', x: 100, y: 100, hp: 1, maxHp: 1000, r: 50, boss: true, ready: true, def: { weak: 'sour', name: 'テスト大王', attacks: ['aim3'] }, t: 0, flash: 0, fireT: 99, vy: 0 });
  w.boss = w.enemies[w.enemies.length - 1];
  w.ebullets.push({ id: 1, x: 300, y: 50, vx: 0, vy: 0, r: 6 });
  w.bullets.push({ id: 2, x: 100, y: 100, vx: 0, vy: 0, r: 4, dmg: 10, attr: null });
  step(w, 0.0001);
  assert.equal(w.phase, 'finish', 'ボスの体力が0になるとタメに入る');
  assert.equal(w.ebullets.length, 0, '敵の弾は消える');
  let finishFrames = 0;
  for (; finishFrames < 400 && w.phase === 'finish'; finishFrames++) step(w, 1 / 60);
  assert.ok(finishFrames / 60 > 2, `タメ〜大爆発は2秒以上（${(finishFrames / 60).toFixed(1)}秒）`);
  assert.ok(w.buzzQ.includes('boss'), '大爆発でふるえる');
  assert.equal(w.phase, 'clear', 'タメのあと爆発してクリア');
  assert.ok(w.tally.length >= 3, 'クリア集計の行がある');
  assert.ok(w.ndBonus > 0, '当たっていないのでノーダメージボーナス');
  const coins = w.coinsGot;
  w.skip = true;
  step(w, 1 / 60);
  assert.deepEqual(w.done, { cleared: true }, 'タップでとばすと終わる');
  assert.ok(w.coinsGot >= coins, '飛んでいたコメももらえる');
}

// 9. クリアしたら次は「つづけて出撃」（next）。負けたら格納庫から
{
  const before = { ...newSave(), best: 100 };
  const r = { stage: 1, cleared: true, coinsGot: 120, bonus: 30, ndBonus: 15, score: 2000, kills: 50, maxCombo: 42, rushCount: 1, goldKilled: true };
  const after = applyResult(before, r);
  assert.equal(after.next, 2, 'クリアしたら次はステージ2へ');
  assert.equal(after.maxStage, 2);
  assert.equal(applyResult(after, { ...r, stage: 2, cleared: false }).next, null, '負けたら格納庫から');

  // info は仕様書3章の形（title・sub・lines[{label, value}]・note）
  const info = resultInfo(r, before, after);
  assert.equal(typeof info.title, 'string');
  assert.equal(typeof info.sub, 'string');
  assert.ok(info.lines.length > 0 && info.lines.every((l) => typeof l.label === 'string' && typeof l.value === 'string'));
  assert.ok(info.note.includes('ステージ2'), 'つぎのステージを案内する');
  assert.ok(info.lines.some((l) => l.value.includes('新記録')), '新記録を出す');
}

// 10. ふつうに遊んで最後まで行っても、演出の粒が多くなりすぎない（重くならない）
{
  const w = createWorld({ width: W, height: H, stage: 2, save: { ...newSave(), maxStage: 2, upg: { pow: 6, rapid: 3, hp: 3 } }, seed: 3 });
  let most = 0;
  while (!w.done) { bot(w); step(w, DT); most = Math.max(most, w.fx.length); }
  assert.ok(most <= 220, `演出の粒は220こまで（${most}）`);
  console.log(`ステージ2: 最大${w.maxCombo}コンボ / RUSH${w.rushCount}回 / 粒は最大${most}こ`);
}

// 11. ボスの攻撃は全部ちゃんと動く（エラーにならない・弾やビームが出る）
{
  const kinds = [...new Set(Array.from({ length: 40 }, (_, i) => bossOf(i + 1)).flatMap((b) => [...b.attacks, ...b.rage]))];
  for (const k of ['wall', 'homing', 'checker']) assert.ok(kinds.includes(k), `2周目からの新しい技「${k}」がある`);
  for (const kind of kinds) {
    const w = createWorld({ width: W, height: H, stage: 5, save: newSave(), seed: 2 });
    w.phase = 'boss';
    const def = { ...BOSSES[0], attacks: [kind], rage: [] };
    w.enemies.push({ id: 999, type: 'pepper', x: W / 2, y: 150, hp: 1e9, maxHp: 1e9, r: 52, boss: true, def, t: 0, flash: 0, fireT: 0.01, atk: 0, vy: 0 });
    w.boss = w.enemies[w.enemies.length - 1];
    let seen = false;
    for (let i = 0; i < 60 * 3; i++) {
      step(w, 1 / 60);
      if (w.ebullets.length || w.beams.length || w.emitters.length || w.enemies.length > 1 || w.boss.charge) seen = true;
    }
    assert.ok(seen, `攻撃「${kind}」が出る`);
  }
  console.log(`ボスの攻撃 ${kinds.length}種類：${kinds.join(' ')}`);
}

// 12. ビームは予告中は当たらず、発射中に中にいると当たる。外にいれば当たらない
{
  const w = quietWorld();
  w.player.x = 100; w.targetX = 100;
  w.beams.push({ id: 1, ox: 100, oy: 0, angle: Math.PI / 2, angVel: 0, width: 30, warn: 0.5, fire: 0.5, t: 0 });
  w.beams.push({ id: 2, ox: 300, oy: 0, angle: Math.PI / 2, angVel: 0, width: 30, warn: 0.5, fire: 0.5, t: 0 });
  step(w, 0.3);
  assert.equal(w.hurtCount, 0, '予告中は当たらない');
  step(w, 0.3);
  assert.equal(w.hurtCount, 1, '発射中のビームに当たる（外のビームには当たらない）');
}

// 13. ボスの体力が半分を切ると怒りモード
{
  const w = createWorld({ width: W, height: H, stage: 1, save: newSave(), seed: 1 });
  w.phase = 'boss';
  w.enemies.push({ id: 999, type: 'pepper', x: 100, y: 100, hp: 510, maxHp: 1000, r: 50, boss: true, ready: true, def: BOSSES[0], t: 0, flash: 0, fireT: 99, atk: 0, vy: 0 });
  w.bullets.push({ id: 2, x: 100, y: 100, vx: 0, vy: 0, r: 4, dmg: 20, attr: null });
  step(w, 0.0001);
  assert.ok(w.enemies.find((e) => e.id === 999).rage, '怒りモードになる');
  assert.ok(w.buzzQ.includes('rage'), '怒りモードでふるえる');
}

// 14. 動画でコンティニュー（仕様書3章の continueAd）
{
  // やられるまで何もしない
  const die = (w) => { let n = 0; while (w.phase !== 'dead' && n++ < 60 * 300) step(w, DT); };
  const strong = { ...newSave(), upg: { pow: 1, rapid: 1, hp: 1 } };

  // 動画が用意できていないとき：今までどおり、少しして終わる
  let w = createWorld({ width: W, height: H, stage: 5, save: strong, seed: 4 });
  die(w);
  for (let i = 0; i < 60 * 3 && !w.done; i++) step(w, DT);
  assert.ok(w.done && !w.done.cleared, '動画がなければ、そのまま終わる');
  assert.ok(!w.waiting, '動画がなければ、ボタンを出して待たない');

  // 動画が用意できているとき：終わらずに待つ。自動では復活しない（ボタンを押して動画を見たときだけ）
  w = createWorld({ width: W, height: H, stage: 5, save: strong, seed: 4 });
  die(w);
  const hurt = w.hurtCount;
  const phaseBefore = w.deadFrom.phase;
  w.contOffer = true;
  for (let i = 0; i < 60 * 4; i++) step(w, DT);
  assert.ok(w.waiting && !w.done, '動画があれば、コンティニューを待つ');
  assert.equal(w.phase, 'dead', '待っているあいだは勝手に復活しない');
  // 動画を見おわった → 復活
  assert.ok(revive(w), '復活できる');
  assert.equal(w.phase, phaseBefore, 'やられた場面から再開');
  assert.equal(w.player.hp, w.stats.maxHp, 'HPが全回復');
  assert.ok(w.player.inv > 2, '少しのあいだ無敵');
  assert.equal(w.ebullets.length, 0, 'まわりの弾は消える');
  assert.ok(!revive(w), '2回は復活しない');
  // 2回目にやられたら、動画があってももう待たない（1回のプレイで1回まで）
  die(w);
  assert.ok(w.hurtCount > hurt);
  for (let i = 0; i < 60 * 3 && !w.done; i++) step(w, DT);
  assert.ok(w.done && !w.done.cleared, '2回目は、そのまま終わる');

  // 何も押さなければ、時間切れで終わる
  w = createWorld({ width: W, height: H, stage: 5, save: strong, seed: 4 });
  die(w);
  w.contOffer = true;
  let n = 0;
  while (!w.done && n++ < 60 * 30) step(w, DT);
  assert.ok(w.done && n / 60 > CONT_WAIT, `押さなければ ${CONT_WAIT}秒くらいで終わる`);

  // 動画を見ているあいだは、時間切れにしない。「あきらめる」で終わる
  w = createWorld({ width: W, height: H, stage: 5, save: strong, seed: 4 });
  die(w);
  w.contOffer = true;
  step(w, 3);
  w.adOpen = true;
  for (let i = 0; i < 60 * 20; i++) step(w, DT);
  assert.ok(!w.done, '動画を見ているあいだは待つ');
  giveUp(w);
  assert.ok(w.done && !w.done.cleared, 'あきらめると終わる');
  assert.ok(!revive(w), '終わったあとは復活しない');

  // コンティニューすると、ボス戦の続きからクリアできることがある（ボスの体力はそのまま）
  const mid = spendAll({ ...newSave(), coins: 1500 });
  w = createWorld({ width: W, height: H, stage: 6, save: mid, seed: 2 });
  let revived = 0;
  n = 0;
  while (!w.done && n++ < 60 * 600) {
    w.contOffer = true;
    bot(w);
    step(w, DT);
    if (w.waiting && revive(w)) revived++;
  }
  assert.equal(revived, 1, 'ボス戦でやられて、1回だけコンティニューした');
  assert.ok(w.done.cleared, 'コンティニューしたあと、ボスの続きからクリアできた');
  console.log(`コンティニュー：${revived ? '1回つかって' : 'つかわずに'}${w.done.cleared ? 'クリア' : 'しっぱい'}`);
}

// 15. ステージ11からは「ボスが激辛」＋「ステージのくせ」で毎回ちがう
{
  assert.equal(modOf(10), null, 'ステージ10までは、くせなし');
  const mods = new Set();
  for (let s = 11; s <= 16; s++) mods.add(modOf(s));
  assert.equal(mods.size, 6, 'ステージ11〜16で、くせが6種類ぜんぶ出る');
  for (let s = 11; s <= 40; s++) assert.notEqual(modOf(s), modOf(s + 1), 'となりのステージは、くせがちがう');
  assert.ok(bossOf(11).name !== bossOf(1).name && bossOf(11).loop === 1, '11のボスは「激辛」');
  assert.ok(bossOf(11).attacks.length > bossOf(1).attacks.length, '激辛ボスは技がふえる');
  assert.ok(bossOf(21).rage.length > bossOf(11).rage.length, '3周目は怒ったときの技もふえる');

  // くせごとに、ちゃんと遊べる（ロボットで最後まで動かして、エラーにならない・くせが効いている）
  const strong = spendAll({ ...newSave(), coins: 400000 });
  for (let s = 11; s <= 16; s++) {
    const w = createWorld({ width: W, height: H, stage: s, save: { ...strong, maxStage: s }, seed: s });
    let meteors = 0;
    let small = 0;
    let big = 0;
    let n = 0;
    while (!w.done && n++ < 60 * 600) {
      bot(w);
      step(w, DT);
      for (const e of w.enemies) {
        if (e.meteor) meteors++;
        if (e.scale < 1) small++;
        if (e.scale > 1.2 && !e.meteor) big++;
      }
    }
    const m = w.mod;
    assert.ok(w.modShown, `ステージ${s}：くせ「${MODS[m].name}」の発表が出る`);
    if (m === 'meteor') assert.ok(meteors > 0, '流星群：隕石がふる');
    if (m === 'swarm') assert.ok(small > 0, '大群：小さいザコが来る');
    if (m === 'giant') assert.ok(big > 0, '巨大化：大きい敵が来る');
    if (m === 'fever') assert.equal(w.rushAt, 10, 'フィーバー：10コンボでRUSH');
    if (m === 'gold') assert.equal(w.goldMax, 3, '黄金：金ピーマンが3回まで');
    console.log(`ステージ${s}（${bossOf(s).name}・くせ：${MODS[m].name}）：${w.done.cleared ? 'クリア' : 'しっぱい'} / 最大${w.maxCombo}コンボ / RUSH${w.rushCount}回 / コメ${w.coinsGot}`);
  }
}

console.log('ゲームのテスト：全部OK');
