// ===== HAN 토지 이용 · 보급 · 전략 지역 =====
// 지도 칸 수가 적으므로 '좁은 길목' 하나로 전략을 만들지 않는다.
// 대신 칸마다 토지 구성(농지·산림·초지·습지·황무지)과 지력을 두고, 여기서 식량·목재·철·교역·현지 조달이 나온다.
// 보급은 아군 거점(창고)에서 이어지는 보급선 + 지나는 땅에서의 현지 조달로 계절마다 정해진다.
// 이 경제·보급 구조에서 '꼭 지켜야 할 땅'(곡창·보급 결절·관문·자원지)과 '꼭 뚫어야 할 땅'이 계산된다.

// 지형별 기본 토지 구성 (합 1) 과 농지 상한(max), 기본 지력(soil)
const LAND_T = {
  plain: { farm: 0.40, forest: 0.22, pasture: 0.20, wet: 0.05, rough: 0.13, max: 0.62, soil: 78 },
  river: { farm: 0.42, forest: 0.15, pasture: 0.13, wet: 0.18, rough: 0.12, max: 0.66, soil: 85 },
  coast: { farm: 0.28, forest: 0.22, pasture: 0.12, wet: 0.18, rough: 0.20, max: 0.45, soil: 68 },
  hill: { farm: 0.28, forest: 0.42, pasture: 0.14, wet: 0.02, rough: 0.14, max: 0.44, soil: 66 },
  forest: { farm: 0.12, forest: 0.70, pasture: 0.06, wet: 0.04, rough: 0.08, max: 0.30, soil: 70 },
  marsh: { farm: 0.16, forest: 0.14, pasture: 0.10, wet: 0.50, rough: 0.10, max: 0.42, soil: 80 },
  mountain: { farm: 0.07, forest: 0.62, pasture: 0.06, wet: 0.01, rough: 0.24, max: 0.18, soil: 58 },
};
const LAND_KEYS = ['farm', 'forest', 'pasture', 'wet', 'rough'];
const LAND_NAMES = { farm: '농지', forest: '산림', pasture: '초지', wet: '습지', rough: '황무지' };
const LAND_COLORS = { farm: '#d8b94a', forest: '#3f6b3a', pasture: '#9cb060', wet: '#5f8a94', rough: '#8a7c66' };
const SEASON_FORAGE = [0.6, 1.0, 1.3, 0.35]; // 봄 · 여름 · 가을(수확) · 겨울

// 토지 1단위의 식량 가치 (지형 기본값으로 나누어 TERRAIN.food 균형을 유지한다)
function landYieldRaw(L) { return L.farm * 2.6 * L.soil / 80 + L.pasture * 0.45 + L.wet * 0.35 + L.forest * 0.3 + L.rough * 0.08; }
const LAND_REF = {}; for (const k in LAND_T) LAND_REF[k] = landYieldRaw(LAND_T[k]);

function landMax(r) {
  const n = natureOf(r);
  return Math.min(0.8, LAND_T[r.terrain].max + (n.basin ? 0.08 : 0) + (n.watershed ? 0.04 : 0) - (n.climate === 'cold' ? 0.08 : n.climate === 'cool' ? 0.03 : 0));
}
function initLand(r) {
  const B = typeof landBaseOf === 'function' ? landBaseOf(r) : LAND_T[r.terrain], n = natureOf(r), rng = seededRng('land:' + r.id);   // 자연국경: 소지형 구성을 섞은 기본값
  const L = {}; for (const k of LAND_KEYS) L[k] = B[k] * (0.85 + rng() * 0.3);
  if (n.basin) { L.farm += 0.06; L.forest -= 0.04; }
  if (n.watershed) { L.farm += 0.03; L.wet += 0.02; }
  if (n.climate === 'cold') { L.forest += 0.1; L.farm *= 0.75; } else if (n.climate === 'cool') L.forest += 0.04;
  if (r.wild) { L.forest += L.farm * 0.7; L.farm *= 0.3; }           // 미개척지: 경작이 적다
  else L.farm *= 0.8 + 0.4 * clamp(r.pop / Math.max(1, TERRAIN[r.terrain].cap), 0, 1);
  L.farm = Math.min(L.farm, landMax(r));
  normLand(L);
  L.soil = Math.round(B.soil * (0.92 + rng() * 0.16) + (n.watershed ? 3 : 0));
  L.base = L.soil;
  return L;
}
function normLand(L) { let s = 0; for (const k of LAND_KEYS) { L[k] = Math.max(0, L[k]); s += L[k]; } for (const k of LAND_KEYS) L[k] /= s || 1; }
function landOf(r) { if (!r.land) r.land = initLand(r); return r.land; }

