// ===== HAN 규칙: 취락 통합·세력 외교·정치 단계·기술 =====
// ---------- 취락 통합 (영향권 → 관계 → 복속 → 직접 지배) ----------
const INTEG_ACTS = {
  envoy: { name: '사절·선물', inf: 2, cost: { wealth: 8 }, stage: 0, desc: '호감 +12, 영향력 +8' },
  trade: { name: '교역 관계', inf: 3, stage: 0, desc: '매년 재화 수입, 영향력 +3/년, 호감 상승' },
  marriage: { name: '혼인 동맹', inf: 6, cost: { wealth: 15 }, stage: 0, desc: '호감 +20, 영향력 +12, 매년 영향력 +4' },
  protect: { name: '보호 관계', inf: 5, stage: 1, desc: '다른 세력이 공격하려면 우리와 전쟁해야 한다. 영향력 +3/년' },
  tribute: { name: '조공 관계', inf: 6, stage: 1, desc: '매년 재화 15%·식량 8%를 바친다' },
  subjugate: { name: '복속', inf: 12, stage: 1, desc: '자치를 유지한 채 복속 취락이 된다 (공납 25%, 세력 규모에 포함)' },
  coerce: { name: '무력 시위', inf: 6, stage: 1, desc: '인접·주둔 군대가 수비력의 2.5배 이상이면 즉시 복속 (호감 -20)' },
  annex: { name: '직접 지배 편입', inf: 15, stage: 2, desc: '복속 3년 이상인 취락을 직접 지배로 바꾼다 (행정 부담 증가)' },
  colonize: { name: '개척', cost: { food: 30, wood: 25, wealth: 10, labor: 20 }, stage: 0, desc: '인접한 미개척지에 2년 후 새 취락 건설 (인구 500)' },
  resettle: { name: '사민', cost: { food: 25, wealth: 10, labor: 10 }, stage: 1, desc: '붐비는 우리 취락의 사람들을 옮겨 이 칸에 새 마을(읍락)을 세운다 (수용력 +10%, 식량 +4%) [기록: 고구려·낙랑의 사민]' },
};
// 사민: 사람이 넘치는 직할 취락에서 이 칸으로 사람을 옮긴다 (마을은 저절로도 생기지만 사민으로 앞당길 수 있다)
const RESETTLE = { gap: 3, minPop: 1500, minCrowd: 0.6, share: 0.15, max: 400, maxCrowd: 0.9 };   // [가설]
function resettleSource(fid, rid) { return owned(fid).filter(x => x.id !== rid && x.pop >= RESETTLE.minPop && crowding(x) >= RESETTLE.minCrowd).sort((a, b) => crowding(b) - crowding(a))[0] || null; }
function nearArmyPower(fid, rid) { return armiesOf(fid).filter(a => a.loc === rid || GEO.adj[rid].includes(a.loc)).reduce((s, a) => s + armyStrength(a), 0); }
function settlementDefense(r) { return (r.garrison + leadAid(r).reduce((s, o) => s + o.n, 0)) * 0.9 * TERRAIN[r.terrain].def * (1 + 0.2 * bl(r, 'walls')); }
function integBlock(fid, rid, act) {
  { const nb = northIntegBlock(fid, rid, act); if (nb) return nb; } // 한의 요동군 (north.js)
  const f = G.factions[fid], r = G.regions[rid], A = INTEG_ACTS[act];
  const ti = r.ties[fid] || {}, infl = r.infl[fid] || 0, op = r.op[fid] || 0;
  if (f.stage < A.stage) return `${STAGES[A.stage].name} 단계 필요`;
  if (A.inf && f.influence < A.inf) return `영향력 ${A.inf} 필요`;
  if (A.cost && !canAfford(f, A.cost)) return `필요: ${costText(A.cost)}`;
  const near = controlled(fid).some(x => x.id === rid || GEO.adj[rid].includes(x.id));
  if (act === 'resettle') {
    if (r.owner !== fid) return '직접 지배하는 칸에만 사민할 수 있다';
    if (r.vil.length >= villageCap(r)) return `마을 자리가 없다 (${r.vil.length}/${villageCap(r)})`;
    if (crowding(r) >= RESETTLE.maxCrowd) return '이 칸도 이미 붐빈다';
    if (f.resettleY != null && G.year - f.resettleY < RESETTLE.gap) return `사민을 다시 하려면 ${RESETTLE.gap - (G.year - f.resettleY)}년`;
    if (!resettleSource(fid, rid)) return `옮길 사람이 넘치는 직할 취락이 없다 (인구 ${fmt(RESETTLE.minPop)}·수용력 ${RESETTLE.minCrowd * 100}% 이상)`;
    if (armiesAt(rid).some(a => atWar(fid, a.fid))) return '적군이 있음';
    return null;
  }
  if (act === 'colonize') {
    if (!r.wild) return '미개척지만 개척할 수 있음';
    if (r.colonize) return '이미 개척 중';
    if (!owned(fid).some(x => GEO.adj[rid].includes(x.id))) return '직접 지배 지역과 인접해야 함';
    if (BAL.frontier && r.terrain === 'mountain' && !(hasTech(f, 'tools') && hasTech(f, 'iron'))) return '산지는 쇠 연장(철기와 농기구) 없이 일구기 어렵다';
    if (BAL.frontier && r.terrain === 'forest' && !hasTech(f, 'iron') && !hasTech(f, 'tools')) return '숲은 쇠도끼(철기 또는 농기구) 없이 개간하기 어렵다 [고고: 철제 농공구와 개간]';
    if (BAL.frontier && regionList().some(x => x.colonize && x.colonize.fid === fid)) return '이미 다른 곳을 개척하는 중';
    if (BAL.frontier && f.colonyY != null && G.year - f.colonyY < FRONT.colonyGap) return `개척민을 다시 모으려면 ${FRONT.colonyGap - (G.year - f.colonyY)}년`;
    if (BAL.frontier && !owned(fid).some(x => GEO.adj[rid].includes(x.id) && x.pop >= 1500)) return '이웃한 우리 취락에 사람이 1,500명 이상 있어야 개척민을 보낼 수 있다';
    if (BAL.frontier && r.terrain === 'marsh' && !hasTech(f, 'irrig')) return '습지는 물을 다스리는 기술(관개) 없이 일구기 어렵다';
    if (armiesAt(rid).some(a => atWar(fid, a.fid))) return '적군이 있음';
    return null;
  }
  if (r.wild) return '미개척지';
  if (r.owner) return r.owner === fid ? '이미 직접 지배' : '다른 세력의 직할지';
  if (act === 'annex') {
    if (r.subOf !== fid) return '먼저 복속시켜야 함';
    { const need = BAL.polity && r.founded == null ? 12 : 3; if (G.year - r.subSince < need) return `복속 후 ${need}년 필요 (${need - (G.year - r.subSince)}년 남음)${need > 3 ? ' — 옛 소국은 한 세대쯤 자치를 이어 간다' : ''}`; }
    if (infl < 70) return `영향력(지역) 70 필요 (현재 ${fmt(infl)})`;
    if (op < 20) return `호감 20 필요 (현재 ${fmt(op)})`;
    return null;
  }
  if (r.subOf && r.subOf !== fid) return `${G.factions[r.subOf].name}의 복속 취락`;
  const dist2 = near || controlled(fid).some(x => GEO.adj[x.id].some(n => GEO.adj[rid].includes(n)));
  const prot = protectorOf(r);
  switch (act) {
    case 'envoy': if (!dist2) return '너무 멀다 (2칸 이내)'; break;
    case 'trade': if (!dist2) return '너무 멀다 (2칸 이내)'; if (ti.trade) return '이미 교역 중'; if (op < 5) return `호감 5 필요 (현재 ${fmt(op)})`; break;
    case 'marriage': if (!near) return '인접해야 함'; if (ti.marriage) return '이미 혼인 관계'; if (op < 25) return `호감 25 필요 (현재 ${fmt(op)})`; break;
    case 'protect': if (!near) return '인접해야 함'; if (ti.protect) return '이미 보호 중'; if (prot) return `${G.factions[prot].name}이(가) 보호 중`; if (infl < 25) return `영향력(지역) 25 필요 (현재 ${fmt(infl)})`; if (op < 15) return `호감 15 필요 (현재 ${fmt(op)})`; break;
    case 'tribute': if (!near) return '인접해야 함'; if (ti.tribute || r.subOf) return '이미 종속 관계'; { const need = 35 + Math.round(autonomyOf(r, fid) / 2); if (infl < need) return `영향력(지역) ${need} 필요 (현재 ${fmt(infl)})`; } if (op < 10) return `호감 10 필요 (현재 ${fmt(op)})`; break;
    case 'subjugate': if (!near) return '인접해야 함'; if (r.subOf) return '이미 복속'; if (BAL.polity && subjects(fid).length >= subCap(f)) return `통치 범위가 찼다 (복속 취락 ${subCap(f)}곳까지 — 정치 단계·통치 체계가 오르면 늘어난다)`; if (prot && prot !== fid) return `${G.factions[prot].name}의 보호를 받는 중`; { const need = 55 + autonomyOf(r, fid); if (infl < need) return `영향력(지역) ${need} 필요 (현재 ${fmt(infl)})${need > 55 ? ' — 자율 의지가 강하다' : ''}`; } { const need = (ti.marriage ? 10 : 20) + Math.round(autonomyOf(r, fid) / 3); if (op < need) return `호감 ${need} 필요 (현재 ${fmt(op)})`; } break;
    case 'coerce': { if (r.subOf) return '이미 복속'; if (BAL.polity && subjects(fid).length >= subCap(f)) return `통치 범위가 찼다 (복속 취락 ${subCap(f)}곳까지)`; if (prot && prot !== fid) return `${G.factions[prot].name}의 보호를 받는 중`; const need = settlementDefense(r) * 2.5 * (1 + autonomyOf(r, fid) / 60), have = nearArmyPower(fid, rid); if (have < need) return `주변 군세 ${fmt(have)} / 필요 ${fmt(need)}`; if (op < -40) return '적대감이 너무 큼'; break; }
  }
  return null;
}
function integrate(fid, rid, act) {
  const block = integBlock(fid, rid, act);
  if (block) return { ok: false, msg: block };
  const f = G.factions[fid], r = G.regions[rid], A = INTEG_ACTS[act];
  if (A.inf) f.influence -= A.inf;
  if (A.cost) pay(f, A.cost);
  const ti = r.ties[fid] = r.ties[fid] || {};
  const addI = v => r.infl[fid] = clamp((r.infl[fid] || 0) + v, 0, 100), addO = v => r.op[fid] = clamp((r.op[fid] || 0) + v, -100, 100);
  let msg = '';
  if ((act === 'subjugate' || act === 'coerce') && isChief(r)) f.chiefsJoined = (f.chiefsJoined || 0) + 1; // 맹주를 끌어들임 (형성의 바탕)
  annalUnion(fid, r, act); // 연대기: 독립 취락의 통합 (따르던 취락은 복속 전에 센다)
  switch (act) {
    case 'envoy': addO(12 * (1 - Math.max(0, r.op[fid] || 0) / 150)); addI(8); msg = `${r.name}에 사절과 선물을 보냈다.`; break;
    case 'trade': ti.trade = true; addO(5); addI(5); msg = `${r.name}과(와) 교역을 시작했다.`; break;
    case 'marriage': ti.marriage = true; addO(20); addI(12); msg = `${r.name}의 유력 가문과 혼인 동맹을 맺었다.`; break;
    case 'protect': ti.protect = true; addO(8); addI(6); msg = `${r.name}을(를) 보호하기로 했다.`; break;
    case 'tribute': ti.tribute = true; addO(-5); msg = `${r.name}이(가) 조공을 바치기로 했다.`; break;
    case 'subjugate': followerSway(r, fid, 10); makeSubject(r, fid); addO(-3); msg = `${r.name}이(가) ${f.name}에 복속했다.`; break;
    case 'coerce': followerSway(r, fid, 5); makeSubject(r, fid); addO(-20); msg = `무력 시위에 굴복한 ${r.name}이(가) 복속했다.`; break;
    case 'annex': claim(fid, rid, 50); r.op[fid] = (r.op[fid] || 0); msg = `${r.name}을(를) 직접 지배 지역으로 편입했다.`; break;
    case 'colonize': r.colonize = { fid, left: 2 }; f.colonyY = G.year; msg = `${r.name} 개척을 시작했다. (2년)`; break;
    case 'resettle': { const src = resettleSource(fid, rid), m = Math.round(Math.min(RESETTLE.max, src.pop * RESETTLE.share)); src.pop -= m; r.pop += m; f.resettleY = G.year;
      const v = foundVillage(r, true); if (v) { v.share = clamp(m / r.pop, 0.08, 0.15); v.origin = src.id; landShift(r, 0.03); }
      msg = `${src.name}의 ${fmt(m)}명을 ${r.name}(으)로 옮겨 새 마을${v ? ` '${v.name}'` : ''}을(를) 세웠다 (사민).`;
      if (typeof annal === 'function') annal('migrate', { f: fid, r: rid, t: msg, w: 1 }); break; }
  }
  if (fid === G.player) log(msg, 'good');
  else if (['subjugate', 'coerce', 'annex'].includes(act) && (r.infl[G.player] || 0) > 10) log(`${f.name}: ${msg}`, 'warn');
  return { ok: true, msg };
}
function makeSubject(r, fid) {
  r.subOf = fid; r.subSince = G.year;
  for (const k in r.ties) if (k !== fid) delete r.ties[k];
  const ti = r.ties[fid] = r.ties[fid] || {}; ti.tribute = false; ti.protect = false;
}

