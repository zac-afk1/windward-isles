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
load('js/ship.js');
load('js/ships.js');
let failed = 0;
function check(cond, msg){ if(cond) console.log('PASS', msg); else { failed++; console.log('FAIL', msg); } }
const sloop = W.Ships.typeOf('sloop');
const galleon = W.Ships.typeOf('galleon');
check(sloop.turnRate > galleon.turnRate, 'sloop turns faster than galleon');
check(sloop.baseSpeed > galleon.baseSpeed, 'sloop faster top speed than galleon');
check(sloop.accel > galleon.accel, 'sloop accelerates faster than galleon');
const ship = W.Ship.create(0,0,0,'galleon');
check(ship.type === 'galleon', 'created ship keeps type');
check(ship.turnRate === galleon.turnRate, 'created ship uses class turn rate');
check(ship.accel === galleon.accel, 'created ship uses class accel');
process.exit(failed ? 1 : 0);
