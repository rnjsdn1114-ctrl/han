#!/usr/bin/env node
// 이번 해의 판단(js/agenda.js) 단위 테스트: 기존 판정을 모아 위험·기회·할 일을 고르는지, 상태를 바꾸지 않는지 본다. 몇 초면 끝난다.
//   node tools/test_agenda.js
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
const P = 'G.factions[G.player]';

console.log('기본');
{
  const R = fresh();
  const t = R(`(() => { const f = ${P}, before = JSON.stringify(G); const A = AGENDA.of(f); const after = JSON.stringify(G);
    const all = [...A.risks, ...A.chances, ...A.acts]; return { same: before === after, fields: all.every(x => x.k && x.icon && x.t && x.why && x.go && x.tab && typeof x.s === 'number'), n: all.length }; })()`);
  ok('판정이 게임 상태를 바꾸지 않는다', t.same);
  ok('모든 항목에 제목·까닭·이동·점수가 있다', t.fields, t);
}

console.log('할 일');
{
  const R = fresh();
  const t = R(`(() => { const f = ${P}; f.research.cur = null; return AGENDA.of(f).acts[0].k; })()`);
  ok('연구가 비면 맨 위 할 일은 연구 고르기', t === 'research', t);
}

console.log('위험');
{
  const R = fresh();
  const t = R(`(() => { const f = ${P}; f.famine = true; return AGENDA.risks(f)[0].k; })()`);
  ok('기근이면 가장 위험한 문제는 기근', t === 'famine', t);
  const u = R(`(() => { const f = ${P}; f.famine = false; const R0 = rulerOf(f); R0.age = 66; R0.heir = null; const A = AGENDA.of(f); return { r: A.risks.map(x => x.k), a: A.acts.map(x => x.k) }; })()`);
  ok('늙은 우두머리·후계자 없음 → 계승 위험과 후계자 책봉 할 일', u.r.includes('succ') && u.a.includes('heir'), u);
  const v = R(`(() => { const f = ${P}; const id = Object.keys(TECH_BY)[0]; if (!f.techs.includes(id)) f.techs.push(id); f.techLapse = { [id]: 2 }; const x = AGENDA.risks(f).find(y => y.k === 'techloss'); return x && x.t.includes(TECH_BY[id].name) && x.why.includes('1년'); })()`);
  ok('흔들리는 기술은 이름과 남은 햇수로 보인다', v);
  const w = R(`(() => { const f = ${P}; const D = DEMANDS[0]; f.civ.demand = { id: D.id, since: G.year - 6, aid: null }; const A = AGENDA.of(f); return { r: A.risks.some(x => x.k === 'demand' && x.why.includes('2년')), a: A.acts.some(x => x.k === 'demand') }; })()`);
  ok('사회의 요구는 남은 햇수와 함께 위험·할 일 둘 다에', w.r && w.a, w);
  const g = R(`(() => { const f = ${P}; const r = G.regions[GEO.adj[f.capital][0]]; r.owner = f.id; r.pop = Math.max(r.pop, 2000); r.hjOwner = f.id; r.hj = 80; return AGENDA.risks(f).some(x => x.k === 'gentry' && x.t.includes(r.name)); })()`);
  ok('힘 70 넘은 호족은 이탈 위험으로', g === true, g);
  const s = R(`(() => { const f = ${P}; const a = armiesOf(f.id)[0]; if (!a) return 'skip'; a.supply = 10; return AGENDA.of(f).risks.some(x => x.k === 'supply'); })()`);
  ok('보급 25 아래 군대는 보급 위기로', s === true, s);
}

console.log('기회');
{
  const R = fresh();
  const t = R(`(() => { const f = ${P}; const o = G.factions[neighborsOf(f.id).find(n => G.factions[n] && G.factions[n].alive && !rel(f.id, n).war)]; if (!o) return 'skip'; o.stab = 20; return AGENDA.chances(f).some(x => x.k === 'weak' && x.go.includes(o.id)); })()`);
  ok('안정도 낮은 이웃은 외교 기회로', t === true, t);
}
console.log(`\n${pass} 통과, ${fail} 실패`); process.exit(fail ? 1 : 0);
