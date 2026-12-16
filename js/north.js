// ===== 북방: 낙랑군과 본국의 정세, 만주의 세력 (docs/DECISIONS_north.md, docs/RESEARCH_north.md) =====
// 1) 낙랑군은 본국(한)의 사정에 매인 군현이다. 본국의 정세 G.han(0~100)이 지원·통제·변경 유지를 좌우한다.
// 2) 고구려 계열(졸본·국내 중심)과 부여 계열(부여 칸 중심)은 새 정치 체제가 아니라 사건과 보정으로 성격을 낸다.
// 기존 시스템에는 작은 연결만 둔다: fx(f.nfx), civYear(northSum·northSoc), calcFaction(먼 땅 유지비), phaseGrowth(먼 땅 통합),
// integBlock(요동), DIPLO.seal(인수 하사), EVENT_DEFS(사건). 난수는 모두 rnd()/rand()/pick(). 수치는 모두 [가설] 초안이다.
// 저장: G.han, G.hanShock, G.hanHist / f.hanSup, f.revoltY, f.nfx, f.gogHyeondo, f.nabuY / rel.seal

const NORTH = {
  hanStart: 85, hanHigh: 80, hanLow: 25, hanPull: 0.08, hanNoise: 3,
  shockFrom: 1, shockTo: 40, shockP: 0.04, shockAmt: [30, 45],   // 1세기 초 한 번: 왕망의 혼란 [기록]
  declineFrom: 150, declineTo: 300,                               // 2세기 후반부터 내려가는 경향 [기록: 후한 말의 혼란]
  supWealth: 0.12, supTroops: 1.5, supRate: 0.07,                  // 본국 지원: 정세 1당 재화 0.12, 병력 1.5명 (목표 병력 = 인구 × 7% × 정세/80)
  farDist: 2, farUpkeep: 1.2, farInteg: 0.5,                       // 치소에서 2칸 이상: 칸마다 (거리−1) × 1.2 재화, 통합 속도 절반
  abandonBelow: 45,                                                // 변경 정리: 정세가 이보다 낮으면 먼 땅을 버린다
  revoltHan: 40, revoltStab: 45, revoltP: 0.05, revoltCool: 25,    // 군 내부 반란
  sealHan: 35, sealP: 0.2,                                         // 인수 하사
  liaoHan: 40, liaoGar: 25,                                        // 요동: 정세가 높으면 차지하기 매우 어렵다
};
const GOG_CORE = ['huanren', 'jian'];      // 졸본·국내
const BUYEO_CORE = ['jilin'];              // 부여
const isGog = f => !!(f && f.alive && f.capital && GOG_CORE.includes(f.capital) && !f.commandery);
const isBuyeo = f => !!(f && f.alive && f.capital && BUYEO_CORE.includes(f.capital) && !f.commandery);

// ---------- 본국의 정세 ----------
function hanTarget(y) {
  if (y < NORTH.declineFrom) return NORTH.hanHigh;
  if (y >= NORTH.declineTo) return NORTH.hanLow;
  return NORTH.hanHigh - (NORTH.hanHigh - NORTH.hanLow) * (y - NORTH.declineFrom) / (NORTH.declineTo - NORTH.declineFrom);
}
function hanText(v) {
  if (v == null) v = G.han;
  return v >= 70 ? '안정 — 본국의 지원이 넉넉하다' : v >= 45 ? '흔들림 — 지원이 줄고 있다' : v >= 25 ? '혼란 — 변경을 지킬 힘이 모자란다' : '붕괴 — 군현이 홀로 남았다';
}
function hanYear() {
  if (G.han == null) G.han = NORTH.hanStart;
  let v = G.han + (hanTarget(G.year) - G.han) * NORTH.hanPull + rand(-NORTH.hanNoise, NORTH.hanNoise);
  if (!G.hanShock && G.year >= NORTH.shockFrom && G.year <= NORTH.shockTo && rnd() < NORTH.shockP) {
    G.hanShock = G.year; v -= rand(NORTH.shockAmt[0], NORTH.shockAmt[1]);
    if (commanderyOf()) log('🌪 중원이 크게 흔들린다. 본국의 혼란으로 낙랑군에 오던 사람과 물자가 끊겼다. [기록: 왕망 때의 혼란]', 'warn');
  }
  G.han = clamp(v, 0, 100);
  (G.hanHist = G.hanHist || []).push(Math.round(G.han)); if (G.hanHist.length > 600) G.hanHist.shift();
}
function commanderyOf() { return Object.values(G.factions).find(o => o.alive && o.commandery) || null; }

