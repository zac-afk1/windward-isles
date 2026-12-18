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
  W.MUTE_KEY = 'windward.muted';

  W.NATIONS = {
    england: { name: 'English' },
    spain: { name: 'Spanish' },
    france: { name: 'French' },
    netherlands: { name: 'Dutch' }
  };

  /* Goods: base = fair price in gold at a neutral port */
  W.GOODS = [
    { id: 'sugar', name: 'Sugar', base: 20, icon: '<svg viewBox="0 0 24 24"><rect x="2" y="12" width="9" height="9" rx="1.5" fill="#efe6cf"/><rect x="9" y="5" width="9" height="9" rx="1.5" fill="#fffaf0"/><rect x="13" y="13" width="9" height="8" rx="1.5" fill="#d9cba8"/></svg>' },
    { id: 'rum', name: 'Rum', base: 46, icon: '<svg viewBox="0 0 24 24"><rect x="5" y="6" width="14" height="15" rx="6" fill="#a8642a"/><path d="M5 10.5h14M5 16.5h14" stroke="#4a2c12" stroke-width="1.6"/><rect x="9" y="2.5" width="6" height="3.5" rx="1" fill="#6b3d1a"/></svg>' },
    { id: 'tobacco', name: 'Tobacco', base: 58, icon: '<svg viewBox="0 0 24 24"><path d="M21 3C10 3 3 9 3 16c0 2.4 1.6 4.5 4 4.5C14 20.5 21 13 21 3z" fill="#6fae3c"/><path d="M4.5 20C9 14.5 13.5 9.5 18.5 5" stroke="#2f5a1a" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>' },
    { id: 'coffee', name: 'Coffee', base: 72, icon: '<svg viewBox="0 0 24 24"><path d="M4 9h12v6.5A4.5 4.5 0 0 1 11.5 20h-3A4.5 4.5 0 0 1 4 15.5z" fill="#c98a52"/><path d="M16 11h2.2a3 3 0 0 1 0 6H16" stroke="#c98a52" stroke-width="2" fill="none"/><path d="M8 2.5c-1 1.6 1 2.6 0 4.3M12 2.5c-1 1.6 1 2.6 0 4.3" stroke="#f1e3c8" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>' },
    { id: 'cocoa', name: 'Cocoa', base: 66, icon: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2.5" fill="#6b3d1f"/><path d="M4 12h16M12 5v14" stroke="#3a2010" stroke-width="1.6"/><rect x="6" y="7" width="4" height="3" rx="1" fill="#8a5430"/></svg>' },
    { id: 'timber', name: 'Timber', base: 26, icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="15" height="6.5" rx="3.2" fill="#b07a3f"/><rect x="6" y="12.5" width="15" height="6.5" rx="3.2" fill="#8f5e2c"/><circle cx="5.5" cy="9.2" r="2" fill="#e8c68e"/><circle cx="8" cy="15.8" r="2" fill="#d9b47c"/></svg>' },
    { id: 'cloth', name: 'Cloth', base: 52, icon: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="4.2" rx="1" fill="#4a8fc7"/><rect x="4" y="10.2" width="16" height="4.2" rx="1" fill="#e3cb7f"/><rect x="4" y="14.4" width="16" height="4.2" rx="1" fill="#b84a4a"/><path d="M8 6v4.2M14 10.2v4.2M10 14.4V19" stroke="rgba(0,0,0,.25)" stroke-width="1.2"/></svg>' },
    { id: 'spices', name: 'Spices', base: 96, icon: '<svg viewBox="0 0 24 24"><path d="M7 9.5C7 6 9.3 4 12 4s5 2 5 5.5l2 10H5z" fill="#d9a441"/><path d="M8 8.2h8" stroke="#8a5a1a" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="14" r="1.6" fill="#b8432a"/><circle cx="9.3" cy="16.6" r="1.3" fill="#b8432a"/><circle cx="14.7" cy="16.6" r="1.3" fill="#b8432a"/></svg>' },
    { id: 'weapons', name: 'Weapons', base: 125, icon: '<svg viewBox="0 0 24 24"><path d="M5 19L16.5 5.5M13.5 5.5h3v3M19 19L7.5 5.5M10.5 5.5h-3v3" stroke="#d5dce3" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 15.5l4.5 4.5M20 15.5L15.5 20" stroke="#e2b24a" stroke-width="2.2" stroke-linecap="round"/></svg>' },
    { id: 'food', name: 'Food', base: 16, icon: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13.5" rx="9" ry="5.8" fill="#d99b4e"/><path d="M6 11l2.2-2.2M10.2 9.6l2.2-2.2M14.4 9.8l2-2" stroke="#f4d29a" stroke-width="1.6" stroke-linecap="round"/><path d="M4.5 14.5c2 2.6 4.6 3.8 7.5 3.8s5.5-1.2 7.5-3.8" stroke="rgba(90,50,15,.35)" stroke-width="1.3" fill="none"/></svg>' }
  ];

  /* Ports: each produces some goods cheaply and wants others.
     x, y, r = island position and base radius in world units. dockAngle = where the pier points. */
  W.PORTS = [
    {
      id: 'port_royal', name: 'Port Royal', nation: 'england',
      x: 900, y: 2520, r: 168, seed: 101, dockAngle: -1.15,
      produces: ['rum', 'sugar', 'food'], demands: ['spices', 'coffee', 'cloth', 'cocoa'],
      blurb: 'English haven of privateers. Rum and sugar are cheap here.'
    },
    {
      id: 'havana', name: 'Havana', nation: 'spain',
      x: 830, y: 760, r: 185, seed: 202, dockAngle: 1.75,
      produces: ['sugar', 'tobacco'], demands: ['rum', 'coffee', 'cloth', 'food'],
      blurb: 'Spain\'s great harbour. Sugar and tobacco leave from its docks.'
    },
    {
      id: 'nassau', name: 'Nassau', nation: 'england',
      x: 1760, y: 1400, r: 96, seed: 303, dockAngle: 0.35,
      produces: ['timber', 'food', 'weapons'], demands: ['rum', 'cloth', 'sugar'],
      blurb: 'A small island port with busy smugglers and shipwrights.'
    },
    {
      id: 'santo_domingo', name: 'Santo Domingo', nation: 'spain',
      x: 2520, y: 2120, r: 176, seed: 404, dockAngle: 0.25,
      produces: ['cocoa', 'coffee', 'timber'], demands: ['food', 'spices', 'tobacco'],
      blurb: 'Oldest city of the New World. Cocoa and coffee grow inland.'
    },
    {
      id: 'port_au_prince', name: 'Port-au-Prince', nation: 'france',
      x: 1900, y: 2900, r: 152, seed: 505, dockAngle: -0.85,
      produces: ['rum', 'coffee'], demands: ['sugar', 'cloth', 'weapons', 'timber'],
      blurb: 'French port with fine coffee and a thirst for fine cloth.'
    },
    {
      id: 'willemstad', name: 'Willemstad', nation: 'netherlands',
      x: 3380, y: 2950, r: 112, seed: 606, dockAngle: -0.65,
      produces: ['cloth', 'spices'], demands: ['sugar', 'cocoa', 'tobacco', 'weapons'],
      blurb: 'Dutch trading post. Spices and cloth arrive from across the ocean.'
    },
    {
      id: 'cartagena', name: 'Cartagena', nation: 'spain',
      x: 4260, y: 1460, r: 182, seed: 707, dockAngle: 2.05,
      produces: ['cocoa', 'tobacco', 'weapons'], demands: ['sugar', 'timber', 'rum'],
      blurb: 'Walled treasure port. Its forges make weapons for the fleet.'
    },
    {
      id: 'bridgetown', name: 'Bridgetown', nation: 'england',
      x: 3560, y: 760, r: 124, seed: 808, dockAngle: 1.15,
      produces: ['sugar', 'cloth'], demands: ['rum', 'tobacco', 'spices', 'weapons'],
      blurb: 'A bright sugar island with busy cloth mills.'
    }
  ];

  /* Small uninhabited islands for scenery */
  W.ISLETS = [
    { x: 1400, y: 580, r: 62 }, { x: 3030, y: 1500, r: 70 },
    { x: 4660, y: 2500, r: 84 }, { x: 560, y: 1560, r: 66 },
    { x: 1420, y: 1960, r: 58 }, { x: 2440, y: 560, r: 52 },
    { x: 2680, y: 2960, r: 44 }, { x: 4640, y: 3260, r: 70 },
    { x: 300, y: 3260, r: 64 }, { x: 2980, y: 1020, r: 60 },
    { x: 3980, y: 3000, r: 46 }, { x: 1180, y: 1180, r: 48 }
  ];

  W.Goods = { list: W.GOODS, byId: {} };
  W.GOODS.forEach(function (g) { W.Goods.byId[g.id] = g; });

  W.Ports = { list: W.PORTS, byId: {} };
  W.PORTS.forEach(function (p) { W.Ports.byId[p.id] = p; });
})();
