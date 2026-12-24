/* Windward . battle bar: list each enemy ship's hull, and group encounters */
(function () {
  'use strict';
  const W = window.W;
  if (!W || !W.UI) return;
  const UI = W.UI;

  /* band list styles for the battle bar on every screen size */
  if (typeof document !== 'undefined' && document.createElement && !document.getElementById('bb-extra-style')) {
    const st = document.createElement('style');
    st.id = 'bb-extra-style';
    st.textContent = '.bb-extra{display:flex;flex-direction:column;gap:4px;margin-top:2px;max-height:96px;overflow-y:auto}'
      + '.bb-extra.hidden{display:none}'
      + '.bb-mini{display:flex;align-items:center;gap:6px;font-size:11px}'
      + '.bb-mini span{flex:0 0 96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.bb-mini .bb-bar{flex:1 1 auto;height:8px}'
      + '.bb-mini em{flex:0 0 52px;text-align:right;font-style:normal}'
      /* while a fight is on, keep the sea clear: one thin bar under the fight, clutter hidden */
      + 'body.in-battle #hint-bar,body.in-battle #story-pill,body.in-battle #minimap,body.in-battle #battle-bar .bb-hint{display:none !important}'
      + 'body.in-battle #toast{top:calc(128px + env(safe-area-inset-top,0px)) !important;bottom:auto !important}'
      + 'body.in-battle #battle-bar{left:6px;right:6px;bottom:calc(66px + env(safe-area-inset-bottom,0px)) !important;transform:none;width:auto;'
      + 'padding:6px 8px;gap:5px;border-radius:12px;display:grid;grid-template-columns:1fr;grid-template-areas:"head" "bars" "acts" "extra";align-items:center}'
      + 'body.in-battle #battle-bar .bb-head{grid-area:head;font-size:12px;min-width:0;width:100%}'
      + 'body.in-battle #battle-bar .bb-tag{display:none}'
      + 'body.in-battle #battle-bar .bb-head b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}'
      + 'body.in-battle #battle-bar .bb-bars{grid-area:bars;gap:8px}'
      + 'body.in-battle #battle-bar .bb-side{font-size:10px;gap:2px}'
      + 'body.in-battle #battle-bar .bb-bar{height:8px}'
      + 'body.in-battle #battle-bar .bb-actions{grid-area:acts;display:flex;gap:5px;width:100%;justify-content:stretch}'
      + 'body.in-battle #battle-bar .bb-actions .btn{min-height:34px;padding:6px 4px;font-size:12px;flex:1 1 0;min-width:0;white-space:nowrap;pointer-events:auto}'
      + 'body.in-battle #battle-bar #bb-fire{flex:1.25 1 0;min-width:0}'
      + 'body.in-battle #battle-bar .bb-actions .btn.hidden{display:none !important}'
      + 'body.in-battle #battle-bar .bb-actions .btn.queued{box-shadow:0 0 0 2px rgba(255,216,115,.8),0 3px 10px rgba(0,0,0,.35)}'
      + 'body.in-battle #battle-bar .bb-actions .btn.dim{opacity:.55}'
      + 'body.in-battle #battle-bar #bb-chain{position:relative;overflow:hidden}'
      + 'body.in-battle #battle-bar #bb-chain::before{content:"";position:absolute;left:0;top:0;bottom:0;width:var(--p,0%);background:rgba(255,236,190,.32);pointer-events:none}'
      + 'body.in-battle #battle-bar #bb-chain.reloading{filter:saturate(.75) brightness(.92)}'
      + 'body.in-battle #battle-bar .bb-extra{grid-area:extra;flex-direction:row;flex-wrap:wrap;gap:4px;max-height:none;overflow:visible;margin-top:0}'
      + 'body.in-battle #battle-bar .bb-mini{flex:0 0 auto;gap:0}'
      + 'body.in-battle #battle-bar .bb-mini span,body.in-battle #battle-bar .bb-mini em{display:none}'
      + 'body.in-battle #battle-bar .bb-mini .bb-bar{flex:0 0 52px;height:8px}';
    (document.head || document.documentElement).appendChild(st);
  }

  /* A pirate band catch: say how many ships have caught the player */
  if (!UI._encGroupWrapped && typeof UI.openEncounter === 'function') {
    const origOpen = UI.openEncounter;
    UI.openEncounter = function (p, demand, ship) {
      origOpen(p, demand, ship);
      try {
        const ps = (W.game && W.game.state && W.game.state.pirates) ? W.game.state.pirates.list : [];
        const mates = (p && p.groupId) ? ps.filter(function (q) { return q && !q.dead && q.groupId === p.groupId; }) : [p];
        if (mates.length > 1) {
          const sub = document.getElementById('enc-sub');
          if (sub) sub.textContent = mates.length + ' pirate ships have caught your ship at sea. What will you do, Captain?';
          const vs = document.getElementById('enc-vs');
          if (vs) {
            const guns = W.Upgrades.guns(ship);
            const power = mates.reduce(function (n, q) { return n + (q.power || 0); }, 0);
            vs.innerHTML =
              '<div class="enc-side"><span>Your crew</span><b>' + ship.crew + '</b><small>hull ' + Math.round(ship.hull) + (guns ? ' · guns ' + guns : '') + '</small></div>'
              + '<div class="enc-mid">vs</div>'
              + '<div class="enc-side"><span>Their crews</span><b>' + power + '</b><small>' + mates.map(function (q) { return q.name; }).join(', ') + '</small></div>';
          }
        }
      } catch (e) {}
    };
    UI._encGroupWrapped = true;
  }

  UI.updateBattle = function (b, st) {
    const bar = document.getElementById('battle-bar');
    if (!bar) return;
    const active = !!b;
    // reuse last flags if present
    if (!UI._bbLast) UI._bbLast = { battle: null, btnKey: '', head: '', hint: '', extra: '' };
    const last = UI._bbLast;
    if (last.battle !== active) {
      last.battle = active;
      bar.classList.toggle('hidden', !active);
      if (document.body) document.body.classList.toggle('in-battle', active);
      if (!active) { last.btnKey = ''; last.head = ''; last.hint = ''; last.extra = ''; }
    }
    if (!active) return;
    const ship = st.ship;
    const p = b.p;
    const enemies = (b.enemies && b.enemies.length) ? b.enemies : [p];
    const alive = enemies.filter(function (e) { return e && !e.dead && e.hull > 0; }).length;
    const a = W.Battle.state();
    const grappled = !!(a && a.grapple);
    const boarding = !!(a && a.board);

    const enemyEl = document.getElementById('bb-enemy');
    if (enemyEl) {
      let head;
      if (a && a.board) head = 'Boarding ' + a.board.name + ' · crew ' + a.crew + ' vs ' + a.board.enemyCrew;
      else if (a && a.grapple) head = 'Grappled ' + a.grapple.name + ' · crew ' + a.crew + ' vs ' + a.grapple.crew;
      else head = enemies.length > 1
        ? (p.name + (alive > 1 ? ' (+' + (alive - 1) + ' more)' : ''))
        : p.name;
      if (last.head !== head) { last.head = head; enemyEl.textContent = head; }
    }
    const php = document.getElementById('bb-php');
    if (php) php.style.width = W.clamp(ship.hull / ship.maxHull * 100, 0, 100) + '%';
    const ehp = document.getElementById('bb-ehp');
    if (ehp && p) ehp.style.width = W.clamp(p.hull / p.maxHull * 100, 0, 100) + '%';

    const ready = b.reload <= 0;
    const inArc = !!(a && a.inRange && a.broadside);
    const chainReload = b.chainReload || 0;
    const fireState = boarding ? 'board' : (!ready ? 'reload' : (inArc ? 'ready-arc' : 'ready'));
    const chainState = (boarding || grappled) ? 'off' : (chainReload > 0 ? 'reload' : (inArc ? 'ready-arc' : 'ready'));
    const grapState = boarding ? 'boarding' : (grappled ? 'board' : ((a && a.grappleReady) ? 'inrange' : 'far'));
    const btnKey = [fireState, chainState, grapState, boarding, grappled].join('|');
    const fireBtn = document.getElementById('bb-fire');
    const chainBtn = document.getElementById('bb-chain');
    const grapBtn = document.getElementById('bb-grapple');
    const castBtn = document.getElementById('bb-cast');
    if (last.btnKey !== btnKey) {
      last.btnKey = btnKey;
      if (fireBtn) {
        fireBtn.disabled = boarding;
        fireBtn.classList.toggle('queued', fireState === 'ready-arc');
        fireBtn.classList.toggle('reloading', fireState === 'reload');
        fireBtn.textContent = boarding ? 'Boarding\u2026' : (ready ? 'Fire!' : 'Reloading\u2026');
      }
      if (chainBtn) {
        chainBtn.disabled = boarding || grappled;
        chainBtn.classList.toggle('reloading', chainReload > 0);
        chainBtn.classList.toggle('dim', !(a && a.chainReady));
        chainBtn.classList.toggle('queued', chainState === 'ready-arc');
        chainBtn.textContent = 'Chain';
      }
      if (grapBtn) {
        grapBtn.disabled = boarding;
        grapBtn.classList.toggle('queued', grapState === 'board' || grapState === 'inrange');
        grapBtn.classList.toggle('dim', grapState === 'far');
        grapBtn.textContent = boarding ? 'Boarding\u2026' : (grappled ? 'Board!' : 'Grapple');
      }
      if (castBtn) {
        castBtn.classList.toggle('hidden', !grappled);
        castBtn.disabled = boarding;
      }
    }
    if (fireBtn) {
      const pct = b.reload > 0 ? 1 - b.reload / (b.reloadMax || W.Battle.CFG.RELOAD) : 1;
      fireBtn.style.setProperty('--p', Math.round(W.clamp(pct, 0, 1) * 100) + '%');
    }
    if (chainBtn) {
      const pct2 = chainReload > 0 ? 1 - chainReload / (b.chainReloadMax || (W.Battle.CFG.CHAIN_RELOAD || 3.2)) : 1;
      chainBtn.style.setProperty('--p', Math.round(W.clamp(pct2, 0, 1) * 100) + '%');
    }
    const hintEl = document.getElementById('bb-hint');
    let hint = '';
    if (a) {
      if (a.board) hint = 'Boarding! Your crew ' + a.crew + ' vs their crew ' + a.board.enemyCrew + '.';
      else if (a.grapple) hint = 'Grappled. Tap Board! to storm her deck, or Cast off.';
      else if (a.inRange && a.broadside) {
        if (!ready) hint = 'Reloading\u2026';
        else hint = (a.square > 0.82) ? 'Square shot lined up! Fire!' : 'Enemy in the arc. Fire now, or turn her square for more damage.';
      }
      else if (a.inRange) hint = 'Enemy in range. Turn her onto your beam to bring the guns to bear.';
      else hint = 'Enemy out of range. Sail closer to fight, or sail away to break off.';
      if (a.rigged) hint += ' Her rigging is cut!';
      if (a.allyCount > 0) hint += ' ' + a.allyCount + ' escort' + (a.allyCount > 1 ? 's' : '') + ' firing on your side.';
    }
    if (hintEl && last.hint !== hint) { last.hint = hint; hintEl.textContent = hint; }

    // list each enemy hull
    const extra = document.getElementById('bb-enemy-extra');
    if (extra) {
      if (enemies.length <= 1) {
        if (last.extra !== 'none') {
          extra.classList.add('hidden');
          extra.innerHTML = '';
          last.extra = 'none';
        }
      } else {
        extra.classList.remove('hidden');
        let html = '';
        enemies.forEach(function (e, idx) {
          const f = W.clamp(e.hull / e.maxHull * 100, 0, 100);
          const sunk = e.dead || e.hull <= 0;
          html += '<div class="bb-mini"><span>' + (e.name || ('Enemy ' + (idx + 1))) + (sunk ? ' (sunk)' : '') + '</span>'
            + '<div class="bb-bar"><div class="bb-fill foe" style="width:' + (sunk ? 0 : f) + '%"></div></div>'
            + '<em>' + Math.round(sunk ? 0 : e.hull) + '/' + e.maxHull + '</em></div>';
        });
        if (last.extra !== html) {
          extra.innerHTML = html;
          last.extra = html;
        }
      }
    }
  };

  /* Buttons and keys for the new battle actions (chain shot, grapple, boarding, cast off).
     Created here too, so a cached index.html still gets them. */
  function ensureButtons() {
    const actions = document.querySelector('#battle-bar .bb-actions');
    if (!actions) return;
    const flee = document.getElementById('bb-flee');
    function mk(id, cls, text) {
      let b = document.getElementById(id);
      if (!b) {
        b = document.createElement('button');
        b.id = id; b.className = cls; b.textContent = text;
        if (flee && flee.parentNode === actions) actions.insertBefore(b, flee);
        else actions.appendChild(b);
      }
      return b;
    }
    const chain = mk('bb-chain', 'btn small ghost', 'Chain');
    const grap = mk('bb-grapple', 'btn small ghost', 'Grapple');
    const cast = mk('bb-cast', 'btn small ghost hidden', 'Cast off');
    if (!chain._bbBound) {
      chain._bbBound = true;
      chain.addEventListener('click', function () {
        if (W.Audio && W.Audio.play) W.Audio.play('click');
        if (W.Battle && W.game && W.game.battle) W.Battle.chain(W.game.state);
      });
    }
    if (!grap._bbBound) {
      grap._bbBound = true;
      grap.addEventListener('click', function () {
        if (W.Audio && W.Audio.play) W.Audio.play('click');
        const g = W.game, bb = g && g.battle;
        if (!bb || !W.Battle) return;
        if (bb.grapple) W.Battle.boardStart(g.state);
        else W.Battle.grapple(g.state);
      });
    }
    if (!cast._bbBound) {
      cast._bbBound = true;
      cast.addEventListener('click', function () {
        if (W.Audio && W.Audio.play) W.Audio.play('click');
        if (W.Battle && W.game && W.game.battle) W.Battle.castOff(W.game.state);
      });
    }
  }
  ensureButtons();

  if (typeof window !== 'undefined' && window.addEventListener && !UI._bbKeysBound) {
    UI._bbKeysBound = true;
    window.addEventListener('keydown', function (e) {
      const G = W.game;
      if (!G || G.mode !== 'sailing' || G.paused || G.encounter || !G.battle) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = (e.key && e.key.length === 1) ? e.key.toLowerCase() : '';
      if (k === 'c') { e.preventDefault(); if (!e.repeat) W.Battle.chain(G.state); }
      else if (k === 'g') {
        e.preventDefault();
        if (!e.repeat) {
          if (G.battle.grapple) W.Battle.boardStart(G.state);
          else W.Battle.grapple(G.state);
        }
      } else if (k === 'x') { e.preventDefault(); if (!e.repeat) W.Battle.castOff(G.state); }
    });
  }
})();
