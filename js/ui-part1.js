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