// 実行: node src/rules.test.js
import assert from 'node:assert/strict';
import { RULES, emptyState, login, addGame, addVideo, videosLeft, requestExchange, cancelRequest, doubleLogin, canDoubleLogin, doubleGame } from './rules.js';
import { mailUrl, newId } from './exchange.js';

// ログボ：同じ日は1回だけ
let r = login(emptyState(), '2026-12-01');
assert.equal(r.gained, RULES.loginPt);
assert.equal(login(r.state, '2026-12-01').gained, 0);

// 7日連続でボーナス
let s = emptyState();
for (let d = 1; d <= 7; d++) s = login(s, `2026-12-0${d}`).state;
assert.equal(s.streak, 7);
assert.equal(s.points, 7 * RULES.loginPt + RULES.streakBonusPt);

// 1日あけたら連続はリセット（月またぎも連続として数える）
assert.equal(login(s, '2026-12-09').state.streak, 1);
assert.equal(login({ ...s, lastLogin: '2026-11-30', streak: 3 }, '2026-12-01').state.streak, 4);

// ログボ2倍：ログインした日だけ、1日1回。7日目はボーナスごと2倍
assert.equal(doubleLogin(emptyState(), '2026-12-01').gained, 0); // まだログインしてない
r = login(emptyState(), '2026-12-01');
let d2 = doubleLogin(r.state, '2026-12-01');
assert.equal(d2.gained, RULES.loginPt);
assert.equal(d2.state.points, 2 * RULES.loginPt);
assert.equal(canDoubleLogin(d2.state, '2026-12-01'), false);
assert.equal(doubleLogin(d2.state, '2026-12-01').gained, 0);
assert.equal(canDoubleLogin(login(d2.state, '2026-12-02').state, '2026-12-02'), true); // 次の日はまたできる
assert.equal(doubleLogin(s, '2026-12-07').gained, RULES.loginPt + RULES.streakBonusPt);

// 動画は1日の上限まで、次の日に戻る
s = emptyState();
for (let i = 0; i < RULES.videoPerDay; i++) s = addVideo(s, '2026-12-01').state;
assert.equal(s.points, RULES.videoPerDay * RULES.videoPt);
assert.equal(addVideo(s, '2026-12-01').gained, 0);
assert.equal(videosLeft(s, '2026-12-02'), RULES.videoPerDay);

// 180日使わないとポイントが消える
s = { ...emptyState(), points: 999, lastActive: '2026-01-01' };
assert.equal(addGame(s, '2026-06-30').state.points, 999 + RULES.gamePt); // 180日目はセーフ
assert.equal(addGame(s, '2026-07-01').state.points, RULES.gamePt);

// ゲーム：15秒あけないとポイントなし、1日の上限まで
const T0 = 1_000_000_000;
s = addGame(emptyState(), '2026-12-01', T0).state;
assert.equal(addGame(s, '2026-12-01', T0 + 5000).gained, 0);
assert.equal(addGame(s, '2026-12-01', T0 + RULES.gameMinSec * 1000).gained, RULES.gamePt);
s = { ...emptyState(), gameDay: '2026-12-01', gameCount: RULES.gamePerDay };
assert.equal(addGame(s, '2026-12-01', T0).gained, 0);
assert.equal(addGame(s, '2026-12-02', T0).gained, RULES.gamePt); // 次の日はまたOK

// 結果の2倍：ポイントがもらえたゲーム1回につき1回だけ
s = addGame(emptyState(), '2026-12-01', T0).state;
let g2 = doubleGame(s, '2026-12-01');
assert.equal(g2.gained, RULES.gamePt);
assert.equal(doubleGame(g2.state, '2026-12-01').gained, 0);
assert.equal(doubleGame(emptyState(), '2026-12-01').gained, 0);

// 交換：足りないとダメ、足りれば引いて履歴に残す、取り消すと元どおり
s = { ...emptyState(), points: 60000 };
assert.equal(requestExchange(s, 1000, 'A', '2026-12-01').request, null); // 100,000pt 必要
assert.equal(requestExchange(s, 700, 'A', '2026-12-01').request, null); // ない金額
r = requestExchange(s, 500, 'A', '2026-12-01');
assert.equal(r.state.points, 10000);
assert.deepEqual(r.state.requests[0], { id: 'A', yen: 500, pt: 50000, date: '2026-12-01' });
assert.deepEqual(cancelRequest(r.state, 'A').points, 60000);
assert.equal(cancelRequest(r.state, 'A').requests.length, 0);

// 履歴は10件まで
s = { ...emptyState(), points: 50000 * 12 };
for (let i = 0; i < 12; i++) s = requestExchange(s, 500, `R${i}`, '2026-12-01').state;
assert.equal(s.requests.length, RULES.keepRequests);
assert.equal(s.requests[0].id, 'R11');

// メールの中身：番号・金額・ユーザーIDが入る
const url = mailUrl({ id: 'A', yen: 500, pt: 50000, date: '2026-12-01' }, 'U1', 'x@example.com');
assert.ok(url.startsWith('mailto:x@example.com?subject='));
const body = decodeURIComponent(url.split('&body=')[1]);
assert.ok(body.includes('申し込み番号: A') && body.includes('500円分') && body.includes('ユーザーID: U1'));
assert.match(newId(), /^[0-9A-Z]{6}$/);

console.log('rules: OK');
