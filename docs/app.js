'use strict';
// Fearless Draft board logic (mirrors lib/fearless.js, kept dependency-free
// for the browser). Picks in earlier games lock for BOTH teams; bans reset.
const DRAFT_ORDER = [
  ['ban','blue'],['ban','red'],['ban','blue'],['ban','red'],['ban','blue'],['ban','red'],
  ['pick','blue'],['pick','red'],['pick','red'],['pick','blue'],['pick','blue'],['pick','red'],
  ['ban','red'],['ban','blue'],['ban','red'],['ban','blue'],
  ['pick','red'],['pick','blue'],['pick','blue'],['pick','red'],
];
const ROLES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];
const FORMATS = { bo3: 3, bo5: 5 };
const SCARCITY = { yellowAt: 10, redAt: 6, criticalBelow: 2 };
const STORAGE_KEY = 'fearless-draft-organizer:v1';

const emptyGame = () => ({ picks: { blue: [], red: [] }, bans: { blue: [], red: [] } });
let champions = [];
let format = 'bo5';
let games = [];
let current = 0;   // game index
let whatIf = [];   // hypothetical extra picks for the current game (ids)

const $ = id => document.getElementById(id);
const stepOf = g => g.picks.blue.length + g.picks.red.length + g.bans.blue.length + g.bans.red.length;
const names = () => Object.fromEntries(champions.map(c => [c.id, c.name]));

function newSeries(fmt) {
  format = fmt;
  games = Array.from({ length: FORMATS[fmt] }, emptyGame);
  current = 0; whatIf = [];
}
function lockedBefore(idx) {
  const s = new Set();
  for (let g = 0; g < idx; g++) games[g].picks.blue.concat(games[g].picks.red).forEach(id => s.add(id));
  return s;
}
function lockedBy(idx) {
  const m = new Map();
  for (let g = 0; g < idx; g++) games[g].picks.blue.concat(games[g].picks.red).forEach(id => { if (!m.has(id)) m.set(id, g + 1); });
  return m;
}
function usedThisGame() {
  const g = games[current];
  return new Set([...g.picks.blue, ...g.picks.red, ...g.bans.blue, ...g.bans.red]);
}
// Pool counts for the next game, optionally with extra hypothetical picks
// added to game `throughIdx` (what-if). Bans never reduce the next pool.
function roleCounts(throughIdx, extraPicks) {
  const locked = lockedBefore(throughIdx + 1);
  if (extraPicks) extraPicks.forEach(id => locked.add(id));
  const out = {};
  for (const role of ROLES) {
    const inRole = champions.filter(c => c.roles.includes(role));
    out[role] = {
      total: inRole.length,
      locked: inRole.filter(c => locked.has(c.id)).length,
      available: inRole.filter(c => !locked.has(c.id)).length,
    };
  }
  return out;
}
function scarcityLevel(available) {
  if (available < SCARCITY.criticalBelow) return 'critical';
  if (available <= SCARCITY.redAt) return 'red';
  if (available <= SCARCITY.yellowAt) return 'yellow';
  return 'ok';
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ format, games, current }));
    $('saveInfo').textContent = 'Series auto-saved in this browser.';
  } catch { $('saveInfo').textContent = ''; }
}
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!FORMATS[data.format] || !Array.isArray(data.games) || data.games.length !== FORMATS[data.format]) return false;
    format = data.format; games = data.games;
    current = Math.min(Math.max(0, data.current | 0), games.length - 1);
    return true;
  } catch { return false; }
}

