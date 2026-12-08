import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Alert, Linking, Share, TextInput } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { DelaGothicOne_400Regular } from '@expo-google-fonts/dela-gothic-one';
import { ZenKakuGothicNew_500Medium, ZenKakuGothicNew_700Bold, ZenKakuGothicNew_900Black } from '@expo-google-fonts/zen-kaku-gothic-new';
import mobileAds, { BannerAd, BannerAdSize, useRewardedAd, useInterstitialAd } from 'react-native-google-mobile-ads';
import Game from './src/game/Game';
import { AD, REQ, INTERSTITIAL_EVERY } from './src/ads';
import { RULES, dayKey, videosLeft, canDoubleLogin } from './src/rules';
import { EXCHANGE_EMAIL, TRADEMARK, mailUrl } from './src/exchange';
import * as api from './src/api';
import { scheduleDaily } from './src/notify';
import { C, T } from './src/theme';

const num = (x) => x.toLocaleString();
const yen = (pt) => num(Math.floor(pt / RULES.ptPerYen)); // 円は切り捨て（624.1円分 → 624円分）

export default function App() {
  const [fontsLoaded] = useFonts({
    DelaGothicOne_400Regular, ZenKakuGothicNew_500Medium, ZenKakuGothicNew_700Bold, ZenKakuGothicNew_900Black,
  });
  const [s, setS] = useState(null);
  const [screen, setScreen] = useState('home'); // home | game | result | exchange
  const [msg, setMsg] = useState('');
  const [gained, setGained] = useState(0);
  const [info, setInfo] = useState(null); // ゲームから来た結果の中身（ステージ・たおした数など）
  const [doubled, setDoubled] = useState(false); // この結果で「動画で2倍」を使ったか
  const [code, setCode] = useState(''); // 機種変更：前のスマホの引き継ぎコード
  const plays = useRef(0);
  const watched = useRef(false);
  const busy = useRef(false);
  const contDone = useRef(null); // コンティニュー動画を見終わったらゲームに知らせる
  const inter = useInterstitialAd(AD.interstitial, REQ);

  // ポイントを変える処理（api）を呼んで、画面の数字を最新にする。通信できなかったら知らせて null
  const run = async (promise) => {
    try {
      const r = await promise;
      setS(r.state);
      return r;
    } catch {
      setMsg('通信できなかった。電波のいい所でもう一度ためしてね');
      return null;
    }
  };

  useEffect(() => {
    mobileAds().initialize();
    scheduleDaily();
    api.start().then((r) => {
      setS(r.state);
      if (r.offline) setMsg('通信できなかったので、前のポイントを表示してるよ');
      else if (r.gained) setMsg(`ログインボーナス +${r.gained}pt`);
    });
  }, []);

  // 動画広告は4か所。場所ごとに広告の枠を分けて、AdMobでどこが稼いでるか見えるようにする
  // Googleに「この人(uid)が、どの場所(kind)の動画を見た」と知らせてもらい、サーバーがポイントをつける
  const uid = s?.uid;
  const late = (r) => r?.late && setMsg('ポイントは少しあとでふえるよ。あとでアプリを開き直してね');
  const rewarded = useReward(AD.rewarded, 'video', uid, async () => {
    watched.current = true;
    const onResult = screen === 'result';
    const r = await run(api.reward('video'));
    if (onResult) setGained((x) => x + (r?.gained ?? 0));
    else if (r?.gained) setMsg(`動画で +${r.gained}pt ゲット！`);
    late(r);
  });
  const double = useReward(AD.double, 'double', uid, async () => {
    watched.current = true;
    setDoubled(true);
    const r = await run(api.reward('double'));
    setGained((x) => x + (r?.gained ?? 0));
    late(r);
  });
  const loginX2 = useReward(AD.loginX2, 'loginX2', uid, async () => {
    const r = await run(api.reward('loginX2'));
    if (r?.gained) setMsg(`ログインボーナス2倍！ +${r.gained}pt`);
    late(r);
  });
  const cont = useReward(AD.cont, 'cont', uid, () => {
    contDone.current?.();
    contDone.current = null;
  });

  useEffect(() => { inter.load(); }, [inter.load]);
  useEffect(() => { if (inter.isClosed) inter.load(); }, [inter.isClosed]);
  useEffect(() => { // 全画面広告も、読み込みに失敗したら1分後にやり直す
    if (!inter.error) return;
    const t = setTimeout(inter.load, 60000);
    return () => clearTimeout(t);
  }, [inter.error]);

  const go = (next) => {
    setMsg('');
    setScreen(next);
  };

  // ゲームの結果画面とアプリの結果画面を1つにまとめるため、ゲームは info（見せたい中身）も渡せる
  const finishGame = async (score, gameInfo) => {
    watched.current = false;
    contDone.current = null;
    setDoubled(false);
    setInfo(gameInfo && Array.isArray(gameInfo.lines) ? gameInfo : null);
    setGained(0);
    setScreen('result');
    const r = await run(api.game());
    if (r) setGained(r.gained);
  };

  const leaveResult = (next) => {
    plays.current += 1;
    // 動画を見た直後には全画面広告を出さない
    if (plays.current % INTERSTITIAL_EVERY === 0 && !watched.current && inter.isLoaded) inter.show();
    go(next);
  };

  const openMail = (r) => Linking.openURL(mailUrl(r, s.uid)).catch(() => setMsg('メールアプリを開けなかった'));

  // ポイントを先に引いて保存 → メールを開く。開けなかったときだけ元にもどす
  const exchange = async (y) => {
    if (busy.current) return; // 2回押しで二重に引かないため
    busy.current = true;
    const r = await run(api.exchange(y));
    if (r?.request) {
      try {
        await Linking.openURL(mailUrl(r.request, r.state.uid));
        setMsg(`申し込み番号 ${r.request.id}：メールを送ったら申し込み完了だよ`);
      } catch {
        if (await run(api.cancel(r.request.id))) setMsg('メールアプリを開けなかったから、ポイントは元にもどしたよ');
      }
    }
    busy.current = false;
  };

  const confirmExchange = (y) =>
    Alert.alert(`Amazonギフトカード ${y}円分に交換する？`, `${num(y * RULES.ptPerYen)}ptを使うよ。このあとメールアプリが開くので、そのまま送ってね。`, [
      { text: 'やめる', style: 'cancel' },
      { text: '交換する', onPress: () => exchange(y) },
    ]);

  const confirmRestore = () =>
    Alert.alert('前のスマホのポイントを引き継ぐ？', 'このスマホの今のポイントは、前のスマホのポイントに置きかわるよ。', [
      { text: 'やめる', style: 'cancel' },
      {
        text: '引き継ぐ',
        onPress: async () => {
          const st = await api.restore(code);
          if (!st) return setMsg('引き継げなかった。コードと通信を確かめてね');
          setS(st);
          setCode('');
          setMsg('引き継いだよ！');
        },
      },
    ]);

  if (!s || !fontsLoaded) return null;
  const left = videosLeft(s, dayKey());
  const canVideo = rewarded.isLoaded && left > 0;
  // ゲームに渡す：ready なら「動画でコンティニュー」を出してよい。show(cb) で動画 → 見終わったら cb()
  const contAd = { ready: cont.isLoaded, show: (cb) => { contDone.current = cb; cont.show(); } };
  const toGo = RULES.minExchangePt - s.points;
  // 勝ったら「つぎへ」、負けたら「もう1回」。shortcut: ゲームの sub（「ステージ3 クリア」）の文字で見分けている。先輩が info に cleared を足したらそれを使う
  const next = info?.sub?.endsWith('クリア') ? 'つぎへ' : 'もう1回';
  const ground = screen === 'game' ? C.game : screen === 'exchange' ? C.cream : C.yellow;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[st.root, { backgroundColor: ground }]}>
        <View style={st.main}>
          {screen === 'home' && (
            <ScrollView contentContainerStyle={st.scroll}>
              <View style={st.head}>
                <View style={st.logo}>
                  <View style={st.coin}><Text style={[T.display, st.coinP]}>P</Text></View>
                  <Text style={[T.display, st.logoText]}>PointGame</Text>
                </View>
                <Btn style={st.pill} onPress={() => go('exchange')} label="ポイント交換">
                  <Text style={[T.black, st.pillText]}>交換</Text>
                </Btn>
              </View>

              <View style={st.pad}>
                <View style={st.between}>
                  <Text style={[T.bold, st.label]}>いまのポイント</Text>
                  <Text style={[T.black, st.yenChip]}>{yen(s.points)}円分</Text>
                </View>
                <View style={st.bigRow}>
                  <Text style={[T.display, st.big]} adjustsFontSizeToFit numberOfLines={1}>{num(s.points)}</Text>
                  <Text style={[T.display, st.bigPt]}>pt</Text>
                </View>
                <View style={st.bar}>
                  <View style={[st.barFill, { width: `${Math.min(100, (s.points / RULES.minExchangePt) * 100)}%` }]} />
                </View>
                <Text style={[T.bold, st.caption]}>
                  {toGo > 0 ? `${yen(RULES.minExchangePt)}円分まで あと ${num(toGo)}pt` : '交換できるよ！'}
                </Text>
                {!!msg && <Text style={[T.black, st.msg]}>{msg}</Text>}
              </View>

              <Stamps streak={s.streak}>
                {canDoubleLogin(s, dayKey()) && (
                  <Btn style={st.x2} disabled={!loginX2.isLoaded} onPress={() => loginX2.show()} label="動画を見てログインボーナスを2倍にする">
                    <Text style={[T.black, st.x2Text]}>▶ 動画でログボ2倍</Text>
                  </Btn>
                )}
              </Stamps>

              <View style={[st.pad, st.gap]}>
                <Btn style={st.primary} shadow={C.olive} onPress={() => go('game')} label="ゲームであそぶ">
                  <Text style={[T.display, st.primaryText]}>▶ ゲームであそぶ</Text>
                </Btn>
                <Btn style={st.videoSmall} disabled={!canVideo} onPress={() => rewarded.show()} label="動画を見てポイントをもらう">
                  <Text style={[T.black, st.videoSmallText]}>
                    動画を見て <Text style={st.redChip}> +{RULES.videoPt}pt </Text>
                  </Text>
                  <Text style={[T.bold, st.small]}>今日あと{left}回</Text>
                </Btn>
              </View>
            </ScrollView>
          )}

          {screen === 'game' && (
            <View style={st.main}>
              <View style={st.gameHead}>
                <Btn style={st.round} onPress={() => go('home')} label="ゲームをやめる">
                  <Text style={[T.black, st.x]}>✕</Text>
                </Btn>
              </View>
              <View style={st.main}>
                <Game onFinish={finishGame} continueAd={contAd} />
              </View>
            </View>
          )}

          {screen === 'result' && (
            <ScrollView contentContainerStyle={[st.scroll, st.resultPad]}>
              <View style={st.resTop}>
                <View style={st.resCoin}>
                  <Text style={[T.display, st.resCoinNum]}>+{num(gained)}</Text>
                  <Text style={[T.display, st.resCoinPt]}>pt</Text>
                </View>
                <View style={st.resText}>
                  <Text style={[T.display, st.resTitle]}>{info?.title || 'ゲット！'}</Text>
                  {!!info?.sub && <Text style={[T.black, st.label]}>{info.sub}</Text>}
                  <Text style={[T.bold, st.small]}>合計 {num(s.points)}pt</Text>
                </View>
              </View>

              {/* 広告（四角）からはなすため、2倍ボタンは上のほうに置く */}
              <Btn style={st.x2Big} disabled={doubled || !double.isLoaded} dim={!doubled} onPress={() => double.show()} label="動画を見てゲームのポイントを2倍にする">
                <Text style={[T.display, st.x2BigText]}>{doubled ? '2倍にした！' : `▶ 動画でポイント2倍 +${RULES.gamePt}pt`}</Text>
              </Btn>

              {!!info?.lines.length && (
                <View style={[st.card, st.lines]}>
                  {info.lines.map((l, i) => (
                    <View key={i} style={[st.lineRow, i > 0 && st.lineTop]}>
                      <Text style={[T.medium, st.lineText]}>{l.label}</Text>
                      <Text style={[T.black, st.lineText]}>{l.value}</Text>
                    </View>
                  ))}
                </View>
              )}
              {!!info?.note && <Text style={[T.black, st.noteChip]}>{info.note}</Text>}

              <View style={st.rect}>
                <BannerAd unitId={AD.rect} size={BannerAdSize.MEDIUM_RECTANGLE} requestOptions={REQ} />
              </View>

              <View style={st.gap}>
                <Btn style={st.videoBig} disabled={!canVideo} onPress={() => rewarded.show()} label="動画を見てポイントをもらう">
                  <Text style={[T.display, st.videoBigText]}>▶ 動画を見て +{RULES.videoPt}pt</Text>
                  <Text style={[T.bold, st.videoBigSub]}>あと{left}回</Text>
                </Btn>
                <View style={st.row2}>
                  <Btn style={st.half} onPress={() => leaveResult('game')} label={next}>
                    <Text style={[T.display, st.halfText]}>{next}</Text>
                  </Btn>
                  <Btn style={[st.half, st.ghost]} shadow="transparent" onPress={() => leaveResult('home')} label="ホームにもどる">
                    <Text style={[T.black, st.halfText]}>ホーム</Text>
                  </Btn>
                </View>
              </View>
            </ScrollView>
          )}

          {screen === 'exchange' && (
            <ScrollView contentContainerStyle={st.scroll}>
              <View style={[st.head, st.headLeft]}>
                <Btn style={st.round} onPress={() => go('home')} label="ホームにもどる">
                  <Text style={[T.black, st.x]}>←</Text>
                </Btn>
                <Text style={[T.display, st.exTitle]}>ポイント交換</Text>
              </View>

              <View style={[st.pad, st.gap]}>
                <View style={st.balance}>
                  <Text style={[T.bold, st.balanceLabel]}>交換できるポイント</Text>
                  <View style={st.bigRow}>
                    <Text style={[T.display, st.balanceNum]}>{num(s.points)}</Text>
                    <Text style={[T.display, st.balancePt]}>pt</Text>
                    <Text style={[T.bold, st.balanceYen]}>{yen(s.points)}円分</Text>
                  </View>
                  <View style={st.darkBar}>
                    <View style={[st.darkFill, { width: `${Math.min(100, (s.points / RULES.minExchangePt) * 100)}%` }]} />
                  </View>
                  <Text style={[T.bold, st.balanceLabel]}>{num(RULES.minExchangePt)}pt（{yen(RULES.minExchangePt)}円分）から交換できるよ</Text>
                </View>

                {!!msg && <Text style={[T.black, st.msg]}>{msg}</Text>}
                <Text style={[T.display, st.h2]}>交換先をえらぶ</Text>

                {RULES.exchangeYen.map((y) => {
                  const pt = y * RULES.ptPerYen;
                  const ok = !!EXCHANGE_EMAIL && s.points >= pt;
                  return (
                    <View key={y} style={[st.card, st.giftRow]}>
                      <View style={st.giftIcon}><Text style={[T.display, st.giftIconText]}>¥</Text></View>
                      <View style={st.giftText}>
                        <Text style={[T.black, st.giftName]}>Amazonギフトカード</Text>
                        <Text style={[T.bold, st.small]}>{num(y)}円分 ・ {num(pt)}pt</Text>
                      </View>
                      <Btn style={[st.giftBtn, ok ? st.giftOk : st.giftNg]} shadow={ok ? C.ink : 'transparent'} disabled={!ok} dim={false} onPress={() => confirmExchange(y)} label={`${y}円分に交換`}>
                        <Text style={[T.black, ok ? st.giftOkText : st.giftNgText]}>{ok ? '交換する' : `あと${num(pt - s.points)}pt`}</Text>
                      </Btn>
                    </View>
                  );
                })}

                {s.requests.length > 0 && <Text style={[T.display, st.h2]}>申し込みの履歴</Text>}
                {s.requests.map((r) => (
                  <Pressable key={r.id} style={st.history} onPress={() => openMail(r)} accessibilityRole="button">
                    <Text style={[T.bold, st.small]}>{r.date}　{num(r.yen)}円分（{r.id}）</Text>
                    <Text style={[T.black, st.historyLink]}>メールを開き直す</Text>
                  </Pressable>
                ))}

                <Text style={[T.medium, st.note]}>申し込みを確認してから、月に1回まとめてメールで送るよ。{'\n'}ポイントは最後に使った日から{RULES.expireDays}日で消えるよ。</Text>
                <Text style={[T.medium, st.tm]}>{TRADEMARK}</Text>

                {!!api.SERVER && (
                  <View style={[st.card, st.transfer]}>
                    <Text style={[T.display, st.h2]}>機種変更するとき</Text>
                    <Text style={[T.medium, st.note]}>引き継ぎコードを新しいスマホで入れると、ポイントをそのまま使えるよ。人には絶対に見せないでね（ポイントを取られちゃう）。</Text>
                    <Btn style={st.x2} onPress={() => Share.share({ message: api.transferCode() })} label="引き継ぎコードを保存する">
                      <Text style={[T.black, st.x2Text]}>引き継ぎコードを保存する</Text>
                    </Btn>
                    <TextInput value={code} onChangeText={setCode} placeholder="前のスマホの引き継ぎコード" autoCapitalize="none" autoCorrect={false} style={[T.medium, st.input]} accessibilityLabel="前のスマホの引き継ぎコード" />
                    <Btn style={[st.x2, st.ghost]} shadow="transparent" disabled={!code.trim()} onPress={confirmRestore} label="引き継ぐ">
                      <Text style={[T.black, st.x2Text]}>引き継ぐ</Text>
                    </Btn>
                  </View>
                )}
                {!!api.SERVER && (
                  <View style={st.links}>
                    <Text style={[T.bold, st.historyLink]} accessibilityRole="link" onPress={() => Linking.openURL(`${api.SERVER}/terms`)}>利用規約</Text>
                    <Text style={[T.bold, st.historyLink]} accessibilityRole="link" onPress={() => Linking.openURL(`${api.SERVER}/privacy`)}>プライバシーポリシー</Text>
                  </View>
                )}
              </View>
            </ScrollView>
          )}
        </View>

        {/* 結果画面は四角い広告があるのでバナーは出さない。ボタンとくっつかないよう上にすき間をあける */}
        {screen !== 'result' && (
          <View style={st.banner}>
            <BannerAd unitId={AD.banner} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={REQ} />
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// 動画広告1つぶん：読み込み → 見終わったら onEarn → 次のを読み込む
// uid と kind をGoogleにわたしておくと、見終わったときGoogleからサーバーに「見た」と知らせが届く（SSV）
function useReward(unitId, kind, uid, onEarn) {
  const ad = useRewardedAd({
    adUnitId: uid ? unitId : null, // uid がわかるまでは読み込まない
    requestOptions: { ...REQ, serverSideVerificationOptions: { userId: uid, customData: kind } },
  });
  const earn = useRef(onEarn);
  earn.current = onEarn; // いつも最新の画面・ポイントで処理するため
  useEffect(() => { if (ad.status === 'closed') ad.load(); }, [ad.status]);
  // 読み込みに失敗したら少し待ってやり直す（10秒→20秒→40秒…最大5分）。やり直さないとボタンがずっとグレーのまま
  const tries = useRef(0);
  useEffect(() => {
    if (ad.status === 'loaded') tries.current = 0;
    if (ad.status !== 'error' && ad.status !== 'no-fill') return;
    const t = setTimeout(ad.load, Math.min(10000 * 2 ** tries.current++, 300000));
    return () => clearTimeout(t);
  }, [ad.status]);
  useEffect(() => { if (ad.earnedReward) earn.current(); }, [ad.earnedReward]);
  return { ...ad, isLoaded: ad.status === 'loaded' };
}

// 押すと沈むボタン（太い黒ふち＋ずらした影）
function Btn({ onPress, disabled, style, shadow = C.ink, label, dim = true, children }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [st.btn, { shadowColor: shadow }, style, pressed && st.pressed, disabled && dim && st.off]}
    >
      {children}
    </Pressable>
  );
}

