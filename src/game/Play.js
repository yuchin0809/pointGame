// プレイ画面。毎コマ engine の step を呼んで、絵をかきなおす
import { useEffect, useReducer, useRef } from 'react';
import { View, Text, PanResponder, StyleSheet } from 'react-native';
import { createWorld, step } from './engine.js';
import { STAGE, bossOf } from './data.js';
import { Cooker, Onigiri, Veggie, Coin, Item, AttrChip } from './sprites.js';

// 背景の星（毎回同じ並び）
const STARS = Array.from({ length: 36 }, (_, i) => ({
  x: (i * 97) % 100,
  y: (i * 53) % 100,
  s: 1 + (i % 3),
  sp: 20 + (i % 3) * 25,
}));

export default function Play({ width, height, stage, save, onEnd }) {
  const world = useRef(null);
  if (!world.current) world.current = createWorld({ width, height, stage, save });
  const [, redraw] = useReducer((x) => x + 1, 0);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  // 画面を押したまま左右にスライドすると、自機が同じだけ動く（指で自機が隠れない）
  const dragStart = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { dragStart.current = world.current.player.x; },
      onPanResponderMove: (_, g) => { world.current.targetX = dragStart.current + g.dx * 1.3; },
    }),
  ).current;

  useEffect(() => {
    let raf;
    let last = null;
    let ended = false;
    const loop = (now) => {
      const dt = last == null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = world.current;
      step(w, dt);
      if (w.done && !ended) {
        ended = true;
        onEndRef.current({ stage, cleared: w.done.cleared, coinsGot: w.coinsGot, bonus: w.bonus, score: w.score, kills: w.kills });
        return;
      }
      redraw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const w = world.current;
  const p = w.player;
  const blink = p.inv > 0 && Math.floor(w.t * 12) % 2 === 0;
  const bdef = bossOf(stage);

  return (
    <View style={[st.root, { width, height }]} {...pan.panHandlers}>
      {STARS.map((s, i) => (
        <View
          key={i}
          style={[st.star, { width: s.s, height: s.s, left: (s.x / 100) * width, top: ((s.y / 100) * height + w.t * s.sp) % height }]}
        />
      ))}

      {w.coins.map((c) => (
        <View key={c.id} style={[st.abs, { left: c.x - 8, top: c.y - 8 }]}><Coin /></View>
      ))}
      {w.items.map((it) => (
        <View key={it.id} style={[st.abs, { left: it.x - 12, top: it.y - 13 }]}><Item kind={it.kind} /></View>
      ))}

      {w.enemies.map((e) => (
        <View
          key={e.id}
          style={[
            st.abs,
            { left: e.x - 20, top: e.y - 20, opacity: e.flash > 0 ? 0.55 : 1 },
            e.boss && { transform: [{ scale: 2.6 }] },
          ]}
        >
          <Veggie type={e.type} boss={e.boss} />
        </View>
      ))}

      {w.bullets.map((b) => (
        <View key={b.id} style={[st.abs, bulletStyle(b)]} />
      ))}
      {w.ebullets.map((b) => (
        <View key={b.id} style={[st.abs, st.ebullet, { left: b.x - 6, top: b.y - 6 }]} />
      ))}

      {w.phase !== 'dead' || w.phaseT < 0.2 ? (
        <>
          {w.stats.crew.map((cr, i) =>
            cr ? (
              <View key={i} style={[st.abs, { left: p.x + (i === 0 ? -32 : 32) - 14, top: p.y - 6 + Math.sin(w.t * 5 + i) * 3, opacity: blink ? 0.4 : 1 }]}>
                <Onigiri id={cr.id} />
              </View>
            ) : null,
          )}
          <View style={[st.abs, { left: p.x - 26, top: p.y - 30 }]}>
            <Cooker flame={Math.floor(w.t * 20) % 2 === 0} hurt={blink} />
          </View>
        </>
      ) : null}

      {w.fx.map((f) =>
        f.kind === 'boom' ? (
          <View
            key={f.id}
            style={[
              st.abs,
              st.boom,
              (() => {
                const r = (f.big ? 70 : 22) * (0.4 + f.t / f.life);
                return { left: f.x - r, top: f.y - r, width: r * 2, height: r * 2, borderRadius: r, opacity: 1 - f.t / f.life };
              })(),
            ]}
          />
        ) : (
          <Text key={f.id} style={[st.abs, st.pop, { left: f.x - 60, top: f.y - f.t * 40, opacity: 1 - f.t / f.life }]}>
            {f.text}
          </Text>
        ),
      )}

      {/* 上の表示（HUD） */}
      <View style={st.hud} pointerEvents="none">
        <Text style={st.hp}>
          {'♥'.repeat(Math.max(0, p.hp))}
          <Text style={st.hpEmpty}>{'♥'.repeat(Math.max(0, w.stats.maxHp - Math.max(0, p.hp)))}</Text>
        </Text>
        <Text style={st.hudText}>
          ST{stage} {w.phase === 'waves' ? `${Math.max(1, w.wave)}/${STAGE.waves}` : 'BOSS'}
        </Text>
        <Text style={st.hudText}>米 {w.coinsGot}</Text>
        <Text style={st.hudText}>{w.score}点</Text>
      </View>
      {p.power > 0 && <Text style={st.power}>ふりかけ {Math.ceil(p.power)}秒</Text>}

      {w.boss && (
        <View style={st.bossBar} pointerEvents="none">
          <View style={st.bossRow}>
            <Text style={st.bossName}>{bdef.name}</Text>
            <Text style={st.weakLabel}>弱点</Text>
            <AttrChip attr={bdef.weak} small />
          </View>
          <View style={st.barBg}>
            <View style={[st.barFill, { width: `${Math.max(0, (w.boss.hp / w.boss.maxHp) * 100)}%` }]} />
          </View>
        </View>
      )}

      {w.phase === 'warning' && Math.floor(w.phaseT * 4) % 2 === 0 && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.warn}>⚠ ボス接近 ⚠</Text>
          <Text style={st.warnSub}>{bdef.name}「{bdef.line}」</Text>
        </View>
      )}
      {w.wave <= 1 && w.phaseT < 3.5 && w.phase === 'waves' && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.hint}>押したまま 左右にスライド！</Text>
          <Text style={st.hintSub}>弾は自動で出るよ</Text>
        </View>
      )}
      {w.phase === 'clear' && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.clear}>ほかほか！</Text>
          <Text style={st.warnSub}>ステージ{stage} クリア</Text>
        </View>
      )}
      {w.phase === 'dead' && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.dead}>保温モードに入った…</Text>
        </View>
      )}
    </View>
  );
}

