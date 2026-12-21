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
    if (!hist || hist.length < 2) return '<small class="m-chart-empty">No price history yet.</small>';
    const w = 230, h = 58, pad = 4;
    const min = Math.min.apply(null, hist);
    const max = Math.max.apply(null, hist);
    const range = (max - min) || 1;
    const pts = hist.map(function (v, i) {
      const x = pad + (i / (hist.length - 1)) * (w - pad * 2);
      const y = pad + (1 - (v - min) / range) * (h - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="m-chart-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-label="Price history">'
      + '<polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
      + '</svg>'
      + '<small class="m-chart-meta">low ' + min + ' · high ' + max + ' · now ' + hist[hist.length - 1] + ' · ' + hist.length + ' days</small>';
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