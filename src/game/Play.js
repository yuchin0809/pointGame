// プレイ画面。毎コマ engine の step を呼んで、絵をかきなおす
// 演出（光・ゆれ・紙ふぶき・大きい文字・RUSHの背景）は、engine が world に書いたものをここで描くだけ
import { useEffect, useReducer, useRef } from 'react';
import { View, Text, Pressable, PanResponder, StyleSheet } from 'react-native';
import { createWorld, step, revive, giveUp, orbPositions, AFTER, CONT_WAIT } from './engine.js';
import { vibrate } from './haptics.js';
import { playQueue, music, pauseMusic, stopMusic, sfx } from './sound.js';
import { STAGE, RUSH, MODS, TRAITS, bossOf, tierOf, comboMul } from './data.js';
import { Cooker, Onigiri, Veggie, Coin, Item, AttrChip, Drone } from './sprites.js';

// 背景の星（毎回同じ並び）
const STARS = Array.from({ length: 36 }, (_, i) => ({
  x: (i * 97) % 100,
  y: (i * 53) % 100,
  s: 1 + (i % 3),
  sp: 20 + (i % 3) * 25,
}));

// 虹色（時間でくるくる変わる）
const rainbow = (t, k = 0) => `hsl(${Math.floor((t * 240 + k) % 360)}, 95%, 62%)`;
const paint = (c, t, k = 0) => (c === 'rainbow' ? rainbow(t, k) : c);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export default function Play({ width, height, stage, save, onEnd, continueAd }) {
  const world = useRef(null);
  if (!world.current) world.current = createWorld({ width, height, stage, save });
  const [, redraw] = useReducer((x) => x + 1, 0);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  // アプリから渡される「コンティニュー用の動画」（仕様書3章）。なくても動く
  const adRef = useRef(continueAd);
  adRef.current = continueAd;
  const vibOn = save.vib !== false; // 格納庫で振動をOFFにできる

  // 画面を押したまま左右にスライドすると、自機が同じだけ動く（指で自機が隠れない）
  const dragStart = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const w = world.current;
        dragStart.current = w.player.x;
        if (w.phase === 'clear' && w.phaseT > AFTER * 0.6) w.skip = true; // 大爆発のあとは、タップでとばせる
      },
      onPanResponderMove: (_, g) => { world.current.targetX = dragStart.current + g.dx * 1.3; },
    }),
  ).current;

  useEffect(() => {
    let raf;
    let last = null;
    let ended = false;
    let wasReady = true;
    let jingled = false;
    const loop = (now) => {
      const dt = last == null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = world.current;
      const ready = !!(adRef.current && adRef.current.ready);
      // ボタンを押したあと、次の動画が用意できた ＝ 動画が閉じられた（途中で閉じたなら、また選べるように待ち時間を再開）
      if (w.adOpen && ready && !wasReady) w.adOpen = false;
      wasReady = ready;
      w.contOffer = ready;
      step(w, dt);
      // このコマで起きたできごとに合わせて、スマホをふるわせる（haptics.js）
      if (w.buzzQ.length) {
        if (vibOn) vibrate(w.buzzQ);
        w.buzzQ.length = 0;
      }
      // 効果音（sound.js）と BGM：ザコの群れのあいだは道中の曲、ボス戦はボスの曲。
      // ボス接近の警報・撃破の静寂・クリア・やられたときは曲を止める（効果音とファンファーレを聞かせる）
      if (w.sndQ.length) {
        playQueue(w.sndQ);
        w.sndQ.length = 0;
      }
      music(w.phase === 'waves' ? 'stage' : w.phase === 'boss' ? 'boss' : null);
      pauseMusic(w.adOpen); // コンティニューの動画のあいだは止める
      if (w.phase === 'clear' && w.phaseT > 0.9 && !jingled) {
        jingled = true;
        sfx('jingle_clear');
      }
      if (w.done && !ended) {
        ended = true;
        stopMusic();
        if (!w.done.cleared) sfx('jingle_over');
        onEndRef.current({
          stage, cleared: w.done.cleared, coinsGot: w.coinsGot, bonus: w.bonus, ndBonus: w.ndBonus, score: w.score, kills: w.kills,
          maxCombo: w.maxCombo, rushCount: w.rushCount, goldKilled: w.goldKilled, noDamage: w.hurtCount === 0,
          continued: w.continued,
        });
        return;
      }
      redraw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      stopMusic(); // プレイ画面を出たら曲は止める
      pauseMusic(false);
    };
  }, []);

  const w = world.current;
  const p = w.player;
  const blink = p.inv > 0 && Math.floor(w.t * 12) % 2 === 0;
  const bdef = bossOf(stage);
  const rt = w.rt;
  const mood = w.phase === 'clear' ? 'clear' : w.rushLevel === 2 ? 'super' : w.rushLevel === 1 ? 'rush' : 'normal';
  const strobe = Math.pow(Math.max(0, Math.sin(rt * Math.PI * 2 * 2.5)), 6);
  const beat = Math.pow(Math.max(0, Math.sin(rt * Math.PI * 2 * 1.6)), 8); // 心臓の鼓動
  const sx = Math.sin(rt * 83) * w.shake;
  const sy = Math.cos(rt * 71) * w.shake;
  const tier = tierOf(w.combo);
  const topLine = w.boss ? (w.boss.traits && w.boss.traits.length ? 82 : 64) : 30;
  const mod = w.mod && MODS[w.mod];
  const modName = w.mods.map((k) => MODS[k].name).join('＋');
  const night = w.mods.includes('night');
  const al = w.ally;

  // 「動画でコンティニュー」ボタン：押したときだけ動画を出す（負けた瞬間に勝手には流さない）
  const watchAd = () => {
    const ad = adRef.current;
    if (!ad || !ad.ready || w.continued || !w.waiting) return;
    w.adOpen = true;
    // 動画を最後まで見たときだけ、アプリがこの関数を呼ぶ。途中で閉じたら呼ばれない
    ad.show(() => revive(w));
  };

  return (
    <View style={[st.root, { width, height }]} {...pan.panHandlers}>
      {/* 背景：RUSH はピンクの点滅、SUPER は虹、クリアは金の光線、ボス接近は赤い鼓動 */}
      {mood === 'rush' && <View pointerEvents="none" style={[st.fill, { backgroundColor: '#5a0050', opacity: 0.5 + 0.3 * strobe }]} />}
      {mood === 'super' && <View pointerEvents="none" style={[st.fill, { backgroundColor: rainbow(rt * 0.3), opacity: 0.22 + 0.18 * strobe }]} />}
      {w.phase === 'warning' && <View pointerEvents="none" style={[st.fill, { backgroundColor: '#ff0022', opacity: 0.08 + 0.3 * beat }]} />}
      {mood !== 'normal' && (
        <Rays
          cx={width / 2}
          cy={mood === 'clear' ? height * 0.3 : height * 0.42}
          size={Math.max(width, height) * 1.7}
          t={rt}
          count={8}
          color={mood === 'clear' ? '#ffe14d' : '#ffffff'}
          rainbow={mood === 'super' || (mood === 'clear' && w.phaseT < AFTER)}
          opacity={mood === 'clear' ? (w.phaseT < AFTER ? 0.3 : 0.16) : 0.08 + 0.14 * strobe}
        />
      )}

      {/* 星。金ピーマンの前ぶれ（違和感）のときだけ金色に光る */}
      {STARS.map((s, i) => (
        <View
          key={i}
          style={[
            st.star,
            { width: s.s, height: s.s, left: (s.x / 100) * width, top: ((s.y / 100) * height + w.t * s.sp * (w.rushLevel ? 2.5 : 1)) % height },
            w.omen > 0 && { backgroundColor: '#ffd400', width: s.s + 2, height: s.s + 2, opacity: 0.5 + 0.5 * Math.sin(rt * 30 + i) },
          ]}
        />
      ))}

      {/* 暗転（ボスを倒した瞬間のタメ） */}
      {w.dark > 0.01 && <View pointerEvents="none" style={[st.fill, { backgroundColor: '#000', opacity: w.dark }]} />}

      {/* ここから下は画面のゆれといっしょに動く */}
      <View pointerEvents="none" style={[st.fill, { transform: [{ translateX: sx }, { translateY: sy }] }]}>
        {w.coins.map((c) => (
          <View key={c.id} style={[st.abs, { left: c.x - 8, top: c.y - 8 }]}><Coin /></View>
        ))}
        {w.items.map((it) => (
          <View key={it.id} style={[st.abs, { left: it.x - 12, top: it.y - 13 }]}><Item kind={it.kind} /></View>
        ))}

        {w.enemies.map((e) => {
          const tremble = e.dying ? Math.sin(rt * 140) * 5 : 0;
          // 見えにくさ：消えているモヤシ・分身・暗闇（自分から遠い敵は暗い）
          let op = e.hidden ? 0.18 : e.decoy ? 0.7 : 1;
          if (night && !e.boss) op *= clamp01(1.15 - Math.hypot(e.x - p.x, e.y - p.y) / 260);
          return (
            <View key={e.id} style={[st.abs, { left: e.x - 20 + tremble, top: e.y - 20, opacity: Math.max(0.06, op) }]}>
              {e.elite && <View style={[st.eliteAura, { opacity: 0.5 + 0.3 * Math.sin(rt * 9), transform: [{ scale: (e.scale || 1) * (1 + 0.1 * Math.sin(rt * 9)) }] }]} />}
              {e.boss && e.shield && <View style={[st.barrier, { borderColor: '#ffffff', opacity: 0.6 + 0.3 * Math.sin(rt * 20) }]} />}
              {e.boss && e.def.aura && !e.dying && (
                <View style={[st.loopAura, { borderColor: paint(e.def.aura, rt), backgroundColor: paint(e.def.aura, rt, 90), opacity: 0.25 + 0.2 * Math.sin(rt * 6), transform: [{ scale: 1.05 + 0.12 * Math.sin(rt * 6) }] }]} />
              )}
              {e.boss && !e.ready && stage >= 3 && (
                <View style={[st.barrier, { opacity: 0.4 + 0.3 * Math.sin(rt * 10) }]} />
              )}
              {e.rage && !e.dying && (
                <View style={[st.rageAura, { opacity: 0.35 + 0.3 * beat, transform: [{ scale: 1 + 0.15 * beat }] }]} />
              )}
              {e.glow > 0 && (
                <View style={[st.bossGlow, { opacity: Math.min(1, e.glow * 1.3), transform: [{ scale: 0.6 + e.glow * 1.4 }] }]} />
              )}
              {e.gold && <View style={[st.goldGlow, { opacity: 0.5 + 0.5 * Math.sin(rt * 12), transform: [{ scale: 1 + 0.2 * Math.sin(rt * 8) }] }]} />}
              <View style={[{ opacity: e.flash > 0 ? 0.55 : 1 }, e.boss ? { transform: [{ scale: 2.6 }] } : (e.scale !== 1 || e.rot) && { transform: [{ scale: e.scale || 1 }, { rotate: `${e.rot || 0}rad` }] }]}>
                <Veggie type={e.gold ? 'gold' : e.type} boss={e.boss} />
              </View>
            </View>
          );
        })}

        {w.bullets.map((b) => (
          <View key={b.id} style={[st.abs, bulletStyle(b, w.rushLevel)]} />
        ))}
        {w.beams.map((bm) => <Beam key={bm.id} bm={bm} rt={rt} />)}
        {w.ebullets.map((b) => (
          <View
            key={b.id}
            style={[
              st.abs,
              st.ebullet,
              { left: b.x - b.r, top: b.y - b.r, width: b.r * 2, height: b.r * 2, borderRadius: b.r },
              b.split != null && { backgroundColor: '#ff9f1c', borderColor: Math.floor(rt * 12) % 2 ? '#fff' : '#ffe14d', borderWidth: 3 },
              b.bomb && { backgroundColor: '#ff3b30', borderColor: '#7dff7a' },
              b.tear && { backgroundColor: '#7fd3ff', borderColor: '#e6f7ff', borderTopLeftRadius: 2 },
              b.homing != null && { backgroundColor: '#b44dff', borderColor: b.homing > 0 ? '#ffffff' : '#e3c4ff' },
              b.wall && { backgroundColor: '#ffe14d', borderColor: '#ff6b00' },
              b.big && { backgroundColor: '#8e24aa', borderColor: '#f3c4ff', borderWidth: 4 },
              b.acc && { backgroundColor: '#00bcd4', borderColor: '#e0fbff' },
              b.petal && { backgroundColor: '#ff7ef0', borderColor: '#fff', borderTopRightRadius: 1 },
              b.bouncy && { backgroundColor: '#7dff7a', borderColor: '#1b5e20' },
              b.mine && { backgroundColor: '#37474f', borderColor: Math.floor(rt * 8) % 2 ? '#ff3b30' : '#ffe14d', borderWidth: 3 },
              b.boom && { backgroundColor: '#ff9f1c', borderColor: '#5d4037', borderRadius: 3, transform: [{ rotate: `${rt * 12}rad` }] },
              b.wob && { backgroundColor: '#4dc3ff', borderColor: '#e6f7ff' },
              b.orbit && { backgroundColor: '#ffd1dc', borderColor: '#ff2e63' },
            ]}
          />
        ))}

        {w.phase !== 'dead' || w.phaseT < 0.2 ? (
          <>
            {/* 味方スキル：湯気フィールド・炊きあげレーザー・おこげバリア・回転おにぎり・ふりかけドローン */}
            {al.steam && (
              <View style={[st.abs, st.steam, { left: p.x - (70 + 12 * al.steam), top: p.y - (70 + 12 * al.steam), width: (70 + 12 * al.steam) * 2, height: (70 + 12 * al.steam) * 2, borderRadius: 70 + 12 * al.steam }]} />
            )}
            {w.laser > 0 && (
              <>
                <View style={[st.abs, { left: p.x - (26 + 4 * al.laser), top: 0, width: (26 + 4 * al.laser) * 2, height: p.y - 20, backgroundColor: '#ffe14d', opacity: 0.35 }]} />
                <View style={[st.abs, { left: p.x - (13 + 2 * al.laser), top: 0, width: (13 + 2 * al.laser) * 2, height: p.y - 20, backgroundColor: '#fffbe6', opacity: 0.9 * clamp01(w.laser * 4) }]} />
              </>
            )}
            {w.guardOn && <View style={[st.abs, st.guardBubble, { left: p.x - 32, top: p.y - 34, opacity: 0.5 + 0.2 * Math.sin(rt * 6) }]} />}
            {orbPositions(w).map((o, i) => (
              <View key={'orb' + i} style={[st.abs, { left: o.x - 10, top: o.y - 11, transform: [{ scale: 0.75 }, { rotate: `${rt * 4}rad` }] }]}>
                <Onigiri id="ume" />
              </View>
            ))}
            {al.drone && (
              <View style={[st.abs, { left: w.drone.x - 12, top: w.drone.y - 13 }]}><Drone t={rt} /></View>
            )}
            {w.rushLevel > 0 && (
              <View
                style={[
                  st.aura,
                  { left: p.x - 34, top: p.y - 36, borderColor: w.rushLevel === 2 ? rainbow(rt) : '#ff7ef0', transform: [{ scale: 1 + 0.15 * strobe }] },
                ]}
              />
            )}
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

        {w.fx.map((f) => <Fx key={f.id} f={f} rt={rt} />)}
      </View>

      {/* 画面全体のフラッシュ */}
      {w.flash && <View pointerEvents="none" style={[st.fill, { backgroundColor: paint(w.flash.color, rt), opacity: Math.min(0.85, w.flash.a) }]} />}

      {/* 上の表示（HUD） */}
      <View style={st.hud} pointerEvents="none">
        <Text style={[st.hp, p.hp === 1 && { opacity: 0.4 + 0.6 * beat }]}>
          {'♥'.repeat(Math.max(0, p.hp))}
          <Text style={st.hpEmpty}>{'♥'.repeat(Math.max(0, w.stats.maxHp - Math.max(0, p.hp)))}</Text>
        </Text>
        <Text style={st.hudText}>
          ST{stage} {w.phase === 'waves' ? `${Math.max(1, w.wave)}/${STAGE.waves}` : 'BOSS'}
        </Text>
        <Text style={st.hudText}>米 {w.coinsGot}</Text>
        <Text style={st.hudText}>{w.score}点</Text>
      </View>
      {mod && !w.boss && <Text style={[st.modChip, { top: 28, color: mod.color, borderColor: mod.color }]}>くせ：{modName}</Text>}
      {p.power > 0 && <Text style={[st.power, { top: topLine + (mod && !w.boss ? 22 : 0) }]}>ふりかけ {Math.ceil(p.power)}秒</Text>}

      {/* 炊きあがりRUSH の残り時間 */}
      {w.rushLevel > 0 && (
        <View style={[st.rushBar, { top: topLine }]} pointerEvents="none">
          <Text style={[st.rushText, { color: w.rushLevel === 2 ? rainbow(rt) : '#ff7ef0' }]}>
            {w.rushLevel === 2 ? 'SUPER RUSH' : '炊きあがりRUSH'} {w.rush.toFixed(1)}秒　+{w.rushScore}
          </Text>
          <View style={st.barBg}>
            <View style={[st.rushFill, { width: `${clamp01(w.rush / w.rushMax) * 100}%`, backgroundColor: w.rushLevel === 2 ? rainbow(rt, 120) : '#ff7ef0' }]} />
          </View>
        </View>
      )}

      {/* コンボ（色は 白→青→緑→赤→金→虹）と、RUSHまでのゲージ */}
      {w.combo >= 3 && w.phase !== 'clear' && w.phase !== 'finish' && (
        <View style={[st.comboBox, { top: topLine + 30 }]} pointerEvents="none">
          <Text style={[st.comboNum, { color: paint(tier.color, rt), transform: [{ scale: 1 + 0.5 * w.comboBump }] }]}>{w.combo}</Text>
          <Text style={[st.comboLabel, { color: paint(tier.color, rt, 60) }]}>COMBO　点x{comboMul(w.combo)}</Text>
          {w.rushLevel === 0 && <RushGauge combo={w.combo - w.rushBase} at={w.rushAt} rt={rt} />}
          {w.rushLevel === 1 && w.combo >= RUSH.superAt - 10 && (
            <Text style={[st.near, { color: rainbow(rt) }]}>SUPERまで あと{RUSH.superAt - w.combo}!</Text>
          )}
        </View>
      )}

      {w.boss && (
        <View style={st.bossBar} pointerEvents="none">
          <View style={st.bossRow}>
            <Text style={st.bossName}>{bdef.name}</Text>
            {w.boss.rage && <Text style={[st.rageLabel, { opacity: 0.5 + 0.5 * beat }]}>怒り</Text>}
            <Text style={st.weakLabel}>弱点</Text>
            <AttrChip attr={bdef.weak} small />
          </View>
          {w.boss.traits && w.boss.traits.length > 0 && (
            <View style={st.traitRow}>
              {w.boss.traits.map((t) => (
                <Text key={t} style={[st.trait, { borderColor: TRAITS[t].color, color: TRAITS[t].color }]}>{TRAITS[t].name}</Text>
              ))}
            </View>
          )}
          <View style={st.barBg}>
            <View
              style={[
                st.barFill,
                { width: `${Math.max(0, (w.boss.hp / w.boss.maxHp) * 100)}%` },
                w.bossLow && { backgroundColor: Math.floor(rt * 10) % 2 ? '#ff4d6d' : '#ffe14d' },
              ]}
            />
          </View>
        </View>
      )}

      {w.phase === 'warning' && Math.floor(w.phaseT * 4) % 2 === 0 && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.warn}>⚠ ボス接近 ⚠</Text>
          <Text style={st.warnSub}>{bdef.name}「{bdef.line}」</Text>
        </View>
      )}
      {stage <= 3 && w.wave <= 1 && w.phaseT < 3.5 && w.phase === 'waves' && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.hint}>押したまま 左右にスライド！</Text>
          <Text style={st.hintSub}>弾は自動で出るよ。つづけて倒すとコンボ！</Text>
        </View>
      )}

      {/* 大きい文字（RUSH突入・撃破など） */}
      {w.slam && <Slam s={w.slam} rt={rt} />}

      {w.phase === 'clear' && <ClearBoard w={w} stage={stage} />}
      {w.phase === 'dead' && !w.waiting && (
        <View style={st.center} pointerEvents="none">
          <Text style={st.dead}>保温モードに入った…</Text>
          {w.maxCombo >= 10 && <Text style={st.warnSub}>最大 {w.maxCombo} コンボ</Text>}
        </View>
      )}
      {/* 動画でコンティニュー（アプリが動画を用意できているときだけ。1回のプレイで1回まで） */}
      {w.phase === 'dead' && w.waiting && (
        <View style={st.contBox}>
          <Text style={st.dead}>保温モードに入った…</Text>
          {w.boss && <Text style={st.warnSub}>{bdef.name}の体力 のこり{Math.max(1, Math.ceil((w.boss.hp / w.boss.maxHp) * 100))}%</Text>}
          {w.adOpen ? (
            <Text style={st.contWait}>動画を最後まで見ると、ここから復活！</Text>
          ) : (
            <Text style={st.contCount}>{Math.max(0, Math.ceil(CONT_WAIT - w.waitT))}</Text>
          )}
          {continueAd && continueAd.ready && (
            <Pressable style={({ pressed }) => [st.contBtn, pressed && { transform: [{ scale: 0.97 }] }]} onPress={watchAd}>
              <Text style={st.contBtnText}>▶ 動画でコンティニュー</Text>
              <Text style={st.contBtnSub}>HP全回復・ここから再開（1回だけ）</Text>
            </Pressable>
          )}
          <Pressable style={st.giveUp} onPress={() => giveUp(w)}>
            <Text style={st.giveUpText}>あきらめる</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

// 中心から回る光線（kokoro の RaysView を、四角と三角だけでまねしたもの）
// ※ うすさ（opacity）は外側のわくにかけず、1本ずつの色に入れる。わくにかけると、iPhone では
//   画面より大きい絵をいったん別に描いてから重ねるので、とても重くなる（ボス撃破の画面のカクつきの原因）
function Rays({ cx, cy, size, t, count, color, rainbow: rb, opacity }) {
  const half = ((360 / count) * 0.45) / 2;
  const bw = (size / 2) * Math.tan((half * Math.PI) / 180);
  const a = Math.round(clamp01(opacity) * 100) / 100;
  return (
    <View pointerEvents="none" style={[st.abs, { left: cx - size / 2, top: cy - size / 2, width: size, height: size, transform: [{ rotate: `${(t * 25) % 360}deg` }] }]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[st.fill, { transform: [{ rotate: `${(i * 360) / count}deg` }] }]}>
          <View
            style={{
              position: 'absolute', left: size / 2 - bw, top: 0, width: 0, height: 0,
              borderLeftWidth: bw, borderRightWidth: bw, borderTopWidth: size / 2,
              borderLeftColor: 'transparent', borderRightColor: 'transparent',
              borderTopColor: rb ? `hsla(${Math.floor((t * 240 + (i * 360) / count) % 360)}, 95%, 62%, ${a})` : withAlpha(color, a),
            }}
          />
        </View>
      ))}
    </View>
  );
}
// '#ffe14d' → 'rgba(255,225,77,0.3)'
function withAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// RUSHまであと何コンボか。近づくと赤く点滅して「あと○!」（kokoro の「あと1連でSUPER!」）
function RushGauge({ combo, at, rt }) {
  const prog = clamp01(combo / at);
  const left = at - combo;
  const near = prog >= 0.75;
  return (
    <View style={{ alignItems: 'flex-end', gap: 2 }}>
      <View style={st.gaugeBg}>
        <View style={[st.gaugeFill, { width: `${prog * 100}%`, backgroundColor: near ? (Math.floor(rt * 8) % 2 ? '#ff3b3b' : '#ffe14d') : '#ff7ef0' }]} />
      </View>
      <Text style={[st.near, near && { color: '#ff5252', fontSize: 15 }]}>{near ? `RUSHまで あと${left}!` : 'RUSHゲージ'}</Text>
    </View>
  );
}

