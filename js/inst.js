// ===== 기술 방식(변형) · 법의 기풍 =====
// 같은 기술이라도 '어떻게 얻고 어떤 모양으로 만들지'를 고른다. 예: 문자를 한(漢)에서 빌려 오면 싸고 빠르지만
// 외래 의존이 생기고, 스스로 만들면 비싸지만 정당성과 결속을 얻는다. 고를 수 있는 범위는 그 나라의 사회가 정한다.
// 방식은 연구를 시작할 때 정하고, 익힌 뒤에는 바뀌지 않는다. 플레이어와 AI가 같은 조건·비용을 쓴다.
// 저장: f.techVar = { 기술id: 방식id }, 연구 중인 방식은 f.research.var. 수치는 모두 [가설].
//
// 방식 항목: name, desc, cost(비용 배수), req(f, c) → 막는 이유 또는 null, open(true면 기술 본래의 조건을 건너뛴다),
//   fx(효과, 기술 효과에 더해짐), att(사회 집단 태도), soc(사회 구성 목표 가감), central·legit·foreign(해마다 목표치에 더함),
//   cult(그 신앙이 국가 제례면 정당성 +3), tag(AI 성향: eco·mil·adm·rit), hist(근거 표시)

const TECH_VARIANTS = {
  writing: {
    borrow: { name: '한자 차용', cost: 0.6, tag: 'adm', desc: '한(漢)의 글자를 그대로 빌려 관리와 수장이 쓴다',
      req: (f, c) => c.foreign >= 25 || contacts(f).some(o => hasTech(o, 'writing')) ? null : '외래 문물 25 이상, 또는 문자를 아는 세력과 교류',
      fx: { rp: 0.05 }, att: { official: 4, noble: 3, clan: -4 }, soc: { official: 0.004 }, foreign: 10, hist: '[기록: 창원 다호리 붓, 낙랑과의 교류]' },
    idu: { name: '차자 표기', cost: 1.0, tag: 'adm', open: true, desc: '한자의 소리와 뜻을 빌려 우리말을 적는다',
      req: (f, c) => c.foreign >= 15 && f.stage >= 3 ? null : '외래 문물 15 이상 + 지역 유력 세력 단계',
      fx: { adminCap: 1, integ: 0.1 }, att: { official: 3, local: 3 }, legit: 2, hist: '[기록: 이두·향찰은 삼국 후기 이후의 방식. 여기서는 앞당긴 가설]' },
    native: { name: '고유 문자 창제', cost: 2.2, tag: 'rit', open: true, desc: '우리말에 맞는 글자를 스스로 만든다. 교류가 없어도 된다',
      req: (f, c) => f.stage >= 3 && (c.soc.official >= 0.02 || c.char === 'rit' || c.legit >= 60) ? null : '지역 유력 세력 단계 + (중앙 관료 2% 또는 제의 국가 또는 정당성 60)',
      fx: { rp: 0.1, stab: 2, tax: 0.03 }, att: { farmer: 5, merchant: 3, clan: 2 }, legit: 6, foreign: -10, hist: '[가설: 고대 한반도 고유 문자의 증거는 없다. 대체 역사 선택지]' },
  },
  records: {
    household: { name: '호구 장부', tag: 'mil', desc: '집과 사람 수를 적어 부역과 병력을 고르게 거둔다',
      fx: { levy: 0.01, tax: 0.03 }, att: { official: 4, farmer: -3 }, central: 3 },
    land: { name: '토지 장부', tag: 'eco', desc: '땅의 넓이와 소출을 적어 세금을 매긴다',
      fx: { tax: 0.05, integ: 0.1 }, att: { official: 5, noble: -5, local: -4 }, central: 5 },
    clan: { name: '씨족 단위 장부', cost: 0.8, tag: 'rit', desc: '씨족장이 자기 사람을 책임지고 올린다',
      req: (f, c) => c.soc.clan >= 0.25 ? null : '씨족·부족민 25% 이상',
      fx: { stab: 3, levy: 0.005 }, att: { clan: 8, official: -3 }, central: -3 },
  },
  iron: {
    import: { name: '교역으로 들여옴', cost: 0.7, tag: 'eco', open: true, desc: '쇠를 아는 이웃에게서 덩이쇠를 사 온다',
      req: (f, c) => contacts(f).some(o => hasTech(o, 'iron') && rel(f.id, o.id).trade) ? null : '철기를 아는 세력과 교역 관계',
      fx: { wealth: -0.04, trade: 0.05, ironMul: -0.3 }, att: { merchant: 5 } },
    native: { name: '토착 제철', cost: 1.2, tag: 'mil', desc: '우리 땅의 철광석으로 직접 쇠를 뽑는다 [기록: 변진의 철]',
      req: f => owned(f.id).some(r => r.iron) ? null : '철산지를 직접 다스려야 한다',
      fx: { ironMul: 0.4, prod: 0.05 }, att: { artisan: 6, clan: -2 } },
  },
  rite: {
    heaven: { name: '하늘 제사', tag: 'rit', cult: 'heaven', desc: '나라 전체가 하늘에 큰 제사를 지낸다 [기록: 영고·동맹·무천]',
      req: (f, c) => c.faith.heaven >= 0.2 ? null : '하늘 숭배 20% 이상', fx: { infl: 0.05 }, att: { noble: 2 }, legit: 4, central: 2 },
    ancestor: { name: '조상 사당', tag: 'rit', cult: 'ancestor', desc: '시조와 왕실 조상의 사당이 제사의 중심이 된다',
      req: (f, c) => c.faith.ancestor >= 0.2 ? null : '조상 숭배 20% 이상', fx: { stab: 2 }, att: { noble: 5, clan: 3 }, legit: 3 },
    sodo: { name: '소도와 천군', tag: 'eco', cult: 'shaman', desc: '천군이 다스리는 성역을 둔다. 쫓기는 이도 들어가면 잡지 못한다 [기록: 마한의 소도]',
      req: (f, c) => c.faith.shaman >= 0.2 ? null : '무격 신앙 20% 이상', fx: { stab: 3, def: 0.03 }, att: { clan: 6, official: -3 }, legit: 2, central: -3 },
  },
  authority: {
    sacred: { name: '신성 왕권', tag: 'rit', desc: '하늘과 조상의 자손이 다스린다',
      req: (f, c) => c.faith.heaven + c.faith.ancestor >= 0.5 ? null : '하늘·조상 신앙 합 50% 이상', fx: { infl: 0.05 }, att: { noble: -3, clan: 2 }, legit: 6, central: 4 },
    war: { name: '전쟁 지도자', tag: 'mil', desc: '싸움에서 이긴 자가 다스린다',
      req: (f, c) => c.char === 'mil' || c.wins >= 2 ? null : '군사 국가이거나 승전 2회', fx: { morale: 5, atk: 0.03 }, att: { noble: -2, farmer: -2 }, central: 3 },
    elders: { name: '장로 합의', tag: 'eco', desc: '수장들이 모여 우두머리를 세우고 함께 다스린다 [기록: 제가회의·화백]',
      req: (f, c) => c.laws.power === 'council' ? null : '법: 연맹 합의', fx: { stab: 3 }, att: { noble: 5, local: 6 }, central: -4 },
  },
  org: {
    tribal: { name: '부족 징병', cost: 0.8, tag: 'eco', desc: '씨족마다 장정을 내고 씨족장이 이끈다',
      req: (f, c) => c.soc.clan >= 0.3 ? null : '씨족·부족민 30% 이상', fx: { levy: 0.02, upkeep: -0.1 }, att: { clan: 3 } },
    standing: { name: '상비 직업군', cost: 1.3, tag: 'mil', desc: '왕이 먹이고 부리는 전사 집단을 둔다',
      req: (f, c) => c.soc.official >= 0.015 || c.central >= 40 ? null : '중앙 관료 1.5% 또는 중앙 통제력 40', fx: { morale: 8, atk: 0.05, upkeep: 0.1 }, att: { farmer: 2, noble: -3 }, central: 3 },
    tuntian: { name: '둔전병', tag: 'eco', desc: '병사가 변경의 땅을 갈며 지킨다 [가설: 중국의 제도를 빌린 상상]',
      req: (f, c) => c.char === 'agr' || c.path.agr >= c.path.mil ? null : '농경 성향이 군사 성향보다 강해야 한다', fx: { food: 0.04, levy: 0.01 }, att: { farmer: -2 } },
  },
  market: {
    royal: { name: '왕실 관리 시장', tag: 'adm', desc: '시장을 관청이 열고 닫으며 세금을 거둔다',
      req: (f, c) => c.central >= 30 ? null : '중앙 통제력 30', fx: { tax: 0.04, wealth: 0.03 }, att: { merchant: -4, official: 3 }, central: 2 },
    free: { name: '자유 시장', tag: 'eco', desc: '상인과 수장들이 스스로 장을 연다',
      req: (f, c) => c.soc.merchant >= 0.02 ? null : '상인 2% 이상', fx: { trade: 0.15 }, att: { merchant: 8, noble: -2 }, foreign: 4 },
  },
  calendar: {
    borrowed: { name: '외래 역법 차용', cost: 0.7, tag: 'eco', open: true, desc: '한(漢)의 달력을 받아 쓴다',
      req: (f, c) => c.foreign >= 30 || contacts(f).some(o => hasTech(o, 'calendar')) ? null : '외래 문물 30 또는 역법을 아는 세력과 교류', fx: { food: 0.02 }, foreign: 3 },
    observe: { name: '독자 관측', cost: 1.4, tag: 'rit', desc: '제단에서 해와 별을 지켜보며 스스로 셈한다',
      req: f => hasBuilding(f, 'altar') ? null : '제단', fx: { food: 0.03 }, att: { noble: 2 }, legit: 4 },
  },
};