const CREW_BULLET = {
  ume: '#ff5d8f',
  shake: '#ff8a65',
  tuna: '#fff1c1',
  yukari: '#c27cf0',
  konbu: '#2f8f5b',
  tenmusu: '#ff9f1c',
};

function bulletStyle(b) {
  if (b.kind === 'rice') return { left: b.x - 2.5, top: b.y - 6, width: 5, height: 12, borderRadius: 3, backgroundColor: '#fffaf0' };
  if (b.kind === 'konbu') return { left: b.x - 16, top: b.y - 6, width: 32, height: 12, borderRadius: 6, backgroundColor: CREW_BULLET.konbu, borderWidth: 1, borderColor: '#9fe0b8' };
  if (b.kind === 'tenmusu') return { left: b.x - 5, top: b.y - 12, width: 10, height: 24, borderRadius: 5, backgroundColor: CREW_BULLET.tenmusu, borderWidth: 1, borderColor: '#fff' };
  const d = b.r * 2;
  return { left: b.x - b.r, top: b.y - b.r, width: d, height: d, borderRadius: b.r, backgroundColor: CREW_BULLET[b.kind] || '#fff' };
}

const st = StyleSheet.create({
  root: { backgroundColor: '#140a33', overflow: 'hidden' },
  abs: { position: 'absolute' },
  star: { position: 'absolute', backgroundColor: '#ffffff99', borderRadius: 2 },
  ebullet: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ff2e63', borderWidth: 2, borderColor: '#ffd1dc' },
  boom: { borderWidth: 4, borderColor: '#ffb347' },
  pop: { width: 120, textAlign: 'center', color: '#fff', fontWeight: '900', fontSize: 14, textShadowColor: '#000', textShadowRadius: 3 },
  hud: { position: 'absolute', top: 6, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hp: { color: '#ff4d6d', fontSize: 18, fontWeight: '900' },
  hpEmpty: { color: '#ffffff33' },
  hudText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  power: { position: 'absolute', top: 32, left: 10, color: '#ffe600', fontWeight: '900' },
  bossBar: { position: 'absolute', top: 32, left: 40, right: 40 },
  bossRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  bossName: { color: '#fff', fontWeight: '900', fontSize: 13 },
  weakLabel: { color: '#ddd', fontSize: 11, marginLeft: 4, marginRight: 2 },
  barBg: { height: 8, borderRadius: 4, backgroundColor: '#ffffff22', overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#ff4d6d' },
  center: { position: 'absolute', top: '32%', left: 0, right: 0, alignItems: 'center' },
  warn: { color: '#ff3b3b', fontSize: 30, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 4 },
  warnSub: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 6, textShadowColor: '#000', textShadowRadius: 3 },
  hint: { color: '#fff', fontSize: 20, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 4 },
  hintSub: { color: '#ddd', fontSize: 14, marginTop: 4 },
  clear: { color: '#ffe14d', fontSize: 40, fontWeight: '900', textShadowColor: '#ff6b00', textShadowRadius: 6, transform: [{ rotate: '-6deg' }] },
  dead: { color: '#9fd3ff', fontSize: 24, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 4 },
});