// ---------- 먼 땅 ----------
// 0 = 가까운 땅, 1 이상 = 치소에서 farDist칸 이상 떨어진 정도
function cmdFar(f, r) {
  if (!f || !f.commandery || !f.capital || r.id === f.capital) return 0;
  const d = capDist(f)[r.id];
  return d == null ? 3 : d >= NORTH.farDist ? d - 1 : 0;
}
const cmdFarUpkeep = f => f && f.commandery ? owned(f.id).reduce((s, r) => s + cmdFar(f, r) * NORTH.farUpkeep, 0) : 0;
const cmdIntegMul = (f, r) => cmdFar(f, r) ? NORTH.farInteg : 1;

// ---------- 문명 계산에 더하는 몫 (civYear에서 읽는다) ----------
function sealOf(f) {
  for (const o of Object.values(G.factions)) if (o.alive && o.commandery && o.id !== f.id) { const r = G.rel[relKey(f.id, o.id)]; if (r && r.seal) return o; }
  return null;
}
function northSum(f, key) {
  let s = 0;
  if (f.commandery && G.han != null) {
    if (key === 'central') s += (G.han - NORTH.hanHigh) * 0.5;       // 지원이 줄면 중앙 통제도 준다
    if (key === 'legit') s += (G.han - 60) * 0.25;
  }
  if (key === 'foreign' || key === 'legit') { if (sealOf(f)) s += key === 'foreign' ? 12 : 2; }
  if (key === 'foreign' && hasTech(f, 'lacquer')) s += 8 * adoptFrac(f, 'lacquer');
  return s;
}
// 사회 구성 목표에 더하는 몫: 부여는 지방 유력자(가)의 무게가 크다 [기록: 사출도]
function northSoc(f, T) { if (isBuyeo(f)) T.local = (T.local || 0) + 0.06; }
// 성격 보정 (fx에 바로 더한다). 해마다 다시 계산한다.
function northFxCalc(f) {
  const v = {};
  if (isGog(f)) { v.food = -0.06; v.morale = 8; }                 // 산간: 식량이 적고 사기가 좋다 [기록: 좋은 밭이 없어 힘써 갈아도 배를 채우지 못한다]
  if (isBuyeo(f)) { v.food = 0.1; v.storage = 0.15; }             // 넓은 평야: 식량이 넉넉하다 [기록: 오곡이 잘 된다]
  f.nfx = Object.keys(v).length ? v : null;
}

