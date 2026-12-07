import { View, Text, Pressable, StyleSheet } from 'react-native';

// ここは先輩が作るところ。このファイルの中身を丸ごと差しかえてOK。
// 約束はひとつだけ：ゲームが終わったら onFinish(score) を呼ぶ（score は数字）
export default function Game({ onFinish }) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>ゲーム（先輩が作る場所）</Text>
      <Pressable style={styles.btn} onPress={() => onFinish(0)}>
        <Text style={styles.btnText}>ゲーム終了（仮）</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
  text: { fontSize: 18 },
  btn: { backgroundColor: '#222', paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
