import * as SecureStore from 'expo-secure-store';
import { emptyState } from './rules';

// スマホに残すもの：ポイントのコピー（表示用）と、サーバーに入るためのIDと合言葉
export async function load() {
  const raw = await SecureStore.getItemAsync('state');
  return raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
}

export const save = (s) => SecureStore.setItemAsync('state', JSON.stringify(s));

export async function loadCreds() {
  const raw = await SecureStore.getItemAsync('creds');
  return raw ? JSON.parse(raw) : null;
}

export const saveCreds = (c) => SecureStore.setItemAsync('creds', JSON.stringify(c));