// 식량 배율: 지형 기본값 × (현재 토지 / 기본 토지)
function landFoodMul(r) { const L = landOf(r); return TERRAIN[r.terrain].food * clamp(landYieldRaw(L) / LAND_REF[r.terrain], 0.45, 1.6); }
function landWoodMul(r) { const L = landOf(r); return TERRAIN[r.terrain].wood * clamp(0.35 + 0.65 * L.forest / LAND_T[r.terrain].forest, 0.25, 1.7); }
// 제련 연료: 산림이 있어야 숯을 만든다 (주변 아군 칸의 산림도 쓴다)
function fuelMul(r) {
  const fid = r.owner; let fr = landOf(r).forest;
  for (const n of GEO.adj[r.id]) { const x = G.regions[n]; if (x.wild || x.owner === fid) fr = Math.max(fr, landOf(x).forest * 0.8); }
  return clamp(0.45 + fr * 1.4, 0.45, 1.2);
}
// 교역 결절도(0~1): 맞닿은 칸 수, 강길, 바닷길, 수계 경계
let HUB = null;
function hubRaw(rid) {
  const r = G.regions[rid], n = NATURE.region[rid];
  let h = GEO.adj[rid].length * 0.6 + GEO.adj[rid].filter(x => GEO.riverEdge[rid + '|' + x]).length * 0.9 + (r.coastal ? 1 : 0);
  return h + new Set(GEO.adj[rid].map(x => NATURE.region[x].watershed).filter(w => w && w !== n.watershed)).size * 0.7;
}
// 전체 칸 중 순위(0~1)로 매긴다
function hubOf(rid) {
  if (!HUB || HUB._n !== Object.keys(G.regions).length) {
    const ids = Object.keys(G.regions), raw = ids.map(id => [id, hubRaw(id)]).sort((a, b) => a[1] - b[1]);
    HUB = { _n: ids.length }; raw.forEach(([id], i) => { HUB[id] = i / (raw.length - 1); });
  }
  return HUB[rid] || 0;
}

// 매년: 개간·방치·지력 회복
function landDrift() {
  for (const r of regionList()) {
    const L = landOf(r);
    L.soil += (L.base - L.soil) * 0.12;                      // 지력은 천천히 회복
    if (r.wild) { if (L.farm > 0.02) { L.farm -= 0.003; L.forest += 0.003; } continue; }
    const p = r.pop / Math.max(1, popCap(r)), mx = landMax(r);
    if (p > 0.78 && L.farm < mx) {                           // 인구 압력 → 개간 (산림·습지를 농지로)
      const d = Math.min(mx - L.farm, 0.01 * p);
      const src = L.wet > L.forest * 0.6 && (r.terrain === 'marsh' || r.terrain === 'river') ? 'wet' : L.forest > 0.08 ? 'forest' : 'rough';
      const take = Math.min(d, L[src]); L[src] -= take; L.farm += take;
    } else if (p < 0.4 && L.farm > 0.05) {                    // 사람이 줄면 농지가 묵는다
      L.farm -= 0.006; L.rough += 0.006;
    }
    if (L.rough > 0.15) { L.rough -= 0.002; L.forest += 0.002; } // 묵은 땅은 숲이 된다
    normLand(L);
  }
}
// 마을이 생기거나 불타면 농지가 함께 변한다
function landShift(r, d) {
  const L = landOf(r);
  if (d > 0) { const take = Math.min(d, L.forest * 0.5 + L.rough); const f1 = Math.min(take, L.rough); L.rough -= f1; L.forest -= take - f1; L.farm = Math.min(landMax(r), L.farm + take); }
  else { const g = Math.min(-d, L.farm * 0.3); L.farm -= g; L.rough += g; }
  normLand(L);
}
function soilHit(r, v) { const L = landOf(r); L.soil = Math.max(20, L.soil - v); }

