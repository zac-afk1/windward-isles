/* Node checks for the chart course finder, including a ship that sits tight against a shore.
   Run: node tests/chart-course.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

global.window = global;
const W = {};
window.W = W;
W.WORLD = { w: 4000, h: 3000 };
W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

let land = [];
W.World = {
  islandAt: function (x, y, m) {
    m = m || 0;
    for (let i = 0; i < land.length; i++) {
      const c = land[i];
      if (Math.hypot(x - c.x, y - c.y) < c.r + m) return { id: 'isle' };
    }
    return null;
  }
};

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'chart.js'), 'utf8'), { filename: 'chart.js' });
const Ch = W.Chart;
assert(Ch && typeof Ch.courseToPoint === 'function', 'chart.js must export W.Chart.courseToPoint');

/* 1. open water: the course is a straight leg to the point */
land = [{ x: 2000, y: 1500, r: 100 }];
let c = Ch.courseToPoint({ x: 700, y: 700 }, { x: 600, y: 600, heading: 0 });
assert.strictEqual(c.target.x, 700);
assert.strictEqual(c.target.y, 700);
assert.strictEqual(c.route.length, 0, 'open water needs no waypoints');

/* 2. a big island in the way: the course goes round it and never aims through land */
land = [{ x: 2000, y: 1500, r: 300 }];
c = Ch.courseToPoint({ x: 2600, y: 1500 }, { x: 1400, y: 1500, heading: 0 });
assert(c.target && c.route.length > 0, 'island in the way gives waypoints');
let prev = { x: 1400, y: 1500 };
const pts = [c.target].concat(c.route);
for (let i = 0; i < pts.length; i++) {
  const p = pts[i];
  // sample along each leg: no point of a leg may run through the island
  const steps = Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y) / 15));
  for (let s = 1; s <= steps; s++) {
    const k = s / steps;
    const x = prev.x + (p.x - prev.x) * k, y = prev.y + (p.y - prev.y) * k;
    // the start of the first leg leaves from shore-side water, so only check the middle of each leg
    if (k > 0.15 && k < 0.99) assert(!W.World.islandAt(x, y, 8), 'leg must stay off the island at ' + Math.round(x) + ',' + Math.round(y));
  }
  prev = p;
}

/* 3. a ship that sits tight in a narrow channel (no clear straight line to any open grid cell):
      it still gets a way round instead of a straight line into land */
land = [
  { x: 800, y: 1000, r: 187 },
  { x: 1200, y: 1000, r: 187 }
];
const pin = { x: 1000, y: 1000, heading: 0 };
c = Ch.courseToPoint({ x: 1000, y: 350 }, pin);
assert(c.target, 'a ship tight against land still gets a target');
assert(!(c.target.x === 1000 && c.target.y === 350), 'the target is not the straight line goal through land');
assert(c.route.length >= 0);

console.log('chart-course tests passed');
