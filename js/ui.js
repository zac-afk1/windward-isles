/* Windward · DOM user interface: HUD, title, menu, help, market */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const UI = { handlers: {}, helpFrom: 'title', flashGood: null, lastTradeT: 0, cat: 'all', unit: '10', tradeGood: null, tab: 'prices' };
  const els = {};
  const $ = function (id) { return document.getElementById(id); };

  UI.init = function (handlers) {
    UI.handlers = handlers;

    ['hud', 'gold-val', 'cargo-val', 'date-val', 'hull-fill', 'crew-fill', 'hull-val', 'crew-val',
      'btn-mute', 'btn-menu', 'btn-sail', 'btn-trade', 'wind-arrow', 'wind-state', 'hint-bar', 'toast',
      'title-screen', 'menu-screen', 'help-screen', 'market-screen', 'btn-continue', 'btn-new', 'btn-help',
      'menu-resume', 'menu-save', 'menu-help', 'menu-new', 'menu-title', 'help-close',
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
    /* Prices & Trade: tap a good row to open its trade card, then buy or sell there */
    els['price-notes'].addEventListener('click', function (e) {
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
        UI.tradeGood = null;
        UI.refreshMarket(UI.stateRef);
      }
    });

    /* market tabs */
    els['mtab-prices'].addEventListener('click', function () { UI.setTab('prices'); });
    els['mtab-ship'].addEventListener('click', function () { UI.setTab('ship'); });

    /* market cats */
    els['market-cats'].addEventListener('click', function (e) {
      const b = e.target.closest ? e.target.closest('.cat-chip') : null;
      if (!b) return;
      UI.cat = b.getAttribute('data-cat') || 'all';
      els['market-cats'].querySelectorAll('.cat-chip').forEach(function (c) {
        c.classList.toggle('active', c === b);
        c.setAttribute('aria-selected', c === b ? 'true' : 'false');
      });
      UI.refreshMarket(UI.stateRef);
    });

    /* trade size */
    els['market-unit'].addEventListener('click', function (e) {
      const b = e.target.closest ? e.target.closest('.unit-btn') : null;
      if (!b) return;
      UI.unit = b.getAttribute('data-u') || '10';
      els['market-unit'].querySelectorAll('.unit-btn').forEach(function (c) {
        c.classList.toggle('active', c === b);
      });
      UI.refreshMarket(UI.stateRef);
    });

    /* ship tab buttons */
    if (els['btn-repair10']) els['btn-repair10'].addEventListener('click', function () { UI.handlers.repair('10'); });
    if (els['btn-repairfull']) els['btn-repairfull'].addEventListener('click', function () { UI.handlers.repair('full'); });
    if (els['btn-hire1']) els['btn-hire1'].addEventListener('click', function () { UI.handlers.hire(1); });
    if (els['btn-hire5']) els['btn-hire5'].addEventListener('click', function () { UI.handlers.hire(5); });
    if (els['btn-sailtab']) els['btn-sailtab'].addEventListener('click', function () { UI.handlers.toggleSail(); });
    if (els['m-ship']) els['m-ship'].addEventListener('click', function () { if (UI.handlers.openShip) UI.handlers.openShip(); });
  };

  UI.stateRef = null;
  UI.refreshMarket = function (st) {
    if (!st) st = UI.stateRef;
    UI.stateRef = st;
    if (!st) return;
    if (UI.tab === 'prices') UI.renderPrices(st);
    else UI.renderShip(st);
    UI.renderTradeCard(st);
  };
  UI.setTab = function (tab) {
    UI.tab = tab;
    const prices = document.getElementById('tab-prices');
    const ship = document.getElementById('tab-ship');
    if (prices) prices.classList.toggle('hidden', tab !== 'prices');
    if (ship) ship.classList.toggle('hidden', tab !== 'ship');
    const mp = document.getElementById('mtab-prices');
    const ms = document.getElementById('mtab-ship');
    if (mp) mp.classList.toggle('active', tab === 'prices');
    if (ms) ms.classList.toggle('active', tab === 'ship');
    if (UI.stateRef) UI.refreshMarket(UI.stateRef);
  };
  UI.openMarket = function (port, st) {
    UI.stateRef = st;
    UI.tradeGood = null;
    UI.cat = 'all';
    UI.unit = '10';
    UI.tab = 'prices';
    const els2 = els;
    if (els2['m-port']) els2['m-port'].textContent = port.name;
    if (els2['m-nation']) els2['m-nation'].textContent = (W.NATIONS && W.NATIONS[port.nation]) ? W.NATIONS[port.nation].name + ' port' : port.nation + ' port';
    if (els2['m-flag']) els2['m-flag'].innerHTML = (W.Render && typeof W.Render.flagSVG === 'function') ? W.Render.flagSVG(port.nation) : '';
    if (els2['m-gold']) els2['m-gold'].textContent = W.fmt(st.ship.gold);
    if (els2['m-cargo']) els2['m-cargo'].textContent = W.Ship.cargoUsed(st.ship) + ' / ' + st.ship.cap;
    if (els2['m-rumour']) els2['m-rumour'].textContent = (st.news && st.news[0]) ? st.news[0].text : 'A calm season for trade.';
    if (els2['m-company']) els2['m-company'].textContent = (W.Company && typeof W.Company.label === 'function') ? W.Company.label(st) : '';
    if (els2['market-cats']) {
      els2['market-cats'].querySelectorAll('.cat-chip').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-cat') === 'all'); });
    }
    if (els2['market-unit']) {
      els2['market-unit'].querySelectorAll('.unit-btn').forEach(function (c) { c.classList.toggle('active', c.getAttribute('data-u') === '10'); });
    }
    if (els2['market-screen']) els2['market-screen'].classList.remove('hidden');
    UI.refreshMarket(st);
  };
  UI.closeMarket = function () {
    const m = document.getElementById('market-screen');
    if (m) m.classList.add('hidden');
    UI.tradeGood = null;
  };
  UI.renderPrices = function (st) {
    const known = st.known || {};
    const cur = st.docked;
    let head = '<tr><th class="pk-good">Good</th>';
    W.PORTS.forEach(function (p) {
      head += '<th' + (p.id === cur ? ' class="cur"' : '') + '>' + p.name + '</th>';
    });
    head += '</tr>';
    let body = '';
    W.GOODS.forEach(function (g) {
      if (UI.cat !== 'all' && g.cat !== UI.cat) return;
      const sel = UI.tradeGood === g.id;
      const owned = (st.ship && st.ship.cargo && st.ship.cargo[g.id]) ? st.ship.cargo[g.id] : 0;
      const onBoard = owned > 0 ? '<small class="onboard">on board: ' + owned + '</small>' : '';
      body += '<tr data-good="' + g.id + '"' + (sel ? ' class="sel"' : '') + '><th class="pk-good"><span class="pk-ic">' + g.icon + '</span>' + g.name + '<i class="pk-cue" aria-hidden="true">' + (sel ? '▾' : '▸') + '</i>' + onBoard + '</th>';
      W.PORTS.forEach(function (p) {
        if (p.id === cur) {
          const live = W.Econ.priceOf(st.markets[p.id][g.id], g);
          body += '<td class="cur" data-port="' + p.id + '"><b>' + live + '</b><small>here</small></td>';
        } else {
          const hasOffice = !!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office'));
          if (hasOffice) {
            const live = W.Econ.priceOf(st.markets[p.id][g.id], g);
            body += '<td data-port="' + p.id + '" class="office"><b>' + live + '</b><small>office</small></td>';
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
    els['price-notes'].innerHTML = '<table class="pk-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
    const flash = UI.flashGood;
    UI.flashGood = null;
    if (flash) {
      const row = els['price-notes'].querySelector('tr[data-good="' + flash + '"]');
      if (row) {
        row.classList.add('flash');
        setTimeout(function () { row.classList.remove('flash'); }, 600);
      }
    }
  };
  UI.renderTradeCard = function (st) {
    const card = els['trade-card'];
    if (!card) return;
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
  UI.renderShip = function (st) {
    const el = els['upgrade-list'];
    if (!el) return;
    const ship = st.ship;
    const up = ship.up || { hold: 0, guns: 0, hull: 0, sails: 0 };
    let html = '';
    const levels = [1, 2, 3];
    const labels = { hold: 'Cargo hold', guns: 'Guns', hull: 'Hull plating', sails: 'Sails' };
    const costs = { hold: [120, 260, 480], guns: [150, 320, 600], hull: [100, 220, 420], sails: [90, 190, 360] };
    const cur = { hold: up.hold || 0, guns: up.guns || 0, hull: up.hull || 0, sails: up.sails || 0 };
    Object.keys(labels).forEach(function (k) {
      const lvl = cur[k];
      const next = lvl + 1;
      const price = (next <= 3) ? costs[k][lvl] : null;
      html += '<div class="up-row"><div class="up-txt"><h4>' + labels[k] + ' <span class="up-lvl">' + lvl + '/3</span></h4><p>' + (price ? 'Next level costs ' + W.fmt(price) + ' gold.' : 'Fully upgraded.') + '</p></div>'
        + '<button class="btn small' + (price ? ' primary' : '') + '" data-up="' + k + '"' + (price ? '' : ' disabled') + '>' + (price ? 'Upgrade · ' + W.fmt(price) : 'Max') + '</button></div>';
    });
    el.innerHTML = html;
    el.querySelectorAll('button[data-up]').forEach(function (b) {
      b.addEventListener('click', function () { UI.handlers.upgrade(b.getAttribute('data-up')); });
    });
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
  UI.closeEncounter = function () {
    els['encounter-screen'].classList.add('hidden');
  };

  /* ---------- toast ---------- */
  let toastTimer = null;
  UI.toast = function (msg, kind, ms) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.className = 'show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.className = '';
    }, ms || (kind === 'news' ? 4500 : 2300));
  };
  UI.setMuteIcon = function (muted) {
    const b = els['btn-mute'];
    if (!b) return;
    b.classList.toggle('muted', !!muted);
  };
  UI.marketOpen = false;
  /* ---------- trade card ---------- */
  function tradeCardHTML(good, st, port) {
    const ps = st.markets[port.id][good.id];
    const live = W.Econ.priceOf(ps, good);
    const owned = st.ship.cargo[good.id] || 0;
    const avg = W.Ship.costOf(st.ship, good.id);
    const free = W.Ship.cargoFree(st.ship);
    const maxByStock = Math.max(0, Math.floor(ps.stock) - 5);
    let html = '';
    html += '<div class="tc-head"><span class="tc-ic">' + good.icon + '</span><b>' + good.name + '</b>';
    if (owned > 0) html += ' <span class="tc-have">on board: ' + owned + '</span>';
    html += '</div>';
    html += '<div class="tc-row"><span class="tc-price">' + live + ' gold</span> <small>here</small></div>';
    if (avg != null) html += '<div class="tc-avg">avg paid ' + avg.toFixed(1) + '</div>';
    html += '<div class="tc-btns"><button class="btn small" id="trade-sell">Sell</button><button class="btn small primary" id="trade-buy">Buy</button></div>';
    html += '<div class="tc-stock">town stock ' + Math.floor(ps.stock) + (ps.stock <= 8 ? ' (scarce)' : '') + ' · hold free ' + free + ' · max buy ' + maxByStock + '</div>';
    return html;
  }
  UI.renderTradeCard = function (st) {
    const card = els['trade-card'];
    if (!card) return;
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

  W.UI = UI;
})();