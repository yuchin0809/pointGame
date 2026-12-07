// ゲームのデータ（キャラ・敵・ボス・強化の値段）
// ※ ここの「コメ」はゲームの中だけのお金。アプリのポイントとは関係ない（ポイントの数字は src/rules.js だけで決める）

// 味（属性）。ボスには「弱点の味」があり、その味の仲間の弾は2倍効く
export const ATTR = {
  sour: { name: 'すっぱい', color: '#ff5d8f' },
  salty: { name: 'しょっぱい', color: '#3fa7ff' },
  mild: { name: 'まろやか', color: '#ffc93c' },
};

// おにぎり隊員（炊飯器のとなりを飛んで、サブショットを撃つ）
// shot: 弾の種類 / interval: 何秒ごとに撃つか / dmg: 1発の強さ（Lv1） / skill: とくちょう
export const CREW = [
  { id: 'ume', name: 'うめ', attr: 'sour', shot: 'spread', interval: 0.5, dmg: 5, cost: 0,
    fill: '#e8283c', text: '3方向にタネを飛ばす。すっぱい顔がチャームポイント', skill: null },
  { id: 'shake', name: 'しゃけ', attr: 'salty', shot: 'big', interval: 0.45, dmg: 13, cost: 200,
    fill: '#ff8a65', text: 'まっすぐ太い弾。性格もまっすぐ', skill: null },
  { id: 'tuna', name: 'ツナマヨ', attr: 'mild', shot: 'homing', interval: 0.55, dmg: 11, cost: 400,
    fill: '#f3e3b5', text: '敵を追いかけるマヨ弾。ちょっとベタベタする', skill: null },
  { id: 'yukari', name: 'ゆかり', attr: 'sour', shot: 'rapid', interval: 0.16, dmg: 4, cost: 700,
    fill: '#9b4dca', text: 'こまかい弾を連射。ザコ敵に強い', skill: 'mob' },
  { id: 'konbu', name: 'こんぶ', attr: 'salty', shot: 'wave', interval: 0.9, dmg: 9, cost: 1000,
    fill: '#2e4a3a', text: '敵をつらぬく昆布ウェーブ。コメを遠くから吸いよせる', skill: 'magnet' },
  { id: 'tenmusu', name: '天むす', attr: 'mild', shot: 'shrimp', interval: 0.7, dmg: 20, cost: 2000,
    fill: '#ff9f1c', text: 'エビフライが突きぬける。ボスに強いエリート', skill: 'boss' },
];
export const CREW_BY_ID = Object.fromEntries(CREW.map((c) => [c.id, c]));

export const SKILL_TEXT = {
  mob: 'ザコにつよい（ボス以外に+30%）',
  boss: 'ボスにつよい（ボスに+50%）',
  magnet: 'コメすいよせ（拾える範囲が広い）',
};

// 野菜星人（ザコ敵）。minStage: 何ステージから出てくるか
export const ENEMY_TYPES = {
  pepper: { name: 'ピーマン星人', hp: 20, r: 17, speed: 60, minStage: 1 },
  carrot: { name: 'ニンジン星人', hp: 14, r: 15, speed: 150, minStage: 2 },
  eggplant: { name: 'ナス星人', hp: 55, r: 19, speed: 38, minStage: 3 },
  shiitake: { name: 'シイタケ星人', hp: 30, r: 18, speed: 34, minStage: 4, shoots: true },
  // ステージ11から（2周目）出てくる新しい野菜星人
  kabocha: { name: 'カボチャ星人', hp: 75, r: 20, speed: 36, minStage: 11, coins: 4 }, // 固いけど、倒すとコメがざくざく
  renkon: { name: 'レンコン星人', hp: 34, r: 17, speed: 46, minStage: 13, shoots: true, spread: true }, // 3方向に撃ってくる
};
// 隕石（「流星群」のステージだけ）。固くて、こわすとコメがたくさん出る。ぶつかるとダメージ
export const METEOR = { hp: 40, r: 22, every: 3.0, coins: 6 };

