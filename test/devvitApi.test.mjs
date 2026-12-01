import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLeaderboardScore, recordCompletion, shareScoreToReddit } from '../src/server/api.mjs';

function createMockRedis() {
  const kv = new Map();
  const zsets = new Map();
  return {
    async get(k) { return kv.get(k) ?? null; },
    async set(k, v) { kv.set(k, String(v)); },
    async zScore(k, m) { return zsets.get(k)?.get(m) ?? null; },
    async zAdd(k, { member, score }) {
      if (!zsets.has(k)) zsets.set(k, new Map());
      zsets.get(k).set(member, score);
    },
    async zRange(k, start, stop) {
      const m = zsets.get(k) || new Map();
      return [...m.entries()]
        .sort((a, b) => a[1] - b[1])
        .slice(start, stop + 1)
        .map(([member, score]) => ({ member, score }));
    },
  };
}

test('computeLeaderboardScore orders fewer moves first, then faster time', () => {
  assert.ok(computeLeaderboardScore(12, 45) < computeLeaderboardScore(13, 10));
  assert.ok(computeLeaderboardScore(12, 20) < computeLeaderboardScore(12, 35));
});

test('recordCompletion updates Redis leaderboard and consecutive daily streaks', async () => {
  const redis = createMockRedis();
  const r1 = await recordCompletion({
    redis, username: 'alice', dateStr: '2026-12-01', mode: 'daily', size: 5, moves: 18, elapsedSec: 42,
  });
  assert.equal(r1.streak, 1);
  assert.equal(r1.rank, 1);

  const r2 = await recordCompletion({
    redis, username: 'bob', dateStr: '2026-12-01', mode: 'daily', size: 5, moves: 15, elapsedSec: 30,
  });
  assert.equal(r2.rank, 1);
  assert.equal(r2.leaderboard[0].username, 'bob');
  assert.equal(r2.leaderboard[1].username, 'alice');

  // Next consecutive day increments alice's streak to 2
  const r3 = await recordCompletion({
    redis, username: 'alice', dateStr: '2026-12-02', mode: 'daily', size: 5, moves: 16, elapsedSec: 25,
  });
  assert.equal(r3.streak, 2);
});

test('shareScoreToReddit submits spoiler-free emoji comment to post', async () => {
  let submitted = null;
  const reddit = {
    async submitComment(payload) {
      submitted = payload;
      return { id: 't1_mock123' };
    },
  };
  const res = await shareScoreToReddit({
    reddit, postId: 't3_post999', dateStr: '2026-12-01', size: 5, moves: 14, elapsedSec: 28, streak: 2,
  });
  assert.equal(res.ok, true);
  assert.equal(res.commentId, 't1_mock123');
  assert.equal(submitted.id, 't3_post999');
  assert.ok(submitted.text.includes('CircuitPulse Daily 2026-12-01'));
  assert.ok(submitted.text.includes('🟦'));
});
