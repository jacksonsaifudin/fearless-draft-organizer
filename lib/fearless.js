'use strict';

// Fearless Draft core rules (LoL esports, standard "hard fearless" used in
// 2025 pro play, e.g. LPL / LCK / First Stand 2025):
// - Champions PICKED in an earlier game of the series are locked for BOTH
//   teams for the rest of the series.
// - Champions BANNED in an earlier game are NOT locked; bans reset each game.
// - Within one game, standard draft order: 3 bans each, 3 picks each,
//   2 bans each, 2 picks each (20 steps).

const DRAFT_ORDER = [
  { type: 'ban', team: 'blue' }, { type: 'ban', team: 'red' },
  { type: 'ban', team: 'blue' }, { type: 'ban', team: 'red' },
  { type: 'ban', team: 'blue' }, { type: 'ban', team: 'red' },
  { type: 'pick', team: 'blue' },
  { type: 'pick', team: 'red' }, { type: 'pick', team: 'red' },
  { type: 'pick', team: 'blue' }, { type: 'pick', team: 'blue' },
  { type: 'pick', team: 'red' },
  { type: 'ban', team: 'red' }, { type: 'ban', team: 'blue' },
  { type: 'ban', team: 'red' }, { type: 'ban', team: 'blue' },
  { type: 'pick', team: 'red' },
  { type: 'pick', team: 'blue' }, { type: 'pick', team: 'blue' },
  { type: 'pick', team: 'red' },
];

const ROLES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];
const SERIES_FORMATS = { bo1: 1, bo3: 3, bo5: 5 };

function emptyGame() {
  return { picks: { blue: [], red: [] }, bans: { blue: [], red: [] } };
}

function createSeries(format = 'bo5') {
  const n = SERIES_FORMATS[format];
  if (!n) throw new Error(`unknown series format: ${format}`);
  return { format, games: Array.from({ length: n }, emptyGame) };
}

// Number of draft actions already taken in a game (0..20).
function stepOf(game) {
  if (!game) return 0;
  return game.picks.blue.length + game.picks.red.length +
    game.bans.blue.length + game.bans.red.length;
}

// games: array of { picks: { blue: [ids], red: [ids] }, bans: {...} }
// Returns the set of champion ids locked before `gameIndex` starts.
function lockedBeforeGame(games, gameIndex) {
  const locked = new Set();
  for (let g = 0; g < gameIndex; g++) {
    const game = games[g];
    if (!game || !game.picks) continue;
    for (const id of [...(game.picks.blue || []), ...(game.picks.red || [])]) {
      if (id) locked.add(id);
    }
  }
  return locked;
}

// Map championId -> 1-based game number where it was picked (for lock
// reasons in the UI), considering only games before `gameIndex`.
function lockedByGame(games, gameIndex) {
  const map = new Map();
  for (let g = 0; g < gameIndex; g++) {
    const game = games[g];
    if (!game || !game.picks) continue;
    for (const id of [...(game.picks.blue || []), ...(game.picks.red || [])]) {
      if (id && !map.has(id)) map.set(id, g + 1);
    }
  }
  return map;
}

function usedInGame(game) {
  if (!game) return new Set();
  return new Set([
    ...(game.picks.blue || []), ...(game.picks.red || []),
    ...(game.bans.blue || []), ...(game.bans.red || []),
  ]);
}

// Why a champion cannot be selected in `gameIndex` right now, or null.
// reason: 'fearless-locked' | 'already-picked' | 'already-banned'
function unavailableReason(games, gameIndex, championId) {
  const lockedBy = lockedByGame(games, gameIndex);
  if (lockedBy.has(championId)) {
    return { reason: 'fearless-locked', game: lockedBy.get(championId) };
  }
  const game = games[gameIndex];
  if (game && game.picks) {
    if ([...(game.picks.blue || []), ...(game.picks.red || [])].includes(championId)) {
      return { reason: 'already-picked' };
    }
    if ([...(game.bans.blue || []), ...(game.bans.red || [])].includes(championId)) {
      return { reason: 'already-banned' };
    }
  }
  return null;
}

function validatePick(games, gameIndex, championId) {
  const un = unavailableReason(games, gameIndex, championId);
  if (un) return { ok: false, reason: un.reason };
  return { ok: true };
}

// Apply the next draft action (per DRAFT_ORDER) to a game. Pure: callers
// own the state; this mutates `games[gameIndex]` and returns the action.
function applyAction(games, gameIndex, championId) {
  const game = games[gameIndex];
  if (!game) return { ok: false, reason: 'no-such-game' };
  const step = stepOf(game);
  if (step >= DRAFT_ORDER.length) return { ok: false, reason: 'draft-complete' };
  const check = validatePick(games, gameIndex, championId);
  if (!check.ok) return check;
  const action = DRAFT_ORDER[step];
  game[action.type === 'pick' ? 'picks' : 'bans'][action.team].push(championId);
  return { ok: true, action: { ...action, championId, step } };
}

