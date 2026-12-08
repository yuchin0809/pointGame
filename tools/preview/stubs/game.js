// 結果画面をすぐ見るため：アドレスに ?quick を付けると、ゲームの代わりに「すぐ終わる」ボタンを出す（見本の info を渡す）
import { View, Text, Pressable } from 'react-native';
import RealGame from '../../../src/game/Game.js';

const sample = {
  title: 'ほかほか！',
  sub: 'ステージ1 クリア',
  cleared: true,
  lines: [
    { label: 'たおした野菜星人', value: '12体' },
    { label: '拾ったコメ', value: '30' },
    { label: 'クリアボーナス', value: '+20' },
    { label: 'スコア', value: '120点（新記録！）' },
  ],
  note: 'ステージ2に行けるようになった！',
};

export default function Game(props) {
  if (!location.search.includes('quick')) return <RealGame {...props} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#140a33' }}>
      <Pressable onPress={() => props.onFinish(120, sample)} style={{ backgroundColor: '#FFE14D', padding: 16, borderRadius: 12 }}>
        <Text>すぐ終わる（確認用）</Text>
      </Pressable>
    </View>
  );
}
