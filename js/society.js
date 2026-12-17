// ===== 사회의 요구: 법과 정책을 사회적 필요와 갈등에 대한 대응으로 =====
// 법·정책은 메뉴에서 고르는 독립된 선택이 아니다. 사회 집단의 비중·태도·나라의 사정이 어떤 '요구'를 만들고,
// 나라(플레이어·AI)는 그것을 받아들이거나, 미루거나, 누른다. 받아들이면 그 집단이 누그러지고(10년),
// 오래 미루면 갈등(civ.js conflictEvent)으로 터진다. 요구와 응답은 모두 연대기에 까닭과 함께 남는다.
// 집단은 고정된 계급이 아니다: 요구는 그 집단이 실제로 자랐을 때만 생긴다 (상인은 시장·교역이, 관료는 문자가, 군사 집단은 싸움이 키운다).
// '군사 집단'과 '목축민'은 사회 구성(SOC)의 고정 칸이 아니라, 상비 병력·승전·초지 같은 상황에서 생기는 목소리다. 수치는 모두 [가설].

const SOC_EXTRA = { mil: { name: '군사 집단', w: 2.5 }, herd: { name: '목축민', w: 1 } };
const socName = g => (SOC[g] || SOC_EXTRA[g]).name;
// 요구: when → 0~1 세기(0이면 없음), want: 받아들이는 방법, why: 근거 문장
const DEMANDS = [
  { id: 'merchantTrade', g: 'merchant', want: { pol: 'commerce' }, t: '포구와 시장을 열어 달라',
    when: (f, c) => c.soc.merchant >= 0.03 && !c.pol.commerce ? clamp((c.soc.merchant - 0.02) * 30 + ((f.last.trade || 0) > 6 ? 0.2 : 0), 0, 1) : 0, why: (f, c) => `상인이 ${Math.round(c.soc.merchant * 100)}%로 늘었다 (시장·교역 수입 ${fmt(f.last.trade || 0, 1)})` },
  { id: 'nobleLand', g: 'noble', want: { law: ['land', 'noble'] }, t: '수장층이 거느린 땅을 인정해 달라',
    when: (f, c) => c.soc.noble >= 0.06 && c.laws.land === 'communal' && f.stage >= 2 ? clamp((c.soc.noble - 0.05) * 20 + (c.att.noble < 0 ? 0.2 : 0), 0, 1) : 0, why: (f, c) => `귀족(수장층)이 ${Math.round(c.soc.noble * 100)}%, 땅은 아직 공동체 소유` },
  { id: 'farmerRelief', g: 'farmer', want: { pol: 'taxLight' }, t: '공납과 부역을 덜어 달라',
    when: (f, c) => !c.pol.taxLight && (c.pol.taxHeavy || f.famine || c.att.farmer < -12) ? clamp(0.4 + (f.famine ? 0.4 : 0) + (c.pol.taxHeavy ? 0.3 : 0), 0, 1) : 0, why: (f, c) => f.famine ? '굶주림 속에 공납이 무겁다' : c.pol.taxHeavy ? '무거운 수취가 이어진다' : `농민의 태도 ${c.att.farmer}` },
  { id: 'farmerFood', g: 'farmer', want: { pol: 'agri' }, t: '씨앗과 농기구를 나누어 달라',
    when: (f, c) => !c.pol.agri && (f.last.netFood || 0) < 0 && !f.famine ? 0.5 : 0, why: () => '거두는 것보다 먹는 것이 많다' },
  { id: 'localAutonomy', g: 'local', want: { pol: 'indirect' }, t: '우리 읍락은 우리가 다스리게 해 달라',
    when: (f, c) => c.soc.local >= 0.09 && (c.pol.direct || c.laws.justice === 'central' || c.central > 45) && !c.pol.indirect ? clamp((c.soc.local - 0.07) * 10 + (c.att.local < -10 ? 0.3 : 0), 0, 1) : 0, why: (f, c) => `지방 유력자 ${Math.round(c.soc.local * 100)}%, 중앙 통제력 ${Math.round(c.central)}` },
  { id: 'officialCode', g: 'official', want: { law: ['code', 'written'] }, t: '법을 글로 적어 고르게 하자',
    when: (f, c) => c.soc.official >= 0.02 && c.laws.code === 'custom' && hasTech(f, 'writing') ? clamp(c.soc.official * 25, 0, 1) : 0, why: (f, c) => `글을 아는 관료가 ${Math.round(c.soc.official * 100)}%` },
  { id: 'clanCouncil', g: 'clan', want: { law: ['power', 'council'] }, t: '큰일은 수장들이 모여 함께 정하자',
    when: (f, c) => c.laws.power === 'royal' && c.soc.clan >= 0.25 && c.att.clan < -5 ? clamp((c.soc.clan - 0.2) * 3, 0, 1) : 0, why: (f, c) => `씨족·부족민 ${Math.round(c.soc.clan * 100)}%가 왕권에 눌렸다` },
  { id: 'bondedRelief', g: 'bonded', want: { law: ['punish', 'state'] }, t: '빚과 배상으로 노비가 되는 일을 멈춰 달라',
    when: (f, c) => c.soc.bonded >= 0.08 && c.laws.punish === 'compensation' && f.stage >= 3 ? clamp((c.soc.bonded - 0.06) * 10, 0, 1) : 0, why: (f, c) => `노비·예속민 ${Math.round(c.soc.bonded * 100)}% (포로 ${fmt(c.captives || 0)}명)` },
  { id: 'faithPeace', g: 'clan', want: { pol: 'tolerate' }, t: '옛 신과 새 신앙을 함께 모시게 해 달라',
    when: (f, c) => c.faith.foreign > 0.15 && c.faith.shaman + c.faith.nature > 0.3 && !c.trad.syncretism && !c.pol.tolerate ? 0.5 : 0, why: (f, c) => `외래 신앙 ${Math.round(c.faith.foreign * 100)}%가 무격·자연신앙과 부딪친다` },
  { id: 'milRoyal', g: 'mil', want: { law: ['power', 'royal'] }, t: '싸움을 이끄는 왕에게 힘을 모아 달라',
    when: (f, c) => c.laws.power === 'council' && f.stage >= 3 && milVoice(f) >= 0.45 ? milVoice(f) : 0, why: f => `상비 병력 ${fmt(f.troops || 0)}명, 승전 ${(f.civ && f.civ.wins) || 0}번 — 싸움에서 큰 사람들의 목소리` },
  { id: 'milMobilize', g: 'mil', want: { pol: 'mobilize' }, t: '장정을 늘 동원할 수 있게 편성하자',
    when: (f, c) => !c.pol.mobilize && warsOf(f.id).length && milVoice(f) >= 0.35 ? milVoice(f) * 0.8 : 0, why: () => '전쟁 중, 군사 집단이 목소리를 낸다' },
  { id: 'herdPasture', g: 'herd', want: { pol: 'tolerate' }, t: '초지를 갈아엎지 말고 우리 풍속을 인정하라',
    when: (f, c) => typeof tcRegs === 'function' && tcRegs(f).pasture >= 0.18 && (c.pol.frontier || c.pol.agri || c.pol.assimilate) && !c.pol.tolerate ? clamp(tcRegs(f).pasture * 2, 0, 1) : 0, why: f => `직할 땅의 초지 ${Math.round(tcRegs(f).pasture * 100)}% — 농지를 넓히는 정책과 부딪친다` },
];
const DEM_BY = {}; DEMANDS.forEach(d => DEM_BY[d.id] = d);
const SOCY = { minShare: 0.05, escalate: 8, metYears: 10, metAtt: 8, waitAtt: -6, secedeAfter: 2, secedeP: 0.35 };
// 군사 집단의 목소리 0~1: 병력 비율·승전·장수의 공적·상비 직업군 [가설]
function milVoice(f) {
  const c = f.civ || {}, ratio = (f.troops || 0) / Math.max(1, totalPop(f));
  const merit = Object.values(G.chars || {}).filter(x => x.fid === f.id).reduce((s, x) => s + (x.merit || 0), 0);
  const prof = f.techForm && f.techForm.org === 'standing' ? 0.2 : 0;
  return clamp(ratio * 8 + Math.min(0.3, (c.wins || 0) / 40) + Math.min(0.2, merit / 200) + prof + (c.char === 'mil' ? 0.15 : 0), 0, 1);
}
// 집단의 정치적 무게 (요구가 생길 만큼 큰가)
function groupWeight(f, g) {
  const c = f.civ; if (SOC[g]) { const W = SOC_KEYS.reduce((s, k) => s + c.soc[k] * SOC[k].w, 0) || 1; return c.soc[g] * SOC[g].w / W; }
  if (g === 'mil') return milVoice(f) * 0.3;
  if (g === 'herd') return typeof tcRegs === 'function' ? tcRegs(f).pasture * 0.4 : 0;
  return 0;
}
function demandMet(f, D) {
  const c = f.civ, W = D.want;
  if (W.pol) return !!c.pol[W.pol];
  if (W.law) return c.laws[W.law[0]] === W.law[1];
  return false;
}
function demandPending(f, D) { const c = f.civ, W = D.want; return !!(W.law && c.pending && c.pending.k === W.law[0] && c.pending.o === W.law[1]); }
// 받아들이기: 법은 개정을 시작하고, 정책은 시행한다. 막혀 있으면 그 까닭을 돌려준다
function demandBlock(f, D) {
  const W = D.want;
  if (W.pol) { const c = f.civ; if (c.pol[W.pol]) return null; if (Object.keys(c.pol).length >= policySlots(f)) return `정책 슬롯이 찼다 (다른 정책을 거두면 받아들일 수 있다)`; return policyBlock(f, W.pol); }
  if (W.law) return demandPending(f, D) ? '이미 개정 중' : lawBlock(f, W.law[0], W.law[1]);
  return '방법이 없다';
}
function acceptDemand(fid) {
  const f = G.factions[fid], c = civOf(f), d = c.demand; if (!d) return { ok: false, msg: '요구가 없다' };
  const D = DEM_BY[d.id], b = demandBlock(f, D); if (b) return { ok: false, msg: b };
  const W = D.want; d.accepted = G.year;
  return W.pol ? togglePolicy(fid, W.pol) : proposeLaw(fid, W.law[0], W.law[1]);
}
function demandWantText(D) { const W = D.want; return W.pol ? `정책 '${POLICY2[W.pol].name}'` : `${LAWS[W.law[0]].name} '${LAWS[W.law[0]].opts[W.law[1]].name}'`; }
// 법이 자리 잡을 때 그 까닭(요구)을 찾는다 (civ.js 에서)
function lawCause(f, k, o) { const d = f.civ && f.civ.lastDemand; return d && d.want && d.want.law && d.want.law[0] === k && d.want.law[1] === o ? d.aid : (f.civ && f.civ.demand && DEM_BY[f.civ.demand.id].want.law && DEM_BY[f.civ.demand.id].want.law[0] === k ? f.civ.demand.aid : null); }
// civYear 의 태도 계산에 더한다: 기다리는 집단은 서운하고, 받아들여진 집단은 누그러진다
function societyAtt(f) {
  const c = f.civ, o = {}; if (!BAL.society || !c) return o;
  if (c.demand && SOC[c.demand.g]) o[c.demand.g] = SOCY.waitAtt;
  for (const m of c.demMet || []) if (G.year - m.y < SOCY.metYears && SOC[m.g]) o[m.g] = (o[m.g] || 0) + SOCY.metAtt;
  return o;
}
// ---------- 해마다 (civYear 다음) ----------
function societyYear(f) {
  if (!f.alive || !BAL.society || f.commandery) return;
  const c = civOf(f);
  c.demMet = (c.demMet || []).filter(m => G.year - m.y < SOCY.metYears);
  const d = c.demand;
  if (d) {
    const D = DEM_BY[d.id];
    if (demandMet(f, D)) {
      c.demMet.push({ g: D.g, y: G.year }); c.lastDemand = { want: D.want, aid: d.aid }; c.demand = null;
      annal('demand', { f: f.id, t: `${f.name}이(가) ${socName(D.g)}의 요구를 받아들였다: ${demandWantText(D)}. ${socName(D.g)}이(가) 누그러졌다.`, c: [d.aid], w: 2 });
      if (f.isPlayer) log(`🤝 ${socName(D.g)}의 요구를 받아들였다 — ${demandWantText(D)}. (태도 +${SOCY.metAtt}, ${SOCY.metYears}년)`, 'good', null, 'civ');
      return;
    }
    if (!D.when(f, c)) { c.demand = null; annal('demand', { f: f.id, t: `${f.name}: ${socName(D.g)}의 요구가 사그라졌다 (사정이 바뀌었다).`, c: [d.aid], w: 1 }); return; }
    if (G.year - d.since >= SOCY.escalate && !demandPending(f, D)) {
      d.since = G.year; d.n = (d.n || 0) + 1;
      if (SOC[D.g]) conflictEvent(f, D.g, d.aid);
      // 지방의 자치 요구를 거듭 묵살하면, 먼 곳의 힘센 호족이 읍락들을 데리고 떨어져 나간다 (사회 → 분열) [가설]
      if (D.id === 'localAutonomy' && d.n >= SOCY.secedeAfter && BAL.gentry && typeof splitOff === 'function' && rnd() < SOCY.secedeP) {
        const dist = capDist(f), cand = gentryRegions(f).filter(r => r.hj >= GENTRY.splitAt - 15 && (dist[r.id] || 9) >= 2).sort((a, b) => b.hj - a.hj)[0];
        if (cand) { const nf = splitOff(f, cand, '거듭 묵살된 지방의 자치 요구'); if (nf) { c.demand = null; return; } }
      }
      else { addMod(f, `${socName(D.g)}의 불만`, -4, 3); if (D.g === 'mil') f.elite = clamp(f.elite - 5, 0, 100); annal('conflict', { f: f.id, t: `${f.name}: 받아들여지지 않은 ${socName(D.g)}이(가) 불만을 드러냈다 — 안정도 −4 (3년).`, c: [d.aid], w: 2 }); if (f.isPlayer) log(`🔥 ${socName(D.g)}의 불만이 터졌다 — 안정도 −4 (3년).`, 'bad', null, 'civ'); }
    }
    return;
  }
  // 새 요구: 가장 센 것 하나 (무게가 있는 집단만)
  let best = null;
  for (const D of DEMANDS) {
    if (demandMet(f, D)) continue;
    const s = D.when(f, c); if (!s) continue;
    const w = groupWeight(f, D.g); if (w < SOCY.minShare && D.g !== 'mil' && D.g !== 'herd') continue;
    const v = s * (0.5 + w);
    if (!best || v > best.v) best = { D, v };
  }
  if (!best || best.v < 0.25) return;
  const D = best.D, why = D.why(f, c);
  const cause = D.g === 'farmer' && f.famine ? lastOf(f.id, ['famine'], 3) : D.g === 'mil' ? lastOf(f.id, ['peace', 'war', 'battle'], 15) : D.g === 'bonded' ? lastOf(f.id, ['peace', 'conquest'], 20) : D.g === 'official' ? lastOf(f.id, ['tech'], 30) : D.g === 'merchant' ? lastOf(f.id, ['diplo', 'tech'], 30) : lastOf(f.id, ['law', 'cult', 'union'], 30);
  const aid = annal('demand', { f: f.id, t: `${f.name}의 ${socName(D.g)}이(가) 요구한다: "${D.t}" — ${why}.`, c: [idOf(cause)], w: 2, d: { id: D.id, g: D.g } });
  c.demand = { id: D.id, g: D.g, since: G.year, aid };
  if (f.isPlayer) log(`📣 ${socName(D.g)}의 요구: "${D.t}" (${why}). 받아들이려면 ${demandWantText(D)}. ${SOCY.escalate}년 넘게 미루면 갈등이 터진다${D.id === 'localAutonomy' ? ' (거듭 미루면 먼 곳의 호족이 떨어져 나갈 수 있다)' : ''}.`, 'warn', null, 'civ');
}
// AI: 요구를 낸 집단의 무게와, 그 응답에 반발할 집단의 무게를 견준다. 군사 성향은 덜 들어준다
function societyAI(f) {
  const c = f.civ; if (!c || !c.demand || c.demand.accepted) return;
  const D = DEM_BY[c.demand.id], W = D.want;
  const O = W.pol ? POLICY2[W.pol] : LAWS[W.law[0]].opts[W.law[1]];
  const gain = groupWeight(f, D.g) * 50 + (G.year - c.demand.since) * 2;
  const pain = Object.entries(O.att || {}).filter(([g, v]) => v < 0 && SOC[g]).reduce((s, [g, v]) => s + groupWeight(f, g) * -v, 0);
  const lean = { military: 0.7, econ: 1, diplo: 1.25 }[f.personality] || 1;
  if (gain * lean < pain + 4) return;
  if (W.pol && Object.keys(c.pol).length >= policySlots(f)) {   // 자리를 비운다: 오래된 정책 하나를 거둔다
    const old = Object.keys(c.pol).filter(k => !policyBlock(f, k) && k !== W.pol).sort((a, b) => c.pol[a] - c.pol[b])[0];
    if (old) togglePolicy(f.id, old); else return;
  }
  if (!demandBlock(f, D)) acceptDemand(f.id);
}
