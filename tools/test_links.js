#!/usr/bin/env node
// 네 축 고리(js/links.js) 함수 단위 테스트. 상태를 직접 만들어 고리가 합산식에 닿는지만 본다. 몇 초면 끝난다.
//   node tools/test_links.js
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

console.log('목록');
{
  const R = fresh();
  const t = R(`(() => { const ax = {}; LINKS.forEach(L => ax[L.from + '>' + L.to] = (ax[L.from + '>' + L.to] || 0) + 1);
    return { n: LINKS.length, ax, ids: LINKS.length === Object.keys(LINK_BY).length, fields: LINKS.every(L => L.id && L.name && L.why && AXES[L.from] && AXES[L.to] && typeof L.on === 'function') }; })()`);
  ok('비어 있던 세 칸(정치→기술·문화→사회·문화→정치)에 고리가 있다', t.ax['pol>tech'] >= 3 && t.ax['cul>soc'] >= 3 && t.ax['cul>pol'] >= 3, t.ax);
  ok('id가 겹치지 않고 필드가 갖춰져 있다', t.ids && t.fields, t);
}

console.log('6 정치 → 기술');
{
  const R = fresh();
  const t = R(`(() => { const f = G.factions[G.player], c = civOf(f), m = id => +affMul(f, TECH_BY[id]).toFixed(3);
    const a0 = m('tradeTech'), r0 = m('records'), d0 = m('admin');
    c.pol.commerce = G.year; c.laws.code = 'written'; c.laws.power = 'royal';
    const a1 = m('tradeTech'), r1 = m('records'), d1 = m('admin');
    return { a0, a1, r0, r1, d0, d1, why: techAffinity(f, TECH_BY.tradeTech).why.map(w => w.t) }; })()`);
  ok('교역 진흥을 펴면 교역 기술이 싸진다', t.a1 < t.a0, t);
  ok('성문 율령이면 기록 기술이 싸진다', t.r1 < t.r0, t);
  ok('연맹 합의를 벗어나면 행정 기술 불이익이 사라진다', t.d1 < t.d0, t);
  ok('친화 설명에 정책 고리가 보인다', t.why.some(w => w.includes('교역 진흥')), t.why);
}

console.log('8 문화 → 사회');
{
  const R = fresh();
  const t = R(`(() => { const f = G.factions[G.player], c = civOf(f);
    const T = () => { const o = { farmer: 0, merchant: 0, noble: 0, artisan: 0, official: 0, local: 0 }; linkSoc(f, o); return o; };
    const base = T(); c.trad.ironLand = G.year; const iron = T();
    owned(f.id).forEach(r => r.cg = { mahan: 1 }); const agr = T();
    c.cult = 'heaven'; const ah = linkAtt(f); c.cult = 'shaman'; const as = linkAtt(f);
    return { base, iron, agr, ah, as, lean: leanShare(f, 'agr') }; })()`);
  ok('쇠의 나라 전통이 수공업자 목표를 올린다', t.iron.artisan > t.base.artisan, t);
  ok('마한(농경 풍속) 인구가 농민 목표를 올린다 (최대 2%p)', t.agr.farmer > 0 && t.agr.farmer <= 0.0201, t);
  ok('하늘 제례는 관료 호감·귀족 견제, 무격 제례는 씨족 호감', t.ah.official > 0 && t.ah.noble < 0 && t.as.clan > 0, t);
}

console.log('11 문화 → 정치');
{
  const R = fresh();
  const t = R(`(() => { const f = G.factions[G.player], c = civOf(f); f.stage = 2; f.influence = 999; c.cult = 'ancestor';
    const before = lawBlock(f, 'power', 'royal');
    c.cult = 'heaven'; c.faith.heaven = 0.4; const after = lawBlock(f, 'power', 'royal');
    f.stage = 1; const tooEarly = lawBlock(f, 'power', 'royal');
    c.trad.confed = G.year; const slow = linkLawSpeedMul(f, 'power', 'royal'), norm = linkLawSpeedMul(f, 'power', 'council');
    c.pol.rites = G.year; c.eff = 1; c.faith.heaven = 0.8; const hi = linkLegit(f); c.faith.heaven = 0.1; const lo = linkLegit(f);
    return { before, after, tooEarly, slow, norm, hi, lo }; })()`);
  ok('단계 2에서 왕권 중심은 원래 막혀 있다', !!t.before, t);
  ok('하늘 제례 + 하늘 신앙 30%면 대체 조건으로 열린다', t.after === null, t);
  ok('부족 연맹 전(단계 1)에는 대체 조건도 안 된다', !!t.tooEarly, t);
  ok('연맹의 전통은 왕권 개정만 느리게 한다', t.slow < 1 && t.norm === 1, t);
  ok('제례 정비 정당성은 국가 제례 신앙 비중을 따른다', t.hi > 0 && t.lo < 0, t);
}

console.log('한 해 돌리기');
{
  const R = fresh();
  const t = R(`(() => { for (let i = 0; i < 30; i++) SIM.step ? SIM.step() : endTurn();
    const fs = Object.values(G.factions).filter(f => f.alive && f.civ);
    const on = fs.reduce((s, f) => s + linksOn(f).length, 0);
    const bad = fs.filter(f => SOC_KEYS.some(k => !isFinite(f.civ.soc[k])) || !isFinite(f.civ.legit));
    return { n: fs.length, on, bad: bad.length, year: G.year }; })()`);
  ok('30년 돌려도 값이 깨지지 않는다', t.bad === 0 && t.n > 0, t);
  ok('돌아가는 나라들에서 고리가 실제로 켜진다', t.on > 0, t);
}

console.log(`\n${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
