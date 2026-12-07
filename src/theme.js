import { Platform } from 'react-native';

// 色はこの5つだけ（デザイン：黄色×黒×赤のスタンプカード風）
export const C = {
  yellow: '#FFE14D', // ホーム・結果の背景
  cream: '#FFF6CF', // ゲーム・交換の背景
  ink: '#141414',
  red: '#E8412C',
  paper: '#FFFFFF',
  muted: '#55524A',
  olive: '#7A6400', // 黒いボタンの影
  line: '#ECEAE0',
  game: '#140a33', // ゲーム画面のまわり（先輩のゲームの背景色に合わせる）
};

// iPhoneでは読み込んだフォントを太さごとの名前で使う。ブラウザ確認用ではGoogle Fontsの名前＋太さで使う
const web = Platform.OS === 'web';
const zen = (name, w) => (web ? { fontFamily: 'Zen Kaku Gothic New', fontWeight: w } : { fontFamily: name });
export const T = {
  display: { fontFamily: web ? 'Dela Gothic One' : 'DelaGothicOne_400Regular' },
  medium: zen('ZenKakuGothicNew_500Medium', '500'),
  bold: zen('ZenKakuGothicNew_700Bold', '700'),
  black: zen('ZenKakuGothicNew_900Black', '900'),
};
