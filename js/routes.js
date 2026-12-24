/* Windward · trade routes: player-owned ships sail on their own */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const R = {};
  const ROUTE_FEE = 0.10; /* Trade Office takes 10% of every route sale */
  R.ROUTE_FEE = ROUTE_FEE;

  function portById(id) { return (W.Ports && W.Ports.byId) ? W.Ports.byId[id] : null; }
  function goodById(id) { return (W.Goods && W.Goods.byId) ? W.Goods.byId[id] : null; }

  /* Collect every escort on a route: the route.escorts list plus ships whose stance is 'escort'
     for this route. Duplicates are removed. */
  function escortIndices(route, st) {
    const out = [];
    const seen = {};
    function add(idx) {
      idx = Math.floor(+idx);
      if (!isFinite(idx) || idx < 0 || idx >= ((st && st.ships) || []).length) return;
      if (seen[idx]) return;
      seen[idx] = true;
      out.push(idx);
    }
    if (route && Array.isArray(route.escorts)) route.escorts.forEach(add);
    if (st && Array.isArray(st.ships)) {
      st.ships.forEach(function (ship, idx) {
        if (ship && ship.stance === 'escort' && isFinite(ship.escortRouteId) && route && +ship.escortRouteId === +route.id) add(idx);
      });
    }
    return out;
  }

  /* Place a route's escorts in a small formation instead of on top of the trade ship.
     While sailing they sit behind and to one side; in port they sit beside the dock. */
  function placeEscorts(route, st, sx, sy, heading, docked) {
    const idxs = escortIndices(route, st);
    const h = isFinite(heading) ? heading : 0;
    const backX = -Math.cos(h), backY = -Math.sin(h);
    const sideX = -Math.sin(h), sideY = Math.cos(h);
    idxs.forEach(function (idx, n) {
      const es = st.ships[idx];
      if (!es) return;
      const side = (n % 2 === 0) ? -1 : 1;
      const row = Math.floor(n / 2);
      const lateral = (docked ? 44 : 40) + row * 26;
      const behind = docked ? -12 : (44 + row * 26);
      es.x = sx + backX * behind + sideX * lateral * side;
      es.y = sy + backY * behind + sideY * lateral * side;
      es.heading = h;
      es.speed = 0; es.target = null; es.route = [];
    });
  }

  /* Water path between two ports, using the same chart route finder as the player ship */
  R.pathBetween = function (fromId, toId) {
    const from = portById(fromId), to = portById(toId);
    if (!from || !to) return null;
    if (!W.Chart || typeof W.Chart.courseTo !== 'function') return null;
    let c = null;
    try { c = W.Chart.courseTo(to, { x: from.dock.x, y: from.dock.y, heading: from.dockAngle || 0, speed: 0, target: null, route: [] }); } catch (e) { c = null; }
    const pts = [{ x: from.dock.x, y: from.dock.y }];
    if (c && c.target && isFinite(c.target.x) && isFinite(c.target.y)) pts.push({ x: +c.target.x, y: +c.target.y });
    if (c && Array.isArray(c.route)) {
      c.route.forEach(function (p) {
        if (p && isFinite(p.x) && isFinite(p.y)) pts.push({ x: +p.x, y: +p.y });
      });
    }
    const clean = [];
    pts.forEach(function (p) {
      if (!clean.length || Math.hypot(clean[clean.length - 1].x - p.x, clean[clean.length - 1].y - p.y) > 0.5) clean.push(p);
    });
    if (clean.length < 2) clean.push({ x: to.dock.x, y: to.dock.y });
    const cum = [0];
    for (let i = 0; i < clean.length - 1; i++) cum.push(cum[i] + Math.hypot(clean[i + 1].x - clean[i].x, clean[i + 1].y - clean[i].y));
    return { pts: clean, cum: cum, len: cum[cum.length - 1] || 1 };
  };

  R.buildLegPath = function (route) {
    if (!route) return null;
    const info = R.pathBetween(route.originPort, route.destPort);
    if (!info) {
      route.path = null; route.pathCum = null; route.pathLen = 0;
      return null;
    }
    route.path = info.pts;
    route.pathCum = info.cum;
    route.pathLen = info.len;
    return info;
  };

  R.travelTime = function (fromId, toId) {
    const a = portById(fromId), b = portById(toId);
    if (!a || !b) return 10;
    if (fromId === toId) return 12;
    const info = R.pathBetween(fromId, toId);
    const len = info ? info.len : Math.hypot(a.dock.x - b.dock.x, a.dock.y - b.dock.y);
    return Math.max(10, Math.round(len / 80));
  };

  R.ensureState = function (st) {
    if (!st) return;
    if (!Array.isArray(st.routes)) st.routes = [];
    if (!isFinite(st._routeNextId)) {
      let m = 0;
      st.routes.forEach(function (r) { if (r && isFinite(r.id) && r.id > m) m = r.id; });
      st._routeNextId = m;
    }
    const seen = {};
    const valid = [];
    st.routes.forEach(function (r) {
      if (!r || !Array.isArray(r.stops) || !r.stops.length) return;
      if (!isFinite(r.shipIndex) || r.shipIndex < 0 || r.shipIndex >= (st.ships || []).length) return;
      if (seen[r.shipIndex]) return;
      seen[r.shipIndex] = true;
      if (!Array.isArray(r.log)) r.log = [];
      if (!Array.isArray(r.escorts)) r.escorts = [];
      r.escorts = r.escorts.filter(function (idx) { return isFinite(idx) && idx >= 0 && idx < (st.ships || []).length; });
      if (!isFinite(r.profit)) r.profit = 0;
      if (!isFinite(r.wageDue)) r.wageDue = 0;
      if (r.status !== 'paused') r.status = 'running';
      // gate: a route stopping at a port without a Trade Office must pause
      const needsOffice = (r.stops || []).some(function (s) { return !(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, s.portId, 'trade_office')); });
      if (needsOffice) {
        r.status = 'paused';
        if (!Array.isArray(r.log)) r.log = [];
        const note = 'Paused: a stop needs a Trade Office. Buy one there or edit this route.';
        if (r.log.indexOf(note) < 0) r.log.push(note);
      }
      (r.stops || []).forEach(function (s) { if (s) { if (typeof s.auto !== 'boolean') s.auto = !!s.auto; } });
      if (r.phase !== 'traveling') r.phase = 'processing';
      if (r.pendingProcess == null) r.pendingProcess = (r.phase === 'processing');
      if (!isFinite(r.stayLeft)) r.stayLeft = 0;
      if (!isFinite(r.currentStop)) r.currentStop = 0;
      r.currentStop = W.clamp(Math.floor(r.currentStop), 0, r.stops.length - 1);
      if (!isFinite(r.legElapsed)) r.legElapsed = 0;
      if (!isFinite(r.legDuration) || r.legDuration <= 0) r.legDuration = R.travelTime(r.stops[r.currentStop].portId, r.stops[(r.currentStop + 1) % r.stops.length].portId);
      if (!r.originPort) r.originPort = r.stops[r.currentStop].portId;
      if (!r.destPort) r.destPort = r.stops[(r.currentStop + 1) % r.stops.length].portId;
      if (!isFinite(r.destStopIndex)) r.destStopIndex = (r.currentStop + 1) % r.stops.length;
      if (r.phase === 'traveling' && !Array.isArray(r.path)) {
        const oldDur = isFinite(r.legDuration) && r.legDuration > 0 ? r.legDuration : R.travelTime(r.originPort, r.destPort);
        R.buildLegPath(r);
        const newDur = R.travelTime(r.originPort, r.destPort);
        if (isFinite(oldDur) && oldDur > 0 && isFinite(newDur) && newDur > 0) r.legElapsed = (isFinite(r.legElapsed) ? r.legElapsed : 0) * (newDur / oldDur);
        r.legDuration = (isFinite(newDur) && newDur > 0) ? newDur : r.legDuration;
      }
      if (!r.name) r.name = 'Route ' + (valid.length + 1);
      valid.push(r);
    });
    st.routes = valid;
  };

  R.list = function (st) { R.ensureState(st); return st.routes; };

  function shipName(st, idx) {
    const sh = st.ships && st.ships[idx];
    if (!sh) return 'unknown ship';
    return (W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(sh.type || sh.typeId || 'sloop').name : (sh.type || 'ship');
  }

  function normOps(ops) {
    const out = [];
    if (!Array.isArray(ops)) return out;
    ops.forEach(function (o) {
      if (!o) return;
      const type = o.type;
      if (type !== 'buy' && type !== 'sell' && type !== 'sellall') return;
      const g = goodById(o.goodId);
      if (!g) return;
      let qty = o.qty;
      if (qty !== 'max') {
        qty = isFinite(qty) ? Math.max(1, Math.floor(+qty)) : 1;
      }
      out.push({ type: type, goodId: o.goodId, qty: qty });
    });
    return out;
  }

  function normStops(stops, st, requireOffice) {
    const out = [];
    if (!Array.isArray(stops)) return out;
    stops.forEach(function (s) {
      if (!s) return;
      const p = portById(s.portId);
      if (!p) return;
      if (requireOffice && !(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office'))) return;
      const ops = normOps(s.ops);
      out.push({ portId: s.portId, ops: ops, auto: !!s.auto });
    });
    return out;
  }

  R.create = function (st, opts) {
    R.ensureState(st);
    opts = opts || {};
    const stops = normStops(opts.stops, st, true);
    if (!stops.length) return { ok: false, msg: 'A route needs at least one stop with a known port.' };
    const shipIndex = isFinite(opts.shipIndex) ? Math.floor(+opts.shipIndex) : -1;
    if (shipIndex < 0 || shipIndex >= (st.ships || []).length) return { ok: false, msg: 'Choose a ship for this route.' };
    for (let i = 0; i < st.routes.length; i++) {
      if (st.routes[i].shipIndex === shipIndex) return { ok: false, msg: 'That ship is already on a route.' };
    }
    if (shipIndex === st.activeShip) return { ok: false, msg: 'This is your active ship. Switch to another ship first (Shipyard), then assign it.', needSwitch: true };
    const name = (typeof opts.name === 'string' && opts.name.trim()) ? opts.name.trim().slice(0, 40) : ('Route ' + (st.routes.length + 1));
    const captain = (typeof opts.captain === 'string') ? opts.captain : '';
    const id = ++st._routeNextId;
    const firstPort = portById(stops[0].portId);
    const ship = st.ships[shipIndex];
    ship.x = firstPort.dock.x; ship.y = firstPort.dock.y; ship.speed = 0; ship.target = null; ship.route = [];
    const route = {
      id: id, name: name, stops: stops, shipIndex: shipIndex, captain: captain,
      status: 'running', currentStop: 0, phase: 'processing', pendingProcess: true, stayLeft: W.DAY_SECONDS,
      legElapsed: 0, legDuration: R.travelTime(stops[0].portId, stops[stops.length > 1 ? 1 : 0].portId),
      originPort: stops[0].portId,
      destPort: stops[stops.length > 1 ? 1 : 0].portId,
      destStopIndex: stops.length > 1 ? 1 : 0,
      pos: { x: ship.x, y: ship.y },
      log: ['Docked at ' + (firstPort ? firstPort.name : 'port') + ' for a day.'], profit: 0, wageDue: 0, escorts: []
    };
    st.routes.push(route);
    return { ok: true, route: route, msg: 'Route \"' + name + '\" created.' };
  };

  R.byId = function (st, id) {
    R.ensureState(st);
    for (let i = 0; i < st.routes.length; i++) if (st.routes[i].id === id) return st.routes[i];
    return null;
  };

  R.pause = function (st, id) {
    const r = R.byId(st, id);
    if (!r) return { ok: false, msg: 'Route not found.' };
    // release escorts so they go idle again
    escortIndices(r, st).forEach(function (idx) {
      const sh = st.ships && st.ships[idx];
      if (sh && W.Autonomous && typeof W.Autonomous.clearStance === 'function') W.Autonomous.clearStance(sh);
    });
    r.escorts = [];
    r.status = 'paused';
    return { ok: true, msg: 'Route paused.' };
  };

  R.resume = function (st, id) {
    const r = R.byId(st, id);
    if (!r) return { ok: false, msg: 'Route not found.' };
    r.status = 'running';
    return { ok: true, msg: 'Route resumed.' };
  };

  R.recall = function (st, id) {
    R.ensureState(st);
    const r = R.byId(st, id);
    if (!r) return { ok: false, msg: 'Route not found.' };
    // release escorts so they go idle again
    escortIndices(r, st).forEach(function (idx) {
      const sh = st.ships && st.ships[idx];
      if (sh && W.Autonomous && typeof W.Autonomous.clearStance === 'function') W.Autonomous.clearStance(sh);
    });
    r.escorts = [];
    const ship = st.ships[r.shipIndex];
    const pid = r.stops[r.currentStop].portId;
    const port = portById(pid);
    if (ship && port) {
      ship.x = port.dock.x; ship.y = port.dock.y; ship.speed = 0; ship.target = null; ship.route = [];
    }
    st.routes = st.routes.filter(function (x) { return x.id !== id; });
    return { ok: true, msg: 'Ship recalled to ' + (port ? port.name : 'port') + '.' };
  };

  R.onShipSold = function (st, soldIdx) {
    R.ensureState(st);
    soldIdx = Math.floor(+soldIdx);
    const out = [];
    st.routes.forEach(function (r) {
      if (r.shipIndex === soldIdx) {
        // release this route's escorts before dropping the route
        escortIndices(r, st).forEach(function (idx) {
          const sh = st.ships && st.ships[idx];
          if (sh && W.Autonomous && typeof W.Autonomous.clearStance === 'function') W.Autonomous.clearStance(sh);
        });
        r.escorts = [];
        return;
      }
      if (r.shipIndex > soldIdx) r.shipIndex -= 1;
      // drop the sold ship from escorts and shift later indices
      const newEscorts = [];
      const seen = {};
      (r.escorts || []).forEach(function (idx) {
        if (idx === soldIdx) return;
        let ni = idx;
        if (ni > soldIdx) ni -= 1;
        if (seen[ni]) return;
        seen[ni] = true;
        newEscorts.push(ni);
      });
      r.escorts = newEscorts;
      out.push(r);
    });
    st.routes = out;
  };

  function hasOfficer(cap) {
    if (!cap) return false;
    if (W.Tavern && typeof W.Tavern.hasOfficer === 'function') return W.Tavern.hasOfficer(cap);
    return true;
  }

  function trimLog(route) {
    if (route.log.length > 8) route.log = route.log.slice(-8);
  }

  R.rollEvent = function (route, st, ship, fromId, toId) {
    if (W.Captains && typeof W.Captains.addXp === 'function') {
      W.Captains.addXp(ship, 5, st);
      if (route.captain && W.Tavern && W.Tavern.hasOfficer && W.Tavern.hasOfficer(route.captain)) W.Captains.addXp(route.captain, 5, st);
    }
    const nav = route.captain === 'navigator' && hasOfficer('navigator');
    const pirateChance = nav ? 0.04 : 0.10;
    const stormChance = 0.08;
    const r = Math.random();
    const escIdxs = escortIndices(route, st);
    if (r < pirateChance && escIdxs.length) {
      const ships = escIdxs.map(function (idx) { return st.ships[idx]; }).filter(Boolean);
      const res = (W.Combat && typeof W.Combat.fightGroup === 'function') ? W.Combat.fightGroup(ships, { name: 'Sea Wolf', power: 12 + Math.floor(Math.random() * 9) }, st, Math.random) : { msg: 'Escorts fought off the pirates.' };
      route.log.push(res.msg);
      if (res.win && W.Captains) {
        ships.forEach(function (s) { W.Captains.addXp(s, 15, st); });
      }
    } else if (r < pirateChance) {
      const loss = Math.min(st.ship.gold, Math.round(20 + Math.random() * 40));
      st.ship.gold = Math.max(0, st.ship.gold - loss);
      route.profit -= loss;
      route.log.push('Pirates waylaid the ship: lost ' + loss + ' gold.');
      // maybe lose one cargo
      const keys = Object.keys(ship.cargo || {});
      if (keys.length) {
        const g = keys[Math.floor(Math.random() * keys.length)];
        if (ship.cargo[g] > 0) { ship.cargo[g] -= 1; if (ship.cargo[g] <= 0) delete ship.cargo[g]; route.log.push('Lost 1 ' + (W.Goods.byId[g] ? W.Goods.byId[g].name : g) + ' to pirates.'); }
      }
    } else if (r < pirateChance + stormChance) {
      // storm: lose a little cargo
      const keys = Object.keys(ship.cargo || {});
      if (keys.length && Math.random() < 0.5) {
        const g = keys[Math.floor(Math.random() * keys.length)];
        if (ship.cargo[g] > 0) { ship.cargo[g] -= 1; if (ship.cargo[g] <= 0) delete ship.cargo[g]; route.log.push('Storm: lost 1 ' + (W.Goods.byId[g] ? W.Goods.byId[g].name : g) + '.'); }
      } else {
        route.log.push('Storm slowed the voyage.');
      }
    }
    trimLog(route);
  };

  function processBuy(route, st, ship, port, op) {
    const good = goodById(op.goodId);
    if (!good) return;
    const ps = st.markets[port.id][good.id];
    const desired = (op.qty === 'max') ? Infinity : Math.max(1, Math.floor(+op.qty));
    const maxByStock = Math.max(0, Math.floor(ps.stock) - 5);
    const free = W.Ship.cargoFree(ship);
    const limit = isFinite(desired) ? Math.min(desired, maxByStock, free) : Math.min(maxByStock, free);
    if (limit <= 0) {
      route.log.push('Could not buy ' + good.name + ' at ' + port.name + ': no stock or hold full.');
      trimLog(route); return;
    }
    let qty = 0, total = 0;
    for (let k = 0; k < limit; k++) {
      const p = W.Econ.priceAt(ps, good, ps.stock - k);
      if (total + p > st.ship.gold) break;
      total += p; qty++;
    }
    if (qty === 0) {
      route.log.push('Not enough gold to buy ' + good.name + ' at ' + port.name + '.');
      trimLog(route); return;
    }
    const cmult = (W.Charters && typeof W.Charters.buyMult === 'function') ? W.Charters.buyMult(st, port.id) : 1;
    if (cmult !== 1) total = Math.round(total * cmult);
    W.Ship.recordBuy(ship, good.id, qty, total);
    W.Econ.applyBuy(ps, qty);
    st.ship.gold = Math.max(0, st.ship.gold - total);
    ship.cargo[good.id] = (ship.cargo[good.id] || 0) + qty;
    route.profit -= total;
    route.log.push('Bought ' + qty + ' ' + good.name + ' at ' + port.name + ' for ' + total + ' gold.');
    trimLog(route);
  }

  function processSell(route, st, ship, port, op) {
    const good = goodById(op.goodId);
    if (!good) return;
    const ps = st.markets[port.id][good.id];
    const owned = ship.cargo[good.id] || 0;
    let qty = (op.type === 'sellall') ? owned : Math.min(isFinite(op.qty) ? Math.max(1, Math.floor(+op.qty)) : owned, owned);
    if (qty <= 0) {
      route.log.push('No ' + good.name + ' to sell at ' + port.name + '.');
      trimLog(route); return;
    }
    let total = W.Econ.quoteSell(ps, good, qty);
    if (route.captain === 'quartermaster' && hasOfficer('quartermaster') && good.cat === 'colonial') {
      total = Math.round(total * 1.10);
    }
    const fee = Math.round(total * ROUTE_FEE);
    const net = total - fee;
    W.Econ.applySell(ps, qty);
    st.ship.gold += net;
    if (W.Charters && typeof W.Charters.onSell === 'function') W.Charters.onSell(st, port.id, good.id, qty);
    if (W.Company && typeof W.Company.recordRoute === 'function') W.Company.recordRoute(st, net, 'Route sold ' + qty + ' ' + good.name + ' at ' + port.name + ' for ' + net + ' gold after ' + fee + ' gold Trade Office fee.');
    const left = owned - qty;
    if (left > 0) ship.cargo[good.id] = left;
    else { delete ship.cargo[good.id]; W.Ship.recordSell(ship, good.id, 0); }
    route.profit += net;
    route.log.push('Sold ' + qty + ' ' + good.name + ' at ' + port.name + ' for ' + net + ' gold after ' + fee + ' gold Trade Office fee.');
    trimLog(route);
  }

  R.processStop = function (route, st, ship) {
    if (!route || !st || !ship) return;
    const stop = route.stops[route.currentStop];
    const port = portById(stop.portId);
    if (!port) return;
    // wages for the days at sea since the last port
    const wage = Math.max(0, Math.round(route.wageDue || 0));
    route.wageDue = 0;
    if (wage > 0) {
      st.ship.gold = Math.max(0, st.ship.gold - wage);
      route.profit -= wage;
      route.log.push('Paid crew wages of ' + wage + ' gold at ' + port.name + '.');
      trimLog(route);
    }
    if (stop && stop.auto) {
      if (W.AutoTrade && typeof W.AutoTrade.process === 'function') W.AutoTrade.process(route, st, ship, port);
      return;
    }
    (stop.ops || []).forEach(function (op) {
      if (op.type === 'buy') processBuy(route, st, ship, port, op);
      else processSell(route, st, ship, port, op);
    });
  };

  R.update = function (st, dt) {
    if (!st || !(dt > 0)) return;
    R.ensureState(st);
    st.routes.forEach(function (route) {
      if (route.status !== 'running') return;
      const ship = st.ships[route.shipIndex];
      if (!ship) { route.status = 'paused'; return; }
      if (route.phase === 'traveling') {
        route.legElapsed += dt;
        route.wageDue = (route.wageDue || 0) + Math.max(0, ship.crew || 0) * 2 * (dt / (W.DAY_SECONDS || 9));
        const from = portById(route.originPort);
        const to = portById(route.destPort);
        const dur = Math.max(1, route.legDuration);
        const t = Math.min(1, route.legElapsed / dur);
        if (from && to) {
          if (!Array.isArray(route.path) || !Array.isArray(route.pathCum)) R.buildLegPath(route);
          const path = route.path, cum = route.pathCum;
          let hx = to.dock.x - from.dock.x, hy = to.dock.y - from.dock.y;
          if (path && path.length >= 2 && cum) {
            const len = route.pathLen || cum[cum.length - 1] || 1;
            const distAlong = t * len;
            let i = 0;
            while (i < cum.length - 2 && distAlong >= cum[i + 1]) i++;
            const segLen = (cum[i + 1] - cum[i]) || 1;
            const local = W.clamp((distAlong - cum[i]) / segLen, 0, 1);
            ship.x = path[i].x + (path[i + 1].x - path[i].x) * local;
            ship.y = path[i].y + (path[i + 1].y - path[i].y) * local;
            /* face the way the water path goes, not the straight line between the ports */
            hx = path[i + 1].x - path[i].x;
            hy = path[i + 1].y - path[i].y;
          } else {
            ship.x = from.dock.x + (to.dock.x - from.dock.x) * t;
            ship.y = from.dock.y + (to.dock.y - from.dock.y) * t;
          }
          /* look a short way ahead on the water path so the ship starts turning before a corner */
          let wantH = Math.atan2(hy, hx);
          if (path && path.length >= 2 && cum) {
            const len = route.pathLen || cum[cum.length - 1] || 1;
            const ahead = Math.min(len, t * len + 34);
            let j = 0;
            while (j < cum.length - 2 && ahead >= cum[j + 1]) j++;
            const seg = (cum[j + 1] - cum[j]) || 1;
            const lc = W.clamp((ahead - cum[j]) / seg, 0, 1);
            const ax = path[j].x + (path[j + 1].x - path[j].x) * lc;
            const ay = path[j].y + (path[j + 1].y - path[j].y) * lc;
            if (Math.hypot(ax - ship.x, ay - ship.y) > 4) wantH = Math.atan2(ay - ship.y, ax - ship.x);
          }
          /* turn at the helm like the player ship does */
          const tr = ship.turnRate || (W.Ship && W.Ship.TURN_RATE) || 2.5;
          const turnStep = tr * dt;
          const curH = isFinite(ship.heading) ? ship.heading : wantH;
          ship.heading = W.normAngle(curH + W.clamp(W.angleDiff(curH, wantH), -turnStep, turnStep));
          const heading = ship.heading;
          ship.speed = 0; ship.target = null; ship.route = [];
          route.pos = { x: ship.x, y: ship.y };
          placeEscorts(route, st, ship.x, ship.y, heading, false);
        }
        if (route.legElapsed >= dur) {
          route.currentStop = route.destStopIndex;
          const p = portById(route.stops[route.currentStop].portId);
          if (p) { ship.x = p.dock.x; ship.y = p.dock.y; route.pos = { x: ship.x, y: ship.y }; }
          const arrPort = portById(route.stops[route.currentStop].portId);
          const dockH = arrPort ? (arrPort.dockAngle || 0) : (ship.heading || 0);
          route.dockTurn = dockH;
          placeEscorts(route, st, ship.x, ship.y, ship.heading, true);
          R.rollEvent(route, st, ship, route.originPort, route.destPort);
          route.phase = 'processing';
          route.pendingProcess = true;
          route.stayLeft = W.DAY_SECONDS;
          const pname = p ? p.name : 'port';
          route.log.push('Docked at ' + pname + ' for a day.');
          trimLog(route);
        }
      }
      if (route.phase === 'processing' && route.pendingProcess) {
        if (!isFinite(route.stayLeft)) route.stayLeft = W.DAY_SECONDS;
        if (route.stayLeft > 0) {
          route.stayLeft = Math.max(0, route.stayLeft - dt);
          const pp = portById(route.stops[route.currentStop].portId);
          if (pp) { ship.x = pp.dock.x; ship.y = pp.dock.y; route.pos = { x: ship.x, y: ship.y }; }
          ship.speed = 0; ship.target = null; ship.route = [];
          /* swing round to the dock angle smoothly instead of snapping */
          const dH = pp ? (pp.dockAngle || 0) : (ship.heading || 0);
          const tr2 = ship.turnRate || (W.Ship && W.Ship.TURN_RATE) || 2.5;
          const cur2 = isFinite(ship.heading) ? ship.heading : dH;
          ship.heading = W.normAngle(cur2 + W.clamp(W.angleDiff(cur2, dH), -tr2 * dt, tr2 * dt));
          placeEscorts(route, st, ship.x, ship.y, ship.heading, true);
          if (route.stayLeft > 0) return;
        }
        route.pendingProcess = false;
        route.stayLeft = 0;
        R.processStop(route, st, ship);
        const n = route.stops.length;
        const nextIdx = (route.currentStop + 1) % n;
        route.originPort = route.stops[route.currentStop].portId;
        route.destPort = route.stops[nextIdx].portId;
        route.destStopIndex = nextIdx;
        route.path = null; route.pathCum = null; route.pathLen = 0;
        R.buildLegPath(route);
        route.legDuration = R.travelTime(route.originPort, route.destPort);
        route.legElapsed = 0;
        /* leave the dock already pointed along the water path */
        if (Array.isArray(route.path) && route.path.length >= 2) {
          ship.heading = W.normAngle(Math.atan2(route.path[1].y - route.path[0].y, route.path[1].x - route.path[0].x));
        }
        route.phase = 'traveling';
      }
    });
  };

  R.saveRoutes = function (st) {
    R.ensureState(st);
    return (st.routes || []).map(function (r) {
      return {
        id: r.id, name: r.name,
        stops: r.stops.map(function (s) {
          return {
            portId: s.portId,
            ops: (s.ops || []).map(function (o) { return { type: o.type, goodId: o.goodId, qty: o.qty }; }),
            auto: !!s.auto
          };
        }),
        shipIndex: r.shipIndex, captain: r.captain, status: r.status,
        escorts: Array.isArray(r.escorts) ? r.escorts.slice() : [],
        currentStop: r.currentStop, phase: r.phase, pendingProcess: !!r.pendingProcess,
        legElapsed: r.legElapsed, legDuration: r.legDuration,
        originPort: r.originPort, destPort: r.destPort, destStopIndex: r.destStopIndex,
        pos: r.pos, log: (r.log || []).slice(-8), profit: r.profit, stayLeft: r.stayLeft, wageDue: r.wageDue || 0
      };
    });
  };

  R.loadRoutes = function (st, raw) {
    R.ensureState(st);
    st.routes = [];
    if (!Array.isArray(raw)) return;
    let maxId = st._routeNextId || 0;
    raw.forEach(function (r) {
      if (!r || !Array.isArray(r.stops)) return;
      const stops = normStops(r.stops, st, false);
      if (!stops.length) return;
      const shipIndex = isFinite(r.shipIndex) ? Math.floor(+r.shipIndex) : -1;
      if (shipIndex < 0 || shipIndex >= (st.ships || []).length) return;
      if (maxId < (isFinite(r.id) ? +r.id : 0)) maxId = +r.id;
      const route = {
        id: isFinite(r.id) ? +r.id : (++st._routeNextId),
        name: (typeof r.name === 'string' && r.name.trim()) ? r.name.trim().slice(0, 40) : ('Route ' + (st.routes.length + 1)),
        stops: stops, shipIndex: shipIndex,
        captain: (typeof r.captain === 'string') ? r.captain : '',
        escorts: Array.isArray(r.escorts) ? r.escorts.filter(function (idx) { return isFinite(idx) && idx >= 0 && idx < (st.ships || []).length; }) : [],
        status: (r.status === 'paused') ? 'paused' : 'running',
        currentStop: isFinite(r.currentStop) ? W.clamp(Math.floor(+r.currentStop), 0, stops.length - 1) : 0,
        phase: (r.phase === 'traveling') ? 'traveling' : 'processing',
        pendingProcess: (r.phase !== 'traveling'),
        legElapsed: isFinite(r.legElapsed) ? +r.legElapsed : 0,
        legDuration: isFinite(r.legDuration) && r.legDuration > 0 ? +r.legDuration : R.travelTime(stops[0].portId, stops[stops.length > 1 ? 1 : 0].portId),
        originPort: (typeof r.originPort === 'string' && portById(r.originPort)) ? r.originPort : stops[0].portId,
        destPort: (typeof r.destPort === 'string' && portById(r.destPort)) ? r.destPort : stops[stops.length > 1 ? 1 : 0].portId,
        destStopIndex: isFinite(r.destStopIndex) ? W.clamp(Math.floor(+r.destStopIndex), 0, stops.length - 1) : (stops.length > 1 ? 1 : 0),
        pos: (r.pos && isFinite(r.pos.x) && isFinite(r.pos.y)) ? { x: +r.pos.x, y: +r.pos.y } : null,
        log: Array.isArray(r.log) ? r.log.slice(-8) : [],
        profit: isFinite(r.profit) ? +r.profit : 0,
        stayLeft: isFinite(r.stayLeft) ? +r.stayLeft : 0,
        wageDue: isFinite(r.wageDue) ? +r.wageDue : 0
      };
      if (!route.pos) {
        const p = portById(route.stops[route.currentStop].portId);
        route.pos = p ? { x: p.dock.x, y: p.dock.y } : { x: 0, y: 0 };
      }
      const needsOffice = stops.some(function (s) { return !(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, s.portId, 'trade_office')); });
      if (needsOffice) {
        route.status = 'paused';
        const note = 'Paused: a stop needs a Trade Office. Buy one there or edit this route.';
        if (!Array.isArray(route.log)) route.log = [];
        if (route.log.indexOf(note) < 0) route.log.push(note);
      }
      st.routes.push(route);
    });
    st._routeNextId = Math.max(st._routeNextId || 0, maxId);
    R.ensureState(st);
    // one ship one route safety
    const seen = {};
    st.routes = st.routes.filter(function (r) {
      if (seen[r.shipIndex]) return false;
      seen[r.shipIndex] = true;
      return true;
    });
  };

  R.assignEscort = function (st, routeId, shipIndex) {
    R.ensureState(st);
    const route = R.byId(st, routeId);
    if (!route) return { ok: false, msg: 'Route not found.' };
    shipIndex = Math.floor(+shipIndex);
    if (shipIndex < 0 || shipIndex >= (st.ships || []).length) return { ok: false, msg: 'Ship not found.' };
    if (shipIndex === st.activeShip) return { ok: false, msg: 'Cannot escort with your active ship.' };
    const ship = st.ships[shipIndex];
    const guns = (W.Upgrades && typeof W.Upgrades.guns === 'function') ? W.Upgrades.guns(ship) : (ship.baseGuns || 0);
    if (guns <= 0) return { ok: false, msg: 'That ship has no guns.' };
    // not already on a route
    for (let i = 0; i < st.routes.length; i++) {
      if (st.routes[i].shipIndex === shipIndex) return { ok: false, msg: 'That ship is already on a route.' };
    }
    if (route.escorts.indexOf(shipIndex) >= 0) return { ok: false, msg: 'Already an escort.' };
    route.escorts.push(shipIndex);
    if (W.Autonomous && typeof W.Autonomous.clearStance === 'function') W.Autonomous.clearStance(ship);
    return { ok: true, msg: 'Escort assigned.' };
  };

  R.removeEscort = function (st, routeId, shipIndex) {
    const route = R.byId(st, routeId);
    if (!route) return { ok: false, msg: 'Route not found.' };
    route.escorts = (route.escorts || []).filter(function (idx) { return idx !== shipIndex; });
    return { ok: true, msg: 'Escort removed.' };
  };

  R.escortsOf = function (st, routeId) {
    const route = R.byId(st, routeId);
    if (!route) return [];
    return (route.escorts || []).map(function (idx) { return st.ships[idx]; }).filter(Boolean);
  };

  R.escortIndices = function (st, route) { return escortIndices(route, st); };
  R.isEscort = function (st, idx) {
    if (!st || !Array.isArray(st.routes)) return false;
    for (let i = 0; i < st.routes.length; i++) {
      if (escortIndices(st.routes[i], st).indexOf(Math.floor(+idx)) >= 0) return true;
    }
    return false;
  };
  W.Routes = R;
})();
