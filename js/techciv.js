// ===== 기술과 나라의 성격 (docs/DESIGN_tech_civ.md) =====
// 다섯 고리: ① 친화(무엇을 더 쉽게 배우나) ② 실천 경험(하는 일에서 배운다) ③ 정착(사회가 받아들이는 속도)
// ④ 모습(같은 기술도 나라마다 다르게 자리 잡는다) ⑤ 파장·공명(기술이 다시 나라를 바꾼다).
// 효과는 지금처럼 fx(f, key)를 거쳐 기존 공식에 더해지고, 해마다의 계산은 civYear 안에서 techCivYear(f)가 한다.
// 플레이어와 AI가 같은 규칙을 쓴다. 수치는 모두 [가설] 초안이다. 난수는 AI 연구 선택의 작은 흔들림(rnd)뿐이다.
// 저장(처음 필요할 때 만든다): f.xp(갈래별 경험), f.adopt(기술별 정착도 0~100, 없으면 100으로 본다),
//   f.techForm(정해진 모습), f.formPick(플레이어가 미리 고른 모습), f.tcPush(밀어붙인 해), f.tcBattle(올해 치른 전투 수),
//   f.civ.res(형성된 공명) · f.civ.resCnt · f.civ.resOff

const TC = {
  affK: 0.5, affMin: 0.75, affMax: 1.3,        // 친화 배수 = clamp(1 − affK × 점수)
  xpDecay: 0.95, xpSame: 1, xpOther: 0.25, xpK: 0.05, // 경험은 해마다 5% 옅어지고, 연구에 (같은 갈래 100% + 다른 갈래 25%) × 0.05 가 더해진다
  adoptBase: 25, formAt: 50, offFit: 0.6, pushAmt: 30, pushCost: { wealth: 25, inf: 10 }, pushYears: 5,
  hard: { writing: 1.8, calendar: 1.8, masonry: 1.5, tools: 1.5, records: 1.8 }, // 조건을 못 채우면 비싸게 배우는 '어려운 길'
  resYearsOff: 3,
};

// ---------- 공통 계산 ----------
function tcRegs(f) {
  const regs = owned(f.id), n = Math.max(1, regs.length);
  const avg = k => regs.reduce((s, r) => s + landOf(r)[k], 0) / n;
  return { regs, n, farm: avg('farm'), forest: avg('forest'), pasture: avg('pasture'),
    riverPlain: regs.filter(r => r.terrain === 'river' || r.terrain === 'plain').length / n,
    water: regs.filter(r => r.coastal || r.terrain === 'river').length / n, coastal: regs.filter(r => r.coastal).length / n,
    iron: regs.some(r => r.iron), ws: regs.reduce((s, r) => s + bl(r, 'workshop'), 0), ports: regs.reduce((s, r) => s + bl(r, 'port'), 0) };
}
function tradePartners(f) { return contacts(f).filter(o => rel(f.id, o.id).trade).length + regionList().filter(r => r.ties[f.id] && r.ties[f.id].trade).length; }
const pctS = v => Math.round(v * 100) + '%';

