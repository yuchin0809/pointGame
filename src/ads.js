import { TestIds } from 'react-native-google-mobile-ads';

// AdMobの本物の広告ID（2026-12-07登録）。開発中(__DEV__)はテスト広告が出る
const PROD = { banner: 'ca-app-pub-6639952047790382/6141523359', rect: 'ca-app-pub-6639952047790382/5147298043', rewarded: 'ca-app-pub-6639952047790382/5235314991', interstitial: 'ca-app-pub-6639952047790382/5858131521',
  double: 'ca-app-pub-6639952047790382/5670429268', loginX2: 'ca-app-pub-6639952047790382/9327758191', cont: 'ca-app-pub-6639952047790382/1232103765' };
const TEST = { banner: TestIds.BANNER, rect: TestIds.BANNER, rewarded: TestIds.REWARDED, interstitial: TestIds.INTERSTITIAL,
  double: TestIds.REWARDED, loginX2: TestIds.REWARDED, cont: TestIds.REWARDED };

// TestFlight用（eas.json の testflight）：本物の広告は自分で押すと違反になるので、テスト広告にする
export const TEST_ADS = process.env.EXPO_PUBLIC_TEST_ADS === '1';
export const AD = !__DEV__ && !TEST_ADS && Object.values(PROD).every(Boolean) ? PROD : TEST;

// 追跡の許可(ATT)を聞かずに出すため、ユーザーに合わせない広告だけにする
export const REQ = { requestNonPersonalizedAdsOnly: true };

export const INTERSTITIAL_EVERY = 3; // ゲーム3回に1回だけ全画面広告
