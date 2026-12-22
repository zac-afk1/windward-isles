/* Windward · naval battles: broadside cannon fire at sea, one ship or a whole band
   Controls follow other sailing games: the crew aims and leads the shot, the guns fire to the beam,
   and pressing Fire while the enemy is not lined up gives the crew the helm to close in or turn.
   A battle can have several enemy ships (a pirate band) and your escorts sail and fire on your side. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const B = { active: false, cb: {} };

  const CFG = {
    RANGE: 520,        /* cannons reach this far */
    ARC: 1.10,         /* a broadside covers this angle either side of abeam (radians): no firing dead ahead or astern */
    RELOAD: 1.9,       /* base seconds between your broadsides */
    E_RELOAD: 2.8,     /* base seconds between enemy broadsides */
    KEEP_MIN: 200,     /* the enemy tries to stay between these distances */
    KEEP_MAX: 330,
    SPEED: 96,         /* enemy speed in a battle */
    TURN: 1.75,        /* enemy turn rate, radians per second */
    MAX_T: 120,        /* a battle ends if it drags on */
    MAX_ENEMIES: 3,    /* most enemy ships in one battle */
    ALLY_RANGE: 640,   /* player ships this close to you join the fight on your side */
    ALLY_RELOAD: 2.9   /* seconds between an escort's broadsides */
  };
  B.CFG = CFG;

  /* cb = { toast(msg, kind, ms), save() } */
  B.init = function (cb) { B.cb = cb || {}; };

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

  /* a full crew loads the guns faster */
  function reloadTime(ship) {
    const mc = ship.maxCrew || W.MAX_CREW;
    return CFG.RELOAD * (1.18 - 0.3 * W.clamp(ship.crew / mc, 0, 1));
  }
  B.reloadTime = reloadTime;

  /* shot damage: strong at close range, weaker near the edge of the range */
  function rangeFactor(dist) {
    return W.clamp(1.15 - 0.5 * (dist / CFG.RANGE), 0.6, 1);
  }

  function aliveEnemies(b) {
    return (b && b.enemies ? b.enemies : []).filter(function (e) { return e && !e.dead && e.hull > 0; });
  }

  function nearestAlive(x, y, list) {
    let best = null, bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.hull <= 0) continue;
      const d = W.dist(x, y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  /* A clear patch of open water at about battle distance from the player ship */
  function findSpot(ship, base, tries, taken) {
    for (let i = 0; i < tries.length; i++) {
      for (let d = 250; d <= 330; d += 40) {
        const a = base + tries[i];
        const x = ship.x + Math.cos(a) * d, y = ship.y + Math.sin(a) * d;
        if (x < 130 || y < 130 || x > W.WORLD.w - 130 || y > W.WORLD.h - 130) continue;
        if (W.World.islandAt(x, y, 60)) continue;
        let clear = true;
        for (let k = 1; k <= 10; k++) {
          if (W.World.islandAt(ship.x + (x - ship.x) * k / 10, ship.y + (y - ship.y) * k / 10, 30)) { clear = false; break; }
        }
        if (!clear) continue;
        for (let t = 0; t < taken.length; t++) {
          if (W.dist(x, y, taken[t].x, taken[t].y) < 110) { clear = false; break; }
        }
        if (clear) return { x: x, y: y };
      }
    }
    return null;
  }

  /* The ships that fight on the player's side: escorts sailing with you and any of your
     ships (route traders and their escorts) close enough to join the fight. */
  function gatherAllies(st) {
    const ship = st.ship;
    const out = [];
    const ships = st.ships || [];
    for (let idx = 0; idx < ships.length; idx++) {
      const s = ships[idx];
      if (!s || idx === st.activeShip) continue;
      let allied = false;
      if (s.stance === 'follow') allied = true;
      else {
        const onRoute = (W.Fleet && typeof W.Fleet.shipRoute === 'function') ? !!W.Fleet.shipRoute(st, idx) : false;
        const escort = (W.Routes && typeof W.Routes.isEscort === 'function') ? W.Routes.isEscort(st, idx) : false;
        if ((onRoute || escort) && isFinite(s.x) && W.dist(s.x, s.y, ship.x, ship.y) < CFG.ALLY_RANGE) allied = true;
      }
      if (allied) {
        out.push({
          idx: idx, ship: s,
          reload: 0.7 + out.length * 0.45,
          reloadMax: CFG.ALLY_RELOAD
        });
      }
    }
    return out;
  }

  /* Start a sea battle with pirate p (and her band): { ok } */
  B.start = function (st, p) {
    const G = W.game;
    const ship = st.ship;

    /* collect the pirate band: the leader p and the ships that sail with her */
    let group = [p];
    if (p.groupId && st.pirates && Array.isArray(st.pirates.list)) {
      const mates = st.pirates.list.filter(function (q) {
        return q === p || (q && q.groupId === p.groupId && !q.dead && q.state !== 'sunk');
      });
      mates.sort(function (a, b) { return (a === p ? -1 : 0) - (b === p ? -1 : 0); });
      group = mates.slice(0, CFG.MAX_ENEMIES);
    }

    const base = Math.atan2(p.y - ship.y, p.x - ship.x);
    const tries = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI];
    const spots = [];
    const enemies = [];
    for (let i = 0; i < group.length; i++) {
      const q = group[i];
      const spot = findSpot(ship, base, tries, spots);
      if (!spot) break;
      spots.push(spot);
      const a = Math.atan2(spot.y - ship.y, spot.x - ship.x);
      q.x = spot.x; q.y = spot.y;
      q.heading = a + Math.PI;
      q.speed = 0;
      q.state = 'battle'; q.hot = true; q.chaseT = 0; q.stuckT = 0; q.wp = null; q.cooldown = 0;
      q.maxHull = Math.round(34 + q.power * 1.6);
      q.hull = q.maxHull;
      q.reload = 1.3 + i * 0.5;
      q._sideIdx = i;
      q._wantR = W.clamp(265 + (i - (group.length - 1) / 2) * 46, CFG.KEEP_MIN, CFG.KEEP_MAX);
      enemies.push(q);
    }
    if (!enemies.length) return { ok: false };

    ship.speed = 0; ship.target = null; ship.route = []; ship.scrapCd = 0;
    st.mark = null;
    G.battle = {
      p: enemies[0], target: enemies[0],
      enemies: enemies,
      allies: gatherAllies(st),
      reload: 0.6, reloadMax: CFG.RELOAD, t: 0, maxT: CFG.MAX_T,
      side: Math.random() < 0.5 ? 1 : -1, shots: 0, eShots: 0,
      queued: false, helm: false, helmWant: 0,
      loot: 0, sunk: 0
    };
    B.active = true;
    W.Audio.play('alarm');
    W.Render.shake(0.4);
    return { ok: true };
  };

  /* Enemy cannons hit the player */
  function enemyFire(st, p, ship, aim) {
    const G = W.game, b = G && G.battle;
    const px = p.x + Math.cos(p.heading + aim.side * Math.PI / 2) * 34;
    const py = p.y + Math.sin(p.heading + aim.side * Math.PI / 2) * 34;
    W.Audio.play('cannon');
    W.Render.shot(px, py, ship.x + (Math.random() - 0.5) * 16, ship.y + (Math.random() - 0.5) * 16);
    W.Render.shake(0.3);
    if (b) b.eShots++;
    const df = W.Upgrades.damageFactor(ship);
    const dmg = Math.max(2, Math.round((4 + p.power * 0.4 + Math.random() * 3) * df * rangeFactor(aim.dist)));
    const before = ship.hull;
    ship.hull = Math.max(8, ship.hull - dmg);
    W.Audio.play('thud');
    if (ship.hull <= 10) lose(st, p, Math.max(1, Math.round(before - ship.hull)));
  }

  /* Sink one enemy ship. When the last one goes down, the battle is won. */
  function sinkEnemy(st, p) {
    const G = W.game, b = G && G.battle;
    if (!b || p.dead) return;
    p.dead = true; p.sinkT = 1.4; p.state = 'sunk'; p.speed = 0; p.hot = false;
    const loot = Math.round(60 + p.power * 9 + Math.random() * 45);
    b.loot += loot;
    b.sunk = (b.sunk || 0) + 1;
    const left = aliveEnemies(b).length;
    if (left > 0) {
      if (B.cb.toast) B.cb.toast('You sank the ' + p.name + '! ' + left + ' enemy ship' + (left > 1 ? 's' : '') + ' still fighting.', 'ok', 2600);
      return;
    }
    win(st, p, b);
  }

  function win(st, p, b) {
    const ship = st.ship;
    const total = b.enemies.length;
    const loot = b.loot || Math.round(60 + p.power * 9);
    ship.gold += loot;
    if (W.Captains && typeof W.Captains.addXp === 'function') W.Captains.addXp(ship, 40 + (total - 1) * 15, st);
    if (W.Factions && typeof W.Factions.addRep === 'function') W.Factions.addRep(st, 'pirates', -5, 'battle', true);
    finish(st, 'win');
    if (B.cb.toast) {
      if (total > 1) B.cb.toast('You sank the whole pirate band! Loot: +' + W.fmt(loot) + ' gold.', 'ok', 4200);
      else B.cb.toast('You sank the ' + p.name + '! Loot: +' + W.fmt(loot) + ' gold.', 'ok', 4200);
    }
  }

  function lose(st, p, hitDmg) {
    const ship = st.ship;
    const b = W.game && W.game.battle;
    const count = b && b.enemies ? b.enemies.length : 1;
    const loss = Math.min(ship.gold, Math.round(40 + p.power * 5 + Math.random() * 30));
    const crewLost = Math.min(Math.max(0, ship.crew - 6), 1 + (Math.random() < 0.5 ? 1 : 0));
    ship.gold -= loss;
    ship.crew = Math.max(6, ship.crew - crewLost);
    ship.hull = Math.max(8, ship.hull);
    const dmg = hitDmg || 0;
    finish(st, 'loss');
    if (B.cb.toast) {
      const foe = count > 1 ? 'The pirate band' : ('The ' + p.name);
      B.cb.toast(foe + ' takes the fight. You lose ' + W.fmt(loss) + ' gold, ' + dmg + ' hull'
        + (crewLost ? ' and ' + crewLost + ' sailor' + (crewLost > 1 ? 's' : '') : '') + '.', 'warn', 4200);
    }
  }

  /* End the battle. A win leaves the sunken ships to fade; any other result lets the living
     enemies go back to patrol. */
  function finish(st, result) {
    const G = W.game;
    const b = G && G.battle;
    const enemies = (b && b.enemies) ? b.enemies : [];
    G.battle = null;
    B.active = false;
    if (result === 'win') {
      if (st.pirates) st.pirates.coopT = W.Pirates.CFG.INTERCEPT_CD;
    } else {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e || e.dead) continue;
        if (W.Pirates && typeof W.Pirates.letGo === 'function') W.Pirates.letGo(st, e);
        e.hull = 0; e.maxHull = 0; e.reload = 0; e.hot = false;
      }
    }
    if (B.cb.save) B.cb.save();
  }

  /* The enemy the crew aims at: in reach on the beam if any, else the nearest, else keep the last one */
  function pickTarget(ship, b) {
    const alive = aliveEnemies(b);
    if (!alive.length) return b.p;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < alive.length; i++) {
      const e = alive[i];
      const a = aimAt(ship, e);
      let score = a.dist;
      if (a.inRange && a.broadside) score -= 10000;
      if (e === b.target) score -= 150;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best || alive[0];
  }

  /* Your broadside: the crew aims at the enemy and leads the shot */
  function doFire(st, aim, p) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    const ship = st.ship;
    if (!p) p = b.p;
    b.reloadMax = reloadTime(ship);
    b.reload = b.reloadMax;
    b.queued = false; b.helm = false;
    b.shots++;
    const guns = W.Upgrades.guns(ship);
    const px = ship.x + Math.cos(ship.heading + aim.side * Math.PI / 2) * 36;
    const py = ship.y + Math.sin(ship.heading + aim.side * Math.PI / 2) * 36;
    W.Audio.play('cannon');
    W.Render.shot(px, py, p.x + (Math.random() - 0.5) * 18, p.y + (Math.random() - 0.5) * 18);
    W.Render.shake(0.25);
    const cb = (ship.cannonBonus || 0);
    const dmg = Math.max(3, Math.round((8 + guns * 3.5 + ship.crew * 0.12 + cb * 1) * (0.8 + Math.random() * 0.4) * rangeFactor(aim.dist)));
    p.hull = Math.max(0, p.hull - dmg);
    if (p.hull <= 0) {
      sinkEnemy(st, p);
      return { ok: true, hit: true, sunk: true, dmg: dmg };
    }
    return { ok: true, hit: true, sunk: false, dmg: dmg };
  }

  /* Fire your broadside. If the enemy is not lined up, the crew takes the helm and fires when ready. */
  B.fire = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    const ship = st.ship;
    const p = pickTarget(ship, b);
    b.p = p; b.target = p;
    const aim = aimAt(ship, p);
    if (aim.inRange && aim.broadside) {
      if (b.reload > 0) {
        b.queued = true;
        if (B.cb.toast) B.cb.toast('The guns are reloading. The crew will fire when they are ready.', 'ok', 1600);
        return { ok: false, why: 'reload', queued: true };
      }
      return doFire(st, aim, p);
    }
    b.queued = true;
    b.helm = true;
    if (B.cb.toast) {
      B.cb.toast(aim.inRange ? 'Helm! Turning to bring the guns to bear…' : 'Helm! Closing in on the ' + p.name + '…', 'warn', 1700);
    }
    return { ok: true, auto: true, why: aim.inRange ? 'arc' : 'range', queued: true };
  };

  /* The player took the helm by hand: stop steering and aiming for them */
  B.cancelAuto = function () {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    b.helm = false; b.queued = false;
  };

  /* Break off from the battle: a parting volley costs some hull, more for every enemy still afloat */
  B.flee = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const ship = st.ship;
    const count = aliveEnemies(b).length || 1;
    const before = ship.hull;
    ship.hull = Math.max(5, ship.hull - Math.round(4 + (count - 1) * 2 + Math.random() * 6));
    const lost = Math.round(before - ship.hull);
    W.Audio.play('cannon');
    finish(st, 'flee');
    if (B.cb.toast) {
      const who = b.enemies.length > 1 ? "the pirate band" : ("the " + b.p.name);
      B.cb.toast('You break away from ' + who + '. Their parting volley costs you ' + lost + ' hull.', 'warn', 4200);
    }
  };

  /* Stop a battle without a result (back to title, new voyage, load) */
  B.abort = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const enemies = b.enemies || [b.p];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.dead) continue;
      e.state = 'patrol'; e.hot = false; e.hull = 0; e.maxHull = 0; e.reload = 0;
      e.cooldown = 10;
    }
    G.battle = null;
    B.active = false;
  };

  /* Escorts fire a broadside at the nearest enemy in reach */
  function allyTick(st, ally, dt) {
    const G = W.game, b = G && G.battle;
    if (!b || !ally || !ally.ship) return;
    ally.reload -= dt;
    if (ally.reload > 0) return;
    const aship = ally.ship;
    const enemies = aliveEnemies(b);
    if (!enemies.length) return;
    const e = nearestAlive(aship.x, aship.y, enemies);
    if (!e) return;
    const dist = W.dist(aship.x, aship.y, e.x, e.y);
    if (dist > CFG.RANGE * 0.96) return;
    ally.reload = ally.reloadMax + Math.random() * 0.7;
    const guns = W.Upgrades.guns(aship);
    const side = 1;
    const px = aship.x + Math.cos(aship.heading + side * Math.PI / 2) * 30;
    const py = aship.y + Math.sin(aship.heading + side * Math.PI / 2) * 30;
    W.Audio.play('cannon');
    W.Render.shot(px, py, e.x + (Math.random() - 0.5) * 18, e.y + (Math.random() - 0.5) * 18);
    const dmg = Math.max(2, Math.round((5 + guns * 2.2 + aship.crew * 0.05) * rangeFactor(dist) * (0.8 + Math.random() * 0.4)));
    e.hull = Math.max(0, e.hull - dmg);
    if (e.hull <= 0) sinkEnemy(st, e);
  }

  /* One frame of the battle (sailing only) */
  B.tick = function (st, dt, wind) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const ship = st.ship;
    b.t += dt;
    if (b.reload > 0) b.reload = Math.max(0, b.reload - dt);

    const target = pickTarget(ship, b);
    b.p = target; b.target = target;

    if (b.t > b.maxT) {
      const many = b.enemies.length > 1;
      const who = many ? 'The pirate band scatters' : ('The ' + target.name + ' breaks off');
      finish(st, 'flee');
      if (B.cb.toast) B.cb.toast(who + ' and slips away into the haze.', 'warn', 3600);
      return;
    }

    /* each enemy circles the player, keeping her broadside ready */
    for (let i = 0; i < b.enemies.length; i++) {
      const p = b.enemies[i];
      if (!p || p.dead) continue;
      const dx = ship.x - p.x, dy = ship.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const toP = Math.atan2(dy, dx);
      const wantR = p._wantR || (CFG.KEEP_MIN + CFG.KEEP_MAX) / 2;
      const radial = W.clamp((d - wantR) / 120, -1, 1);
      const sideSign = ((p._sideIdx % 2 === 0) ? b.side : -b.side) * (p._sideFlip || 1);
      const tangent = toP + sideSign * Math.PI / 2;
      let wx = Math.cos(tangent) + Math.cos(toP) * radial;
      let wy = Math.sin(tangent) + Math.sin(toP) * radial;
      /* islands: turn away and switch the side we circle on */
      const probe = 90;
      if (W.World.islandAt(p.x + Math.cos(p.heading) * probe, p.y + Math.sin(p.heading) * probe, 40) ||
          W.World.islandAt(p.x + Math.cos(Math.atan2(wy, wx)) * probe, p.y + Math.sin(Math.atan2(wy, wx)) * probe, 40)) {
        p._sideFlip = -(p._sideFlip || 1);
        wx = Math.cos(toP) * (d > wantR ? 1 : -1) + Math.cos(tangent + Math.PI) * 0.6;
        wy = Math.sin(toP) * (d > wantR ? 1 : -1) + Math.sin(tangent + Math.PI) * 0.6;
      }
      const want = Math.atan2(wy, wx);
      const turn = CFG.TURN * dt;
      p.heading = W.normAngle(p.heading + W.clamp(W.angleDiff(p.heading, want), -turn, turn));
      const targetSpeed = CFG.SPEED * W.Ship.windFactor(p.heading, wind);
      p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.5);
      const step = p.speed * dt;
      const nx = p.x + Math.cos(p.heading) * step, ny = p.y + Math.sin(p.heading) * step;
      if (!W.World.islandAt(nx, ny, 18)) {
        p.x = nx; p.y = ny;
      } else {
        const hx = W.World.islandAt(nx, p.y, 18), hy = W.World.islandAt(p.x, ny, 18);
        let slid = false;
        if (!hx) { p.x = nx; slid = true; }
        if (!hy) { p.y = ny; slid = true; }
        p.speed *= slid ? 0.8 : 0.3;
        p._sideFlip = -(p._sideFlip || 1);
      }
      p.x = W.clamp(p.x, 70, W.WORLD.w - 70);
      p.y = W.clamp(p.y, 70, W.WORLD.h - 70);
    }

    /* your crew: steer to bring the guns to bear or to close in, then fire when the guns are ready */
    if (b.queued) {
      const aimNow = aimAt(ship, b.target);
      if (aimNow.inRange && aimNow.broadside) {
        b.helm = false;
      } else {
        b.helm = true;
      }
      if (b.helm) {
        let wantH;
        if (aimNow.dist > CFG.RANGE * 0.86) {
          wantH = aimNow.bearing;   /* close in */
        } else {
          /* turn the short way until the enemy sits on the beam */
          const side = Math.sin(W.angleDiff(ship.heading, aimNow.bearing)) >= 0 ? 1 : -1;
          wantH = aimNow.bearing - side * Math.PI / 2;
        }
        b.helmWant = wantH;
        if (ship.target) { ship.target = null; ship.route = []; }
      }
      if (aimNow.inRange && aimNow.broadside && b.reload <= 0) {
        doFire(st, aimNow, b.target);
        if (!G.battle) return;
      }
    }

    /* your escorts fire on the nearest enemy in reach */
    for (let i = 0; i < b.allies.length; i++) {
      allyTick(st, b.allies[i], dt);
      if (!G.battle) return;
    }

    /* enemy fire: every living enemy ship shoots when her broadside bears */
    for (let i = 0; i < b.enemies.length; i++) {
      const p = b.enemies[i];
      if (!p || p.dead) continue;
      p.reload = Math.max(0, (p.reload || 0) - dt);
      if (p.reload <= 0) {
        const eAim = aimAt(p, ship);
        if (eAim.inRange && eAim.broadside) {
          p.reload = CFG.E_RELOAD + Math.random() * 0.6;
          enemyFire(st, p, ship, eAim);
          if (!G.battle) return;
        }
      }
    }
  };

  /* Read-only view for the screen and for checks */
  B.state = function () {
    const G = W.game, b = G && G.battle;
    if (!b) return null;
    const ship = G.state.ship, p = b.p;
    const aim = aimAt(ship, p);
    return {
      enemy: p.name, power: p.power, hull: p.hull, maxHull: p.maxHull,
      reload: b.reload, reloadMax: b.reloadMax, enemyReload: p.reload, t: b.t,
      dist: Math.round(aim.dist), bearing: aim.bearing, inRange: aim.inRange, broadside: aim.broadside,
      queued: !!b.queued, helm: !!b.helm, shots: b.shots, eShots: b.eShots,
      enemies: (b.enemies || []).map(function (e) {
        return { name: e.name, hull: Math.round(e.hull), maxHull: e.maxHull, power: e.power, sunk: !!e.dead };
      }),
      enemyCount: aliveEnemies(b).length,
      allyCount: (b.allies || []).length
    };
  };

  W.Battle = B;
})();
