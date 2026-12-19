/* Windward · naval battles: broadside cannon fire at sea */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const B = { active: false, cb: {} };

  const CFG = {
    RANGE: 460,        /* cannons reach this far */
    ARC: 0.52,         /* the enemy must be this close to abeam to hit (radians) */
    RELOAD: 2.1,       /* seconds between your broadsides */
    E_RELOAD: 2.6,     /* seconds between enemy broadsides */
    KEEP_MIN: 190,     /* the enemy tries to stay between these distances */
    KEEP_MAX: 300,
    SPEED: 94,         /* enemy speed in a battle */
    TURN: 1.7,         /* enemy turn rate, radians per second */
    MAX_T: 120         /* a battle ends if it drags on */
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

  /* Start a sea battle with pirate p: { ok } */
  B.start = function (st, p) {
    const G = W.game;
    const ship = st.ship;
    const base = Math.atan2(p.y - ship.y, p.x - ship.x);
    const tries = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI];
    let spot = null;
    for (let i = 0; i < tries.length && !spot; i++) {
      for (let d = 250; d <= 330 && !spot; d += 40) {
        const a = base + tries[i];
        const x = ship.x + Math.cos(a) * d, y = ship.y + Math.sin(a) * d;
        if (x < 130 || y < 130 || x > W.WORLD.w - 130 || y > W.WORLD.h - 130) continue;
        if (W.World.islandAt(x, y, 60)) continue;
        let clear = true;
        for (let k = 1; k <= 10; k++) {
          if (W.World.islandAt(ship.x + (x - ship.x) * k / 10, ship.y + (y - ship.y) * k / 10, 30)) { clear = false; break; }
        }
        if (clear) spot = { x: x, y: y };
      }
    }
    if (!spot) return { ok: false };

    p.x = spot.x; p.y = spot.y;
    p.heading = base + Math.PI;
    p.speed = 0;
    p.state = 'battle'; p.hot = true; p.chaseT = 0; p.stuckT = 0; p.wp = null; p.cooldown = 0;
    p.maxHull = Math.round(34 + p.power * 1.6);
    p.hull = p.maxHull;
    p.reload = 1.3;

    ship.speed = 0; ship.target = null; ship.route = []; ship.scrapCd = 0;
    st.mark = null;
    G.battle = {
      p: p, reload: 0.7, t: 0, maxT: CFG.MAX_T,
      side: Math.random() < 0.5 ? 1 : -1, shots: 0, eShots: 0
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
    const dmg = Math.max(2, Math.round((4 + p.power * 0.4 + Math.random() * 3) * df));
    const before = ship.hull;
    ship.hull = Math.max(8, ship.hull - dmg);
    W.Audio.play('thud');
    if (ship.hull <= 10) lose(st, p, Math.max(1, Math.round(before - ship.hull)));
  }

  function win(st, p) {
    const ship = st.ship;
    const loot = Math.round(60 + p.power * 9 + Math.random() * 45);
    ship.gold += loot;
    p.dead = true; p.sinkT = 1.4; p.state = 'sunk'; p.speed = 0; p.hot = false;
    finish(st, p, 'win');
    if (B.cb.toast) B.cb.toast('You sank the ' + p.name + '! Loot: +' + W.fmt(loot) + ' gold.', 'ok', 4200);
  }

  function lose(st, p, hitDmg) {
    const ship = st.ship;
    const loss = Math.min(ship.gold, Math.round(40 + p.power * 5 + Math.random() * 30));
    const crewLost = Math.min(Math.max(0, ship.crew - 6), 1 + (Math.random() < 0.5 ? 1 : 0));
    ship.gold -= loss;
    ship.crew = Math.max(6, ship.crew - crewLost);
    ship.hull = Math.max(8, ship.hull);
    const dmg = hitDmg || 0;
    finish(st, p, 'loss');
    if (B.cb.toast) {
      B.cb.toast('The ' + p.name + ' takes the fight. You lose ' + W.fmt(loss) + ' gold, ' + dmg + ' hull'
        + (crewLost ? ' and ' + crewLost + ' sailor' + (crewLost > 1 ? 's' : '') : '') + '.', 'warn', 4200);
    }
  }

  function finish(st, p, result) {
    W.game.battle = null;
    B.active = false;
    if (result === 'win') {
      st.pirates.coopT = W.Pirates.CFG.INTERCEPT_CD;
    } else {
      W.Pirates.letGo(st, p);
      p.hull = 0; p.maxHull = 0; p.reload = 0; p.state = 'patrol'; p.hot = false;
    }
    if (B.cb.save) B.cb.save();
  }

  /* Fire your broadside at the enemy */
  B.fire = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    const ship = st.ship, p = b.p;
    if (b.reload > 0) { W.Audio.play('deny'); return { ok: false, why: 'reload' }; }
    const aim = aimAt(ship, p);
    if (!aim.inRange) {
      W.Audio.play('deny');
      if (B.cb.toast) B.cb.toast('Too far to hit. Sail closer to the ' + p.name + '.', 'warn', 1800);
      return { ok: false, why: 'range' };
    }
    if (!aim.broadside) {
      W.Audio.play('deny');
      if (B.cb.toast) B.cb.toast('Turn your side to the enemy, then fire!', 'warn', 1800);
      return { ok: false, why: 'arc' };
    }
    b.reload = CFG.RELOAD;
    b.shots++;
    const guns = W.Upgrades.guns(ship);
    const px = ship.x + Math.cos(ship.heading + aim.side * Math.PI / 2) * 36;
    const py = ship.y + Math.sin(ship.heading + aim.side * Math.PI / 2) * 36;
    W.Audio.play('cannon');
    W.Render.shot(px, py, p.x + (Math.random() - 0.5) * 20, p.y + (Math.random() - 0.5) * 20);
    W.Render.shake(0.25);
    const dmg = Math.max(3, Math.round((8 + guns * 3.5 + ship.crew * 0.12) * (0.8 + Math.random() * 0.4)));
    p.hull = Math.max(0, p.hull - dmg);
    if (p.hull <= 0) {
      win(st, p);
      return { ok: true, hit: true, sunk: true, dmg: dmg };
    }
    return { ok: true, hit: true, sunk: false, dmg: dmg };
  };

  /* Break off from the battle: a parting volley costs some hull */
  B.flee = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const ship = st.ship, p = b.p;
    const before = ship.hull;
    ship.hull = Math.max(5, ship.hull - Math.round(4 + Math.random() * 6));
    const lost = Math.round(before - ship.hull);
    W.Audio.play('cannon');
    finish(st, p, 'flee');
    if (B.cb.toast) B.cb.toast('You break away from the ' + p.name + '. Her parting volley costs you ' + lost + ' hull.', 'warn', 4200);
  };

  /* Stop a battle without a result (back to title, new voyage, load) */
  B.abort = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const p = b.p;
    p.state = 'patrol'; p.hot = false; p.hull = 0; p.maxHull = 0; p.reload = 0;
    p.cooldown = 10;
    G.battle = null;
    B.active = false;
  };

  /* One frame of the battle (sailing only) */
  B.tick = function (st, dt, wind) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const ship = st.ship, p = b.p;
    b.t += dt;
    if (b.reload > 0) b.reload = Math.max(0, b.reload - dt);
    if (b.t > b.maxT) {
      finish(st, p, 'flee');
      if (B.cb.toast) B.cb.toast('The ' + p.name + ' breaks off and slips away into the haze.', 'warn', 3600);
      return;
    }

    /* the enemy circles the player, keeping her broadside ready */
    const dx = ship.x - p.x, dy = ship.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const toP = Math.atan2(dy, dx);
    const wantR = (CFG.KEEP_MIN + CFG.KEEP_MAX) / 2;
    const radial = W.clamp((d - wantR) / 120, -1, 1);
    const tangent = toP + b.side * Math.PI / 2;
    let wx = Math.cos(tangent) + Math.cos(toP) * radial;
    let wy = Math.sin(tangent) + Math.sin(toP) * radial;
    /* islands: turn away and switch the side we circle on */
    const probe = 90;
    if (W.World.islandAt(p.x + Math.cos(p.heading) * probe, p.y + Math.sin(p.heading) * probe, 40) ||
        W.World.islandAt(p.x + Math.cos(Math.atan2(wy, wx)) * probe, p.y + Math.sin(Math.atan2(wy, wx)) * probe, 40)) {
      b.side = -b.side;
      wx = Math.cos(toP) * (d > wantR ? 1 : -1) + Math.cos(tangent + Math.PI) * 0.6;
      wy = Math.sin(toP) * (d > wantR ? 1 : -1) + Math.sin(tangent + Math.PI) * 0.6;
    }
    const want = Math.atan2(wy, wx);
    const turn = CFG.TURN * dt;
    p.heading = W.normAngle(p.heading + W.clamp(W.angleDiff(p.heading, want), -turn, turn));
    const target = CFG.SPEED * W.Ship.windFactor(p.heading, wind);
    p.speed += (target - p.speed) * Math.min(1, dt * 1.5);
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
      b.side = -b.side;
    }
    p.x = W.clamp(p.x, 70, W.WORLD.w - 70);
    p.y = W.clamp(p.y, 70, W.WORLD.h - 70);

    /* enemy fire */
    p.reload = Math.max(0, (p.reload || 0) - dt);
    if (!G.battle) return;
    if (p.reload <= 0) {
      const eAim = aimAt(p, ship);
      if (eAim.inRange && eAim.broadside) {
        p.reload = CFG.E_RELOAD + Math.random() * 0.6;
        enemyFire(st, p, ship, eAim);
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
      reload: b.reload, enemyReload: p.reload, t: b.t,
      dist: Math.round(aim.dist), inRange: aim.inRange, broadside: aim.broadside,
      shots: b.shots, eShots: b.eShots
    };
  };

  W.Battle = B;
})();
