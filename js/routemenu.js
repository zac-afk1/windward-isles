/* Windward · Routes screen */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const M = { open: false, view: 'list', editingId: null, draft: null, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }

  function firstOfficePortId() {
    const G = game();
    const st = G && G.state;
    const offices = (W.PORTS || []).filter(function (p) {
      return W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office');
    });
    return offices.length ? offices[0].id : '';
  }

  const OFFICER_NAMES = { '': 'No officer (captain only)', boatswain: 'Silas Crowe (Boatswain)', gunner: 'Mara Vane (Gunner)', quartermaster: 'Ezra Hale (Quartermaster)', navigator: 'Old Bess (Navigator)' };

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-routes')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-routes';
    btn.className = 'btn small ghost routes-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open routes');
    btn.innerHTML = 'Routes';
    btn.addEventListener('click', function () { sfx('click'); M.show(); });
    head.insertBefore(btn, head.firstChild);
    return true;
  }

  function buildPanel() {
    const app = $('app') || document.body;
    if ($('routes-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'routes-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="routes-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="routes-title">'
      + '<div class="city-head">'
      + '<div><h2 id="routes-title">Trade Routes</h2><p id="routes-sub">Ships that sail on their own</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close routes" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="city-strip">'
      + '<div class="tav-stat"><span>Gold</span><b id="routes-gold">0</b></div>'
      + '<div class="tav-stat"><span>Routes</span><b id="routes-count">0</b></div>'
      + '</div>'
      + '<div class="city-body" id="routes-body"></div>'
      + '</div>';
    app.appendChild(screen);
    M.els.screen = screen;
    M.els.body = $('routes-body');
    M.els.gold = $('routes-gold');
    M.els.count = $('routes-count');
    M.els.sub = $('routes-sub');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { M.hide(); return; }
      if (e.target === screen) { M.hide(); return; }

      const actBtn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (actBtn && !actBtn.disabled) {
        const act = actBtn.getAttribute('data-act');
        const id = +actBtn.getAttribute('data-id');
        if (act === 'new') { sfx('click'); if (M.startCreate() !== false) M.render(); return; }
        if (act === 'to-city') { sfx('click'); M.hide(true); if (W.CityMenu) W.CityMenu.show(); return; }
        if (act === 'cancel') { sfx('click'); M.view = 'list'; M.editingId = null; M.draft = null; M.render(); return; }
        if (act === 'save') { sfx('click'); M.saveDraft(); return; }
        if (act === 'pause') { sfx('click'); const r = W.Routes.pause(game().state, id); if (r && r.ok && W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); saveGame(); M.render(); return; }
        if (act === 'resume') { sfx('click'); const r = W.Routes.resume(game().state, id); if (r && r.ok && W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); saveGame(); M.render(); return; }
        if (act === 'recall') { sfx('click'); const r = W.Routes.recall(game().state, id); if (r && r.ok && W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); saveGame(); M.render(); return; }
        if (act === 'edit') { sfx('click'); M.startEdit(id); M.render(); return; }
        if (act === 'addstop') { sfx('click'); M.draft.stops.push({ portId: firstOfficePortId(), ops: [], auto: false }); M.render(); return; }
        if (act === 'removestop') { sfx('click'); const i = +actBtn.getAttribute('data-idx'); M.draft.stops.splice(i, 1); if (!M.draft.stops.length) M.draft.stops.push({ portId: firstOfficePortId(), ops: [], auto: false }); M.render(); return; }
        if (act === 'addop') { sfx('click'); const i = +actBtn.getAttribute('data-idx'); M.draft.stops[i].ops.push({ type: 'buy', goodId: W.GOODS[0].id, qty: 10 }); M.render(); return; }
        if (act === 'removeop') { sfx('click'); const si = +actBtn.getAttribute('data-si'); const oi = +actBtn.getAttribute('data-oi'); M.draft.stops[si].ops.splice(oi, 1); M.render(); return; }
      }

      // select / input changes handled via change events separately
    });

    screen.addEventListener('change', function (e) {
      const t = e.target;
      if (!t || !M.draft) return;
      if (t.getAttribute('data-field') === 'name') { M.draft.name = t.value; return; }
      if (t.getAttribute('data-field') === 'ship') { M.draft.shipIndex = +t.value; return; }
      if (t.getAttribute('data-field') === 'captain') { M.draft.captain = t.value; return; }
      const stopIdx = t.getAttribute('data-stop');
      if (stopIdx !== null) {
        const i = +stopIdx;
        if (t.getAttribute('data-sfield') === 'port') {
          M.draft.stops[i].portId = t.value;
          const hasOff = !!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(game().state, t.value, 'trade_office'));
          if (!hasOff) M.draft.stops[i].auto = false;
          M.render();
          return;
        }
        if (t.getAttribute('data-sfield') === 'auto') M.draft.stops[i].auto = !!t.checked;
        const opIdx = t.getAttribute('data-op');
        if (opIdx !== null) {
          const oi = +opIdx;
          const op = M.draft.stops[i].ops[oi];
          if (!op) return;
          if (t.getAttribute('data-ofield') === 'type') op.type = t.value;
          if (t.getAttribute('data-ofield') === 'good') op.goodId = t.value;
          if (t.getAttribute('data-ofield') === 'qty') { op.qty = (t.value === 'max') ? 'max' : Math.max(1, Math.floor(+t.value || 1)); }
        }
      }
    });

    window.addEventListener('keydown', function (e) {
      if (W.isTextEntryTarget && W.isTextEntryTarget(e.target)) return;
      if (e.key === 'Escape' && M.open) {
        e.preventDefault(); e.stopImmediatePropagation(); M.hide();
      }
    }, true);
  }

  M.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || M.open) return;
    M.open = true; M.view = 'list'; M.editingId = null; M.draft = null;
    M.render();
    M.els.screen.classList.remove('hidden');
    if (M.els.body) M.els.body.scrollTop = 0;
  };
  M.hide = function (silent) {
    if (!M.open) return;
    M.open = false;
    if (M.els.screen) M.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  M.startCreate = function () {
    if (!firstOfficePortId()) {
      if (W.UI && W.UI.toast) W.UI.toast('Build a Trade Office first (City menu, 1,500 gold).', 'warn');
      sfx('deny');
      return false;
    }
    M.view = 'create'; M.editingId = null;
    M.draft = { name: '', shipIndex: -1, captain: '', stops: [{ portId: firstOfficePortId(), ops: [], auto: false }] };
  };

  M.startEdit = function (id) {
    const r = W.Routes.byId(game().state, id);
    if (!r) return;
    M.view = 'create'; M.editingId = id;
    M.draft = {
      name: r.name, shipIndex: r.shipIndex, captain: r.captain,
      stops: r.stops.map(function (s) {
        return {
          portId: s.portId,
          ops: s.ops.map(function (o) { return { type: o.type, goodId: o.goodId, qty: o.qty }; }),
          auto: !!s.auto
        };
      })
    };
  };

  M.saveDraft = function () {
    const G = game(); const st = G && G.state;
    if (!st || !M.draft) return;
    const d = M.draft;
    if (d.shipIndex < 0) { if (W.UI && W.UI.toast) W.UI.toast('Choose a ship.', 'warn'); sfx('deny'); return; }
    // if editing, recall old first to free ship? The ship stays same; update in place.
    if (M.editingId) {
      const r = W.Routes.byId(st, M.editingId);
      if (r) {
        // if ship changed, check availability
        if (r.shipIndex !== d.shipIndex) {
          for (let i = 0; i < st.routes.length; i++) {
            if (st.routes[i].id !== M.editingId && st.routes[i].shipIndex === d.shipIndex) {
              if (W.UI && W.UI.toast) W.UI.toast('That ship is already on a route.', 'warn'); sfx('deny'); return;
            }
          }
          if (d.shipIndex === st.activeShip) {
            if (W.UI && W.UI.toast) W.UI.toast('This is your active ship. Switch to another ship first.', 'warn'); sfx('deny'); return;
          }
        }
        r.name = d.name || r.name;
        r.shipIndex = d.shipIndex;
        r.captain = d.captain;
        r.stops = W.Routes.ensureState ? d.stops : d.stops;
        // normalize via create? Just assign normalized by re-running norm through a temp create? Use R.create validation not. We'll normalize manually:
        const normStops = [];
        d.stops.forEach(function (s) {
          const p = W.Ports.byId[s.portId]; if (!p) return;
          if (!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office'))) return;
          const ops = [];
          (s.ops || []).forEach(function (o) {
            const g = W.Goods.byId[o.goodId]; if (!g) return;
            const type = (o.type === 'buy' || o.type === 'sell' || o.type === 'sellall') ? o.type : 'buy';
            let qty = o.qty; if (qty !== 'max') qty = Math.max(1, Math.floor(+qty || 1));
            ops.push({ type: type, goodId: o.goodId, qty: qty });
          });
          normStops.push({ portId: s.portId, ops: ops, auto: (W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, s.portId, 'trade_office')) ? !!s.auto : false });
        });
        if (!normStops.length) { if (W.UI && W.UI.toast) W.UI.toast('A route needs at least one stop.', 'warn'); sfx('deny'); return; }
        r.stops = normStops;
        r.currentStop = 0; r.phase = 'processing'; r.pendingProcess = true; r.legElapsed = 0;
        r.originPort = normStops[0].portId; r.destPort = normStops[normStops.length > 1 ? 1 : 0].portId;
        r.destStopIndex = normStops.length > 1 ? 1 : 0;
        r.legDuration = W.Routes.travelTime(r.originPort, r.destPort);
        const ship = st.ships[r.shipIndex];
        const fp = W.Ports.byId[normStops[0].portId];
        ship.x = fp.dock.x; ship.y = fp.dock.y; ship.speed = 0; ship.target = null; ship.route = [];
        r.pos = { x: ship.x, y: ship.y };
        if (W.UI && W.UI.toast) W.UI.toast('Route updated.', 'ok');
      }
    } else {
      const res = W.Routes.create(st, { name: d.name, stops: d.stops, shipIndex: d.shipIndex, captain: d.captain });
      if (!res.ok) { if (W.UI && W.UI.toast) W.UI.toast(res.msg, 'warn'); sfx('deny'); return; }
      if (W.UI && W.UI.toast) W.UI.toast(res.msg, 'ok');
    }
    saveGame();
    if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
    M.view = 'list'; M.editingId = null; M.draft = null;
    M.render();
  };

  M.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !M.els.body) return;
    if (W.Routes) W.Routes.ensureState(st);
    M.els.gold.textContent = W.fmt(st.ship.gold);
    M.els.count.textContent = String((st.routes || []).length);
    M.els.sub.textContent = (st.docked ? W.Ports.byId[st.docked].name : 'In port') + ' · routes';

    if (M.view === 'create') {
      M.els.body.innerHTML = M.renderCreate(st);
      return;
    }
    M.els.body.innerHTML = M.renderList(st);
  };

  M.renderList = function (st) {
    const offices = (W.PORTS || []).filter(function (p) {
      return W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office');
    });
    let html = '';
    if (!offices.length) {
      /* no Trade Office yet: say what is missing and how to fix it */
      const cost = (W.Buildings && typeof W.Buildings.costFor === 'function' && st.docked) ? W.Buildings.costFor(st, st.docked, 'trade_office') : 1500;
      html += '<div class="route-locked">'
        + '<h3>Trade routes need a Trade Office</h3>'
        + '<p>A route stop must be a port where your company has a <b>Trade Office</b>.</p>'
        + '<p>The office costs <b>' + W.fmt(cost) + ' gold</b>'
        + (cost < 1500 ? ' here in your home port.' : ' (half price in your home port).')
        + ' Open <b>City</b> in port and build the Trade Office to start.</p>'
        + '<button class="btn small primary" data-act="to-city" type="button">Open City</button>'
        + '</div>';
    } else {
      const feePct = Math.round(((W.Routes && W.Routes.ROUTE_FEE) || 0.15) * 100);
      html += '<div style="margin-bottom:10px;"><button class="btn small primary" data-act="new">+ New route</button></div>';
      html += '<p style="margin:0 0 8px 0;font-size:.8rem;opacity:.8;">Trade Offices take ' + feePct + '% of route sales. Route ships pay crew wages for each day at sea.</p>';
    }
    const routes = st.routes || [];
    if (!routes.length) {
      html += '<p class="tav-empty">' + (offices.length ? 'No routes yet. Create one to send a ship trading on its own.' : 'No routes yet.') + '</p>';
      return html;
    }
    const groups = {};
    routes.forEach(function (r) {
      if (!groups[r.name]) groups[r.name] = [];
      groups[r.name].push(r);
    });
    Object.keys(groups).forEach(function (name) {
      const grp = groups[name];
      const shipCount = grp.length;
      let totalProfit = 0;
      grp.forEach(function (r) { totalProfit += (r.profit || 0); });
      html += '<div class="route-row">';
      html += '<h3>' + name + ' <span style="opacity:.7;font-size:.8rem;">(' + shipCount + ' ship' + (shipCount === 1 ? '' : 's') + ')</span></h3>';
      grp.forEach(function (r) {
        const ship = st.ships[r.shipIndex];
        const shipNm = ship ? (ship.name || ((W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(ship.type || 'sloop').name : (ship.type || 'ship'))) : '—';
        const capNm = OFFICER_NAMES[r.captain] || (r.captain || 'No officer');
        const stop = r.stops[r.currentStop];
        const portNm = stop ? (W.Ports.byId[stop.portId] ? W.Ports.byId[stop.portId].name : stop.portId) : '—';
        const status = r.status === 'paused' ? 'Paused' : (r.phase === 'traveling' ? 'Sailing' : 'In port');
        const logLines = (r.log || []).slice(-2).map(function (l) { return '<div>' + l + '</div>'; }).join('');
        html += '<div style="margin:6px 0; padding-left:8px; border-left:2px solid rgba(226,178,74,.35);">';
        html += '<p><b>' + shipNm + '</b> · ' + status + '</p>';
        html += '<p>Captain: ' + capNm + ' · Current stop: ' + portNm + '</p>';
        const escs = (r.escorts || []).map(function (idx) { return st.ships[idx]; }).filter(Boolean);
        if (escs.length) html += '<p>Escorts: ' + escs.map(function (s) { return s.name + ' (Fight ' + ((W.Combat && W.Combat.strength) ? W.Combat.strength(s, st) : 0) + ')'; }).join(', ') + '</p>';
        html += '<div class="route-log">' + (logLines || '<div>No log yet.</div>') + '</div>';
        html += '<div class="route-actions">'
          + (r.status === 'paused' ? '<button class="btn small primary" data-act="resume" data-id="' + r.id + '">Resume</button>' : '<button class="btn small" data-act="pause" data-id="' + r.id + '">Pause</button>')
          + '<button class="btn small ghost" data-act="recall" data-id="' + r.id + '">Recall ship</button>'
          + '<button class="btn small ghost" data-act="edit" data-id="' + r.id + '">Edit</button>'
          + '</div>';
        html += '</div>';
      });
      html += '<p>Total profit: ' + W.fmt(totalProfit) + ' gold</p>';
      html += '</div>';
    });
    return html;
  };

  M.renderCreate = function (st) {
    const d = M.draft;
    const shipOpts = st.ships.map(function (sh, idx) {
      const nm = (W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(sh.type || 'sloop').name : (sh.type || 'ship');
      const shipName = (sh.name && sh.name.trim()) ? sh.name.trim() : (nm + ' ' + (idx + 1));
      const active = idx === st.activeShip ? ' (active)' : '';
      const onRoute = (st.routes || []).some(function (r) { return r.shipIndex === idx && r.id !== M.editingId; });
      const disabled = onRoute ? ' disabled' : '';
      const label = shipName + active + (onRoute ? ' (on route)' : '');
      return '<option value="' + idx + '"' + (d.shipIndex === idx ? ' selected' : '') + disabled + '>' + label + '</option>';
    }).join('');
    const capOpts = [''].concat(Object.keys(OFFICER_NAMES).filter(function (k) { return k !== ''; })).map(function (k) {
      // only show hired officers? show all but mark locked? Show all for simplicity
      return '<option value="' + k + '"' + (d.captain === k ? ' selected' : '') + '>' + OFFICER_NAMES[k] + '</option>';
    }).join('');
    // tavern officers filter: if W.Tavern available, only show hired + none
    let capOptionsHtml = '<option value="">No officer (captain only)</option>';
    if (W.Tavern && W.Tavern.state && Array.isArray(W.Tavern.state.officers)) {
      capOptionsHtml = '<option value="">No officer (captain only)</option>' +
        W.Tavern.state.officers.map(function (id) { return '<option value="' + id + '"' + (d.captain === id ? ' selected' : '') + '>' + (OFFICER_NAMES[id] || id) + '</option>'; }).join('');
    } else {
      capOptionsHtml = '<option value="">No officer (captain only)</option>' +
        ['boatswain', 'gunner', 'quartermaster', 'navigator'].map(function (id) {
          return '<option value="' + id + '"' + (d.captain === id ? ' selected' : '') + '>' + OFFICER_NAMES[id] + '</option>';
        }).join('');
    }

    const portOpts = W.PORTS.map(function (p) { return p; }).map(function (p) {
      return function (selected) { return '<option value="' + p.id + '"' + (selected === p.id ? ' selected' : '') + '>' + p.name + '</option>'; };
    });
    const goodOpts = W.GOODS.map(function (g) { return g; });

    let html = '<div class="route-create">';
    html += '<h3>' + (M.editingId ? 'Edit route' : 'New route') + '</h3>';
    html += '<label>Name</label>';
    html += '<input type="text" data-field="name" value="' + (d.name || '') + '" placeholder="Route name">';
    html += '<label>Ship</label>';
    html += '<select data-field="ship"><option value="-1">Choose a ship…</option>' + shipOpts + '</select>';
    html += '<label>Captain / officer</label>';
    html += '<select data-field="captain">' + capOptionsHtml + '</select>';

    html += '<h4 style="margin:10px 0 4px 0;">Stops</h4>';
    d.stops.forEach(function (stop, si) {
      html += '<div class="route-stop">';
      html += '<label>Port</label>';
      html += '<select data-stop="' + si + '" data-sfield="port">';
      const officePorts = W.PORTS.filter(function (p) { return W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, p.id, 'trade_office'); });
      if (!officePorts.length) {
        html += '<option value="">No Trade Office yet</option>';
      } else {
        officePorts.forEach(function (p) {
          html += '<option value="' + p.id + '"' + (stop.portId === p.id ? ' selected' : '') + '>' + p.name + '</option>';
        });
      }
      html += '</select>';
      const isOffice = W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, stop.portId, 'trade_office');
      html += '<label class="route-auto"><input type="checkbox" data-stop="' + si + '" data-sfield="auto"' + (stop.auto && isOffice ? ' checked' : '') + (isOffice ? '' : ' disabled') + '><span>Auto trade at this stop' + (isOffice ? '' : ' (needs Trade Office)') + '</span></label>';
      html += '<div style="margin-top:6px;">';
      (stop.ops || []).forEach(function (op, oi) {
        html += '<div class="route-op">';
        html += '<select data-stop="' + si + '" data-op="' + oi + '" data-ofield="type">';
        ['buy', 'sell', 'sellall'].forEach(function (t) {
          const lab = t === 'buy' ? 'Buy' : (t === 'sell' ? 'Sell' : 'Sell all');
          html += '<option value="' + t + '"' + (op.type === t ? ' selected' : '') + '>' + lab + '</option>';
        });
        html += '</select>';
        html += '<select data-stop="' + si + '" data-op="' + oi + '" data-ofield="good">';
        W.GOODS.forEach(function (g) {
          html += '<option value="' + g.id + '"' + (op.goodId === g.id ? ' selected' : '') + '>' + g.name + '</option>';
        });
        html += '</select>';
        if (op.type !== 'sellall') {
          html += '<input type="number" min="1" data-stop="' + si + '" data-op="' + oi + '" data-ofield="qty" value="' + (op.qty === 'max' ? 10 : (op.qty || 10)) + '">';
        } else {
          html += '<span style="font-size:.8rem;opacity:.7;">all cargo</span>';
        }
        html += '<button class="btn small ghost" data-act="removeop" data-si="' + si + '" data-oi="' + oi + '">✕</button>';
        html += '</div>';
      });
      html += '<button class="btn small" data-act="addop" data-idx="' + si + '">+ Add buy/sell</button>';
      html += '</div>';
      html += '<button class="btn small ghost" data-act="removestop" data-idx="' + si + '">Remove stop</button>';
      html += '</div>';
    });
    html += '<div style="margin:8px 0;"><button class="btn small" data-act="addstop">+ Add stop</button></div>';

    html += '<div class="route-actions" style="margin-top:10px;">';
    html += '<button class="btn small primary" data-act="save">Save route</button>';
    html += '<button class="btn small ghost" data-act="cancel">Cancel</button>';
    html += '</div>';
    html += '</div>';
    return html;
  };

  function boot() {
    if (!W.game || !W.UI || !W.Routes) { setTimeout(boot, 60); return; }
    buildPanel();
    addHeaderButton();
    W.Routes.ensureState(W.game.state);
    requestAnimationFrame(function loop() { requestAnimationFrame(loop); });
  }

  M.close = M.hide;
  M.isOpen = function () { return M.open; };
  W.RouteMenu = M;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();