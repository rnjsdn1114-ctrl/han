// ===== 네 축 고리: 기술 · 사회 · 문화 · 정치가 서로 되돌려 주는 길 =====
// 설계: docs/DESIGN_tree_links.md (과제 3, A 우선순위 = 비어 있던 세 칸)
//   6  정치 → 기술 : 정책·법·형성의 길이 기술 친화(techAffinity)에 한 줄씩 더해진다
//   8  문화 → 사회 : 문화 성향(CULTURES.lean)·전통·국가 제례가 사회 목표치와 태도를 움직인다
//   11 문화 → 정치 : 신앙·전통이 법의 문을 대신 열고(대체 조건), 반대 전통은 개정을 무겁게 한다
// 새 상태값·저장 필드는 없다. 기존 합산식(친화·soc 목표치·태도·정당성·법 개정 진행)에 항 하나씩만 더한다.
// 모든 고리는 LINKS 목록에 한 줄로 등록돼 있어, 화면(과제 4)은 계산식을 다시 읽지 않고 linksOn(f)만 보면 된다.
// 수치는 모두 [가설].

const LK = {
  polAff: 0.12,   // 정책 하나가 갈래 친화에 더하는 몫 (국가 성격 0.2~0.25보다 작게)
  lawAff: 0.1,    // 법이 특정 기술 친화에 더하는 몫
  formAff: 0.1,   // 형성의 길이 기술을 끌어오는 몫 (가장 강한 길이 0.25 이상일 때)
  leanSoc: 0.02,  // 문화 성향이 사회 목표치에 더하는 최대치 (성향 인구 100%일 때)
  tradSoc: 0.01,  // 전통 하나가 집단 목표치에 더하는 몫
  cultAtt: 4,     // 국가 제례가 집단 태도에 주는 크기
  slowMul: 1.5,   // 반대 전통이 있을 때 법 개정에 드는 기간 배수
  ritesK: 5,      // 제례 정비 정당성: 국가 제례 신앙 40%를 기준으로 ±
};

// 축 이름 (화면·설명용)
const AXES = { tech: '기술', soc: '사회', cul: '문화', pol: '정치' };

