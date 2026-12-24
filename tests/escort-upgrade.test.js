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

const W = global.W = global.W || {};
W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
W.fmt = function (n) { return String(n); };
W.rng = function (seed) { let s = seed >>> 0; return function(){ s = (s*1664525+1013904223)>>>0; return s/4294967296; }; };
W.normAngle = function (a) { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
W.angleDiff = function (a,b){ let d=b-a; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI; return d; };
W.dist = function (x1,y1,x2,y2){ return Math.hypot(x1-x2,y1-y2); };

load('js/config.js');
W.PORTS.forEach(function (p, i) { p.dock = { x: 100 + i*50, y: 100 + i*50 }; p.dockAngle = 0; });
load('js/economy.js');
load('js/ship.js');
load('js/buildings.js');
load('js/routes.js');
load('js/autotrade.js');
load('js/autonomous.js');
load('js/upgrades.js');
load('js/ships.js');

const st = {
  ship: null, ships: [], activeShip: -1,
  markets: W.Econ.create(), day: 0, clock: 0, wind: { dir: 0 },
  news: [], known: {}, visitedPorts: ['port_royal'], routes: [], _routeNextId: 0, buildings: {}
};
W.Buildings.ensureState(st);
st.buildings.port_royal.trade_office = true;
st.buildings.havana.trade_office = true;
W.Buildings.sync(st);

const ship = W.Ship.create(0,0,0,'sloop');
ship.gold = 5000;
st.ship = ship; st.ships = [ship];
// escort ship
const esc = W.Ships.createShip('brig', 0, 0, 0);
esc.gold = 0;
st.ships.push(esc);
st.activeShip = -1;
W.Routes.ensureState(st);

const r = W.Routes.create(st, {
  name: 'EscRoute',
  stops: [ { portId: 'port_royal', ops: [], auto: true }, { portId: 'havana', ops: [], auto: true } ],
  shipIndex: 0, captain: ''
});
const route = r.route;
// assign escort via route.escorts
W.Routes.assignEscort(st, route.id, 1);
// also stance escort test: set a third ship? use same? no.

// run updates and check escort follows
for (let i = 0; i < 5; i++) W.Routes.update(st, 1);
const escort = st.ships[1];
const dist = Math.hypot(escort.x - st.ships[0].x, escort.y - st.ships[0].y);
console.log('escort dist after update:', dist);

// upgrade payer test
const target = W.Ships.createShip('sloop', 0, 0, 0);
target.gold = 0;
const payer = st.ship;
const gold0 = payer.gold;
const cap0 = target.cap;
const res = W.Upgrades.buy(target, 'hold', payer);
console.log('upgrade result:', res && res.ok, res && res.msg);
console.log('payer gold:', payer.gold, 'target cap:', target.cap);

let failed = 0;
function check(cond, msg){ if(cond) console.log('PASS', msg); else { failed++; console.log('FAIL', msg); } }
check(r && r.ok, 'route created');
check(dist > 0 && dist <= 80, 'escort follows route ship in formation (dist=' + dist + ')');
check(res && res.ok, 'upgrade buy succeeded');
check(payer.gold === gold0 - 450, 'payer gold charged (gold0=' + gold0 + ' now ' + payer.gold + ')');
check(target.cap === cap0 + 20, 'target cap increased');
process.exit(failed ? 1 : 0);
