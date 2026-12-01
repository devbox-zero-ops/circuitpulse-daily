import test from 'node:test';
import assert from 'node:assert/strict';
import {
  N, E, S, W,
  rotateMask,
  minClicksToMatch,
  generateDailyPuzzle,
  computePowered,
  buildRedditShareText,
} from '../src/puzzleEngine.mjs';

test('rotateMask cycles 4 times back to identity', () => {
  for (let m = 0; m < 16; m++) {
    assert.equal(rotateMask(m, 4), m);
    assert.equal(rotateMask(rotateMask(m, 1), 3), m);
  }
  assert.equal(rotateMask(N, 1), E);
  assert.equal(rotateMask(E, 1), S);
  assert.equal(rotateMask(S, 1), W);
  assert.equal(rotateMask(W, 1), N);
});

test('365 consecutive UTC daily 5x5 puzzles are deterministic, unsolved initially, and 100% solvable in exact par', () => {
  const start = Date.UTC(2026, 0, 1);
  for (let day = 0; day < 365; day++) {
    const dateStr = new Date(start + day * 86400_000).toISOString().slice(0, 10);
    const p1 = generateDailyPuzzle(dateStr, 5, 'daily');
    const p2 = generateDailyPuzzle(dateStr, 5, 'daily');

    // Deterministic across runs
    assert.equal(p1.par, p2.par);
    assert.deepEqual(p1.tiles.map((t) => t.mask), p2.tiles.map((t) => t.mask));

    // Not trivially solved at start
    const initialPower = computePowered(p1.tiles, p1.size, p1.sourceIdx);
    assert.equal(initialPower.isSolved, false, `Puzzle ${dateStr} started already solved!`);
    assert.ok(p1.par > 0);

    // Solving every tile in exact minClicksToMatch reaches 100% powered in exactly par clicks
    let clicks = 0;
    for (const t of p1.tiles) {
      if (t.isSource) continue;
      const needed = minClicksToMatch(t.mask, t.solvedMask);
      clicks += needed;
      t.mask = rotateMask(t.mask, needed);
    }
    assert.equal(clicks, p1.par);
    const finalPower = computePowered(p1.tiles, p1.size, p1.sourceIdx);
    assert.equal(finalPower.isSolved, true, `Puzzle ${dateStr} failed to solve!`);
    assert.equal(finalPower.poweredCount, 25);
  }
});

test('6x6 Overclock daily puzzles are 100% solvable', () => {
  const p = generateDailyPuzzle('2026-12-01', 6, 'overclock');
  for (const t of p.tiles) t.mask = t.solvedMask;
  const res = computePowered(p.tiles, p.size, p.sourceIdx);
  assert.equal(res.isSolved, true);
  assert.equal(res.poweredCount, 36);
});

test('buildRedditShareText produces compact spoiler-free emoji grid', () => {
  const p = generateDailyPuzzle('2026-12-01', 5, 'daily');
  for (const t of p.tiles) t.mask = t.solvedMask;
  const res = computePowered(p.tiles, p.size, p.sourceIdx);
  const txt = buildRedditShareText({
    dateStr: '2026-12-01',
    size: 5,
    moves: p.par,
    par: p.par,
    elapsedSec: 34,
    streak: 3,
    tiles: p.tiles,
    powered: res.powered,
  });
  assert.ok(txt.includes('CircuitPulse Daily 2026-12-01'));
  assert.ok(txt.includes('PAR!'));
  assert.ok(txt.includes('🟦'));
  assert.ok(txt.includes('🟨'));
});
