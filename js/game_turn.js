// ===== HAN 규칙: 턴 진행·개척·유력 취락·저장 =====
// ---------- 턴 진행 ----------
function endTurn() {
  if (G.over) return;
  G.reportQueue = [];
  calcAll();
  const snap = typeof nationSnap === 'function' && G.player && G.factions[G.player] && G.factions[G.player].alive ? nationSnap(G.factions[G.player]) : null; // 나라의 걸음: 한 해 전
  const fs = Object.values(G.factions).filter(f => f.alive);
  fs.forEach(phaseProduction);               // 1. 식량 및 자원 생산
  phasePopulation(fs);                       // 2. 인구 변화
  fs.forEach(phaseGrowth);                   // 3. 경제 성장 (문화·통합·연구·수비대)
  fs.forEach(phaseConstruction);             // 4. 건설 진행
  phasePolitics(fs);                         // 5. 정치: 영향력·세력권·안정도
  fs.forEach(civYear);                       // 5b. 문명: 사회·법·정책·신앙·문화·발전 경로·기억
  fs.forEach(societyYear);                   // 5b1. 사회의 요구와 응답 (society.js)
  fs.forEach(polityYear);                    // 5b2. 형성의 바탕 (polity.js)
  polityWorld();                             // 5b3. 맹주와 따르는 취락이 소국을 이룬다 (polity.js)
  fs.forEach(dynastyYear);                   // 5c. 결속·우두머리의 나이와 계승 (dynasty.js)
  fs.forEach(gentryYear);                    // 5d. 호족: 자리 다툼과 분열 (dynasty.js)
  fs.forEach(transportYear);                 // 5d1. 교통망: 길 공사·오솔길·AI 길 놓기 (transport.js)
  fs.forEach(techCivYear);                   // 5d2. 기술과 나라: 경험·정착·모습·공명 (techciv.js)
  fs.forEach(techKeepYear);                  // 5e. 기술의 유지 조건과 퇴화 (techkeep.js)
  northYear(fs);                             // 5f. 본국의 정세·낙랑군·요동·북방 세력 (north.js)
  if (typeof warGoalYear === 'function') warGoalYear(); // 5g. 전쟁 목적을 붙든 햇수 (wargoal.js)
  fs.filter(f => !f.isPlayer && f.alive).forEach(f => AI.turn(f)); // 6. AI 행동
  fs.filter(f => f.isPlayer && f.alive).forEach(autoTurn);           // 6b. 플레이어가 맡긴 일 (auto.js, AI와 같은 함수)
  phaseDiplomacy();                          // 7. 외교 처리
  phaseMilitary();                           // 8. 군사: 보급·이동·전투·점령
  EVENTS.roll();                             // 9. 이벤트
  G.year = G.year === -1 ? 1 : G.year + 1;   // 10. 다음 연도
  G.turn++;
  provinceHistoryTick();                     // 12. 10년마다 지역 기록 (무게중심·중심 취락·패권)
  waterYear();                               // 11. 다음 해의 물 (수계별 큰물·가뭄)
  for (const r of regionList()) if (r.occ > 0) r.occ--;
  calcAll();
  for (const f of Object.values(G.factions)) if (f.alive) f.labor = f.last.labor;
  annalsYear();                              // 13a. 연대기: 기근·융성·쇠퇴 (annals.js)
  if (snap) chronicleYear(snap);             // 13. 나라의 걸음: 한 해 결산·성장 기록·이정표 (규칙과 무관)
  checkGameOver();
  saveGame();
}
function phaseProduction(f) {
  const t = calcFaction(f);
  f.stock.food += t.netFood;
  f.stock.wood += t.wood; f.stock.stone += t.stone; f.stock.iron += t.iron + fx(f, 'ironFlat') + (hasTech(f, 'iron') ? 1 : 0);
  f.stock.wealth += t.netWealth;
  if (f.research.cur) f.research.prog += t.rp;
  f.rpWasted = f.research.cur ? 0 : t.rp;
  for (const k in G.rel) {
    const r = G.rel[k]; if (!r.tribute || r.tribute !== f.id) continue;
    const recv = G.factions[k.split('|').find(x => x !== f.id)]; if (!recv || !recv.alive) continue;
    const w = Math.min(Math.max(0, t.wealth * 0.15), Math.max(0, f.stock.wealth)), fd = Math.min(Math.max(0, t.food * 0.08), Math.max(0, f.stock.food)); // 가진 것보다 많이 바치지는 못한다
    f.stock.wealth -= w; f.stock.food -= fd; recv.stock.wealth += w; recv.stock.food += fd;
    // 받는 쪽이 이미 이번 해 생산을 마쳤을 수 있으니 상한을 다시 적용한다 (처리 순서에 따라 999·저장 한도를 넘던 문제)
    if (recv.last && recv.stock.food > recv.last.storage) recv.stock.food = recv.last.storage;
    recv.stock.wealth = Math.min(recv.stock.wealth, 999);
  }
  if (f.stock.food > t.storage) f.stock.food = t.storage;
  for (const k of ['wood', 'stone', 'iron', 'wealth']) f.stock[k] = Math.min(f.stock[k], 999);
}
function phasePopulation(fs) {
  for (const f of fs) {
    const t = f.last, famine = f.stock.food < 0;
    f.famine = famine;
    if (famine) f.stock.food = 0;
    const ratio = clamp(t.netFood / Math.max(1, t.cons), -1, 1);
    for (const r of owned(f.id)) {
      const cap = popCap(r);
      let g = famine ? -0.04 / (1 + 0.5 * bl(r, 'granary')) : (0.006 + 0.03 * Math.max(0, ratio)) * TERRAIN[r.terrain].growth * climGrowth(r, f) * (1 + fx(f, 'growth'));
      if (r.pop > cap) g = Math.min(g, -0.01); else if (g > 0) g *= 1 - r.pop / cap * 0.6;
      r.pop = Math.max(200, r.pop * (1 + g));
    }
  }
  // 독립·복속 취락은 완만하게 성장
  for (const r of regionList()) {
    if (r.wild || r.owner) continue;
    const cap = popCap(r) * 0.75;
    const wk = BAL.frontier ? waterKind(waterOf(r)) : 'normal'; // 독립 취락에는 곳간이 없다: 가뭄·큰물에 바로 준다 [가설]
    r.pop = Math.max(300, r.pop * (1 + (r.pop < cap ? 0.012 * TERRAIN[r.terrain].growth * (1 - r.pop / cap * 0.5) : -0.005) - (wk === 'drought' ? 0.02 : wk === 'flood' ? 0.01 : 0)));
    r.culture = Math.min(6, r.culture + 0.008);
  }
  villageDrift();
  frontierYear();
  settleDrift();
  landDrift();
  waterLand();
}
// 인구가 수용력에 가까운 취락에서 일부가 이주해, 인접한 정착 가능지에 새 독립 취락을 만든다.
// 새 취락은 영토가 아니라 모(母)취락 세력의 영향권으로 시작한다.
function settleDrift() {
  for (const r of shuffle(regionList())) {
    if (r.wild || r.pop < MIGRATE_MIN_POP) continue;
    if (migrationLoad(r) < MIGRATE_AT || rnd() > 0.035 * waterMigrateMul(r) * (r.owner && G.factions[r.owner].civ && G.factions[r.owner].civ.pol.frontier ? 2 : 1)) continue;
    const t = migrationTarget(r);
    if (!t) continue;
    const mig = Math.min(500, r.pop * 0.12);
    r.pop -= mig; t.wild = false; t.pop = mig; t.vil = []; t.culture = Math.max(0.3, r.culture * 0.5); t.garrison = mig * 0.04; t.cg = Object.assign({}, cgOf(r));
    t.founded = G.year; t.origin = r.id; annalMigrate(r, t, mig);
    t.polity = t.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + ' 마을';
    const fid = ctlOf(r);
    if (fid) { const fr = G.factions[fid].civ && G.factions[fid].civ.pol.frontier; t.infl[fid] = fr ? 70 : 45; t.op[fid] = fr ? 50 : 30; }
    if (fid === G.player || (r.infl[G.player] || 0) > 20) log(`🌾 ${r.name}에서 이주한 사람들이 ${t.name}에 새 마을을 일궜다.${fid === G.player ? ' (우리 영향권의 독립 취락)' : ''}`, 'info');
    return;
  }
}
// ---------- 개척의 성패 (3차) ----------
// 새 취락은 늘 살아남지 않는다. 갓 생긴 작은 취락은 가뭄·큰물에, 굶주림과 싸움에 시달린 작은 취락은 버려지고 다시 빈 땅이 된다.
// 사람은 이웃 취락으로 옮겨 간다. 그래서 미개척지는 줄기만 하지 않고, 개척과 후퇴가 오간다 [가설; 고고: 취락 유적의 단절과 재점유].
const FRONT = { colonyGap: 15, hardAge: 25, hardPop: 900, hardP: 0.025, youngAge: 40, youngPop: 700, youngP: 0.08, weakPop: 330, weakP: 0.12, tinyPop: 260, tinyP: 0.15 };
function frontierYear() {
  if (!BAL.frontier) return;
  const caps = new Set(Object.values(G.factions).filter(f => f.alive && f.capital).map(f => f.capital));
  for (const r of regionList()) {
    if (r.wild || caps.has(r.id)) continue;
    const wk = waterKind(waterOf(r)), c = ctlOf(r), f = c && G.factions[c], age = settleAge(r);
    let p = 0, why = '';
    if (isFree(r) && age != null && age < FRONT.youngAge && r.pop < FRONT.youngPop && (wk === 'drought' || wk === 'flood')) { p = FRONT.youngP; why = `갓 일군 땅이 ${wk === 'drought' ? '가뭄' : '큰물'}을 견디지 못했다`; }
    else if (r.owner && age != null && age < 30 && r.pop < 600 && f && (f.famine || wk === 'drought' || wk === 'flood')) { p = FRONT.youngP * 0.75; why = `갓 일군 땅이 ${f.famine ? '굶주림' : wk === 'drought' ? '가뭄' : '큰물'}을 견디지 못했다`; }
    else if (age != null && age < FRONT.hardAge && r.pop < FRONT.hardPop && ['forest', 'mountain', 'marsh'].includes(r.terrain)) { p = FRONT.hardP; why = '거친 땅을 일구던 개척민이 버티지 못하고 돌아갔다'; }
    else if (r.owner && r.pop < FRONT.weakPop && f && (f.famine || r.occ > 0)) { p = FRONT.weakP; why = f.famine ? '굶주림에 사람들이 흩어졌다' : '싸움에 짓밟혀 사람들이 떠났다'; }
    else if (r.pop < FRONT.tinyPop) { p = FRONT.tinyP; why = '사람이 너무 적어 마을을 지키지 못했다'; }
    if (p && rnd() < p) abandonRegion(r, why);
  }
}
function abandonRegion(r, why) {
  annalAbandon(r, why);
  const to = GEO.adj[r.id].map(n => G.regions[n]).filter(x => !x.wild).sort((a, b) => (ctlOf(b) === ctlOf(r) ? 1 : 0) - (ctlOf(a) === ctlOf(r) ? 1 : 0) || crowding(a) - crowding(b))[0];
  if (to) to.pop += Math.round(r.pop * 0.7);
  const was = ctlOf(r);
  Object.assign(r, { wild: true, pop: 0, owner: null, subOf: null, integ: 0, occ: 0, garrison: 0, vil: [], chief: null, lead: null, ties: {}, op: {}, infl: {}, queue: [], colonize: null, founded: null, origin: null, hj: 0, hjOwner: null });
  if (was === G.player) log(`🏚 ${r.name}의 취락이 버려졌다 — ${why}. 다시 빈 땅이 되었다.`, 'bad');
}

