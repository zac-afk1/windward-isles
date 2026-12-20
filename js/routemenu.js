/* Windward · Route screen */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const R = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }
  function portName(id) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null; return p ? p.name : 'port'; }
  function shipName(st, idx) { const s = st.ships && st.ships[idx]; if (!s) return 'unknown ship'; return s.name || ((W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(s.type || 'sloop').name : (s.type || 'ship')); }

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
    btn.addEventListener('click', function () { sfx('click'); R.show(); });
    const companyBtn = $('btn-company');
    if (companyBtn && companyBtn.parentNode === head) head.insertBefore(btn, companyBtn.nextSibling);
    else {
      const fleetBtn = $('btn-fleet');
      if (fleetBtn && fleetBtn.parentNode === head) head.insertBefore(btn, fleetBtn.nextSibling);
      else head.insertBefore(btn, head.firstChild);
    }
    return true;
  }

  function buildPanel() {
    const app = $('app') || document.body;
    if ($('route-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'route-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="route-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="route-title">'
      + '<div class="route-head">'
      + '<div><h2 id="route-title">Routes</h2><p id="route-sub">Trade routes</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close routes" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="route-strip" id="route-strip"></div>'
      + '<div class="route-body" id="route-body"></div>'
      + '</div>';
    app.appendChild(screen);
    R.els.screen = screen;
    R.els.strip = $('route-strip');
    R.els.body = $('route-body');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { R.hide(); return; }
      if (e.target === screen) { R.hide(); return; }
      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!btn || btn.disabled) return;
      const act = btn.getAttribute('data-act');
      const id = btn.getAttribute('data-id');
      const idx = btn.getAttribute('data-idx');

      if (act === 'pause') {
        sfx('click'); const G = game(); const st = G && G.state;
        W.Routes.pause(st, +id); saveGame(); R.render(); return;
      }
      if (act === 'resume') {
        sfx('click'); const G = game(); const st = G && G.state;
        W.Routes.resume(st, +id); saveGame(); R.render(); return;
      }
      if (act === 'recall') {
        sfx('click'); const G = game(); const st = G && G.state;
        const ok = window.confirm('Recall this ship from its route?');
        if (!ok) return;
        const r = W.Routes.recall(st, +id);
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot recall.', 'warn'); sfx('deny'); }
        saveGame(); R.render(); return;
      }
      if (act === 'new') {
        sfx('click'); R.hide(true); if (W.RouteBuilder && typeof W.RouteBuilder.show === 'function') W.RouteBuilder.show(); return;
      }
      if (act === 'edit') {
        sfx('click'); R.hide(true); if (W.RouteBuilder && typeof W.RouteBuilder.show === 'function') W.RouteBuilder.show(+id); return;
      }
      if (act === 'escremove') {
        sfx('click'); const G = game(); const st = G && G.state;
        const r = W.Routes.removeEscort(st, +id, +idx);
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot remove.', 'warn'); sfx('deny'); }
        saveGame(); R.render(); return;
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && R.open) { e.preventDefault(); e.stopImmediatePropagation(); R.hide(); }
    }, true);
  }

  R.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || R.open) return;
    R.open = true; R.render(); R.els.screen.classList.remove('hidden');
    if (R.els.body) R.els.body.scrollTop = 0;
  };
  R.hide = function (silent) {
    if (!R.open) return;
    R.open = false;
    if (R.els.screen) R.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  R.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !R.els.body) return;
    if (W.Routes) W.Routes.ensureState(st);
    const routes = W.Routes ? W.Routes.list(st) : [];
    R.els.strip.innerHTML = '<div class="tav-stat"><span>Routes</span><b>' + routes.length + '</b></div><div class="tav-stat"><span>Ships on routes</span><b>' + routes.length + '</b></div>';
    let h = '';
    if (!routes.length) {
      h += '<p class="route-empty">No routes yet. Create one to send a ship on its own.</p>';
      h += '<div class="route-actions"><button class="btn small primary" data-act="new">New route</button></div>';
      R.els.body.innerHTML = h; return;
    }
    routes.forEach(function (r) {
      const ship = st.ships[r.shipIndex];
      const shipNm = ship ? (ship.name || ship.type) : 'unknown ship';
      const escorts = (r.escorts || []).map(function (idx) { return st.ships[idx]; }).filter(Boolean);
      h += '<div class="route-card">';
      h += '<h3>' + r.name + '</h3>';
      h += '<p>Ship: ' + shipNm + '</p>';
      h += '<p>Status: ' + r.status + '</p>';
      h += '<p>Escorts: ' + (escorts.length ? escorts.map(function (s) { return s.name; }).join(', ') : 'none') + '</p>';
      h += '<p>Profit so far: ' + fmt(r.profit) + ' gold</p>';
      h += '<p class="route-log">' + ((r.log && r.log.length) ? r.log[r.log.length - 1] : 'No events yet.') + '</p>';
      h += '<div class="route-actions">';
      if (r.status === 'paused') h += '<button class="btn small" data-act="resume" data-id="' + r.id + '">Resume</button>';
      else h += '<button class="btn small" data-act="pause" data-id="' + r.id + '">Pause</button>';
      h += '<button class="btn small ghost" data-act="edit" data-id="' + r.id + '">Edit</button>';
      h += '<button class="btn small ghost" data-act="recall" data-id="' + r.id + '">Recall</button>';
      escorts.forEach(function (s, i) {
        const idx = r.escorts[i];
        h += '<button class="btn small ghost" data-act="escremove" data-id="' + r.id + '" data-idx="' + idx + '">Remove escort ' + s.name + '</button>';
      });
      h += '</div></div>';
    });
    h += '<div class="route-actions" style="margin-top:8px;"><button class="btn small primary" data-act="new">New route</button></div>';
    R.els.body.innerHTML = h;
  };

  function boot() {
    if (!W.game || !W.UI || !W.Routes) { setTimeout(boot, 60); return; }
    buildPanel(); addHeaderButton();
    if (W.game.state) W.Routes.ensureState(W.game.state);
  }

  R.close = R.hide;
  R.isOpen = function () { return R.open; };
  W.RouteMenu = R;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();