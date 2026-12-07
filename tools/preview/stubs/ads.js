// 広告のにせもの：灰色の箱を出すだけ。動画は「見た」ことにしてすぐ閉じる
import { useState, useCallback } from 'react';
import { View, Text } from 'react-native';

export default () => ({ initialize: async () => {} });
export const TestIds = { BANNER: 'test', REWARDED: 'test', INTERSTITIAL: 'test' };
export const BannerAdSize = { MEDIUM_RECTANGLE: 'rect', ANCHORED_ADAPTIVE_BANNER: 'banner' };

export function BannerAd({ size }) {
  const rect = size === 'rect';
  return (
    <View style={{ width: rect ? 300 : 390, height: rect ? 250 : 60, backgroundColor: '#F6F4EA', borderWidth: 2, borderColor: '#141414', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 11, color: '#55524A' }}>広告（{rect ? '300×250' : 'バナー'}）</Text>
    </View>
  );
}

// 古い書き方（全画面広告）と新しい書き方（動画：status / earnedReward）の両方に答える
function useFullScreen(reward) {
  const fresh = { isLoaded: true, isClosed: false, isEarnedReward: false, status: 'loaded', earnedReward: false };
  const [st, set] = useState(fresh);
  const load = useCallback(() => set(fresh), []);
  const show = useCallback(() => {
    set((s) => ({ ...s, isLoaded: false, status: 'showing', isEarnedReward: reward, earnedReward: reward }));
    setTimeout(() => set((s) => ({ ...s, isClosed: true, status: 'closed' })), 300);
  }, []);
  return { ...st, load, show };
}
export const useRewardedAd = () => useFullScreen(true);
export const useInterstitialAd = () => useFullScreen(false);
