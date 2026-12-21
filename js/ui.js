/* Windward · DOM user interface: HUD, title, menu, help, market */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const UI = { handlers: {}, helpFrom: 'title', flashGood: null, lastTradeT: 0, cat: 'all', unit: '10', tradeGood: null, tab: 'prices' };
  const els = {};
  const $ = function (id) { return document.getElementById(id); };

  UI.init = function (handlers) {
    UI.handlers = handlers;
    if (!document.getElementById('price-history-style')) {
      const st = document.createElement('style');
      st.id = 'price-history-style';
      st.textContent = '.pk-chart{font-size:10px;padding:1px 5px;margin-left:4px;border:1px solid rgba(217,184,120,.35);border-radius:6px;background:rgba(255,255,255,.06);color:inherit;cursor:pointer}.m-chart{margin:8px 0 4px;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.12)}.m-chart small{display:block;margin-bottom:4px;font-size:10.5px;opacity:.85}.m-chart svg{width:100%;height:58px;display:block;color:#d9b878}.m-chart-meta{margin-top:2px;font-size:10px;opacity:.75}.m-chart-empty{font-size:11px;opacity:.7}';
      document.head.appendChild(st);
    }

    ['hud', 'gold-val', 'cargo-val', 'date-val', 'hull-fill', 'crew-fill', 'hull-val', 'crew-val',
      'btn-mute', 'btn-menu', 'btn-sail', 'btn-trade', 'wind-arrow', 'wind-state', 'hint-bar', 'toast',
      'title-screen', 'menu-screen', 'help-screen', 'market-screen', 'btn-start', 'btn-help',
      'menu-resume', 'menu-save', 'menu-saveexit', 'menu-help', 'menu-new', 'menu-resetship', 'menu-title', 'help-close',
      'trade-card', 'market-cats', 'market-unit', 'm-gold', 'm-cargo', 'm-port', 'm-nation', 'm-company', 'm-flag', 'm-rumour', 'm-close', 'm-leave', 'm-hint',
      'tab-prices', 'tab-ship', 'mtab-prices', 'mtab-ship', 's-hull', 's-crew', 's-sail', 'btn-repair10', 'btn-repairfull',
      'btn-hire1', 'btn-hire5', 'btn-sailtab',
      'price-notes', 'upgrade-list',
      'encounter-screen', 'enc-sub', 'enc-vs', 'enc-fight', 'enc-flee', 'enc-pay',
      'ship-screen', 'battle-bar', 'bb-enemy', 'bb-php', 'bb-ehp', 'bb-fire', 'bb-flee', 'bb-hint'
    ].forEach(function (id) {
      els[id] = $(id);
      if (!els[id]) { try { console.warn('Windward: missing element #' + id); } catch (e) {} }
    });

    /* title */
    if (els['btn-start']) els['btn-start'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click');
      if (W.MainMenu && typeof W.MainMenu.open === 'function') W.MainMenu.open();
      else if (UI.handlers.toMainMenu) UI.handlers.toMainMenu();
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
    if (els['menu-saveexit']) els['menu-saveexit'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click');
      if (UI.handlers.saveAndExit) UI.handlers.saveAndExit();
    });
    els['menu-help'].addEventListener('click', function () {
      W.Audio.play('click'); UI.openHelp('menu');
    });
    els['menu-new'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.newFromMenu();
    });
    if (els['menu-resetship']) els['menu-resetship'].addEventListener('click', function () {
      W.Audio.play('click');
      if (UI.handlers.resetShip) UI.handlers.resetShip();
      UI.hideMenu();
    });
    els['menu-title'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.toTitle();
    });

    /* market */
    els['m-close'].addEventListener('click', function () { UI.handlers.leavePort(); });
    els['m-leave'].addEventListener('click', function () { UI.handlers.leavePort(); });
    /* Prices & Trade: tap a good row to open its trade card, then buy or sell there */
    els['price-notes'].addEventListener('click', function (e) {
      const chartBtn = e.target.closest ? e.target.closest('button[data-chart]') : null;
      if (chartBtn) {
        const good = chartBtn.getAttribute('data-chart');
        if (!good) return;
        W.Audio.play('click');
        UI.tradeGood = good;
        UI.refreshMarket(UI.stateRef);
        return;
      }
      const row = e.target.closest ? e.target.closest('tr[data-good]') : null;
      if (!row) return;
      const good = row.getAttribute('data-good');
      if (!good) return;
      W.Audio.play('click');
      UI.tradeGood = good;
      UI.refreshMarket(UI.stateRef);
    });
    els['trade-card'].addEventListener('click', function (e) {
      const x = e.target.closest ? e.target.closest('#trade-close') : null;
      if (x) {
        W.Audio.play('click');
        UI.tradeGood = null;
        UI.refreshMarket(UI.stateRef);
        return;
      }
      const btn = e.target.closest ? e.target.closest('button[data-a]') : null;
      if (!btn || btn.disabled) return;
      const good = els['trade-card'].getAttribute('data-good');
      if (!good) return;
      UI.flashGood = good;
      UI.handlers.trade(good, btn.getAttribute('data-a'), UI.unit);
    });
    els['market-cats'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-cat]') : null;
      if (!btn) return;
      W.Audio.play('click');
      UI.cat = btn.getAttribute('data-cat');
      if (UI.tradeGood && UI.cat !== 'all' && W.Goods.byId[UI.tradeGood].cat !== UI.cat) UI.tradeGood = null;
      UI.refreshMarket(UI.stateRef);
    });
    els['market-unit'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-u]') : null;
      if (!btn) return;
      W.Audio.play('click');
      UI.unit = btn.getAttribute('data-u');
      UI.refreshMarket(UI.stateRef);
    });
    ['prices', 'ship'].forEach(function (tab) {
      els['mtab-' + tab].addEventListener('click', function () { W.Audio.play('click'); UI.switchTab(tab); });
    });
    els['upgrade-list'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-up]') : null;
      if (!btn || btn.disabled) return;
      W.Audio.play('click');
      UI.handlers.upgrade(btn.getAttribute('data-up'));
    });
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

    /* sea battle bar */
    els['bb-fire'].addEventListener('click', function () { UI.handlers.battleFire(); });
    els['bb-flee'].addEventListener('click', function () { W.Audio.play('click'); UI.handlers.battleFlee(); });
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
    if (els['ship-screen']) els['ship-screen'].classList.add('hidden');
    if (els['battle-bar']) els['battle-bar'].classList.add('hidden');
    const ms = document.getElementById('main-menu-screen');
    if (ms) ms.classList.add('hidden');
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
    const guns = W.Upgrades.guns(ship);
    els['enc-vs'].innerHTML = '';
    els['encounter-screen'].classList.remove('hidden');
  };

  UI.closeEncounter = function () { els['encounter-screen'].classList.add('hidden'); };

  /* ---------- market ---------- */
  UI.stateRef = null;
  UI.refreshMarket = function (st) { UI.stateRef = st; };
  UI.openMarket = function (st, port) { UI.stateRef = st; };
  UI.closeMarket = function () {};
  UI.switchTab = function (tab) { UI.tab = tab; };

  /* ---------- ship menu ---------- */
  UI.updateHud = function (st, nearPort, mode, battle) {
    if (!st || !st.ship) return;
    const s = st.ship;
    /* cached last values to avoid needless DOM writes */
    if (!UI._last) UI._last = {};
    const last = UI._last;
    if (last.gold !== s.gold) { last.gold = s.gold; els['gold-val'].textContent = Math.round(s.gold).toLocaleString(); }
    if (last.cargo !== s.cargoUsed) { last.cargo = s.cargoUsed; els['cargo-val'].textContent = s.cargoUsed + ' / ' + s.cargoCap; }
    if (last.date !== st.day) { last.date = st.day; els['date-val'].textContent = W.DateUtil.format(st.day); }
    if (last.hull !== s.hull) { last.hull = s.hull; els['hull-val'].textContent = Math.round(s.hull); els['hull-fill'].style.width = (s.hull / s.hullMax * 100) + '%'; }
    if (last.crew !== s.crew) { last.crew = s.crew; els['crew-val'].textContent = s.crew + '/' + s.maxCrew; }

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

    UI.updateBattle(battle, st);
  };

  /* Sea battle bar: enemy hull, your hull, reload state and a hint */
  UI.updateBattle = function (b, st) {
    if (!els['battle-bar']) return;
    const active = !!b;
    if (last.battle !== active) {
      last.battle = active;
      els['battle-bar'].classList.toggle('hidden', !active);
      if (!active) { last.fireState = ''; last.bbHint = ''; }
    }
    if (!active) return;
    const ship = st.ship, p = b.p;
    els['bb-enemy'].textContent = p.name;
    els['bb-php'].style.width = W.clamp(ship.hull / ship.maxHull * 100, 0, 100) + '%';
    els['bb-ehp'].style.width = W.clamp(p.hull / p.maxHull * 100, 0, 100) + '%';
    const ready = b.reload <= 0;
    const state = (ready ? 'ready' : 'reload') + (b.queued ? '+q' : '') + (b.helm ? '+h' : '');
    if (last.fireState !== state) {
      last.fireState = state;
      /* the button always takes a tap: during reload it queues the next shot */
      els['bb-fire'].disabled = false;
      els['bb-fire'].classList.toggle('queued', !!b.queued);
      els['bb-fire'].classList.toggle('reloading', !ready);
      els['bb-fire'].textContent = ready ? 'Fire!' : 'Reloading…';
    }
    const pct = b.reload > 0 ? 1 - b.reload / (b.reloadMax || W.Battle.CFG.RELOAD) : 1;
    els['bb-fire'].style.setProperty('--p', Math.round(W.clamp(pct, 0, 1) * 100) + '%');
    const a = W.Battle.state();
    let hint;
    if (!a) hint = '';
    else if (a.helm) hint = a.inRange ? 'Turning the guns to bear…' : 'Closing in on the ' + p.name + '…';
    else if (!a.inRange) hint = 'Out of range. Sail closer, or press Fire and the crew will close in.';
    else if (!a.broadside) hint = 'Press Fire and the crew will turn the guns on her.';
    else if (!ready) hint = b.queued ? 'Reloading… the shot fires when the guns are ready.' : 'Reloading…';
    else hint = 'Enemy in your broadside. Fire!';
    if (last.bbHint !== hint) { last.bbHint = hint; els['bb-hint'].textContent = hint; }
  };

  W.UI = UI;
})();