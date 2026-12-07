import * as SecureStore from 'expo-secure-store';
import { emptyState } from './rules';

// shortcut: ポイントは端末の中だけに保存。不正対策は「交換を手作業で承認」のみ。交換が増えたらサーバー＋広告の本人確認(SSV)に移す
export async function load() {
  const raw = await SecureStore.getItemAsync('state');
  return raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
}

export const save = (s) => SecureStore.setItemAsync('state', JSON.stringify(s));