// ビーム：予告は細い赤い線が点滅＋根元に光がたまる → 発射は太い光の柱
function Beam({ bm, rt }) {
  const L = 1600;
  const cx = bm.ox + Math.cos(bm.angle) * (L / 2);
  const cy = bm.oy + Math.sin(bm.angle) * (L / 2);
  const rot = `${bm.angle - Math.PI / 2}rad`;
  const bar = (wid, color, opacity) => (
    <View style={[st.abs, { left: cx - wid / 2, top: cy - L / 2, width: wid, height: L, backgroundColor: color, opacity, transform: [{ rotate: rot }] }]} />
  );
  if (bm.t < bm.warn) {
    const k = bm.t / bm.warn;
    const blink = Math.floor(rt * (8 + 16 * k)) % 2 === 0;
    const r = 4 + 18 * k;
    return (
      <>
        {bar(bm.warnOnly ? bm.width : bm.width * 0.9, '#ff2e63', 0.08 + 0.1 * k)}
        {bar(2, blink ? '#ff2e63' : '#ffd1dc', 0.9)}
        {!bm.warnOnly && <View style={[st.abs, st.charge, { left: bm.ox - r, top: bm.oy - r, width: r * 2, height: r * 2, borderRadius: r }]} />}
        {bm.sweepTo != null && bar(2, '#ff2e63', 0.4)}
      </>
    );
  }
  const ft = bm.t - bm.warn;
  const grow = clamp01(ft / 0.08);
  const end = clamp01((bm.warn + bm.fire - bm.t) / 0.15);
  const wid = bm.width * grow * (0.4 + 0.6 * end) * (1 + 0.08 * Math.sin(rt * 60));
  return (
    <>
      {bar(wid * 1.7, '#ff2e63', 0.35)}
      {bar(wid, '#ff7ea6', 0.9)}
      {bar(wid * 0.45, '#ffffff', 1)}
    </>
  );
}

