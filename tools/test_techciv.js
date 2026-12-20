#!/usr/bin/env node
// 기술과 나라(js/techciv.js) 함수 단위 테스트. 시뮬레이션이 아니라 상태를 직접 만들어 규칙 함수만 확인한다. 몇 초면 끝난다.
//   node tools/test_techciv.js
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

console.log('① 친화');
{
  const R = fresh();
  // 철산지를 쥔 군사 나라 vs 바닷가 교역 나라: 같은 기술의 비용 배수가 다르다
  const t = R(`(() => {
    const fs = Object.values(G.factions).filter(f => f.alive && f.civ && owned(f.id).length);
    const a = fs[0], b = fs[1];
    a.civ.char = 'mil'; a.civ.soc.noble = 0.09; a.civ.soc.merchant = 0.005; owned(a.id)[0].iron = true;
    b.civ.char = 'trd'; b.civ.soc.merchant = 0.05; b.civ.soc.noble = 0.03; owned(b.id).forEach(r => r.coastal = true);
    const row = f => Object.fromEntries(['weapons', 'drill', 'route', 'tradeTech', 'craft'].map(id => [id, +affMul(f, TECH_BY[id]).toFixed(2)]));
    return { a: row(a), b: row(b), why: techAffinity(b, TECH_BY.route).why };
  })()`);
  ok('군사 나라가 군사 기술을 더 싸게 배운다', t.a.drill < t.b.drill, t);
  ok('교역 나라가 교역 기술을 더 싸게 배운다', t.b.tradeTech < t.a.tradeTech, t);
  ok('배수가 0.75~1.3 안에 있다', Object.values(t.a).concat(Object.values(t.b)).every(v => v >= 0.75 && v <= 1.3), t);
  ok('친화 요인이 설명된다', t.why.length > 0, t.why);
  const h = R(`(() => { const f = G.factions[G.player]; f.stage = 3; f.techs.push('village', 'authority'); f.civ.foreign = 0;
    const tw = TECH_BY.writing; return { st: techState(f, tw), hard: hardPath(f, tw), iron: techState(f, TECH_BY.iron), cond: techCond(f, TECH_BY.iron) }; })()`);
  ok('사회 조건을 못 채운 문자는 어려운 길(×1.8)로 연구할 수 있다', h.st === 'open' && h.hard === 1.8, h);
  ok('자원 조건(철기)은 잠금을 유지한다', h.iron !== 'open' || !h.cond, h);
}

console.log('② 실천 경험');
{
  const R = fresh();
  const t = R(`(() => {
    const f = G.factions[G.player]; f.techs.push('bronze', 'weapons'); f.research.cur = 'org';
    const before = xpRp(f);
    for (let i = 0; i < 6; i++) { f.tcBattle = 3; techCivYear(f); }
    return { xp: f.xp.mil, before, after: xpRp(f), other: (f.research.cur = 'market', xpRp(f)) };
  })()`);
  ok('전투를 치르면 군사 경험이 쌓인다', t.xp > 10, t);
  ok('군사 기술 연구에 경험이 더해진다', t.after > t.before + 0.5, t);
  ok('다른 갈래 기술에는 일부(25%)만 더해진다', t.other < t.after * 0.5, t);
}

console.log('③ 정착');
{
  const R = fresh();
  const t = R(`(() => {
    const f = G.factions[G.player]; const c = civOf(f);
    f.techs.push('village', 'authority', 'writing', 'records'); f.adopt = { records: 0 };
    c.soc.local = 0.25; c.soc.official = 0.005;
    const slow = adoptSpeed(f, 'records').v;
    const att = techCivAtt(f).local;
    c.soc.local = 0.03; c.soc.official = 0.05;
    const fast = adoptSpeed(f, 'records').v;
    const fx0 = (f.adopt.records = 0, fx(f, 'tax')); f.adopt.records = 100; const fx1 = fx(f, 'tax');
    return { slow, fast, att, fx0, fx1 };
  })()`);
  ok('지방 유력자가 강하면 기록과 호적의 정착이 느리다', t.slow < t.fast * 0.7, t);
  ok('정착 중에는 지방 유력자의 태도가 떨어진다', t.att < 0, t);
  ok('효과는 정착도만큼 나타난다', t.fx1 > t.fx0, t);
  const p = R(`(() => { const f = G.factions[G.player]; f.stock.wealth = 100; f.influence = 50; f.techs.push('village', 'authority', 'writing'); f.adopt = { writing: 10 };
    const r = pushAdopt(f.id, 'writing'); return { ok: r.ok, a: f.adopt.writing, again: pushBlock(f, 'writing') }; })()`);
  ok('밀어붙이면 정착도가 오르고, 곧바로 또 할 수는 없다', p.ok && p.a === 40 && !!p.again, p);
}

