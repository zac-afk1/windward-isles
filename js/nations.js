/* Windward · roaming nation ships: peaceful traders and warships on the sea */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const N = {};

  const NATIONS = ['spain', 'england', 'france', 'netherlands', 'denmark'];
  const MAX_SHIPS = 18;

  N.ensureState = function (st) {
    if (!st) return;
    if (!st.nations) st.nations = {};
    if (!Array.isArray(st.nations.list)) st.nations.list = [];
    if (!isFinite(st.nations.nextId)) st.nations.nextId = 1;
    if (!isFinite(st.nations.timer)) st.nations.timer = 0;
  };

  function portById(id) { return (W.Ports && W.Ports.byId) ? W.Ports.byId[id] : null; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function makeShip(nation) {
    const type = Math.random() < 0.45 ? 'galleon' : (Math.random() < 0.5 ? 'frigate' : 'brig');
    const ship = W.Ships.createShip(type, 0, 0, 0);
    ship.nation = nation;
    ship.isNation = true;
    ship.id = 'n' + (++N.idSeq);
    ship.state = 'sailing';
    ship.target = null;
    ship.route = [];
    ship.speed = 0;
    ship.fightLog = [];
    ship.colors = { sail: '#f4ecd8', hull: '#6b4a2b', trim: '#b88549', pennant: '#d4a017' };
    W.Ships.applyColors(ship, ship.colors);
    return ship;
  }

  N.idSeq = 0;

  function randomPort() {
    if (!W.PORTS || !W.PORTS.length) return null;
    return pick(W.PORTS);
  }

  function randomOtherPort(p) {
    if (!W.PORTS || W.PORTS.length < 2) return p;
    let q = p;
    while (q === p) q = pick(W.PORTS);
    return q;
  }

  function spawnShip(st) {
    N.ensureState(st);
    if (st.nations.list.length >= MAX_SHIPS) return null;
    const nation = pick(NATIONS);
    const from = randomPort();
    const to = randomOtherPort(from);
    if (!from || !to) return null;
    const ship = makeShip(nation);
    ship.x = from.dock.x; ship.y = from.dock.y;
    ship.heading = from.dockAngle || 0;
    ship.originPort = from.id;
    ship.destPort = to.id;
    ship.path = null; ship.pathCum = null; ship.pathLen = 0;
    if (W.Routes && typeof W.Routes.pathBetween === 'function') {
      const info = W.Routes.pathBetween(from.id, to.id);
      if (info) { ship.path = info.pts; ship.pathCum = info.cum; ship.pathLen = info.len; }
    }
    if (!Array.isArray(ship.path) || ship.path.length < 2) {
      ship.path = [{ x: from.dock.x, y: from.dock.y }, { x: to.dock.x, y: to.dock.y }];
    }
    ship.t = 0; ship.dur = (W.Routes && typeof W.Routes.travelTime === 'function') ? W.Routes.travelTime(from.id, to.id) : 12;
    st.nations.list.push(ship);
    return ship;
  }

  function moveShip(ship, dt) {
    if (!ship.path) return;
    ship.t += dt;
    const dur = Math.max(1, ship.dur || 12);
    const tt = Math.min(1, ship.t / dur);
    const path = ship.path, cum = ship.pathCum;
    if (Array.isArray(path) && path.length >= 2 && Array.isArray(cum) && cum.length === path.length) {
      const len = ship.pathLen || cum[cum.length - 1] || 1;
      const distAlong = tt * len;
      let i = 0;
      while (i < cum.length - 2 && distAlong >= cum[i + 1]) i++;
      const segLen = (cum[i + 1] - cum[i]) || 1;
      const local = W.clamp((distAlong - cum[i]) / segLen, 0, 1);
      ship.x = path[i].x + (path[i + 1].x - path[i].x) * local;
      ship.y = path[i].y + (path[i + 1].y - path[i].y) * local;
      // face along the path
      let hx = path[i + 1].x - path[i].x;
      let hy = path[i + 1].y - path[i].y;
      // look ahead
      const ahead = Math.min(len, distAlong + 34);
      let j = 0;
      while (j < cum.length - 2 && ahead >= cum[j + 1]) j++;
      const seg2 = (cum[j + 1] - cum[j]) || 1;
      const lc2 = W.clamp((ahead - cum[j]) / seg2, 0, 1);
      const ax = path[j].x + (path[j + 1].x - path[j].x) * lc2;
      const ay = path[j].y + (path[j + 1].y - path[j].y) * lc2;
      if (Math.hypot(ax - ship.x, ay - ship.y) > 4) { hx = ax - ship.x; hy = ay - ship.y; }
      const wantH = Math.atan2(hy, hx);
      const tr = ship.turnRate || 2.0;
      const turnStep = tr * dt;
      const curH = isFinite(ship.heading) ? ship.heading : wantH;
      ship.heading = W.normAngle(curH + W.clamp(W.angleDiff(curH, wantH), -turnStep, turnStep));
      ship.speed = 0;
    } else {
      const from = portById(ship.originPort), to = portById(ship.destPort);
      if (from && to) {
        ship.x = from.dock.x + (to.dock.x - from.dock.x) * tt;
        ship.y = from.dock.y + (to.dock.y - from.dock.y) * tt;
        ship.heading = Math.atan2(to.dock.y - from.dock.y, to.dock.x - from.dock.x);
      }
    }
    if (tt >= 1) {
      ship.state = 'arrived';
      ship.arrivedT = 0;
    }
  }

  function rebuildPath(ship, st) {
    const from = portById(ship.originPort), to = portById(ship.destPort);
    if (!from || !to) return;
    if (W.Routes && typeof W.Routes.pathBetween === 'function') {
      const info = W.Routes.pathBetween(from.id, to.id);
      if (info) { ship.path = info.pts; ship.pathCum = info.cum; ship.pathLen = info.len; }
    }
    if (!Array.isArray(ship.path) || ship.path.length < 2) {
      ship.path = [{ x: from.dock.x, y: from.dock.y }, { x: to.dock.x, y: to.dock.y }];
    }
    ship.dur = (W.Routes && typeof W.Routes.travelTime === 'function') ? W.Routes.travelTime(from.id, to.id) : 12;
    ship.t = 0; ship.state = 'sailing';
  }

  N.update = function (st, dt) {
    N.ensureState(st);
    const list = st.nations.list;
    // remove ships that have been sunk (handled by combat) — keep dead fading? combat handles. Here just prune dead.
    for (let i = list.length - 1; i >= 0; i--) {
      const ns = list[i];
      if (ns.dead) { list.splice(i, 1); continue; }
    }
    // update each ship
    for (let i = 0; i < list.length; i++) {
      const ns = list[i];
      if (ns.state === 'sailing') {
        moveShip(ns, dt);
      } else if (ns.state === 'arrived') {
        ns.arrivedT = (ns.arrivedT || 0) + dt;
        if (ns.arrivedT > 6) {
          // pick new destination
          ns.originPort = ns.destPort;
          const from = portById(ns.originPort);
          let to = randomOtherPort(from);
          ns.destPort = to ? to.id : ns.destPort;
          rebuildPath(ns, st);
        }
      }
    }
    // spawn timer
    st.nations.timer -= dt;
    if (st.nations.timer <= 0) {
      st.nations.timer = 18 + Math.random() * 14;
      if (list.length < MAX_SHIPS) spawnShip(st);
    }
    // cap enforcement
    while (list.length > MAX_SHIPS) list.pop();
  };

  N.list = function (st) { N.ensureState(st); return st.nations.list; };

  W.Nations = N;
})();
