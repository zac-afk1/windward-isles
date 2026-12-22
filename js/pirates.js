/* Windward · pirates: roamers, groups, encounters, sea battles */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const P = {};

  const NAMES = ['Black Vane', 'Sea Wolf', 'Red Hook', 'Iron Mary', 'Storm Jack', 'Cutlass Kate', 'Old Bess', 'One-Eye', 'Mad Dog', 'Salt Pete'];

  P.ensureState = function (st) {
    if (!st) return;
    if (!st.pirates) st.pirates = {};
    if (!Array.isArray(st.pirates.list)) st.pirates.list = [];
    if (!isFinite(st.pirates.nextId)) st.pirates.nextId = 1;
    if (!isFinite(st.pirates.timer)) st.pirates.timer = 0;
  };

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function randomPort() { if (!W.PORTS || !W.PORTS.length) return null; return pick(W.PORTS); }
  function randomOtherPort(p) { if (!W.PORTS || W.PORTS.length < 2) return p; let q = p; while (q === p) q = pick(W.PORTS); return q; }

  function makePirate(st, type) {
    type = type || 'brig';
    const ship = W.Ships.createShip(type, 0, 0, 0);
    ship.isPirate = true;
    ship.id = 'p' + (++st.pirates.nextId);
    ship.name = pick(NAMES);
    ship.state = 'sailing';
    ship.target = null;
    ship.route = [];
    ship.speed = 0;
    ship.fightLog = [];
    ship.hull = ship.maxHull;
    ship.dead = false;
    ship.sinkT = 0;
    ship.type = type;
    ship.hot = false;
    return ship;
  }

  function spawnGroup(st, size) {
    size = size || 1;
    const group = [];
    const from = randomPort();
    const to = randomOtherPort(from);
    if (!from || !to) return group;
    for (let i = 0; i < size; i++) {
      const type = (i === 0 && size > 1) ? (Math.random() < 0.5 ? 'brig' : 'frigate') : (Math.random() < 0.4 ? 'sloop' : 'brig');
      const ship = makePirate(st, type);
      ship.x = from.dock.x + (Math.random() - 0.5) * 40;
      ship.y = from.dock.y + (Math.random() - 0.5) * 40;
      ship.heading = from.dockAngle || 0;
      ship.originPort = from.id;
      ship.destPort = to.id;
      ship.groupId = st.pirates.nextId;
      group.push(ship);
    }
    return group;
  }

  P.update = function (st, dt) {
    P.ensureState(st);
    const list = st.pirates.list;
    // remove dead sunk ships after fade
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (p.dead) {
        p.sinkT = (p.sinkT || 0) + dt;
        if (p.sinkT > 1.6) list.splice(i, 1);
      }
    }
    // move sailing pirates along water paths
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.dead) continue;
      if (p.state !== 'sailing') continue;
      if (!p.path) {
        const from = (W.PORTS || []).find(function (q) { return q.id === p.originPort; });
        const to = (W.PORTS || []).find(function (q) { return q.id === p.destPort; });
        if (from && to && W.Routes && typeof W.Routes.pathBetween === 'function') {
          const info = W.Routes.pathBetween(from.id, to.id);
          if (info) { p.path = info.pts; p.pathCum = info.cum; p.pathLen = info.len; }
        }
        if (!Array.isArray(p.path) || p.path.length < 2) {
          if (from && to) p.path = [{ x: from.dock.x, y: from.dock.y }, { x: to.dock.x, y: to.dock.y }];
        }
        p.t = 0;
        p.dur = (W.Routes && typeof W.Routes.travelTime === 'function') ? W.Routes.travelTime(p.originPort, p.destPort) : 14;
      }
      p.t += dt;
      const dur = Math.max(1, p.dur || 14);
      const tt = Math.min(1, p.t / dur);
      const path = p.path, cum = p.pathCum;
      if (Array.isArray(path) && path.length >= 2 && Array.isArray(cum) && cum.length === path.length) {
        const len = p.pathLen || cum[cum.length - 1] || 1;
        const distAlong = tt * len;
        let i2 = 0;
        while (i2 < cum.length - 2 && distAlong >= cum[i2 + 1]) i2++;
        const segLen = (cum[i2 + 1] - cum[i2]) || 1;
        const local = W.clamp((distAlong - cum[i2]) / segLen, 0, 1);
        p.x = path[i2].x + (path[i2 + 1].x - path[i2].x) * local;
        p.y = path[i2].y + (path[i2 + 1].y - path[i2].y) * local;
        let hx = path[i2 + 1].x - path[i2].x;
        let hy = path[i2 + 1].y - path[i2].y;
        const ahead = Math.min(len, distAlong + 34);
        let j = 0;
        while (j < cum.length - 2 && ahead >= cum[j + 1]) j++;
        const seg2 = (cum[j + 1] - cum[j]) || 1;
        const lc2 = W.clamp((ahead - cum[j]) / seg2, 0, 1);
        const ax = path[j].x + (path[j + 1].x - path[j].x) * lc2;
        const ay = path[j].y + (path[j + 1].y - path[j].y) * lc2;
        if (Math.hypot(ax - p.x, ay - p.y) > 4) { hx = ax - p.x; hy = ay - p.y; }
        const wantH = Math.atan2(hy, hx);
        const tr = (W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(p.type).turnRate : 2.0;
        const turnStep = tr * dt;
        const curH = isFinite(p.heading) ? p.heading : wantH;
        p.heading = W.normAngle(curH + W.clamp(W.angleDiff(curH, wantH), -turnStep, turnStep));
        p.speed = 0;
      }
      if (tt >= 1) {
        p.state = 'arrived';
        p.arrivedT = 0;
      }
    }
    // arrived pirates pick new route
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.dead) continue;
      if (p.state === 'arrived') {
        p.arrivedT = (p.arrivedT || 0) + dt;
        if (p.arrivedT > 5) {
          p.originPort = p.destPort;
          const to = randomOtherPort((W.PORTS || []).find(function (q) { return q.id === p.originPort; }));
          p.destPort = to ? to.id : p.destPort;
          p.path = null; p.t = 0; p.state = 'sailing';
        }
      }
    }
    // spawn timer
    st.pirates.timer -= dt;
    if (st.pirates.timer <= 0) {
      st.pirates.timer = 25 + Math.random() * 20;
      const size = (Math.random() < 0.45) ? (Math.random() < 0.5 ? 2 : 3) : 1;
      if (list.filter(function (x) { return !x.dead; }).length < 12) {
        const grp = spawnGroup(st, size);
        grp.forEach(function (s) { st.pirates.list.push(s); });
      }
    }
  };

  P.checkEncounter = function (st) {
    const ship = st.ship;
    if (!ship || st.mode !== 'sailing') return;
    for (let i = 0; i < st.pirates.list.length; i++) {
      const p = st.pirates.list[i];
      if (p.dead) continue;
      if (p.state === 'battle') continue;
      if (W.dist(ship.x, ship.y, p.x, p.y) < 90) {
        // gather group mates
        const mates = st.pirates.list.filter(function (q) { return !q.dead && q.groupId === p.groupId && q !== p; });
        const enemies = [p].concat(mates);
        enemies.forEach(function (e) { e.state = 'battle'; e.hot = true; });
        if (W.Battle && typeof W.Battle.begin === 'function') {
          W.Battle.begin(st, enemies, { group: enemies.length > 1, reward: { gold: 120 * enemies.length, msg: 'Pirates defeated.' } });
        }
        st.mode = 'battle';
        return;
      }
    }
  };

  P.onBattleEnd = function (st) {
    if (!st.pirates) return;
    st.pirates.list.forEach(function (p) {
      if (p.state === 'battle' && !p.dead) { p.state = 'sailing'; p.hot = false; }
    });
  };

  W.Pirates = P;
})();
