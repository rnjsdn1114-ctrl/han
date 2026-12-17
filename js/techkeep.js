// ===== 잃을 수 있는 기술 (밸런스 v2, 4단계) =====
// 후반 기술은 '유지 조건'이 있다. 조건이 몇 해 끊기면 기술이 퇴화한다: 효과가 사라지고, 다시 배우면 싸다.
// 아는 세력이 많은 기술일수록 싸게 배우고, 처음 개발하는 세력은 비싸게 치른다(따라잡기). 이미 아는 기술이 많을수록 다음 기술은 비싸다.
// 연구력은 세력 규모에 대해 완만하게(지수 0.6) 커진다. 수치는 모두 [가설].
const TECH_KEEP = {
  smelt: { why: '철산지를 다스리거나 철을 아는 세력과 교역', ok: f => owned(f.id).some(r => r.iron) || contacts(f).some(o => rel(f.id, o.id).trade && owned(o.id).some(r => r.iron)) },
  writing: { why: '중앙 관료 1% 이상 또는 외래 문물 30 이상', ok: f => (civOf(f).soc.official || 0) >= 0.01 || civOf(f).foreign >= 30 },
  records: { why: '직할 인구 12,000 이상, 행정 효율 60% 이상', ok: f => f.pop >= 12000 && (civOf(f).eff || 0) >= 0.6 },
  admin: { why: '중앙 통제력 25 이상', ok: f => (civOf(f).central || 0) >= 25 },
  // 재미 조정: 중반 기술 셋에도 바탕을 둔다. 바탕이 한눈에 보이고(기술 탭·계통도), 3년의 여유가 있다 [가설]
  iron: { why: '철산지를 다스리거나 철을 가진 세력과 교역', ok: f => owned(f.id).some(r => r.iron) || contacts(f).some(o => rel(f.id, o.id).trade && owned(o.id).some(r => r.iron)) || f.stock.iron >= 10 },
  calendar: { why: '제단 또는 제례 정비', ok: f => hasBuilding(f, 'altar') || !!(civOf(f).pol || {}).rites },
  masonry: { why: '성벽·궁궐 같은 큰 공사를 유지하거나 돌 20 이상', ok: f => hasBuilding(f, 'walls') || hasBuilding(f, 'palace') || f.stock.stone >= 20 },
  drill: { why: '상비군 (병력이 인구의 2% 이상)', ok: f => f.troops >= 0.02 * totalPop(f) },
  extRes: { why: '교역 상대 하나 이상', ok: f => contacts(f).some(o => rel(f.id, o.id).trade) || regionList().some(r => r.ties[f.id] && r.ties[f.id].trade) },
  tradeTech: { why: '교역 상대나 시장', ok: f => hasBuilding(f, 'market') || contacts(f).some(o => rel(f.id, o.id).trade) },
};
// 배울 때의 조건(TECH_COND, civ.js)도 유지 조건이 된다: 바탕이 사라지면 기술도 잊힌다
const KEEP_IDS = [...new Set([...Object.keys(TECH_KEEP), ...Object.keys(TECH_COND)])].filter(id => !(TECH_BY[id] && TECH_BY[id].region)); // 지역 기술은 잃지 않는다 (DECISIONS_north)
function techKeepOk(f, id) { return (!TECH_KEEP[id] || TECH_KEEP[id].ok(f)) && (!TECH_COND[id] || TC.hard[id] || (TECH_BY[id] && TECH_BY[id].region) || !TECH_COND[id](f)); } // 어려운 길로 배운 사회 조건은 유지 조건이 아니다
function keepWhy(f, id) { return TECH_KEEP[id] && !TECH_KEEP[id].ok(f) ? TECH_KEEP[id].why : (TECH_COND[id] && !TC.hard[id] && TECH_COND[id](f)) || ''; }
const TK = { lapseYears: 3, relearn: 0.7, diffuse: 0.3, pioneer: 1.3, depth: 0.1, rpExp: 0.6, rpK: 1.1 };

// techCost 에 곱한다: 확산 할인(아는 세력 비율)·첫 개발 할증·다시 배우기 할인
function techDiffMul(f, t) {
  if (!BAL.techs) return 1;
  const fs = Object.values(G.factions).filter(o => o.alive && o.id !== f.id);
  const share = fs.length ? fs.filter(o => hasTech(o, t.id)).length / fs.length : 0;
  let m = (share === 0 ? TK.pioneer : 1 - TK.diffuse * share) * (1 + TK.depth * f.techs.length);   // 아는 것이 많을수록 다음 것은 깊다
  if (f.techLost && f.techLost[t.id] != null) m *= TK.relearn;
  if (!t.region) m *= capMul(f);   // 사회가 받아들일 수 있는 앎의 한도 (수용 능력)
  return m;
}

