// ===== HAN 게임 상태 · 시스템 =====
let G = null;
const SAVE_KEY = 'han_save_v1';
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v, d = 0) => Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pick = a => a[Math.floor(Math.random() * a.length)];
const yearStr = y => (y < 0 ? `기원전 ${-y}년` : `${y}년`);
const RES = ['food', 'wood', 'stone', 'iron', 'wealth'];

// ---------- 생성 ----------
function factionColor(i) {
  const h = (i * 137.508) % 360, s = 0.30 + (i % 3) * 0.07, l = 0.44 + (i % 4) * 0.05;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const c = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return '#' + c(0) + c(8) + c(4);
}
function newRegion(d) {
  return {
    id: d.id, name: d.name, polity: d.polity, terrain: d.terrain, iron: !!d.iron, coastal: d.terrain === 'coast' || !!d.coastal,
    pop: d.pop, agri: 1.0, commerce: 0.5, culture: 1, stability: 60,
    b: {}, queue: [], troops: { inf: Math.round(d.pop * 0.05), arc: 0, cav: 0 }, owner: null, occupied: 0,
  };
}
function newFaction(id, name, color, capital, personality) {
  return {
    id, name, color, capital, personality, isPlayer: false, alive: true, era: 0, techs: [], research: { cur: null, prog: 0 },
    stock: { food: 40, wood: 20, stone: 10, iron: 0, wealth: 20 }, labor: 0, influence: 5, isState: false, flag: null, last: {},
  };
}
function newGame(startId) {
  G = { year: -100, turn: 0, regions: {}, factions: {}, rel: {}, orders: [], log: [], pending: [], over: null, player: null, takenNames: [] };
  REGIONS.forEach(d => G.regions[d.id] = newRegion(d));
  let i = 0;
  const groupOf = {};
  INITIAL_GROUPS.forEach(g => g.regions.forEach(r => groupOf[r] = g));
  const pers = ['econ', 'military', 'diplo'];
  for (const g of INITIAL_GROUPS) {
    const f = newFaction('f_' + g.capital, g.name, g.color, g.capital, g.personality);
    f.era = g.era; f.techs = [...g.techs]; f.stock = { food: 150, wood: 60, stone: 40, iron: 20, wealth: 80 }; f.influence = 30;
    g.regions.forEach(r => { G.regions[r].owner = f.id; G.regions[r].culture = g.culture; G.regions[r].troops.inf = Math.round(G.regions[r].pop * 0.08); G.regions[r].troops.arc = Math.round(G.regions[r].pop * 0.03); G.regions[r].b = { farm: 2, walls: 2, market: 1 }; G.regions[r].agri = 1.4; });
    G.factions[f.id] = f;
  }
  for (const d of REGIONS) {
    if (groupOf[d.id]) continue;
    const f = newFaction('f_' + d.id, d.polity, factionColor(i++), d.id, pers[(i * 7 + d.name.length) % 3]);
    G.regions[d.id].owner = f.id;
    G.factions[f.id] = f;
  }
  // 역사적 성향 보정
  const setP = (r, p) => { const f = G.factions['f_' + r]; if (f) f.personality = p; };
  setP('gyeongju', 'diplo'); setP('gimhae', 'econ'); setP('kanggye', 'military'); setP('hanam', 'military'); setP('cheonan', 'diplo');
  // 초기 관계
  for (const a of Object.values(G.factions)) for (const b of Object.values(G.factions)) if (a.id < b.id) rel(a.id, b.id).op = Math.round(rand(-15, 15));
  const pf = G.factions[G.regions[startId].owner];
  pf.isPlayer = true; pf.color = '#d9a531'; pf.personality = 'player';
  G.player = pf.id;
  calcAll();
  for (const f of Object.values(G.factions)) f.labor = f.last.labor || 0;
  log(`${yearStr(G.year)}, ${G.regions[startId].name}의 ${pf.name} 족장이 되었다.`, 'info');
}

// ---------- 관계 ----------
function relKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
function rel(a, b) {
  const k = relKey(a, b);
  if (!G.rel[k]) G.rel[k] = { op: 0, trade: false, alliance: false, marriage: false, war: false, truce: -9999, tribute: null, vassal: null, since: 0, warStart: 0 };
  return G.rel[k];
}
const atWar = (a, b) => a !== b && rel(a, b).war;
function overlordOf(fid) { for (const k in G.rel) { const r = G.rel[k]; if (r.vassal === fid) return k.split('|').find(x => x !== fid); } return null; }
function vassalsOf(fid) { const out = []; for (const k in G.rel) { const r = G.rel[k]; if (r.vassal && k.split('|').includes(fid) && r.vassal !== fid) out.push(r.vassal); } return out.filter(v => G.factions[v] && G.factions[v].alive); }
function tributariesOf(fid) { const out = []; for (const k in G.rel) { const r = G.rel[k]; if (r.tribute && k.split('|').includes(fid) && r.tribute !== fid) out.push(r.tribute); } return out.filter(v => G.factions[v] && G.factions[v].alive); }

