/* Windward · static game data: goods, ports, nations */
(function () {
  'use strict';
  const W = (window.W = window.W || {});

  W.VERSION = '1.0.0';
  W.WORLD = { w: 5200, h: 3600 };
  W.START_GOLD = 1000;
  W.CARGO_CAP = 80;
  W.START_CREW = 20;
  W.MAX_CREW = 40;
  W.CREW_COST = 14;
  W.REPAIR_COST = 2;
  W.DAY_SECONDS = 9;
  W.TRADE_RADIUS = 78;
  W.SAVE_KEY = 'windward.save.v1';
  W.SAVE_SLOTS = 3;
  W.MUTE_KEY = 'windward.muted';

  W.NATIONS = {
    england: { name: 'English' },
    spain: { name: 'Spanish' },
    france: { name: 'French' },
    netherlands: { name: 'Dutch' },
    denmark: { name: 'Danish' },
    pirates: { name: 'Pirate' }
  };

  /* Goods groups shown in the port trade window (like Port Royale 2) */
  W.GOOD_CATS = [
    { id: 'all', name: 'All' },
    { id: 'essential', name: 'Essential' },
    { id: 'raw', name: 'Raw' },
    { id: 'finished', name: 'Finished' },
    { id: 'colonial', name: 'Colonial' },
    { id: 'import', name: 'Import' }
  ];

  /* Goods: base = fair price in gold at a neutral port.
     cat = goods group: essential, raw, finished, colonial or import. */
  W.GOODS = [
    { id: 'food', name: 'Food', base: 16, cat: 'essential', icon: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13.5" rx="9" ry="5.8" fill="#d99b4e"/><path d="M6 11l2.2-2.2M10.2 9.6l2.2-2.2M14.4 9.8l2-2" stroke="#f4d29a" stroke-width="1.6" stroke-linecap="round"/><path d="M4.5 14.5c2 2.6 4.6 3.8 7.5 3.8s5.5-1.2 7.5-3.8" stroke="rgba(90,50,15,.35)" stroke-width="1.3" fill="none"/></svg>' },
    { id: 'timber', name: 'Timber', base: 26, cat: 'essential', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="15" height="6.5" rx="3.2" fill="#b07a3f"/><rect x="6" y="12.5" width="15" height="6.5" rx="3.2" fill="#8f5e2c"/><circle cx="5.5" cy="9.2" r="2" fill="#e8c68e"/><circle cx="8" cy="15.8" r="2" fill="#d9b47c"/></svg>' },
    { id: 'sugar', name: 'Sugar', base: 20, cat: 'raw', icon: '<svg viewBox="0 0 24 24"><rect x="2" y="12" width="9" height="9" rx="1.5" fill="#efe6cf"/><rect x="9" y="5" width="9" height="9" rx="1.5" fill="#fffaf0"/><rect x="13" y="13" width="9" height="8" rx="1.5" fill="#d9cba8"/></svg>' },
    { id: 'mahogany', name: 'Mahogany', base: 92, cat: 'raw', icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="6" rx="2" fill="#7a3b1f"/><rect x="3" y="12.5" width="18" height="5.5" rx="2" fill="#5c2a14"/><circle cx="7" cy="9" r="1.8" fill="#d9a06a"/><circle cx="8" cy="15.3" r="1.5" fill="#c98a52"/><path d="M12 8.5h6M12 15.3h6" stroke="#3a1a0c" stroke-width="1.2" stroke-linecap="round"/></svg>' },
    { id: 'rum', name: 'Rum', base: 46, cat: 'finished', icon: '<svg viewBox="0 0 24 24"><rect x="5" y="6" width="14" height="15" rx="6" fill="#a8642a"/><path d="M5 10.5h14M5 16.5h14" stroke="#4a2c12" stroke-width="1.6"/><rect x="9" y="2.5" width="6" height="3.5" rx="1" fill="#6b3d1a"/></svg>' },
    { id: 'molasses', name: 'Molasses', base: 26, cat: 'finished', icon: '<svg viewBox="0 0 24 24"><path d="M8 4h8v3l2 3v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9l2-3z" fill="#4a2a12"/><path d="M6 12h12" stroke="#c98a3a" stroke-width="1.6"/><rect x="9" y="2.5" width="6" height="2.5" rx="1" fill="#8a5430"/><path d="M10 15.5c.6 1 2.4 1 3 0" stroke="#e0a45a" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>' },
    { id: 'cloth', name: 'Cloth', base: 52, cat: 'finished', icon: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="4.2" rx="1" fill="#4a8fc7"/><rect x="4" y="10.2" width="16" height="4.2" rx="1" fill="#e3cb7f"/><rect x="4" y="14.4" width="16" height="4.2" rx="1" fill="#b84a4a"/><path d="M8 6v4.2M14 10.2v4.2M10 14.4V19" stroke="rgba(0,0,0,.25)" stroke-width="1.2"/></svg>' },
    { id: 'weapons', name: 'Weapons', base: 125, cat: 'finished', icon: '<svg viewBox="0 0 24 24"><path d="M5 19L16.5 5.5M13.5 5.5h3v3M19 19L7.5 5.5M10.5 5.5h-3v3" stroke="#d5dce3" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 15.5l4.5 4.5M20 15.5L15.5 20" stroke="#e2b24a" stroke-width="2.2" stroke-linecap="round"/></svg>' },
    { id: 'tobacco', name: 'Tobacco', base: 58, cat: 'colonial', icon: '<svg viewBox="0 0 24 24"><path d="M21 3C10 3 3 9 3 16c0 2.4 1.6 4.5 4 4.5C14 20.5 21 13 21 3z" fill="#6fae3c"/><path d="M4.5 20C9 14.5 13.5 9.5 18.5 5" stroke="#2f5a1a" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>' },
    { id: 'coffee', name: 'Coffee', base: 72, cat: 'colonial', icon: '<svg viewBox="0 0 24 24"><path d="M4 9h12v6.5A4.5 4.5 0 0 1 11.5 20h-3A4.5 4.5 0 0 1 4 15.5z" fill="#c98a52"/><path d="M16 11h2.2a3 3 0 0 1 0 6H16" stroke="#c98a52" stroke-width="2" fill="none"/><path d="M8 2.5c-1 1.6 1 2.6 0 4.3M12 2.5c-1 1.6 1 2.6 0 4.3" stroke="#f1e3c8" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>' },
    { id: 'cocoa', name: 'Cocoa', base: 66, cat: 'colonial', icon: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2.5" fill="#6b3d1f"/><path d="M4 12h16M12 5v14" stroke="#3a2010" stroke-width="1.6"/><rect x="6" y="7" width="4" height="3" rx="1" fill="#8a5430"/></svg>' },
    { id: 'spices', name: 'Spices', base: 96, cat: 'colonial', icon: '<svg viewBox="0 0 24 24"><path d="M7 9.5C7 6 9.3 4 12 4s5 2 5 5.5l2 10H5z" fill="#d9a441"/><path d="M8 8.2h8" stroke="#8a5a1a" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="14" r="1.6" fill="#b8432a"/><circle cx="9.3" cy="16.6" r="1.3" fill="#b8432a"/><circle cx="14.7" cy="16.6" r="1.3" fill="#b8432a"/></svg>' },
    { id: 'indigo', name: 'Indigo', base: 64, cat: 'colonial', icon: '<svg viewBox="0 0 24 24"><path d="M4 16l5-9h6l5 9-8 4z" fill="#2f4fa8"/><path d="M9 7l3 6 3-6M12 13v7" stroke="#1b2f6e" stroke-width="1.5" fill="none" stroke-linejoin="round"/><circle cx="7.5" cy="17.5" r="1.4" fill="#5a7fd8"/><circle cx="16.5" cy="16.5" r="1.2" fill="#5a7fd8"/></svg>' },
    { id: 'wine', name: 'Wine', base: 82, cat: 'import', icon: '<svg viewBox="0 0 24 24"><path d="M10 2.5h4v4l2 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-10l2-3z" fill="#5a7a2e"/><rect x="9.5" y="11" width="5" height="5.5" rx="1" fill="#f1e3c0"/><rect x="9.5" y="1.5" width="5" height="2.6" rx="1" fill="#8a3a2a"/></svg>' },
    { id: 'silver', name: 'Silver', base: 155, cat: 'import', icon: '<svg viewBox="0 0 24 24"><path d="M3 16l4-7h10l4 7-4 4H7z" fill="#cfd6de"/><path d="M7 9l2.5 4.5h9.5M9.5 13.5L7 20" stroke="#8d98a6" stroke-width="1.4" fill="none" stroke-linejoin="round"/><path d="M12 11.5l2 2-2 2-2-2z" fill="#f4f7fa"/></svg>' }
  ];

  /* Ports: each produces some goods, some cheaply and wants others.
     island = the real island it stands on (see js/geo.js). The city point on that island comes from
     W.GEO.cities. World.build sets x, y, r, dockAngle, shore, dock and the town position.
     size sets how big the town looks: small, mid or major. */
  W.PORTS = [
    {
      id: 'port_royal', name: 'Port Royal', nation: 'england', island: 'jamaica', size: 'mid', seed: 101,
      produces: ['rum', 'sugar', 'food', 'molasses'],
      demands: ['spices', 'coffee', 'cloth', 'cocoa', 'wine', 'mahogany', 'silver'],
      blurb: 'English haven of privateers. Rum, sugar and molasses are cheap here.'
    },
    {
      id: 'havana', name: 'Havana', nation: 'spain', island: 'cuba', size: 'major', seed: 202,
      produces: ['sugar', 'tobacco', 'mahogany'],
      demands: ['rum', 'coffee', 'cloth', 'food', 'wine', 'indigo'],
      blurb: 'Spain\'s great harbour. Sugar, tobacco and fine mahogany leave from its docks.'
    },
    {
      id: 'nassau', name: 'Nassau', nation: 'england', island: 'new_providence', size: 'small', seed: 303,
      produces: ['timber', 'food', 'weapons'],
      demands: ['rum', 'cloth', 'sugar', 'wine', 'mahogany'],
      blurb: 'A small island port with busy smugglers and shipwrights.'
    },
    {
      id: 'santo_domingo', name: 'Santo Domingo', nation: 'spain', island: 'hispaniola', size: 'major', seed: 404,
      produces: ['cocoa', 'coffee', 'timber', 'mahogany'],
      demands: ['food', 'spices', 'tobacco', 'wine', 'indigo', 'molasses'],
      blurb: 'Oldest city of the New World. Cocoa, coffee and mahogany grow inland.'
    },
    {
      id: 'port_au_prince', name: 'Port-au-Prince', nation: 'france', island: 'hispaniola', size: 'mid', seed: 505,
      produces: ['rum', 'coffee', 'indigo'],
      demands: ['sugar', 'cloth', 'weapons', 'timber', 'wine', 'mahogany'],
      blurb: 'French port with fine coffee and deep blue indigo dye.'
    },
    {
      id: 'willemstad', name: 'Willemstad', nation: 'netherlands', island: 'curacao', size: 'mid', seed: 606,
      produces: ['cloth', 'spices', 'wine'],
      demands: ['sugar', 'cocoa', 'tobacco', 'weapons', 'indigo', 'silver'],
      blurb: 'Dutch trading post. Spices, cloth and wine arrive from across the ocean.'
    },
    {
      id: 'cartagena', name: 'Cartagena', nation: 'spain', island: 'tierra_firme', size: 'major', seed: 707,
      produces: ['cocoa', 'tobacco', 'weapons', 'silver'],
      demands: ['sugar', 'timber', 'rum', 'wine', 'molasses'],
      blurb: 'Walled treasure port. Its forges make weapons, and silver from the mines is loaded here.'
    },
    {
      id: 'bridgetown', name: 'Bridgetown', nation: 'england', island: 'barbados', size: 'mid', seed: 808,
      produces: ['sugar', 'cloth', 'molasses'],
      demands: ['rum', 'tobacco', 'spices', 'weapons', 'wine', 'mahogany', 'silver'],
      blurb: 'A bright sugar island with busy cloth mills and molasses works.'
    },
    {
      id: 'st_thomas', name: 'St Thomas', nation: 'denmark', island: 'st_thomas', size: 'small', seed: 909,
      produces: ['sugar', 'rum', 'molasses'],
      demands: ['cloth', 'weapons', 'food', 'wine', 'mahogany', 'spices', 'coffee', 'cocoa'],
      blurb: 'Danish free port of the West Indies. Sugar and rum leave its harbour.'
    },
    {
      id: 'cap_francais', name: 'Cap-Francais', nation: 'france', island: 'hispaniola', size: 'mid', seed: 1010,
      produces: ['sugar', 'coffee', 'indigo'],
      demands: ['cloth', 'weapons', 'timber', 'wine', 'mahogany', 'food', 'spices'],
      blurb: 'French haven on the north coast of Hispaniola. Coffee and indigo are its pride.'
    },
    {
      id: 'tortuga', name: 'Tortuga', nation: 'pirates', island: 'tortuga', size: 'small', seed: 1111,
      produces: ['rum', 'weapons', 'timber'],
      demands: ['food', 'sugar', 'mahogany', 'molasses', 'cloth', 'tobacco', 'coffee', 'cocoa', 'spices', 'indigo', 'wine', 'silver'],
      blurb: "Smuggler's haven on a small island off Hispaniola. Rum, weapons and timber are cheap here."
    }
  ];

  W.Goods = { list: W.GOODS, byId: {} };
  W.GOODS.forEach(function (g) { W.Goods.byId[g.id] = g; });

  W.Ports = { list: W.PORTS, byId: {} };
  W.PORTS.forEach(function (p) { W.Ports.byId[p.id] = p; });
})();
