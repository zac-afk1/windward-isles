/* Windward · Fleet screen */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const F = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }
  function portName(id) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null; return p ? p.name : 'port'; }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-fleet')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-fleet';
    btn.className = 'btn small ghost fleet-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open fleet');
    btn.innerHTML = 'Fleet';
    btn.addEventListener('click', function () { sfx('click'); F.show(); });
    const companyBtn = $('btn-company');
    if (companyBtn && companyBtn.parentNode === head) head.insertBefore(btn, companyBtn.nextSibling);
    else {
      const chartersBtn = $('btn-charters');
      if (chartersBtn && chartersBtn.parentNode === head) head.insertBefore(btn, chartersBtn.nextSibling);
      else head.insertBefore(btn, head.firstChild);
    }
    return true;
  }

  function buildPanel() {
    const app = $('app') || document.body;
    if ($('fleet-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'fleet-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="fleet-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="fleet-title">'
      + '<div class="fleet-head">'
      + '<div><h2 id="fleet-title">Fleet</h2><p id="fleet-sub">All ships you own</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close fleet" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="fleet-strip">'
      + '<div class="tav-stat"><span>Ships</span><b id="fleet-ships">0</b></div>'
      + '<div class="tav-stat"><span>Sailing</span><b id="fleet-sailing">0</b></div>'
      + '<div class="tav-stat"><span>On routes</span><b id="fleet-routes">0</b></div>'
      + '<div class="tav-stat"><span>Total hold</span><b id="fleet-hold">0</b></div>'
      + '</div>'
      + '<div class="fleet-body" id="fleet-body"></div>'
      + '</div>';
    app.appendChild(screen);
    F.els.screen = screen;
    F.els.body = $('fleet-body');
    F.els.ships = $('fleet-ships');
    F.els.sailing = $('fleet-sailing');
    F.els.routes = $('fleet-routes');
    F.els.hold = $('fleet-hold');
    F.els.sub = $('fleet-sub');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { F.hide(); return; }
      if (e.target === screen) { F.hide(); return; }

      const btn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (!btn || btn.disabled) return;
      const act = btn.getAttribute('data-act');
      const idx = +btn.getAttribute('data-idx');

      if (act === 'rename') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const ship = st && st.ships && st.ships[idx];
        let name = null;
        try { name = window.prompt('Ship name', ship ? (ship.name || '') : ''); } catch (e) {}
        if (name && name.trim()) {
          const r = W.Fleet.rename(st, idx, name.trim().slice(0, 40));
          if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
          else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot rename.', 'warn'); sfx('deny'); }
          saveGame();
          F.render();
        }
        return;
      }
      if (act === 'assign') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const sel = F.els.screen.querySelector('select[data-field="route"][data-idx="' + idx + '"]');
        const rid = sel ? sel.value : '';
        if (!rid) { if (W.UI && W.UI.toast) W.UI.toast('Choose a route first.', 'warn'); sfx('deny'); return; }
        const r = W.Fleet.assign(st, idx, +rid);
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg || 'Ship assigned.', 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot assign.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        F.render();
        return;
      }
      if (act === 'unassign') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Fleet.unassign(st, idx);
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg || 'Ship taken off route.', 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot take off route.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        F.render();
        return;
      }
      if (act === 'switch') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Fleet.switchTo(st, idx);
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot switch.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        F.render();
        return;
      }
      if (act === 'sell') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const ok = window.confirm('Sell this ship? You get half its price back.');
        if (!ok) return;
        const r = W.Fleet.sell(st, idx);
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot sell.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        F.render();
        return;
      }
      if (act === 'stance') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const ship = st && st.ships ? st.ships[idx] : null;
        const mode = btn.getAttribute('data-mode');
        if (!ship || !W.Autonomous) { sfx('deny'); return; }
        if (mode === 'clear') W.Autonomous.clearStance(ship);
        else if (mode === 'patrol') W.Autonomous.setStance(ship, 'patrol', 0);
        else if (mode === 'hunt') W.Autonomous.setStance(ship, 'hunt', 0);
        else if (mode === 'escort') {
          const sel = F.els.screen.querySelector('select[data-field="estance"][data-idx="' + idx + '"]');
          const rid = sel ? sel.value : '';
          if (!rid) { if (W.UI && W.UI.toast) W.UI.toast('Choose a route first.', 'warn'); sfx('deny'); return; }
          W.Autonomous.setStance(ship, 'escort', +rid);
        }
        saveGame();
        F.render();
        return;
      }
      if (act === 'escassign') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const sel = F.els.screen.querySelector('select[data-field="escortroute"][data-idx="' + idx + '"]');
        const rid = sel ? sel.value : '';
        if (!rid) { if (W.UI && W.UI.toast) W.UI.toast('Choose a route first.', 'warn'); sfx('deny'); return; }
        const r = W.Routes ? W.Routes.assignEscort(st, +rid, idx) : { ok: false, msg: 'Routes unavailable.' };
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot assign.', 'warn'); sfx('deny'); }
        saveGame();
        F.render();
        return;
      }
      if (act === 'escremove') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const rid = btn.getAttribute('data-rid');
        const r = W.Routes ? W.Routes.removeEscort(st, +rid, idx) : { ok: false, msg: 'Routes unavailable.' };
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot remove.', 'warn'); sfx('deny'); }
        saveGame();
        F.render();
        return;
      }
      if (act === 'follow') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const ship = st && st.ships ? st.ships[idx] : null;
        if (!ship || !W.Autonomous || !st) { sfx('deny'); return; }
        if (ship.stance === 'follow') {
          W.Autonomous.clearStance(ship);
          if (W.UI && W.UI.toast) W.UI.toast(ship.name + ' stops sailing with you.', 'ok');
        } else {
          W.Autonomous.setStance(ship, 'follow', 0);
          if (W.UI && W.UI.toast) W.UI.toast(ship.name + ' will sail with you.', 'ok');
        }
        saveGame();
        F.render();
        return;
      }
      if (act === 'upgrade') {
        sfx('click');
        const G = game(); const st = G && G.state;
        const up = btn.getAttribute('data-up');
        const r = (W.Upgrades && typeof W.Upgrades.buy === 'function') ? W.Upgrades.buy(st.ships[idx], up, st.ship) : { ok: false, msg: 'Upgrades unavailable.' };
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot upgrade.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G && G.mode === 'market') W.UI.refreshMarket(st);
        F.render();
        return;
      }
      if (act === 'routes') {
        sfx('click');
        F.hide(true);
        if (W.RouteMenu && typeof W.RouteMenu.show === 'function') W.RouteMenu.show();
        return;
      }
    });

    window.addEventListener('keydown', function (e) {
      if (W.isTextEntryTarget && W.isTextEntryTarget(e.target)) return;
      if (e.key === 'Escape' && F.open) {
        e.preventDefault(); e.stopImmediatePropagation(); F.hide();
      }
    }, true);
  }

  F.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || F.open) return;
    F.open = true;
    F.render();
    F.els.screen.classList.remove('hidden');
    if (F.els.body) F.els.body.scrollTop = 0;
  };
  F.hide = function (silent) {
    if (!F.open) return;
    F.open = false;
    if (F.els.screen) F.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  F.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !F.els.body) return;
    if (W.Fleet) W.Fleet.ensureState(st);
    const list = W.Fleet ? W.Fleet.list(st) : [];
    const summary = W.Fleet ? W.Fleet.summary(st) : { ships: list.length, sailing: 0, onRoutes: 0, totalHold: 0 };
    F.els.sub.textContent = (st.docked ? portName(st.docked) : 'In port') + ' · fleet';
    F.els.ships.textContent = String(summary.ships);
    F.els.sailing.textContent = String(summary.sailing);
    F.els.routes.textContent = String(summary.onRoutes);
    F.els.hold.textContent = String(summary.totalHold);

    const routes = W.Fleet ? W.Fleet.routes(st) : (st.routes || []);
    let h = '';
    h += '<p class="fleet-summary">Ships: ' + summary.ships + ' · Sailing: ' + summary.sailing + ' · On routes: ' + summary.onRoutes + ' · Total hold: ' + summary.totalHold + '</p>';

    if (!list.length) {
      h += '<p class="fleet-empty">No ships.</p>';
    } else {
      list.forEach(function (sh) {
        const onRoute = sh.onRoute;
        h += '<div class="fleet-ship-row' + (sh.active ? ' active' : '') + '">';
        h += '<div class="fleet-row-main">';
        h += '<div class="fleet-txt">';
        h += '<h3>' + sh.name + (sh.active ? ' <span class="fleet-active">Active</span>' : '') + '</h3>';
        h += '<p>Type: ' + sh.typeName + '</p>';
        h += '<p>Hold: ' + sh.holdUsed + ' / ' + sh.holdCap + '</p>';
        h += '<p>Captain: ' + sh.captain + '</p>';
        h += '<p>Status: ' + sh.status + '</p>';
        h += '<p>Fight: ' + (sh.strength || 0) + '</p>';
        h += '<p>Captain level ' + (sh.captainLevel || 1) + ' · ' + ((W.Captains && W.Captains.progressText) ? W.Captains.progressText(sh.xp) : (sh.xp + ' XP')) + '</p>';
        if (sh.fightLog && sh.fightLog.length) h += '<p class="fleet-log">' + sh.fightLog[0] + '</p>';
        if (W.Upgrades && Array.isArray(W.Upgrades.LIST)) {
          h += '<div class="fleet-upgrades">';
          W.Upgrades.LIST.forEach(function (def) {
            const uship = st.ships[sh.index];
            const lvl = W.Upgrades.levelOf(uship, def.id);
            const cost = W.Upgrades.cost(uship, def.id);
            const maxed = cost == null;
            const can = !maxed && (st.ship.gold || 0) >= cost;
            h += '<div class="fleet-upgrade-row">';
            h += '<span>' + def.name + ' ' + lvl + ' / ' + def.max + '</span>';
            h += '<button class="btn small primary" data-act="upgrade" data-idx="' + sh.index + '" data-up="' + def.id + '"' + (can ? '' : ' disabled') + '>' + (maxed ? 'Max level' : W.fmt(cost) + ' gold') + '</button>';
            h += '</div>';
          });
          h += '</div>';
        }
        h += '</div>';
        h += '<div class="fleet-actions">';
        h += '<button class="btn small ghost" data-act="rename" data-idx="' + sh.index + '">Rename</button>';
        if (onRoute) {
          h += '<button class="btn small" data-act="unassign" data-idx="' + sh.index + '">Take off route</button>';
        } else {
          h += '<select data-field="route" data-idx="' + sh.index + '">';
          h += '<option value="">Assign to route…</option>';
          routes.forEach(function (r) {
            h += '<option value="' + r.id + '">' + r.name + '</option>';
          });
          h += '</select>';
          h += '<button class="btn small primary" data-act="assign" data-idx="' + sh.index + '"' + (routes.length ? '' : ' disabled') + '>Assign</button>';
        }
        if (!sh.onRoute && !sh.active && (sh.strength || 0) > 0) {
          const guns = (W.Upgrades && W.Upgrades.guns) ? W.Upgrades.guns(st.ships[sh.index]) : 0;
          if (guns > 0) {
            h += '<div class="fleet-stance">';
            h += '<select data-field="escortroute" data-idx="' + sh.index + '"><option value="">Escort a route…</option>';
            routes.forEach(function (r) { h += '<option value="' + r.id + '">' + r.name + '</option>'; });
            h += '</select>';
            h += '<button class="btn small" data-act="escassign" data-idx="' + sh.index + '"' + (routes.length ? '' : ' disabled') + '>Escort route</button>';
            h += '</div>';
            h += '<div class="fleet-stance">';
            h += '<select data-field="estance" data-idx="' + sh.index + '"><option value="">Escort route (auto)…</option>';
            routes.forEach(function (r) { h += '<option value="' + r.id + '">' + r.name + '</option>'; });
            h += '</select>';
            h += '<button class="btn small" data-act="stance" data-mode="escort" data-idx="' + sh.index + '">Set</button>';
            h += '<button class="btn small ghost" data-act="stance" data-mode="patrol" data-idx="' + sh.index + '">Patrol</button>';
            h += '<button class="btn small ghost" data-act="stance" data-mode="hunt" data-idx="' + sh.index + '">Hunt</button>';
            if (sh.stance) h += '<button class="btn small ghost" data-act="stance" data-mode="clear" data-idx="' + sh.index + '">Clear</button>';
            h += '</div>';
          }
        }
        if (!sh.active && !onRoute) {
          const isEscort = !!(W.Routes && typeof W.Routes.isEscort === 'function' && W.Routes.isEscort(st, sh.index));
          if (!isEscort) {
            const following = sh.stance === 'follow';
            h += '<button class="btn small ' + (following ? 'ghost' : '') + '" data-act="follow" data-idx="' + sh.index + '">' + (following ? 'Stop sailing with me' : 'Sail with me') + '</button>';
          }
          h += '<button class="btn small primary" data-act="switch" data-idx="' + sh.index + '">Sail this ship</button>';
        }
        if (!sh.active && st.ships.length > 1) {
          h += '<button class="btn small ghost" data-act="sell" data-idx="' + sh.index + '">Sell</button>';
        }
        h += '</div></div></div>';
      });
    }

    if (!routes.length) {
      h += '<p class="fleet-empty">No routes yet.</p>';
      h += '<div class="fleet-actions"><button class="btn small primary" data-act="routes">Manage routes</button></div>';
    } else {
      h += '<div class="fleet-actions" style="margin-top:8px;"><button class="btn small ghost" data-act="routes">Manage routes</button></div>';
    }

    // escorts grouped under routes
    if (routes.length) {
      h += '<h3>Escorts by route</h3>';
      routes.forEach(function (r) {
        const escs = (r.escorts || []).map(function (idx) { return st.ships[idx]; }).filter(Boolean);
        if (!escs.length) return;
        h += '<p><b>' + r.name + '</b>: ' + escs.map(function (s) { return s.name; }).join(', ') + '</p>';
        escs.forEach(function (s, i) {
          const idx = r.escorts[i];
          h += '<button class="btn small ghost" data-act="escremove" data-rid="' + r.id + '" data-idx="' + idx + '">Remove ' + s.name + '</button> ';
        });
      });
    }

    F.els.body.innerHTML = h;
  };

  function boot() {
    if (!W.game || !W.UI || !W.Fleet) { setTimeout(boot, 60); return; }
    buildPanel();
    addHeaderButton();
    if (W.game.state) W.Fleet.ensureState(W.game.state);
    requestAnimationFrame(function loop() { requestAnimationFrame(loop); });
  }

  F.close = F.hide;
  F.isOpen = function () { return F.open; };
  W.FleetMenu = F;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
