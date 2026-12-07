// ゲームのセーブ（コメ・強化・隊員・味方スキル）をスマホの中に保存する
// アプリ側の src/store.js とはまったく別の場所（キーの名前がちがう）に保存するので、ぶつからない
import * as SecureStore from 'expo-secure-store';
import { newSave } from './data.js';

const KEY = 'game_save_v1';

export async function loadGame() {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return newSave();
    const s = JSON.parse(raw);
    const base = newSave();
    return { ...base, ...s, upg: { ...base.upg, ...s.upg }, crew: { ...base.crew, ...s.crew }, skills: { ...base.skills, ...s.skills } };
  } catch {
    return newSave(); // こわれていたら最初から
  }
}

export function saveGame(s) {
  return SecureStore.setItemAsync(KEY, JSON.stringify(s)).catch(() => {});
}
