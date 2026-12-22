/* Windward · unlockable ships: types, unlocks, ownership, buy/switch/sell */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = {};

  const TYPES = [
    { id: 'sloop', name: 'Sloop', price: 0,
      baseCap: 80, baseMaxHull: 100, baseMaxCrew: 40, baseSpeed: 155, turnRate: 2.5, baseGuns: 0, accel: 2.0, minCrew: 4,
      desc: 'Your starting ship. Small, quick and easy to sail.',
      unlock: {} },
    { id: 'schooner', name: 'Schooner', price: 2500,
      baseCap: 100, baseMaxHull: 110, baseMaxCrew: 36, baseSpeed: 175, turnRate: 2.8, baseGuns: 1, accel: 2.2, minCrew: 6,
      desc: 'Light and fast, with a small gun and a tidy hold.',
      unlock: { ports: 2 } },
    { id: 'brig', name: 'Brig', price: 6000,
      baseCap: 130, baseMaxHull: 130, baseMaxCrew: 45, baseSpeed: 160, turnRate: 2.2, baseGuns: 2, accel: 1.8, minCrew: 10,
      desc: 'A balanced trader with more guns and a bigger hold.',
      unlock: { contracts: 2 } },
    { id: 'frigate', name: 'Frigate', price: 12000,
      baseCap: 160, baseMaxHull: 150, baseMaxCrew: 55, baseSpeed: 145, turnRate: 1.9, baseGuns: 3, accel: 1.5, minCrew: 14,
      desc: 'Heavy hull and a strong broadside; slower to turn.',
      unlock: { contracts: 4, rep: 6 } },
    { id: 'galleon', name: 'Flag Galleon', price: 24000,
      baseCap: 220, baseMaxHull: 200, baseMaxCrew: 70, baseSpeed: 120, turnRate: 1.5, baseGuns: 4, accel: 1.1, minCrew: 18,
      desc: 'Huge hold and many guns, but slow and heavy.',
      unlock: { contracts: 8, rep: 12 } }
  ];

  S.TYPES = TYPES;
  S.LIST = TYPES;
  S.byId = {};
  TYPES.forEach(function (t) { S.byId[t.id] = t; });

  S.typeOf = function (id) { return S.byId[id] || S.byId.sloop; };

  S.applyType = function (ship, typeId) {
    const t = S.typeOf(typeId);
    ship.type = t.id; ship.typeId = t.id;
    ship.baseCap = t.baseCap; ship.baseMaxHull = t.baseMaxHull; ship.baseMaxCrew = t.baseMaxCrew;
    ship.baseSpeed = t.baseSpeed; ship.maxSpeed = t.baseSpeed; ship.turnRate = t.turnRate; ship.baseGuns = t.baseGuns; ship.accel = t.accel;
    if (!isFinite(ship.maxCrew)) ship.maxCrew = t.baseMaxCrew;
    if (!isFinite(ship.maxHull)) ship.maxHull = t.baseMaxHull;
    if (!isFinite(ship.cap)) ship.cap = t.baseCap;
  };

  S.createShip = function (typeId, x, y, heading) {
    const t = S.typeOf(typeId);
    const ship = W.Ship.create(x, y, heading, t.id);
    ship.gold = 0;
    ship.crew = Math.min(t.baseMaxCrew, Math.max(t.minCrew, 8));
    ship.maxCrew = t.baseMaxCrew;
    ship.hull = t.baseMaxHull; ship.maxHull = t.baseMaxHull;
    ship.cap = t.baseCap;
    ship.cargo = {}; ship.cost = {};
    ship.up = { hold: 0, guns: 0, hull: 0, sails: 0 };
    ship.xp = 0; ship.captainLevel = 1;
    ship.stance = ''; ship.escortRouteId = 0; ship.fightLog = [];
    S.applyType(ship, t.id);
    ship.colors = S.defaultColors();
    S.applyColors(ship, ship.colors);
    ship.flag = S.defaultFlag();
    if (!ship.name) ship.name = t.name;
    return ship;
  };

  /* ---------- progress helpers ---------- */
  function portsVisited(st) {
    if (st.visitedPorts && st.visitedPorts.length) return st.visitedPorts.length;
    return Object.keys(st.known || {}).length || 0;
  }
  function contractsDone(st) { return st.contracts ? (st.contracts.done || 0) : 0; }
  function bountiesDone(st) { return (W.Bounties && W.Bounties.data) ? (W.Bounties.data().done || 0) : 0; }
  function bountyRep(st) { return (W.Bounties && W.Bounties.data) ? (W.Bounties.data().rep || 0) : 0; }

  S.progress = function (st) {
    return { ports: portsVisited(st), contracts: contractsDone(st), bounties: bountiesDone(st), rep: bountyRep(st) };
  };

  S.unlockHint = function (t, st) {
    const u = t.unlock || {};
    const parts = [];
    if (u.ports != null) parts.push('visit ' + u.ports + ' port' + (u.ports === 1 ? '' : 's'));
    if (u.contracts != null) parts.push('complete ' + u.contracts + ' contract' + (u.contracts === 1 ? '' : 's'));
    if (u.rep != null) parts.push('earn ' + u.rep + ' bounty reputation');
    if (u.bounties != null) parts.push('finish ' + u.bounties + ' bounty job' + (u.bounties === 1 ? '' : 's'));
    if (!parts.length) return 'Free from the start.';
    return 'Unlock: ' + parts.join(' or ') + '.';
  };

  S.isUnlocked = function (typeId, st) {
    const t = S.typeOf(typeId);
    const u = t.unlock || {};
    const conds = [];
    if (u.ports != null) conds.push(portsVisited(st) >= u.ports);
    if (u.contracts != null) conds.push(contractsDone(st) >= u.contracts);
    if (u.rep != null) conds.push(bountyRep(st) >= u.rep);
    if (u.bounties != null) conds.push(bountiesDone(st) >= u.bounties);
    if (!conds.length) return true;
    return conds.some(function (c) { return !!c; });
  };

  function darken(hex) {
    if (typeof hex !== 'string' || !/^#/.test(hex)) return hex;
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    const r = Math.max(0, Math.round(parseInt(h.slice(0, 2), 16) * 0.55));
    const g = Math.max(0, Math.round(parseInt(h.slice(2, 4), 16) * 0.55));
    const b = Math.max(0, Math.round(parseInt(h.slice(4, 6), 16) * 0.55));
    return '#' + [r, g, b].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  S.defaultColors = function () { return { sail: '#f7ead0', hull: '#5d3a1d', trim: '#b88549', pennant: '#b3242b' }; };
  S.applyColors = function (ship, colors) {
    if (!ship) return;
    const c = colors || S.defaultColors();
    ship.colors = { sail: c.sail, hull: c.hull, trim: c.trim, pennant: c.pennant };
    ship.palette = {
      hull: ship.colors.hull, hullEdge: darken(ship.colors.hull),
      deck: ship.colors.trim, deckStroke: 'rgba(60,35,15,0.55)', deckLine: 'rgba(70,40,18,0.25)',
      rail: 'rgba(255,220,150,0.3)',
      sail1: ship.colors.sail, sail2: ship.colors.sail, sailEdge: darken(ship.colors.sail),
      mast: '#3a2410', pole: '#2a1a0c',
      pennant: ship.colors.pennant, pennantEdge: '#ffd873'
    };
  };

  S.defaultFlag = function () {
    if (W.Company && typeof W.Company.defaultFlag === 'function') return W.Company.defaultFlag();
    return { layout: 'plain', field: '#1f3b73', stripe: '#d4a017', symbol: 'anchor', symbolColor: '#f4efe2' };
  };

  /* ---------- ownership state helpers ---------- */
  S.ensureState = function (st) {
    if (!st) return;
    if (!Array.isArray(st.ships) || !st.ships.length) {
      if (!st.ship) st.ship = W.Ship.create(0, 0, 0, 'sloop');
      S.applyType(st.ship, st.ship.type || 'sloop');
      st.ships = [st.ship];
      st.activeShip = 0;
    }
    if (!isFinite(st.activeShip)) st.activeShip = 0;
    st.activeShip = W.clamp(Math.floor(st.activeShip), 0, st.ships.length - 1);
    st.ship = st.ships[st.activeShip];
    st.ships.forEach(function (ship, idx) {
      if (!ship) return;
      if (typeof ship.name !== 'string' || !ship.name.trim()) {
        const t = S.typeOf(ship.type || ship.typeId || 'sloop');
        ship.name = t.name + ' ' + (idx + 1);
      } else {
        ship.name = ship.name.trim().slice(0, 40);
      }
      if (!isFinite(ship.xp)) ship.xp = 0;
      if (!isFinite(ship.captainLevel)) ship.captainLevel = (W.Captains && W.Captains.levelFromXp) ? W.Captains.levelFromXp(ship.xp) : 1;
      if (typeof ship.stance !== 'string') ship.stance = '';
      if (!isFinite(ship.escortRouteId)) ship.escortRouteId = 0;
      if (!Array.isArray(ship.fightLog)) ship.fightLog = [];
      if (!ship.colors) ship.colors = S.defaultColors();
      S.applyColors(ship, ship.colors);
      if (!ship.flag) ship.flag = S.defaultFlag();
    });
    if (!st.visitedPorts) st.visitedPorts = [];
    if (!st.unlockedShips || typeof st.unlockedShips !== 'object') st.unlockedShips = {};
  };

  S.activeIndex = function (st) { S.ensureState(st); return st.activeShip; };
  S.ownedIndex = function (st, typeId) {
    S.ensureState(st);
    for (let i = 0; i < st.ships.length; i++) if (st.ships[i].type === typeId) return i;
    return -1;
  };
  S.isOwned = function (st, typeId) { return S.ownedIndex(st, typeId) >= 0; };

  S.sync = function (st) {
    if (!st) return;
    S.ensureState(st);
    TYPES.forEach(function (t) {
      if (S.isUnlocked(t.id, st)) st.unlockedShips[t.id] = true;
    });
  };

  /* ---------- actions ---------- */
  S.buy = function (st, typeId) {
    S.ensureState(st);
    const t = S.typeOf(typeId);
    if (typeId === 'sloop') return { ok: false, msg: 'You already start with a Sloop.' };
    if (!S.isUnlocked(typeId, st)) return { ok: false, msg: S.unlockHint(t, st) };
    if (S.isOwned(st, typeId)) return { ok: false, msg: 'You already own a ' + t.name + '.' };
    const active = st.ship;
    if (active.gold < t.price) return { ok: false, msg: 'Not enough gold. ' + t.name + ' costs ' + W.fmt(t.price) + ' gold.' };

    const port = st.docked ? W.Ports.byId[st.docked] : null;
    let x = active.x, y = active.y, heading = active.heading;
    if (port) {
      const a = port.dockAngle;
      x = port.dock.x + Math.cos(a) * 40;
      y = port.dock.y + Math.sin(a) * 40;
      heading = a;
    }
    const newShip = S.createShip(t.id, x, y, heading);
    active.gold -= t.price;
    st.ships.push(newShip);
    newShip.name = t.name + ' ' + st.ships.length;
    S.sync(st);
    return { ok: true, ship: newShip, msg: 'Bought a ' + t.name + ' for ' + W.fmt(t.price) + ' gold.' };
  };

  S.switchTo = function (st, typeId) {
    S.ensureState(st);
    const idx = S.ownedIndex(st, typeId);
    if (idx < 0) return { ok: false, msg: 'You do not own a ' + S.typeOf(typeId).name + '.' };
    if (idx === st.activeShip) return { ok: true, msg: 'Already sailing the ' + st.ship.type + '.' };
    if (!st.docked) return { ok: false, msg: 'You can only change ships while docked.' };

    const port = W.Ports.byId[st.docked];
    const old = st.ships[st.activeShip];
    // move the captain's purse with them
    const purse = old.gold;
    old.gold = 0;
    const ship = st.ships[idx];
    ship.gold = purse;
    // park at the dock
    if (port) {
      const a = port.dockAngle;
      ship.x = port.dock.x + Math.cos(a) * 34;
      ship.y = port.dock.y + Math.sin(a) * 34;
      ship.heading = a;
      ship.speed = 0; ship.target = null; ship.route = []; ship.scrapCd = 0;
    }
    st.activeShip = idx;
    st.ship = ship;
    S.sync(st);
    return { ok: true, ship: ship, msg: 'You now sail the ' + S.typeOf(typeId).name + '.' };
  };

  S.sell = function (st, typeId) {
    S.ensureState(st);
    const idx = S.ownedIndex(st, typeId);
    if (idx < 0) return { ok: false, msg: 'You do not own a ' + S.typeOf(typeId).name + '.' };
    if (idx === st.activeShip) return { ok: false, msg: 'Switch to another ship before you sell this one.' };
    if (st.ships.length <= 1) return { ok: false, msg: 'You must keep at least one ship.' };
    const t = S.typeOf(typeId);
    const refund = Math.round(t.price * 0.5);
    if (W.Routes && typeof W.Routes.onShipSold === 'function') W.Routes.onShipSold(st, idx);
    st.ships.splice(idx, 1);
    if (idx < st.activeShip) st.activeShip -= 1;
    st.ship = st.ships[st.activeShip];
    st.ship.gold += refund;
    S.sync(st);
    return { ok: true, msg: 'Sold the ' + t.name + ' for ' + W.fmt(refund) + ' gold.' };
  };

  S.switchToIndex = function (st, idx) {
    S.ensureState(st);
    idx = Math.floor(+idx);
    if (idx < 0 || idx >= st.ships.length) return { ok: false, msg: 'Unknown ship.' };
    if (idx === st.activeShip) return { ok: true, msg: 'Already sailing the ' + st.ship.name + '.' };
    if (!st.docked) return { ok: false, msg: 'You can only change ships while docked.' };
    const port = W.Ports.byId[st.docked];
    const old = st.ships[st.activeShip];
    const purse = old.gold;
    old.gold = 0;
    const ship = st.ships[idx];
    ship.gold = purse;
    if (port) {
      const a = port.dockAngle;
      ship.x = port.dock.x + Math.cos(a) * 34;
      ship.y = port.dock.y + Math.sin(a) * 34;
      ship.heading = a;
      ship.speed = 0; ship.target = null; ship.route = []; ship.scrapCd = 0;
    }
    st.activeShip = idx;
    st.ship = ship;
    S.sync(st);
    return { ok: true, ship: ship, msg: 'You now sail the ' + (ship.name || ship.type) + '.' };
  };

  S.sellByIndex = function (st, idx) {
    S.ensureState(st);
    idx = Math.floor(+idx);
    if (idx < 0 || idx >= st.ships.length) return { ok: false, msg: 'Unknown ship.' };
    if (idx === st.activeShip) return { ok: false, msg: 'Switch to another ship before you sell this one.' };
    if (st.ships.length <= 1) return { ok: false, msg: 'You must keep at least one ship.' };
    const ship = st.ships[idx];
    const t = S.typeOf(ship.type || 'sloop');
    const refund = Math.round(t.price * 0.5);
    if (W.Routes && typeof W.Routes.onShipSold === 'function') W.Routes.onShipSold(st, idx);
    st.ships.splice(idx, 1);
    if (idx < st.activeShip) st.activeShip -= 1;
    st.ship = st.ships[st.activeShip];
    st.ship.gold += refund;
    S.sync(st);
    return { ok: true, msg: 'Sold the ' + (ship.name || t.name) + ' for ' + W.fmt(refund) + ' gold.' };
  };

  /* ---------- save / load ---------- */
  S.saveShip = function (ship) {
    return {
      type: ship.type || 'sloop',
      name: ship.name || '',
      x: ship.x, y: ship.y, heading: ship.heading, sail: ship.sail,
      gold: ship.gold, cargo: ship.cargo, cost: ship.cost || {}, cap: ship.cap,
      hull: ship.hull, maxHull: ship.maxHull, crew: ship.crew, maxCrew: ship.maxCrew,
      up: ship.up ? { hold: ship.up.hold || 0, guns: ship.up.guns || 0, hull: ship.up.hull || 0, sails: ship.up.sails || 0, cannons: ship.up.cannons || 0, armor: ship.up.armor || 0, copper: ship.up.copper || 0, quarters: ship.up.quarters || 0 } : null,
      xp: ship.xp || 0, captainLevel: ship.captainLevel || 1,
      stance: ship.stance || '', escortRouteId: ship.escortRouteId || 0,
      colors: ship.colors ? { sail: ship.colors.sail, hull: ship.colors.hull, trim: ship.colors.trim, pennant: ship.colors.pennant } : null,
      flag: ship.flag ? { layout: ship.flag.layout, field: ship.flag.field, stripe: ship.flag.stripe, symbol: ship.flag.symbol, symbolColor: ship.flag.symbolColor } : null,
      fightLog: Array.isArray(ship.fightLog) ? ship.fightLog.slice(0, 6) : [],
      cannonBonus: ship.cannonBonus || 0,
      baseCap: ship.baseCap, baseMaxHull: ship.baseMaxHull, baseMaxCrew: ship.baseMaxCrew,
      baseSpeed: ship.baseSpeed, maxSpeed: ship.maxSpeed, turnRate: ship.turnRate, baseGuns: ship.baseGuns
    };
  };

  S.fromSave = function (s) {
    const type = (s && S.byId[s.type]) ? s.type : 'sloop';
    const ship = W.Ship.create(isFinite(s.x) ? +s.x : 0, isFinite(s.y) ? +s.y : 0, isFinite(s.heading) ? +s.heading : 0, type);
    if (isFinite(s.sail)) ship.sail = s.sail >= 0.99 ? 1 : 0.5;
    ship.gold = Math.max(0, Math.floor(+s.gold || 0));
    W.Upgrades.loadShip(ship, s || {});
    ship.hull = W.clamp(Math.round(+s.hull || ship.maxHull), 1, ship.maxHull);
    ship.crew = W.clamp(Math.round(+s.crew || ship.maxCrew), 1, ship.maxCrew);
    ship.cargo = {};
    let used = 0;
    if (s && s.cargo) {
      for (const gid in s.cargo) {
        const n = Math.floor(+s.cargo[gid] || 0);
        if (W.Goods.byId[gid] && n > 0 && used < ship.cap) {
          const take = Math.min(n, ship.cap - used);
          ship.cargo[gid] = take; used += take;
        }
      }
    }
    ship.cost = {};
    if (s && s.cost && typeof s.cost === 'object') {
      for (const gid in s.cost) {
        const avg = +s.cost[gid];
        if (ship.cargo[gid] > 0 && isFinite(avg) && avg > 0) ship.cost[gid] = Math.round(avg * 100) / 100;
      }
    }
    ship.speed = 0; ship.target = null; ship.route = []; ship.scrapCd = 0;
    ship.cannonBonus = (s && isFinite(s.cannonBonus)) ? +s.cannonBonus : 0;
    ship.xp = (s && isFinite(s.xp)) ? +s.xp : 0;
    ship.captainLevel = (s && isFinite(s.captainLevel)) ? Math.max(1, Math.min(5, Math.floor(+s.captainLevel))) : ((W.Captains && W.Captains.levelFromXp) ? W.Captains.levelFromXp(ship.xp) : 1);
    ship.stance = (s && typeof s.stance === 'string') ? s.stance : '';
    ship.escortRouteId = (s && isFinite(s.escortRouteId)) ? +s.escortRouteId : 0;
    ship.fightLog = (s && Array.isArray(s.fightLog)) ? s.fightLog.slice(0, 6) : [];
    S.applyType(ship, type);
    if (s && s.colors) { ship.colors = { sail: s.colors.sail, hull: s.colors.hull, trim: s.colors.trim, pennant: s.colors.pennant }; }
    else { ship.colors = S.defaultColors(); }
    S.applyColors(ship, ship.colors);
    if (s && s.flag) { ship.flag = { layout: s.flag.layout, field: s.flag.field, stripe: s.flag.stripe, symbol: s.flag.symbol, symbolColor: s.flag.symbolColor }; }
    else { ship.flag = S.defaultFlag(); }
    if (s && typeof s.name === 'string' && s.name.trim()) ship.name = s.name.trim().slice(0, 40);
    else if (!ship.name) ship.name = S.typeOf(type).name;
    return ship;
  };

  W.Ships = S;
})();