// ---------- 세력 간 외교 ----------
const DIPLO = {
  envoy: { name: '외교 사절 파견', inf: 3, cost: { wealth: 8 }, stage: 0 },
  trade: { name: '교역 협정', inf: 5, stage: 0 },
  alliance: { name: '동맹', inf: 15, stage: 1 },
  marriage: { name: '혼인 동맹', inf: 20, cost: { wealth: 15 }, stage: 1 },
  demandTribute: { name: '조공 요구', inf: 10, stage: 2 },
  offerTribute: { name: '조공 바치기', inf: 0, stage: 0 },
  vassalize: { name: '속국화', inf: 25, stage: 4 },
  annex: { name: '속국 병합', inf: 0, stage: 5 },
  access: { name: '통행 허가 요청', inf: 4, stage: 0 },
  war: { name: '전쟁 선포', inf: 10, stage: 0 },
  peace: { name: '휴전·종전 제안', inf: 5, stage: 0 },
  surrender: { name: '항복 요구 (속국화)', inf: 10, stage: 2 },
};
function powerRatio(a, b) { return (G.factions[a].power + 1) / (G.factions[b].power + 1); }
function annexCost(tid) { return 20 * controlled(tid).length; }
function diploBlock(a, b, act) {
  const fa = G.factions[a], r = rel(a, b), D = DIPLO[act];
  if (fa.stage < D.stage) return `${STAGES[D.stage].name} 단계 필요`;
  const infNeed = act === 'annex' ? annexCost(b) : D.inf;
  if (fa.influence < infNeed) return `영향력 ${infNeed} 필요`;
  if (D.cost && !canAfford(fa, D.cost)) return `재화 ${D.cost.wealth} 필요`;
  { const nb = northDiploBlock(a, b, act); if (nb) return nb; } // 군현 (north.js)
  const war = r.war;
  if (act !== 'peace' && act !== 'surrender' && act !== 'war' && war) return '전쟁 중';
  switch (act) {
    case 'trade': if (r.trade) return '이미 교역 중'; if (r.op < 10) return '호감 10 이상'; break;
    case 'access': if (r.access) return '이미 통행 허가'; if (r.war) return '전쟁 중'; break;
    case 'alliance': if (r.alliance) return '이미 동맹'; if (r.op < 40) return '호감 40 이상'; break;
    case 'marriage': if (r.marriage) return '이미 혼인 관계'; if (r.op < 25) return '호감 25 이상'; break;
    case 'demandTribute': if (r.tribute || r.vassal) return '이미 종속 관계'; break;
    case 'offerTribute': if (r.tribute || r.vassal) return '이미 종속 관계'; break;
    case 'vassalize': if (r.vassal) return '이미 속국'; if (r.tribute !== b) return '먼저 조공국이어야 함'; if (r.op < 30) return '호감 30 이상'; break;
    case 'annex': if (r.vassal !== b) return '속국이어야 함'; if (G.year - r.since < 3) return '속국화 후 3년 경과 필요'; if (r.op < 50) return '호감 50 이상'; break;
    case 'war': if (war) return '이미 전쟁 중'; if (r.truce > G.year) return `휴전 중 (${yearStr(r.truce)}까지)`; if (r.vassal === a) return '종주국에 대항 불가 (속국)'; break;
    case 'peace': if (!war) return '전쟁 중이 아님'; break;
    case 'surrender': if (!war) return '전쟁 중이 아님'; break;
    case 'seal': return sealBlock(a, b);
  }
  return null;
}
function aiAccepts(a, b, act) {
  const r = rel(a, b), fb = G.factions[b], ratio = powerRatio(a, b), p = fb.personality;
  switch (act) {
    case 'trade': return r.op >= 10 + (p === 'military' ? 10 : 0);
    case 'access': return !r.war && r.op >= 15;
    case 'alliance': return r.op >= 40 + (p === 'diplo' ? -10 : 0) && rnd() < 0.7;
    case 'marriage': return r.op >= 25 && rnd() < (p === 'diplo' ? 0.8 : 0.55);
    case 'demandTribute': return ratio >= 2.2 - (r.marriage ? 0.5 : 0) - (r.op > 40 ? 0.4 : 0) || (ratio >= 1.5 && r.op >= 60);
    case 'offerTribute': return true;
    case 'vassalize': return ratio >= 2.5 - (r.marriage ? 0.6 : 0) && r.op >= 30;
    case 'annex': return r.op >= 50;
    case 'peace': { const ws = warScore(b, a); return ws < 0 || G.year - r.warStart >= 6 || ratio > 1.4 || fb.warWeary > 50 || fb.stab < 30 || rnd() < 0.15; }
    case 'surrender': return ratio >= 2.5 && warScore(b, a) < 0;
    case 'seal': return aiAcceptSeal(a, b);
  }
  return true;
}
function warScore(fid, vs) { if (typeof WG !== 'undefined' && WG.on) return wgScore(fid, vs); const r = rel(fid, vs); return (r.gain && r.gain[fid] || 0) - (r.gain && r.gain[vs] || 0); }
function doDiplo(a, b, act, forceAccept = false) {
  const block = diploBlock(a, b, act);
  if (block) return { ok: false, msg: block };
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b), D = DIPLO[act];
  fa.influence -= act === 'annex' ? annexCost(b) : D.inf; if (D.cost) pay(fa, D.cost);
  const accept = forceAccept || ['envoy', 'war', 'offerTribute'].includes(act) || aiAccepts(a, b, act);
  if (!accept) {
    r.op -= act === 'demandTribute' ? 15 : 4;
    if (isPlayerRel(a, b)) log(`${fb.name}이(가) ${D.name} 제안을 거절했다.`, 'info');
    return { ok: false, msg: `${fb.name}이(가) ${D.name}을(를) 거절했다.`, refused: true };
  }
  return applyDiplo(a, b, act);
}
function applyDiplo(a, b, act) {
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b);
  let msg = '';
  switch (act) {
    case 'envoy': { const add = Math.round(12 * (1 - Math.max(0, r.op) / 150)); r.op += add; msg = `${fa.name}이(가) ${fb.name}에 사절을 보냈다. 호감 +${add}`; break; }
    case 'access': r.access = true; msg = `${fa.name}과(와) ${fb.name}이(가) 군대 통행을 서로 허가했다.`; break;
    case 'trade': r.trade = true; r.op += 5; msg = `${fa.name}과(와) ${fb.name}이(가) 교역 협정을 맺었다.`; break;
    case 'alliance': r.alliance = true; r.op += 10; msg = `${fa.name}과(와) ${fb.name}이(가) 동맹을 맺었다.`; break;
    case 'marriage': r.marriage = true; r.op += 20; fa.elite += 3; fb.elite += 3; msg = `${fa.name}과(와) ${fb.name}의 지배층이 혼인 동맹을 맺었다.`; break;
    case 'demandTribute': r.tribute = b; r.op -= 5; r.since = G.year; msg = `${fb.name}이(가) ${fa.name}에 조공을 바치기로 했다.`; break;
    case 'offerTribute': r.tribute = a; r.op += 25; r.since = G.year; msg = `${fa.name}이(가) ${fb.name}에 조공을 바치기로 했다.`; break;
    case 'vassalize': r.vassal = b; r.tribute = b; r.since = G.year; msg = `${fb.name}이(가) ${fa.name}의 속국이 되었다.`; break;
    case 'annex': {
      const rs = controlled(b); rs.forEach(x => { if (x.owner === b) { x.owner = a; x.integ = 40; } else x.subOf = a; });
      armiesOf(b).forEach(x => { x.fid = a; x.name = fa.name + ' ' + x.name.split(' ').pop(); });
      Object.values(G.chars || {}).forEach(c => { if (c.fid === b) c.fid = a; }); // 병합된 세력의 지휘관도 넘어온다 (안 하면 다음 해 사라진다)
      fb.alive = false; for (const k in G.rel) if (k.split('|').includes(b)) delete G.rel[k];
      msg = `${fa.name}이(가) ${fb.name}의 취락 ${rs.length}곳을 평화적으로 병합했다!`; break;
    }
    case 'war': declareWar(a, b); msg = `${fa.name}이(가) ${fb.name}에 전쟁을 선포했다!`; break;
    case 'peace': makePeace(a, b); msg = `${fa.name}과(와) ${fb.name}이(가) 휴전하였다. (5년)`; break;
    case 'seal': msg = applySeal(a, b); break;
    case 'surrender': G.peaceHow = '항복'; makePeace(a, b); G.peaceHow = null; r.vassal = b; r.tribute = b; r.since = G.year; r.op = 10; msg = `${fb.name}이(가) 항복하여 ${fa.name}의 속국이 되었다.`; break;
  }
  if (act === 'annex') annalAbsorb(a, b, controlled(a).length); else annalDiplo(a, b, act);
  if (G.rel[relKey(a, b)]) r.op = clamp(r.op, -100, 100);
  if ((isPlayerRel(a, b) && !(act === 'envoy' && a !== G.player)) || ['annex', 'vassalize', 'surrender'].includes(act)) log(msg, a === G.player ? 'good' : (b === G.player ? (['demandTribute', 'war', 'vassalize', 'surrender'].includes(act) ? 'bad' : 'good') : 'info'), a);
  return { ok: true, msg };
}
function declareWar(a, b) {
  const r = rel(a, b), fa = G.factions[a];
  if (r.alliance || r.marriage) { addMod(fa, '맹약 파기', -10, 3); fa.elite -= 10; }
  Object.assign(r, { war: true, trade: false, access: false, alliance: false, marriage: false, tribute: null, vassal: null, op: Math.min(r.op, -60), warStart: G.year, gain: {} });
  if (typeof wgOnWar === 'function') wgOnWar(a, b);   // 전쟁 목적 (wargoal.js)
  annalWarStart(a, b); // 연대기: 전쟁의 배경
  if (!isPlayerRel(a, b)) log(`${fa.name}이(가) ${G.factions[b].name}에 전쟁을 선포했다.`, 'warn');
  else if (b === G.player) log(`⚠ ${fa.name}이(가) 우리에게 전쟁을 선포했다!`, 'bad');
}
function makePeace(a, b) {
  annalWarEnd(a, b, G.peaceHow || '휴전'); // 연대기: 전쟁의 결과와 뒤끝
  if (typeof siegeOnPeace === 'function') siegeOnPeace(a, b);   // 포위도 풀린다 (battlefx.js)
  const r = rel(a, b);
  r.war = false; r.truce = G.year + 5; r.op = Math.max(r.op, -40);
  // 두 세력 사이의 진행 중인 전투를 끝낸다
  for (const fg of Object.values(G.fights || {})) if ([fg.aFid, fg.dFid].includes(a) && [fg.aFid, fg.dFid].includes(b)) { Object.values(G.armies).forEach(x => { if (x.fight === fg.id) x.fight = null; }); delete G.fights[fg.id]; }
  // 상대 영역에 있는 군대는 귀환 경로를 잃으므로 이동 명령 해제
  for (const x of Object.values(G.armies)) if (x.fid === a || x.fid === b) { if (x.dest && !findPath(x.fid, x.loc, x.dest)) { x.dest = null; x.path = []; } }
}

