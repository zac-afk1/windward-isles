'use strict';
/* Route ships should face the way they move along the water path, and turn gradually like the player ship. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

global.window = global;
global.document = { getElementById: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: function () {} };
function load(rel) { eval(fs.readFileSync(path.join(ROOT, rel), 'utf8')); }
const W = global.W = global.W || {};
W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
W.fmt = function (n) { return String(n); };
W.normAngle = function (a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
W.angleDiff = function (a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
W.dist = function (x1, y1, x2, y2) { return Math.hypot(x1 - x2, y1 - y2); };
W.rng = function (seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

load('js/config.js');
W.PORTS.forEach(function (p, i) { p.dock = { x: 100 + i * 50, y: 100 + i * 50 }; p.dockAngle = 0; });
// give two ports a bent water path: start, corner far off the straight line, end
const byId = {}; W.PORTS.forEach(function (p) { byId[p.id] = p; });
byId.port_royal.dock = { x: 0, y: 0 }; byId.port_royal.dockAngle = 0;
byId.havana.dock = { x: 600, y: 0 }; byId.havana.dockAngle = 0;
const bend = { x: 300, y: 300 };
W.Chart = { courseTo: function (to) { return { target: null, route: [bend, { x: to.dock.x, y: to.dock.y }] }; } };
load('js/economy.js');
load('js/ship.js');
load('js/buildings.js');
load('js/routes.js');
load('js/autotrade.js');
load('js/autonomous.js');
load('js/upgrades.js');
load('js/ships.js');

const st = { ship: null, ships: [], activeShip: -1, markets: W.Econ.create(), day: 0, clock: 0, wind: { dir: 0 }, news: [], known: {}, visitedPorts: ['port_royal'], routes: [], _routeNextId: 0, buildings: {} };
W.Buildings.ensureState(st);
st.buildings.port_royal.trade_office = true; st.buildings.havana.trade_office = true;
W.Buildings.sync(st);
const ship = W.Ship.create(0, 0, 0, 'sloop'); ship.gold = 5000;
st.ship = ship; st.ships = [ship]; st.activeShip = -1;
W.Routes.ensureState(st);
const r = W.Routes.create(st, { name: 'H', stops: [{ portId: 'port_royal', ops: [], auto: true }, { portId: 'havana', ops: [], auto: true }], shipIndex: 0 }).route;
const esc = W.Ships.createShip('brig', 0, 0, 0); st.ships.push(esc); W.Routes.assignEscort(st, r.id, 1);

const dt = 0.1;
let prev = { x: ship.x, y: ship.y };
let maxOff = 0, maxSnap = 0, samples = 0, movingSamples = 0, offSamples = 0, snaps = 0;
for (let k = 0; k < 2000; k++) {
  const h0 = ship.heading;
  W.Routes.update(st, dt);
  const moved = Math.hypot(ship.x - prev.x, ship.y - prev.y);
  if (r.phase === 'traveling' && moved > 0.2) {
    movingSamples++;
    const moveDir = Math.atan2(ship.y - prev.y, ship.x - prev.x);
    const off = Math.abs(W.angleDiff(ship.heading, moveDir));
    if (off > 0.35) offSamples++;
    if (off > maxOff) maxOff = off;
    const escOff = Math.abs(W.angleDiff(esc.heading, ship.heading));
    if (escOff > 1e-6) { console.log('escort heading differs', escOff); process.exit(1); }
  }
  const snap = Math.abs(W.angleDiff(h0, ship.heading));
  if (snap > 0.25) { snaps++; if (r.legElapsed > 0.25 && r.phase === 'traveling') { console.log('unexpected snap at k', k, snap.toFixed(2), 'leg', r.legElapsed.toFixed(2)); process.exit(1); } }
  if (snap > maxSnap) maxSnap = snap;
  prev = { x: ship.x, y: ship.y };
}
console.log('moving samples', movingSamples, 'max heading vs motion (rad)', maxOff.toFixed(3), 'max turn per step (rad)', maxSnap.toFixed(3), 'allowed', (2.5 * dt).toFixed(3));
if (movingSamples < 50) { console.log('FAIL: ship did not sail'); process.exit(1); }
console.log('samples with heading off motion > 0.35 rad:', offSamples, 'of', movingSamples, 'snaps:', snaps);
if (offSamples > movingSamples * 0.05) { console.log('FAIL: heading off the path too often'); process.exit(1); }

console.log('PASS');