// Remove the last action taken in a game. Returns the removed action or null.
// Lockout for later games is derived from picks, so undoing a pick in an
// earlier game automatically re-opens that champion in later games.
function undoLastAction(games, gameIndex) {
  const game = games[gameIndex];
  if (!game) return null;
  const step = stepOf(game);
  if (step === 0) return null;
  const action = DRAFT_ORDER[step - 1];
  const list = game[action.type === 'pick' ? 'picks' : 'bans'][action.team];
  const championId = list.pop();
  return { ...action, championId, step: step - 1 };
}

function resetGame(games, gameIndex) {
  if (games[gameIndex]) games[gameIndex] = emptyGame();
}

// Remaining pool per role for the NEXT game after `throughGameIndex`
// (inclusive): champions not fearless-locked by picks in games
// 0..throughGameIndex. Bans never reduce the next game's pool.
// A flex champion counts once in every role it supports (counts across
// roles overlap; do not sum them).
function rolePoolCounts(champions, games, throughGameIndex) {
  const locked = lockedBeforeGame(games, throughGameIndex + 1);
  const counts = {};
  for (const role of ROLES) {
    const inRole = champions.filter(c => c.roles.includes(role));
    counts[role] = {
      total: inRole.length,
      locked: inRole.filter(c => locked.has(c.id)).length,
      available: inRole.filter(c => !locked.has(c.id)).length,
    };
  }
  return counts;
}

// Pool Scarcity Alert levels, computed on the pool available for the next
// game. Rationale: in a single game one role can lose up to 7 champions
// (2 picks, one per team, plus up to 5 bans if bans are focused), so a role
// at <=10 deserves an early warning and <=6 is one focused game away from
// being unfillable; <2 means the two teams cannot both field the role with
// distinct champions at all.
// level: 'critical' | 'red' | 'yellow' | 'ok'
const SCARCITY = { yellowAt: 10, redAt: 6, criticalBelow: 2 };
function scarcityLevel(available) {
  if (available < SCARCITY.criticalBelow) return 'critical';
  if (available <= SCARCITY.redAt) return 'red';
  if (available <= SCARCITY.yellowAt) return 'yellow';
  return 'ok';
}

function scarcityReport(champions, games, throughGameIndex) {
  const counts = rolePoolCounts(champions, games, throughGameIndex);
  const report = {};
  for (const role of ROLES) {
    report[role] = { ...counts[role], level: scarcityLevel(counts[role].available) };
  }
  return report;
}

// Serialise a series to a plain JSON-safe object and back. Export format
// is versioned so future tooling can migrate old files.
function exportSeries(series) {
  return {
    app: 'fearless-draft-organizer',
    version: 1,
    format: series.format,
    exportedAt: new Date().toISOString(),
    games: series.games.map(g => ({
      picks: { blue: [...g.picks.blue], red: [...g.picks.red] },
      bans: { blue: [...g.bans.blue], red: [...g.bans.red] },
    })),
  };
}

function importSeries(data, validIds) {
  if (!data || data.app !== 'fearless-draft-organizer') {
    return { ok: false, reason: 'not-a-series-export' };
  }
  if (!SERIES_FORMATS[data.format] || !Array.isArray(data.games)) {
    return { ok: false, reason: 'bad-format' };
  }
  if (data.games.length !== SERIES_FORMATS[data.format]) {
    return { ok: false, reason: 'game-count-mismatch' };
  }
  const series = createSeries(data.format);
  for (let i = 0; i < data.games.length; i++) {
    const src = data.games[i];
    for (const kind of ['picks', 'bans']) {
      for (const team of ['blue', 'red']) {
        const list = (src && src[kind] && src[kind][team]) || [];
        if (!Array.isArray(list)) return { ok: false, reason: 'bad-game-shape' };
        for (const id of list) {
          if (validIds && !validIds.has(id)) return { ok: false, reason: `unknown-champion:${id}` };
          series.games[i][kind][team].push(id);
        }
      }
    }
    if (stepOf(series.games[i]) > DRAFT_ORDER.length) {
      return { ok: false, reason: 'too-many-actions' };
    }
  }
  // Cross-game legality: no champion may be picked in a game if it was
  // picked in an earlier game of the same series.
  for (let i = 1; i < series.games.length; i++) {
    const locked = lockedBeforeGame(series.games, i);
    const picks = [...series.games[i].picks.blue, ...series.games[i].picks.red];
    if (picks.some(id => locked.has(id))) return { ok: false, reason: 'fearless-violation' };
  }
  return { ok: true, series };
}

module.exports = {
  DRAFT_ORDER, ROLES, SERIES_FORMATS, SCARCITY,
  emptyGame, createSeries, stepOf,
  lockedBeforeGame, lockedByGame, usedInGame, unavailableReason,
  validatePick, applyAction, undoLastAction, resetGame,
  rolePoolCounts, scarcityLevel, scarcityReport,
  exportSeries, importSeries,
};