function render() {
  const nm = names();
  $('formatSelect').value = format;
  $('gameTabs').innerHTML = games.map((g, i) => {
    const done = g.picks.blue.length + g.picks.red.length;
    return `<button type="button" data-game="${i}" class="${i === current ? 'active' : ''}">Game ${i + 1}${done ? ` (${done}/10)` : ''}</button>`;
  }).join('');
  document.querySelectorAll('#gameTabs button').forEach(b =>
    b.addEventListener('click', () => { current = +b.dataset.game; whatIf = []; render(); }));

  const fill = (el, ids) => {
    $(el).innerHTML = ids.concat(Array(5 - ids.length).fill(null))
      .map(id => `<div class="slot${id ? ' filled' : ''}">${id ? nm[id] : '—'}</div>`).join('');
  };
  const g = games[current];
  fill('bluePicks', g.picks.blue); fill('redPicks', g.picks.red);
  fill('blueBans', g.bans.blue); fill('redBans', g.bans.red);

  const step = stepOf(g);
  const turn = DRAFT_ORDER[step];
  const inWhatIf = $('whatIfToggle').checked;
  $('turnInfo').textContent = inWhatIf
    ? `Game ${current + 1} — WHAT-IF mode: clicks add hypothetical picks only.`
    : turn
      ? `Game ${current + 1} — step ${step + 1}/20: ${turn[1].toUpperCase()} ${turn[0]}`
      : `Game ${current + 1} draft complete. Switch to the next game tab — its picks are now Fearless-locked.`;

  const locked = lockedBefore(current), by = lockedBy(current), used = usedThisGame();
  const role = $('roleFilter').value;
  const q = $('searchBox').value.trim().toLowerCase();
  const visible = champions.filter(c =>
    (!role || c.roles.includes(role)) && (!q || c.name.toLowerCase().includes(q)));
  $('pool').innerHTML = visible.map(c => {
    const isLocked = locked.has(c.id), isUsed = used.has(c.id), isWhatIf = whatIf.includes(c.id);
    const cls = isLocked ? 'locked' : isUsed ? 'used' : isWhatIf ? 'whatif-pick' : '';
    let tag = '';
    if (isLocked) tag = ` 🔒 picked G${by.get(c.id)}`;
    else if (isWhatIf) tag = ' · what-if';
    else if (isUsed) tag = g.picks.blue.concat(g.picks.red).includes(c.id) ? ' · picked' : ' · banned';
    return `<button type="button" class="champ ${cls}" data-id="${c.id}" ${!inWhatIf && (isLocked || isUsed) ? 'disabled' : ''}>${c.name}<small>${c.roles.join('/')}${tag}</small></button>`;
  }).join('');
  document.querySelectorAll('.champ:not([disabled])').forEach(b =>
    b.addEventListener('click', () => inWhatIf ? applyWhatIf(b.dataset.id) : applyPick(b.dataset.id)));
  $('poolInfo').textContent = `${visible.filter(c => !locked.has(c.id) && !used.has(c.id)).length} selectable · ${locked.size} fearless-locked · ${champions.length} champions total`;

  renderScarcity();
  renderWhatIf();
  save();
}

function renderScarcity() {
  const counts = roleCounts(current, null);
  const rows = ROLES.map(role => {
    const c = counts[role], lvl = scarcityLevel(c.available);
    return `<tr class="lvl-${lvl}"><td>${role}</td><td>${c.available}</td><td>${c.locked}</td><td>${c.total}</td><td>${lvl === 'ok' ? 'healthy' : lvl}</td></tr>`;
  }).join('');
  $('scarcityTable').innerHTML =
    `<tr><th>Role</th><th>Available G${current + 2}</th><th>Locked</th><th>Total</th><th>Status</th></tr>` + rows;
  const alerts = ROLES.filter(r => scarcityLevel(counts[r].available) !== 'ok')
    .map(r => `<span class="badge ${scarcityLevel(counts[r].available)}">${r}: ${counts[r].available} left for Game ${current + 2}</span>`);
  $('scarcityAlerts').innerHTML = alerts.length ? `⚠ Pool scarcity: ${alerts.join(' ')}` : 'No scarcity alerts — every role has a deep pool for the next game.';
}

