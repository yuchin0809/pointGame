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
  // ここから下は「とくちょう（ai）」を持つ野菜星人。先に進むほど増える
  kyuri: { name: 'キュウリ星人', hp: 30, r: 16, speed: 40, minStage: 15, ai: 'heal' }, // まわりの仲間を回復する（先に倒そう）
  minitomato: { name: 'ミニトマト星人', hp: 18, r: 14, speed: 70, minStage: 17, ai: 'bomb' }, // 倒すと弾をばらまいて爆発
  edamame: { name: 'エダマメ星人', hp: 34, r: 17, speed: 45, minStage: 19, ai: 'split' }, // 倒すと小さい豆に分かれる
  togarashi: { name: 'トウガラシ星人', hp: 28, r: 15, speed: 80, minStage: 22, ai: 'snipe' }, // 止まって、予告の線のあと速い弾
  moyashi: { name: 'モヤシ星人', hp: 30, r: 14, speed: 42, minStage: 25, ai: 'ghost' }, // 消えているあいだは弾が当たらない
  greenpea: { name: 'グリーンピース星人', hp: 26, r: 15, speed: 44, minStage: 28, ai: 'bounce' }, // 壁ではね返る弾を撃つ
};
// エリート（ステージ25から、ときどき紫のオーラの強いザコが出る）。体力2倍・少し速い・コメ3倍
export const ELITE = { from: 25, hp: 1.7, modHp: 1.4, speed: 1.15, coins: 3, chance: (stage) => Math.min(0.4, 0.03 * (stage - 24)) };
// 隕石（「流星群」のステージだけ）。固くて、こわすとコメがたくさん出る。ぶつかるとダメージ
export const METEOR = { hp: 40, r: 22, every: 3.0, coins: 6 };

// ボス。ステージごとに順番に出てくる（10体で1周。2周目からは固くなる）。weak: 弱点の味
// ボスごとに「得意技」がちがう。最初のほうのボスは単調で、先に進むほど派手な技を使うボスが出てくる
// attacks: ふだんの攻撃 / rage: 体力が半分を切ると「怒りモード」になって増える技（空なら、速くなるだけ）
// names: 技の名前（攻撃のときに出る）
// 技の種類：aim3 ねらい撃ち / rain 弾の雨 / ring 円形 / charge 体当たり / spiral うずまき弾 / split 分裂弾
//          minions 子分よび / bomb ねらった場所で爆発 / tears 空から弾がふる / beam 予告つき極太ビーム
//          twin 3本ビーム（すき間に逃げる） / sweep なぎはらいビーム
// ステージ11〜20のボスの技：stream ねらい連射 / bigball 巨大弾 / accel 加速弾（ゆっくり→速く）/ orbit 衛星弾（まわってから飛ぶ）
//          flower 花びら弾（曲がる）/ bounce 反射弾（壁ではね返る）/ mines 機雷（置いて、少しすると爆発）/ pull 吸いこみ
//          warp ワープ（消えて別の場所で円形）/ boomerang ブーメラン弾（行って戻ってくる）/ wave 波打ち弾 / cross バッテンビーム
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
  // ---- ステージ11〜20（新しい10体）----
  { type: 'daikon', name: '大根大将', weak: 'salty', line: 'おろしてやるぞ', rageLine: '辛味大根モードだ！',
    attacks: ['stream', 'aim3'], rage: ['bounce'], names: { stream: '大根おろし連射！' } },
  { type: 'jagaimo', name: 'ジャガイモ番長', weak: 'mild', line: 'ホクホクにしてやんよ', rageLine: '芽が出たぜ！',
    attacks: ['bigball', 'rain'], rage: ['accel'], names: { bigball: 'メークイン砲！' } },
  { type: 'cabbage', name: 'キャベツ女王', weak: 'sour', line: '千切りにしてあげる', rageLine: '葉っぱ全開よ！',
    attacks: ['orbit', 'ring'], rage: ['flower'], names: { orbit: '葉っぱの衛星！', flower: '花キャベツ！' } },
  { type: 'corn', name: 'コーン砲台長', weak: 'salty', line: 'つぶつぶ発射用意', rageLine: 'ポップコーンだー！',
    attacks: ['bounce', 'stream'], rage: ['mines'], names: { bounce: 'はね返りコーン！', mines: 'ポップコーン機雷！' } },
  { type: 'garlic', name: 'ニンニク魔王', weak: 'mild', line: 'においで引きよせる…', rageLine: '元気百倍だ！',
    attacks: ['pull', 'ring'], rage: ['accel'], names: { pull: 'においの吸いこみ！', accel: 'スタミナ弾！' } },
  { type: 'okra', name: 'オクラ忍者', weak: 'sour', line: 'ネバネバの術', rageLine: '分身…ではなく本気！',
    attacks: ['warp', 'aim3'], rage: ['boomerang'], names: { warp: '星形ワープ！', boomerang: 'オクラ手裏剣！' } },
  { type: 'paprika', name: 'パプリカ姫', weak: 'salty', line: 'カラフルにいきますわ', rageLine: 'もう許しませんわ！',
    attacks: ['flower', 'wave'], rage: ['bounce'], names: { flower: '三色の花びら！', wave: 'パプリカの波！' } },
  { type: 'asparagus', name: 'アスパラ騎士', weak: 'mild', line: 'まっすぐ参る', rageLine: '穂先の誇りにかけて！',
    attacks: ['cross', 'stream'], rage: ['boomerang'], names: { cross: 'クロススピア！', stream: '穂先の連突き！' } },
  { type: 'gobou', name: 'ゴボウ仙人', weak: 'sour', line: '土の中で千年…', rageLine: 'きんぴらにしてくれる！',
    attacks: ['boomerang', 'mines', 'wave'], rage: ['pull', 'cross'], names: { boomerang: '木の根ブーメラン！', mines: '土の中の罠！' } },
  { type: 'hakusai', name: '白菜大帝', weak: 'salty', line: '鍋の王はこのわしだ', rageLine: '冬の鍋の本気を見よ！！',
    attacks: ['orbit', 'bounce', 'warp', 'accel'], rage: ['flower', 'mines', 'cross'], names: { orbit: '白菜の層！', warp: '大帝ワープ！' } },
];
// ビームの数字（warn: 予告の秒数 / fire: 撃っている秒数 / width: 太さ）
export const BEAM = { warn: 0.95, fire: 0.6, width: 34 };