function phaseGrowth(f) {
  for (const r of owned(f.id)) {
    r.culture = Math.min(10, r.culture + 0.02 + 0.015 * bl(r, 'market') + 0.02 * bl(r, 'settlement') + 0.02 * bl(r, 'altar'));
    r.commerce = Math.min(3, r.commerce + 0.004);
    r.integ = r.id === f.capital ? 100 : clamp(r.integ + (3 + 2 * bl(r, 'road') + (r.occ > 0 ? -1 : 0)) * (1 + fx(f, 'integ')) * (f.stab < 35 ? 0.4 : 1) * (f.commandery ? cmdIntegMul(f, r) : 1) * (typeof trIntegMul === 'function' ? trIntegMul(f, r) : 1), 0, Math.min(typeof integCeil === 'function' ? integCeil(r) : 100, typeof trCeil === 'function' ? trCeil(r) : 100)); // 호족이 센 칸은 끝까지 통합되지 않는다 (aftermath.js)
  }
  // 연구 완료
  if (f.research.cur) {
    const T = TECH_BY[f.research.cur];
    if (f.research.prog >= techCost(f, T)) {
      f.research.prog -= techCost(f, T); f.techs.push(T.id); f.research.cur = null; annalTech(f, T.id);
      const V = varLearn(f, T.id); techCivLearn(f, T.id);
      if (f.isPlayer) log(`🔬 '${T.name}'${V ? `(${V.name})` : ''} 기술을 습득했다. (${T.desc})`, 'good');
    }
  }
  if (f.stock.wealth < 0) for (const a of armiesOf(f.id)) { for (const u in UNITS) a.units[u] = Math.floor(a.units[u] * 0.92); a.morale -= 15; }
}
function phaseConstruction(f) {
  for (const r of owned(f.id)) {
    for (const q of r.queue) q.left--;
    const done = r.queue.filter(q => q.left <= 0);
    r.queue = r.queue.filter(q => q.left > 0);
    done.forEach(q => { applyBuilding(r, q.k); if (f.isPlayer) log(`🏗 ${r.name}: ${BUILDINGS[q.k].name} 완공 (${r.b[q.k]}단계)`, 'good'); });
  }
}
function phasePolitics(fs) {
  for (const f of fs) f.influence = Math.min(500, f.influence + f.last.inf);
  // 세력권: 지역별 영향력 확산 · 감쇠
  const dists = {}, cul = {}, nearArmy = {};
  for (const f of fs) {
    dists[f.id] = distFrom(f.id, 2);
    const cs = controlled(f.id); cul[f.id] = cs.reduce((s, r) => s + r.culture, 0) / Math.max(1, cs.length);
    nearArmy[f.id] = new Set(); armiesOf(f.id).filter(a => armySize(a) >= 200).forEach(a => { nearArmy[f.id].add(a.loc); GEO.adj[a.loc].forEach(n => nearArmy[f.id].add(n)); });
  }
  for (const r of regionList()) {
    if (r.wild) { if (r.colonize) { const c = r.colonize, f = G.factions[c.fid]; if (!f || !f.alive) r.colonize = null; else if (--c.left <= 0) { r.wild = false; r.pop = 500; r.vil = []; r.culture = 0.5; r.founded = G.year; r.origin = colonySource(r, c.fid); if (BAL.frontier && r.origin) { const src = G.regions[r.origin], n = src.pop >= 2000 ? 400 : 250; src.pop -= n; r.pop = n; } /* 개척민은 모촌에서 나온다 (3차) */ if (r.origin) r.cg = Object.assign({}, cgOf(G.regions[r.origin])); r.polity = r.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + ' 신촌'; r.garrison = 20; claim(c.fid, r.id, 75); annalColony(r, c.fid); if (c.fid === G.player) log(`🏘 ${r.name} 개척 완료: 새 취락이 들어섰다.`, 'good'); } } continue; }
    if (r.owner) continue;
    for (const f of fs) {
      const d = dists[f.id][r.id]; const ti = r.ties[f.id] || {};
      let g = (d === 1 ? 3 + f.stage * 0.4 : d === 2 ? 1 : 0) + (ti.trade ? 3 : 0) + (ti.marriage ? 4 : 0) + (ti.tribute ? 2 : 0) + (ti.protect ? 3 : 0) + (r.subOf === f.id ? 4 : 0);
      if (d !== undefined) g += Math.max(0, cul[f.id] - r.culture) * 1.5;
      if (nearArmy[f.id].has(r.id)) g += 2;
      // 같은 수계를 따라 교류가 쉽다
      const ws = natureOf(r).watershed; if (ws && d === 1 && GEO.adj[r.id].some(n => ctlOf(G.regions[n]) === f.id && natureOf(G.regions[n]).watershed === ws)) g += 1.5;
      g *= 1 + fx(f, 'infl');
      if (g > 0) g *= inflGainMul(r, f); // 독립 맹주를 따르는 취락·다른 문화는 더디게 기운다 (polity.js)
      if (f.stab < 35) g -= 2;
      const cur = r.infl[f.id] || 0;
      const nv = clamp(cur * 0.93 + g, 0, 100);
      if (nv < 0.5) delete r.infl[f.id]; else r.infl[f.id] = nv;
      // 호감 변화
      if (r.op[f.id] !== undefined || g > 0) r.op[f.id] = clamp((r.op[f.id] || 0) * 0.95 + (ti.trade ? 1.5 : 0) + (ti.marriage ? 2.5 : 0) + (ti.protect ? 1 : 0) - (ti.tribute ? 1 : 0) - (r.subOf === f.id ? 0.5 : 0) - (f.stab < 35 && d === 1 ? 2 : 0), -100, 100);
    }
  }
  // 세력 간 호감
  for (const k in G.rel) {
    const r = G.rel[k], [a, b] = k.split('|'), fa = G.factions[a], fb = G.factions[b];
    if (!fa || !fb || !fa.alive || !fb.alive) { delete G.rel[k]; continue; }
    if (r.war) { r.op = Math.min(r.op, -50); continue; }
    r.op = clamp(r.op + (0 - r.op) * 0.04 + (r.trade ? 1.5 : 0) + (r.marriage ? 2.5 : 0) + (r.alliance ? 1 : 0) - (r.tribute ? 0.5 : 0), -100, 100);
  }
  localLeaders();
  fs.forEach(f => { calcFaction(f); phaseStability(f); });
}
// ---------- 유력 취락과 따르는 취락: 독립 세계의 자생 질서 [가설] ----------
// 독립 취락 가운데 이웃 독립 취락들보다 끌림이 1.15배 이상 크고 인구 2,500명 이상인 곳이 '유력 취락'(읍락의 맹주)이 된다.
// 이웃 독립 취락은 가장 끌리는 유력 취락을 따른다. 따르는 취락은 맹주가 공격받으면 수비대의 25%를 보내고,
// 맹주가 복속하면 그 세력에 대한 호감이 오른다. 새로운 정치 체제는 아니며 기존 독립 취락·영향력 규칙 위에서만 움직인다.
const LEAD_RATIO = 1.15, LEAD_MIN_POP = 2500, LEAD_AID = 0.25;
function isFree(r) { return !r.wild && !r.owner && !r.subOf; }
function isChief(r) { return isFree(r) && r.chief != null; }
function followersOf(r) { return isChief(r) ? GEO.adj[r.id].map(n => G.regions[n]).filter(x => x.lead === r.id && isFree(x)) : []; }
function leadAid(r) { return followersOf(r).map(x => ({ r: x, n: Math.round(x.garrison * LEAD_AID) })).filter(o => o.n > 0); }
function localLeaders(quiet) {
  const free = regionList().filter(isFree), pull = {};
  for (const r of free) pull[r.id] = settlementPull(r);
  const cand = new Set(free.filter(r => r.pop >= LEAD_MIN_POP && GEO.adj[r.id].some(n => pull[n] != null) && GEO.adj[r.id].every(n => pull[n] == null || pull[r.id] >= LEAD_RATIO * pull[n])).map(r => r.id));
  const was = new Set(regionList().filter(r => r.chief != null).map(r => r.id));
  for (const r of regionList()) {
    if (!isFree(r) || cand.has(r.id)) { r.lead = null; continue; }
    const ls = GEO.adj[r.id].filter(n => cand.has(n)).sort((a, b) => pull[b] - pull[a]);
    r.lead = ls.length ? ls[0] : null;
  }
  const near = r => !quiet && G.player && ((r.infl[G.player] || 0) > 10 || GEO.adj[r.id].some(n => ctlOf(G.regions[n]) === G.player));
  for (const r of regionList()) {
    const fol = cand.has(r.id) ? GEO.adj[r.id].filter(n => G.regions[n].lead === r.id).length : 0;
    if (fol > 0) { if (r.chief == null) { r.chief = G.year; if (!quiet) annalChief(r, GEO.adj[r.id].filter(n => G.regions[n].lead === r.id)); if (near(r)) log(`🚩 ${r.polity || r.name}이(가) 이웃 독립 취락 ${fol}곳을 이끄는 유력 취락이 되었다.`, 'info'); } }
    else if (r.chief != null) { if (was.has(r.id) && isFree(r) && near(r)) log(`${r.polity || r.name}을(를) 따르던 취락들이 흩어졌다.`, 'info'); r.chief = null; }
  }
}
// 맹주가 복속하면 따르던 취락이 그 세력 쪽으로 기운다
function followerSway(r, fid, op) {
  const fol = followersOf(r); if (!fol.length) return;
  for (const x of fol) { x.op[fid] = clamp((x.op[fid] || 0) + op, -100, 100); x.infl[fid] = Math.min(100, (x.infl[fid] || 0) + op); }
  if (fid === G.player) log(`🚩 ${r.name}을(를) 따르던 ${fol.map(x => x.name).join('·')}의 호감이 올랐다 (+${op}).`, 'good');
}
// 경합 지대: 두 세력의 영향력이 비슷하게 겨루는 독립 취락 (둘 다 20 이상, 차이 10 미만)
function contestOf(r) {
  if (!isFree(r)) return null;
  const t = Object.entries(r.infl).filter(([k, v]) => G.factions[k] && G.factions[k].alive && v >= 20).sort((a, b) => b[1] - a[1]);
  return t.length >= 2 && t[0][1] - t[1][1] < 10 ? [t[0][0], t[1][0], t[0][1], t[1][1]] : null;
}
function phaseDiplomacy() {
  for (const k in G.rel) {
    const r = G.rel[k];
    if (r.vassal && r.op < -20 && rnd() < 0.3) {
      const v = G.factions[r.vassal], o = G.factions[k.split('|').find(x => x !== r.vassal)];
      r.vassal = null; r.tribute = null;
      if (v && o) annal('secede', { f: [v.id, o.id], r: v.capital, t: `${v.name}이(가) ${o.name}의 속국에서 벗어나 독립을 선언했다 — 쌓인 반감.`, c: [idOf(lastOf(o.id, ['war', 'ruler', 'decline'], 15))], w: 2 });
      if (v && o) log(`${v.name}이(가) ${o.name}의 지배에서 벗어나 독립을 선언했다.`, isPlayerRel(v.id, o.id) ? 'bad' : 'info');
    } else if (r.tribute && !r.vassal && r.op < -30 && rnd() < 0.3) r.tribute = null;
  }
  // 복속 취락 이탈 (호감이 매우 낮을 때)
  for (const r of regionList()) if (r.subOf && (r.op[r.subOf] || 0) < -30 && rnd() < 0.25) {
    const f = G.factions[r.subOf]; r.subOf = null; annalSecede(r, f.id, '호감이 바닥나 복속을 거부했다');
    log(`${r.name}이(가) ${f.name}에 대한 복속을 거부하고 독립했다.`, f.isPlayer ? 'bad' : 'info');
  }
}
function phaseMilitary() {
  phaseCommanders();
  // 1) 보급 · 사기 · 소모
  for (const a of Object.values(G.armies)) {
    const f = G.factions[a.fid]; if (!f || !f.alive) { delete G.armies[a.id]; continue; }
    const r = G.regions[a.loc], c = ctlOf(r);
    const friendly = c === a.fid || (c && rel(a.fid, c).alliance);
    // 보급 자체는 계절마다 supplyTick(supply.js)에서 보급선·현지 조달로 정해진다
    // 보급 부족 손실은 계절마다 supplyTick(supply.js)에서 처리한다
    a.morale = clamp(a.morale + (friendly ? 15 : 3) + fx(f, 'morale') * 0.3, 5, armyMoraleCap(a));
    if (armySize(a) < 10) delete G.armies[a.id];
  }
  // 2) 수비대 회복
  for (const r of regionList()) if (!r.wild) {
    const f = r.owner ? G.factions[r.owner] : null;
    const cap = r.pop * 0.05 * (1 + 0.15 * bl(r, 'walls')) * (1 + fx(f, 'garrison'));
    r.garrison += (cap - r.garrison) * 0.3;
  }
  // 3) 계절 이동 · 조우 · 전투 (war.js)
  phaseMovement();
  // 4) 세력 존속 판정 (중심지를 잃어도 다른 취락·군대가 있으면 존속)
  checkFactions();
  for (const f of Object.values(G.factions)) if (f.alive && f.exile > 0 && !owned(f.id).length) {
    f.exile--;
    if (f.exile <= 0) eliminate(f, '유랑 끝에 흩어졌다');
  }
}
function checkGameOver() {
  const p = G.factions[G.player];
  if (!p.alive) {
    // 다음 장: 우리 나라에서 갈라져 나간 나라가 남아 있으면 그 나라로 이어서 다스린다 (dynasty.js 분열)
    const heir = Object.values(G.factions).find(o => o.alive && o.origin === p.id && owned(o.id).length);
    if (heir) { switchPlayer(heir.id); log(`🏛 ${p.name}은(는) 사라졌지만, 갈라져 나갔던 ${heir.name}이(가) 그 뒤를 잇는다.`, 'warn'); return; }
    G.over = { win: false, text: '모든 취락과 군대를 잃고 세력이 소멸했습니다.' };
  }
  else if (regionList().filter(r => !r.wild).every(r => ctlOf(r) === G.player)) G.over = { win: true, text: '한반도의 모든 취락을 하나로 통합했습니다!' };
}

