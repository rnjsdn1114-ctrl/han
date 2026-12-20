#!/usr/bin/env node
// 북방(js/north.js) 함수 단위 테스트: 낙랑군과 본국의 정세, 지역 기술, 만주 칸, 고구려·부여 사건.
// 시뮬레이션이 아니라 상태를 직접 만들어 규칙 함수만 확인한다. 몇 초면 끝난다.
//   node tools/test_north.js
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
const CMD = `Object.values(G.factions).find(f => f.commandery)`;

console.log('① 본국의 정세');
{
  const R = fresh();
  const a = R(`(() => { const s = G.han; const xs = []; for (let i = 0; i < 30; i++) { G.year = -100 + i; hanYear(); xs.push(G.han); } return { s, min: Math.min(...xs), max: Math.max(...xs) }; })()`);
  ok('처음엔 높다 (85)', a.s === 85, a);
  ok('기원전에는 높은 쪽에서 약하게 흔들린다', a.min > 60 && a.max <= 100, a);
  const b = R(`(() => { G.han = 80; G.hanShock = null; let hit = null; for (let y = 1; y <= 40 && !hit; y++) { G.year = y; const before = G.han; hanYear(); if (G.hanShock) hit = { y, drop: before - G.han }; } return hit; })()`);
  ok('1세기 초에 한 번 크게 흔들릴 수 있다 (씨앗 3)', !b || b.drop > 20, b);
  const c = R(`(() => { G.hanShock = 1; G.han = 80; for (let y = 150; y < 320; y++) { G.year = y; hanYear(); } return G.han; })()`);
  ok('2세기 후반부터는 내려가는 경향', c < 45, c);
  const d = R(`(() => { G.hanShock = 1; G.han = 80; let n = 0; for (let y = 40; y < 140; y++) { G.year = y; hanYear(); } return [hanTarget(100), hanTarget(225), hanTarget(400)]; })()`);
  ok('목표 추세: 80 → 52.5 → 25', d[0] === 80 && d[1] === 52.5 && d[2] === 25, d);
}

console.log('② 본국 지원과 중앙 통제');
{
  const R = fresh();
  const a = R(`(() => { const f = ${CMD}; const w0 = f.stock.wealth; G.han = 90; commanderyYear(f); const hi = f.hanSup.w; f.stock.wealth = w0; G.han = 20; commanderyYear(f); return { hi, lo: f.hanSup.w, cenHi: (G.han = 90, northSum(f, 'central')), cenLo: (G.han = 20, northSum(f, 'central')) }; })()`);
  ok('정세에 비례해 재화가 들어온다', a.hi > a.lo * 3, a);
  ok('지원이 줄면 중앙 통제도 준다', a.cenHi > a.cenLo + 20, a);
  const b = R(`(() => { const f = ${CMD}; for (const a of armiesOf(f.id)) a.units.inf = 10; G.han = 90; commanderyYear(f); return f.hanSup.n; })()`);
  ok('병력이 모자라면 본국 병력이 들어온다', b > 50, b);
}

console.log('③ 먼 땅');
{
  const R = fresh();
  const a = R(`(() => { const f = ${CMD}; const far = owned(f.id).filter(r => cmdFar(f, r) > 0).map(r => r.id); const near = owned(f.id).filter(r => !cmdFar(f, r)).map(r => r.id);
    return { far, near, up: cmdFarUpkeep(f), mul: far.length ? cmdIntegMul(f, G.regions[far[0]]) : null }; })()`);
  ok('치소 둘레 칸은 가까운 땅', a.near.includes('pyongyang') && a.near.includes('sariwon'), a);
  ok('현도는 먼 땅으로 시작한다', a.far.includes('xinbin'), a);
  ok('먼 땅은 유지비가 붙고 통합이 느리다', a.up > 0 && a.mul === 0.5, a);
  const b = R(`(() => { const f = ${CMD}; G.han = 5; let n = 0; for (let i = 0; i < 40 && owned(f.id).some(r => cmdFar(f, r)); i++) commanderyYear(f); const x = G.regions.xinbin; return { owner: x.owner, left: owned(f.id).map(r => r.id) }; })()`);
  ok('정세가 낮으면 변경을 정리한다: 현도가 독립 취락이 된다', b.owner === null && !b.left.includes('xinbin'), b);
  const c = fresh()(`(() => { const f = ${CMD}; G.han = 90; for (let i = 0; i < 40; i++) commanderyYear(f); return owned(f.id).map(r => r.id); })()`);
  ok('정세가 아주 높으면(90) 먼 땅을 버리지 않는다', c.includes('xinbin'), c);
  const d = fresh()(`(() => { const f = ${CMD}; let y = null; for (let i = 0; i < 200 && y == null; i++) { G.han = 80; commanderyYear(f); if (!G.regions.xinbin.owner) y = i; } return { y, haeju: owned(f.id).some(r => r.id === 'haeju') }; })()`);
  ok('정세 80에서도 거둘 것이 적은 현도는 언젠가 버린다 (해주는 남는다)', d.y != null && d.haeju, d);
  const e = fresh()(`(() => { const f = ${CMD}, o = Object.values(G.factions).find(x => x.alive && !x.commandery); o.stage = 5; o.influence = 300; G.han = 80; const hi = ['demandTribute', 'vassalize', 'surrender'].map(a => diploBlock(o.id, f.id, a)); G.han = 20; const lo = diploBlock(o.id, f.id, 'demandTribute'); return { hi, lo }; })()`);
  ok('정세가 높으면 군현은 조공·속국·항복을 받지 않는다', e.hi.every(x => /군현/.test(x || '')) && !/군현/.test(e.lo || ''), e);
}

