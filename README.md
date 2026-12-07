# Fearless Draft Organizer

A modular draft organizer for League of Legends **Fearless Draft** series —
built for coaches, analysts and scrim partners who need the shrinking
champion pool tracked correctly across a whole best-of series.

Entry for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon**
(Category 2: League of Legends). Zero runtime dependencies; plain
Node.js + HTML/CSS/JS.

## The Fearless rules this tool enforces

Fearless Draft (the "hard fearless" format used in pro play since 2025)
changes one thing about drafting — and getting it wrong invalidates a draft:

1. **Picks lock, for both teams.** Any champion **picked** in an earlier
   game of a series is locked for the rest of the series — for **both**
   teams, not just the team that picked it.
2. **Bans never lock.** A champion that was only **banned** in an earlier
   game is fully available again in the next game. Every game starts with
   a fresh set of 10 bans. (Locking banned champions is the most common
   bug in amateur draft tools; this one does not do it.)
3. **Standard 20-step draft order per game:** ban phase 1
   (Blue-Red-Blue-Red-Blue-Red), pick phase 1 (Blue; Red-Red; Blue-Blue;
   Red), ban phase 2 (Red-Blue-Red-Blue), pick phase 2 (Red; Blue-Blue;
   Red).
4. Consequence: the pool shrinks by 10 champions per game. Before Game 5
   of a Bo5, **40 champions are locked** — per-role pool depth decides
   series, and that is exactly what this tool visualises.

## Features

- **Draft board for Bo3 / Bo5 series** — game tabs, the standard 20-step
  draft order, blue/red pick & ban slots, per-step turn indicator.
- **Automatic Fearless lockout** with the reason shown on every
  unavailable champion ("🔒 picked G1", "picked", "banned this game", …),
  so a coach can audit *why* a champion cannot be taken.
- **Full 173-champion pool** with role filter (Top / Jungle / Mid / ADC /
  Support), name search, and per-role remaining-pool counts. Champion
  names verified against Riot Data Dragon 16.23.1; sources, method and
  the two entries whose lane assignment is still flagged `unverified`
  are documented in [`data/README.md`](data/README.md).
- **Undo per step, reset per game, reset per series** — undoing an early
  pick correctly re-opens that champion in later games, because lockout
  is always recomputed from picks.
- **Series persistence** — auto-save in the browser (localStorage) plus
  export/import of the whole series as JSON. Imports are validated:
  unknown champions and illegal Fearless states are rejected with a
  reason.
- **Pool Scarcity Alert** — per-role availability for the *next* game
  (bans never reduce that pool): `yellow` at ≤10 remaining, `red` at ≤6,
  `critical` at <2 (a role neither team can fill any more).
- **What-If Simulator** — sketch hypothetical picks for the current game
  on an isolated copy and watch the next game's pool shrink
  (before → after per role). The real series is never modified.

## Run it

Requires Node.js >= 18. No dependencies to install.

```bash
npm start        # serves the draft board at http://localhost:4173
npm test         # node --test — rules, feature and server tests (10 tests)
```

Then open http://localhost:4173, choose Bo3 or Bo5, and click champions
to walk the draft. The board enforces the Fearless rules as you go.

## Layout

- `server.js` — tiny static server + `/api/champions`
- `lib/fearless.js` — draft order, lockout/validation, series state,
  scarcity report, export/import (unit-tested; mirrored by
  `public/app.js` for the browser)
- `public/` — draft board UI (board, scarcity panel, what-if mode,
  export/import, localStorage persistence)
- `data/champions.json` — full roster: 173 champions with lane roles
- `test/` — `smoke.test.js` (core Fearless rules + server) and
  `features.test.js` (dataset integrity, Bo5 lockout, undo/reset,
  export/import, scarcity thresholds, what-if isolation)
- `.junie/guidelines.md` — project guidelines for JetBrains Junie / Air

## How it was built

The rules engine and its tests came first, then the full dataset, then
the board UI. AI assistants were consulted in writing before each build
phase (feature selection, scarcity thresholds, test lists) and the
accepted/rejected suggestions were recorded in the project notes; every
change is verified by the automated test suite (`npm test`, 10/10).
Claims in this README only cover what the code and tests in this repo
actually do.

## Status

v0.2.0 — dataset complete (173 champions), all planned features
implemented, 10/10 tests green. Hackathon submission is prepared
separately; this repository is the public, MIT-licensed code base.

## Licence

MIT — see [`LICENSE`](LICENSE). Copyright (c) 2026 blacktoshi.
