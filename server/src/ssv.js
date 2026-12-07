// AdMobの「本当に動画を最後まで見た」の知らせ（SSV）が、本物のGoogleから来たかを確かめる
// しくみ：Googleが公開している鍵で、知らせについている署名をチェックする
const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
const DAY = 86400000;
let cache = { at: 0, keys: {} };

export async function googleKeys(force = false) {
  if (!force && Date.now() - cache.at < DAY) return cache.keys;
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error('keys ' + res.status);
  const keys = {};
  for (const k of (await res.json()).keys) keys[String(k.keyId)] = await importKey(k.base64);
  cache = { at: Date.now(), keys };
  return keys;
}

export const importKey = (b64) =>
  crypto.subtle.importKey('spki', b64decode(b64), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);

// 正しければ知らせの中身（user_id など）を返す。ニセモノなら null
export async function verifySsv(url, getKeys = googleKeys) {
  const q = url.search.slice(1);
  const at = q.indexOf('&signature=');
  if (at < 0) return null;
  const p = url.searchParams;
  const keyId = p.get('key_id');
  const sig = p.get('signature');
  if (!keyId || !sig) return null;
  let key = (await getKeys())[keyId];
  if (!key) key = (await getKeys(true))[keyId]; // Googleが鍵を新しくしたとき
  if (!key) return null;
  // Googleは「%E3%83…」を元の文字（ポイント など）にもどした形に署名する
  let raw, msg;
  try { msg = decodeURIComponent(q.slice(0, at)); } catch { return null; }
  try { raw = derToRaw(b64decode(sig)); } catch { return null; }
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, raw, new TextEncoder().encode(msg));
  return ok ? Object.fromEntries(p) : null;
}

export function b64decode(s) {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// Googleの署名は「DER」という形。ブラウザの道具は「r と s を32バイトずつ並べた形」しか読めないので変換する
export function derToRaw(der) {
  if (der[0] !== 0x30) throw new Error('not DER');
  let o = der[1] & 0x80 ? 2 + (der[1] & 0x7f) : 2;
  const part = () => {
    if (der[o++] !== 0x02) throw new Error('not INTEGER');
    const len = der[o++];
    let v = der.slice(o, o + len);
    o += len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) throw new Error('too long');
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = part(), s = part();
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}
