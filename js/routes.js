/* Windward · trade routes: player-owned ships sail on their own */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const R = {};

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
      const lateral = (docked ? 30 : 24) + row * 18;
      const behind = docked ? -8 : (26 + row * 18);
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
      if (r.status !== '