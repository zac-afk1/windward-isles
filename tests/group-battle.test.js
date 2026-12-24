/* Node checks for pirate bands and group naval battles.
   Run: node tests/group-battle.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

global.window = global;
const W = {};
window.W = W;
W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
W.dist = function (ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); };
W.normAngle = function (a) { a = a % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a; };
W.angleDiff = function (from, to) { return W.normAngle(to - from); };
W.fmt = function (n) { return String(n); };
W.WORLD = { w: 4000, h: 3000 };
W.PORTS = [];
W.World = { islandAt: function () { return false; } };
W.Ship = {
  MAX_SPEED: 155, TURN_RATE: 2.5,
  windFactor: function () { return 1; }
};
W.Audio = { play: function () {} };
W.Render = { shot: function () {}, shake: function () {} };
W.Upgrades = {
  guns: function (s) { return (s && s.up && s.up.guns) || 0; },
  damageFactor: function () { return 1; }
};
W.Factions = { addRep: function () {} };
W.Captains = { addXp: function () {} };
W.Buildings = { isFortified: function () { return false; } };

function load(file) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8'), { filename: file });
}
load('pirates.js');
load('battle.js');

const P = W.Pirates, B = W.Battle;

/* deterministic random */
let seed = 12345;
Math.random = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function freshPirates() {
  return { list: [], grace: 0, spawnT: 0, coopT: 0, spawned: 0, nextId: 0, groupSeq: 0 };
}
function freshState() {
  const ship = {
    x: 2000, y: 1500, heading: 0, speed: 0, hull: 500, maxHull: 500,
    crew: 40, maxCrew: 40, gold: 1000, cargo: {}, cost: {}, up: { guns: 4 },
    target: null, route: []
  };
  const st = {
    ship: ship, ships: [ship], activeShip: 0,
    pirates: freshPirates(), routes: [], mark: null
  };
  W.game = { state: st, battle: null };
  return st;
}

/* 1. bands: spawn groups up to CFG.GROUP_MAX, never more than CFG.MAX ships or CFG.MAX_GROUPS bands */
(function () {
  const st = freshState();
  let sawBig = false, maxShips = 0, maxBands = 0;
  for (let i = 0; i < 4000; i++) {
    /* keep the player moving so patrol ships do not all pile on */
    st.ship.x = 2000 + Math.sin(i / 50) * 300;
    st.ship.y = 1500 + Math.cos(i / 70) * 300;
    const ev = P.update(st, 0.1, { dir: 0 });
    if (ev.caught) { P.letGo(st, ev.caught); }
    const list = st.pirates.list;
    maxShips = Math.max(maxShips, list.length);
    const ids = {};
    list.forEach(function (q) { if (!q.dead) { assert(q.groupId, 'every pirate has a band id'); ids[q.groupId] = (ids[q.groupId] || 0) + 1; } });
    const bands = Object.keys(ids);
    maxBands = Math.max(maxBands, bands.length);
    bands.forEach(function (k) { if (ids[k] >= 2) sawBig = true; assert(ids[k] <= P.CFG.GROUP_MAX, 'a band has at most ' + P.CFG.GROUP_MAX + ' ships'); });
  }
  assert(maxShips <= P.CFG.MAX, 'at most ' + P.CFG.MAX + ' pirate ships, saw ' + maxShips);
  assert(maxBands <= P.CFG.MAX_GROUPS, 'at most ' + P.CFG.MAX_GROUPS + ' pirate bands, saw ' + maxBands);
  assert(sawBig, 'saw at least one band of 2 or more ships');
  assert.strictEqual(st.pirates.list.filter(function (q) { return q.groupSize === 1; }).length > 0, true, 'first band is a single weak ship');
  console.log('ok 1: pirate bands spawn 1-' + P.CFG.GROUP_MAX + ' ships, max ' + P.CFG.MAX + ' ships / ' + P.CFG.MAX_GROUPS + ' bands');
})();

/* helper: a band of n ships placed relative to the player */
function makeBand(st, n, dist) {
  const ps = st.pirates;
  ps.groupSeq += 1;
  const gid = ps.groupSeq;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = {
      id: ++ps.nextId, name: 'Band ' + gid + '-' + i, groupId: gid, groupSize: n, slot: i,
      x: st.ship.x - dist, y: st.ship.y + (i - 1) * 60, heading: 0, speed: 40,
      power: 12, state: 'patrol', cooldown: 0, chaseT: 0, stuckT: 0, wp: null, hot: false
    };
    ps.list.push(p);
    out.push(p);
  }
  return out;
}