// ---------- ① 친화 ----------
// 갈래별 요인. 각 요인은 '보통 나라'를 0으로 두고 + 면 쉽고 − 면 어렵다.
const TECH_AFFINITY = {
  agri: (f, c, R) => [['농민 비중 ' + pctS(c.soc.farmer), (c.soc.farmer - 0.38) * 2], ['농지 비율 ' + pctS(R.farm), (R.farm - 0.38) * 1.5],
    ['하천·평야 칸 ' + pctS(R.riverPlain), (R.riverPlain - 0.55) * 0.4], ['농경 성향', c.char === 'agr' ? 0.25 : 0]],
  prod: (f, c, R) => [['수공업자 비중 ' + pctS(c.soc.artisan), (c.soc.artisan - 0.05) * 6], ['공방 ' + R.ws + '곳', Math.min(0.3, R.ws / R.n * 0.15) - 0.1],
    ['철산지', R.iron ? 0.15 : 0], ['산림(숯) ' + pctS(R.forest), (R.forest - 0.3) * 0.4]],
  mil: (f, c) => [['군사 성향', c.char === 'mil' ? 0.25 : 0], ['최근 전투', Math.min(0.3, (f.xp ? f.xp.mil : 0) * 0.02)], ['귀족·전사층 ' + pctS(c.soc.noble), (c.soc.noble - 0.04) * 4]],
  soc: (f, c) => [['중앙 관료 ' + pctS(c.soc.official), (c.soc.official - 0.02) * 10], ['귀족 ' + pctS(c.soc.noble), (c.soc.noble - 0.04) * 3], ['정당성 ' + Math.round(c.legit), (c.legit - 50) / 150]],
  trade: (f, c, R) => [['상인 비중 ' + pctS(c.soc.merchant), (c.soc.merchant - 0.03) * 8], ['해안·강길 칸 ' + pctS(R.water), (R.water - 0.5) * 0.4],
    ['교역 상대 ' + tradePartners(f), Math.min(0.3, tradePartners(f) * 0.06) - 0.15], ['교역 성향', c.char === 'trd' ? 0.2 : 0]],
};
// 기술마다 더 붙는 요인
const TECH_AFFINITY_X = {
  writing: (f, c) => [['외래 문물 ' + Math.round(c.foreign), (c.foreign - 40) / 150]],
  records: (f, c) => [['외래 문물 ' + Math.round(c.foreign), (c.foreign - 40) / 200]],
  calendar: (f, c) => [['하늘 신앙 ' + pctS(c.faith.heaven), (c.faith.heaven - 0.25) * 0.8]],
  cart: (f, c, R) => [['초지 ' + pctS(R.pasture), (R.pasture - 0.13) * 2]],
  admin: (f, c) => [['문자·기록', hasTech(f, 'writing') || hasTech(f, 'records') ? 0.15 : 0], ['지방 유력자의 무게', -(c.soc.local * SOC.local.w / socWeight(c) - 0.15) * 1.5]],
  ship: (f, c, R) => [['바닷가 칸 ' + pctS(R.coastal), (R.coastal - 0.3) * 0.4]],
  // 지역 기술 (DECISIONS_north)
  maekBow: f => [['맥 문화 ' + pctS(cultureShare(f, 'maek')), (cultureShare(f, 'maek') - 0.2) * 0.6], ['졸본·국내의 산간 세력', isGog(f) ? 0.3 : 0]],
  horse: (f, c, R) => [['초지 ' + pctS(R.pasture), (R.pasture - 0.15) * 2]],
  sanseong: (f, c, R) => { const n = R.regs.filter(r => ['hill', 'mountain', 'forest'].includes(r.terrain)).length / R.n; return [['험지 칸 ' + pctS(n), (n - 0.4) * 0.5]]; },
  ondol: (f, c, R) => { const n = R.regs.filter(r => ['cool', 'cold'].includes(natureOf(r).climate)).length / R.n; return [['추운 칸 ' + pctS(n), (n - 0.3) * 0.5]]; },
  salt: (f, c, R) => [['바닷가 칸 ' + pctS(R.coastal), (R.coastal - 0.3) * 0.5]],
  lacquer: (f, c) => [['외래 문물 ' + Math.round(c.foreign), (c.foreign - 40) / 150]],
};
function socWeight(c) { return SOC_KEYS.reduce((s, k) => s + c.soc[k] * SOC[k].w, 0) || 1; }
function techAffinity(f, t) {
  if (!f.civ || !owned(f.id).length) return { m: 1, s: 0, why: [] };
  const c = civOf(f), R = tcRegs(f);
  const parts = (TECH_AFFINITY[t.br] ? TECH_AFFINITY[t.br](f, c, R) : []).concat(TECH_AFFINITY_X[t.id] ? TECH_AFFINITY_X[t.id](f, c, R) : []).concat(typeof linkAff === 'function' ? linkAff(f, t) : []); // 정치→기술 (links.js)
  const s = parts.reduce((a, p) => a + p[1], 0);
  return { m: clamp(1 - TC.affK * s, TC.affMin, TC.affMax), s, why: parts.filter(p => Math.abs(p[1]) >= 0.02).map(p => ({ t: p[0], v: p[1] })) };
}
const affMul = (f, t) => techAffinity(f, t).m;
// 어려운 길: 사회 조건을 못 채운 기술도 비싸게 배울 수 있다 (자원·지리 조건은 그대로 잠금)
function hardPath(f, t) { const c = TECH_COND[t.id]; return TC.hard[t.id] && c && c(f) ? TC.hard[t.id] : 1; }

// ---------- ② 실천 경험 ----------
const XP_NAMES = { agri: '농업', prod: '생산', mil: '군사', soc: '사회', trade: '교역' };
function xpOf(f) { return f.xp || (f.xp = { agri: 0, prod: 0, mil: 0, soc: 0, trade: 0 }); }
function xpGain(f) {
  const c = civOf(f), R = tcRegs(f), sum = k => R.regs.reduce((s, r) => s + bl(r, k), 0);
  const ties = regionList().filter(r => r.ties[f.id] && (r.ties[f.id].trade || r.ties[f.id].marriage)).length;
  const integ = R.regs.filter(r => r.integ < 100).length, bN = buildingsCount(f), built = Math.max(0, bN - (f.tcBuilt == null ? bN : f.tcBuilt));
  f.tcBuilt = bN;
  return {
    agri: (sum('farm') + sum('irrigation')) * 0.1 + ((f.last.netFood || 0) > 0 ? 0.3 : 0) + (f.famine ? 1 : 0),
    prod: sum('workshop') * 0.2 + sum('smelter') * 0.3 + Math.min(1, (f.last.iron || 0) * 0.05) + built * 0.5,
    mil: (f.tcBattle || 0) * 1 + warsOf(f.id).length * 0.3,
    soc: (c.pending ? 0.6 : 0) + Object.keys(c.pol).length * 0.15 + Math.min(1, integ * 0.1),
    trade: Math.min(2, (f.last.trade || 0) * 0.04) + R.ports * 0.3 + Math.min(1, ties * 0.1),
  };
}
// 한 해에 연구에 더해지는 경험
function xpRp(f, id) {
  const T = TECH_BY[id || f.research.cur]; if (!T || !f.xp) return 0;
  let s = 0; for (const b in f.xp) s += f.xp[b] * (b === T.br ? TC.xpSame : TC.xpOther);
  return s * TC.xpK;
}
// recordBattle에서: 이긴 쪽도 진 쪽도 경험을 얻는다
function techXpBattle(rep) { for (const fid of [rep.att.fid, rep.def.fid]) { const f = G.factions[fid]; if (f) f.tcBattle = (f.tcBattle || 0) + 1; } }