// ログインスタンプ：来た日は赤い「済」、今日は黄色、7日目は黒
function Stamps({ streak, children }) {
  const today = ((Math.max(streak, 1) - 1) % RULES.streakDays) + 1;
  return (
    <View style={[st.card, st.stampCard]}>
      <View style={st.between}>
        <Text style={[T.display, st.h2]}>ログインスタンプ</Text>
        <Text style={[T.bold, st.small]}>
          {RULES.streakDays}日目で <Text style={[T.black, { color: C.red }]}>+{RULES.streakBonusPt}pt</Text>
        </Text>
      </View>
      <View style={st.stamps}>
        {Array.from({ length: RULES.streakDays }, (_, i) => i + 1).map((d) => {
          const done = d < today, now = d === today, last = d === RULES.streakDays && !now;
          const mark = done ? '済' : now ? `+${RULES.loginPt}` : last ? `+${RULES.streakBonusPt}` : '';
          return (
            <View key={d} style={st.stampCol}>
              <View style={[st.dot, done && st.dotDone, now && st.dotNow, last && st.dotLast, d > today && !last && st.dotFuture]}>
                <Text style={[T.display, { fontSize: done ? 15 : 11, color: done ? C.red : last ? C.yellow : C.ink }]}>{mark}</Text>
              </View>
              <Text style={[T.bold, st.tiny]}>{d}日目</Text>
            </View>
          );
        })}
      </View>
      {children}
    </View>
  );
}

