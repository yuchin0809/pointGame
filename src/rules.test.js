// 実行: node src/rules.test.js
import assert from 'node:assert/strict';
import { RULES, emptyState, login, addGame, addVideo, videosLeft } from './rules.js';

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

console.log('rules: OK');
