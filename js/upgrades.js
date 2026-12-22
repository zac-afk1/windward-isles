/* Windward · ship upgrades bought in port */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const U = {};

  const LIST = [
    {
      id: 'hold', name: 'Bigger hold', max: 2, costs: [450, 1100],
      desc: 'Adds 20 cargo space each level, so you can carry more goods per trip.'
    },
    {
      id: 'guns', name: 'More guns', max: 3, costs: [350, 800, 1400],
      desc: 'Adds 4 to your strength in a sea fight each level, and cuts the damage you take by 8%.'
    },
    {
      id: 'hull', name: 'Stronger hull', max: 2, costs: [400, 1000],
      desc: 'Adds 15 to your maximum hull each level. The new planks are patched at once.'
    },
    {
      id: 'sails', name: 'Better sails', max: 2, costs: [400, 950],
      desc: 'Makes your ship 6% faster each level, in any wind.'
    },
    {
      id: 'cannons', name: 'Better cannons', max: 2, costs: [600, 1600],
      desc: 'Adds 3 to your fight strength each level.'
    },
    {
      id: 'armor', name: 'Reinforced hull', max: 2, costs: [500, 1300],
      desc: 'Adds 10 to your maximum hull each level.'
    },
    {
      id: 'copper', name: 'Copper bottom', max: 2, costs: [450, 1250],
      desc: 'Makes your ship 4% faster each level.'
    },
    {
      id: 'quarters', name: 'Extra crew quarters', max: 2, costs: [400, 1100],
      desc: 'Adds 5 to your maximum crew each level.'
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
  U.guns = function (ship) { return U.levelOf(ship, 'guns') + ((ship && ship.baseGuns) || 0); };

  U.baseCap = function (ship) { return (ship && isFinite(ship.baseCap)) ? ship.baseCap : W.CARGO_CAP; };
  U.baseMaxHull = function (ship) { return (ship && isFinite(ship.baseMaxHull)) ? ship.baseMaxHull : 100; };
  U.capFor = function (ship, holdLevel) {
    if (typeof ship === 'number') { holdLevel = ship; ship = null; }
    return U.baseCap(ship) + 20 * (holdLevel || 0);
  };
  U.maxHullFor = function (ship, hullLevel) {
    if (typeof ship === 'number') { hullLevel = ship; ship = null; }
    const armor = (ship && ship.up) ? (ship.up.armor || 0) : 0;
    return U.baseMaxHull(ship) + 15 * (hullLevel || 0) + 10 * armor;
  };
  U.maxCrewFor = function (ship, quartersLevel) {
    if (typeof ship === 'number') { quartersLevel = ship; ship = null; }
    const base = (ship && isFinite(ship.baseMaxCrew)) ? ship.baseMaxCrew : 20;
    return base + 5 * (quartersLevel || 0);
  };
  U.copperFactor = function (ship) { return 1 + 0.04 * U.levelOf(ship, 'copper'); };

  /* Read upgrade levels from a save and set cargo space and maximum hull */
  U.loadShip = function (ship, s) {
    ship.up = { hold: 0, guns: 0, hull: 0, sails: 0, cannons: 0, armor: 0, copper: 0, quarters: 0 };
    if (s && s.up && typeof s.up === 'object') {
      LIST.forEach(function (def) {
        ship.up[def.id] = W.clamp(Math.floor(+s.up[def.id] || 0), 0, def.max);
      });
    }
    if (s && isFinite(s.baseCap)) ship.baseCap = +s.baseCap;
    if (s && isFinite(s.baseMaxHull)) ship.baseMaxHull = +s.baseMaxHull;
    if (s && isFinite(s.baseMaxCrew)) ship.baseMaxCrew = +s.baseMaxCrew;
    if (s && isFinite(s.baseSpeed)) { ship.baseSpeed = +s.baseSpeed; ship.maxSpeed = ship.maxSpeed || ship.baseSpeed; }
    if (s && isFinite(s.turnRate)) ship.turnRate = +s.turnRate;
    if (s && isFinite(s.baseGuns)) ship.baseGuns = +s.baseGuns;
    ship.cap = U.capFor(ship, ship.up.hold);
    ship.maxHull = U.maxHullFor(ship, ship.up.hull);
    ship.maxCrew = U.maxCrewFor(ship, ship.up.quarters);
    if (s && isFinite(s.maxCrew)) ship.maxCrew = +s.maxCrew;
    if (s && isFinite(s.maxSpeed)) ship.maxSpeed = +s.maxSpeed;
  };
  U.sailFactor = function (ship) { return 1 + 0.06 * U.levelOf(ship, 'sails'); };
  U.fightStrength = function (ship) { return 4 * U.levelOf(ship, 'guns'); };
  U.damageFactor = function (ship) { return Math.max(0.55, 1 - 0.08 * U.levelOf(ship, 'guns')); };

  /* Buy one level of an upgrade. Returns { ok, msg }. payer defaults to ship. */
  U.buy = function (ship, id, payer) {
    if (!payer) payer = ship;
    const def = U.byId[id];
    if (!def) return { ok: false, msg: 'Unknown upgrade.' };
    const lvl = U.levelOf(ship, id);
    if (lvl >= def.max) return { ok: false, msg: def.name + ' is already at its best.' };
    const cost = def.costs[lvl];
    if ((payer.gold || 0) < cost) return { ok: false, msg: 'Not enough gold. ' + def.name + ' costs ' + W.fmt(cost) + ' gold.' };
    if (!ship.up) ship.up = { hold: 0, guns: 0, hull: 0, sails: 0, cannons: 0, armor: 0, copper: 0, quarters: 0 };
    U.LIST.forEach(function (d) { if (!isFinite(ship.up[d.id])) ship.up[d.id] = 0; });
    payer.gold -= cost;
    ship.up[id] = lvl + 1;
    const n = lvl + 1;
    let msg;
    if (id === 'hold') {
      ship.cap = U.capFor(ship, n);
      msg = 'Bought ' + def.name + ' (level ' + n + '). Cargo space is now ' + ship.cap + '.';
    } else if (id === 'hull') {
      ship.maxHull = U.maxHullFor(ship, n);
      ship.hull = Math.min(ship.maxHull, ship.hull + 15);
      msg = 'Bought ' + def.name + ' (level ' + n + '). Maximum hull is now ' + ship.maxHull + '.';
    } else if (id === 'guns') {
      msg = 'Bought ' + def.name + ' (level ' + n + '). Your guns now add ' + (4 * n) + ' in a fight.';
    } else if (id === 'cannons') {
      msg = 'Bought ' + def.name + ' (level ' + n + '). Your fight strength rises by ' + (3 * n) + '.';
    } else if (id === 'armor') {
      ship.maxHull = U.maxHullFor(ship, ship.up.hull);
      ship.hull = Math.min(ship.maxHull, ship.hull + 10);
      msg = 'Bought ' + def.name + ' (level ' + n + '). Maximum hull is now ' + ship.maxHull + '.';
    } else if (id === 'quarters') {
      ship.maxCrew = U.maxCrewFor(ship, n);
      msg = 'Bought ' + def.name + ' (level ' + n + '). Maximum crew is now ' + ship.maxCrew + '.';
    } else if (id === 'copper') {
      msg = 'Bought ' + def.name + ' (level ' + n + '). Your ship is now ' + (4 * n) + '% faster.';
    } else {
      msg = 'Bought ' + def.name + ' (level ' + n + '). Your ship is now ' + (6 * n) + '% faster.';
    }
    return { ok: true, level: n, cost: cost, msg: msg };
  };

  U.buyFor = U.buy;
  W.Upgrades = U;
})();
