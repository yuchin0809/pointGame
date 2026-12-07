// キャラの見た目。画像を使わず、四角や丸を組み合わせて描いている
// （新しい部品を入れなくていいように。あとで絵を描いたら assets/game/ に入れて差しかえてOK）
import { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ATTR, CREW_BY_ID, MODS, LOOP, TRAITS, ALLY, modsOf, loopOf, traitsOf, allyOf } from './data.js';

const INK = '#1b1b1b';

// ---------- 自機：宇宙炊飯器「コメットすいはんき」 ----------
// 大きさ 52x64。まん中が自機の位置
export const Cooker = memo(function Cooker({ flame, hurt }) {
  return (
    <View style={[c.box, hurt && { opacity: 0.4 }]}>
      <View style={[c.flame, flame && c.flameBig]}>
        <View style={c.flameIn} />
      </View>
      <View style={c.body}>
        <View style={c.eyes}>
          <View style={c.eye}><View style={c.shine} /></View>
          <View style={c.eye}><View style={c.shine} /></View>
        </View>
        <View style={c.mouth} />
        <View style={c.panel}><Text style={c.panelText}>炊飯</Text></View>
      </View>
      <View style={c.lid}><View style={c.knob} /></View>
      <View style={c.steam} />
    </View>
  );
});

