#!/usr/bin/env node
// 연대기·형성의 길·사회의 요구 확인: node tools/test_annals.js [햇수=300] [씨앗들=3,8]
// 1) 기록하는 순간마다, 기록이 말하는 것과 게임 상태가 같은지 본다 (지어낸 기록이 없는지)
// 2) 까닭은 언제나 앞선 기록을 가리키는지 (시간을 거스르는 인과가 없는지)
// 3) 다 돌린 뒤: 나라마다 탄생 기록이 있는지, 나라의 역사가 모든 세력에 대해 오류 없이 만들어지는지
// 4) 같은 씨앗이면 같은 연대기가 나오는지 (재현)
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const files = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="js\/(\w+)\.js"/g)].map(m => m[1]).filter(f => !/^(ui|viz|pixelmap)_/.test(f) && !['ui', 'pixelmap', 'techview', 'autoview', 'viz', 'annalsview'].includes(f));
const SRC = files.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n;\n');
const YEARS = +(process.argv[2] || 300), SEEDS = String(process.argv[3] || '3,8').split(',').map(Number);
let pass = 0, fail = 0; const bad = {};
const ok = (name, v, info) => { if (v) pass++; else { fail++; bad[name] = (bad[name] || 0) + 1; if (bad[name] <= 3) console.log('FAIL', name, info || ''); } };