// ---------- 파생 수치 ----------
const owned = fid => Object.values(G.regions).filter(r => r.owner === fid);
const hasTech = (f, t) => f.techs.includes(t);
const bl = (r, k) => r.b[k] || 0;
const troopCount = r => r.troops.inf + r.troops.arc + r.troops.cav;
function neighborsOf(fid) {
  const s = new Set();
  owned(fid).forEach(r => GEO.adj[r.id].forEach(a => { const o = G.regions[a].owner; if (o !== fid) s.add(o); }));
  return [...s].filter(x => G.factions[x] && G.factions[x].alive);
}
function popCap(r) { return TERRAIN[r.terrain].cap * (1 + 0.4 * bl(r, 'settlement')) + 400 * bl(r, 'farm'); }
function regionAgri(r, f) { return r.agri * (hasTech(f, 'rice') ? 1.1 : 1); }
function regionProd(r, f) {
  const T = TERRAIN[r.terrain], w = r.pop / 100, occ = r.occupied > 0 ? 0.5 : 1;
  const irr = 1 + 0.15 * bl(r, 'irrigation') * (BUILDINGS.irrigation.eff[r.terrain] || 1);
  const food = (w * regionAgri(r, f) * T.food * irr + (T.fish ? w * T.fish : 0)) * occ;
  const comm = (r.commerce + 0.6 * bl(r, 'market') * (BUILDINGS.market.eff[r.terrain] || 1) + 0.3 * bl(r, 'road')) * (hasTech(f, 'pottery') ? 1.15 : 1);
  const wealth = (r.pop / 1000 * (1 + comm) * T.commerce + 2 * bl(r, 'workshop')) * occ * (hasTech(f, 'tradeNet') ? 1.1 : 1);
  const wood = r.pop / 1000 * 2 * T.wood * occ;
  const stone = r.pop / 1000 * 1 * T.stone * occ;
  const iron = ((r.iron ? 0.6 : 0) + bl(r, 'smelter') * (r.iron ? 3 : 1)) * occ;
  const labor = r.pop / 100 * 0.45 * occ;
  const rp = (r.culture * 0.4 + 1.5 * bl(r, 'workshop') + r.pop / 2500) * (hasTech(f, 'pottery') ? 1.1 : 1) * (hasTech(f, 'writing') ? 1.25 : 1);
  const inf = (r.culture * 0.3 + 0.3 * bl(r, 'road')) * (hasTech(f, 'rank') ? 1.2 : 1);
  const cons = r.pop / 100 + troopCount(r) / 100 * 1.2;
  let upkeep = 0;
  for (const k in r.b) upkeep += BUILDINGS[k].upkeep * r.b[k];
  for (const u in UNITS) upkeep += r.troops[u] / 100 * UNITS[u].upkeep;
  return { food, wood, stone, iron, wealth, labor, rp, inf, cons, upkeep, comm };
}
function unitMult(f) {
  const regs = owned(f.id);
  const stab = regs.length ? regs.reduce((s, r) => s + r.stability, 0) / regs.length : 50;
  return (1 + 0.05 * f.techs.length) * (hasTech(f, 'iron') ? 1.15 : 1) * (0.7 + stab / 200);
}
function armyPower(f) {
  let p = 0;
  for (const r of owned(f.id)) for (const u in UNITS) p += r.troops[u] * (UNITS[u].atk + UNITS[u].def) / 2;
  for (const o of G.orders) if (o.fid === f.id) for (const u in UNITS) p += (o.force[u] || 0) * (UNITS[u].atk + UNITS[u].def) / 2;
  return p * unitMult(f);
}
function capacity(f) { return ERAS[f.era].capacity + (hasTech(f, 'law') ? 2 : 0); }
function calcFaction(f) {
  const regs = owned(f.id);
  const t = { food: 0, wood: 0, stone: 0, iron: 0, wealth: 0, labor: 0, rp: 0, inf: 0, cons: 0, upkeep: 0, trade: 0, tributeIn: 0, tributeOut: 0 };
  for (const r of regs) { const p = regionProd(r, f); for (const k in p) if (k in t) t[k] += p[k]; }
  // 교역
  for (const k in G.rel) {
    const rr = G.rel[k]; if (!rr.trade) continue;
    const [a, b] = k.split('|'); if (a !== f.id && b !== f.id) continue;
    const o = G.factions[a === f.id ? b : a]; if (!o || !o.alive) continue;
    t.trade += (1.5 + Math.min(popOf(f), popOf(o)) / 4000) * (hasTech(f, 'tradeNet') ? 1.5 : 1);
  }
  t.inf += (regs.length ? 1 : 0) + vassalsOf(f.id).length * 1.5 + tributariesOf(f.id).length * 1;
  for (const k in G.rel) { const rr = G.rel[k]; if (rr.marriage && k.split('|').includes(f.id)) t.inf += 0.5; }
  t.netWealth = t.wealth + t.trade - t.upkeep;
  t.netFood = t.food - t.cons;
  t.storage = 50 + regs.reduce((s, r) => s + r.pop / 100 * 2 + 100 * bl(r, 'granary'), 0);
  f.last = t;
  f.pop = regs.reduce((s, r) => s + r.pop, 0);
  f.troops = regs.reduce((s, r) => s + troopCount(r), 0);
  f.power = armyPower(f);
  f.regionsN = regs.length;
  return t;
}
function popOf(f) { return owned(f.id).reduce((s, r) => s + r.pop, 0); }
function calcAll() { for (const f of Object.values(G.factions)) if (f.alive) calcFaction(f); }
function log(text, type = 'info', fid = null) {
  G.log.unshift({ y: G.year, text, type, fid });
  if (G.log.length > 250) G.log.length = 250;
}
const isPlayerRel = (...ids) => ids.includes(G.player);

