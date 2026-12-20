// ===== 북방: 낙랑군과 본국의 정세, 만주의 세력 (docs/DECISIONS_north.md, docs/RESEARCH_north.md) =====
// 1) 낙랑군은 본국(한)의 사정에 매인 군현이다. 본국의 정세 G.han(0~100)이 지원·통제·변경 유지를 좌우한다.
// 2) 고구려 계열(졸본·국내 중심)과 부여 계열(부여 칸 중심)은 새 정치 체제가 아니라 사건과 보정으로 성격을 낸다.
// 기존 시스템에는 작은 연결만 둔다: fx(f.nfx), civYear(northSum·northSoc), calcFaction(먼 땅 유지비), phaseGrowth(먼 땅 통합),
// integBlock(요동), DIPLO.seal(인수 하사), EVENT_DEFS(사건). 난수는 모두 rnd()/rand()/pick(). 수치는 모두 [가설] 초안이다.
// 저장: G.han, G.hanShock, G.hanHist / f.hanSup, f.revoltY, f.nfx, f.gogHyeondo, f.nabuY / rel.seal

const NORTH = {
  hanStart: 85, hanHigh: 80, hanLow: 25, hanPull: 0.08, hanNoise: 3,
  shockFrom: 1, shockTo: 40, shockP: 0.06, shockAmt: [30, 45],   // 1세기 초 한 번: 왕망의 혼란 [기록]
  declineFrom: 150, declineTo: 300,                               // 2세기 후반부터 내려가는 경향 [기록: 후한 말의 혼란]
  supWealth: 0.12, supTroops: 1.5, supRate: 0.07,                  // 본국 지원: 정세 1당 재화 0.12, 병력 1.5명 (목표 병력 = 인구 × 7% × 정세/80)
  farDist: 2, farUpkeep: 1.2, farInteg: 0.5,                       // 치소에서 2칸 이상: 칸마다 (거리−1) × 1.2 재화, 통합 속도 절반
  abandonBelow: 45,                                                // 변경 정리: 정세가 이보다 낮으면 먼 땅을 버린다
  lowRatio: 0.15, lowHan: 85, lowP: 0.03,                          // 비용 대비 수입이 가장 좋은 칸의 15%도 안 되는 먼 땅은 정세가 아주 높지 않으면 해마다 3%로 버린다 (현도군 후퇴와 닮은 흐름)
  yieldHan: 40,                                                    // 정세가 이보다 높으면 군현은 조공·속국·항복을 받아들이지 않는다
  revoltHan: 40, revoltStab: 45, revoltP: 0.05, revoltCool: 25,    // 군 내부 반란
  sealHan: 35, sealP: 0.2,                                         // 인수 하사
  liaoHan: 40, liaoGar: 25,                                        // 요동: 정세가 높으면 차지하기 매우 어렵다
};
const GOG_CORE = ['huanren', 'jian', 'tonghua'];      // 졸본·국내·비류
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
    if (commanderyOf()) annal('north', { f: commanderyOf().id, t: '중원이 크게 흔들려 군현에 오던 사람과 물자가 끊겼다. [기록: 왕망 때의 혼란]', w: 2 });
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
  const d = capHops(f)[r.id];   // 칸 수 기준 (교통망의 닿는 비용과 따로)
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
  const val = owned(f.id).map(r => { const p = regionProd(r, f), cost = cmdFar(f, r) * NORTH.farUpkeep + (p.upkeep || 0), gain = (p.wealth || 0) + 0.3 * (p.food || 0); return { r, far: cmdFar(f, r) > 0, ratio: gain / Math.max(0.1, cost) }; });
  const best = Math.max(...val.map(x => x.ratio)), far = val.filter(x => x.far).sort((a, b) => a.ratio - b.ratio);
  const drop = H < NORTH.abandonBelow && rnd() < (NORTH.abandonBelow - H) / 60 ? far[0] : H < NORTH.lowHan && far.length && far[0].ratio < best * NORTH.lowRatio && rnd() < NORTH.lowP ? far[0] : null;
  if (drop) {
    {
      const r = drop.r;
      r.owner = null; r.integ = 0; r.garrison = Math.round(r.pop * 0.05); r.op[f.id] = 10; r.infl[f.id] = 30; r.queue = [];
      for (const a of armiesOf(f.id).filter(a => a.loc === r.id)) setDest(a.id, f.capital);
      annal('north', { f: f.id, r: r.id, t: `본국의 사정이 어려운 ${f.name}이(가) 먼 땅 ${r.name}을(를) 포기했다. 그 땅에 토착 수장이 섰다.`, c: [idOf(annalFind(e => e.k === 'north', 80))], w: 2 });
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
// 군현은 본국이 버티는 동안 이웃에게 굽히지 않는다 (조공·속국·항복·병합)
function northDiploBlock(a, b, act) {
  const fa = G.factions[a], fb = G.factions[b], H = G.han || 0;
  if (H < NORTH.yieldHan) return null;
  if (fb && fb.commandery && ['demandTribute', 'vassalize', 'surrender', 'annex'].includes(act)) return '본국(한)이 버티는 한 군현은 굽히지 않는다';
  if (fa && fa.commandery && act === 'offerTribute') return '군현은 이웃에게 조공하지 않는다';
  return null;
}
function northIntegBlock(fid, rid, act) {
  if (rid === 'liaoyang' && (G.han || 0) >= NORTH.liaoHan && !['trade', 'envoy'].includes(act)) return '한(漢)의 요동군: 중원이 안정되어 있는 한 굽히지 않는다';
  return null;
}

// ---------- 고구려·부여 계열 ----------
function gogYear(f) {
  // 현도를 몰아냄: 현도 칸을 차지하면 정당성과 사기가 크게 오른다 (한 번)
  const x = G.regions.xinbin;
  if (x && !f.gogHyeondo && ctlOf(x) === f.id) {
    f.gogHyeondo = G.year;
    remember(f, 'hyeondo', '현도를 몰아내다', `${f.name}이(가) 현도의 땅을 차지했다. 군현을 몰아낸 일이 나라의 자랑이 된다. [기록: 고구려가 현도군을 서북쪽으로 밀어냄]`, { legit: 8, keep: true });
    addMod(f, '현도를 몰아냄', 6, 5); f.prestige += 15;
    for (const a of armiesOf(f.id)) a.morale = Math.min(moraleCap(f), a.morale + 15);
    annal('north', { f: f.id, r: 'xinbin', t: `${f.name}이(가) 현도의 땅을 차지해 군현을 몰아냈다.`, c: [idOf(lastAt('xinbin', ['conquest', 'north'], 10))], w: 3 });
    log(`⚔ ${f.name}이(가) 현도를 몰아냈다! 정당성과 사기가 크게 오른다.`, f.isPlayer ? 'great' : 'info');
  }
  if (f.isPlayer) return;
  // 이웃 해안 세력(옥저·예 계열)에게 어염 공납을 요구한다 [기록: 고구려가 옥저에 어염을 바치게 함]
  if (rnd() < 0.25) {
    const t = neighborsOf(f.id).map(n => G.factions[n]).find(o => o && o.capital && ['okjeo', 'ye'].includes(domCulture(G.regions[o.capital])) && !diploBlock(f.id, o.id, 'demandTribute') && powerRatio(f.id, o.id) >= 1.6);
    if (t) {
      if (t.isPlayer) { if (G.pending.length < 3 && !G.pending.some(p => p.from === f.id)) { f.influence -= DIPLO.demandTribute.inf; G.pending.push({ from: f.id, act: 'demandTribute', salt: true }); } }
      else if (doDiplo(f.id, t.id, 'demandTribute').ok) log(`🐟 ${t.name}이(가) ${f.name}에 물고기와 소금을 바치기로 했다 (어염 공납).`, 'info');
    }
  }
}

// ---------- 오부의 연맹: 한강(백제) 길과 별개로 북방 골짜기에서 고구려가 서는 길 ----------
// 고구려는 혼강·압록 골짜기의 다섯 집단(부)이 연맹해 섰다 [기록: 삼국지 위서 동이전의 다섯 부]. 부를 어느 골짜기에 비정할지는 학설마다 다르다 [가설: 아래 짝은 놀이용].
// 다섯 골짜기 중 GOG.need곳을 직할·복속으로 거느리면 '오부의 연맹'이 맺어진다:
//  ① 맹주와 유력 집단의 결합·공동 방어 바탕이 오르고(연맹의 길), ② 국가 선포 조건이 북방 규모로 가벼워지며, ③ 고구려라는 이름을 북방 칸만으로 얻을 수 있다.
const GOG_FIVE = { huanren: '계루부', tonghua: '소노부', jian: '절노부', xinbin: '관노부', meihekou: '순노부' };
const GOG = { need: 4, stage: 2, chiefs: 0.2, defense: 0.1, pull: 25, settlements: 6, pop: 15000 };   // [가설]
const gogFiveOf = f => Object.keys(GOG_FIVE).filter(id => G.regions[id] && ctlOf(G.regions[id]) === f.id);
function gogFiveYear(f) {
  if (f.gogFive || f.isState || f.stage < GOG.stage) return;
  const have = gogFiveOf(f); if (have.length < GOG.need) return;
  f.gogFive = G.year; f.chiefsJoined = (f.chiefsJoined || 0) + 2;
  const c = civOf(f); c.legit = Math.min(95, c.legit + 5);
  if (typeof cohOf === 'function') f.coh = clamp(cohOf(f) + 6, 0, 100);
  remember(f, 'gogFive', '다섯 부가 하나로 묶이다', `${have.map(id => GOG_FIVE[id]).join('·')}의 대가들이 ${f.name}의 우두머리를 맹주로 받들었다. 다섯 골짜기가 한 나라의 몸이 된다. [기록: 고구려의 다섯 부] [가설: 골짜기 비정]`, { legit: 4, keep: true });
  annal('north', { f: f.id, r: f.capital, t: `${f.name}을(를) 맹주로 혼강 골짜기의 다섯 부가 연맹을 맺었다 (${have.map(id => GOG_FIVE[id]).join('·')}).`, w: 3 });
  log(`🏔 오부의 연맹! ${f.name}을(를) 맹주로 다섯 골짜기가 묶였다. 맹주·공동 방어의 바탕이 오르고, 북방 규모로 나라를 세울 수 있다 (통합 취락 ${GOG.settlements}·인구 ${fmt(GOG.pop)}).`, f.isPlayer ? 'great' : 'info', f.id);
}
// 형성의 바탕에 더한다 (polity.js basisOf)
function northBasis(f, b) {
  if (!f.gogFive || f.isState) return;
  b.chiefs = Math.min(1, b.chiefs + GOG.chiefs); b.defense = Math.min(1, b.defense + GOG.defense);
}
// 국가 선포 조건 (game.js stateChecks): 오부의 연맹을 맺은 세력은 북방 규모로
function northStateReq(f) { return f.gogFive ? Object.assign({}, STATE_REQ, { settlements: Math.min(STATE_REQ.settlements, GOG.settlements), pop: Math.min(STATE_REQ.pop, GOG.pop) }) : STATE_REQ; }
// 국가 형성 화면에 보이는 진행 줄 (막지 않는다)
function gogCheck(f) {
  if (!isGog(f) || f.isState) return [];
  const n = gogFiveOf(f).length;
  return [{ t: `오부의 연맹 — 다섯 골짜기(졸본·비류·국내·신빈·휘발하) 중 ${GOG.need}곳 (맺으면 통합 ${GOG.settlements}·인구 ${fmt(GOG.pop)}로 가벼워짐)`, ok: true, v: f.gogFive ? `${yearStr(f.gogFive)} 맺음` : `${n}/5`, info: true }];
}
// AI: 고구려 계열은 다섯 골짜기의 독립 취락부터 끌어들인다 (ai.js integrate 정렬)
function gogPull(f, r) { return isGog(f) && !f.gogFive && GOG_FIVE[r.id] ? GOG.pull : 0; }

// ---------- 한 해 (endTurn 5d3) ----------
function northYear(fs) {
  hanYear();
  liaodongYear();
  for (const f of fs) {
    if (!f.alive) continue;
    northFxCalc(f);
    if (f.commandery) commanderyYear(f);
    if (isGog(f)) { gogYear(f); gogFiveYear(f); }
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

// ---------- 사건 (EVENT_DEFS에 더한다) ----------
EVENT_DEFS.push(
  { id: 'nabu', title: '나부의 왕위 다툼', w: f => isGog(f) && f.stab < 40 && G.year - (f.nabuY == null ? -9999 : f.nabuY) > 20 ? 1.5 : 0,
    region: f => f.capital && G.regions[f.capital],
    text: () => '나라가 흔들리자 가장 힘센 부(部)의 대가들이 왕을 갈아 세우자고 한다. [기록: 왕을 내던 부가 소노부에서 계루부로 바뀜]',
    opts: [{ l: '가장 강한 부의 왕을 받든다', d: '우두머리가 바뀐다. 안정도 −10 (3년) 뒤 새 왕실의 결속 +6 (7년)', fx: f => { f.nabuY = G.year; f.ruler = newRuler(f, 55); addMod(f, '왕위 다툼', -10, 3); addMod(f, '새 왕실의 결속', 6, 7); if (typeof cohOf === 'function') f.coh = Math.max(cohOf(f), 60);
      remember(f, 'nabu', '왕을 내는 부가 바뀌다', '가장 힘센 부가 새 왕을 세웠다. 다툼은 아팠지만 나라는 새 왕실 아래 다시 뭉쳤다.', { legit: -2 }); } },
      { l: '옛 왕실을 지킨다', d: '안정도 −5 (4년), 유력자 충성 −10', fx: f => { f.nabuY = G.year; addMod(f, '부의 불만', -5, 4); f.elite -= 10; } }] },
  { id: 'buyeoFamine', title: '흉년의 허물', w: f => isBuyeo(f) && (f.famine || droughtShare(f) > 0.3) ? 2.5 : 0,
    region: f => f.capital && G.regions[f.capital],
    text: () => '날씨가 고르지 못해 오곡이 익지 않았다. 사람들이 그 허물을 왕에게 돌린다. [기록: 부여는 흉년이 들면 왕을 바꾸거나 죽여야 한다고 했다]',
    opts: [{ l: '왕이 허물을 진다', d: '정당성 −15. 정당성이 35 아래로 떨어지면 왕이 바뀐다 (안정도 −8, 2년)', fx: f => { const c = civOf(f); c.legit = Math.max(0, c.legit - 15);
      if (c.legit < 35) { f.ruler = newRuler(f, 50); addMod(f, '왕을 갈아 세움', -8, 2); addMod(f, '새 왕', 4, 5); c.legit = Math.max(c.legit, 40); remember(f, 'famineKing', '흉년에 왕이 바뀌다', '하늘이 곡식을 내리지 않은 허물을 물어 가(加)들이 새 왕을 세웠다.', { legit: -3 }); }
      else addMod(f, '흉년의 허물', -4, 3); } },
      { l: '가(加)들에게 곳간을 열게 한다', d: '식량 −20, 재화 −15, 유력자 충성 −6, 정당성 −5', fx: f => { f.stock.food -= 20; f.stock.wealth -= 15; f.elite -= 6; civOf(f).legit -= 5; } }] },
);
// AI의 선택 [가설]
function northEventChoice(f, E) {
  if (E.id === 'nabu') return f.personality === 'military' || f.elite < 45 ? 0 : 1;
  if (E.id === 'buyeoFamine') return f.stock.food > 40 && f.stock.wealth > 30 ? 1 : 0;
  return null;
}
