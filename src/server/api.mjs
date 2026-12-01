/**
 * CircuitPulse Daily — Devvit Web Server Logic (Redis Leaderboard, Streaks & Spoiler-Free Comment Sharing)
 *
 * Uses dependency injection for `redis` and `reddit` so the exact same handlers run both
 * inside Devvit Web serverless runtime (`@devvit/web/server`) and in local `node:test` unit tests.
 */

import { generateDailyPuzzle, computePowered, buildRedditShareText } from '../puzzleEngine.mjs';

/**
 * Computes a deterministic composite score for Redis sorted set ordering (lower is better):
 * primary: moves (weight 10000), secondary: elapsedSec.
 */
export function computeLeaderboardScore(moves, elapsedSec) {
  return moves * 10000 + Math.min(9999, Math.max(0, Math.floor(elapsedSec)));
}

/**
 * Records a verified puzzle completion into Devvit Redis:
 * - Updates daily sorted leaderboard `cp:lb:<dateStr>:<mode>`
 * - Updates user's daily streak `cp:streak:<username>` and `cp:last:<username>`
 * - Returns updated streak, rank, and top-10 leaderboard entries.
 */
export async function recordCompletion({
  redis,
  username,
  dateStr,
  mode = 'daily',
  size = 5,
  moves,
  elapsedSec,
}) {
  if (!username || typeof username !== 'string') throw new Error('username required');
  if (!(moves > 0)) throw new RangeError('moves must be > 0');

  const puzzle = generateDailyPuzzle(dateStr, size, mode);
  const lbKey = `cp:lb:${dateStr}:${mode}`;
  const streakKey = `cp:streak:${username}`;
  const lastKey = `cp:last:${username}`;

  const score = computeLeaderboardScore(moves, elapsedSec);
  const existing = await redis.zScore(lbKey, username);
  if (existing === undefined || existing === null || score < existing) {
    await redis.zAdd(lbKey, { member: username, score });
  }

  let streak = Number((await redis.get(streakKey)) || '0');
  const lastDate = await redis.get(lastKey);
  if (lastDate !== dateStr) {
    // Check if yesterday UTC matches lastDate for consecutive streak
    const prevDate = new Date(Date.parse(`${dateStr}T00:00:00Z`) - 86400_000).toISOString().slice(0, 10);
    streak = lastDate === prevDate ? streak + 1 : 1;
    await redis.set(streakKey, String(streak));
    await redis.set(lastKey, dateStr);
  }

  const topRaw = await redis.zRange(lbKey, 0, 9, { by: 'rank' });
  const leaderboard = topRaw.map((entry, i) => ({
    rank: i + 1,
    username: entry.member,
    moves: Math.floor(entry.score / 10000),
    elapsedSec: entry.score % 10000,
    isPar: Math.floor(entry.score / 10000) <= puzzle.par,
  }));

  const myEntry = leaderboard.find((e) => e.username === username);
  return {
    ok: true,
    dateStr,
    mode,
    par: puzzle.par,
    streak,
    rank: myEntry ? myEntry.rank : null,
    leaderboard,
  };
}

/**
 * Posts a spoiler-free emoji completion grid as a Reddit comment on the interactive post.
 */
export async function shareScoreToReddit({
  reddit,
  postId,
  dateStr,
  size = 5,
  mode = 'daily',
  moves,
  elapsedSec,
  streak = 1,
}) {
  const puzzle = generateDailyPuzzle(dateStr, size, mode);
  for (const t of puzzle.tiles) t.mask = t.solvedMask;
  const powerRes = computePowered(puzzle.tiles, puzzle.size, puzzle.sourceIdx);
  const text = buildRedditShareText({
    dateStr,
    size,
    moves,
    par: puzzle.par,
    elapsedSec,
    streak,
    tiles: puzzle.tiles,
    powered: powerRes.powered,
  });

  const comment = await reddit.submitComment({ id: postId, text });
  return { ok: true, commentId: comment?.id || null, text };
}
