// ブラウザ版テストの入口。アプリ（App.js）の代わりに Game を表示する
// ・広告やポイントはない（下の灰色の帯は「ここに広告バナーが出る」という目印）
// ・onFinish(score, info) が呼ばれたら、アプリの結果画面のまねをして出し、次のステージへ（負けたら もう1回）遊べるようにする
// ・continueAd（コンティニュー用の動画）は、にせものの「動画」を3秒見せる。途中で閉じると復活しない（本物と同じ）
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Game from '../Game.js';

const SAVE_KEY = 'game_save_v1';
// テスト用：ステージ11（2周目）からすぐ遊べるように、そこまで進んだくらいの強さのセーブを作る
// クリアした直後は、セーブに「次のステージ」が入っている（ボタンの文字を変えるため）
function nextStage() {
  try { return (JSON.parse(window.localStorage.getItem(SAVE_KEY) || 'null') || {}).next || null; } catch { return null; }
}

function warpSave(stage) {
  const base = JSON.parse(window.localStorage.getItem(SAVE_KEY) || 'null') || {};
  const s = {
    v: 1, coins: 0, best: 0, vib: true, ...base,
    maxStage: Math.max(stage, base.maxStage || 1), next: stage,
    // ロボットで遊んだとき、そのステージに着いたくらいの強さ
    upg: stage >= 41 ? { pow: 33, rapid: 15, hp: 8 } : stage >= 21 ? { pow: 13, rapid: 9, hp: 4 } : { pow: 6, rapid: 5, hp: 2 },
    crew: stage >= 41 ? { ume: 20, shake: 20, tuna: 1, yukari: 1, konbu: 1, tenmusu: 1 } : stage >= 21 ? { ume: 15, shake: 15, tuna: 1, yukari: 1 } : { ume: 8, shake: 8, tuna: 1 },
    // 味方スキル（格納庫でコメで買うもの）
    skills: stage >= 41 ? { orbit: 3, guard: 3, revenge: 3, regen: 2, crit: 2, drone: 1, laser: 1 }
      : stage >= 21 ? { orbit: 2, guard: 2, revenge: 1, regen: 1, crit: 1 } : { orbit: 1, guard: 1 },
    slots: ['ume', 'shake'],
  };
  window.localStorage.setItem(SAVE_KEY, JSON.stringify(s));
}

// にせもののコンティニュー動画（本物のアプリでは AdMob の動画広告）
function FakeAd({ ad, onClose }) {
  const [sec, setSec] = useState(3);
  useEffect(() => {
    const id = setInterval(() => setSec((x) => x - 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (sec <= 0) { onClose(); ad.reward(); }
  }, [sec]);
  return (
    <View style={s.ad}>
      <Text style={s.adText}>動画広告（テスト版）</Text>
      <Text style={s.adSec}>あと {Math.max(0, sec)} 秒</Text>
      <Text style={s.adSmall}>最後まで見ると復活。×で閉じると復活しない</Text>
      <Pressable style={s.adClose} onPress={onClose}><Text style={s.adCloseText}>× 閉じる</Text></Pressable>
    </View>
  );
}

function TestApp() {
  const [round, setRound] = useState(1);
  const [finished, setFinished] = useState(null);
  const [adReady, setAdReady] = useState(true);
  const [adOpen, setAdOpen] = useState(null);
  // アプリと同じ形の continueAd：ready が true のときだけボタンが出る。show(cb) で動画 → 最後まで見たら cb()
  const continueAd = {
    ready: adReady,
    show: (cb) => {
      setAdReady(false);
      setAdOpen({ reward: cb });
    },
  };
  const warp = (st) => { warpSave(st); setFinished(null); setRound((r) => r + 1); };
  // テスト用のワープ（11：2周目のくせ ／ 21：激辛・ボスの特性 ／ 41：超激辛）
  const warps = (
    <View style={s.warpRow}>
      <Text style={s.warpHead}>テスト用ワープ：</Text>
      {[11, 21, 41].map((st) => (
        <Pressable key={st} onPress={() => warp(st)}><Text style={s.warp}>ステージ{st}</Text></Pressable>
      ))}
    </View>
  );

  return (
    <View style={s.phone}>
      <View style={s.main}>
        {finished == null ? (
          <Game key={round} onFinish={(score, info) => setFinished({ score, info })} continueAd={continueAd} />
        ) : (
          <ScrollView contentContainerStyle={s.center}>
            <Text style={s.small}>アプリ側の結果画面（テスト版）</Text>
            {!!finished.info?.title && <Text style={s.big}>{finished.info.title}</Text>}
            {!!finished.info?.sub && <Text style={s.text}>{finished.info.sub}</Text>}
            <Text style={s.small}>onFinish({finished.score}, info) が呼ばれました。本物のアプリでは、ここでポイントが足されて広告が出ます</Text>
            {!!finished.info?.lines && (
              <View style={s.card}>
                {finished.info.lines.map((l, i) => (
                  <View key={i} style={s.line}>
                    <Text style={s.label}>{l.label}</Text>
                    <Text style={s.value}>{l.value}</Text>
                  </View>
                ))}
              </View>
            )}
            {!!finished.info?.note && <Text style={s.note}>{finished.info.note}</Text>}
            <Pressable style={s.btn} onPress={() => { setFinished(null); setRound((r) => r + 1); }}>
              <Text style={s.btnText}>{nextStage() ? `次のステージへ（ステージ${nextStage()}）` : 'もう1回あそぶ'}</Text>
            </Pressable>
            <Pressable onPress={() => { window.localStorage.removeItem(SAVE_KEY); setFinished(null); setRound((r) => r + 1); }}>
              <Text style={s.reset}>セーブを消して最初から</Text>
            </Pressable>
            {warps}
          </ScrollView>
        )}
      </View>
      <View style={s.banner}>
        <Text style={s.bannerText}>（ここにアプリの広告バナーが出る：テスト版なので広告なし）</Text>
        {warps}
      </View>
      {adOpen && <FakeAd ad={adOpen} onClose={() => { setAdOpen(null); setTimeout(() => setAdReady(true), 1000); }} />}
    </View>
  );
}

const s = StyleSheet.create({
  phone: { flex: 1, width: '100%', maxWidth: 430, alignSelf: 'center', backgroundColor: '#fafafa' },
  main: { flex: 1 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  big: { fontSize: 32, fontWeight: '900' },
  card: { alignSelf: 'stretch', backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 14, color: '#666' },
  value: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 13, color: '#444', textAlign: 'center' },
  text: { fontSize: 16 },
  small: { fontSize: 12, color: '#666', textAlign: 'center' },
  btn: { backgroundColor: '#222', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  reset: { color: '#c00', fontSize: 13, padding: 10 },
  banner: { height: 60, marginTop: 16, backgroundColor: '#ddd', alignItems: 'center', justifyContent: 'center' },
  bannerText: { fontSize: 11, color: '#666' },
  warp: { color: '#06c', fontSize: 13, padding: 6 },
  warpRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  warpHead: { color: '#555', fontSize: 12 },
  ad: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 12 },
  adText: { color: '#fff', fontSize: 22, fontWeight: '900' },
  adSec: { color: '#ffe14d', fontSize: 40, fontWeight: '900' },
  adSmall: { color: '#aaa', fontSize: 12 },
  adClose: { position: 'absolute', top: 14, right: 14, padding: 8 },
  adCloseText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

createRoot(document.getElementById('root')).render(<TestApp />);
