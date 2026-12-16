// HAN AI끼리 시뮬레이션 (브라우저 없이 Node로 규칙 코드만 돌린다)
// 사용법: node tools/sim.js [햇수=200] [판 수=5] [시작 취락=miryang]
//   ALLMIL=1  모든 세력을 군사 성향으로 (전투 코드 스트레스 시험)
//   PASSIVE=1 플레이어 세력은 아무것도 하지 않는다 (기본은 플레이어 자리도 AI가 맡는다)
// 출력: 오류(예외)와 상태 이상(NaN·죽은 세력의 땅 등), 25년마다 상위 5개 세력, 10년마다 지표 평균
// 판마다 난수 씨앗이 고정되어 같은 코드면 같은 결과가 나온다.
const fs = require('fs'), vm = require('vm'), path = require('path');
const repo = path.join(__dirname, '..');
const [YEARS = '200', SEEDS = '5', START = 'miryang'] = process.argv.slice(2);
const files = ['data','geo','game','war','supply','nature','province','command','civ','chronicle','ai'];
const src = files.map(f => fs.readFileSync(path.join(repo, 'js', f + '.js'), 'utf8')).join('\n;\n');
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const driver = `
;(function(){
  newGame(START);
  const p = G.factions[G.player]; if (!globalThis.PASSIVE) { p.isPlayer = false; p.personality = 'econ'; } if (globalThis.ALLMIL) for (const f of Object.values(G.factions)) if (!f.commandery) f.personality = 'military';
})();
globalThis.__ev = [];
for (const nm of ['declareWar','makePeace','occupy','eliminate','advanceStage','declareState','recordBattle']) {
  const orig = globalThis[nm];
  globalThis[nm] = function(...a) { __ev.push({ y: G.year, t: nm, a: a.map(x => typeof x === 'object' && x ? (x.id || x.name || '') : x).slice(0,3) }); return orig.apply(this, a); };
}
{ const ol = log; globalThis.log = function(text, ...r) { if (/독립했다|반기를|떨어져 나가/.test(text)) __ev.push({ y: G.year, t: 'secede' }); return ol(text, ...r); }; }
globalThis.__G = () => G;
globalThis.__step = () => { try { G.over = null; endTurn(); G.over = null;
  for (const ev of G.events.splice(0)) EVENTS.resolve(ev, Math.floor(Math.random() * EVENT_DEFS.find(e => e.id === ev.id).opts.length));
  for (const pd of G.pending.splice(0)) answerPending(pd, Math.random() < 0.5);
  return null; } catch (e) { return e; } };
globalThis.__check = () => {
  const bad = [];
  const walk = (o, pth, d) => { if (d > 4 || o == null) return; for (const k in o) { const v = o[k]; if (typeof v === 'number' && !Number.isFinite(v)) bad.push(pth + '.' + k + '=' + v); else if (typeof v === 'object') walk(v, pth + '.' + k, d + 1); } };
  for (const f of Object.values(G.factions)) { walk(f, f.id, 0); if (f.alive) { for (const k in f.stock) if (f.stock[k] < -1) bad.push(f.id + ' neg stock ' + k + '=' + Math.round(f.stock[k])); if (f.influence < -1) bad.push(f.id + ' neg infl ' + Math.round(f.influence)); } }
  for (const r of Object.values(G.regions)) { walk(r, r.id, 0);
    if (r.owner && !(G.factions[r.owner] && G.factions[r.owner].alive)) bad.push(r.id + ' owner dead ' + r.owner);
    if (r.subOf && !(G.factions[r.subOf] && G.factions[r.subOf].alive)) bad.push(r.id + ' subOf dead ' + r.subOf);
    if (r.owner && r.subOf) bad.push(r.id + ' both owner&subOf');
    if (r.wild && (r.owner || r.subOf)) bad.push(r.id + ' wild but owned');
  }
  for (const a of Object.values(G.armies)) { walk(a, a.id, 0);
    if (!G.factions[a.fid] || !G.factions[a.fid].alive) bad.push(a.id + ' army of dead ' + a.fid);
    if (!G.regions[a.loc]) bad.push(a.id + ' bad loc ' + a.loc);
    for (const u in a.units) if (a.units[u] < 0) bad.push(a.id + ' neg units ' + u);
  }
  for (const c of Object.values(G.chars || {})) if (c.army && !G.armies[c.army]) bad.push('char ' + c.id + ' points to missing army ' + c.army);
  return bad;
};
globalThis.__agg = () => {
  const fs = Object.values(G.factions).filter(f => f.alive && !f.commandery && owned(f.id).length);
  const med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
  const pct = c => Math.round(100 * fs.filter(c).length / Math.max(1, fs.length));
  let wars = 0; for (const k in G.rel) if (G.rel[k].war) wars++;
  return { y: G.year, n: fs.length, stabMed: Math.round(med(fs.map(f => f.stab))), stab95: pct(f => f.stab >= 95), stabLt40: pct(f => f.stab < 40), wCap: pct(f => f.stock.wealth >= 990), iCap: pct(f => f.influence >= 495), techMed: med(fs.map(f => f.techs.length)), foodFull: pct(f => f.stock.food >= f.last.storage * 0.98), famine: pct(f => f.famine), wars, stageMed: med(fs.map(f => f.stage)), states: fs.filter(f => f.isState).length, rpMed: Math.round(med(fs.map(f => f.last.rp))), regMax: Math.max(...fs.map(f => owned(f.id).length)), overCap: pct(f => owned(f.id).length > adminCap(f)) };
};
globalThis.__api = { regionList, owned, controlled, armiesOf, armySize, warsOf, vassalsOf, totalPop };
`;
const out = [];
for (let s = 1; s <= +SEEDS; s++) {
  const errs = {}, seen = {}, agg = [];
  const ctx = { PASSIVE: !!process.env.PASSIVE, ALLMIL: !!process.env.ALLMIL, console, Math: Object.create(Math), START, localStorage: { getItem(){return null}, setItem(){} }, document: { createElementNS(){ return { setAttribute(){}, appendChild(){}, style:{} }; } }, window: { addEventListener(){} }, setTimeout, structuredClone };
  ctx.Math.random = mulberry(s * 7919);
  Object.setPrototypeOf(ctx.Math, Math);
  vm.createContext(ctx);
  try { vm.runInContext(src + driver, ctx, { filename: 'han.js' }); } catch (e) { console.log('LOAD ERR', e.stack); process.exit(1); }
  const hist = [];
  for (let y = 0; y < +YEARS; y++) {
    const e = ctx.__step();
    if (e) { const k = (e.stack || String(e)).split('\n').slice(0, 3).join(' | '); errs[k] = (errs[k] || 0) + 1; if (errs[k] === 1) console.log(`seed ${s} y${y} ERR`, e.stack.split('\n').slice(0,6).join('\n')); }
    const G = ctx.__G();
    const bad = ctx.__check(); for (const b of bad) { const k = b.replace(/[0-9.\-]+/g,'#'); if (!seen[k]) { seen[k] = 1; console.log(`seed ${s} ${G.year} CHECK`, b); } }
    if (y % 10 === 9) agg.push(ctx.__agg());
    if (y % 25 === 24 || y === +YEARS - 1) {
      const A = ctx.__api;
      const alive = Object.values(G.factions).filter(f => f.alive);
      hist.push({ y: G.year, alive: alive.length, top: alive.map(f => ({ n: f.name, p: f.personality, st: f.stage, s: f.isState ? 1 : 0, reg: A.owned(f.id).length, sub: A.controlled(f.id).length - A.owned(f.id).length, pop: Math.round(A.totalPop(f)), stab: Math.round(f.stab), food: Math.round(f.stock.food), wl: Math.round(f.stock.wealth), arm: A.armiesOf(f.id).reduce((t, a) => t + A.armySize(a), 0), wars: A.warsOf(f.id).length, tech: f.techs.length })).sort((a, b) => b.pop - a.pop) });
    }
    if (G.over) break;
  }
  out.push({ seed: s, errs, hist, ev: ctx.__ev, agg });
}
for (const r of out) {
  console.log(`=== seed ${r.seed}  errors: ${Object.values(r.errs).reduce((a,b)=>a+b,0)}`);
  const by = {}; for (const e of r.ev) { const d = Math.floor((e.y + 100) / 25) * 25 - 100; by[d] = by[d] || {}; by[d][e.t] = (by[d][e.t] || 0) + 1; }
  for (const d in by) console.log('  events', d, JSON.stringify(by[d]));
  for (const h of r.hist) console.log(`${h.y} alive=${h.alive} | ` + h.top.slice(0, 5).map(t => `${t.n}(${t.p[0]}) st${t.st}${t.s?'S':''} r${t.reg}+${t.sub} pop${t.pop} stab${t.stab} f${t.food} w${t.wl} arm${t.arm} war${t.wars} tc${t.tech}`).join(' ; '));
}

// aggregate across seeds
const keys = Object.keys(out[0].agg[0]);
console.log('\nAGG (mean across seeds)'); console.log(keys.join('\t'));
for (let i = 0; i < out[0].agg.length; i++) console.log(keys.map(k => { const v = out.filter(o => o.agg[i]).map(o => o.agg[i][k]); return k === 'y' ? v[0] : (v.reduce((a, b) => a + b, 0) / v.length).toFixed(k === 'stageMed' || k==='techMed' ? 1 : 0); }).join('\t'));