// ---------- 낙랑군의 한 해 ----------
function commanderyYear(f) {
  if (!f.alive || !f.commandery || !owned(f.id).length) return;
  const H = G.han == null ? NORTH.hanStart : G.han;
  // 본국 지원
  const w = H * NORTH.supWealth;
  f.stock.wealth = Math.min(999, f.stock.wealth + w);
  const want = totalPop(f) * NORTH.supRate * H / 80, troops = armiesOf(f.id).reduce((s, a) => s + armySize(a), 0);
  let n = 0;
  if (troops < want && f.capital) {
    n = Math.round(Math.min(H * NORTH.supTroops, want - troops));
    if (n > 0) { const a = armiesAt(f.capital, f.id)[0]; if (a) a.units.inf += n; else createArmy(f.id, f.capital, { inf: n }); }
  }
  f.hanSup = { w: Math.round(w * 10) / 10, n };
  if (f.isPlayer) return;
  // 변경 정리: 유지비 대비 가치가 낮은 먼 땅을 버린다
  if (H < NORTH.abandonBelow && rnd() < (NORTH.abandonBelow - H) / 60) {
    const far = owned(f.id).filter(r => cmdFar(f, r) > 0).map(r => { const p = regionProd(r, f); return { r, v: (p.wealth || 0) + 0.3 * (p.food || 0) - cmdFar(f, r) * NORTH.farUpkeep - (p.upkeep || 0) }; }).sort((a, b) => a.v - b.v);
    if (far.length) {
      const r = far[0].r;
      r.owner = null; r.integ = 0; r.garrison = Math.round(r.pop * 0.05); r.op[f.id] = 10; r.infl[f.id] = 30; r.queue = [];
      for (const a of armiesOf(f.id).filter(a => a.loc === r.id)) setDest(a.id, f.capital);
      log(`🏯 본국의 사정이 어려운 ${f.name}이(가) 먼 땅 ${r.name}을(를) 포기했다. 그 땅에 토착 수장이 섰다. [기록과 닮은 흐름: 기원전 75년 현도군 후퇴, 30년 영동 7현 포기]`, GEO.adj[r.id].some(x => ctlOf(G.regions[x]) === G.player) ? 'warn' : 'info');
    }
  }
  // 군 내부 반란: 본국도 흔들리고 군도 불안할 때
  if (H < NORTH.revoltHan && f.stab < NORTH.revoltStab && owned(f.id).length > 2 && G.year - (f.revoltY == null ? -9999 : f.revoltY) > NORTH.revoltCool && rnd() < NORTH.revoltP) {
    const d = capDist(f), r = owned(f.id).filter(x => x.id !== f.capital).sort((a, b) => (d[b.id] || 9) - (d[a.id] || 9) || a.integ - b.integ)[0];
    if (r) {
      f.revoltY = G.year;
      const keep = GENTRY.splitMaxFollow; GENTRY.splitMaxFollow = 1;   // 반란은 1~2칸
      let nf; try { nf = splitOff(f, r, '본국의 혼란과 군 내부의 불만'); } finally { GENTRY.splitMaxFollow = keep; }
      if (nf && /낙랑/.test(nf.name)) nf.name = r.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + ' 토호';
      if (nf) { const c = civOf(nf); c.foreign = Math.max(c.foreign, 50); }
    }
  }
  // 인수 하사: 이웃 수장에게 관직과 도장을 준다
  if (H >= NORTH.sealHan && rnd() < NORTH.sealP) {
    const cands = shuffle(neighborsOf(f.id).concat(contacts(f).map(o => o.id))).filter((x, i, a) => a.indexOf(x) === i && !diploBlock(f.id, x, 'seal'));
    const n2 = cands[0];
    if (n2) {
      if (G.factions[n2].isPlayer) { if (G.pending.length < 3 && !G.pending.some(p => p.from === f.id)) { f.influence -= DIPLO.seal.inf; G.pending.push({ from: f.id, act: 'seal' }); } }
      else doDiplo(f.id, n2, 'seal');
    }
  }
}
// 요동: 한(漢)의 요동군. 본국이 안정되어 있으면 수비가 매우 두텁고, 다른 세력에 굽히지 않는다.
function liaodongYear() {
  const r = G.regions.liaoyang; if (!r || r.owner) return;
  const target = r.pop * 0.05 + (G.han || 0) * NORTH.liaoGar;
  r.garrison += (target - r.garrison) * 0.3;
}
function northIntegBlock(fid, rid, act) {
  if (rid === 'liaoyang' && (G.han || 0) >= NORTH.liaoHan && !['trade', 'envoy'].includes(act)) return '한(漢)의 요동군: 중원이 안정되어 있는 한 굽히지 않는다';
  return null;
}

// ---------- 한 해 (endTurn 5d3) ----------
function northYear(fs) {
  hanYear();
  liaodongYear();
  for (const f of fs) {
    if (!f.alive) continue;
    northFxCalc(f);
    if (f.commandery) commanderyYear(f);
  }
}

// ---------- 외교: 인수 하사 ----------
DIPLO.seal = { name: '인수 하사', inf: 8, stage: 0 };
function sealBlock(a, b) {
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b);
  if (!fa.commandery) return '군현만 관직과 도장을 줄 수 있다';
  if (fb.commandery) return '군현끼리는 주고받지 않는다';
  if (r.seal) return '이미 인수를 받았다';
  if (r.war) return '전쟁 중';
  if (overlordOf(b) && overlordOf(b) !== a) return '다른 세력의 속국';
  return null;
}
// AI가 받을지: 성향에 따라. 외교·교역 성향은 대체로 받고, 군사 성향은 힘에 눌릴 때 받는다 [가설]
function aiAcceptSeal(a, b) {
  const fb = G.factions[b], r = rel(a, b), ratio = powerRatio(a, b);
  if (isGog(fb)) return ratio >= 2 && r.op >= 0 && rnd() < 0.4;
  if (fb.personality === 'military') return ratio >= 1.5 && rnd() < 0.5;
  return r.op >= -10 && rnd() < (fb.personality === 'diplo' ? 0.85 : 0.7);
}
function applySeal(a, b) {
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b);
  r.seal = true; r.trade = true; r.op += 10; fb.prestige += 8;
  if (fb.civ) fb.civ.foreign = Math.min(100, fb.civ.foreign + 5);
  return `${fa.name}이(가) ${fb.name}의 수장에게 관직과 도장(인수)을 내렸다. 위신과 외래 문물이 오르고 교역이 열린다.`;
}

// AI의 사건 선택 (북방 사건이 없으면 null)
function northEventChoice(f, E) { return null; }
