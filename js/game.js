// ===== HAN 게임 상태 · 시스템 (v2: 취락 · 세력권 · 독립 군대) =====
let G = null;
const SAVE_KEY = 'han_save_v2';
const OLD_SAVE_KEY = 'han_save_v1';
const SAVE_VER = 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v, d = 0) => Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const yearStr = y => (y < 0 ? `기원전 ${-y}년` : `${y}년`);
const REG = {}; REGIONS.forEach(d => REG[d.id] = d);
const COMM_T = { river: 1.25, coast: 1.2, plain: 1.0, hill: 0.9, mountain: 0.75, forest: 0.8, marsh: 0.8 };

// ---------- 생성 ----------
function factionColor(i) {
  const h = (i * 137.508 + 20) % 360, s = 0.34 + (i % 3) * 0.07, l = 0.42 + (i % 4) * 0.05;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const c = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return '#' + c(0) + c(8) + c(4);
}
function newRegion(d) {
  return {
    id: d.id, name: d.name, polity: d.polity || '', terrain: d.terrain, wild: !!d.wild, iron: !!d.iron, coastal: d.terrain === 'coast' || !!d.coastal,
    pop: d.wild ? 0 : d.pop, agri: 1.0, commerce: 0.4, culture: d.wild ? 0 : 1,
    b: {}, queue: [], owner: null, subOf: null, subSince: 0, integ: 0, occ: 0,
    garrison: d.wild ? 0 : Math.round(d.pop * 0.05), infl: {}, op: {}, ties: {}, colonize: null, levyYear: 0, levied: 0, vil: [],
  };
}
function newFaction(id, name, color, capital, personality) {
  return {
    id, name, color, capital, personality, isPlayer: false, alive: true, stage: 0, techs: [], research: { cur: null, prog: 0 },
    stock: { food: 40, wood: 20, stone: 10, iron: 0, wealth: 20 }, labor: 0, influence: 5, isState: false, stateYear: null, flag: null,
    stab: 60, stabDelta: 0, parts: {}, elite: 55, warWeary: 0, prestige: 0, mods: [], used: {}, last: {}, exile: 0, taxCut: -9999,
  };
}
function newGeneral(minS = 1, maxS = 3) {
  return { name: pick(NAME_A) + pick(NAME_B) + (Math.random() < 0.4 ? pick(NAME_B) : ''), skill: Math.floor(rand(minS, maxS + 0.999)) };
}
function claim(fid, rid, integ) {
  const r = G.regions[rid];
  r.owner = fid; r.subOf = null; r.integ = integ; r.infl[fid] = 100; r.ties = {}; r.colonize = null;
}
function newGame(startId) {
  G = { v: SAVE_VER, year: -100, turn: 0, regions: {}, factions: {}, rel: {}, armies: {}, nextArmy: 1, battles: [], reportQueue: [], log: [], pending: [], events: [], over: null, player: null, takenNames: [] };
  REGIONS.forEach(d => G.regions[d.id] = newRegion(d));
  let i = 0;
  for (const sf of START_FACTIONS) {
    const cap = sf.capital, id = 'f_' + cap;
    const f = newFaction(id, sf.name || REG[cap].polity, sf.color || factionColor(i++), cap, sf.personality);
    G.factions[id] = f;
    claim(id, cap, 100);
    G.regions[cap].culture = 1.3;
    if (sf.commandery) f.commandery = true;
    if (sf.stage) {
      f.stage = sf.stage; f.techs = [...sf.techs]; f.stock = { food: 150, wood: 60, stone: 40, iron: 20, wealth: 80 }; f.influence = 40; f.stab = 65;
      [cap, ...(sf.extra || [])].forEach(r => { claim(id, r, 90); Object.assign(G.regions[r], { culture: 3, agri: 1.4, b: { farm: 2, walls: 2, market: 1 } }); });
    }
    createArmy(id, cap, { inf: Math.round(G.regions[cap].pop * (sf.stage ? 0.08 : 0.04)), arc: sf.stage ? 250 : 0 }, Math.random() < 0.5 ? newGeneral() : null);
  }
  // 플레이어
  const r0 = G.regions[startId];
  let pf = r0.owner ? G.factions[r0.owner] : null;
  if (!pf) {
    pf = newFaction('f_' + startId, r0.polity, '#d9a531', startId, 'player');
    G.factions[pf.id] = pf; claim(pf.id, startId, 100); r0.culture = 1.2;
  }
  pf.isPlayer = true; pf.color = '#d9a531'; pf.personality = 'player';
  G.player = pf.id;
  if (!armiesOf(pf.id).length) createArmy(pf.id, startId, { inf: 150 }, newGeneral(2, 3));
  else armiesOf(pf.id)[0].general = armiesOf(pf.id)[0].general || newGeneral(2, 3);
  // 초기 관계 · 영향력
  for (const a of Object.values(G.factions)) for (const b of Object.values(G.factions)) if (a.id < b.id) rel(a.id, b.id).op = Math.round(rand(-15, 15));
  for (const f of Object.values(G.factions)) for (const n of GEO.adj[f.capital]) {
    const r = G.regions[n]; if (r.wild || r.owner) continue;
    r.infl[f.id] = Math.round(rand(8, 18)); r.op[f.id] = Math.round(rand(-5, 15));
  }
  for (const r of regionList()) if (!r.wild) { const n = clamp(Math.floor(r.pop / 1400) - 1, 0, villageCap(r)); for (let k = 0; k < n; k++) foundVillage(r, true); }
  calcAll();
  for (const f of Object.values(G.factions)) f.labor = f.last.labor || 0;
  log(`${yearStr(G.year)}, ${r0.name}의 ${pf.name} 족장이 되었다. 주변에는 아직 어느 세력에도 속하지 않은 취락과 미개척지가 펼쳐져 있다.`, 'info');
}

// ---------- 관계 ----------
function relKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
function rel(a, b) {
  const k = relKey(a, b);
  if (!G.rel[k]) G.rel[k] = { op: 0, trade: false, alliance: false, marriage: false, war: false, truce: -9999, tribute: null, vassal: null, since: 0, warStart: 0 };
  return G.rel[k];
}
const atWar = (a, b) => !!a && !!b && a !== b && G.factions[a] && G.factions[b] && rel(a, b).war;
function overlordOf(fid) { for (const k in G.rel) { const r = G.rel[k]; if (r.vassal === fid) return k.split('|').find(x => x !== fid); } return null; }
function vassalsOf(fid) { const out = []; for (const k in G.rel) { const r = G.rel[k]; if (r.vassal && k.split('|').includes(fid) && r.vassal !== fid) out.push(r.vassal); } return out.filter(v => G.factions[v] && G.factions[v].alive); }
function tributariesOf(fid) { const out = []; for (const k in G.rel) { const r = G.rel[k]; if (r.tribute && k.split('|').includes(fid) && r.tribute !== fid) out.push(r.tribute); } return out.filter(v => G.factions[v] && G.factions[v].alive); }
function warsOf(fid) { return Object.keys(G.rel).filter(k => G.rel[k].war && k.split('|').includes(fid)).map(k => k.split('|').find(x => x !== fid)).filter(x => G.factions[x] && G.factions[x].alive); }

