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
      st.nations = { list: [], spawnT: 8, grace: 12, nextId: 0, groupSeq: 0 };
    }
    const ns = st.nations;
    if (!Array.isArray(ns.list)) ns.list = [];
    if (!isFinite(ns.spawnT)) ns.spawnT = 6;
    if (!isFinite(ns.grace)) ns.grace = 10;
    if (!isFinite(ns.nextId)) ns.nextId = 0;
    if (!isFinite(ns.groupSeq)) ns.groupSeq = 0;
  };

  const CAP = 34;          /* most nation ships on the chart at once */
  const GROUP_MAX = 6;     /* most ships in one nation fleet */
  const CULL = 3400;       /* a nation ship this far from the player is removed */
  const POWER = { sloop: 10, brig: 15, frigate: 21 };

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

  /* True when the straight leg a->b stays off land by at least m, once past the first few pixels. */
  function clearLine(sx, sy, tx, ty, m) {
    const d = Math.hypot(tx - sx, ty - sy);
    const n = Math.max(1, Math.ceil(d / 12));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (k * d < 12) continue;
      if (W.World.islandAt(sx + (tx - sx) * k, sy + (ty - sy) * k, m)) return false;
    }
    return true;
  }

  /* A short open-water point to sail for when a ship is pinned on a shore corner.
     It heads away from the nearest shore first; the port course is plotted once it is clear. */
  function escapePoint(ship, toId) {
    const sh = (W.World && typeof W.World.nearestShore === 'function') ? W.World.nearestShore(ship.x, ship.y) : null;
    const tp = toId && W.Ports && W.Ports.byId ? W.Ports.byId[toId] : null;
    let base;
    if (sh) base = Math.atan2(sh.ny, sh.nx);
    else if (tp) base = Math.atan2(tp.dock.y - ship.y, tp.dock.x - ship.x);
    else base = 0;
    const offsets = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.0, -2.0, 2.4, -2.4, 2.8, -2.8, 3.14];
    const dists = [90, 130, 180, 240];
    for (let di = 0; di < dists.length; di++) {
      const dist = dists[di];
      for (let i = 0; i < offsets.length; i++) {
        const a = base + offsets[i];
        const tx = ship.x + Math.cos(a) * dist, ty = ship.y + Math.sin(a) * dist;
        if (tx < 60 || ty < 60 || tx > W.WORLD.w - 60 || ty > W.WORLD.h - 60) continue;
        if (W.World.islandAt(tx, ty, 24)) continue;
        if (!clearLine(ship.x, ship.y, tx, ty, 20)) continue;
        return { x: tx, y: ty };
      }
    }
    return null;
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
    ship._fpower = POWER[type] || 12;
    ship._nationFrom = fromId;
    ship._nationTo = toId;
    ship.flag = { layout: 'plain', field: FACTION_COLORS[faction.id] || '#1f3b73', stripe: '#f4efe2', symbol: 'none', symbolColor: '#fff' };
    if (W.Ships && typeof W.Ships.applyColors === 'function') {
      W.Ships.applyColors(ship, { sail: '#f7ead0', hull: FACTION_HULL[faction.id] || '#5d3a1d', trim: '#b88549', pennant: FACTION_COLORS[faction.id] || '#b3242b' });
    }
    // path from where the ship is now, around any land in the way
    setCourse(ship, toId);
    ship.speed = 0;
    ship.name = faction.name + ' ' + type;
    return ship;
  }

  /* Set a ship down in open water off its destination port's dock. Returns true on success. */
  function resetOffPort(s) {
    const ptp = s._nationTo && W.Ports && W.Ports.byId ? W.Ports.byId[s._nationTo] : null;
    if (!ptp || !ptp.dock) return false;
    const a = ptp.dockAngle || 0;
    for (let di = 0; di < 4; di++) {
      const d = 80 + di * 50;
      const ax = ptp.dock.x + Math.cos(a) * d, ay = ptp.dock.y + Math.sin(a) * d;
      if (ax < 60 || ay < 60 || ax > W.WORLD.w - 60 || ay > W.WORLD.h - 60) continue;
      if (W.World.islandAt(ax, ay, 24)) continue;
      s.x = ax; s.y = ay;
      s._navX = ax; s._navY = ay; s._navT = 0; s._pinT = 0;
      s._escape = false;
      s._escN = 0; s._lastEsc = -999;
      setCourse(s, s._nationTo);
      return true;
    }
    return false;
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
      if (s.dead) {
        s.sinkT = (s.sinkT || 0) - dt;
        if (s.sinkT <= 0) ns.list.splice(i, 1);
        continue;
      }
      if (player && Math.hypot(s.x - player.x, s.y - player.y) > CULL) { ns.list.splice(i, 1); continue; }
      if (s.state === 'battle') continue;   /* sea combat moves and fires her */
      /* A ship of a power our Letter of Marque makes a prize: hunt the player down */
      const foe = player && W.Factions && typeof W.Factions.isLetterFoe === 'function' && W.Factions.isLetterFoe(st, s._nationFaction);
      if (foe) {
        const dP = Math.hypot(player.x - s.x, player.y - s.y);
        const safe = W.Pirates && typeof W.Pirates.inPortWater === 'function' && W.Pirates.inPortWater(st);
        if (dP < 680 && !safe) { s._chasing = true; s.target = { x: player.x, y: player.y }; s.route = []; }
        else if (s._chasing) { s._chasing = false; s.target = null; }
      } else if (s._chasing) { s._chasing = false; s.target = null; }
      try { W.Ship.update(s, dt, { point: null, steer: 0 }, wind, W.World); } catch (e) {}

      /* Watch for a ship that pushes against a shore corner and cannot move. */
      if (!isFinite(s._navX) || !isFinite(s._navY)) { s._navX = s.x; s._navY = s.y; s._navT = 0; }
      if (Math.hypot(s.x - s._navX, s.y - s._navY) > 3) { s._navX = s.x; s._navY = s.y; s._navT = 0; s._pinT = 0; }
      else { s._navT = (s._navT || 0) + dt; s._pinT = (s._pinT || 0) + dt; }

      /* Still pinned after several escape tries: a pocket the chart cannot path out of.
         Set the ship down in open water off its port and let it sail on from there. */
      if ((s._pinT || 0) > 8) {
        if (!resetOffPort(s)) s._pinT = 0;
      }

      /* No course left: the ship reached its port or bumped a shore. Plot a new course from here.
         A ship that comes in sight of its port sets out for a fresh one. */
      if (!s.target) {
        if (s._escape) {
          /* Still on the way out: a bump off the shore must not cancel the open-water leg. */
          if (isFinite(s._escapeX) && Math.hypot(s.x - s._escapeX, s.y - s._escapeY) > 60) {
            s.target = { x: s._escapeX, y: s._escapeY };
            s.route = [];
          } else {
            /* reached the open-water escape point: now plot the course to the port */
            s._escape = false;
            if (s._nationTo) setCourse(s, s._nationTo);
          }
        } else {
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
      if (s.target && (s._navT || 0) > 1.5) {
        s._navT = 0; s._navX = s.x; s._navY = s.y;
        /* Repeat escapes close together mean it keeps falling back into the same trap. */
        s._t = (s._t || 0) + dt;
        if (isFinite(s._lastEsc) && s._t - s._lastEsc < 25) s._escN = (s._escN || 0) + 1;
        else s._escN = 1;
        s._lastEsc = s._t;
        if (s._escN >= 4) {
          if (!resetOffPort(s)) s._escN = 2;
        } else {
          /* Pinned on a shore corner: sail for open water first, then the port course resumes. */
          const esc = escapePoint(s, s._nationTo);
          if (esc) {
            s.target = { x: esc.x, y: esc.y };
            s.route = [];
            s._escape = true;
            s._escapeX = esc.x; s._escapeY = esc.y;
          }
        }
      }
    }

    if (ns.grace > 0) return;
    ns.spawnT -= dt;
    if (ns.spawnT > 0) return;
    if (ns.list.length >= CAP) { ns.spawnT = 3; return; }
    ns.spawnT = 3.5 + Math.random() * 3.5;

    const factions = ['spain', 'england', 'france', 'netherlands', 'denmark'];
    const fid = factions[Math.floor(Math.random() * factions.length)];
    const f = factionById(fid);
    if (!f || !Array.isArray(f.ports) || !f.ports.length) return;
    let from = f.ports[Math.floor(Math.random() * f.ports.length)];
    let to = pickDest(f, from);
    if (!to) return;

    /* a fleet of 1 to 6 ships leaving the same port, fanned out in a line */
    const room = Math.min(GROUP_MAX, CAP - ns.list.length);
    const groupSize = 1 + Math.floor(Math.random() * GROUP_MAX);
    ns.groupSeq = (ns.groupSeq || 0) + 1;
    const groupId = ns.groupSeq;
    const n = Math.min(groupSize, room);
    for (let c = 0; c < n; c++) {
      const s = makeShip(st, f, from, to);
      if (!s) continue;
      const a = s.heading || 0;
      const side = (c - (n - 1) / 2) * 74;
      const back = c * 26;
      s.x += Math.cos(a + Math.PI / 2) * side + Math.cos(a + Math.PI) * back;
      s.y += Math.sin(a + Math.PI / 2) * side + Math.sin(a + Math.PI) * back;
      s.id = ++ns.nextId;
      s.groupId = groupId;
      s.groupSize = n;
      s.slot = c;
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