// ---------- 법의 기풍: '법의 형태'에 두 가지를 더한다 ----------
Object.assign(LAWS.code.opts, {
  strict: { name: '엄한 형률', desc: '무거운 형벌로 명령을 따르게 한다', req: f => !hasTech(f, 'writing') || f.stage < 4 ? '문자 수용 기술, 초기 정치체 단계 필요' : civOf(f).char === 'mil' || civOf(f).central >= 40 ? null : '군사 국가이거나 중앙 통제력 40',
    att: { clan: -14, official: 12, local: -12, farmer: -4 }, fx: { integ: 0.25, tax: 0.08, stab: -2 }, central: 16, hist: '[가설: 진(秦)·한(漢) 율령의 형벌 중심 기풍]' },
  ritual: { name: '예와 교화', desc: '예법과 제사로 위아래를 바로잡는다', req: f => !hasTech(f, 'writing') || f.stage < 4 ? '문자 수용 기술, 초기 정치체 단계 필요' : civOf(f).char === 'rit' || civOf(f).faith.ancestor >= 0.3 ? null : '제의 국가이거나 조상 숭배 30%',
    att: { clan: -4, official: 10, noble: 6 }, fx: { integ: 0.1, stab: 3 }, central: 8, legit: 5, hist: '[가설: 예치(禮治)의 기풍]' },
});

