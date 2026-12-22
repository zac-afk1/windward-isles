'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
global.window = global;
global.document = { getElementById: function(){return null;}, querySelectorAll: function(){return [];}, addEventListener: function(){} };
function load(rel) { const code = fs.readFileSync(path.join(ROOT, rel), 'utf8'); eval(code); }
const W = global.W = global.W || {};
W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
W.fmt = function (n) { return String(n); };
W.rng = function (seed) { let s = seed >>> 0; return function(){ s = (s*1664525+1013904223)>>>0; return s/4294967296; }; };
W.normAngle = function (a) { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
W.angleDiff = function (a,b){ let d=b-a; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI; return d; };
W.dist = function (x1,y1,x2,y2){ return Math.hypot(x1-x2,y1-y2); };
load('js/config.js');
load('js/geo.js');
load('js/world.js');
load('js/ship.js');
load('js/ships.js');
load('js/world.js');
// build world
if (typeof W.World.build === 'function') { try { W.World.build(); } catch (e) {} }
if (Array.isArray(W.PORTS)) W.PORTS.forEach(function (p, i) { p.dock = { x: 100 + i*50, y: 100 + i*50 }; p.dockAngle = 0; });
load('js/chart.js');
load('js/routes.js');
load('js/factions.js');
load('js/nations.js');
// minimal state
const st = {
  ship: W.Ship.create(1000,1000,0,'sloop'),
  ships: [],
  activeShip: 0,
  wind: { dir: 0 },
  routes: [], _routeNextId: 0,
  pirates: { list: [], grace: 0, spawnT: 0, coopT: 0, spawned: 0, nextId: 0 },
  nations: null
};
st.ships = [st.ship];
if (W.Factions) W.Factions.ensureState(st);
W.Nations.ensureState(st);
// force spawn by setting grace 0 and spawnT 0
st.nations.grace = 0;
st.nations.spawnT = 0;
for (let i = 0; i < 5; i++) W.Nations.update(st, 1, st.wind);
let failed = 0;
function check(cond, msg){ if(cond) console.log('PASS', msg); else { failed++; console.log('FAIL', msg); } }
check(Array.isArray(st.nations.list), 'nation list exists');
check(st.nations.list.length <= 18, 'cap 18 (got ' + st.nations.list.length + ')');
check(st.nations.list.length > 0, 'spawned at least one nation ship');
const ns = st.nations.list[0];
check(!!ns && isFinite(ns.x) && isFinite(ns.y), 'nation ship has position');
check(ns.target && isFinite(ns.target.x), 'nation ship has a target');
process.exit(failed ? 1 : 0);