// ---------- 정치 단계 · 기술 · 국가 ----------
function buildingsCount(f) { return owned(f.id).reduce((s, r) => s + Object.values(r.b).reduce((a, b) => a + b, 0), 0); }
function settlementsN(f) { return f.regionsN + f.subsN + 0.5 * vassalsOf(f.id).reduce((s, v) => s + controlled(v).length, 0); }
function totalPop(f) { return f.pop + f.subPop; }
function stageChecks(f) {
  const next = STAGES[f.stage + 1];
  if (!next || next.viaState) return null;
  const q = next.req, out = [];
  if (q.pop) out.push({ t: `인구 ${fmt(q.pop)} 이상 (복속 포함)`, ok: totalPop(f) >= q.pop, v: fmt(totalPop(f)) });
  if (q.settlements) out.push({ t: `통합 취락 ${q.settlements}곳 이상 (직접+복속)`, ok: settlementsN(f) >= q.settlements, v: settlementsN(f) });
  if (q.direct) out.push({ t: `직접 지배 ${q.direct}곳 이상`, ok: f.regionsN >= q.direct, v: f.regionsN });
  if (q.buildings) out.push({ t: `시설 ${q.buildings}개 이상`, ok: buildingsCount(f) >= q.buildings, v: buildingsCount(f) });
  if (q.techs) out.push({ t: `기술 ${q.techs}개 이상`, ok: f.techs.length >= q.techs, v: f.techs.length });
  if (q.tech) out.push({ t: `기술: ${TECH_BY[q.tech].name}`, ok: hasTech(f, q.tech), v: hasTech(f, q.tech) ? '보유' : '없음' });
  if (q.influence) out.push({ t: `영향력 ${q.influence} 이상`, ok: f.influence >= q.influence, v: fmt(f.influence) });
  if (next.id >= 2 && FORM_NEED[next.id]) out.push(formCheck(f, FORM_NEED[next.id])); // 정치적 결속 (polity.js)
  if (q.stateYears) out.push({ t: `국가 선포 후 ${q.stateYears}년`, ok: f.isState && G.year - f.stateYear >= q.stateYears, v: f.isState ? `${G.year - f.stateYear}년` : '-' });
  return out;
}
function advanceStage(fid) {
  const f = G.factions[fid], ch = stageChecks(f);
  if (!ch || ch.some(c => !c.ok)) return { ok: false, msg: '조건을 충족하지 못했습니다.' };
  const cost = STAGES[f.stage + 1].cost;
  if (f.influence < cost) return { ok: false, msg: `영향력 ${cost} 필요` };
  f.influence -= cost; f.stage++;
  annalStage(f, typeof formWhy === 'function' ? formWhy(f) : ''); // 연대기 (annals.js) · 형성의 길 (polity.js)
  log(`${f.name}이(가) '${STAGES[f.stage].name}' 단계로 발전했다.`, f.isPlayer ? 'great' : 'info', fid);
  return { ok: true, msg: `${STAGES[f.stage].name} 단계로 발전! 직접 지배 한도 ${adminCap(f)}, 새 기술·시설·외교가 열렸습니다.` };
}
function stateChecks(f) {
  const q = typeof northStateReq === 'function' ? northStateReq(f) : STATE_REQ;   // 오부의 연맹을 이룬 고구려 계열은 조건이 가볍다 (north.js)
  return [
    { t: `정치 단계: ${STAGES[q.stage].name}`, ok: f.stage >= q.stage, v: STAGES[f.stage].name },
    { t: `통합 취락 ${q.settlements}곳 이상`, ok: settlementsN(f) >= q.settlements, v: settlementsN(f) },
    { t: `인구 ${fmt(q.pop)} 이상 (복속 포함)`, ok: totalPop(f) >= q.pop, v: fmt(totalPop(f)) },
    { t: `영향력 ${q.influence} 이상`, ok: f.influence >= q.influence, v: fmt(f.influence) },
    { t: `통치 체계 (${TECH_BY[q.tech].name})`, ok: hasTech(f, q.tech), v: hasTech(f, q.tech) ? '보유' : '없음' },
    { t: `안정도 ${q.stab} 이상`, ok: f.stab >= q.stab, v: fmt(f.stab) },
    formCheck(f, FORM_NEED.state), // 정치적 결속: 인구·땅만으로는 나라가 서지 않는다 (polity.js)
  ].concat(typeof gogCheck === 'function' ? gogCheck(f) : []);
}
function historicStatus(f, H) {
  const dir = new Set(owned(f.id).map(r => r.id)), all = new Set(controlled(f.id).map(r => r.id));
  const coreOk = H.core ? H.core.every(c => dir.has(c)) : H.coreAny.some(c => dir.has(c));
  const n = H.area.filter(a => all.has(a)).length;
  return { coreOk, n, ok: coreOk && n >= H.need && !G.takenNames.includes(H.name) };
}
function declareState(fid, name, flag) {
  const f = G.factions[fid];
  if (f.isState) return { ok: false, msg: '이미 국가입니다.' };
  if (stateChecks(f).some(c => !c.ok)) return { ok: false, msg: '국가 형성 조건을 충족하지 못했습니다.' };
  name = (name || '').trim();
  if (!name) return { ok: false, msg: '국가 이름을 입력하세요.' };
  if (Object.values(G.factions).some(x => x.alive && x.id !== fid && x.name === name)) return { ok: false, msg: '이미 존재하는 이름입니다.' };
  const H = HISTORIC_STATES.find(h => h.name === name);
  if (H && !historicStatus(f, H).ok) return { ok: false, msg: `'${name}' 건국 조건: ${H.desc}` };
  f.influence -= 50; f.isState = true; f.stateYear = G.year; f.stage = 5; f.oldName = f.name; f.name = name; f.flag = flag; civStateFounded(f, name);
  f.color = f.isPlayer ? (flag.bg === '#f2efe6' ? '#d9a531' : flag.bg) : (flag.bg === '#f2efe6' ? f.color : flag.bg);
  if (H) G.takenNames.push(name);
  addMod(f, '건국', 10, 5);
  armiesOf(fid).forEach(a => a.name = name + ' ' + a.name.split(' ').pop());
  if (typeof stateFounding === 'function') stateFounding(f); annalState(f, f.formPath ? FORM_PATHS[f.formPath].state : ''); // 형성의 길에 따른 건국의 모습 (polity.js) · 연대기
  log(`👑 ${f.oldName}이(가) 국가 '${name}'을(를) 선포했다! (${yearStr(G.year)})`, f.isPlayer ? 'great' : 'warn', fid);
  return { ok: true, msg: `${name} 건국!` };
}
function techState(f, t) {
  if (hasTech(f, t.id)) return 'done';
  if (t.future) return 'future';
  if (t.stage > f.stage) return 'stage';
  if (t.req.some(x => !hasTech(f, x))) return 'req';
  if (techCond(f, t)) return 'cond';
  return 'open';
}
function techAvailable(f, t) { return techState(f, t) === 'open'; }
function setResearch(fid, id, v) {
  const f = G.factions[fid], t = TECH_BY[id];
  if (!t || !techAvailable(f, t)) return { ok: false, msg: '연구할 수 없는 기술입니다.' };
  const vb = varStart(f, t, v); if (vb) return { ok: false, msg: vb };
  f.research.cur = id; const V = f.research.var && TECH_ROUTES[id] && TECH_ROUTES[id][f.research.var];
  return { ok: true, msg: `연구 시작: ${t.name}${V ? ` — ${V.name}` : ''}` };
}