function Fx({ f, rt }) {
  if (f.t < 0) return null; // まだ出番じゃない（時間差の衝撃波）
  const fade = clamp01((f.life - f.t) / 0.3);
  if (f.kind === 'mark') {
    // トマト爆弾の着弾地点：赤い輪がちぢんでいく
    const k = f.t / f.life;
    const r = 34 - 14 * k;
    return <View style={[st.abs, { left: f.x - r, top: f.y - r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: 2, borderColor: '#ff3b30', backgroundColor: '#ff3b3022', opacity: Math.floor(rt * 10) % 2 ? 0.9 : 0.5 }]} />;
  }
  if (f.kind === 'ring') {
    const k = f.t / f.life;
    const r = f.shrink ? f.maxR * (1 - k) : f.maxR * (1 - Math.pow(1 - k, 3));
    return <View style={[st.abs, { left: f.x - r, top: f.y - r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: 6 * (1 - k) + 1, borderColor: f.color, opacity: 1 - k }]} />;
  }
  if (f.kind === 'boom') {
    const r = (f.big ? 70 : 22) * (0.4 + f.t / f.life);
    return <View style={[st.abs, st.boom, { borderColor: f.color || '#ffb347', left: f.x - r, top: f.y - r, width: r * 2, height: r * 2, borderRadius: r, opacity: 1 - f.t / f.life }]} />;
  }
  if (f.kind === 'confetti') {
    const flip = Math.max(0.15, Math.abs(Math.cos(f.rot * 1.3)));
    return (
      <View
        style={[st.abs, { left: f.x - f.size / 2, top: f.y - f.size * 0.3, width: f.size, height: f.size * 0.6 * flip, backgroundColor: `hsl(${Math.floor(f.hue)}, 90%, 60%)`, opacity: fade, transform: [{ rotate: `${f.rot}rad` }] }]}
      />
    );
  }
  if (f.kind === 'spark') {
    const ang = Math.atan2(f.vy, f.vx) + Math.PI / 2;
    return (
      <View
        style={[st.abs, { left: f.x - f.size / 2, top: f.y - f.size * 2, width: f.size, height: f.size * 4, borderRadius: f.size, backgroundColor: `hsl(${Math.floor(f.hue)}, 100%, 72%)`, opacity: fade, transform: [{ rotate: `${ang}rad` }] }]}
      />
    );
  }
  if (f.kind === 'ember') {
    const r = f.size * (1 + f.t / f.life);
    return <View style={[st.abs, { left: f.x - r, top: f.y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: '#fff', borderWidth: 2, borderColor: `hsl(${Math.floor(f.hue)}, 90%, 60%)`, opacity: fade }]} />;
  }
  if (f.kind === 'num') {
    return <Text style={[st.abs, st.num, { left: f.x - 40, top: f.y, color: paint(f.color || '#fff', rt), opacity: fade }, f.small && { fontSize: 11 }]}>{f.text}</Text>;
  }
  const size = f.size || 14;
  const wide = size > 16 ? 300 : 120;
  return (
    <Text style={[st.abs, st.pop, { width: wide, left: f.x - wide / 2, top: f.y - f.t * 40, fontSize: size, color: paint(f.color || '#fff', rt), opacity: 1 - f.t / f.life }]}>
      {f.text}
    </Text>
  );
}

