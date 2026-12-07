'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const F = require('../lib/fearless');
const champions = require('../data/champions.json');
const validIds = new Set(champions.map(c => c.id));

// Play one full game: at every step take the first dataset champion that is
// currently legal. Returns the list of actions taken.
function playFullGame(series, gameIndex) {
  const actions = [];
  for (let s = 0; s < F.DRAFT_ORDER.length; s++) {
    const candidate = champions.find(c => F.validatePick(series.games, gameIndex, c.id).ok);
    assert.ok(candidate, `no legal champion left at step ${s} of game ${gameIndex + 1}`);
    const res = F.applyAction(series.games, gameIndex, candidate.id);
    assert.equal(res.ok, true);
    actions.push(res.action);
  }
  return actions;
}

test('dataset: full roster, unique ids, valid roles, flagged newcomers', () => {
  assert.equal(champions.length, 173);
  assert.equal(validIds.size, 173);
  for (const c of champions) {
    assert.ok(c.id && c.name && Array.isArray(c.roles) && c.roles.length >= 1, c.name);
    assert.ok(c.roles.every(r => F.ROLES.includes(r)), c.name);
  }
  for (const role of F.ROLES) {
    assert.ok(champions.filter(c => c.roles.includes(role)).length >= 20, role);
  }
  assert.equal(champions.find(c => c.id === 'wukong').name, 'Wukong');
  assert.equal(champions.find(c => c.id === 'locke').roleConfidence, 'unverified');
  assert.equal(champions.find(c => c.id === 'zaahen').roleConfidence, 'unverified');
});

test('Bo5: lockout accumulates across games; 40 locked before game 5', () => {
  const series = F.createSeries('bo5');
  const game1Picks = [];
  for (let g = 0; g < 4; g++) {
    const actions = playFullGame(series, g);
    if (g === 0) game1Picks.push(...actions.filter(a => a.type === 'pick').map(a => a.championId));
    assert.equal(F.stepOf(series.games[g]), 20);
  }
  const locked = F.lockedBeforeGame(series.games, 4);
  assert.equal(locked.size, 40);
  for (const id of game1Picks) {
    assert.ok(locked.has(id), `${id} picked in game 1 must be locked in game 5`);
    assert.equal(F.validatePick(series.games, 4, id).ok, false);
    assert.equal(F.unavailableReason(series.games, 4, id).reason, 'fearless-locked');
    assert.equal(F.unavailableReason(series.games, 4, id).game, 1);
  }
  // Bans from game 1 are NOT in the lock set (unless also picked later).
  const g1 = series.games[0];
  const bansOnly = [...g1.bans.blue, ...g1.bans.red]
    .filter(id => !F.lockedBeforeGame(series.games, 1).has(id) &&
      ![...series.games[1].picks.blue, ...series.games[1].picks.red,
        ...series.games[2].picks.blue, ...series.games[2].picks.red,
        ...series.games[3].picks.blue, ...series.games[3].picks.red].includes(id));
  for (const id of bansOnly) assert.ok(!locked.has(id), `ban-only ${id} must not lock`);
});

test('undo: removing a game-1 pick re-opens it in game 2; undoing a ban changes nothing', () => {
  const series = F.createSeries('bo3');
  // Steps 0..6: six bans, then blue's first pick.
  const ids = ['ahri', 'vi', 'zed', 'lux', 'jinx', 'sona', 'azir'];
  for (const id of ids) assert.equal(F.applyAction(series.games, 0, id).ok, true);
  assert.ok(F.lockedBeforeGame(series.games, 1).has('azir'));
  const removed = F.undoLastAction(series.games, 0);
  assert.equal(removed.championId, 'azir');
  assert.equal(removed.type, 'pick');
  assert.ok(!F.lockedBeforeGame(series.games, 1).has('azir'), 'undone pick must unlock');
  assert.equal(F.validatePick(series.games, 1, 'azir').ok, true);
  // Undo a ban (step 5, sona): lockout set is unchanged (bans never lock).
  const before = F.lockedBeforeGame(series.games, 1);
  const removedBan = F.undoLastAction(series.games, 0);
  assert.equal(removedBan.type, 'ban');
  assert.deepEqual([...F.lockedBeforeGame(series.games, 1)].sort(), [...before].sort());
});

