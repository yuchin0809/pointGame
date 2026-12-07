// ブラウザ版テストの入口。アプリ（App.js）の代わりに Game を表示する
// ・広告やポイントはない（下の灰色の帯は「ここに広告バナーが出る」という目印）
// ・onFinish(score) が呼ばれたら、それを画面に出して「もう一回」できるようにする
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Game from '../Game.js';

function TestApp() {
  const [round, setRound] = useState(1);
  const [finished, setFinished] = useState(null);

  return (
    <View style={s.phone}>
      <View style={s.main}>
        {finished == null ? (
          <Game key={round} onFinish={(score) => setFinished(score)} />
        ) : (
          <View style={s.center}>
            <Text style={s.title}>アプリ側の結果画面（テスト版）</Text>
            <Text style={s.text}>onFinish({finished}) が呼ばれました</Text>
            <Text style={s.small}>本物のアプリでは、ここでポイントが足されて広告が出ます</Text>
            <Pressable style={s.btn} onPress={() => { setFinished(null); setRound((r) => r + 1); }}>
              <Text style={s.btnText}>もう一回あそぶ</Text>
            </Pressable>
            <Pressable onPress={() => { window.localStorage.removeItem('game_save_v1'); setFinished(null); setRound((r) => r + 1); }}>
              <Text style={s.reset}>セーブを消して最初から</Text>
            </Pressable>
          </View>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  title: { fontSize: 18, fontWeight: '800' },
  text: { fontSize: 16 },
  small: { fontSize: 12, color: '#666', textAlign: 'center' },
  btn: { backgroundColor: '#222', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  reset: { color: '#c00', fontSize: 13, padding: 10 },
  banner: { height: 60, marginTop: 16, backgroundColor: '#ddd', alignItems: 'center', justifyContent: 'center' },
  bannerText: { fontSize: 11, color: '#666' },
});

createRoot(document.getElementById('root')).render(<TestApp />);
