(function () {
'use strict';
const W = (window.W = window.W || {});
const KEY = 'windward.bountycontracts.v1';
const MAX_ACTIVE = 2;
const OFFERS = 3;
const OFFER_DAYS = 4;
const FAIL_COOLDOWN_DAYS = 2;
const TIERS = {
1: { name: 'Freebooter', repReq: 0, days: 10, reward: [220, 320], capture: 75, rep: 4, power: [14, 16], hull: [95, 110], escorts: 0 },
2: { name: 'Corsair', repReq: 6, days: 11, reward: [420, 580], capture: 130, rep: 6, power: [17, 19], hull: [125, 145], escorts: 1 },
3: { name: 'Renegade', repReq: 16, days: 12, reward: [700, 920], capture: 200, rep: 9, power: [20, 22], hull: [165, 190], escorts: 2 },
4: { name: 'Dreadnought', repReq: 32, days: 13, reward: [1080, 1400], capture: 280, rep: 13, power: [23, 24], hull: [215, 245], escorts: 3 }
};
const TIER_ROMAN = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
const CAPTAIN_NAMES = [
'Red Meg Marlowe', 'One-Eye Silas Crane', 'Black Bart Vane', 'Iron Nell Harrow', 'Jonah Pike',
'Madame Serpent', 'Old Gunner Tuck', 'Scarlet Jack Rourke', 'Salty Eli Mercer', 'The Widow Black',
'Diego Vela', 'Bloody Bess Kaine', 'Deaf Tom Calloway', 'Golden Fang', 'Hobbs the Quartermaster',
'Lady Dagger', 'Barnaby Flint', 'Rook OMalley', 'Sable Quinn', 'Half-Handed Walt',
'Marrow Jack', 'Captain Vex', 'Mistress Gale', 'Cutthroat Cora', 'Lame Pedro', 'Gentleman Stede Hall'
];
const SHIP_NAMES = [
'The Crimson Wake', 'The Weeping Gull', 'The Iron Maiden', 'The Black Tempest', 'The Gilded Coffin',
'The Sea Serpent', 'The Red Lantern', 'The Hangman Jig', 'The Broken Crown', 'The Storm Widow',
'The Drowned King', 'The Salt Reaper', 'The Sable Tide', 'The Copper Viper', 'The Hollow Moon',
'The Ragged Crown', 'The Doom Bell', 'The Grim Lantern', 'The Scarlet Fin', 'The Widow Wake',
'The Pale Marlin', 'The Cinder Shark', 'The Night Heron', 'The Brass Kraken'
];
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const DIR_LONG = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
let D = freshData();
let lastStateRef = null, pendingNew = false, newClickState = null, newClickTimer = 0;
let inited = false, tab = 'jobs', lastWantedSig = '';
let panel = null, jobsBody = null, bcBody = null, tabBar = null, tabJobs = null, tabWanted = null, panelTitle = null, panelTop = null;
let hooksReady = false;
function freshData() {
return { v: 1, rep: 0, done: 0, failed: 0, nextId: 1, offerDay: 0, cooldownUntilDay: 0, active: [], offers: [] };
}
function toast(msg, kind, ms) {
try { if (W.UI && typeof W.UI.toast === 'function') W.UI.toast(msg, kind, ms); } catch (e) {}
}
function sound(name) {
try { if (W.Audio && typeof W.Audio.play === 'function') W.Audio.play(name); } catch (e) {}
}
function fmt(n) { return (typeof W.fmt === 'function') ? W.fmt(n) : String(Math.round(n)); }
function esc(s) {
return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function ri(a, b) { return Math.floor(rnd(a, b + 1)); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function currentState() {
const G = W.game;
return (G && G.state && G.state.ship) ? G.state : null;
}
function activeState() {
const G = W.game;
if (!G || !G.state || !G.state.ship || G.mode === 'title' || G.mode === 'create') return null;
return G.state;
}
function playingMode() {
const G = W.game;
return !!G && (G.mode === 'sailing' || G.mode === 'market') && !!G.state && !!G.state.ship;
}
function jobsRep() {
try { return (W.Bounties && W.Bounties.data) ? (W.Bounties.data().rep || 0) : 0; } catch (e) { return 0; }
}
function repTotal() { return Math.max(0, jobsRep() + (D.rep || 0)); }
function dayNow(st) { return st && isFinite(st.day) ? st.day : 0; }
function tierOf(t) { return TIERS[t] || TIERS[1]; }
function portById(id) {
if (W.Ports && W.Ports.byId && W.Ports.byId[id]) return W.Ports.byId[id];
const list = W.PORTS || [];
for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
return null;
}
function dirOf(dx, dy) {
const b = Math.atan2(dx, -dy);
let idx = Math.round(b / (Math.PI / 4));
idx = ((idx % 8) + 8) % 8;
return DIRS[idx];
}
function leagues(d) { return Math.max(1, Math.round(d / 25)); }
function emblemSvg(kind) {
if (kind === 'warship') {
return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">'
+ '<circle cx="32" cy="32" r="29" fill="rgba(74,46,20,.10)" stroke="currentColor" stroke-width="2.6"/>'
+ '<g fill="currentColor">'
+ '<path d="M11 40h42l-7 10H19z"/>'
+ '<rect x="30" y="12" width="2.6" height="28"/>'
+ '<path d="M32.6 13c8 3.5 10 8 10 12h-10z"/>'
+ '<path d="M28 19c-7 2.5-9 6-9 9h9z"/>'
+ '<path d="M13 52c3-2.4 7-2.4 10 0 2.6-2 5.4-2 8 0 3-2.4 7-2.4 10 0 2.6-2 5.4-2 8 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'
+ '</g></svg>';
}
return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">'
+ '<circle cx="32" cy="32" r="29" fill="rgba(74,46,20,.10)" stroke="currentColor" stroke-width="2.6"/>'
+ '<g fill="currentColor">'
+ '<path d="M32 11c-11 0-18 8-18 17 0 5 2 9 6 12v5c0 3 2 6 5 6h14c3 0 5-3 5-6v-5c4-3 6-7 6-12 0-9-7-17-18-17z"/>'
+ '<path d="M13 26c4-9 11-14 19-14s15 5 19 14c1.6 1.4 3.2.6 3.4-1.2C52 15 43 8 32 8S12 15 10.6 24.8c.2 1.8 1.8 2.6 3.4 1.2z" opacity=".85"/>'
+ '<path d="M48 22l7-3-2 6z"/>'
+ '</g>'
+ '<circle cx="25" cy="30" r="3.6" fill="#eedcb4"/><circle cx="39" cy="30" r="3.6" fill="#eedcb4"/>'
+ '<path d="M32 34l-2.6 6h5.2z" fill="#eedcb4"/>'
+ '<path d="M25 46v5M29 46v5M33 46v5M37 46v5M41 46v5" stroke="#eedcb4" stroke-width="1.8" stroke-linecap="round"/>'
+ '</svg>';
}
function uniqueName(list) {
const used = {};
const add = function (arr) {
(arr || []).forEach(function (c) { if (c && c.shipName) used[c.shipName] = true; });
};
add(D.offers); add(D.active);
let ship = pick(SHIP_NAMES), cap = pick(CAPTAIN_NAMES);
for (let i = 0; i < 30 && used[ship]; i++) ship = pick(SHIP_NAMES);
let tries = 0;
while (tries < 20) {
let clash = false;
for (let i = 0; i < D.offers.length; i++) if (D.offers[i].captain === cap) clash = true;
for (let i = 0; i < D.active.length; i++) if (D.active[i].captain === cap) clash = true;
if (!clash) break;
cap = pick(CAPTAIN_NAMES); tries++;
}
return { ship: ship, captain: cap };
}
function unlockedTiers() {
const rep = repTotal();
const out = [];
for (let t = 1; t <= 4; t++) if (rep >= TIERS[t].repReq) out.push(t);
return out;
}
function rollTier() {
const pool = unlockedTiers();
const weights = { 1: 46, 2: 30, 3: 17, 4: 7 };
let total = 0;
const list = [];
pool.forEach(function (t) { const w = weights[t] || 10; total += w; list.push({ t: t, w: w }); });
if (!list.length) return 1;
let r = Math.random() * total;
for (let i = 0; i < list.length; i++) { r -= list[i].w; if (r <= 0) return list[i].t; }
return list[list.length - 1].t;
}
function genOffer(day) {
const ports = (W.PORTS || []).filter(function (p) { return p && p.dock && p.id && isFinite(p.dock.x); });
if (!ports.length) return null;
const tierN = rollTier();
const t = tierOf(tierN);
const kind = (tierN === 4 || (tierN === 3 && Math.random() < 0.5)) ? 'warship' : 'captain';
const port = pick(ports);
const nm = uniqueName();
const ang = Math.random() * Math.PI * 2;
const dist = rnd(660, 940);
let hull = Math.round(rnd(t.hull[0], t.hull[1]));
if (kind === 'warship') hull = Math.round(hull * 1.12);
const reward = Math.round(rnd(t.reward[0], t.reward[1]) / 5) * 5;
const capBonus = t.capture;
const offer = {
id: D.nextId++,
tier: tierN, kind: kind,
shipName: nm.ship, captain: nm.captain,
regionPort: port.id, regionName: port.name,
anchorAngle: ang, anchorDist: dist,
power: ri(t.power[0], t.power[1]), hull: hull, escorts: t.escorts,
days: t.days, reward: reward, captureBonus: capBonus, rep: t.rep,
madeDay: Math.max(0, Math.floor(day || 0)),
isOffer: true
};
offer.hintDir = dirOf(Math.cos(ang), Math.sin(ang));
offer.hintLeagues = leagues(dist);
return offer;
}
function ensureOffers(st) {
if (!Array.isArray(D.offers)) D.offers = [];
if (!D.offerDay) D.offerDay = Math.floor(dayNow(st));
let added = false;
let guard = 0;
while (D.offers.length < OFFERS && guard++ < 8) {
const o = genOffer(dayNow(st));
if (!o) break;
o.isOffer = true;
D.offers.push(o);
added = true;
}
return added;
}
function isInBattle(st, q) {
const G = W.game;
if (!G || !G.battle || !Array.isArray(G.battle.enemies)) return false;
return G.battle.enemies.indexOf(q) >= 0;
}
function openSeaPoint(x, y, margin) {
if (!(x > 170 && y > 170 && x < W.WORLD.w - 170 && y < W.WORLD.h - 170)) return false;
if (W.World && typeof W.World.islandAt === 'function' && W.World.islandAt(x, y, margin || 80)) return false;
return true;
}
function nearPort(x, y, minD) {
const ports = W.PORTS || [];
for (let i = 0; i < ports.length; i++) {
const dk = ports[i] && ports[i].dock;
if (!dk) continue;
if (W.dist(x, y, dk.x, dk.y) < minD) return true;
}
return false;
}
function spawnPointFor(st, c) {
const port = portById(c.regionPort);
if (port && port.dock) {
const dk = port.dock;
const baseA = isFinite(c.anchorAngle) ? c.anchorAngle : Math.random() * Math.PI * 2;
const baseD = isFinite(c.anchorDist) ? c.anchorDist : 760;
for (let i = 0; i < 40; i++) {
const a = baseA + (i === 0 ? 0 : (Math.random() - 0.5) * (0.35 + i * 0.06));
const d = baseD + (i === 0 ? 0 : (Math.random() - 0.5) * 160);
const x = dk.x + Math.cos(a) * d, y = dk.y + Math.sin(a) * d;
if (!openSeaPoint(x, y, 90)) continue;
if (nearPort(x, y, 470)) continue;
return { x: x, y: y };
}
}
for (let i = 0; i < 80; i++) {
const x = rnd(240, W.WORLD.w - 240), y = rnd(240, W.WORLD.h - 240);
if (openSeaPoint(x, y, 90) && !nearPort(x, y, 640)) return { x: x, y: y };
}
const sh = st && st.ship;
return { x: sh ? sh.x : W.WORLD.w / 2, y: sh ? sh.y : W.WORLD.h / 2 };
}
function unusedPirateName(ps, taken) {
const pool = (W.Pirates && W.Pirates.CFG && W.Pirates.CFG.NAMES) ? W.Pirates.CFG.NAMES : ['Sea Wolf'];
let name = pick(pool);
for (let k = 0; k < pool.length; k++) {
const tryName = pool[Math.floor(Math.random() * pool.length)];
const used = ps.list.some(function (q) { return q && !q.dead && q.name === tryName; }) || taken[tryName];
if (!used) { name = tryName; break; }
}
taken[name] = true;
return name;
}
function applyTargetStats(q, c) {
const t = tierOf(c.tier);
q._bcId = c.id;
q._bcTarget = true;
q._bcTier = c.tier;
q._bcKind = c.kind;
q._seaMax = c.hull || t.hull;
q.maxHull = q._seaMax;
q.hull = q._seaMax;
q.power = c.power || t.power;
if (!q._bcBaseHullSet) q._bcBaseHullSet = true;
}
function spawnTarget(st, c, at) {
if (!st || !st.pirates || !Array.isArray(st.pirates.list) || !W.World) return null;
const ps = st.pirates;
const t = tierOf(c.tier);
let loc = at && openSeaPoint(at.x, at.y, 70) && !nearPort(at.x, at.y, 380) ? { x: at.x, y: at.y } : spawnPointFor(st, c);
if (loc.x < 80 || loc.y < 80 || loc.x > W.WORLD.w - 80 || loc.y > W.WORLD.h - 80) loc = spawnPointFor(st, c);
ps.groupSeq = (ps.groupSeq || 0) + 1;
const gid = ps.groupSeq;
const escorts = clamp(Math.floor(+c.escorts || 0), 0, 3);
const groupSize = 1 + escorts;
const taken = {};
const heading = Math.random() * Math.PI * 2;
const target = {
id: ++ps.nextId,
name: c.shipName,
groupId: gid, groupSize: groupSize, slot: 0,
x: loc.x, y: loc.y, heading: heading, speed: 24,
power: c.power || t.power,
state: 'patrol', cooldown: 0, chaseT: 0, stuckT: 0, hot: false,
_bcId: c.id, _bcTarget: true, _bcTier: c.tier, _bcKind: c.kind,
_seaMax: c.hull || t.hull
};
target.wp = { x: loc.x + Math.cos(heading + 1.2) * 260, y: loc.y + Math.sin(heading + 1.2) * 260 };
ps.list.push(target);
for (let i = 1; i <= escorts; i++) {
let ex = loc.x, ey = loc.y;
for (let k = 0; k < 14; k++) {
const a = Math.random() * Math.PI * 2, d = 90 + i * 25 + Math.random() * 50;
const cx = loc.x + Math.cos(a) * d, cy = loc.y + Math.sin(a) * d;
if (openSeaPoint(cx, cy, 70)) { ex = cx; ey = cy; break; }
}
ps.list.push({
id: ++ps.nextId,
name: unusedPirateName(ps, taken),
groupId: gid, groupSize: groupSize, slot: i,
x: ex, y: ey, heading: heading, speed: 24,
power: ri(11, 15),
state: 'patrol', cooldown: 0, chaseT: 0, stuckT: 0, hot: false,
_bcEscort: c.id,
wp: { x: loc.x, y: loc.y }
});
}
if (!c.target || typeof c.target !== 'object') c.target = {};
c.target.x = loc.x; c.target.y = loc.y; c.target.heading = heading;
c.target.alive = true; c.target.spawnedDay = Math.floor(dayNow(st));
c.anchorX = loc.x; c.anchorY = loc.y;
return target;
}
function anchorOf(c) {
if (isFinite(c.anchorX) && isFinite(c.anchorY)) return { x: +c.anchorX, y: +c.anchorY };
const port = portById(c.regionPort);
if (port && port.dock) {
const a = isFinite(c.anchorAngle) ? c.anchorAngle : 0;
const d = isFinite(c.anchorDist) ? c.anchorDist : 760;
return { x: port.dock.x + Math.cos(a) * d, y: port.dock.y + Math.sin(a) * d };
}
return null;
}
function pinTarget(c, q) {
if (!q || q.dead || q.state === 'chase' || q.state === 'battle' || q._sk) return;
const an = anchorOf(c);
if (!an) return;
if (Math.hypot(q.x - an.x, q.y - an.y) > 560) { q.wp = { x: an.x, y: an.y }; if (q.cooldown > 0) q.cooldown = 0; }
}
function findTarget(st, c) {
if (!st || !st.pirates || !Array.isArray(st.pirates.list)) return null;
const list = st.pirates.list;
let byId = null, byName = null;
for (let i = 0; i < list.length; i++) {
const q = list[i];
if (!q || q.dead) continue;
if (q._bcId === c.id) { byId = q; break; }
if (!byName && !q._bcEscort && q.name === c.shipName) byName = q;
}
return byId || byName;
}
function removeTarget(st, c, keepBattle) {
if (!st || !st.pirates || !Array.isArray(st.pirates.list)) return 0;
const list = st.pirates.list;
let n = 0;
for (let i = list.length - 1; i >= 0; i--) {
const q = list[i];
if (!q) continue;
const mine = q._bcId === c.id || q._bcEscort === c.id || q.name === c.shipName;
if (!mine) continue;
if (keepBattle && isInBattle(st, q)) continue;
list.splice(i, 1);
n++;
}
return n;
}
function syncTargets(st) {
if (!playingMode() || !st || !st.ship) return;
let changed = false;
D.active.forEach(function (c) {
if (c.result) { removeTarget(st, c, true); return; }
const q = findTarget(st, c);
if (q) {
if (q._bcId !== c.id) { applyTargetStats(q, c); changed = true; }
if (!c.target || typeof c.target !== 'object') c.target = {};
c.target.x = q.x; c.target.y = q.y; c.target.heading = q.heading; c.target.alive = true;
pinTarget(c, q);
} else {
const at = (c.target && isFinite(c.target.x) && isFinite(c.target.y)) ? { x: c.target.x, y: c.target.y } : null;
spawnTarget(st, c, at);
changed = true;
}
});
if (changed) saveD();
}
function contractById(id) {
id = +id;
for (let i = 0; i < D.active.length; i++) if (D.active[i].id === id) return D.active[i];
return null;
}
function onTargetDown(id, how, st) {
st = st || activeState() || currentState();
const c = contractById(id);
if (!c || c.result) return;
if (how !== 'captured' && how !== 'sunk') how = 'sunk';
c.result = how;
c.doneDay = Math.floor(dayNow(st));
try { removeTarget(st, c, true); } catch (e) {}
saveD();
updateBadge();
if (how === 'captured') {
toast('Target taken alive: ' + c.captain + ' and the ' + c.shipName + '! Claim the reward and capture bonus in Jobs.', 'ok', 4600);
sound('sell');
} else {
toast('Contract target sunk: ' + c.captain + ' and the ' + c.shipName + '. Claim the reward in Jobs.', 'ok', 4200);
sound('buy');
}
autoRefreshPanel();
}
function activeByEnemy(e) {
if (!e) return null;
if (e._bcId) {
const c = contractById(e._bcId);
if (c && !c.result) return c;
}
for (let i = 0; i < D.active.length; i++) {
const c = D.active[i];
if (!c.result && e.name === c.shipName) return c;
}
return null;
}
function afterEngage() {
const G = W.game;
if (!G || !G.battle || !Array.isArray(G.battle.enemies)) return;
G.battle.enemies.forEach(function (e) {
if (!e) return;
const c = activeByEnemy(e);
if (!c) return;
applyTargetStats(e, c);
if (!e._bcTold) {
e._bcTold = true;
const t = tierOf(c.tier);
let msg = 'Contract target in sight: ' + c.captain + ' of the ' + c.shipName + ' (Tier ' + TIER_ROMAN[c.tier] + ' ' + t.name + '). Sink her, or grapple and board her for the capture bonus!';
if ((c.escorts || 0) > 0) msg = 'Contract target: ' + c.captain + ' and ' + c.escorts + ' escort' + (c.escorts > 1 ? 's' : '') + '. ' + (c.kind === 'warship' ? 'Board the warship for the capture bonus!' : 'Board her for the capture bonus!');
toast(msg, 'warn', 4600);
}
});
}
function battleSnapshot() {
const G = W.game;
if (!G || !G.battle || !Array.isArray(G.battle.enemies)) return null;
const b = G.battle;
const marked = [];
for (let i = 0; i < b.enemies.length; i++) {
const e = b.enemies[i];
if (e && !e.dead && activeByEnemy(e)) marked.push(e);
}
if (!marked.length) return null;
return { b: b, cap: b.captured || 0, marked: marked };
}
function scanBattle(snap) {
if (!snap) return;
const st = activeState() || currentState();
let capGain = Math.max(0, (snap.b.captured || 0) - snap.cap);
for (let i = 0; i < snap.marked.length; i++) {
const e = snap.marked[i];
if (!e || !e.dead) continue;
const c = activeByEnemy(e);
if (!c) continue;
let how = 'sunk';
if (capGain > 0) { how = 'captured'; capGain--; }
onTargetDown(c.id, how, st);
}
}
function hookBattle() {
const B = W.Battle;
if (B) {
if (typeof B.tryEngage === 'function' && !B.tryEngage._bcWrapped) {
const orig = B.tryEngage;
const f = function () {
const r = orig.apply(this, arguments);
try { afterEngage(); } catch (e) {}
return r;
};
f._bcWrapped = true;
B.tryEngage = f;
}
['fire', 'chain', 'tick', 'flee', 'abort'].forEach(function (name) {
if (typeof B[name] !== 'function' || B[name]._bcWrapped) return;
const orig = B[name];
const f = function () {
let snap = null;
try { snap = battleSnapshot(); } catch (e) {}
const r = orig.apply(this, arguments);
try { if (snap) scanBattle(snap); } catch (e) {}
return r;
};
f._bcWrapped = true;
B[name] = f;
});
}
if (W.Pirates && typeof W.Pirates.fight === 'function' && !W.Pirates.fight._bcWrapped) {
const orig = W.Pirates.fight;
const f = function (ship, p) {
const r = orig.apply(this, arguments);
try {
if (r && r.win && p) {
const c = activeByEnemy(p);
if (c) onTargetDown(c.id, 'sunk');
}
} catch (e) {}
return r;
};
f._bcWrapped = true;
W.Pirates.fight = f;
}
}
function cooldownLeft(st) {
const until = D.cooldownUntilDay || 0;
if (!st || !isFinite(st.day)) return 0;
return Math.max(0, Math.ceil(until - st.day));
}
function accept(id) {
const st = activeState() || currentState();
if (!st || !st.ship) return false;
id = +id;
let idx = -1;
for (let i = 0; i < D.offers.length; i++) if (D.offers[i].id === id) { idx = i; break; }
if (idx < 0) return false;
if (D.active.length >= MAX_ACTIVE) {
toast('You can hold ' + MAX_ACTIVE + ' bounty contracts at once. Finish or abandon one first.', 'warn', 3000);
sound('deny');
return false;
}
const cd = cooldownLeft(st);
if (cd > 0) {
toast('The brokers will not hand out new contracts yet. Try again in ' + cd + ' day' + (cd > 1 ? 's' : '') + '.', 'warn', 3200);
sound('deny');
return false;
}
const t = tierOf(D.offers[idx].tier);
if (repTotal() < t.repReq) {
toast('Your reputation is too low for that contract.', 'warn');
sound('deny');
return false;
}
const offer = D.offers.splice(idx, 1)[0];
const c = {
id: offer.id, tier: offer.tier, kind: offer.kind,
shipName: offer.shipName, captain: offer.captain,
regionPort: offer.regionPort, regionName: offer.regionName,
anchorAngle: offer.anchorAngle, anchorDist: offer.anchorDist,
hintDir: offer.hintDir, hintLeagues: offer.hintLeagues,
power: offer.power, hull: offer.hull, escorts: offer.escorts,
days: offer.days, reward: offer.reward, captureBonus: offer.captureBonus, rep: offer.rep,
madeDay: Math.floor(dayNow(st)),
deadline: Math.ceil(dayNow(st)) + offer.days,
result: null, claimed: false, target: null
};
D.active.push(c);
spawnTarget(st, c, null);
ensureOffers(st);
saveD();
sound('buy');
toast('Contract taken: ' + c.captain + ' of the ' + c.shipName + '. Hunt her near ' + c.regionName + '. ' + c.days + ' days.', 'ok', 4200);
updateBadge();
renderWanted();
refreshTabs();
return true;
}
function abandon(id) {
const st = activeState() || currentState();
id = +id;
const c = contractById(id);
if (!c) return false;
const idx = D.active.indexOf(c);
if (idx >= 0) D.active.splice(idx, 1);
try { if (st) removeTarget(st, c, false); } catch (e) {}
ensureOffers(st);
saveD();
if (st && W.Save && typeof W.Save.save === 'function') { try { W.Save.save(st); } catch (e) {} }
sound('click');
toast('Contract abandoned: ' + c.captain + ' of the ' + c.shipName + ' slips back into the shadows.', 'warn', 3000);
updateBadge();
renderWanted();
refreshTabs();
return true;
}
function claim(id) {
const st = activeState() || currentState();
if (!st || !st.ship) return false;
id = +id;
const c = contractById(id);
if (!c) return false;
if (!c.result || c.claimed) {
toast('That target has not been sunk or captured yet.', 'warn', 2800);
sound('deny');
return false;
}
c.claimed = true;
const idx = D.active.indexOf(c);
if (idx >= 0) D.active.splice(idx, 1);
const captured = c.result === 'captured';
const payout = Math.max(0, Math.floor((+c.reward || 0) + (captured ? (+c.captureBonus || 0) : 0)));
const repGain = Math.max(0, Math.floor(+c.rep || 0));
st.ship.gold = Math.max(0, Math.floor(+st.ship.gold || 0)) + payout;
D.rep = (D.rep || 0) + repGain + (captured ? 1 : 0);
D.done = (D.done || 0) + 1;
try { removeTarget(st, c, false); } catch (e) {}
ensureOffers(st);
saveD();
if (W.Save && typeof W.Save.save === 'function') { try { W.Save.save(st); } catch (e) {} }
if (W.UI && typeof W.UI.refreshMarket === 'function' && st.docked) { try { W.UI.refreshMarket(st); } catch (e) {} }
sound('sell');
toast((captured ? 'Capture bonus! ' : 'Contract complete: ') + c.captain + ' of the ' + c.shipName + '. +' + fmt(payout) + ' gold, +' + (repGain + (captured ? 1 : 0)) + ' reputation.', 'ok', 4600);
updateBadge();
renderWanted();
refreshTabs();
return true;
}
function failContract(c, st) {
const idx = D.active.indexOf(c);
if (idx >= 0) D.active.splice(idx, 1);
try { removeTarget(st, c, false); } catch (e) {}
const fine = Math.min(Math.max(0, Math.floor(+st.ship.gold || 0)), 15 * (c.tier || 1));
if (fine > 0) st.ship.gold = Math.max(0, Math.floor(+st.ship.gold || 0) - fine);
D.failed = (D.failed || 0) + 1;
D.cooldownUntilDay = Math.max(D.cooldownUntilDay || 0, Math.floor(dayNow(st)) + FAIL_COOLDOWN_DAYS);
ensureOffers(st);
saveD();
if (W.Save && typeof W.Save.save === 'function') { try { W.Save.save(st); } catch (e) {} }
if (W.UI && typeof W.UI.refreshMarket === 'function' && st.docked) { try { W.UI.refreshMarket(st); } catch (e) {} }
toast('Contract expired: ' + c.captain + ' of the ' + c.shipName + ' got away.'
+ (fine > 0 ? ' The brokers take a ' + fmt(fine) + ' gold fee.' : '')
+ ' New contracts are locked for ' + FAIL_COOLDOWN_DAYS + ' days.', 'warn', 4600);
}
function checkExpiry(st) {
if (!D.active.length) return;
const day = dayNow(st);
for (let i = D.active.length - 1; i >= 0; i--) {
const c = D.active[i];
if (!c || c.result) continue;
if (c.deadline != null && day >= c.deadline) failContract(c, st);
}
}
function checkOffers(st) {
const day = Math.floor(dayNow(st));
if (!D.offers.length || D.offers.length < OFFERS) {
if (ensureOffers(st)) { saveD(); refreshTabs(); }
return;
}
if (D.offerDay == null) D.offerDay = day;
if (day - D.offerDay >= OFFER_DAYS) {
D.offers = [];
D.offerDay = day;
ensureOffers(st);
saveD();
refreshTabs();
autoRefreshPanel();
}
}
function jobsReadyCount() {
try {
const B = W.Bounties;
if (!B || !B.data) return 0;
const st = activeState() || currentState();
if (!st || !st.ship) return 0;
const d = B.data();
let n = 0;
(d.active || []).forEach(function (j) {
if (!j) return;
if (j.deadline != null && st.day >= j.deadline) return;
if (j.type === 'delivery') {
if (st.docked === j.portId && ((st.ship.cargo && st.ship.cargo[j.good]) || 0) >= j.qty) n++;
} else if (j.type === 'explore') {
if ((j.seen ? j.seen.length : 0) >= j.goal) n++;
} else if ((j.progress || 0) >= j.goal) n++;
});
return n;
} catch (e) { return 0; }
}
function contractsReadyCount() {
let n = 0;
D.active.forEach(function (c) { if (c && c.result && !c.claimed) n++; });
return n;
}
function updateBadge() {
const btn = document.getElementById('btn-jobs');
if (!btn) return;
const ready = jobsReadyCount() + contractsReadyCount();
const badge = document.getElementById('jobs-badge');
const portBadge = document.getElementById('jobs-badge-port');
const portBtn = document.getElementById('btn-jobs-port');
[badge, portBadge].forEach(function (el) {
if (!el) return;
if (ready > 0) { el.textContent = String(ready); el.classList.remove('hidden'); }
else el.classList.add('hidden');
});
btn.classList.toggle('ready', ready > 0);
if (portBtn) portBtn.classList.toggle('ready', ready > 0);
const label = ready > 0
? 'Bounty and job board. ' + ready + ' reward' + (ready > 1 ? 's' : '') + ' ready to claim.'
: 'Bounty and job board';
btn.setAttribute('aria-label', label);
if (portBtn) portBtn.setAttribute('aria-label', label);
}
function otherOverlayOpen() {
const list = document.querySelectorAll('.overlay');
for (let i = 0; i < list.length; i++) {
const el = list[i];
if (el.id === 'bounty-screen') continue;
if (!el.classList.contains('hidden')) return true;
}
return false;
}
function openWanted() {
const G = W.game;
if (!G || !G.state || !panel) return false;
if (G.mode !== 'sailing' && G.mode !== 'market') return false;
if (G.encounter || G.battle) return false;
if (otherOverlayOpen()) return false;
if (G.mode === 'sailing' && !G.paused) { G.paused = true; G._bcPaused = true; }
panel.classList.remove('hidden');
setTab('wanted');
sound('click');
return true;
}
function setTab(next) {
tab = next === 'wanted' ? 'wanted' : 'jobs';
if (!panel) return;
if (panelTop) panelTop.classList.toggle('bc-gone', tab === 'wanted');
if (jobsBody) jobsBody.classList.toggle('bc-gone', tab === 'wanted');
if (bcBody) bcBody.classList.toggle('bc-gone', tab !== 'wanted');
if (panelTitle) panelTitle.textContent = tab === 'wanted' ? 'Wanted · Bounty Contracts' : 'Bounty & Job Board';
if (tabBar) {
const btns = tabBar.querySelectorAll('.bc-tab');
for (let i = 0; i < btns.length; i++) {
const on = btns[i].getAttribute('data-tab') === tab;
btns[i].classList.toggle('active', on);
btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
}
}
if (tab === 'wanted') renderWanted(true);
refreshTabs();
}
function refreshTabs() {
if (!tabBar) return;
const ready = contractsReadyCount();
const rb = tabBar.querySelector('#bc-tab-ready');
if (rb) {
rb.textContent = ready > 0 ? String(ready) : '';
rb.classList.toggle('hidden', ready <= 0);
}
const nb = tabBar.querySelector('#bc-tab-active');
if (nb) {
nb.textContent = D.active.length ? (D.active.length + '/' + MAX_ACTIVE) : '';
nb.classList.toggle('hidden', !D.active.length);
}
}
function daysLeftText(c, st) {
if (c.deadline == null) return (c.days || 0) + ' days';
const d = Math.ceil(c.deadline - dayNow(st));
if (d <= 0) return 'Due now';
if (d === 1) return 'Last day';
return d + ' days left';
}
function tierChipsHtml() {
const rep = repTotal();
let h = '<div class="bc-tiers" aria-label="Contract tiers">';
for (let t = 1; t <= 4; t++) {
const ti = TIERS[t];
const open = rep >= ti.repReq;
h += '<span class="bc-tierchip t' + t + (open ? ' open' : ' locked') + '">'
+ '<b>' + TIER_ROMAN[t] + '</b> ' + ti.name
+ (open ? '' : ' <i>' + ti.repReq + ' rep</i>') + '</span>';
}
h += '</div>';
return h;
}
function offerCardHtml(o, st) {
const ti = tierOf(o.tier);
const cd = cooldownLeft(st);
const full = D.active.length >= MAX_ACTIVE;
const locked = repTotal() < ti.repReq;
const kindLabel = o.kind === 'warship' ? 'Renegade warship' : 'Pirate captain';
let btnLabel = 'Accept contract';
if (locked) btnLabel = 'Needs ' + ti.repReq + ' reputation';
else if (full) btnLabel = 'Contract slots full';
else if (cd > 0) btnLabel = 'Brokers wary (' + cd + 'd)';
const disabled = full || cd > 0 || locked;
return '<article class="bc-card bc-poster tier-' + o.tier + ' kind-' + o.kind + ' offer" data-bcid="' + o.id + '">'
+ '<div class="bc-poster-top">'
+ '<div class="bc-emblem">' + emblemSvg(o.kind) + '</div>'
+ '<div class="bc-poster-head">'
+ '<div class="bc-kicker"><span class="bc-wanted">Wanted</span><span class="bc-tier-tag">Tier ' + TIER_ROMAN[o.tier] + ' · ' + esc(ti.name) + '</span></div>'
+ '<h3 class="bc-name">' + esc(o.captain) + '</h3>'
+ '<p class="bc-ship">' + kindLabel + ' · <b>' + esc(o.shipName) + '</b></p>'
+ '</div></div>'
+ '<p class="bc-region"><span class="bc-pin-ic" aria-hidden="true"></span>Waters near <b>' + esc(o.regionName) + '</b> · about ' + o.hintLeagues + ' leagues ' + DIR_LONG[o.hintDir] + ' of her harbour</p>'
+ '<div class="bc-rewards">'
+ '<span class="bc-rw sink">Sink <b>' + fmt(o.reward) + '</b> <i>gold</i></span>'
+ '<span class="bc-rw cap">Capture <b>+' + fmt(o.captureBonus) + '</b> <i>bonus</i></span>'
+ '<span class="bc-rw rep">Rep <b>+' + o.rep + '</b></span>'
+ '</div>'
+ '<div class="bc-meta"><span class="bc-dl">Deadline <b>' + o.days + ' days</b></span>'
+ '<span>Escorts <b>' + (o.escorts || 0) + '</b></span><span>Hull <b>' + Math.round(o.hull) + '</b></span></div>'
+ '<div class="bc-btns"><button class="btn small primary bc-accept" type="button" data-bc="accept" data-id="' + o.id + '"' + (disabled ? ' disabled' : '') + '>' + esc(btnLabel) + '</button></div>'
+ '</article>';
}
function activeCardHtml(c, st) {
const ti = tierOf(c.tier);
const done = !!c.result;
const captured = c.result === 'captured';
const q = findTarget(st, c);
let live = '';
if (st && st.ship && q) {
const dx = q.x - st.ship.x, dy = q.y - st.ship.y;
const d = Math.hypot(dx, dy);
const howFar = leagues(d);
if (isInBattle(st, q)) live = 'Target is in battle with you!';
else if (d < 650) live = 'Target close: about ' + howFar + ' leag' + (howFar === 1 ? 'ue' : 'ues') + ' ' + dirOf(dx, dy);
else live = 'From you: ' + DIR_LONG[dirOf(dx, dy)] + ' · about ' + howFar + ' leagues';
} else if (!done) {
live = 'Target is at sea near ' + esc(c.regionName) + '.';
}
const statusCls = captured ? ' captured' : (c.result === 'sunk' ? ' sunk' : ' hunting');
const ribbon = captured ? 'Captured — claim bonus' : (c.result === 'sunk' ? 'Sunk — claim reward' : 'Hunting');
const soon = !done && st && c.deadline != null && (c.deadline - dayNow(st)) <= 2;
const claimLabel = captured ? 'Claim reward + capture bonus (' + fmt(c.reward + c.captureBonus) + 'g)'
: (c.result === 'sunk' ? 'Claim reward (' + fmt(c.reward) + 'g)' : 'Hunt the target first');
return '<article class="bc-card bc-poster tier-' + c.tier + ' kind-' + c.kind + ' active' + statusCls + (soon ? ' soon' : '') + '" data-bcid="' + c.id + '">'
+ '<div class="bc-ribbon">' + ribbon + '</div>'
+ '<div class="bc-poster-top">'
+ '<div class="bc-emblem">' + emblemSvg(c.kind) + '</div>'
+ '<div class="bc-poster-head">'
+ '<div class="bc-kicker"><span class="bc-wanted">Wanted</span><span class="bc-tier-tag">Tier ' + TIER_ROMAN[c.tier] + ' · ' + esc(ti.name) + '</span></div>'
+ '<h3 class="bc-name">' + esc(c.captain) + '</h3>'
+ '<p class="bc-ship">' + (c.kind === 'warship' ? 'Renegade warship' : 'Pirate captain') + ' · <b>' + esc(c.shipName) + '</b></p>'
+ '</div></div>'
+ (done ? '' : '<p class="bc-live">' + live + '</p>')
+ '<div class="bc-rewards">'
+ '<span class="bc-rw sink">Reward <b>' + fmt(c.reward) + '</b> <i>gold</i></span>'
+ '<span class="bc-rw cap">Capture <b>+' + fmt(c.captureBonus) + '</b> <i>bonus</i></span>'
+ '<span class="bc-rw rep">Rep <b>+' + c.rep + '</b></span>'
+ '</div>'
+ '<div class="bc-meta"><span class="bc-dl' + (soon ? ' soon' : '') + '">' + (done ? 'Completed' : daysLeftText(c, st)) + '</span>'
+ '<span>Escorts <b>' + (c.escorts || 0) + '</b></span><span>Hull <b>' + Math.round(c.hull) + '</b></span></div>'
+ '<div class="bc-btns">'
+ '<button class="btn small primary bc-claim" type="button" data-bc="claim" data-id="' + c.id + '"' + (done ? '' : ' disabled') + '>' + esc(claimLabel) + '</button>'
+ '<button class="btn small ghost bc-abandon" type="button" data-bc="abandon" data-id="' + c.id + '">Abandon</button>'
+ '</div>'
+ '</article>';
}
function wantedSignature(st) {
let sig = [D.rep, D.done, D.failed, D.active.length, D.offers.length, Math.floor(dayNow(st)), st ? st.docked || '' : '', Math.floor(((st && st.ship) ? (st.ship.x + st.ship.y) : 0) / 40)].join('|');
D.active.forEach(function (c) {
sig += '|a' + c.id + ':' + (c.result || '') + ':' + (st ? Math.ceil((c.deadline || 0) - dayNow(st)) : '');
});
D.offers.forEach(function (o) { sig += '|o' + o.id; });
return sig;
}
function renderWanted(force) {
if (!bcBody || !panel || panel.classList.contains('hidden') || tab !== 'wanted') return;
const st = activeState() || currentState();
if (!force && wantedSignature(st) === lastWantedSig) return;
const cd = cooldownLeft(st);
const rep = repTotal();
let h = '<div class="bounty-top bc-top">'
+ '<div class="bounty-stat"><span>Reputation</span><b>' + rep + '</b></div>'
+ '<div class="bounty-stat"><span>Contracts</span><b>' + D.active.length + ' / ' + MAX_ACTIVE + '</b></div>'
+ '<div class="bounty-stat"><span>Completed</span><b>' + (D.done || 0) + '</b></div>'
+ '</div>';
h += tierChipsHtml();
h += '<p class="bc-tip">Reputation comes from jobs and contracts. Higher reputation unlocks higher tiers and bigger rewards.</p>';
if (cd > 0) {
h += '<p class="bc-warn-note">Brokers are wary after a failed contract. No new contracts can be taken for ' + cd + ' more day' + (cd > 1 ? 's' : '') + '.</p>';
}
h += '<h3 class="bounty-h">Active contracts</h3>';
if (!D.active.length) {
h += '<p class="bounty-empty">No active contracts. Take a wanted target below. You can hold ' + MAX_ACTIVE + ' at once.</p>';
} else {
h += D.active.map(function (c) { return activeCardHtml(c, st); }).join('');
}
h += '<h3 class="bounty-h">Wanted posters</h3>';
if (!D.offers.length) h += '<p class="bounty-empty">No posters on the board right now. Come back in a moment.</p>';
else h += D.offers.map(function (o) { return offerCardHtml(o, st); }).join('');
h += '<p class="bounty-empty">Posters change every ' + OFFER_DAYS + ' days. Sink the target for the reward. Grapple and board to take her alive for the capture bonus. A failed contract costs a small fee and locks new contracts for ' + FAIL_COOLDOWN_DAYS + ' days.</p>';
const sc = bcBody.scrollTop;
bcBody.innerHTML = h;
bcBody.scrollTop = sc;
lastWantedSig = wantedSignature(st);
}
function autoRefreshPanel() {
if (!panel || panel.classList.contains('hidden')) return;
refreshTabs();
if (tab === 'wanted') renderWanted(false);
}
function ensureUi() {
const p = document.getElementById('bounty-screen');
if (!p) return false;
if (p.querySelector('#bc-tab-bar') && bcBody && document.body.contains(bcBody)) return true;
panel = p;
panelTitle = document.getElementById('bounty-title');
panelTop = panel.querySelector('.bounty-top');
jobsBody = document.getElementById('bounty-body');
if (!jobsBody) return false;
tabBar = document.createElement('div');
tabBar.id = 'bc-tab-bar';
tabBar.className = 'bc-tabs';
tabBar.setAttribute('role', 'tablist');
tabBar.setAttribute('aria-label', 'Board sections');
tabBar.innerHTML = '<button class="bc-tab active" type="button" role="tab" aria-selected="true" data-bc="tab" data-tab="jobs">Jobs <span class="bc-tab-n hidden" id="bc-tab-active"></span></button>'
+ '<button class="bc-tab" type="button" role="tab" aria-selected="false" data-bc="tab" data-tab="wanted">Wanted <span class="bc-tab-badge hidden" id="bc-tab-ready"></span></button>';
if (panelTop && panelTop.parentNode) panelTop.parentNode.insertBefore(tabBar, panelTop.nextSibling);
else jobsBody.parentNode.insertBefore(tabBar, jobsBody);
bcBody = document.createElement('div');
bcBody.id = 'bc-body';
bcBody.className = 'bounty-body bc-body bc-gone';
bcBody.addEventListener('touchmove', function (e) { e.stopPropagation(); }, { passive: true });
jobsBody.parentNode.insertBefore(bcBody, jobsBody.nextSibling);
panel.addEventListener('click', onPanelClick);
setTab(tab);
refreshTabs();
return true;
}
function onPanelClick(e) {
const b = e.target && e.target.closest ? e.target.closest('button[data-bc]') : null;
if (!b || b.disabled) return;
const act = b.getAttribute('data-bc');
if (act === 'tab') { setTab(b.getAttribute('data-tab')); sound('click'); }
else if (act === 'accept') accept(b.getAttribute('data-id'));
else if (act === 'claim') claim(b.getAttribute('data-id'));
else if (act === 'abandon') abandon(b.getAttribute('data-id'));
}
function resetAll(st) {
D = freshData();
D.offerDay = Math.floor(dayNow(st));
if (st && st.pirates && Array.isArray(st.pirates.list)) {
st.pirates.list = st.pirates.list.filter(function (q) { return q && !q._bcId && !q._bcEscort; });
}
ensureOffers(st);
saveD();
lastWantedSig = '';
updateBadge();
refreshTabs();
renderWanted(true);
}
function onDocClick(e) {
const t = e.target && e.target.closest ? e.target.closest('button') : null;
if (!t) return;
const act = t.getAttribute ? t.getAttribute('data-act') : '';
if (t.id === 'btn-new' || t.id === 'menu-new' || act === 'new' || act === 'newslot' || act === 'overwrite') {
pendingNew = true;
newClickState = W.game && W.game.state;
clearTimeout(newClickTimer);
newClickTimer = setTimeout(function () {
if (W.game && W.game.state === newClickState) pendingNew = false;
}, 2500);
}
}
function tick() {
hooksReady = false;
try {
hookBattle();
if (!W.game || !W.game.state || !W.game.state.ship) return;
ensureUi();
const G = W.game, st = G.state;
if (G.state !== lastStateRef) {
lastStateRef = G.state;
if (pendingNew) { resetAll(st); pendingNew = false; }
else {
ensureOffers(st);
syncTargets(st);
}
lastWantedSig = '';
updateBadge();
refreshTabs();
renderWanted(false);
}
if (playingMode()) {
checkExpiry(st);
checkOffers(st);
for (let i = 0; i < D.active.length; i++) {
const c = D.active[i];
if (c.result) continue;
const q = findTarget(st, c);
if (q) {
if (q._bcId !== c.id) applyTargetStats(q, c);
if (!c.target) c.target = {};
c.target.x = q.x; c.target.y = q.y; c.target.heading = q.heading; c.target.alive = true;
pinTarget(c, q);
} else if (!G.battle) {
const at = (c.target && isFinite(c.target.x) && isFinite(c.target.y)) ? { x: c.target.x, y: c.target.y } : null;
spawnTarget(st, c, at);
saveD();
}
}
if (D.cooldownUntilDay && Math.floor(dayNow(st)) >= D.cooldownUntilDay) {
D.cooldownUntilDay = 0;
lastWantedSig = '';
}
}
updateBadge();
autoRefreshPanel();
} catch (e) { /* never break the game loop from this add-on */ }
}
function saveD() {
try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {}
}
function cleanOffer(o, isOffer) {
if (!o || typeof o !== 'object') return null;
const tier = clamp(Math.floor(+o.tier || 1), 1, 4);
const ti = TIERS[tier];
const portId = o.regionPort;
if (!portById(portId)) return null;
const shipName = typeof o.shipName === 'string' ? o.shipName.slice(0, 40) : '';
const captain = typeof o.captain === 'string' ? o.captain.slice(0, 40) : '';
if (!shipName || !captain) return null;
const out = {
id: Math.max(1, Math.floor(+o.id || 0)),
tier: tier,
kind: o.kind === 'warship' ? 'warship' : 'captain',
shipName: shipName, captain: captain,
regionPort: portId,
regionName: (portById(portId) || {}).name || (typeof o.regionName === 'string' ? o.regionName : 'the islands'),
anchorAngle: isFinite(o.anchorAngle) ? +o.anchorAngle : Math.random() * Math.PI * 2,
anchorDist: isFinite(o.anchorDist) ? clamp(+o.anchorDist, 400, 1400) : 760,
hintDir: DIRS.indexOf(o.hintDir) >= 0 ? o.hintDir : dirOf(Math.cos(isFinite(o.anchorAngle) ? +o.anchorAngle : 0), Math.sin(isFinite(o.anchorAngle) ? +o.anchorAngle : 0)),
hintLeagues: Math.max(1, Math.floor(+o.hintLeagues || 28)),
power: clamp(Math.floor(+o.power || ti.power[0]), 8, 24),
hull: clamp(Math.floor(+o.hull || ti.hull[0]), 40, 400),
escorts: clamp(Math.floor(+o.escorts || 0), 0, 3),
days: clamp(Math.floor(+o.days || ti.days), 1, 30),
reward: Math.max(1, Math.floor(+o.reward || ti.reward[0])),
captureBonus: Math.max(0, Math.floor(+o.captureBonus != null ? +o.captureBonus : ti.capture)),
rep: Math.max(0, Math.floor(+o.rep != null ? +o.rep : ti.rep)),
madeDay: Math.max(0, Math.floor(+o.madeDay || 0))
};
if (isOffer) return out;
if (!isFinite(o.deadline)) return null;
out.deadline = +o.deadline;
out.result = (o.result === 'sunk' || o.result === 'captured') ? o.result : null;
out.claimed = !!o.claimed;
if (isFinite(o.doneDay)) out.doneDay = Math.floor(+o.doneDay);
if (o.target && typeof o.target === 'object' && isFinite(o.target.x) && isFinite(o.target.y)) {
out.target = { x: +o.target.x, y: +o.target.y, heading: isFinite(o.target.heading) ? +o.target.heading : 0, alive: !!o.target.alive };
} else out.target = null;
if (isFinite(o.anchorX) && isFinite(o.anchorY)) { out.anchorX = +o.anchorX; out.anchorY = +o.anchorY; }
return out;
}
function loadD() {
try {
const raw = localStorage.getItem(KEY);
if (!raw) return;
const d = JSON.parse(raw);
if (!d || typeof d !== 'object') return;
const out = freshData();
out.rep = Math.max(0, Math.floor(+d.rep || 0));
out.done = Math.max(0, Math.floor(+d.done || 0));
out.failed = Math.max(0, Math.floor(+d.failed || 0));
out.nextId = Math.max(1, Math.floor(+d.nextId || 1));
out.offerDay = Math.max(0, Math.floor(+d.offerDay || 0));
out.cooldownUntilDay = Math.max(0, Math.floor(+d.cooldownUntilDay || 0));
let maxId = 0;
(Array.isArray(d.active) ? d.active : []).forEach(function (c) {
const clean = cleanOffer(c, false);
if (clean && out.active.length < MAX_ACTIVE) { out.active.push(clean); if (clean.id > maxId) maxId = clean.id; }
});
(Array.isArray(d.offers) ? d.offers : []).forEach(function (o) {
const clean = cleanOffer(o, true);
if (clean && out.offers.length < OFFERS) { out.offers.push(clean); if (clean.id > maxId) maxId = clean.id; }
});
out.nextId = Math.max(out.nextId, maxId + 1);
D = out;
} catch (e) {}
}
function init() {
if (inited) return;
inited = true;
loadD();
try {
/* wipe only when no save exists in any slot (a save in slot 2 must not erase contracts on reload) */
if (W.Save) {
let anySave = null;
if (typeof W.Save.listSlots === 'function') {
anySave = W.Save.listSlots().some(function (s) { return s && s.hasSave; });
} else if (typeof W.Save.has === 'function') {
anySave = W.Save.has();
}
if (anySave === false) { D = freshData(); saveD(); }
}
} catch (e) {}
ensureUi();
const st = currentState();
ensureOffers(st);
hookBattle();
if (W.Bounties && typeof W.Bounties.tick === 'function' && !W.Bounties.tick._bcWrapped) {
const orig = W.Bounties.tick;
const f = function () {
const r = orig.apply(this, arguments);
try { tick(); } catch (e) {}
return r;
};
f._bcWrapped = true;
W.Bounties.tick = f;
}
lastStateRef = W.game ? W.game.state : null;
if (lastStateRef) {
ensureOffers(lastStateRef);
syncTargets(lastStateRef);
}
saveD();
updateBadge();
refreshTabs();
setInterval(tick, 600);
document.addEventListener('click', onDocClick, true);
window.addEventListener('pagehide', saveD);
document.addEventListener('visibilitychange', function () { if (document.hidden) saveD(); });
}
W.BountyContracts = {
KEY: KEY, MAX_ACTIVE: MAX_ACTIVE, TIERS: TIERS,
data: function () { return D; },
accept: accept, abandon: abandon, claim: claim,
open: openWanted, tick: tick,
repTotal: repTotal,
offers: function () { return D.offers; },
targetShip: function () { const st = activeState() || currentState(); return st ? findTarget(st, D.active[0]) : null; }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else setTimeout(init, 0);
})();
