// ===== 내정·군사 반자동화 =====
// 플레이어가 손으로 할 수 있는 행동을, 같은 함수·같은 비용으로 대신 해 줄 뿐이다(build·recruit·setResearch·integrate·appointGeneral).
// 그래서 규칙이 AI와 갈라지지 않는다. AI는 ai.js에서 이미 같은 함수를 쓴다.
// 되돌리기 어려운 일(강압·복속·편입·전쟁·법 개정)은 맡기지 않는다.
// 저장: f.auto (아래 autoOf의 기본값). 난수를 쓰지 않는다(시뮬레이션 재현성).

const GOV_FOCUS = {
  eco: { name: '개발', icon: '🌾', desc: '농경지·관개·시장·수공업 위주', w: { farm: 4, irrigation: 3, market: 3, workshop: 2.5, settlement: 2, granary: 1.5, road: 1.5, port: 2, altar: 1, smelter: 1, walls: 0.3 } },
  mil: { name: '군사', icon: '🛡', desc: '성벽·제련·저장 위주', w: { walls: 4, smelter: 3, granary: 2, farm: 2, road: 2, workshop: 1, settlement: 1, irrigation: 1, market: 0.5, altar: 0.5, port: 0.5 } },
  bal: { name: '균형', icon: '⚖', desc: '부족한 것부터 고르게', w: { farm: 3, irrigation: 2, market: 2, workshop: 2, settlement: 2, granary: 1.5, road: 2, walls: 1.5, altar: 1.5, smelter: 1, port: 1.5 } },
};
const RESEARCH_FOCUS = {
  eco: { name: '경제', tag: 'eco', pref: ['agri1', 'route', 'storage', 'irrig', 'market', 'craft', 'tools', 'tradeTech', 'village', 'ship', 'kiln', 'ferment', 'cart', 'extRes'] },
  mil: { name: '군사', tag: 'mil', pref: ['bronze', 'weapons', 'fort', 'org', 'iron', 'drill', 'smelt', 'masonry', 'authority', 'agri1', 'cart'] },
  adm: { name: '통치', tag: 'adm', pref: ['village', 'authority', 'rite', 'writing', 'records', 'admin', 'calendar', 'route', 'market', 'agri1'] },
};

function autoOf(f) {
  if (!f.auto) f.auto = { gov: {}, reserve: 25, rq: [], rFocus: null, troopPct: 0, unit: 'inf', generals: false, reward: false, diplo: false, stage: false, inflKeep: 40, notes: [] };
  return f.auto;
}
// 비축 하한을 지키고도 낼 수 있는가
function affordKeep(f, cost, m, keep) {
  for (const k in cost) {
    const have = k === 'labor' ? f.labor : k === 'inf' ? f.influence : f.stock[k], floor = ['wood', 'stone', 'wealth', 'iron'].includes(k) ? keep : 0;
    if (have - cost[k] * m < floor) return false;
  }
  return true;
}