test('reset game keeps earlier lockout; fresh series clears it', () => {
  const series = F.createSeries('bo3');
  playFullGame(series, 0);
  const lockedAfterG1 = F.lockedBeforeGame(series.games, 1);
  assert.equal(lockedAfterG1.size, 10);
  F.applyAction(series.games, 1, champions.find(c => F.validatePick(series.games, 1, c.id).ok).id);
  F.resetGame(series.games, 1);
  assert.equal(F.stepOf(series.games[1]), 0);
  assert.deepEqual([...F.lockedBeforeGame(series.games, 1)].sort(), [...lockedAfterG1].sort());
  const fresh = F.createSeries('bo3');
  assert.equal(F.lockedBeforeGame(fresh.games, 1).size, 0);
});

test('export/import: round trip is identical; bad exports are rejected', () => {
  const series = F.createSeries('bo5');
  playFullGame(series, 0);
  playFullGame(series, 1);
  const exported = F.exportSeries(series);
  const back = F.importSeries(JSON.parse(JSON.stringify(exported)), validIds);
  assert.equal(back.ok, true);
  assert.deepEqual(back.series.games, series.games);
  assert.equal(back.series.format, 'bo5');

  assert.equal(F.importSeries({ app: 'something-else' }, validIds).ok, false);
  const unknown = F.exportSeries(series);
  unknown.games[0].picks.blue[0] = 'not-a-champion';
  assert.equal(F.importSeries(unknown, validIds).ok, false);
  const violation = F.exportSeries(series);
  violation.games[1].picks.blue[0] = violation.games[0].picks.blue[0];
  assert.equal(F.importSeries(violation, validIds).reason, 'fearless-violation');
});

test('scarcity: level thresholds and per-role report on a shrinking pool', () => {
  assert.equal(F.scarcityLevel(11), 'ok');
  assert.equal(F.scarcityLevel(10), 'yellow');
  assert.equal(F.scarcityLevel(7), 'yellow');
  assert.equal(F.scarcityLevel(6), 'red');
  assert.equal(F.scarcityLevel(2), 'red');
  assert.equal(F.scarcityLevel(1), 'critical');
  assert.equal(F.scarcityLevel(0), 'critical');

  const fake = Array.from({ length: 12 }, (_, i) => ({ id: `adc${i}`, name: `ADC${i}`, roles: ['ADC'] }));
  const mk = picks => [{ picks: { blue: picks, red: [] }, bans: { blue: [], red: [] } }];
  let report = F.scarcityReport(fake, mk(['adc0', 'adc1', 'adc2']), 0);
  assert.equal(report.ADC.available, 9);
  assert.equal(report.ADC.level, 'yellow');
  report = F.scarcityReport(fake, mk(['adc0', 'adc1', 'adc2', 'adc3', 'adc4', 'adc5', 'adc6']), 0);
  assert.equal(report.ADC.available, 5);
  assert.equal(report.ADC.level, 'red');
  report = F.scarcityReport(fake, mk(fake.slice(0, 11).map(c => c.id)), 0);
  assert.equal(report.ADC.available, 1);
  assert.equal(report.ADC.level, 'critical');
  // Bans in the earlier game must NOT shrink the next game's pool.
  const withBans = [{ picks: { blue: [], red: [] }, bans: { blue: ['adc0', 'adc1'], red: [] } }];
  report = F.scarcityReport(fake, withBans, 0);
  assert.equal(report.ADC.available, 12);
});

test('what-if isolation: simulated picks on a clone never touch the real series', () => {
  const series = F.createSeries('bo5');
  playFullGame(series, 0);
  const snapshot = JSON.stringify(series.games);
  // Clone through the export/import path, exactly like the UI what-if does
  // conceptually: extra hypothetical picks are applied to the clone only.
  const clone = F.importSeries(F.exportSeries(series), validIds).series;
  const nextId = champions.find(c => F.validatePick(clone.games, 1, c.id).ok).id;
  assert.equal(F.applyAction(clone.games, 1, nextId).ok, true);
  // Six bans precede the first pick in draft order; apply them too, then a pick.
  let guard = 0;
  while (F.stepOf(clone.games[1]) < 7 && guard++ < 10) {
    const id = champions.find(c => F.validatePick(clone.games, 1, c.id).ok).id;
    F.applyAction(clone.games, 1, id);
  }
  assert.equal(JSON.stringify(series.games), snapshot, 'real series must be untouched');
  assert.equal(F.stepOf(series.games[1]), 0);
  assert.ok(F.lockedBeforeGame(clone.games, 2).size > F.lockedBeforeGame(series.games, 2).size);
});
