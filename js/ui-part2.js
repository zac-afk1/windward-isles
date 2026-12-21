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