// ---------- 건설 ----------
function buildingAvailable(f, key) {
  const B = BUILDINGS[key];
  if (B.future || B.era > f.era) return false;
  if (B.tech && !hasTech(f, B.tech)) return false;
  return true;
}
function canAfford(f, cost, mult = 1) { for (const k in cost) { const have = k === 'labor' ? f.labor : f.stock[k]; if (have < cost[k] * mult) return false; } return true; }
function pay(f, cost, mult = 1) { for (const k in cost) { if (k === 'labor') f.labor -= cost[k] * mult; else f.stock[k] -= cost[k] * mult; } }
function buildCostMult(r, key) { return 1 + 0.35 * (bl(r, key) + r.queue.filter(q => q.k === key).length); }
function build(fid, rid, key) {
  const f = G.factions[fid], r = G.regions[rid], B = BUILDINGS[key];
  if (r.owner !== fid) return { ok: false, msg: '자기 영토에만 건설할 수 있습니다.' };
  if (!buildingAvailable(f, key)) return { ok: false, msg: '아직 해금되지 않은 시설입니다.' };
  if (bl(r, key) + r.queue.filter(q => q.k === key).length >= B.max) return { ok: false, msg: '최대 단계입니다.' };
  if (r.queue.length >= 2) return { ok: false, msg: '이 지역은 이미 2개 공사가 진행 중입니다.' };
  const m = buildCostMult(r, key);
  if (!canAfford(f, B.cost, m)) return { ok: false, msg: '자원 또는 노동력이 부족합니다.' };
  pay(f, B.cost, m);
  r.queue.push({ k: key, left: B.time });
  return { ok: true, msg: `${r.name}: ${B.name} 공사 시작 (${B.time}년)` };
}
function costText(cost, m = 1) { return Object.entries(cost).map(([k, v]) => `${RES_NAMES[k]} ${fmt(v * m)}`).join(' · '); }
function applyBuilding(r, key) {
  r.b[key] = bl(r, key) + 1;
  const eff = BUILDINGS[key].eff[r.terrain] || 1;
  if (key === 'farm') r.agri += 0.2 * eff;
  if (key === 'settlement') r.culture += 0.3;
}