// ---------- 2周目（ステージ21）から ----------
// 同じボスが2周目に来ると「激辛」になる：名前・オーラの色が変わり、ほかのボスの技をおぼえる
// 2周目だけの技：wall 弾の壁（すき間をくぐる） / homing 追いかけ弾 / checker 交互ビーム（光る道が入れかわる）
export const LOOP = [
  null,
  { prefix: '激辛', aura: '#ff3b1f', label: '2周目' },
  { prefix: '超激辛', aura: '#b44dff', label: '3周目' },
  { prefix: '伝説の', aura: 'rainbow', label: '4周目〜' },
];
const LOOP_SKILLS = ['wall', 'homing', 'checker', 'stream', 'bounce', 'accel', 'flower', 'boomerang', 'wave', 'orbit', 'mines', 'cross'];
export const loopOf = (stage) => Math.floor((stage - 1) / BOSSES.length);
const bossCache = {};
export function bossOf(stage) {
  const i = (stage - 1) % BOSSES.length;
  const loop = Math.min(loopOf(stage), LOOP.length - 1);
  const key = `${i}-${loop}`;
  if (bossCache[key]) return bossCache[key];
  const base = BOSSES[i];
  if (loop === 0) return (bossCache[key] = { ...base, loop: 0 });
  // おぼえる技は、そのボスがまだ持っていないものから選ぶ
  const own = new Set([...base.attacks, ...base.rage]);
  const pick = (k) => {
    for (let j = 0; j < LOOP_SKILLS.length; j++) {
      const sk = LOOP_SKILLS[(i * 5 + k * 7 + j) % LOOP_SKILLS.length];
      if (!own.has(sk)) { own.add(sk); return sk; }
    }
    return 'aim3';
  };
  const a = pick(0); // 2周目からおぼえる技
  const b = pick(1); // 3周目から、怒るとさらに使う技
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
  ricochet: { name: '跳弾', text: '敵の弾が、左右の壁で1回はね返る', color: '#9fffe0' },
  elite: { name: '精鋭', text: 'ザコが全部エリート！少し固いけどコメ3倍', color: '#c77dff' },
  night: { name: '暗闇', text: '敵が暗くて見えにくい（自分のまわりは見える）', color: '#8aa0ff' },
};
export const MOD_FROM = 11;
const MOD_ORDER = ['swarm', 'gold', 'meteor', 'giant', 'speed', 'fever', 'ricochet', 'elite', 'night'];
// ステージ11から1つ、31から2つ、51から3つ…と、くせが重なっていく（最大4つ）
export const modsOf = (stage) => {
  if (stage < MOD_FROM) return [];
  const n = Math.min(4, 1 + Math.floor((stage - MOD_FROM) / 20));
  const out = [];
  for (let k = 0; k < n; k++) {
    const m = MOD_ORDER[(stage - MOD_FROM + k * 4) % MOD_ORDER.length];
    if (!out.includes(m)) out.push(m);
  }
  return out;
};
export const modOf = (stage) => modsOf(stage)[0] || null;

