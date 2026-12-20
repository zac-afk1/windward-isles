/* Windward · Shipyard */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const Y = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }
  function portName(id) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null; return p ? p.name : 'port'; }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-shipyard')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-shipyard';
    btn.className = 'btn small ghost shipyard-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open shipyard');
    btn.innerHTML = 'Shipyard';
    btn.addEventListener('click', function () { sfx('click'); Y.show(); });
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
    if ($('shipyard-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'shipyard-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="shipyard-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="shipyard-title">'
      + '<div class="shipyard-head">'
      + '<div><h2 id="shipyard-title">Shipyard</h2><p id="shipyard-sub">Upgrades</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close shipyard" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="shipyard-strip" id="shipyard-strip"></div>'
      + '<div class="shipyard-body" id="shipyard-body"></div>'
      + '</div>';
    app.appendChild(screen);
    Y.els.screen = screen;
    Y.els.strip = $('shipyard-strip');
    Y.els.body = $('shipyard-body');
    Y.els.sub = $('shipyard-sub');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { Y.hide(); return; }
      if (e.target === screen) { Y.hide(); return; }
      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!btn || btn.disabled) return;
      const act = btn.getAttribute('data-act');
      const id = btn.getAttribute('data-id');
      if (act === 'buy') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const ship = st && st.ship;
        const r = (W.Upgrades && W.Upgrades.buy) ? W.Upgrades.buy(ship, id) : { ok: false, msg: 'Upgrades unavailable.' };
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot buy.', 'warn'); sfx('deny'); }
        saveGame(); Y.render(); return;
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && Y.open) { e.preventDefault(); e.stopImmediatePropagation(); Y.hide(); }
    }, true);
  }

  Y.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || Y.open) return;
    Y.open = true; Y.render(); Y.els.screen.classList.remove('hidden');
    if (Y.els.body) Y.els.body.scrollTop = 0;
  };
  Y.hide = function (silent) {
    if (!Y.open) return;
    Y.open = false;
    if (Y.els.screen) Y.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  Y.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !Y.els.body) return;
    const ship = st.ship;
    const shipName = ship ? (ship.name || 'Your ship') : 'Your ship';
    Y.els.sub.textContent = shipName + ' · ' + portName(st.docked);
    Y.els.strip.innerHTML = '<div class="tav-stat"><span>Gold</span><b>' + fmt(ship.gold) + '</b></div><div class="tav-stat"><span>Fight</span><b>' + ((W.Combat && W.Combat.strength) ? W.Combat.strength(ship, st) : 0) + '</b></div>';
    const defs = (W.Upgrades && W.Upgrades.LIST) ? W.Upgrades.LIST : [];
    let h = '';
    defs.forEach(function (d) {
      const lvl = (W.Upgrades && W.Upgrades.levelOf) ? W.Upgrades.levelOf(ship, d.id) : 0;
      const cost = (W.Upgrades && W.Upgrades.cost) ? W.Upgrades.cost(ship, d.id) : null;
      h += '<div class="shipyard-row">';
      h += '<div class="shipyard-txt">';
      h += '<h3>' + d.name + '</h3>';
      h += '<p>' + d.desc + '</p>';
      h += '<p>Fitted: ' + lvl + ' / ' + d.max + '</p>';
      h += '</div>';
      if (cost == null) {
        h += '<button class="btn small ghost" disabled>Max</button>';
      } else {
        h += '<button class="btn small primary" data-act="buy" data-id="' + d.id + '">Buy ' + fmt(cost) + 'g</button>';
      }
      h += '</div>';
    });
    Y.els.body.innerHTML = h;
  };

  function boot() {
    if (!W.game || !W.UI || !W.Upgrades) { setTimeout(boot, 60); return; }
    buildPanel(); addHeaderButton();
  }

  Y.close = Y.hide;
  Y.isOpen = function () { return Y.open; };
  W.Shipyard = Y;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();