function Slam({ s, rt }) {
  const k = s.t;
  const scale = k < 0.14 ? 2.4 - 1.4 * (k / 0.14) : 1 + 0.04 * Math.sin(k * 25) * Math.max(0, 1 - k);
  const opacity = clamp01((s.life - k) / 0.3);
  return (
    <View style={[st.slamBox, { opacity }]} pointerEvents="none">
      <Text style={[st.slam, { color: paint(s.color, rt), transform: [{ scale }, { rotate: '-5deg' }] }]}>{s.text}</Text>
      {!!s.sub && <Text style={st.slamSub}>{s.sub}</Text>}
    </View>
  );
}

// クリアの集計：点数がジャラジャラ数え上がって、ボーナスが1行ずつ「タタタン」と出る
function ClearBoard({ w, stage }) {
  const t = w.phaseT - AFTER; // 大爆発・花火のあとから出す
  if (t < 0) return null;
  const k = clamp01((t - 0.3) / 1.4);
  const shown = Math.round(w.score * (1 - Math.pow(1 - k, 3)));
  const newBest = k >= 1 && w.score > w.best;
  return (
    <View style={st.clearBox} pointerEvents="none">
      <Text style={st.clear}>ステージ{stage} クリア！</Text>
      <Text style={st.scoreCount}>{shown}点</Text>
      {newBest && <Text style={[st.newBest, { color: rainbow(w.rt), transform: [{ scale: 1 + 0.1 * Math.sin(w.rt * 12) }] }]}>新記録!!</Text>}
      {t >= 0.6 && (
      <View style={st.tally}>
        {w.tally.map((l, i) => {
          const at = 0.6 + i * 0.3;
          if (t < at) return null;
          const pop = 1 + 0.4 * clamp01(1 - (t - at) / 0.15);
          return (
            <View key={i} style={[st.tallyRow, { transform: [{ scale: pop }] }]}>
              <Text style={st.tallyLabel}>{l.label}</Text>
              <Text style={[st.tallyValue, { color: paint(l.color || '#fff', w.rt) }]}>{l.value}</Text>
            </View>
          );
        })}
      </View>
      )}
      {t > 1 && Math.floor(w.rt * 2.5) % 2 === 0 && <Text style={st.tap}>タップでつぎへ</Text>}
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

function bulletStyle(b, rush) {
  if (b.kind === 'rice') return { left: b.x - 2.5, top: b.y - 6, width: 5, height: 12, borderRadius: 3, backgroundColor: rush ? '#ffc4f3' : '#fffaf0' };
  if (b.kind === 'konbu') return { left: b.x - 16, top: b.y - 6, width: 32, height: 12, borderRadius: 6, backgroundColor: CREW_BULLET.konbu, borderWidth: 1, borderColor: '#9fe0b8' };
  if (b.kind === 'tenmusu') return { left: b.x - 5, top: b.y - 12, width: 10, height: 24, borderRadius: 5, backgroundColor: CREW_BULLET.tenmusu, borderWidth: 1, borderColor: '#fff' };
  const d = b.r * 2;
  return { left: b.x - b.r, top: b.y - b.r, width: d, height: d, borderRadius: b.r, backgroundColor: CREW_BULLET[b.kind] || '#fff' };
}

const st = StyleSheet.create({
  root: { backgroundColor: '#140a33', overflow: 'hidden' },
  abs: { position: 'absolute' },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  star: { position: 'absolute', backgroundColor: '#ffffff99', borderRadius: 2 },
  ebullet: { backgroundColor: '#ff2e63', borderWidth: 2, borderColor: '#ffd1dc' },
  charge: { backgroundColor: '#ffd1dc', borderWidth: 3, borderColor: '#ff2e63' },
  barrier: { position: 'absolute', left: -44, top: -44, width: 128, height: 128, borderRadius: 64, borderWidth: 3, borderColor: '#9fd3ff', backgroundColor: '#9fd3ff22' },
  rageAura: { position: 'absolute', left: -40, top: -40, width: 120, height: 120, borderRadius: 60, backgroundColor: '#ff2040', borderWidth: 4, borderColor: '#ffb3c0' },
  bossGlow: { position: 'absolute', left: -50, top: -50, width: 140, height: 140, borderRadius: 70, backgroundColor: '#ffffff' },
  rageLabel: { color: '#fff', backgroundColor: '#ff2040', fontSize: 10, fontWeight: '900', paddingHorizontal: 4, borderRadius: 4 },
  boom: { borderWidth: 4 },
  pop: { textAlign: 'center', fontWeight: '900', textShadowColor: '#000', textShadowRadius: 3 },
  num: { width: 80, textAlign: 'center', fontWeight: '900', fontSize: 15, textShadowColor: '#000', textShadowRadius: 3 },
  goldGlow: { position: 'absolute', left: -6, top: -6, width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: '#ffd400', backgroundColor: '#ffd40033' },
  aura: { position: 'absolute', width: 68, height: 72, borderRadius: 36, borderWidth: 3, opacity: 0.7 },
  hud: { position: 'absolute', top: 6, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hp: { color: '#ff4d6d', fontSize: 18, fontWeight: '900' },
  hpEmpty: { color: '#ffffff33' },
  hudText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  power: { position: 'absolute', left: 10, color: '#ffe600', fontWeight: '900' },
  rushBar: { position: 'absolute', left: 110, right: 10 },
  rushText: { fontWeight: '900', fontSize: 13, textAlign: 'right', marginBottom: 2, textShadowColor: '#000', textShadowRadius: 3 },
  rushFill: { height: 8 },
  comboBox: { position: 'absolute', right: 10, alignItems: 'flex-end' },
  comboNum: { fontSize: 40, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 4, lineHeight: 44 },
  comboLabel: { fontSize: 11, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 3 },
  gaugeBg: { width: 90, height: 6, borderRadius: 3, backgroundColor: '#ffffff22', overflow: 'hidden', marginTop: 3 },
  gaugeFill: { height: 6 },
  near: { color: '#ddd', fontSize: 11, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 3 },
  slamBox: { position: 'absolute', top: '15%', left: 0, right: 0, alignItems: 'center' },
  slam: { fontSize: 40, fontWeight: '900', textShadowColor: '#000', textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 2 },
  slamSub: { color: '#fff', fontSize: 14, fontWeight: '800', marginTop: 8, textShadowColor: '#000', textShadowRadius: 3 },
  clearBox: { position: 'absolute', top: '34%', left: 24, right: 24, alignItems: 'center', gap: 4 },
  scoreCount: { color: '#fff', fontSize: 34, fontWeight: '900', textShadowColor: '#ff6b00', textShadowRadius: 6 },
  newBest: { fontSize: 22, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 3 },
  tally: { alignSelf: 'stretch', backgroundColor: '#00000066', borderRadius: 12, padding: 10, gap: 6, marginTop: 6 },
  tallyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  tallyLabel: { color: '#ddd', fontSize: 13, fontWeight: '700' },
  tallyValue: { fontSize: 14, fontWeight: '900' },
  tap: { color: '#fff', fontSize: 13, fontWeight: '800', marginTop: 8 },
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
  clear: { color: '#ffe14d', fontSize: 26, fontWeight: '900', textShadowColor: '#ff6b00', textShadowRadius: 6 },
  dead: { color: '#9fd3ff', fontSize: 24, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 4 },
  eliteAura: { position: 'absolute', left: -6, top: -6, width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: '#c77dff', backgroundColor: '#c77dff33' },
  steam: { borderWidth: 2, borderColor: '#ffffff33', backgroundColor: '#ffffff0d' },
  guardBubble: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#ffb347', backgroundColor: '#ffb34722' },
  traitRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginTop: 3 },
  trait: { fontSize: 9, fontWeight: '900', borderWidth: 1, borderRadius: 4, paddingHorizontal: 3, backgroundColor: '#00000088', overflow: 'hidden' },
  loopAura: { position: 'absolute', left: -46, top: -46, width: 132, height: 132, borderRadius: 66, borderWidth: 5 },
  modChip: { position: 'absolute', left: 10, fontSize: 12, fontWeight: '900', borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, overflow: 'hidden', backgroundColor: '#00000066' },
  // コンティニューの画面。下には広告バナーが出るので、ボタンは画面のまん中に置く
  contBox: { position: 'absolute', top: '22%', left: 24, right: 24, alignItems: 'center', gap: 10, backgroundColor: '#000000aa', borderRadius: 18, padding: 18 },
  contCount: { color: '#fff', fontSize: 44, fontWeight: '900', textShadowColor: '#ff6b00', textShadowRadius: 6 },
  contWait: { color: '#ffe14d', fontSize: 14, fontWeight: '900', textAlign: 'center' },
  contBtn: { alignSelf: 'stretch', backgroundColor: '#7dffb3', borderRadius: 16, paddingVertical: 14, alignItems: 'center', borderBottomWidth: 5, borderColor: '#1f9d5c' },
  contBtnText: { fontSize: 20, fontWeight: '900', color: '#0b3d22' },
  contBtnSub: { fontSize: 11, fontWeight: '800', color: '#0b3d22', marginTop: 2 },
  giveUp: { alignSelf: 'stretch', borderRadius: 14, paddingVertical: 10, alignItems: 'center', borderWidth: 2, borderColor: '#ffffff44' },
  giveUpText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
