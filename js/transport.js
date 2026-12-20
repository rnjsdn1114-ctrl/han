// 교통망: 강과 길 (docs/DESIGN_transport.md)
// 칸 경계마다 길 등급(오솔길·수레길·관도)이 있고, 같은 수계의 이웃 칸은 물길(뗏목·나루·조창)로 이어진다.
// 도읍까지 '닿는 비용'을 계산해 capDist(dynasty.js)를 대신한다 → 세금 도착(조운)·호족 성장·분열·통합이 모두 따라온다.
// 길은 군대가 아니라 부역(빠름, 민심↓)·호족 위임(쌈, 호족 힘↑)·오가는 사람(저절로 오솔길)으로 생긴다.
// 수치는 모두 [가설] 초안.
const TR = {
  base: { open: 1, river: 1.3, ridge: 2 },   // 경계 종류별 육로 비용 (평지 한 칸 = 예전 1칸)
  pass: 0.6, mtn: 0.3,                       // 고개를 넘거나 산지로 들어갈 때 더한다
  lvl: [1, 0.8, 0.6, 0.45],                  // 길 없음·오솔길·수레길·관도: 육로 비용 배율
  lvlName: ['길 없음', '오솔길', '수레길', '관도'],
  need: [null, null, 'cart', 'admin'],       // 수레길은 수레와 우마, 관도는 행정 체계
  water: [0.85, 0.55, 0.4],                  // 같은 수계 이웃: 뗏목 / 나루 / 조창
  foreign: 1.5,                              // 남의 땅을 지나는 비용
  cutPen: 2,                                 // 우리 땅만으로는 닿지 못하는 칸 (끊긴 칸)
  integFar: 3, integSlope: 0.08, cutInteg: 0.4, cutCeil: 60,
  corvee: { labor: 8, wealth: 3, stab: -3 }, gentry: { wealth: 12, hj: 6, hjNeed: 15 },
  trailP: 0.04, tradePer: 0.05, tradeMax: 0.4,
  aiP: 0.35,
};
const rkey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const trRoads = () => G.roads || (G.roads = {});
const trWork = () => G.roadWork || (G.roadWork = []);
function roadLvl(a, b) { const e = G.roads && G.roads[rkey(a, b)]; return e ? e.lvl : 0; }
const trWs = id => NATURE.region[id] && NATURE.region[id].watershed;
// 같은 땅·같은 수계의 이웃이면 물길로 이어진다
function waterLink(a, b) { const w = trWs(a); return !!w && w === trWs(b) && GEO.group[a] === GEO.group[b]; }
const trOnRiver = r => !!trWs(r.id) && GEO.adj[r.id].some(n => waterLink(r.id, n));
// 길이 없을 때 경계를 넘는 비용 (길 공사 난이도로도 쓴다)
function edgeBase(a, b) {
  const k = GEO.edgeKind && GEO.edgeKind[a + '|' + b], kind = k ? k.kind : 'open';
  return (TR.base[kind] || 1) + (NATURE.passEdge[a + '|' + b] ? TR.pass : 0) + (G.regions[b] && G.regions[b].terrain === 'mountain' ? TR.mtn : 0);
}
function landCost(a, b) { return edgeBase(a, b) * TR.lvl[roadLvl(a, b)]; }
function waterCost(a, b) {
  if (!waterLink(a, b)) return Infinity;
  const ra = G.regions[a], rb = G.regions[b];
  return TR.water[Math.max(ra ? bl(ra, 'ferry') : 0, rb ? bl(rb, 'ferry') : 0)];
}
function stepCost(a, b) { return Math.min(landCost(a, b), waterCost(a, b)); }
// 도읍에서 닿는 비용 (다익스트라). own=true면 우리 땅만 지난다
function trDijkstra(f, own) {
  const d = {}, via = {}, done = {}; if (!f.capital) return { d, via };
  d[f.capital] = 0; const open = [f.capital];
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (d[open[i]] < d[open[bi]]) bi = i;
    const u = open.splice(bi, 1)[0]; if (done[u]) continue; done[u] = 1;
    for (const v of GEO.adj[u]) {
      if (done[v] || GEO.group[v] !== GEO.group[u] && !(GEO.edgeKind[u + '|' + v] || {}).cross) continue;
      const rv = G.regions[v], mine = rv && rv.owner === f.id;
      if (own && !mine) continue;
      const c = d[u] + stepCost(u, v) + (mine ? 0 : TR.foreign);
      if (d[v] === undefined || c < d[v]) { d[v] = c; via[v] = u; open.push(v); }
    }
  }
  return { d, via };
}
const TRC = {};
function trNet(f) {
  const e = TRC[f.id];
  if (e && e.g === G && e.t === G.turn && e.cap === f.capital && e.n === trRoadsN()) return e;
  const all = trDijkstra(f, false), own = trDijkstra(f, true), d = {}, cut = {};
  for (const id in all.d) d[id] = +all.d[id].toFixed(2);
  for (const r of owned(f.id)) if (r.id !== f.capital && own.d[r.id] === undefined) { cut[r.id] = 1; d[r.id] = +((all.d[r.id] != null ? all.d[r.id] : 8) + TR.cutPen).toFixed(2); }
  return (TRC[f.id] = { g: G, t: G.turn, cap: f.capital, n: trRoadsN(), d, cut, via: all.via, ownVia: own.via });
}
let TR_N = 0; const trRoadsN = () => TR_N;   // 길·나루가 바뀌면 올려서 캐시를 버린다
const trDist = f => trNet(f).d;
const trCut = r => !!(r.owner && G.factions[r.owner] && trNet(G.factions[r.owner]).cut[r.id]);
// 통합: 멀수록 느리고, 끊긴 칸은 느리고 상한이 낮다
function trIntegMul(f, r) {
  if (!BAL.transport || !f.capital || r.id === f.capital) return 1;
  const n = trNet(f); if (n.cut[r.id]) return TR.cutInteg;
  return 1 / (1 + TR.integSlope * Math.max(0, (n.d[r.id] || 0) - TR.integFar));
}
const trCeil = r => BAL.transport && trCut(r) ? TR.cutCeil : 100;
// 교역: 길과 나루가 많은 칸은 상업이 붙는다
function trTrade(r) {
  if (!BAL.transport) return 0;
  let s = 0; for (const n of GEO.adj[r.id]) s += roadLvl(r.id, n);
  return Math.min(TR.tradeMax, TR.tradePer * s + 0.1 * bl(r, 'ferry'));
}
// 군대 이동: 길이 있으면 진입·고개·도하 비용이 준다
const trMoveCut = (a, b) => BAL.transport ? [0, 0.2, 0.4, 0.6][roadLvl(a, b)] : 0;