// ボス。ステージごとに順番に出てくる（10体で1周。2周目からは固くなる）。weak: 弱点の味
// ボスごとに「得意技」がちがう。最初のほうのボスは単調で、先に進むほど派手な技を使うボスが出てくる
// attacks: ふだんの攻撃 / rage: 体力が半分を切ると「怒りモード」になって増える技（空なら、速くなるだけ）
// names: 技の名前（攻撃のときに出る）
// 技の種類：aim3 ねらい撃ち / rain 弾の雨 / ring 円形 / charge 体当たり / spiral うずまき弾 / split 分裂弾
//          minions 子分よび / bomb ねらった場所で爆発 / tears 空から弾がふる / beam 予告つき極太ビーム
//          twin 3本ビーム（すき間に逃げる） / sweep なぎはらいビーム
export const BOSSES = [
  { type: 'pepper', name: 'ピーマン大王', weak: 'sour', line: 'にがさは正義ピー', rageLine: 'ピーマンを残すなー！',
    attacks: ['aim3', 'rain'], rage: [], names: { aim3: 'にがにが弾！', rain: 'タネの雨！' } },
  { type: 'carrot', name: 'ニンジン将軍', weak: 'salty', line: 'カロテンの力を思い知れ', rageLine: '全軍、突撃ーっ！',
    attacks: ['aim3', 'charge'], rage: [], names: { charge: 'ニンジン突撃！' } },
  { type: 'eggplant', name: 'ナス魔人', weak: 'mild', line: 'ナスがままに…', rageLine: 'ナスすべなし…と思うなよ',
    attacks: ['spiral', 'ring'], rage: [], names: { spiral: 'ナスうずまき！', ring: 'むらさきの輪！' } },
  { type: 'shiitake', name: 'シイタケ提督', weak: 'sour', line: 'ダシをとってやる', rageLine: '胞子をばらまけ！',
    attacks: ['split', 'aim3', 'minions'], rage: ['ring'], names: { split: '胞子爆弾！', minions: '出てこい、子分！' } },
  { type: 'tomato', name: 'トマト男爵', weak: 'salty', line: 'グチャっとしてやるトマ', rageLine: '完熟ーっ！',
    attacks: ['bomb', 'aim3'], rage: ['rain'], names: { bomb: 'トマト爆弾！' } },
  { type: 'onion', name: 'タマネギ伯爵', weak: 'mild', line: '泣くがいい…', rageLine: '目にしみるだろう！',
    attacks: ['tears', 'ring'], rage: ['spiral'], names: { tears: '涙の雨…！', ring: '輪切りリング！' } },
  { type: 'negi', name: '長ネギ将校', weak: 'sour', line: '鍋に入れてやるネギ', rageLine: 'ネギ全開！',
    attacks: ['beam', 'aim3'], rage: ['split'], names: { beam: 'ネギビーム！' } },
  { type: 'celery', name: 'セロリ大佐', weak: 'salty', line: 'このクセがたまらんだろう', rageLine: 'スジまで食らえ！',
    attacks: ['sweep', 'rain'], rage: ['charge'], names: { sweep: 'セロリのムチ！' } },
  { type: 'broccoli', name: 'ブロッコリー総統', weak: 'mild', line: '森ごと食らえ', rageLine: '大森林の怒りを見よ！',
    attacks: ['twin', 'minions', 'ring'], rage: ['spiral', 'charge'], names: { twin: '大樹の柱！', minions: '森の兵隊！' } },
  { type: 'goya', name: 'ゴーヤ帝王', weak: 'sour', line: 'にがみこそ王の味', rageLine: '真のにがさを知れ！！',
    attacks: ['beam', 'spiral', 'bomb', 'twin'], rage: ['sweep', 'tears', 'split'], names: { beam: 'にがみビーム！', twin: '帝王の柱！', sweep: 'ゴーヤなぎはらい！' } },
];
// ビームの数字（warn: 予告の秒数 / fire: 撃っている秒数 / width: 太さ）
export const BEAM = { warn: 0.95, fire: 0.6, width: 34 };

