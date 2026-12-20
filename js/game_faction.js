// ===== HAN 규칙: 세력 집계·로그·안정도·정책·건설 =====
// ---------- 세력 집계 ----------
function calcFaction(f) {
  const regs = owned(f.id), subs = subjects(f.id);
  const t = { food: 0, wood: 0, stone: 0, iron: 0, wealth: 0, labor: 0, rp: 0, inf: 0, cons: 0, upkeep: 0, trade: 0, tribIn: 0, armyWealth: 0, armyFood: 0, admin: 0, elite: 0, hoard: 0 };
  for (const r of regs) { const p = regionProd(r, f); for (const k in p) if (k in t) t[k] += p[k]; }
  for (const r of subs) { const p = regionProd(r, null); t.tribIn += p.wealth * 0.25; t.food += p.food * 0.12; t.inf += 0.6; t.labor += p.labor * 0.2; }
  for (const r of regionList()) {
    const ti = r.ties[f.id]; if (!ti || r.owner) continue;
    if (ti.trade) t.trade += (1.2 + r.pop / 4000) * (1 + fx(f, 'trade')) * (f.capital && natureOf(r).watershed && natureOf(r).watershed === natureOf(G.regions[f.capital]).watershed ? 1.25 : 1);
    if (ti.tribute) { const p = regionProd(r, null); t.tribIn += p.wealth * 0.15; t.food += p.food * 0.08; }
    if (ti.protect) t.inf += 0.3;
  }
  for (const k in G.rel) {
    const rr = G.rel[k]; if (!rr.trade) continue;
    const [a, b] = k.split('|'); if (a !== f.id && b !== f.id) continue;
    const o = G.factions[a === f.id ? b : a]; if (!o || !o.alive) continue;
    t.trade += (1.5 + Math.min(f.pop || 0, o.pop || 0) / 4000) * (1 + fx(f, 'trade'));
  }
  for (const a of armiesOf(f.id)) {
    for (const u in UNITS) t.armyWealth += a.units[u] / 100 * UNITS[u].upkeep * (1 + fx(f, 'upkeep'));
    t.armyFood += armySize(a) / 100 * ARMY_FOOD;
  }
  // 유지비 배율은 지금 병력·인구로 셈한다 (예전에는 지난번 집계 값을 써서, 모집 직후 화면의 순수입이 실제보다 좋게 보였다)
  f.troops = armiesOf(f.id).reduce((s, a) => s + armySize(a), 0);
  f.pop = regs.reduce((s, r) => s + r.pop, 0); f.subPop = subs.reduce((s, r) => s + r.pop, 0);
  if (f.commandery) t.upkeep += cmdFarUpkeep(f); // 치소에서 먼 땅의 유지비 (north.js)
  t.armyWealth *= armyUpkeepMul(f); // 상비군이 크면 유지비가 가파르게 는다 (economy.js)
  t.food *= levyFoodMul(f);         // 많이 동원하면 농사짓는 손이 준다 (economy.js)
  const n = regs.length, cap = adminCap(f);
  t.admin = 0.4 * Math.max(0, n - 1) + 2 * Math.max(0, n - cap);
  t.inf = (t.inf + 3 + f.stage * 0.4 + vassalsOf(f.id).length * 1.5) * STAGES[f.stage].inflMul * (1 + fx(f, 'infl'));
  t.rp = rpScale(t.rp) + 0.5; // 규모에 대해 완만하게 (techkeep.js)
  t.elite = (t.wealth + t.trade + t.tribIn) * eliteShare(f); // 지배층 소비 (economy.js)
  t.hoard = hoardLoss(f);                                     // 쌓인 재물이 흩어짐 (economy.js)
  t.netWealth = t.wealth + t.trade + t.tribIn - t.upkeep - t.armyWealth - t.admin - t.elite - t.hoard;
  t.netFood = t.food - t.cons - t.armyFood;
  t.storage = (50 + regs.reduce((s, r) => s + r.pop / 100 * 2 + 120 * bl(r, 'granary'), 0)) * (1 + fx(f, 'storage'));
  f.last = t;
  f.pop = regs.reduce((s, r) => s + r.pop, 0);
  f.subPop = subs.reduce((s, r) => s + r.pop, 0);
  f.troops = armiesOf(f.id).reduce((s, a) => s + armySize(a), 0);
  f.garrisonN = regs.reduce((s, r) => s + r.garrison, 0);
  f.power = armyPower(f);
  f.regionsN = n; f.subsN = subs.length;
  return t;
}
function calcAll() { for (const f of Object.values(G.factions)) if (f.alive) calcFaction(f); }
let LOG_MUTE = 0; // AI가 겪는 사건의 효과 문구(플레이어 시점)를 기록에 남기지 않을 때 잠시 올린다
function log(text, type = 'info', fid = null, cat = 'main', ref = null) {
  if (LOG_MUTE) return;
  G.log.unshift({ y: G.year, text, type, cat, ref });
  if (G.log.length > 300) G.log.length = 300;
}
const isPlayerRel = (...ids) => ids.includes(G.player);

