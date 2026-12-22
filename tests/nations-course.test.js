/* Node checks for nation ships plotting a fresh course after a bump or an arrival.
   Run: node tests/nations-course.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

global.window = global;
const W = {};
window.W = W;

W.PORTS = [
  { id: 'havana', name: 'Havana', dock: { x: 100, y: 100 }, dockAngle: 0 },
  { id: 'santo_domingo', name: 'Santo Domingo', dock: { x: 900, y: 700 }, dockAngle: 0 },
  { id: 'cartagena', name: 'Cartagena', dock: { x: 500, y: 1200 }, dockAngle: 0 },
  { id: 'port_royal', name: 'Port Royal', dock: { x: 1500, y: 100 }, dockAngle: 0 },
  { id: 'tortuga', name: "Skull's Bay", dock: { x: 700, y: 300 }, dockAngle: 0 }
];
W.PORTS.byId = {};
W.PORTS.forEach(function (p) { W.PORTS.byId[p.id] = p; });
W.PORTS.filter = Array.prototype.filter;
W.Ports = W.PORTS;
W.WORLD = { w: 4000, h: 3000 };

W.Factions = {
  byId: function (id) {
    const f = {
      spain: { id: 'spain', name: 'Spain', ports: ['havana', 'santo_domingo', 'cartagena'] },
      england: { id: 'england', name: 'England', ports: ['port_royal'] }
    };
    return f[id] || null;
  }
};

let chartCalls = [];
W.Chart = {
  courseTo: function (port, ship) {
    chartCalls.push({ port: port.id, x: ship.x, y: ship.y });
    return { target: { x: port.dock.x + 30, y: port.dock.y }, route: [{ x: port.dock.x + 60, y: port.dock.y + 60 }] };
  }
};

/* Ship.update stub: sails straight at its target; when it reaches the target the
   target is cleared, and a shore bump clears the target too (like ship.js does). */
W.Ship = {
  create: function (x, y, heading) {
    return { x: x, y: y, heading: heading || 0, speed: 0, target: null, route: [], maxSpeed: 150 };
  },
  update: function (s, dt) { return { hit: false, damage: 0, reachedTarget: false }; }
};
W.Ships = {
  createShip: function (type, x, y, heading) { return W.Ship.create(x, y, heading); },
  applyColors: function () {}
};
W.World = { islandAt: function () { return null; } };
W.Routes = { pathBetween: function () { throw new Error('nation ships must not plot from port to port'); } };

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'nations.js'), 'utf8'), { filename: 'nations.js' });
const N = W.Nations;
assert(N, 'nations.js must export W.Nations');

const st = {
  ship: { x: 0, y: 0, speed: 0 },
  ships: [],
  nations: { list: [], spawnT: 0, grace: 9999, nextId: 0 }
};
const wind = { dir: 0, str: 1, point: null };

/* 1. a ship with no course gets one from where it is */
const s = W.Ship.create(300, 200, 0);
s.nation = 'spain'; s._nationFaction = 'spain'; s._nationFrom = 'santo_domingo'; s._nationTo = 'havana';
st.nations.list.push(s);
N.update(st, 0.1, wind);
assert(chartCalls.length === 1, 'Nations.update plots a course for a ship with no target');
assert.strictEqual(chartCalls[0].port, 'havana');
assert.strictEqual(chartCalls[0].x, 300, 'course starts from the ship position, not the old port');
assert(s.target && s.target.x === 130 && s.target.y === 100, 'fresh target comes from the chart course');
assert(Array.isArray(s.route) && s.route.length === 1, 'fresh route comes from the chart course');

/* 2. a shore bump clears the target but leaves a leftover route waypoint:
      the ship must get a fresh course, not sit dead in the water */
chartCalls = [];
s.target = null;
s.route = [{ x: 800, y: 600 }];
s.x = 721; s.y = 737;
N.update(st, 0.1, wind);
assert(chartCalls.length === 1, 'bumped ship gets a fresh course');
assert.strictEqual(chartCalls[0].port, 'havana', 'it keeps sailing for the same port');
assert.strictEqual(chartCalls[0].x, 721, 'the new course starts at the spot where it bumped');
assert(s.target && s.target.x === 130, 'target is set again');

/* 3. arriving near the port sends the ship to a new port, and that port differs */
chartCalls = [];
s.x = 105; s.y = 100; // right by Havana dock
s.target = null;
s.route = [];
N.update(st, 0.1, wind);
assert(chartCalls.length === 1, 'arrived ship gets a new course');
assert.notStrictEqual(chartCalls[0].port, 'havana', 'arrived ship chooses a new port');
assert.strictEqual(s._nationTo, 'cartagena', 'spain ship picks a spain port other than the one it left and the one it reached');