// ---------- 군사 ----------
function recruit(fid, rid, u, n) {
  const f = G.factions[fid], r = G.regions[rid], U = UNITS[u];
  if (r.owner !== fid) return { ok: false, msg: '자기 영토에서만 모집할 수 있습니다.' };
  if (U.tech && !hasTech(f, U.tech)) return { ok: false, msg: `${U.name}은(는) 기술이 필요합니다.` };
  const maxT = r.pop * 0.15;
  n = Math.min(n, Math.floor(maxT - troopCount(r)));
  if (n < 10) return { ok: false, msg: '동원 가능한 인구가 부족합니다 (지역 인구의 15%까지).' };
  if (!canAfford(f, U.cost, n / 100)) return { ok: false, msg: '자원이 부족합니다.' };
  pay(f, U.cost, n / 100);
  r.troops[u] += n; r.pop -= n;
  return { ok: true, msg: `${r.name}에서 ${U.name} ${fmt(n)}명 모집` };
}
function issueOrder(fid, from, to, frac) {
  const a = G.regions[from], b = G.regions[to];
  if (a.owner !== fid) return { ok: false, msg: '자기 영토의 군대만 움직일 수 있습니다.' };
  if (!GEO.adj[from].includes(to)) return { ok: false, msg: '인접 지역으로만 이동할 수 있습니다.' };
  const own = b.owner === fid;
  if (!own && !atWar(fid, b.owner)) return { ok: false, msg: `${G.factions[b.owner].name}과(와) 전쟁 중이 아닙니다.` };
  const force = {}; let tot = 0;
  for (const u in UNITS) { force[u] = Math.floor(a.troops[u] * frac); a.troops[u] -= force[u]; tot += force[u]; }
  if (tot < 1) return { ok: false, msg: '병력이 없습니다.' };
  G.orders.push({ fid, from, to, force, type: own ? 'move' : 'attack' });
  return { ok: true, msg: `${a.name} → ${b.name}: ${fmt(tot)}명 ${own ? '이동' : '공격'}` };
}
function cancelOrder(i) {
  const o = G.orders[i]; if (!o) return;
  returnForce(o.fid, o.from, o.force); G.orders.splice(i, 1);
}
function returnForce(fid, rid, force) {
  let r = G.regions[rid];
  if (r.owner !== fid) r = GEO.adj[rid].map(x => G.regions[x]).find(x => x.owner === fid) || owned(fid)[0];
  if (!r || r.owner !== fid) return;
  for (const u in force) r.troops[u] += force[u];
}
function resolveOrders() {
  const os = G.orders.sort(() => Math.random() - 0.5); G.orders = [];
  for (const o of os) {
    const f = G.factions[o.fid]; if (!f || !f.alive) continue;
    const t = G.regions[o.to];
    if (t.owner === o.fid) { for (const u in o.force) t.troops[u] += o.force[u]; continue; }
    if (!atWar(o.fid, t.owner)) { returnForce(o.fid, o.from, o.force); continue; }
    battle(o.fid, o.force, t, o.from);
  }
  // 모든 전투가 끝난 뒤 멸망 판정 (출정 중인 군대가 새 땅을 얻을 수 있으므로)
  for (const f of Object.values(G.factions)) {
    if (!f.alive) continue;
    if (owned(f.id).length === 0) checkElimination(f, f.lastConqueror ? G.factions[f.lastConqueror] : null);
    else moveCapital(f);
  }
}
function battle(aid, force, t, from) {
  const A_ = G.factions[aid], did = t.owner, D_ = G.factions[did];
  const T = TERRAIN[t.terrain];
  let A = 0, D = 0;
  for (const u in UNITS) A += (force[u] || 0) * UNITS[u].atk * (u === 'cav' && t.terrain === 'mountain' ? 0.6 : 1);
  for (const u in UNITS) D += t.troops[u] * UNITS[u].def;
  D += t.pop * 0.03; // 주민 저항
  const wallMul = 1 + 0.25 * bl(t, 'walls') * (BUILDINGS.walls.eff[t.terrain] || 1) * (hasTech(D_, 'fort') ? 1.5 : 1);
  let allyB = 1;
  for (const n of neighborsOf(did)) if (rel(n, did).alliance && n !== aid) allyB += 0.1;
  A *= unitMult(A_) * rand(0.85, 1.15);
  D *= unitMult(D_) * T.def * wallMul * Math.min(1.3, allyB) * rand(0.85, 1.15);
  const total = u => (u.inf || 0) + (u.arc || 0) + (u.cav || 0);
  const scale = (obj, k) => { for (const u in UNITS) obj[u] = Math.round((obj[u] || 0) * k); };
  const a0 = total(force), d0 = troopCount(t);
  const show = isPlayerRel(aid, did);
  if (A > D) {
    const r = A / Math.max(D, 1);
    scale(force, 1 - clamp(0.3 / r, 0.05, 0.8));
    const surv = clamp(1 - (0.5 + 0.25 * r), 0, 0.5);
    const retreat = {}; for (const u in UNITS) retreat[u] = Math.round(t.troops[u] * surv);
    const back = GEO.adj[t.id].map(x => G.regions[x]).find(x => x.owner === did);
    if (back) for (const u in UNITS) back.troops[u] += retreat[u];
    const wasCap = D_.capital === t.id;
    t.owner = aid; t.troops = { inf: force.inf || 0, arc: force.arc || 0, cav: force.cav || 0 };
    t.occupied = 5; t.stability = 30; t.pop *= 0.92; t.queue = [];
    if (bl(t, 'walls') > 0) t.b.walls--;
    const rw = rel(aid, did); rw.gain = rw.gain || {}; rw.gain[aid] = (rw.gain[aid] || 0) + 1;
    if (show) log(`⚔ ${A_.name}이(가) ${t.name}을(를) 점령했다. (공격 ${fmt(a0)}명 → 생존 ${fmt(total(force))}명, 방어 ${fmt(d0)}명)`, aid === G.player ? 'good' : 'bad');
    if (wasCap) moveCapital(D_);
    D_.lastConqueror = aid;
  } else {
    const r = A / Math.max(D, 1);
    scale(force, 1 - clamp(0.4 + 0.3 * (1 - r), 0.2, 0.9));
    const k = 1 - clamp(0.25 * r, 0.02, 0.5); for (const u in UNITS) t.troops[u] = Math.round(t.troops[u] * k);
    returnForce(aid, from, force);
    if (show) log(`🛡 ${D_.name}이(가) ${t.name}에서 ${A_.name}의 공격을 막아냈다. (공격 ${fmt(a0)}명, 방어 ${fmt(d0)}명)`, did === G.player ? 'good' : 'bad');
  }
}
function moveCapital(f) {
  if (G.regions[f.capital] && G.regions[f.capital].owner === f.id) return;
  const rs = owned(f.id).sort((a, b) => b.pop - a.pop);
  if (rs.length) { f.capital = rs[0].id; if (f.id === G.player) log(`도읍을 ${rs[0].name}(으)로 옮겼다.`, 'bad'); }
}
function checkElimination(f, by) {
  if (owned(f.id).length > 0) return;
  f.alive = false;
  for (const k in G.rel) if (k.split('|').includes(f.id)) delete G.rel[k];
  G.orders = G.orders.filter(o => o.fid !== f.id);
  log(`${f.name}이(가) ${by ? by.name + '에게 ' : ''}멸망했다.`, f.id === G.player ? 'bad' : 'info');
}