// ---------- 안정도 ----------
function stabilityParts(f) {
  const t = f.last, regs = owned(f.id);
  const p = {};
  p.food = f.famine ? -15 : t.netFood < 0 ? -6 : (f.stock.food > t.cons * 0.5 ? 5 : 1);
  const altar = regs.some(r => bl(r, 'altar')) ? 3 : 0;
  p.authority = authorityScore(f, altar); // 우두머리 + 결속 + 제도 (dynasty.js). 단계는 작은 몫만
  p.elite = Math.round((f.elite - 50) / 4);
  p.war = -Math.round(f.warWeary / 4);
  const pop = regs.reduce((s, r) => s + r.pop, 0) || 1;
  f.integAvg = regs.reduce((s, r) => s + r.integ * r.pop, 0) / pop;
  p.integ = Math.round((f.integAvg - 65) / 4);
  const over = Math.max(0, regs.length - adminCap(f));
  p.conflict = -Math.round(over * 6 + subjects(f.id).filter(r => (r.op[f.id] || 0) < 0).length * 2 + (f.stock.wealth < 0 ? 8 : 0));
  const cp = (f.civ && f.civ.parts) || {};
  p.society = cp.society || 0; p.legit = cp.legit || 0; p.culture = cp.culture || 0; p.faith = cp.faith || 0;
  p.gentry = -Math.min(GENTRY.stabMax, Math.round((f.gentry ? f.gentry.short : 0) * GENTRY.stabPer)); // 자리를 얻지 못한 호족 (dynasty.js)
  p.age = typeof ageWorry === 'function' ? -ageWorry(f) : 0;     // 늙은 우두머리 (dynasty.js, 재미 조정)
  p.slack = typeof slackOf === 'function' ? -slackOf(f) : 0;     // 오랜 태평의 해이 (dynasty.js, 재미 조정)
  p.mods = f.mods.reduce((s, m) => s + m.v, 0);
  return p;
}
const STAB_LABELS = { food: '식량 상황', authority: '지도자의 권위', elite: '지역 유력자의 충성도', war: '전쟁 피로', integ: '지배 지역의 통합 수준', conflict: '정치적 갈등', society: '사회 집단의 태도', legit: '통치의 정당성', culture: '문화적 차이', faith: '신앙 갈등', gentry: '호족의 자리 다툼', age: '늙은 우두머리', slack: '오랜 태평의 해이', mods: '정책·사건 효과' };
const STAB_BASE = 42; // [가설] 밸런스 v2: 50→42. 권위가 결속·우두머리·제도에서 나오므로 기본값을 낮춘다 (BAL.cohesion 을 끄면 50)
function phaseStability(f) {
  const p = stabilityParts(f);
  const target = clamp((BAL.cohesion ? STAB_BASE : 50) + Object.values(p).reduce((a, b) => a + b, 0), 0, 100);
  const before = f.stab;
  f.stab = clamp(f.stab + (target - f.stab) * 0.35 + rand(-1, 1), 0, 100);
  f.stabDelta = f.stab - before; f.parts = p; f.stabTarget = target;
  f.mods.forEach(m => m.y--); f.mods = f.mods.filter(m => m.y > 0);
  f.elite += (55 - f.elite) * 0.1;
  const wars = warsOf(f.id).length;
  f.warWeary = clamp(wars ? f.warWeary + 3 * wars : f.warWeary - 6, 0, 100);
  f.prestige *= 0.92;
  // 낮은 안정도의 결과
  if (f.stab < 40) for (const r of subjects(f.id)) if ((r.op[f.id] || 0) < 20 && rnd() < 0.15) {
    r.subOf = null; r.op[f.id] = (r.op[f.id] || 0) - 15; r.infl[f.id] = (r.infl[f.id] || 0) * 0.6; annalSecede(r, f.id, '중심의 혼란을 틈타 복속을 끊었다');
    log(`${r.name}이(가) ${f.name}의 혼란을 틈타 복속 관계를 끊고 독립했다.`, f.isPlayer ? 'bad' : 'info');
  }
  if (f.stab < 30 && !f.isPlayer) for (const r of owned(f.id)) if (r.id !== f.capital && (r.integ < 50 || f.stab < 15) && rnd() < (r.integ < 50 ? 0.1 : 0.05)) {
    r.owner = null; r.integ = 0; r.garrison = Math.round(r.pop * 0.06); r.op[f.id] = -40; annalSecede(r, f.id, '낮은 안정도 속에 반기를 들었다');
    log(`${r.name}이(가) ${f.name}에 반기를 들고 독립했다.`, 'info');
  }
}
function addMod(f, name, v, y) { f.mods.push({ name, v, y }); }
const POLICIES = {
  relief: { name: '구휼', desc: '식량을 풀어 백성을 돌본다. 안정도 +6 (3년)', cost: f => ({ food: Math.round(15 + f.pop / 800) }), run: f => addMod(f, '구휼', 6, 3) },
  rite: { name: '제천 의례', desc: '하늘에 제사. 안정도 +4 (3년), 영향력 +4, 중심지 문화 +0.2', cost: () => ({ wealth: 15 }), run: f => { addMod(f, '제천 의례', 4, 3); f.influence += 4; if (f.capital) G.regions[f.capital].culture += 0.2; } },
  elites: { name: '유력자 회유', desc: '지역 유력자에게 재물을 나눈다. 충성도 +15', cost: () => ({ wealth: 20 }), run: f => { f.elite = Math.min(100, f.elite + 15); } },
  taxcut: { name: '공납 경감', desc: '3년간 재화 수입 -25%, 안정도 +8 (3년)', cost: () => ({}), run: f => { addMod(f, '공납 경감', 8, 3); f.taxCut = G.year + 3; } },
  corvee: { name: '부역 동원', desc: '노동력 +60%. 충성도 -6, 안정도 -4 (2년)', cost: () => ({}), run: f => { f.labor += f.last.labor * 0.6; f.elite -= 6; addMod(f, '부역 동원', -4, 2); } },
  levy: { name: '특별 공납', desc: '재화 즉시 확보. 충성도 -8, 안정도 -5 (2년)', cost: () => ({}), run: f => { f.stock.wealth += Math.max(8, f.last.wealth * 0.6); f.elite -= 8; addMod(f, '특별 공납', -5, 2); } },
};
function policy(fid, k) {
  const f = G.factions[fid], P = POLICIES[k];
  if (f.used[k] === G.year) return { ok: false, msg: '올해는 이미 시행했습니다.' };
  const c = P.cost(f);
  if (!canAfford(f, c)) return { ok: false, msg: `필요: ${costText(c)}` };
  pay(f, c); f.used[k] = G.year; P.run(f);
  return { ok: true, msg: `${P.name} 시행` };
}

