/* Windward · Main menu: save slots and new voyage */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const M = { visible: false, els: null, opts: null, mode: 'normal' };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }

  function injectStyles() {
    if (document.getElementById('mm-styles')) return;
    const st = document.createElement('style');
    st.id = 'mm-styles';
    st.textContent = `
    #main-menu-screen{z-index:55}
    .mm-panel{max-width:520px;width:94vw;max-height:92vh;overflow:auto}
    .mm-body{padding:12px 14px 16px}
    .mm-slots{display:flex;flex-direction:column;gap:10px;margin:10px 0}
    .mm-slot{border:1px solid rgba(226,178,74,.35);border-radius:12px;padding:10px;background:rgba(20,12,6,.45);color:#f4ecd8}
    .mm-slot.empty{opacity:.85}
    .mm-slotrow{display:flex;gap:10px;align-items:center}
    .mm-slotflag{width:56px;height:38px;border-radius:6px;overflow:hidden;flex:0 0 56px;background:rgba(0,0,0,.25)}
    .mm-slotflag svg{width:100%;height:100%;display:block}
    .mm-slotinfo{flex:1;min-width:0}
    .mm-slotinfo b{display:block;font-size:1rem}
    .mm-slotinfo small{opacity:.85;font-size:.8rem;display:block}
    .mm-slotbtns{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
    .mm-title{margin:0 0 4px}
    .mm-sub{opacity:.85;font-size:.9rem;margin:0 0 8px}
    .mm-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;flex-wrap:wrap}
    `;
    document.head.appendChild(st);
  }

  function build() {
    if ($('main-menu-screen')) return;
    injectStyles();
    const app = $('app') || document.body;
    const screen = document.createElement('div');
    screen.id = 'main-menu-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="create-panel panel dark mm-panel" role="dialog" aria-modal="true" aria-labelledby="mm-title">'
      + '<div class="company-head"><div><h2 id="mm-title" class="mm-title">Save Slots</h2><p id="mm-sub" class="mm-sub">Choose a voyage to load, erase or start a new one.</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button></div>'
      + '<div class="mm-body"><div id="mm-slots" class="mm-slots"></div></div>'
      + '<div class="mm-foot"><button class="btn ghost" data-act="new">New Voyage</button><button class="btn ghost" data-act="close">Close</button></div>'
      + '</div>';
    app.appendChild(screen);
    M.els = { screen: screen, slots: $('mm-slots'), sub: $('mm-sub') };
    screen.addEventListener('click', onClick);
  }

  function slotFlagSVG(data) {
    try {
      const flag = (data && data.company && data.company.flag) ? data.company.flag : null;
      if (W.Render && typeof W.Render.companyFlagSVG === 'function') return W.Render.companyFlagSVG(flag || {});
    } catch (e) {}
    return '';
  }

  function slotSummary(data) {
    if (!data) return null;
    const co = data.company || {};
    const name = (co.name && String(co.name).trim()) ? co.name : 'Your Company';
    const day = (isFinite(data.day) ? Math.floor(+data.day) : 0);
    let gold = 0;
    try {
      if (data.ship && isFinite(data.ship.gold)) gold = data.ship.gold;
    } catch (e) {}
    const homeId = co.homePort;
    let homeName = homeId || '';
    try { if (W.Ports && W.Ports.byId && W.Ports.byId[homeId]) homeName = W.Ports.byId[homeId].name; } catch (e) {}
    return { name: name, day: day, gold: gold, home: homeName, flag: co.flag };
  }

  function render() {
    if (!M.els || !M.els.slots) return;
    build();
    const slots = (W.Save && W.Save.listSlots) ? W.Save.listSlots() : [];
    let html = '';
    slots.forEach(function (sl) {
      const data = sl.data;
      if (data) {
        const s = slotSummary(data);
        html += '<div class="mm-slot" data-slot="' + sl.slot + '">'
          + '<div class="mm-slotrow">'
          + '<div class="mm-slotflag">' + slotFlagSVG(data) + '</div>'
          + '<div class="mm-slotinfo"><b>Slot ' + sl.slot + ' · ' + s.name + '</b>'
          + '<small>Day ' + s.day + ' · ' + fmt(s.gold) + ' gold · Home: ' + (s.home || '—') + '</small></div>'
          + '</div>'
          + '<div class="mm-slotbtns">'
          + '<button class="btn small primary" data-act="load" data-slot="' + sl.slot + '">Load</button>'
          + '<button class="btn small ghost" data-act="erase" data-slot="' + sl.slot + '">Erase</button>'
          + (M.mode === 'overwrite' ? '<button class="btn small" data-act="overwrite" data-slot="' + sl.slot + '" style="border-color:#b3242b;color:#ffb3b3">Overwrite</button>' : '')
          + '</div>'
          + '</div>';
      } else {
        html += '<div class="mm-slot empty" data-slot="' + sl.slot + '">'
          + '<div class="mm-slotrow">'
          + '<div class="mm-slotflag"></div>'
          + '<div class="mm-slotinfo"><b>Slot ' + sl.slot + '</b><small>Empty</small></div>'
          + '</div>'
          + '<div class="mm-slotbtns">'
          + '<button class="btn small primary" data-act="newslot" data-slot="' + sl.slot + '">New Voyage here</button>'
          + (M.mode === 'overwrite' ? '' : '')
          + '</div>'
          + '</div>';
      }
    });
    M.els.slots.innerHTML = html;
    if (M.els.sub) {
      M.els.sub.textContent = (M.mode === 'overwrite') ? 'All slots are full. Choose a slot to overwrite.' : 'Choose a voyage to load, erase or start a new one.';
    }
  }

  function close(silent) {
    if (!M.visible) return;
    M.visible = false;
    M.mode = 'normal';
    if (M.els && M.els.screen) M.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
    if (M.opts && typeof M.opts.onClose === 'function') { const cb = M.opts.onClose; M.opts = null; cb(); }
    else M.opts = null;
  }

  function startNewInSlot(slot) {
    M.visible = false;
    M.mode = 'normal';
    if (M.els && M.els.screen) M.els.screen.classList.add('hidden');
    if (W.Save && W.Save.setCurrentSlot) W.Save.setCurrentSlot(slot);
    if (W.game && typeof W.game.startNewSlot === 'function') W.game.startNewSlot(slot);
    else if (W.UI && W.UI.handlers && W.UI.handlers.newSlot) W.UI.handlers.newSlot(slot);
  }

  function onClick(e) {
    if (!M.visible) return;
    const t = e.target;
    const closeBtn = t.closest ? t.closest('[data-act="close"]') : null;
    if (closeBtn) { sfx('click'); close(); return; }

    const loadBtn = t.closest ? t.closest('[data-act="load"]') : null;
    if (loadBtn) {
      sfx('click');
      const slot = +loadBtn.getAttribute('data-slot');
      M.visible = false; M.mode = 'normal';
      if (M.els && M.els.screen) M.els.screen.classList.add('hidden');
      if (W.Save && W.Save.setCurrentSlot) W.Save.setCurrentSlot(slot);
      if (W.game && typeof W.game.loadSlot === 'function') W.game.loadSlot(slot);
      else if (W.UI && W.UI.handlers && W.UI.handlers.loadSlot) W.UI.handlers.loadSlot(slot);
      return;
    }

    const eraseBtn = t.closest ? t.closest('[data-act="erase"]') : null;
    if (eraseBtn) {
      sfx('click');
      const slot = +eraseBtn.getAttribute('data-slot');
      const ok = window.confirm('Erase this save slot? This cannot be undone.');
      if (!ok) return;
      if (W.Save && W.Save.clear) W.Save.clear(slot);
      if (W.UI && W.UI.toast) W.UI.toast('Slot erased.', 'ok');
      render();
      return;
    }

    const newSlotBtn = t.closest ? t.closest('[data-act="newslot"]') : null;
    if (newSlotBtn) {
      sfx('click');
      const slot = +newSlotBtn.getAttribute('data-slot');
      startNewInSlot(slot);
      return;
    }

    const overwriteBtn = t.closest ? t.closest('[data-act="overwrite"]') : null;
    if (overwriteBtn) {
      sfx('click');
      const slot = +overwriteBtn.getAttribute('data-slot');
      const ok = window.confirm('Overwrite this save slot with a new voyage?');
      if (!ok) return;
      startNewInSlot(slot);
      return;
    }

    const newBtn = t.closest ? t.closest('[data-act="new"]') : null;
    if (newBtn) {
      sfx('click');
      // find first empty slot
      const slots = (W.Save && W.Save.listSlots) ? W.Save.listSlots() : [];
      const empty = slots.find(function (sl) { return !sl.hasSave; });
      if (empty) {
        startNewInSlot(empty.slot);
        return;
      }
      // all full: overwrite mode
      M.mode = 'overwrite';
      render();
      return;
    }

    if (t === M.els.screen) { close(); return; }
  }

  M.open = function (opts) {
    opts = opts || {};
    build();
    M.opts = opts;
    M.visible = true;
    M.mode = 'normal';
    const ts = $('title-screen');
    if (ts) ts.classList.add('hidden');
    M.els.screen.classList.remove('hidden');
    render();
  };

  M.close = function (silent) { close(!!silent); };
  M.isOpen = function () { return M.visible; };
  M.render = function () { render(); };

  W.MainMenu = M;

  function boot() {
    if (!W.game || !W.Save) { setTimeout(boot, 60); return; }
    build();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
