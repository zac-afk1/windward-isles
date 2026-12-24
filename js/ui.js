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

    /* sailing screen: a slim strip under the gauges that lists the contracts you carry */
    const hudTop = document.getElementById('hud-top');
    if (hudTop && !document.getElementById('contract-strip')) {
      const cs = document.createElement('div');
      cs.id = 'contract-strip';
      cs.className = 'contract-strip hidden';
      hudTop.appendChild(cs);
    }
    els['contract-strip'] = document.getElementById('contract-strip');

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
      const toggle = e.target.closest ? e.target.closest('button[data-pktoggle]') : null;
      if (toggle) {
        W.Audio.play('click');
        UI.showAllPorts = !UI.showAllPorts;
        UI.refreshMarket(UI.stateRef);
        return;
      }
      const row = e.target.closest ? e.target.closest('tr[data-good], .pk-card[data-good]') : null;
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
    els['menu-screen'].classList.add('hidden');
    els['market-screen'].classList.add('hidden');
    UI.marketOpen = false;
    if (els['encounter-screen']) els['encounter-screen'].classList.add('hidden');
    if (els['ship-screen']) els['ship-screen'].classList.add('hidden');
    if (els['battle-bar']) els['battle-bar'].classList.add('hidden');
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
    /* the long port description sits behind a tap so prices show sooner on a phone */
    const about = (port.profile ? port.profile + ' ' : '') + (port.blurb || '');
    let hintLine = 'Tap a good to trade. Prices change every day.';
    if (W.Characters && typeof W.Characters.errandAt === 'function') {
      const errand = W.Characters.errandAt(st, port.id);
      if (errand) hintLine += ' ' + errand;
    }
    els['m-hint'].innerHTML = '<details class="m-about"><summary>About ' + port.name + '</summary><p>' + about + '</p></details>'
      + '<p class="m-hint-line">' + hintLine + '</p>';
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
    const port = W.Ports.byId[st.docked];
    if (!port) return;
    const ship = st.ship;
    const m = st.markets[port.id];

    els['m-gold'].textContent = W.fmt(ship.gold);
    const cap = (W.Buildings && typeof W.Buildings.syncShip === 'function') ? (W.Buildings.syncShip(st), ship.cap) : ship.cap;
    els['m-cargo'].textContent = W.Ship.cargoUsed(ship) + ' / ' + cap;
    const news = st.news && st.news[0];
    els['m-rumour'].textContent = news ? news.text : 'A calm season for trade.';

    /* goods type chips and trade size buttons (Port Royale 2 style trade window) */
    Array.prototype.forEach.call(els['market-cats'].children, function (b) {
      const on = b.getAttribute('data-cat') === UI.cat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Array.prototype.forEach.call(els['market-unit'].children, function (b) {
      b.classList.toggle('active', b.getAttribute('data-u') === UI.unit);
    });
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

    /* upgrades, prices & trade, and the tavern panel */
    UI.renderUpgrades(ship);
    UI.renderPrices(st);
    if (W.Tavern && typeof W.Tavern.sync === 'function') { try { W.Tavern.sync(st); } catch (e) {} }
    if (W.Ships && typeof W.Ships.sync === 'function') { try { W.Ships.sync(st); } catch (e) {} }
    if (W.Shipyard && typeof W.Shipyard.sync === 'function') { try { W.Shipyard.sync(st); } catch (e) {} }
    if (W.Buildings && typeof W.Buildings.sync === 'function') { try { W.Buildings.sync(st); } catch (e) {} }
  };

  UI.renderUpgrades = function (ship) {
    let html = '';
    W.Upgrades.LIST.forEach(function (def) {
      const lvl = W.Upgrades.levelOf(ship, def.id);
      const cost = W.Upgrades.cost(ship, def.id);
      const maxed = cost == null;
      const can = !maxed && ship.gold >= cost;
      html += '<div class="ship-row">'
        + '<div class="ship-txt"><h3>' + def.name + ' <span>' + lvl + ' / ' + def.max + '</span></h3><p>' + def.desc + '</p></div>'
        + '<div class="ship-btns"><button class="btn small primary" data-up="' + def.id + '"' + (can ? '' : ' disabled') + '>'
        + (maxed ? 'Max level' : 'Buy · ' + W.fmt(cost) + ' gold') + '</button></div>'
        + '</div>';
    });
    els['upgrade-list'].innerHTML = html;
  };

  /* ---------- Prices & Trade: the trade card for the selected good ---------- */
  function priceChartHTML(st, portId, goodId) {
    const hist = (W.Econ && typeof W.Econ.history === 'function') ? W.Econ.history(st, portId, goodId) : [];
    /* the live price right now, so buying and selling moves the end of the line at once */
    let now = hist.length ? hist[hist.length - 1] : null;
    const m = st.markets && st.markets[portId];
    const ps = m && m[goodId];
    const good = W.Goods.byId[goodId];
    if (ps && good) now = W.Econ.priceOf(ps, good);
    const series = hist.slice();
    if (now != null && series[series.length - 1] !== now) series.push(now);
    if (!series || series.length < 2) return '<small class="m-chart-empty">No price history yet.</small>';
    const w = 230, h = 58, pad = 4;
    const min = Math.min.apply(null, series);
    const max = Math.max.apply(null, series);
    const range = (max - min) || 1;
    const pts = series.map(function (v, i) {
      const x = pad + (i / (series.length - 1)) * (w - pad * 2);
      const y = pad + (1 - (v - min) / range) * (h - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="m-chart-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-label="Price history">'
      + '<polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
      + '</svg>'
      + '<small class="m-chart-meta">low ' + min + ' · high ' + max + ' · now ' + now + ' · ' + hist.length + ' day' + (hist.length === 1 ? '' : 's') + '</small>';
  }

  function tradeCardHTML(good, st, port) {
    const ship = st.ship;
    const m = st.markets[port.id];
    const ps = m[good.id];
    const price = W.Econ.priceOf(ps, good);
    const owned = ship.cargo[good.id] || 0;
    const verdict = W.Econ.verdict(price, good);
    let tag;
    if (ps.role === 'produce') tag = '<small class="tag-prod">Produced here · cheap</small>';
    else if (ps.role === 'demand') tag = '<small class="tag-dem">Wanted here · pays well</small>';
    else tag = '<small class="tag-none">Fair trade</small>';
    const free = W.Ship.cargoFree(ship);
    const canBuy = free >= 1 && ship.gold >= price && ps.stock >= 6;
    const unitTxt = UI.unit === 'max' ? 'Max' : UI.unit;
    const best = W.Econ.bestKnown(st, good.id, port.id);
    const trendArrow = (W.Econ && typeof W.Econ.trend === 'function') ? W.Econ.trend(ps, good) : 'same';
    const priceArrow = trendArrow === 'up' ? ' <i class="pk-arrow pk-up" aria-label="price rose">▲</i>'
      : trendArrow === 'down' ? ' <i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '';
    let knownHtml = '';
    if (best) {
      const age = Math.max(0, Math.floor(st.day - best.day));
      const up = best.dir === 'up', down = best.dir === 'down';
      const officeTag = best.live ? ' <small>Trade Office price</small>' : '';
      knownHtml = '<span class="m-known">Best ' + (best.live ? 'live' : 'known') + ' elsewhere: <b>' + W.Ports.byId[best.portId].name + ' ' + best.price + '</b>'
        + (up ? ' <i class="pk-arrow pk-up" aria-label="price rose">▲</i>' : down ? ' <i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '')
        + (best.live ? '' : ' <small>' + (age <= 0 ? 'today' : age + 'd ago') + '</small>')
        + officeTag + '</span>';
    }
    /* price tracker: what you paid on average, and what the port really pays if you sell it all now */
    const avg = owned > 0 ? W.Ship.costOf(ship, good.id) : null;
    let paidHtml = '';
    if (owned > 0 && avg != null) {
      const sellNow = W.Econ.quoteSell(ps, good, owned);
      const diff = sellNow - owned * avg;
      const abs = Math.abs(diff).toFixed(0);
      const each = Math.abs(diff / owned).toFixed(1);
      paidHtml = '<div class="m-paid">Paid <b>' + avg.toFixed(1) + '</b> avg each · sell all now for <b>' + W.fmt(sellNow) + '</b>'
        + ' <span class="' + (diff >= 0 ? 'pl-up' : 'pl-down') + '">' + (diff >= 0 ? '+' : '−') + abs + ' gold (' + (diff >= 0 ? '+' : '−') + each + ' each)</span></div>';
    } else if (owned > 0) {
      paidHtml = '<div class="m-paid">No average price recorded for this cargo.</div>';
    }
    const scarce = W.Econ.scarce(ps);
    return '<div class="trd-head">'
      + '<span class="m-ic">' + good.icon + '</span>'
      + '<div class="m-nm"><b>' + good.name + '</b>' + tag + '</div>'
      + '<div class="m-pr"><b>' + price + '</b>' + priceArrow + '<small class="' + verdict + '">' + (verdict === 'fair' ? 'fair price' : verdict) + '</small></div>'
      + '<button id="trade-close" class="trade-close" type="button" aria-label="Close trade card" title="Close">×</button>'
      + '</div>'
      + '<div class="m-info2 trd-meta"><span>Market stock <b' + (scarce ? ' class="stock-scarce"' : '') + '>' + Math.floor(ps.stock) + '</b></span><span>In your hold <b>' + owned + '</b></span>' + knownHtml + '</div>'
      + paidHtml
      + '<div class="m-chart"><small>Price history, ' + port.name + '</small>' + priceChartHTML(st, port.id, good.id) + '</div>'
      + '<div class="m-trade">'
      + '<button class="tb sell" data-a="sell"' + (owned >= 1 ? '' : ' disabled') + ' aria-label="Sell ' + unitTxt + ' ' + good.name + '">◀ Sell ' + unitTxt + '</button>'
      + '<button class="tb buy" data-a="buy"' + (canBuy ? '' : ' disabled') + ' aria-label="Buy ' + unitTxt + ' ' + good.name + '">Buy ' + unitTxt + ' ▶</button>'
      + '</div>';
  }

  UI.updateTradeCard = function () {
    const card = els['trade-card'];
    if (!card) return;
    const st = UI.stateRef;
    const good = UI.tradeGood ? W.Goods.byId[UI.tradeGood] : null;
    const port = st && st.docked ? W.Ports.byId[st.docked] : null;
    const show = UI.tab === 'prices' && UI.marketOpen && !!good && !!port && (UI.cat === 'all' || good.cat === UI.cat);
    if (!show) {
      card.classList.add('hidden');
      card.innerHTML = '';
      card.setAttribute('data-good', '');
      return;
    }
    card.setAttribute('data-good', good.id);
    card.innerHTML = tradeCardHTML(good, st, port);
    card.classList.remove('hidden');
  };

  /* ---------- Prices & Trade: phone view ---------- */
  function isPhone() {
    return !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
  }

  /* One good, one card on a phone: live price here, your cargo and the best price known elsewhere */
  function phoneCardHTML(st, g, cur) {
    const ps = st.markets && st.markets[cur] && st.markets[cur][g.id];
    if (!ps) return '';
    const live = W.Econ.priceOf(ps, g);
    const tr = W.Econ.trend(ps, g);
    const arrow = tr === 'up' ? '<i class="pk-arrow pk-up" aria-label="price rose">▲</i>'
      : tr === 'down' ? '<i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '';
    const verdict = W.Econ.verdict(live, g);
    const owned = (st.ship && st.ship.cargo && st.ship.cargo[g.id]) ? st.ship.cargo[g.id] : 0;
    const best = W.Econ.bestKnown(st, g.id, cur);
    let bestTxt = '';
    if (best) {
      bestTxt = '<span class="pkc-best">best ' + (best.live ? '' : 'known ') + W.Ports.byId[best.portId].name + ' <b>' + best.price + '</b></span>';
    }
    const sel = UI.tradeGood === g.id;
    return '<button type="button" class="pk-card' + (sel ? ' sel' : '') + (owned > 0 ? ' owned' : '') + '" data-good="' + g.id + '">'
      + '<span class="pk-ic">' + g.icon + '</span>'
      + '<span class="pkc-nm"><b>' + g.name + '</b>' + (owned > 0 ? '<small>on board: ' + owned + '</small>' : '') + '</span>'
      + '<span class="pkc-pr"><b>' + live + '</b>' + arrow + '<small class="' + verdict + '">' + (verdict === 'fair' ? 'fair' : verdict) + '</small></span>'
      + bestTxt
      + '</button>';
  }

  function flashPriceRow() {
    const flash = UI.flashGood;
    UI.flashGood = null;
    if (!flash) return;
    const row = els['price-notes'].querySelector('[data-good="' + flash + '"]');
    if (row) {
      row.classList.add('flash');
      setTimeout(function () { row.classList.remove('flash'); }, 520);
    }
  }

  UI.renderPrices = function (st) {
    const known = st.known || {};
    const cur = st.docked;
    const phone = isPhone();
    const box = els['price-notes'];
    /* on a phone the goods are cards; the wide table of every port sits behind the All ports button */
    if (phone && !UI.showAllPorts && cur) {
      const curPort = W.Ports.byId[cur];
      const bar = '<div class="pk-bar"><span class="pk-bar-t">Prices at <b>' + curPort.name + '</b></span>'
        + '<button type="button" class="pk-toggle" data-pktoggle="1">All ports</button></div>';
      let cards = '';
      W.GOODS.forEach(function (g) {
        if (UI.cat !== 'all' && g.cat !== UI.cat) return;
        cards += phoneCardHTML(st, g, cur);
      });
      box.classList.add('pk-cards-mode');
      box.innerHTML = bar + '<div class="pk-cards">' + cards + '</div>';
      flashPriceRow();
      UI.updateTradeCard();
      return;
    }
    box.classList.remove('pk-cards-mode');
    /* The port the ship is docked at comes first, so its column is always visible. */
    const ports = (W.PORTS || []).slice();
    const curPort = cur ? W.Ports.byId[cur] : null;
    const orderedPorts = curPort ? [curPort].concat(ports.filter(function (p) { return p.id !== cur; })) : ports;
    let head = '<tr><th class="pk-good">Good</th>';
    orderedPorts.forEach(function (p) {
      head += '<th' + (p.id === cur ? ' class="cur"' : '') + '>' + p.name + '</th>';
    });
    head += '</tr>';
    let body = '';
    W.GOODS.forEach(function (g) {
      if (UI.cat !== 'all' && g.cat !== UI.cat) return;
      const sel = UI.tradeGood === g.id;
      const owned = (st.ship && st.ship.cargo && st.ship.cargo[g.id]) ? st.ship.cargo[g.id] : 0;
      const onBoard = '<br><small class="onboard">on board: ' + owned + '</small>';
      const chartBtn = ' <button type="button" class="pk-chart" data-chart="' + g.id + '" aria-label="Price chart for ' + g.name + '">chart</button>';
      const isErrand = (W.Characters && typeof W.Characters.errandGoodAt === 'function' && W.Characters.errandGoodAt(st, cur, g.id));
      const errandLabel = isErrand ? (((W.Characters && typeof W.Characters.errandLabelForPort === 'function') ? W.Characters.errandLabelForPort(cur) : 'Governor') + '\'s errand') : null;
      const govTag = errandLabel ? ' <small class="tag-gov" style="background:rgba(212,160,23,.22);border:1px solid rgba(212,160,23,.5);border-radius:4px;padding:1px 4px;font-size:.72rem">' + errandLabel + '</small>' : '';
      body += '<tr data-good="' + g.id + '"' + (sel ? ' class="sel"' : '') + '><th class="pk-good"><span class="pk-ic">' + g.icon + '</span>' + g.name + govTag + '<i class="pk-cue" aria-hidden="true">' + (sel ? '▾' : '▸') + '</i>' + chartBtn + onBoard + '</th>';
      orderedPorts.forEach(function (p) {
        if (p.id === cur) {
          const ps = st.markets[p.id][g.id];
          const live = W.Econ.priceOf(ps, g);
          const tr = W.Econ.trend(ps, g);
          const arrow = tr === 'up' ? '<i class="pk-arrow pk-up" aria-label="price rose">▲</i>' : tr === 'down' ? '<i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '';
          body += '<td class="cur" data-port="' + p.id + '"><b>' + live + '</b>' + arrow + '<small>here</small></td>';
        } else {
          const hasOffice = !!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office'));
          if (hasOffice) {
            const ps = st.markets[p.id][g.id];
            const live = W.Econ.priceOf(ps, g);
            const tr = W.Econ.trend(ps, g);
            const arrow = tr === 'up' ? '<i class="pk-arrow pk-up" aria-label="price rose">▲</i>' : tr === 'down' ? '<i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '';
            body += '<td data-port="' + p.id + '" class="office"><b>' + live + '</b>' + arrow + '<small>office</small></td>';
            return;
          }
          const k = known[p.id] && known[p.id][g.id];
          if (!k) { body += '<td class="none" data-port="' + p.id + '">—</td>'; return; }
          const age = Math.max(0, Math.floor(st.day - k.day));
          const arrow = k.dir === 'up' ? '<i class="pk-arrow pk-up" aria-label="price rose">▲</i>'
            : k.dir === 'down' ? '<i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '';
          body += '<td data-port="' + p.id + '"><b>' + k.price + '</b>' + arrow + '<small>' + (age <= 0 ? 'today' : age + 'd ago') + '</small></td>';
        }
      });
      body += '</tr>';
    });
    const backBar = phone ? '<div class="pk-bar"><span class="pk-bar-t">All ports, slide sideways</span>'
      + '<button type="button" class="pk-toggle" data-pktoggle="1">Cards</button></div>' : '';
    els['price-notes'].innerHTML = backBar + '<table class="pk-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
    flashPriceRow();
    UI.updateTradeCard();
  };

  /* ---------- HUD ---------- */
  let last = { gold: -1, cargo: '', date: '', hull: -1, crew: -1, sail: -1, wind: '', trade: null, battle: null, fireState: '', bbHint: '', contracts: null, lowHull: false };

  /* Sailing screen: the jobs you carry, where they go and the days left */
  UI.updateContracts = function (st) {
    const el = els['contract-strip'];
    if (!el) return;
    const act = (st.contracts && Array.isArray(st.contracts.active)) ? st.contracts.active : [];
    let html = '', sig = '';
    act.forEach(function (ct) {
      const g = W.Goods.byId[ct.good], p = W.Ports.byId[ct.to];
      if (!g || !p) return;
      const left = (W.Contracts && typeof W.Contracts.daysLeft === 'function') ? W.Contracts.daysLeft(st, ct) : Math.max(0, Math.ceil((ct.deadline || 0) - st.day));
      const have = (st.ship.cargo && st.ship.cargo[ct.good]) || 0;
      const ready = have >= ct.qty;
      sig += ct.id + ':' + left + ':' + Math.min(have, ct.qty) + ';';
      html += '<span class="cs-item' + (ready ? ' ready' : '') + '">'
        + (ready ? '✓ ' : '') + ct.qty + ' ' + g.name + ' → <b>' + p.name + '</b> · '
        + (left <= 1 ? 'last day' : left + 'd left') + '</span>';
    });
    if (!html) {
      if (last.contracts !== '') { last.contracts = ''; el.innerHTML = ''; el.classList.add('hidden'); }
      return;
    }
    if (last.contracts === sig) return;
    last.contracts = sig;
    el.innerHTML = html;
    const weHud = document.getElementById('we-hud');
    if (weHud && el.parentElement !== weHud) weHud.appendChild(el);
    el.classList.remove('hidden');
  };

  UI.updateHud = function (st, nearPort, mode, battle) {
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
      /* a loud warning the first time the hull drops under a quarter */
      const lowHull = s.maxHull > 0 && hull < s.maxHull * 0.25;
      if (lowHull && !last.lowHull) {
        UI.toast('Hull is low! Repair it in port before the sea takes her.', 'warn', 3800);
        if (W.Audio && W.Audio.play) W.Audio.play('alarm');
      }
      last.lowHull = lowHull;
    }
    if (last.crew !== s.crew) {
      last.crew = s.crew;
      els['crew-fill'].style.width = W.clamp(s.crew / s.maxCrew * 100, 0, 100) + '%';
      els['crew-fill'].classList.toggle('low', false);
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

    UI.updateContracts(st);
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
