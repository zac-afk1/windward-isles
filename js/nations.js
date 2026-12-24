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

  /* ---------- living trade: ships carry goods between the towns ---------- */
  const CARGO_MAX = { sloop: 4, brig: 6, frigate: 9 };   /* most units one ship carries on a leg */
  const ISLE_TRADE_CHANCE = 0.22;  /* how often a port picks the player's own settlement */
  const ISLE_ORIGIN_CHANCE = 0.16; /* how often a new fleet leaves the player's settlement */
  const ADJ = { spain: 'Spanish', england: 'English', france: 'French', netherlands: 'Dutch', denmark: 'Danish' };

  function homeIsleId(st) {
    const h = st && st.factions && st.factions.homeIsle;
    if (!h || !h.owned || !h.portId) return null;
    if (!W.Ports || !W.Ports.byId || !W.Ports.byId[h.portId]) return null;
    return h.portId;
  }

  /* Pick a port to sail for. Same-faction ports first; a faction with only one port
     sends its ships to another island instead. Now and then a ship calls at the
     player's own settlement to trade there. */
  function pickDest(st, f, fromId, avoidId) {
    const ports = (f && Array.isArray(f.ports)) ? f.ports : [];
    let opts = ports.filter(function (id) { return id !== fromId; });
    if (opts.length > 1 && avoidId) opts = opts.filter(function (id) { return id !== avoidId; });
    if (!opts.length && Array.isArray(W.PORTS)) {
      opts = W.PORTS.map(function (p) { return p && p.id ? p.id : p; }).filter(function (id) { return id && id !== fromId && id !== 'tortuga'; });
      if (opts.length > 1 && avoidId) opts = opts.filter(function (id) { return id !== avoidId; });
    }
    const isle = homeIsleId(st);
    if (isle && isle !== fromId && isle !== avoidId && opts.indexOf(isle) < 0 && Math.random() < ISLE_TRADE_CHANCE) {
      opts.push(isle);
    }
    if (!opts.length) return null;
    return opts[Math.floor(Math.random() * opts.length)];
  }

  /* A port of any flag, for a fleet setting out from the player's settlement */
  function pickAnyDest(st, fromId) {
    const isle = homeIsleId(st);
    const opts = (W.PORTS || []).map(function (p) { return p && p.id ? p.id : p; }).filter(function (id) {
      if (!id || id === fromId || id === 'tortuga' || id === isle) return false;
      const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null;
      return !p || p.nation !== 'pirates';
    });
    if (!opts.length) return null;
    return opts[Math.floor(Math.random() * opts.length)];
  }

  /* Choose the goods a ship should load here for the town it is bound for:
     the best paying cargo that the home town can spare and the far town wants. */
  function pickTrade(st, fromId, toId, maxQty, excludeGood) {
    if (!st || !st.markets || !W.GOODS || !W.Econ) return null;
    const fm = st.markets[fromId], tm = st.markets[toId];
    if (!fm || !tm) return null;
    const E = W.Econ;
    const spread = isFinite(E.SELL_SPREAD) ? E.SELL_SPREAD : 0.10;
    let best = null;
    for (let i = 0; i < W.GOODS.length; i++) {
      const g = W.GOODS[i];
      if (excludeGood && g.id === excludeGood) continue;
      const fp = fm[g.id], tp = tm[g.id];
      if (!fp || !tp || !isFinite(fp.stock) || !isFinite(tp.stock)) continue;
      /* a town that needs the goods for itself does not sell them on */
      if (fp.role === 'demand' && fp.stock < fp.target * 0.95) continue;
      const buy = E.priceOf(fp, g);
      const sell = Math.round(E.priceOf(tp, g) * (1 - spread));
      const gain = sell - buy;
      if (gain <= 0) continue;
      let score = gain;
      if (tp.role === 'demand') score *= 1.35;
      else if (tp.role === 'produce') score *= 0.35;
      else score *= 0.8;
      if (fp.role === 'produce') score *= 1.2;
      /* the home town keeps enough for its own people; the far town takes only
         what it is short of, so trader cargo fills gaps instead of flooding it */
      const reserve = Math.max(8, fp.target * 0.6);
      const ceiling = tp.target * (tp.role === 'demand' ? 1.12 : tp.role === 'neutral' ? 1.06 : 0.98);
      const canTake = Math.floor((fp.stock - reserve) * 0.5);
      const room = Math.floor(ceiling - tp.stock);
      if (canTake < 1 || room < 1) continue;
      if (!best || score > best.score) best = { good: g.id, score: score, qty: Math.min(maxQty, canTake, room) };
    }
    if (!best || best.qty < 1) return null;
    return { good: best.good, qty: best.qty };
  }

  /* Load cargo at the port of departure. Taking stock out lifts its price a little. */
  function loadCargo(st, ship, fromId, toId, excludeGood) {
    ship._cargo = null;
    if (!st || !ship || !fromId || !toId || fromId === toId) return null;
    const maxQty = CARGO_MAX[ship.type || 'sloop'] || 4;
    const t = pickTrade(st, fromId, toId, maxQty, excludeGood);
    if (!t) return null;
    const fp = st.markets[fromId][t.good];
    fp.stock = Math.max(1, fp.stock - t.qty);
    ship._cargo = t;
    return t;
  }

  /* Sell cargo at the port of arrival. The extra stock eases its price a little. */
  function unloadCargo(st, ship, atId) {
    const c = ship._cargo;
    ship._cargo = null;
    if (!c || !st || !st.markets || !st.markets[atId]) return null;
    const tp = st.markets[atId][c.good];
    if (!tp) return null;
    tp.stock = Math.min(tp.target * 3.0, tp.stock + c.qty);
    return c;
  }

  function goodsName(id) {
    return (W.Goods && W.Goods.byId && W.Goods.byId[id]) ? W.Goods.byId[id].name : id;
  }

  /* A trader called at the player's own settlement: tell the player what changed hands. */
  function announceIsleTrade(st, ship, portId, sold, took) {
    const port = W.Ports && W.Ports.byId ? W.Ports.byId[portId] : null;
    if (!st || !port) return;
    const adj = ADJ[ship._nationFaction] || 'Foreign';
    let text = (adj === 'English' ? 'An ' : 'A ') + adj + ' ' + (ship.type || 'sloop') + ' docked at ' + port.name + '.';
    if (sold) text += ' It sold ' + sold.qty + ' ' + String(goodsName(sold.good)).toLowerCase() + '.';
    if (took) text += ' It loaded ' + took.qty + ' ' + String(goodsName(took.good)).toLowerCase() + '.';
    if (!Array.isArray(st.news)) st.news = [];
    st.news.unshift({ text: text });
    if (st.news.length > 6) st.news.length = 6;
    const ps = st.ship;
    const near = ps && Math.hypot(ps.x - port.dock.x, ps.y - port.dock.y) < 1500;
    if (near && W.UI && typeof W.UI.toast === 'function') {
      try { W.UI.toast(text, 'news'); } catch (e) {}
    }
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
    loadCargo(st, ship, fromId, toId);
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
      if (s._sk) continue;                  /* fighting another ship: Skirmish moves and fires her */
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
          const toId = s._nationTo;
          const tp = toId && W.Ports && W.Ports.byId ? W.Ports.byId[toId] : null;
          const arrived = !tp || Math.hypot(s.x - tp.dock.x, s.y - tp.dock.y) < 120;
          if (arrived) {
            const atId = toId;
            const sold = (atId && s._cargo) ? unloadCargo(st, s, atId) : null;
            const next = pickDest(st, f, atId, s._nationFrom);
            if (next) {
              if (atId) s._nationFrom = atId;
              s._nationTo = next;
              const loaded = loadCargo(st, s, atId, next, sold ? sold.good : null);
              if (atId && atId === homeIsleId(st)) announceIsleTrade(st, s, atId, sold, loaded);
            } else if (atId && atId === homeIsleId(st) && sold) {
              announceIsleTrade(st, s, atId, sold, null);
            }
          }
          if (s._nationTo) setCourse(s, s._nationTo);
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
    let to;
    const isleFrom = homeIsleId(st);
    if (isleFrom && Math.random() < ISLE_ORIGIN_CHANCE) {
      from = isleFrom;
      to = pickAnyDest(st, from);
    } else {
      to = pickDest(st, f, from);
    }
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