console.log('④ 인수 하사');
{
  const R = fresh();
  const a = R(`(() => { const f = ${CMD}; const o = Object.values(G.factions).find(x => x.alive && !x.commandery && x.personality === 'diplo');
    const pl = G.factions[G.player]; const bp = diploBlock(pl.id, o.id, 'seal');
    f.influence = 100; const fe0 = o.civ.foreign, pr0 = o.prestige; const r = applyDiplo(f.id, o.id, 'seal');
    return { bp, ok: r.ok, seal: rel(f.id, o.id).seal, trade: rel(f.id, o.id).trade, pr: o.prestige - pr0, fe: o.civ.foreign - fe0, again: diploBlock(f.id, o.id, 'seal'), fsum: northSum(o, 'foreign') }; })()`);
  ok('군현이 아니면 인수를 줄 수 없다', !!a.bp, a);
  ok('받으면 위신·외래 문물·교역이 오른다', a.ok && a.seal && a.trade && a.pr > 0 && a.fe > 0 && a.fsum >= 12, a);
  ok('두 번 주지 않는다', !!a.again, a);
  const b = R(`(() => { const f = ${CMD}; const p = G.factions[G.player]; p.isPlayer = true; G.pending = []; G.han = 90; f.influence = 100;
    for (let i = 0; i < 80 && !G.pending.some(x => x.act === 'seal'); i++) { neighborsOf; commanderyYear(f); }
    const got = G.pending.find(x => x.act === 'seal'); return { got: !!got, contact: contacts(f).map(o => o.id).includes(p.id) || neighborsOf(f.id).includes(p.id), txt: got ? pendingText(got).slice(0, 20) : null }; })()`);
  ok('플레이어에게는 받을지 고르는 제안으로 온다 (이웃일 때)', !b.contact || b.got, b);
}

console.log('⑤ 군 내부 반란');
{
  const R = fresh();
  const a = R(`(() => { const f = ${CMD}; G.han = 10; f.stab = 20; G.year = 100; f.revoltY = null; const n0 = Object.keys(G.factions).length, own0 = owned(f.id).length;
    NORTH.abandonBelow = -1; for (let i = 0; i < 200 && f.revoltY == null; i++) commanderyYear(f); NORTH.abandonBelow = 45;
    const nf = Object.values(G.factions).find(o => o.origin === f.id); return { y: f.revoltY, n: Object.keys(G.factions).length - n0, lost: own0 - owned(f.id).length, name: nf && nf.name, cmd: nf && !!nf.commandery }; })()`);
  ok('정세·안정도가 모두 낮으면 반란이 일어난다', a.y != null && a.n === 1, a);
  ok('낙랑 땅 1~2칸이 새 독립 세력이 된다', a.lost >= 1 && a.lost <= 2 && !a.cmd && !/낙랑/.test(a.name), a);
}

console.log('⑥ 낙랑은 고를 수 없다 · 요동');
{
  const R = fresh();
  const a = R(`(() => { const r = G.regions.liaoyang; G.han = 90; for (let i = 0; i < 10; i++) liaodongYear(); const hi = r.garrison; const b1 = integBlock(G.player, 'liaoyang', 'subjugate'), b2 = integBlock(G.player, 'liaoyang', 'trade');
    G.han = 10; for (let i = 0; i < 20; i++) liaodongYear(); return { hi, lo: r.garrison, b1, b2, b3: integBlock(G.player, 'liaoyang', 'subjugate') }; })()`);
  ok('정세가 높으면 요동 수비가 매우 두텁다', a.hi > 2000 && a.lo < a.hi / 2, a);
  ok('정세가 높으면 요동은 복속·편입을 받지 않는다 (교역은 된다)', /요동군/.test(a.b1 || '') && !/요동군/.test(a.b2 || '') && !/요동군/.test(a.b3 || ''), a);
}

