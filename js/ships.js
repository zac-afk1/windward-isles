/* Windward В· unlockable ships: types, unlocks, ownership, buy/switch/sell */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = {};

  const TYPES = [
    { id: 'sloop', name: 'Sloop', price: 0,
      baseCap: 80, baseMaxHull: 100, baseMaxCrew: 40, baseSpeed: 155, turnRate: 2.5, baseGuns: 0, minCrew: 4,
      desc: 'Your starting ship. Small, quick and easy to sail.',
      unlock: {} },
    { id: 'schooner', name: 'Schooner', price: 2500,
      baseCap: 100, baseMaxHull: 110, baseMaxCrew: 36, baseSpeed: 175, turnRate: 2.8, baseGuns: 1, minCrew: 6,
      desc: 'Light and fast, with a small gun and a tidy hold.',
      unlock: { ports: 2 } },
    { id: 'brig', name: 'Brig', price: 4500,
      baseCap: 130, baseMaxHull: 130, baseMaxCrew: 45, baseSpeed: 160, turnRate: 2.2, baseGuns: 2, minCrew: 10,
      desc: 'A balanced trader with more guns and a bigger hold.',
      unlock: { contracts: 2 } },
    { id: 'frigate', name: 'Frigate', price: 8000,
      baseCap: 160, baseMaxHull: 150, baseMaxCrew: 55, baseSpeed: 145, turnRate: 1.9, baseGuns: 3, minCrew: 14,
      desc: 'Heavy hull and a strong broadside; slower to turn.',
      unlock: { contracts: 4, rep: 6 } },
    { id: 'galleon', name: 'Flag Galleon', price: 15000,
      baseCap: 220, baseMaxHull: 200, baseMaxCrew: 70, baseSpeed: 120, turnRate: 1.5, baseGuns: 4, minCrew: 18,
      desc: 'Huge hold and many guns, but slow and heavy.',
      unlock: { contracts: 8, rep: 12 } }
  ];

  S.TYPES = TYPES;
  S.LIST = TYPES;
  S.byId = {};
  TYPES.forEach(function (t) { S.byId[t.id] = t; });

  S.typeOf = function (id) { return S.byId[id] || S.byId.sloop; };

  S.applyType = function (ship, typeId) {
    const t = S.typeOf(typeId);
    ship.type = t.id; ship.typeId = t.id;
    ship.baseCap = t.baseCap; ship.baseMaxHull = t.baseMaxHull; ship.baseMaxCrew = t.baseMaxCrew;
    ship.baseSpeed = t.baseSpeed; ship.maxSpeed = t.baseSpeed; ship.turnRate = t.turnRate; ship.baseGuns = t.baseGuns;
    if (!isFinite(ship.maxCrew)) ship.maxCrew = t.baseMaxCrew;
    if (!isFinite(ship.maxHull)) ship.maxHull = t.baseMaxHull;
    if (!isFinite(ship.cap)) ship.cap = t.baseCap;
  };

  S.createShip = function (typeId, x, y, heading) {
    const t = S.typeOf(typeId);
    const ship = W.Ship.create(x, y, heading, t.id);
    ship.gold = 0;
    ship.crew = Math.min(t.baseMaxCrew, Math.max(t.minCrew, 8));
    ship.maxCrew = t.baseMaxCrew;
    ship.hull = t.baseMaxHull; ship.maxHull = t.baseMaxHull;
    ship.cap = t.baseCap;
    ship.cargo = {}; ship.cost = {};
    ship.up = { hold: 0, guns: 0, hull: 0, sails: 0 };
    S.applyType(ship, t.id);
    return ship;
  };

  /* ---------- progress helpers ---------- */
  function portsVisited(st) {
    if (st.visitedPorts && st.visitedPorts.length) return st.visitedPorts.length;
    return Object.keys(st.known || {}).length || 0;
  }
  function contractsDone(st) { return st.contracts ? (st.contracts.done || 0) : 0; }
  function bountiesDone(st) { return (W.Bounties && W.Bounties.data) ? (W.Bounties.data().done || 0) : 0; }
  function bountyRep(st) { return (W.Bounties && W.Bounties.data) ? (W.Bounties.data().rep || 0) : 0; }

  S.progress = function (st) {
    return { ports: portsVisited(st), contracts: contractsDone(st), bounties: bountiesDone(st), rep: bountyRep(st) };
  };

  S.unlockHint = function (t, st) {
    const u = t.unlock || {};
    const parts = [];
    if (u.ports != null) parts.push('visit ' + u.ports + ' port' + (u.ports === 1 ? '' : 's'));
    if (u.contracts != null) parts.push('complete ' + u.contracts + ' contract' + (u.contracts === 1 ? '' : 's'));
    if (u.rep != null) parts.push('earn ' + u.rep + ' bounty reputation');
    if (u.bounties != null) parts.push('finish ' + u.bounties + ' bounty job' + (u.bounties === 1 ? '' : 's'));
    if (!parts.length) return 'Free from the start.';
    return 'Unlock: ' + parts.join(' or ') + '.';
  };

  S.isUnlocked = function (typeId, st) {
    const t = S.typeOf(typeId);
    const u = t.unlock || {};
    const conds = [];
    if (u.ports != null) conds.push(portsVisited(st) >= u.ports);
    if (u.contracts != null) conds.push(contractsDone(st) >= u.contracts);
    if (u.rep != null) conds.push(bountyRep(st) >= u.rep);
    if (u.bounties != null) conds.push(bountiesDone(st) >= u.bounties);
    if (!conds.length) return true;
    return conds.some(function (c) { return !!c; });
  };

  /* ---------- ownership state helpers ---------- */
  S.ensureState = function (st) {
    if (!st) return;
    if (!Array.isArray(st.ships) || !st.ships.length) {
      if (!st.ship) st.ship = W.Ship.create(0, 0, 0, 'sloop');
      S.applyType(st.ship, st.ship.type || 'sloop');
      st.ships = [st.ship];
      st.activeShip = 0;
    }
    if (!isFinite(st.activeShip)) st.activeShip = 0;
    st.activeShip = W.clamp(Math.floor(st.activeShip), 0, st.ships.length - 1);
    st.ship = st.ships[st.activeShmeЉw¬гMьr«±Л­N­ў‰Z–·љw*Ъќ:+y§m…й«y§mў‰hєЪn¶'dж2ІХТGвzWlµЪ.¶‡Я±лzзѕ\ЩО€	ФЭЪ]ЪИ[›Э\€Ъ\™Y›Ь™H[ЭHЩ[\ИЫ™K‰ИNВ€Y€
ЭњЪ\Л›[™ЭHJH™]\›€ИЪО€[ЩK\ЩО€	Ц[ЭH]\ЭЩY\]X\ЭЫ™HЪ\‰ИNВ€ЫЫњЭHЛќ\SЩЉ\RY
NВ€ЫЫњЭ™Yќ[™HX]њ›Э[™
њљXЩH
€ЌJNВ€ЭњЪ\ЛњЬXЩJYJNВ€Y€
YЭXЭ]™TЪ\
HЭXЭ]™TЪ\OHNВ€ЭњЪ\HЭњЪ\ЦЬЭXЭ]™TЪ\NВ€ЭњЪ\™ЫЫ
ПH™Yќ[™В€ЛњЮ[КЭ
NВ€™]\›€ИЪО€ќYK\ЩО€	ФЫЫH	И
И›[YH
И	И›Ь€	И
ИЛ™›]
™Yќ[™
H
И	ИЫЫ‰ИNВ€NВ‚€К€KKKKKKKKKHШ]™HИШYKKKKKKKKKH
‹В€ЛњШ]™TЪ\Hќ[Э[Ы€
Ъ\
HВ€™]\›€В€\N€Ъ\ќ\H	ЬЫЫЬ	Л€€Ъ\ћN€Ъ\ћKXY[™О€Ъ\љXY[™ЛШZ[€Ъ\њШZ[€ЫЫ€Ъ\™ЫЫШ\™ЫО€Ъ\Ш\™ЫЛЫЬЭ€Ъ\ЫЬЭЯKШ\€Ъ\Ш\€[€Ъ\љ[X^[€Ъ\›X^[Ь™]О€Ъ\Ь™]ЛX^Ь™]О€Ъ\›X^Ь™]Л€\€Ъ\ќ\ИИЫ€Ъ\ќ\љЫЭ[њО€Ъ\ќ\™Э[њИ[€Ъ\ќ\љ[ШZ[О€Ъ\ќ\њШZ[ИH€ќ[€\ЩPШ\€Ъ\\ЩPШ\\ЩSX^[€Ъ\\ЩSX^[\ЩSX^Ь™]О€Ъ\\ЩSX^Ь™]Л€\ЩTЬYY€Ъ\\ЩTЬYYX^ЬYY€Ъ\›X^ЬYY\›”]N€Ъ\ќ\›”]K\ЩQЭ[њО€Ъ\\ЩQЭ[њВ€NВ€NВ‚€Л™њ›ЫTШ]™HHќ[Э[Ы€
КHВ€ЫЫњЭ\HH
И	‰€ЛћRYЬЛќ\WJHИЛќ\H€	ЬЫЫЬ	ОВ€ЫЫњЭЪ\HЛ”Ъ\Ь™X]J\Сљ[љ]JЛћ
HИ
ЬЛћ€\Сљ[љ]JЛћJHИ
ЬЛћH€\Сљ[љ]JЛљXY[™КHИ
ЬЛљXY[™И€\JNВ€Y€
\Сљ[љ]JЛњШZ[
JHЪ\њШZ[HЛњШZ[ЏHЋNHИH€ЌNВ€Ъ\™ЫЫHX]›X^
X]™›ЫЬЉ
ЬЛ™ЫЫ
JNВ€Л•\ЬY\Л›ШYЪ\
Ъ\ИЯJNВ€Ъ\љ[HЛЫ[\
X]њ›Э[™

ЬЛљ[Ъ\›X^[
KKЪ\›X^[
NВ€Ъ\Ь™]ИHЛЫ[\
X]њ›Э[™

ЬЛЬ™]ИЪ\›X^Ь™]КKKЪ\›X^Ь™]КNВ€Ъ\Ш\™ЫИHЯNВ€]\ЩYHВ€Y€
И	‰€ЛШ\™ЫКHВ€›Ь€
ЫЫњЭЪY[€ЛШ\™ЫКHВ€ЫЫњЭ€HX]™›ЫЬЉ
ЬЛШ\™ЫЦЩЪYH
NВ€Y€
Л‘ЫЫЩЛћRYЩЪYH	‰€€€	‰€\ЩYЪ\Ш\
HВ€ЫЫњЭZЩHHX]›Z[Љ‹Ъ\Ш\H\ЩY
NВ€Ъ\Ш\™ЫЦЩЪYHHZЩNИ\ЩY
ПHZЩNВ€B€B€B€Ъ\ЫЬЭHЯNВ€Y€
И	‰€ЛЫЬЭ	‰€\[Щ€ЛЫЬЭOOH	ЫШљ™XЭ	КHВ€›Ь€
ЫЫњЭЪY[€ЛЫЬЭ
HВ€ЫЫњЭ]™ИH
ЬЛЫЬЭЩЪYNВ€Y€
Ъ\Ш\™ЫЦЩЪYH€	‰€\Сљ[љ]J]™КH	‰€]™И€
HЪ\ЫЬЭЩЪYHHX]њ›Э[™
]™И
€L
HИLВ€B€B€Ъ\њЬYYHИЪ\ќ\™Щ]Hќ[ИЪ\њ›Э]HHЧNИЪ\њШЬ\ЩHВ€Л\U\JЪ\\JNВ€™]\›€Ъ\В€NВ‚€Л”Ъ\ИHОВџJJ
NВ