// 고리 목록: from→to, 이름, 켜졌는지(on), 무엇에 닿는지(dst), 한 줄 까닭(why)
const LINKS = [
  // --- 6 정치 → 기술: 정책 ---
  ...[['agri', 'agri', '권농'], ['resource', 'prod', '산림·광산 관리'], ['mobilize', 'mil', '상비 동원'], ['commerce', 'trade', '교역 진흥'], ['direct', 'soc', '관리 파견'], ['survey', 'soc', '토지 조사']]
    .map(([p, br, nm]) => ({ id: 'pol_' + p, from: 'pol', to: 'tech', name: `${nm} → ${({ agri: '농업', prod: '생산', mil: '군사', soc: '사회', trade: '교역' })[br]} 기술`,
      on: (f, c) => !!c.pol[p], aff: { br, v: LK.polAff }, why: `정책 '${nm}'이 그 갈래의 기술을 익히기 쉽게 한다` })),
  // --- 6 정치 → 기술: 법 ---
  { id: 'law_written', from: 'pol', to: 'tech', name: '성문 율령 → 기록·행정', on: (f, c) => c.laws.code === 'written', aff: { ids: ['records', 'admin'], v: LK.lawAff }, why: '글로 적은 법이 장부와 관청을 부른다' },
  { id: 'law_council', from: 'pol', to: 'tech', name: '연맹 합의 → 행정 어려움', on: (f, c) => c.laws.power === 'council', aff: { ids: ['admin'], v: -LK.lawAff }, why: '수장들이 함께 정하는 나라는 중앙 관청을 꺼린다' },
  { id: 'law_nobleLand', from: 'pol', to: 'tech', name: '귀족 사유 → 철기·무기', on: (f, c) => c.laws.land === 'noble', aff: { ids: ['iron', 'weapons'], v: LK.lawAff }, why: '땅과 사람을 거느린 수장층이 쇠를 쥔다' },
  // --- 6 정치 → 기술: 형성의 길 ---
  ...[['trade', ['route', 'ship'], '교역의 길'], ['conquest', ['org'], '정복의 길'], ['rite', ['calendar', 'rite'], '제의의 길'], ['confed', ['fort'], '연맹의 길']]
    .map(([k, ids, nm]) => ({ id: 'form_' + k, from: 'pol', to: 'tech', name: `${nm} → ${ids.map(x => TECH_BY[x] ? TECH_BY[x].name : x).join('·')}`,
      on: f => { const b = typeof bestPath === 'function' && f.civ ? bestPath(f) : null; return !!(b && b.k === k && b.s >= 0.25); }, aff: { ids, v: LK.formAff }, why: `나라가 ${nm}로 서 가며 그에 맞는 기술을 찾는다` })),

  // --- 8 문화 → 사회: 문화 성향 ---
  { id: 'lean_agr', from: 'cul', to: 'soc', name: '농경 풍속 → 농민', on: f => leanShare(f, 'agr') > 0.05, soc: f => ({ farmer: LK.leanSoc * leanShare(f, 'agr') }), why: '벼농사·씨뿌리기 제사가 몸에 밴 사람들은 농민으로 남는다' },
  { id: 'lean_trd', from: 'cul', to: 'soc', name: '교역 풍속 → 상인', on: f => leanShare(f, 'trd') > 0.05, soc: f => ({ merchant: LK.leanSoc * leanShare(f, 'trd') }), why: '포구와 쇠를 오가던 풍속이 상인을 낳는다' },
  { id: 'lean_mil', from: 'cul', to: 'soc', name: '무예 풍속 → 전사층', on: f => leanShare(f, 'mil') > 0.05, soc: f => ({ noble: LK.leanSoc * leanShare(f, 'mil') }), why: '말 타고 활 쏘는 풍속이 전사 수장층을 키운다' },
  { id: 'lean_rit', from: 'cul', to: 'soc', name: '제의 풍속 → 수장층', on: f => leanShare(f, 'rit') > 0.05, soc: f => ({ noble: LK.leanSoc * leanShare(f, 'rit') }), why: '제사를 주관하는 집안이 수장층이 된다' },
  // --- 8 문화 → 사회: 전통 ---
  ...[['ironLand', 'artisan', '쇠의 나라', '수공업자'], ['tumuli', 'noble', '큰 무덤의 전통', '귀족'], ['letters', 'official', '문자 기록', '관료'], ['confed', 'local', '연맹의 전통', '지방 유력자'], ['openness', 'merchant', '외래 문물 수용', '상인']]
    .map(([t, g, nm, gn]) => ({ id: 'trad_' + t, from: 'cul', to: 'soc', name: `${nm} → ${gn}`, on: (f, c) => !!c.trad[t], soc: () => ({ [g]: LK.tradSoc }), why: `전통 '${nm}'이 ${gn}을 길러 낸다` })),
  // --- 8 문화 → 사회: 국가 제례 ---
  { id: 'cult_shaman', from: 'cul', to: 'soc', name: '무격 제례 → 씨족 호감', on: (f, c) => c.cult === 'shaman', att: { clan: LK.cultAtt, official: -LK.cultAtt / 2 }, why: '천군과 소도는 씨족의 신앙이다' },
  { id: 'cult_heaven', from: 'cul', to: 'soc', name: '하늘 제례 → 관료 호감·귀족 견제', on: (f, c) => c.cult === 'heaven', att: { official: LK.cultAtt, noble: -LK.cultAtt / 2 }, why: '하늘의 아들인 왕 아래 수장들은 한 단계 낮아진다' },
  { id: 'cult_ancestor', from: 'cul', to: 'soc', name: '조상 제례 → 귀족 호감', on: (f, c) => c.cult === 'ancestor', att: { noble: LK.cultAtt }, why: '조상 사당은 혈통 있는 집안을 높인다' },

  // --- 11 문화 → 정치: 대체 조건 (법의 문을 다른 길로 연다) ---
  { id: 'alt_royal', from: 'cul', to: 'pol', name: '하늘 제례 → 왕권 중심을 일찍', law: ['power', 'royal'], on: (f, c) => c.cult === 'heaven' && (c.faith.heaven || 0) >= 0.3 && f.stage >= 2,
    why: '하늘 숭배가 국가 제례이고 하늘 신앙 30% 이상이면, 부족 연맹 단계에서도 왕권을 세울 수 있다' },
  { id: 'alt_rank', from: 'cul', to: 'pol', name: '큰 무덤의 전통 → 엄격한 신분', law: ['status', 'rank'], on: (f, c) => !!c.trad.tumuli, why: '큰 무덤으로 권위를 드러낸 수장층은 신분의 벽을 먼저 세운다' },
  { id: 'alt_lineal', from: 'cul', to: 'pol', name: '조상 제례 → 부계 직계 상속', law: ['inherit', 'lineal'], on: (f, c) => c.cult === 'ancestor' && (c.faith.ancestor || 0) >= 0.3 && f.stage >= 2,
    why: '조상 숭배가 국가 제례이고 조상 신앙 30% 이상이면, 부족 연맹 단계에서도 직계 상속을 세울 수 있다' },
  // --- 11 문화 → 정치: 반대 전통이 개정을 무겁게 ---
  { id: 'slow_royal', from: 'cul', to: 'pol', name: '연맹의 전통 → 왕권 개정 느림', slow: ['power', 'royal'], on: (f, c) => !!c.trad.confed, why: '수장들이 함께 정해 온 나라는 왕 한 사람에게 쉽게 힘을 모아 주지 않는다' },
  { id: 'slow_council', from: 'cul', to: 'pol', name: '중앙 집권의 전통 → 연맹 개정 느림', slow: ['power', 'council'], on: (f, c) => !!c.trad.centralized, why: '왕의 명령이 당연해진 나라는 수장 회의로 쉽게 돌아가지 않는다' },
  { id: 'slow_custom', from: 'cul', to: 'pol', name: '문자 기록 → 관습법 복귀 느림', slow: ['code', 'custom'], on: (f, c) => !!c.trad.letters, why: '글로 남긴 법은 쉽게 잊히지 않는다' },
  // --- 11 문화 → 정치: 제례 정비의 정당성은 국가 제례를 믿는 이만큼 ---
  { id: 'rites_faith', from: 'cul', to: 'pol', name: '국가 제례 신앙 → 제례 정비 정당성', on: (f, c) => !!c.pol.rites, legit: (f, c) => LK.ritesK * ((c.faith[c.cult] || 0) - 0.4) / 0.4 * c.eff,
    why: '믿는 이가 많은 신에게 지내는 국가 제사일수록 권위가 선다' },
];
const LINK_BY = {}; LINKS.forEach(L => LINK_BY[L.id] = L);