// ---------- 보급망 ----------
// 계산 캐시는 저장하지 않는다 (G 밖에 둔다). 게임이 바뀌거나 계절이 바뀌면 비운다.
const SCACHE = { g: null, t: null, cut: {}, sn: {}, sk: {} };
function scache(kind, perSeason) {
  const t = G.turn + ':' + (perSeason ? G.season : '*');
  if (SCACHE.g !== G) { SCACHE.g = G; SCACHE.cut = {}; SCACHE.sn = {}; SCACHE.sk = {}; SCACHE.t = {}; }
  SCACHE.t = SCACHE.t || {};
  if (SCACHE.t[kind] !== t) { SCACHE[kind] = {}; SCACHE.t[kind] = t; }
  return SCACHE[kind];
}
function supplyCacheReset() { SCACHE.g = null; }
// 거점: 고립되지 않은 아군 직할 취락. 거점에서 보급 가능 칸을 따라 이동 비용으로 거리를 잰다.
function supplyRange(f) { return 3.5 * (1 - (fx(f, 'supplyDrain') || 0)) + (hasTech(f, 'org') ? 0.5 : 0) + fx(f, 'range'); }
function enemyArmyAt(fid, rid) { return armiesAt(rid).some(b => b.fid !== fid && atWar(fid, b.fid) && armySize(b) >= 50); }
// 보급 수레가 지날 수 있는 칸: 위 땅 가운데 적군이 없는 칸 (적 땅이라도 우리가 점령한 칸은 우리 땅)
// 보급 수레가 지날 수 있는 땅 (적군 유무와 무관): 우리·동맹·통행 허가 세력의 땅, 미개척지
function supplyLand(fid, rid) {
  const r = G.regions[rid], c = ctlOf(r);
  if (r.wild && !c) return true;
  if (!c) return false;                          // 독립 취락은 지나갈 수 없다
  if (c === fid) return true;
  const rr = rel(fid, c); return !!(rr.alliance || rr.access);
}
function supplyPass(fid, rid) { return supplyLand(fid, rid) && !enemyArmyAt(fid, rid); }
// 중심지와 이어지지 않은 아군 직할지 (전쟁 중에만 생긴다)
function cutSet(fid) {
  const f = G.factions[fid], C = scache('cut', true);
  if (C[fid]) return C[fid];
  const out = new Set(), regs = owned(fid);
  if (f && f.capital && warsOf(fid).length) {
    const seen = new Set([f.capital]), q = [f.capital];
    while (q.length) { const u = q.shift(); for (const v of GEO.adj[u]) if (!seen.has(v) && supplyPass(fid, v)) { seen.add(v); q.push(v); } }
    for (const r of regs) if (!seen.has(r.id)) out.add(r.id);
  }
  return (C[fid] = out);
}
const isCut = r => !!(r.owner && cutSet(r.owner).has(r.id));
// 보급선 세기(0~1) 지도: 거점에서의 거리로 줄어든다
function supplyNet(fid) {
  const f = G.factions[fid], C = scache('sn', true);
  if (C[fid]) return C[fid];
  const R = supplyRange(f), cut = cutSet(fid), dist = {}, q = [];
  const stockOk = f.stock.food > 0;
  for (const r of owned(fid)) if (!r.occ || r.integ >= 30) { dist[r.id] = cut.has(r.id) ? R * 0.5 : (bl(r, 'granary') ? -0.5 : 0); q.push(r.id); }
  const done = new Set();
  while (q.length) {
    q.sort((a, b) => dist[a] - dist[b]);
    const u = q.shift(); if (done.has(u)) continue; done.add(u);
    for (const v of GEO.adj[u]) {
      if (done.has(v) || !supplyPass(fid, v)) continue;
      const nd = dist[u] + moveCost(u, v);
      if (nd <= R && (dist[v] === undefined || nd < dist[v])) { dist[v] = nd; q.push(v); }
    }
  }
  const out = {};
  for (const k in dist) out[k] = clamp(1 - Math.max(0, dist[k]) / (R + 0.5), 0, 1) * (stockOk ? 1 : 0.15);
  // 전선: 보급이 닿는 칸과 맞닿은 적·독립 취락 칸까지는 약하게(×0.6) 보급할 수 있다. 그 너머는 현지 조달뿐
  for (const k in dist) for (const v of GEO.adj[k]) {
    if (out[v] !== undefined || supplyLand(fid, v)) continue;
    const val = clamp(1 - (Math.max(0, dist[k]) + moveCost(k, v)) / (R + 0.5), 0, 1) * 0.6 * (stockOk ? 1 : 0.15);
    if (val > 0 && (!out['~' + v] || val > out['~' + v])) out['~' + v] = val;
  }
  for (const k in out) if (k[0] === '~') { out[k.slice(1)] = out[k]; delete out[k]; }
  return (C[fid] = out);
}
function supplyLineAt(fid, rid) { return supplyNet(fid)[rid] || 0; }
// 현지 조달 가능 병력 (이 계절, 이 칸이 먹여 살릴 수 있는 병사 수)
function forageCap(rid, s = G.season) {
  const r = G.regions[rid], L = landOf(r);
  const v = L.farm * L.soil / 80 + L.pasture * 0.5 + L.forest * 0.22 + L.wet * 0.2 + L.rough * 0.05;
  return v * SEASON_FORAGE[s] * (r.wild ? 0.55 : 1) * waterForageMul(r) * 1600 * Math.max(0.2, 1 - (r.forageUsed && r.forageUsed.t === G.turn * 4 + s ? r.forageUsed.n : 0) / 3000);
}
// 계절마다 군대의 보급 변화
function supplyTick(a, s) {
  const f = G.factions[a.fid]; if (!f) return;
  const r = G.regions[a.loc], c = ctlOf(r), size = Math.max(1, armySize(a));
  const line = supplyLineAt(a.fid, a.loc);
  const fc = forageCap(a.loc, s), fr = clamp(fc / size, 0, 1);
  const drain = 14 * clamp(1 + (fx(f, 'supplyDrain') || 0), 0.5, 1.5);
  const own = c === a.fid || (c && rel(a.fid, c).alliance);
  const starving = f.stock.food <= 0;   // 창고가 비면 보급선이 있어도 실어 보낼 식량이 없고, 굶는 우리 땅에서는 거둘 것도 적다
  let d = 32 * (starving ? 0 : line) + 22 * fr * (starving && own ? 0.3 : 1) - drain * winterDrain(r, s, own, f) - (starving ? 8 : 0);
  if (own && line > 0 && !starving) d = Math.max(d, 12);
  a.supply = clamp(a.supply + d, 0, 100);
  a.sup = { line: Math.round(line * 100), forage: Math.round(fr * 100), d: Math.round(d) };
  // 보급이 바닥이면 계절마다 병력이 줄고(굶주림·탈영) 사기가 떨어진다
  const cold = coldLoss(r, s, own);
  if (a.supply < 25 || cold) {
    const loss = (a.supply < 25 ? (a.supply <= 0 ? 0.035 : 0.013) : 0) + cold, n0 = armySize(a);
    for (const u in UNITS) a.units[u] = Math.floor(a.units[u] * (1 - loss));
    a.morale = Math.max(5, a.morale - (a.supply < 25 ? 3 : 1));
    a.attr = (a.attr && a.attr.y === G.year ? a.attr.n : 0) + n0 - armySize(a); a.attr = { y: G.year, n: a.attr };
  }
  if (s === 3 && a.attr && a.attr.y === G.year && a.attr.n > 0 && f.isPlayer) log(`🍂 ${a.name}: 올해 보급 부족·추위로 ${fmt(a.attr.n)}명을 잃었다 (보급선 ${a.sup.line}%, 현지 조달 ${a.sup.forage}%)`, 'bad', null, 'battle', a.id);
  // 남의 땅에서 징발하면 그 땅의 지력이 깎인다
  const needForage = line < 0.6;
  if (needForage && !own && !r.wild) { soilHit(r, 1.2 * Math.min(1.5, size / 1500)); }
  if (needForage) { const t = G.turn * 4 + s; r.forageUsed = r.forageUsed && r.forageUsed.t === t ? { t, n: r.forageUsed.n + size } : { t, n: size }; }
}