// ---------- 외교 ----------
const DIPLO = {
  envoy: { name: '외교 사절 파견', inf: 3, cost: { wealth: 8 } },
  trade: { name: '교역 협정', inf: 5 },
  alliance: { name: '동맹', inf: 15 },
  marriage: { name: '혼인 동맹', inf: 20, cost: { wealth: 15 } },
  demandTribute: { name: '조공 요구', inf: 10 },
  offerTribute: { name: '조공 바치기', inf: 0 },
  vassalize: { name: '속국화', inf: 25 },
  annex: { name: '영토 병합', inf: 0 },
  war: { name: '전쟁 선포', inf: 10 },
  peace: { name: '휴전·종전 제안', inf: 5 },
  surrender: { name: '항복 요구 (속국화)', inf: 10 },
};
function powerRatio(a, b) { return (G.factions[a].power + 1) / (G.factions[b].power + 1); }
function annexCost(tid) { return 20 * owned(tid).length; }
// 행동 가능 여부 (사유 문자열 또는 null)
function diploBlock(a, b, act) {
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b), D = DIPLO[act];
  const infNeed = act === 'annex' ? annexCost(b) : D.inf;
  if (fa.influence < infNeed) return `영향력 ${infNeed} 필요`;
  if (D.cost && !canAfford(fa, D.cost)) return `재화 ${D.cost.wealth} 필요`;
  const war = r.war;
  if (act !== 'peace' && act !== 'surrender' && act !== 'war' && war) return '전쟁 중';
  switch (act) {
    case 'trade': if (r.trade) return '이미 교역 중'; if (r.op < 10) return '호감 10 이상'; break;
    case 'alliance': if (r.alliance) return '이미 동맹'; if (r.op < 40) return '호감 40 이상'; break;
    case 'marriage': if (r.marriage) return '이미 혼인 관계'; if (r.op < 25) return '호감 25 이상'; break;
    case 'demandTribute': if (r.tribute || r.vassal) return '이미 종속 관계'; break;
    case 'offerTribute': if (r.tribute || r.vassal) return '이미 종속 관계'; break;
    case 'vassalize': if (r.vassal) return '이미 속국'; if (r.tribute !== b) return '먼저 조공국이어야 함'; if (r.op < 30) return '호감 30 이상'; break;
    case 'annex': if (r.vassal !== b) return '속국이어야 함'; if (G.year - r.since < 3) return '속국화 후 3년 경과 필요'; if (r.op < 50) return '호감 50 이상'; break;
    case 'war': if (war) return '이미 전쟁 중'; if (r.truce > G.year) return `휴전 중 (${yearStr(r.truce)}까지)`; if (r.vassal === a) return '종주국에 대항 불가 (속국)'; break;
    case 'peace': if (!war) return '전쟁 중이 아님'; break;
    case 'surrender': if (!war) return '전쟁 중이 아님'; break;
  }
  return null;
}
// AI의 수락 판단
function aiAccepts(a, b, act) {
  const r = rel(a, b), fb = G.factions[b], ratio = powerRatio(a, b);
  const p = fb.personality;
  switch (act) {
    case 'trade': return r.op >= 10 + (p === 'military' ? 10 : 0);
    case 'alliance': return r.op >= 40 + (p === 'diplo' ? -10 : 0) && Math.random() < 0.7;
    case 'marriage': return r.op >= 25 && Math.random() < (p === 'diplo' ? 0.8 : 0.55);
    case 'demandTribute': return ratio >= 2.2 - (r.marriage ? 0.5 : 0) - (r.op > 40 ? 0.4 : 0) || (ratio >= 1.5 && r.op >= 60);
    case 'offerTribute': return true;
    case 'vassalize': return ratio >= 2.5 - (r.marriage ? 0.6 : 0) && r.op >= 30;
    case 'annex': return r.op >= 50;
    case 'peace': {
      const ws = warScore(b, a);
      return ws < 0 || G.year - r.warStart >= 6 || ratio > 1.4 || Math.random() < 0.15;
    }
    case 'surrender': return ratio >= 2.5 && warScore(b, a) < 0;
  }
  return true;
}
function warScore(fid, vs) { // 이 전쟁에서 fid가 얻은 지역 수 (대략)
  const r = rel(fid, vs);
  return (r.gain && r.gain[fid] || 0) - (r.gain && r.gain[vs] || 0);
}
function doDiplo(a, b, act, forceAccept = false) {
  const block = diploBlock(a, b, act);
  if (block) return { ok: false, msg: block };
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b), D = DIPLO[act];
  const infNeed = act === 'annex' ? annexCost(b) : D.inf;
  fa.influence -= infNeed; if (D.cost) pay(fa, D.cost);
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
    case 'trade': r.trade = true; r.op += 5; msg = `${fa.name}과(와) ${fb.name}이(가) 교역 협정을 맺었다.`; break;
    case 'alliance': r.alliance = true; r.op += 10; msg = `${fa.name}과(와) ${fb.name}이(가) 동맹을 맺었다.`; break;
    case 'marriage': r.marriage = true; r.op += 20; owned(a).forEach(x => x.stability += 3); owned(b).forEach(x => x.stability += 3); msg = `${fa.name}과(와) ${fb.name}의 지배층이 혼인 동맹을 맺었다.`; break;
    case 'demandTribute': r.tribute = b; r.op -= 5; r.since = G.year; msg = `${fb.name}이(가) ${fa.name}에 조공을 바치기로 했다.`; break;
    case 'offerTribute': r.tribute = a; r.op += 25; r.since = G.year; msg = `${fa.name}이(가) ${fb.name}에 조공을 바치기로 했다.`; break;
    case 'vassalize': r.vassal = b; r.tribute = b; r.since = G.year; msg = `${fb.name}이(가) ${fa.name}의 속국이 되었다.`; break;
    case 'annex': { const rs = owned(b); rs.forEach(x => { x.owner = a; x.occupied = 2; x.stability = Math.min(x.stability, 50); }); fb.alive = false; for (const k in G.rel) if (k.split('|').includes(b)) delete G.rel[k]; G.orders = G.orders.filter(o => o.fid !== b); msg = `${fa.name}이(가) ${fb.name}의 영토 ${rs.length}곳을 평화적으로 병합했다!`; break; }
    case 'war': declareWar(a, b); msg = `${fa.name}이(가) ${fb.name}에 전쟁을 선포했다!`; break;
    case 'peace': makePeace(a, b); msg = `${fa.name}과(와) ${fb.name}이(가) 휴전하였다. (5년)`; break;
    case 'surrender': makePeace(a, b); r.vassal = b; r.tribute = b; r.since = G.year; r.op = 10; msg = `${fb.name}이(가) 항복하여 ${fa.name}의 속국이 되었다.`; break;
  }
  if (G.rel[relKey(a, b)]) r.op = clamp(r.op, -100, 100);
  if ((isPlayerRel(a, b) && !(act === 'envoy' && a !== G.player)) || ['annex', 'vassalize', 'surrender'].includes(act)) log(msg, a === G.player ? 'good' : (b === G.player ? (['demandTribute', 'war', 'vassalize', 'surrender'].includes(act) ? 'bad' : 'good') : 'info'), a);
  return { ok: true, msg };
}
function declareWar(a, b) {
  const r = rel(a, b), fa = G.factions[a];
  if (r.alliance || r.marriage) owned(a).forEach(x => x.stability -= 15);
  if (r.vassal === b) owned(a).forEach(x => x.stability -= 5);
  Object.assign(r, { war: true, trade: false, alliance: false, marriage: false, tribute: null, vassal: null, op: Math.min(r.op, -60), warStart: G.year, gain: {} });
  if (!isPlayerRel(a, b)) log(`${fa.name}이(가) ${G.factions[b].name}에 전쟁을 선포했다.`, 'warn');
  else if (b === G.player) log(`⚠ ${fa.name}이(가) 우리에게 전쟁을 선포했다!`, 'bad');
}
function makePeace(a, b) {
  const r = rel(a, b);
  r.war = false; r.truce = G.year + 5; r.op = Math.max(r.op, -40);
  G.orders.filter(o => (o.fid === a || o.fid === b) && o.type === 'attack').forEach(o => returnForce(o.fid, o.from, o.force));
  G.orders = G.orders.filter(o => !((o.fid === a || o.fid === b) && o.type === 'attack'));
}

