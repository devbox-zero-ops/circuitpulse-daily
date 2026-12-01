# CircuitPulse Daily

**Bite-sized Daily Neon Signal-Routing Puzzle for Reddit Devvit Web**

![CircuitPulse Daily Cover](media/cover-1280x720.png)

Tap any tile on the glowing circuit board to rotate it 90° and route power from the center core (`⚡`) to every node. Built with zero external dependencies, deterministic UTC daily puzzles, tactile Web Audio feedback, and spoiler-free Wordle-style Reddit comment sharing.

- **Live Playable Demo**: https://devbox-zero-ops.github.io/circuitpulse-daily/
- **76s Narrated Demo Video (720p)**: [media/circuitpulse-daily-demo.mp4](media/circuitpulse-daily-demo.mp4) (also attached to [Release v1.0.0](https://github.com/devbox-zero-ops/circuitpulse-daily/releases/tag/v1.0.0))
- **Core Engine**: `src/puzzleEngine.mjs` — Seeded Prim spanning-tree generator verified across **365 consecutive UTC dates** (`npm test` `7/7 PASS`, Node 20/22 CI green).

## Quick Start

```bash
npm test
```

## Features
- **3 Modes**: Daily 5×5, Overclock 6×6, and Endless Practice.
- **Exact Par Calculation**: Mathematical minimum-clicks `Par` badge (`⭐ PAR!`).
- **Spoiler-Free Reddit Comment Sharing**: Compact emoji grid showing solved nodes without leaking tile rotations.

## License
MIT
