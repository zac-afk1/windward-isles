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
    return { v: 1, rep: rep };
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
  F.buyMult = buyMult;
  F.sellMult = sellMult;
  F.openPanel = openPanel;
  F.closePanel = closePanel;
  F.renderPanel = renderPanel;

  W.Factions = F;
})();