// ---------- 시대 · 기술 · 국가 ----------
function buildingsCount(f) { return owned(f.id).reduce((s, r) => s + Object.values(r.b).reduce((a, b) => a + b, 0), 0); }
function eraChecks(f) {
  const next = ERAS[f.era + 1];
  if (!next || next.future || next.viaState) return null;
  const q = next.req, out = [];
  if (q.pop) out.push({ t: `인구 ${fmt(q.pop)} 이상`, ok: f.pop >= q.pop, v: fmt(f.pop) });
  if (q.buildings) out.push({ t: `시설 ${q.buildings}개 이상`, ok: buildingsCount(f) >= q.buildings, v: buildingsCount(f) });
  if (q.techs) out.push({ t: `기술 ${q.techs}개 이상`, ok: f.techs.length >= q.techs, v: f.techs.length });
  if (q.regions) { const n = f.regionsN + 0.5 * vassalsOf(f.id).reduce((s, v) => s + owned(v).length, 0); out.push({ t: `영토 ${q.regions}곳 이상 (속국 0.5)`, ok: n >= q.regions, v: n }); }
  if (q.influence) out.push({ t: `영향력 ${q.influence} 이상`, ok: f.influence >= q.influence, v: fmt(f.influence) });
  return out;
}
function advanceEra(fid) {
  const f = G.factions[fid], ch = eraChecks(f);
  if (!ch || ch.some(c => !c.ok)) return { ok: false, msg: '조건을 충족하지 못했습니다.' };
  const cost = ERAS[f.era + 1].cost;
  if (f.influence < cost) return { ok: false, msg: `영향력 ${cost} 필요` };
  f.influence -= cost; f.era++;
  log(`${f.name}이(가) '${ERAS[f.era].name}' 단계로 발전했다.`, f.isPlayer ? 'good' : 'info', fid);
  return { ok: true, msg: `${ERAS[f.era].name} 단계로 발전! 새로운 시설과 기술이 해금되었습니다.` };
}
function stateEffRegions(f) { return f.regionsN + 0.5 * vassalsOf(f.id).reduce((s, v) => s + owned(v).length, 0); }
function stateEffPop(f) { return f.pop + 0.5 * vassalsOf(f.id).reduce((s, v) => s + popOf(G.factions[v]), 0); }
function stateChecks(f) {
  return [
    { t: '시대: 지역 연맹', ok: f.era >= 2, v: ERAS[f.era].name },
    { t: '영토 5곳 이상 (속국 0.5)', ok: stateEffRegions(f) >= 5, v: stateEffRegions(f) },
    { t: '인구 25,000 이상', ok: stateEffPop(f) >= 25000, v: fmt(stateEffPop(f)) },
    { t: '영향력 60 이상', ok: f.influence >= 60, v: fmt(f.influence) },
    { t: '재정 수입 연 25 이상', ok: f.last.netWealth >= 25, v: fmt(f.last.netWealth, 1) },
    { t: '통치 체계 (관등 체계 기술)', ok: hasTech(f, 'rank'), v: hasTech(f, 'rank') ? '보유' : '미보유' },
  ];
}
function historicStatus(f, H) {
  const regs = new Set(owned(f.id).map(r => r.id));
  const coreOk = H.core ? H.core.every(c => regs.has(c)) : H.coreAny.some(c => regs.has(c));
  const n = H.area.filter(a => regs.has(a)).length;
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
  f.influence -= 50; f.isState = true; f.era = 3; f.oldName = f.name; f.name = name; f.flag = flag; f.color = flag.bg === '#f2efe6' ? f.color : flag.bg;
  if (f.isPlayer) f.color = flag.bg === '#f2efe6' ? '#d9a531' : flag.bg;
  if (H) G.takenNames.push(name);
  owned(fid).forEach(r => r.stability = Math.min(100, r.stability + 10));
  log(`👑 ${f.oldName}이(가) 국가 '${name}'을(를) 선포했다! (${yearStr(G.year)})`, f.isPlayer ? 'great' : 'warn', fid);
  return { ok: true, msg: `${name} 건국!` };
}
function techAvailable(f, t) { return !t.future && t.era <= f.era && !hasTech(f, t.id); }

