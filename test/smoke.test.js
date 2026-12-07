'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { DRAFT_ORDER, lockedBeforeGame, validatePick } = require('../lib/fearless');
const server = require('../server');

let base;
before(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('draft order has 20 steps: 10 bans + 10 picks', () => {
  assert.equal(DRAFT_ORDER.length, 20);
  assert.equal(DRAFT_ORDER.filter(s => s.type === 'ban').length, 10);
  assert.equal(DRAFT_ORDER.filter(s => s.type === 'pick').length, 10);
});

test('fearless: picks lock for both teams, bans do NOT lock', () => {
  const games = [
    { picks: { blue: ['azir'], red: ['vi'] }, bans: { blue: ['ahri'], red: [] } },
    { picks: { blue: [], red: [] }, bans: { blue: [], red: [] } },
  ];
  const locked = lockedBeforeGame(games, 1);
  assert.ok(locked.has('azir') && locked.has('vi'));
  assert.ok(!locked.has('ahri'), 'banned champion must stay available next game');
  assert.equal(validatePick(games, 1, 'azir').ok, false);
  assert.equal(validatePick(games, 1, 'ahri').ok, true);
});

test('server serves board page and champions API', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Fearless Draft Organizer/);
  const api = await fetch(base + '/api/champions');
  assert.equal(api.status, 200);
  const champs = await api.json();
  assert.ok(champs.length >= 30);
  assert.ok(champs.every(c => c.id && c.name && Array.isArray(c.roles)));
});
