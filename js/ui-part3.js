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
    els['enc-vs'].innerHTML =
      '<div class="enc-side"><span>Your crew</span><b>' + ship.crew + '</b><small>hull ' + Math.round(ship.hull) + (guns ? ' · guns ' + guns : '') + '</small></div>'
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
    UI.tradeGood = null;
    els['m-port'].textContent = port.name;
    let nationTxt = W.NATIONS[port.nation].name + ' port';
    if (W.Factions && typeof W.Factions.portFaction === 'function') {
      const fid = W.Factions.portFaction(port.id);
      if (fid) nationTxt += ' · ' + W.Factions.tierName(W.Factions.tier(st, fid));
    }
    els['m-nation'].textContent = nationTxt;
    if (els['m-company']) {
      const co = (W.Company && typeof W.Company.data === 'function') ? W.Company.data() : null;
      els['m-company'].textContent = co ? (co.name + ' · Home port: ' + co.homePortName) : '';
    }
    els['m-hint'].textContent = (port.profile ? port.profile + ' ' : '') + port.blurb + ' Tap a good to buy or sell at this port. Other ports show the last prices you saw.';
    els['m-flag'].innerHTML = W.Render.flagSVG(port.nation);
    UI.marketOpen = true;
    if (els.toast) els.toast.classList.add('at-bottom');
    UI.switchTab('prices');
    UI.refreshMarket(st);
    const body = document.querySelector('.m-body');
    if (body) body.scrollTop = 0;
    els['market-screen'].classList.remove('hidden');
  };

  UI.closeMarket = function () {
    els['market-screen'].classList.add('hidden');
    UI.marketOpen = false;
    UI.tradeGood = null;
    UI.updateTradeCard();
    if (els.toast) els.toast.classList.remove('at-bottom');
  };

  UI.switchTab = function (tab) {
    if (tab !== 'prices' && tab !== 'ship') tab = 'prices';
    UI.tab = tab;
    ['prices', 'ship'].forEach(function (t) {
      const b = els['mtab-' + t];
      if (!b) return;
      b.classList.toggle('active', t === tab);
      b.setAttribute('aria-selected', t === tab ? 'true' : 'false');
    });
    const panes = document.querySelectorAll('.m-pane');
    for (let i = 0; i < panes.length; i++) panes[i].classList.add('hidden');
    const pane = $('tab-' + tab);
    if (pane) pane.classList.remove('hidden');
    const body = document.querySelector('.m-body');
    if (body) body.scrollTop = 0;
    UI.updateTradeCard();
  };

  UI.refreshMarket = function (st) {
    if (!st || !st.docked) return;