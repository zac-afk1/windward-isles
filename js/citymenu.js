/* Windward · City menu: per-town buildings */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-city')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-city';
    btn.className = 'btn small ghost city-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open city menu');
    btn.innerHTML = 'City';
    btn.addEventListener('click', function () { sfx('click'); C.show(); });
    head.insertBefore(btn, head.firstChild);
    return true;
  }

  function buildPanel() {
    const app = $('app') || document.body;
    if ($('city-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'city-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="city-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="city-title">'
      + '<div class="city-head">'
      + '<div><h2 id="city-title">City</h2><p id="city-sub">Buildings in this town</p></div>'
      + '<button class="btn small ghost city-settle-btn hidden" id="btn-city-settlement" type="button">Settlement</button>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close city menu" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="city-strip">'
      + '<div class="tav-stat"><span>Gold</span><b id="city-gold">0</b></div>'
      + '<div class="tav-stat"><span>Buildings</span><b id="city-count">0</b></div>'
      + '</div>'
      + '<div class="city-body" id="city-body"></div>'
      + '</div>';
    app.appendChild(screen);
    C.els.screen = screen;
    C.els.body = $('city-body');
    C.els.gold = $('city-gold');
    C.els.count = $('city-count');
    C.els.sub = $('city-sub');
    C.els.settleBtn = $('btn-city-settlement');

    screen.addEventListener('click', function (e) {
      const settleBtn = e.target.closest ? e.target.closest('#btn-city-settlement') : null;
      if (settleBtn) { C.hide(true); if (W.Settlement && typeof W.Settlement.open === 'function') W.Settlement.open(); return; }
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { C.hide(); return; }
      if (e.target === screen) { C.hide(); return; }
      const buildBtn = e.target.closest ? e.target.closest('button[data-build]') : null;
      if (buildBtn && !buildBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Buildings.build(st, st.docked, buildBtn.getAttribute('data-build'));
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot build.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        C.render();
        return;
      }
      const useBtn = e.target.closest ? e.target.closest('button[data-use]') : null;
      if (useBtn && !useBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const act = useBtn.getAttribute('data-use');
        if (act === 'tavern') { C.hide(true); if (W.Tavern) W.Tavern.show(); }
        else if (act === 'shipyard') { C.hide(true); if (W.Shipyard) W.Shipyard.show(); }
        else if (act === 'inn') {
          const r = W.Buildings.rest(st);
          if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
          else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot rest.', 'warn'); sfx('deny'); }
          saveGame();
          if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
          C.render();
        } else if (act === 'church') {
          const r = W.Buildings.donate(st);
          if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
          else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot donate.', 'warn'); sfx('deny'); }
          saveGame();
          if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
          C.render();
        }
        return;
      }
      const row = e.target.closest ? e.target.closest('.city-row') : null;
      if (row) {
        row.classList.toggle('expanded');
        const det = row.querySelector('.city-details');
        if (det) det.classList.toggle('hidden');
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && C.open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        C.hide();
      }
    }, true);
  }

  C.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || C.open) return;
    C.open = true;
    C.render();
    C.els.screen.classList.remove('hidden');
    if (C.els.body) C.els.body.scrollTop = 0;
  };
  C.hide = function (silent) {
    if (!C.open) return;
    C.open = false;
    if (C.els.screen) C.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  C.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !C.els.body) return;
    if (W.Buildings) W.Buildings.ensureState(st);
    const port = W.Ports.byId[st.docked];
    C.els.sub.textContent = (port ? port.name : 'In port') + ' · buildings';
    if (C.els.settleBtn) {
      const home = !!(st.factions && st.factions.homeIsle && st.factions.homeIsle.owned && st.docked === 'home_isle');
      C.els.settleBtn.classList.toggle('hidden', !home);
    }
    C.els.gold.textContent = W.fmt(st.ship.gold);
    const builtCount = W.Buildings ? W.Buildings.LIST.filter(function (b) { return W.Buildings.has(st, st.docked, b.id); }).length : 0;
    C.els.count.textContent = builtCount + ' / ' + (W.Buildings ? W.Buildings.LIST.length : 0);

    const html = W.Buildings.LIST.map(function (b) {
      const built = W.Buildings.has(st, st.docked, b.id);
      let actions = '';
      if (!built) {
        const cost = (W.Buildings && typeof W.Buildings.costFor === 'function') ? W.Buildings.costFor(st, st.docked, b.id) : b.cost;
        const can = st.ship.gold >= cost;
        const discount = (b.id === 'trade_office' && cost < b.cost) ? ' (home port discount)' : '';
        actions = '<button class="btn small primary" data-build="' + b.id + '"' + (can ? '' : ' disabled') + '>Build · ' + W.fmt(cost) + ' gold' + discount + '</button>';
      } else {
        // use buttons for actionable buildings
        if (b.id === 'tavern') actions = '<button class="btn small" data-use="tavern">Open Tavern</button>';
        else if (b.id === 'shipyard') actions = '<button class="btn small" data-use="shipyard">Open Shipyard</button>';
        else if (b.id === 'inn') actions = '<button class="btn small primary" data-use="inn">Rest · 200 gold</button>';
        else if (b.id === 'church') actions = '<button class="btn small primary" data-use="church">Donate · 100 gold</button>';
        else actions = '<span class="city-built-tag">Built ✓</span>';
      }
      return '<div class="city-row' + (built ? ' built' : '') + '">'
        + '<div class="city-row-main">'
        + '<span class="city-icon" aria-hidden="true">' + b.icon + '</span>'
        + '<div class="city-txt">'
        + '<h3>' + b.name + (built ? ' <span class="city-built">Built</span>' : '') + '</h3>'
        + '<p>' + b.perk + '</p>'
        + '</div>'
        + '<div class="city-actions">' + actions + '</div>'
        + '</div>'
        + '<div class="city-details hidden">'
        + '<p>' + b.desc + '</p>'
        + '</div>'
        + '</div>';
    }).join('');
    C.els.body.innerHTML = html;
  };

  function boot() {
    if (!W.game || !W.UI || !W.Buildings) { setTimeout(boot, 60); return; }
    buildPanel();
    addHeaderButton();
    W.Buildings.ensureState(W.game.state);
    requestAnimationFrame(function loop() { requestAnimationFrame(loop); });
  }

  C.close = C.hide;
  C.isOpen = function () { return C.open; };
  W.CityMenu = C;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
