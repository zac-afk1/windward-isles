/* Windward · captain levels and experience */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = {};
  const THRESH = [0, 100, 250, 500, 900];

  function clampLevel(l) { return Math.max(1, Math.min(5, Math.floor(l || 1))); }

  C.thresholds = THRESH.slice();

  C.levelFromXp = function (xp) {
    xp = Math.max(0, Math.floor(+xp || 0));
    let lvl = 1;
    for (let i = 1; i < THRESH.length; i++) {
      if (xp >= THRESH[i]) lvl = i + 1; else break;
    }
    return clampLevel(lvl);
  };

  C.xpForNext = function (lvl) {
    lvl = clampLevel(lvl);
    if (lvl >= 5) return null;
    return THRESH[lvl];
  };

  C.ensureShip = function (ship) {
    if (!ship) return;
    if (!isFinite(ship.xp)) ship.xp = 0;
    if (!isFinite(ship.captainLevel)) ship.captainLevel = C.levelFromXp(ship.xp);
    ship.captainLevel = clampLevel(ship.captainLevel);
  };

  C.ensureTavern = function () {
    if (!W.Tavern || !W.Tavern.state) return;
    const s = W.Tavern.state;
    if (!s.officerXp || typeof s.officerXp !== 'object') s.officerXp = {};
    if (!s.officerLevel || typeof s.officerLevel !== 'object') s.officerLevel = {};
    W.Tavern.OFFICERS.forEach(function (o) {
      if (!isFinite(s.officerXp[o.id])) s.officerXp[o.id] = 0;
      s.officerLevel[o.id] = C.levelFromXp(s.officerXp[o.id]);
    });
  };

  C.level = function (ship, st) {
    C.ensureShip(ship);
    // A hired officer on the ship's route can lend their level.
    let best = ship.captainLevel || 1;
    if (st && W.Routes && Array.isArray(st.routes)) {
      for (let i = 0; i < st.routes.length; i++) {
        const r = st.routes[i];
        if (r && r.shipIndex === (st.ships || []).indexOf(ship) && r.captain) {
          C.ensureTavern();
          const ol = (W.Tavern && W.Tavern.state && W.Tavern.state.officerLevel) ? W.Tavern.state.officerLevel[r.captain] : null;
          if (isFinite(ol)) best = Math.max(best, clampLevel(ol));
        }
      }
    }
    return clampLevel(best);
  };

  C.addXp = function (target, amount, st) {
    amount = Math.max(0, Math.floor(+amount || 0));
    if (amount <= 0) return 0;
    if (typeof target === 'string') {
      C.ensureTavern();
      if (!W.Tavern || !W.Tavern.state) return 0;
      const s = W.Tavern.state;
      if (!isFinite(s.officerXp[target])) s.officerXp[target] = 0;
      const before = s.officerXp[target];
      s.officerXp[target] += amount;
      s.officerLevel[target] = C.levelFromXp(s.officerXp[target]);
      if (typeof W.Tavern.save === 'function') W.Tavern.save();
      return s.officerXp[target] - before;
    }
    if (target && typeof target === 'object') {
      C.ensureShip(target);
      target.xp += amount;
      const nl = C.levelFromXp(target.xp);
      const old = target.captainLevel || 1;
      target.captainLevel = nl;
      return amount;
    }
    return 0;
  };

  C.fightBonus = function (ship, st) {
    const lvl = C.level(ship, st);
    return (lvl - 1) * 3;
  };

  C.progressText = function (xp) {
    const lvl = C.levelFromXp(xp);
    const next = C.xpForNext(lvl);
    if (next == null) return 'Level ' + lvl + ' (max)';
    const prev = THRESH[lvl - 1] || 0;
    const into = Math.max(0, (xp || 0) - prev);
    const span = Math.max(1, next - prev);
    return 'Level ' + lvl + ' · ' + into + ' / ' + span + ' XP';
  };

  W.Captains = C;
})();