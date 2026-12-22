/* Windward · Shipyard: unlock, buy, switch and sell ships */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const Y = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-shipyard')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-shipyard';
    btn.className = 'btn small ghost shipyard-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open the shipyard');
    btn.innerHTML = 'Shipyard <span id="shipyard-badge" class="shipyard-badge hidden">0</span>';
    btn.addEventListener('click', function () { sfx('click'); Y.show(); });
    head.insertBefore(btn, head.firstChild);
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
      + '<div><h2 id="shipyard-title">Shipyard</h2><p id="shipyard-sub">Buy, switch and sell ships</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close shipyard" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="shipyard-strip">'
      + '<div class="tav-stat"><span>Gold</span><b id="shipyard-gold">0</b></div>'
      + '<div class="tav-stat"><span>Ships owned</span><b id="shipyard-owned">0</b></div>'
      + '</div>'
      + '<div class="shipyard-body" id="shipyard-body"></div>'
      + '</div>';
    app.appendChild(screen);
    Y.els.screen = screen;
    Y.els.body = $('shipyard-body');
    Y.els.gold = $('shipyard-gold');
    Y.els.owned = $('shipyard-owned');
    Y.els.sub = $('shipyard-sub');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { Y.hide(); return; }
      if (e.target === screen) { Y.hide(); return; }
      const buyBtn = e.target.closest ? e.target.closest('button[data-ship-buy]') : null;
      if (buyBtn && !buyBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Ships.buy(st, buyBtn.getAttribute('data-ship-buy'));
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot buy.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        Y.render();
        return;
      }
      const swBtn = e.target.closest ? e.target.closest('button[data-ship-switch]') : null;
      if (swBtn && !swBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Ships.switchTo(st, swBtn.getAttribute('data-ship-switch'));
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot switch.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        Y.render();
        return;
      }
      const sellBtn = e.target.closest ? e.target.closest('button[data-ship-sell]') : null;
      if (sellBtn && !sellBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Ships.sell(st, sellBtn.getAttribute('data-ship-sell'));
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot sell.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        Y.render();
        return;
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && Y.open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        Y.hide();
      }
    }, true);
  }

  Y.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || Y.open) return;
    Y.open = true;
    Y.render();
    Y.els.screen.classList.remove('hidden');
    if (Y.els.body) Y.els.body.scrollTop = 0;
  };
  Y.hide = function (silent) {
    if (!Y.open) return;
    Y.open = false;
    if (Y.els.screen) Y.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  function statLine(t) {
    return 'Hold ' + t.baseCap + ' · Speed ' + t.baseSpeed + ' · Cannons ' + t.baseGuns + ' · Hull ' + t.baseMaxHull + ' · Crew ' + t.baseMaxCrew + ' · Fight ' + Math.max(1, Math.round(t.baseMaxHull / 10 + t.baseMaxCrew / 4 + t.baseGuns * 4));
  }

  Y.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !Y.els.body) return;
    W.Ships.sync(st);
    Y.els.sub.textContent = (st.docked ? W.Ports.byId[st.docked].name : 'In port') + ' · shipyard';
    Y.els.gold.textContent = W.fmt(st.ship.gold);
    Y.els.owned.textContent = String(st.ships.length);

    const activeType = st.ship.type;
    let html = '';
    // comparison table
    html += '<table class="shipyard-compare"><thead><tr><th>Ship</th><th>Hold</th><th>Speed</th><th>Cannons</th><th>Hull</th><th>Crew</th><th>Price</th></tr></thead><tbody>';
    W.Ships.LIST.forEach(function (t) {
      html += '<tr' + (t.id === activeType ? ' class="active"' : '') + '>'
        + '<td>' + t.name + '</td>'
        + '<td>' + t.baseCap + '</td>'
        + '<td>' + t.baseSpeed + '</td>'
        + '<td>' + t.baseGuns + '</td>'
        + '<td>' + t.baseMaxHull + '</td>'
        + '<td>' + t.baseMaxCrew + '</td>'
        + '<td>' + (t.price ? W.fmt(t.price) : '—') + '</td>'
        + '</tr>';
    });
    html += '</tbody></table>';

    W.Ships.LIST.forEach(function (t) {
      const owned = W.Ships.isOwned(st, t.id);
      const unlocked = W.Ships.isUnlocked(t.id, st);
      const active = t.id === activeType;
      html += '<div class="ship-card' + (active ? ' active' : '') + (owned ? ' owned' : '') + (unlocked ? '' : ' locked') + '">';
      html += '<div class="ship-card-head"><h3>' + t.name + (active ? ' <span class="ship-active-tag">Active</span>' : '') + '</h3>'
        + '<p class="ship-card-desc">' + t.desc + '</p></div>';
      html += '<p class="ship-card-stats">' + statLine(t) + '</p>';
      if (!unlocked) {
        html += '<p class="ship-card-hint">🔒 ' + W.Ships.unlockHint(t, st) + '</p>';
      } else if (!owned && t.price > 0) {
        html += '<p class="ship-card-hint">Unlocked. Buy for ' + W.fmt(t.price) + ' gold.</p>';
      } else if (owned && !active) {
        html += '<p class="ship-card-hint">Owned. Switch to sail her, or sell for ' + W.fmt(Math.round(t.price * 0.5)) + ' gold.</p>';
      }
      html += '<div class="ship-card-btns">';
      if (owned) {
        if (active) {
          html += '<span class="ship-active-badge">Sailing now</span>';
        } else {
          html += '<button class="btn small primary" data-ship-switch="' + t.id + '">Switch to ' + t.name + '</button>';
          html += '<button class="btn small ghost" data-ship-sell="' + t.id + '">Sell</button>';
        }
      } else if (unlocked) {
        if (t.price <= 0) {
          html += '<span class="ship-active-badge">Starting ship</span>';
        } else {
          const can = st.ship.gold >= t.price;
          html += '<button class="btn small primary" data-ship-buy="' + t.id + '"' + (can ? '' : ' disabled') + '>Buy · ' + W.fmt(t.price) + ' gold</button>';
        }
      } else {
        html += '<button class="btn small" disabled>Locked</button>';
      }
      html += '</div></div>';
    });
    Y.els.body.innerHTML = html;
  };

  Y.sync = function (st) {
    if (!st) return;
    W.Ships.sync(st);
    if (Y.open) Y.render();
    /* the header button stays plain; the ship count is spoken by its label and shown inside the panel */
    const badge = $('shipyard-badge');
    if (badge) badge.classList.add('hidden');
    const btn = $('btn-shipyard');
    if (btn) {
      const n = st.ships ? st.ships.length : 1;
      btn.setAttribute('aria-label', 'Open the shipyard. ' + n + ' ship' + (n === 1 ? '' : 's') + ' owned.');
    }
  };

  function boot() {
    if (!W.game || !W.UI || !W.Ships) { setTimeout(boot, 60); return; }
    buildPanel();
    addHeaderButton();
    W.Ships.ensureState(W.game.state);
    requestAnimationFrame(function loop() { requestAnimationFrame(loop); });
  }

  Y.close = Y.hide;
  Y.isOpen = function () { return Y.open; };
  W.Shipyard = Y;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
