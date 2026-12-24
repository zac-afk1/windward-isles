/* Windward · factions: historical Caribbean powers, reputation and standing */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const F = {};

  const FACTIONS = [
    { id: 'spain', name: 'Spain', nation: 'spain', ports: ['havana', 'santo_domingo', 'cartagena'],
      desc: 'The old empire. Holds the great treasure ports and the Carrera de Indias.',
      allies: [], foes: ['england', 'france', 'netherlands', 'pirates'] },
    { id: 'england', name: 'England', nation: 'england', ports: ['port_royal', 'nassau', 'bridgetown'],
      desc: 'Privateers and sugar islands. Port Royal is its Caribbean heart.',
      allies: ['netherlands'], foes: ['spain', 'france', 'pirates'] },
    { id: 'france', name: 'France', nation: 'france', ports: ['port_au_prince', 'cap_francais'],
      desc: 'New France in the west of Hispaniola. Coffee, indigo and sugar.',
      allies: [], foes: ['spain', 'england', 'pirates'] },
    { id: 'netherlands', name: 'The Netherlands', nation: 'netherlands', ports: ['willemstad'],
      desc: 'The Dutch free-trading entrepot at Willemstad.',
      allies: ['england'], foes: ['spain', 'pirates'] },
    { id: 'denmark', name: 'Denmark', nation: 'denmark', ports: ['st_thomas'],
      desc: 'The Danish West India Company at St Thomas, a free port.',
      allies: [], foes: ['pirates'] },
    { id: 'pirates', name: 'Pirates', nation: 'pirates', ports: ['tortuga'],
      desc: 'The freebooters of the sea. Hostile to every crown.',
      allies: [], foes: ['spain', 'england', 'france', 'netherlands', 'denmark'] }
  ];

  function byId(id) {
    for (let i = 0; i < FACTIONS.length; i++) if (FACTIONS[i].id === id) return FACTIONS[i];
    return null;
  }
  function list() { return FACTIONS.slice(); }

  function freshState() {
    const rep = {};
    FACTIONS.forEach(function (f) { rep[f.id] = (f.id === 'pirates') ? -5 : 0; });
    return { v: 1, rep: rep, letters: {}, homeIsle: { owned: false } };
  }

  function ensureState(st) {
    if (!st) return;
    if (!st.factions || typeof st.factions !== 'object') st.factions = freshState();
    const s = st.factions;
    if (!s.rep || typeof s.rep !== 'object') s.rep = {};
    FACTIONS.forEach(function (f) {
      if (!(f.id in s.rep)) s.rep[f.id] = (f.id === 'pirates') ? -5 : 0;
      if (!isFinite(s.rep[f.id])) s.rep[f.id] = 0;
      s.rep[f.id] = Math.max(-100, Math.min(100, Math.round(+s.rep[f.id] || 0)));
    });
    if (!s.letters || typeof s.letters !== 'object') s.letters = {};
    FACTIONS.forEach(function (f) {
      if (s.letters[f.id] === true) s.letters[f.id] = true; else delete s.letters[f.id];
    });
    /* the player's own island, granted by a governor */
    if (!s.homeIsle || typeof s.homeIsle !== 'object') s.homeIsle = { owned: false };
    const h = s.homeIsle;
    if (h.owned) {
      h.owned = true;
      h.portId = ISLE_ID;
      if (typeof h.name !== 'string' || !h.name.trim()) h.name = ISLE_NAME;
      h.name = h.name.trim().slice(0, 24);
      if (!ISLE_SPECS[h.spec]) h.spec = ISLE_DEFAULT_SPEC;
      if (!h.nation || !byId(h.nation)) h.nation = 'england';
      if (!isleActive) activateIsle(h);
      if (W.Settlement && typeof W.Settlement.ensure === 'function') { try { W.Settlement.ensure(st); } catch (e) {} }
    } else {
      if (isleActive && !islePending) deactivateIsle();
    }
  }

  function portFaction(portId) {
    const p = (W.Ports && W.Ports.byId) ? W.Ports.byId[portId] : null;
    const nation = p ? p.nation : null;
    if (nation && byId(nation)) return nation;
    for (let i = 0; i < FACTIONS.length; i++) {
      if (FACTIONS[i].ports.indexOf(portId) >= 0) return FACTIONS[i].id;
    }
    return null;
  }

  function rep(st, id) {
    ensureState(st);
    if (!st || !st.factions) return 0;
    return isFinite(st.factions.rep[id]) ? st.factions.rep[id] : 0;
  }

  function tier(st, id) {
    const r = rep(st, id);
    if (r <= -20) return 'hostile';
    if (r >= 40) return 'allied';
    if (r >= 15) return 'friendly';
    return 'neutral';
  }
  function tierName(t) {
    if (t === 'hostile') return 'Hostile';
    if (t === 'allied') return 'Allied';
    if (t === 'friendly') return 'Friendly';
    return 'Neutral';
  }

  function adjust(st, id, delta, cascade) {
    ensureState(st);
    const f = byId(id);
    if (!f || !isFinite(delta) || delta === 0) return;
    const cur = rep(st, id);
    const next = Math.max(-100, Math.min(100, cur + Math.round(delta)));
    st.factions.rep[id] = next;
    if (!cascade) return;
    const foes = f.foes || [];
    const allies = f.allies || [];
    const amt = Math.max(1, Math.ceil(Math.abs(delta) / 2));
    const allyAmt = Math.max(1, Math.floor(Math.abs(delta) / 3));
    if (delta > 0) {
      foes.forEach(function (eid) { adjust(st, eid, -amt, false); });
      allies.forEach(function (aid) { adjust(st, aid, allyAmt, false); });
    } else {
      foes.forEach(function (eid) { adjust(st, eid, amt, false); });
      allies.forEach(function (aid) { adjust(st, aid, -allyAmt, false); });
    }
  }
  function addRep(st, id, delta, reason, cascade) {
    /* trading reputation: at most one point per port per game day, so buy-and-sell loops cannot farm it */
    if (reason === 'trade' && isFinite(delta) && delta > 0) {
      ensureState(st);
      if (!st.factions.tradeDay || typeof st.factions.tradeDay !== 'object') st.factions.tradeDay = {};
      const key = st.docked || id;
      const day = Math.floor(st.day || 0);
      if (st.factions.tradeDay[key] === day) return;
      st.factions.tradeDay[key] = day;
    }
    const f = byId(id);
    const before = rep(st, id);
    adjust(st, id, delta, cascade !== false);
    const after = rep(st, id);
    if (f && isFinite(delta) && delta !== 0 && before !== after && W.UI && typeof W.UI.toast === 'function') {
      const change = after - before;
      const sign = change > 0 ? '+' : '';
      W.UI.toast(f.name + ' reputation ' + sign + change + ' (now ' + after + ')', change > 0 ? 'ok' : 'warn', 1800);
    }
  }

  function buyMult(st, portId) {
    const id = portFaction(portId);
    if (!id) return 1;
    const t = tier(st, id);
    if (t === 'hostile') return 1.2;
    if (t === 'friendly') return 0.95;
    if (t === 'allied') return 0.9;
    return 1;
  }
  function sellMult(st, portId) {
    const id = portFaction(portId);
    if (!id) return 1;
    const t = tier(st, id);
    if (t === 'hostile') return 0.8;
    if (t === 'friendly') return 1.05;
    if (t === 'allied') return 1.1;
    return 1;
  }

  function saveFactions(st) {
    if (!st) return null;
    ensureState(st);
    return JSON.parse(JSON.stringify(st.factions));
  }
  function loadFactions(st, raw) {
    if (!st) return;
    ensureState(st);
    if (!raw || typeof raw !== 'object') return;
    const s = st.factions;
    if (raw.rep && typeof raw.rep === 'object') {
      for (const id in raw.rep) {
        if (byId(id)) s.rep[id] = Math.max(-100, Math.min(100, Math.round(+raw.rep[id] || 0)));
      }
    }
    s.letters = {};
    if (raw.letters && typeof raw.letters === 'object') {
      for (const id in raw.letters) {
        if (byId(id) && raw.letters[id] === true) s.letters[id] = true;
      }
    }
    s.homeIsle = { owned: false };
    if (raw.homeIsle && raw.homeIsle.owned === true) {
      s.homeIsle = { owned: true, portId: ISLE_ID, name: String(raw.homeIsle.name || ISLE_NAME).trim().slice(0, 24) || ISLE_NAME,
        spec: ISLE_SPECS[raw.homeIsle.spec] ? raw.homeIsle.spec : ISLE_DEFAULT_SPEC,
        nation: byId(raw.homeIsle.nation) ? raw.homeIsle.nation : 'england' };
      /* the settlement management data travels with the island grant */
      if (raw.homeIsle.settlement && typeof raw.homeIsle.settlement === 'object') s.homeIsle.settlement = raw.homeIsle.settlement;
    }
    islePending = false;
    if (s.homeIsle.owned && !isleActive) activateIsle(s.homeIsle);
    if (!s.homeIsle.owned && isleActive) deactivateIsle();
    if (W.Settlement && typeof W.Settlement.ensure === 'function') { try { W.Settlement.ensure(st); } catch (e) {} }
  }

  /* ---------- letters of marque ---------- */
  const LETTER_REP = 40;     /* allied standing needed to ask for a letter */
  const LETTER_COST = 2500;  /* gold paid to the governor */

  function hasLetter(st, fid) {
    ensureState(st);
    return !!(st && st.factions && st.factions.letters && st.factions.letters[fid] === true);
  }
  function lettersHeld(st) {
    ensureState(st);
    const out = [];
    FACTIONS.forEach(function (f) { if (st.factions.letters[f.id] === true) out.push(f.id); });
    return out;
  }
  /* true when a ship of faction fid is a lawful prize under a letter the player holds */
  function isLetterFoe(st, fid) {
    if (!fid || fid === 'pirates') return false;
    const held = lettersHeld(st);
    for (let i = 0; i < held.length; i++) {
      const lf = byId(held[i]);
      if (lf && (lf.foes || []).indexOf(fid) >= 0) return true;
    }
    return false;
  }
  /* two crowns at war will not both give a letter to the same captain */
  function letterBlocked(st, fid) {
    const me = byId(fid);
    if (!me) return false;
    const held = lettersHeld(st);
    for (let i = 0; i < held.length; i++) {
      const lf = byId(held[i]);
      if (held[i] === fid) continue;
      if ((lf.foes || []).indexOf(fid) >= 0 || (me.foes || []).indexOf(held[i]) >= 0) return true;
    }
    return false;
  }
  function letterStatus(st, fid) {
    const f = byId(fid);
    if (!f || fid === 'pirates') return { state: 'none' };
    if (hasLetter(st, fid)) return { state: 'held' };
    const r = rep(st, fid);
    if (r < LETTER_REP) return { state: 'rep', rep: r, need: LETTER_REP - r };
    if (letterBlocked(st, fid)) return { state: 'blocked' };
    return { state: 'can', cost: LETTER_COST };
  }
  function buyLetter(st, fid) {
    ensureState(st);
    const f = byId(fid);
    if (!f) return { ok: false, msg: 'Unknown power.' };
    const s = letterStatus(st, fid);
    if (s.state === 'held') return { ok: false, msg: 'You already hold a Letter of Marque from ' + f.name + '.' };
    if (s.state === 'rep') return { ok: false, msg: 'Raise ' + f.name + ' reputation to ' + LETTER_REP + ' first (you have ' + s.rep + ').' };
    if (s.state === 'blocked') return { ok: false, msg: 'You already hold a letter against ' + f.name + '.' };
    if (s.state !== 'can') return { ok: false, msg: 'No letter is offered here.' };
    const ship = st.ship;
    if (!ship || ship.gold < LETTER_COST) return { ok: false, msg: 'Not enough gold. A Letter of Marque costs ' + W.fmt(LETTER_COST) + ' gold.' };
    ship.gold -= LETTER_COST;
    st.factions.letters[fid] = true;
    return { ok: true, msg: 'You buy a Letter of Marque from ' + f.name + '. Her enemies at sea are now lawful prizes.' };
  }

  /* ---------- UI panel ---------- */
  function escapeHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  function renderPanel(st) {
    ensureState(st);
    const listEl = document.getElementById('faction-list');
    const helpEl = document.getElementById('faction-help');
    if (!listEl) return;
    if (helpEl) {
      helpEl.textContent = "Reputation changes with your deeds. Trading at a port and finishing its charters raise that power's standing; attacking its ships or being caught with contraband lowers it. When a power is at war with another, helping one hurts its enemy. Hostile powers may attack you; friendly and allied powers give better prices.";
    }
    let html = '';
    FACTIONS.forEach(function (f) {
      const r = rep(st, f.id);
      const t = tier(st, f.id);
      const wars = (f.foes || []).map(function (id) { const x = byId(id); return x ? x.name : id; }).join(', ');
      const allies = (f.allies || []).map(function (id) { const x = byId(id); return x ? x.name : id; }).join(', ');
      const flag = (W.Render && typeof W.Render.flagSVG === 'function') ? W.Render.flagSVG(f.nation) : '';
      const ports = f.ports.map(function (pid) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[pid] : null; return p ? p.name : pid; }).join(', ');
      html += '<div class="faction-card">'
        + '<div class="faction-flag">' + flag + '</div>'
        + '<div>'
        + '<div><span class="faction-name">' + escapeHtml(f.name) + '</span>'
        + '<span class="faction-tier tier-' + t + '">' + tierName(t) + '</span>'
        + '<span class="faction-rep">Reputation ' + r + '</span></div>'
        + '<div class="faction-desc">' + escapeHtml(f.desc) + (ports ? ' Ports: ' + escapeHtml(ports) + '.' : '') + '</div>'
        + '<div class="faction-links"><b>At war with:</b> ' + (wars || 'none') + '. <b>Allied with:</b> ' + (allies || 'none') + '.</div>'
        + '</div></div>';
    });
    listEl.innerHTML = html;
  }

  function openPanel() {
    const st = (W.game && W.game.state) ? W.game.state : null;
    if (st) ensureState(st);
    const scr = document.getElementById('faction-screen');
    if (scr) scr.classList.remove('hidden');
    if (st) renderPanel(st);
  }
  function closePanel() {
    const scr = document.getElementById('faction-screen');
    if (scr) scr.classList.add('hidden');
  }

  /* ---------- governor panel: the Letter of Marque offer ---------- */
  function governorFaction(st) {
    if (!st) return null;
    const pid = st.docked;
    const fid = pid ? portFaction(pid) : null;
    if (!fid || fid === 'pirates') return null;
    return fid;
  }
  /* ---------- the governor's island grant: a small island for your own settlement ---------- */
  const ISLE_ID = 'home_isle';
  const ISLE_NAME = 'Gull Rock';
  const GRANT_REP = 60;      /* standing needed before a governor offers you land */
  const ISLE_DEFAULT_SPEC = 'plantation';
  const ISLE_SPECS = {
    plantation: { name: 'Sugar Plantation', desc: 'Cane fields, a mill and a still. Sells sugar, molasses and rum. Wants food, timber, cloth, wine and spices.',
      produces: ['sugar', 'molasses', 'rum'], demands: ['food', 'timber', 'cloth', 'wine', 'spices'] },
    shipyard: { name: "Shipwright's Cove", desc: 'Timber yards and a forge on a deep bay. Sells timber and weapons. Wants rum, food, cloth, sugar and molasses.',
      produces: ['timber', 'weapons'], demands: ['rum', 'food', 'cloth', 'sugar', 'molasses'] },
    freeport: { name: 'Free Trading Post', desc: 'A neutral harbour open to every flag. Sells food and rum. Buys almost every island crop and ware.',
      produces: ['food', 'rum'], demands: ['sugar', 'coffee', 'cocoa', 'cloth', 'spices', 'wine', 'tobacco', 'indigo', 'molasses', 'mahogany'] }
  };
  let isleActive = false;   /* port is registered in W.PORTS */
  let islePending = false;  /* a saved game with an island is being loaded */

  function ensureIsleOnMap() {
    if (!W.GEO || !Array.isArray(W.GEO.islands)) return;
    for (let i = 0; i < W.GEO.islands.length; i++) if (W.GEO.islands[i].id === ISLE_ID) return;
    /* open sea south-west of Jamaica */
    const cx = -80.71, cy = 15.36, dlon = 0.275, dlat = 0.25, N = 14;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      const k = 0.84 + 0.22 * Math.abs(Math.sin(a * 3 + 0.7));
      pts.push([cx + Math.cos(a) * dlon * k, cy + Math.sin(a) * dlat * k]);
    }
    W.GEO.islands.push({ id: ISLE_ID, name: ISLE_NAME, min: 132, pts: pts });
  }
  ensureIsleOnMap();

  function isleInPoly(pts, x, y) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function isleCoastNear(pts, x, y) {
    let best = null, bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
      const t = W.clamp(((x - a.x) * dx + (y - a.y) * dy) / l, 0, 1);
      const px = a.x + dx * t, py = a.y + dy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < bd) {
        bd = d;
        let nx = dy, ny = -dx; const nl = Math.hypot(nx, ny) || 1;
        best = { x: px, y: py, nx: nx / nl, ny: ny / nl };
      }
    }
    return best;
  }
  function placeIslePort(p) {
    const isl = W.World && W.World.islands ? W.World.islands.filter(function (q) { return q.id === ISLE_ID; })[0] : null;
    if (!isl) return false;
    const pts = isl.pts, cc = { x: isl.x, y: isl.y };
    const shore = isleCoastNear(pts, cc.x, cc.y);
    if (isleInPoly(pts, shore.x + shore.nx * 6, shore.y + shore.ny * 6)) { shore.nx = -shore.nx; shore.ny = -shore.ny; }
    const ang = Math.atan2(shore.ny, shore.nx);
    let off = 38, dock = { x: shore.x + shore.nx * off, y: shore.y + shore.ny * off };
    while (off < 160 && W.World.islandAt(dock.x, dock.y, 6)) {
      off += 12;
      dock = { x: shore.x + shore.nx * off, y: shore.y + shore.ny * off };
    }
    let depth = 0;
    for (let d = 4; d <= 260; d += 4) { if (!isleInPoly(pts, shore.x - shore.nx * d, shore.y - shore.ny * d)) break; depth = d; }
    let label = null;
    const tries = [Math.min(depth - 6, 112), depth - 10, depth * 0.6, 0];
    for (let i = 0; i < tries.length && !label; i++) {
      const d = Math.max(0, tries[i]);
      const lx = shore.x - shore.nx * d, ly = shore.y - shore.ny * d;
      if (isleInPoly(pts, lx, ly)) label = { x: lx, y: ly };
    }
    if (!label) label = { x: isl.x, y: isl.y };
    p.isle = isl;
    if (isl.ports.indexOf(p) < 0) isl.ports.push(p);
    if (!isl.port) isl.port = p;
    p.x = isl.x; p.y = isl.y; p.r = isl.r;
    p.dockAngle = ang; p.shore = { x: shore.x, y: shore.y }; p.dock = dock;
    p.city = cc; p.cityDir = depth; p.cityHalf = Math.min(depth, 30); p.label = label;
    return true;
  }
  function makeIslePort(info) {
    const spec = ISLE_SPECS[info.spec] || ISLE_SPECS[ISLE_DEFAULT_SPEC];
    return {
      id: ISLE_ID, name: String(info.name || ISLE_NAME).trim().slice(0, 24) || ISLE_NAME,
      nation: byId(info.nation) ? info.nation : 'england', island: ISLE_ID, size: 'small', seed: 1212,
      produces: spec.produces.slice(), demands: spec.demands.slice(),
      blurb: 'Your own settlement, granted by ' + (byId(info.nation) ? byId(info.nation).name : 'the crown') + ' as a reward for your service.',
      homeIsle: true, specId: info.spec
    };
  }
  function activateIsle(info) {
    ensureIsleOnMap();
    if (isleActive) deactivateIsle();
    if (!info || !info.owned) return null;
    const p = makeIslePort(info);
    W.PORTS.push(p);
    if (W.Ports && W.Ports.byId) W.Ports.byId[p.id] = p;
    placeIslePort(p);
    isleActive = true;
    return p;
  }
  function deactivateIsle() {
    if (!isleActive) return;
    for (let i = W.PORTS.length - 1; i >= 0; i--) if (W.PORTS[i].id === ISLE_ID) W.PORTS.splice(i, 1);
    if (W.Ports && W.Ports.byId) delete W.Ports.byId[ISLE_ID];
    if (W.World && W.World.islands) {
      const isl = W.World.islands.filter(function (q) { return q.id === ISLE_ID; })[0];
      if (isl) { isl.ports = []; isl.port = null; }
    }
    isleActive = false;
  }
  function initIsleMarkets(st, port) {
    if (!st || !st.markets) return;
    st.markets[port.id] = st.markets[port.id] || {};
    W.GOODS.forEach(function (g, j) {
      const role = W.Econ.roleOf ? W.Econ.roleOf(port, g.id) : (port.produces.indexOf(g.id) >= 0 ? 'produce' : port.demands.indexOf(g.id) >= 0 ? 'demand' : 'neutral');
      const cfg = role === 'produce' ? { target: 190, mult: 0.78 } : role === 'demand' ? { target: 48, mult: 1.18 } : { target: 105, mult: 1.0 };
      const rng = W.rng(9973 + j * 53);
      const stock = cfg.target * (role === 'demand' ? (0.86 + rng() * 0.24) : role === 'produce' ? (0.96 + rng() * 0.14) : (0.94 + rng() * 0.14));
      const ps = { role: role, target: cfg.target, mult: cfg.mult, stock: stock, need: W.Econ.dailyNeed(port, g.id), trend: 'same' };
      ps.lastPrice = W.Econ.priceOf(ps, g);
      ps.history = [ps.lastPrice];
      st.markets[port.id][g.id] = ps;
    });
  }
  function isleStatus(st, fid) {
    ensureState(st);
    const h = (st && st.factions && st.factions.homeIsle) || { owned: false };
    if (h.owned) return { state: 'owned', name: h.name };
    const r = fid ? rep(st, fid) : 0;
    if (r < GRANT_REP) return { state: 'rep', rep: r, need: GRANT_REP - r };
    return { state: 'can' };
  }
  function foundIsle(st, opts) {
    if (!st) return { ok: false, msg: 'No game running.' };
    ensureState(st);
    const h = st.factions.homeIsle || {};
    if (h.owned) return { ok: false, msg: 'You already hold an island.' };
    opts = opts || {};
    const specId = ISLE_SPECS[opts.spec] ? opts.spec : ISLE_DEFAULT_SPEC;
    const name = (String(opts.name == null ? '' : opts.name).trim() || ISLE_NAME).slice(0, 24);
    const nation = byId(opts.nation) ? opts.nation : 'england';
    if (!W.PORTS || !W.Ports || !W.Econ) return { ok: false, msg: 'The chart is not ready.' };
    st.factions.homeIsle = { owned: true, portId: ISLE_ID, name: name, spec: specId, nation: nation };
    const p = activateIsle(st.factions.homeIsle);
    if (!p) return { ok: false, msg: 'The island could not be found.' };
    initIsleMarkets(st, p);
    try { if (W.Buildings) W.Buildings.ensureState(st); } catch (e) {}
    if (st.buildings && st.buildings[ISLE_ID]) st.buildings[ISLE_ID].trade_office = true;
    if (W.Settlement && typeof W.Settlement.ensure === 'function') { try { W.Settlement.ensure(st); } catch (e) {} }
    return { ok: true, msg: name + ' is founded on ' + ISLE_NAME + ', in the open sea south-west of Jamaica. Your port there has a Trade Office, so routes can call at it.', port: p };
  }
  function hookIsleSave() {
    if (!W.Save || typeof W.Save.load !== 'function' || W.Save._isleWrapped) return;
    const origLoad = W.Save.load;
    W.Save.load = function () {
      const d = origLoad.apply(this, arguments);
      islePending = true;
      try {
        const h = d && d.factions && d.factions.homeIsle;
        if (h && h.owned === true) activateIsle(h);
        else { deactivateIsle(); islePending = false; }
      } catch (e) { islePending = false; }
      return d;
    };
    W.Save._isleWrapped = true;
  }
  hookIsleSave();

  /* ---------- island grant UI ---------- */
  let isleFid = null;
  let isleSpec = ISLE_DEFAULT_SPEC;
  function ensureIsleModal() {
    let scr = document.getElementById('isle-screen');
    if (scr) return scr;
    scr = document.createElement('div');
    scr.id = 'isle-screen';
    scr.className = 'overlay hidden';
    scr.innerHTML = '<div class="isle-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="isle-title">'
      + '<h2 id="isle-title">Found your settlement</h2>'
      + '<p class="isle-note" id="isle-note"></p>'
      + '<label class="isle-label" for="isle-name">Settlement name</label>'
      + '<input id="isle-name" class="isle-input" type="text" maxlength="24" autocomplete="off" spellcheck="false">'
      + '<div class="isle-label">What does your harbour live by?</div>'
      + '<div class="isle-specs" id="isle-specs"></div>'
      + '<div class="isle-foot"><button class="btn ghost" id="isle-cancel" type="button">Cancel</button><button class="btn primary" id="isle-found" type="button">Found settlement</button></div>'
      + '</div>';
    document.body.appendChild(scr);
    if (!document.getElementById('isle-style')) {
      const style = document.createElement('style');
      style.id = 'isle-style';
      style.textContent = '#isle-screen{position:fixed;z-index:400}'
        + '.isle-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(92vw,420px);max-height:88vh;overflow:auto;padding:16px 15px;border-radius:14px}'
        + '.isle-panel h2{margin:0 0 6px;font-size:1.15rem}'
        + '.isle-note{margin:0 0 10px;font-size:.84rem;line-height:1.38;opacity:.9}'
        + '.isle-label{display:block;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;opacity:.72;margin:10px 0 5px}'
        + '.isle-input{width:100%;box-sizing:border-box;padding:10px 11px;border-radius:9px;border:1px solid rgba(226,178,74,.4);background:rgba(0,0,0,.28);color:inherit;font-size:1rem}'
        + '.isle-specs{display:flex;flex-direction:column;gap:8px}'
        + '.isle-spec{display:block;width:100%;text-align:left;padding:10px 11px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:inherit;font:inherit;cursor:pointer}'
        + '.isle-spec b{display:block;font-size:.92rem;margin-bottom:2px}'
        + '.isle-spec span{display:block;font-size:.78rem;line-height:1.32;opacity:.82}'
        + '.isle-spec.sel{border-color:rgba(226,178,74,.85);background:rgba(226,178,74,.14)}'
        + '.isle-foot{display:flex;gap:8px;margin-top:14px}'
        + '.isle-foot .btn{flex:1;min-height:42px}'
        + '.char-isle-title{margin-top:9px}';
      (document.head || document.documentElement).appendChild(style);
    }
    scr.addEventListener('click', function (e) {
      if (e.target === scr) { scr.classList.add('hidden'); return; }
      const specBtn = e.target.closest ? e.target.closest('.isle-spec') : null;
      if (specBtn) {
        isleSpec = specBtn.getAttribute('data-spec');
        const all = scr.querySelectorAll('.isle-spec');
        for (let i = 0; i < all.length; i++) all[i].classList.toggle('sel', all[i] === specBtn);
        if (W.Audio) W.Audio.play('click');
        return;
      }
      if (e.target.closest && e.target.closest('#isle-cancel')) { if (W.Audio) W.Audio.play('click'); scr.classList.add('hidden'); return; }
      if (e.target.closest && e.target.closest('#isle-found')) confirmIsleFound();
    });
    return scr;
  }
  function openIsleModal(fid) {
    const scr = ensureIsleModal();
    isleFid = fid; isleSpec = ISLE_DEFAULT_SPEC;
    const f = byId(fid);
    const note = document.getElementById('isle-note');
    if (note) note.textContent = 'The governor of ' + (f ? f.name : 'the island') + ' grants you the little island of ' + ISLE_NAME + '. Name your settlement and choose what it lives by. You can build more there later.';
    const nameEl = document.getElementById('isle-name');
    if (nameEl) nameEl.value = ISLE_NAME;
    const wrap = document.getElementById('isle-specs');
    if (wrap) {
      let html = '';
      Object.keys(ISLE_SPECS).forEach(function (id) {
        const sp = ISLE_SPECS[id];
        html += '<button type="button" class="isle-spec' + (id === isleSpec ? ' sel' : '') + '" data-spec="' + id + '"><b>' + escapeHtml(sp.name) + '</b><span>' + escapeHtml(sp.desc) + '</span></button>';
      });
      wrap.innerHTML = html;
    }
    scr.classList.remove('hidden');
  }
  function confirmIsleFound() {
    const st = (W.game && W.game.state) ? W.game.state : null;
    if (!st || !isleFid) return;
    const nameEl = document.getElementById('isle-name');
    const res = foundIsle(st, { name: nameEl ? nameEl.value : '', spec: isleSpec, nation: isleFid });
    if (W.UI && typeof W.UI.toast === 'function') W.UI.toast(res.msg, res.ok ? 'ok' : 'warn', 4600);
    if (res.ok) {
      if (W.Audio) W.Audio.play('buy');
      try { if (W.Save && W.Save.save) W.Save.save(st); } catch (e) {}
      const scr = document.getElementById('isle-screen');
      if (scr) scr.classList.add('hidden');
      renderGovernorLetter();
    }
  }

  function renderGovernorLetter() {
    const scr = document.getElementById('char-screen');
    const box = document.getElementById('char-letter');
    if (!scr || !box || scr.classList.contains('hidden')) return;
    const st = (W.game && W.game.state) ? W.game.state : null;
    const fid = governorFaction(st);
    const f = fid ? byId(fid) : null;
    if (!f) { box.innerHTML = ''; return; }
    const s = letterStatus(st, fid);
    const foes = (f.foes || []).filter(function (id) { return id !== 'pirates'; }).map(function (id) { const x = byId(id); return x ? x.name : id; }).join(', ');
    let html = '<div class="char-letter-title">Letter of Marque</div>';
    if (s.state === 'held') {
      html += '<div>You hold a Letter of Marque from ' + f.name + '. Her enemies at sea are lawful prizes: sink them for gold and favour.</div>';
    } else if (s.state === 'rep') {
      html += '<div>Raise ' + f.name + ' reputation to ' + LETTER_REP + ' (you have ' + s.rep + ') to buy a Letter of Marque. It lets you fight ' + (foes || 'her enemies') + ' at sea for prizes.</div>';
    } else if (s.state === 'blocked') {
      html += '<div>You already hold a letter against ' + f.name + '. You cannot take hers as well.</div>';
    } else if (s.state === 'can') {
      html += '<div>Your standing with ' + f.name + ' is high enough. A Letter of Marque makes you a privateer: you may fight ' + (foes || 'her enemies') + ' at sea for prizes.</div>'
        + '<button id="char-letter-btn" class="btn primary" type="button">Buy Letter of Marque · ' + W.fmt(LETTER_COST) + ' gold</button>';
    }
    /* the island grant */
    const isl = isleStatus(st, fid);
    html += '<div class="char-letter-title char-isle-title">Island grant</div>';
    if (isl.state === 'owned') {
      html += '<div>You hold <b>' + escapeHtml(isl.name) + '</b>, your own settlement on ' + ISLE_NAME + '. Sail there to trade and build on it.</div>';
    } else if (isl.state === 'rep') {
      html += '<div>Raise ' + f.name + ' reputation to ' + GRANT_REP + ' (you have ' + isl.rep + ') and the governor will grant you a small island in the open sea for a settlement of your own.</div>';
    } else {
      html += '<div>The governor is pleased with your service. He offers you ' + ISLE_NAME + ', a small island in the open sea, to found a settlement of your own.</div>'
        + '<button id="char-isle-btn" class="btn primary" type="button">Claim the island</button>';
    }
    if (box.innerHTML !== html) box.innerHTML = html;
  }
  function buyLetterFromGovernor() {
    const st = (W.game && W.game.state) ? W.game.state : null;
    const fid = governorFaction(st);
    if (!st || !fid) return;
    if (W.Audio) W.Audio.play('click');
    const res = buyLetter(st, fid);
    if (W.UI && typeof W.UI.toast === 'function') W.UI.toast(res.msg, res.ok ? 'ok' : 'warn', 3600);
    if (res.ok) {
      if (W.Audio) W.Audio.play('buy');
      try { if (W.Save && W.Save.save) W.Save.save(st); } catch (e) {}
      if (W.UI && typeof W.UI.refreshMarket === 'function' && st.docked) { try { W.UI.refreshMarket(st); } catch (e) {} }
    }
    renderGovernorLetter();
  }
  function wireGovernorLetter() {
    if (typeof document === 'undefined' || !document.querySelector) return;
    const scr = document.getElementById('char-screen');
    if (!scr) return;
    if (!document.getElementById('char-letter')) {
      const foot = scr.querySelector('.char-foot');
      const box = document.createElement('div');
      box.id = 'char-letter';
      box.className = 'char-letter';
      if (foot && foot.parentNode) foot.parentNode.insertBefore(box, foot);
      if (!document.getElementById('fl-letter-style')) {
        const style = document.createElement('style');
        style.id = 'fl-letter-style';
        style.textContent = '.char-letter{margin:0 14px 10px;padding:9px 11px;border:1px solid rgba(226,178,74,.35);border-radius:9px;background:rgba(226,178,74,.07);font-size:.84rem;line-height:1.35}'
          + '.char-letter:empty{display:none}'
          + '.char-letter-title{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;opacity:.75;margin-bottom:3px}'
          + '.char-letter .btn{margin-top:7px;min-height:38px}';
        (document.head || document.documentElement).appendChild(style);
      }
      scr.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest) return;
        if (e.target.closest('#char-letter-btn')) buyLetterFromGovernor();
        else if (e.target.closest('#char-isle-btn')) {
          const st = (W.game && W.game.state) ? W.game.state : null;
          const fid = governorFaction(st);
          if (fid) { if (W.Audio) W.Audio.play('click'); openIsleModal(fid); }
        }
      });
    }
    /* refresh whenever the governor panel opens or changes page */
    let last = '';
    const tick = function () {
      if (scr.classList.contains('hidden')) { last = ''; return; }
      const key = (W.game && W.game.state && W.game.state.docked ? W.game.state.docked : '') + '|' + ((W.game && W.game.state && W.game.state.ship) ? W.game.state.ship.gold : '');
      if (key !== last) { last = key; renderGovernorLetter(); }
    };
    const mo = (typeof MutationObserver !== 'undefined') ? new MutationObserver(tick) : null;
    if (mo) mo.observe(scr, { attributes: true, attributeFilter: ['class'] });
    setInterval(tick, 350);
  }
  if (typeof document !== 'undefined' && document.getElementById) {
    if (!document.getElementById('char-screen')) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireGovernorLetter);
      else setTimeout(wireGovernorLetter, 0);
    } else wireGovernorLetter();
  }

  // wire menu button
  function wire() {
    const btn = document.getElementById('menu-factions');
    if (btn) btn.addEventListener('click', function () { if (W.Audio) W.Audio.play('click'); openPanel(); });
    const close = document.getElementById('faction-close');
    if (close) close.addEventListener('click', function () { if (W.Audio) W.Audio.play('click'); closePanel(); });
    const scr = document.getElementById('faction-screen');
    if (scr) scr.addEventListener('click', function (e) { if (e.target === scr) closePanel(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else setTimeout(wire, 0);

  // public
  F.list = list;
  F.byId = byId;
  F.ensureState = ensureState;
  F.freshState = freshState;
  F.saveFactions = saveFactions;
  F.loadFactions = loadFactions;
  F.portFaction = portFaction;
  F.rep = rep;
  F.tier = tier;
  F.tierName = tierName;
  F.addRep = addRep;
  F.LETTER_REP = LETTER_REP;
  F.LETTER_COST = LETTER_COST;
  F.hasLetter = hasLetter;
  F.lettersHeld = lettersHeld;
  F.isLetterFoe = isLetterFoe;
  F.letterBlocked = letterBlocked;
  F.letterStatus = letterStatus;
  F.buyLetter = buyLetter;
  F.buyMult = buyMult;
  F.sellMult = sellMult;
  F.openPanel = openPanel;
  F.closePanel = closePanel;
  F.renderPanel = renderPanel;
  F.GRANT_REP = GRANT_REP;
  F.isleStatus = isleStatus;
  F.foundIsle = foundIsle;
  F.openIsleModal = openIsleModal;
  F.ISLE_SPECS = ISLE_SPECS;

  W.Factions = F;
  W.HomePort = {
    ID: ISLE_ID, NAME: ISLE_NAME, GRANT_REP: GRANT_REP, SPECS: ISLE_SPECS,
    status: isleStatus, found: foundIsle, isActive: function () { return isleActive; }
  };
})();