// ---------- 턴 진행 ----------
function endTurn() {
  if (G.over) return;
  calcAll();
  const fs = Object.values(G.factions).filter(f => f.alive);
  fs.forEach(phaseProduction);               // 1. 식량 및 자원 생산
  fs.forEach(phasePopulation);               // 2. 인구 변화
  fs.forEach(phaseGrowth);                   // 3. 경제 성장 (상업·문화·안정·연구)
  fs.forEach(phaseConstruction);             // 4. 건설 진행
  phasePolitics(fs);                         // 5. 정치적 영향력 변화
  fs.filter(f => !f.isPlayer && f.alive).forEach(f => AI.turn(f)); // 6. AI 행동
  phaseDiplomacy();                          // 7. 외교 처리
  resolveOrders();                           // 8. 군사 및 전쟁 처리
  EVENTS.roll();                             // 9. 이벤트
  G.year = G.year === -1 ? 1 : G.year + 1;   // 10. 다음 연도
  G.turn++;
  for (const r of Object.values(G.regions)) if (r.occupied > 0) r.occupied--;
  calcAll();
  for (const f of Object.values(G.factions)) if (f.alive) f.labor = f.last.labor;
  checkGameOver();
  saveGame();
}
function phaseProduction(f) {
  const t = calcFaction(f);
  f.stock.food += t.netFood;
  f.stock.wood += t.wood; f.stock.stone += t.stone; f.stock.iron += t.iron;
  f.stock.wealth += t.netWealth;
  f.research.prog += f.research.cur ? t.rp : 0;
  f.rpWasted = f.research.cur ? 0 : t.rp;
  // 조공
  for (const k in G.rel) {
    const r = G.rel[k]; if (!r.tribute) continue;
    if (r.tribute !== f.id) continue;
    const recv = G.factions[k.split('|').find(x => x !== f.id)]; if (!recv || !recv.alive) continue;
    const w = Math.max(0, t.wealth * 0.15), fd = Math.max(0, t.food * 0.08);
    f.stock.wealth -= w; f.stock.food -= fd; recv.stock.wealth += w; recv.stock.food += fd;
  }
  const cap = t.storage;
  if (f.stock.food > cap) f.stock.food = cap;
  for (const k of ['wood', 'stone', 'iron', 'wealth']) f.stock[k] = Math.min(f.stock[k], 999);
}
function phasePopulation(f) {
  const t = f.last, famine = f.stock.food < 0;
  f.famine = famine;
  if (famine) f.stock.food = 0;
  const ratio = clamp(t.netFood / Math.max(1, t.cons), -1, 1);
  for (const r of owned(f.id)) {
    const cap = popCap(r);
    let g = famine ? -0.04 : 0.006 + 0.03 * Math.max(0, ratio);
    if (r.pop > cap) g = Math.min(g, -0.01);
    else g *= 1 - r.pop / cap * 0.6;
    r.pop = Math.max(200, r.pop * (1 + g));
    if (famine) r.stability -= 8 / Math.max(1, 1 + bl(r, 'granary'));
  }
}
function phaseGrowth(f) {
  const regs = owned(f.id);
  const over = Math.max(0, regs.length - capacity(f));
  const warN = Object.keys(G.rel).filter(k => G.rel[k].war && k.split('|').includes(f.id)).length;
  for (const r of regs) {
    r.culture = Math.min(10, r.culture + 0.02 + 0.015 * bl(r, 'market') + 0.02 * bl(r, 'settlement') + (hasTech(f, 'writing') ? 0.02 : 0));
    r.commerce = Math.min(3, r.commerce + 0.004);
    const target = 55 + 2 * bl(r, 'walls') + 2 * bl(r, 'road') + r.culture * 2 + (f.isState ? 5 : 0) + (hasTech(f, 'law') ? 8 : 0)
      - over * 4 - (r.occupied > 0 ? 20 : 0) - warN * 3 - (f.stock.wealth < 0 ? 10 : 0) + (r.id === f.capital ? 5 : 0);
    r.stability = clamp(r.stability + (target - r.stability) * 0.15 + rand(-1, 1), 0, 100);
  }
  if (f.stock.wealth < 0) { // 재정 파탄: 병력 이탈
    for (const r of regs) for (const u in UNITS) r.troops[u] = Math.floor(r.troops[u] * 0.9);
  }
  // 연구 완료
  if (f.research.cur) {
    const T = TECHS.find(x => x.id === f.research.cur);
    if (f.research.prog >= T.cost) {
      f.research.prog -= T.cost; f.techs.push(T.id); f.research.cur = null;
      if (T.id === 'rice') {}
      if (f.isPlayer) log(`🔬 '${T.name}' 기술을 습득했다.`, 'good');
    }
  }
}
function phaseConstruction(f) {
  for (const r of owned(f.id)) {
    for (const q of r.queue) q.left--;
    const done = r.queue.filter(q => q.left <= 0);
    r.queue = r.queue.filter(q => q.left > 0);
    done.forEach(q => { applyBuilding(r, q.k); if (f.isPlayer) log(`🏗 ${r.name}: ${BUILDINGS[q.k].name} 완공 (${r.b[q.k]}단계)`, 'good'); });
  }
}
function phasePolitics(fs) {
  for (const f of fs) f.influence = Math.min(500, f.influence + f.last.inf);
  // 문화 영향력 → 주변 호감 변화, 조약 효과, 자연 감소
  for (const k in G.rel) {
    const r = G.rel[k], [a, b] = k.split('|'), fa = G.factions[a], fb = G.factions[b];
    if (!fa || !fb || !fa.alive || !fb.alive) { delete G.rel[k]; continue; }
    if (r.war) { r.op = Math.min(r.op, -50); continue; }
    r.op += (0 - r.op) * 0.04 + (r.trade ? 1.5 : 0) + (r.marriage ? 2.5 : 0) + (r.alliance ? 1 : 0) - (r.tribute ? 0.5 : 0);
    r.op = clamp(r.op, -100, 100);
  }
  for (const f of fs) {
    const cul = owned(f.id).reduce((s, x) => s + x.culture, 0) / Math.max(1, f.regionsN);
    for (const n of neighborsOf(f.id)) {
      const o = G.factions[n], oc = owned(n).reduce((s, x) => s + x.culture, 0) / Math.max(1, o.regionsN || 1);
      if (cul > oc) rel(f.id, n).op += Math.min(2, (cul - oc) * 0.8);
    }
  }
}
function phaseDiplomacy() {
  // 속국: 호감이 너무 낮으면 독립 선언
  for (const k in G.rel) {
    const r = G.rel[k];
    if (r.vassal && r.op < -20 && Math.random() < 0.3) {
      const v = G.factions[r.vassal], o = G.factions[k.split('|').find(x => x !== r.vassal)];
      r.vassal = null; r.tribute = null;
      if (v && o) log(`${v.name}이(가) ${o.name}의 지배에서 벗어나 독립을 선언했다.`, isPlayerRel(v.id, o.id) ? 'bad' : 'info');
    } else if (r.tribute && !r.vassal && r.op < -30 && Math.random() < 0.3) {
      r.tribute = null;
    }
  }
}
function checkGameOver() {
  const p = G.factions[G.player];
  if (!p.alive || owned(p.id).length === 0) G.over = { win: false, text: '모든 영토를 잃고 세력이 소멸했습니다.' };
  else if (Object.values(G.regions).every(r => r.owner === G.player)) G.over = { win: true, text: '한반도 전역을 하나의 나라로 통합했습니다!' };
}

// ---------- 저장 ----------
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); return true; } catch (e) { return false; } }
function loadGame() { try { const s = localStorage.getItem(SAVE_KEY); if (!s) return false; G = JSON.parse(s); calcAll(); return true; } catch (e) { return false; } }
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