// ---------- 저장 ----------
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); return true; } catch (e) { return false; } }
function loadGame() {
  try {
    const s = localStorage.getItem(SAVE_KEY); if (!s) return false;
    const g = JSON.parse(s); if (g.v !== SAVE_VER || REGIONS.some(d => !g.regions[d.id])) return false; // 지도가 다르면 불러오지 않는다
    G = g; if (G.rng == null) G.rng = Math.floor(Math.random() * 2 ** 31) | 0; for (const r of regionList()) if (!r.vil) r.vil = []; calcAll(); if (!regionList().some(r => r.chief != null)) localLeaders(true); return true;
  } catch (e) { return false; }
}
// v2 → v3: 군대에 붙어 있던 지휘관(이름·지휘)을 독립 인물로 옮기고 전투 상태 필드를 추가
function migrateV2(g) {
  const prev = G; G = g;
  g.v = 3; g.chars = {}; g.nextChar = 1; g.fights = {}; g.season = 0;
  for (const a of Object.values(g.armies)) {
    const old = a.general; delete a.general;
    Object.assign(a, { cmd: null, exp: 20, fatigue: 0, mpc: 0, fight: null });
    if (old) { const c = newChar(a.fid, 0); c.name = old.name; c.mu = c.tac = c.mob = clamp(old.skill * 2, 1, 10); assignCmd(a, c); }
  }
  G = prev; return g;
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
function hasOldSave() { try { return OLD_SAVE_KEYS.some(k => !!localStorage.getItem(k)); } catch (e) { return false; } }
