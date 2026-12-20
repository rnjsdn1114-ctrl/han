#!/usr/bin/env node
// 전쟁 목적·강화 협상 확인: node tools/test_wargoal.js
// 목적 정하기·전쟁 점수·조건 실행·받아들임 판단을 조건을 맞춰 직접 보고, 마지막에 AI끼리 40년만 돌려 강화가 실제로 맺어지는지 본다.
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
ok('wargoal loaded', R(`typeof WG === 'object' && WG.on && typeof wgConclude === 'function'`));
R(`newGame('miryang', 11); EVENTS.roll = () => {}; checkGameOver = () => {};
  globalThis.T = (() => {   // 다른 세력 하나에 땅 셋을 주고, 그 옆 칸을 우리 땅으로 만든다
    const me = G.factions[G.player];
    const foe = Object.values(G.factions).find(f => f.alive && f.id !== me.id && !f.commandery && f.capital);
    const near = GEO.adj[foe.capital].filter(n => !G.regions[n].wild && G.regions[n].owner !== me.id).slice(0, 2);
    near.forEach(n => claim(foe.id, n, 60));
    const edge = near.flatMap(n => GEO.adj[n]).find(n => !G.regions[n].wild && !G.regions[n].owner && n !== foe.capital);
    if (edge) claim(me.id, edge, 60);
    foe.stage = Math.max(foe.stage, 1); me.stage = Math.max(me.stage, 2); calcAll();
    return { me, foe };
  })();
  WG.pick = { k: 'land' }; declareWar(T.me.id, T.foe.id);`);