// 문화 성향 인구 비중 (0~1): CULTURES[k].lean 이 같은 문화들의 합
function leanShare(f, lean) {
  let s = 0; for (const k in CULTURES) if (CULTURES[k].lean === lean) s += cultureShare(f, k);
  return s;
}
const linkOn = (f, L) => { try { return !!(f.civ && L.on(f, f.civ)); } catch (e) { return false; } };
// 지금 켜진 고리 목록 (화면용)
function linksOn(f) { return f && f.civ ? LINKS.filter(L => linkOn(f, L)) : []; }

// ---------- 합산식에 들어가는 항 ----------
// 기술 친화 (techciv.js techAffinity) — [이름, 값] 쌍
function linkAff(f, t) {
  const out = [];
  for (const L of LINKS) if (L.aff && (L.aff.br === t.br || (L.aff.ids && L.aff.ids.includes(t.id))) && linkOn(f, L)) out.push([L.name, L.aff.v]);
  return out;
}
// 사회 목표치 (civ.js 3단계) — T에 직접 더한다
function linkSoc(f, T) {
  for (const L of LINKS) if (L.soc && linkOn(f, L)) { const d = L.soc(f); for (const k in d) if (k in T) T[k] += d[k]; }
}
// 집단 태도 (civ.js 5단계)
function linkAtt(f) {
  const a = {}; for (const L of LINKS) if (L.att && linkOn(f, L)) for (const k in L.att) a[k] = (a[k] || 0) + L.att[k];
  return a;
}
// 정당성 (civ.js 8단계)
function linkLegit(f) { let s = 0; for (const L of LINKS) if (L.legit && linkOn(f, L)) s += L.legit(f, f.civ); return s; }
// 법의 대체 조건: 기존 req가 막아도 이 고리가 켜져 있으면 연다
function linkLawAlt(f, k, o) { return LINKS.find(L => L.law && L.law[0] === k && L.law[1] === o && linkOn(f, L)) || null; }
// 법 개정 진행 배수 (1 = 보통, 작을수록 느림)
function linkLawSpeedMul(f, k, o) { return LINKS.some(L => L.slow && L.slow[0] === k && L.slow[1] === o && linkOn(f, L)) ? 1 / LK.slowMul : 1; }