console.log('⑦ 지역 기술');
{
  const R = fresh();
  const a = R(`(() => { const ids = ['maekBow', 'horse', 'sanseong', 'ondol', 'salt', 'lacquer']; const T = ids.map(id => TECH_BY[id]);
    const ok = T.every(t => t && t.region && TECH_COND[t.id] && TECH_BRANCHES[t.br]);
    const p = G.factions[G.player]; // 밀양: 남부 강가
    const condP = Object.fromEntries(ids.map(id => [id, TECH_COND[id](p)]));
    const keep = ids.filter(id => KEEP_IDS.includes(id));
    return { ok, condP, keep, n: TECHS.filter(t => t.region).length }; })()`);
  ok('기술 6개가 TECHS·TECH_COND에 들어 있다', a.ok && a.n === 6, a);
  ok('남부 강가 취락은 북방 기술 조건을 못 채운다', !!a.condP.horse && !!a.condP.ondol && !!a.condP.maekBow, a.condP);
  ok('지역 기술은 잃는 조건이 없다', a.keep.length === 0, a.keep);
  const b = R(`(() => { const f = Object.values(G.factions).find(o => o.capital === 'kanggye'); return { maek: cultureShare(f, 'maek'), bow: TECH_COND.maekBow(f), ondol: TECH_COND.ondol(f), aff: +affMul(f, TECH_BY.maekBow).toFixed(2) }; })()`);
  ok('강계(구려)는 맥궁·쪽구들 조건을 채운다', !b.bow && !b.ondol && b.maek > 0.9, b);
  const c = R(`(() => { const f = Object.values(G.factions).find(o => o.capital === 'gimhae'); const cmd = ${CMD}; const before = TECH_COND.lacquer(f);
    rel(f.id, cmd.id).trade = true; const after = TECH_COND.lacquer(f); return { before, after, salt: TECH_COND.salt(f) }; })()`);
  ok('칠기와 비단: 낙랑과 교역하면 열린다', !!c.before && !c.after, c);
  ok('어염: 바닷가 취락은 조건을 채운다', !c.salt, c);
  const d = R(`(() => { const f = Object.values(G.factions).find(o => o.capital === 'kanggye'); const r = owned(f.id)[0];
    const g0 = climGrowth(r, f), w0 = winterDrain(r, 3, false, f); f.techs.push('ondol'); return { g0, g1: climGrowth(r, f), w0, w1: winterDrain(r, 3, false, f) }; })()`);
  ok('쪽구들은 추운 땅의 인구 증가 손해와 겨울 보급 소모를 줄인다', d.g1 > d.g0 && d.w1 < d.w0 && d.g1 < 1, d);
  const e = R(`(() => { const r = G.regions.kanggye, a = Object.values(G.factions).find(o => o.capital === 'gimhae'), d = Object.values(G.factions).find(o => o.capital === 'kanggye');
    const mk = (fid, u) => ({ id: 'x' + fid + u, fid, units: { inf: 0, arc: 0, cav: 0, [u]: 600 }, morale: 70, supply: 100, exp: 20, fatigue: 0, loc: 'kanggye', cmd: null });
    const run = () => { const xs = []; for (let i = 0; i < 40; i++) { G.rng = 1000 + i; const rep = battle('kanggye', [mk(a.id, 'inf')], [mk(d.id, 'arc')], { rng: rnd }); xs.push(rep.attWin ? 1 : 0); } return xs.reduce((s, x) => s + x, 0); };
    const w0 = run(); d.techs.push('maekBow'); const w1 = run(); d.techs.push('masonry', 'sanseong'); const w2 = run(); return { w0, w1, w2 }; })()`);
  ok('맥궁·산성은 방어를 돕는다 (공격 승리 횟수가 줄어든다)', e.w1 <= e.w0 && e.w2 <= e.w1 && e.w2 < e.w0, e);
}