/* 4. a faction with one port sends its ships elsewhere */
const e = W.Ship.create(1500, 120, 0);
e.nation = 'england'; e._nationFaction = 'england'; e._nationFrom = 'port_royal'; e._nationTo = 'port_royal';
chartCalls = [];
st.nations.list = [e];
st.nations.grace = 0;
st.nations.spawnT = 0;
N.update(st, 0.1, wind);
assert(chartCalls.length >= 1, 'arrived England ship gets a course');
assert(chartCalls.some(function (c) { return c.port !== 'port_royal'; }), 'England ship with one port sails for another port');


/* 5. a ship pinned on a shore corner sails for open water first, then heads for its port again */
const st2 = {
  ship: { x: 200, y: 2000, speed: 0 },
  ships: [],
  nations: { list: [], spawnT: 0, grace: 9999, nextId: 0 }
};
W.World = {
  islandAt: function (x, y, m) { return Math.hypot(x - 500, y - 400) < 100 + (m || 0) ? { id: 'isle' } : null; },
  nearestShore: function (x, y) { return { nx: 1, ny: 0, dist: 5 }; }
};
const pin = W.Ship.create(605, 400, 0);
pin.nation = 'spain'; pin._nationFaction = 'spain'; pin._nationFrom = 'havana'; pin._nationTo = 'cartagena';
pin.target = { x: 500, y: 400 }; pin.route = [];
st2.nations.list.push(pin);
chartCalls = [];
W.Ship.update = function (ship) { if (ship.target && ship.target.x < ship.x) { ship.target = null; return { hit: true, damage: 0, reachedTarget: false }; } return { hit: false, damage: 0, reachedTarget: false }; }; // a target behind the shore is bumped off each frame, like ship.js
for (let i = 0; i < 20; i++) N.update(st2, 0.1, wind); // 2 seconds pinned
assert(chartCalls.length >= 1 && chartCalls[0].port === 'cartagena', 'while pinned the ship still aims for its port');
assert(pin.target && pin.target.x > 650 && pin.target.x <= 900, 'pinned ship heads for open water away from the shore');
assert(pin.target.y === 400, 'the escape point lies along the outward shore normal');
assert(pin._escape === true, 'ship marks the open-water leg as an escape leg');
/* a bump right after starting the escape leg must not cancel it */
pin.target = null; // as if the shore bump cleared the escape target
N.update(st2, 0.1, wind);
assert(pin._escape === true && pin.target && pin.target.x > 650, 'a bump keeps the ship heading for the open-water point');
/* it reaches the open-water point: the port course is plotted again */
pin.x = pin.target.x; pin.y = pin.target.y; pin.target = null; pin.route = [];
chartCalls = [];
N.update(st2, 0.1, wind);
assert(chartCalls.length === 1 && chartCalls[0].port === 'cartagena', 'after the escape leg the ship heads for its port');
assert(pin._escape === false, 'escape leg is done');

/* 6. a ship stuck in a pocket for a long time is set down in open water off its port */
const pin2 = W.Ship.create(605, 400, 0);
pin2.nation = 'spain'; pin2._nationFaction = 'spain'; pin2._nationFrom = 'havana'; pin2._nationTo = 'cartagena';
pin2.target = { x: 500, y: 400 }; pin2.route = [];
st2.nations.list = [pin2];
chartCalls = [];
W.Ship.update = function (ship) { if (ship.target && ship.target.x < ship.x) { ship.target = null; return { hit: true, damage: 0, reachedTarget: false }; } return { hit: false, damage: 0, reachedTarget: false }; };
for (let i = 0; i < 90; i++) N.update(st2, 0.1, wind); // 9 seconds pinned
assert(Math.abs(pin2.x - 580) < 1 && Math.abs(pin2.y - 1200) < 1, 'long-pinned ship is set down off its port dock');
const lastC = chartCalls[chartCalls.length - 1];
assert(lastC && Math.abs(lastC.y - 1200) < 1 && Math.abs(lastC.x - 580) < 1, 'it is charted fresh from the open-water spot off the dock');
assert(pin2.target, 'it has a course to sail on');

/* 7. a ship that keeps falling back into a trap after escapes is set down off its port */
const pin3 = W.Ship.create(605, 400, 0);
pin3.nation = 'spain'; pin3._nationFaction = 'spain'; pin3._nationFrom = 'havana'; pin3._nationTo = 'cartagena';
pin3.target = { x: 500, y: 400 }; pin3.route = [];
st2.nations.list = [pin3];
chartCalls = [];
let reset = false;
for (let i = 0; i < 400 && !reset; i++) {
  N.update(st2, 0.1, wind);
  if (Math.abs(pin3.x - 580) < 1 && Math.abs(pin3.y - 1200) < 1) reset = true;
  // as if the escape leg moves the ship a little, then it gets bumped back
  if (!reset && pin3._escape) { pin3.x = 680; pin3.y = 404; pin3._navX = 680; pin3._navY = 404; pin3.target = null; }
}
assert(reset, 'ship that keeps getting pinned is set down off its dock after a few escapes');

console.log('nations-course tests passed');