// ---------- 파생 수치 ----------
const regionList = () => Object.values(G.regions);
const owned = fid => regionList().filter(r => r.owner === fid);
const subjects = fid => regionList().filter(r => r.subOf === fid);
const controlled = fid => regionList().filter(r => r.owner === fid || r.subOf === fid);
const ctlOf = r => r.owner || r.subOf || null;
const hasTech = (f, t) => f.techs.includes(t);
const bl = (r, k) => r.b[k] || 0;
function fx(f, key) { let s = 0; if (!f) return 0; for (const t of f.techs) { const T = TECH_BY[t]; if (T && T.fx[key]) s += T.fx[key]; } return s; }
const TECH_BY = {}; TECHS.forEach(t => TECH_BY[t.id] = t);
function adminCap(f) { return STAGES[f.stage].admin + fx(f, 'adminCap'); }
function prodMul(f) { return 0.6 + 0.4 * Math.min(1, f.stab / 60); }
function settlementClass(r) { if (r.wild) return r.colonize ? '개척 중' : '정착 취락 없음'; return r.pop >= 9000 ? '대읍' : r.pop >= 5000 ? '국읍' : r.pop >= 2500 ? '읍락' : '촌락'; }
function sphereOf(r) {
  if (r.owner || r.subOf || r.wild) return null;
  let best = null, bv = 29.999;
  for (const fid in r.infl) { const f = G.factions[fid]; if (f && f.alive && r.infl[fid] > bv) { bv = r.infl[fid]; best = fid; } }
  return best;
}
function protectorOf(r) { for (const fid in r.ties) if (r.ties[fid].protect && G.factions[fid] && G.factions[fid].alive) return fid; return null; }
// 지역 상태: 미개척지 / 독립 취락 / 영향권 / 복속 취락 / 직접 지배
function statusOf(r) {
  if (r.owner) return { k: 'direct', fid: r.owner };
  if (r.subOf) return { k: 'subject', fid: r.subOf };
  if (r.wild) return { k: 'wild', fid: null };
  const s = sphereOf(r);
  return s ? { k: 'sphere', fid: s } : { k: 'indep', fid: null };
}
function statusText(st) {
  const n = st.fid ? G.factions[st.fid].name : '';
  return { direct: `${n} 직접 지배`, subject: `${n}의 복속 취락`, sphere: `${n}의 영향권`, indep: '독립 취락', wild: '미개척지' }[st.k];
}
function neighborsOf(fid) {
  const s = new Set();
  controlled(fid).forEach(r => GEO.adj[r.id].forEach(a => { const o = ctlOf(G.regions[a]); if (o && o !== fid) s.add(o); }));
  return [...s].filter(x => G.factions[x] && G.factions[x].alive);
}
// 세력의 통제 지역으로부터의 거리 (BFS)
function distFrom(fid, maxD = 3) {
  const d = {}; let front = controlled(fid).map(r => r.id);
  front.forEach(id => d[id] = 0);
  for (let k = 1; k <= maxD; k++) {
    const nx = [];
    for (const id of front) for (const n of GEO.adj[id]) if (d[n] === undefined) { d[n] = k; nx.push(n); }
    front = nx;
  }
  return d;
}
function natureOf(r) { return NATURE.region[r.id]; }
// 자연 조건이 주는 정착 잠재력: 수계(물·교통), 분지(보호된 농경지)
function natureCapMul(r) { const n = natureOf(r); return (n.watershed ? 1.1 : 1) * (n.basin ? 1.12 : 1) * CLIMATES[n.climate].growth; }
function popCap(r) { return TERRAIN[r.terrain].cap * natureCapMul(r) * (1 + 0.35 * bl(r, 'settlement') + 0.1 * (r.vil ? r.vil.length : 0)) + 400 * bl(r, 'farm'); }
// ---------- 생활권과 마을 ----------
// 지도 칸 = 생활권(자연 공간). 그 안에 중심 취락 1곳과 좌표를 가진 마을 여러 곳이 있다.
// 마을은 인구가 수용력에 다가가면 생기고(농경지 확대), 인구가 줄거나 전쟁으로 불타면 사라진다.
const VIL_SUFFIX = ['새터', '윗마을', '아랫마을', '강촌', '들말', '솔뫼', '큰말', '물골', '바깥말', '갯말'];
const VIL_MAX_T = { plain: 4, river: 4, coast: 3, hill: 3, forest: 2, marsh: 2, mountain: 1 };
function villageCap(r) { const n = natureOf(r); return Math.min(5, VIL_MAX_T[r.terrain] + (n.basin ? 1 : 0) + (n.watershed && VIL_MAX_T[r.terrain] >= 3 ? 1 : 0)); }
function villagePop(r, v) { return Math.round(r.pop * v.share); }
function mainPop(r) { return Math.round(r.pop * (1 - (r.vil || []).reduce((s, v) => s + v.share, 0))); }
function placeVillage(r) {
  const rng = seededRng(r.id + ':' + r.vil.length + ':' + G.year), [cx, cy] = GEO.center[r.id], c = GEO.cell[r.id];
  const R = Math.sqrt(GEO.area[r.id] || 400) * 0.55;
  let best = null, bs = -1e9;
  for (let k = 0; k < 40; k++) {
    const x = cx + (rng() - 0.5) * 2 * R, y = cy + (rng() - 0.5) * 2 * R;
    if (!pointInPoly([x, y], c) || !GEO.onLand([x, y])) continue;
    const dC = Math.hypot(x - cx, y - cy); if (dC < 7) continue;
    if (r.vil.some(v => Math.hypot(v.x - x, v.y - y) < 6)) continue;
    const sc = -NATURE.riverDist([x, y]) * 0.25 - Math.abs(dC - 11) * 0.3 + rng() * 2; // 물가, 중심에서 적당한 거리
    if (sc > bs) { bs = sc; best = [x, y]; }
  }
  return best;
}
function foundVillage(r, quiet) {
  if (r.wild || r.vil.length >= villageCap(r)) return null;
  const pt = placeVillage(r); if (!pt) return null;
  const used = new Set(r.vil.map(v => v.name));
  const suf = VIL_SUFFIX.find(x => !used.has(r.name + ' ' + x)) || ('마을' + (r.vil.length + 1));
  const v = { name: r.name + ' ' + suf, x: +pt[0].toFixed(1), y: +pt[1].toFixed(1), share: 0.1, since: G.year };
  r.vil.push(v);
  if (!quiet && G.player && ctlOf(r) === G.player) log(`🌾 ${r.name} 생활권에 새 마을 '${v.name}'이(가) 생겼다. (농경지 확대, 인구 수용력 +10%)`, 'good');
  return v;
}
function loseVillage(r, why) {
  if (!r.vil.length) return null;
  const v = r.vil.pop();
  if (G.player && ctlOf(r) === G.player) log(`🏚 ${r.name} 생활권의 '${v.name}'이(가) ${why}.`, 'bad');
  return v;
}
function villageDrift() {
  for (const r of regionList()) {
    if (r.wild) continue;
    const full = r.pop / popCap(r);
    if (full >= 0.8 && Math.random() < 0.08) foundVillage(r);
    else if (full < 0.45 && r.vil.length && Math.random() < 0.15) loseVillage(r, '인구가 줄어 버려졌다');
    // 마을은 시간이 지나며 조금씩 커진다 (중심 취락 비중 40% 이상 유지)
    const tot = r.vil.reduce((s, v) => s + v.share, 0);
    if (tot < 0.6) r.vil.forEach(v => v.share = Math.min(0.15, v.share + 0.002));
  }
}
function regionProd(r, f) {
  const T = TERRAIN[r.terrain], w = r.pop / 100;
  const F = k => (f ? fx(f, k) : 0);
  const m = (r.occ > 0 ? 0.5 : 1) * (f ? (0.6 + 0.4 * r.integ / 100) * prodMul(f) : 1);
  const irr = 1 + 0.15 * bl(r, 'irrigation') * (BUILDINGS.irrigation.eff[r.terrain] || 1);
  const foodM = 1 + F('food') + ((r.terrain === 'river' || r.terrain === 'plain') ? F('foodRiver') : 0);
  const food = (w * r.agri * T.food * CLIMATES[natureOf(r).climate].food * irr * foodM * (1 + 0.04 * (r.vil ? r.vil.length : 0)) + (T.fish ? w * T.fish : 0)) * m;
  const comm = r.commerce + 0.6 * bl(r, 'market') * (BUILDINGS.market.eff[r.terrain] || 1) + 0.3 * bl(r, 'road');
  const tax = f ? STAGES[f.stage].tax * (f.taxCut >= G.year ? 0.75 : 1) : 1;
  const wealth = (r.pop / 1000 * (1 + comm) * COMM_T[r.terrain] + 2 * bl(r, 'workshop')) * (1 + F('wealth')) * m * tax;
  const wood = r.pop / 1000 * 2 * T.wood * (1 + F('prod')) * m;
  const stone = r.pop / 1000 * T.stone * (1 + F('prod')) * m;
  const iron = ((r.iron ? 0.6 : 0) + bl(r, 'smelter') * (r.iron ? 3 : 1)) * (1 + F('ironMul')) * m;
  const labor = r.pop / 100 * 0.45 * (1 + F('labor')) * m;
  const rp = (r.culture * 0.4 + 1.5 * bl(r, 'workshop') + r.pop / 2500) * (1 + F('rp'));
  const inf = 0.4 + r.culture * 0.4 + 0.6 * bl(r, 'altar') + 0.2 * bl(r, 'road');
  const cons = r.pop / 100;
  let upkeep = 0;
  for (const k in r.b) upkeep += BUILDINGS[k].upkeep * r.b[k];
  return { food, wood, stone, iron, wealth, labor, rp, inf, cons, upkeep, comm };
}
// ---------- 군대 ----------
const armySize = a => a.units.inf + a.units.arc + a.units.cav;
const armiesOf = fid => Object.values(G.armies).filter(a => a.fid === fid);
const armiesAt = (rid, fid) => Object.values(G.armies).filter(a => a.loc === rid && (!fid || a.fid === fid));
function armyName(f) { const n = armiesOf(f.id).length + 1; return `${f.name} 제${n}군`; }
function createArmy(fid, loc, units, general) {
  const f = G.factions[fid], id = 'a' + (G.nextArmy++);
  G.armies[id] = { id, fid, loc, dest: null, path: [], units: Object.assign({ inf: 0, arc: 0, cav: 0 }, units), morale: 70, supply: 100, general: general || null, name: armyName(f) };
  return G.armies[id];
}
function maxMp(a) { const f = G.factions[a.fid]; return ARMY_MP + fx(f, 'move') + (a.units.cav > 0 && a.units.inf + a.units.arc === 0 ? 1 : 0); }
function moraleCap(f) { return clamp(40 + f.stab * 0.5 + fx(f, 'morale'), 30, 100); }
function unitPower(units, mode) { let p = 0; for (const u in UNITS) p += (units[u] || 0) * (mode === 'atk' ? UNITS[u].atk : mode === 'def' ? UNITS[u].def : (UNITS[u].atk + UNITS[u].def) / 2); return p; }
function armyStrength(a) { const f = G.factions[a.fid]; return unitPower(a.units, 'avg') * (1 + fx(f, 'atk') / 2 + fx(f, 'def') / 2) * (0.5 + a.morale / 200) * (a.supply < 50 ? 0.6 + 0.4 * a.supply / 50 : 1) * (a.general ? 1 + 0.06 * a.general.skill : 1); }
function armyPower(f) { return armiesOf(f.id).reduce((s, a) => s + armyStrength(a), 0) + owned(f.id).reduce((s, r) => s + r.garrison * 0.5, 0); }
function moveCost(from, to) {
  const r = G.regions[to];
  return Math.max(1, TERRAIN[r.terrain].move - 0.4 * bl(r, 'road')) + (GEO.riverEdge[from + '|' + to] ? 0.5 : 0) + (NATURE.passEdge[from + '|' + to] ? 1 : 0);
}
// 이동 가능한 지역: 미개척지, 자기·동맹·전쟁 상대 지역. 중립 세력의 땅과 독립 취락은 목적지로만.
function passable(fid, rid, dest) {
  const r = G.regions[rid];
  if (rid === dest) return true;
  if (r.wild) return true;
  const c = ctlOf(r);
  if (!c) return false;
  if (c === fid) return true;
  const rr = rel(fid, c);
  return rr.alliance || rr.war;
}
// 목적지로 지정할 수 없는 이유 (없으면 null)
function targetBlock(fid, dest) {
  const r = G.regions[dest], c = ctlOf(r);
  if (r.wild || c === fid) return null;
  if (c) {
    if (rel(fid, c).alliance) return null;
    if (!atWar(fid, c)) return `${G.factions[c].name}과(와) 전쟁 중이 아닙니다.`;
    return null;
  }
  const p = protectorOf(r);
  if (p && p !== fid && !atWar(fid, p)) return `${G.factions[p].name}의 보호를 받는 취락입니다. (먼저 ${G.factions[p].name}과 전쟁 필요)`;
  return null;
}
function findPath(fid, from, to) {
  if (from === to) return { path: [], cost: 0 };
  const dist = { [from]: 0 }, prev = {}, done = new Set();
  const q = [from];
  while (q.length) {
    q.sort((a, b) => dist[a] - dist[b]);
    const u = q.shift();
    if (done.has(u)) continue; done.add(u);
    if (u === to) break;
    for (const v of GEO.adj[u]) {
      if (done.has(v) || !passable(fid, v, to)) continue;
      const nd = dist[u] + moveCost(u, v);
      if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; q.push(v); }
    }
  }
  if (dist[to] === undefined) return null;
  const path = []; let c = to;
  while (c !== from) { path.unshift(c); c = prev[c]; }
  return { path, cost: dist[to] };
}
function turnsFor(a, path) {
  let t = 1, mp = maxMp(a), cur = a.loc, full = true;
  for (const n of path) { const c = moveCost(cur, n); if (mp < c && !full) { t++; mp = maxMp(a); } mp -= c; full = false; cur = n; }
  return t;
}
function setDest(aid, dest) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '군대가 없습니다.' };
  if (dest === a.loc) { a.dest = null; a.path = []; return { ok: true, msg: `${a.name}: 이동 명령 취소` }; }
  const block = targetBlock(a.fid, dest); if (block) return { ok: false, msg: block };
  const p = findPath(a.fid, a.loc, dest);
  if (!p) return { ok: false, msg: '갈 수 있는 경로가 없습니다. (중립 세력·독립 취락은 통과할 수 없음)' };
  a.dest = dest; a.path = p.path;
  const r = G.regions[dest], hostile = !r.wild && ctlOf(r) !== a.fid && !(ctlOf(r) && rel(a.fid, ctlOf(r)).alliance);
  return { ok: true, msg: `${a.name} → ${r.name} ${hostile ? '공격' : '이동'} (약 ${turnsFor(a, p.path)}년)`, hostile };
}
function levyCap(f, r) { return Math.floor(r.pop * (STAGES[f.stage].levy + fx(f, 'levy'))); }
function levyLeft(f, r) { return Math.max(0, levyCap(f, r) - (r.levyYear === G.year ? r.levied : 0)); }
function recruit(fid, rid, u, n, aid) {
  const f = G.factions[fid], r = G.regions[rid], U = UNITS[u];
  if (r.owner !== fid) return { ok: false, msg: '직접 지배하는 취락에서만 모집할 수 있습니다.' };
  if (U.tech && !hasTech(f, U.tech)) return { ok: false, msg: `${U.name}: '${TECH_BY[U.tech].name}' 기술이 필요합니다.` };
  n = Math.min(n, levyLeft(f, r));
  if (n < 10) return { ok: false, msg: `올해 이 취락의 동원 한도를 넘었습니다 (인구의 ${Math.round((STAGES[f.stage].levy + fx(f, 'levy')) * 100)}%).` };
  if (!canAfford(f, U.cost, n / 100)) return { ok: false, msg: '자원이 부족합니다.' };
  pay(f, U.cost, n / 100);
  if (r.levyYear !== G.year) { r.levyYear = G.year; r.levied = 0; }
  r.levied += n; r.pop -= n;
  let a = aid && G.armies[aid] && G.armies[aid].loc === rid && G.armies[aid].fid === fid ? G.armies[aid] : armiesAt(rid, fid)[0];
  if (!a) a = createArmy(fid, rid, {});
  const old = armySize(a);
  a.units[u] += n;
  a.morale = Math.round((a.morale * old + 60 * n) / Math.max(1, old + n));
  return { ok: true, msg: `${r.name}: ${U.name} ${fmt(n)}명 → ${a.name}`, army: a.id };
}
function splitArmy(aid) {
  const a = G.armies[aid]; if (!a || armySize(a) < 40) return { ok: false, msg: '병력이 너무 적습니다.' };
  const half = {}; for (const u in UNITS) { half[u] = Math.floor(a.units[u] / 2); a.units[u] -= half[u]; }
  const b = createArmy(a.fid, a.loc, half, null); b.morale = a.morale; b.supply = a.supply;
  return { ok: true, msg: `${a.name}을(를) 나누어 ${b.name}을(를) 편성했다.`, army: b.id };
}
function mergeArmies(aid) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '' };
  const others = armiesAt(a.loc, a.fid).filter(x => x.id !== aid);
  if (!others.length) return { ok: false, msg: '같은 지역에 합칠 군대가 없습니다.' };
  for (const o of others) {
    const s1 = armySize(a), s2 = armySize(o);
    for (const u in UNITS) a.units[u] += o.units[u];
    a.morale = Math.round((a.morale * s1 + o.morale * s2) / Math.max(1, s1 + s2)); a.supply = Math.round((a.supply * s1 + o.supply * s2) / Math.max(1, s1 + s2));
    if (!a.general || (o.general && o.general.skill > a.general.skill)) a.general = o.general;
    delete G.armies[o.id];
  }
  return { ok: true, msg: `${a.name}: 군대 ${others.length}개를 합쳤다.` };
}
function disband(aid) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '' };
  const r = G.regions[a.loc];
  if (r.owner === a.fid) r.pop += armySize(a);
  delete G.armies[aid];
  return { ok: true, msg: `${a.name} 해산 (병력 ${r.owner === a.fid ? '귀향' : '흩어짐'})` };
}
function appointGeneral(fid, aid) {
  const f = G.factions[fid], a = G.armies[aid];
  if (!a || a.fid !== fid) return { ok: false, msg: '' };
  if (f.stock.wealth < 15 || f.influence < 5) return { ok: false, msg: '재화 15, 영향력 5 필요' };
  f.stock.wealth -= 15; f.influence -= 5;
  a.general = newGeneral(1, 2 + (f.stage >= 3 ? 1 : 0) + (hasTech(f, 'org') ? 1 : 0));
  return { ok: true, msg: `${a.name}의 지휘관으로 ${a.general.name}(지휘 ${a.general.skill})을(를) 임명했다.` };
}

