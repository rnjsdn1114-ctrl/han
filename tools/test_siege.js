#!/usr/bin/env node
// 포위전 가벼운 확인: node tools/test_siege.js
// 포위 명령·성 안 출격·결단 태도·적 병력 어림을 조건을 맞춰 직접 본다. 긴 시뮬레이션은 돌리지 않는다.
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
R(`globalThis.setU = (a, n) => { for (const u in UNITS) a.units[u] = 0; a.units.inf = n; };
  newGame('miryang', 7); EVENTS.roll = () => {}; checkGameOver = () => {};
  globalThis.T = (() => {   // 플레이어 군대를 다른 세력 도읍 옆에 두고 전쟁을 건다
    const me = G.factions[G.player];
    const foe = Object.values(G.factions).find(f => f.alive && f.id !== me.id && f.capital && GEO.adj[f.capital].some(n => !G.regions[n].wild));
    const cap = G.regions[foe.capital], from = GEO.adj[cap.id].find(n => !G.regions[n].wild) ;
    declareWar(me.id, foe.id);
    for (const a of armiesOf(foe.id)) delete G.armies[a.id];
    const a = createArmy(me.id, from, { inf: 3000, arc: 600 }); a.supply = 100; a.morale = 80;
    return { me, foe, cap, from, a };
  })();`);
ok('siege order refused on own land', R(`!issueOrder(T.a.id, 'siege', T.me.capital, true).ok`));
ok('siege order accepted', R(`(() => { const r = issueOrder(T.a.id, 'siege', T.cap.id, true); return r.ok || r.msg; })()`));
R(`for (let i = 0; i < 2 && !siegeAt(T.cap.id) && ctlOf(T.cap) !== G.player; i++) endTurn();`);
ok('siege started or taken', R(`!!siegeAt(T.cap.id) || ctlOf(T.cap) === G.player || JSON.stringify({ loc: G.regions[G.armies[T.a.id] ? G.armies[T.a.id].loc : T.from].name, th: G.armies[T.a.id] && G.armies[T.a.id].thought })`));
ok('camp holds under siege order', R(`(() => { const sg = siegeAt(T.cap.id); if (!sg) return true; const a = G.armies[T.a.id]; return a && a.loc === T.cap.id && a.order.type === 'siege' && !a.path.length || a && a.thought; })()`));
// 앞의 포위로 도읍이 떨어져 상대 세력이 사라졌을 수 있다: 아래 확인은 전쟁 중인 상대를 전제로 한다
R(`if (!T.foe.alive) T.foe.alive = true; if (!atWar(T.me.id, T.foe.id)) declareWar(T.me.id, T.foe.id);`);
// 출격: 성 안 수비군이 진영보다 강하면 포위가 깨질 수 있다
ok('sally breaks siege', R(`(() => {
  G.sieges = {}; const r = T.cap; r.owner = T.foe.id;
  const a = G.armies[T.a.id] || createArmy(T.me.id, r.id, { inf: 500 }); a.loc = r.id; setU(a, 400); a.morale = 20; a.fight = null;
  const sg = startSiege(r, T.me.id, [a], 2000, 'test'); r.garrison = 2000;
  let broke = 0;
  for (let i = 0; i < 20; i++) { G.sieges = {}; setU(a, 400); a.morale = 20; a.loc = r.id; const s2 = startSiege(r, T.me.id, [a], 2000, 'test'); r.garrison = 2000; if (siegeSally(s2, r, [a], 20)) broke++; }
  return broke >= 8 || broke;
})()`));
ok('weak sally bleeds', R(`(() => {
  const r = T.cap, a = G.armies[T.a.id] || Object.values(G.armies).find(x => x.fid === T.me.id); a.loc = r.id; setU(a, 4000); a.morale = 80;
  G.sieges = {}; const sg = startSiege(r, T.me.id, [a], 200, 'test'); r.garrison = 200;
  const g0 = r.garrison, b0 = sg.breach, broke = siegeSally(sg, r, [a], 80);
  return !broke && r.garrison < g0 && sg.breach > b0 || { g: r.garrison, b: sg.breach };
})()`));
ok('player sally plan is consumed', R(`(() => {
  const r = T.cap, a = Object.values(G.armies).find(x => x.fid === T.me.id); a.loc = r.id; setU(a, 1000); a.morale = 50; a.fight = null;
  G.sieges = {}; const sg = startSiege(r, T.me.id, [a], 800, 'test'); r.garrison = 800; sg.dplan = 'sally'; sg.dplanT = G.turn;
  const n0 = armySize(a); G.season = 0; siegeTick();
  return armySize(a) < n0 && (!G.sieges[r.id] || G.sieges[r.id].dplan === null) || { n0, n: armySize(a) };
})()`));
ok('stance applies to first battle', R(`(() => { const a = Object.values(G.armies).find(x => x.fid === T.me.id); a.stance = { k: 'commit', t: G.turn }; const st = fightStance({ seasons: 1 }, [a], []); return !!st && st.a === 'commit' && st.d === null; })()`));
ok('no stance, no change', R(`fightStance({ seasons: 1 }, [], []) === null`));
ok('guess hides far armies', R(`(() => { const b = createArmy(T.foe.id, T.cap.id, { inf: 1234 }); for (const a of armiesOf(G.player)) a.loc = G.factions[G.player].capital || 'miryang'; const g = BattleFX.guess([b]); return /~/.test(g) || g; })()`));
console.log(`${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
