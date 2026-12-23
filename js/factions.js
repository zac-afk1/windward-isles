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
    return { v: 1, rep: rep, letters: {} };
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
        const btn = e.target && e.target.closest ? e.target.closest('#char-letter-btn') : null;
        if (btn) buyLetterFromGovernor();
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

  W.Factions = F;
})();