// ---------- ③ 정착 ----------
// 반기는·꺼리는 집단 [가설]
const TECH_SOC = {
  agri1: { up: ['farmer'] }, storage: { up: ['farmer'] }, irrig: { up: ['farmer', 'local'] }, ferment: { up: ['farmer', 'clan'] },
  calendar: { up: ['noble'], down: ['clan'] }, tools: { up: ['farmer', 'artisan'] },
  bronze: { up: ['noble', 'artisan'] }, craft: { up: ['artisan', 'merchant'] }, iron: { up: ['noble', 'artisan'], down: ['clan'], why: '무장과 위세품의 독점' },
  kiln: { up: ['artisan'] }, smelt: { up: ['artisan'], down: ['clan'] },
  weapons: { up: ['noble'] }, fort: { up: ['local'], down: ['farmer'] }, org: { up: ['noble'], down: ['farmer'], why: '상시 동원 부담' },
  masonry: { up: ['official'], down: ['farmer'] }, drill: { up: ['noble'], down: ['farmer'] },
  village: { up: ['clan', 'farmer'] }, rite: { up: ['noble', 'clan'] }, authority: { up: ['noble'], down: ['local'] },
  writing: { up: ['official', 'merchant'], down: ['local', 'clan'] }, records: { up: ['official'], down: ['local', 'farmer'], why: '사람과 땅을 장부에 올리면 수취가 늘어난다' },
  admin: { up: ['official'], down: ['local', 'noble'] },
  maekBow: { up: ['noble'] }, horse: { up: ['noble'], down: ['farmer'] }, sanseong: { up: ['local', 'official'], down: ['farmer'], why: '성 쌓는 부역' }, ondol: { up: ['farmer', 'clan'] },
  salt: { up: ['farmer', 'merchant'] }, lacquer: { up: ['artisan', 'merchant', 'noble'], down: ['clan'] },
  route: { up: ['merchant'] }, market: { up: ['merchant', 'artisan'], down: ['clan'] }, cart: { up: ['merchant', 'farmer'] },
  ship: { up: ['merchant'] }, tradeTech: { up: ['merchant'], down: ['clan'] }, extRes: { up: ['merchant', 'official'] },
};
function adoptOf(f, id) { return f.adopt && f.adopt[id] != null ? f.adopt[id] : 100; }
const adoptFrac = (f, id) => adoptOf(f, id) / 100;
function adoptSpeed(f, id) {
  const c = civOf(f), S = TECH_SOC[id] || {}, W = socWeight(c), T = TECH_BY[id];
  const sup = (S.up || []).reduce((s, g) => s + c.soc[g] * SOC[g].w, 0) / W, opp = (S.down || []).reduce((s, g) => s + c.soc[g] * SOC[g].w, 0) / W;
  const social = clamp(1 + 2 * sup - 3 * opp, 0.3, 1.8), aff = 2 - affMul(f, T);
  const off = f.formPick && f.formPick[id] && !(f.techForm && f.techForm[id]) && formFitGap(f, id) > 0.5 ? TC.offFit : 1;
  return { v: TC.adoptBase * (c.eff || 1) * aff * social * off, sup, opp, social, aff, off };
}
function pushBlock(f, id) {
  if (adoptOf(f, id) >= 100) return '이미 자리 잡음';
  if (f.tcPush && f.tcPush[id] != null && G.year - f.tcPush[id] < TC.pushYears) return '최근에 밀어붙였음';
  if (!canAfford(f, TC.pushCost)) return `재화 ${TC.pushCost.wealth}·영향력 ${TC.pushCost.inf} 필요`;
  return null;
}
function pushAdopt(fid, id) {
  const f = G.factions[fid], b = pushBlock(f, id); if (b) return { ok: false, msg: b };
  pay(f, TC.pushCost); (f.tcPush = f.tcPush || {})[id] = G.year;
  f.adopt[id] = Math.min(100, f.adopt[id] + TC.pushAmt); civDirty(f);
  const down = (TECH_SOC[id] || {}).down || [];
  return { ok: true, msg: `${TECH_BY[id].name}의 정착을 밀어붙였다 (+${TC.pushAmt}).${down.length ? ` ${down.map(g => SOC[g].name).join('·')}의 반발이 커진다.` : ''}` };
}

