// ポイントを変えるときは、全部ここを通す
// SERVER が空のあいだはスマホの中だけで計算する（ズル対策なし。見た目の確認・開発用）
// SERVER を入れると、ポイントの本当の残高はサーバーにあり、動画のポイントはGoogleの「見た」知らせが届いたときだけふえる
import { dayKey, login, addGame, addVideo, doubleGame, doubleLogin, requestExchange, cancelRequest } from './rules';
import { newId } from './exchange';
import { load, save, loadCreds, saveCreds } from './store';
import { TEST_ADS } from './ads';

// サーバーを公開したら、そのURLを入れる（README「サーバーの準備」）。例：'https://pointgame-api.xxxx.workers.dev'
// テスト広告のときはGoogleの「見た」知らせが来ないので、スマホの中だけで計算する
export const SERVER = TEST_ADS ? '' : 'https://pointgame.pages.dev';

const LOCAL_REWARD = { video: addVideo, double: doubleGame, loginX2: doubleLogin };
let cur = null; // いまのポイント（最新）
let creds = null; // { uid, secret }

const keep = async (r) => {
  cur = r.state;
  await save(cur);
  return r;
};
const local = (fn) => keep(fn(cur, dayKey()));

async function post(route, body = {}) {
  const res = await fetch(`${SERVER}/api/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...creds, ...body }),
  });
  if (!res.ok) throw new Error(`${route} ${res.status}`);
  return res.json();
}
const remote = async (route, body) => keep(await post(route, body));

// アプリを開いたとき。通信できなければ、前に保存したポイントを見せる（offline: true）
export async function start() {
  cur = await load();
  if (!SERVER) return local((s, d) => login(s.uid ? s : { ...s, uid: newId() + newId() }, d));
  creds = await loadCreds();
  try {
    const r = await post('start'); // creds がなければ、サーバーが新しいIDを作る
    if (r.uid) {
      creds = { uid: r.uid, secret: r.secret };
      await saveCreds(creds);
    }
    return await keep(r);
  } catch {
    return { state: cur, gained: 0, offline: true };
  }
}

export const game = () => (SERVER ? remote('game') : local((s, d) => addGame(s, d)));

// 動画を最後まで見たあと。サーバーのときは、Googleの知らせがサーバーに届くまで数秒待つ
export async function reward(kind) {
  const fn = LOCAL_REWARD[kind];
  if (!fn || !fn(cur, dayKey()).gained) return { state: cur, gained: 0 }; // コンティニュー・上限に達したとき
  if (!SERVER) return local(fn);
  const before = cur.points;
  for (let i = 0; i < 8; i++) {
    await new Promise((ok) => setTimeout(ok, 1500));
    const { state } = await post('state');
    if (state.points !== before) {
      await keep({ state });
      return { state, gained: state.points - before };
    }
  }
  return { state: cur, gained: 0, late: true };
}

export const exchange = (yen) => (SERVER ? remote('exchange', { yen }) : local((s, d) => requestExchange(s, yen, newId(), d)));

export const cancel = (id) => (SERVER ? remote('cancel', { id }) : keep({ state: cancelRequest(cur, id) }));

// 機種変更用。コードは「ユーザーID.合言葉」。人に見せるとポイントを取られるので注意
export const transferCode = () => (creds ? `${creds.uid}.${creds.secret}` : '');

export async function restore(code) {
  const [uid, secret] = code.trim().split('.');
  if (!SERVER || !uid || !secret) return null;
  const old = creds;
  creds = { uid, secret };
  try {
    const r = await post('start');
    await saveCreds(creds);
    return (await keep(r)).state;
  } catch {
    creds = old;
    return null;
  }
}