console.log('⑧ 만주 칸');
{
  const R = fresh();
  const a = R(`(() => { const ids = ['huanren', 'jian', 'xinbin', 'jilin', 'shulan', 'liaoyang']; return { all: ids.every(id => G.regions[id] && GEO.group[id] === 1 && provinceOf(id)),
    cross: ['huanren', 'jian'].map(id => GEO.adj[id].filter(n => !GEO.group[n])), xin: G.regions.xinbin.owner, liao: G.regions.liaoyang.owner, cult: domCulture(G.regions.jilin),
    gog: Object.values(G.factions).some(f => f.capital === 'huanren'), buyeo: Object.values(G.factions).some(f => f.capital === 'jilin'), home: MAP.HOME.map(Math.round) }; })()`);
  ok('6칸이 만주 땅·프로빈스에 들어 있다', a.all, a);
  ok('압록강 건너 한반도 칸과 이웃한다', a.cross[0].length > 0 && a.cross[1].length > 0, a.cross);
  ok('현도는 낙랑군 소속, 요동은 독립 칸', /pyongyang/.test(a.xin || '') && a.liao === null, a);
  ok('부여는 맥 문화(지역 이름만 부여)', a.cult === 'maek', a);
  ok('졸본·부여 세력이 시작한다', a.gog && a.buyeo, a);
}

console.log('⑨ 고구려·부여의 성격');
{
  const R = fresh();
  const a = R(`(() => { const g = Object.values(G.factions).find(f => f.capital === 'huanren'), b = Object.values(G.factions).find(f => f.capital === 'jilin');
    northFxCalc(g); northFxCalc(b); const T = {}; northSoc(b, T);
    return { gog: isGog(g), by: isBuyeo(b), gfx: g.nfx, bfx: b.nfx, local: T.local, food: fx(g, 'food') < fx(b, 'food'), aff: +affMul(g, TECH_BY.maekBow).toFixed(2), affB: +affMul(b, TECH_BY.maekBow).toFixed(2) }; })()`);
  ok('졸본: 식량이 적고 사기가 좋다', a.gog && a.gfx.food < 0 && a.gfx.morale > 0, a);
  ok('부여: 식량이 넉넉하고 지방 유력자의 무게가 크다', a.by && a.bfx.food > 0 && a.local > 0 && a.food, a);
  ok('졸본은 맥궁 친화가 높다', a.aff < a.affB, a);
  const b = R(`(() => { const g = Object.values(G.factions).find(f => f.capital === 'huanren'); const x = G.regions.xinbin; const before = { legit: civOf(g).legit, pr: g.prestige };
    x.owner = g.id; gogYear(g); const once = g.gogHyeondo; const pr1 = g.prestige; gogYear(g); return { once, pr: pr1 - before.pr, again: g.prestige === pr1, mem: (civOf(g).mem || []).some(m => /현도/.test(m.t || m.title || JSON.stringify(m))) }; })()`);
  ok('현도를 몰아냄: 한 번만, 위신·기억이 남는다', b.once != null && b.pr > 0 && b.again && b.mem, b);
  const c = R(`(() => { const g = Object.values(G.factions).find(f => f.capital === 'huanren'); g.stab = 30; g.nabuY = null; const E = EVENT_DEFS.find(e => e.id === 'nabu');
    const w = E.w(g); const r0 = rulerOf(g).name; const m0 = g.mods.length; E.opts[0].fx(g, G.regions[g.capital]); return { w, changed: rulerOf(g).name !== r0 || g.ruler.since === G.year, mods: g.mods.slice(m0).map(m => m.v), w2: E.w(g) }; })()`);
  ok('나부의 왕위 다툼: 안정도가 낮을 때만, 크게 흔들린 뒤 회복', c.w > 0 && c.changed && c.mods.some(v => v < 0) && c.mods.some(v => v > 0) && c.w2 === 0, c);
  const d = R(`(() => { const b = Object.values(G.factions).find(f => f.capital === 'jilin'); const E = EVENT_DEFS.find(e => e.id === 'buyeoFamine');
    const w0 = E.w(b); b.famine = true; const w1 = E.w(b); const c = civOf(b); c.legit = 45; const r0 = rulerOf(b); E.opts[0].fx(b, G.regions[b.capital]); const changed = b.ruler !== r0;
    const g = Object.values(G.factions).find(f => f.capital === 'huanren'); return { w0, w1, changed, legit: c.legit, gw: E.w(g) }; })()`);
  ok('흉년의 허물: 부여에 흉년이 들 때만', d.w0 === 0 && d.w1 > 0 && d.gw === 0, d);
  ok('정당성이 크게 떨어지면 왕이 바뀐다', d.changed, d);
  const e = R(`(() => { const g = Object.values(G.factions).find(f => f.capital === 'huanren'); const o = Object.values(G.factions).find(f => f.capital === 'hamhung');
    // 옥저를 이웃으로 만들고 힘의 차이를 둔다
    g.stage = 3; g.influence = 200; o.power = 1; g.power = 500; const x = GEO.adj.hamhung.map(n => G.regions[n]).find(r => !r.wild && !r.owner); if (x) x.owner = g.id;
    let got = false; for (let i = 0; i < 60 && !got; i++) { gogYear(g); got = rel(g.id, o.id).tribute === o.id; } return { nb: neighborsOf(g.id).includes(o.id), got }; })()`);
  ok('고구려 계열 AI는 해안 세력(옥저)에 어염 공납을 요구한다', e.nb && e.got, e);
}