// ---------- ④ 모습 ----------
// fit(f, c): 클수록 잘 맞는다. 모습은 정착도 50에서 정해진다. 맞지 않는 모습도 미리 고를 수 있지만 정착이 느려진다.
// 효과는 기술 효과의 일부를 다른 쪽으로 옮기는 식으로 적는다(새 효과 키를 만들지 않는다).
const TECH_FORMS = {
  iron: {
    weapon: { name: '철제 무기', desc: '쇠는 먼저 칼과 창, 갑옷이 된다', fit: (f, c) => (c.char === 'mil' ? 1 : 0) + c.soc.noble * 10, fx: { atk: 0.05, def: 0.05, prod: -0.05 }, path: { mil: 0.5 }, soc: { noble: 0.005 } },
    tool: { name: '철제 농구', desc: '쇠는 따비와 낫, 괭이가 된다', fit: (f, c) => (c.char === 'agr' ? 1 : 0) + c.soc.farmer * 2, fx: { atk: -0.08, food: 0.06, labor: 0.1 }, path: { agr: 0.5 }, soc: { farmer: 0.01 } },
    ingot: { name: '덩이쇠 교역', desc: '쇠를 덩이로 만들어 돈처럼 주고받는다', hist: '[기록: 삼국지 위서 동이전 변진조 — 시장에서 철을 돈처럼 쓴다]',
      fit: (f, c) => (c.char === 'trd' ? 1 : 0) + (owned(f.id).some(r => r.iron) ? 0.5 : 0) + Math.min(0.6, tradePartners(f) * 0.15), fx: { atk: -0.08, wealth: 0.06, trade: 0.1 }, path: { trd: 0.5 }, soc: { merchant: 0.004, artisan: 0.004 } },
  },
  writing: {
    ledger: { name: '장부의 문자', desc: '글자는 세금과 사람을 적는 데 먼저 쓰인다', fit: (f, c) => c.soc.official * 40 + c.central / 100, fx: { rp: -0.03, tax: 0.05, integ: 0.1 }, soc: { official: 0.004 }, central: 3 },
    ritual: { name: '의례의 문자', desc: '글자는 제사의 축문과 왕의 계보에 먼저 쓰인다', fit: (f, c) => (c.char === 'rit' ? 1 : 0) + c.legit / 100, fx: { rp: -0.03, infl: 0.08 }, legit: 3, path: { rit: 0.3 } },
    merchant: { name: '상인의 문자', desc: '글자는 물건과 값, 약속을 적는 데 먼저 쓰인다', fit: (f, c) => (c.char === 'trd' ? 1 : 0) + c.soc.merchant * 30, fx: { rp: -0.03, trade: 0.1, infl: 0.03 }, path: { trd: 0.3 }, foreign: 4 },
  },
  calendar: {
    farm: { name: '농사의 달력', desc: '씨뿌리고 거둘 때를 정한다', fit: (f, c) => (c.char === 'agr' ? 1 : 0) + c.soc.farmer * 2, fx: { food: 0.04, storage: 0.1 }, path: { agr: 0.3 } },
    heaven: { name: '하늘의 뜻', desc: '해와 별은 하늘의 뜻을 읽는 글이다. 5월·10월 큰 제사가 나라의 일이 된다 [기록]', fit: (f, c) => (c.char === 'rit' ? 0.5 : 0) + c.faith.heaven * 3, fx: { food: -0.02, infl: 0.05 }, legit: 4, faith: { heaven: 0.04 }, path: { rit: 0.3 } },
  },
  ship: {
    fish: { name: '고깃배', desc: '배는 먼저 바다에서 먹을 것을 건진다', fit: (f, c) => tcRegs(f).coastal * 2, fx: { food: 0.05, trade: -0.08 }, soc: { farmer: 0.005 } },
    trade: { name: '장삿배', desc: '배는 포구와 포구를 잇는 장삿길이 된다', fit: (f, c) => (c.char === 'trd' ? 1 : 0) + c.soc.merchant * 20, fx: { trade: 0.1 }, path: { trd: 0.4 }, foreign: 5, soc: { merchant: 0.004 } },
    war: { name: '싸움배', desc: '배는 바닷가를 지키고 군사를 나른다', fit: (f, c) => (c.char === 'mil' ? 1 : 0) + c.soc.noble * 5, fx: { def: 0.05, trade: -0.08 }, path: { mil: 0.4 } },
  },
  // 아래는 PR #4의 '방식' 가운데 모양에 해당하던 것을 옮겨 온 것
  records: {
    household: { name: '호구 장부', desc: '집과 사람 수를 적어 부역과 병력을 고르게 거둔다', fit: (f, c) => (c.char === 'mil' ? 0.8 : 0) + c.central / 100, fx: { levy: 0.01, tax: 0.03 }, att: { official: 4, farmer: -3 }, central: 3 },
    land: { name: '토지 장부', desc: '땅의 넓이와 소출을 적어 세금을 매긴다', fit: (f, c) => (c.char === 'agr' ? 0.8 : 0) + c.soc.official * 20, fx: { tax: 0.05, integ: 0.1 }, att: { official: 5, noble: -5, local: -4 }, central: 5 },
    clan: { name: '씨족 단위 장부', desc: '씨족장이 자기 사람을 책임지고 올린다', fit: (f, c) => (c.soc.clan - 0.25) * 4, fx: { stab: 3, levy: 0.005 }, att: { clan: 8, official: -3 }, central: -3 },
  },
  rite: {
    heaven: { name: '하늘 제사', desc: '나라 전체가 하늘에 큰 제사를 지낸다 [기록: 영고·동맹·무천]', fit: (f, c) => c.faith.heaven * 4, fx: { infl: 0.05 }, att: { noble: 2 }, legit: 4, central: 2, cult: 'heaven' },
    ancestor: { name: '조상 사당', desc: '시조와 왕실 조상의 사당이 제사의 중심이 된다', fit: (f, c) => c.faith.ancestor * 4, fx: { stab: 2 }, att: { noble: 5, clan: 3 }, legit: 3, cult: 'ancestor' },
    sodo: { name: '소도와 천군', desc: '천군이 다스리는 성역을 둔다 [기록: 마한의 소도]', fit: (f, c) => c.faith.shaman * 4, fx: { stab: 3, def: 0.03 }, att: { clan: 6, official: -3 }, legit: 2, central: -3, cult: 'shaman' },
  },
  authority: {
    sacred: { name: '신성 왕권', desc: '하늘과 조상의 자손이 다스린다', fit: (f, c) => (c.faith.heaven + c.faith.ancestor) * 2, fx: { infl: 0.05 }, att: { noble: -3, clan: 2 }, legit: 6, central: 4 },
    war: { name: '전쟁 지도자', desc: '싸움에서 이긴 자가 다스린다', fit: (f, c) => (c.char === 'mil' ? 1 : 0) + Math.min(1, (c.wins || 0) * 0.25), fx: { morale: 5, atk: 0.03 }, att: { noble: -2, farmer: -2 }, central: 3, path: { mil: 0.3 } },
    elders: { name: '장로 합의', desc: '수장들이 모여 우두머리를 세운다 [기록: 제가회의·화백]', fit: (f, c) => (c.laws.power === 'council' ? 0.8 : 0) + (c.soc.local + c.soc.noble) * 3, fx: { stab: 3 }, att: { noble: 5, local: 6 }, central: -4 },
  },
  org: {
    // 재미 조정: 세 모습이 '숫자 차이'가 아니라 '노는 방식'이 다르게 했다. 부족 징병은 싸지만 씨족장(호족)이 자기 군사를 쥐고 큰다.
    // 상비 직업군은 비싸지만 농사짓는 손을 빼지 않고, 왕의 칼이 호족을 누른다. 급료가 밀리면 술렁인다. [가설]
    // 밸런스 다듬기: 적합도가 모두 상비 직업군으로 쏠리던 것(재화 150 이상 가산은 AI가 늘 받음)을 고쳤다.
    //  부족 징병 = 씨족 사회·중앙 약함·싸움꾼 / 상비 직업군 = 3단계 이상의 나라 + 관리·싸움·교역 / 둔전병 = 나라의 힘 + 농사 갈래 + 넓은 변경
    tribal: { name: '부족 징병', desc: '씨족마다 장정을 내고 씨족장이 이끈다. 싸지만 씨족장(호족)이 자기 군사를 쥐고 빨리 큰다', fit: (f, c) => (c.soc.clan - 0.15) * 5 + (c.central < 30 ? 0.4 : 0) + (c.char === 'mil' && c.central < 40 ? 0.4 : 0), fx: { levy: 0.02, upkeep: -0.1 }, att: { clan: 3 }, hj: 0.25 },
    standing: { name: '상비 직업군', desc: '왕이 먹이고 부리는 전사 집단을 둔다. 동원해도 농사에 덜 축나고 호족이 더디게 크지만, 급료(재화)가 밀리면 결속이 흔들린다',
      fit: (f, c) => c.central / 50 + c.soc.official * 15 + (c.char === 'mil' ? 0.8 : c.char === 'trd' ? 0.4 : 0) + Math.min(0.6, (c.wins || 0) * 0.08) - (f.stage < 3 ? 0.8 : 0),
      fx: { morale: 10, atk: 0.06, upkeep: 0.1 }, att: { farmer: 4, noble: -3 }, central: 3, hj: -0.3, levyFood: 0.5, pay: true },
    tuntian: { name: '둔전병', desc: '병사가 변경의 땅을 갈며 지킨다 [가설]', fit: (f, c) => c.central / 60 + (c.char === 'agr' ? 1 : 0) + (c.path.agr - c.path.mil) / 30 + Math.min(0.8, Math.max(0, owned(f.id).length - 4) * 0.15), fx: { food: 0.04, levy: 0.01 }, att: { farmer: -2 }, path: { agr: 0.2 } },
  },
  market: {
    royal: { name: '왕실 관리 시장', desc: '시장을 관청이 열고 닫으며 세금을 거둔다', fit: (f, c) => c.central / 40, fx: { tax: 0.04, wealth: 0.03 }, att: { merchant: -4, official: 3 }, central: 2 },
    free: { name: '자유 시장', desc: '상인과 수장들이 스스로 장을 연다', fit: (f, c) => c.soc.merchant * 40 + (c.char === 'trd' ? 0.5 : 0), fx: { trade: 0.15 }, att: { merchant: 8, noble: -2 }, foreign: 4, path: { trd: 0.3 } },
  },
};
function formFits(f, id) { const Fm = TECH_FORMS[id], c = civOf(f); return Fm ? Object.keys(Fm).map(k => ({ k, v: Fm[k].fit(f, c) })).sort((a, b) => b.v - a.v) : []; }
function bestForm(f, id) { const a = formFits(f, id); return a.length ? a[0].k : null; }
function formFitGap(f, id) { const a = formFits(f, id), p = f.formPick && f.formPick[id]; if (!p || !a.length) return 0; const x = a.find(e => e.k === p); return x ? a[0].v - x.v : 0; }
function formOf(f, id) { const k = f.techForm && f.techForm[id]; return k && TECH_FORMS[id] ? TECH_FORMS[id][k] : null; }
function pickForm(fid, id, k) {
  const f = G.factions[fid];
  if (!TECH_FORMS[id] || !TECH_FORMS[id][k]) return { ok: false, msg: '없는 모습' };
  if (f.techForm && f.techForm[id]) return { ok: false, msg: '이미 모습이 정해졌다' };
  (f.formPick = f.formPick || {})[id] = k;
  const gap = formFitGap(f, id);
  return { ok: true, msg: `${TECH_BY[id].name}: '${TECH_FORMS[id][k].name}'(으)로 자리 잡게 한다.${gap > 0.5 ? ' 우리 사회와 잘 맞지 않아 정착이 느려진다.' : ''}` };
}
// ---------- 군제 개혁: 한 번 정해진 모습을 다시 고친다 (재미 조정) ----------
// 군사 조직은 대개 씨족 사회일 때(2단계) 정해져, 나라가 커진 뒤엔 맞지 않게 된다. 대가를 치르고 바꿀 수 있다. [가설]
const REFORM = { ids: ['org'], cost: f => ({ wealth: 60 + 15 * f.stage }), coh: 5, adoptTo: 50, cool: 30, minYears: 15 };
function reformBlock(f, id, k) {
  if (!REFORM.ids.includes(id)) return '개혁할 수 없는 모습';
  const cur = f.techForm && f.techForm[id]; if (!cur) return '아직 모습이 정해지지 않았다';
  if (cur === k) return '이미 이 모습이다';
  if (!TECH_FORMS[id][k]) return '없는 모습';
  const since = f.formY && f.formY[id] != null ? G.year - f.formY[id] : 99;
  if (since < REFORM.minYears) return `${REFORM.minYears - since}년 뒤에 다시 고칠 수 있다`;
  if (f.reformY != null && G.year - f.reformY < REFORM.cool) return `개혁 뒤 ${REFORM.cool - (G.year - f.reformY)}년은 쉬어야 한다`;
  if (warsOf(f.id).length) return '전쟁 중에는 군제를 고칠 수 없다';
  const c = REFORM.cost(f); if (!canAfford(f, c)) return `필요: ${costText(c)}`;
  return null;
}
function reformForm(fid, id, k) {
  const f = G.factions[fid], b = reformBlock(f, id, k); if (b) return { ok: false, msg: b };
  pay(f, REFORM.cost(f));
  const old = TECH_FORMS[id][f.techForm[id]];
  f.techForm[id] = k; (f.formY = f.formY || {})[id] = G.year; f.reformY = G.year;
  (f.adopt = f.adopt || {})[id] = Math.min(adoptOf(f, id), REFORM.adoptTo);   // 새 제도가 다시 자리 잡는다
  if (typeof cohOf === 'function') f.coh = clamp(cohOf(f) - REFORM.coh, 0, 100);
  const F = TECH_FORMS[id][k];
  remember(f, 'form', `군제 개혁: ${old.name} → ${F.name}`, F.desc, {});
  if (f.isPlayer) log(`⚔ 군제 개혁: '${old.name}'을(를) 버리고 '${F.name}'(으)로. 결속 −${REFORM.coh}, 새 제도가 다시 자리 잡는다.`, 'good', null, 'civ');
  return { ok: true, msg: `'${F.name}'(으)로 군제를 고쳤다` };
}
// 모습이 주는 특별 효과의 합 (호족 성장·징발 식량). 정착도만큼
function formSum(f, key) { let s = 0; eachForm(f, (F, id, a) => { if (F[key]) s += F[key] * a; }); return s; }
// 상비 직업군의 급료: 재화가 바닥나면 결속이 흔들린다 (예고: 재화가 0 아래 / 대응: 재화 확보·군 감축 / 다음 장: 결속이 낮아지면 호족과 분열)
function formPayYear(f) {
  let pay = false; eachForm(f, F => { if (F.pay) pay = true; }); if (!pay) return;
  if (f.stock.wealth < 0) {
    if (typeof cohOf === 'function') f.coh = clamp(cohOf(f) - 1.5, 0, 100);
    if (f.isPlayer && !f.payWarn) log('💢 급료가 밀린 상비 직업군이 술렁인다 (해마다 결속 −1.5). 재화를 메우거나 군대를 줄여야 한다.', 'warn', null, 'civ');
    f.payWarn = 1;
  } else f.payWarn = 0;
}
// AI: 지금 모습보다 훨씬 맞는 모습이 있으면 개혁한다 (플레이어와 같은 수단)
function reformAI(f) {
  for (const id of REFORM.ids) {
    if (!f.techForm || !f.techForm[id]) continue;
    const a = formFits(f, id), cur = a.find(e => e.k === f.techForm[id]);
    if (a[0].k !== f.techForm[id] && cur && a[0].v - cur.v > 0.6 && f.stock.wealth > 150 + REFORM.cost(f).wealth && !reformBlock(f, id, a[0].k)) reformForm(f.id, id, a[0].k);
  }
}

