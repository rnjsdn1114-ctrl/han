#!/usr/bin/env node
// 교통망(js/transport.js) 함수 단위 테스트. 몇 초면 끝난다.
//   node tools/test_transport.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FILES = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="js\/(\w+)\.js"/g)].map(m => m[1]).filter(f => !/^(ui|viz|pixelmap)_/.test(f) && !['ui', 'pixelmap', 'techview', 'autoview', 'viz', 'annalsview'].includes(f));
const SRC = FILES.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n;\n') + '\n;\n' + fs.readFileSync(path.join(ROOT, 'tools', 'sim_driver.js'), 'utf8');
function fresh(seed = 3) {
  const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub(), apply: () => stub(), set: () => true });
  const ctx = { console, OPT: { start: 'miryang', set: {} }, localStorage: { getItem() { return null; }, setItem() {} }, document: stub(), window: stub(), setTimeout: () => 0, structuredClone };
  vm.createContext(ctx); vm.runInContext(SRC, ctx); vm.runInContext(`SIM.init(${seed})`, ctx);
  return code => vm.runInContext(code, ctx);
}
let pass = 0, fail = 0;
function ok(name, cond, info) { if (cond) { pass++; console.log('  ✔', name); } else { fail++; console.log('  ✘', name, info !== undefined ? JSON.stringify(info) : ''); } }

console.log('경계 비용');
{
  const R = fresh();
  const t = R(`(() => { const ks = {}; for (const a in G.regions) for (const b of GEO.adj[a]) { const k = (GEO.edgeKind[a + '|' + b] || {}).kind || 'open'; (ks[k] = ks[k] || []).push(edgeBase(a, b)); }
    const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
    let w = 0; for (const a in G.regions) for (const b of GEO.adj[a]) if (waterLink(a, b)) w++;
    return { open: avg(ks.open), ridge: avg(ks.ridge || [9]), water: w }; })()`);
  ok('산줄기 경계가 평지 경계보다 비싸다', t.ridge > t.open + 0.5, t);
  ok('같은 수계 이웃(물길)이 있다', t.water > 20, t);
}

console.log('길과 나루');
{
  const R = fresh();
  const t = R(`(() => { const f = G.factions[G.player] || Object.values(G.factions).find(x => x.alive && owned(x.id).length >= 2);
    const a = f.capital, b = GEO.adj[a][0];
    const c0 = landCost(a, b); setRoad(a, b, 2, 'test'); const c1 = landCost(a, b); setRoad(a, b, 3, 'test'); const c2 = landCost(a, b);
    // 물길: 나루를 지으면 싸진다
    let wa = null, wb = null; for (const x in G.regions) { const y = GEO.adj[x].find(n => waterLink(x, n)); if (y) { wa = x; wb = y; break; } }
    const w0 = waterCost(wa, wb); G.regions[wa].b.ferry = 2; const w1 = waterCost(wa, wb);
    return { c0, c1, c2, w0, w1 }; })()`);
  ok('수레길·관도로 육로 비용이 준다', t.c1 < t.c0 && t.c2 < t.c1, t);
  ok('조창이 있으면 물길이 싸진다', t.w1 < t.w0, t);
}

console.log('도읍까지 닿는 비용과 끊긴 칸');
{
  const R = fresh();
  const t = R(`(() => { const f = Object.values(G.factions).find(x => x.alive && x.capital);
    const cap = f.capital;
    // 도읍에서 3칸 이상 떨어진 칸 하나를 우리 땅으로 만들고 사이는 남의 땅으로 둔다
    const hop = {}; hop[cap] = 0; let fr = [cap]; for (let s = 1; s < 4; s++) { const nx = []; for (const u of fr) for (const v of GEO.adj[u]) if (hop[v] === undefined && GEO.group[v] === GEO.group[cap]) { hop[v] = s; nx.push(v); } fr = nx; }
    const far = fr.find(id => !G.regions[id].wild && G.regions[id].owner !== f.id) || fr[0], r = G.regions[far];
    for (const id in hop) if (hop[id] > 0 && hop[id] < 3 && G.regions[id].owner === f.id) G.regions[id].owner = null;
    r.owner = f.id; r.integ = 50; G.turn += 1;
    const d = capDist(f)[far], cut = trCut(r), im = trIntegMul(f, r), ceil = trCeil(r);
    // 이웃 칸들을 우리 땅으로 이으면 끊김이 풀린다
    let v = far; const path = []; const nn = trNet(f); for (let u = nn.via[v]; u != null && u !== cap; v = u, u = nn.via[u]) path.push(u);
    path.forEach(id => G.regions[id].owner = f.id); G.turn += 1;
    return { d, cut, im, ceil, cut2: trCut(r), d2: capDist(f)[far], tax: distTaxMul(r, f) }; })()`);
  ok('남의 땅 너머의 칸은 끊긴 칸이다', t.cut && t.im < 0.5 && t.ceil < 100, t);
  ok('사이를 이으면 끊김이 풀리고 가까워진다', !t.cut2 && t.d2 < t.d, t);
}

console.log('길 놓기');
{
  const R = fresh();
  const t = R(`(() => { const f = Object.values(G.factions).find(x => x.alive && x.capital && GEO.adj[x.capital].some(n => G.regions[n].owner === x.id))
      || (() => { const x = Object.values(G.factions).find(y => y.alive && y.capital); G.regions[GEO.adj[x.capital][0]].owner = x.id; G.regions[GEO.adj[x.capital][0]].wild = false; return x; })();
    const a = f.capital, b = GEO.adj[a].find(n => G.regions[n].owner === f.id);
    f.stock.wealth = 500; f.labor = 500; f.stab = 70;
    G.regions[a].hj = 0; G.regions[b].hj = 0;
    const gw = roadWhy(f, a, b, 'gentry');
    const r1 = buildRoad(f.id, a, b, 'corvee'), busy = roadWhy(f, a, b, 'corvee');
    const t0 = roadTime(a, b, 'corvee'); for (let i = 0; i < t0 + 1; i++) transportYear(f);
    return { gw, ok: r1.ok, busy, lvl: roadLvl(a, b), mod: f.mods.some(m => m.name === '길 부역') }; })()`);
  ok('호족이 없으면 맡길 수 없다', t.gw === '맡길 호족이 없음', t);
  ok('부역으로 공사가 시작되고 민심이 깎인다', t.ok && t.mod && t.busy === '공사 중', t);
  ok('해가 지나면 오솔길이 놓인다', t.lvl === 1, t);
}

console.log('짧은 진행 (20년, AI 포함)');
{
  const R = fresh(5);
  const t = R(`(() => { for (let i = 0; i < 20; i++) endTurn(); const n = Object.keys(G.roads || {}).length, by = {};
    for (const k in G.roads) by[G.roads[k].by] = (by[G.roads[k].by] || 0) + 1;
    let fer = 0; for (const id in G.regions) fer += bl(G.regions[id], 'ferry');
    return { n, by, fer, year: G.year }; })()`);
  ok('오류 없이 20년이 흐르고 길이 생긴다', t.n > 0, t);
  console.log('   ', JSON.stringify(t));
}

console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