// ---------- ステージ11から（2周目から）の変化 ----------
// 同じボスが2周目に来ると「激辛」になる：名前・オーラの色が変わり、新しい技をおぼえる
// 新しい技：wall 弾の壁（すき間をくぐる） / homing 追いかけ弾 / checker 交互ビーム（光る道が入れかわる）
export const LOOP = [
  null,
  { prefix: '激辛', aura: '#ff3b1f', label: '2周目' },
  { prefix: '超激辛', aura: '#b44dff', label: '3周目' },
  { prefix: '伝説の', aura: 'rainbow', label: '4周目〜' },
];
const LOOP_SKILLS = ['wall', 'homing', 'checker'];
export const loopOf = (stage) => Math.floor((stage - 1) / BOSSES.length);
const bossCache = {};
export function bossOf(stage) {
  const i = (stage - 1) % BOSSES.length;
  const loop = Math.min(loopOf(stage), LOOP.length - 1);
  const key = `${i}-${loop}`;
  if (bossCache[key]) return bossCache[key];
  const base = BOSSES[i];
  if (loop === 0) return (bossCache[key] = { ...base, loop: 0 });
  const a = LOOP_SKILLS[i % 3]; // 2周目からおぼえる技
  const b = LOOP_SKILLS[(i + 1) % 3]; // 3周目から、怒るとさらに使う技
  return (bossCache[key] = {
    ...base,
    loop,
    name: `${LOOP[loop].prefix}${base.name}`,
    aura: LOOP[loop].aura,
    attacks: base.attacks.concat(a),
    rage: loop >= 2 ? base.rage.concat(b) : base.rage,
  });
}

// 「ステージのくせ」：ステージ11からは、ステージごとにルールが1つ変わる（6種類を順番に。ボスとの組み合わせは30ステージで1周）
export const MODS = {
  swarm: { name: '大群', text: '弱いザコが大群で来る！コンボのチャンス', color: '#5dff7a' },
  gold: { name: '黄金', text: '金ピーマンが何度も来る！', color: '#ffd400' },
  meteor: { name: '流星群', text: '隕石がふってくる。こわすとコメざくざく', color: '#ff9f1c' },
  giant: { name: '巨大化', text: '敵が大きくて固い。そのかわりコメ3倍', color: '#ff5d8f' },
  speed: { name: '高速', text: '敵も弾も速い！そのかわり点数1.5倍', color: '#4dc3ff' },
  fever: { name: 'フィーバー', text: '10コンボでRUSH！RUSHも長い', color: '#ff7ef0' },
};
export const MOD_FROM = 11;
const MOD_ORDER = ['swarm', 'gold', 'meteor', 'giant', 'speed', 'fever'];
export const modOf = (stage) => (stage < MOD_FROM ? null : MOD_ORDER[(stage - MOD_FROM) % MOD_ORDER.length]);

// ステージの作り
export const STAGE = {
  waves: 10, // ザコの群れの数。このあとボス
  clearBonus: (stage) => 20 + 10 * stage, // クリアしたらもらえるコメ
  waveMaxTime: 7, // 前の群れが残っていても、この秒数で次の群れが来る
  hpGrow: 1.22, // ステージが1上がるごとの敵の固さ
  bossHp: 900, // ステージ1のボスの体力
};
export const hpScale = (stage) => Math.pow(STAGE.hpGrow, stage - 1);
export const coinValue = (stage) => 1 + Math.floor((stage - 1) / 2);

// ---------- 気持ちよさの仕組み（kokoro の演出を参考にした数字） ----------

// コンボ：前に倒してから window 秒以内に次を倒すとつながる。当たるか、時間切れで切れる
export const COMBO = {
  window: 2.0,
  milestones: [10, 20, 30, 50, 80, 100, 150, 200], // この数になったら「○○COMBO!」
  mulEvery: 10, // 10コンボごとに点数 +50%（最大 x3）
  mulStep: 0.5,
  mulMax: 3,
};
export const comboMul = (combo) => Math.min(COMBO.mulMax, 1 + Math.floor(combo / COMBO.mulEvery) * COMBO.mulStep);

