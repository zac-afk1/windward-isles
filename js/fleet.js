/* Windward · Fleet helpers: one place to inspect and manage every ship */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const F = {};

  const OFFICER_NAMES = { '': 'No officer', boatswain: 'Silas Crowe (Boatswain)', gunner: 'Mara Vane (Gunner)', quartermaster: 'Ezra Hale (Quartermaster)', navigator: 'Old Bess (Navigator)' };

  function portName(id) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null; return p ? p.name : 'port'; }
  function cargoUsed(ship) { return (W.Ship && typeof W.Ship.cargoUsed === 'function') ? W.Ship.cargoUsed(ship) : Object.keys(ship.cargo || {}).reduce(function (a, k) { return a + (ship.cargo[k] || 0); }, 0); }
  function shipRoute(st, idx) { const rs = st.routes || []; for (let i = 0; i < rs.length; i++) if (rs[i].shipIndex === idx) return rs[i]; return null; }
  function routeById(st, id) { const rs = st.routes || []; for (let i = 0; i < rs.length; i++) if (+rs[i].id === +id) return rs[i]; return null; }
  function escortRoute(st, idx) { const rs = st.routes || []; for (let i = 0; i < rs.length; i++) if (Array.isArray(rs[i].escorts) && rs[i].escorts.indexOf(idx) >= 0) return rs[i]; return null; }
  function ensure(st) { if (W.Ships && W.Ships.ensureState) W.Ships.ensureState(st); if (W.Routes && W.Routes.ensureState) W.Routes.ensureState(st); }

  F.ensureState = ensure;
  F.shipRoute = shipRoute;

  F.status = function (st, idx) {
    ensure(st);
    const route = shipRoute(st, idx);
    if (route) return 'On route: ' + route.name;
    if (idx === st.activeShip) return st.docked ? ('Docked at ' + portName(st.docked)) : 'Sailing';
    const ship = (st.ships || [])[idx];
    const ers = escortRoute(st, idx);
    if (ers) return 'Escorting: ' + ers.name;
    if (ship) {
      if (ship.stance === 'escort') {
        const er = routeById(st, ship.escortRouteId);
        return er ? ('Escorting: ' + er.name) : 'Escorting';
      }
      if (ship.stance === 'follow') return 'Sailing with you';
      if (ship.stance === 'patrol') return 'On patrol';
      if (ship.stance === 'hunt') return 'Hunting pirates';
    }
    return 'Idle';
  };

  F.captain = function (st, idx) {
    ensure(st);
    const route = shipRoute(st, idx);
    if (route) {
      if (!route.captain) return 'None';
      return OFFICER_NAMES[route.captain] || route.captain;
    }
    if (idx === st.activeShip) return 'You';
    return 'None';
  };

  F.list = function (st) {
    if (!st) return [];
    ensure(st);
    return (st.ships || []).map(function (ship, idx) {
      const route = shipRoute(st, idx);
      const t = (W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(ship.type || 'sloop') : { id: ship.type || 'sloop', name: ship.type || 'ship' };
      return {
        index: idx,
        name: ship.name || (t.name + ' ' + (idx + 1)),
        type: t.id,
        typeName: t.name,
        holdUsed: cargoUsed(ship),
        holdCap: ship.cap,
        captain: F.captain(st, idx),
        status: F.status(st, idx),
        routeId: route ? route.id : null,
        routeName: route ? route.name : null,
        active: idx === st.activeShip,
        onRoute: !!route,
        strength: (W.Combat && W.Combat.strength) ? W.Combat.strength(ship, st) : 0,
        captainLevel: (W.Captains && W.Captains.level) ? W.Captains.level(ship, st) : (ship.captainLevel || 1),
        xp: ship.xp || 0,
        stance: ship.stance || '',
        escortRouteId: ship.escortRouteId || 0,
        fightLog: Array.isArray(ship.fightLog) ? ship.fightLog.slice(0, 6) : []
      };
    });
  };

  F.summary = function (st) {
    if (!st) return { ships: 0, sailing: 0, onRoutes: 0, totalHold: 0 };
    ensure(st);
    const list = F.list(st);
    let sailing = 0, totalHold = 0;
    list.forEach(function (s) { if (s.status === 'Sailing' || s.status === 'Sailing with you') sailing++; totalHold += s.holdCap || 0; });
    return { ships: list.length, sailing: sailing, onRoutes: (st.routes || []).length, totalHold: totalHold };
  };

  F.rename = function (st, idx, name) {
    if (!st) return { ok: false, msg: 'No voyage.' };
    ensure(st);
    idx = Math.floor(+idx);
    if (idx < 0 || idx >= (st.ships || []).length) return { ok: false, msg: 'Unknown ship.' };
    name = String(name || '').trim().slice(0, 40);
    if (!name) return { ok: false, msg: 'Enter a name.' };
    st.ships[idx].name = name;
    return { ok: true, msg: 'Ship renamed to ' + name + '.' };
  };

  F.assign = function (st, idx, routeId) {
    if (!st) return { ok: false, msg: 'No voyage.' };
    ensure(st);
    idx = Math.floor(+idx);
    if (idx < 0 || idx >= (st.ships || []).length) return { ok: false, msg: 'Unknown ship.' };
    if (shipRoute(st, idx)) return { ok: false, msg: 'That ship is already on a route.' };
    if (idx === st.activeShip) return { ok: false, msg: 'Switch to another ship first, then assign it.' };
    const src = (st.routes || []).filter(function (r) { return r.id === +routeId; })[0];
    if (!src) return { ok: false, msg: 'Choose a route to copy.' };
    const stops = src.stops.map(function (s) {
      return { portId: s.portId, ops: (s.ops || []).map(function (o) { return { type: o.type, goodId: o.goodId, qty: o.qty }; }) };
    });
    if (!W.Routes || typeof W.Routes.create !== 'function') return { ok: false, msg: 'Routes are not available.' };
    return W.Routes.create(st, { name: src.name, stops: stops, shipIndex: idx, captain: src.captain });
  };

  F.unassign = function (st, idx) {
    if (!st) return { ok: false, msg: 'No voyage.' };
    ensure(st);
    idx = Math.floor(+idx);
    const route = shipRoute(st, idx);
    if (!route) return { ok: false, msg: 'That ship is not on a route.' };
    if (!W.Routes || typeof W.Routes.recall !== 'function') return { ok: false, msg: 'Routes are not available.' };
    return W.Routes.recall(st, route.id);
  };

  F.switchTo = function (st, idx) {
    if (!st) return { ok: false, msg: 'No voyage.' };
    if (!st.docked) return { ok: false, msg: 'You can only switch ships while docked.' };
    ensure(st);
    idx = Math.floor(+idx);
    const route = shipRoute(st, idx);
    if (route) return { ok: false, msg: 'Recall that ship from its route first.' };
    if (!W.Ships || typeof W.Ships.switchToIndex !== 'function') return { ok: false, msg: 'Ships are not available.' };
    return W.Ships.switchToIndex(st, idx);
  };

  F.sell = function (st, idx) {
    if (!st) return { ok: false, msg: 'No voyage.' };
    if (!st.docked) return { ok: false, msg: 'You can only sell ships while docked.' };
    ensure(st);
    idx = Math.floor(+idx);
    const route = shipRoute(st, idx);
    if (route && W.Routes && typeof W.Routes.recall === 'function') W.Routes.recall(st, route.id);
    if (!W.Ships || typeof W.Ships.sellByIndex !== 'function') return { ok: false, msg: 'Ships are not available.' };
    return W.Ships.sellByIndex(st, idx);
  };

  F.routes = function (st) {
    if (!st) return [];
    ensure(st);
    return (st.routes || []).slice();
  };

  W.Fleet = F;
})();
