        setTimeout(function () { row.classList.remove('flash'); }, 520);
      }
    }
    UI.updateTradeCard();
  };

  /* ---------- HUD ---------- */
  let last = { gold: -1, cargo: '', date: '', hull: -1, crew: -1, sail: -1, wind: '', trade: null, battle: null, fireState: '', bbHint: '' };
  UI.updateHud = function (st, nearPort, mode, battle) {
    const s = st.ship;

    if (last.gold !== s.gold) { last.gold = s.gold; els['gold-val'].textContent = W.fmt(s.gold); }
    const cargo = W.Ship.cargoUsed(s) + ' / ' + s.cap;
    if (last.cargo !== cargo) { last.cargo = cargo; els['cargo-val'].textContent = cargo; }
    const date = W.dateString(st.day);
    if (last.date !== date) { last.date = date; els['date-val'].textContent = date; }

    const hull = Math.round(s.hull);
    if (last.hull !== hull) {
      last.hull = hull;
      els['hull-fill'].style.width = W.clamp(hull / s.maxHull * 100, 0, 100) + '%';
      els['hull-fill'].classList.toggle('low', hull < 35);
      els['hull-val'].textContent = hull;
    }
    if (last.crew !== s.crew) {
      last.crew = s.crew;
      els['crew-fill'].style.width = W.clamp(s.crew / s.maxCrew * 100, 0, 100) + '%';
      els['crew-val'].textContent = s.crew + '/' + s.maxCrew;
    }

    const sail = s.sail >= 1 ? 1 : 0;
    if (last.sail !== sail) {
      last.sail = sail;
      els['btn-sail'].textContent = sail ? 'Full sail' : 'Half sail';
      els['btn-sail'].classList.toggle('slow', !sail);
    }

    const deg = st.wind.dir * 180 / Math.PI + 90;
    els['wind-arrow'].setAttribute('transform', 'rotate(' + deg.toFixed(1) + ' 20 20)');
    const mood = W.Ship.windMood(s.heading, st.wind);
    if (last.wind !== mood) {
      last.wind = mood;
      els['wind-state'].textContent = mood === 'fair' ? 'Fair' : mood === 'against' ? 'Against' : 'Steady';
      els['wind-state'].className = mood;
    }

    const tid = nearPort && mode === 'sailing' ? nearPort.id : null;
    if (last.trade !== tid) {
      last.trade = tid;
      if (tid) {
        els['btn-trade'].textContent = 'Trade at ' + nearPort.name;
        els['btn-trade'].classList.remove('hidden');
      } else {
        els['btn-trade'].classList.add('hidden');
      }
    }

    UI.updateBattle(battle, st);
  };

  /* Sea battle bar: enemy hull, your hull, reload state and a hint */
  UI.updateBattle = function (b, st) {
    if (!els['battle-bar']) return;
    const active = !!b;
    if (last.battle !== active) {
      last.battle = active;
      els['battle-bar'].classList.toggle('hidden', !active);
      if (!active) { last.fireState = ''; last.bbHint = ''; }
    }
    if (!active) return;
    const ship = st.ship, p = b.p;
    els['bb-enemy'].textContent = p.name;
    els['bb-php'].style.width = W.clamp(ship.hull / ship.maxHull * 100, 0, 100) + '%';
    els['bb-ehp'].style.width = W.clamp(p.hull / p.maxHull * 100, 0, 100) + '%';
    const ready = b.reload <= 0;
    const state = (ready ? 'ready' : 'reload') + (b.queued ? '+q' : '') + (b.helm ? '+h' : '');
    if (last.fireState !== state) {
      last.fireState = state;
      /* the button always takes a tap: during reload it queues the next shot */
      els['bb-fire'].disabled = false;
      els['bb-fire'].classList.toggle('queued', !!b.queued);
      els['bb-fire'].classList.toggle('reloading', !ready);
      els['bb-fire'].textContent = ready ? 'Fire!' : 'Reloading…';
    }
    const pct = b.reload > 0 ? 1 - b.reload / (b.reloadMax || W.Battle.CFG.RELOAD) : 1;
    els['bb-fire'].style.setProperty('--p', Math.round(W.clamp(pct, 0, 1) * 100) + '%');
    const a = W.Battle.state();
    let hint;
    if (!a) hint = '';
    else if (a.helm) hint = a.inRange ? 'Turning the guns to bear…' : 'Closing in on the ' + p.name + '…';
    else if (!a.inRange) hint = 'Out of range. Sail closer, or press Fire and the crew will close in.';
    else if (!a.broadside) hint = 'Press Fire and the crew will turn the guns on her.';
    else if (!ready) hint = b.queued ? 'Reloading… the shot fires when the guns are ready.' : 'Reloading…';
    else hint = 'Enemy in your broadside. Fire!';
    if (last.bbHint !== hint) { last.bbHint = hint; els['bb-hint'].textContent = hint; }
  };

  W.UI = UI;
})();
