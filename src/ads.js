import { TestIds } from 'react-native-google-mobile-ads';

// AdMobの本物の広告ID（2026-12-07登録）。開発中(__DEV__)はテスト広告が出る
const PROD = { banner: 'ca-app-pub-6639952047790382/6141523359', rect: 'ca-app-pub-6639952047790382/5147298043', rewarded: 'ca-app-pub-6639952047790382/5235314991', interstitial: 'ca-app-pub-6639952047790382/5858131521' };
const TEST = { banner: TestIds.BANNER, rect: TestIds.BANNER, rewarded: TestIds.REWARDED, interstitial: TestIds.INTERSTITIAL };

export const AD = !__DEV__ && Object.values(PROD).every(Boolean) ? PROD : TEST;

// 追跡の許可(ATT)を聞かずに出すため、ユーザーに合わせない広告だけにする
export const REQ = { requestNonPersonalizedAdsOnly: true };

export const INTERSTITIAL_EVERY = 3; // ゲーム3回に1回だけ全画面広告
