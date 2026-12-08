// 実行: node src/game/engine.test.js
// 自動で遊ぶロボットを動かして、ゲームのバランスと「約束」（onFinish の score）を確かめる
import assert from 'node:assert/strict';
import { createWorld, step, applyResult, resultInfo, revive, giveUp, CONT_WAIT, orbPositions } from './engine.js';
import { newSave, UPGRADES, crewLvCost, CREW, CREW_MAX_LV, RUSH, COMBO, BOSSES, BEAM, bossOf, modOf, modsOf, MODS, traitsOf, TRAITS, allyOf, ALLY, allyCost, ENEMY_TYPES, hpScale } from './data.js';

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
  // 弾の壁：いちばん近い列の「すき間」へ行く（人も すき間を見てくぐるので）
  let row = null;
  for (const b of w.ebullets) if (b.wall && b.y < p.y + 22 && p.y - b.y < 260 && (!row || b.y > row)) row = b.y;
  if (row != null) {
    const xs = w.ebullets.filter((b) => b.wall && Math.abs(b.y - row) < 4).map((b) => b.x).sort((a, b) => a - b);
    let gap = null;
    let gw = 0;
    for (let i = 0; i <= xs.length; i++) {
      const a = i === 0 ? 0 : xs[i - 1];
      const b = i === xs.length ? w.W : xs[i];
      if (b - a > gw) { gw = b - a; gap = (a + b) / 2; }
    }
    if (gap != null) { w.targetX = gap; return; }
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
    // 味方スキル（行けるステージまでのもの）
    for (const a of ALLY) {
      const lv = s.skills[a.id] || 0;
      const cost = allyCost(a, lv);
      if (a.unlock <= s.maxStage && cost != null) options.push({ cost, buy: () => { s.skills = { ...s.skills, [a.id]: lv + 1 }; } });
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

  // info は仕様書3章の形（title・sub・lines[{label, value}]・note）＋ cleared（クリアしたかどうか）
  const info = resultInfo(r, before, after);
  assert.equal(typeof info.title, 'string');
  assert.equal(typeof info.sub, 'string');
  assert.ok(info.lines.length > 0 && info.lines.every((l) => typeof l.label === 'string' && typeof l.value === 'string'));
  assert.ok(info.note.includes('ステージ2'), 'つぎのステージを案内する');
  assert.equal(info.cleared, true, 'クリアしたら cleared は true');
  assert.equal(resultInfo({ ...r, cleared: false, bonus: 0, ndBonus: 0 }, before, after).cleared, false, '負けたら cleared は false');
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
  const mid = spendAll({ ...newSave(), coins: 1000 });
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

// 15. ステージ11からは「新しいボス」＋「ステージのくせ」、21からは「激辛ボス」＋「ボスの特性」
{
  assert.equal(modOf(10), null, 'ステージ10までは、くせなし');
  assert.equal(new Set(BOSSES.map((b) => b.type)).size, 20, 'ボスは20種類');
  const mods = new Set();
  for (let s = 11; s <= 19; s++) mods.add(modOf(s));
  assert.equal(mods.size, Object.keys(MODS).length, 'ステージ11〜19で、くせが全種類出る');
  for (let s = 11; s <= 200; s++) assert.notEqual(modOf(s), modOf(s + 1), 'となりのステージは、くせがちがう');
  assert.equal(modsOf(31).length, 2, '31からは、くせが2つ重なる');
  assert.equal(modsOf(51).length, 3, '51からは、くせが3つ重なる');
  assert.ok(bossOf(11).name !== bossOf(1).name && bossOf(11).loop === 0, '11からは新しいボス');
  assert.ok(bossOf(21).loop === 1 && bossOf(21).name.startsWith('激辛'), '21のボスは「激辛」');
  assert.ok(bossOf(21).attacks.length > bossOf(1).attacks.length, '激辛ボスは技がふえる');
  assert.ok(bossOf(41).rage.length > bossOf(21).rage.length, '3周目は怒ったときの技もふえる');
  assert.equal(traitsOf(20).length, 0, 'ステージ20まではボスの特性なし');
  assert.equal(traitsOf(21).length, 1, '21からボスに特性が1つ');
  assert.ok(traitsOf(60).length > traitsOf(30).length, '先に進むほど特性がふえる');
  assert.equal(traitsOf(200).length, Object.keys(TRAITS).length, 'いずれ特性が全部つく');
  assert.ok(hpScale(100) > hpScale(50) && hpScale(50) > hpScale(21), '敵の固さはどこまでも上がる');

  // くせごとに、ちゃんと遊べる（ロボットで最後まで動かして、エラーにならない・くせが効いている）
  const strong = spendAll({ ...newSave(), coins: 400000 });
  for (let s = 11; s <= 19; s++) {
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
    console.log(`ステージ${s}（${bossOf(s).name}・くせ：${MODS[m].name}）：${w.done.cleared ? 'クリア' : 'しっぱい'} / 最大${w.maxCombo}コンボ / コメ${w.coinsGot}`);
  }
}

// 16. どこまで進んでもエラーにならない（ステージ21〜120をとびとびに、ロボットで少し遊ぶ）
{
  const strong = spendAll({ ...newSave(), coins: 3000000, maxStage: 200 });
  for (const s of [21, 25, 29, 33, 37, 45, 60, 80, 120]) {
    const w = createWorld({ width: W, height: H, stage: s, save: { ...strong, maxStage: s }, seed: s });
    w.player.hp = 999; // 最後まで動かすため
    let n = 0;
    let most = 0;
    while (!w.done && n++ < 60 * 300) {
      bot(w);
      step(w, DT);
      most = Math.max(most, w.ebullets.length + w.enemies.length);
      assert.ok(Number.isFinite(w.player.x) && Number.isFinite(w.score), `ステージ${s}：数字がこわれない`);
      if (w.boss) assert.ok(Number.isFinite(w.boss.hp), `ステージ${s}：ボスの体力がこわれない`);
    }
    if (s <= 45) assert.ok(w.done && w.done.cleared, `ステージ${s}：いちばん強くすればクリアできる`);
    assert.ok(most < 600, `ステージ${s}：弾と敵が多くなりすぎない（${most}）`);
  }
  console.log('ステージ21〜120：エラーなし（45までは、いちばん強くすればクリアできる）');
}

// 17. 新しい野菜星人のとくちょう
{
  const make = (type, x, y) => {
    const w = createWorld({ width: W, height: H, stage: 30, save: newSave(), seed: 1 });
    w.mods = []; w.phase = 'boss'; // 群れを出さない
    w.ally = {}; w.guardOn = false; w.player.fireT = 1e9; w.player.subT = [1e9, 1e9]; // 自分は撃たない
    const def = ENEMY_TYPES[type];
    const e = { id: 500, type, ai: def.ai, x, y, vx: 0, vy: 0, hp: 50, maxHp: 50, r: def.r, boss: false, t: 0, flash: 0, pattern: 'straight', wave: -1 };
    w.enemies.push(e);
    return { w, e };
  };
  // キュウリは仲間を回復する
  {
    const { w } = make('kyuri', 100, 200);
    w.enemies.push({ id: 501, type: 'pepper', x: 150, y: 200, vx: 0, vy: 0, hp: 10, maxHp: 100, r: 15, boss: false, t: 0, flash: 0, pattern: 'straight', wave: -1 });
    for (let i = 0; i < 60 * 3; i++) step(w, DT);
    assert.ok(w.enemies.find((e) => e.id === 501).hp > 10, 'キュウリは仲間を回復する');
  }
  // ミニトマトは倒すと弾をばらまく
  {
    const { w, e } = make('minitomato', 100, 200);
    w.bullets.push({ id: 9, x: e.x, y: e.y, vx: 0, vy: 0, r: 4, dmg: 999, attr: null });
    step(w, DT);
    assert.ok(w.ebullets.length >= 6, 'ミニトマトは爆発して弾をばらまく');
  }
  // エダマメは分かれる
  {
    const { w, e } = make('edamame', 100, 200);
    w.bullets.push({ id: 9, x: e.x, y: e.y, vx: 0, vy: 0, r: 4, dmg: 999, attr: null });
    step(w, DT);
    assert.equal(w.enemies.filter((x) => x.type === 'edamame').length, 2, 'エダマメは2つの豆に分かれる');
  }
  // トウガラシは予告の線のあと撃つ
  {
    const { w } = make('togarashi', 100, 200);
    let warned = false;
    let shot = false;
    for (let i = 0; i < 60 * 2; i++) {
      step(w, DT);
      if (w.beams.some((b) => b.thin)) warned = true;
      if (w.ebullets.length && warned) shot = true;
    }
    assert.ok(warned && shot, 'トウガラシは予告の線のあと撃つ');
  }
  // モヤシは消えているあいだ弾が当たらない
  {
    const { w, e } = make('moyashi', 100, 200);
    e.t = 1.5; // 消えている時間
    w.bullets.push({ id: 9, x: e.x, y: e.y, vx: 0, vy: 0, r: 4, dmg: 999, attr: null });
    step(w, DT);
    assert.ok(!e.dead, '消えているモヤシには当たらない');
  }
  // グリーンピースの弾は壁ではね返る
  {
    const { w } = make('greenpea', 30, 200);
    let bounced = false;
    for (let i = 0; i < 60 * 4; i++) {
      step(w, DT);
      if (w.ebullets.some((b) => b.bouncy && b.bounce < 2)) bounced = true;
    }
    assert.ok(bounced, 'グリーンピースの弾は壁ではね返る');
  }
  console.log('新しい野菜星人6種類：OK');
}

// 18. ボスの特性
{
  const bossWorld = (traits) => {
    const w = createWorld({ width: W, height: H, stage: 30, save: newSave(), seed: 1 });
    w.mods = []; w.phase = 'boss'; w.enemies = []; w.queue = [];
    w.ally = {}; w.guardOn = false; w.player.fireT = 1e9; w.player.subT = [1e9, 1e9]; // 自分は撃たない
    const b = { id: 999, type: 'pepper', x: W / 2, y: 150, hp: 1000, maxHp: 1000, r: 52, boss: true, ready: true, def: BOSSES[0], t: 0, flash: 0, fireT: 99, atk: 0, vy: 0, traits, shT: 0, sumT: 0, guardT: 0 };
    w.enemies.push(b);
    w.boss = b;
    return { w, b };
  };
  {
    const { w, b } = bossWorld(['regen']);
    b.hp = 500;
    for (let i = 0; i < 60 * 3; i++) step(w, DT);
    assert.ok(b.hp > 500, '再生：攻撃されていないと体力が回復する');
    const hp = b.hp;
    for (let i = 0; i < 60 * 2; i++) { w.bullets.push({ id: 100 + i, x: b.x, y: b.y, vx: 0, vy: 0, r: 4, dmg: 0.01, attr: null }); step(w, DT); }
    assert.ok(b.hp <= hp, '再生：攻撃しつづけると回復しない');
  }
  {
    const { w, b } = bossWorld(['phase2']);
    w.bullets.push({ id: 9, x: b.x, y: b.y, vx: 0, vy: 0, r: 4, dmg: 5000, attr: null });
    step(w, DT);
    assert.ok(!b.dying && b.hp > 0 && w.phase === 'boss', '第二形態：1回は復活する');
    w.bullets.push({ id: 10, x: b.x, y: b.y, vx: 0, vy: 0, r: 4, dmg: 5000, attr: null });
    step(w, DT);
    assert.ok(b.dying, '第二形態：2回目は倒れる');
  }
  {
    const { w, b } = bossWorld(['armor']);
    w.bullets.push({ id: 9, x: b.x, y: b.y, vx: 0, vy: 0, r: 4, dmg: 100, attr: null });
    step(w, DT);
    assert.ok(b.hp > 1000 - 100 * 0.6, '装甲：ダメージが減る');
  }
  {
    const { w, b } = bossWorld(['shield']);
    b.shT = 6.5;
    step(w, DT);
    w.bullets.push({ id: 9, x: b.x, y: b.y, vx: 0, vy: 0, r: 4, dmg: 100, attr: null });
    step(w, DT);
    assert.equal(b.hp, 1000, 'バリア中は弾が効かない');
  }
  {
    const { w } = bossWorld(['summon']);
    for (let i = 0; i < 60 * 7; i++) step(w, DT);
    assert.ok(w.enemies.length > 1, '召喚：子分が出る');
  }
  {
    const w = createWorld({ width: W, height: H, stage: 53, save: newSave(), seed: 1 });
    assert.ok(w.traits.includes('guards') && w.traits.includes('clone'), 'ステージ53のボスは鍋ぶたガードと分身を持つ');
    w.phase = 'warning'; w.phaseT = 2.3; w.wave = 10;
    step(w, DT);
    assert.equal(w.enemies.filter((e) => e.guardOf).length, 3, '鍋ぶたガードが3枚');
    assert.equal(w.enemies.filter((e) => e.decoy).length, 2, '分身が2体');
  }
  console.log('ボスの特性8種類：OK');
}

// 19. 味方スキル（格納庫でコメで買う。勝手には強くならない）
{
  assert.deepEqual(allyOf(newSave()), {}, 'はじめはスキルなし');
  assert.deepEqual(allyOf({ skills: { orbit: 2, guard: 99 } }), { orbit: 2, guard: ALLY.find((a) => a.id === 'guard').cost.length }, '買ったレベルだけ（最大で止まる）');
  {
    const w = createWorld({ width: W, height: H, stage: 40, save: { ...newSave(), maxStage: 40 }, seed: 1 });
    assert.deepEqual(w.ally, {}, 'ステージが上がっても、買わなければスキルはない');
  }
  for (const a of ALLY) {
    for (let i = 1; i < a.cost.length; i++) assert.ok(a.cost[i] > a.cost[i - 1], `${a.name}：レベルが上がるほど高い`);
    assert.equal(allyCost(a, a.cost.length), null, `${a.name}：最大レベルなら値段なし`);
  }
  {
    const before = { ...newSave(), maxStage: 3 };
    const after = applyResult(before, { stage: 3, cleared: true, coinsGot: 100, score: 10 });
    const info = resultInfo({ stage: 3, cleared: true, coinsGot: 100, score: 10, kills: 1, bonus: 50 }, before, after);
    assert.ok(info.note.includes('回転おにぎり'), 'ステージ4に行けるようになったら「回転おにぎりが買える」と知らせる');
  }
  const ALL = Object.fromEntries(ALLY.map((a) => [a.id, a.cost.length]));
  const quiet = (stage) => {
    const w = createWorld({ width: W, height: H, stage, save: { ...newSave(), skills: ALL }, seed: 1 });
    w.mods = []; w.phase = 'boss'; w.enemies = []; w.queue = [];
    return w;
  };
  {
    const w = quiet(10);
    step(w, DT);
    const o = orbPositions(w)[0];
    w.ebullets.push({ id: 1, x: o.x, y: o.y, vx: 0, vy: 0, r: 6 });
    step(w, DT);
    assert.equal(w.ebullets.length, 0, '回転おにぎりは敵の弾を消す');
  }
  {
    const w = quiet(10);
    const hp = w.player.hp;
    w.ebullets.push({ id: 1, x: w.player.x, y: w.player.y, vx: 0, vy: 0, r: 6 });
    step(w, DT);
    assert.equal(w.player.hp, hp, 'おこげバリアは1回防ぐ');
    assert.ok(!w.guardOn, 'バリアは使うと消える');
  }
  {
    const w = quiet(31);
    w.guardOn = false;
    w.player.hp = 1;
    w.ebullets.push({ id: 1, x: w.player.x, y: w.player.y, vx: 0, vy: 0, r: 6 });
    w.ebullets.push({ id: 2, x: 30, y: 30, vx: 0, vy: 0, r: 6 });
    step(w, DT);
    assert.ok(w.player.hp === 1 && w.phase !== 'dead' && w.ebullets.length === 0, '緊急おこげボムでやられずにすむ');
  }
  {
    const w = quiet(23);
    w.enemies.push({ id: 7, type: 'pepper', x: w.player.x, y: 200, vx: 0, vy: 0, hp: 1e6, maxHp: 1e6, r: 15, boss: false, t: 0, flash: 0, pattern: 'straight', wave: -1 });
    w.laserT = 0;
    for (let i = 0; i < 30; i++) step(w, DT);
    assert.ok(w.enemies[0].hp < 1e6, '炊きあげレーザーが当たる');
  }
  {
    const w = quiet(10);
    w.guardOn = false;
    w.ebullets.push({ id: 1, x: w.player.x, y: w.player.y, vx: 0, vy: 0, r: 6 });
    step(w, DT);
    assert.ok(w.bullets.some((b) => b.kind === 'revenge'), '反撃のいなほ：当たると弾をばらまく');
  }
  console.log('味方スキル：OK');
}

// 20. 音のお願い（sndQ）：ザコを倒す・コメを拾う・ボス撃破で、音の名前が入る（鳴らすのは Play.js と sound.js）
{
  const { w } = play(newSave(), 1, { seed: 3 });
  const heard = new Set(w.sndQ);
  for (const n of ['pop', 'coin', 'warn', 'finish', 'boss']) assert.ok(heard.has(n), `音「${n}」のお願いが出る`);
  const files = new Set(['pop', 'coin', 'item', 'buy', 'hit', 'beam', 'warn', 'combo', 'rush', 'super', 'gold', 'rage', 'tick', 'finish', 'boss', 'death', 'revive']);
  for (const n of heard) assert.ok(files.has(n), `音「${n}」のファイルがある`);
  console.log(`音のお願い：OK（${[...heard].join(' ')}）`);
}

console.log('ゲームのテスト：全部OK');
