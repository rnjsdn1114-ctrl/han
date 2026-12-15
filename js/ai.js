// ===== AI 세력 · 이벤트 =====
const AI = {
  turn(f) {
    if (!f.alive || owned(f.id).length === 0) return;
    this.research(f);
    this.develop(f);
    this.army(f);
    this.diplomacy(f);
    this.war(f);
  },
  research(f) {
    if (f.research.cur) return;
    const opts = TECHS.filter(t => techAvailable(f, t));
    if (!opts.length) return;
    const pref = { military: ['archery', 'iron', 'horse', 'fort'], econ: ['rice', 'pottery', 'irrig', 'tradeNet'], diplo: ['pottery', 'rank', 'writing', 'tradeNet'] }[f.personality] || [];
    const p = opts.filter(t => pref.includes(t.id));
    f.research.cur = (p.length && Math.random() < 0.7 ? pick(p) : opts.sort((a, b) => a.cost - b.cost)[0]).id;
    if (!hasTech(f, 'rank') && f.era >= 2 && opts.some(t => t.id === 'rank') && Math.random() < 0.5) f.research.cur = 'rank';
  },
  develop(f) {
    // 시대 발전, 국가 선포
    const ch = eraChecks(f);
    if (ch && ch.every(c => c.ok) && f.influence >= ERAS[f.era + 1].cost) advanceEra(f.id);
    if (!f.isState && stateChecks(f).every(c => c.ok)) {
      const H = HISTORIC_STATES.find(h => historicStatus(f, h).ok);
      const name = H ? H.name : f.name.replace(/(국|군|부족)$/, '') + '국';
      const flag = H ? { bg: H.color, fg: '#f2efe6', sym: H.sym } : { bg: f.color.startsWith('#') ? f.color : '#555555', fg: '#f2efe6', sym: pick(FLAG_SYMBOLS.slice(0, 9)) };
      declareState(f.id, name === f.name ? name + ' 왕국' : name, flag);
    }
    // 건설
    const weights = {
      econ: { farm: 4, market: 3, workshop: 2, irrigation: 3, settlement: 2, granary: 1, road: 1, smelter: 1, walls: 0.5 },
      military: { farm: 3, walls: 3, smelter: 3, workshop: 1, settlement: 1.5, market: 1, granary: 1, irrigation: 1.5, road: 1 },
      diplo: { farm: 3, market: 3, road: 2, settlement: 2.5, workshop: 1.5, irrigation: 2, granary: 1, walls: 1, smelter: 0.5 },
    }[f.personality];
    const regs = owned(f.id);
    for (let n = 0; n < 2; n++) {
      const r = pick(regs);
      if (r.queue.length >= 2) continue;
      const opts = Object.keys(weights).filter(k => buildingAvailable(f, k) && bl(r, k) + r.queue.filter(q => q.k === k).length < BUILDINGS[k].max && canAfford(f, BUILDINGS[k].cost, buildCostMult(r, k)));
      if (!opts.length) continue;
      // 식량이 부족하면 농업 우선
      if (f.last.netFood < f.last.cons * 0.05 && opts.includes('farm')) { build(f.id, r.id, 'farm'); continue; }
      let tot = opts.reduce((s, k) => s + weights[k], 0), x = Math.random() * tot;
      for (const k of opts) { x -= weights[k]; if (x <= 0) { build(f.id, r.id, k); break; } }
    }
  },
  army(f) {
    const regs = owned(f.id);
    const wars = Object.keys(G.rel).filter(k => G.rel[k].war && k.split('|').includes(f.id)).length;
    const rate = { military: 0.07, econ: 0.04, diplo: 0.045 }[f.personality] * (wars ? 1.6 : 1);
    if (f.troops >= f.pop * rate || f.stock.food < 20) return;
    const front = regs.filter(r => GEO.adj[r.id].some(a => G.regions[a].owner !== f.id));
    const r = pick(front.length ? front : regs);
    const u = hasTech(f, 'horse') && f.stock.iron > 10 && Math.random() < 0.3 ? 'cav' : hasTech(f, 'archery') && Math.random() < 0.4 ? 'arc' : 'inf';
    recruit(f.id, r.id, u, Math.min(300, Math.round(f.pop * rate - f.troops)));
  },
  diplomacy(f) {
    const ns = neighborsOf(f.id);
    if (!ns.length) return;
    const n = pick(ns), r = rel(f.id, n), o = G.factions[n];
    const ratio = powerRatio(f.id, n);
    const toPlayer = o.isPlayer;
    const propose = act => {
      if (diploBlock(f.id, n, act)) return false;
      if (toPlayer) {
        if (G.pending.length >= 3 || G.pending.some(p => p.from === f.id)) return false;
        const D = DIPLO[act]; f.influence -= D.inf; if (D.cost) pay(f, D.cost);
        G.pending.push({ from: f.id, act });
        return true;
      }
      doDiplo(f.id, n, act); return true;
    };
    const P = f.personality;
    if (r.war) return;
    if (P === 'diplo' && Math.random() < 0.5 && f.stock.wealth > 20) { doDiplo(f.id, n, 'envoy'); return; }
    if (Math.random() < 0.25 && propose('trade')) return;
    if (P !== 'military' && Math.random() < 0.15 && propose('marriage')) return;
    if (Math.random() < 0.12 && propose('alliance')) return;
    // 강자는 조공 요구 → 속국화 → 병합
    if (ratio >= 2.2 && Math.random() < 0.15 && propose('demandTribute')) return;
    if (r.tribute === n && Math.random() < 0.2 && propose('vassalize')) return;
    if (r.vassal === n && Math.random() < 0.25 && !toPlayer && !diploBlock(f.id, n, 'annex')) { doDiplo(f.id, n, 'annex'); return; }
    // 약자는 스스로 조공
    if (!toPlayer && ratio < 0.35 && r.op > -20 && Math.random() < 0.1 && !overlordOf(f.id)) { doDiplo(f.id, n, 'offerTribute'); return; }
  },
  war(f) {
    const wars = Object.keys(G.rel).filter(k => G.rel[k].war && k.split('|').includes(f.id));
    // 평화 협상
    for (const k of wars) {
      const e = k.split('|').find(x => x !== f.id), r = G.rel[k];
      const losing = powerRatio(f.id, e) < 0.8 || warScore(f.id, e) < 0;
      if ((losing || G.year - r.warStart > 6) && Math.random() < 0.35) {
        if (G.factions[e].isPlayer) { if (!G.pending.some(p => p.from === f.id)) G.pending.push({ from: f.id, act: 'peace' }); }
        else if (!diploBlock(f.id, e, 'peace')) doDiplo(f.id, e, 'peace');
      }
      // 강하게 이기고 있으면 항복 요구 (AI끼리)
      if (!G.factions[e].isPlayer && !diploBlock(f.id, e, 'surrender') && Math.random() < 0.3) doDiplo(f.id, e, 'surrender');
    }
    // 새 전쟁
    if (!wars.length && f.personality === 'military' && Math.random() < 0.12) {
      const cand = neighborsOf(f.id).filter(n => {
        const r = rel(f.id, n);
        if (r.alliance || r.marriage || r.vassal || r.tribute || r.truce > G.year || r.op > 10) return false;
        if (G.factions[n].isPlayer && G.turn < 10) return false; // 초반 유예
        return powerRatio(f.id, n) >= 1.5;
      });
      if (cand.length) { const t = cand.sort((a, b) => G.factions[a].power - G.factions[b].power)[0]; doDiplo(f.id, t, 'war'); }
    }
    // 군대 운용
    const enemies = new Set(wars.map(k => k.split('|').find(x => x !== f.id)));
    if (G.year === undefined) return;
    const regs = owned(f.id);
    if (!enemies.size) return;
    const m = unitMult(f);
    for (const r of regs) {
      const targets = GEO.adj[r.id].map(x => G.regions[x]).filter(t => enemies.has(t.owner));
      const strength = (r.troops.inf * 1 + r.troops.arc * 0.9 + r.troops.cav * 2) * m;
      if (targets.length) {
        const t = targets.sort((a, b) => troopCount(a) - troopCount(b))[0];
        const D = (troopCount(t) * 1.3 + t.pop * 0.01) * unitMult(G.factions[t.owner]) * TERRAIN[t.terrain].def * (1 + 0.25 * bl(t, 'walls'));
        if (strength * 0.8 > D * 1.2) issueOrder(f.id, r.id, t.id, 0.8);
      } else if (troopCount(r) > 150) {
        // 후방 병력을 전선 쪽으로
        const step = GEO.adj[r.id].map(x => G.regions[x]).filter(x => x.owner === f.id && GEO.adj[x.id].some(y => enemies.has(G.regions[y].owner)));
        if (step.length) issueOrder(f.id, r.id, pick(step).id, 0.6);
      }
    }
  },
};