// ---------- 건설 ----------
function maxLevel(f, key) { return BUILDINGS[key].max + (key === 'walls' ? fx(f, 'wallMax') : 0); }
function buildingAvailable(f, key) {
  const B = BUILDINGS[key];
  if (B.future || B.stage > f.stage) return false;
  if (B.tech && !hasTech(f, B.tech)) return false;
  return true;
}
function canAfford(f, cost, mult = 1) { for (const k in cost) { const have = k === 'labor' ? f.labor : k === 'inf' ? f.influence : f.stock[k]; if (have < cost[k] * mult) return false; } return true; }
function pay(f, cost, mult = 1) { for (const k in cost) { if (k === 'labor') f.labor -= cost[k] * mult; else if (k === 'inf') f.influence -= cost[k] * mult; else f.stock[k] -= cost[k] * mult; } }
function buildCostMult(r, key) { const f = r.owner && G.factions[r.owner]; return (1 + 0.35 * (bl(r, key) + r.queue.filter(q => q.k === key).length)) * (f ? Math.max(0.5, 1 - fx(f, 'buildCost')) : 1); }
function build(fid, rid, key) {
  const f = G.factions[fid], r = G.regions[rid], B = BUILDINGS[key];
  if (r.owner !== fid) return { ok: false, msg: '직접 지배하는 취락에만 건설할 수 있습니다.' };
  if (!buildingAvailable(f, key)) return { ok: false, msg: '아직 해금되지 않은 시설입니다.' };
  if (B.coastal && !r.coastal) return { ok: false, msg: '바닷가 취락에만 지을 수 있습니다.' };
  if (B.river && !trOnRiver(r)) return { ok: false, msg: '강 물길이 닿는 취락에만 지을 수 있습니다.' };
  if (bl(r, key) + r.queue.filter(q => q.k === key).length >= maxLevel(f, key)) return { ok: false, msg: '최대 단계입니다.' };
  if (r.queue.length >= 2) return { ok: false, msg: '이 지역은 이미 2개 공사가 진행 중입니다.' };
  const m = buildCostMult(r, key);
  if (!canAfford(f, B.cost, m)) return { ok: false, msg: '자원 또는 노동력이 부족합니다.' };
  pay(f, B.cost, m);
  r.queue.push({ k: key, left: B.time });
  return { ok: true, msg: `${r.name}: ${B.name} 공사 시작 (${B.time}년)` };
}
// 건설 화면용: 못 짓는 까닭 ('' = 지을 수 있음, 'short' = 자원·노동력만 모자람)
function buildWhy(f, r, key) {
  const B = BUILDINGS[key];
  if (B.future) return `향후 확장 (${STAGES[B.stage].name})`;
  if (B.stage > f.stage) return `${STAGES[B.stage].name} 단계 필요`;
  if (B.tech && !hasTech(f, B.tech)) return `기술: ${TECH_BY[B.tech].name}`;
  if (B.coastal && !r.coastal) return '바닷가 취락에서만';
  if (B.river && !trOnRiver(r)) return '강 물길이 닿는 취락에서만';
  if (bl(r, key) + r.queue.filter(q => q.k === key).length >= maxLevel(f, key)) return '최대 단계';
  if (!canAfford(f, B.cost, buildCostMult(r, key))) return 'short';
  if (r.queue.length >= 2) return '공사 자리 꽉 참';
  return '';
}
function costText(cost, m = 1) { return Object.entries(cost).map(([k, v]) => `${RES_NAMES[k]} ${fmt(v * m)}`).join(' · ') || '없음'; }
function applyBuilding(r, key) {
  r.b[key] = bl(r, key) + 1;
  const eff = BUILDINGS[key].eff[r.terrain] || 1;
  if (key === 'farm') r.agri += 0.2 * eff;
  if (key === 'settlement') r.culture += 0.3;
  if (key === 'altar') r.culture += 0.3;
}