// ---------- 전투 ----------
// 전투 과정: 개시 → 병력 확인 → 지형·방어 보정 → 전투력 계산(3합) → 사상자 → 사기 변화 → 승패 → 패주/후퇴 → 점령 판정
function sumUnits(arr) { const s = { inf: 0, arc: 0, cav: 0 }; arr.forEach(a => { for (const u in UNITS) s[u] += a.units[u]; }); return s; }
const uTot = u => u.inf + u.arc + u.cav;
function wAvg(arr, k) { const n = arr.reduce((s, a) => s + armySize(a), 0); return n ? arr.reduce((s, a) => s + a[k] * armySize(a), 0) / n : 0; }
function supplyFactor(s) { return s >= 50 ? 1 : 0.55 + 0.45 * s / 50; }
function battle(rid, atk, def, opts = {}) {
  const r = G.regions[rid], T = TERRAIN[r.terrain], rnd = opts.rng || Math.random;
  const aF = G.factions[atk[0].fid];
  const dFid = def.length ? def[0].fid : ctlOf(r);
  const dF = dFid ? G.factions[dFid] : null;
  const withG = !!opts.garrison && !r.wild;
  const crossing = opts.from ? GEO.riverEdge[opts.from + '|' + rid] : null;
  const aU0 = sumUnits(atk), dU0 = sumUnits(def), g0 = withG ? Math.round(r.garrison) : 0;
  // 보정
  const aMods = [{ l: `지형(${T.name}) 진입 공격`, v: T.atk }];
  if (crossing) aMods.push({ l: `도하 공격 (${crossing})`, v: RIVER_CROSS });
  if (opts.from && NATURE.passEdge[opts.from + '|' + rid]) aMods.push({ l: '고개 넘어 공격 (산줄기)', v: PASS_ATK });
  const aSup = wAvg(atk, 'supply'); aMods.push({ l: `보급 ${Math.round(aSup)}`, v: supplyFactor(aSup) });
  const aGen = atk.map(a => a.general).filter(Boolean).sort((x, y) => y.skill - x.skill)[0];
  if (aGen) aMods.push({ l: `지휘관 ${aGen.name} (지휘 ${aGen.skill})`, v: 1 + 0.06 * aGen.skill });
  const aTech = 1 + fx(aF, 'atk'); if (aTech > 1) aMods.push({ l: '기술 (무기·철기)', v: aTech });
  const dMods = [{ l: `지형(${T.name}) 방어`, v: T.def }];
  if (natureOf(r).basin) dMods.push({ l: '분지 (산으로 둘러싸임)', v: 1.1 });
  const walls = withG ? bl(r, 'walls') : 0;
  if (walls) dMods.push({ l: `방어 시설 ${walls}단계`, v: 1 + 0.2 * walls * (BUILDINGS.walls.eff[r.terrain] || 1) * (1 + fx(dF, 'wallMul')) });
  const dSupN = def.reduce((s, a) => s + armySize(a), 0) + g0;
  const dSup = dSupN ? (def.reduce((s, a) => s + a.supply * armySize(a), 0) + 100 * g0) / dSupN : 100;
  dMods.push({ l: `보급 ${Math.round(dSup)}`, v: supplyFactor(dSup) });
  const dGen = def.map(a => a.general).filter(Boolean).sort((x, y) => y.skill - x.skill)[0];
  if (dGen) dMods.push({ l: `지휘관 ${dGen.name} (지휘 ${dGen.skill})`, v: 1 + 0.06 * dGen.skill });
  const dTech = 1 + fx(dF, 'def') + fx(dF, 'atk') * 0.5; if (dTech > 1) dMods.push({ l: '기술 (무기·방어)', v: dTech });
  const statA = aMods.reduce((p, m) => p * m.v, 1), statD = dMods.reduce((p, m) => p * m.v, 1);
  const uA = u => UNITS[u].atk * (u === 'cav' ? T.cav : 1);
  const uD = u => UNITS[u].def * (u === 'cav' ? T.cav : 1) * (u === 'arc' && ['hill', 'mountain', 'forest'].includes(r.terrain) ? 1.2 : 1);
  const aU = { ...aU0 }, dU = { ...dU0 }; let gar = g0;
  let aM = wAvg(atk, 'morale'), dM = dSupN ? (def.reduce((s, a) => s + a.morale * armySize(a), 0) + 60 * g0) / dSupN : 60;
  const aM0 = aM, dM0 = dM;
  const baseA = () => Object.keys(UNITS).reduce((s, u) => s + aU[u] * uA(u), 0);
  const baseD = () => Object.keys(UNITS).reduce((s, u) => s + dU[u] * uD(u), 0) + gar * 0.9;
  const rounds = []; let routed = null;
  for (let k = 0; k < 3; k++) {
    const A = baseA() * statA * (0.5 + aM / 200) * (0.9 + rnd() * 0.2);
    const D = baseD() * statD * (0.5 + dM / 200) * (0.9 + rnd() * 0.2);
    const ratio = A / Math.max(1, D);
    const lossD = clamp(0.09 * Math.pow(ratio, 0.9), 0.02, 0.4), lossA = clamp(0.09 * Math.pow(1 / Math.max(ratio, 0.01), 0.9), 0.02, 0.4);
    for (const u in UNITS) { aU[u] = Math.round(aU[u] * (1 - lossA)); dU[u] = Math.round(dU[u] * (1 - lossD)); }
    gar = Math.round(gar * (1 - lossD));
    aM -= lossA * 100 + (ratio < 0.8 ? 6 : 0); dM -= lossD * 100 + (ratio > 1.25 ? 6 : 0);
    rounds.push({ A: Math.round(A), D: Math.round(D), lossA, lossD, aM: Math.round(aM), dM: Math.round(dM) });
    if (aM < 20 || uTot(aU) < 10) { routed = 'att'; break; }
    if (dM < 20 || uTot(dU) + gar < 10) { routed = 'def'; break; }
  }
  let attWin;
  if (routed) attWin = routed === 'def';
  else attWin = baseA() * statA * (0.5 + aM / 200) > baseD() * statD * (0.5 + dM / 200) * 1.1;
  // 패주(승패 이후 흩어지는 병력)
  const loserU = attWin ? dU : aU;
  const routK = routed ? 0.15 : 0.07;
  const scattered = Math.round(uTot(loserU) * routK);
  for (const u in UNITS) loserU[u] = Math.round(loserU[u] * (1 - routK));
  if (attWin) gar = 0;
  aM = clamp(aM + (attWin ? 10 : -12), 5, 100); dM = clamp(dM + (attWin ? -12 : 10), 5, 100);
  const finalA = baseA() * statA, finalD = baseD() * statD;
  // 결과 반영
  const apply = (arr, U0, U, M) => arr.forEach(a => { for (const u in UNITS) a.units[u] = U0[u] ? Math.round(a.units[u] * U[u] / U0[u]) : 0; a.morale = Math.round(M); });
  if (!opts.dry) {
    apply(atk, aU0, aU, aM); apply(def, dU0, dU, dM);
    if (withG) r.garrison = gar;
  }
  const rep = {
    id: 'b' + G.turn + '_' + Math.floor(Math.random() * 1e6), year: G.year, rid, region: r.name, terrain: r.terrain, crossing,
    att: { fid: aF.id, name: aF.name, armies: atk.map(a => a.name), start: aU0, end: { ...aU }, mods: aMods, morale: [Math.round(aM0), Math.round(aM)], general: aGen ? aGen.name : null },
    def: { fid: dFid, name: dF ? dF.name : `${r.polity || r.name} 주민`, armies: def.map(a => a.name), start: dU0, end: { ...dU }, garrison: [g0, gar], mods: dMods, morale: [Math.round(dM0), Math.round(dM)], general: dGen ? dGen.name : null },
    rounds, routed, scattered, attWin, powA: Math.round(rounds[0] ? rounds[0].A : 0), powD: Math.round(rounds[0] ? rounds[0].D : 0), finalA: Math.round(finalA), finalD: Math.round(finalD),
    lossA: uTot(aU0) - uTot(aU) - (attWin ? 0 : scattered), lossD: uTot(dU0) + g0 - uTot(dU) - gar - (attWin ? scattered : 0),
  };
  return rep;
}
// 지역에 진입한 군대의 조우 처리. 전투가 일어나면 true.
function encounter(a, prev) {
  const r = G.regions[a.loc], c = ctlOf(r);
  const enemies = armiesAt(r.id).filter(b => b.fid !== a.fid && atWar(a.fid, b.fid));
  const hostileSettle = !r.wild && c !== a.fid && (c ? atWar(a.fid, c) : true);
  if (!enemies.length && !hostileSettle) return false;
  const atk = armiesAt(r.id, a.fid);
  if (hostileSettle && !enemies.length && r.garrison < 5) { occupy(r, a.fid); a.path = []; a.dest = null; return true; }
  const rep = battle(r.id, atk, enemies, { garrison: hostileSettle, from: prev });
  const aF = G.factions[a.fid];
  if (rep.attWin) {
    enemies.forEach(e => retreat(e, a.fid));
    if (hostileSettle) { rep.occupied = true; occupy(r, a.fid); a.path = []; a.dest = null; if (r.vil.length && Math.random() < 0.35) { const v = loseVillage(r, '전란으로 불타 버려졌다'); if (v) rep.burned = v.name; } }
    aF.prestige += 2;
  } else {
    atk.forEach(x => { if (G.armies[x.id]) { x.loc = prev; x.path = []; x.dest = null; } });
    if (c && G.factions[c]) G.factions[c].prestige += 2;
  }
  // 전쟁 피로 · 소멸 군대 정리
  aF.warWeary += rep.lossA / 120;
  if (rep.def.fid && G.factions[rep.def.fid]) G.factions[rep.def.fid].warWeary += rep.lossD / 120;
  for (const x of [...atk, ...enemies]) if (G.armies[x.id] && armySize(x) < 10) delete G.armies[x.id];
  // 독립 취락 공격 → 주변 취락 반감
  if (!c && !r.wild) GEO.adj[r.id].forEach(n => { const z = G.regions[n]; if (!z.wild && !ctlOf(z)) z.op[a.fid] = (z.op[a.fid] || 0) - 8; });
  recordBattle(rep);
  return true;
}
function retreat(army, victorFid) {
  const opts = GEO.adj[army.loc].map(x => G.regions[x]).filter(x => {
    const c = ctlOf(x);
    if (armiesAt(x.id).some(b => b.fid === victorFid)) return false;
    return c === army.fid || (x.wild) || (c && rel(army.fid, c).alliance);
  }).sort((x, y) => (ctlOf(y) === army.fid) - (ctlOf(x) === army.fid));
  if (!opts.length) { delete G.armies[army.id]; return; }
  army.loc = opts[0].id; army.path = []; army.dest = null;
}
function recordBattle(rep) {
  G.battles.unshift(rep); if (G.battles.length > 40) G.battles.length = 40;
  const mine = rep.att.fid === G.player || rep.def.fid === G.player;
  const t = `⚔ ${rep.region} 전투: ${rep.att.name} ${fmt(uTot(rep.att.start))}명 vs ${rep.def.name} ${fmt(uTot(rep.def.start) + rep.def.garrison[0])}명 → ${rep.attWin ? '공격측 승리' : '방어측 승리'}${rep.occupied ? ' · 점령' : ''} (손실 ${fmt(rep.lossA)} / ${fmt(rep.lossD)})`;
  if (mine) { log(t, (rep.attWin === (rep.att.fid === G.player)) ? 'good' : 'bad', null, 'battle', rep.id); G.reportQueue.push(rep.id); }
  else if (rep.occupied) log(t, 'info', null, 'battle', rep.id);
}
function occupy(r, fid, quiet) {
  const prev = ctlOf(r), pf = prev && G.factions[prev];
  const wasCap = pf && pf.capital === r.id;
  const wasIndep = !prev;
  r.owner = fid; r.subOf = null; r.integ = 15; r.occ = 4; r.queue = []; r.pop = Math.round(r.pop * 0.92);
  if (bl(r, 'walls') > 0) r.b.walls--;
  r.garrison = Math.round(r.pop * 0.01); r.ties = {}; r.infl[fid] = Math.max(r.infl[fid] || 0, 50); r.colonize = null;
  const f = G.factions[fid];
  if (pf) { const rw = rel(fid, prev); rw.gain = rw.gain || {}; rw.gain[fid] = (rw.gain[fid] || 0) + 1; }
  if (!quiet) {
    if (fid === G.player) log(`🏴 ${r.name}을(를) 점령했다. (${wasIndep ? '독립 취락' : pf.name + '의 땅'})`, 'good');
    else if (prev === G.player) log(`🔥 ${f.name}이(가) 우리의 ${r.name}을(를) 점령했다!`, 'bad');
  }
  if (wasCap) relocateCapital(pf, r.name);
}
// 중심 취락을 잃었을 때만 새 중심지를 정한다 (군대 이동과 무관)
function relocateCapital(f, lostName) {
  const rs = owned(f.id).sort((a, b) => b.pop - a.pop);
  if (rs.length) { f.capital = rs[0].id; if (f.isPlayer) log(`중심 취락 ${lostName}을(를) 잃었다. ${rs[0].name}을(를) 새 중심지로 삼는다.`, 'bad'); return; }
  const ss = subjects(f.id).sort((a, b) => b.pop - a.pop);
  if (ss.length) { claim(f.id, ss[0].id, 60); f.capital = ss[0].id; if (f.isPlayer) log(`중심 취락을 잃고 복속 취락 ${ss[0].name}으로 근거지를 옮겼다.`, 'bad'); return; }
  f.capital = null;
  if (armiesOf(f.id).length) { f.exile = 5; log(`${f.name}이(가) 모든 취락을 잃고 군대와 함께 유랑한다. (5년 안에 취락을 되찾아야 한다)`, f.isPlayer ? 'bad' : 'info'); }
}
function checkFactions() {
  for (const f of Object.values(G.factions)) {
    if (!f.alive) continue;
    if (f.capital && G.regions[f.capital].owner !== f.id) relocateCapital(f, G.regions[f.capital].name);
    if (owned(f.id).length) { if (f.exile) { f.exile = 0; if (!f.capital) f.capital = owned(f.id)[0].id; log(`${f.name}이(가) 근거지를 되찾았다.`, f.isPlayer ? 'good' : 'info'); } continue; }
    if (!f.capital && !armiesOf(f.id).length) eliminate(f, '모든 취락과 군대를 잃었다');
  }
}
function eliminate(f, why) {
  f.alive = false;
  for (const k in G.rel) if (k.split('|').includes(f.id)) delete G.rel[k];
  for (const a of armiesOf(f.id)) delete G.armies[a.id];
  for (const r of regionList()) { if (r.subOf === f.id) r.subOf = null; delete r.ties[f.id]; delete r.infl[f.id]; if (r.colonize && r.colonize.fid === f.id) r.colonize = null; }
  log(`${f.name}이(가) 소멸했다. (${why})`, f.isPlayer ? 'bad' : 'info');
}

