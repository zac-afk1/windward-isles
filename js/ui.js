/* Windward · DOM user interface: HUD, title, menu, help, market */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const UI = { handlers: {}, helpFrom: 'title', flashGood: null, lastTradeT: 0 };
  const els = {};
  const $ = function (id) { return document.getElementById(id); };

  UI.init = function (handlers) {
    UI.handlers = handlers;

    ['hud', 'gold-val', 'cargo-val', 'date-val', 'hull-fill', 'crew-fill', 'hull-val', 'crew-val',
      'btn-mute', 'btn-menu', 'btn-sail', 'btn-trade', 'wind-arrow', 'wind-state', 'hint-bar', 'toast',
      'title-screen', 'menu-screen', 'help-screen', 'market-screen', 'btn-continue', 'btn-new', 'btn-help',
      'menu-resume', 'menu-save', 'menu-help', 'menu-new', 'menu-title', 'help-close',
      'market-list', 'm-gold', 'm-cargo', 'm-port', 'm-nation', 'm-flag', 'm-rumour', 'm-close', 'm-leave', 'm-hint',
      'tab-market', 'tab-ship', 'mtab-market', 'mtab-ship', 's-hull', 's-crew', 's-sail', 'btn-repair10', 'btn-repairfull',
      'btn-hire1', 'btn-hire5', 'btn-sailtab',
      'encounter-screen', 'enc-sub', 'enc-vs', 'enc-fight', 'enc-flee', 'enc-pay'
    ].forEach(function (id) {
      els[id] = $(id);
      if (!els[id]) { try { console.warn('Windward: missing element #' + id); } catch (e) {} }
    });

    /* title */
    els['btn-new'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click'); UI.handlers.newGame();
    });
    els['btn-continue'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click'); UI.handlers.continueGame();
    });
    els['btn-help'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click'); UI.openHelp('title');
    });
    els['help-close'].addEventListener('click', function () {
      W.Audio.play('click'); UI.closeHelp();
    });

    /* hud */
    els['btn-mute'].addEventListener('click', function () {
      W.Audio.init();
      const m = W.Audio.toggleMute();
      UI.setMuteIcon(m);
      if (!m) W.Audio.play('click');
    });
    els['btn-menu'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.openMenu();
    });
    els['btn-sail'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.toggleSail();
    });
    els['btn-trade'].addEventListener('click', function () {
      UI.handlers.tradeButton();
    });

    /* menu */
    els['menu-resume'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.resume();
    });
    els['menu-save'].addEventListener('click', function () {
      W.Audio.init(); UI.handlers.save();
    });
    els['menu-help'].addEventListener('click', function () {
      W.Audio.play('click'); UI.openHelp('menu');
    });
    els['menu-new'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.newFromMenu();
    });
    els['menu-title'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.toTitle();
    });

    /* market */
    els['m-close'].addEventListener('click', function () { UI.handlers.leavePort(); });
    els['m-leave'].addEventListener('click', function () { UI.handlers.leavePort(); });
    els['market-list'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-a]') : null;
      if (!btn || btn.disabled) return;
      const row = btn.closest('.m-row');
      if (!row) return;
      UI.flashGood = row.getAttribute('data-good');
      UI.handlers.trade(row.getAttribute('data-good'), btn.getAttribute('data-a'));
    });
    els['mtab-market'].addEventListener('click', function () { W.Audio.play('click'); UI.switchTab('market'); });
    els['mtab-ship'].addEventListener('click', function () { W.Audio.play('click'); UI.switchTab('ship'); });
    els['btn-repair10'].addEventListener('click', function () { UI.handlers.repair(10); });
    els['btn-repairfull'].addEventListener('click', function () { UI.handlers.repair('full'); });
    els['btn-hire1'].addEventListener('click', function () { UI.handlers.hire(1); });
    els['btn-hire5'].addEventListener('click', function () { UI.handlers.hire(5); });
    els['btn-sailtab'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.toggleSail(); UI.refreshMarket(UI.stateRef);
    });

    /* pirate encounter */
    ['fight', 'flee', 'pay'].forEach(function (choice) {
      els['enc-' + choice].addEventListener('click', function () {
        W.Audio.play('click');
        UI.handlers.encounter(choice);
      });
    });
  };

  UI.setMuteIcon = function (muted) {
    if (!els['btn-mute']) return;
    els['btn-mute'].classList.toggle('muted', !!muted);
    els['btn-mute'].setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  };

  /* ---------- toast ---------- */
  let toastTimer = null;
  UI.marketOpen = false;
  UI.toast = function (msg, kind, ms) {
    if (!els.toast) return;
    const base = (kind || '') + (UI.marketOpen ? ' at-bottom' : '');
    els.toast.textContent = msg;
    els.toast.className = 'show ' + base;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.className = base;
    }, ms || (kind === 'news' ? 4500 : 2300));
  };

  /* ---------- screens ---------- */
  UI.showTitle = function (hasSave) {
    els['title-screen'].classList.remove('hidden');
    els['hud'].classList.add('hidden');
    els['market-screen'].classList.add('hidden');
    els['menu-screen'].classList.add('hidden');
    els['help-screen'].classList.add('hidden');
    els['encounter-screen'].classList.add('hidden');
    els['btn-continue'].classList.toggle('hidden', !hasSave);
  };

  UI.showGame = function () {
    els['title-screen'].classList.add('hidden');
    els['help-screen'].classList.add('hidden');
    els['hud'].classList.remove('hidden');
  };

  UI.showMenu = function () { els['menu-screen'].classList.remove('hidden'); };
  UI.hideMenu = function () { els['menu-screen'].classList.add('hidden'); };

  UI.openHelp = function (from) {
    UI.helpFrom = from || 'title';
    els['menu-screen'].classList.add('hidden');
    els['help-screen'].classList.remove('hidden');
  };
  UI.closeHelp = function () {
    els['help-screen'].classList.add('hidden');
    if (UI.helpFrom === 'menu') els['menu-screen'].classList.remove('hidden');
  };

  UI.showHint = function (text) {
    els['hint-bar'].textContent = text;
    els['hint-bar'].classList.remove('fade');
  };
  UI.hideHint = function () { els['hint-bar'].classList.add('fade'); };

  /* ---------- pirate encounter ---------- */
  UI.openEncounter = function (p, demand, ship) {
    clearTimeout(toastTimer);
    if (els.toast) els.toast.className = '';
    els['enc-sub'].textContent = 'The ' + p.name + ' has caught your ship at sea. What will you do, Captain?';
    els['enc-vs'].innerHTML =
      '<div class="enc-side"><span>Your crew</span><b>' + ship.crew + '</b><small>hull ' + Math.round(ship.hull) + '</small></div>'
      + '<div class="enc-mid">vs</div>'
      + '<div class="enc-side"><span>Their crew</span><b>' + p.power + '</b><small>' + p.name + '</small></div>';
    if (demand > 0) {
      els['enc-pay'].classList.remove('hidden');
      els['enc-pay'].textContent = 'Pay ' + W.fmt(demand) + ' gold';
    } else {
      els['enc-pay'].classList.add('hidden');
    }
    els['encounter-screen'].classList.remove('hidden');
  };
  UI.closeEncounter = function () { els['encounter-screen'].classList.add('hidden'); };

  /* ---------- market ---------- */
  UI.openMarket = function (port, st) {
    UI.stateRef = st;
    els['m-port'].textContent = port.name;
    els['m-nation'].textContent = W.NATIONS[port.nation].name + ' port';
    els['m-hint'].textContent = port.blurb + ' Each tap trades at once.';
    els['m-flag'].innerHTML = W.Render.flagSVG(port.nation);
    UI.marketOpen = true;
    if (els.toast) els.toast.classList.add('at-bottom');
    UI.switchTab('market');
    els['market-list'].parentElement.scrollTop = 0;
    UI.refreshMarket(st);
    els['market-screen'].classList.remove('hidden');
  };

  UI.closeMarket = function () {
    els['market-screen'].classList.add('hidden');
    UI.marketOpen = false;
    if (els.toast) els.toast.classList.remove('at-bottom');
  };

  UI.switchTab = function (tab) {
    els['mtab-market'].classList.toggle('active', tab === 'market');
    els['mtab-ship'].classList.toggle('active', tab === 'ship');
    els['mtab-market'].setAttribute('aria-selected', tab === 'market' ? 'true' : 'false');
    els['mtab-ship'].setAttribute('aria-selected', tab === 'ship' ? 'true' : 'false');
    const panes = document.querySelectorAll('.m-pane');
    for (let i = 0; i < panes.length; i++) panes[i].classList.add('hidden');
    $(tab === 'market' ? 'tab-market' : 'tab-ship').classList.remove('hidden');
    const body = document.querySelector('.m-body');
    if (body) body.scrollTop = 0;
  };

  UI.refreshMarket = function (st) {
    if (!st || !st.docked) return;
    const port = W.Ports.byId[st.docked];
    if (!port) return;
    const ship = st.ship;
    const m = st.markets[port.id];

    els['m-gold'].textContent = W.fmt(ship.gold);
    els['m-cargo'].textContent = W.Ship.cargoUsed(ship) + ' / ' + ship.cap;
    const news = st.news && st.news[0];
    els['m-rumour'].textContent = news ? news.text : 'A calm season for trade.';

    let html = '';
    W.GOODS.forEach(function (g) {
      const ps = m[g.id];
      const price = W.Econ.priceOf(ps, g);
      const owned = ship.cargo[g.id] || 0;
      const verdict = W.Econ.verdict(price, g);
      let tag;
      if (ps.role === 'produce') tag = '<small class="tag-prod">Produced here · cheap</small>';
      else if (ps.role === 'demand') tag = '<small class="tag-dem">Wanted here · pays well</small>';
      else tag = '<small class="tag-none">Fair trade</small>';
      const free = W.Ship.cargoFree(ship);
      const canBuy = free >= 1 && ship.gold >= price && ps.stock >= 6;

      html += '<div class="m-row" data-good="' + g.id + '">'
        + '<div class="m-info">'
        + '<span class="m-ic">' + g.icon + '</span>'
        + '<div class="m-nm"><b>' + g.name + '</b>' + tag + '</div>'
        + '<div class="m-pr"><b>' + price + '</b><small class="' + verdict + '">' + (verdict === 'fair' ? 'fair price' : verdict) + '</small></div>'
        + '</div>'
        + '<div class="m-info2"><span>Market stock <b>' + Math.floor(ps.stock) + '</b></span><span>In your hold <b>' + owned + '</b></span></div>'
        + '<div class="m-btns">'
        + '<button class="tb buy" data-a="buy1"' + (canBuy ? '' : ' disabled') + '>Buy 1</button>'
        + '<button class="tb buy" data-a="buy10"' + (canBuy ? '' : ' disabled') + '>Buy 10</button>'
        + '<button class="tb sell" data-a="sell1"' + (owned >= 1 ? '' : ' disabled') + '>Sell 1</button>'
        + '<button class="tb sell" data-a="sell10"' + (owned >= 1 ? '' : ' disabled') + '>Sell 10</button>'
        + '</div></div>';
    });
    els['market-list'].innerHTML = html;

    const flash = UI.flashGood;
    UI.flashGood = null;
    if (flash) {
      const row = els['market-list'].querySelector('.m-row[data-good="' + flash + '"]');
      if (row) {
        row.classList.add('flash');
        setTimeout(function () { row.classList.remove('flash'); }, 520);
      }
    }

    /* ship tab */
    els['s-hull'].textContent = Math.round(ship.hull) + ' / ' + ship.maxHull;
    els['s-crew'].textContent = ship.crew + ' / ' + ship.maxCrew;
    els['s-sail'].textContent = ship.sail >= 1 ? 'Full sail' : 'Half sail';
    els['btn-sailtab'].textContent = ship.sail >= 1 ? 'Switch to half sail' : 'Switch to full sail';
    const missing = Math.ceil(ship.maxHull - ship.hull);
    els['btn-repair10'].disabled = missing <= 0 || ship.gold < W.REPAIR_COST;
    els['btn-repairfull'].disabled = missing <= 0 || ship.gold < missing * W.REPAIR_COST;
    els['btn-hire1'].disabled = ship.crew >= ship.maxCrew || ship.gold < W.CREW_COST;
    els['btn-hire5'].disabled = ship.crew >= ship.maxCrew || ship.gold < W.CREW_COST;
  };

  /* ---------- HUD ---------- */
  let last = { gold: -1, cargo: '', date: '', hull: -1, crew: -1, sail: -1, wind: '', trade: null };
  UI.updateHud = function (st, nearPort, mode) {
    const s = st.ship;

    if (last.gold !== s.gold) { last.gold = s.gold; els['gold-val'].textContent = W.fmt(s.gold); }
    const cargo = W.Ship.cargoUsed(s) + ' / ' + s.cap;
    if (last.cargo !== cargo) { last.cargo = cargo; els['cargo-val'].textContent = cargo; }
    const date = W.dateString(st.day);
    if (last.date !== date) { last.date = date; els['date-val'].textContent = date; }

    const hull = Math.round(s.hull);
    if (last.hull !== hull) {
      last.hull = hull;
      els['hull-fill'].style.width = W.clamp(hull / s.maxHull * 100, 0, 100) + '%';
      els['hull-fill'].classList.toggle('low', hull < 35);
      els['hull-val'].textContent = hull;
    }
    if (last.crew !== s.crew) {
      last.crew = s.crew;
      els['crew-fill'].style.width = W.clamp(s.crew / s.maxCrew * 100, 0, 100) + '%';
      els['crew-val'].textContent = s.crew + '/' + s.maxCrew;
    }

    const sail = s.sail >= 1 ? 1 : 0;
    if (last.sail !== sail) {
      last.sail = sail;
      els['btn-sail'].textContent = sail ? 'Full sail' : 'Half sail';
      els['btn-sail'].classList.toggle('slow', !sail);
    }

    const deg = st.wind.dir * 180 / Math.PI + 90;
    els['wind-arrow'].setAttribute('transform', 'rotate(' + deg.toFixed(1) + ' 20 20)');
    const mood = W.Ship.windMood(s.heading, st.wind);
    if (last.wind !== mood) {
      last.wind = mood;
      els['wind-state'].textContent = mood === 'fair' ? 'Fair' : mood === 'against' ? 'Against' : 'Steady';
      els['wind-state'].className = mood;
    }

    const tid = nearPort && mode === 'sailing' ? nearPort.id : null;
    if (last.trade !== tid) {
      last.trade = tid;
      if (tid) {
        els['btn-trade'].textContent = 'Trade at ' + nearPort.name;
        els['btn-trade'].classList.remove('hidden');
      } else {
        els['btn-trade'].classList.add('hidden');
      }
    }
  };

  W.UI = UI;
})();
