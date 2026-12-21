const UI = {
  el: {},
  init() {
    // Cache DOM elements
    this.el = {
      gold: document.getElementById('gold-val'),
      cargo: document.getElementById('cargo-val'),
      date: document.getElementById('date-val'),
      hull: document.getElementById('hull-val'),
      crew: document.getElementById('crew-val'),
      hullFill: document.getElementById('hull-fill'),
      crewFill: document.getElementById('crew-fill'),
      windState: document.getElementById('wind-state'),
      windArrow: document.getElementById('wind-arrow'),
      sailBtn: document.getElementById('btn-sail'),
      tradeBtn: document.getElementById('btn-trade'),
      shipBtn: document.getElementById('btn-ship'),
      mapBtn: document.getElementById('btn-map'),
      muteBtn: document.getElementById('btn-mute'),
      menuBtn: document.getElementById('btn-menu'),
      toast: document.getElementById('toast'),
      menuScreen: document.getElementById('menu-screen'),
      menuResume: document.getElementById('menu-resume'),
      menuSave: document.getElementById('menu-save'),
      menuResetShip: document.getElementById('menu-resetship'),
      menuSaveExit: document.getElementById('menu-saveexit'),
      menuHelp: document.getElementById('menu-help'),
      menuFactions: document.getElementById('menu-factions'),
      menuNew: document.getElementById('menu-new'),
      menuTitle: document.getElementById('menu-title'),
      marketScreen: document.getElementById('market-screen'),
      mapScreen: document.getElementById('map-screen'),
      shipScreen: document.getElementById('ship-screen'),
      factionScreen: document.getElementById('faction-screen'),
      helpScreen: document.getElementById('help-screen'),
      titleScreen: document.getElementById('title-screen'),
      hud: document.getElementById('hud'),
      gameCanvas: document.getElementById('game'),
      minimap: document.getElementById('minimap'),
      battleBar: document.getElementById('battle-bar'),
      bbEnemy: document.getElementById('bb-enemy'),
      bbPhp: document.getElementById('bb-php'),
      bbEhp: document.getElementById('bb-ehp'),
      bbHint: document.getElementById('bb-hint'),
      bbFire: document.getElementById('bb-fire'),
      bbFlee: document.getElementById('bb-flee'),
      hintBar: document.getElementById('hint-bar'),
      shipBody: document.getElementById('ship-body'),
      mPort: document.getElementById('m-port'),
      mNation: document.getElementById('m-nation'),
      mCompany: document.getElementById('m-company'),
      mGold: document.getElementById('m-gold'),
      mCargo: document.getElementById('m-cargo'),
      mRumour: document.getElementById('m-rumour'),
      mClose: document.getElementById('m-close'),
      mShip: document.getElementById('m-ship'),
      mLeave: document.getElementById('m-leave'),
      mHint: document.getElementById('m-hint'),
      priceNotes: document.getElementById('price-notes'),
      marketCats: document.getElementById('market-cats'),
      marketUnit: document.getElementById('market-unit'),
      tradeCard: document.getElementById('trade-card'),
      upgradeList: document.getElementById('upgrade-list'),
      sHull: document.getElementById('s-hull'),
      sCrew: document.getElementById('s-crew'),
      sSail: document.getElementById('s-sail'),
      btnRepair10: document.getElementById('btn-repair10'),
      btnRepairFull: document.getElementById('btn-repairfull'),
      btnHire1: document.getElementById('btn-hire1'),
      btnHire5: document.getElementById('btn-hire5'),
      btnSailTab: document.getElementById('btn-sailtab'),
      mapCanvas: document.getElementById('map-canvas'),
      mapClose: document.getElementById('map-close'),
      mapZoomOut: document.getElementById('map-zoomout'),
      mapZoomIn: document.getElementById('map-zoomin'),
      mapCentre: document.getElementById('map-centre'),
      mapClear: document.getElementById('map-clear'),
      mapDone: document.getElementById('map-done'),
      mapMsg: document.getElementById('map-msg'),
      shipClose: document.getElementById('ship-close'),
      factionClose: document.getElementById('faction-close'),
      factionList: document.getElementById('faction-list'),
      factionHelp: document.getElementById('faction-help'),
      helpClose: document.getElementById('help-close'),
      encFight: document.getElementById('enc-fight'),
      encFlee: document.getElementById('enc-flee'),
      encPay: document.getElementById('enc-pay'),
      encSub: document.getElementById('enc-sub'),
      encVs: document.getElementById('enc-vs'),
      encounterScreen: document.getElementById('encounter-screen')
    };

    // Wire buttons
    this.el.menuResume.addEventListener('click', () => UI.closeMenu());
    this.el.menuSave.addEventListener('click', () => { Save.saveNow(); UI.toast('Voyage saved.'); });
    this.el.menuResetShip.addEventListener('click', () => { resetShip(); UI.closeMenu(); });
    this.el.menuSaveExit.addEventListener('click', () => { Save.saveNow(); location.reload(); });
    this.el.menuHelp.addEventListener('click', () => UI.showHelp());
    this.el.menuFactions.addEventListener('click', () => UI.showFactions());
    this.el.menuNew.addEventListener('click', () => UI.showSlots());
    this.el.menuTitle.addEventListener('click', () => { Save.saveNow(); location.href = 'index.html'; });
    this.el.menuBtn.addEventListener('click', () => UI.toggleMenu());
    this.el.mapBtn.addEventListener('click', () => UI.toggleMap());
    this.el.muteBtn.addEventListener('click', () => Audio.toggleMute());
    this.el.sailBtn.addEventListener('click', () => Ship.toggleSail());
    this.el.tradeBtn.addEventListener('click', () => UI.openMarket());
    this.el.shipBtn.addEventListener('click', () => UI.showShip());
    this.el.minimap.addEventListener('click', () => UI.toggleMap());
    this.el.mapClose.addEventListener('click', () => UI.closeMap());
    this.el.mapDone.addEventListener('click', () => UI.closeMap());
    this.el.mapCentre.addEventListener('click', () => Chart.centreOnShip());
    this.el.mapZoomIn.addEventListener('click', () => Chart.zoom(1));
    this.el.mapZoomOut.addEventListener('click', () => Chart.zoom(-1));
    this.el.mapClear.addEventListener('click', () => Chart.clearMark());
    this.el.mClose.addEventListener('click', () => UI.closeMarket());
    this.el.mLeave.addEventListener('click', () => UI.leavePort());
    this.el.mShip.addEventListener('click', () => UI.showShip());
    this.el.shipClose.addEventListener('click', () => UI.closeShip());
    this.el.factionClose.addEventListener('click', () => UI.closeFactions());
    this.el.helpClose.addEventListener('click', () => UI.closeHelp());
    this.el.encFight.addEventListener('click', () => Combat.startEncounterFight());
    this.el.encFlee.addEventListener('click', () => Combat.encounterFlee());
    this.el.encPay.addEventListener('click', () => Combat.encounterPay());
    this.el.btnRepair10.addEventListener('click', () => Upgrades.repair(10));
    this.el.btnRepairFull.addEventListener('click', () => Upgrades.repairFull());
    this.el.btnHire1.addEventListener('click', () => Upgrades.hire(1));
    this.el.btnHire5.addEventListener('click', () => Upgrades.hire(5));
    this.el.btnSailTab.addEventListener('click', () => Ship.toggleSail());

    // Market category chips
    this.el.marketCats.querySelectorAll('.cat-chip').forEach(btn => {
      btn.addEventListener('click', () => Market.setCat(btn.dataset.cat));
    });
    // Market unit buttons
    this.el.marketUnit.querySelectorAll('.unit-btn').forEach(btn => {
      btn.addEventListener('click', () => Market.setUnit(btn.dataset.u));
    });

    // Global keydown
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!UI.el.menuScreen.classList.contains('hidden')) UI.closeMenu();
        else if (!UI.el.mapScreen.classList.contains('hidden')) UI.closeMap();
        else if (!UI.el.marketScreen.classList.contains('hidden')) UI.closeMarket();
        else if (!UI.el.shipScreen.classList.contains('hidden')) UI.closeShip();
        else if (!UI.el.factionScreen.classList.contains('hidden')) UI.closeFactions();
        else if (!UI.el.helpScreen.classList.contains('hidden')) UI.closeHelp();
      }
      if (e.key === 'm' || e.key === 'M') UI.toggleMenu();
      if (e.key === ' ' && !UI.el.menuScreen.classList.contains('hidden')) { e.preventDefault(); UI.closeMenu(); }
    });
  },

  toast(msg, dur = 2200) {
    const t = this.el.toast;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.remove('show'), dur);
  },

  toggleMenu() {
    if (this.el.menuScreen.classList.contains('hidden')) this.openMenu();
    else this.closeMenu();
  },

  openMenu() {
    this.el.menuScreen.classList.remove('hidden');
    if (typeof Game !== 'undefined' && Game.pause) Game.pause();
  },

  closeMenu() {
    this.el.menuScreen.classList.add('hidden');
    if (typeof Game !== 'undefined' && Game.resume) Game.resume();
  },

  showHelp() { this.el.helpScreen.classList.remove('hidden'); },
  closeHelp() { this.el.helpScreen.classList.add('hidden'); },

  showFactions() {
    this.el.factionScreen.classList.remove('hidden');
    if (typeof Factions !== 'undefined' && Factions.render) Factions.render();
  },
  closeFactions() { this.el.factionScreen.classList.add('hidden'); },

  showSlots() {
    if (typeof MainMenu !== 'undefined' && MainMenu.show) MainMenu.show();
  },

  toggleMap() {
    if (this.el.mapScreen.classList.contains('hidden')) this.openMap();
    else this.closeMap();
  },

  openMap() { this.el.mapScreen.classList.remove('hidden'); if (typeof Chart !== 'undefined' && Chart.init) Chart.init(); },
  closeMap() { this.el.mapScreen.classList.add('hidden'); },

  openMarket() { if (typeof Market !== 'undefined' && Market.open) Market.open(); },
  closeMarket() { if (typeof Market !== 'undefined' && Market.close) Market.close(); },
  leavePort() { if (typeof Market !== 'undefined' && Market.leave) Market.leave(); },

  showShip() { if (typeof ShipMenu !== 'undefined' && ShipMenu.show) ShipMenu.show(); },
  closeShip() { if (typeof ShipMenu !== 'undefined' && ShipMenu.close) ShipMenu.close(); },

  updateHUD() {
    if (!Player || !Player.ship) return;
    const s = Player.ship;
    this.el.gold.textContent = Math.round(s.gold).toLocaleString();
    this.el.cargo.textContent = `${s.cargoUsed} / ${s.cargoCap}`;
    this.el.date.textContent = DateUtil.format(Game.day);
    this.el.hull.textContent = Math.round(s.hull);
    this.el.crew.textContent = `${s.crew} / ${s.crewMax}`;
    this.el.hullFill.style.width = (s.hull / s.hullMax * 100) + '%';
    this.el.crewFill.style.width = (s.crew / s.crewMax * 100) + '%';
    // wind
    if (typeof Wind !== 'undefined') {
      const w = Wind.current;
      this.el.windState.textContent = w.name;
      this.el.windArrow.setAttribute('transform', `rotate(${w.dir} 20 20)`);
    }
    // sail button
    this.el.sailBtn.textContent = s.sail === 'full' ? 'Full sail' : 'Half sail';
    // trade button visibility
    if (typeof Port !== 'undefined' && Port.nearby) {
      this.el.tradeBtn.classList.toggle('hidden', !Port.nearby(s.x, s.y));
    }
  }
};