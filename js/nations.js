/* Windward . other nations sailing the seas */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const N = {};

  const FACTION_COLORS = {
    spain: '#b5222a', england: '#c0282d', france: '#1f4fa0',
    netherlands: '#e8722a', denmark: '#c60c30'
  };
  const FACTION_HULL = {
    spain: '#6b2a22', england: '#2f3a4a', france: '#2a3a6a',
    netherlands: '#7a4a22', denmark: '#7a2028'
  };
  const TYPES = ['sloop', 'brig', 'frigate'];

  function factionById(id) {
    return (W.Factions && typeof W.Factions.byId === 'function') ? W.Factions.byId(id) : null;
  }

  N.ensureState = function (st) {
    if (!st) return;
    if (!st.nations || typeof st.nations !== 'object') {
      st.nations = { list: [], spawnT: 8, grace: 12, nextId: 0 };
    }
    const ns = st.nations;
    if (!Array.isArray(ns.list)) ns.list = [];
    if (!isFinite(ns.spawnT)) ns.spawnT = 6;
    if (!isFinite(ns.grace)) ns.grace = 10;
    if (!isFinite(ns.nextId)) ns.nextId = 0;
  };

  function pickType() { return TYPES[Math.floor(Math.random() * TYPES.length)]; }

  /* Pick a port to sail for. Same-faction ports first; a faction with only one port
     sends its ships to another island instead. */
  function pickDest(f, fromId, avoidId) {
    const ports = (f && Array.isArray(f.ports)) ? f.ports : [];
    let opts = ports.filter(function (id) { return id !== fromId; });
    if (opts.length > 1 && avoidId) opts = opts.filter(function (id) { return id !== avoidId; });
    if (!opts.length && Array.isArray(W.PORTS)) {
      opts = W.PORTS.map(function (p) { return p && p.id ? p.id : p; }).filter(function (id) { return id && id !== fromId && id !== 'tortuga'; });
      if (opts.length > 1 && avoidId) opts = opts.filter(function (id) { return id !== avoidId; });
    }
    if (!opts.length) return null;
    return opts[Math.floor(Math.random() * opts.length)];
  }

  /* Plot an open-water course from where the ship is now to a port.
     The course goes around islands, so a ship that bumps a shore gets a fresh way round. */
  function setCourse(ship, toId) {
    const tp = W.Ports && W.Ports.byId ? W.Ports.byId[toId] : null;
    if (!ship || !tp) return false;
    let c = null;
    if (W.Chart && typeof W.Chart.courseTo === 'function') {
      try { c = W.Chart.courseTo(tp, ship); } catch (e) { c = null; }
    }
    if (c && c.target && isFinite(c.target.x) && isFinite(c.target.y)) {
      ship.target = { x: +c.target.x, y: +c.target.y };
      ship.route = Array.isArray(c.route) ? c.route.map(function (p) { return { x: p.x, y: p.y }; }) : [];
    } else {
      ship.target = { x: tp.dock.x, y: tp.dock.y };
      ship.route = [];
    }
    ship._nationTo = toId;
    return true;
  }

  function makeShip(st, faction, fromId, toId) {
    const fp = W.Ports.byId[fromId];
    const tp = W.Ports.byId[toId];
    if (!fp || !tp) return null;
    const a = fp.dockAngle || 0;
    const x = fp.dock.x + Math.cos(a) * 70;
    const y = fp.dock.y + Math.sin(a) * 70;
    const type = pickType();
    let ship = null;
    if (W.Ships && typeof W.Ships.createShip === 'function') ship = W.Ships.createShip(type, x, y, a);
    else ship = W.Ship.create(x, y, a, type);
    ship.nation = faction.id;
    ship._nationFaction = faction.id;
    ship._nationFrom = fromId;
    ship._nationTo = toId;
    ship.flag = { layout: 'plain', field: FACTION_COLORS[faction.id] || '#1f3b73', stripe: '#f4efe2', symbol: 'none', symbolColor: '#fff' };
    if (W.Ships && typeof W.Ships.applyColors === 'function') {
      W.Ships.applyColors(ship, { sail: '#f7ead0', hull: FACTION_HULL[faction.id] || '#5d3a1d', trim: '#b88549', pennant: FACTION_COLORS[faction.id] || '#b3242b' });
    }
    // path from where the ship is now, around any land in the way
    setCourse(ship, toId);
    ship.speed = 0;
    ship.name = faction.name + ' ship';
    return ship;
  }

  N.update = function (st, dt, wind) {
    if (!st) return;
    N.ensureState(st);
    const ns = st.nations;
    const player = st.ship;
    if (ns.grace > 0) ns.grace = Math.max(0, ns.grace - dt);

    // move + cull
    for (let i = ns.list.length - 1; i >= 0; i--) {
      const s = ns.list[i];
      if (!s) { ns.list.splice(i, 1); continue; }
      if (player && Math.hypot(s.x - player.x, s.y - player.y) > 2800) { ns.list.splice(i, 1); continue; }
      try { W.Ship.update(s, dt, { point: null, steer: 0 }, wind, W.World); } catch (e) {}
      /* No course left: the ship reached its port or bumped a shore. Plot a new course from here.
         A ship that comes in sight of its port sets out for a fresh one. */
      if (!s.target) {
        const f = factionById(s._nationFaction);
        let toId = s._nationTo;
        const tp = toId && W.Ports && W.Ports.byId ? W.Ports.byId[toId] : null;
        const arrived = !tp || Math.hypot(s.x - tp.dock.x, s.y - tp.dock.y) < 120;
        if (arrived) {
          const next = pickDest(f, toId, s._nationFrom);
          if (next) {
            if (toId) s._nationFrom = toId;
            toId = next;
          }
        }
        if (toId) setCourse(s, toId);
      }
    }

    if (ns.grace > 0) return;
    ns.spawnT -= dt;
    if (ns.spawnT > 0) return;
    if (ns.list.length >= 18) { ns.spawnT = 4; return; }
    ns.spawnT = 7 + Math.random() * 6;

    const factions = ['spain', 'england', 'france', 'netherlands', 'denmark'];
    const fid = factions[Math.floor(Math.random() * factions.length)];
    const f = factionById(fid);
    if (!f || !Array.isArray(f.ports) || !f.ports.length) return;
    let from = f.ports[Math.floor(Math.random() * f.ports.length)];
    let to = pickDest(f, from);
    if (!to) return;

    const groupSize = 1 + Math.floor(Math.random() * 3); // 1-3
    for (let c = 0; c < groupSize && ns.list.length < 18; c++) {
      const s = makeShip(st, f, from, to);
      if (!s) continue;
      s.x += (Math.random() - 0.5) * 50;
      s.y += (Math.random() - 0.5) * 50;
      s.id = ++ns.nextId;
      ns.list.push(s);
    }
  };

  N.list = function (st) {
    if (!st || !st.nations) return [];
    return st.nations.list || [];
  };

  /* sail the nation ships from the game loop without changing main.js */
  if (W.Pirates && typeof W.Pirates.update === 'function' && !W.Pirates._nationsHook) {
    const origUpdate = W.Pirates.update;
    W.Pirates.update = function (st, dt, wind) {
      try { N.update(st, dt, wind); } catch (e) {}
      return origUpdate.apply(this, arguments);
    };
    W.Pirates._nationsHook = true;
  }

  W.Nations = N;
})();