// 정해진 모습들(정착도만큼)
function eachForm(f, fn) { if (!f.techForm) return; for (const id in f.techForm) { const F = formOf(f, id); if (F && hasTech(f, id)) fn(F, id, adoptFrac(f, id)); } }

// ---------- ⑤ 공명 ----------
const RESONANCE = {
  ingot: { name: '덩이쇠의 나라', years: 8, cond: (f, c) => f.techForm && f.techForm.iron === 'ingot' && owned(f.id).some(r => r.iron) && !!c.pol.commerce,
    why: '철기 "덩이쇠 교역" + 철산지 + 교역 진흥', fx: { trade: 0.15, wealth: 0.05 }, ironNeighbors: true, desc: '철을 원하는 이웃이 먼저 찾아온다', hist: '[기록: 변진의 철을 한·예·왜가 사 갔다]' },
  heavenRead: { name: '하늘을 읽는 나라', years: 10, cond: (f, c) => f.techForm && f.techForm.calendar === 'heaven' && c.cult === 'heaven' && !!c.pol.rites,
    why: '역법 "하늘의 뜻" + 하늘 숭배가 국가 제례 + 제례 정비', fx: { infl: 0.1, stab: 2 }, legit: 6, desc: '하늘의 때를 아는 왕이 다스린다', hist: '[기록: 5월·10월의 하늘 제사]' },
  seaMerchant: { name: '바다의 상인', years: 8, cond: (f, c) => f.techForm && f.techForm.ship === 'trade' && tcRegs(f).ports >= 2 && tradePartners(f) >= 3,
    why: '배 "장삿배" + 포구 2곳 이상 + 교역 상대 3곳 이상', fx: { trade: 0.2 }, foreign: 8, desc: '포구마다 낯선 배가 드나든다', hist: '[가설]' },
  ledger: { name: '장부의 나라', years: 8, cond: (f, c) => f.techForm && f.techForm.writing === 'ledger' && hasTech(f, 'records') && !!c.pol.direct,
    why: '문자 "장부의 문자" + 기록과 호적 + 관리 파견', fx: { tax: 0.08, integ: 0.2 }, att: { local: -6 }, desc: '사람과 땅이 모두 장부에 오른다', hist: '[가설]' },
  granary: { name: '들판의 곳간', years: 8, cond: (f, c) => f.techForm && f.techForm.iron === 'tool' && hasTech(f, 'irrig') && !!c.pol.agri,
    why: '철기 "철제 농구" + 관개 기술 + 권농', fx: { food: 0.08, storage: 0.2 }, desc: '흉년에도 곳간이 마르지 않는다', hist: '[가설]' },
};