// ===== 사회적 수용 능력 (3차) =====
// 기술은 시간만으로 쌓이지 않는다. 새 앎을 쓰고 이어 갈 사람(장인·상인·관리), 일손과 생산 기반, 바깥과의 교류,
// 정치적 안정, 경쟁하는 이웃이 있어야 사회가 받아들인다. 한도를 넘는 앎은 몹시 비싸고, 한도를 크게 넘으면 이어지지 못한다.
// 정체(한도가 자라지 않음)·발전(한도가 자람)·쇠퇴(인구·안정이 무너져 한도가 줄면 앎이 흩어짐)가 모두 같은 규칙에서 나온다. 수치는 [가설].
const CAP = { base: 1, stage: 1.4, spec: 18, popK: 1.2, popUnit: 8000, foreign: 30, trade: 0.4, tradeMax: 2, stabHi: 55, stabLo: 35, rival: 0.5, overK: 0.8, overExp: 1.3, dropOver: 4, dropYears: 6 };
function capacityParts(f) {
  const c = f.civ || { soc: {}, foreign: 0 }, s = c.soc || {};
  const spec = (s.artisan || 0) + (s.merchant || 0) + (s.official || 0);
  const tp = typeof tradePartners === 'function' ? tradePartners(f) : 0;
  const mine = f.techs.filter(id => !(TECH_BY[id] && TECH_BY[id].region)).length;
  const rival = contacts(f).some(o => o.techs.length > f.techs.length + 1) ? CAP.rival : 0;
  const ws = owned(f.id).reduce((x, r) => x + bl(r, 'workshop') + bl(r, 'smelter'), 0);
  return {
    base: CAP.base, stage: CAP.stage * f.stage, spec: CAP.spec * spec, pop: CAP.popK * Math.log2(1 + totalPop(f) / CAP.popUnit),
    prod: Math.min(2, ws * 0.3), foreign: (c.foreign || 0) / CAP.foreign, trade: Math.min(CAP.tradeMax, tp * CAP.trade),
    stab: f.stab >= CAP.stabHi ? 1 : f.stab < CAP.stabLo ? -2 : 0, rival, mine,
  };
}
function techCapacity(f) { const p = capacityParts(f); return p.base + p.stage + p.spec + p.pop + p.prod + p.foreign + p.trade + p.stab + p.rival; }
function capMul(f) {
  if (!BAL.capacity) return 1;
  const p = capacityParts(f), over = p.mine + 1 - techCapacity(f);
  return over > 0 ? 1 + CAP.overK * Math.pow(over, CAP.overExp) : 1;
}
// 한도를 크게 넘긴 채 몇 해가 지나면, 바탕이 가장 얕은(가장 늦게 익힌 높은 단계) 앎 하나가 이어지지 못한다
function capacityYear(f) {
  if (!f.alive || !BAL.capacity || f.commandery) return;
  const p = capacityParts(f), cap = techCapacity(f), over = p.mine - cap;
  f.capOver = over >= CAP.dropOver ? (f.capOver || 0) + 1 : 0;
  if (f.capOver < CAP.dropYears) return;
  f.capOver = 0;
  const id = f.techs.filter(x => TECH_BY[x] && !TECH_BY[x].region && !f.techs.some(y => ((TECH_BY[y] && TECH_BY[y].req) || []).includes(x))).sort((a, b) => TECH_BY[b].stage - TECH_BY[a].stage)[0];
  if (!id) return;
  const T = TECH_BY[id];
  f.techs = f.techs.filter(x => x !== id); (f.techLost = f.techLost || {})[id] = G.year; if (f.research.cur === id) f.research.cur = null; civDirty(f);
  annal('techloss', { f: f.id, t: `${f.name}이(가) ${T.name}을(를) 이어 가지 못했다 — 앎(${p.mine})이 사회가 받아들일 수 있는 한도(${Math.round(cap)})를 크게 넘었다.`, c: [idOf(lastOf(f.id, ['decline', 'split', 'famine', 'conquest'], 20))], w: 1 });
  if (f.isPlayer) log(`📉 '${T.name}'을(를) 이어 가지 못했다: 앎이 사회의 수용 능력(${Math.round(cap)})을 크게 넘었다. 장인·관리·교역·인구가 늘면 한도가 자란다.`, 'bad', null, 'civ');
}
// 세력 연구력의 규모 보정 (calcFaction 에서)
function rpScale(rp) { return BAL.techs ? TK.rpK * Math.pow(Math.max(0, rp), TK.rpExp) : rp; }
// 해마다: 유지 조건을 보고, 끊긴 지 lapseYears 년이면 퇴화
function techKeepYear(f) {
  capacityYear(f);
  if (!f.alive || !BAL.techs) return;
  f.techLapse = f.techLapse || {};
  for (const id of KEEP_IDS) {
    if (!hasTech(f, id)) { delete f.techLapse[id]; continue; }
    if (techKeepOk(f, id)) { delete f.techLapse[id]; continue; }
    const n = f.techLapse[id] = (f.techLapse[id] || 0) + 1, T = TECH_BY[id];
    if (n === 1 && f.isPlayer) log(`⚠ '${T.name}'의 바탕이 흔들린다: ${keepWhy(f, id)}. ${TK.lapseYears}년 안에 되살리지 못하면 잊힌다.`, 'warn', null, 'civ');
    if (n >= TK.lapseYears) {
      f.techs = f.techs.filter(x => x !== id); (f.techLost = f.techLost || {})[id] = G.year; delete f.techLapse[id];
      if (f.research.cur === id) f.research.cur = null;
      if (typeof civDirty === 'function') civDirty(f);
      if (!f.isPlayer) annal('techloss', { f: f.id, t: `${f.name}이(가) ${T.name}을(를) 잊었다 — ${keepWhy(f, id) || '바탕이 무너졌다'}.`, c: [idOf(lastOf(f.id, ['split', 'decline', 'conquest', 'famine'], 10))], w: 1 });
      if (f.isPlayer) { log(`📉 '${T.name}'을(를) 잃었다. 다시 배우면 ${Math.round(TK.relearn * 100)}% 값에 익힌다.`, 'bad', null, 'civ'); remember(f, 'techloss', `${T.name}의 쇠퇴`, `${keepWhy(f, id)} — 그 바탕이 무너져 기술이 잊혔다.`); }
    }
  }
}
