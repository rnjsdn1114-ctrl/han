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
  return m;
}
// 세력 연구력의 규모 보정 (calcFaction 에서)
function rpScale(rp) { return BAL.techs ? TK.rpK * Math.pow(Math.max(0, rp), TK.rpExp) : rp; }
// 해마다: 유지 조건을 보고, 끊긴 지 lapseYears 년이면 퇴화
function techKeepYear(f) {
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
      if (f.isPlayer) { log(`📉 '${T.name}'을(를) 잃었다. 다시 배우면 ${Math.round(TK.relearn * 100)}% 값에 익힌다.`, 'bad', null, 'civ'); remember(f, 'techloss', `${T.name}의 쇠퇴`, `${keepWhy(f, id)} — 그 바탕이 무너져 기술이 잊혔다.`); }
    }
  }
}
