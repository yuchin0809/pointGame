// 「コメットすいはんき」ゲームの入口（仕様書3章の約束どおり、アプリはここだけを呼ぶ）
// 流れ：（クリアの直後なら）つづけて出撃 or 格納庫 → プレイ → onFinish(score, info) を1回だけ呼ぶ
// ・結果画面はアプリ側の1つだけ。ゲームの中には結果画面を作らず、見せたい中身は info に入れて渡す
// ・クリアしたら、次にアプリが Game を開いたとき格納庫をとばして「つづけて出撃」画面から始まる
// ・continueAd（アプリが用意するコンティニュー用の動画）は Play に渡す。負けた画面でボタンを押したときだけ動画が出る
import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Hangar from './Hangar.js';
import Ready from './Ready.js';
import Play from './Play.js';
import { applyResult, resultInfo } from './engine.js';
import { loadGame, saveGame } from './save.js';
import { soundSettings, stopMusic } from './sound.js';

export default function Game({ onFinish, continueAd }) {
  const [save, setSave] = useState(null);
  const [stage, setStage] = useState(1);
  const [mode, setMode] = useState('hangar'); // ready | hangar | play
  const [size, setSize] = useState(null);
  const finished = useRef(false);

  useEffect(() => {
    loadGame().then((s) => {
      const next = s.next && s.next <= s.maxStage ? s.next : null;
      setSave(s);
      setStage(next || s.maxStage);
      setMode(next ? 'ready' : 'hangar');
    });
  }, []);

  const update = (s) => {
    setSave(s);
    saveGame(s);
  };

  // 効果音・BGM の ON/OFF（格納庫で切りかえ）。ゲームを閉じたら曲は止める
  useEffect(() => {
    if (save) soundSettings(save);
  }, [save && save.sfx, save && save.bgm]);
  useEffect(() => () => stopMusic(), []);

  // 出撃したら「つづけて出撃」の印は消す（遊びの途中でアプリを閉じたら、次は格納庫から）
  const start = () => {
    update({ ...save, next: null });
    setMode('play');
  };

  // ゲームが1回終わった：セーブして、すぐアプリに伝える。何回呼ばれても1回だけ
  const onEnd = (r) => {
    if (finished.current) return;
    finished.current = true;
    const s = applyResult(save, r);
    update(s);
    onFinish(Math.max(0, Math.floor(r.score)), resultInfo(r, save, s));
  };

  return (
    <View style={g.root} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {!save || !size ? null : mode === 'ready' ? (
        <Ready save={save} stage={stage} onStart={start} onHangar={() => setMode('hangar')} />
      ) : mode === 'hangar' ? (
        <Hangar save={save} stage={stage} setStage={setStage} onChange={update} onStart={start} />
      ) : (
        <Play width={size.width} height={size.height} stage={stage} save={save} onEnd={onEnd} continueAd={continueAd} />
      )}
    </View>
  );
}

const g = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#140a33' },
});
