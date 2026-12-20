// ===== HAN 게임 상태 · 시스템 (v2: 취락 · 세력권 · 독립 군대) =====
let G = null;
const SAVE_KEY = 'han_save_v6';   // v6: 만주 칸 확장·칸 안 읍락 수. v5: 칸 경계가 산줄기·강을 따르도록 바뀌었다(자연경계). 예전 저장은 새 게임 안내
const V2_SAVE_KEY = 'han_save_v2';
const OLD_SAVE_KEY = 'han_save_v1';
const OLD_SAVE_KEYS = ['han_save_v1', 'han_save_v2', 'han_save_v3', 'han_save_v4', 'han_save_v5'];
const SAVE_VER = 6;
// ---------- 규칙 난수 ----------
// 게임 규칙의 무작위는 모두 G.rng(mulberry32 상태, 저장 데이터에 들어간다)에서 나온다. 같은 저장에서 불러오면 같은 미래가 나온다.
// 화면 표현(애니메이션 등)은 이 난수를 쓰지 않는다. 그림이 결과를 바꾸면 안 된다.
function rnd() {
  if (!G || G.rng == null) return Math.random();
  let t = (G.rng = (G.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rnd() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v, d = 0) => Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pick = a => a[Math.floor(rnd() * a.length)];
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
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
function claim(fid, rid, integ) {
  const r = G.regions[rid];
  r.owner = fid; r.subOf = null; r.integ = integ; r.infl[fid] = 100; r.ties = {}; r.colonize = null; r.ownSince = G.year;
}
function newGame(startId, seed) {
  G = { v: SAVE_VER, rng: (seed != null ? seed : Math.floor(Math.random() * 2 ** 31)) | 0, year: -100, turn: 0, season: 0, regions: {}, factions: {}, rel: {}, armies: {}, nextArmy: 1, chars: {}, nextChar: 1, fights: {}, water: {}, phist: {}, han: NORTH.hanStart, battles: [], reportQueue: [], log: [], pending: [], events: [], over: null, player: null, takenNames: [] };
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
    const a0 = createArmy(id, cap, { inf: Math.round(G.regions[cap].pop * (sf.stage ? 0.08 : 0.04)), arc: sf.stage ? 250 : 0 });
    if (rnd() < 0.6 || sf.stage) assignCmd(a0, newChar(id, sf.stage ? 1 : 0));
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
  if (!armiesOf(pf.id).length) createArmy(pf.id, startId, { inf: 150 });
  if (!cmdOf(armiesOf(pf.id)[0])) assignCmd(armiesOf(pf.id)[0], newChar(pf.id, 1));
  // 초기 관계 · 영향력
  for (const a of Object.values(G.factions)) for (const b of Object.values(G.factions)) if (a.id < b.id) rel(a.id, b.id).op = Math.round(rand(-15, 15));
  for (const f of Object.values(G.factions)) for (const n of GEO.adj[f.capital]) {
    const r = G.regions[n]; if (r.wild || r.owner) continue;
    r.infl[f.id] = Math.round(rand(8, 18)); r.op[f.id] = Math.round(rand(-5, 15));
  }
  for (const r of regionList()) if (!r.wild) { const n = clamp(Math.floor(r.pop / 1400) - 1, 0, villageCap(r)); for (let k = 0; k < n; k++) foundVillage(r, true); }
  for (const f of Object.values(G.factions)) civOf(f);
  calcAll();
  for (const f of Object.values(G.factions)) f.labor = f.last.labor || 0;
  localLeaders(true);
  provinceHistoryTick(true); supplyCacheReset();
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
function fx(f, key) { let s = 0; if (!f) return 0; for (const t of f.techs) { const T = TECH_BY[t]; if (T && T.fx[key]) s += T.fx[key] * adoptFrac(f, t); } return s + civFx(f, key) + (f.nfx && f.nfx[key] || 0); } // 기술 효과는 정착도만큼 (techciv.js)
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
// 기후에 따른 인구 증가 배율. 쪽구들(coldAdapt)은 추운 땅의 손해를 줄인다
function climGrowth(r, f) { const g = CLIMATES[natureOf(r).climate].growth; return g < 1 && f ? 1 - (1 - g) * (1 - fx(f, 'coldAdapt')) : g; }
function natureCapMul(r) { const n = natureOf(r); return (n.watershed ? 1.1 : 1) * (n.basin ? 1.12 : 1) * CLIMATES[n.climate].growth; }
function popCap(r) { return TERRAIN[r.terrain].cap * natureCapMul(r) * (1 + 0.4 * (landOf(r).farm - LAND_T[r.terrain].farm)) * (1 + 0.35 * bl(r, 'settlement') + 0.1 * (r.vil ? r.vil.length : 0)) + 400 * bl(r, 'farm'); }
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
    if (!pointInPoly([x, y], c) || !GEO.onLandOf(r.id, [x, y])) continue;
    const dC = Math.hypot(x - cx, y - cy); if (dC < 7) continue;
    if (r.vil.some(v => Math.hypot(v.x - x, v.y - y) < 6)) continue;
    const sc = -NATURE.riverDist([x, y]) * 0.25 - Math.abs(dC - 11) * 0.3 + rng() * 2 + (typeof vilZoneBonus === 'function' ? vilZoneBonus(x, y) : 0); // 물가, 중심에서 적당한 거리, (자연국경) 강변 들·들·해안 띠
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
  if (!quiet) landShift(r, 0.03);
  if (!quiet && G.player && ctlOf(r) === G.player) log(`🌾 ${r.name} 생활권에 새 마을 '${v.name}'이(가) 생겼다. (농경지 확대, 인구 수용력 +10%)`, 'good');
  return v;
}
function loseVillage(r, why) {
  if (!r.vil.length) return null;
  const v = r.vil.pop();
  landShift(r, -0.03);
  if (G.player && ctlOf(r) === G.player) log(`🏚 ${r.name} 생활권의 '${v.name}'이(가) ${why}.`, 'bad');
  return v;
}
// 취락의 생애: 지도 표시(압력 고리·이주 예고)와 실제 규칙이 같은 기준을 쓰도록 상수로 묶는다
const VIL_FOUND_AT = 0.8, VIL_ABANDON_AT = 0.45, MIGRATE_AT = 0.88, MIGRATE_MIN_POP = 1500, NEW_SETTLE_YEARS = 30;
function crowding(r) { return r.wild ? 0 : r.pop / popCap(r); }
function migrationLoad(r) { return r.wild ? 0 : r.pop / (popCap(r) * (r.owner ? 1 : 0.75)); }
// 이주민이 향할 땅: 이웃 미개척지 가운데 수용력이 가장 큰 곳 (산악·개척 중·군대 있는 곳 제외)
function migrationTarget(r) {
  const f = ctlOf(r) && G.factions[ctlOf(r)];
  const opts = GEO.adj[r.id].map(n => G.regions[n]).filter(x => x.wild && !x.colonize && x.terrain !== 'mountain' && !armiesAt(x.id).length && (!BAL.frontier || clearable(x, f)));
  return opts.length ? opts.sort((a, b) => popCap(b) - popCap(a))[0] : null;
}
// 개간의 조건 (3차): 숲은 쇠도끼, 습지는 물 다스리기가 있어야 사람이 들어가 살 수 있다. 독립 취락의 이주민도 같다 [고고: 철제 농공구 보급과 개간]
function clearable(x, f) { if (x.terrain === 'forest') return !!f && (hasTech(f, 'iron') || hasTech(f, 'tools')); if (x.terrain === 'marsh') return !!f && hasTech(f, 'irrig'); return true; }
// 취락의 현재 압력 상태 — 곧 일어날 정착 변화
function pressureOf(r) {
  if (r.wild) return { k: 'none' };
  const crowd = crowding(r), mig = migrationLoad(r), vc = villageCap(r);
  if (mig >= MIGRATE_AT && r.pop >= MIGRATE_MIN_POP) {
    const t = migrationTarget(r);
    return t ? { k: 'migrate', crowd, mig, target: t.id, text: `사람이 넘친다 — ${t.name}(으)로 이주가 일어날 수 있다` } : { k: 'packed', crowd, mig, text: '사람이 넘치지만 옮겨 갈 빈 땅이 없다' };
  }
  if (crowd >= VIL_FOUND_AT) return r.vil.length < vc ? { k: 'village', crowd, mig, text: '들이 차서 새 마을이 생길 수 있다' } : { k: 'full', crowd, mig, text: '들이 가득 찼다 (마을 자리가 더 없다)' };
  if (crowd < VIL_ABANDON_AT) return r.vil.length ? { k: 'decline', crowd, mig, text: '사람이 줄어 마을이 버려질 수 있다' } : { k: 'thin', crowd, mig, text: '땅에 비해 사람이 적다' };
  return { k: 'room', crowd, mig, text: '땅에 여유가 있다' };
}
// 취락의 나이: 처음부터 있던 취락은 '고촌', 생긴 지 30년이 안 된 취락은 '신촌'
function yearsSince(y) { return G.year - y - (y < 0 && G.year > 0 ? 1 : 0); } // 기원 0년은 없다
function settleAge(r) { return r.wild || r.founded == null ? null : yearsSince(r.founded); }
function isNewVillage(v) { return v.since > -100 && yearsSince(v.since) < NEW_SETTLE_YEARS; }
function isNewSettle(r) { const a = settleAge(r); return a != null && a < NEW_SETTLE_YEARS; }
// 개척으로 생긴 취락의 모촌: 개척한 세력의 이웃 취락 가운데 가장 큰 곳
function colonySource(r, fid) { const c = GEO.adj[r.id].map(n => G.regions[n]).filter(x => !x.wild && ctlOf(x) === fid).sort((a, b) => b.pop - a.pop)[0]; return c ? c.id : null; }
function daughtersOf(r) { return regionList().filter(x => !x.wild && x.origin === r.id); }
function villageDrift() {
  for (const r of regionList()) {
    if (r.wild) continue;
    const full = crowding(r);
    if (full >= VIL_FOUND_AT && rnd() < 0.08) foundVillage(r);
    // 옮겨 갈 미개척지가 없을 만큼 붐비면, 여유 있는 이웃 칸(같은 주인 또는 독립)에 사람들이 들어가 마을이 새로 생긴다 [가설]
    else if (migrationLoad(r) >= MIGRATE_AT && r.pop >= MIGRATE_MIN_POP && !migrationTarget(r) && rnd() < 0.05) {
      const t = GEO.adj[r.id].map(n => G.regions[n]).filter(x => !x.wild && (ctlOf(x) === ctlOf(r) || !ctlOf(x)) && x.vil.length < villageCap(x) && crowding(x) < 0.6).sort((a, b) => crowding(a) - crowding(b))[0];
      if (t) { const m = Math.round(r.pop * 0.06); r.pop -= m; t.pop += m; const v = foundVillage(t, true); if (v) { v.share = clamp(m / t.pop, 0.06, 0.15); v.origin = r.id; landShift(t, 0.03);
        if (typeof annal === 'function') annal('migrate', { r: [r.id, t.id], t: `${r.name}에서 넘친 사람들이 ${t.name}에 들어가 새 마을 '${v.name}'을(를) 이루었다.`, w: 1 });
        if (G.player && ctlOf(t) === G.player) log(`🌾 ${r.name}에서 넘친 사람들이 ${t.name}에 새 마을 '${v.name}'을(를) 세웠다.`, 'good'); } }
    }
    else if (full < VIL_ABANDON_AT && r.vil.length && rnd() < 0.15) loseVillage(r, '인구가 줄어 버려졌다');
    // 마을은 시간이 지나며 조금씩 커진다 (중심 취락 비중 40% 이상 유지)
    const tot = r.vil.reduce((s, v) => s + v.share, 0);
    if (tot < 0.6) r.vil.forEach(v => v.share = Math.min(0.15, v.share + 0.002));
  }
}
function regionProd(r, f) {
  const T = TERRAIN[r.terrain], w = r.pop / 100;
  const F = k => (f ? fx(f, k) : 0);
  const m = (r.occ > 0 ? 0.5 : 1) * (f ? (0.6 + 0.4 * r.integ / 100) * prodMul(f) * (isCut(r) ? 0.6 : 1) : 1);
  const irr = 1 + 0.15 * bl(r, 'irrigation') * (BUILDINGS.irrigation.eff[r.terrain] || 1);
  const foodM = 1 + F('food') + ((r.terrain === 'river' || r.terrain === 'plain') ? F('foodRiver') : 0);
  const food = (w * r.agri * landFoodMul(r) * CLIMATES[natureOf(r).climate].food * waterFoodMul(r) * irr * foodM * (1 + 0.04 * (r.vil ? r.vil.length : 0)) + (T.fish ? w * T.fish * (1 + 0.5 * bl(r, 'port')) : 0) + (T.forage ? w * T.forage * clamp(landOf(r).forest / LAND_T[r.terrain].forest, 0.3, 1.2) : 0)) * m;
  const comm = r.commerce + 0.6 * bl(r, 'market') * (BUILDINGS.market.eff[r.terrain] || 1) + 0.3 * bl(r, 'road') + 0.5 * bl(r, 'port') + (typeof trTrade === 'function' ? trTrade(r) : 0);
  const tax = f ? STAGES[f.stage].tax * (f.taxCut >= G.year ? 0.75 : 1) * Math.max(0.5, 1 + F('tax')) : 1;
  const wealth = (r.pop / 1000 * (1 + comm) * COMM_T[r.terrain] * (1 + 0.25 * hubOf(r.id)) + 2 * bl(r, 'workshop')) * (1 + F('wealth')) * m * tax * (f ? distTaxMul(r, f) : 1); // 도읍에서 멀면 덜 걷힌다 (dynasty.js)
  const wood = r.pop / 1000 * 2 * landWoodMul(r) * (1 + F('prod')) * m;
  const stone = r.pop / 1000 * T.stone * (1 + F('prod')) * m;
  const iron = ((r.iron ? 0.6 : 0) + bl(r, 'smelter') * (r.iron ? 3 : 1) * fuelMul(r)) * (1 + F('ironMul')) * m;
  const labor = r.pop / 100 * 0.45 * (1 + F('labor')) * m;
  const rp = (r.culture * 0.4 + 1.5 * bl(r, 'workshop') + r.pop / 2500) * (1 + F('rp'));
  const inf = 0.4 + r.culture * 0.4 + 0.6 * bl(r, 'altar') + 0.2 * bl(r, 'road');
  const cons = r.pop / 100;
  let upkeep = 0;
  for (const k in r.b) upkeep += BUILDINGS[k].upkeep * r.b[k];
  return { food, wood, stone, iron, wealth, labor, rp, inf, cons, upkeep, comm };
}
// (군대 → game_army.js, 세력 집계·건설 → game_faction.js, 외교·기술 → game_diplo.js, 턴·저장 → game_turn.js)