// 플레이어가 AI 제안에 응답
function answerPending(p, yes) {
  const f = G.factions[p.from];
  if (!f || !f.alive) return;
  const r = rel(p.from, G.player);
  if (!yes) {
    r.op -= p.act === 'demandTribute' ? 10 : 5;
    log(`${f.name}의 ${DIPLO[p.act].name} 제안을 거절했다.`, 'info');
    if (p.act === 'demandTribute' && !r.war && r.truce <= G.year && Math.random() < (f.personality === 'military' ? 0.6 : 0.3)) {
      f.influence += DIPLO.war.inf; doDiplo(p.from, G.player, 'war');
    }
    return;
  }
  applyDiplo(p.from, G.player, p.act);
}
function pendingText(p) {
  const f = G.factions[p.from];
  const t = {
    trade: `${f.name}이(가) 교역 협정을 제안해 왔습니다. 양국 모두 매년 재화를 얻습니다.`,
    alliance: `${f.name}이(가) 동맹을 제안해 왔습니다. 공격받을 때 서로의 방어에 도움이 됩니다.`,
    marriage: `${f.name}이(가) 지배층 간의 혼인을 제안해 왔습니다. 관계가 크게 좋아집니다.`,
    demandTribute: `${f.name}이(가) 조공을 요구합니다! 수락하면 매년 재화 15%와 식량 일부를 바칩니다. 거절하면 전쟁이 날 수 있습니다.`,
    vassalize: `${f.name}이(가) 우리를 속국으로 삼겠다고 합니다. 수락하면 독자적인 국가 선포가 어려워집니다.`,
    peace: `${f.name}이(가) 휴전을 제안해 왔습니다. (5년간 전쟁 불가)`,
  }[p.act];
  return t || `${f.name}의 제안: ${DIPLO[p.act].name}`;
}

