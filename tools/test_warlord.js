#!/usr/bin/env node
// 군벌 자립(군대 자율성 3단계) 가벼운 확인: node tools/test_warlord.js
// 규칙 파일만 불러와 한 판을 만들고, 조건을 직접 맞춰 자립·경고·소환·사건 카드·몇 해 진행을 본다. 긴 시뮬레이션은 돌리지 않는다.
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const files = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="js\/(\w+)\.js"/g)].map(m => m[1]).filter(f => !/^(ui|viz|pixelmap)_/.test(f) && !['ui', 'pixelmap', 'techview', 'autoview', 'viz', 'annalsview'].includes(f));
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub(), apply: () => stub(), set: () => true });
const ctx = { console, localStorage: { getItem() { return null; }, setItem() {} }, document: stub(), window: stub(), setTimeout: () => 0, structuredClone };
vm.createContext(ctx);
vm.runInContext(files.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n;\n'), ctx);
const R = s => vm.runInContext(s, ctx);
let pass = 0, fail = 0;
const ok = (name, v) => { if (v === true) pass++; else { fail++; console.log('FAIL', name, JSON.stringify(v)); } };
R(`newGame('miryang', 11);
  globalThis.T = (() => {   // 플레이어 땅을 넓히고 큰 군대와 야심가 장수를 둔다
    const f = G.factions[G.player], cap = f.capital;
    const near = GEO.adj[cap].map(n => G.regions[n]).filter(r => !r.wild && !r.owner).slice(0, 2);
    near.forEach(r => claim(f.id, r.id, 40));
    const seatR = near[0];
    const a = createArmy(f.id, seatR.id, { inf: 1500, arc: 300 }), c = newChar(f.id); assignCmd(a, c);
    c.amb = 8; c.loyalty = 20; a.bond = 80;
    return { f, a, c, seatR };
  })();`);
ok('ready', R(`warlordReady(T.c, T.a)`));
ok('risk near', R(`warlordRisk(T.c, T.a).near && warlordRisk(T.c, T.a).n === 4`));
ok('not ready: low bond', R(`(() => { T.a.bond = 50; const r = !warlordReady(T.c, T.a); T.a.bond = 80; return r; })()`));
ok('not ready: small army', R(`(() => { const u = T.a.units.inf; T.a.units.inf = 500; const r = !warlordReady(T.c, T.a); T.a.units.inf = u; return r; })()`));
ok('seat not capital', R(`(() => { const s = warlordSeat(T.c, T.a, T.f); return !!s && s.id !== T.f.capital; })()`));
ok('rise', R(`(() => {
  const n0 = Object.keys(G.factions).length, size = armySize(T.a); G.events = [];
  const nf = riseWarlord(T.c, T.a, T.f); globalThis.NF = nf;
  if (!nf) return 'no faction';
  const b = G.armies[T.c.army];
  return Object.keys(G.factions).length === n0 + 1 && nf.alive && T.seatR.owner === nf.id && atWar(nf.id, T.f.id)
    && T.c.fid === nf.id && b && b.fid === nf.id && armySize(b) === Math.round(size * 1.0) && nf.ruler.name === T.c.name && nf.warlord.from === T.f.id
    && G.factions[T.f.id].capital === T.f.capital && G.splitOffer && G.splitOffer.id === nf.id && G.events.some(e => e.id === 'warlord') ? true : { b: b && armySize(b), size };
})()`));
ok('event card', R(`(() => { const ev = G.events.find(e => e.id === 'warlord'), E = eventDef(ev); return E.opts.length === 2 && E.text().includes(T.c.name); })()`));
ok('fight back option', R(`(() => { const ev = G.events.find(e => e.id === 'warlord'), p0 = T.f.prestige; EVENTS.resolve(ev, 0); return T.f.prestige === p0 + 2 && G.player === T.f.id; })()`));
ok('split share', R(`(() => {
  const f = T.f, a = createArmy(f.id, f.capital, { inf: 2000 }), c = newChar(f.id); assignCmd(a, c); c.amb = 7; c.loyalty = 10; a.bond = 60;
  const at = GEO.adj[f.capital].map(n => G.regions[n]).find(r => r.owner === f.id && r.id !== T.seatR.id); if (!at) return 'no seat';
  a.loc = at.id; const nf = riseWarlord(c, a, f); return !!nf && armySize(a) === 200 && !a.cmd && a.fid === f.id && armySize(G.armies[c.army]) === 1800;
})()`));
ok('defect becomes warlord', R(`(() => {
  const f = G.factions[Object.keys(G.factions).find(k => k !== G.player && !G.factions[k].commandery && G.factions[k].alive)];
  const seat = GEO.adj[f.capital].map(n => G.regions[n]).find(r => !r.wild && !r.owner); if (!seat) return 'no land'; claim(f.id, seat.id, 40);
  const a = createArmy(f.id, seat.id, { inf: 1200 }), c = newChar(f.id); assignCmd(a, c); c.amb = 9; c.loyalty = 5; a.bond = 90;
  const n0 = Object.keys(G.factions).length; defect(c, a, f); return Object.keys(G.factions).length === n0 + 1 && seat.owner !== f.id;
})()`));
ok('recall', R(`(() => {
  const f = T.f, a = createArmy(f.id, f.capital, { inf: 1200 }), c = newChar(f.id); assignCmd(a, c); c.amb = 9; c.loyalty = 20; a.bond = 90;
  const r = recallCmd(f.id, a.id); return r.ok && !a.cmd && !warlordReady(c, a) && c.loyalty === 12;
})()`));
ok('ai soothes', R(`(() => {
  const f = G.factions[Object.keys(G.factions).find(k => k !== G.player && G.factions[k].alive)];
  const a = createArmy(f.id, f.capital, { inf: 1200 }), c = newChar(f.id); assignCmd(a, c); c.amb = 9; c.loyalty = 30; a.bond = 90; f.stock.wealth = 200;
  warlordAI(f); return c.loyalty === 45;
})()`));
ok('join warlord option', R(`(() => {
  const ev = { id: 'warlord', rid: NF.capital, fid: NF.id, from: T.f.id, cid: NF.warlord.cid, n: 1000 };
  EVENTS.resolve(ev, 1); return G.player === NF.id && NF.isPlayer && !T.f.isPlayer;
})()`));
ok('save roundtrip', R(`(() => { const s = JSON.stringify(G); const g = JSON.parse(s); return !!g.factions[NF.id].warlord; })()`));
ok('years run', R(`(() => { for (let i = 0; i < 15; i++) { endTurn(); G.events = []; G.pending = []; } return true; })()`));
console.log(`pass ${pass} / fail ${fail}`);
process.exit(fail ? 1 : 0);
