/* Windward · sea fights between other ships: nations at war with each other, and
   pirate bands that sometimes raid a trader. These fights run on their own beside the
   player: no battle bar and no popup. Sail close and you can watch, and pick up cargo
   from the wrecks afterwards. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const SK = {};

  const CFG = {
    SIGHT: 420,           /* how close two hostile ships must be for a fight to start */
    BREAK: 980,           /* a fight ends if the ships get this far apart */
    MAX_DUELS: 3,         /* most fights running at once on the chart */
    NATION_CHANCE: 0.16,  /* chance two nations at war fight when they meet */
    NATION_RETRY: 45,     /* seconds two ships wait after passing each other by */
    PIRATE_CHANCE: 0.10,  /* chance a free pirate band attacks a trader it meets */
    PIRATE_RETRY: 34,     /* seconds a pirate band waits after passing up a trader */
    CHECK_EVERY: 0.5,     /* seconds between searches for new fights */
    RANGE: 500,           /* cannons reach this far in a fight */
    ARC: 1.05,            /* broadside arc either side of abeam (radians) */
    RELOAD: 2.9,          /* base seconds between broadsides */
    DMG_BASE: 2.8,
    DMG_POWER: 0.36,
    MAX_T: 100,           /* a fight that drags on this long breaks off */
    LOOT_DROP: 0.5,       /* only half of these wrecks leave cargo crates floating */
    LOOT_LIFE: 90,        /* seconds a wreck's crates stay on the water */
    VIS: 1500             /* shots are seen and heard within this distance of the player */
  };
  SK.CFG = CFG;

  function inList(st, ship) {
    if (!ship) return false;
    const pl = (st.pirates && Array.isArray(st.pirates.list)) ? st.pirates.list : [];
    if (pl.indexOf(ship) >= 0) return true;
    const nl = (st.nations && Array.isArray(st.nations.list)) ? st.nations.list : [];
    return nl.indexOf(ship) >= 0;
  }

  function isPirate(ship) { return !(ship && ship._nationFaction); }
  function factionOf(ship) { return isPirate(ship) ? 'pirates' : ship._nationFaction; }

  /* Two ships are hostile when either one's faction lists the other as a foe */
  function hostile(a, b) {
    const fa = factionOf(a), fb = factionOf(b);
    if (!fa || !fb || fa === fb) return false;
    if (!W.Factions || typeof W.Factions.byId !== 'function') return false;
    const A = W.Factions.byId(fa), Bf = W.Factions.byId(fb);
    if (!A || !Bf) return false;
    return (A.foes || []).indexOf(fb) >= 0 || (Bf.foes || []).indexOf(fa) >= 0;
  }
  SK.hostile = hostile;

  function powerOf(ship) {
    return isPirate(ship) ? (+ship.power || 12) : (+ship._fpower || +ship.power || 12);
  }

  /* a pirate ship has no hull until her first fight: give her one like the player's battles do */
  function ensureHull(p) {
    if (!isPirate(p)) return;
    if (!p._seaMax) p._seaMax = Math.round(52 + (p.power || 12) * 2.2);
    if (!p.maxHull || !p.hull || p.hull > p.maxHull) { p.maxHull = p._seaMax; p.hull = p._seaMax; }
  }

  /* Free to start a fight: alive, not already fighting, and not busy with the player */
  function canFight(st, s) {
    if (!s || s.dead || s._sk) return false;
    if (s.state === 'battle' || s.state === 'sunk') return false;
    if ((s._skipT || 0) > 0) return false;
    if (isPirate(s)) {
      if (s.state !== 'patrol' || (s.cooldown || 0) > 0) return false;
      return true;
    }
    if (s._chasing) return false;
    return true;
  }

  function nearPlayer(st, x, y, rad) {
    const pl = st && st.ship;
    return !!(pl && W.dist(pl.x, pl.y, x, y) <= rad);
  }

  function aimAt(ship, p) {
    const dx = p.x - ship.x, dy = p.y - ship.y;
    const dist = Math.hypot(dx, dy) || 1;
    const bearing = Math.atan2(dy, dx);
    const rel = W.angleDiff(ship.heading, bearing);
    return {
      dist: dist, bearing: bearing, rel: rel,
      inRange: dist <= CFG.RANGE,
      broadside: Math.abs(Math.sin(rel)) >= Math.cos(CFG.ARC),
      side: Math.sin(rel) >= 0 ? 1 : -1
    };
  }

  function rangeFactor(dist) {
    return W.clamp(1.15 - 0.5 * (dist / CFG.RANGE), 0.6, 1);
  }

  function startDuel(st, a, b) {
    ensureHull(a); ensureHull(b);
    if (!isPirate(a) && !isFinite(a.hull)) a.hull = a.maxHull || 100;
    if (!isPirate(b) && !isFinite(b.hull)) b.hull = b.maxHull || 100;
    const duel = { a: a, b: b, t: 0, relA: 0.9 + Math.random() * 1.1, relB: 0.9 + Math.random() * 1.1 };
    a._sk = { duel: duel, foe: b, side: Math.random() < 0.5 ? 1 : -1, wantR: 200 + Math.random() * 150 };
    b._sk = { duel: duel, foe: a, side: Math.random() < 0.5 ? 1 : -1, wantR: 200 + Math.random() * 150 };
    if (!Array.isArray(st._duels)) st._duels = [];
    st._duels.push(duel);
  }

  function endDuel(st, duel, retry) {
    if (!duel || duel.done) return;
    duel.done = true;
    [duel.a, duel.b].forEach(function (s) {
      if (s && s._sk && s._sk.duel === duel) {
        s._sk = null;
        if (!s.dead) s._skipT = Math.max(s._skipT || 0, retry ? 28 : 35);
      }
    });
    const list = st._duels || [];
    const i = list.indexOf(duel);
    if (i >= 0) list.splice(i, 1);
  }

  /* One ship circles her foe, keeping her broadside ready */
  function moveShip(s, foe, dt, wind) {
    const sk = s._sk;
    if (!sk) return;
    const dx = foe.x - s.x, dy = foe.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const toF = Math.atan2(dy, dx);
    const wantR = sk.wantR || 260;
    const radial = W.clamp((d - wantR) / 120, -1, 1);
    const tangent = toF + sk.side * Math.PI / 2;
    let wx = Math.cos(tangent) + Math.cos(toF) * radial;
    let wy = Math.sin(tangent) + Math.sin(toF) * radial;
    /* islands: turn away and switch the side we circle on */
    const probe = 90;
    if (W.World.islandAt(s.x + Math.cos(s.heading) * probe, s.y + Math.sin(s.heading) * probe, 40) ||
        W.World.islandAt(s.x + Math.cos(Math.atan2(wy, wx)) * probe, s.y + Math.sin(Math.atan2(wy, wx)) * probe, 40)) {
      sk.side = -(sk.side || 1);
      wx = Math.cos(toF) * (d > wantR ? 1 : -1) + Math.cos(tangent + Math.PI) * 0.6;
      wy = Math.sin(toF) * (d > wantR ? 1 : -1) + Math.sin(tangent + Math.PI) * 0.6;
    }
    const want = Math.atan2(wy, wx);
    const tr = isPirate(s) ? 1.75 : Math.max(1.4, (s.turnRate || 1.8) * 0.85);
    const turn = tr * dt;
    s.heading = W.normAngle(s.heading + W.clamp(W.angleDiff(s.heading, want), -turn, turn));
    const base = isPirate(s) ? 96 : ((s.maxSpeed || 130) * 0.62);
    const targetSpeed = base * W.Ship.windFactor(s.heading, wind);
    s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 1.5);
    const step = s.speed * dt;
    const nx = s.x + Math.cos(s.heading) * step, ny = s.y + Math.sin(s.heading) * step;
    if (!W.World.islandAt(nx, ny, 18)) {
      s.x = nx; s.y = ny;
    } else {
      const hx = W.World.islandAt(nx, s.y, 18), hy = W.World.islandAt(s.x, ny, 18);
      let slid = false;
      if (!hx) { s.x = nx; slid = true; }
      if (!hy) { s.y = ny; slid = true; }
      s.speed *= slid ? 0.8 : 0.3;
      sk.side = -(sk.side || 1);
    }
    s.x = W.clamp(s.x, 70, W.WORLD.w - 70);
    s.y = W.clamp(s.y, 70, W.WORLD.h - 70);
  }

  /* One ship sinks in a fight between other ships. Her cargo floats where she went down. */
  function sinkShip(st, ship, killer) {
    const cargo = (W.Battle && typeof W.Battle.takeCargo === 'function') ? W.Battle.takeCargo(ship) : null;
    /* only some wrecks leave crates, and they do not stay long, so the sea does not fill up */
    if (cargo && Object.keys(cargo).length && Math.random() < CFG.LOOT_DROP && W.Battle && typeof W.Battle.dropLoot === 'function') {
      const item = W.Battle.dropLoot(st, ship.x, ship.y, cargo);
      if (item) item.life = CFG.LOOT_LIFE;
    }
    const duel = ship._sk && ship._sk.duel;
    if (duel) endDuel(st, duel, false);
    ship._sk = null;
    ship.dead = true; ship.sinkT = 1.4; ship.state = 'sunk'; ship.speed = 0; ship.hot = false;
    if (!isPirate(ship)) { ship._chasing = false; ship.target = null; }
    if (killer && nearPlayer(st, ship.x, ship.y, 1050) && W.UI && typeof W.UI.toast === 'function') {
      W.UI.toast('Sea fight: the ' + killer.name + ' sank the ' + ship.name + '.', 'news', 3200);
    }
  }

  function tryFire(st, duel, s, foe, key) {
    if (!duel || duel.done || foe.dead) return;
    if (duel[key] > 0) return;
    const aim = aimAt(s, foe);
    if (!aim.inRange || !aim.broadside) return;
    duel[key] = CFG.RELOAD * (0.85 + Math.random() * 0.35);
    const px = s.x + Math.cos(s.heading + aim.side * Math.PI / 2) * 32;
    const py = s.y + Math.sin(s.heading + aim.side * Math.PI / 2) * 32;
    const near = nearPlayer(st, s.x, s.y, CFG.VIS);
    if (near && W.Audio && typeof W.Audio.play === 'function') W.Audio.play('cannon');
    if (W.Render && typeof W.Render.shot === 'function') {
      W.Render.shot(px, py, foe.x + (Math.random() - 0.5) * 18, foe.y + (Math.random() - 0.5) * 18);
    }
    const dmg = Math.max(2, Math.round((CFG.DMG_BASE + powerOf(s) * CFG.DMG_POWER + Math.random() * 3) * rangeFactor(aim.dist)));
    foe.hull = Math.max(0, (foe.hull || 0) - dmg);
    if (foe.hull <= 0) sinkShip(st, foe, s);
  }

  function tickDuel(st, duel, dt, wind) {
    const a = duel.a, b = duel.b;
    duel.t += dt;
    if (!a || !b || a.dead || b.dead || !a._sk || !b._sk || a._sk.duel !== duel || b._sk.duel !== duel ||
        !inList(st, a) || !inList(st, b) || a.state === 'battle' || b.state === 'battle') {
      endDuel(st, duel, false);
      return false;
    }
    const d = W.dist(a.x, a.y, b.x, b.y);
    if (d > CFG.BREAK || duel.t > CFG.MAX_T) {
      endDuel(st, duel, true);
      return false;
    }
    duel.relA = Math.max(0, duel.relA - dt);
    duel.relB = Math.max(0, duel.relB - dt);
    moveShip(a, b, dt, wind);
    moveShip(b, a, dt, wind);
    tryFire(st, duel, a, b, 'relA');
    if (duel.done) return false;
    tryFire(st, duel, b, a, 'relB');
    if (duel.done) return false;
    return true;
  }

  /* Look for new fights: nations hostile to each other pair up now and then, and pirates
     raid a trader they meet now and then. Most meetings pass without a fight. */
  function findDuels(st) {
    const duels = Array.isArray(st._duels) ? st._duels : (st._duels = []);
    if (duels.length >= CFG.MAX_DUELS) return;
    const ps = (st.pirates && Array.isArray(st.pirates.list)) ? st.pirates.list : [];
    const ns = (st.nations && Array.isArray(st.nations.list)) ? st.nations.list : [];
    const freeP = [], freeN = [];
    for (let i = 0; i < ps.length; i++) if (canFight(st, ps[i])) freeP.push(ps[i]);
    for (let i = 0; i < ns.length; i++) if (canFight(st, ns[i])) freeN.push(ns[i]);

    /* 1. nations that are hostile to each other, now and then */
    for (let i = 0; i < freeN.length && duels.length < CFG.MAX_DUELS; i++) {
      const a = freeN[i];
      if (!canFight(st, a)) continue;
      let best = null, bestD = Infinity;
      for (let j = 0; j < freeN.length; j++) {
        if (j === i) continue;
        const b = freeN[j];
        if (!canFight(st, b)) continue;
        if (!hostile(a, b)) continue;
        const d = W.dist(a.x, a.y, b.x, b.y);
        if (d < CFG.SIGHT && d < bestD) { bestD = d; best = b; }
      }
      if (best) {
        if (Math.random() < CFG.NATION_CHANCE) startDuel(st, a, best);
        else {
          a._skipT = CFG.NATION_RETRY * (0.7 + Math.random() * 0.6);
          best._skipT = CFG.NATION_RETRY * (0.7 + Math.random() * 0.6);
        }
      }
    }

    /* 2. pirates raid a trader sometimes; a band that passes rolls again later */
    for (let i = 0; i < freeP.length && duels.length < CFG.MAX_DUELS; i++) {
      const p = freeP[i];
      if (!canFight(st, p)) continue;
      let best = null, bestD = Infinity;
      for (let j = 0; j < freeN.length; j++) {
        const n = freeN[j];
        if (!canFight(st, n)) continue;
        if (!hostile(p, n)) continue;
        const d = W.dist(p.x, p.y, n.x, n.y);
        if (d < CFG.SIGHT && d < bestD) { bestD = d; best = n; }
      }
      if (!best) continue;
      if (Math.random() < CFG.PIRATE_CHANCE) startDuel(st, p, best);
      else p._skipT = CFG.PIRATE_RETRY * (0.7 + Math.random() * 0.6);
    }
  }

  SK.update = function (st, dt, wind) {
    if (!st) return;
    const ps = (st.pirates && Array.isArray(st.pirates.list)) ? st.pirates.list : [];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p && p._skipT > 0) p._skipT = Math.max(0, p._skipT - dt);
    }
    const nsAll = (st.nations && Array.isArray(st.nations.list)) ? st.nations.list : [];
    for (let i = 0; i < nsAll.length; i++) {
      const n = nsAll[i];
      if (n && n._skipT > 0) n._skipT = Math.max(0, n._skipT - dt);
    }
    const duels = Array.isArray(st._duels) ? st._duels : (st._duels = []);
    for (let i = duels.length - 1; i >= 0; i--) {
      const duel = duels[i];
      if (!duel) continue;
      const ok = tickDuel(st, duel, dt, wind);
      if (!ok) {
        const k = duels.indexOf(duel);
        if (k >= 0) duels.splice(k, 1);
      }
    }
    st._skT = (st._skT || 0) - dt;
    if (st._skT <= 0) {
      st._skT = CFG.CHECK_EVERY;
      findDuels(st);
    }
  };

  /* read-only view for checks */
  SK.state = function (st) {
    const duels = (st && Array.isArray(st._duels)) ? st._duels : [];
    return {
      count: duels.length,
      duels: duels.map(function (d) {
        return {
          a: d.a && d.a.name, b: d.b && d.b.name,
          aHull: d.a && Math.round(d.a.hull), bHull: d.b && Math.round(d.b.hull),
          aDead: !!(d.a && d.a.dead), bDead: !!(d.b && d.b.dead),
          t: Math.round(d.t)
        };
      })
    };
  };

  /* run beside the pirates and nation ships each sailing frame, without changing main.js */
  if (W.Pirates && typeof W.Pirates.update === 'function' && !W.Pirates._skirmishHook) {
    const origUpdate = W.Pirates.update;
    W.Pirates.update = function (st, dt, wind) {
      const ev = origUpdate.apply(this, arguments);
      try { SK.update(st, dt, wind); } catch (e) {}
      return ev;
    };
    W.Pirates._skirmishHook = true;
  }

  W.Skirmish = SK;
})();
