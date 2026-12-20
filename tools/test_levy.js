#!/usr/bin/env node
// 징병 기준 확인: node tools/test_levy.js
// 플레이어 손 모집·AI·위임(autoTurn)이 같은 취락별 한도와 나라 전체 상한을 쓰는지 본다. 긴 시뮬레이션은 돌리지 않는다.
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
// 세력 하나에 직할 취락 3곳 이상을 주고, 군대를 비우고, 재화를 넉넉히
R(`newGame('miryang', 7); EVENTS.roll = () => {}; checkGameOver = () => {};
  globalThis.prep = fid => {
    const f = G.factions[fid];
    const regs = regionList().filter(r => !r.wild && r.owner && r.owner !== fid).slice(0, 3);
    for (const r of regs) { r.owner = fid; r.pop = 10000; r.levied = 0; r.levyYear = null; }
    for (const r of owned(fid)) { r.levied = 0; r.levyYear = null; r.pop = 10000; }
    for (const a of armiesOf(fid)) delete G.armies[a.id];
    for (const k in f.stock) f.stock[k] = 999; f.labor = 999; f.influence = 999;
    f.stage = 6; f.troops = 0; f.pop = owned(fid).reduce((s, r) => s + r.pop, 0);
    return f;
  };`);
// 1. 손 모집 기준: 취락마다 한도까지 = 여러 취락을 돌면 합이 커진다
ok('manual sum over regions', R(`(() => {
  const f = prep(G.player); let sum = 0, cap = 0;
  for (const r of owned(f.id)) { cap += levyCap(f, r); const res = recruit(f.id, r.id, 'inf', 99999); if (res.ok) sum += armiesAt(r.id, f.id).reduce((s, a) => s + armySize(a), 0); }
  return owned(f.id).length >= 3 && sum > 0 && Math.abs(sum - Math.min(cap, totalPop(f) * levyRate(f) * NATION_LEVY_MUL)) <= cap * 0.15 || { n: owned(f.id).length, sum, cap };
})()`));
// 2. AI: 한 해에 여러 취락에서 모집하고, 300명 상한이 없다
ok('AI recruits from several regions', R(`(() => {
  const f = Object.values(G.factions).find(x => x.alive && !x.isPlayer && !x.commandery); prep(f.id);
  f.personality = 'military'; f.last.netWealth = 10; f.stock.food = 999;
  G.wars = (G.wars || []).filter(w => false);
  AI.army(f);
  const used = owned(f.id).filter(r => r.levyYear === G.year && r.levied > 0).length;
  const got = armiesOf(f.id).reduce((s, a) => s + armySize(a), 0);
  return used >= 2 && got > 300 || { used, got, target: totalPop(f) * levyRate(f) * 0.8 };
})()`));
// 3. AI와 플레이어는 같은 취락 한도: AI가 모집한 취락은 한도를 넘지 않는다
ok('AI respects region cap', R(`(() => {
  const f = Object.values(G.factions).find(x => x.alive && !x.isPlayer && !x.commandery && owned(x.id).some(r => r.levied));
  return owned(f.id).every(r => !r.levied || r.levied <= Math.floor((r.pop + r.levied) * levyRate(f)) + 1);
})()`));
// 4. 위임: 수도 300명이 아니라 손 모집과 같은 여러 취락 효율
ok('autoTurn matches manual efficiency', R(`(() => {
  const f = prep(G.player); f.isPlayer = true; f.last.netWealth = 10; f.stock.food = 999;
  autoOf(f); f.auto.troopPct = 15; f.auto.unit = 'inf'; f.auto.reserve = 0;
  autoTurn(f);
  const used = owned(f.id).filter(r => r.levyYear === G.year && r.levied > 0).length;
  const got = armiesOf(f.id).reduce((s, a) => s + armySize(a), 0);
  return used >= 2 && got > 300 || { used, got };
})()`));
// 5. 나라 전체 상한: 병력이 총인구 × 동원율 × 2를 넘으면 더 모집할 수 없다
ok('nation cap blocks recruit', R(`(() => {
  const f = prep(G.player); const r = owned(f.id)[0];
  createArmy(f.id, r.id, { inf: Math.ceil(totalPop(f) * levyRate(f) * NATION_LEVY_MUL) + 10 });
  const res = recruit(f.id, r.id, 'inf', 100);
  return !res.ok && /나라 전체/.test(res.msg) || res;
})()`));
console.log(`test_levy: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
