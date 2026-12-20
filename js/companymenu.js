/* Windward · Company screen */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }
  function portName(id) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null; return p ? p.name : 'port'; }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-company')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-company';
    btn.className = 'btn small ghost company-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open company');
    btn.innerHTML = 'Company';
    btn.addEventListener('click', function () { sfx('click'); C.show(); });
    const chartersBtn = $('btn-charters');
    if (chartersBtn && chartersBtn.parentNode === head) head.insertBefore(btn, chartersBtn.nextSibling);
    else {
      const routesBtn = $('btn-routes');
      if (routesBtn && routesBtn.parentNode === head) head.insertBefore(btn, routesBtn.nextSibling);
      else head.insertBefore(btn, head.firstChild);
    }
    return true;
  }

  function buildPanel() {
    const app = $('app') || document.body;
    if ($('company-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'company-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class=\"company-panel panel dark\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"company-title\">'
      + '<div class=\"company-head\">'
      + '<div><h2 id=\"company-title\">Merchant Company</h2><p id=\"company-sub\">Your trading company</p></div>'
      + '<button class=\"icon-btn light\" data-act=\"close\" aria-label=\"Close company\" title=\"Close\">'
      + '<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 6l12 12M18 6L6 18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\"/></svg>'
      + '</button></div>'
      + '<div class=\"company-strip\">'
      + '<div class=\"tav-stat\"><span>Gold</span><b id=\"company-gold\">0</b></div>'
      + '<div class=\"tav-stat\"><span>Level</span><b id=\"company-level\">1</b></div>'
      + '<div class=\"tav-stat\"><span>Home port</span><b id=\"company-home\">—</b></div>'
      + '</div>'
      + '<div class=\"company-body\" id=\"company-body\"></div>'
      + '</div>';
    app.appendChild(screen);
    C.els.screen = screen;
    C.els.body = $('company-body');
    C.els.gold = $('company-gold');
    C.els.level = $('company-level');
    C.els.home = $('company-home');
    C.els.sub = $('company-sub');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act=\"close\"]') : null;
      if (closeBtn) { C.hide(); return; }
      if (e.target === screen) { C.hide(); return; }
      const actBtn = e.target.closest ? e.target.closest('button[data-act]') : null;
      if (actBtn && !actBtn.disabled) {
        const act = actBtn.getAttribute('data-act');
        if (act === 'rename') {
          sfx('click');
          const G = game(); const st = G && G.state;
          let name = null;
          try { name = window.prompt('Company name', (W.Company && W.Company.data() ? W.Company.data().name : 'Your Company')); } catch (e) {}
          if (name && name.trim()) {
            const r = W.Company.setName(st, name.trim().slice(0, 40));
            if (r && r.ok && W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok');
            saveGame();
            if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
            C.render();
          }
          return;
        }
        if (act === 'editflag') {
          sfx('click');
          const G = game(); const st = G && G.state;
          if (!W.CompanyCreator) return;
          C.hide(true);
          W.CompanyCreator.open({
            initial: W.Company ? W.Company.creationData(st) : null,
            title: 'Edit Company',
            startLabel: 'Save Changes',
            onDone: function (data) {
              if (W.Company) W.Company.applyCreation(st, data);
              saveGame();
              if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
              C.show();
            },
            onCancel: function () { C.show(); }
          });
          return;
        }
        if (act === 'sethome') {
          sfx('click');
          const G = game(); const st = G && G.state;
          const r = W.Company.setHomePort(st, st.docked, { force: true });
          if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
          else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot set home port.', 'warn'); sfx('deny'); }
          saveGame();
          if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
          C.render();
          return;
        }
        if (act === 'toggle-ship') {
          const row = actBtn.closest ? actBtn.closest('.company-ship-row') : null;
          if (row) {
            const det = row.querySelector('.company-ship-details');
            if (det) det.classList.toggle('hidden');
          }
          return;
        }
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && C.open) {
        e.preventDefault(); e.stopImmediatePropagation(); C.hide();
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

  function shipDetails(ship, d) {
    const t = (W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(ship.type || 'sloop') : null;
    let html = '<div class=\"company-ship-details hidden\">';
    html += '<p>Type: ' + (t ? t.name : (ship.type || 'ship')) + '</p>';
    html += '<p>Hold: ' + d.holdUsed + ' / ' + d.holdCap + '</p>';
    if (ship && ship.up) html += '<p>Upgrades: hold ' + (ship.up.hold || 0) + ', guns ' + (ship.up.guns || 0) + ', hull ' + (ship.up.hull || 0) + ', sails ' + (ship.up.sails || 0) + '</p>';
    if (ship) html += '<p>Hull ' + Math.round(ship.hull) + ' / ' + ship.maxHull + ' · Crew ' + ship.crew + ' / ' + ship.maxCrew + '</p>';
    html += '</div>';
    return html;
  }

  C.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !C.els.body) return;
    if (W.Company) W.Company.ensureState(st);
    const d = W.Company ? W.Company.data() : null;
    if (!d) return;
    C.els.sub.textContent = (st.docked && W.Ports && W.Ports.byId[st.docked]) ? (W.Ports.byId[st.docked].name + ' · company') : 'In port · company';
    C.els.gold.textContent = fmt(d.gold);
    C.els.level.textContent = d.level + ' · ' + d.rank;
    C.els.home.textContent = d.homePortName;

    let h = '';
    // company info
    h += '<h3 class=\"company-h\">Company</h3>';
    h += '<div class=\"company-row\">'
      + '<div class=\"company-txt\">'
      + '<h3>' + d.name + '</h3>'
      + '<p>Home port: ' + d.homePortName + ' · Rank: ' + d.rank + ' (level ' + d.level + ')</p>'
      + '<p>Total gold: ' + fmt(d.gold) + '</p>'
      + '</div>'
      + '<div class=\"company-actions\">'
      + '<button class=\"btn small ghost\" data-act=\"rename\">Rename</button>'
      + '<button class=\"btn small ghost\" data-act=\"editflag\">Flag &amp; Colors</button>';
    if (st.docked && st.docked !== d.homePortId) {
      h += '<button class=\"btn small primary\" data-act=\"sethome\">Set ' + portName(st.docked) + ' as home port</button>';
    }
    h += '</div></div>';

    // fleet
    h += '<h3 class=\"company-h\">Fleet</h3>';
    if (!d.fleet || !d.fleet.length) {
      h += '<p class=\"company-empty\">No ships.</p>';
    } else {
      d.fleet.forEach(function (sh) {
        h += '<div class=\"company-ship-row' + (sh.active ? ' active' : '') + '\">'
          + '<div class=\"company-row-main\">'
          + '<div class=\"company-txt\">'
          + '<h3>' + (sh.name || (sh.typeName + ' #' + (sh.index + 1))) + (sh.active ? ' <span class=\"company-active\">Active</span>' : '') + '</h3>'
          + '<p class=\"company-subline\">' + sh.typeName + '</p>'
          + '<p>Hold ' + sh.holdUsed + ' / ' + sh.holdCap + ' · Captain: ' + sh.captain + '</p>'
          + '<p>' + sh.location + '</p>'
          + '</div>'
          + '<div class=\"company-actions\"><button class=\"btn small ghost\" data-act=\"toggle-ship\">Details</button></div>'
          + '</div>'
          + shipDetails((st.ships || [])[sh.index], sh)
          + '</div>';
      });
    }

    // routes
    h += '<h3 class=\"company-h\">Routes</h3>';
    if (!d.routes || !d.routes.length) {
      h += '<p class=\"company-empty\">No routes.</p>';
    } else {
      d.routes.forEach(function (r) {
        const status = r.status === 'paused' ? 'Paused' : (r.phase === 'traveling' ? 'Sailing' : 'In port');
        h += '<div class=\"company-row\">'
          + '<div class=\"company-txt\">'
          + '<h3>' + r.name + ' <span style=\"opacity:.7;font-size:.8rem;\">(' + status + ')</span></h3>'
          + '<p>Ship: ' + r.shipName + ' · Current stop: ' + r.currentPort + '</p>'
          + '<p>Profit so far: ' + fmt(r.profit) + ' gold</p>'
          + '</div>'
          + '</div>';
      });
    }

    // charters
    h += '<h3 class=\"company-h\">Charters</h3>';
    if (!d.charters || !d.charters.length) {
      h += '<p class=\"company-empty\">No active charters.</p>';
    } else {
      d.charters.forEach(function (ch) {
        const dl = (ch.daysLeft === '' || ch.daysLeft == null) ? '' : (ch.daysLeft <= 1 ? 'Last day' : ch.daysLeft + ' days left');
        h += '<div class=\"company-row\">'
          + '<div class=\"company-txt\">'
          + '<h3>' + ch.portName + (ch.standing ? ' <span class=\"company-standing\">Standing</span>' : '') + '</h3>'
          + '<p>Progress: ' + ch.progress + '% (' + ch.delivered + '/' + ch.target + ')</p>'
          + '<div class=\"charter-bar\"><i style=\"width:' + ch.progress + '%\"></i></div>'
          + '<p>' + dl + ' · Reward ' + fmt(ch.rewardGold) + ' gold</p>'
          + '</div>'
          + '</div>';
      });
    }

    // company property
    h += '<h3 class=\"company-h\">Company property</h3>';
    if (!d.property || !d.property.length) {
      h += '<p class=\"company-empty\">No company property yet. Buy buildings in port to grow your company.</p>';
    } else {
      d.property.forEach(function (b) {
        h += '<div class=\"company-row\"><div class=\"company-txt\"><h3>' + b.label + '</h3><p>Company property in ' + b.portName + '</p></div></div>';
      });
    }

    // ledger
    h += '<h3 class=\"company-h\">Ledger</h3>';
    h += '<div class=\"company-row\"><div class=\"company-txt\">'
      + '<p>Total earned from trade: ' + fmt(d.ledger.trade) + ' gold</p>'
      + '<p>Total earned from routes: ' + fmt(d.ledger.routes) + ' gold</p>'
      + '<p>Total earned from charters: ' + fmt(d.ledger.charters) + ' gold</p>'
      + '</div></div>';
    if (d.recent && d.recent.length) {
      h += '<div class=\"company-log\">';
      d.recent.slice(0, 6).forEach(function (l) {
        h += '<div class=\"company-log-line\"><span class=\"company-log-day\">Day ' + l.day + '</span> ' + l.text + '</div>';
      });
      h += '</div>';
    } else {
      h += '<p class=\"company-empty\">No entries yet.</p>';
    }

    C.els.body.innerHTML = h;
  };

  function boot() {
    if (!W.game || !W.UI || !W.Company) { setTimeout(boot, 60); return; }
    buildPanel();
    addHeaderButton();
    if (W.game.state) W.Company.ensureState(W.game.state);
    requestAnimationFrame(function loop() { requestAnimationFrame(loop); });
  }

  C.close = C.hide;
  C.isOpen = function () { return C.open; };
  W.CompanyMenu = C;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();