// ---------- 전략 지역 ----------
// 한 세력에게 꼭 지켜야 할 땅: 곡창 · 보급 결절 · 관문 · 자원지 · 중심지
function hostileNeighbors(fid) {
  const s = new Set(warsOf(fid));
  for (const r of owned(fid)) for (const n of GEO.adj[r.id]) { const c = ctlOf(G.regions[n]); if (c && c !== fid) s.add(c); }
  return [...s].filter(x => G.factions[x] && G.factions[x].alive && x !== fid);
}
function pathAny(from, to, ok) {
  const dist = { [from]: 0 }, prev = {}, done = new Set(), q = [from];
  while (q.length) {
    q.sort((a, b) => dist[a] - dist[b]); const u = q.shift(); if (done.has(u)) continue; done.add(u);
    if (u === to) break;
    for (const v of GEO.adj[u]) { if (done.has(v) || (v !== to && !ok(v))) continue; const nd = dist[u] + moveCost(u, v); if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; q.push(v); } }
  }
  if (dist[to] === undefined) return null;
  const p = [to]; let c = to; while (c !== from) { c = prev[c]; p.unshift(c); } return { path: p, cost: dist[to] };
}
function strategicKeys(fid) {
  const C = scache('sk', false);
  if (C[fid]) return C[fid];
  const f = G.factions[fid], regs = owned(fid), out = {};
  if (!f || !f.alive || !regs.length) return (C[fid] = out);
  const add = (rid, k, t, v) => { (out[rid] = out[rid] || { score: 0, why: [] }); out[rid].why.push({ k, t }); out[rid].score += v; };
  const prod = {}; let tf = 0, tw = 0, ti = 0;
  for (const r of regs) { prod[r.id] = regionProd(r, f); tf += prod[r.id].food; tw += prod[r.id].wood; ti += prod[r.id].iron; }
  // 곡창
  for (const r of regs) { const sh = prod[r.id].food / Math.max(1, tf); if (regs.length > 1 && sh >= Math.max(0.14, 1.4 / regs.length)) add(r.id, 'granary', `곡창 (식량의 ${Math.round(sh * 100)}%, 농지 ${Math.round(landOf(r).farm * 100)}%)`, sh * 10); }
  // 자원지
  for (const r of regs) {
    if (ti > 0 && prod[r.id].iron / ti >= 0.4 && prod[r.id].iron >= 0.5) add(r.id, 'iron', `철 산지 (철의 ${Math.round(prod[r.id].iron / ti * 100)}%)`, 2.5);
    if (regs.length > 2 && tw > 0 && prod[r.id].wood / tw >= 0.35) add(r.id, 'wood', `목재·연료 산지 (산림 ${Math.round(landOf(r).forest * 100)}%)`, 1.2);
    if (hubOf(r.id) >= 0.85) add(r.id, 'hub', `교역 결절 (상위 ${Math.max(1, Math.round((1 - hubOf(r.id)) * 100))}%)`, 1.5);
  }
  // 보급 결절: 이 칸을 잃으면 중심지와 끊기거나 멀어지는 아군 취락
  if (f.capital && regs.length > 2) {
    const ok = ex => v => v !== ex && supplyLand(fid, v);
    const base = {}; for (const r of regs) { const p = pathAny(f.capital, r.id, ok(null)); base[r.id] = p ? p.cost : 99; }
    for (const x of regs) {
      if (x.id === f.capital) continue;
      let lost = 0, names = [];
      for (const r of regs) {
        if (r.id === x.id || r.id === f.capital) continue;
        const p = pathAny(f.capital, r.id, ok(x.id));
        if (!p || p.cost > base[r.id] + 2) { lost += r.pop; names.push(r.name); }
      }
      if (names.length) add(x.id, 'node', `보급 결절 (잃으면 ${names.slice(0, 3).join('·')}${names.length > 3 ? ` 외 ${names.length - 3}곳` : ''}이(가) 끊김)`, 2 + 8 * lost / Math.max(1, f.pop));
    }
  }
  // 관문: 이웃 적대·인접 세력이 중심지로 들어오는 최단로의 첫 아군 칸
  if (f.capital) for (const e of hostileNeighbors(fid)) {
    const ef = G.factions[e]; if (!ef.capital) continue;
    const p = pathAny(ef.capital, f.capital, v => !G.regions[v].owner || [fid, e].includes(ctlOf(G.regions[v])) || G.regions[v].wild);
    if (!p) continue;
    const gate = p.path.find(v => ctlOf(G.regions[v]) === fid);
    if (!gate) continue;
    const i = p.path.indexOf(gate), prevC = p.path[i - 1];
    const rough = TERRAIN[G.regions[gate].terrain].def >= 1.1 || (prevC && (NATURE.passEdge[prevC + '|' + gate] || GEO.riverEdge[prevC + '|' + gate]));
    add(gate, 'gate', `관문 (${ef.name}의 진입로${rough ? ', 천험' : ''})`, (atWar(fid, e) ? 3 : 1.5) + (rough ? 1 : 0));
  }
  if (f.capital && out[f.capital]) out[f.capital].score += 2;
  if (f.capital) add(f.capital, 'capital', '중심 취락', 3);
  for (const k in out) out[k].must = out[k].score >= 3.5;
  return (C[fid] = out);
}
// 적의 필수 방어지 = 우리가 뚫어야 할 땅. 공략 이득이 큰 순서
function breachTargets(fid, enemy) {
  const sk = strategicKeys(enemy), out = [];
  for (const rid in sk) {
    const s = sk[rid]; if (!s.must) continue;
    const p = findPath(fid, (G.factions[fid].capital || rid), rid);
    out.push({ rid, score: s.score, why: s.why, cost: p ? p.cost : 99 });
  }
  return out.sort((a, b) => b.score - a.score);
}
function strategicText(why) { return why.map(w => w.t).join(' · '); }
