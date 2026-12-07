// 実行: cd server && node test.js （本物のデータベースの代わりに、メモリの中のにせものを使う）
import assert from 'node:assert/strict';
import { handle, jstDay } from './src/app.js';
import { verifySsv, derToRaw } from './src/ssv.js';
import { RULES } from '../src/rules.js';

function memStore() {
  const users = new Map(), rewards = new Map(), requests = new Map();
  return {
    getUser: async (uid) => (users.has(uid) ? structuredClone(users.get(uid)) : null),
    createUser: async (uid, secretHash, state) => users.set(uid, { uid, secretHash, state, ver: 0 }),
    saveUser: async (uid, state, ver) => {
      const u = users.get(uid);
      if (u.ver !== ver) return false;
      users.set(uid, { ...u, state, ver: ver + 1 });
      return true;
    },
    claimReward: async (txid, uid, kind) => (rewards.has(txid) ? false : (rewards.set(txid, { uid, kind }), true)),
    countRewards: async (uid) => [...rewards.values()].filter((r) => r.uid === uid).length,
    addRequest: async (q) => requests.set(q.id, { ...q, status: 'new' }),
    getRequest: async (id) => requests.get(id) ?? null,
    setRequest: async (id, status) => requests.set(id, { ...requests.get(id), status }),
    listRequests: async (status) => [...requests.values()].filter((q) => q.status === status),
    users,
  };
}

// テスト用に自分で「Googleの鍵」を作り、AdMobと同じ形の署名を作る
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const getKeys = async () => ({ 123: pair.publicKey });
function rawToDer(raw) {
  const int = (b) => {
    let i = 0;
    while (i < b.length - 1 && b[i] === 0) i++;
    b = b.slice(i);
    return b[0] & 0x80 ? [0x02, b.length + 1, 0, ...b] : [0x02, b.length, ...b];
  };
  const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
}
const b64url = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// Googleと同じく、%をもどした文字に署名する（日本語の報酬名で確かめる）
async function ssvUrl(params) {
  const q = new URLSearchParams(params).toString();
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(decodeURIComponent(q))));
  return `https://x.dev/ssv?${q}&signature=${b64url(rawToDer(sig))}&key_id=123`;
}

const store = memStore();
let now = Date.parse('2026-12-07T03:00:00Z'); // 日本時間の昼
const call = async (path, body, method = 'POST') => {
  const res = await handle(new Request('https://x.dev' + path, method === 'POST' ? { method, body: JSON.stringify(body) } : {}), { store, now, getKeys, adminKey: 'pw', pubId: 'pub-1' });
  const text = await res.text();
  try { return { status: res.status, ...JSON.parse(text) }; } catch { return { status: res.status, text }; }
};

// 日本の日付：UTCの15時は、日本では次の日
assert.equal(jstDay(Date.parse('2026-12-07T15:00:00Z')), '2026-12-08');

// DERの署名の変換（先頭が0のときも32バイトにそろう）
assert.equal(derToRaw(rawToDer(new Uint8Array(64).fill(1))).length, 64);

// はじめて開く：IDと合言葉をもらい、ログボがつく
const a = await call('/api/start', {});
assert.equal(a.status, 200);
assert.equal(a.gained, RULES.loginPt);
const me = { uid: a.uid, secret: a.secret };
assert.ok(!store.users.get(a.uid).secretHash.includes(a.secret)); // 合言葉はそのまま保存しない

// 合言葉がちがうと入れない。同じ日にもう一度開いてもログボは0
assert.equal((await call('/api/start', { uid: a.uid, secret: 'x' })).status, 401);
assert.equal((await call('/api/state', { uid: a.uid, secret: 'x' })).status, 401);
assert.equal((await call('/api/start', me)).gained, 0);

// ゲーム：すぐ連打してもポイントなし
assert.equal((await call('/api/game', me)).gained, RULES.gamePt);
assert.equal((await call('/api/game', me)).gained, 0);

// 動画：Googleの正しい署名の知らせだけ数える。同じ知らせは2回数えない
const base = { ad_network: '1', ad_unit: '2', custom_data: 'video', reward_amount: '50', reward_item: 'ポイント', timestamp: String(now), transaction_id: 'T1', user_id: a.uid };
const good = await ssvUrl(base);
assert.equal((await call(good.slice(12), null, 'GET')).status, 200);
assert.equal((await call(good.slice(12), null, 'GET')).status, 200);
let st = (await call('/api/state', me)).state;
assert.equal(st.points, RULES.loginPt + RULES.gamePt + RULES.videoPt);

