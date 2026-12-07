// ブラウザ版テストの入口。アプリ（App.js）の代わりに Game を表示する
// ・広告やポイントはない（下の灰色の帯は「ここに広告バナーが出る」という目印）
// ・onFinish(score, info) が呼ばれたら、アプリの結果画面のまねをして出し、「もう1回あそぶ」できるようにする
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Game from '../Game.js';

function TestApp() {
  const [round, setRound] = useState(1);
  const [finished, setFinished] = useState(null);

  return (
    <View style={s.phone}>
      <View style={s.main}>
        {finished == null ? (
          <Game key={round} onFinish={(score, info) => setFinished({ score, info })} />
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
              <Text style={s.btnText}>もう1回あそぶ</Text>
            </Pressable>
            <Pressable onPress={() => { window.localStorage.removeItem('game_save_v1'); setFinished(null); setRound((r) => r + 1); }}>
              <Text style={s.reset}>セーブを消して最初から</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>
      <View style={s.banner}>
        <Text style={s.bannerText}>（ここにアプリの広告バナーが出る：テスト版なので広告なし）</Text>
      </View>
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
});

createRoot(document.getElementById('root')).render(<TestApp />);
