import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Alert, Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import mobileAds, { BannerAd, BannerAdSize, useRewardedAd, useInterstitialAd } from 'react-native-google-mobile-ads';
import Game from './src/game/Game';
import { AD, REQ, INTERSTITIAL_EVERY } from './src/ads';
import { RULES, dayKey, login, addGame, addVideo, videosLeft, requestExchange, cancelRequest } from './src/rules';
import { EXCHANGE_EMAIL, TRADEMARK, newId, mailUrl } from './src/exchange';
import { load, save } from './src/store';
import { scheduleDaily } from './src/notify';

export default function App() {
  const [s, setS] = useState(null);
  const [screen, setScreen] = useState('home'); // home | game | result | exchange
  const [msg, setMsg] = useState('');
  const [gained, setGained] = useState(0);
  const [info, setInfo] = useState(null); // ゲームから来た結果の中身（ステージ・たおした数など）
  const plays = useRef(0);
  const watched = useRef(false);
  const busy = useRef(false);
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
      const r = login(st.uid ? st : { ...st, uid: newId() + newId() }, dayKey());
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

  // ゲームの結果画面とアプリの結果画面を1つにまとめるため、ゲームは info（見せたい中身）も渡せる
  const finishGame = (score, gameInfo) => {
    watched.current = false;
    setInfo(gameInfo && Array.isArray(gameInfo.lines) ? gameInfo : null);
    setGained(apply(addGame));
    setScreen('result');
  };

  const leaveResult = (next) => {
    plays.current += 1;
    // 動画を見た直後には全画面広告を出さない
    if (plays.current % INTERSTITIAL_EVERY === 0 && !watched.current && inter.isLoaded) inter.show();
    setMsg('');
    setScreen(next);
  };

  const openMail = (r) => Linking.openURL(mailUrl(r, s.uid)).catch(() => setMsg('メールアプリを開けなかった'));

  // ポイントを先に引いて保存 → メールを開く。開けなかったときだけ元にもどす
  const exchange = async (yen) => {
    if (busy.current) return; // 2回押しで二重に引かないため
    busy.current = true;
    const r = requestExchange(s, yen, newId(), dayKey());
    if (r.request) {
      setS(r.state);
      await save(r.state);
      try {
        await Linking.openURL(mailUrl(r.request, r.state.uid));
        setMsg(`申し込み番号 ${r.request.id}：メールを送ったら申し込み完了だよ`);
      } catch {
        const back = cancelRequest(r.state, r.request.id);
        setS(back);
        await save(back);
        setMsg('メールアプリを開けなかったから、ポイントは元にもどしたよ');
      }
    }
    busy.current = false;
  };

  const confirmExchange = (yen) =>
    Alert.alert(`Amazonギフトカード ${yen}円分に交換する？`, `${yen * RULES.ptPerYen}ptを使うよ。このあとメールアプリが開くので、そのまま送ってね。`, [
      { text: 'やめる', style: 'cancel' },
      { text: '交換する', onPress: () => exchange(yen) },
    ]);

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
              <Pressable onPress={() => { setMsg(''); setScreen('exchange'); }}>
                <Text style={styles.link}>ポイント交換（{RULES.minExchangePt}ptから）</Text>
              </Pressable>
            </View>
          )}

          {screen === 'exchange' && (
            <ScrollView contentContainerStyle={styles.list}>
              <Text style={styles.label}>交換できるポイント</Text>
              <Text style={styles.points}>{s.points}pt</Text>
              {!!msg && <Text style={styles.msg}>{msg}</Text>}
              {RULES.exchangeYen.map((yen) => {
                const pt = yen * RULES.ptPerYen;
                const ok = !!EXCHANGE_EMAIL && s.points >= pt;
                return (
                  <Pressable key={yen} style={[styles.btn, !ok && styles.off]} disabled={!ok} onPress={() => confirmExchange(yen)}>
                    <Text style={styles.btnText}>Amazonギフトカード {yen}円分（{pt}pt）</Text>
                  </Pressable>
                );
              })}
              {s.requests.map((r) => (
                <Pressable key={r.id} onPress={() => openMail(r)}>
                  <Text style={styles.link}>申し込み {r.id}（{r.yen}円分・{r.date}）メールを開き直す</Text>
                </Pressable>
              ))}
              <Text style={styles.note}>申し込みを確認してから、月に1回まとめてメールで送るよ。{'\n'}{TRADEMARK}</Text>
              <Pressable onPress={() => { setMsg(''); setScreen('home'); }}>
                <Text style={styles.link}>ホームへ</Text>
              </Pressable>
            </ScrollView>
          )}

          {screen === 'game' && <Game onFinish={finishGame} />}

          {screen === 'result' && (
            <ScrollView contentContainerStyle={styles.list}>
              {!!info?.title && <Text style={styles.gameTitle}>{info.title}</Text>}
              {!!info?.sub && <Text style={styles.sub}>{info.sub}</Text>}
              <Text style={styles.points}>+{gained}pt</Text>
              {!!info && (
                <View style={styles.card}>
                  {info.lines.map((l, i) => (
                    <View key={i} style={styles.line}>
                      <Text style={styles.sub}>{l.label}</Text>
                      <Text style={styles.value}>{l.value}</Text>
                    </View>
                  ))}
                </View>
              )}
              {!!info?.note && <Text style={styles.note}>{info.note}</Text>}
              <BannerAd unitId={AD.rect} size={BannerAdSize.MEDIUM_RECTANGLE} requestOptions={REQ} />
              <Pressable
                style={[styles.btn, (!rewarded.isLoaded || left <= 0) && styles.off]}
                disabled={!rewarded.isLoaded || left <= 0}
                onPress={() => rewarded.show()}
              >
                <Text style={styles.btnText}>▶ 動画を見て +{RULES.videoPt}pt（今日あと{left}回）</Text>
              </Pressable>
              <View style={styles.row}>
                <Pressable onPress={() => leaveResult('game')}>
                  <Text style={styles.link}>もう1回あそぶ</Text>
                </Pressable>
                <Pressable onPress={() => leaveResult('home')}>
                  <Text style={styles.link}>ホームへ</Text>
                </Pressable>
              </View>
            </ScrollView>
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
  list: { alignItems: 'center', gap: 16, padding: 24 },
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
  gameTitle: { fontSize: 32, fontWeight: '900' },
  card: { alignSelf: 'stretch', backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  value: { fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
});