// ---------- 세력 집계 ----------
function calcFaction(f) {
  const regs = owned(f.id), subs = subjects(f.id);
  const t = { food: 0, wood: 0, stone: 0, iron: 0, wealth: 0, labor: 0, rp: 0, inf: 0, cons: 0, upkeep: 0, trade: 0, tribIn: 0, armyWealth: 0, armyFood: 0, admin: 0 };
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
  const n = regs.length, cap = adminCap(f);
  t.admin = 0.4 * Math.max(0, n - 1) + 2 * Math.max(0, n - cap);
  t.inf = (t.inf + 3 + f.stage * 0.4 + vassalsOf(f.id).length * 1.5) * STAGES[f.stage].inflMul * (1 + fx(f, 'infl'));
  t.rp += 0.5;
  t.netWealth = t.wealth + t.trade + t.tribIn - t.upkeep - t.armyWealth - t.admin;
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
function log(text, type = 'info', fid = null, cat = 'main', ref = null) {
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
  p.authority = Math.round(2 + f.stage * 2 + fx(f, 'stab') + (f.isState ? 4 : 0) + Math.min(10, f.prestige * 0.5) + altar);
  p.elite = Math.round((f.elite - 50) / 4);
  p.war = -Math.round(f.warWeary / 4);
  const pop = regs.reduce((s, r) => s + r.pop, 0) || 1;
  f.integAvg = regs.reduce((s, r) => s + r.integ * r.pop, 0) / pop;
  p.integ = Math.round((f.integAvg - 65) / 4);
  const over = Math.max(0, regs.length - adminCap(f));
  p.conflict = -Math.round(over * 6 + subjects(f.id).filter(r => (r.op[f.id] || 0) < 0).length * 2 + (f.stock.wealth < 0 ? 8 : 0));
  p.mods = f.mods.reduce((s, m) => s + m.v, 0);
  return p;
}
const STAB_LABELS = { food: '식량 상황', authority: '지도자의 권위', elite: '지역 유력자의 충성도', war: '전쟁 피로', integ: '지배 지역의 통합 수준', conflict: '정치적 갈등', mods: '정책·사건 효과' };
function phaseStability(f) {
  const p = stabilityParts(f);
  const target = clamp(50 + Object.values(p).reduce((a, b) => a + b, 0), 0, 100);
  const before = f.stab;
  f.stab = clamp(f.stab + (target - f.stab) * 0.35 + rand(-1, 1), 0, 100);
  f.stabDelta = f.stab - before; f.parts = p; f.stabTarget = target;
  f.mods.forEach(m => m.y--); f.mods = f.mods.filter(m => m.y > 0);
  f.elite += (55 - f.elite) * 0.1;
  const wars = warsOf(f.id).length;
  f.warWeary = clamp(wars ? f.warWeary + 3 * wars : f.warWeary - 6, 0, 100);
  f.prestige *= 0.92;
  // 낮은 안정도의 결과
  if (f.stab < 40) for (const r of subjects(f.id)) if ((r.op[f.id] || 0) < 20 && Math.random() < 0.15) {
    r.subOf = null; r.op[f.id] = (r.op[f.id] || 0) - 15; r.infl[f.id] = (r.infl[f.id] || 0) * 0.6;
    log(`${r.name}이(가) ${f.name}의 혼란을 틈타 복속 관계를 끊고 독립했다.`, f.isPlayer ? 'bad' : 'info');
  }
  if (f.stab < 30 && !f.isPlayer) for (const r of owned(f.id)) if (r.id !== f.capital && (r.integ < 50 || f.stab < 15) && Math.random() < (r.integ < 50 ? 0.1 : 0.05)) {
    r.owner = null; r.integ = 0; r.garrison = Math.round(r.pop * 0.06); r.op[f.id] = -40;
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
function buildCostMult(r, key) { return 1 + 0.35 * (bl(r, key) + r.queue.filter(q => q.k === key).length); }
function build(fid, rid, key) {
  const f = G.factions[fid], r = G.regions[rid], B = BUILDINGS[key];
  if (r.owner !== fid) return { ok: false, msg: '직접 지배하는 취락에만 건설할 수 있습니다.' };
  if (!buildingAvailable(f, key)) return { ok: false, msg: '아직 해금되지 않은 시설입니다.' };
  if (bl(r, key) + r.queue.filter(q => q.k === key).length >= maxLevel(f, key)) return { ok: false, msg: '최대 단계입니다.' };
  if (r.queue.length >= 2) return { ok: false, msg: '이 지역은 이미 2개 공사가 진행 중입니다.' };
  const m = buildCostMult(r, key);
  if (!canAfford(f, B.cost, m)) return { ok: false, msg: '자원 또는 노동력이 부족합니다.' };
  pay(f, B.cost, m);
  r.queue.push({ k: key, left: B.time });
  return { ok: true, msg: `${r.name}: ${B.name} 공사 시작 (${B.time}년)` };
}
function costText(cost, m = 1) { return Object.entries(cost).map(([k, v]) => `${RES_NAMES[k]} ${fmt(v * m)}`).join(' · ') || '없음'; }
function applyBuilding(r, key) {
  r.b[key] = bl(r, key) + 1;
  const eff = BUILDINGS[key].eff[r.terrain] || 1;
  if (key === 'farm') r.agri += 0.2 * eff;
  if (key === 'settlement') r.culture += 0.3;
  if (key === 'altar') r.culture += 0.3;
}

// ---------- 취락 통합 (영향권 → 관계 → 복속 → 직접 지배) ----------
const INTEG_ACTS = {
  envoy: { name: '사절·선물', inf: 2, cost: { wealth: 8 }, stage: 0, desc: '호감 +12, 영향력 +8' },
  trade: { name: '교역 관계', inf: 3, stage: 0, desc: '매년 재화 수입, 영향력 +3/년, 호감 상승' },
  marriage: { name: '혼인 동맹', inf: 6, cost: { wealth: 15 }, stage: 0, desc: '호감 +20, 영향력 +12, 매년 영향력 +4' },
  protect: { name: '보호 관계', inf: 5, stage: 1, desc: '다른 세력이 공격하려면 우리와 전쟁해야 한다. 영향력 +3/년' },
  tribute: { name: '조공 관계', inf: 6, stage: 1, desc: '매년 재화 15%·식량 8%를 바친다' },
  subjugate: { name: '복속', inf: 12, stage: 1, desc: '자치를 유지한 채 복속 취락이 된다 (공납 25%, 세력 규모에 포함)' },
  coerce: { name: '무력 시위', inf: 6, stage: 1, desc: '인접·주둔 군대가 수비력의 2.5배 이상이면 즉시 복속 (호감 -20)' },
  annex: { name: '직접 지배 편입', inf: 15, stage: 2, desc: '복속 3년 이상인 취락을 직접 지배로 바꾼다 (행정 부담 증가)' },
  colonize: { name: '개척', cost: { food: 30, wood: 25, wealth: 10, labor: 20 }, stage: 0, desc: '인접한 미개척지에 2년 후 새 취락 건설 (인구 500)' },
};
function nearArmyPower(fid, rid) { return armiesOf(fid).filter(a => a.loc === rid || GEO.adj[rid].includes(a.loc)).reduce((s, a) => s + armyStrength(a), 0); }
function settlementDefense(r) { return r.garrison * 0.9 * TERRAIN[r.terrain].def * (1 + 0.2 * bl(r, 'walls')); }
function integBlock(fid, rid, act) {
  const f = G.factions[fid], r = G.regions[rid], A = INTEG_ACTS[act];
  const ti = r.ties[fid] || {}, infl = r.infl[fid] || 0, op = r.op[fid] || 0;
  if (f.stage < A.stage) return `${STAGES[A.stage].name} 단계 필요`;
  if (A.inf && f.influence < A.inf) return `영향력 ${A.inf} 필요`;
  if (A.cost && !canAfford(f, A.cost)) return `필요: ${costText(A.cost)}`;
  const near = controlled(fid).some(x => x.id === rid || GEO.adj[rid].includes(x.id));
  if (act === 'colonize') {
    if (!r.wild) return '미개척지만 개척할 수 있음';
    if (r.colonize) return '이미 개척 중';
    if (!owned(fid).some(x => GEO.adj[rid].includes(x.id))) return '직접 지배 지역과 인접해야 함';
    if (armiesAt(rid).some(a => atWar(fid, a.fid))) return '적군이 있음';
    return null;
  }
  if (r.wild) return '미개척지';
  if (r.owner) return r.owner === fid ? '이미 직접 지배' : '다른 세력의 직할지';
  if (act === 'annex') {
    if (r.subOf !== fid) return '먼저 복속시켜야 함';
    if (G.year - r.subSince < 3) return `복속 후 3년 필요 (${3 - (G.year - r.subSince)}년 남음)`;
    if (infl < 70) return `영향력(지역) 70 필요 (현재 ${fmt(infl)})`;
    if (op < 20) return `호감 20 필요 (현재 ${fmt(op)})`;
    return null;
  }
  if (r.subOf && r.subOf !== fid) return `${G.factions[r.subOf].name}의 복속 취락`;
  const dist2 = near || controlled(fid).some(x => GEO.adj[x.id].some(n => GEO.adj[rid].includes(n)));
  const prot = protectorOf(r);
  switch (act) {
    case 'envoy': if (!dist2) return '너무 멀다 (2칸 이내)'; break;
    case 'trade': if (!dist2) return '너무 멀다 (2칸 이내)'; if (ti.trade) return '이미 교역 중'; if (op < 5) return `호감 5 필요 (현재 ${fmt(op)})`; break;
    case 'marriage': if (!near) return '인접해야 함'; if (ti.marriage) return '이미 혼인 관계'; if (op < 25) return `호감 25 필요 (현재 ${fmt(op)})`; break;
    case 'protect': if (!near) return '인접해야 함'; if (ti.protect) return '이미 보호 중'; if (prot) return `${G.factions[prot].name}이(가) 보호 중`; if (infl < 25) return `영향력(지역) 25 필요 (현재 ${fmt(infl)})`; if (op < 15) return `호감 15 필요 (현재 ${fmt(op)})`; break;
    case 'tribute': if (!near) return '인접해야 함'; if (ti.tribute || r.subOf) return '이미 종속 관계'; if (infl < 35) return `영향력(지역) 35 필요 (현재 ${fmt(infl)})`; if (op < 10) return `호감 10 필요 (현재 ${fmt(op)})`; break;
    case 'subjugate': if (!near) return '인접해야 함'; if (r.subOf) return '이미 복속'; if (prot && prot !== fid) return `${G.factions[prot].name}의 보호를 받는 중`; if (infl < 55) return `영향력(지역) 55 필요 (현재 ${fmt(infl)})`; if (op < (ti.marriage ? 10 : 20)) return `호감 ${ti.marriage ? 10 : 20} 필요 (현재 ${fmt(op)})`; break;
    case 'coerce': { if (r.subOf) return '이미 복속'; if (prot && prot !== fid) return `${G.factions[prot].name}의 보호를 받는 중`; const need = settlementDefense(r) * 2.5, have = nearArmyPower(fid, rid); if (have < need) return `주변 군세 ${fmt(have)} / 필요 ${fmt(need)}`; if (op < -40) return '적대감이 너무 큼'; break; }
  }
  return null;
}
function integrate(fid, rid, act) {
  const block = integBlock(fid, rid, act);
  if (block) return { ok: false, msg: block };
  const f = G.factions[fid], r = G.regions[rid], A = INTEG_ACTS[act];
  if (A.inf) f.influence -= A.inf;
  if (A.cost) pay(f, A.cost);
  const ti = r.ties[fid] = r.ties[fid] || {};
  const addI = v => r.infl[fid] = clamp((r.infl[fid] || 0) + v, 0, 100), addO = v => r.op[fid] = clamp((r.op[fid] || 0) + v, -100, 100);
  let msg = '';
  switch (act) {
    case 'envoy': addO(12 * (1 - Math.max(0, r.op[fid] || 0) / 150)); addI(8); msg = `${r.name}에 사절과 선물을 보냈다.`; break;
    case 'trade': ti.trade = true; addO(5); addI(5); msg = `${r.name}과(와) 교역을 시작했다.`; break;
    case 'marriage': ti.marriage = true; addO(20); addI(12); msg = `${r.name}의 유력 가문과 혼인 동맹을 맺었다.`; break;
    case 'protect': ti.protect = true; addO(8); addI(6); msg = `${r.name}을(를) 보호하기로 했다.`; break;
    case 'tribute': ti.tribute = true; addO(-5); msg = `${r.name}이(가) 조공을 바치기로 했다.`; break;
    case 'subjugate': makeSubject(r, fid); addO(-3); msg = `${r.name}이(가) ${f.name}에 복속했다.`; break;
    case 'coerce': makeSubject(r, fid); addO(-20); msg = `무력 시위에 굴복한 ${r.name}이(가) 복속했다.`; break;
    case 'annex': claim(fid, rid, 50); r.op[fid] = (r.op[fid] || 0); msg = `${r.name}을(를) 직접 지배 지역으로 편입했다.`; break;
    case 'colonize': r.colonize = { fid, left: 2 }; msg = `${r.name} 개척을 시작했다. (2년)`; break;
  }
  if (fid === G.player) log(msg, 'good');
  else if (['subjugate', 'coerce', 'annex'].includes(act) && (r.infl[G.player] || 0) > 10) log(`${f.name}: ${msg}`, 'warn');
  return { ok: true, msg };
}
function makeSubject(r, fid) {
  r.subOf = fid; r.subSince = G.year;
  for (const k in r.ties) if (k !== fid) delete r.ties[k];
  const ti = r.ties[fid] = r.ties[fid] || {}; ti.tribute = false; ti.protect = false;
}

// ---------- 세력 간 외교 ----------
const DIPLO = {
  envoy: { name: '외교 사절 파견', inf: 3, cost: { wealth: 8 }, stage: 0 },
  trade: { name: '교역 협정', inf: 5, stage: 0 },
  alliance: { name: '동맹', inf: 15, stage: 1 },
  marriage: { name: '혼인 동맹', inf: 20, cost: { wealth: 15 }, stage: 1 },
  demandTribute: { name: '조공 요구', inf: 10, stage: 2 },
  offerTribute: { name: '조공 바치기', inf: 0, stage: 0 },
  vassalize: { name: '속국화', inf: 25, stage: 4 },
  annex: { name: '속국 병합', inf: 0, stage: 5 },
  war: { name: '전쟁 선포', inf: 10, stage: 0 },
  peace: { name: '휴전·종전 제안', inf: 5, stage: 0 },
  surrender: { name: '항복 요구 (속국화)', inf: 10, stage: 2 },
};
function powerRatio(a, b) { return (G.factions[a].power + 1) / (G.factions[b].power + 1); }
function annexCost(tid) { return 20 * controlled(tid).length; }
function diploBlock(a, b, act) {
  const fa = G.factions[a], r = rel(a, b), D = DIPLO[act];
  if (fa.stage < D.stage) return `${STAGES[D.stage].name} 단계 필요`;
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
function aiAccepts(a, b, act) {
  const r = rel(a, b), fb = G.factions[b], ratio = powerRatio(a, b), p = fb.personality;
  switch (act) {
    case 'trade': return r.op >= 10 + (p === 'military' ? 10 : 0);
    case 'alliance': return r.op >= 40 + (p === 'diplo' ? -10 : 0) && Math.random() < 0.7;
    case 'marriage': return r.op >= 25 && Math.random() < (p === 'diplo' ? 0.8 : 0.55);
    case 'demandTribute': return ratio >= 2.2 - (r.marriage ? 0.5 : 0) - (r.op > 40 ? 0.4 : 0) || (ratio >= 1.5 && r.op >= 60);
    case 'offerTribute': return true;
    case 'vassalize': return ratio >= 2.5 - (r.marriage ? 0.6 : 0) && r.op >= 30;
    case 'annex': return r.op >= 50;
    case 'peace': { const ws = warScore(b, a); return ws < 0 || G.year - r.warStart >= 6 || ratio > 1.4 || fb.warWeary > 50 || fb.stab < 30 || Math.random() < 0.15; }
    case 'surrender': return ratio >= 2.5 && warScore(b, a) < 0;
  }
  return true;
}
function warScore(fid, vs) { const r = rel(fid, vs); return (r.gain && r.gain[fid] || 0) - (r.gain && r.gain[vs] || 0); }
function doDiplo(a, b, act, forceAccept = false) {
  const block = diploBlock(a, b, act);
  if (block) return { ok: false, msg: block };
  const fa = G.factions[a], fb = G.factions[b], r = rel(a, b), D = DIPLO[act];
  fa.influence -= act === 'annex' ? annexCost(b) : D.inf; if (D.cost) pay(fa, D.cost);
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
    case 'marriage': r.marriage = true; r.op += 20; fa.elite += 3; fb.elite += 3; msg = `${fa.name}과(와) ${fb.name}의 지배층이 혼인 동맹을 맺었다.`; break;
    case 'demandTribute': r.tribute = b; r.op -= 5; r.since = G.year; msg = `${fb.name}이(가) ${fa.name}에 조공을 바치기로 했다.`; break;
    case 'offerTribute': r.tribute = a; r.op += 25; r.since = G.year; msg = `${fa.name}이(가) ${fb.name}에 조공을 바치기로 했다.`; break;
    case 'vassalize': r.vassal = b; r.tribute = b; r.since = G.year; msg = `${fb.name}이(가) ${fa.name}의 속국이 되었다.`; break;
    case 'annex': {
      const rs = controlled(b); rs.forEach(x => { if (x.owner === b) { x.owner = a; x.integ = 40; } else x.subOf = a; });
      armiesOf(b).forEach(x => { x.fid = a; x.name = fa.name + ' ' + x.name.split(' ').pop(); });
      fb.alive = false; for (const k in G.rel) if (k.split('|').includes(b)) delete G.rel[k];
      msg = `${fa.name}이(가) ${fb.name}의 취락 ${rs.length}곳을 평화적으로 병합했다!`; break;
    }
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
  if (r.alliance || r.marriage) { addMod(fa, '맹약 파기', -10, 3); fa.elite -= 10; }
  Object.assign(r, { war: true, trade: false, alliance: false, marriage: false, tribute: null, vassal: null, op: Math.min(r.op, -60), warStart: G.year, gain: {} });
  if (!isPlayerRel(a, b)) log(`${fa.name}이(가) ${G.factions[b].name}에 전쟁을 선포했다.`, 'warn');
  else if (b === G.player) log(`⚠ ${fa.name}이(가) 우리에게 전쟁을 선포했다!`, 'bad');
}
function makePeace(a, b) {
  const r = rel(a, b);
  r.war = false; r.truce = G.year + 5; r.op = Math.max(r.op, -40);
  // 상대 영역에 있는 군대는 귀환 경로를 잃으므로 이동 명령 해제
  for (const x of Object.values(G.armies)) if (x.fid === a || x.fid === b) { if (x.dest && !findPath(x.fid, x.loc, x.dest)) { x.dest = null; x.path = []; } }
}

// ---------- 정치 단계 · 기술 · 국가 ----------
function buildingsCount(f) { return owned(f.id).reduce((s, r) => s + Object.values(r.b).reduce((a, b) => a + b, 0), 0); }
function settlementsN(f) { return f.regionsN + f.subsN + 0.5 * vassalsOf(f.id).reduce((s, v) => s + controlled(v).length, 0); }
function totalPop(f) { return f.pop + f.subPop; }
function stageChecks(f) {
  const next = STAGES[f.stage + 1];
  if (!next || next.viaState) return null;
  const q = next.req, out = [];
  if (q.pop) out.push({ t: `인구 ${fmt(q.pop)} 이상 (복속 포함)`, ok: totalPop(f) >= q.pop, v: fmt(totalPop(f)) });
  if (q.settlements) out.push({ t: `통합 취락 ${q.settlements}곳 이상 (직접+복속)`, ok: settlementsN(f) >= q.settlements, v: settlementsN(f) });
  if (q.direct) out.push({ t: `직접 지배 ${q.direct}곳 이상`, ok: f.regionsN >= q.direct, v: f.regionsN });
  if (q.buildings) out.push({ t: `시설 ${q.buildings}개 이상`, ok: buildingsCount(f) >= q.buildings, v: buildingsCount(f) });
  if (q.techs) out.push({ t: `기술 ${q.techs}개 이상`, ok: f.techs.length >= q.techs, v: f.techs.length });
  if (q.tech) out.push({ t: `기술: ${TECH_BY[q.tech].name}`, ok: hasTech(f, q.tech), v: hasTech(f, q.tech) ? '보유' : '없음' });
  if (q.influence) out.push({ t: `영향력 ${q.influence} 이상`, ok: f.influence >= q.influence, v: fmt(f.influence) });
  if (q.stateYears) out.push({ t: `국가 선포 후 ${q.stateYears}년`, ok: f.isState && G.year - f.stateYear >= q.stateYears, v: f.isState ? `${G.year - f.stateYear}년` : '-' });
  return out;
}
function advanceStage(fid) {
  const f = G.factions[fid], ch = stageChecks(f);
  if (!ch || ch.some(c => !c.ok)) return { ok: false, msg: '조건을 충족하지 못했습니다.' };
  const cost = STAGES[f.stage + 1].cost;
  if (f.influence < cost) return { ok: false, msg: `영향력 ${cost} 필요` };
  f.influence -= cost; f.stage++;
  log(`${f.name}이(가) '${STAGES[f.stage].name}' 단계로 발전했다.`, f.isPlayer ? 'great' : 'info', fid);
  return { ok: true, msg: `${STAGES[f.stage].name} 단계로 발전! 직접 지배 한도 ${adminCap(f)}, 새 기술·시설·외교가 열렸습니다.` };
}
function stateChecks(f) {
  const q = STATE_REQ;
  return [
    { t: `정치 단계: ${STAGES[q.stage].name}`, ok: f.stage >= q.stage, v: STAGES[f.stage].name },
    { t: `통합 취락 ${q.settlements}곳 이상`, ok: settlementsN(f) >= q.settlements, v: settlementsN(f) },
    { t: `인구 ${fmt(q.pop)} 이상 (복속 포함)`, ok: totalPop(f) >= q.pop, v: fmt(totalPop(f)) },
    { t: `영향력 ${q.influence} 이상`, ok: f.influence >= q.influence, v: fmt(f.influence) },
    { t: `통치 체계 (${TECH_BY[q.tech].name})`, ok: hasTech(f, q.tech), v: hasTech(f, q.tech) ? '보유' : '없음' },
    { t: `안정도 ${q.stab} 이상`, ok: f.stab >= q.stab, v: fmt(f.stab) },
  ];
}
function historicStatus(f, H) {
  const dir = new Set(owned(f.id).map(r => r.id)), all = new Set(controlled(f.id).map(r => r.id));
  const coreOk = H.core ? H.core.every(c => dir.has(c)) : H.coreAny.some(c => dir.has(c));
  const n = H.area.filter(a => all.has(a)).length;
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
  f.influence -= 50; f.isState = true; f.stateYear = G.year; f.stage = 5; f.oldName = f.name; f.name = name; f.flag = flag;
  f.color = f.isPlayer ? (flag.bg === '#f2efe6' ? '#d9a531' : flag.bg) : (flag.bg === '#f2efe6' ? f.color : flag.bg);
  if (H) G.takenNames.push(name);
  addMod(f, '건국', 10, 5);
  armiesOf(fid).forEach(a => a.name = name + ' ' + a.name.split(' ').pop());
  log(`👑 ${f.oldName}이(가) 국가 '${name}'을(를) 선포했다! (${yearStr(G.year)})`, f.isPlayer ? 'great' : 'warn', fid);
  return { ok: true, msg: `${name} 건국!` };
}
function techState(f, t) {
  if (hasTech(f, t.id)) return 'done';
  if (t.future) return 'future';
  if (t.stage > f.stage) return 'stage';
  if (t.req.some(x => !hasTech(f, x))) return 'req';
  return 'open';
}
function techAvailable(f, t) { return techState(f, t) === 'open'; }
function setResearch(fid, id) {
  const f = G.factions[fid], t = TECH_BY[id];
  if (!t || !techAvailable(f, t)) return { ok: false, msg: '연구할 수 없는 기술입니다.' };
  f.research.cur = id; return { ok: true, msg: `연구 시작: ${t.name}` };
}

// ---------- 턴 진행 ----------
function endTurn() {
  if (G.over) return;
  G.reportQueue = [];
  calcAll();
  const fs = Object.values(G.factions).filter(f => f.alive);
  fs.forEach(phaseProduction);               // 1. 식량 및 자원 생산
  phasePopulation(fs);                       // 2. 인구 변화
  fs.forEach(phaseGrowth);                   // 3. 경제 성장 (문화·통합·연구·수비대)
  fs.forEach(phaseConstruction);             // 4. 건설 진행
  phasePolitics(fs);                         // 5. 정치: 영향력·세력권·안정도
  fs.filter(f => !f.isPlayer && f.alive).forEach(f => AI.turn(f)); // 6. AI 행동
  phaseDiplomacy();                          // 7. 외교 처리
  phaseMilitary();                           // 8. 군사: 보급·이동·전투·점령
  EVENTS.roll();                             // 9. 이벤트
  G.year = G.year === -1 ? 1 : G.year + 1;   // 10. 다음 연도
  G.turn++;
  for (const r of regionList()) if (r.occ > 0) r.occ--;
  calcAll();
  for (const f of Object.values(G.factions)) if (f.alive) f.labor = f.last.labor;
  checkGameOver();
  saveGame();
}
function phaseProduction(f) {
  const t = calcFaction(f);
  f.stock.food += t.netFood;
  f.stock.wood += t.wood; f.stock.stone += t.stone; f.stock.iron += t.iron + fx(f, 'ironFlat') + (hasTech(f, 'iron') ? 1 : 0);
  f.stock.wealth += t.netWealth;
  if (f.research.cur) f.research.prog += t.rp;
  f.rpWasted = f.research.cur ? 0 : t.rp;
  for (const k in G.rel) {
    const r = G.rel[k]; if (!r.tribute || r.tribute !== f.id) continue;
    const recv = G.factions[k.split('|').find(x => x !== f.id)]; if (!recv || !recv.alive) continue;
    const w = Math.max(0, t.wealth * 0.15), fd = Math.max(0, t.food * 0.08);
    f.stock.wealth -= w; f.stock.food -= fd; recv.stock.wealth += w; recv.stock.food += fd;
  }
  if (f.stock.food > t.storage) f.stock.food = t.storage;
  for (const k of ['wood', 'stone', 'iron', 'wealth']) f.stock[k] = Math.min(f.stock[k], 999);
}
function phasePopulation(fs) {
  for (const f of fs) {
    const t = f.last, famine = f.stock.food < 0;
    f.famine = famine;
    if (famine) f.stock.food = 0;
    const ratio = clamp(t.netFood / Math.max(1, t.cons), -1, 1);
    for (const r of owned(f.id)) {
      const cap = popCap(r);
      let g = famine ? -0.04 / (1 + 0.5 * bl(r, 'granary')) : (0.006 + 0.03 * Math.max(0, ratio)) * TERRAIN[r.terrain].growth * CLIMATES[natureOf(r).climate].growth * (1 + fx(f, 'growth'));
      if (r.pop > cap) g = Math.min(g, -0.01); else if (g > 0) g *= 1 - r.pop / cap * 0.6;
      r.pop = Math.max(200, r.pop * (1 + g));
    }
  }
  // 독립·복속 취락은 완만하게 성장
  for (const r of regionList()) {
    if (r.wild || r.owner) continue;
    const cap = popCap(r) * 0.75;
    r.pop = Math.max(300, r.pop * (1 + (r.pop < cap ? 0.012 * TERRAIN[r.terrain].growth * (1 - r.pop / cap * 0.5) : -0.005)));
    r.culture = Math.min(6, r.culture + 0.008);
  }
  villageDrift();
  settleDrift();
}
// 인구가 수용력에 가까운 취락에서 일부가 이주해, 인접한 정착 가능지에 새 독립 취락을 만든다.
// 새 취락은 영토가 아니라 모(母)취락 세력의 영향권으로 시작한다.
function settleDrift() {
  for (const r of shuffle(regionList())) {
    if (r.wild || r.pop < 1500) continue;
    const full = r.pop / (popCap(r) * (r.owner ? 1 : 0.75));
    if (full < 0.88 || Math.random() > 0.035) continue;
    const opts = GEO.adj[r.id].map(n => G.regions[n]).filter(x => x.wild && !x.colonize && x.terrain !== 'mountain' && !armiesAt(x.id).length);
    if (!opts.length) continue;
    const t = opts.sort((a, b) => popCap(b) - popCap(a))[0], mig = Math.min(500, r.pop * 0.12);
    r.pop -= mig; t.wild = false; t.pop = mig; t.vil = []; t.culture = Math.max(0.3, r.culture * 0.5); t.garrison = mig * 0.04;
    t.polity = t.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + ' 마을';
    const fid = ctlOf(r);
    if (fid) { t.infl[fid] = 45; t.op[fid] = 30; }
    if (fid === G.player || (r.infl[G.player] || 0) > 20) log(`🌾 ${r.name}에서 이주한 사람들이 ${t.name}에 새 마을을 일궜다.${fid === G.player ? ' (우리 영향권의 독립 취락)' : ''}`, 'info');
    return;
  }
}
function phaseGrowth(f) {
  for (const r of owned(f.id)) {
    r.culture = Math.min(10, r.culture + 0.02 + 0.015 * bl(r, 'market') + 0.02 * bl(r, 'settlement') + 0.02 * bl(r, 'altar'));
    r.commerce = Math.min(3, r.commerce + 0.004);
    r.integ = r.id === f.capital ? 100 : clamp(r.integ + (3 + 2 * bl(r, 'road') + (r.occ > 0 ? -1 : 0)) * (1 + fx(f, 'integ')) * (f.stab < 35 ? 0.4 : 1), 0, 100);
  }
  // 연구 완료
  if (f.research.cur) {
    const T = TECH_BY[f.research.cur];
    if (f.research.prog >= T.cost) {
      f.research.prog -= T.cost; f.techs.push(T.id); f.research.cur = null;
      if (f.isPlayer) log(`🔬 '${T.name}' 기술을 습득했다. (${T.desc})`, 'good');
    }
  }
  if (f.stock.wealth < 0) for (const a of armiesOf(f.id)) { for (const u in UNITS) a.units[u] = Math.floor(a.units[u] * 0.92); a.morale -= 15; }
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
  // 세력권: 지역별 영향력 확산 · 감쇠
  const dists = {}, cul = {}, nearArmy = {};
  for (const f of fs) {
    dists[f.id] = distFrom(f.id, 2);
    const cs = controlled(f.id); cul[f.id] = cs.reduce((s, r) => s + r.culture, 0) / Math.max(1, cs.length);
    nearArmy[f.id] = new Set(); armiesOf(f.id).filter(a => armySize(a) >= 200).forEach(a => { nearArmy[f.id].add(a.loc); GEO.adj[a.loc].forEach(n => nearArmy[f.id].add(n)); });
  }
  for (const r of regionList()) {
    if (r.wild) { if (r.colonize) { const c = r.colonize, f = G.factions[c.fid]; if (!f || !f.alive) r.colonize = null; else if (--c.left <= 0) { r.wild = false; r.pop = 500; r.vil = []; r.culture = 0.5; r.polity = r.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + ' 신촌'; r.garrison = 20; claim(c.fid, r.id, 75); if (c.fid === G.player) log(`🏘 ${r.name} 개척 완료: 새 취락이 들어섰다.`, 'good'); } } continue; }
    if (r.owner) continue;
    for (const f of fs) {
      const d = dists[f.id][r.id]; const ti = r.ties[f.id] || {};
      let g = (d === 1 ? 3 + f.stage * 0.4 : d === 2 ? 1 : 0) + (ti.trade ? 3 : 0) + (ti.marriage ? 4 : 0) + (ti.tribute ? 2 : 0) + (ti.protect ? 3 : 0) + (r.subOf === f.id ? 4 : 0);
      if (d !== undefined) g += Math.max(0, cul[f.id] - r.culture) * 1.5;
      if (nearArmy[f.id].has(r.id)) g += 2;
      // 같은 수계를 따라 교류가 쉽다
      const ws = natureOf(r).watershed; if (ws && d === 1 && GEO.adj[r.id].some(n => ctlOf(G.regions[n]) === f.id && natureOf(G.regions[n]).watershed === ws)) g += 1.5;
      g *= 1 + fx(f, 'infl');
      if (f.stab < 35) g -= 2;
      const cur = r.infl[f.id] || 0;
      const nv = clamp(cur * 0.93 + g, 0, 100);
      if (nv < 0.5) delete r.infl[f.id]; else r.infl[f.id] = nv;
      // 호감 변화
      if (r.op[f.id] !== undefined || g > 0) r.op[f.id] = clamp((r.op[f.id] || 0) * 0.95 + (ti.trade ? 1.5 : 0) + (ti.marriage ? 2.5 : 0) + (ti.protect ? 1 : 0) - (ti.tribute ? 1 : 0) - (r.subOf === f.id ? 0.5 : 0) - (f.stab < 35 && d === 1 ? 2 : 0), -100, 100);
    }
  }
  // 세력 간 호감
  for (const k in G.rel) {
    const r = G.rel[k], [a, b] = k.split('|'), fa = G.factions[a], fb = G.factions[b];
    if (!fa || !fb || !fa.alive || !fb.alive) { delete G.rel[k]; continue; }
    if (r.war) { r.op = Math.min(r.op, -50); continue; }
    r.op = clamp(r.op + (0 - r.op) * 0.04 + (r.trade ? 1.5 : 0) + (r.marriage ? 2.5 : 0) + (r.alliance ? 1 : 0) - (r.tribute ? 0.5 : 0), -100, 100);
  }
  fs.forEach(f => { calcFaction(f); phaseStability(f); });
}
function phaseDiplomacy() {
  for (const k in G.rel) {
    const r = G.rel[k];
    if (r.vassal && r.op < -20 && Math.random() < 0.3) {
      const v = G.factions[r.vassal], o = G.factions[k.split('|').find(x => x !== r.vassal)];
      r.vassal = null; r.tribute = null;
      if (v && o) log(`${v.name}이(가) ${o.name}의 지배에서 벗어나 독립을 선언했다.`, isPlayerRel(v.id, o.id) ? 'bad' : 'info');
    } else if (r.tribute && !r.vassal && r.op < -30 && Math.random() < 0.3) r.tribute = null;
  }
  // 복속 취락 이탈 (호감이 매우 낮을 때)
  for (const r of regionList()) if (r.subOf && (r.op[r.subOf] || 0) < -30 && Math.random() < 0.25) {
    const f = G.factions[r.subOf]; r.subOf = null;
    log(`${r.name}이(가) ${f.name}에 대한 복속을 거부하고 독립했다.`, f.isPlayer ? 'bad' : 'info');
  }
}
function phaseMilitary() {
  // 1) 보급 · 사기 · 소모
  for (const a of Object.values(G.armies)) {
    const f = G.factions[a.fid]; if (!f || !f.alive) { delete G.armies[a.id]; continue; }
    const r = G.regions[a.loc], c = ctlOf(r);
    const friendly = c === a.fid || (c && rel(a.fid, c).alliance);
    const nearFriendly = GEO.adj[a.loc].some(n => ctlOf(G.regions[n]) === a.fid);
    if (friendly && f.stock.food > 0) a.supply = Math.min(100, a.supply + 40);
    else if (!friendly) a.supply -= TERRAIN[r.terrain].supply * (1 + fx(f, 'supplyDrain')) * (nearFriendly ? 0.6 : 1);
    if (f.stock.food <= 0) a.supply -= 30;
    a.supply = clamp(a.supply, 0, 100);
    if (a.supply < 25) {
      const loss = a.supply <= 0 ? 0.12 : 0.05;
      for (const u in UNITS) a.units[u] = Math.floor(a.units[u] * (1 - loss));
      a.morale -= 10;
      if (f.isPlayer) log(`🍂 ${a.name}: 보급 부족(${Math.round(a.supply)})으로 병력 ${Math.round(loss * 100)}% 손실`, 'bad');
    }
    a.morale = clamp(a.morale + (friendly ? 15 : 3) + fx(f, 'morale') * 0.3, 5, moraleCap(f));
    if (armySize(a) < 10) delete G.armies[a.id];
  }
  // 2) 수비대 회복
  for (const r of regionList()) if (!r.wild) {
    const f = r.owner ? G.factions[r.owner] : null;
    const cap = r.pop * 0.05 * (1 + 0.15 * bl(r, 'walls')) * (1 + fx(f, 'garrison'));
    r.garrison += (cap - r.garrison) * 0.3;
  }
  // 3) 이동 (단계별 동시 진행) 과 조우 전투
  const movers = Object.values(G.armies).filter(a => a.path.length);
  const budget = {}; movers.forEach(a => budget[a.id] = maxMp(a));
  for (let step = 0; step < 12; step++) {
    let moved = false;
    for (const a of shuffle(movers)) {
      if (!G.armies[a.id] || !a.path.length) continue;
      const next = a.path[0], cost = moveCost(a.loc, next);
      if (budget[a.id] < cost && budget[a.id] < maxMp(a)) continue;
      if (budget[a.id] <= 0) continue;
      if (!passable(a.fid, next, a.dest) || targetBlock(a.fid, a.dest)) { a.path = []; a.dest = null; continue; }
      budget[a.id] -= cost; const prev = a.loc; a.loc = next; a.path.shift(); moved = true;
      if (encounter(a, prev)) budget[a.id] = 0;
      if (G.armies[a.id] && !a.path.length) a.dest = null;
    }
    if (!moved) break;
  }
  // 4) 세력 존속 판정 (중심지를 잃어도 다른 취락·군대가 있으면 존속)
  checkFactions();
  for (const f of Object.values(G.factions)) if (f.alive && f.exile > 0 && !owned(f.id).length) {
    f.exile--;
    if (f.exile <= 0) eliminate(f, '유랑 끝에 흩어졌다');
  }
}
function checkGameOver() {
  const p = G.factions[G.player];
  if (!p.alive) G.over = { win: false, text: '모든 취락과 군대를 잃고 세력이 소멸했습니다.' };
  else if (regionList().filter(r => !r.wild).every(r => ctlOf(r) === G.player)) G.over = { win: true, text: '한반도의 모든 취락을 하나로 통합했습니다!' };
}

// ---------- 저장 ----------
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); return true; } catch (e) { return false; } }
function loadGame() {
  try {
    const s = localStorage.getItem(SAVE_KEY); if (!s) return false;
    const g = JSON.parse(s); if (g.v !== SAVE_VER) return false;
    G = g; for (const r of regionList()) if (!r.vil) r.vil = []; calcAll(); return true;
  } catch (e) { return false; }
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
function hasOldSave() { try { return !!localStorage.getItem(OLD_SAVE_KEY); } catch (e) { return false; } }