const c = StyleSheet.create({
  box: { width: 52, height: 64 },
  steam: { position: 'absolute', top: 0, left: 30, width: 4, height: 8, borderRadius: 2, backgroundColor: '#ffffffaa' },
  lid: { position: 'absolute', top: 6, left: 1, width: 50, height: 18, borderRadius: 12, backgroundColor: '#dfe3ea', borderWidth: 2, borderColor: INK },
  knob: { position: 'absolute', top: 3, left: 18, width: 10, height: 5, borderRadius: 3, backgroundColor: '#ff6b6b' },
  body: { position: 'absolute', top: 18, left: 3, width: 46, height: 32, borderRadius: 9, backgroundColor: '#ffffff', borderWidth: 2, borderColor: INK, alignItems: 'center' },
  eyes: { flexDirection: 'row', gap: 12, marginTop: 6 },
  eye: { width: 7, height: 8, borderRadius: 4, backgroundColor: INK },
  shine: { width: 2, height: 2, borderRadius: 1, backgroundColor: '#fff', marginLeft: 4, marginTop: 1 },
  mouth: { width: 8, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#ff6b6b', marginTop: 2 },
  panel: { position: 'absolute', bottom: 2, right: 3, paddingHorizontal: 2, borderRadius: 2, backgroundColor: '#39d98a' },
  panelText: { fontSize: 6, fontWeight: '900', color: '#063' },
  flame: { position: 'absolute', top: 44, left: 16, width: 20, height: 14, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, backgroundColor: '#ff7b00', alignItems: 'center' },
  flameBig: { height: 20 },
  flameIn: { width: 10, height: '70%', borderBottomLeftRadius: 5, borderBottomRightRadius: 5, backgroundColor: '#ffe14d' },
});

// ---------- おにぎり隊員 ----------
// 大きさ 28x28
export const Onigiri = memo(function Onigiri({ id, scale = 1 }) {
  const def = CREW_BY_ID[id];
  return (
    <View style={[o.box, scale !== 1 && { transform: [{ scale }] }]}>
      {id === 'tenmusu' && <View style={o.tail} />}
      <View style={o.rice} />
      <View style={[o.fill, { backgroundColor: def.fill }]} />
      <View style={o.eyes}>
        <View style={o.eye} />
        <View style={o.eye} />
      </View>
      {id === 'ume' && <View style={o.sour} />}
      <View style={[o.nori, id === 'yukari' && { backgroundColor: '#9b4dca' }]} />
    </View>
  );
});

const o = StyleSheet.create({
  box: { width: 28, height: 28, alignItems: 'center' },
  rice: { width: 0, height: 0, borderLeftWidth: 14, borderRightWidth: 14, borderBottomWidth: 25, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#fffdf5', marginTop: 2 },
  fill: { position: 'absolute', top: 9, width: 6, height: 6, borderRadius: 3 },
  eyes: { position: 'absolute', top: 15, flexDirection: 'row', gap: 6 },
  eye: { width: 3, height: 3, borderRadius: 2, backgroundColor: INK },
  sour: { position: 'absolute', top: 12, width: 10, height: 1.5, backgroundColor: INK },
  nori: { position: 'absolute', bottom: 0, width: 14, height: 8, backgroundColor: '#1d2b22', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  tail: { position: 'absolute', top: -6, width: 8, height: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: '#ff6f3c' },
});

// ---------- 野菜星人（敵） ----------
// 大きさ 40x40。boss のときは王冠とヒゲがつく
function Face({ top, brow, sleepy, color = INK }) {
  return (
    <View style={[v.face, { top }]}>
      {brow && <View style={[v.brow, { left: 2, transform: [{ rotate: '20deg' }] }]} />}
      {brow && <View style={[v.brow, { right: 2, transform: [{ rotate: '-20deg' }] }]} />}
      <View style={v.eyes}>
        {sleepy ? <View style={[v.sleepy, { backgroundColor: color }]} /> : <View style={v.eyeW}><View style={v.pupil} /></View>}
        {sleepy ? <View style={[v.sleepy, { backgroundColor: color }]} /> : <View style={v.eyeW}><View style={v.pupil} /></View>}
      </View>
    </View>
  );
}

// ステージ11からの新しいボス・野菜星人の見た目（四角と丸だけで描く。大きさ 40x40）
const B = (st) => <View style={[{ position: 'absolute' }, st]} />;
const NEW_LOOKS = {
  // 大根大将：白くて長い、上に緑の葉
  daikon: () => (<>
    {B({ left: 12, top: -6, width: 7, height: 14, borderRadius: 4, backgroundColor: '#3aa84a', transform: [{ rotate: '-15deg' }] })}
    {B({ left: 21, top: -6, width: 7, height: 14, borderRadius: 4, backgroundColor: '#3aa84a', transform: [{ rotate: '15deg' }] })}
    {B({ left: 8, top: 5, width: 24, height: 35, borderRadius: 12, backgroundColor: '#f7f7f2', borderWidth: 2, borderColor: '#b9b9aa' })}
    <Face top={13} brow />
  </>),
  // ジャガイモ番長：茶色のでこぼこ、芽
  jagaimo: () => (<>
    {B({ left: 2, top: 6, width: 36, height: 30, borderRadius: 14, backgroundColor: '#c8a165', borderWidth: 2, borderColor: '#7d5a2c', transform: [{ rotate: '-8deg' }] })}
    {B({ left: 7, top: 28, width: 4, height: 4, borderRadius: 2, backgroundColor: '#8a6532' })}
    {B({ left: 30, top: 12, width: 4, height: 4, borderRadius: 2, backgroundColor: '#8a6532' })}
    {B({ left: 18, top: 2, width: 5, height: 7, borderRadius: 3, backgroundColor: '#9ad15a' })}
    <Face top={14} brow />
  </>),
  // キャベツ女王：黄緑の丸、葉の重なり
  cabbage: () => (<>
    {B({ left: 1, top: 3, width: 38, height: 35, borderRadius: 18, backgroundColor: '#a6e07a', borderWidth: 2, borderColor: '#5a9a35' })}
    {B({ left: 6, top: 8, width: 28, height: 26, borderRadius: 14, borderWidth: 2, borderColor: '#78b84d' })}
    {B({ left: 19, top: 6, width: 2, height: 28, backgroundColor: '#e8f7d5' })}
    <Face top={15} />
  </>),
  // コーン砲台長：黄色のつぶつぶ、緑の皮
  corn: () => (<>
    {B({ left: 9, top: 2, width: 22, height: 36, borderRadius: 11, backgroundColor: '#ffd23f', borderWidth: 2, borderColor: '#c99a00' })}
    {[[13, 6], [21, 6], [13, 30], [21, 30]].map(([x, y], i) => <View key={i} style={{ position: 'absolute', left: x, top: y, width: 5, height: 4, borderRadius: 2, backgroundColor: '#f0b400' }} />)}
    {B({ left: 2, top: 18, width: 10, height: 22, borderTopRightRadius: 10, backgroundColor: '#5cb85c' })}
    {B({ left: 28, top: 18, width: 10, height: 22, borderTopLeftRadius: 10, backgroundColor: '#5cb85c' })}
    <Face top={14} brow />
  </>),
  // ニンニク魔王：白い玉、とがった頭、うす紫のすじ
  garlic: () => (<>
    {B({ left: 16, top: -2, width: 8, height: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: '#e9e2d0' })}
    {B({ left: 2, top: 8, width: 36, height: 30, borderRadius: 15, backgroundColor: '#faf6ea', borderWidth: 2, borderColor: '#b8a98a' })}
    {B({ left: 12, top: 10, width: 2, height: 26, backgroundColor: '#d8c6e8' })}
    {B({ left: 26, top: 10, width: 2, height: 26, backgroundColor: '#d8c6e8' })}
    <Face top={18} brow />
  </>),
  // オクラ忍者：緑の五角形っぽい星、黒いはちまき
  okra: () => (<>
    {B({ left: 4, top: 4, width: 32, height: 34, borderRadius: 8, backgroundColor: '#4caf50', borderWidth: 2, borderColor: '#2e7d32', transform: [{ rotate: '45deg' }] })}
    {B({ left: 2, top: 13, width: 36, height: 6, backgroundColor: '#222' })}
    {B({ left: 33, top: 12, width: 8, height: 4, backgroundColor: '#222', transform: [{ rotate: '25deg' }] })}
    <Face top={13} brow color="#fff" />
  </>),
  // パプリカ姫：赤・黄・オレンジのまる、小さいティアラ
  paprika: () => (<>
    {B({ left: 2, top: 6, width: 18, height: 32, borderRadius: 9, backgroundColor: '#ff3b3b' })}
    {B({ left: 11, top: 6, width: 18, height: 32, borderRadius: 9, backgroundColor: '#ff9f1c' })}
    {B({ left: 20, top: 6, width: 18, height: 32, borderRadius: 9, backgroundColor: '#ffd23f' })}
    {B({ left: 16, top: 0, width: 8, height: 8, borderRadius: 2, backgroundColor: '#2f9e44' })}
    <Face top={16} />
  </>),
  // アスパラ騎士：細長い緑、とがった穂先、銀のよろい
  asparagus: () => (<>
    {B({ left: 14, top: -4, width: 12, height: 14, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: '#5e9b3a' })}
    {B({ left: 12, top: 6, width: 16, height: 34, borderRadius: 6, backgroundColor: '#7cc251', borderWidth: 2, borderColor: '#4a7f2b' })}
    {B({ left: 8, top: 26, width: 24, height: 8, borderRadius: 3, backgroundColor: '#cfd8dc', borderWidth: 1, borderColor: '#90a4ae' })}
    <Face top={12} brow />
  </>),
  // ゴボウ仙人：こげ茶の細長い根、白いあごひげ
  gobou: () => (<>
    {B({ left: 13, top: 0, width: 14, height: 40, borderRadius: 7, backgroundColor: '#8d6e4f', borderWidth: 2, borderColor: '#5a4330' })}
    {B({ left: 14, top: 24, width: 12, height: 14, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, backgroundColor: '#f5f5f5' })}
    <Face top={12} sleepy color="#fff" />
  </>),
  // 白菜大帝：白い根元と緑の葉が重なる
  hakusai: () => (<>
    {B({ left: 3, top: 0, width: 34, height: 22, borderTopLeftRadius: 17, borderTopRightRadius: 17, backgroundColor: '#8bc34a', borderWidth: 2, borderColor: '#558b2f' })}
    {B({ left: 5, top: 14, width: 30, height: 26, borderBottomLeftRadius: 12, borderBottomRightRadius: 12, backgroundColor: '#fbfbf2', borderWidth: 2, borderColor: '#c5c5b0' })}
    {B({ left: 19, top: 16, width: 2, height: 22, backgroundColor: '#e0e0cc' })}
    <Face top={18} brow />
  </>),
  // キュウリ星人（回復役）：細長い緑、白い十字
  kyuri: () => (<>
    {B({ left: 10, top: 1, width: 20, height: 38, borderRadius: 10, backgroundColor: '#2e8b57', borderWidth: 2, borderColor: '#1b5e3a' })}
    {B({ left: 17, top: 26, width: 6, height: 10, backgroundColor: '#fff' })}
    {B({ left: 15, top: 28, width: 10, height: 6, backgroundColor: '#fff' })}
    <Face top={10} />
  </>),
  // ミニトマト星人（倒すと爆発）：小さい赤、導火線
  minitomato: () => (<>
    {B({ left: 7, top: 9, width: 26, height: 26, borderRadius: 13, backgroundColor: '#ff3b30', borderWidth: 2, borderColor: '#a3140c' })}
    {B({ left: 19, top: 1, width: 2, height: 9, backgroundColor: '#5d4037' })}
    {B({ left: 17, top: -2, width: 6, height: 6, borderRadius: 3, backgroundColor: '#ffb300' })}
    <Face top={15} brow />
  </>),
  // エダマメ星人（分かれる）：緑のさや、豆が3つ
  edamame: () => (<>
    {B({ left: 2, top: 10, width: 36, height: 20, borderRadius: 10, backgroundColor: '#7cb342', borderWidth: 2, borderColor: '#4f7a28' })}
    {[6, 16, 26].map((x, i) => <View key={i} style={{ position: 'absolute', left: x, top: 14, width: 9, height: 12, borderRadius: 5, backgroundColor: '#9ccc65' }} />)}
    <Face top={13} />
  </>),
  // トウガラシ星人（ねらい撃ち）：まっ赤で細くとがる
  togarashi: () => (<>
    {B({ left: 16, top: 0, width: 8, height: 6, borderRadius: 2, backgroundColor: '#2f9e44' })}
    {B({ left: 11, top: 4, width: 18, height: 34, borderTopLeftRadius: 9, borderTopRightRadius: 9, borderBottomLeftRadius: 2, borderBottomRightRadius: 16, backgroundColor: '#e53935', borderWidth: 2, borderColor: '#8e0000' })}
    <Face top={10} brow />
  </>),
  // モヤシ星人（消える）：白くてひょろひょろ
  moyashi: () => (<>
    {B({ left: 17, top: 6, width: 6, height: 34, borderRadius: 3, backgroundColor: '#fffde7' })}
    {B({ left: 11, top: 0, width: 18, height: 14, borderRadius: 9, backgroundColor: '#fff59d', borderWidth: 1, borderColor: '#c0b65a' })}
    <Face top={2} sleepy />
  </>),
  // グリーンピース星人（はね返る弾）：まるい豆が3つ並ぶ
  greenpea: () => (<>
    {[[2, 12], [14, 8], [26, 12]].map(([x, y], i) => <View key={i} style={{ position: 'absolute', left: x, top: y, width: 13, height: 13, borderRadius: 7, backgroundColor: '#66bb6a', borderWidth: 1.5, borderColor: '#2e7d32' }} />)}
    <Face top={22} />
  </>),
  // 鍋ぶたガード（ボスの特性）：灰色のふた、上に取っ手
  guard: () => (<>
    {B({ left: 2, top: 12, width: 36, height: 18, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#b0bec5', borderWidth: 2, borderColor: '#607d8b' })}
    {B({ left: 15, top: 6, width: 10, height: 7, borderRadius: 3, backgroundColor: '#455a64' })}
  </>),
};

// ふりかけドローン（味方スキル）：小さいふりかけの容器にプロペラ
export const Drone = memo(function Drone({ t }) {
  return (
    <View style={{ width: 24, height: 26 }}>
      <View style={{ position: 'absolute', left: 2, top: 0, width: 20, height: 3, borderRadius: 2, backgroundColor: '#ddd', transform: [{ scaleX: Math.abs(Math.cos(t * 30)) }] }} />
      <View style={{ position: 'absolute', left: 4, top: 5, width: 16, height: 20, borderRadius: 4, backgroundColor: '#ffe600', borderWidth: 2, borderColor: '#b8a000', alignItems: 'center' }}>
        <Text style={{ fontSize: 9, fontWeight: '900', color: '#5d4037' }}>ふ</Text>
      </View>
    </View>
  );
});

export const Veggie = memo(function Veggie({ type, boss }) {
  let body;
  if (type === 'pepper') {
    body = (
      <>
        <View style={v.pepperStem} />
        <View style={v.pepper} />
        <Face top={12} brow />
      </>
    );
  } else if (type === 'gold') {
    // 金ピーマン（めったに来ない。倒すとコメざくざく）
    body = (
      <>
        <View style={[v.pepperStem, { backgroundColor: '#9a6b00' }]} />
        <View style={[v.pepper, { backgroundColor: '#ffd400', borderColor: '#b8860b' }]} />
        <View style={v.goldShine} />
        <Face top={12} brow />
      </>
    );
  } else if (type === 'tomato') {
    // トマト男爵：まっ赤でまんまる、頭に緑のヘタ
    body = (
      <>
        <View style={v.tomato} />
        <View style={[v.calyxLeaf, { left: 12, transform: [{ rotate: '-35deg' }] }]} />
        <View style={[v.calyxLeaf, { left: 17 }]} />
        <View style={[v.calyxLeaf, { left: 22, transform: [{ rotate: '35deg' }] }]} />
        <View style={v.tomatoShine} />
        <Face top={16} brow />
      </>
    );
  } else if (type === 'onion') {
    // タマネギ伯爵：茶色の皮、とがった頭、いつも涙目
    body = (
      <>
        <View style={v.onionTip} />
        <View style={v.onion} />
        <View style={[v.onionLine, { left: 13 }]} />
        <View style={[v.onionLine, { left: 26 }]} />
        <Face top={18} sleepy />
        <View style={[v.tear, { left: 11 }]} />
        <View style={[v.tear, { left: 26 }]} />
      </>
    );
  } else if (type === 'negi') {
    // 長ネギ将校：下が白、上が緑の長い葉っぱ
    body = (
      <>
        <View style={[v.negiLeaf, { left: 11, transform: [{ rotate: '-8deg' }] }]} />
        <View style={[v.negiLeaf, { left: 20, transform: [{ rotate: '8deg' }] }]} />
        <View style={v.negiWhite} />
        <Face top={22} brow />
      </>
    );
  } else if (type === 'celery') {
    // セロリ大佐：うす緑のスジスジの茎が3本、上に葉っぱ
    body = (
      <>
        <View style={[v.celeryLeaf, { left: 6 }]} />
        <View style={[v.celeryLeaf, { left: 16, top: -2 }]} />
        <View style={[v.celeryLeaf, { left: 26 }]} />
        <View style={[v.celery, { left: 6 }]} />
        <View style={[v.celery, { left: 15 }]} />
        <View style={[v.celery, { left: 24 }]} />
        <Face top={18} brow />
      </>
    );
  } else if (type === 'goya') {
    // ゴーヤ帝王：細長い緑、イボイボ
    body = (
      <>
        <View style={v.goya} />
        {[[12, 6], [24, 8], [11, 28], [25, 30], [18, 33]].map(([x, y], i) => (
          <View key={i} style={[v.bump, { left: x, top: y }]} />
        ))}
        <Face top={13} brow />
      </>
    );
  } else if (type === 'carrot') {
    body = (
      <>
        <View style={[v.leaf, { left: 12, transform: [{ rotate: '-25deg' }] }]} />
        <View style={[v.leaf, { left: 17 }]} />
        <View style={[v.leaf, { left: 22, transform: [{ rotate: '25deg' }] }]} />
        <View style={v.carrot} />
        <View style={[v.line, { top: 22, left: 15 }]} />
        <Face top={10} brow />
      </>
    );
  } else if (type === 'eggplant') {
    body = (
      <>
        <View style={v.eggplant} />
        <View style={v.calyx} />
        <Face top={16} sleepy color="#fff" />
      </>
    );
  } else if (NEW_LOOKS[type]) {
    body = NEW_LOOKS[type]();
  } else if (type === 'kabocha') {
    // カボチャ星人（ステージ11から）：横に広いオレンジ、たてのスジとヘタ。固いけどコメざくざく
    body = (
      <>
        <View style={v.kabochaStem} />
        <View style={v.kabocha} />
        <View style={[v.kabochaLine, { left: 13 }]} />
        <View style={[v.kabochaLine, { left: 25 }]} />
        <Face top={16} brow />
      </>
    );
  } else if (type === 'renkon') {
    // レンコン星人（ステージ13から）：うすい茶色の輪切り、穴がいっぱい。3方向に撃つ
    body = (
      <>
        <View style={v.renkon} />
        {[[9, 8], [22, 7], [6, 22], [26, 23], [16, 28]].map(([x, y], i) => (
          <View key={i} style={[v.hole, { left: x, top: y }]} />
        ))}
        <Face top={14} />
      </>
    );
  } else if (type === 'meteor') {
    // 隕石（「流星群」のステージ）：灰色のごつごつ岩、うしろに火
    return (
      <View style={v.box}>
        <View style={v.meteorFire} />
        <View style={v.meteor} />
        <View style={[v.crater, { left: 10, top: 10 }]} />
        <View style={[v.crater, { left: 22, top: 20, width: 8, height: 8 }]} />
        <View style={[v.crater, { left: 12, top: 25, width: 5, height: 5 }]} />
      </View>
    );
  } else if (type === 'shiitake') {
    body = (
      <>
        <View style={v.stem} />
        <View style={v.cap} />
        <View style={[v.spot, { left: 10, top: 9 }]} />
        <View style={[v.spot, { left: 24, top: 7 }]} />
        <Face top={22} />
      </>
    );
  } else {
    body = (
      <>
        <View style={v.brocStem} />
        <View style={[v.floret, { left: 2, top: 8 }]} />
        <View style={[v.floret, { left: 20, top: 8 }]} />
        <View style={[v.floret, { left: 10, top: 1 }]} />
        <View style={[v.floret, { left: 11, top: 12 }]} />
        <Face top={14} brow />
      </>
    );
  }
  return (
    <View style={v.box}>
      {body}
      {boss && (
        <>
          <View style={v.crown}>
            <View style={v.crownTip} />
            <View style={v.crownTip} />
            <View style={v.crownTip} />
          </View>
          <View style={v.mustache}>
            <View style={[v.mus, { transform: [{ rotate: '15deg' }] }]} />
            <View style={[v.mus, { transform: [{ rotate: '-15deg' }] }]} />
          </View>
        </>
      )}
    </View>
  );
});

const v = StyleSheet.create({
  box: { width: 40, height: 40 },
  face: { position: 'absolute', left: 8, width: 24, height: 12 },
  eyes: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: 3 },
  eyeW: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pupil: { width: 4, height: 4, borderRadius: 2, backgroundColor: INK },
  sleepy: { width: 8, height: 2, borderRadius: 1, marginTop: 3 },
  brow: { position: 'absolute', top: 0, width: 9, height: 2.5, backgroundColor: INK },
  pepper: { position: 'absolute', top: 6, left: 3, width: 34, height: 30, borderRadius: 13, backgroundColor: '#35b33c', borderWidth: 2, borderColor: '#17661c' },
  tomato: { position: 'absolute', top: 6, left: 3, width: 34, height: 32, borderRadius: 16, backgroundColor: '#ff3b30', borderWidth: 2, borderColor: '#a3140c' },
  tomatoShine: { position: 'absolute', top: 11, left: 8, width: 5, height: 8, borderRadius: 3, backgroundColor: '#ffb3ad' },
  calyxLeaf: { position: 'absolute', top: 2, width: 6, height: 9, borderRadius: 3, backgroundColor: '#2f9e44' },
  onion: { position: 'absolute', top: 8, left: 4, width: 32, height: 31, borderRadius: 16, backgroundColor: '#e3b778', borderWidth: 2, borderColor: '#9a6a2e' },
  onionTip: { position: 'absolute', top: 0, left: 14, width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderBottomWidth: 11, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#c9954f' },
  onionLine: { position: 'absolute', top: 11, width: 1.5, height: 24, backgroundColor: '#b8874a' },
  tear: { position: 'absolute', top: 27, width: 4, height: 6, borderRadius: 2, backgroundColor: '#7fd3ff' },
  negiLeaf: { position: 'absolute', top: 0, width: 9, height: 24, borderRadius: 5, backgroundColor: '#3fae49', borderWidth: 1.5, borderColor: '#1f6b27' },
  negiWhite: { position: 'absolute', top: 18, left: 11, width: 18, height: 22, borderRadius: 7, backgroundColor: '#fbfff2', borderWidth: 2, borderColor: '#a9c79a' },
  celery: { position: 'absolute', top: 12, width: 10, height: 28, borderRadius: 4, backgroundColor: '#b5e48c', borderWidth: 1.5, borderColor: '#6a9e35' },
  celeryLeaf: { position: 'absolute', top: 2, width: 10, height: 12, borderRadius: 6, backgroundColor: '#52b33f' },
  goya: { position: 'absolute', top: 1, left: 8, width: 24, height: 39, borderRadius: 12, backgroundColor: '#3c9d3c', borderWidth: 2, borderColor: '#1d5c1d' },
  bump: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: '#2a7a2a' },
  goldShine: { position: 'absolute', top: 10, left: 8, width: 6, height: 12, borderRadius: 3, backgroundColor: '#fff8c0' },
  pepperStem: { position: 'absolute', top: 0, left: 17, width: 6, height: 9, borderRadius: 2, backgroundColor: '#2f5a1a' },
  carrot: { position: 'absolute', top: 7, left: 6, width: 0, height: 0, borderLeftWidth: 14, borderRightWidth: 14, borderTopWidth: 33, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#ff8c1a' },
  leaf: { position: 'absolute', top: 0, width: 5, height: 11, borderRadius: 3, backgroundColor: '#3ec84a' },
  line: { position: 'absolute', width: 8, height: 1.5, backgroundColor: '#c25e00' },
  eggplant: { position: 'absolute', top: 4, left: 7, width: 26, height: 36, borderRadius: 13, backgroundColor: '#6b2d93', borderWidth: 2, borderColor: '#3b1352' },
  calyx: { position: 'absolute', top: 1, left: 11, width: 18, height: 9, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: '#2f7d32' },
  cap: { position: 'absolute', top: 2, left: 0, width: 40, height: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#8a5a33', borderWidth: 2, borderColor: '#4a2c14' },
  spot: { position: 'absolute', width: 6, height: 4, borderRadius: 3, backgroundColor: '#f6e7d0' },
  kabocha: { position: 'absolute', top: 7, left: 0, width: 40, height: 30, borderRadius: 15, backgroundColor: '#ff8c1a', borderWidth: 2, borderColor: '#a34f00' },
  kabochaLine: { position: 'absolute', top: 9, width: 2, height: 26, borderRadius: 1, backgroundColor: '#c96400' },
  kabochaStem: { position: 'absolute', top: 1, left: 17, width: 6, height: 9, borderRadius: 2, backgroundColor: '#4f7a28' },
  renkon: { position: 'absolute', top: 2, left: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: '#f1dcb6', borderWidth: 2, borderColor: '#a8865a' },
  hole: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#b89466' },
  meteor: { position: 'absolute', top: 4, left: 4, width: 32, height: 32, borderRadius: 13, backgroundColor: '#8a8a99', borderWidth: 3, borderColor: '#4d4d5c' },
  crater: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#5f5f6e' },
  meteorFire: { position: 'absolute', top: -14, left: 8, width: 24, height: 30, borderRadius: 12, backgroundColor: '#ff9f1c', opacity: 0.7 },
  stem: { position: 'absolute', top: 18, left: 11, width: 18, height: 20, borderRadius: 6, backgroundColor: '#f1e0c5', borderWidth: 2, borderColor: '#b9a07a' },
  floret: { position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: '#2e9d3f', borderWidth: 2, borderColor: '#14571f' },
  brocStem: { position: 'absolute', top: 24, left: 14, width: 12, height: 15, borderRadius: 4, backgroundColor: '#a6d96a' },
  crown: { position: 'absolute', top: -9, left: 11, width: 18, height: 7, backgroundColor: '#ffd400', flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderColor: '#9a7b00' },
  crownTip: { width: 4, height: 5, marginTop: -5, backgroundColor: '#ffd400' },
  mustache: { position: 'absolute', top: 26, left: 9, width: 22, flexDirection: 'row', justifyContent: 'center' },
  mus: { width: 11, height: 3, borderRadius: 2, backgroundColor: INK },
});

// ---------- 小物 ----------
export const Coin = memo(function Coin() {
  return (
    <View style={m.coin}>
      <Text style={m.coinText}>米</Text>
    </View>
  );
});

export const Item = memo(function Item({ kind }) {
  return kind === 'furikake' ? (
    <View style={m.furikake}><Text style={m.itemText}>ふ</Text></View>
  ) : (
    <View style={m.tea}><Text style={[m.itemText, { color: '#fff' }]}>茶</Text></View>
  );
});

// 味（属性）の小さい札
// ステージ11からの「何周目か」「ステージのくせ」「ボスの特性」と、そのステージの「味方スキル」の札（格納庫・つづけて出撃の画面で使う）
export function StageTags({ stage }) {
  const mods = modsOf(stage);
  const loop = LOOP[Math.min(loopOf(stage), LOOP.length - 1)];
  const traits = traitsOf(stage);
  const ally = allyOf(stage);
  const next = ALLY.find((a) => a.unlock > stage);
  const skills = ALLY.filter((a) => ally[a.id]);
  return (
    <View style={{ gap: 3 }}>
      {loop && <Text style={[tg.loop, { backgroundColor: loop.aura === 'rainbow' ? '#ff4fd8' : loop.aura }]}>{loop.label}：ボスが「{loop.prefix}」になって 新しい技をおぼえた！</Text>}
      {mods.map((k) => (
        <Text key={k} style={[tg.mod, { borderColor: MODS[k].color }]}>
          <Text style={{ color: MODS[k].color, fontWeight: '900' }}>くせ：{MODS[k].name}　</Text>
          {MODS[k].text}
        </Text>
      ))}
      {traits.length > 0 && (
        <View style={tg.row}>
          <Text style={tg.head}>ボスの特性 </Text>
          {traits.map((t) => <Text key={t} style={[tg.chip, { borderColor: TRAITS[t].color, color: TRAITS[t].color }]}>{TRAITS[t].name}</Text>)}
        </View>
      )}
      {(skills.length > 0 || next) && (
        <View style={tg.row}>
          <Text style={tg.head}>味方スキル </Text>
          {skills.map((a) => <Text key={a.id} style={[tg.chip, tg.ally]}>{a.name} Lv{ally[a.id]}</Text>)}
          {next && <Text style={tg.next}>（ステージ{next.unlock}で「{next.name}」）</Text>}
        </View>
      )}
    </View>
  );
}
const tg = StyleSheet.create({
  loop: { color: '#fff', fontSize: 11, fontWeight: '900', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', alignSelf: 'flex-start' },
  mod: { color: '#fff', fontSize: 12, fontWeight: '700', borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3, backgroundColor: '#00000044' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3 },
  head: { color: '#ddd', fontSize: 11, fontWeight: '800' },
  chip: { fontSize: 10, fontWeight: '900', borderWidth: 1, borderRadius: 5, paddingHorizontal: 4, paddingVertical: 1, overflow: 'hidden' },
  ally: { color: '#7dffb3', borderColor: '#7dffb3' },
  next: { color: '#aaa', fontSize: 10 },
});

export function AttrChip({ attr, small }) {
  const a = ATTR[attr];
  return (
    <View style={[m.chip, { backgroundColor: a.color }, small && { paddingHorizontal: 4 }]}>
      <Text style={[m.chipText, small && { fontSize: 10 }]}>{a.name}</Text>
    </View>
  );
}

const m = StyleSheet.create({
  coin: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#ffd23f', borderWidth: 1.5, borderColor: '#b88a00', alignItems: 'center', justifyContent: 'center' },
  coinText: { fontSize: 9, fontWeight: '900', color: '#7a5600', lineHeight: 11 },
  furikake: { width: 22, height: 26, borderRadius: 3, backgroundColor: '#ffe600', borderWidth: 2, borderColor: '#2f7d32', alignItems: 'center', justifyContent: 'center' },
  tea: { width: 24, height: 22, borderBottomLeftRadius: 10, borderBottomRightRadius: 10, borderRadius: 3, backgroundColor: '#3a9d5d', borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  itemText: { fontSize: 12, fontWeight: '900', color: '#2f7d32' },
  chip: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, alignSelf: 'flex-start' },
  chipText: { fontSize: 11, fontWeight: '800', color: '#fff' },
});