// ---------- 효과 (civFxAll에서 더한다) ----------
function techCivFx(f) {
  const v = {}, add = (o, m) => { for (const k in o || {}) v[k] = (v[k] || 0) + o[k] * m; };
  eachForm(f, (F, id, a) => add(F.fx, a));
  const c = f.civ; if (c && c.res) for (const k in c.res) add(RESONANCE[k].fx, 1);
  return v;
}
// civYear에서 읽는 합: 'central' 'legit' 'foreign'
function techCivSum(f, key) {
  let s = 0; eachForm(f, (F, id, a) => { s += (F[key] || 0) * a; if (key === 'legit' && F.cult && f.civ.cult === F.cult) s += 3 * a; });
  const c = f.civ; if (c && c.res) for (const k in c.res) s += RESONANCE[k][key] || 0;
  return s;
}
function techCivAtt(f) {
  const v = {}, add = (o, m = 1) => { for (const g in o || {}) v[g] = (v[g] || 0) + o[g] * m; };
  eachForm(f, F => add(F.att));
  // 정착 중인 기술: 반기는 집단 +3, 꺼리는 집단 −6 (밀어붙였으면 −14)
  for (const id of f.techs) {
    if (adoptOf(f, id) >= 100) continue;
    const S = TECH_SOC[id] || {}, pushed = f.tcPush && f.tcPush[id] != null && G.year - f.tcPush[id] < TC.pushYears;
    for (const g of S.up || []) add({ [g]: 3 }); for (const g of S.down || []) add({ [g]: pushed ? -14 : -6 });
  }
  const c = f.civ; if (c && c.res) for (const k in c.res) add(RESONANCE[k].att);
  return v;
}
function techCivSoc(f, T) { eachForm(f, (F, id, a) => { for (const k in F.soc || {}) T[k] = (T[k] || 0) + F.soc[k] * a; }); }
function techCivPath(f, inc) { eachForm(f, (F, id, a) => { for (const k in F.path || {}) inc[k] = (inc[k] || 0) + F.path[k] * a; }); }
function techCivFaith(f, ft) { eachForm(f, (F, id, a) => { for (const k in F.faith || {}) ft[k] = (ft[k] || 0) + F.faith[k] * a; }); }