// ---------- 길 놓기 ----------
function roadCost(a, b, how) {
  const lv = roadLvl(a, b) + 1, k = edgeBase(a, b) * lv;
  return how === 'corvee' ? { labor: Math.round(TR.corvee.labor * k), wealth: Math.round(TR.corvee.wealth * k) } : { wealth: Math.round(TR.gentry.wealth * k) };
}
function roadTime(a, b, how) { return Math.max(1, Math.round(edgeBase(a, b) * (roadLvl(a, b) + 1) * 0.5)) + (how === 'gentry' ? 1 : 0); }
const roadBusy = (a, b) => trWork().find(w => rkey(w.a, w.b) === rkey(a, b));
// '' = 놓을 수 있음, 'short' = 자원만 모자람
function roadWhy(f, a, b, how) {
  const ra = G.regions[a], rb = G.regions[b];
  if (!ra || !rb || ra.owner !== f.id || rb.owner !== f.id) return '양쪽 다 직할지여야';
  if (!GEO.adj[a].includes(b)) return '맞닿지 않음';
  const lv = roadLvl(a, b) + 1; if (lv > 3) return '최고 등급';
  if (roadBusy(a, b)) return '공사 중';
  const need = TR.need[lv]; if (need && !hasTech(f, need)) return `기술: ${TECH_BY[need].name}`;
  if (how === 'gentry' && Math.max(ra.hj || 0, rb.hj || 0) < TR.gentry.hjNeed) return '맡길 호족이 없음';
  if (!canAfford(f, roadCost(a, b, how))) return 'short';
  return '';
}
function buildRoad(fid, a, b, how) {
  const f = G.factions[fid], why = roadWhy(f, a, b, how);
  if (why) return { ok: false, msg: why === 'short' ? '자원 또는 노동력이 부족합니다.' : why };
  pay(f, roadCost(a, b, how));
  const lv = roadLvl(a, b) + 1, t = roadTime(a, b, how);
  trWork().push({ a, b, lvl: lv, left: t, fid, how });
  if (how === 'corvee') addMod(f, '길 부역', TR.corvee.stab, t + 1);
  if (how === 'gentry') for (const r of [G.regions[a], G.regions[b]]) if (r.hjOwner === fid) r.hj = clamp((r.hj || 0) + TR.gentry.hj, 0, 100);
  return { ok: true, msg: `${G.regions[a].name}–${G.regions[b].name}: ${TR.lvlName[lv]} 공사 시작 (${how === 'corvee' ? '부역' : '호족에게 맡김'}, ${t}년)` };
}
function setRoad(a, b, lvl, by) { trRoads()[rkey(a, b)] = { lvl, by, y: G.year }; TR_N++; }