console.log('④ 모습');
{
  const R = fresh();
  const t = R(`(() => {
    const fs = Object.values(G.factions).filter(f => f.alive && f.civ && owned(f.id).length);
    const a = fs[0], b = fs[1];
    for (const f of [a, b]) { f.techs.push('bronze', 'iron'); f.adopt = { iron: 45 }; }
    a.civ.char = 'mil'; a.civ.soc.noble = 0.1; b.civ.char = 'agr'; b.civ.soc.farmer = 0.45; b.civ.soc.noble = 0.02;
    techCivYear(a); techCivYear(b); civDirty(a); civDirty(b);
    return { fa: a.techForm.iron, fb: b.techForm.iron, atkA: +fx(a, 'atk').toFixed(3), atkB: +fx(b, 'atk').toFixed(3), foodA: +fx(a, 'food').toFixed(3), foodB: +fx(b, 'food').toFixed(3) };
  })()`);
  ok('군사 나라의 철기는 철제 무기, 농경 나라는 철제 농구로 자리 잡는다', t.fa === 'weapon' && t.fb === 'tool', t);
  ok('같은 철기라도 효과가 다르다', t.atkA > t.atkB && t.foodB > t.foodA, t);
  const p = R(`(() => { const f = G.factions[G.player]; f.techs.push('bronze', 'iron'); f.adopt = { iron: 10 }; f.civ.char = 'agr'; f.civ.soc.farmer = 0.5;
    const s0 = adoptSpeed(f, 'iron').v; pickForm(f.id, 'iron', 'weapon'); const s1 = adoptSpeed(f, 'iron').v; return { s0, s1 }; })()`);
  ok('맞지 않는 모습을 고르면 정착이 느려진다', p.s1 < p.s0, p);
  const m = R(`(() => { const f = G.factions[G.player]; f.techs.push('village', 'rite'); f.techVar = { rite: 'sodo' }; techCivYear(f); return { form: f.techForm && f.techForm.rite, left: f.techVar.rite || null }; })()`);
  ok('예전 저장의 방식(제사 체계)이 모습으로 옮겨진다', m.form === 'sodo' && !m.left, m);
}

console.log('⑤ 파장과 공명');
{
  const R = fresh();
  const t = R(`(() => {
    const f = G.factions[G.player], c = civOf(f);
    f.techs.push('bronze', 'iron', 'agri1', 'irrig'); f.techForm = { iron: 'tool' }; f.adopt = {}; c.pol.agri = G.year;
    const food0 = fx(f, 'food');
    for (let i = 0; i < 8; i++) techCivYear(f);
    civDirty(f);
    return { res: Object.keys(c.res), food0, food1: fx(f, 'food'), mem: c.mem.some(m => m.k === 'res') };
  })()`);
  ok('들판의 곳간: 조건이 8년 이어지면 공명이 형성된다', t.res.includes('granary'), t);
  ok('공명이 효과를 낸다', t.food1 > t.food0, t);
  ok('공명이 역사적 기억에 남는다', t.mem, t);
  const b = R(`(() => { const f = G.factions[G.player], c = civOf(f); c.res = { granary: G.year }; c.resOff = {}; f.techForm = {}; for (let i = 0; i < 3; i++) techCivYear(f); return Object.keys(c.res); })()`);
  ok('조건이 깨지면 몇 해 뒤 흩어진다', !b.includes('granary'), b);
  const s = R(`(() => { const f = G.factions[G.player], T = {}; f.techs.push('bronze', 'iron'); f.techForm = { iron: 'weapon' }; f.adopt = {}; techCivSoc(f, T); const inc = { mil: 0 }; techCivPath(f, inc); return { T, inc }; })()`);
  ok('모습이 사회 집단 목표와 발전 성향을 민다', s.T.noble > 0 && s.inc.mil > 0, s);
  const l = R(`(() => { const f = G.factions[G.player]; f.techs.push('village', 'authority', 'writing', 'records'); f.adopt = { records: 20 }; const a = LAWS.land.opts.registry.req(f); f.adopt.records = 60; return [a, LAWS.land.opts.registry.req(f)]; })()`);
  ok("기록과 호적이 자리 잡으면 토지 소유 '국가 파악'이 열린다", !!l[0] && l[1] === null, l);
}

console.log('AI 몇 해 (예외 확인용, 20년)');
{
  const R = fresh(5);
  const e = R(`(() => { try { for (let i = 0; i < 20; i++) SIM.step(); } catch (e) { return e.stack; } return null; })()`);
  ok('20년 동안 예외 없음', !e, e);
  const d = R(`Object.values(G.factions).filter(f => f.alive && f.xp).length`);
  ok('AI 세력도 경험을 쌓는다', d > 3, d);
}
console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