console.log('⑥ 북방 확장 · 오부의 연맹 · 사민');
{
  const R = fresh();
  const a = R(`(() => { const ids = REGIONS.filter(d => d.north).map(d => d.id); return { n: ids.length, set: ids.filter(i => !G.regions[i].wild).length, adj: ['tonghua', 'meihekou', 'xianping'].map(i => GEO.adj[i].length) }; })()`);
  ok('만주 칸이 6곳에서 17곳으로 (취락 13)', a.n === 17 && a.set === 13 && a.adj.every(x => x > 0), a);
  const b = R(`(() => { const g = Object.values(G.factions).find(f => f.capital === 'huanren'); g.stage = 2;
    const before = gogCheck(g)[0].v, req0 = northStateReq(g).settlements;
    for (const id of ['tonghua', 'meihekou']) { const r = G.regions[id]; if (r.owner && r.owner !== g.id) { r.owner = null; } r.subOf = g.id; r.subSince = G.year; }
    gogFiveYear(g); const y = g.gogFive;
    for (const id of ['jian']) { const r = G.regions[id]; r.owner = null; r.subOf = g.id; }
    gogFiveYear(g);
    G.regions.xianping.owner = null; G.regions.xianping.subOf = g.id;
    const raw = basisRaw(g), r2 = Object.assign({}, raw); northBasis(g, r2);
    return { before, y0: y, y: g.gogFive, req: northStateReq(g), req0, dChiefs: +(r2.chiefs - raw.chiefs).toFixed(2), H: historicStatus(g, HISTORIC_STATES.find(h => h.name === '고구려')).n }; })()`);
  ok('다섯 골짜기 중 3곳으로는 연맹이 맺어지지 않는다', b.y0 == null, b);
  ok('4곳이면 오부의 연맹: 국가 조건이 가벼워진다 (9→6, 3만→1.5만)', b.y != null && b.req.settlements === 6 && b.req.pop === 15000 && b.req0 === 9, b);
  ok('연맹은 맹주·결합 바탕을 올린다', b.dChiefs > 0, b);
  ok('고구려 이름을 북방 칸만으로 채울 수 있다 (5곳)', b.H >= 5, b);
  const c = R(`(() => { const f = G.factions[G.player] || Object.values(G.factions).find(x => x.capital === 'miryang'); f.stage = 2; Object.assign(f.stock, { food: 500, wealth: 500, labor: 500, wood: 500 });
    const src = owned(f.id)[0]; src.pop = Math.round(popCap(src) * 0.85);
    let t = owned(f.id).find(r => r.id !== src.id && r.vil.length < villageCap(r) && crowding(r) < 0.9);
    if (!t) { t = GEO.adj[src.id].map(n => G.regions[n]).find(r => !r.wild && !r.owner); claim(f.id, t.id, 50); t.vil = []; t.pop = 800; }
    const blk = integBlock(f.id, t.id, 'resettle'), v0 = t.vil.length, p0 = src.pop + t.pop; const res = integrate(f.id, t.id, 'resettle'); Object.assign(f.stock, { food: 500, wealth: 500, labor: 500 }); f.labor = 500;
    return { blk, ok: res.ok, v: t.vil.length - v0, keep: src.pop + t.pop === p0, again: integBlock(f.id, t.id, 'resettle'), other: integBlock(f.id, GEO.adj[src.id].find(n => !G.regions[n].owner), 'resettle') }; })()`);
  ok('사민: 붐비는 취락에서 사람을 옮겨 새 마을을 세운다 (인구 보존)', !c.blk && c.ok && c.v === 1 && c.keep, c);
  ok('사민은 3년에 한 번, 직할 칸에만', /년/.test(c.again || '') && /직접/.test(c.other || ''), c);
}

console.log(`\n${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