ok('attacker goal set', R(`(() => { const g = wgOf(T.me.id, T.foe.id).goal; return ['land', 'humble'].includes(g[T.me.id].k) && ['defend', 'reclaim'].includes(g[T.foe.id].k) || g; })()`));
ok('score starts even', R(`wgScore(T.me.id, T.foe.id) === 0 && wgScore(T.foe.id, T.me.id) === 0 || wgScore(T.me.id, T.foe.id)`));
// 점령: 원래 주인을 적고 점수가 오른다, 되찾으면 지운다
R(`globalThis.R1 = owned(T.foe.id).find(r => r.id !== T.foe.capital) || owned(T.foe.id)[0]; occupy(R1, T.me.id, true);`);
ok('occupation scores', R(`wgHeld(T.me.id, T.foe.id).includes(R1.id) && wgScore(T.me.id, T.foe.id) > 0 && wgScore(T.foe.id, T.me.id) === -wgScore(T.me.id, T.foe.id) || [wgHeld(T.me.id, T.foe.id), wgScore(T.me.id, T.foe.id)]`));
ok('return term offered to loser', R(`wgTermsFor(T.foe.id, T.me.id).some(t => t.k === 'ret' && t.rid === R1.id)`));
R(`occupy(R1, T.foe.id, true);`);
ok('recapture clears', R(`!wgHeld(T.me.id, T.foe.id).length && !wgHeld(T.foe.id, T.me.id).length`));
R(`occupy(R1, T.me.id, true);`);
// 싸움: 이긴 쪽이 점수를 얻는다
ok('battle scores', R(`(() => { const s0 = wgScore(T.foe.id, T.me.id); wgBattle({ att: { fid: T.foe.id }, def: { fid: T.me.id }, attWin: true, lossA: 100, lossD: 1200 }); return wgScore(T.foe.id, T.me.id) > s0 || [s0, wgScore(T.foe.id, T.me.id)]; })()`));
// 받아들임: 점수를 크게 넘는 요구는 거절, 백지 강화는 이기는 쪽이 거절할 수 있다
ok('greedy demand refused', R(`(() => { const t = wgTermsFor(T.foe.id, T.me.id).filter(t => t.k !== 'vassal'); T.me.warWeary = 0; T.me.stab = 70; return !wgAccepts(T.foe.id, T.me.id, t); })()`));
ok('build stays inside limit', R(`(() => { const L = wgLimit(T.me.id, T.foe.id), t = wgBuild(T.me.id, T.foe.id, L); return wgValue(t, T.me.id, T.foe.id) <= L || [wgValue(t, T.me.id, T.foe.id), L]; })()`));
ok('vassal needs big win', R(`(() => { const v = wgTermsFor(T.me.id, T.foe.id).find(t => t.k === 'vassal'); return !v || !wgAccepts(T.me.id, T.foe.id, [v]) || wgScore(T.me.id, T.foe.id) >= 60; })()`));
// 조건 실행: 할양된 땅의 주인이 바뀌고, 내준 쪽에 명분이 남고, 휴전이 길어진다
ok('conclude with cede', R(`(() => {
  const t = wgTermsFor(T.me.id, T.foe.id).find(t => t.k === 'cede'); if (!t) return 'no cede term';
  const g = wgOf(T.me.id, T.foe.id).goal[T.me.id]; g.k = 'land'; g.rid = t.rid;
  const p0 = T.me.prestige, res = wgConclude(T.me.id, T.foe.id, [t]);
  const r = rel(T.me.id, T.foe.id);
  return res.ok && !r.war && G.regions[t.rid].owner === T.me.id && T.foe.claims[t.rid] === G.year && r.truce > G.year + 5 && T.me.prestige > p0 && T.me.mods.some(m => /목적 달성/.test(m.name)) || { res, war: r.war, own: G.regions[t.rid].owner, truce: r.truce - G.year };
})()`));
ok('peace annal written', R(`(G.annals && G.annals.list || []).some(e => e.k === 'diplo' && /강화/.test(e.t))`));
// 속국 조건과 실패한 목적
R(`rel(T.me.id, T.foe.id).truce = 0; WG.pick = { k: 'subjugate' }; declareWar(T.me.id, T.foe.id);`);
ok('vassal term applies', R(`(() => { const v = wgTermsFor(T.me.id, T.foe.id).find(t => t.k === 'vassal'); if (!v) return 'no vassal term'; wgConclude(T.me.id, T.foe.id, [v]); const r = rel(T.me.id, T.foe.id); return r.vassal === T.foe.id && !r.war && r.op >= 10 || r; })()`));
R(`const rr = rel(T.me.id, T.foe.id); rr.vassal = null; rr.tribute = null; rr.truce = 0; WG.pick = { k: 'plunder' }; declareWar(T.me.id, T.foe.id);`);
ok('failed goal costs', R(`(() => { wgConclude(T.me.id, T.foe.id, []); return T.me.mods.some(m => /명분 없는 전쟁/.test(m.name)); })()`));
// 플레이어에게 오는 강화안은 대기열로
R(`rel(T.me.id, T.foe.id).truce = 0; declareWar(T.foe.id, T.me.id); G.pending = [];`);
ok('player gets pending peace', R(`(() => { wgPropose(T.foe.id, T.me.id, []); const p = G.pending[0]; return !!p && p.act === 'peace' && Array.isArray(p.terms) && /강화/.test(pendingText(p)); })()`));
ok('player accepts pending', R(`(() => { answerPending(G.pending.shift(), true); return !atWar(T.me.id, T.foe.id); })()`));
// AI끼리 40년: 오류 없이 조건이 붙은 강화가 맺어지는지
R(`newGame('miryang', 5); EVENTS.roll = () => {}; checkGameOver = () => {}; G.factions[G.player].isPlayer = false; G.factions[G.player].personality = 'military';
  for (let i = 0; i < 40; i++) endTurn();`);
const st = R(`(() => { const ps = (G.annals && G.annals.list || []).filter(e => e.k === 'diplo' && /강화|항복/.test(e.t)); return { peace: ps.length, terms: ps.filter(e => /할양|반환|배상|조공|속국|위신/.test(e.t)).length, wars: Object.values(G.rel).filter(r => r.war).length, goals: Object.values(G.rel).filter(r => r.war && r.wg).length }; })()`);
console.log('40년:', JSON.stringify(st));
ok('ai makes peace treaties', st.peace >= 1 || st);
ok('ai treaties carry terms', st.terms >= 1 || st);
ok('every war has goals', st.goals === st.wars || st);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
