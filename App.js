import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import mobileAds, { BannerAd, BannerAdSize, useRewardedAd, useInterstitialAd } from 'react-native-google-mobile-ads';
import Game from './src/game/Game';
import { AD, REQ, INTERSTITIAL_EVERY } from './src/ads';
import { RULES, dayKey, login, addGame, addVideo, videosLeft } from './src/rules';
import { load, save } from './src/store';
import { scheduleDaily } from './src/notify';

export default function App() {
  const [s, setS] = useState(null);
  const [screen, setScreen] = useState('home'); // home | game | result
  const [msg, setMsg] = useState('');
  const [gained, setGained] = useState(0);
  const plays = useRef(0);
  const watched = useRef(false);
  const rewarded = useRewardedAd(AD.rewarded, REQ);
  const inter = useInterstitialAd(AD.interstitial, REQ);

  const apply = (fn, state = s) => {
    const r = fn(state, dayKey());
    setS(r.state);
    save(r.state);
    return r.gained;
  };

  useEffect(() => {
    mobileAds().initialize();
    scheduleDaily();
    load().then((st) => {
      const r = login(st, dayKey());
      setS(r.state);
      save(r.state);
      if (r.gained) setMsg(`ログインボーナス +${r.gained}pt（${r.state.streak}日連続）`);
    });
  }, []);

  // 広告は見終わったら次のを読み込んでおく
  useEffect(() => { rewarded.load(); }, [rewarded.load]);
  useEffect(() => { if (rewarded.isClosed) rewarded.load(); }, [rewarded.isClosed]);
  useEffect(() => { inter.load(); }, [inter.load]);
  useEffect(() => { if (inter.isClosed) inter.load(); }, [inter.isClosed]);

  useEffect(() => {
    if (!rewarded.isEarnedReward || !s) return;
    watched.current = true;
    const g = apply(addVideo);
    setGained((x) => x + g);
  }, [rewarded.isEarnedReward]);

  const finishGame = () => {
    watched.current = false;
    setGained(apply(addGame));
    setScreen('result');
  };

  const backHome = () => {
    plays.current += 1;
    // 動画を見た直後には全画面広告を出さない
    if (plays.current % INTERSTITIAL_EVERY === 0 && !watched.current && inter.isLoaded) inter.show();
    setMsg('');
    setScreen('home');
  };

  if (!s) return null;
  const left = videosLeft(s, dayKey());

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>
        <View style={styles.main}>
          {screen === 'home' && (
            <View style={styles.center}>
              <Text style={styles.label}>いまのポイント</Text>
              <Text style={styles.points}>{s.points}pt</Text>
              <Text style={styles.sub}>= {s.points / RULES.ptPerYen}円分 ・ {s.streak}日連続ログイン中</Text>
              {!!msg && <Text style={styles.msg}>{msg}</Text>}
              <Pressable style={styles.btn} onPress={() => setScreen('game')}>
                <Text style={styles.btnText}>ゲームで遊ぶ</Text>
              </Pressable>
              <Text style={styles.note}>{RULES.minExchangePt}pt（{RULES.minExchangePt / RULES.ptPerYen}円分）から交換できるよ（準備中）</Text>
            </View>
          )}

          {screen === 'game' && <Game onFinish={finishGame} />}

          {screen === 'result' && (
            <View style={styles.center}>
              <Text style={styles.points}>+{gained}pt</Text>
              <BannerAd unitId={AD.rect} size={BannerAdSize.MEDIUM_RECTANGLE} requestOptions={REQ} />
              <Pressable
                style={[styles.btn, (!rewarded.isLoaded || left <= 0) && styles.off]}
                disabled={!rewarded.isLoaded || left <= 0}
                onPress={() => rewarded.show()}
              >
                <Text style={styles.btnText}>▶ 動画を見て +{RULES.videoPt}pt（今日あと{left}回）</Text>
              </Pressable>
              <Pressable onPress={backHome}>
                <Text style={styles.link}>ホームへ</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* ボタンとくっつかないよう、上にすき間をあける */}
        <View style={styles.banner}>
          <BannerAd unitId={AD.banner} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={REQ} />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fafafa' },
  main: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  label: { fontSize: 15, color: '#666' },
  points: { fontSize: 48, fontWeight: '700' },
  sub: { fontSize: 14, color: '#666' },
  msg: { fontSize: 15, color: '#c2410c', fontWeight: '600' },
  btn: { backgroundColor: '#222', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  off: { opacity: 0.35 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { fontSize: 15, color: '#444', padding: 12 },
  note: { fontSize: 12, color: '#999', textAlign: 'center' },
  banner: { paddingTop: 16, alignItems: 'center' },
});