// 中身を書きかえた知らせ（ニセモノ）は 400 で、ポイントもふえない
const fake = good.replace('custom_data=video', 'custom_data=videx');
assert.equal((await call(fake.slice(12), null, 'GET')).status, 400);
assert.equal((await call('/ssv?user_id=x', null, 'GET')).status, 400);
assert.equal(await verifySsv(new URL(fake), getKeys), null);

// 結果の2倍・ログボ2倍も、知らせが来たときだけ
await call((await ssvUrl({ ...base, custom_data: 'double', transaction_id: 'T2' })).slice(12), null, 'GET');
await call((await ssvUrl({ ...base, custom_data: 'double', transaction_id: 'T3' })).slice(12), null, 'GET'); // 2回目は0
await call((await ssvUrl({ ...base, custom_data: 'loginX2', transaction_id: 'T4' })).slice(12), null, 'GET');
await call((await ssvUrl({ ...base, custom_data: 'cont', transaction_id: 'T5' })).slice(12), null, 'GET');
st = (await call('/api/state', me)).state;
assert.equal(st.points, 2 * RULES.loginPt + 2 * RULES.gamePt + RULES.videoPt);

// 知らないユーザー・AdMobのテストボタン（user_idなし）でも、正しい署名なら200
assert.equal((await call((await ssvUrl({ ...base, user_id: '', transaction_id: 'T6' })).slice(12), null, 'GET')).status, 200);

// 交換：ポイントが足りないとダメ。足りれば申し込みが記録され、ゆうたの一覧に出る
assert.equal((await call('/api/exchange', { ...me, yen: 500 })).request, null);
const u = store.users.get(a.uid);
store.users.set(a.uid, { ...u, state: { ...u.state, points: 60000 } });
const ex = await call('/api/exchange', { ...me, yen: 500 });
assert.match(ex.request.id, /^[2-9A-Z]{6}$/);
assert.equal(ex.state.points, 10000);
assert.equal((await store.listRequests('new')).length, 1);

// 取り消し：本人の、まだ処理していない申し込みだけ。取り消すとポイントがもどる
const other = await call('/api/start', {});
assert.equal((await call('/api/cancel', { uid: other.uid, secret: other.secret, id: ex.request.id })).status, 409);
assert.equal((await call('/api/cancel', { ...me, id: ex.request.id })).state.points, 60000);
assert.equal((await call('/api/cancel', { ...me, id: ex.request.id })).status, 409);

// 管理画面：パスワードなしは入れない。あれば一覧が見られて「送った」にできる
assert.equal((await call('/admin', null, 'GET')).status, 401);
const ex2 = await call('/api/exchange', { ...me, yen: 500 });
const adminReq = (init = {}) => handle(new Request('https://x.dev/admin', { ...init, headers: { authorization: 'Basic ' + btoa('yuta:pw') } }), { store, now, getKeys, adminKey: 'pw' });
const listHtml = await (await adminReq()).text();
assert.ok(listHtml.includes(ex2.request.id) && listHtml.includes('5本'));
const form = new FormData();
form.set('id', ex2.request.id);
form.set('status', 'sent');
assert.equal((await adminReq({ method: 'POST', body: form })).status, 303);
assert.equal((await store.getRequest(ex2.request.id)).status, 'sent');
const wrong = await handle(new Request('https://x.dev/admin', { headers: { authorization: 'Basic ' + btoa('yuta:no') } }), { store, now, getKeys, adminKey: 'pw' });
assert.equal(wrong.status, 401);
const noKey = await handle(new Request('https://x.dev/admin', { headers: { authorization: 'Basic ' + btoa('yuta:') } }), { store, now, getKeys, adminKey: undefined });
assert.equal(noKey.status, 401); // パスワードを設定し忘れても、だれも入れない

// ページ
assert.ok((await call('/terms', null, 'GET')).text.includes('180日'));
assert.ok((await call('/privacy', null, 'GET')).text.includes('AdMob'));
assert.equal((await call('/app-ads.txt', null, 'GET')).text, 'google.com, pub-1, DIRECT, f08c47fec0942fa0\n');

console.log('server: OK');
