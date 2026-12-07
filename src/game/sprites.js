// キャラの見た目。画像を使わず、四角や丸を組み合わせて描いている
// （新しい部品を入れなくていいように。あとで絵を描いたら assets/game/ に入れて差しかえてOK）
import { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ATTR, CREW_BY_ID } from './data.js';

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
  goldShine: { position: 'absolute', top: 10, left: 8, width: 6, height: 12, borderRadius: 3, backgroundColor: '#fff8c0' },
  pepperStem: { position: 'absolute', top: 0, left: 17, width: 6, height: 9, borderRadius: 2, backgroundColor: '#2f5a1a' },
  carrot: { position: 'absolute', top: 7, left: 6, width: 0, height: 0, borderLeftWidth: 14, borderRightWidth: 14, borderTopWidth: 33, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#ff8c1a' },
  leaf: { position: 'absolute', top: 0, width: 5, height: 11, borderRadius: 3, backgroundColor: '#3ec84a' },
  line: { position: 'absolute', width: 8, height: 1.5, backgroundColor: '#c25e00' },
  eggplant: { position: 'absolute', top: 4, left: 7, width: 26, height: 36, borderRadius: 13, backgroundColor: '#6b2d93', borderWidth: 2, borderColor: '#3b1352' },
  calyx: { position: 'absolute', top: 1, left: 11, width: 18, height: 9, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, backgroundColor: '#2f7d32' },
  cap: { position: 'absolute', top: 2, left: 0, width: 40, height: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#8a5a33', borderWidth: 2, borderColor: '#4a2c14' },
  spot: { position: 'absolute', width: 6, height: 4, borderRadius: 3, backgroundColor: '#f6e7d0' },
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
