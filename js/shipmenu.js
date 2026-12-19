/* Windward · your ship: a full list of ship details, open at any time */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = { open: false, els: null, fromSailing: false };

  S.init = function () {
    if (S.els) return;
    S.els = {
      screen: document.getElementById('ship-screen'),
      body: document.getElementById('ship-body'),
      close: document.getElementById('ship-close'),
      btn: document.getElementById('btn-ship'),
      btnM: document.getElementById('m-ship')
    };
    if (!S.els.screen) return;
    if (S.els.btn) S.els.btn.addEventListener('click', function () { W.Audio.play('click'); S.show(); });
    if (S.els.btnM) S.els.btnM.addEventListener('click', function () { W.Audio.play('click'); S.show(); });
    if (S.els.close) S.els.close.addEventListener('click', function () { S.hide(); });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && S.open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        S.hide();
        return;
      }
      if ((e.key === 'v' || e.key === 'V') && !S.open) {
        const G = W.game;
        if (G && G.state && (G.mode === 'sailing' || G.mode === 'market') && !G.encounter) S.show();
      }
    }, true);
  };

  S.show = function () {
    const G = W.game;
    if (!G || !G.state || S.open || !S.els) return;
    if (G.mode !== 'sailing' && G.mode !== 'market') return;
    if (G.encounter) return;
    S.open = true;
    if (G.mode === 'sailing') {
      S.fromSailing = true;
      G.paused = true;
    } else {
      S.fromSailing = false;
    }
    S.render();
    S.els.screen.classList.remove('hidden');
  };

  S.hide = function (silent) {
    if (!S.open || !S.els) return;
    S.open = false;
    S.els.screen.classList.add('hidden');
    if (S.fromSailing && W.game && !W.SeaMap.state().open) W.game.paused = false;
    S.fromSailing = false;
    if (!silent) W.Audio.play('click');
  };

  function stat(label, value) {
    return '<div class="sh-stat"><span>' + label + '</span><b>' + value + '</b></div>';
  }

  S.render = function () {
    const G = W.game, st = G.state, ship = st.ship;
    const knots = function (v) { return (Math.max(0, v) / 12).toFixed(1) + ' kn'; };
    const sailUp = 1 + 0.06 * W.Upgrades.levelOf(ship, 'sails');
    const hullF = ship.hull < 25 ? 0.72 : 1;
    const baseSpeed = ship.maxSpeed || ship.baseSpeed || W.Ship.MAX_SPEED;
    const top = baseSpeed * W.Ship.windFactor(ship.heading, st.wind) * W.Ship.crewFactor(ship) * sailUp * hullF;
    const used = W.Ship.cargoUsed(ship);

    let cargo = '';
    W.GOODS.forEach(function (g) {
      const n = ship.cargo[g.id] || 0;
      if (n > 0) {
        const avg = W.Ship.costOf(ship, g.id);
        cargo += '<li><span class="sh-ic">' + g.icon + '</span><span class="sh-gn">' + g.name + '</span>'
          + (avg != null ? '<span class="sh-paid">paid ' + avg.toFixed(1) + ' avg</span>' : '')
          + '<b>' + n + '</b></li>';
      }
    });
    if (!cargo) cargo = '<li class="sh-empty">The hold is empty.</li>';

    let ups = '';
    W.Upgrades.LIST.forEach(function (def) {
      const lvl = W.Upgrades.levelOf(ship, def.id);
      ups += '<li><span class="sh-un">' + def.name + '</span><b>' + lvl + ' / ' + def.max + '</b></li>';
    });

    const mood = W.Ship.windMood(ship.heading, st.wind);
    const windTxt = mood === 'fair' ? 'Fair' : mood === 'against' ? 'Against' : 'Steady';
    const where = st.docked ? 'In port, ' + W.Ports.byId[st.docked].name
      : (G.nearPort ? 'At sea, near ' + G.nearPort.name : 'At sea');
    const guns = W.Upgrades.guns(ship);

    S.els.body.innerHTML =
      '<div class="sh-grid">'
      + stat('Gold', W.fmt(ship.gold))
      + stat('Hull', Math.round(ship.hull) + ' / ' + ship.maxHull)
      + stat('Crew', ship.crew + ' / ' + ship.maxCrew)
      + stat('Cargo hold', used + ' / ' + ship.cap)
      + stat('Sails', ship.sail >= 1 ? 'Full sail' : 'Half sail')
      + stat('Wind', windTxt)
      + stat('Speed now', knots(ship.speed))
      + stat('Best speed in this wind', knots(top * (ship.sail >= 1 ? 1 : 0.5)))
      + stat('Cannons', guns ? guns + ' gun upgrade' + (guns > 1 ? 's' : '') : 'None')
      + stat('Where', where)
      + '</div>'
      + '<h3 class="sh-h">Cargo in the hold</h3><ul class="sh-cargo">' + cargo + '</ul>'
      + '<h3 class="sh-h">Upgrades</h3><ul class="sh-ups">' + ups + '</ul>';
  };

  W.ShipMenu = S;
})();
