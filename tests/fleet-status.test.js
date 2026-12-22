/* Node checks for the Fleet screen ship status text.
   Run: node tests/fleet-status.test.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

global.window = global;
const W = {};
window.W = W;
W.Ports = { byId: { havana: { name: 'Havana' } } };
W.Ships = { typeOf: function (t) { return { id: t, name: 'Schooner' }; } };
W.Ship = { cargoUsed: function () { return 0; } };
W.Combat = { strength: function () { return 12; } };
W.Captains = { level: function () { return 1; } };

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'fleet.js'), 'utf8'), { filename: 'fleet.js' });
const F = W.Fleet;
assert(F, 'fleet.js must export W.Fleet');

function makeState() {
  return {
    activeShip: 0,
    docked: 'havana',
    ships: [
      { name: 'You', type: 'sloop', cap: 80, cargo: {} },
      { name: 'Shark', type: 'schooner', cap: 100, cargo: {}, stance: 'follow' },
      { name: 'Wasp', type: 'schooner', cap: 100, cargo: {}, stance: 'escort', escortRouteId: 7 },
      { name: 'Tiger', type: 'schooner', cap: 100, cargo: {}, stance: 'patrol' },
      { name: 'Lynx', type: 'schooner', cap: 100, cargo: {}, stance: 'hunt' },
      { name: 'Hawk', type: 'schooner', cap: 100, cargo: {} },
      { name: 'Gull', type: 'schooner', cap: 100, cargo: {} },
      { name: 'Dart', type: 'schooner', cap: 100, cargo: {}, stance: 'escort', escortRouteId: 99 }
    ],
    routes: [
      { id: 7, name: 'Sugar run', shipIndex: 5, escorts: [6], stops: [] }
    ]
  };
}

const st = makeState();
assert.strictEqual(F.status(st, 0), 'Docked at Havana');
assert.strictEqual(F.status(st, 1), 'Sailing with you');
assert.strictEqual(F.status(st, 2), 'Escorting: Sugar run');
assert.strictEqual(F.status(st, 3), 'On patrol');
assert.strictEqual(F.status(st, 4), 'Hunting pirates');
assert.strictEqual(F.status(st, 5), 'On route: Sugar run');
assert.strictEqual(F.status(st, 6), 'Escorting: Sugar run');
assert.strictEqual(F.status(st, 7), 'Escorting');

st.docked = null;
assert.strictEqual(F.status(st, 0), 'Sailing');

const list = F.list(st);
assert.strictEqual(list[1].status, 'Sailing with you');
assert.strictEqual(list[2].status, 'Escorting: Sugar run');

const sum = F.summary(st);
assert.strictEqual(sum.ships, 8);
assert.strictEqual(sum.sailing, 2, 'active ship and the ship sailing with you count as sailing');
assert.strictEqual(sum.onRoutes, 1);

st.ships[1].stance = '';
assert.strictEqual(F.status(st, 1), 'Idle', 'a ship with no stance and no route is idle');

console.log('fleet-status tests passed');