function run(seed) {
  const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub(), apply: () => stub(), set: () => true });
  const ctx = { console, localStorage: { getItem() { return null; }, setItem() {} }, document: stub(), window: stub(), setTimeout: () => 0, structuredClone, CHECK: null };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const R = s => vm.runInContext(s, ctx);
  // 기록하는 순간의 검사: annal 을 감싼다 (상태가 바뀐 직후에 부르는 곳과, 바뀌기 직전에 부르는 곳을 나눠 본다)
  ctx.CHECK = (k, o, id, X) => {
    const f0 = o.f == null ? null : Array.isArray(o.f) ? o.f[0] : o.f, r0 = o.r == null ? null : Array.isArray(o.r) ? o.r[0] : o.r;
    const F = f0 && X.G.factions[f0], Rg = r0 && X.G.regions[r0];
    const cs = [].concat(o.c || []).filter(Boolean);
    ok('까닭은 앞선 기록', cs.every(c => c < id && (!X.annalById(c) || X.annalById(c).y <= X.G.year)), k);
    if (k === 'state') ok('건국 기록 = 상태', F && F.isState && F.stateYear === X.G.year, o.t);
    if (k === 'stage') ok('단계 기록 = 상태', F && o.d && F.stage === o.d.stage, o.t);
    if (k === 'conquest') ok('점령 기록 = 주인', Rg && Rg.owner === f0, o.t);
    if (k === 'found') ok('새 취락 기록 = 사람이 삶', Rg && !Rg.wild && Rg.founded === X.G.year, o.t);
    if (k === 'abandon') ok('버려짐 기록 = 아직 사람이 있던 칸', Rg && !Rg.wild, o.t);
    if (k === 'split') { const nf = X.G.factions[[].concat(o.f)[1]]; ok('분열 기록 = 새 세력', nf && nf.alive && (nf.origin === f0 || (nf.warlord && nf.warlord.from === f0)), o.t); }
    if (k === 'polity') ok('소국 기록 = 새 세력', F && F.alive && F.emerged && F.capital === r0 && X.G.regions[r0].owner === f0, o.t);
    if (k === 'fall') ok('멸망 기록 = 아직 살아 있던 세력', F && F.alive, o.t);
    if (k === 'ruler') ok('우두머리 기록 = 새 우두머리', F && F.ruler && F.ruler.since === X.G.year, o.t);
    if (k === 'union' && o.d && o.d.act === 'subjugate') ok('복속 기록 = 독립 취락이었음', Rg && X.isFree(Rg), o.t);
    if (k === 'union' && o.d && o.d.act === 'annex') ok('편입 기록 = 복속 취락이었음', Rg && Rg.subOf === f0, o.t);
    if (k === 'law') ok('제도 기록 = 시행 중인 제도', F && F.civ && Object.keys(F.civ.laws).some(x => o.t.includes(X.LAWS[x].opts[F.civ.laws[x]].name)), o.t);
    if (k === 'war') ok('전쟁 기록 = 전쟁 상태', F && X.atWar(f0, [].concat(o.f)[1]), o.t);
    if (k === 'tech') ok('기술 기록 = 아는 기술', F && X.TECHS.some(t => F.techs.includes(t.id) && o.t.includes(t.name)), o.t);
    if (k === 'demand' && o.d && o.d.id) ok('요구 기록 = 아직 안 들어준 요구', F && !X.demandMet(F, X.DEM_BY[o.d.id]), o.t);
    if (k === 'aftermath' && o.d && o.d.act === 'move') ok('여파 기록 = 함락된 칸의 새 주인', Rg && Rg.owner === f0, o.t);
    if (k === 'rebuild') ok('재건 기록 = 사람이 사는 칸', Rg && !Rg.wild && Rg.ruin && Rg.pop >= Rg.ruin.pop0 * 0.95, o.t);
    if (k === 'cult' && o.d && o.d.act === 'center') ok('제의 중심지 기록 = 제단 있는 직할지', Rg && Rg.owner === f0 && Rg.b.altar > 0, o.t);
    if (k === 'omen') ok('천재 기록 = 살아 있는 세력', F && F.alive && F.civ, o.t);
    if (typeof o.t !== 'string' || !o.t || /undefined|NaN|\[object/.test(o.t)) ok('문장이 온전함', false, o.t);
  };
  R(`{ const orig = annal; annal = function (k, o) { const id = annalsOf().n; CHECK(k, o, id, { G, annalById, isFree, LAWS, atWar, TECHS, demandMet, DEM_BY: typeof DEM_BY !== 'undefined' ? DEM_BY : {} }); return orig(k, o); }; }`);
  R(`newGame('miryang', ${seed}); { const p = G.factions[G.player]; p.isPlayer = false; p.personality = 'econ'; } EVENTS.roll = () => {}; checkGameOver = () => {}; saveGame = () => true;`);
  for (let y = 0; y < YEARS; y++) R(`G.over = null; endTurn(); G.events = []; G.pending = [];`);
  // 다 돌린 뒤
  const res = R(`(() => {
    const L = annalsOf().list, out = { n: L.length, total: annalsOf().n - 1, linked: L.filter(e => e.c.length).length, kinds: {}, missingBirth: [], storyErr: [], stateNoAnnal: [] };
    for (const e of L) out.kinds[e.k] = (out.kinds[e.k] || 0) + 1;
    for (const f of Object.values(G.factions)) {
      if (f.born != null && !L.some(e => (e.k === 'split' || e.k === 'polity') && e.f.includes(f.id))) out.missingBirth.push(f.name);
      if (f.isState && !L.some(e => e.k === 'state' && e.f[0] === f.id) && !f.origin) out.stateNoAnnal.push(f.name);
      try { const s = nationStory(f.id); if (!s || s.sections.length !== 6) out.storyErr.push(f.name); } catch (e) { out.storyErr.push(f.name + ': ' + e.message); }
    }
    for (const e of L.slice(-200)) chainOf(e.id);
    out.hash = JSON.stringify(L.map(e => [e.id, e.y, e.k, e.t]));
    return out;
  })()`);
  return res;
}
for (const seed of SEEDS) {
  const t0 = Date.now(), a = run(seed);
  ok('탄생 기록이 있는 새 세력', a.missingBirth.length === 0, a.missingBirth.join(','));
  ok('건국한 나라에 건국 기록', a.stateNoAnnal.length === 0, a.stateNoAnnal.join(','));
  ok('나라의 역사 (모든 세력)', a.storyErr.length === 0, a.storyErr.join(','));
  ok('까닭이 이어진 기록이 절반 가까이', a.linked / a.n > 0.4, a.linked + '/' + a.n);
  console.log(`seed ${seed} × ${YEARS}년: 기록 ${a.total}건 (남김 ${a.n}, 까닭 이어짐 ${Math.round(a.linked / a.n * 100)}%) ${((Date.now() - t0) / 1000).toFixed(0)}초`);
  console.log('  ' + Object.entries(a.kinds).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  if (seed === SEEDS[0]) { const b = run(seed); ok('같은 씨앗 = 같은 연대기', crypto.createHash('sha1').update(a.hash).digest('hex') === crypto.createHash('sha1').update(b.hash).digest('hex')); }
}
console.log(`\n${pass} 통과 · ${fail} 실패${fail ? ' — ' + JSON.stringify(bad) : ''}`);
process.exit(fail ? 1 : 0);
