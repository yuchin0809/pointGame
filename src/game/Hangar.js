// 格納庫（出撃前の画面）：ステージえらび・隊員の編成・強化・味方スキル
// ※ 画面の下には広告バナーが出るので、大事なボタン（出撃）は上のほうに置いている
import { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { CREW, CREW_BY_ID, UPGRADES, SKILL_TEXT, CREW_MAX_LV, crewLvCost, bossOf, ALLY, allyCost } from './data.js';
import { Cooker, Onigiri, Veggie, AttrChip, StageTags } from './sprites.js';
import { sfx } from './sound.js';

export default function Hangar({ save, stage, setStage, onChange, onStart }) {
  const [slot, setSlot] = useState(0); // いま選んでいる席（0=左, 1=右）
  const boss = bossOf(stage);

  const pay = (cost, fn) => {
    if (save.coins < cost) return;
    const s = structuredClone(save);
    s.coins -= cost;
    fn(s);
    onChange(s);
    sfx('buy'); // チャリン
  };

  const ride = (id) => {
    const s = structuredClone(save);
    const other = 1 - slot;
    if (s.slots[other] === id) s.slots[other] = s.slots[slot]; // となりの席にいたら入れかえ
    s.slots[slot] = id;
    onChange(s);
    setSlot(other);
  };

  const getOff = (i) => {
    const s = structuredClone(save);
    s.slots[i] = null;
    onChange(s);
  };

  return (
    <ScrollView style={h.root} contentContainerStyle={h.content}>
      <View style={h.titleBox}>
        <Text style={h.title}>コメット</Text>
        <Text style={[h.title, h.title2]}>すいはんき</Text>
        <Text style={h.sub}>〜 野菜星人から 銀河の食卓を守れ 〜</Text>
      </View>
      <Text style={h.coins}>米 {save.coins} コメ　　ハイスコア {save.best}点</Text>
      {/* 振動・効果音・BGM の ON/OFF */}
      <View style={h.toggles}>
        {[['vib', '振動'], ['sfx', '効果音'], ['bgm', 'BGM']].map(([k, label]) => (
          <Pressable key={k} style={[h.vib, save[k] === false && h.toggleOff]} hitSlop={6} onPress={() => onChange({ ...save, [k]: save[k] === false })}>
            <Text style={h.vibText}>{label} {save[k] === false ? 'OFF' : 'ON'}</Text>
          </Pressable>
        ))}
      </View>

      {/* ステージとボス */}
      <View style={h.card}>
        <View style={h.stageRow}>
          <Pressable style={[h.arrow, stage <= 1 && h.off]} disabled={stage <= 1} onPress={() => setStage(stage - 1)}>
            <Text style={h.arrowText}>◀</Text>
          </Pressable>
          <Text style={h.stageText}>ステージ {stage}</Text>
          <Pressable style={[h.arrow, stage >= save.maxStage && h.off]} disabled={stage >= save.maxStage} onPress={() => setStage(stage + 1)}>
            <Text style={h.arrowText}>▶</Text>
          </Pressable>
        </View>
        <View style={h.bossRow}>
          <View style={h.bossIcon}><Veggie type={boss.type} boss /></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={h.bossName}>ボス：{boss.name}</Text>
            <View style={h.row}>
              <Text style={h.small}>弱点の味 </Text>
              <AttrChip attr={boss.weak} />
            </View>
            <Text style={h.small}>「{boss.line}」</Text>
          </View>
        </View>
        <StageTags stage={stage} save={save} />
      </View>

      <Pressable style={({ pressed }) => [h.go, pressed && { transform: [{ scale: 0.97 }] }]} onPress={onStart}>
        <Text style={h.goText}>▶ 出撃する！</Text>
      </Pressable>

      {/* 編成 */}
      <View style={h.card}>
        <Text style={h.head}>編成（炊飯器の左右に乗る）</Text>
        <View style={h.slots}>
          {[0, 1].map((i) => {
            const id = save.slots[i];
            return (
              <Pressable key={i} style={[h.slot, slot === i && h.slotOn]} onPress={() => setSlot(i)}>
                <Text style={h.small}>{i === 0 ? '左の席' : '右の席'}</Text>
                {id ? <Onigiri id={id} scale={1.4} /> : <Text style={h.empty}>あき</Text>}
                <Text style={h.slotName}>{id ? `${CREW_BY_ID[id].name} Lv${save.crew[id]}` : '―'}</Text>
                {id && (
                  <Pressable onPress={() => getOff(i)} hitSlop={8}>
                    <Text style={h.link}>おろす</Text>
                  </Pressable>
                )}
              </Pressable>
            );
          })}
          <View style={h.cookerBox}><Cooker flame /></View>
        </View>
        <Text style={h.small}>席をえらんでから、下の隊員の「乗せる」を押してね。ボスの弱点の味の隊員は、ボスに2倍のダメージ！</Text>
      </View>

      {/* 隊員 */}
      <Text style={h.section}>おにぎり隊員</Text>
      <View style={h.grid}>
        {CREW.map((c) => {
          const lv = save.crew[c.id];
          const owned = !!lv;
          const good = c.attr === boss.weak;
          return (
            <View key={c.id} style={[h.crew, !owned && h.locked]}>
              <View style={h.row}>
                <Onigiri id={c.id} scale={1.2} />
                <View style={{ marginLeft: 8, flex: 1 }}>
                  <Text style={h.crewName}>{c.name}{owned ? ` Lv${lv}` : ''}</Text>
                  <AttrChip attr={c.attr} small />
                </View>
              </View>
              <Text style={h.tiny}>{c.text}</Text>
              {c.skill && <Text style={h.skill}>★ {SKILL_TEXT[c.skill]}</Text>}
              {good && <Text style={h.good}>◎ 次のボスの弱点！</Text>}
              {!owned ? (
                <Btn label={`仲間にする ${c.cost}コメ`} disabled={save.coins < c.cost} onPress={() => pay(c.cost, (s) => { s.crew[c.id] = 1; })} />
              ) : (
                <View style={h.btnRow}>
                  <Btn label={save.slots.includes(c.id) ? '乗ってる' : '乗せる'} disabled={save.slots[slot] === c.id} onPress={() => ride(c.id)} />
                  {lv < CREW_MAX_LV ? (
                    <Btn label={`Lv↑ ${crewLvCost(lv)}`} disabled={save.coins < crewLvCost(lv)} onPress={() => pay(crewLvCost(lv), (s) => { s.crew[c.id] += 1; })} />
                  ) : (
                    <Text style={h.small}>MAX</Text>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* 炊飯器の強化 */}
      <Text style={h.section}>炊飯器を強化</Text>
      <View style={h.card}>
        {Object.entries(UPGRADES).map(([k, u]) => {
          const lv = save.upg[k];
          const max = lv >= u.max;
          return (
            <View key={k} style={h.upRow}>
              <View style={{ flex: 1 }}>
                <Text style={h.crewName}>{u.name} Lv{lv}{max ? '（MAX）' : ''}</Text>
                <Text style={h.tiny}>{u.text}</Text>
              </View>
              {!max && <Btn label={`強化 ${u.cost(lv)}コメ`} disabled={save.coins < u.cost(lv)} onPress={() => pay(u.cost(lv), (s) => { s.upg[k] += 1; })} />}
            </View>
          );
        })}
      </View>

      {/* 味方スキル（ステージを進めると、買えるものがふえる） */}
      <Text style={h.section}>味方スキル</Text>
      <View style={h.card}>
        <Text style={h.small}>コメで買うと、次の出撃から使える。ステージを進めると、買えるスキルがふえるよ</Text>
        {ALLY.filter((a, i) => a.unlock <= save.maxStage || i === ALLY.findIndex((b) => b.unlock > save.maxStage)).map((a) => {
          const lv = (save.skills && save.skills[a.id]) || 0;
          const open = a.unlock <= save.maxStage;
          const cost = allyCost(a, lv);
          return (
            <View key={a.id} style={[h.upRow, !open && h.locked]}>
              <View style={{ flex: 1 }}>
                <Text style={h.crewName}>
                  {a.name}{lv ? ` Lv${lv}/${a.cost.length}` : ''}{cost == null ? '（MAX）' : ''}
                  {open && !lv && <Text style={h.newTag}>  NEW</Text>}
                </Text>
                <Text style={h.tiny}>{a.text}</Text>
              </View>
              {!open ? (
                <Text style={h.small}>ステージ{a.unlock}で{'\n'}買えるようになる</Text>
              ) : cost != null && (
                <Btn label={`${lv ? 'Lv↑' : '買う'} ${cost}コメ`} disabled={save.coins < cost}
                  onPress={() => pay(cost, (s) => { s.skills = { ...s.skills, [a.id]: lv + 1 }; })} />
              )}
            </View>
          );
        })}
      </View>

      <View style={h.card}>
        <Text style={h.head}>遊び方</Text>
        <Text style={h.small}>・画面を押したまま左右にスライドして動く。弾は自動で出る{'\n'}・野菜星人の弾と体当たりに注意。HPが0になると保温モード（ゲームオーバー）{'\n'}・倒すと「コメ」が落ちる。近くを通ると拾える{'\n'}・「ふ」はふりかけ（しばらく弾がふえる）、「茶」はHP回復{'\n'}・10の群れをこえるとボス。倒すと次のステージへ{'\n'}・ステージを進めると、格納庫で「味方スキル」がコメで買えるようになる</Text>
      </View>
    </ScrollView>
  );
}

function Btn({ label, onPress, disabled }) {
  return (
    <Pressable style={[h.btn, disabled && h.off]} disabled={disabled} onPress={onPress}>
      <Text style={h.btnText}>{label}</Text>
    </Pressable>
  );
}

const h = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#140a33' },
  content: { padding: 14, paddingBottom: 90, gap: 12 },
  titleBox: { alignItems: 'center', marginTop: 4, transform: [{ rotate: '-3deg' }] },
  title: { fontSize: 38, fontWeight: '900', color: '#ffe14d', textShadowColor: '#ff2e9a', textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 1, letterSpacing: 2 },
  title2: { color: '#7dffb3', marginTop: -8, fontSize: 34, transform: [{ rotate: '4deg' }], textShadowColor: '#3a2cff' },
  sub: { color: '#fff', fontSize: 12, marginTop: 2 },
  coins: { color: '#ffd23f', fontWeight: '800', textAlign: 'center' },
  vib: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#ffffff44' },
  toggles: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  toggleOff: { opacity: 0.5 },
  vibText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  card: { backgroundColor: '#ffffff12', borderRadius: 14, padding: 12, gap: 8, borderWidth: 1, borderColor: '#ffffff22' },
  row: { flexDirection: 'row', alignItems: 'center' },
  stageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 44, height: 40, borderRadius: 10, backgroundColor: '#ffffff22', alignItems: 'center', justifyContent: 'center' },
  arrowText: { color: '#fff', fontSize: 18 },
  stageText: { color: '#fff', fontSize: 22, fontWeight: '900' },
  bossRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bossIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', transform: [{ scale: 1.4 }] },
  bossName: { color: '#fff', fontSize: 15, fontWeight: '800' },
  go: { backgroundColor: '#ffe14d', borderRadius: 16, paddingVertical: 16, alignItems: 'center', borderBottomWidth: 5, borderColor: '#d19a00' },
  goText: { fontSize: 22, fontWeight: '900', color: '#3a1d00' },
  head: { color: '#fff', fontSize: 15, fontWeight: '900' },
  section: { color: '#fff', fontSize: 16, fontWeight: '900', marginTop: 4 },
  slots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  slot: { width: 104, alignItems: 'center', gap: 6, paddingVertical: 8, borderRadius: 12, borderWidth: 2, borderColor: '#ffffff22' },
  slotOn: { borderColor: '#ffe14d', backgroundColor: '#ffe14d18' },
  cookerBox: { position: 'absolute', left: '50%', marginLeft: -26 },
  empty: { color: '#ffffff66', height: 39, lineHeight: 39 },
  slotName: { color: '#fff', fontWeight: '800', fontSize: 13 },
  link: { color: '#9fd3ff', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  crew: { width: '48%', flexGrow: 1, backgroundColor: '#ffffff12', borderRadius: 12, padding: 10, gap: 6 },
  locked: { opacity: 0.75 },
  newTag: { color: '#7dffb3', fontSize: 11, fontWeight: '900' },
  crewName: { color: '#fff', fontWeight: '900', fontSize: 14 },
  tiny: { color: '#ddd', fontSize: 11 },
  small: { color: '#ddd', fontSize: 12 },
  skill: { color: '#ffd23f', fontSize: 11, fontWeight: '700' },
  good: { color: '#7dffb3', fontSize: 11, fontWeight: '900' },
  btnRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  btn: { backgroundColor: '#ff5d8f', borderRadius: 8, paddingVertical: 7, paddingHorizontal: 9 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  off: { opacity: 0.35 },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
});
