/**
 * CircuitPulse Daily — Deterministic UTC Daily Circuit-Routing Puzzle Engine
 *
 * Bitmask ports: N = 1, E = 2, S = 4, W = 8
 * Guarantees 100% solvability for every UTC calendar date via seeded spanning-tree
 * generation from a central SOURCE node, plus exact optimal par-move calculation.
 */

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

const DIRS = [
  { bit: N, opp: S, dr: -1, dc: 0 },
  { bit: E, opp: W, dr: 0, dc: 1 },
  { bit: S, opp: N, dr: 1, dc: 0 },
  { bit: W, opp: E, dr: 0, dc: -1 },
];

/** Deterministic string hash -> 32-bit seed. */
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 deterministic PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rotates a 4-bit port mask clockwise by `steps` (0..3) 90-degree turns. */
export function rotateMask(mask, steps = 1) {
  const k = ((steps % 4) + 4) % 4;
  let m = mask & 15;
  for (let i = 0; i < k; i++) {
    let next = 0;
    if (m & N) next |= E;
    if (m & E) next |= S;
    if (m & S) next |= W;
    if (m & W) next |= N;
    m = next;
  }
  return m;
}

/** Returns minimum clockwise clicks needed to rotate `curMask` to `targetMask`. */
export function minClicksToMatch(curMask, targetMask) {
  for (let k = 0; k < 4; k++) {
    if (rotateMask(curMask, k) === targetMask) return k;
  }
  return 0;
}

/** Counts set bits in a 4-bit mask. */
export function popcount4(mask) {
  let c = 0;
  for (let b = 0; b < 4; b++) if (mask & (1 << b)) c++;
  return c;
}

/**
 * Generates a guaranteed-solvable daily puzzle for `dateStr` (YYYY-MM-DD) and `size` (5 or 6).
 */
export function generateDailyPuzzle(dateStr = '2026-12-01', size = 5, mode = 'daily') {
  const rng = mulberry32(hashSeed(`CircuitPulse:${mode}:${size}:${dateStr}`));
  const total = size * size;
  const sourceRow = Math.floor(size / 2);
  const sourceCol = Math.floor(size / 2);
  const sourceIdx = sourceRow * size + sourceCol;

  const solvedMasks = new Array(total).fill(0);
  const visited = new Array(total).fill(false);
  visited[sourceIdx] = true;

  // Randomized Prim-style spanning tree from center SOURCE so every tile connects cleanly
  const frontier = [];
  const pushEdges = (r, c) => {
    const idx = r * size + c;
    for (const d of DIRS) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        const nIdx = nr * size + nc;
        if (!visited[nIdx]) {
          frontier.push({ from: idx, to: nIdx, bit: d.bit, opp: d.opp, nr, nc });
        }
      }
    }
  };
  pushEdges(sourceRow, sourceCol);

  while (frontier.length > 0) {
    const pick = Math.floor(rng() * frontier.length);
    const edge = frontier.splice(pick, 1)[0];
    if (visited[edge.to]) continue;
    visited[edge.to] = true;
    solvedMasks[edge.from] |= edge.bit;
    solvedMasks[edge.to] |= edge.opp;
    pushEdges(edge.nr, edge.nc);
  }

  // Scramble non-source tiles (skip symmetric cross tiles mask===15 which have 0 meaningful rotations)
  const tiles = solvedMasks.map((solvedMask, idx) => {
    const isSource = idx === sourceIdx;
    const isTerminal = !isSource && popcount4(solvedMask) === 1;
    let mask = solvedMask;
    if (!isSource && solvedMask !== 15) {
      const isStraight = solvedMask === (N | S) || solvedMask === (E | W);
      const scramble = isStraight ? 1 : 1 + Math.floor(rng() * 3);
      // Scramble ~78% of rotatable tiles so the board feels tactile and fair
      if (rng() < 0.78) {
        mask = rotateMask(solvedMask, scramble);
      }
    }
    return {
      idx,
      row: Math.floor(idx / size),
      col: idx % size,
      isSource,
      isTerminal,
      solvedMask,
      mask,
    };
  });

  // Guarantee puzzle does not start already solved
  let par = tiles.reduce((acc, t) => acc + (t.isSource ? 0 : minClicksToMatch(t.mask, t.solvedMask)), 0);
  if (par === 0) {
    const candidate = tiles.find((t) => !t.isSource && t.solvedMask !== 15);
    if (candidate) {
      candidate.mask = rotateMask(candidate.solvedMask, 1);
      par = minClicksToMatch(candidate.mask, candidate.solvedMask);
    }
  }

  return {
    dateStr,
    mode,
    size,
    sourceIdx,
    par,
    tiles,
  };
}

/**
 * Propagates live electrical power via BFS from `sourceIdx` across matching ports.
 */
export function computePowered(tiles, size, sourceIdx) {
  const powered = new Array(tiles.length).fill(false);
  const queue = [sourceIdx];
  powered[sourceIdx] = true;

  while (queue.length > 0) {
    const cur = queue.shift();
    const r = Math.floor(cur / size);
    const c = cur % size;
    const curMask = tiles[cur].mask;

    for (const d of DIRS) {
      if (!(curMask & d.bit)) continue;
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const nIdx = nr * size + nc;
      if (!powered[nIdx] && (tiles[nIdx].mask & d.opp)) {
        powered[nIdx] = true;
        queue.push(nIdx);
      }
    }
  }

  const poweredCount = powered.reduce((a, b) => a + (b ? 1 : 0), 0);
  return {
    powered,
    poweredCount,
    totalCount: tiles.length,
    isSolved: poweredCount === tiles.length,
  };
}

/**
 * Generates a compact, spoiler-free Reddit comment share string (Wordle-style).
 */
export function buildRedditShareText({ dateStr, size, moves, par, elapsedSec, streak = 1, tiles, powered }) {
  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const rows = [];
  for (let r = 0; r < size; r++) {
    let line = '';
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      if (tiles[idx].isSource) line += '🟦';
      else if (!powered[idx]) line += '⬛';
      else if (tiles[idx].isTerminal) line += '🟨';
      else line += '🟩';
    }
    rows.push(line);
  }
  const badge = moves <= par ? '⭐ PAR!' : '';
  return [
    `⚡ CircuitPulse Daily ${dateStr} (${size}x${size}) ${badge}`.trim(),
    `Moves: ${moves} (Par ${par}) | Time: ${mins}:${secs} | Streak: ${streak}d`,
    '',
    ...rows,
  ].join('\n');
}