const hard = (y) => ({ shadowOffset: { width: 0, height: y }, shadowOpacity: 1, shadowRadius: 0 });

const st = StyleSheet.create({
  root: { flex: 1 },
  main: { flex: 1 },
  scroll: { paddingBottom: 16 },
  pad: { paddingHorizontal: 20 },
  gap: { gap: 14 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  head: { height: 60, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headLeft: { justifyContent: 'flex-start', gap: 12 },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coin: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  coinP: { color: C.yellow, fontSize: 15 },
  logoText: { fontSize: 21, color: C.ink },
  pill: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.paper, minHeight: 44, ...hard(3) },
  pillText: { fontSize: 15, color: C.ink },

  label: { fontSize: 14, color: C.ink },
  yenChip: { backgroundColor: C.ink, color: C.yellow, fontSize: 14, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, overflow: 'hidden' },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  big: { fontSize: 64, color: C.ink, flexShrink: 1 },
  bigPt: { fontSize: 24, color: C.ink },
  bar: { height: 16, marginTop: 10, borderWidth: 2, borderColor: C.ink, borderRadius: 10, backgroundColor: C.paper, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.red },
  caption: { marginTop: 8, fontSize: 13, color: C.ink },
  msg: { marginTop: 10, fontSize: 14, color: C.red },

  card: { backgroundColor: C.paper, borderWidth: 2, borderColor: C.ink, borderRadius: 18, shadowColor: C.ink, ...hard(4) },
  stampCard: { marginTop: 22, marginHorizontal: 20, padding: 16, gap: 14 },
  h2: { fontSize: 17, color: C.ink },
  small: { fontSize: 13, color: C.ink },
  tiny: { fontSize: 11, color: C.ink },
  stamps: { flexDirection: 'row', justifyContent: 'space-between' },
  stampCol: { alignItems: 'center', gap: 5 },
  dot: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: C.ink, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' },
  dotDone: { borderColor: C.red, transform: [{ rotate: '-14deg' }] },
  dotNow: { backgroundColor: C.yellow },
  dotLast: { backgroundColor: C.ink },
  dotFuture: { borderStyle: 'dashed', borderColor: '#A9A595' },

  btn: { borderWidth: 2, borderColor: C.ink, borderRadius: 16, alignItems: 'center', justifyContent: 'center', minHeight: 44, ...hard(4) },
  pressed: { transform: [{ translateY: 3 }], shadowOffset: { width: 0, height: 1 } },
  off: { opacity: 0.45 },
  primary: { marginTop: 22, height: 66, borderRadius: 18, backgroundColor: C.ink, ...hard(5) },
  primaryText: { fontSize: 21, color: C.yellow },
  videoSmall: { height: 54, backgroundColor: C.paper, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16 },
  videoSmallText: { fontSize: 16, color: C.ink },
  x2: { height: 44, backgroundColor: C.yellow, borderRadius: 12, ...hard(3) },
  x2Text: { fontSize: 14, color: C.ink },
  x2Big: { height: 56, borderRadius: 16, backgroundColor: C.ink, shadowColor: C.olive, ...hard(4) },
  x2BigText: { fontSize: 16, color: C.yellow },
  redChip: { backgroundColor: C.red, color: C.paper, fontSize: 13 },

  gameHead: { height: 56, paddingHorizontal: 20, justifyContent: 'center' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.paper, ...hard(3) },
  x: { fontSize: 16, color: C.ink },

  resultPad: { paddingHorizontal: 20, paddingTop: 14, gap: 16 },
  resTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  resCoin: { width: 108, height: 108, borderRadius: 54, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', paddingTop: 36, transform: [{ rotate: '-6deg' }], shadowColor: C.olive, ...hard(5) },
  resCoinNum: { fontSize: 32, color: C.yellow },
  resCoinPt: { fontSize: 14, color: C.yellow, marginLeft: 2 },
  resText: { flexShrink: 1, gap: 2 },
  resTitle: { fontSize: 30, color: C.ink },
  lines: { paddingVertical: 6, paddingHorizontal: 16 },
  lineRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lineTop: { borderTopWidth: 1, borderTopColor: C.line },
  lineText: { fontSize: 14, color: C.ink },
  noteChip: { alignSelf: 'flex-start', backgroundColor: C.ink, color: C.paper, fontSize: 13, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, overflow: 'hidden' },
  rect: { alignItems: 'center', marginBottom: 28 }, // 下のボタンを押すつもりで広告を押さないよう、すき間を広くとる
  videoBig: { height: 64, borderRadius: 18, backgroundColor: C.red, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, ...hard(5) },
  videoBigText: { fontSize: 18, color: C.paper },
  videoBigSub: { fontSize: 13, color: C.paper },
  row2: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, height: 54, backgroundColor: C.paper },
  ghost: { backgroundColor: 'transparent' },
  halfText: { fontSize: 16, color: C.ink },

  exTitle: { fontSize: 22, color: C.ink },
  balance: { backgroundColor: C.ink, borderRadius: 18, padding: 18, gap: 4 },
  balanceLabel: { fontSize: 12, color: '#D6D2C2' },
  balanceNum: { fontSize: 38, color: C.yellow },
  balancePt: { fontSize: 16, color: C.yellow },
  balanceYen: { marginLeft: 'auto', fontSize: 14, color: C.paper },
  darkBar: { height: 12, borderRadius: 6, backgroundColor: '#3A3830', overflow: 'hidden', marginVertical: 6 },
  darkFill: { height: '100%', backgroundColor: C.yellow },
  giftRow: { height: 76, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16 },
  giftIcon: { width: 46, height: 46, borderRadius: 12, backgroundColor: C.yellow, borderWidth: 2, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  giftIconText: { fontSize: 18, color: C.ink },
  giftText: { flex: 1, gap: 1 },
  giftName: { fontSize: 15, color: C.ink },
  giftBtn: { height: 44, paddingHorizontal: 12, borderRadius: 12, ...hard(3) },
  giftOk: { backgroundColor: C.red },
  giftOkText: { fontSize: 13, color: C.paper },
  giftNg: { backgroundColor: '#F1EFE6', borderColor: '#C9C5B5' },
  giftNgText: { fontSize: 12, color: C.muted },
  history: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historyLink: { fontSize: 13, color: C.red, textDecorationLine: 'underline' },
  note: { fontSize: 12, lineHeight: 20, color: C.muted },
  transfer: { padding: 16, gap: 10, marginTop: 8 },
  input: { height: 44, borderWidth: 2, borderColor: C.ink, borderRadius: 12, paddingHorizontal: 12, fontSize: 14, color: C.ink, backgroundColor: C.paper },
  links: { flexDirection: 'row', gap: 18, marginTop: 4 },
  tm: { fontSize: 10, lineHeight: 16, color: '#6B675C' },

  banner: { paddingTop: 16, alignItems: 'center' },
});
