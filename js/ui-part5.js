        + officeTag + '</span>';
    }
    /* price tracker: what you paid on average for the goods in your hold */
    const avg = owned > 0 ? W.Ship.costOf(ship, good.id) : null;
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

  UI.renderPrices = function (st) {
    const known = st.known || {};
    const cur = st.docked;
    const portsInOrder = (cur && W.PORTS.some(function (p) { return p.id === cur; }))
      ? W.PORTS.filter(function (p) { return p.id === cur; }).concat(W.PORTS.filter(function (p) { return p.id !== cur; }))
      : W.PORTS.slice();
    let head = '<tr><th class="pk-good">Good</th>';
    portsInOrder.forEach(function (p) {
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
      body += '<tr data-good="' + g.id + '"' + (sel ? ' class="sel"' : '') + '><th class="pk-good"><span class="pk-ic">' + g.icon + '</span>' + g.name + '<i class="pk-cue" aria-hidden="true">' + (sel ? '▾' : '▸') + '</i>' + chartBtn + onBoard + '</th>';
      portsInOrder.forEach(function (p) {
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
    els['price-notes'].innerHTML = '<table class="pk-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
    const flash = UI.flashGood;
    UI.flashGood = null;
    if (flash) {
      const row = els['price-notes'].querySelector('tr[data-good="' + flash + '"]');
      if (row) {
        row.classList.add('flash');