// コンボの色（kokoro のリーチの色と同じ順番：白 → 青 → 緑 → 赤 → 金 → 虹）
export const TIERS = [
  { at: 0, color: '#ffffff' },
  { at: 10, color: '#4dc3ff' },
  { at: 20, color: '#5dff7a' },
  { at: 30, color: '#ff4d4d' },
  { at: 50, color: '#ffd400' },
  { at: 80, color: 'rainbow' },
];
export const tierOf = (combo) => TIERS.filter((t) => combo >= t.at).pop();

// 炊きあがりRUSH：コンボが at 回つながると突入。倒すたびに少し延長される
// 中にいると、弾がふえて・点数とコメが2倍。RUSH中に superAt コンボまで行くと SUPER RUSH（点数3倍）
export const RUSH = {
  at: 20,
  time: 6,
  extend: 0.3,
  maxTime: 10,
  superAt: 60,
  scoreMul: 2,
  superScoreMul: 3,
  coinMul: 2,
};

// 金ピーマン（めったに来ない）。来る直前に、星が一瞬だけ金色になる（kokoro の「違和感」）
export const GOLD = {
  fromWave: 3,
  chance: 0.09, // 群れ1つごとの確率（1ステージに1回まで）
  omen: 1.4, // 前ぶれから出てくるまでの秒数
  hp: 80,
  speed: 150,
  coins: 16, // 落とすコメの粒の数
  score: 500,
};

// ノーダメージでクリアしたら、クリアボーナスのコメが 1.5 倍
export const NO_DAMAGE_RATE = 0.5;

// 炊飯器の強化
export const UPGRADES = {
  pow: { name: '火力', max: 30, cost: (lv) => 100 * lv, text: '炊きあげパワー。メインの弾が強くなる（Lv5とLv12で弾が増える）' },
  rapid: { name: '連射', max: 10, cost: (lv) => 150 * lv, text: '早炊きモード。弾を撃つ間かくが短くなる' },
  hp: { name: '耐久', max: 5, cost: (lv) => 400 * lv, text: '内釜を厚くする。HPが1ふえる' },
};
export const CREW_MAX_LV = 20;
export const crewLvCost = (lv) => 80 * lv;

// 新しく始めたときのセーブデータ
export const newSave = () => ({
  v: 1,
  coins: 0,
  maxStage: 1, // 遊べる一番先のステージ
  best: 0, // ハイスコア
  upg: { pow: 1, rapid: 1, hp: 1 },
  crew: { ume: 1 }, // 持っている隊員とレベル
  slots: ['ume', null], // 左・右に乗る隊員
  vib: true, // 振動 ON/OFF（格納庫で切りかえ）
  next: null, // クリアした直後だけ「次に出撃するステージ」が入る（次に開いたとき、格納庫をとばしてすぐ出撃するため）
});

// セーブデータから「今の強さ」を計算する
export function playerStats(save) {
  const { pow, rapid, hp } = save.upg;
  const crew = save.slots.map((id) => {
    if (!id || !save.crew[id]) return null;
    const def = CREW_BY_ID[id];
    const lv = save.crew[id];
    return { ...def, lv, power: def.dmg * (1 + 0.25 * (lv - 1)) };
  });
  const skills = crew.filter(Boolean).map((c) => c.skill);
  return {
    // 米つぶは細かく、たくさん連射する（1発は弱め）
    mainDmg: 7 + 2.8 * (pow - 1),
    mainStreams: pow >= 12 ? 3 : pow >= 5 ? 2 : 1,
    fireInterval: 0.11 / (1 + 0.1 * (rapid - 1)),
    maxHp: 3 + (hp - 1),
    crew,
    bossMul: skills.includes('boss') ? 1.5 : 1,
    mobMul: skills.includes('mob') ? 1.3 : 1,
    magnet: skills.includes('magnet') ? 220 : 80,
  };
}
