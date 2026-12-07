import { TestIds } from 'react-native-google-mobile-ads';

// AdMobに登録したら、ここに本物の広告IDを入れる。空のあいだはテスト広告が出る（売上は0）
const PROD = { banner: 'ca-app-pub-6639952047790382/6141523359', rect: '', rewarded: '', interstitial: '' };
const TEST = { banner: TestIds.BANNER, rect: TestIds.BANNER, rewarded: TestIds.REWARDED, interstitial: TestIds.INTERSTITIAL };

export const AD = !__DEV__ && Object.values(PROD).every(Boolean) ? PROD : TEST; // 4つ全部そろうまではテスト広告

// 追跡の許可(ATT)を聞かずに出すため、ユーザーに合わせない広告だけにする
export const REQ = { requestNonPersonalizedAdsOnly: true };

export const INTERSTITIAL_EVERY = 3; // ゲーム3回に1回だけ全画面広告
