// 「つづけて出撃」画面：ステージをクリアしたあと、格納庫をとばして次のステージへすぐ行くための画面
// カウントダウンが0になると自動で出撃する。強化や編成をしたいときは「格納庫で準備する」で格納庫へ
// ※ 画面の下には広告バナーが出るので、ボタンは画面の上〜まん中に置いている
import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { bossOf, ATTR, CREW, CREW_BY_ID, CREW_MAX_LV, UPGRADES, crewLvCost, ALLY, allyCost } from './data.js';
import { Veggie, AttrChip, Onigiri, StageTags } from './sprites.js';

const COUNT = 3; // 何秒で自動出撃するか

// いま持っているコメで、何か1つでも強化・仲間にする・味方スキルを買うことができるか
function canBuySomething(save) {
  const c = save.coins;
  if (Object.entries(UPGRADES).some(([k, u]) => save.upg[k] < u.max && u.cost(save.upg[k]) <= c)) return true;
  // 味方スキル（行けるステージまでのもの）
  if (ALLY.some((a) => {
    const cost = allyCost(a, (save.skills && save.skills[a.id]) || 0);
    return a.unlock <= save.maxStage && cost != null && cost <= c;
  })) return true;
  return CREW.some((cr) => {
    const lv = save.crew[cr.id];
    if (!lv) return cr.cost <= c;
    return save.slots.includes(cr.id) && lv < CREW_MAX_LV && crewLvCost(lv) <= c;
  });
}

export default function Ready({ save, stage, onStart, onHangar }) {
  const [ms, setMs] = useState(0);
  const started = useRef(false);
  const boss = bossOf(stage);

  const go = () => {
    if (started.current) return;
    started.current = true;
    onStart();
  };

  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const e = Date.now() - t0;
      setMs(e);
      if (e >= COUNT * 1000) {
        clearInterval(id);
        go();
      }
    }, 50);
    return () => clearInterval(id);
  }, []);

  const sec = ms / 1000;
  const left = Math.ceil(COUNT - sec);
  const pop = 1.6 - 0.6 * Math.min(1, (sec % 1) / 0.15); // 数字が変わるたびにドンと大きく
  const slideIn = Math.min(1, sec / 0.25);
  const crew = save.slots.filter(Boolean);
  const match = crew.some((id) => CREW_BY_ID[id].attr === boss.weak);
  const canBuy = canBuySomething(save);

  return (
    <View style={r.root}>
      <Text style={r.small}>つづけて出撃！</Text>
      <Text style={[r.stage, { opacity: slideIn, transform: [{ translateX: (1 - slideIn) * 200 }, { rotate: '-4deg' }] }]}>STAGE {stage}</Text>

      <View style={r.card}>
        <View style={r.bossIcon}><Veggie type={boss.type} boss /></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={r.bossName}>ボス：{boss.name}</Text>
          <View style={r.row}>
            <Text style={r.small}>弱点の味 </Text>
            <AttrChip attr={boss.weak} />
          </View>
          <View style={r.row}>
            {crew.map((id) => <Onigiri key={id} id={id} />)}
            <Text style={[r.tip, match && r.good]}>
              {match ? ' ◎ 弱点の味の隊員が乗ってる！' : ` 「${ATTR[boss.weak].name}」の隊員なら2倍ダメージ`}
            </Text>
          </View>
        </View>
      </View>
      <View style={{ alignSelf: 'stretch' }}><StageTags stage={stage} save={save} /></View>

      <Text style={[r.count, { transform: [{ scale: pop }] }]}>{left > 0 ? left : '出撃！'}</Text>

      <Pressable style={({ pressed }) => [r.go, pressed && { transform: [{ scale: 0.97 }] }]} onPress={go}>
        <Text style={r.goText}>▶ いますぐ出撃</Text>
      </Pressable>
      <Pressable style={r.hangar} onPress={() => { started.current = true; onHangar(); }}>
        <Text style={r.hangarText}>格納庫で準備する（強化・編成）</Text>
        {canBuy && <Text style={r.badge}>強化できるものがあるよ！</Text>}
      </Pressable>
    </View>
  );
}

const r = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#140a33', padding: 18, paddingTop: 36, alignItems: 'center', gap: 12 },
  small: { color: '#ddd', fontSize: 13, fontWeight: '700' },
  stage: { color: '#ffe14d', fontSize: 52, fontWeight: '900', letterSpacing: 2, textShadowColor: '#ff2e9a', textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 1 },
  card: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#ffffff12', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#ffffff22' },
  bossIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', transform: [{ scale: 1.4 }] },
  bossName: { color: '#fff', fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  tip: { color: '#ddd', fontSize: 11 },
  good: { color: '#7dffb3', fontWeight: '900' },
  count: { color: '#fff', fontSize: 64, fontWeight: '900', textShadowColor: '#ff6b00', textShadowRadius: 8, height: 84, lineHeight: 84 },
  go: { alignSelf: 'stretch', backgroundColor: '#ffe14d', borderRadius: 16, paddingVertical: 16, alignItems: 'center', borderBottomWidth: 5, borderColor: '#d19a00' },
  goText: { fontSize: 22, fontWeight: '900', color: '#3a1d00' },
  hangar: { alignSelf: 'stretch', borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 2, borderColor: '#ffffff44' },
  hangarText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  badge: { color: '#7dffb3', fontSize: 12, fontWeight: '900', marginTop: 2 },
});
