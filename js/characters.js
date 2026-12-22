/* Windward · port characters: historical governors and directors who give quests */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = { open: false, st: null, portId: null, char: null, pages: [], idx: 0, offer: null, questIndex: 0 };

  function errandLabelForPort(portId) {
    const ch = byPort(portId);
    if (ch && ch.errandLabel) return ch.errandLabel;
    return 'Governor';
  }
  function errandText(q) {
    if (!q) return null;
    const goodName = (W.Goods && W.Goods.byId && W.Goods.byId[q.good]) ? W.Goods.byId[q.good].name : q.good;
    const destName = (W.Ports && W.Ports.byId && W.Ports.byId[q.to]) ? W.Ports.byId[q.to].name : q.to;
    const label = errandLabelForPort(q.giverPort);
    return label + "'s errand: buy " + q.qty + " " + goodName + " here, then sail to " + destName + ".";
  }

  function errandAtPort(st, portId) {
    if (!st || !portId) return null;
    const active = findActiveQuest(st, portId);
    if (!active) return null;
    return errandText(active);
  }

  function errandGoodAtPort(st, portId, goodId) {
    const active = findActiveQuest(st, portId);
    return !!(active && active.good === goodId);
  }

  /* ---------- roster ---------- */
  function Q(good, to, qty, reward, offer) {
    return { good: good, to: to, qty: qty, reward: reward, offer: offer };
  }

  const SPAIN = { coat: '#6b1f2b', hat: '#1a1a1a', trim: '#d4a017', skin: '#d9a87a' };
  const ENGLAND = { coat: '#1f3b73', hat: '#1a1a1a', trim: '#f4efe2', skin: '#d9a87a' };
  const FRANCE = { coat: '#2f5fb3', hat: '#f4efe2', trim: '#d4a017', skin: '#d9a87a' };
  const DUTCH = { coat: '#b35a1f', hat: '#1a1a1a', trim: '#f4efe2', skin: '#d9a87a' };
  const DANISH = { coat: '#9b1c31', hat: '#f4efe2', trim: '#f4efe2', skin: '#d9a87a' };
  const PIRATE = { coat: '#1a1a1a', hat: '#1a1a1a', trim: '#b5222a', skin: '#d9a87a' };

  const ROSTER = [
    { id: 'port_royal', faction: 'england', name: 'Sir William Beeston', title: 'Governor of Jamaica', colors: ENGLAND,
      greeting: ['Welcome to Port Royal, Captain. I am Sir William Beeston, Governor of Jamaica.', '{company} is a welcome sight in our harbour.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Port Royal stands with you. Trade well and the harbour prospers.',
      returnGreeting: ['Good to see you again, Captain.', 'Port Royal always has work for a bold trader.'],
      quests: [
        Q('rum', 'havana', 10, 400, 'I need 10 rum carried to Havana. It pays 400 gold. Will you take it?'),
        Q('sugar', 'cartagena', 12, 360, 'I need 12 sugar carried to Cartagena. It pays 360 gold. Will you take it?'),
        Q('molasses', 'santo_domingo', 10, 300, 'I need 10 molasses carried to Santo Domingo. It pays 300 gold. Will you take it?')
      ],
      doneLine: 'You have served Port Royal well, Captain. The harbour thanks you.' },
    { id: 'havana', faction: 'spain', name: 'Don Luis Chacón y Castellón', title: 'Governor of Cuba', colors: SPAIN,
      greeting: ['Welcome to Havana, Captain. I am Don Luis Chacón y Castellón, Governor of Cuba.', '{company} is welcome in our harbour.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Havana opens its gates to you. Trade fairly and prosper.',
      returnGreeting: ['Welcome back, Captain.', 'Havana has another errand for you.'],
      quests: [
        Q('sugar', 'nassau', 10, 300, 'I need 10 sugar carried to Nassau. It pays 300 gold. Will you take it?'),
        Q('tobacco', 'nassau', 8, 400, 'I need 8 tobacco carried to Nassau. It pays 400 gold. Will you take it?'),
        Q('mahogany', 'willmestad', 6, 600, 'I need 6 mahogany carried to Willmestad. It pays 600 gold. Will you take it?')
      ],
      doneLine: 'Havana is in your debt, Captain.' },
    { id: 'santo_domingo', faction: 'spain', name: 'Severino de Manzaneda', title: 'President and Governor of Santo Domingo', colors: SPAIN,
      greeting: ['Welcome to Santo Domingo, Captain. I am Severino de Manzaneda, President and Governor.', '{company} is welcome in our city.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Santo Domingo, oldest city of the New World, greets you.',
      returnGreeting: ['Good to see you again, Captain.', 'Santo Domingo has more work.'],
      quests: [
        Q('coffee', 'havana', 8, 400, 'I need 8 coffee carried to Havana. It pays 400 gold. Will you take it?'),
        Q('cocoa', 'willmestad', 8, 400, 'I need 8 cocoa carried to Willmestad. It pays 400 gold. Will you take it?'),
        Q('mahogany', 'nassau', 6, 550, 'I need 6 mahogany carried to Nassau. It pays 550 gold. Will you take it?')
      ],
      doneLine: 'Santo Domingo thanks you, Captain.' },
    { id: 'cartagena', faction: 'spain', name: 'Juan Díaz Pimienta', title: 'Governor of Cartagena', colors: SPAIN,
      greeting: ['Welcome to Cartagena, Captain. I am Juan Díaz Pimienta, Governor of Cartagena.', '{company} is welcome in our walled port.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Cartagena greets you. Our forges never sleep.',
      returnGreeting: ['Welcome back, Captain.', 'Cartagena has another task.'],
      quests: [
        Q('silver', 'willmestad', 4, 700, 'I need 4 silver carried to Willmestad. It pays 700 gold. Will you take it?'),
        Q('tobacco', 'bridgetown', 8, 400, 'I need 8 tobacco carried to Bridgetown. It pays 400 gold. Will you take it?'),
        Q('weapons', 'port_au_prince', 5, 600, 'I need 5 weapons carried to Port-au-Prince. It pays 600 gold. Will you take it?')
      ],
      doneLine: 'Cartagena is grateful, Captain.' },
    { id: 'nassau', faction: 'england', name: 'Woodes Rogers', title: 'Governor of the Bahamas', colors: ENGLAND,
      greeting: ['Welcome to Nassau, Captain. I am Woodes Rogers, Governor of the Bahamas.', '{company} is welcome here. I mean to tame this pirate den.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Nassau is rough but improving. Trade here and help us civilise it.',
      returnGreeting: ['Back again, Captain?', 'Nassau still needs honest traders.'],
      quests: [
        Q('timber', 'willmestad', 8, 250, 'I need 8 timber carried to Willmestad. It pays 250 gold. Will you take it?'),
        Q('weapons', 'port_au_prince', 5, 600, 'I need 5 weapons carried to Port-au-Prince. It pays 600 gold. Will you take it?'),
        Q('food', 'havana', 10, 200, 'I need 10 food carried to Havana. It pays 200 gold. Will you take it?')
      ],
      doneLine: 'Nassau salutes you, Captain.' },
    { id: 'bridgetown', faction: 'england', name: 'Sir Bevil Granville', title: 'Governor of Barbados', colors: ENGLAND,
      greeting: ['Welcome to Bridgetown, Captain. I am Sir Bevil Granville, Governor of Barbados.', '{company} is welcome on our sugar island.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Bridgetown greets you. Sugar and molasses await.',
      returnGreeting: ['Welcome back, Captain.', 'Barbados has more work.'],
      quests: [
        Q('sugar', 'cartagena', 10, 250, 'I need 10 sugar carried to Cartagena. It pays 250 gold. Will you take it?'),
        Q('molasses', 'santo_domingo', 10, 300, 'I need 10 molasses carried to Santo Domingo. It pays 300 gold. Will you take it?'),
        Q('cloth', 'port_au_prince', 8, 450, 'I need 8 cloth carried to Port-au-Prince. It pays 450 gold. Will you take it?')
      ],
      doneLine: 'Barbados thanks you, Captain.' },
    { id: 'cap_francais', faction: 'france', name: 'Jean-Baptiste du Casse', title: 'Governor of Saint-Domingue', colors: FRANCE,
      greeting: ['Welcome to Cap-Francais, Captain. I am Jean-Baptiste du Casse, Governor of Saint-Domingue.', '{company} is welcome in our harbour.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Cap-Francais greets you. Coffee and indigo are our pride.',
      returnGreeting: ['Back again, Captain?', 'Saint-Domingue has work for you.'],
      quests: [
        Q('coffee', 'havana', 8, 450, 'I need 8 coffee carried to Havana. It pays 450 gold. Will you take it?'),
        Q('indigo', 'willmestad', 8, 450, 'I need 8 indigo carried to Willmestad. It pays 450 gold. Will you take it?'),
        Q('sugar', 'cartagena', 10, 250, 'I need 10 sugar carried to Cartagena. It pays 250 gold. Will you take it?')
      ],
      doneLine: 'Saint-Domingue salutes you, Captain.' },
    { id: 'port_au_prince', faction: 'france', name: "Joseph d'Honon de Gallifet", title: 'Acting Governor of Saint-Domingue', colors: FRANCE,
      greeting: ['Welcome to Port-au-Prince, Captain. I am Joseph d\'Honon de Gallifet, Acting Governor.', '{company} is welcome in our port.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Port-au-Prince greets you. Rum and coffee flow here.',
      returnGreeting: ['Welcome back, Captain.', 'Port-au-Prince has more work.'],
      quests: [
        Q('rum', 'havana', 10, 400, 'I need 10 rum carried to Havana. It pays 400 gold. Will you take it?'),
        Q('coffee', 'willmestad', 8, 450, 'I need 8 coffee carried to Willmestad. It pays 450 gold. Will you take it?'),
        Q('indigo', 'willmestad', 8, 450, 'I need 8 indigo carried to Willmestad. It pays 450 gold. Will you take it?')
      ],
      doneLine: 'Port-au-Prince thanks you, Captain.' },
    { id: 'willmestad', faction: 'netherlands', name: 'Jacob Beck', title: 'Director of the Dutch West India Company', colors: DUTCH,
      greeting: ['Welcome to Willmestad, Captain. I am Jacob Beck, Director of the Dutch West India Company.', '{company} is welcome in our free port.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'Willmestad trades with all. Spices and cloth await.',
      returnGreeting: ['Good to see you, Captain.', 'The Company has work for you.'],
      quests: [
        Q('cloth', 'port_royal', 8, 450, 'I need 8 cloth carried to Port Royal. It pays 450 gold. Will you take it?'),
        Q('spices', 'santo_domingo', 8, 600, 'I need 8 spices carried to Santo Domingo. It pays 600 gold. Will you take it?'),
        Q('wine', 'port_au_prince', 6, 550, 'I need 6 wine carried to Port-au-Prince. It pays 550 gold. Will you take it?')
      ],
      doneLine: 'The Company is pleased, Captain.' },
    { id: 'st_thomas', faction: 'denmark', name: 'Johan Lorentz', title: 'Governor of St Thomas', colors: DANISH,
      greeting: ['Welcome to St Thomas, Captain. I am Johan Lorentz, Governor of St Thomas.', '{company} is welcome in our free port.', 'I hope you build a fine career based in this town.'],
      welcomeTown: 'St Thomas greets you. Sugar and rum leave our harbour.',
      returnGreeting: ['Welcome back, Captain.', 'St Thomas has work for you.'],
      quests: [
        Q('rum', 'havana', 10, 400, 'I need 10 rum carried to Havana. It pays 400 gold. Will you take it?'),
        Q('sugar', 'cartagena', 10, 250, 'I need 10 sugar carried to Cartagena. It pays 250 gold. Will you take it?'),
        Q('molasses', 'santo_domingo', 10, 300, 'I need 10 molasses carried to Santo Domingo. It pays 300 gold. Will you take it?')
      ],
      doneLine: 'St Thomas thanks you, Captain.' },
    { id: 'tortuga', faction: 'pirates', name: 'Captain Rolfe', title: "Pirate Lord of Skull's Bay", colors: PIRATE, errandLabel: 'Pirate Lord', visitLabel: 'Captain Rolfe',
      greeting: ["Welcome to Skull's Bay, Captain. I am Captain Rolfe, Pirate Lord of Skull's Bay.", '{company} is welcome on free ground.'],
      welcomeTown: "Skull's Bay is free ground for every flag.",
      returnGreeting: ['Back again, Captain?', 'Free ground has work for you too.'],
      quests: [
        Q('rum', 'havana', 10, 450, 'I need 10 rum carried to Havana in plain casks. It pays 450 gold. Will you take it?'),
        Q('weapons', 'port_au_prince', 8, 600, 'I need 8 weapons carried to Port-au-Prince. It pays 600 gold. Will you take it?'),
        Q('timber', 'willmestad', 8, 400, 'I need 8 timber carried to Willmestad. It pays 400 gold. Will you take it?')
      ],
      doneLine: "Skull's Bay has no more errands for you, Captain. The harbour stays open." }
  ];

  function byPort(portId) {
    for (let i = 0; i < ROSTER.length; i++) if (ROSTER[i].id === portId) return ROSTER[i];
    return null;
  }

  /* ---------- state ---------- */
  function freshState() { return { v: 1, progress: {}, homeWelcomed: false, met: {} }; }
  function ensureState(st) {
    if (!st) return;
    if (!st.characters || typeof st.characters !== 'object') st.characters = freshState();
    const c = st.characters;
    if (!c.progress || typeof c.progress !== 'object') c.progress = {};
    if (typeof c.homeWelcomed !== 'boolean') c.homeWelcomed = false;
    if (!c.met || typeof c.met !== 'object') c.met = {};
  }
  function saveCharacters(st) {
    if (!st) return null;
    ensureState(st);
    return JSON.parse(JSON.stringify(st.characters));
  }
  function loadCharacters(st, raw) {
    if (!st) return;
    ensureState(st);
    if (!raw || typeof raw !== 'object') return;
    const c = st.characters;
    if (raw.progress && typeof raw.progress === 'object') c.progress = JSON.parse(JSON.stringify(raw.progress));
    if (typeof raw.homeWelcomed === 'boolean') c.homeWelcomed = raw.homeWelcomed;
    if (raw.met && typeof raw.met === 'object') c.met = JSON.parse(JSON.stringify(raw.met));
  }

  /* ---------- portrait ---------- */
  function portraitSVG(ch) {
    const col = ch.colors || {};
    if (ch.id === 'tortuga') {
      return '<svg viewBox="0 0 120 160" xmlns="http://www.w3.org/2000/svg" aria-label="' + ch.name + '">' +
        '<rect width="120" height="160" fill="#1a1208"/>' +
        '<path d="M18 160 L18 112 Q60 96 102 112 L102 160 Z" fill="' + (col.coat || '#1a1a1a') + '"/>' +
        '<path d="M26 124 L94 114 L88 134 L32 142 Z" fill="' + (col.trim || '#b5222a') + '" opacity="0.92"/>' +
        '<rect x="52" y="88" width="16" height="24" fill="' + (col.skin || '#d9a87a') + '"/>' +
        '<ellipse cx="60" cy="70" rx="22" ry="26" fill="' + (col.skin || '#d9a87a') + '"/>' +
        '<circle cx="52" cy="66" r="2" fill="#1a1208"/>' +
        '<circle cx="68" cy="66" r="2" fill="#1a1208"/>' +
        '<path d="M52 80 Q60 84 68 80" stroke="#1a1208" stroke-width="1.5" fill="none"/>' +
        '<path d="M28 52 L18 30 L42 42 L60 18 L78 42 L102 30 L92 52 Z" fill="' + (col.hat || '#1a1a1a') + '"/>' +
        '<path d="M24 52 Q60 58 96 52" stroke="rgba(255,255,255,0.08)" stroke-width="2" fill="none"/>' +
        '</svg>';
    }
    return '<svg viewBox="0 0 120 160" xmlns="http://www.w3.org/2000/svg" aria-label="' + ch.name + '">' +
      '<rect width="120" height="160" fill="#1a1208"/>' +
      '<path d="M18 160 L18 112 Q60 96 102 112 L102 160 Z" fill="' + col.coat + '"/>' +
      '<path d="M50 112 L60 128 L70 112" fill="' + col.trim + '"/>' +
      '<rect x="52" y="88" width="16" height="24" fill="' + col.skin + '"/>' +
      '<ellipse cx="60" cy="70" rx="22" ry="26" fill="' + col.skin + '"/>' +
      '<circle cx="52" cy="66" r="2" fill="#1a1208"/>' +
      '<circle cx="68" cy="66" r="2" fill="#1a1208"/>' +
      '<path d="M52 80 Q60 84 68 80" stroke="#1a1208" stroke-width="1.5" fill="none"/>' +
      '<path d="M30 52 Q60 28 90 52 L96 46 Q60 18 24 46 Z" fill="' + col.hat + '"/>' +
      '<rect x="26" y="48" width="68" height="6" fill="' + col.hat + '"/>' +
      '</svg>';
  }

  /* ---------- helpers ---------- */
  function findActiveQuest(st, portId) {
    if (!st || !st.contracts || !Array.isArray(st.contracts.active)) return null;
    for (let i = 0; i < st.contracts.active.length; i++) {
      const c = st.contracts.active[i];
      if (c && c.characterQuest && c.giverPort === portId) return c;
    }
    return null;
  }

  function updateVisitButton(portId, ch) {
    const btn = document.getElementById('m-visit');
    if (!btn) return;
    if (!ch) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    const first = (ch.title || '').split(' ')[0] || 'Governor';
    if (ch.visitLabel) {
      btn.textContent = 'Visit ' + ch.visitLabel;
    } else {
      btn.textContent = 'Visit the ' + first;
    }
  }

  function renderPage() {
    const speech = document.getElementById('char-speech');
    if (speech) speech.textContent = C.pages[C.idx] || '';
    const next = document.getElementById('char-next');
    const acc = document.getElementById('char-accept');
    const lat = document.getElementById('char-later');
    const isLast = C.idx >= C.pages.length - 1;
    const hasOffer = !!C.offer;
    if (next) next.classList.toggle('hidden', !( !isLast ));
    if (acc) acc.classList.toggle('hidden', !(isLast && hasOffer));
    if (lat) lat.classList.toggle('hidden', !(isLast && hasOffer));
  }

  function open(portId, st, welcome) {
    st = st || (W.game ? W.game.state : null);
    if (!st) return;
    const ch = byPort(portId);
    if (!ch) return;
    ensureState(st);
    C.st = st;
    C.portId = portId;
    C.char = ch;
    C.offer = null;
    C.questIndex = 0;

    const nameEl = document.getElementById('char-name');
    const titleEl = document.getElementById('char-title');
    const portraitEl = document.getElementById('char-portrait');
    if (nameEl) nameEl.textContent = ch.name;
    if (titleEl) titleEl.textContent = ch.title;
    if (portraitEl) portraitEl.innerHTML = portraitSVG(ch);

    const prog = st.characters.progress[portId] || 0;
    const active = findActiveQuest(st, portId);
    C.pages = [];
    if (welcome && !st.characters.homeWelcomed) {
      C.pages.push.apply(C.pages, ch.greeting || []);
      st.characters.homeWelcomed = true;
    } else if (prog === 0 && !active) {
      C.pages.push.apply(C.pages, ch.greeting || []);
    } else {
      C.pages.push.apply(C.pages, ch.returnGreeting || ch.greeting || []);
    }
    if (active) {
      C.pages.push('You already carry my errand. Complete it and return.');
    } else if (prog < (ch.quests || []).length) {
      const q = ch.quests[prog];
      C.pages.push(q.offer);
      C.offer = q;
      C.questIndex = prog;
    } else {
      C.pages.push(ch.doneLine || 'No more work for now.');
    }
    C.idx = 0;
    C.open = true;
    const panel = document.getElementById('char-panel');
    if (panel) panel.classList.remove('hidden');
    renderPage();
  }

  function close() {
    C.open = false;
    const panel = document.getElementById('char-panel');
    if (panel) panel.classList.add('hidden');
  }

  function accept() {
    if (!C.offer || !C.st) return;
    const st = C.st;
    const ch = C.char;
    const q = C.offer;
    const contract = {
      good: q.good, to: q.to, qty: q.qty, reward: q.reward,
      giverPort: C.portId, characterQuest: true, acceptedDay: (W.game ? W.game.day : 0)
    };
    if (!st.contracts) st.contracts = { active: [], completed: [] };
    if (!Array.isArray(st.contracts.active)) st.contracts.active = [];
    st.contracts.active.push(contract);
    st.characters.progress[C.portId] = (st.characters.progress[C.portId] || 0) + 1;
    st.characters.met[C.portId] = true;
    close();
    if (W.Toast) W.Toast.show('Errand accepted: ' + errandText(q));
  }

  function deliver(portId, st) {
    if (!st) return;
    const active = findActiveQuest(st, portId);
    if (!active) return;
    if (portId !== active.to) return;
    const goodId = active.good;
    const need = active.qty;
    const ct = (st.cargo && st.cargo[goodId]) ? st.cargo[goodId] : null;
    const carried = Math.max(0, Math.floor(+ct.carried || 0));
    if (carried < need) return;
    ct.carried = carried - need;
    st.ship.gold = (st.ship.gold || 0) + (active.reward || 0);
    if (W.Factions) W.Factions.addRep(st, active.giverPort === 'tortuga' ? 'pirates' : 'england', 1);
    if (!st.contracts.completed) st.contracts.completed = [];
    st.contracts.completed.push(active);
    st.contracts.active = st.contracts.active.filter(function (c) { return c !== active; });
    const ch = byPort(active.giverPort);
    if (W.Toast) W.Toast.show('Errand delivered. Reward: ' + active.reward + ' gold.' + (ch ? ' ' + ch.doneLine : ''));
    if (W.Factions) W.Toast.show('Reputation with ' + (active.giverPort === 'tortuga' ? 'Pirates' : 'that faction') + ' improved.');
  }

  /* ---------- onSell hook ---------- */
  function onSell(st, portId, goodId, qty) {
    // no-op placeholder; real logic in economy patch
    return;
  }

  /* ---------- style ---------- */
  (function injectStyle() {
    if (document.getElementById('char-style')) return;
    const st = document.createElement('style');
    st.id = 'char-style';
    st.textContent = `
        .m-charbar{padding:6px 10px;display:flex;justify-content:flex-end}
        .m-charbar .btn{min-height:36px}
        .char-panel{max-width:420px;width:92vw}
        .char-head{display:flex;align-items:center;gap:10px;padding:10px 12px}
        .char-portrait{width:72px;height:96px;border-radius:8px;overflow:hidden;background:#0a0604;border:1px solid rgba(226,178,74,.4);flex-shrink:0}
        .char-portrait svg{width:100%;height:100%;display:block}
        .char-id{flex:1;min-width:0}
        .char-id h2{margin:0;font-size:1rem}
        .char-id p{margin:2px 0 0;font-size:.8rem;opacity:.8}
        .char-speech{padding:12px 14px;font-size:.95rem;line-height:1.4;min-height:60px}
        .char-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px}
      `;
    document.head.appendChild(st);
  })();

  W.Characters = {
    byPort: byPort,
    freshState: freshState,
    ensureState: ensureState,
    saveCharacters: saveCharacters,
    loadCharacters: loadCharacters,
    open: open,
    close: close,
    accept: accept,
    deliver: deliver,
    errandAtPort: errandAtPort,
    errandGoodAtPort: errandGoodAtPort,
    updateVisitButton: updateVisitButton,
    onSell: onSell,
    portraitSVG: portraitSVG
  };
})();
