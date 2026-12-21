/* Windward · Tavern & Crew: hire sailors, raise morale, hear rumors, sign on officers
   Self-contained. Reads window.W.game.state, wraps a few game hooks lightly.
   Own storage key: windward.tavern.v1 (separate from the game save). */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const KEY = 'windward.tavern.v1';
  const T = { state: null, open: false, els: {}, lastDay: 0, lastGrumble: -999, lastDaySave: -1, section: 'contracts' };

  const OFFICERS = [
    {
      id: 'boatswain', name: 'Silas Crowe', role: 'Boatswain', initials: 'SC',
      cost: 250, gold: 1200, fame: 1,
      perk: 'Repairs cost 25% less gold.',
      note: 'Keeps the hull patched for less.'
    },
    {
      id: 'gunner', name: 'Mara Vane', role: 'Gunner', initials: 'MV',
      cost: 350, gold: 1800, fame: 2,
      perk: 'Cannons reload 15% faster in a sea battle.',
      note: 'Drills the gun crews every morning.'
    },
    {
      id: 'quartermaster', name: 'Ezra Hale', role: 'Quartermaster', initials: 'EH',
      cost: 450, gold: 2600, fame: 4,
      perk: 'Colonial goods sell for 10% more gold.',
      note: 'Tobacco, coffee, cocoa, spices and indigo.'
    },
    {
      id: 'navigator', name: 'Old Bess', role: 'Navigator', initials: 'OB',
      cost: 600, gold: 3500, fame: 6,
      perk: 'Spots pirates far off and calls a warning early.',
      note: 'Her lookout warns you well before a chase starts.'
    }
  ];

  const MORALE_LEVELS = [
    { min: 80, label: 'Happy', face: '😄', stars: 5 },
    { min: 60, label: 'Content', face: '🙂', stars: 4 },
    { min: 40, label: 'Restless', face: '😐', stars: 3 },
    { min: 20, label: 'Grumbling', face: '🙁', stars: 2 },
    { min: 0, label: 'Very unhappy', face: '😠', stars: 1 }
  ];

  const GRUMBLES = [
    'The crew mutters about the food. Buy a round at the tavern.',
    'Some sailors grumble about the long watches. A visit to the tavern would help.',
    'The crew looks sour. Raise their spirits with a round in port.',
    'You hear low talk on deck. Keep the crew happy, Captain.'
  ];

  function $(id) { return document.getElementById(id); }
  function sfx(name) {
    try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {}
  }
  function saveGame() {
    try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {}
  }
  function defaultState() {
    return { v: 1, morale: 70, officers: [], unlocked: {}, rumor: null, rumorsHeard: 0, rounds: 0, lastDay: 0, officerXp: {}, officerLevel: {} };
  }

  /* ---------- storage ---------- */
  T.load = function () {
    T.state = defaultState();
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      T.state.morale = W.clamp(Math.round(+d.morale || 0) || 70, 0, 100);
      T.state.rounds = Math.max(0, Math.floor(+d.rounds || 0));
      T.state.rumorsHeard = Math.max(0, Math.floor(+d.rumorsHeard || 0));
      T.state.lastDay = Math.max(0, +d.lastDay || 0);
      if (Array.isArray(d.officers)) {
        T.state.officers = OFFICERS.filter(function (o) { return d.officers.indexOf(o.id) >= 0; }).map(function (o) { return o.id; });
      }
      if (d.unlocked && typeof d.unlocked === 'object') {
        OFFICERS.forEach(function (o) { if (d.unlocked[o.id]) T.state.unlocked[o.id] = true; });
      }
      if (d.officerXp && typeof d.officerXp === 'object') {
        OFFICERS.forEach(function (o) { if (isFinite(d.officerXp[o.id])) T.state.officerXp[o.id] = Math.max(0, Math.floor(+d.officerXp[o.id])); });
      }
      if (d.officerLevel && typeof d.officerLevel === 'object') {
        OFFICERS.forEach(function (o) { if (isFinite(d.officerLevel[o.id])) T.state.officerLevel[o.id] = Math.max(1, Math.min(5, Math.floor(+d.officerLevel[o.id]))); });
      }
      if (!T.state.officerXp || typeof T.state.officerXp !== 'object') T.state.officerXp = {};
      if (!T.state.officerLevel || typeof T.state.officerLevel !== 'object') T.state.officerLevel = {};
      OFFICERS.forEach(function (o) {
        if (!isFinite(T.state.officerXp[o.id])) T.state.officerXp[o.id] = 0;
        if (!isFinite(T.state.officerLevel[o.id])) T.state.officerLevel[o.id] = (W.Captains && W.Captains.levelFromXp) ? W.Captains.levelFromXp(T.state.officerXp[o.id]) : 1;
      });
      if (d.rumor && typeof d.rumor === 'object' && W.Ports.byId[d.rumor.portId] && W.Goods.byId[d.rumor.goodId]
        && typeof d.rumor.line === 'string' && typeof d.rumor.detail === 'string') {
        T.state.rumor = { portId: d.rumor.portId, goodId: d.rumor.goodId, line: d.rumor.line.slice(0, 180), detail: d.rumor.detail.slice(0, 220) };
      }
    } catch (e) { T.state = defaultState(); }
  };

  T.save = function () {
    try { localStorage.setItem(KEY, JSON.stringify({
      v: T.state.v, morale: T.state.morale, officers: T.state.officers, unlocked: T.state.unlocked,
      rumor: T.state.rumor, rumorsHeard: T.state.rumorsHeard, rounds: T.state.rounds, lastDay: T.state.lastDay,
      officerXp: T.state.officerXp, officerLevel: T.state.officerLevel
    })); } catch (e) {}
  };

  T.reset = function () {
    T.state = defaultState();
    T.lastDay = 0;
    T.lastGrumble = -999;
    T.lastDaySave = -1;
    try { localStorage.removeItem(KEY); } catch (e) {}
    if (T.open) T.render();
  };

  /* ---------- helpers ---------- */
  function game() { return W.game || null; }
  function shipOf() {
    const G = game();
    return G && G.state ? G.state.ship : null;
  }
  function hasOfficer(id) { return T.state.officers.indexOf(id) >= 0; }
  function moraleLevel(m) {
    m = T.state ? T.state.morale : 0;
    for (let i = 0; i < MORALE_LEVELS.length; i++) if (m >= MORALE_LEVELS[i].min) return MORALE_LEVELS[i];
    return MORALE_LEVELS[MORALE_LEVELS.length - 1];
  }
  function wellManned(ship) {
    return !!ship && ship.crew >= Math.ceil(ship.maxCrew * 0.85) && T.state.morale >= 60;
  }
  function roundCost(ship) {
    return 10 + Math.max(1, ship ? ship.crew : 1) * 2;
  }
  function fameOf(st) {
    return st && st.contracts && st.contracts.done ? st.contracts.done : 0;
  }
  function officerUnlocked(o, st, ship) {
    if (hasOfficer(o.id)) return true;
    if (T.state.unlocked[o.id]) return true;
    if (ship.gold >= o.gold || fameOf(st) >= o.fame) {
      T.state.unlocked[o.id] = true;
      T.save();
      return true;
    }
    return false;
  }

  /* ---------- actions ---------- */
  T.hire = function (n) {
    const G = game();
    if (!G || G.mode !== 'market' || !G.state.docked) return;
    const st = G.state, ship = st.ship;
    const room = ship.maxCrew - ship.crew;
    if (room <= 0) {
      if (W.UI && W.UI.toast) W.UI.toast('Your crew is already at full strength.', 'warn');
      sfx('deny');
      return;
    }
    const afford = Math.floor(ship.gold / W.CREW_COST);
    const count = Math.min(n, room, afford);
    if (count <= 0) {
      if (W.UI && W.UI.toast) W.UI.toast('Not enough gold to hire a sailor.', 'warn');
      sfx('deny');
      return;
    }
    const cost = count * W.CREW_COST;
    ship.crew += count;
    ship.gold -= cost;
    T.state.lastDay = Math.max(T.state.lastDay, Math.floor(st.day));
    sfx('buy');
    if (W.UI && W.UI.toast) {
      W.UI.toast('Signed on ' + count + ' sailor' + (count > 1 ? 's' : '') + ' for ' + W.fmt(cost) + ' gold. Crew ' + ship.crew + ' / ' + ship.maxCrew + '.', 'ok');
    }
    saveGame();
    if (W.UI && W.UI.refreshMarket && G.mode === 'market') { try { W.UI.refreshMarket(st); } catch (e) {} }
    T.save();
    T.render();
  };

  T.buyRound = function () {
    const G = game();
    if (!G || G.mode !== 'market' || !G.state.docked) return;
    const st = G.state, ship = st.ship;
    if (T.state.morale >= 96) {
      if (W.UI && W.UI.toast) W.UI.toast('The crew is already in high spirits.', 'ok');
      sfx('click');
      return;
    }
    const cost = roundCost(ship);
    if (ship.gold < cost) {
      if (W.UI && W.UI.toast) W.UI.toast('A round costs ' + W.fmt(cost) + ' gold. Not enough gold.', 'warn');
      sfx('deny');
      return;
    }
    ship.gold -= cost;
    T.state.morale = W.clamp(T.state.morale + 20, 0, 100);
    T.state.rounds++;
    sfx('bell');
    if (W.UI && W.UI.toast) {
      W.UI.toast('You buy a round for the crew (-' + W.fmt(cost) + ' gold). Morale is now ' + T.state.morale + ' (' + moraleLevel().label + ').', 'ok', 3200);
    }
    saveGame();
    if (W.UI && W.UI.refreshMarket && G.mode === 'market') { try { W.UI.refreshMarket(st); } catch (e) {} }
    T.save();
    T.render();
  };

  T.makeRumor = function (st) {
    const others = W.PORTS.filter(function (p) { return p.id !== st.docked; });
    const pool = others.length ? others : W.PORTS;
    const port = pool[Math.floor(Math.random() * pool.length)];
    const m = st.markets[port.id];
    let best = null, bestScore = -1;
    W.GOODS.forEach(function (g) {
      const ps = m[g.id];
      if (!ps) return;
      const price = W.Econ.priceOf(ps, g);
      let score = price / g.base;
      if (ps.role === 'demand') score += 0.45;
      if (score > bestScore) { bestScore = score; best = { g: g, price: price, ps: ps }; }
    });
    if (!best) return null;
    const gname = best.g.name.toLowerCase();
    const line = 'They say ' + gname + ' sells high in ' + port.name + '.';
    let detail = 'A load of ' + gname + ' brings about ' + best.price + ' gold a piece there now.';
    if (best.ps.role === 'demand') detail += ' ' + port.name + ' wants it.';
    return { portId: port.id, goodId: best.g.id, line: line, detail: detail };
  };

  T.hearRumor = function () {
    const G = game();
    if (!G || !G.state) return;
    const r = T.makeRumor(G.state);
    if (!r) return;
    T.state.rumor = r;
    T.state.rumorsHeard++;
    sfx('click');
    T.save();
    T.render();
  };

  T.hireOfficer = function (id) {
    const G = game();
    if (!G || G.mode !== 'market' || !G.state.docked) return;
    const st = G.state, ship = st.ship;
    const o = OFFICERS.filter(function (x) { return x.id === id; })[0];
    if (!o || hasOfficer(id)) return;
    if (!officerUnlocked(o, st, ship)) {
      if (W.UI && W.UI.toast) W.UI.toast(o.role + ' is not ready to sign on yet.', 'warn');
      sfx('deny');
      return;
    }
    if (ship.gold < o.cost) {
      if (W.UI && W.UI.toast) W.UI.toast(o.name + ' asks ' + W.fmt(o.cost) + ' gold. Not enough gold.', 'warn');
      sfx('deny');
      return;
    }
    ship.gold -= o.cost;
    T.state.officers.push(o.id);
    sfx('buy');
    if (W.UI && W.UI.toast) {
      W.UI.toast(o.name + ' signed on as ' + o.role + '. ' + o.perk, 'ok', 3800);
    }
    saveGame();
    if (W.UI && W.UI.refreshMarket && G.mode === 'market') { try { W.UI.refreshMarket(st); } catch (e) {} }
    T.save();
    T.render();
  };

  /* ---------- render ---------- */
  function officerReq(o) {
    return 'Unlocks at ' + W.fmt(o.gold) + ' gold or ' + o.fame + ' contract' + (o.fame === 1 ? '' : 's') + ' done';
  }

  /* ---------- tavern keeper: delivery contracts ---------- */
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
    let where;
    if (c.to !== portId) {
      where = 'Deliver at ' + to.name;
    } else if (c.characterQuest) {
      const carried = Math.max(0, Math.floor(+c.carried || 0));
      if (carried < c.qty && have >= c.qty) {
        const giverName = (W.Ports.byId && W.Ports.byId[c.giverPort]) ? W.Ports.byId[c.giverPort].name : 'the giver port';
        where = 'Buy ' + (c.qty - carried) + ' ' + g.name + ' at ' + giverName + ' first.';
      } else {
        where = 'Deliver here';
      }
    } else {
      where = 'Deliver here';
    }
    return '<div class="contract' + (ready ? ' ready' : '') + '">'
      + '<div class="ct-txt"><h3>' + c.qty + ' ' + g.name + ' to ' + to.name + '</h3>'
      + '<p>Reward <b>' + W.fmt(c.reward) + ' gold</b> · ' + left + ' day' + (left === 1 ? '' : 's') + ' left · In hold ' + have + ' / ' + c.qty + ' · ' + where + '</p></div>'
      + '<div class="ct-btns">' + (ready ? '<button class="btn small primary" data-c="deliver" data-id="' + c.id + '">Deliver</button>' : '') + '</div>'
      + '</div>';
  }

  function contractsHTML(st, port) {
    const active = st.contracts.active;
    const activeHtml = active.length
      ? active.map(function (c) { return contractCard(c, st, port.id, false); }).join('')
      : '<p class="tav-empty">You carry no contracts yet. Take one below, then bring the goods to the right port before the day runs out.</p>';
    const offers = W.Contracts.offersAt(st, port.id);
    const offersHtml = offers.length
      ? offers.map(function (c) { return contractCard(c, st, port.id, true); }).join('')
      : '<p class="tav-empty">No offers right now. Come back tomorrow.</p>';
    return '<p class="tav-lead">Take a contract from the tavern keeper, then bring the goods to the right port before the days run out.</p>'
      + '<h3 class="tav-h3">Your contracts</h3>'
      + '<div id="tavern-active">' + activeHtml + '</div>'
      + '<h3 class="tav-h3 tav-off-h">Offers at this tavern</h3>'
      + '<div id="tavern-offers">' + offersHtml + '</div>';
  }

  /* ---------- crew, morale, rumor and officers ---------- */
  function crewHTML(st, ship) {
    const lvl = moraleLevel();
    const m = T.state.morale;
    const cost = roundCost(ship);
    const full = ship.crew >= ship.maxCrew;
    const canRound = m < 96 && ship.gold >= cost;
    const well = wellManned(ship);

    const stars = '★★★★★'.slice(0, lvl.stars) + '☆☆☆☆☆'.slice(0, 5 - lvl.stars);
    let effect;
    if (well) effect = 'Full, happy crew: +5% sailing speed and faster cannon reloads.';
    else if (m < 25) effect = 'Unhappy crew: they grumble and sail 6% slower. Buy a round to cheer them up.';
    else effect = 'A fuller crew sails and loads faster. A full, happy crew adds a small extra edge.';

    let html = '';
    html += '<section class="tav-card tav-morale">'
      + '<div class="tav-morale-top">'
      + '<span class="tav-face" aria-hidden="true">' + lvl.face + '</span>'
      + '<div class="tav-morale-txt">'
      + '<h3>Crew spirits: <span class="tav-lvl">' + lvl.label + '</span></h3>'
      + '<div class="tav-stars" aria-label="' + lvl.stars + ' of 5 stars">' + stars + '</div>'
      + '<p class="tav-sub">Morale ' + m + ' / 100 · ' + (full ? 'Crew is full.' : (ship.maxCrew - ship.crew) + ' berth' + (ship.maxCrew - ship.crew === 1 ? '' : 's') + ' open.') + '</p>'
      + '</div></div>'
      + '<div class="tav-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + m + '"><div class="tav-bar-fill" style="width:' + m + '%"></div></div>'
      + '<p class="tav-effect">' + effect + '</p>'
      + '<div class="tav-btns">'
      + '<button class="btn small" data-act="hire" data-n="1"' + (full || ship.gold < W.CREW_COST ? ' disabled' : '') + '>Hire 1 · ' + W.CREW_COST + ' gold</button>'
      + '<button class="btn small" data-act="hire" data-n="5"' + (full || ship.gold < W.CREW_COST ? ' disabled' : '') + '>Hire 5 · ' + W.fmt(W.CREW_COST * 5) + ' gold</button>'
      + '<button class="btn small primary" data-act="round"' + (canRound ? '' : ' disabled') + '>'
      + (m >= 96 ? 'Spirits are high' : 'Buy a round · ' + W.fmt(cost) + ' gold') + '</button>'
      + '</div>'
      + '<p class="tav-tip">Each sailor costs ' + W.CREW_COST + ' gold. A round raises morale by 20.</p>'
      + '</section>';

    html += '<section class="tav-card tav-rumor">'
      + '<h3 class="tav-h3">Word from the docks</h3>';
    if (T.state.rumor) {
      html += '<p class="tav-quote">“' + T.state.rumor.line + '”</p>'
        + '<p class="tav-detail">' + T.state.rumor.detail + '</p>';
    } else {
      html += '<p class="tav-detail">Ask the tavern keeper for the latest word from the other ports.</p>';
    }
    html += '<div class="tav-btns"><button class="btn small primary" data-act="rumor">Hear a rumor</button></div>'
      + '</section>';

    html += '<h3 class="tav-h3 tav-off-h">Officers for hire</h3>';
    OFFICERS.forEach(function (o) {
      const hired = hasOfficer(o.id);
      const unlocked = officerUnlocked(o, st, ship);
      const canAfford = ship.gold >= o.cost;
      let status, btn;
      if (hired) {
        status = '<p class="tav-req tav-hired-txt">On board. ' + o.note + '</p>';
        btn = '<span class="tav-badge">On board ✓</span>';
      } else if (!unlocked) {
        status = '<p class="tav-req">🔒 ' + officerReq(o) + '</p>';
        btn = '<button class="btn small" disabled>Locked</button>';
      } else {
        status = '<p class="tav-req">' + o.note + '</p>';
        btn = '<button class="btn small primary" data-act="officer" data-id="' + o.id + '"' + (canAfford ? '' : ' disabled') + '>'
          + (canAfford ? 'Sign on · ' + W.fmt(o.cost) + ' gold' : 'Needs ' + W.fmt(o.cost) + ' gold') + '</button>';
      }
      html += '<div class="tav-officer' + (hired ? ' hired' : '') + (unlocked || hired ? '' : ' locked') + '">'
        + '<div class="tav-medal" aria-hidden="true">' + o.initials + '</div>'
        + '<div class="tav-off-txt">'
        + '<h3>' + o.name + ' <span>' + o.role + '</span></h3>'
        + '<p class="tav-perk">' + o.perk + '</p>'
        + (hired ? '<p class="tav-req">Level ' + ((T.state.officerLevel && T.state.officerLevel[o.id]) || 1) + ' · ' + ((W.Captains && W.Captains.progressText) ? W.Captains.progressText(T.state.officerXp ? T.state.officerXp[o.id] : 0) : ((T.state.officerXp && T.state.officerXp[o.id]) || 0) + ' XP') + '</p>' : '')
        + status
        + '</div>'
        + '<div class="tav-off-btn">' + btn + '</div>'
        + '</div>';
    });

    return html;
  }

  /* ---------- render: one Tavern panel with a switch ---------- */
  T.readyCount = function (st, portId) {
    try { return W.Contracts && W.Contracts.readyAt ? W.Contracts.readyAt(st, portId).length : 0; } catch (e) { return 0; }
  };

  function updateBadge(st) {
    const btn = $('btn-tavern-crew');
    const badge = $('tav-btn-badge');
    if (!btn || !badge) return;
    const port = st && st.docked ? W.Ports.byId[st.docked] : null;
    const n = port ? T.readyCount(st, port.id) : 0;
    if (n > 0) {
      badge.textContent = String(n);
      badge.classList.remove('hidden');
      btn.classList.add('has-ready');
      btn.setAttribute('aria-label', 'Open the tavern. ' + n + ' contract' + (n === 1 ? '' : 's') + ' ready to deliver.');
    } else {
      badge.classList.add('hidden');
      btn.classList.remove('has-ready');
      btn.setAttribute('aria-label', 'Open the tavern');
    }
  }

  T.render = function () {
    const G = game();
    const st = G && G.state;
    if (!st || !T.els.body) return;
    const ship = st.ship;
    const port = W.Ports.byId[st.docked];
    const sec = T.section === 'crew' ? 'crew' : 'contracts';
    const readyN = port ? T.readyCount(st, port.id) : 0;

    T.els.sub.textContent = (port ? port.name : 'In port') + (sec === 'crew' ? ' · crew and officers' : ' · tavern keeper');
    T.els.gold.textContent = W.fmt(ship.gold);
    T.els.crew.textContent = ship.crew + ' / ' + ship.maxCrew;
    T.els.fame.textContent = String(fameOf(st));

    const segC = $('tav-seg-contracts'), segK = $('tav-seg-crew');
    if (segC) { const on = sec === 'contracts'; segC.classList.toggle('active', on); segC.setAttribute('aria-selected', on ? 'true' : 'false'); }
    if (segK) { const on = sec === 'crew'; segK.classList.toggle('active', on); segK.setAttribute('aria-selected', on ? 'true' : 'false'); }
    if (T.els.ready) {
      if (readyN > 0) { T.els.ready.textContent = String(readyN); T.els.ready.classList.remove('hidden'); }
      else { T.els.ready.classList.add('hidden'); }
    }

    T.els.body.innerHTML = (sec === 'crew' || !port || !st.contracts) ? crewHTML(st, ship) : contractsHTML(st, port);
  };

  /* called by the port UI after every market refresh: keep the badge and an open panel in step */
  T.sync = function (st) {
    if (!st) return;
    updateBadge(st);
    if (T.open) T.render();
  };

  /* ---------- open / close ---------- */
  T.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || T.open) return;
    T.open = true;
    const port = W.Ports.byId[G.state.docked];
    if (port && T.readyCount(G.state, port.id) > 0) T.section = 'contracts';
    T.render();
    T.els.screen.classList.remove('hidden');
    if (T.els.body) T.els.body.scrollTop = 0;
  };
  T.hide = function (silent) {
    if (!T.open) return;
    T.open = false;
    if (T.els.screen) T.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  /* ---------- wrappers on existing game hooks ---------- */
  function wrapHooks() {
    const UI = W.UI;
    if (!UI || !UI.handlers || UI.__tavWrapped) return false;
    if (typeof UI.handlers.newGame !== 'function') return false;

    const origRepair = UI.handlers.repair;
    UI.handlers.repair = function (kind) {
      if (!hasOfficer('boatswain')) return origRepair.apply(this, arguments);
      const G = game();
      if (!G || G.mode !== 'market' || !G.state.docked) return;
      const st = G.state, ship = st.ship;
      const missing = Math.ceil(ship.maxHull - ship.hull);
      if (missing <= 0) {
        if (UI.toast) UI.toast('The hull is already sound.', 'warn');
        sfx('deny');
        return;
      }
      const baseRate = (W.Buildings && typeof W.Buildings.repairRate === 'function') ? W.Buildings.repairRate(st) : W.REPAIR_COST;
      const rate = baseRate * 0.75;
      let pts = kind === 'full' ? missing : Math.min(10, missing);
      pts = Math.min(pts, Math.floor(ship.gold / rate));
      if (pts <= 0) {
        if (UI.toast) UI.toast('Not enough gold for repairs.', 'warn');
        sfx('deny');
        return;
      }
      const cost = Math.round(pts * rate);
      ship.gold -= cost;
      ship.hull = Math.min(ship.maxHull, ship.hull + pts);
      sfx('buy');
      if (UI.toast) UI.toast('Boatswain\'s discount: repaired ' + pts + ' hull point' + (pts > 1 ? 's' : '') + ' for ' + W.fmt(cost) + ' gold.', 'ok');
      if (UI.refreshMarket) UI.refreshMarket(st);
      saveGame();
    };

    const origTrade = UI.handlers.trade;
    UI.handlers.trade = function (goodId, action) {
      const G = game();
      const st = G && G.state;
      const before = st && st.ship ? st.ship.gold : 0;
      const res = origTrade.apply(this, arguments);
      if (hasOfficer('quartermaster') && action === 'sell' && G && G.mode === 'market' && st && st.ship) {
        const delta = st.ship.gold - before;
        const g = W.Goods.byId[goodId];
        if (delta > 0 && g && g.cat === 'colonial') {
          const bonus = Math.max(1, Math.round(delta * 0.10));
          st.ship.gold += bonus;
          if (UI.toast) UI.toast('Quartermaster drove a hard bargain: +' + W.fmt(bonus) + ' gold on ' + g.name + '.', 'ok', 3000);
          if (UI.refreshMarket) UI.refreshMarket(st);
          saveGame();
        }
      }
      return res;
    };

    const origNew = UI.handlers.newGame;
    UI.handlers.newGame = function () {
      T.reset();
      return origNew.apply(this, arguments);
    };
    const origNewMenu = UI.handlers.newFromMenu;
    if (origNewMenu) {
      UI.handlers.newFromMenu = function () {
        const G = game();
        const beforeShip = G && G.state ? G.state.ship : null;
        const r = origNewMenu.apply(this, arguments);
        if (G && G.state && G.state.ship !== beforeShip) T.reset();
        return r;
      };
    }
    UI.__tavWrapped = true;
    return true;
  }

  function wrapShipCrewFactor() {
    if (!W.Ship || W.Ship.__tavCrewWrapped) return;
    const base = W.Ship.crewFactor;
    if (typeof base !== 'function') return;
    W.Ship.crewFactor = function (ship) {
      let f = base.call(W.Ship, ship);
      if (ship && ship === shipOf() && T.state) {
        if (wellManned(ship)) f *= 1.05;
        else if (T.state.morale < 25) f *= 0.94;
      }
      return f;
    };
    W.Ship.__tavCrewWrapped = true;
  }

  /* ---------- per-frame loop: gunner reload, navigator lookout, grumbling, day drift ---------- */
  let lastTs = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const now = ts / 1000;
    let dt = now - lastTs;
    lastTs = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;

    const G = game();
    if (!G || !G.state || !T.state) return;
    const st = G.state, ship = st.ship;

    /* day counter: slow morale drift while at sea */
    const dayInt = Math.floor(st.day);
    if (dayInt > T.lastDay) {
      const delta = dayInt - T.lastDay;
      T.lastDay = dayInt;
      if (st.day > 0.5 && T.state.morale > 15) {
        T.state.morale = Math.max(15, T.state.morale - delta);
        T.save();
        if (T.open) T.render();
      }
    } else if (dayInt < T.lastDay) {
      T.lastDay = dayInt;
    }

    const sailing = G.mode === 'sailing' && !G.paused && !G.encounter;

    /* battle: Gunner + well-manned crew speed up reloads a little */
    if (G.battle && sailing) {
      const extra = (hasOfficer('gunner') ? 0.18 : 0) + (wellManned(ship) ? 0.08 : 0);
      if (extra > 0 && G.battle.reload > 0) {
        G.battle.reload = Math.max(0, G.battle.reload - dt * extra);
      }
    }

    if (sailing && !G.battle) {
      /* Navigator: early warning on pirates before they start a chase */
      if (hasOfficer('navigator') && st.pirates && st.pirates.list) {
        const list = st.pirates.list;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (!p || p.dead || p.state === 'battle' || p.state === 'sunk') continue;
          const d = W.dist(p.x, p.y, ship.x, ship.y);
          if (d <= 980 && p.state === 'patrol') {
            if (!p._tavWarnT || G.t - p._tavWarnT > 25) {
              p._tavWarnT = G.t;
              if (W.UI && W.UI.toast) {
                W.UI.toast('Navigator\'s lookout: the ' + p.name + ' is about ' + Math.round(d) + ' paces off. Steer clear or make for port.', 'warn', 3400);
              }
              sfx('bell');
            }
          }
        }
      }
      /* very unhappy crew grumbles now and then (no harsh penalty) */
      if (T.state.morale < 25 && G.t - T.lastGrumble > 42) {
        T.lastGrumble = G.t;
        if (W.UI && W.UI.toast) {
          W.UI.toast(GRUMBLES[Math.floor(Math.random() * GRUMBLES.length)], 'warn', 3200);
        }
      }
    }
  }

  /* ---------- DOM setup ---------- */
  function buildPanel() {
    const screen = document.createElement('div');
    screen.id = 'tavern-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="tav-panel" role="dialog" aria-modal="true" aria-labelledby="tav-title">'
      + '<div class="tav-head">'
      + '<div class="tav-title"><span class="tav-mug" aria-hidden="true">🍺</span>'
      + '<div><h2 id="tav-title">The Tavern</h2><p id="tav-sub">In port · tavern keeper</p></div></div>'
      + '<button class="icon-btn light tav-close" data-act="close" aria-label="Close tavern" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="tav-switch" role="tablist" aria-label="Tavern sections">'
      + '<button type="button" class="tav-seg active" id="tav-seg-contracts" data-act="section" data-sec="contracts" role="tab" aria-selected="true" aria-controls="tav-body">Contracts <span id="tav-ready" class="tav-ready hidden">0</span></button>'
      + '<button type="button" class="tav-seg" id="tav-seg-crew" data-act="section" data-sec="crew" role="tab" aria-selected="false" aria-controls="tav-body">Crew &amp; Officers</button>'
      + '</div>'
      + '<div class="tav-strip">'
      + '<div class="tav-stat"><span>Gold</span><b id="tav-gold">0</b></div>'
      + '<div class="tav-stat"><span>Crew</span><b id="tav-crew">0 / 0</b></div>'
      + '<div class="tav-stat"><span>Contracts done</span><b id="tav-fame">0</b></div>'
      + '</div>'
      + '<div class="tav-body" id="tav-body"></div>'
      + '</div>';
    const app = $('app') || document.body;
    app.appendChild(screen);

    T.els.screen = screen;
    T.els.body = $('tav-body');
    T.els.sub = $('tav-sub');
    T.els.gold = $('tav-gold');
    T.els.crew = $('tav-crew');
    T.els.fame = $('tav-fame');
    T.els.ready = $('tav-ready');

    screen.addEventListener('click', function (e) {
      /* tavern keeper's contracts: accept an offer or deliver cargo */
      const cbtn = e.target.closest ? e.target.closest('button[data-c]') : null;
      if (cbtn) {
        if (cbtn.disabled) return;
        sfx('click');
        const cAct = cbtn.getAttribute('data-c');
        if (cAct === 'accept') {
          if (W.UI && W.UI.handlers && W.UI.handlers.contractAccept) W.UI.handlers.contractAccept(cbtn.getAttribute('data-id'), cbtn.getAttribute('data-port'));
        } else if (cAct === 'deliver') {
          if (W.UI && W.UI.handlers && W.UI.handlers.contractDeliver) W.UI.handlers.contractDeliver(cbtn.getAttribute('data-id'));
        }
        return;
      }
      const btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn || btn.disabled) {
        if (e.target === screen) T.hide();
        return;
      }
      const act = btn.getAttribute('data-act');
      if (act === 'close') { T.hide(); return; }
      if (act === 'section') {
        T.section = btn.getAttribute('data-sec') === 'crew' ? 'crew' : 'contracts';
        sfx('click');
        T.render();
        if (T.els.body) T.els.body.scrollTop = 0;
        return;
      }
      if (act === 'hire') { sfx('click'); T.hire(Math.max(1, Math.floor(+btn.getAttribute('data-n') || 1))); return; }
      if (act === 'round') { T.buyRound(); return; }
      if (act === 'rumor') { T.hearRumor(); return; }
      if (act === 'officer') { T.hireOfficer(btn.getAttribute('data-id')); return; }
    });

    window.addEventListener('keydown', function (e) {
      if (W.isTextEntryTarget && W.isTextEntryTarget(e.target)) return;
      if (e.key === 'Escape' && T.open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        T.hide();
      }
    }, true);
  }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-tavern-crew')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-tavern-crew';
    btn.className = 'btn small primary tav-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open the tavern');
    btn.innerHTML = '<span aria-hidden="true">🍺</span> Tavern <span id="tav-btn-badge" class="tav-btn-badge hidden">0</span>';
    btn.addEventListener('click', function () {
      sfx('click');
      T.show();
    });
    head.insertBefore(btn, head.firstChild);
    return true;
  }

  function boot() {
    if (!W.game || !W.UI || !W.Ship) {
      setTimeout(boot, 60);
      return;
    }
    T.load();
    buildPanel();
    addHeaderButton();
    if (!wrapHooks()) {
      const retry = function () { if (!wrapHooks()) setTimeout(retry, 60); };
      setTimeout(retry, 60);
    }
    wrapShipCrewFactor();
    const G = game();
    T.lastDay = Math.floor(G && G.state ? G.state.day : 0);
    requestAnimationFrame(frame);
    window.addEventListener('pagehide', function () { T.save(); });
  }

  /* Public API for tests and other scripts */
  T.OFFICERS = OFFICERS;
  T.KEY = KEY;
  T.hasOfficer = hasOfficer;
  T.moraleLevel = function () { return moraleLevel(); };
  T.wellManned = function () { return wellManned(shipOf()); };
  T.isOpen = function () { return T.open; };
  W.Tavern = T;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
