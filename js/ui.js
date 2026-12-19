/* Windward · DOM user interface: HUD, title, menu, help, market */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const UI = { handlers: {}, helpFrom: 'title', flashGood: null, lastTradeT: 0, cat: 'all', unit: '10' };
  const els = {};
  const $ = function (id) { return document.getElementById(id); };

  UI.init = function (handlers) {
    UI.handlers = handlers;

    ['hud', 'gold-val', 'cargo-val', 'date-val', 'hull-fill', 'crew-fill', 'hull-val', 'crew-val',
      'btn-mute', 'btn-menu', 'btn-sail', 'btn-trade', 'wind-arrow', 'wind-state', 'hint-bar', 'toast',
      'title-screen', 'menu-screen', 'help-screen', 'market-screen', 'btn-continue', 'btn-new', 'btn-help',
      'menu-resume', 'menu-save', 'menu-help', 'menu-new', 'menu-title', 'help-close',
      'market-list', 'market-cats', 'market-unit', 'm-gold', 'm-cargo', 'm-port', 'm-nation', 'm-flag', 'm-rumour', 'm-close', 'm-leave', 'm-hint',
      'tab-market', 'tab-ship', 'mtab-market', 'mtab-ship', 's-hull', 's-crew', 's-sail', 'btn-repair10', 'btn-repairfull',
      'btn-hire1', 'btn-hire5', 'btn-sailtab',
      'mtab-tavern', 'mtab-prices', 'tab-tavern', 'tab-prices', 'tavern-active', 'tavern-offers', 'price-notes', 'upgrade-list',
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
    els['market-list'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-a]') : null;
      if (!btn || btn.disabled) return;
      const row = btn.closest('.m-row');
      if (!row) return;
      UI.flashGood = row.getAttribute('data-good');
      UI.handlers.trade(row.getAttribute('data-good'), btn.getAttribute('data-a'), UI.unit);
    });
    els['market-cats'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-cat]') : null;
      if (!btn) return;
      W.Audio.play('click');
      UI.cat = btn.getAttribute('data-cat');
      UI.refreshMarket(UI.stateRef);
    });
    els['market-unit'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-u]') : null;
      if (!btn) return;
      W.Audio.play('click');
      UI.unit = btn.getAttribute('data-u');
      UI.refreshMarket(UI.stateRef);
    });
    ['market', 'ship', 'tavern', 'prices'].forEach(function (tab) {
      els['mtab-' + tab].addEventListener('click', function () { W.Audio.play('click'); UI.switchTab(tab); });
    });
    els['tab-tavern'].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button[data-c]') : null;
      if (!btn || btn.disabled) return;
      W.Audio.play('click');
      if (btn.getAttribute('data-c') === 'accept') UI.handlers.contractAccept(btn.getAttribute('data-id'), btn.getAttribute('data-port'));
      else UI.handlers.contractDeliver(btn.getAttribute('data-id'));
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
  UI.closeEncounter = function () { els['encounter-screen'].classList.add('hidden'); };

  /* ---------- market ---------- */
  UI.openMarket = function (port, st) {
    UI.stateRef = st;
    els['m-port'].textContent = port.name;
    els['m-nation'].textContent = W.NATIONS[port.nation].name + ' port';
    els['m-hint'].textContent = port.blurb + ' Pick a goods type and a trade size, then press Sell or Buy.';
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
    ['market', 'ship', 'tavern', 'prices'].forEach(function (t) {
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

    /* goods type chips and trade size buttons (Port Royale 2 style trade window) */
    Array.prototype.forEach.call(els['market-cats'].children, function (b) {
      const on = b.getAttribute('data-cat') === UI.cat;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Array.prototype.forEach.call(els['market-unit'].children, function (b) {
      b.classList.toggle('active', b.getAttribute('data-u') === UI.unit);
    });
    const unitTxt = UI.unit === 'max' ? 'Max' : UI.unit;

    let html = '';
    W.GOODS.forEach(function (g) {
      if (UI.cat !== 'all' && g.cat !== UI.cat) return;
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
      const best = W.Econ.bestKnown(st, g.id, port.id);
      let knownHtml = '';
      if (best) {
        const age = Math.max(0, Math.floor(st.day - best.day));
        const up = best.dir === 'up', down = best.dir === 'down';
        knownHtml = '<span class="m-known">Best known elsewhere: <b>' + W.Ports.byId[best.portId].name + ' ' + best.price + '</b>'
          + (up ? ' <i class="pk-arrow pk-up" aria-label="price rose">▲</i>' : down ? ' <i class="pk-arrow pk-down" aria-label="price fell">▼</i>' : '')
          + ' <small>' + (age <= 0 ? 'today' : age + 'd ago') + '</small></span>';
      }
      /* price tracker: what you paid on average for the goods in your hold */
      const avg = owned > 0 ? W.Ship.costOf(ship, g.id) : null;
      let paidHtml = '';
      if (owned > 0 && avg != null) {
        const diff = price - avg;
        const abs = Math.abs(diff).toFixed(1);
        const totAbs = Math.abs(diff * owned).toFixed(0);
        paidHtml = '<div class="m-paid">Paid <b>' + avg.toFixed(1) + '</b> avg each · price now <b>' + price + '</b>'
          + ' <span class="' + (diff >= 0 ? 'pl-up' : 'pl-down') + '">' + (diff >= 0 ? '+' : '−') + abs + ' each (' + (diff >= 0 ? '+' : '−') + totAbs + ' total)</span></div>';
      } else if (owned > 0) {
        paidHtml = '<div class="m-paid">No average price recorded for this cargo.</div>';
      }
      const scarce = W.Econ.scarce(ps);

      html += '<div class="m-row" data-good="' + g.id + '" data-cat="' + g.cat + '">'
        + '<div class="m-info">'
        + '<span class="m-ic">' + g.icon + '</span>'
        + '<div class="m-nm"><b>' + g.name + '</b>' + tag + '</div>'
        + '<div class="m-pr"><b>' + price + '</b><small class="' + verdict + '">' + (verdict === 'fair' ? 'fair price' : verdict) + '</small></div>'
        + '</div>'
        + '<div class="m-info2"><span>Market stock <b' + (scarce ? ' class="stock-scarce"' : '') + '>' + Math.floor(ps.stock) + '</b></span><span>In your hold <b>' + owned + '</b></span>' + knownHtml + '</div>'
        + paidHtml
        + '<div class="m-trade">'
        + '<button class="tb sell" data-a="sell"' + (owned >= 1 ? '' : ' disabled') + ' aria-label="Sell ' + unitTxt + ' ' + g.name + '">◀ Sell ' + unitTxt + '</button>'
        + '<button class="tb buy" data-a="buy"' + (canBuy ? '' : ' disabled') + ' aria-label="Buy ' + unitTxt + ' ' + g.name + '">Buy ' + unitTxt + ' ▶</button>'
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

    /* upgrades, tavern jobs and price notes */
    UI.renderUpgrades(ship);
    UI.renderTavern(st, port);
    UI.renderPrices(st);
    const readyN = W.Contracts.readyAt(st, port.id).length;
    els['mtab-tavern'].textContent = readyN ? 'Tavern (' + readyN + ')' : 'Tavern';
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

  function contractCard(c, st, portId, isOffer) {
    const g = W.Goods.byId[c.good], to = W.Ports.byId[c.to];
    if (isOffer) {
      const full = st.contracts.active.length >= W.Contracts.CFG.MAX_ACTIVE;
      return '<div class="contract">'
        + '<div class="ct-txt"><h3>' + c.qty + ' ' + g.name + ' to ' + to.name + '</h3>'
        + '<p>Reward <b>' + W.fmt(c.reward) + ' gold</b> · ' + c.days + ' day' + (c.days === 1 ? '' : 's') + ' to deliver</p></div>'
        + '<div class="ct-btns"><button class="btn small primary" data-c="accept" data-id="' + c.id + '" data-port="' + portId + '"' + (full ? ' disabled' : '') + '>Accept</button></div>'
        + '</div>';
    }
    const have = st.ship.cargo[c.good] || 0;
    const ready = W.Contracts.deliverable(st, c, portId);
    const left = W.Contracts.daysLeft(st, c);
    const where = c.to === portId ? 'Deliver here' : 'Deliver at ' + to.name;
    return '<div class="contract' + (ready ? ' ready' : '') + '">'
      + '<div class="ct-txt"><h3>' + c.qty + ' ' + g.name + ' to ' + to.name + '</h3>'
      + '<p>Reward <b>' + W.fmt(c.reward) + ' gold</b> · ' + left + ' day' + (left === 1 ? '' : 's') + ' left · In hold ' + have + ' / ' + c.qty + ' · ' + where + '</p></div>'
      + '<div class="ct-btns">' + (ready ? '<button class="btn small primary" data-c="deliver" data-id="' + c.id + '">Deliver</button>' : '') + '</div>'
      + '</div>';
  }

  UI.renderTavern = function (st, port) {
    const active = st.contracts.active;
    els['tavern-active'].innerHTML = active.length
      ? active.map(function (c) { return contractCard(c, st, port.id, false); }).join('')
      : '<p class="tav-empty">You carry no contracts yet. Take one below, then bring the goods to the right port before the day runs out.</p>';
    const offers = W.Contracts.offersAt(st, port.id);
    els['tavern-offers'].innerHTML = offers.length
      ? offers.map(function (c) { return contractCard(c, st, port.id, true); }).join('')
      : '<p class="tav-empty">No offers right now. Come back tomorrow.</p>';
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
      body += '<tr data-good="' + g.id + '"><th class="pk-good"><span class="pk-ic">' + g.icon + '</span>' + g.name + '</th>';
      W.PORTS.forEach(function (p) {
        if (p.id === cur) {
          const live = W.Econ.priceOf(st.markets[p.id][g.id], g);
          body += '<td class="cur" data-port="' + p.id + '"><b>' + live + '</b><small>here</small></td>';
        } else {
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
  };

  /* ---------- HUD ---------- */
  let last = { gold: -1, cargo: '', date: '', hull: -1, crew: -1, sail: -1, wind: '', trade: null, battle: null, fireState: '', bbHint: '' };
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