// ---------- 조회 ----------
const techVariants = id => TECH_VARIANTS[id] || null;
const varOf = (f, id) => f.techVar && f.techVar[id] && TECH_VARIANTS[id] ? TECH_VARIANTS[id][f.techVar[id]] : null;
function varBlock(f, t, v) {
  const V = TECH_VARIANTS[t.id] && TECH_VARIANTS[t.id][v]; if (!V) return '없는 방식';
  const w = V.req ? V.req(f, civOf(f)) : null; if (w) return w;
  if (!V.open && TECH_COND[t.id]) return TECH_COND[t.id](f);
  return null;
}
// 본래 조건이 막혀도 그것을 건너뛰는 방식이 열려 있으면 연구할 수 있다
function varBypass(f, t) { const vs = TECH_VARIANTS[t.id]; return !!vs && Object.keys(vs).some(v => vs[v].open && !varBlock(f, t, v)); }
function varCostMul(f, t, v) {
  if (v === undefined) v = f.research.cur === t.id ? f.research.var : null;
  const V = v && TECH_VARIANTS[t.id] && TECH_VARIANTS[t.id][v];
  return V && V.cost ? V.cost : 1;
}
// 사회와 맞는 정도: 태도 변화 × 집단의 무게 + 성향 + 비용
function varScore(f, t, v, want) {
  const V = TECH_VARIANTS[t.id][v], c = civOf(f);
  let s = 0; for (const g in V.att || {}) s += V.att[g] * (c.soc[g] || 0) * SOC[g].w * 3;
  want = want || { military: 'mil', econ: 'eco', diplo: 'rit', player: 'adm' }[f.personality];
  if (V.tag === want) s += 3;
  s += (V.legit || 0) * 0.4 - ((V.cost || 1) - 1) * 4;
  return s;
}
function bestVariant(f, t, want) {
  const vs = TECH_VARIANTS[t.id]; if (!vs) return null;
  const ok = Object.keys(vs).filter(v => !varBlock(f, t, v));
  return ok.sort((a, b) => varScore(f, t, b, want) - varScore(f, t, a, want))[0] || null;
}
// 연구 시작: 방식을 고른다(안 고르면 사회에 가장 맞는 것). 막혔으면 이유를 돌려준다.
function varStart(f, t, v) {
  if (!TECH_VARIANTS[t.id]) { f.research.var = null; return null; }
  // 잃었다가 다시 배우는 기술은 예전 방식을 그대로 쓴다
  if (f.techVar && f.techVar[t.id]) { f.research.var = f.techVar[t.id]; return null; }
  if (!v) v = bestVariant(f, t);
  if (!v || v === 'plain') { // 맞는 방식이 없으면 특별한 효과 없이 기본으로 익힌다 (기술 본래의 조건은 지켜야 한다)
    const raw = TECH_COND[t.id] ? TECH_COND[t.id](f) : null; if (raw) return raw;
    f.research.var = null; return null;
  }
  const b = varBlock(f, t, v); if (b) return `${TECH_VARIANTS[t.id][v].name}: ${b}`;
  f.research.var = v; return null;
}
function varLearn(f, id) {
  const vs = TECH_VARIANTS[id]; if (!vs) return null;
  const again = f.techVar && f.techVar[id];
  const v = again || (f.research.var && vs[f.research.var] ? f.research.var : null);
  f.research.var = null;
  if (!v) return null;
  (f.techVar = f.techVar || {})[id] = v;
  if (again) { civDirty(f); return vs[v]; }
  if (f.civ) { civDirty(f); remember(f, 'tech', `${TECH_BY[id].name}: ${vs[v].name}`, vs[v].desc + (vs[v].hist ? ' ' + vs[v].hist : ''), { legit: vs[v].legit ? 1 : 0 }); }
  return vs[v];
}
// 기술을 잃어도(밸런스 v2 퇴화) f.techVar는 남긴다. hasTech가 거짓이면 효과만 꺼진다.

