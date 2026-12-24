/* Windward · early story: "The Governor's Errand". Works from any home port. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = {};
  const PANEL_ID = 'story-screen';

  function homePortId(st) {
    return (st && st.company && st.company.homePort && W.Ports.byId[st.company.homePort]) ? st.company.homePort : null;
  }

  function charAt(portId) {
    if (W.Characters && typeof W.Characters.byPort === 'function') return W.Characters.byPort(portId);
    return null;
  }

  function goodName(id) { return (W.Goods.byId[id] ? W.Goods.byId[id].name : id); }
  function portName(id) { return (W.Ports.byId[id] ? W.Ports.byId[id].name : id); }

  /* Build the story steps from the chosen home port's own goods and neighbours. */
  function buildPlan(st) {
    const homeId = homePortId(st);
    if (!homeId) return null;
    const hp = W.Ports.byId[homeId];
    const ch = charAt(homeId);
    const govName = ch ? ch.name : 'the Governor';
    const govTitle = ch ? (ch.title || 'Governor') : 'Governor';
    const homeName = hp.name;
    let goods = hp.produces.filter(function (gid) {
      return W.PORTS.some(function (p) { return p.id !== homeId && p.demands.indexOf(gid) >= 0; });
    });
    if (!goods.length) goods = hp.produces.slice();
    if (!goods.length) goods = W.GOODS.map(function (g) { return g.id; });

    function destsFor(gid) {
      let ds = W.PORTS.filter(function (p) { return p.id !== homeId && p.demands.indexOf(gid) >= 0; });
      if (!ds.length) ds = W.PORTS.filter(function (p) { return p.id !== homeId; });
      return ds.slice().sort(function (a, b) {
        return W.dist(hp.x, hp.y, a.x, a.y) - W.dist(hp.x, hp.y, b.x, b.y);
      });
    }

    const g1 = goods[0];
    const d1 = destsFor(g1)[0];
    let g2 = goods[1] || goods[0];
    let list2 = destsFor(g2);
    /* the market lesson: a different port, preferably the best paying one far from the first */
    let d2 = null;
    if (list2.length > 1) {
      let bestScore = -1;
      list2.forEach(function (p) {
        const price = (st.markets && st.markets[p.id] && st.markets[p.id][g2]) ? W.Econ.priceOf(st.markets[p.id][g2], W.Goods.byId[g2]) : 0;
        const score = price - W.dist(hp.x, hp.y, p.x, p.y) * 0.01;
        if (p.id !== d1.id && score > bestScore) { bestScore = score; d2 = p; }
      });
    }
    if (!d2) {
      if (g2 === g1) g2 = goods[0];
      list2 = destsFor(g2);
      d2 = list2[1] || list2[0];
    }
    const qty1 = 8, qty2 = 10;
    const gObj1 = W.Goods.byId[g1], gObj2 = W.Goods.byId[g2];
    const reward1 = Math.round(qty1 * gObj1.base * 1.10 + 40);
    const reward2 = Math.round(qty2 * gObj2.base * 1.10 + 40);

    const steps = [];
    steps.push({
      kind: 'intro', title: 'A New Company', reward: 0,
      text: govName + ', ' + govTitle + ', has work for a new company. "' + homeName + ' is short of stores, and our friends in ' + portName(d1.id) + ' are waiting. Carry them ' + qty1 + ' ' + goodName(g1) + ' and I will pay you ' + W.fmt(reward1) + ' gold."',
      goal: 'Talk to the Governor and begin.'
    });
    steps.push({
      kind: 'deliver', title: 'First Run', good: g1, from: homeId, to: d1.id, qty: qty1, reward: reward1,
      text: 'Buy ' + qty1 + ' ' + goodName(g1) + ' in the ' + homeName + ' market. ' + goodName(g1) + ' is made here, so it is cheap. Then sail to ' + portName(d1.id) + ' and open the market there to deliver the crates.',
      goal: 'Buy ' + qty1 + ' ' + goodName(g1) + ' at ' + homeName + ', then open the market at ' + portName(d1.id) + '. Reward: ' + W.fmt(reward1) + ' gold.'
    });
    steps.push({
      kind: 'deliver', title: 'Where Prices Are Best', good: g2, from: homeId, to: d2.id, qty: qty2, reward: reward2,
      text: '"Good. Now a lesson in prices. Every port pays a different price for the same goods. ' + goodName(g2) + ' sells well in ' + portName(d2.id) + '. Carry them ' + qty2 + ' ' + goodName(g2) + '."',
      goal: 'Buy ' + qty2 + ' ' + goodName(g2) + ' at ' + homeName + ', then open the market at ' + portName(d2.id) + '. Reward: ' + W.fmt(reward2) + ' gold.'
    });
    steps.push({
      kind: 'upgrade', title: 'Fit for the Sea', reward: 120,
      text: '"Rough water lies ahead. A faster or stronger ship keeps a trader alive. Visit the Shipyard in ' + homeName + ' and buy any upgrade."',
      goal: 'Buy any ship upgrade at the Shipyard. Reward: 120 gold.'
    });
    steps.push({
      kind: 'office', title: 'Your Own Office', reward: 200,
      text: '"A trader with no office is a guest everywhere. Build a Trade Office in ' + homeName + '. It costs half price in your home port, and it lets your ships run trade routes."',
      goal: 'Own a Trade Office in ' + homeName + '. Reward: 200 gold.'
    });
    steps.push({
      kind: 'governor', title: 'The Wider Map', reward: 150,
      text: '"You have done well, Captain. Now call on another governor. Introduce yourself at any other port, and the whole Caribbean will open to you."',
      goal: 'Visit the governor of any other port. Reward: 150 gold.'
    });
    return { homeId: homeId, gov: govName, steps: steps };
  }

  function ensureState(st) {
    if (!st) return null;
    if (!st.story || typeof st.story !== 'object') st.story = { step: 0, done: false, seen: false, plan: null };
    const s = st.story;
    if (!isFinite(s.step) || s.step < 0) s.step = 0;
    if (typeof s.done !== 'boolean') s.done = false;
    if (typeof s.seen !== 'boolean') s.seen = false;
    const hid = homePortId(st);
    if (!s.plan || (hid && s.plan.homeId !== hid)) {
      s.plan = buildPlan(st);
    }
    return s;
  }

  S.ensureState = ensureState;

  S.current = function (st) {
    const s = ensureState(st);
    if (!s || !s.plan) return null;
    const steps = s.plan.steps;
    if (s.done || s.step >= steps.length) return null;
    return steps[s.step];
  };

  S.isDone = function (st) {
    const s = ensureState(st);
    return !!(s && s.done);
  };

  function finishStep(st) {
    const s = ensureState(st);
    const step = S.current(st);
    if (!step) return;
    if (step.reward > 0) st.ship.gold += step.reward;
    s.step += 1;
    const steps = s.plan.steps;
    if (s.step >= steps.length) s.done = true;
    if (W.UI && W.UI.toast) W.UI.toast('Errand complete: ' + step.title + (step.reward > 0 ? ' (+' + W.fmt(step.reward) + ' gold)' : ''), 'ok', 4200);
    try { if (W.Save && W.Save.save) W.Save.save(st); } catch (e) {}
    if (C.open) renderPanel();
  }
  S.finishStep = finishStep;

  /* Hand the crates over when the player opens the right market with enough cargo. */
  function tryDeliver(port, st) {
    if (!port || !st) return false;
    const step = S.current(st);
    if (!step || step.kind !== 'deliver') return false;
    if (step.to !== port.id) return false;
    const have = st.ship.cargo[step.good] || 0;
    if (have < step.qty) return false;
    const left = have - step.qty;
    if (left > 0) st.ship.cargo[step.good] = left;
    else { delete st.ship.cargo[step.good]; if (W.Ship && W.Ship.recordSell) W.Ship.recordSell(st.ship, step.good, 0); }
    /* the delivered goods are also sold at this port's market price */
    let sale = 0;
    const pm = st.markets && st.markets[port.id];
    if (pm && pm[step.good] && W.Econ && typeof W.Econ.quoteSell === 'function') {
      const ps = pm[step.good];
      const g = W.Goods.byId[step.good];
      sale = W.Econ.quoteSell(ps, g, step.qty);
      const fsell = (W.Factions && typeof W.Factions.sellMult === 'function') ? W.Factions.sellMult(st, port.id) : 1;
      if (fsell !== 1) sale = Math.round(sale * fsell);
      W.Econ.applySell(ps, step.qty);
      if (typeof W.Econ.notePrices === 'function') W.Econ.notePrices(st, port.id);
    }
    st.ship.gold += sale;
    finishStep(st);
    if (W.UI && W.UI.toast) W.UI.toast(sale > 0
      ? 'Delivered ' + step.qty + ' ' + goodName(step.good) + ' at ' + port.name + ' for ' + W.fmt(sale) + ' gold, plus the ' + W.fmt(step.reward) + ' gold errand reward.'
      : 'Delivered ' + step.qty + ' ' + goodName(step.good) + ' at ' + port.name + ' and earned ' + W.fmt(step.reward) + ' gold.', 'ok', 4200);
    return true;
  }

  S.tick = function (st) {
    const s = ensureState(st);
    if (!s || !s.plan || s.done) return;
    const step = S.current(st);
    if (!step) return;
    if (step.kind === 'upgrade') {
      const up = (st.ship && st.ship.up) || {};
      const any = Object.keys(up).some(function (k) { return (up[k] || 0) > 0; });
      if (any) finishStep(st);
    } else if (step.kind === 'office') {
      const homeId = s.plan.homeId;
      if (W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, homeId, 'trade_office')) finishStep(st);
    } else if (step.kind === 'governor') {
      const met = (st.characters && st.characters.met) || {};
      const n = Object.keys(met).length;
      if (n > 1) finishStep(st);
    }
  };

  /* ---------- panel ---------- */
  const C = { open: false, st: null };

  function injectUI() {
    if (document.getElementById('story-styles')) return;
    const st = document.createElement('style');
    st.id = 'story-styles';
    st.textContent = ''
      + '#story-pill{position:fixed;left:10px;bottom:84px;z-index:30;display:none;align-items:center;gap:6px;padding:7px 11px;border-radius:18px;border:1px solid rgba(226,178,74,.6);background:rgba(24,15,8,.9);color:#f2d79a;font-size:.8rem;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,.4)}'
      + '#story-pill.show{display:flex}'
      + '#' + PANEL_ID + '{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(6,4,2,.72);padding:14px}'
      + '#' + PANEL_ID + '.open{display:flex}'
      + '.story-card{width:min(430px,94vw);max-height:86vh;overflow:auto;background:#1c1209;border:1px solid rgba(226,178,74,.55);border-radius:14px;color:#f4e7cd;box-shadow:0 8px 30px rgba(0,0,0,.6)}'
      + '.story-head{display:flex;align-items:center;gap:9px;padding:12px 14px;border-bottom:1px solid rgba(226,178,74,.25)}'
      + '.story-head .st-mark{width:30px;height:30px;border-radius:50%;background:rgba(226,178,74,.16);border:1px solid rgba(226,178,74,.55);display:flex;align-items:center;justify-content:center;font-size:.95rem}'
      + '.story-head h3{margin:0;font-size:1rem;color:#f2d79a;flex:1}'
      + '.story-x{background:none;border:none;color:#f2d79a;font-size:1.25rem;line-height:1;padding:4px 6px}'
      + '.story-body{padding:12px 14px;font-size:.9rem;line-height:1.45}'
      + '.story-body .st-title{font-weight:800;color:#f2d79a;margin:0 0 6px}'
      + '.story-body .st-text{margin:0 0 10px}'
      + '.story-body .st-goal{padding:8px 10px;border-radius:9px;background:rgba(226,178,74,.1);border:1px solid rgba(226,178,74,.3);font-size:.84rem;line-height:1.4}'
      + '.story-body .st-step{font-size:.74rem;opacity:.65;margin-top:9px}'
      + '.story-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px 12px}'
      + '.story-foot .btn{min-height:38px}';
    document.head.appendChild(st);

    const pill = document.createElement('button');
    pill.id = 'story-pill';
    pill.type = 'button';
    pill.innerHTML = '<span aria-hidden="true">✦</span><span id="story-pill-label">Governor\'s Errand</span>';
    pill.addEventListener('click', function () {
      if (W.Audio) W.Audio.play('click');
      openPanel(W.game ? W.game.state : null);
    });
    document.body.appendChild(pill);

    const scr = document.createElement('div');
    scr.id = PANEL_ID;
    scr.innerHTML = ''
      + '<div class="story-card" role="dialog" aria-modal="true" aria-label="The Governor\'s Errand">'
      + '<div class="story-head"><div class="st-mark" aria-hidden="true">✦</div><h3 id="story-headline">The Governor\'s Errand</h3><button type="button" class="story-x" id="story-close" aria-label="Close">×</button></div>'
      + '<div class="story-body">'
      + '<p class="st-title" id="story-title"></p>'
      + '<p class="st-text" id="story-text"></p>'
      + '<div class="st-goal" id="story-goal"></div>'
      + '<div class="st-step" id="story-step"></div>'
      + '</div>'
      + '<div class="story-foot"><button type="button" class="btn primary" id="story-begin">Begin</button><button type="button" class="btn ghost" id="story-later">Later</button></div>'
      + '</div>';
    document.body.appendChild(scr);
    scr.addEventListener('click', function (e) { if (e.target === scr) closePanel(); });
    const x = document.getElementById('story-close');
    if (x) x.addEventListener('click', closePanel);
    const later = document.getElementById('story-later');
    if (later) later.addEventListener('click', closePanel);
    const begin = document.getElementById('story-begin');
    if (begin) begin.addEventListener('click', function () {
      if (W.Audio) W.Audio.play('click');
      const st = C.st || (W.game ? W.game.state : null);
      if (!st) return;
      const step = S.current(st);
      if (step && step.kind === 'intro') {
        finishStep(st);
        renderPanel();
      } else closePanel();
    });
  }

  function renderPanel() {
    const st = C.st;
    if (!st) return;
    const step = S.current(st);
    const s = ensureState(st);
    const titleEl = document.getElementById('story-title');
    const textEl = document.getElementById('story-text');
    const goalEl = document.getElementById('story-goal');
    const stepEl = document.getElementById('story-step');
    const begin = document.getElementById('story-begin');
    const later = document.getElementById('story-later');
    if (!step) {
      const plan = s && s.plan;
      if (titleEl) titleEl.textContent = 'Errand Complete';
      if (textEl) textEl.textContent = (plan ? plan.gov : 'Your governor') + ' shakes your hand. "The Caribbean is yours to trade, Captain. Choose your own course now."';
      if (goalEl) goalEl.textContent = 'The early errands are done. Contracts, charters and trade routes await.';
      if (stepEl) stepEl.textContent = '';
      if (begin) begin.classList.add('hidden');
      if (later) later.textContent = 'Close';
      return;
    }
    if (begin) {
      begin.classList.toggle('hidden', step.kind !== 'intro');
      begin.textContent = 'Begin';
    }
    if (later) later.textContent = step.kind === 'intro' ? 'Later' : 'Close';
    if (titleEl) titleEl.textContent = step.title;
    if (textEl) textEl.textContent = step.text;
    if (goalEl) goalEl.textContent = step.goal;
    if (stepEl) stepEl.textContent = 'Errand ' + (s.step + 1) + ' of ' + s.plan.steps.length;
  }

  function openPanel(st) {
    st = st || (W.game ? W.game.state : null);
    if (!st) return;
    injectUI();
    C.st = st;
    const scr = document.getElementById(PANEL_ID);
    if (!scr) return;
    C.open = true;
    scr.classList.add('open');
    renderPanel();
  }
  function closePanel() {
    const scr = document.getElementById(PANEL_ID);
    if (scr) scr.classList.remove('open');
    C.open = false;
    if (W.Audio) W.Audio.play('click');
  }
  S.openPanel = openPanel;
  S.closePanel = closePanel;

  function updatePill() {
    const pill = document.getElementById('story-pill');
    if (!pill) return;
    const g = W.game;
    const st = g ? g.state : null;
    const active = !!(st && g.mode && g.mode !== 'title' && g.mode !== 'create' && !S.isDone(st));
    pill.classList.toggle('show', active);
  }

  /* ---------- hooks ---------- */
  /* true when a panel other than the market is on screen (job board, city, settlement, battle and so on) */
  function otherPanelOpen() {
    try {
      const list = document.querySelectorAll('.overlay:not(.hidden):not(#market-screen)');
      for (let i = 0; i < list.length; i++) {
        const r = list[i].getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return true;
      }
    } catch (e) {}
    return false;
  }

  function wire() {
    injectUI();
    if (W.UI && typeof W.UI.openMarket === 'function' && !W.UI._storyPatched) {
      const orig = W.UI.openMarket;
      W.UI.openMarket = function (port, st) {
        st = st || (W.game ? W.game.state : null);
        try { if (st && port) tryDeliver(port, st); } catch (e) {}
        orig(port, st);
        try {
          if (st && port) {
            const s = ensureState(st);
            const hid = s && s.plan ? s.plan.homeId : null;
            if (hid && port.id === hid && !s.seen) {
              setTimeout(function () {
                try {
                  if (W.game && W.game.state !== st) return;
                  if (otherPanelOpen()) return; /* let the player finish the panel they are in; try again on the next dock */
                  s.seen = true;
                  try { if (W.Save && typeof W.Save.save === 'function') W.Save.save(st); } catch (e) {}
                  openPanel(st);
                } catch (e) {}
              }, 450);
            }
          }
        } catch (e) {}
      };
      W.UI._storyPatched = true;
    }
    setInterval(function () {
      try {
        const st = W.game ? W.game.state : null;
        if (st && !W.game.paused) S.tick(st);
        updatePill();
      } catch (e) {}
    }, 700);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else setTimeout(wire, 0);

  /* save helper used by save.js */
  S.saveStory = function (st) {
    const s = ensureState(st);
    if (!s) return null;
    return { step: s.step, done: s.done, seen: s.seen, plan: s.plan };
  };
  S.loadStory = function (st, raw) {
    if (!st) return;
    if (!raw || typeof raw !== 'object') { st.story = null; ensureState(st); return; }
    st.story = {
      step: Math.max(0, Math.floor(+raw.step || 0)),
      done: !!raw.done,
      seen: !!raw.seen,
      plan: (raw.plan && raw.plan.homeId === homePortId(st) && Array.isArray(raw.plan.steps)) ? raw.plan : null
    };
    ensureState(st);
  };

  W.Story = S;
})();