// 한 해: 공사 진행, 오가는 사람이 내는 오솔길, AI의 길 놓기
function transportYear(f) {
  if (!BAL.transport || !f.alive) return;
  for (const w of trWork().filter(w => w.fid === f.id)) {
    if (G.regions[w.a].owner !== f.id || G.regions[w.b].owner !== f.id) { w.left = -99; continue; }   // 땅을 잃으면 공사가 멈춘다
    if (--w.left <= 0) { setRoad(w.a, w.b, w.lvl, w.how); if (f.isPlayer) log(`🛤 ${G.regions[w.a].name}–${G.regions[w.b].name} 사이에 ${TR.lvlName[w.lvl]}이 놓였다.`, 'good', f.id); }
  }
  G.roadWork = trWork().filter(w => w.left > 0);
  // 사람이 다니면 길이 된다: 시장·교역 결절끼리는 저절로 오솔길(수레가 있으면 수레길)이 난다
  const cap = hasTech(f, 'cart') ? 2 : 1;
  for (const r of owned(f.id)) for (const n of GEO.adj[r.id]) {
    if (n < r.id) continue; const o = G.regions[n];
    if (!o || o.owner !== f.id || roadLvl(r.id, n) >= cap || roadBusy(r.id, n)) continue;
    const p = TR.trailP * (bl(r, 'market') + bl(o, 'market') + hubOf(r.id) + hubOf(n) + (r.pop + o.pop) / 8000) / edgeBase(r.id, n);
    if (rnd() < p) { setRoad(r.id, n, roadLvl(r.id, n) + 1, 'trade'); if (f.isPlayer) log(`👣 ${r.name}–${o.name}: 오가는 사람이 많아 ${TR.lvlName[roadLvl(r.id, n)]}이 났다.`, 'info', f.id); }
  }
  if (!f.isPlayer && f.capital) trAI(f);
}
// AI: 도읍에서 먼 큰 취락으로 가는 길 위에서, 가장 비싼 경계 하나를 고친다
function trAI(f) {
  if (trWork().some(w => w.fid === f.id) || rnd() > TR.aiP) return;
  const n = trNet(f), far = owned(f.id).filter(r => r.id !== f.capital && r.pop >= 1200).sort((a, b) => (n.d[b.id] || 0) * b.pop - (n.d[a.id] || 0) * a.pop)[0];
  if (!far) return;
  let best = null;
  for (let v = far.id, u = n.ownVia[v]; u != null; v = u, u = n.ownVia[u]) { const c = stepCost(u, v); if (!best || c > best.c) best = { a: u, b: v, c }; }
  if (!best) return;
  const how = f.stab >= 55 && roadWhy(f, best.a, best.b, 'corvee') === '' ? 'corvee' : 'gentry';
  buildRoad(f.id, best.a, best.b, how);
}
// 화면용: 이 칸이 도읍에 어떻게 닿는가
function trInfo(r) {
  const f = r.owner && G.factions[r.owner]; if (!f || !BAL.transport) return '';
  if (r.id === f.capital) return '도읍';
  const n = trNet(f), d = n.d[r.id]; if (d == null) return '닿지 않음';
  let water = 0; for (let v = r.id, u = n.via[v]; u != null; v = u, u = n.via[u]) if (waterCost(u, v) < landCost(u, v)) water++;
  return `${d.toFixed(1)}${n.cut[r.id] ? ' <small class="neg">끊김 — 남의 땅을 거쳐야 함</small>' : water ? ` <small class="pos">물길 ${water}구간</small>` : ''} <small class="muted">세금 ${Math.round(distTaxMul(r, f) * 100)}%</small>`;
}