// ---------- 효과 (civ.js에서 읽는다) ----------
function eachVar(f, fn) { if (!f.techVar) return; for (const id in f.techVar) { const V = varOf(f, id); if (V && hasTech(f, id)) fn(V, id); } }
function varFxAll(f) { const v = {}; eachVar(f, V => { for (const k in V.fx || {}) v[k] = (v[k] || 0) + V.fx[k]; }); return v; }
function varAtt(f) { const v = {}; eachVar(f, V => { for (const k in V.att || {}) v[k] = (v[k] || 0) + V.att[k]; }); return v; }
function varSum(f, key) { let s = 0; eachVar(f, V => { s += V[key] || 0; if (key === 'legit' && V.cult && f.civ && f.civ.cult === V.cult) s += 3; }); return s; }
function varSoc(f, T) { eachVar(f, V => { for (const k in V.soc || {}) T[k] = (T[k] || 0) + V.soc[k]; }); }

// ---------- AI: 법의 형태는 사회에 맞는 기풍으로 ----------
function lawFitPick(f, k, o) {
  if (k !== 'code' || o !== 'written') return o;
  const c = civOf(f), fit = O => Object.entries(O.att || {}).reduce((s, [g, v]) => s + v * (c.soc[g] || 0) * SOC[g].w, 0) + (O.legit || 0) * 0.3;
  const ok = ['written', 'strict', 'ritual'].filter(x => !lawBlock(f, k, x));
  return ok.sort((a, b) => fit(LAWS.code.opts[b]) - fit(LAWS.code.opts[a]))[0] || o;
}