function renderWhatIf() {
  const on = $('whatIfToggle').checked;
  $('whatIfPanel').hidden = !on;
  if (!on) return;
  const nm = names();
  $('whatIfList').textContent = whatIf.length
    ? `Hypothetical picks in Game ${current + 1}: ${whatIf.map(id => nm[id]).join(', ')}`
    : 'No hypothetical picks yet — click champions in the pool.';
  if (!whatIf.length) { $('whatIfResult').textContent = ''; return; }
  const base = roleCounts(current, null);
  const hypo = roleCounts(current, whatIf);
  const lost = whatIf.length;
  const perRole = ROLES.map(r => `${r} ${base[r].available}→${hypo[r].available}`).join(' · ');
  $('whatIfResult').textContent =
    `If picked, Game ${current + 2} loses ${lost} more champion${lost > 1 ? 's' : ''}. Available per role — ${perRole}.`;
}

function applyPick(id) {
  const g = games[current];
  const step = stepOf(g);
  if (step >= DRAFT_ORDER.length) return;
  if (lockedBefore(current).has(id) || usedThisGame().has(id)) return;
  const [type, team] = DRAFT_ORDER[step];
  g[type === 'pick' ? 'picks' : 'bans'][team].push(id);
  render();
}
function applyWhatIf(id) {
  if (lockedBefore(current).has(id) || usedThisGame().has(id) || whatIf.includes(id)) return;
  whatIf.push(id);
  render();
}

$('undoBtn').addEventListener('click', () => {
  const g = games[current];
  const step = stepOf(g);
  if (!step) return;
  const [type, team] = DRAFT_ORDER[step - 1];
  g[type === 'pick' ? 'picks' : 'bans'][team].pop();
  render();
});
$('resetGameBtn').addEventListener('click', () => { games[current] = emptyGame(); whatIf = []; render(); });
$('resetBtn').addEventListener('click', () => { newSeries(format); render(); });
$('formatSelect').addEventListener('change', e => { newSeries(e.target.value); render(); });
$('roleFilter').addEventListener('change', render);
$('searchBox').addEventListener('input', render);
$('whatIfToggle').addEventListener('change', render);
$('whatIfUndoBtn').addEventListener('click', () => { whatIf.pop(); render(); });
$('whatIfClearBtn').addEventListener('click', () => { whatIf = []; render(); });

$('exportBtn').addEventListener('click', () => {
  const data = {
    app: 'fearless-draft-organizer', version: 1, format,
    exportedAt: new Date().toISOString(), games,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fearless-series-${format}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
$('importFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || data.app !== 'fearless-draft-organizer' || !FORMATS[data.format] ||
        !Array.isArray(data.games) || data.games.length !== FORMATS[data.format]) {
      alert('Import failed: not a Fearless Draft Organizer series export.');
      return;
    }
    const valid = new Set(champions.map(c => c.id));
    const clean = data.games.map(g => {
      const out = emptyGame();
      for (const kind of ['picks', 'bans']) for (const team of ['blue', 'red']) {
        for (const id of ((g[kind] || {})[team] || [])) {
          if (!valid.has(id)) throw new Error(`unknown champion: ${id}`);
          out[kind][team].push(id);
        }
      }
      return out;
    });
    format = data.format; games = clean; current = 0; whatIf = [];
    render();
  } catch (err) {
    alert(`Import failed: ${err.message}`);
  }
});

// Load champion data: the live API when served by server.js; otherwise the
// static champions.json next to this file (e.g. the GitHub Pages bundle in
// docs/, where there is no API). Local behaviour via server.js is unchanged.
async function loadChampions() {
  try {
    const r = await fetch('/api/champions');
    if (!r.ok) throw new Error(`api status ${r.status}`);
    return await r.json();
  } catch {
    const r = await fetch('champions.json');
    if (!r.ok) throw new Error(`static champions.json status ${r.status}`);
    return await r.json();
  }
}
loadChampions().then(data => {
  champions = data;
  if (!load()) newSeries('bo5');
  render();
}).catch(err => console.error('Failed to load champion data:', err));