// ---------- 한 해 ----------
function autoTurn(f) {
  const A = autoOf(f), notes = [];
  // 1. 연구: 대기열 → 연구 방침
  if (!f.research.cur) {
    let started = null;
    while (A.rq.length && !started) {
      const q = A.rq[0];
      if (hasTech(f, q.id)) { A.rq.shift(); continue; }
      const t = TECH_BY[q.id];
      if (!t || !techAvailable(f, t)) break; // 아직 못 하면 기다린다(앞의 것이 열릴 때까지)
      A.rq.shift();
      let r = setResearch(f.id, q.id, q.v);
      if (!r.ok && q.v) r = setResearch(f.id, q.id); // 고른 방식이 막혔으면 사회에 맞는 방식으로
      if (r.ok) started = r.msg;
    }
    if (!started && !f.research.cur && A.rFocus && RESEARCH_FOCUS[A.rFocus]) {
      const RF = RESEARCH_FOCUS[A.rFocus], opts = TECHS.filter(t => techAvailable(f, t));
      const t = RF.pref.map(id => opts.find(o => o.id === id)).find(Boolean) || opts.sort((a, b) => a.cost - b.cost)[0];
      if (t) { const r = setResearch(f.id, t.id, TECH_ROUTES[t.id] ? bestVariant(f, t, RF.tag) || undefined : undefined); if (r.ok) started = r.msg; }
    }
    if (started) notes.push(`🔬 ${started}`);
  }
  // 2. 지방관: 맡긴 직할 취락은 대기열이 비면 방침에 맞는 시설을 하나 짓는다
  const regs = owned(f.id).filter(r => A.gov[r.id] && GOV_FOCUS[A.gov[r.id]]).sort((a, b) => b.pop - a.pop);
  for (const r of regs) {
    if (r.queue.length) continue;
    const W = GOV_FOCUS[A.gov[r.id]].w;
    const ok = Object.keys(W).filter(k => BUILDINGS[k] && buildingAvailable(f, k) && (!BUILDINGS[k].coastal || r.coastal) && (!BUILDINGS[k].river || trOnRiver(r)) && bl(r, k) < maxLevel(f, k) && affordKeep(f, BUILDINGS[k].cost, buildCostMult(r, k), A.reserve));
    if (!ok.length) continue;
    const hungry = (f.last.netFood || 0) < (f.last.cons || 0) * 0.05;
    const k = hungry && ok.includes('farm') ? 'farm' : ok.sort((a, b) => W[b] / (1 + bl(r, b)) - W[a] / (1 + bl(r, a)))[0];
    const res = build(f.id, r.id, k);
    if (res && res.ok) notes.push(`🏗 ${r.name}: ${BUILDINGS[k].name}`);
  }
  // 3. 상비 병력 목표: 인구의 몇 %를 늘 군대로 둔다
  if (A.troopPct > 0 && f.capital && G.regions[f.capital] && G.regions[f.capital].owner === f.id) {
    const target = totalPop(f) * A.troopPct / 100, need = Math.round(target - (f.troops || 0));
    if (need >= 30 && f.stock.food >= 25 && (f.last.netWealth || 0) > 0) {
      const u = UNITS[A.unit] && (!UNITS[A.unit].tech || hasTech(f, UNITS[A.unit].tech)) ? A.unit : 'inf';
      const n = Math.min(300, need), U = UNITS[u];
      if (affordKeep(f, U.cost, n / 100, A.reserve)) {
        const arm = armiesAt(f.capital, f.id).filter(a => !a.dest).sort((a, b) => armySize(b) - armySize(a))[0];
        const res = recruit(f.id, f.capital, u, n, arm && arm.id);
        if (res.ok) notes.push(`⚔ ${res.msg}`);
      }
    }
  }
  // 4. 지휘관: 큰 군대에 임명, 충성이 낮으면 하사품
  if (A.generals || A.reward) for (const a of armiesOf(f.id)) {
    if (A.generals && !cmdOf(a) && armySize(a) >= 150 && (idleChars(f.id).length || f.stock.wealth - 15 >= A.reserve)) { const r = appointGeneral(f.id, a.id); if (r.ok) notes.push(`🎖 ${r.msg}`); }
    const c = cmdOf(a);
    if (A.reward && c && c.loyalty < 35 && f.stock.wealth - 20 >= A.reserve) { const r = rewardCmd(f.id, a.id); if (r.ok) notes.push(`🎁 ${r.msg}`); }
  }
  // 5. 외교적 통합: 영향력이 남으면 가까운 독립 취락에 교역·혼인·사절 (강압·복속·편입은 하지 않는다)
  if (A.diplo && f.influence > A.inflKeep) {
    const d = distFrom(f.id, 2);
    const cands = regionList().filter(r => !r.wild && !r.owner && (!r.subOf || r.subOf === f.id) && d[r.id] > 0)
      .sort((a, b) => (b.infl[f.id] || 0) - (a.infl[f.id] || 0));
    outer: for (const r of cands.slice(0, 6)) for (const act of ['trade', 'marriage', 'envoy']) {
      if (act === 'envoy' && (f.stock.wealth < 30 + A.reserve || (r.op[f.id] || 0) >= 40)) continue; // 이미 호감이 높으면 선물은 아낀다
      if (!integBlock(f.id, r.id, act)) { const res = integrate(f.id, r.id, act); if (res && res.ok !== false) { notes.push(`🤝 ${r.name}: ${INTEG_ACTS[act] ? INTEG_ACTS[act].name : act}`); break outer; } }
    }
  }
  // 6. 정치 단계: 조건을 모두 채우면 올린다 (영향력이 든다)
  if (A.stage) {
    const ch = stageChecks(f);
    if (ch && ch.every(c => c.ok) && f.influence >= STAGES[f.stage + 1].cost) { const r = advanceStage(f.id); if (r && r.ok !== false) notes.push(`🏛 ${STAGES[f.stage].name} 단계로 올라섰다`); }
  }
  A.notes = notes;
  if (notes.length && f.isPlayer) log(`🗂 위임 처리 ${notes.length}건 — ${notes.join(' · ')}`, 'info', null, 'auto');
}