// ---------- 배울 때 ----------
// 다른 세력에게서 전해 받은 기술은 그 세력의 문화를 조금 실어 온다
function techCivLearn(f, id) {
  if (f.techLost && f.techLost[id] != null) { (f.adopt = f.adopt || {})[id] = 50; return; } // 다시 배우는 기술은 기억이 남아 있다
  (f.adopt = f.adopt || {})[id] = 0;
  if (!f.civ) return;
  const teach = contacts(f).filter(o => o.civ && hasTech(o, id)).sort((a, b) => rel(f.id, b.id).op - rel(f.id, a.id).op)[0];
  if (!teach) return;
  const cap = f.capital && G.regions[f.capital], amt = f.techVar && f.techVar[id] === 'borrow' ? 0.02 : 0.01;
  if (cap && teach.civ.court !== f.civ.court) shiftCulture(cap, teach.civ.court, amt);
  f.civ.foreign = Math.min(100, f.civ.foreign + 2);
  f.tcFrom = f.tcFrom || {}; f.tcFrom[id] = teach.id;
}

// ---------- 한 해 (civYear 끝에서) ----------
function techCivYear(f) {
  const c = civOf(f);
  // 예전 저장: PR #4의 '방식' 가운데 모습으로 옮겨진 것
  if (f.techVar) for (const id in f.techVar) if (TECH_FORMS[id] && !TECH_ROUTES[id]) { (f.techForm = f.techForm || {})[id] = TECH_FORMS[id][f.techVar[id]] ? f.techVar[id] : bestForm(f, id); delete f.techVar[id]; }
  // ② 경험
  const X = xpOf(f), gain = xpGain(f);
  for (const b in X) X[b] = X[b] * TC.xpDecay + (gain[b] || 0);
  f.tcBattle = 0;
  if (f.research.cur) { f.tcXpRp = xpRp(f); f.research.prog += f.tcXpRp; } else f.tcXpRp = 0;
  // ③ 정착 · ④ 모습
  if (f.adopt) for (const id of f.techs) {
    if (f.adopt[id] == null || f.adopt[id] >= 100) continue;
    f.adopt[id] = Math.min(100, f.adopt[id] + adoptSpeed(f, id).v);
    if (f.adopt[id] >= TC.formAt && TECH_FORMS[id] && !(f.techForm && f.techForm[id])) {
      const k = (f.formPick && f.formPick[id]) || bestForm(f, id);
      (f.techForm = f.techForm || {})[id] = k; (f.formY = f.formY || {})[id] = G.year;
      const F = TECH_FORMS[id][k];
      remember(f, 'form', `${TECH_BY[id].name}이(가) '${F.name}'(으)로 자리 잡다`, F.desc + (F.hist ? ' ' + F.hist : ''), {});
    }
    if (f.adopt[id] >= 100 && f.isPlayer) log(`🌱 '${TECH_BY[id].name}'이(가) 사회에 자리 잡았다.`, 'good', null, 'civ');
  }
  formPayYear(f);
  if (!f.isPlayer) reformAI(f);
  // AI: 안정도가 넉넉하면 반발이 큰 기술의 정착을 밀어붙인다 (5년에 한 번까지)
  if (!f.isPlayer && f.stab >= 60 && f.stock.wealth >= 80) {
    const id = f.techs.find(x => adoptOf(f, x) < 60 && (TECH_SOC[x] || {}).down && !pushBlock(f, x));
    if (id) pushAdopt(f.id, id);
  }
  // ⑤ 공명
  c.res = c.res || {}; c.resCnt = c.resCnt || {}; c.resOff = c.resOff || {};
  for (const k in RESONANCE) {
    const R = RESONANCE[k], ok = !!R.cond(f, c);
    if (c.res[k]) {
      c.resOff[k] = ok ? 0 : (c.resOff[k] || 0) + 1;
      if (c.resOff[k] >= TC.resYearsOff) { delete c.res[k]; c.resOff[k] = 0; c.resCnt[k] = 0; remember(f, 'res', `공명이 흩어지다: ${R.name}`, `${R.why} — 이 바탕이 무너졌다.`, { legit: -2 }); if (f.isPlayer) log(`🍂 공명 '${R.name}'이(가) 흩어졌다.`, 'warn', null, 'civ'); }
      continue;
    }
    c.resCnt[k] = ok ? (c.resCnt[k] || 0) + 1 : 0;
    if (ok && c.resCnt[k] >= R.years) { c.res[k] = G.year; remember(f, 'res', `공명 형성: ${R.name}`, `${R.desc}. (${R.why}) ${R.hist || ''}`, { legit: 3, keep: true }); if (f.isPlayer) log(`✨ 공명 '${R.name}'이(가) 생겼다: ${R.desc}`, 'great', null, 'civ'); }
  }
  // 덩이쇠의 나라: 철이 없는 이웃이 가까워진다
  if (c.res.ingot) for (const o of contacts(f)) if (!owned(o.id).some(r => r.iron)) { const r = rel(f.id, o.id); r.op = Math.min(100, r.op + 0.5); }
  civDirty(f);
}

// ---------- 법: 기록과 호적이 자리 잡으면 '국가 파악' ----------
LAWS.land.opts.registry = { name: '국가 파악', desc: '호적과 장부로 땅과 사람을 나라가 직접 파악한다', req: f => hasTech(f, 'records') && adoptOf(f, 'records') >= 50 ? null : '기록과 호적이 절반 이상 자리 잡아야 한다',
  att: { official: 8, local: -10, noble: -6, farmer: -4 }, fx: { tax: 0.08, levy: 0.01 }, central: 8, hist: '[가설]' };

// ---------- AI 연구: 성향 우선순위 × 친화 × 경험 ----------
function aiTechScore(f, t, pref) {
  const X = f.xp || {};
  return (pref.includes(t.id) ? 2 : 1) / affMul(f, t) / (t.cost / 20) * (1 + (X[t.br] || 0) / 40) * (0.85 + 0.3 * rnd());
}