// ---------- 이벤트 (선택지) ----------
const EVENT_DEFS = [
  { id: 'harvest', title: '풍년', w: () => 1.2, text: r => `${r.name}에 풍년이 들었다. 곳간이 넘친다.`,
    opts: [{ l: '곡식을 비축한다', d: '식량 +30', fx: (f, r) => { f.stock.food += 30; } },
      { l: '잔치를 열어 하늘에 감사한다', d: '식량 +12, 안정도 +8, 영향력 +5', fx: (f, r) => { f.stock.food += 12; owned(f.id).forEach(x => x.stability += 8); f.influence += 5; } }] },
  { id: 'famine', title: '흉년', w: () => 1.0, text: r => `가뭄으로 ${r.name}의 작황이 좋지 않다. 백성들이 굶주린다.`,
    opts: [{ l: '창고를 열어 구휼한다', d: '식량 -25, 안정도 +4', fx: (f, r) => { f.stock.food -= 25; r.stability += 4; } },
      { l: '그대로 둔다', d: '인구 -4%, 안정도 -10', fx: (f, r) => { r.pop *= 0.96; r.stability -= 10; } }] },
  { id: 'migrants', title: '유이민 유입', w: () => 0.8, text: r => `북쪽에서 전란을 피해 온 유이민 무리가 ${r.name}에 정착을 청한다.`,
    opts: [{ l: '받아들인다', d: '인구 +700, 안정도 -4, 문화 +0.2', fx: (f, r) => { r.pop += 700; r.stability -= 4; r.culture += 0.2; } },
      { l: '돌려보낸다', d: '안정도 +2', fx: (f, r) => { r.stability += 2; } }] },
  { id: 'plague', title: '전염병', w: f => 0.5 + f.pop / 40000, text: r => `${r.name}에 역병이 돌기 시작했다.`,
    opts: [{ l: '마을을 격리한다', d: '재화 -10, 인구 -2%', fx: (f, r) => { f.stock.wealth -= 10; r.pop *= 0.98; } },
      { l: '천군을 불러 제사를 지낸다', d: '식량 -10, 인구 -6%, 문화 +0.3', fx: (f, r) => { f.stock.food -= 10; r.pop *= 0.94; r.culture += 0.3; } }] },
  { id: 'ironTech', title: '새로운 철기 기술', w: f => hasTech(f, 'iron') ? 0.3 : 0.8, text: () => '낙랑 땅에서 온 장인이 단단한 쇠를 다루는 비법을 안다고 한다.',
    opts: [{ l: '장인을 초빙한다', d: '재화 -15, 연구 +12', fx: f => { f.stock.wealth -= 15; f.research.prog += 12; } },
      { l: '관심 없다', d: '변화 없음', fx: () => {} }] },
  { id: 'tradeRoute', title: '교역로 개척', w: f => 0.6, text: r => `상인들이 ${r.name}을(를) 거쳐 가는 새 교역로를 열자고 청한다.`,
    opts: [{ l: '상단을 지원한다', d: '재화 -12, 지역 상업 +0.4', fx: (f, r) => { f.stock.wealth -= 12; r.commerce += 0.4; } },
      { l: '거절한다', d: '변화 없음', fx: () => {} }] },
  { id: 'leader', title: '지도자의 등장', w: () => 0.6, text: r => `${r.name}에서 용맹과 지혜를 겸비한 인물이 이름을 떨치고 있다.`,
    opts: [{ l: '중용한다', d: '영향력 +15, 보병 200명 합류', fx: (f, r) => { f.influence += 15; r.troops.inf += 200; } },
      { l: '경계한다', d: '안정도 +4', fx: (f, r) => { r.stability += 4; } }] },
  { id: 'rebellion', title: '지역 반란', w: f => owned(f.id).some(r => r.stability < 30 && r.id !== f.capital) ? 2.5 : 0, region: f => owned(f.id).filter(r => r.stability < 30 && r.id !== f.capital).sort((a, b) => a.stability - b.stability)[0],
    text: r => `${r.name}의 토착 세력이 들고 일어났다!`,
    opts: [{ l: '무력으로 진압한다', d: '지역 병력 -30%, 안정도 +20', fx: (f, r) => { for (const u in UNITS) r.troops[u] = Math.floor(r.troops[u] * 0.7); r.stability += 20; } },
      { l: '토착 세력과 협상한다', d: '재화 -20, 안정도 +12', fx: (f, r) => { f.stock.wealth -= 20; r.stability += 12; } },
      { l: '방치한다', d: '지역이 독립할 수 있다', fx: (f, r) => { if (Math.random() < 0.6) spawnRebel(r); else r.stability -= 5; } }] },
  { id: 'raid', title: '외적의 침입', w: f => owned(f.id).some(r => r.coastal || GEO.center[r.id][1] < 300) ? 0.7 : 0, region: f => pick(owned(f.id).filter(r => r.coastal || GEO.center[r.id][1] < 300)),
    text: r => r.coastal ? `왜(倭)의 해적선이 ${r.name} 앞바다에 나타났다!` : `말갈 기병이 ${r.name}을(를) 노리고 남하한다!`,
    opts: [{ l: '맞서 싸운다', d: '병력으로 막아낸다 (병력이 적으면 피해)', fx: (f, r) => { const raid = 150 + G.turn * 4; if (troopCount(r) * unitMult(f) > raid) { r.troops.inf = Math.max(0, r.troops.inf - Math.round(raid * 0.3)); f.influence += 8; log('외적을 물리쳤다! 영향력 +8', 'good'); } else { r.pop *= 0.93; f.stock.food -= 15; r.stability -= 10; log('외적에게 약탈당했다.', 'bad'); } } },
      { l: '재물을 주어 돌려보낸다', d: '재화 -20', fx: f => { f.stock.wealth -= 20; } }] },
  { id: 'agriTech', title: '새로운 농업 기술', w: () => 0.6, text: () => '쇠스랑과 보습을 쓰는 새 농법이 전해졌다.',
    opts: [{ l: '널리 보급한다', d: '재화 -15, 모든 지역 농업 생산력 +0.15', fx: f => { f.stock.wealth -= 15; owned(f.id).forEach(x => x.agri += 0.15); } },
      { l: '전통 농법을 지킨다', d: '안정도 +2', fx: f => owned(f.id).forEach(x => x.stability += 2) }] },
  { id: 'festival', title: '제천 행사', w: () => 0.7, text: () => '10월, 하늘에 제사를 올리는 시기가 다가왔다. 백성들이 며칠 밤낮 노래하고 춤추기를 기다린다.',
    opts: [{ l: '성대하게 치른다', d: '식량 -15, 수도 문화 +0.4, 영향력 +8', fx: f => { f.stock.food -= 15; G.regions[f.capital].culture += 0.4; f.influence += 8; } },
      { l: '간소하게 치른다', d: '안정도 +2', fx: f => owned(f.id).forEach(x => x.stability += 2) }] },
  { id: 'popBoom', title: '인구 증가', w: f => f.last.netFood > 5 ? 0.6 : 0, text: r => `${r.name}의 마을마다 아이 울음소리가 끊이지 않는다.`,
    opts: [{ l: '새 마을을 개척한다', d: '인구 +5%, 목재 -8', fx: (f, r) => { r.pop *= 1.05; f.stock.wood -= 8; } },
      { l: '좋은 일이다', d: '인구 +2%', fx: (f, r) => { r.pop *= 1.02; } }] },
];
function spawnRebel(r) {
  const old = G.factions[r.owner];
  const id = 'f_reb_' + r.id + '_' + G.turn;
  const f = newFaction(id, r.polity + ' 반란군', factionColor(Object.keys(G.factions).length + 7), r.id, 'military');
  f.era = Math.max(0, old.era - 1); f.techs = old.techs.filter(t => TECHS.find(x => x.id === t).era <= f.era);
  G.factions[id] = f;
  r.owner = id; r.stability = 50; r.troops.inf += Math.round(r.pop * 0.05); r.queue = [];
  rel(id, old.id).op = -60;
  log(`🔥 ${r.name}이(가) 반란을 일으켜 ${old.name}에서 떨어져 나갔다!`, old.isPlayer ? 'bad' : 'info');
  calcFaction(f); calcFaction(old);
}
const EVENTS = {
  roll() {
    const f = G.factions[G.player];
    if (!f.alive || Math.random() > 0.45) return;
    const ws = EVENT_DEFS.map(e => Math.max(0, e.w(f)));
    let x = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ws.length; i++) {
      x -= ws[i];
      if (x <= 0) {
        const E = EVENT_DEFS[i], r = E.region ? E.region(f) : pick(owned(f.id));
        if (!r) return;
        G.events = G.events || [];
        G.events.push({ id: E.id, rid: r.id });
        return;
      }
    }
  },
  resolve(ev, optIdx) {
    const E = EVENT_DEFS.find(e => e.id === ev.id), f = G.factions[G.player], r = G.regions[ev.rid];
    if (!E || !r || r.owner !== G.player) return;
    E.opts[optIdx].fx(f, r);
    owned(f.id).forEach(x => x.stability = clamp(x.stability, 0, 100));
    log(`📜 ${E.title}: ${E.opts[optIdx].l}`, 'info');
  },
};
