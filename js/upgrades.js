/* Windward · ship upgrades bought in port */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const U = {};

  const LIST = [
    {
      id: 'hold', name: 'Bigger hold', max: 2, costs: [450, 800],
      desc: 'Adds 20 cargo space each level, so you can carry more goods per trip.'
    },
    {
      id: 'guns', name: 'More guns', max: 3, costs: [350, 550, 800],
      desc: 'Adds 4 to your strength in a sea fight each level, and cuts the damage you take by 8%.'
    },
    {
      id: 'hull', name: 'Stronger hull', max: 2, costs: [400, 700],
      desc: 'Adds 15 to your maximum hull each level. The new planks are patched at once.'
    },
    {
      id: 'sails', name: 'Better sails', max: 2, costs: [400, 650],
      desc: 'Makes your ship 6% faster each level, in any wind.'
    }
  ];
  U.LIST = LIST;
  U.byId = {};
  LIST.forEach(function (d) { U.byId[d.id] = d; });

  U.levelOf = function (ship, id) {
    const def = U.byId[id];
    if (!def) return 0;
    return Math.max(0, Math.min(def.max, (ship && ship.up && ship.up[id]) || 0));
  };
  U.cost = function (ship, id) {
    const def = U.byId[id];
    if (!def) return null;
    const lvl = U.levelOf(ship, id);
    return lvl >= def.max ? null : def.costs[lvl];
  };
  U.guns = function (ship) { return U.levelOf(ship, 'guns'); };

  U.capFor = function (holdLevel) { return W.CARGO_CAP + 20 * holdLevel; };
  U.maxHullFor = function (hullLevel) { return 100 + 15 * hullLevel; };

  /* Read upgrade levels from a save and set cargo space and maximum hull */
  U.loadShip = function (ship, s) {
    ship.up = { hold: 0, guns: 0, hull: 0, sails: 0 };
    if (s && s.up && typeof s.up === 'object') {
      LIST.forEach(function (def) {
        ship.up[def.id] = W.clamp(Math.floor(+s.up[def.id] || 0), 0, def.max);
      });
    }
    ship.cap = U.capFor(ship.up.hold);
    ship.maxHull = U.maxHullFor(ship.up.hull);
  };
  U.sailFactor = function (ship) { return 1 + 0.06 * U.levelOf(ship, 'sails'); };
  U.fightStrength = function (ship) { return 4 * U.levelOf(ship, 'guns'); };
  U.damageFactor = function (ship) { return Math.max(0.55, 1 - 0.08 * U.levelOf(ship, 'guns')); };

  /* Buy one level of an upgrade. Returns { ok, msg }. */
  U.buy = function (ship, id) {
    const def = U.byId[id];
    if (!def) return { ok: false, msg: 'Unknown upgrade.' };
    const lvl = U.levelOf(ship, id);
    if (lvl >= def.max) return { ok: false, msg: def.name + ' is already at its best.' };
    const cost = def.costs[lvl];
    if (ship.gold < cost) return { ok: false, msg: 'Not enough gold. ' + def.name + ' costs ' + W.fmt(cost) + ' gold.' };
    if (!ship.up) ship.up = { hold: 0, guns: 0, hull: 0, sails: 0 };
    ship.gold -= cost;
    ship.up[id] = lvl + 1;
    const n = lvl + 1;
    let msg;
    if (id === 'hold') {
      ship.cap = U.capFor(n);
      msg = 'Bought ' + def.name + ' (level ' + n + '). Cargo space is now ' + ship.cap + '.';
    } else if (id === 'hull') {
      ship.maxHull = U.maxHullFor(n);
      ship.hull = Math.min(ship.maxHull, ship.hull + 15);
      msg = 'Bought ' + def.name + ' (level ' + n + '). Maximum hull is now ' + ship.maxHull + '.';
    } else if (id === 'guns') {
      msg = 'Bought ' + def.name + ' (level ' + n + '). Your guns now add ' + (4 * n) + ' in a fight.';
    } else {
      msg = 'Bought ' + def.name + ' (level ' + n + '). Your ship is now ' + (6 * n) + '% faster.';
    }
    return { ok: true, level: n, cost: cost, msg: msg };
  };

  W.Upgrades = U;
})();
