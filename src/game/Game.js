// 「コメットすいはんき」ゲームの入口（仕様書3章の約束どおり、アプリはここだけを呼ぶ）
// 流れ：格納庫（出撃準備）→ プレイ → このゲームの結果 → onFinish(score) を1回だけ呼ぶ
import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Hangar from './Hangar.js';
import Play from './Play.js';
import { applyResult } from './engine.js';
import { loadGame, saveGame } from './save.js';

export default function Game({ onFinish }) {
  const [save, setSave] = useState(null);
  const [stage, setStage] = useState(1);
  const [mode, setMode] = useState('hangar'); // hangar | play | result
  const [result, setResult] = useState(null);
  const [size, setSize] = useState(null);
  const finished = useRef(false);

  useEffect(() => {
    loadGame().then((s) => {
      setSave(s);
      setStage(s.maxStage);
    });
  }, []);

  const update = (s) => {
    setSave(s);
    saveGame(s);
  };

  const onEnd = (r) => {
    const s = applyResult(save, r);
    update(s);
    setResult({ ...r, newBest: r.score > save.best, unlocked: r.cleared && s.maxStage > save.maxStage });
    setMode('result');
  };

  // アプリに「1回終わった」と伝える。何回押されても1回だけ
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onFinish(Math.max(0, Math.floor(result.score)));
  };

  return (
    <View style={g.root} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {!save || !size ? null : mode === 'hangar' ? (
        <Hangar save={save} stage={stage} setStage={setStage} onChange={update} onStart={() => setMode('play')} />
      ) : mode === 'play' ? (
        <Play width={size.width} height={size.height} stage={stage} save={save} onEnd={onEnd} />
      ) : (
        <View style={g.center}>
          <Text style={[g.big, !result.cleared && g.lose]}>{result.cleared ? 'ほかほか！' : '保温モード…'}</Text>
          <Text style={g.sub}>ステージ{result.stage} {result.cleared ? 'クリア' : 'しっぱい'}</Text>
          <View style={g.card}>
            <Line label="たおした野菜星人" value={`${result.kills}体`} />
            <Line label="拾ったコメ" value={`${result.coinsGot - result.bonus}`} />
            {result.cleared && <Line label="クリアボーナス" value={`+${result.bonus}`} />}
            <Line label="スコア" value={`${result.score}点${result.newBest ? '（新記録！）' : ''}`} />
            <Line label="持っているコメ" value={`${save.coins}`} />
          </View>
          {result.unlocked && <Text style={g.unlock}>ステージ{result.stage + 1}に行けるようになった！</Text>}
          {!result.cleared && <Text style={g.tip}>ヒント：コメで炊飯器や隊員を強化しよう。ボスの弱点の味の隊員を乗せると楽になるよ</Text>}
          <Pressable style={g.btn} onPress={finish}>
            <Text style={g.btnText}>つぎへ</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Line({ label, value }) {
  return (
    <View style={g.line}>
      <Text style={g.label}>{label}</Text>
      <Text style={g.value}>{value}</Text>
    </View>
  );
}

const g = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#140a33' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  big: { fontSize: 44, fontWeight: '900', color: '#ffe14d', textShadowColor: '#ff6b00', textShadowRadius: 6, transform: [{ rotate: '-5deg' }] },
  lose: { color: '#9fd3ff', textShadowColor: '#2a4dff' },
  sub: { color: '#fff', fontSize: 16, fontWeight: '800' },
  card: { alignSelf: 'stretch', backgroundColor: '#ffffff12', borderRadius: 14, padding: 14, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: '#ddd', fontSize: 14 },
  value: { color: '#fff', fontSize: 15, fontWeight: '800' },
  unlock: { color: '#7dffb3', fontWeight: '900' },
  tip: { color: '#ddd', fontSize: 12, textAlign: 'center' },
  btn: { backgroundColor: '#ffe14d', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 48, marginTop: 8 },
  btnText: { fontSize: 18, fontWeight: '900', color: '#3a1d00' },
});
