/* Windward · autonomous fighting ships */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const A = {};

  A.ensureState = function (st) {
    if (!st || !Array.isArray(st.ships)) return;
    st.ships.forEach(function (ship) {
      if (!ship) return;
      if (!Array.isArray(ship.fightLog)) ship.fightLog = [];
      if (typeof ship.stance !== 'string') ship.stance = '';
      if (!isFinite(ship.escortRouteId)) ship.escortRouteId = 0;
      if (!isFinite(ship.autonomousCd)) ship.autonomousCd = 0;
    });
  };

  A.setStance = function (ship, stance, targetId) {
    if (!ship) return { ok: false, msg: 'No ship.' };
    ship.stance = stance || '';
    ship.escortRouteId = targetId || 0;
    if (ship.stance) ship.fightLog = ship.fightLog || [];
    return { ok: true, msg: 'Stance set.' };
  };

  A.clearStance = function (ship) {
    if (!ship) return;
    ship.stance = '';
    ship.escortRouteId = 0;
  };

  A.update = function (st, dt) {
    if (!st) return;
    A.ensureState(st);
    const activeIdx = st.activeShip;
    st.ships.forEach(function (ship, idx) {
      if (!ship || idx === activeIdx) return;
      // A ship cannot be in two places at once.
      const onRoute = !!(W.Fleet && typeof W.Fleet.shipRoute === 'function' ? W.Fleet.shipRoute(st, idx) : null);
      if (onRoute) { ship.stance = ''; ship.escortRouteId = 0; return; }
      const isEscort = !!(W.Routes && typeof W.Routes.isEscort === 'function' && W.Routes.isEscort(st, idx));
      if (isEscort) return;
      if (!ship.stance) return;
      if ((ship.autonomousCd || 0) > 0) { ship.autonomousCd -= dt; return; }
      // Trigger a fight now and then.
      const pirate = { name: 'Sea Wolf', power: 11 + Math.floor(Math.random() * 9) };
      const res = (W.Combat && typeof W.Combat.fightShip === 'function') ? W.Combat.fightShip(ship, pirate, st, Math.random) : { msg: 'No fight.' };
      const line = (ship.stance === 'patrol' ? 'Patrol' : ship.stance === 'hunt' ? 'Hunt' : 'Escort') + ': ' + res.msg;
      ship.fightLog.unshift(line);
      if (ship.fightLog.length > 6) ship.fightLog = ship.fightLog.slice(0, 6);
      ship.autonomousCd = 25 + Math.random() * 20;
    });
  };

  W.Autonomous = A;
})();