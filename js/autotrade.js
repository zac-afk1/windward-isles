/* Windward · autonomous trade for Trade Office route stops */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const A = {};
  const RESERVE = 200;

  function hasOffice(st, portId) {
    return !!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, portId, 'trade_office'));
  }

  function bestFuturePrice(st, route, currentPortId, goodId) {
    let best = null;
    (route.stops || []).forEach(function (s) {
      if (!s || s.portId === currentPortId) return;
      if (!hasOffice(st, s.portId)) return;
      const ps = st.markets && st.markets[s.portId] && st.markets[s.portId][goodId];
      const good = W.Goods && W.Goods.byId ? W.Goods.byId[goodId] : null;
      if (!ps || !good) return;
      const price = (W.Econ && typeof W.Econ.priceOf === 'function') ? W.Econ.priceOf(ps, good) : null;
      if (price == null) return;
      if (!best || price > best.price) best = { portId: s.portId, price: price };
    });
    return best;
  }

  function trimLog(route) {
    if (route.log && route.log.length > 8) route.log = route.log.slice(-8);
  }

  A.process = function (route, st, ship, port) {
    if (!route || !st || !ship || !port) return;
    if (!hasOffice(st, port.id)) {
      const note = 'No Trade Office in ' + port.name + ', so auto trade is skipped.';
      route.log.push(note);
      trimLog(route);
      if (W.Company && typeof W.Company.recordRoute === 'function') W.Company.recordRoute(st, 0, note);
      return;
    }

    const otherOfficeStops = (route.stops || []).filter(function (s) {
      return s && s.portId !== port.id && hasOffice(st, s.portId);
    });
    const hasOtherOffice = otherOfficeStops.length > 0;

    const soldParts = [];
    const boughtParts = [];
    const skipped = [];
    let soldTotal = 0;

    /* sell goods this port pays well for */
    Object.keys(ship.cargo || {}).forEach(function (gid) {
      const qty = ship.cargo[gid] || 0;
      if (qty <= 0) return;
      const good = W.Goods && W.Goods.byId ? W.Goods.byId[gid] : null;
      if (!good) return;
      const ps = st.markets && st.markets[port.id] && st.markets[port.id][gid];
      if (!ps) return;
      const paysWell = Array.isArray(port.demands) && port.demands.indexOf(gid) >= 0;
      if (!paysWell) return;
      const total = (W.Econ && typeof W.Econ.quoteSell === 'function') ? W.Econ.quoteSell(ps, good, qty) : 0;
      if (W.Econ && typeof W.Econ.applySell === 'function') W.Econ.applySell(ps, qty);
      st.ship.gold = (st.ship.gold || 0) + total;
      route.profit = (route.profit || 0) + total;
      soldTotal += total;
      delete ship.cargo[gid];
      if (W.Ship && typeof W.Ship.recordSell === 'function') W.Ship.recordSell(ship, gid, 0);
      soldParts.push('sold ' + qty + ' ' + good.name + ' in ' + port.name + ' for ' + total + ' gold');
    });

    /* buy goods that are cheap here and worth more at another office port on this route */
    const produces = Array.isArray(port.produces) ? port.produces : [];
    if (st.ship.gold > RESERVE) {
      produces.forEach(function (gid) {
        const good = W.Goods && W.Goods.byId ? W.Goods.byId[gid] : null;
        if (!good) return;
        const ps = st.markets && st.markets[port.id] && st.markets[port.id][gid];
        if (!ps) return;
        if (ps.stock <= 8) { skipped.push(gid + ' (low stock)'); return; }
        const price = (W.Econ && typeof W.Econ.priceOf === 'function') ? W.Econ.priceOf(ps, good) : null;
        if (price == null) return;
        if (price > good.base * 1.05) { skipped.push(gid + ' (not cheap)'); return; }
        const future = bestFuturePrice(st, route, port.id, gid);
        if (!future || future.price <= price * 1.1) { skipped.push(gid + ' (no better office price)'); return; }
        const freeHold = (W.Ship && typeof W.Ship.cargoFree === 'function') ? W.Ship.cargoFree(ship) : 0;
        if (freeHold <= 0) { skipped.push(gid + ' (hold full)'); return; }
        const maxByStock = Math.max(0, Math.floor(ps.stock) - 5);
        const capQty = Math.min(maxByStock, freeHold, 50);
        if (capQty <= 0) { skipped.push(gid + ' (no stock)'); return; }
        let qty = 0;
        let total = 0;
        for (let k = 0; k < capQty; k++) {
          const p = (W.Econ && typeof W.Econ.priceAt === 'function') ? W.Econ.priceAt(ps, good, ps.stock - k) : price;
          if ((st.ship.gold || 0) - total - p < RESERVE) break;
          total += p;
          qty++;
        }
        if (qty <= 0) { skipped.push(gid + ' (not enough gold)'); return; }
        if (W.Ship && typeof W.Ship.recordBuy === 'function') W.Ship.recordBuy(ship, gid, qty, total);
        if (W.Econ && typeof W.Econ.applyBuy === 'function') W.Econ.applyBuy(ps, qty);
        st.ship.gold = Math.max(RESERVE, (st.ship.gold || 0) - total);
        ship.cargo[gid] = (ship.cargo[gid] || 0) + qty;
        route.profit = (route.profit || 0) - total;
        boughtParts.push('bought ' + qty + ' ' + good.name + ' in ' + port.name + ' for ' + total + ' gold');
      });
    }

    const parts = soldParts.concat(boughtParts);
    let note = '';
    if (parts.length) {
      note = parts.join('; ') + '.';
      route.log.push(note);
      trimLog(route);
      if (W.Company && typeof W.Company.recordRoute === 'function') W.Company.recordRoute(st, soldTotal, note);
      return;
    }

    if (!hasOtherOffice) note = 'No other Trade Office stops on this route, so the ship idles in ' + port.name + '.';
    else if ((st.ship.gold || 0) <= RESERVE) note = 'No gold to buy in ' + port.name + ' (keeping ' + RESERVE + ' gold reserve).';
    else if (skipped.length) note = 'Nothing bought in ' + port.name + ': ' + skipped.join(', ') + '.';
    else note = 'Nothing to auto-trade in ' + port.name + '.';
    route.log.push(note);
    trimLog(route);
    if (W.Company && typeof W.Company.recordRoute === 'function') W.Company.recordRoute(st, 0, note);
  };

  W.AutoTrade = A;
})();
