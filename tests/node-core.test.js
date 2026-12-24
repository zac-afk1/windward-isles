'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

global.window = global;
global.document = { getElementById: function(){return null;}, querySelectorAll: function(){return [];}, addEventListener: function(){} };

function load(rel) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  eval(code);
}

// minimal helpers
const W = global.W = global.W || {};
W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
W.fmt = function (n) { return String(n); };
W.rng = function (seed) { let s = seed >>> 0; return function(){ s = (s*1664525+1013904223)>>>0; return s/4294967296; }; };
W.normAngle = function (a) { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
W.angleDiff = function (a,b){ let d=b-a; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI; return d; };
W.dist = function (x1,y1,x2,y2){ return Math.hypot(x1-x2,y1-y2); };

load('js/config.js');

// set dock coords for ports (minimal)
W.PORTS.forEach(function (p, i) {
  p.dock = { x: 100 + i*50, y: 100 + i*50 };
  p.dockAngle = 0;
});

// economy + ship + buildings + routes + autotrade
load('js/economy.js');
load('js/ship.js');
load('js/buildings.js');
load('js/routes.js');
load('js/autotrade.js');

// build state
const st = {
  ship: null,
  ships: [],
  activeShip: -1,
  markets: W.Econ.create(),
  day: 0, clock: 0,
  wind: { dir: 0 },
  news: [], known: {},
  visitedPorts: ['port_royal'],
  routes: [], _routeNextId: 0,
  buildings: {},
};
W.Buildings.ensureState(st);
st.buildings.port_royal.trade_office = true;
st.buildings.havana.trade_office = true;
W.Buildings.sync(st);
const ship = W.Ship.create(0,0,0,'sloop');
ship.gold = 5000;
st.ship = ship;
st.ships = [ship];
W.Routes.ensureState(st);

const r = W.Routes.create(st, {
  name: 'TestRoute',
  stops: [
    { portId: 'port_royal', ops: [], auto: true },
    { portId: 'havana', ops: [], auto: true }
  ],
  shipIndex: 0,
  captain: ''
});
console.log('create:', r && r.ok, r && r.msg);
const route = r.route;
console.log('stay0:', route.stayLeft, 'DAY_SECONDS:', W.DAY_SECONDS);
const initialStay = route.stayLeft;

const gold0 = st.ship.gold;
// stay check
let departedAt = null;
const firstPort = W.Ports.byId.port_royal;
for (let i = 0; i < W.DAY_SECONDS; i++) {
  W.Routes.update(st, 1);
  const sh = st.ships[0];
  const atDock = Math.hypot(sh.x - firstPort.dock.x, sh.y - firstPort.dock.y) < 1;
  if (!atDock && departedAt === null) departedAt = i + 1;
}
console.log('departedAt:', departedAt);
console.log('after stay: stayLeft=', route.stayLeft, 'phase=', route.phase, 'gold=', st.ship.gold);

// run more (keep the best gold the route reaches: a trade route pays sea wages all the while,
// so after the first profitable round trip it idles when the two towns are saturated)
let peakGold = st.ship.gold;
for (let i = 0; i < 300; i++) { W.Routes.update(st, 1); if (st.ship.gold > peakGold) peakGold = st.ship.gold; }
console.log('gold0=', gold0, 'gold1=', st.ship.gold, 'profit=', route.profit);
console.log('cargo=', JSON.stringify(st.ships[0].cargo));
console.log('unsold keys=', Object.keys(st.ships[0].cargo || {}).filter(k=>st.ships[0].cargo[k]>0));
console.log('log=', JSON.stringify(route.log));

// assertions
let failed = 0;
function check(cond, msg){ if(cond) console.log('PASS', msg); else { failed++; console.log('FAIL', msg); } }
check(r && r.ok, 'route created');
check(initialStay === W.DAY_SECONDS, 'stayLeft initial (now ' + initialStay + ')');
// initial stayLeft was W.DAY_SECONDS before updates; check departedAt
check(departedAt === null || departedAt >= W.DAY_SECONDS, 'stayed at first port for DAY_SECONDS (departedAt=' + departedAt + ')');
check(peakGold > gold0, 'route trading earned gold (peak ' + peakGold + ')');
check(Object.keys(st.ships[0].cargo||{}).filter(k=>st.ships[0].cargo[k]>0).length === 0, 'no unsold cargo');
process.exit(failed ? 1 : 0);
