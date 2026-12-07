// PointGameのサーバー本体。ポイントの「本当の残高」はここにだけある（スマホの数字は表示用のコピー）
// ルールの数字はアプリと同じ src/rules.js を使う（数字は1か所だけ）
import { emptyState, login, addGame, addVideo, doubleGame, doubleLogin, requestExchange, cancelRequest } from '../../src/rules.js';
import { verifySsv } from './ssv.js';
import { TERMS, PRIVACY, appAds, page } from './pages.js';

// サーバーは世界の時間(UTC)で動くので、日本の日付に直す
export const jstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);

const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
const reqId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('');
// 合言葉はそのまま保存せず、元にもどせない形（ハッシュ）にして保存する
const hash = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });

// 動画の種類ごとに、ふやすポイントのルール。cont（コンティニュー）はポイントなし
const REWARD = { video: addVideo, double: doubleGame, loginX2: doubleLogin };

// opts: { store, now, adminKey, pubId, getKeys }
export async function handle(req, opts) {
  const url = new URL(req.url);
  const { store } = opts;
  const now = opts.now ?? Date.now();
  const today = jstDay(now);
  try {
    if (req.method === 'GET') {
      if (url.pathname === '/terms') return html(page('利用規約', TERMS));
      if (url.pathname === '/privacy') return html(page('プライバシーポリシー', PRIVACY));
      if (url.pathname === '/app-ads.txt') return new Response(appAds(opts.pubId), { headers: { 'content-type': 'text/plain' } });
      if (url.pathname === '/ssv') return ssv(url, opts, today);
      if (url.pathname === '/admin') return admin(req, opts);
      return html(page('PointGame', '<p>PointGame のサーバーです。</p><p><a href="/terms">利用規約</a>・<a href="/privacy">プライバシーポリシー</a></p>'));
    }
    if (req.method === 'POST' && url.pathname === '/admin') return adminSet(req, opts);
    if (req.method !== 'POST' || !url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);

    const body = await req.json().catch(() => ({}));
    const route = url.pathname.slice(5);

    // はじめて：新しいIDと合言葉を作る。2回目から：合言葉が合っていればログボをつけて返す
    if (route === 'start') {
      if (!body.uid) {
        const uid = rand(6), secret = rand(16);
        const r = login({ ...emptyState(), uid }, today);
        await store.createUser(uid, await hash(secret), r.state);
        return json({ uid, secret, state: r.state, gained: r.gained });
      }
      const u = await auth(store, body);
      if (!u) return json({ error: 'auth' }, 401);
      const r = await change(store, u, (s) => login(s, today));
      return json({ state: r.state, gained: r.gained });
    }

    const u = await auth(store, body);
    if (!u) return json({ error: 'auth' }, 401);
    if (route === 'state') return json({ state: (await store.getUser(u.uid)).state });
    if (route === 'game') {
      const r = await change(store, u, (s) => addGame(s, today, now));
      return json({ state: r.state, gained: r.gained });
    }
    if (route === 'exchange') {
      const id = reqId();
      const r = await change(store, u, (s) => requestExchange(s, Number(body.yen), id, today));
      if (r.request) await store.addRequest({ ...r.request, uid: u.uid });
      return json({ state: r.state, request: r.request });
    }
    // メールアプリが開けなかったときだけ。ゆうたがまだ処理していない申し込みだけ取り消せる
    if (route === 'cancel') {
      const q = await store.getRequest(String(body.id));
      if (!q || q.uid !== u.uid || q.status !== 'new') return json({ error: 'cannot cancel' }, 409);
      await store.setRequest(q.id, 'canceled');
      const r = await change(store, u, (s) => ({ state: cancelRequest(s, q.id) }));
      return json({ state: r.state });
    }
    return json({ error: 'not found' }, 404);
  } catch (e) {
    return json({ error: 'server' }, 500);
  }
}

async function auth(store, body) {
  if (typeof body.uid !== 'string' || typeof body.secret !== 'string') return null;
  const u = await store.getUser(body.uid);
  return u && u.secretHash === (await hash(body.secret)) ? u : null;
}

// 同時に2つの変更が来ても、片方が消えないように「変更前のバージョン」を確かめて保存する
async function change(store, u, fn) {
  for (let i = 0; i < 5; i++) {
    const cur = i === 0 ? u : await store.getUser(u.uid);
    const r = fn(cur.state);
    if (await store.saveUser(cur.uid, r.state, cur.ver)) return r;
  }
  throw new Error('busy');
}

async function ssv(url, opts, today) {
  const p = await verifySsv(url, opts.getKeys);
  if (!p) return new Response('bad signature', { status: 400 });
  // AdMobの画面の「テスト」ボタンは user_id なしで来る。正しい署名なら200を返す
  const u = p.user_id && (await opts.store.getUser(p.user_id));
  if (!u || !(await opts.store.claimReward(p.transaction_id, u.uid, p.custom_data || '', Number(p.timestamp) || 0))) return new Response('ok');
  const fn = REWARD[p.custom_data];
  if (fn) await change(opts.store, u, (s) => fn(s, today));
  return new Response('ok');
}

// ゆうた用：交換の申し込み一覧。ブラウザでパスワード（ADMIN_KEY）を聞かれる
function isAdmin(req, key) {
  const h = req.headers.get('authorization') || '';
  return !!key && h.startsWith('Basic ') && atob(h.slice(6)).split(':').slice(1).join(':') === key;
}
const askLogin = () => new Response('パスワードが必要です。ChromeやSafariで開くと、入力する窓が出ます。', { status: 401, headers: { 'www-authenticate': 'Basic realm="PointGame admin"', 'content-type': 'text/plain; charset=utf-8' } });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function admin(req, opts) {
  if (!isAdmin(req, opts.adminKey)) return askLogin();
  const list = await opts.store.listRequests('new');
  const rows = await Promise.all(list.map(async (q) => {
    const n = await opts.store.countRewards(q.uid);
    const btn = (st, label) => `<form method="post" style="display:inline"><input type="hidden" name="id" value="${esc(q.id)}"><input type="hidden" name="status" value="${st}"><button>${label}</button></form>`;
    return `<tr><td>${esc(q.id)}</td><td>${esc(q.date)}</td><td>${esc(q.yen)}円</td><td>${esc(q.uid)}</td><td>${n}本</td><td>${btn('sent', '送った')} ${btn('rejected', 'ズルなので断る')}</td></tr>`;
  }));
  return html(page('交換の申し込み', `
<p>メールの「申し込み番号」がこの表にあれば本物。表にない番号のメールはニセモノなので送らない。</p>
<p>「確認できた動画」は、Googleが本当に見たと知らせてきた動画の本数。ポイントのわりに少なすぎたらズルを疑う。</p>
<table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>申し込み番号</th><th>日付</th><th>金額</th><th>ユーザーID</th><th>確認できた動画</th><th></th></tr>${rows.join('') || '<tr><td colspan="6">新しい申し込みはないよ</td></tr>'}</table>`));
}

async function adminSet(req, opts) {
  if (!isAdmin(req, opts.adminKey)) return askLogin();
  const f = await req.formData();
  const status = f.get('status');
  if (status === 'sent' || status === 'rejected') await opts.store.setRequest(String(f.get('id')), status);
  return new Response(null, { status: 303, headers: { location: '/admin' } });
}
