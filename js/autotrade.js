/* Windward · autonomous trade for Trade Office route stops */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const A = {};
  const RESERVE = 200;
  const FEE = 0.25; /* Trade Office takes 25% of every route sale */
  A.FEE = FEE;
  const LOT = 20;   /* most units of one good auto trade will buy at one stop */
  A.LOT = LOT;

  function hasOffice(st, portId) {
    return !!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, portId, 'trade_office'));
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
    const keptParts = [];
    const skipped = [];
    let soldTotal = 0;
    const unsellableHeld = {};

    /* sell cargo only when it clears cost * 1.10 per unit */
    Object.keys(ship.cargo || {}).forEach(function (gid) {
      const qty = ship.cargo[gid] || 0;
      if (qty <= 0) return;
      const good = W.Goods && W.Goods.byId ? W.Goods.byId[gid] : null;
      if (!good) return;
      const ps = st.markets && st.markets[port.id] && st.markets[port.id][gid];
      if (!ps) return;
      let cost = (W.Ship && typeof W.Ship.costOf === 'function') ? W.Ship.costOf(ship, gid) : null;
      if (cost == null) cost = good.base;
      const threshold = cost * 1.10;

      let sellQty = 0;
      let total = 0;
      for (let k = 1; k <= qty; k++) {
        const price = (W.Econ && typeof W.Econ.sellUnitPrice === 'function') ? W.Econ.sellUnitPrice(ps, good, k)
          : ((W.Econ && typeof W.Econ.priceAt === 'function') ? W.Econ.priceAt(ps, good, ps.stock + k) : 0);
        if (!(price >= threshold)) break;
        total += price;
        sellQty++;
      }

      if (sellQty <= 0) {
        keptParts.push('Kept ' + qty + ' ' + good.name + ' (no profit in ' + port.name + ')');
        unsellableHeld[gid] = true;
        return;
      }

      const fee = Math.round(total * FEE);
      const net = total - fee;
      if (W.Econ && typeof W.Econ.applySell === 'function') W.Econ.applySell(ps, sellQty);
      st.ship.gold = (st.ship.gold || 0) + net;
      route.profit = (route.profit || 0) + net;
      soldTotal += net;
      const left = qty - sellQty;
      if (left > 0) ship.cargo[gid] = left;
      else delete ship.cargo[gid];
      if (W.Ship && typeof W.Ship.recordSell === 'function') W.Ship.recordSell(ship, gid, left);
      const profit = Math.round(net - sellQty * cost);
      soldParts.push('sold ' + sellQty + ' ' + good.name + ' in ' + port.name + ' for ' + net + ' gold after ' + fee + ' gold Trade Office fee (profit ' + profit + ')');
      if (left > 0) {
        keptParts.push('Kept ' + left + ' ' + good.name + ' (no profit in ' + port.name + ')');
        unsellableHeld[gid] = true;
      }
    });

    /* buy only cheap produced goods with a profitable destination on the route */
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

        if (ship.cargo && ship.cargo[gid] > 0 && unsellableHeld[gid]) {
          skipped.push(gid + ' (unsellable held)'); return;
        }

        const destInfos = otherOfficeStops.map(function (s) {
          const dps = st.markets && st.markets[s.portId] && st.markets[s.portId][gid];
          const portObj = W.Ports && W.Ports.byId ? W.Ports.byId[s.portId] : null;
          const demanded = !!(portObj && Array.isArray(portObj.demands) && portObj.demands.indexOf(gid) >= 0);
          return { stop: s, ps: dps, demanded: demanded };
        }).filter(function (d) { return !!d.ps; });

        if (!destInfos.length) { skipped.push(gid + ' (no destination)'); return; }

        const freeHold = (W.Ship && typeof W.Ship.cargoFree === 'function') ? W.Ship.cargoFree(ship) : 0;
        if (freeHold <= 0) { skipped.push(gid + ' (hold full)'); return; }
        const maxByStock = Math.max(0, Math.floor(ps.stock) - 5);
        const capQty = Math.min(maxByStock, freeHold, LOT);
        if (capQty <= 0) { skipped.push(gid + ' (no stock)'); return; }

        const held = (ship.cargo && ship.cargo[gid]) || 0;
        let qty = 0;
        let total = 0;
        for (let k = 0; k < capQty; k++) {
          const buyP = (W.Econ && typeof W.Econ.priceAt === 'function') ? W.Econ.priceAt(ps, good, ps.stock - k) : price;
          if ((st.ship.gold || 0) - total - buyP < RESERVE) break;

          const unitIndex = held + qty;
          let bestDestPrice = -Infinity;
          destInfos.forEach(function (d) {
            const q1 = (W.Econ && typeof W.Econ.quoteSell === 'function') ? W.Econ.quoteSell(d.ps, good, unitIndex + 1) : 0;
            const q0 = (W.Econ && typeof W.Econ.quoteSell === 'function') ? W.Econ.quoteSell(d.ps, good, unitIndex) : 0;
            const marginal = q1 - q0;
            const score = marginal + (d.demanded ? 0.0001 : 0);
            if (score > bestDestPrice) bestDestPrice = marginal;
          });

          if (!(bestDestPrice * (1 - FEE) >= buyP * 1.25)) break;
          total += buyP;
          qty++;
        }

        if (qty <= 0) { skipped.push(gid + ' (no profitable destination)'); return; }

        if (W.Ship && typeof W.Ship.recordBuy === 'function') W.Ship.recordBuy(ship, gid, qty, total);
        if (W.Econ && typeof W.Econ.applyBuy === 'function') W.Econ.applyBuy(ps, qty);
        st.ship.gold = Math.max(RESERVE, (st.ship.gold || 0) - total);
        ship.cargo[gid] = (ship.cargo[gid] || 0) + qty;
        route.profit = (route.profit || 0) - total;
        boughtParts.push('bought ' + qty + ' ' + good.name + ' in ' + port.name + ' for ' + total + ' gold');
      });
    }

    const parts = soldParts.concat(boughtParts).concat(keptParts);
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
