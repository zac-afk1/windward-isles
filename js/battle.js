/* Windward · naval battle: turn-based broadside duel */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const B = {};

  B.CFG = { RANGE: 260, ARC: 0.42, RELOAD: 2.4, ENEMY_RELOAD: 3.6 };

  let state = null;

  B.state = function () { return state; };

  function hullOf(ship) {
    return { hull: ship.hull, maxHull: ship.maxHull, name: ship.name || ship.type, ship: ship };
  }

  B.begin = function (st, enemyShips, opts) {
    opts = opts || {};
    const enemies = (Array.isArray(enemyShips) ? enemyShips : [enemyShips]).filter(Boolean);
    state = {
      st: st,
      player: hullOf(st.ship),
      enemies: enemies.map(function (s) { return hullOf(s); }),
      activeEnemy: 0,
      reload: 0,
      enemyReload: B.CFG.ENEMY_RELOAD,
      inRange: false,
      broadside: false,
      bearing: 0,
      log: [],
      phase: 'fight',
      reward: opts.reward || null,
      onWin: opts.onWin || null,
      onLose: opts.onLose || null,
      group: !!opts.group
    };
    st.battle = state;
    st.mode = 'battle';
    B.log('Battle stations! ' + enemies.length + ' enemy ship' + (enemies.length === 1 ? '' : 's') + ' ahead.');
    return state;
  };

  B.log = function (msg) { if (state) state.log.push(msg); };

  B.currentEnemy = function () {
    if (!state) return null;
    // pick first alive enemy
    for (let i = 0; i < state.enemies.length; i++) {
      if (state.enemies[i].hull > 0) return state.enemies[i];
    }
    return state.enemies[0] || null;
  };

  B.allEnemiesDead = function () {
    if (!state) return false;
    return state.enemies.every(function (e) { return e.hull <= 0; });
  };

  B.update = function (st, dt) {
    if (!state || state.phase !== 'fight') return;
    const ship = st.ship;
    const e = B.currentEnemy();
    if (!e || !e.ship) return;
    state.reload = Math.max(0, state.reload - dt);
    state.enemyReload = Math.max(0, state.enemyReload - dt);

    /* geometry */
    const dx = e.ship.x - ship.x, dy = e.ship.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const bearing = Math.atan2(dy, dx);
    state.bearing = bearing;
    state.inRange = dist <= B.CFG.RANGE;
    const side = Math.sin(W.angleDiff(ship.heading, bearing));
    state.broadside = Math.abs(side) >= Math.sin(B.CFG.ARC);

    /* enemy fire */
    if (state.enemyReload <= 0 && state.inRange) {
      state.enemyReload = B.CFG.ENEMY_RELOAD;
      const dmg = 6 + Math.floor(Math.random() * 8);
      ship.hull = Math.max(0, ship.hull - dmg);
      B.log('Enemy fires for ' + dmg + '.');
      W.Render.shake(0.18);
      if (ship.hull <= 0) B.lose(st);
    }

    /* win check */
    if (B.allEnemiesDead()) B.win(st);
  };

  B.fire = function (st) {
    if (!state || state.phase !== 'fight') return;
    if (state.reload > 0) { B.log('Guns reloading…'); return; }
    const e = B.currentEnemy();
    if (!e || !e.ship) return;
    state.reload = B.CFG.RELOAD;
    const inArc = state.inRange && state.broadside;
    const dmg = inArc ? (12 + Math.floor(Math.random() * 10)) : (3 + Math.floor(Math.random() * 4));
    e.hull = Math.max(0, e.hull - dmg);
    e.ship.hull = e.hull;
    B.log((inArc ? 'Broadside hits for ' : 'Glancing shot for ') + dmg + '.');
    W.Render.shot(shipCenter(st.ship), shipCenter(e.ship));
    W.Render.shake(0.12);
    if (e.hull <= 0) {
      B.log(e.name + ' sinks!');
      if (e.ship) e.ship.dead = true;
      // reward
      if (state.reward) { /* optional per-kill */ }
    }
    if (B.allEnemiesDead()) B.win(st);
  };

  function shipCenter(s) { return { x: s.x, y: s.y }; }

  B.win = function (st) {
    if (!state || state.phase !== 'fight') return;
    state.phase = 'win';
    st.mode = 'sailing';
    st.battle = null;
    const reward = state.reward;
    if (reward) {
      st.ship.gold = (st.ship.gold || 0) + (reward.gold || 0);
      if (reward.rep) st.rep = (st.rep || 0) + reward.rep;
    }
    if (typeof state.onWin === 'function') state.onWin(st);
    W.UI.toast('Victory! ' + (reward && reward.msg ? reward.msg : 'The enemy is sunk.'));
    state = null;
  };

  B.lose = function (st) {
    if (!state || state.phase !== 'fight') return;
    state.phase = 'lose';
    st.mode = 'sailing';
    st.battle = null;
    if (typeof state.onLose === 'function') state.onLose(st);
    W.UI.toast('Your ship is lost…');
    state = null;
  };

  B.flee = function (st) {
    if (!state) return;
    state.phase = 'flee';
    st.mode = 'sailing';
    st.battle = null;
    W.UI.toast('You break off the engagement.');
    state = null;
  };

  W.Battle = B;
})();