// ---------- ボスの特性（ステージ21から。8ステージごとに1つ増える＝どこまでも強くなる）----------
export const TRAITS = {
  regen: { name: '再生', text: '体力が少しずつ回復する', color: '#5dff7a' },
  shield: { name: 'バリア', text: 'ときどきバリアをはる（そのあいだ弾が効かない）', color: '#9fd3ff' },
  armor: { name: '装甲', text: '弱点の味以外のダメージが半分くらい', color: '#bbbbbb' },
  haste: { name: '速攻', text: '攻撃の間が短い', color: '#ffb347' },
  phase2: { name: '第二形態', text: '倒しても1回だけ復活する', color: '#ff4d6d' },
  summon: { name: '召喚', text: 'ときどき子分を呼ぶ', color: '#ffe14d' },
  guards: { name: '鍋ぶたガード', text: 'まわりを鍋ぶたが回って弾を防ぐ', color: '#cfd8dc' },
  clone: { name: '分身', text: '弾を撃つ分身が2体出てくる', color: '#ff7ef0' },
};
// やさしい順。特性が n 個のステージでは、前から n+2 個の中から選ぶ（はじめは軽い特性、先へ行くほど重い特性も）
const TRAIT_ORDER = ['regen', 'summon', 'haste', 'armor', 'shield', 'guards', 'clone', 'phase2'];
export const TRAIT_FROM = 21;
export function traitsOf(stage) {
  if (stage < TRAIT_FROM) return [];
  const n = Math.min(TRAIT_ORDER.length, 1 + Math.floor((stage - TRAIT_FROM) / 8));
  const pool = TRAIT_ORDER.slice(0, Math.min(TRAIT_ORDER.length, n + 2));
  const out = [];
  for (let k = 0; out.length < n; k++) {
    const t = pool[(stage + k) % pool.length];
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

// ---------- 味方スキル（格納庫でコメを使って買う・レベルを上げる）----------
// unlock: そのステージまで行くと、格納庫で買えるようになる（勝手には強くならない）
// cost: レベルごとの値段（cost[0] が最初に買う値段、cost[1] が Lv2 にする値段…）。数の個数が最大レベル
export const ALLY = [
  { id: 'orbit', name: '回転おにぎり', unlock: 4, cost: [200, 600, 1500, 4000], text: '自分のまわりを回って、敵の弾を消す。レベルで数がふえる' },
  { id: 'guard', name: 'おこげバリア', unlock: 7, cost: [400, 1000, 2500, 5000, 9000], text: '1回だけ攻撃を防ぐ（ちょっと無敵）。時間がたつと また張れる。レベルで早く張れる' },
  { id: 'revenge', name: '反撃のいなほ', unlock: 10, cost: [600, 1500, 3000, 6000, 11000], text: '当たったら、まわりに弾をばらまいて反撃' },
  { id: 'regen', name: 'ぬくもり回復', unlock: 13, cost: [900, 2200, 4500, 8500, 15000], text: 'ときどきHPが1回復する。レベルで回復が早くなる' },
  { id: 'crit', name: '会心の一粒', unlock: 16, cost: [1200, 3000, 6000, 11000, 18000], text: 'ときどき3倍ダメージ。レベルで出やすくなる' },
  { id: 'drone', name: 'ふりかけドローン', unlock: 19, cost: [1800, 4000, 8000, 14000, 22000], text: '追いかけ弾を撃つ小さな味方がつく' },
  { id: 'laser', name: '炊きあげレーザー', unlock: 23, cost: [2800, 6000, 11000, 18000, 28000], text: 'ときどき、まっすぐ上へ太いレーザー' },
  { id: 'steam', name: '湯気フィールド', unlock: 27, cost: [4000, 8000, 14000, 22000, 34000], text: '近くの敵の弾がゆっくりになる' },
  { id: 'bomb', name: '緊急おこげボム', unlock: 31, cost: [5000, 12000, 25000], text: 'やられそうになったら、自動で画面の弾を全部消す（レベルの回数まで）' },
  { id: 'inv', name: '無敵時間アップ', unlock: 35, cost: [6000, 11000, 18000, 28000, 42000], text: '当たったあとの無敵が長くなる' },
  { id: 'lucky', name: '幸運のおむすび', unlock: 40, cost: [7000, 12000, 20000, 32000, 48000], text: 'アイテムと金ピーマンが出やすい' },
];
export const ALLY_BY_ID = Object.fromEntries(ALLY.map((a) => [a.id, a]));
// セーブから、いま持っている味方スキルとレベル { orbit: 2, guard: 1, ... }（持っていないものは入らない）
export function allyOf(save) {
  const out = {};
  for (const a of ALLY) {
    const lv = Math.min(a.cost.length, (save && save.skills && save.skills[a.id]) || 0);
    if (lv > 0) out[a.id] = lv;
  }
  return out;
}
// 次のレベルの値段（もう最大なら null）
export const allyCost = (a, lv) => (lv < a.cost.length ? a.cost[lv] : null);

// ステージの作り
export const STAGE = {
  waves: 10, // ザコの群れの数。このあとボス
  clearBonus: (stage) => 40 + 25 * stage, // クリアしたらもらえるコメ
  waveMaxTime: 7, // 前の群れが残っていても、この秒数で次の群れが来る
  hpGrow: 1.22, // ステージが1上がるごとの敵の固さ
  bossHp: 900, // ステージ1のボスの体力
};
// 敵の固さ：ステージ10までは1.22倍ずつ、11〜20は1.19倍ずつ、21からは1.08倍ずつ（どこまでも上がる。味方は強化と味方スキルで追いつく）
// 21からはボスが「激辛」になって技がふえるので、そのぶん固さは一度 0.8倍にもどしてから上げていく
export const hpScale = (stage) => {
  const a = Math.min(stage, 10) - 1;
  const b = Math.max(0, Math.min(stage, 20) - 10);
  const c = Math.max(0, stage - 20);
  return Math.pow(STAGE.hpGrow, a) * Math.pow(1.19, b) * (c > 0 ? 0.8 * Math.pow(1.08, c) : 1);
};
export const coinValue = (stage) => 1 + Math.floor((stage - 1) * 0.75);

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
  pow: { name: '火力', max: 60, cost: (lv) => 100 * lv, text: '炊きあげパワー。メインの弾が強くなる（Lv5とLv12で弾が増える）' },
  rapid: { name: '連射', max: 15, cost: (lv) => 150 * lv, text: '早炊きモード。弾を撃つ間かくが短くなる' },
  hp: { name: '耐久', max: 8, cost: (lv) => 400 * lv, text: '内釜を厚くする。HPが1ふえる' },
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
  skills: {}, // 買った味方スキルとレベル { orbit: 1, ... }
  slots: ['ume', null], // 左・右に乗る隊員
  vib: true, // 振動 ON/OFF（格納庫で切りかえ）
  sfx: true, // 効果音 ON/OFF
  bgm: true, // BGM ON/OFF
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
