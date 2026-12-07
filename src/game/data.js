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
};

// ボス。ステージごとに順番に出てくる。weak: 弱点の味
export const BOSSES = [
  { type: 'pepper', name: 'ピーマン大王', weak: 'sour', line: 'にがさは正義ピー', attacks: ['aim3', 'rain'] },
  { type: 'carrot', name: 'ニンジン将軍', weak: 'salty', line: 'カロテンの力を思い知れ', attacks: ['aim3', 'ring'] },
  { type: 'eggplant', name: 'ナス魔人', weak: 'mild', line: 'ナスがままに…', attacks: ['ring', 'rain'] },
  { type: 'shiitake', name: 'シイタケ提督', weak: 'sour', line: 'ダシをとってやる', attacks: ['aim3', 'ring', 'rain'] },
  { type: 'broccoli', name: 'ブロッコリー総統', weak: 'salty', line: '森ごと食らえ', attacks: ['ring', 'aim3', 'rain'] },
];
export const bossOf = (stage) => BOSSES[(stage - 1) % BOSSES.length];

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