/* 2. a band chases together and gives up together */
(function () {
  const st = freshState();
  /* inside sight range but outside the range where a real-time sea battle starts */
  const band = makeBand(st, 3, 520);
  const ev = P.update(st, 0.05, { dir: 0 });
  band.forEach(function (q) { assert.strictEqual(q.state, 'chase', 'whole band chases'); });
  assert(ev.sighted.length >= 3, 'all three sighted');
  assert(!ev.caught, 'not caught yet from 520 away');
  assert(!W.game.battle, 'no sea battle yet while the band is still closing in');
  /* player gets away */
  st.ship.x += 1500;
  const ev2 = P.update(st, 0.05, { dir: 0 });
  band.forEach(function (q) { assert.strictEqual(q.state, 'patrol', 'whole band gives up'); assert(!q.hot, 'not hot any more'); });
  assert(!ev2.caught);
  console.log('ok 2: a band chases together and lets go together');
})();

/* 3. the closest band ship closes to fighting range and the battle starts with the whole band */
(function () {
  const st = freshState();
  const toasts = [];
  B.init({ toast: function (m) { toasts.push(m); }, save: function () {} });
  const band = makeBand(st, 3, 60);
  const ev = P.update(st, 0.05, { dir: 0 });
  assert(ev.engage, 'a band ship closes to fighting range');
  assert.strictEqual(ev.engage.groupId, band[0].groupId, 'engaging ship belongs to the band');
  const b = W.game.battle;
  assert(b, 'battle starts at once at sea');
  assert.strictEqual(b.enemies.length, 3, 'three enemies in the battle');
  b.enemies.forEach(function (e) {
    assert.strictEqual(e.state, 'battle');
    assert(e.hull > 0 && e.maxHull > 0, 'enemy hull set');
    const d = W.dist(e.x, e.y, st.ship.x, st.ship.y);
    assert(d > 25 && d < 450, 'enemy in battle at a fighting distance, got ' + Math.round(d));
  });
  const s = B.state();
  assert.strictEqual(s.enemyCount, 3);
  assert.strictEqual(s.enemies.length, 3);
  console.log('ok 3: battle starts with the whole band of 3');
})();

/* 4. escorts join the player's side and help sink the band */
(function () {
  const st = freshState();
  const escort = {
    x: st.ship.x - 40, y: st.ship.y + 30, heading: 0, speed: 0, hull: 120, maxHull: 120,
    crew: 45, maxCrew: 45, gold: 0, cargo: {}, cost: {}, up: { guns: 2 },
    stance: 'follow', target: null, route: []
  };
  st.ships.push(escort);
  const band = makeBand(st, 3, 60);
  P.update(st, 0.05, { dir: 0 });
  const b = W.game.battle;
  assert(b, 'battle starts at once at sea');
  assert.strictEqual(b.allies.length, 1, 'the escort sails on your side');
  assert.strictEqual(B.state().allyCount, 1);

  /* fight it out */
  let guard = 0;
  while (W.game.battle && guard < 6000) {
    guard++;
    B.tick(st, 0.05, { dir: 0 });
    if (W.game.battle) B.fire(st);
  }
  const s = W.game.battle;
  assert(!s, 'battle ended');
  assert.strictEqual(st.ship.gold > 1000, true, 'won loot, gold now ' + st.ship.gold);
  assert(b.enemies.every(function (e) { return e.dead; }), 'all three enemies sunk');
  assert(st.pirates.coopT > 0, 'quiet time after the win');
  console.log('ok 4: escort joins the battle and the band is sunk for loot (' + st.ship.gold + ' gold)');
})();

/* 5. fleeing eases the whole band off */
(function () {
  const st = freshState();
  const band = makeBand(st, 3, 60);
  const ev = P.update(st, 0.05, { dir: 0 });
  B.start(st, ev.caught);
  B.tick(st, 0.05, { dir: 0 });
  B.flee(st);
  assert(!W.game.battle, 'battle over after fleeing');
  band.forEach(function (q) {
    assert.strictEqual(q.state, 'patrol', 'enemy back on patrol');
    assert(q.cooldown > 0, 'enemy has a cooldown');
    assert(!q.hot, 'not hot');
  });
  console.log('ok 5: fleeing releases the whole band');
})();

/* 6. letting go a single ship from an old save does not touch other old ships */
(function () {
  const st = freshState();
  const a = { id: 1, name: 'Old A', x: 500, y: 500, heading: 0, speed: 40, power: 12, state: 'chase', cooldown: 0, chaseT: 0, stuckT: 0, wp: null, hot: true };
  const c = { id: 2, name: 'Old B', x: 600, y: 500, heading: 0, speed: 40, power: 12, state: 'chase', cooldown: 0, chaseT: 0, stuckT: 0, wp: null, hot: true };
  st.pirates.list = [a, c];
  P.letGo(st, a);
  assert.strictEqual(a.state, 'patrol');
  assert.strictEqual(c.state, 'chase', 'the other old pirate keeps chasing');
  console.log('ok 6: old saves without band ids still work');
})();

console.log('ALL GROUP BATTLE TESTS PASSED');
