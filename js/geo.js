// ===== 한반도 지도: 지리 데이터 · 보로노이 지역 분할 · SVG 렌더링 =====
// 지역 데이터(REGIONS)는 data.js에 있고, 이 파일은 좌표로부터 경계와 인접 관계를 계산해 그린다.
// 지도 범위: 북쪽 만주(압록강 중류~송화강 상류)까지. 처음 화면(HOME)은 예전과 같은 한반도 범위다 (DECISIONS_north)
const MAP = { LON0: 122.6, LAT0: 45.0, K: 100, COS: Math.cos(38 * Math.PI / 180) };
MAP.W = (132.0 - MAP.LON0) * MAP.K * MAP.COS;
MAP.H = (MAP.LAT0 - 33.0) * MAP.K;
function proj(lon, lat) { return [(lon - MAP.LON0) * MAP.K * MAP.COS, (MAP.LAT0 - lat) * MAP.K]; }
MAP.HOME = [...proj(123.6, 43.3), (132.0 - 123.6) * MAP.K * MAP.COS, (43.3 - 33.0) * MAP.K];

// 한반도 본토 해안선 + 국경 (경도, 위도) 시계방향
const MAINLAND_LL = [
  [124.3, 39.95], [124.4, 40.1], [124.9, 40.45], [125.4, 40.65], [126.0, 40.9], [126.6, 41.4], [126.95, 41.8],
  [127.5, 41.45], [128.1, 41.4], [128.3, 41.6], [128.1, 42.0], [128.6, 42.0], [129.0, 42.1], [129.4, 42.45],
  [129.75, 42.45], [129.9, 42.95], [130.25, 42.9], [130.4, 42.6], [130.7, 42.3],
  [130.5, 42.2], [130.0, 41.95], [129.75, 41.75], [129.6, 41.4], [129.45, 41.0], [129.2, 40.65], [128.6, 40.3],
  [128.1, 40.0], [127.75, 39.85], [127.55, 39.75], [127.5, 39.4], [127.35, 39.2], [127.45, 39.05], [127.6, 38.95],
  [127.8, 38.8], [128.0, 38.75], [128.35, 38.55], [128.6, 38.15], [128.9, 37.75], [129.15, 37.4], [129.4, 36.95],
  [129.45, 36.4], [129.57, 36.08], [129.4, 35.9], [129.45, 35.5], [129.3, 35.25], [129.1, 35.08],
  [128.85, 35.05], [128.6, 34.85], [128.3, 34.85], [128.0, 34.9], [127.75, 34.72], [127.4, 34.55], [127.0, 34.5],
  [126.6, 34.33], [126.35, 34.4], [126.25, 34.7], [126.4, 35.0], [126.35, 35.4], [126.5, 35.75], [126.7, 35.98],
  [126.5, 36.3], [126.45, 36.6], [126.15, 36.85], [126.5, 37.0], [126.75, 37.1], [126.6, 37.4], [126.55, 37.7],
  [126.2, 37.75], [125.95, 37.75], [125.6, 37.7], [125.15, 37.7], [124.9, 37.9], [125.05, 38.15], [124.8, 38.25],
  [125.05, 38.55], [125.2, 38.75], [125.15, 38.85], [125.35, 38.9], [125.2, 39.15], [125.1, 39.45], [124.85, 39.6],
  [124.6, 39.75], [124.35, 39.85],
];
function ellipseLL(cx, cy, rx, ry, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + rx * Math.cos(a) * (1 + 0.08 * Math.sin(3 * a)), cy + ry * Math.sin(a)]);
  }
  return pts;
}
const JEJU_LL = ellipseLL(126.55, 33.38, 0.42, 0.17, 24);
// 만주 (압록강 하구 → 압록강을 따라 백두산 → 북쪽 → 지도 밖 → 요동 반도 동쪽 해안). 남쪽 경계는 한반도 해안선의 압록강 구간(0~10번 점)과 같은 선이다
const YALU_N = 11; // MAINLAND_LL 의 0~10번 점
const NORTH_LL = [
  [128.85, 42.45], [129.05, 42.95], [128.7, 43.45], [128.95, 43.95], [128.5, 44.45], [128.75, 45.4], [122.2, 45.4], [122.2, 39.42], // 동쪽: 백두산에서 노야령 쪽으로 [위치 추정]
  [122.9, 39.55], [123.6, 39.78], [124.0, 39.88],
];

// 주변국 (장식)
const FOREIGN_LL = {
  china: [[121.0, 39.2], [123.6, 39.55], [124.1, 39.8], [124.3, 39.95], ...MAINLAND_LL.slice(1, 19), [130.75, 42.42], [130.6, 42.7], [130.5, 45.6], [121.0, 45.6]],
  russia: [[130.7, 42.3], [130.75, 42.42], [130.6, 42.7], [130.5, 45.6], [132.0, 45.6], [132.0, 43.1], [131.5, 42.9], [131.2, 42.6], [130.9, 42.55]],
  kyushu: [[129.55, 33.0], [129.7, 33.3], [129.85, 33.55], [130.2, 33.65], [130.5, 33.9], [130.9, 33.95], [131.0, 34.0], [131.5, 34.45], [132.0, 34.6], [132.0, 33.0]],
  tsushima: ellipseLL(129.33, 34.45, 0.1, 0.28, 16),
  ulleung: ellipseLL(130.87, 37.5, 0.07, 0.05, 10),
  dokdo: ellipseLL(131.87, 37.24, 0.025, 0.02, 8),
};

const RIVERS_LL = [
  { name: '압록강', pts: MAINLAND_LL.slice(0, 11), border: true },
  { name: '두만강', pts: MAINLAND_LL.slice(11, 19), border: true },
  // 만주 [위치 추정: 큰 줄기만]
  { name: '혼강', pts: [[125.95, 42.1], [125.6, 41.7], [125.38, 41.32], [125.3, 40.95], [125.4, 40.66]] },
  { name: '송화강', pts: [[127.95, 42.25], [127.4, 42.75], [126.9, 43.35], [126.6, 43.78], [126.4, 44.35], [125.9, 45.3]] },
  { name: '태자하', pts: [[124.9, 41.45], [124.0, 41.32], [123.3, 41.22], [122.5, 41.05]] },
  { name: '대동강', pts: [[126.9, 39.75], [126.4, 39.35], [125.75, 39.03], [125.4, 38.8], [125.25, 38.72]] },
  { name: '청천강', pts: [[126.8, 40.35], [126.3, 40.0], [125.9, 39.75], [125.55, 39.6], [125.3, 39.55]] },
  { name: '성천강', pts: [[127.4, 40.3], [127.5, 40.05], [127.58, 39.82]] },
  { name: '예성강', pts: [[126.75, 38.6], [126.6, 38.2], [126.45, 37.85]] },
  { name: '임진강', pts: [[127.3, 38.6], [127.0, 38.1], [126.75, 37.85], [126.62, 37.75]] },
  { name: '북한강', pts: [[127.9, 38.35], [127.75, 37.95], [127.5, 37.65], [127.32, 37.53]] },
  { name: '한강', pts: [[128.4, 37.15], [128.0, 37.3], [127.5, 37.5], [127.3, 37.53], [126.98, 37.53], [126.8, 37.62], [126.6, 37.73]] },
  { name: '금강', pts: [[127.5, 35.85], [127.55, 36.3], [127.35, 36.45], [127.0, 36.3], [126.75, 36.02]] },
  { name: '만경강', pts: [[127.25, 35.9], [127.0, 35.85], [126.72, 35.88]] },
  { name: '영산강', pts: [[126.95, 35.32], [126.7, 35.05], [126.45, 34.82]] },
  { name: '섬진강', pts: [[127.45, 35.78], [127.33, 35.45], [127.5, 35.2], [127.72, 35.02], [127.76, 34.92]] },
  { name: '낙동강', pts: [[128.75, 37.0], [128.5, 36.6], [128.35, 36.3], [128.45, 35.85], [128.55, 35.56], [128.62, 35.40], [128.85, 35.36], [128.95, 35.12]] },
  { name: '남강', pts: [[127.8, 35.6], [128.0, 35.27], [128.25, 35.25], [128.45, 35.38]] },
  { name: '금호강', pts: [[129.05, 36.05], [128.85, 35.95], [128.6, 35.89], [128.45, 35.86]] },
];
// 백두대간과 주요 산줄기
const RIDGE_LL = [[128.08, 41.95], [128.0, 41.3], [127.6, 40.6], [127.15, 40.0], [127.2, 39.5], [127.4, 39.0], [127.9, 38.7], [128.3, 38.25], [128.6, 37.8], [128.85, 37.3], [128.65, 36.95], [128.2, 36.75], [127.85, 36.3], [127.7, 35.85], [127.72, 35.35]];
const RANGES_LL = [
  [[127.9, 37.1], [127.4, 36.8], [126.95, 36.6]],
  [[127.6, 35.9], [127.2, 35.55], [126.8, 35.35]],
  [[126.9, 40.9], [126.95, 40.3], [127.1, 39.8]],
  [[126.9, 38.6], [126.3, 38.68], [125.7, 38.6]],
  [[129.0, 35.8], [129.02, 35.55]],
  [[129.2, 37.0], [129.15, 36.5], [129.1, 36.15]],
  [[124.3, 42.2], [125.3, 42.35], [126.2, 42.55], [127.0, 42.75], [127.7, 42.6]], // 용강산맥 (혼강·압록과 송화강을 가른다)
  [[123.9, 40.3], [123.6, 40.8], [123.9, 41.6]],                                 // 천산 산줄기
];
const PEAKS = [
  ['백두산', 128.08, 42.0], ['금강산', 128.1, 38.6], ['설악산', 128.46, 38.12], ['태백산', 128.92, 37.1], ['지리산', 127.73, 35.33], ['한라산', 126.53, 33.36], ['낭림산', 126.9, 40.4], ['묘향산', 126.3, 40.0], ['가야산', 128.1, 35.82],
];

// ---------- 기하 유틸 ----------
function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > p[1]) !== (yj > p[1])) && (p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function clipHalf(poly, a, b) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[0] - a[0], ny = b[1] - a[1];
  const f = p => (p[0] - mx) * nx + (p[1] - my) * ny;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp <= 0) out.push(p);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
function segIntersect(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  return t > 0 && t < 1 && u > 0 && u < 1;
}
const toPath = pts => 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
const toLine = pts => 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
function seededRng(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
// 두 점 사이를 자연스러운 곡선(중점 변위)으로 바꾼다. 같은 두 점이면 항상 같은 결과.
function noisyLine(a, b, amp, depth, rng) {
  let pts = [a, b];
  let s = amp;
  for (let d = 0; d < depth; d++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
      const off = (rng() - 0.5) * 2 * s * len;
      out.push([(p[0] + q[0]) / 2 - dy / (len || 1) * off, (p[1] + q[1]) / 2 + dx / (len || 1) * off], q);
    }
    pts = out; s *= 0.55;
  }
  return pts;
}

// ---------- 지역 기하 생성 ----------
const GEO = (() => {
  // 계산은 예전 지도 좌표(경도 123.6·위도 43.3 기준)에서 하고 끝에 옮긴다: 한반도 칸의 꼭짓점·잡음 곡선이 예전과 똑같이 나온다
  const P0 = (lon, lat) => [(lon - 123.6) * MAP.K * MAP.COS, (43.3 - lat) * MAP.K], OFF = proj(123.6, 43.3);
  const mv = p => [p[0] + OFF[0], p[1] + OFF[1]], mvA = a => a.map(mv);
  const W0 = MAP.HOME[2], H0 = MAP.HOME[3];
  const mainlandRaw = MAINLAND_LL.map(p => P0(p[0], p[1]));
  const jeju = JEJU_LL.map(p => P0(p[0], p[1]));
  // 만주: 남쪽 경계는 압록강 구간(한반도 해안선 0~10번 점)을 거꾸로 따라간다
  const northRaw = [...MAINLAND_LL.slice(0, YALU_N).reverse(), ...NORTH_LL.slice().reverse()].map(p => P0(p[0], p[1]));
  const onLandK = p => pointInPoly(p, mainlandRaw) || pointInPoly(p, jeju);
  const onLandN = p => pointInPoly(p, northRaw);
  const onLand = p => onLandK(p) || onLandN(p);
  // 해안선도 약간 불규칙하게 (starts: 각 원래 꼭짓점이 결과에서 시작하는 자리)
  const roughen = (poly, key, starts) => { const out = []; for (let i = 0; i < poly.length; i++) { if (starts) starts.push(out.length); const seg = noisyLine(poly[i], poly[(i + 1) % poly.length], 0.12, 2, seededRng(key + i)); out.push(...seg.slice(0, -1)); } return out; };
  const st = [], mainland = roughen(mainlandRaw, 'coast', st);
  // 만주 땅: 거칠게 만든 압록강 구간을 그대로 공유해 두 땅이 빈틈 없이 맞닿는다
  const yaluR = mainland.slice(0, st[YALU_N - 1] + 1);
  const tail = [MAINLAND_LL[0], ...NORTH_LL.slice().reverse(), MAINLAND_LL[YALU_N - 1]].map(p => P0(p[0], p[1])), tailR = [];
  for (let i = 0; i < tail.length - 1; i++) tailR.push(...noisyLine(tail[i], tail[i + 1], 0.12, 2, seededRng('ncoast' + i)).slice(0, -1));
  const north = [...yaluR.slice().reverse(), ...tailR.slice(1)];
  const ids = REGIONS.map(d => d.id);
  const seeds = REGIONS.map(d => P0(d.lon, d.lat));
  const grpOf = REGIONS.map(d => d.north ? 1 : 0);
  const boxes = [[[-60, -60], [W0 + 60, -60], [W0 + 60, H0 + 60], [-60, H0 + 60]], [[-OFF[0] - 60, -OFF[1] - 60], [W0 + 60, -OFF[1] - 60], [W0 + 60, H0 + 60], [-OFF[0] - 60, H0 + 60]]];
  // 꼭짓점 스냅 (이웃 셀이 같은 꼭짓점을 공유하도록)
  const grid = new Map(), canon = [];
  const snap = p => {
    const gx = Math.round(p[0] * 5), gy = Math.round(p[1] * 5);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const c = grid.get((gx + dx) + ',' + (gy + dy));
      if (c) for (const q of c) if (Math.abs(q[0] - p[0]) < 0.05 && Math.abs(q[1] - p[1]) < 0.05) return q;
    }
    const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []);
    const q = [p[0], p[1]]; q.id = canon.length; canon.push(q); grid.get(k).push(q); return q;
  };
  // 보로노이는 땅(한반도·만주)마다 따로 나눈다: 만주 칸이 생겨도 한반도 칸의 모양과 이웃은 그대로다. 한반도 칸을 먼저 계산해 꼭짓점 번호도 예전과 같다
  const cells = new Array(ids.length);
  for (const g of [0, 1]) seeds.forEach((s, i) => { if (grpOf[i] !== g) return; let poly = boxes[g]; seeds.forEach((o, j) => { if (i !== j && grpOf[j] === g) poly = clipHalf(poly, s, o); }); cells[i] = poly.map(snap).filter((p, k, a) => p !== a[(k + 1) % a.length]); });
  const edgeCache = {};
  const noisyEdge = (p, q) => {
    const fwd = p.id < q.id, a = fwd ? p : q, b = fwd ? q : p, key = a.id + '_' + b.id;
    if (!edgeCache[key]) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      edgeCache[key] = len < 1.5 ? [a, b] : noisyLine(a, b, 0.2, 3, seededRng(key));
    }
    return fwd ? edgeCache[key] : edgeCache[key].slice().reverse();
  };
  const poly = {};
  ids.forEach((id, i) => { const c = cells[i], out = []; for (let k = 0; k < c.length; k++) out.push(...noisyEdge(c[k], c[(k + 1) % c.length]).slice(0, -1)); poly[id] = out; });
  const adj = {}; ids.forEach(id => adj[id] = new Set());
  const edges = [];
  for (let i = 0; i < ids.length; i++) {
    const c = cells[i], landOf = grpOf[i] ? onLandN : onLandK;
    for (let k = 0; k < c.length; k++) {
      const p = c[k], q = c[(k + 1) % c.length];
      // 이 변을 공유하는 다른 셀 찾기 (같은 땅 안에서만)
      for (let j = i + 1; j < ids.length; j++) {
        if (grpOf[j] !== grpOf[i]) continue;
        const cj = cells[j]; const ip = cj.indexOf(p), iq = cj.indexOf(q);
        if (ip < 0 || iq < 0) continue;
        const n = cj.length; if (!((ip + 1) % n === iq || (iq + 1) % n === ip)) continue;
        let land = false;
        for (let s = 0; s <= 16 && !land; s++) { const t = s / 16; if (landOf([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])) land = true; }
        if (!land) continue;
        adj[ids[i]].add(ids[j]); adj[ids[j]].add(ids[i]);
        edges.push({ a: ids[i], b: ids[j], pts: noisyEdge(p, q) });
      }
    }
  }
  EXTRA_ADJ.forEach(([a, b]) => { adj[a].add(b); adj[b].add(a); });
  // 압록강을 사이에 둔 한반도 칸 ↔ 만주 칸: 강줄기를 따라 점을 찍어 양쪽에서 가장 가까운 칸이 같은 구간을 이웃으로 본다
  const riverEdge = {}, crossEdges = [];
  {
    const near = (p, g) => { let b = -1, bd = 1e18; for (let i = 0; i < seeds.length; i++) { if (grpOf[i] !== g) continue; const d = (seeds[i][0] - p[0]) ** 2 + (seeds[i][1] - p[1]) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
    const runs = []; let cur = null;
    for (let s = 0; s < YALU_N - 1; s++) {
      const A = mainlandRaw[s], B = mainlandRaw[s + 1], n = Math.max(2, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2));
      for (let t = 0; t < n; t++) {
        const p = [A[0] + (B[0] - A[0]) * t / n, A[1] + (B[1] - A[1]) * t / n], k = near(p, 0), m = near(p, 1);
        if (cur && cur.k === k && cur.m === m) { cur.pts.push(p); cur.seg = Math.min(cur.seg, s); }
        else { cur = { k, m, pts: [p], seg: s }; runs.push(cur); }
      }
    }
    for (const r of runs) {
      if (r.pts.length < 3) continue;
      const a = ids[r.k], b = ids[r.m];
      if (!adj[a].has(b)) { adj[a].add(b); adj[b].add(a); crossEdges.push({ a, b, pts: [], cross: true }); }
      crossEdges.find(e => e.a === a && e.b === b).pts.push(...r.pts);
      if (r.seg <= 7) riverEdge[a + '|' + b] = riverEdge[b + '|' + a] = '압록강';
    }
    edges.push(...crossEdges);
  }
  // 강을 사이에 둔 인접 관계 (도하 판정)
  const riversXY = RIVERS_LL.map(r => ({ name: r.name, pts: r.pts.map(p => P0(p[0], p[1])) }));
  for (const id of ids) for (const nb of adj[id]) {
    if (id > nb || riverEdge[id + '|' + nb]) continue;
    const a = seeds[ids.indexOf(id)], b = seeds[ids.indexOf(nb)];
    for (const rv of riversXY) {
      let hit = false;
      for (let k = 0; k < rv.pts.length - 1 && !hit; k++) if (segIntersect(a, b, rv.pts[k], rv.pts[k + 1])) hit = true;
      if (hit) { riverEdge[id + '|' + nb] = riverEdge[nb + '|' + id] = rv.name; break; }
    }
  }
  const area = {};
  ids.forEach((id, i) => {
    const c = cells[i], landOf = grpOf[i] ? onLandN : onLandK; let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    c.forEach(p => { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
    let inside = 0;
    for (let x = minx; x <= maxx; x += 3) for (let y = miny; y <= maxy; y += 3) if (pointInPoly([x, y], c) && landOf([x, y])) inside++;
    area[id] = inside * 9;
  });
  const center = {}, cell = {}, polyT = {}, adjArr = {}, group = {};
  ids.forEach((id, i) => { center[id] = mv(seeds[i]); cell[id] = mvA(cells[i]); polyT[id] = mvA(poly[id]); adjArr[id] = [...adj[id]]; group[id] = grpOf[i]; });
  // 땅 판정은 지금 지도 좌표로 받는다. 칸이 속한 땅 위의 점인가 (한반도 칸은 압록강 건너 만주 땅을 제 땅으로 보지 않는다)
  const back = p => [p[0] - OFF[0], p[1] - OFF[1]];
  const onK = p => onLandK(back(p)), onN = p => onLandN(back(p));
  const onLandOf = (id, p) => group[id] ? onN(p) : onK(p);
  return { mainland: mvA(mainland), jeju: mvA(jeju), north: mvA(north), center, cell, poly: polyT, adj: adjArr, edges: edges.map(e => Object.assign({}, e, { pts: mvA(e.pts) })), area, riverEdge, onLand: p => onK(p) || onN(p), onLandOf, onLandK: onK, onLandN: onN, group };
})();

// ---------- 자연환경 레이어 ----------
// 소유권과 무관한 지리 정보. 게임 상태(G)와 분리되어 지도 데이터에서만 계산된다.
const WATERSHED_OF = { '낙동강': '낙동강', '남강': '낙동강', '금호강': '낙동강', '한강': '한강', '북한강': '한강', '임진강': '한강', '예성강': '예성강', '금강': '금강', '만경강': '만경강', '영산강': '영산강', '섬진강': '섬진강', '대동강': '대동강', '청천강': '청천강', '성천강': '성천강', '압록강': '압록강', '두만강': '두만강', '혼강': '압록강', '송화강': '송화강', '태자하': '요하' };
const CLIMATES = {
  warm: { name: '남부 온난', food: 1.06, growth: 1.04 },
  temperate: { name: '중부 온대', food: 1.0, growth: 1.0 },
  cool: { name: '북부 냉량', food: 0.9, growth: 0.95 },
  cold: { name: '북부 고원 한랭', food: 0.78, growth: 0.88 },
};
const NATURE = (() => {
  const distSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const near = Math.hypot(...[0, 1].map(i => proj(127, 36)[i] - proj(127.18, 36)[i])); // 약 0.18도
  const rivers = RIVERS_LL.map(r => ({ name: r.name, pts: r.pts.map(p => proj(p[0], p[1])) }));
  const ridges = [RIDGE_LL, ...RANGES_LL].map(r => r.map(p => proj(p[0], p[1])));
  const out = {}, passEdge = {};
  const rough = t => ['mountain', 'forest', 'hill'].includes(t);
  for (const d of REGIONS) {
    const c = GEO.center[d.id];
    // 수계: 강 경계로 맞닿거나 강줄기 가까이에 있으면 그 수계에 속한다
    let ws = null, best = near;
    for (const rv of rivers) for (let k = 0; k < rv.pts.length - 1; k++) { const dd = distSeg(c, rv.pts[k], rv.pts[k + 1]); if (dd < best) { best = dd; ws = WATERSHED_OF[rv.name]; } }
    if (!ws) for (const n of GEO.adj[d.id]) { if (GEO.group[n] !== GEO.group[d.id]) continue; const rn = GEO.riverEdge[d.id + '|' + n]; if (rn) { ws = WATERSHED_OF[rn]; break; } }
    // 분지: 평지성 지형이면서 주변 대부분이 산지·구릉·숲
    const nbT = GEO.adj[d.id].filter(n => GEO.group[n] === GEO.group[d.id]).map(n => REGIONS.find(x => x.id === n).terrain); // 같은 땅의 이웃만 (만주 칸이 한반도 칸의 성격을 바꾸지 않게)
    const basin = d.basin !== undefined ? d.basin : !rough(d.terrain) && d.terrain !== 'coast' && nbT.length >= 3 && nbT.filter(rough).length / nbT.length >= 0.6;
    const climate = d.climate || (d.lat > 40.3 ? 'cold' : d.lat > 38.6 ? 'cool' : d.lat < 35.9 ? 'warm' : 'temperate');
    const elev = { plain: 1, river: 0, coast: 0, marsh: 0, hill: 2, forest: 2, mountain: 3 }[d.terrain] + (d.lat > 40.3 ? 1 : 0);
    out[d.id] = { watershed: ws, basin, climate, elev };
  }
  // 고개: 산줄기를 넘는 인접 관계
  for (const d of REGIONS) for (const nb of GEO.adj[d.id]) {
    if (d.id > nb) continue;
    const a = GEO.center[d.id], b = GEO.center[nb];
    if (ridges.some(r => r.some((p, k) => k < r.length - 1 && segIntersect(a, b, p, r[k + 1])))) passEdge[d.id + '|' + nb] = passEdge[nb + '|' + d.id] = true;
  }
  // 가장 가까운 강줄기까지의 거리 (마을 입지 판단용)
  const riverDist = p => { let m = 1e9; for (const rv of rivers) for (let k = 0; k < rv.pts.length - 1; k++) m = Math.min(m, distSeg(p, rv.pts[k], rv.pts[k + 1])); return m; };
  return { region: out, passEdge, riverDist };
})();
const PASS_ATK = 0.85;

// ---------- SVG ----------
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function terrainDecor(id, terrain, g) {
  const rng = seededRng('dec' + id), [cx, cy] = GEO.center[id], c = GEO.cell[id];
  const n = { mountain: 7, forest: 9, marsh: 6, hill: 5 }[terrain] || 0;
  const R = Math.sqrt(GEO.area[id] || 100) * 0.45;
  for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
    const x = cx + (rng() - 0.5) * 2 * R, y = cy + (rng() - 0.5) * 2 * R;
    if (!pointInPoly([x, y], c) || !GEO.onLandOf(id, [x, y]) || Math.hypot(x - cx, y - cy) < 5) continue;
    i++;
    const s = 2.2 + rng() * 1.6;
    if (terrain === 'mountain') svgEl('path', { d: `M${x - s},${y + s * 0.6}L${x},${y - s * 0.8}L${x + s},${y + s * 0.6}`, class: 'dc-mt' }, g);
    else if (terrain === 'forest') svgEl('circle', { cx: x, cy: y, r: s * 0.55, class: 'dc-fr' }, g);
    else if (terrain === 'marsh') svgEl('path', { d: `M${x - s},${y}h${s * 0.8}M${x + s * 0.2},${y + 1.4}h${s * 0.8}`, class: 'dc-ms' }, g);
    else if (terrain === 'hill') svgEl('path', { d: `M${x - s},${y + 1}Q${x},${y - s * 0.9} ${x + s},${y + 1}`, class: 'dc-hl' }, g);
  }
}

const MapView = {
  svg: null, els: {}, borderEls: [], vb: null, dragged: false, k: 1, onZoom: null, focusId: null,
  init(svg, onClick) {
    this.svg = svg;
    this.vb = [...MAP.HOME];
    const defs = svgEl('defs', {}, svg);
    const clip = svgEl('clipPath', { id: 'landClip' }, defs);
    svgEl('path', { d: toPath(GEO.mainland) }, clip);
    svgEl('path', { d: toPath(GEO.jeju) }, clip);
    svgEl('path', { d: toPath(GEO.north) }, svgEl('clipPath', { id: 'landClipN' }, defs));
    const pat = svgEl('pattern', { id: 'hatch', width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    svgEl('rect', { width: 1.2, height: 4, fill: 'rgba(20,10,0,0.45)' }, pat);
    const grad = svgEl('radialGradient', { id: 'sea', cx: '50%', cy: '50%', r: '75%' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#3b6a78' }, grad);
    svgEl('stop', { offset: '100%', 'stop-color': '#1d3c48' }, grad);
    for (const t of ['move', 'attack']) {
      const m = svgEl('marker', { id: 'arr-' + t, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto' }, defs);
      svgEl('path', { d: 'M0,0L10,5L0,10z', fill: t === 'move' ? '#f6e7b0' : '#ff5a3c' }, m);
    }
    svgEl('rect', { x: -1000, y: -1000, width: MAP.W + 2000, height: MAP.H + 2000, fill: 'url(#sea)', class: 'searect' }, svg);
    const fg = svgEl('g', { class: 'foreign' }, svg);
    for (const k in FOREIGN_LL) svgEl('path', { d: toPath(FOREIGN_LL[k].map(p => proj(p[0], p[1]))) }, fg);
    const lbl = (t, lon, lat, cls) => { const p = proj(lon, lat); svgEl('text', { x: p[0], y: p[1], class: cls }, svg).textContent = t; };
    lbl('읍 루', 129.9, 43.8, 'geo-label big'); lbl('선 비', 121.6, 44.2, 'geo-label'); lbl('동 해', 130.6, 39.5, 'sea-label'); lbl('서 해', 124.4, 36.8, 'sea-label');
    lbl('왜', 131.0, 33.5, 'geo-label'); lbl('우산국', 130.87, 37.38, 'geo-label tiny');

    // 땅마다(한반도·만주) 따로 잘라 그린다: 한반도 칸은 압록강 건너로 넘어가지 않는다. 강을 사이에 둔 경계선은 잘리지 않는 층에 그린다
    const wpat = (id, w, h, inner) => { const p = svgEl('pattern', { id, width: w, height: h, patternUnits: 'userSpaceOnUse' }, defs); p.innerHTML = inner; };
    wpat('pFlood', 6, 4, '<rect width="6" height="4" fill="rgba(70,140,190,.38)"/><path d="M0,2Q1.5,0.7 3,2T6,2" fill="none" stroke="#a8d8f0" stroke-width=".5"/>');
    wpat('pDry', 7, 7, '<rect width="7" height="7" fill="rgba(205,165,95,.3)"/><path d="M1,1L3,3L2,5.5M3,3L6,2.2M4.5,5L6.5,6.5" fill="none" stroke="rgba(95,62,30,.65)" stroke-width=".35"/>');
    wpat('pScar', 5, 5, '<rect width="5" height="5" fill="rgba(55,50,45,.22)"/><circle cx="1" cy="1" r=".6" fill="rgba(30,26,22,.6)"/><circle cx="3.5" cy="3.2" r=".45" fill="rgba(30,26,22,.5)"/>');
    const lands = [['landClip', 0], ['landClipN', 1], [null, 2]].map(([cid, g]) => {
      const land = svgEl('g', cid ? { 'clip-path': `url(#${cid})` } : {}, svg);
      // 자연환경(산·숲·습지 문양)은 소유권 색 위에 그려 항상 보이게 한다. 물과 땅의 해는 자연 문양 위, 칸 선 아래
      return { g, base: svgEl('g', {}, land), over: svgEl('g', { class: 'nohit' }, land), terrL: svgEl('g', { class: 'nohit terr' }, land), dec: svgEl('g', { class: 'nohit decor' }, land),
        watL: svgEl('g', { class: 'nohit water' }, land), seaL: svgEl('g', { class: 'nohit seasonal' }, land), cellLines: svgEl('g', { class: 'nohit cell-lines' }, land), bl: svgEl('g', { class: 'nohit' }, land) };
    });
    for (const d of REGIONS) {
      const L = lands[GEO.group[d.id]], dpath = toPath(GEO.poly[d.id]);
      const el = svgEl('path', { d: dpath, class: 'region' }, L.base);
      el.addEventListener('click', ev => { ev.stopPropagation(); if (!this.dragged) onClick(d.id); });
      terrainDecor(d.id, d.terrain, L.dec);
      const ov = svgEl('path', { d: dpath, class: 'ov' }, L.over);
      const hatch = svgEl('path', { d: dpath, fill: 'url(#hatch)', class: 'ov' }, L.over);
      // 세력 범위는 칸 전체가 아니라 취락 주변에만 그린다 (생활권 칸으로 잘라냄)
      const cp = svgEl('clipPath', { id: 'cc_' + d.id }, defs); svgEl('path', { d: dpath }, cp);
      const terr = svgEl('g', { 'clip-path': `url(#cc_${d.id})` }, L.terrL);
      this.els[d.id] = { path: el, ov, hatch, dpath, terr };
      this.els[d.id].wat = svgEl('path', { d: dpath, class: 'wat' }, L.watL);
      // 계절 노동 달력: 1년을 되돌려 보여 줄 때만 쓰는 칸 색조
      this.els[d.id].sea = svgEl('path', { d: dpath, class: 'sea', 'fill-opacity': 0 }, L.seaL);
    }
    for (const e of GEO.edges) {
      const L = lands[e.cross ? 2 : GEO.group[e.a]], d = toLine(e.pts);
      svgEl('path', { d }, L.cellLines);
      this.borderEls.push({ a: e.a, b: e.b, el: svgEl('path', { d, class: 'bd-none' }, L.bl) });
    }
    this.hlLayer = svgEl('g', { class: 'nohit' }, svg);
    svgEl('path', { d: toPath(GEO.mainland), class: 'coast' }, svg);
    svgEl('path', { d: toPath(GEO.jeju), class: 'coast' }, svg);
    svgEl('path', { d: toPath(GEO.north), class: 'coast' }, svg);
    const rv = svgEl('g', { class: 'nohit rivers' }, svg);
    // 강은 구간마다 따로 그린다: 강가의 삶(인구·농지·교역)과 그해의 물에 따라 굵기가 달라진다
    this.riverSegs = [];
    RIVERS_LL.forEach(r => { const pts = r.pts.map(p => proj(p[0], p[1])), n = pts.length - 1;
      for (let i = 0; i < n; i++) {
        const el = svgEl('path', { d: toLine(noisyLine(pts[i], pts[i + 1], 0.15, 2, seededRng(r.name + i))), class: r.border ? 'river wide' : 'river' }, rv);
        const mid = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
        const cells = REGIONS.map(d => [d.id, Math.hypot(GEO.center[d.id][0] - mid[0], GEO.center[d.id][1] - mid[1])]).sort((a, b) => a[1] - b[1]).slice(0, 3);
        this.riverSegs.push({ el, river: r.name, border: !!r.border, ws: WATERSHED_OF[r.name], cells: cells.map(c => c[0]), wts: cells.map(c => 1 / (1 + c[1] / 20)), down: n > 1 ? i / (n - 1) : 1 });
      } });
    const mt = svgEl('g', { class: 'nohit mts' }, svg);
    svgEl('path', { d: toLine(RIDGE_LL.map(p => proj(p[0], p[1]))), class: 'ridge' }, mt);
    RANGES_LL.forEach(r => svgEl('path', { d: toLine(r.map(p => proj(p[0], p[1]))), class: 'ridge thin' }, mt));
    PEAKS.forEach(([n, lon, lat]) => { const [x, y] = proj(lon, lat); svgEl('path', { d: `M${x - 4},${y + 3}L${x},${y - 4}L${x + 4},${y + 3}Z`, class: 'peak' }, mt); });
    // 고개(산줄기를 넘는 경계) 표시
    const ps = svgEl('g', { class: 'nohit passes' }, svg);
    for (const e of GEO.edges) if (NATURE.passEdge[e.a + '|' + e.b]) { const m = e.pts[Math.floor(e.pts.length / 2)]; svgEl('path', { d: `M${m[0] - 1.5},${m[1] + 0.8}L${m[0]},${m[1] - 0.9}L${m[0] + 1.5},${m[1] + 0.8}`, class: 'pass' }, ps); }
    // 지역(프로빈스) 이름: 경계선 없이 옛 지도처럼 크고 흐린 글자로 강줄기·분지 방향을 따라 쓴다
    // 지역의 무게중심이 옮겨 간 궤적 (지역 보기에서만)
    this.trailLayer = svgEl('g', { class: 'nohit provtrail' }, svg);
    this.provLayer = svgEl('g', { class: 'nohit provnames' }, svg);
    this.provEls = {};
    if (typeof PROVINCES !== 'undefined') for (const p of PROVINCES) {
      const gm = provinceLabelGeom(p.id);
      const t = svgEl('text', { x: gm.x.toFixed(1), y: gm.y.toFixed(1), class: 'provname k-' + p.kind, transform: `rotate(${gm.ang.toFixed(1)} ${gm.x.toFixed(1)} ${gm.y.toFixed(1)})`, 'font-size': gm.size.toFixed(1) }, this.provLayer);
      t.textContent = p.name; this.provEls[p.id] = t;
    }
    // 취락의 생애: 모촌-자촌 계보 실, 이주 예고 화살표
    this.lifeLayer = svgEl('g', { class: 'nohit lifelayer' }, svg);
    const mk = svgEl('marker', { id: 'migHead', viewBox: '0 0 6 6', refX: 4, refY: 3, markerWidth: 4, markerHeight: 4, orient: 'auto' }, defs);
    svgEl('path', { d: 'M0,0.6L5.4,3L0,5.4Z', class: 'mighead' }, mk);
    const th = svgEl('marker', { id: 'trailHead', viewBox: '0 0 6 6', refX: 3, refY: 3, markerWidth: 3.5, markerHeight: 3.5, orient: 'auto' }, defs);
    svgEl('path', { d: 'M0,0.8L5.2,3L0,5.2Z', class: 'trailhead' }, th);
    this.pathLayer = svgEl('g', { class: 'nohit' }, svg);
    const vilL = svgEl('g', { class: 'nohit vils' }, svg);
    for (const d of REGIONS) this.els[d.id].vg = svgEl('g', {}, vilL);
    const lab = svgEl('g', { class: 'labels' }, svg);
    for (const d of REGIONS) {
      const [x, y] = GEO.center[d.id];
      const g = svgEl('g', { class: 'nohit' }, lab);
      const icon = svgEl('g', { class: 'ic' }, g);
      const name = svgEl('text', { x, y: y - 5, class: d.wild ? 'wname' : 'rname' }, g); name.textContent = d.name;
      const pol = svgEl('text', { x, y: y + 9, class: 'rpol' }, g);
      Object.assign(this.els[d.id], { g, icon, name, pol });
    }
    this.armyLayer = svgEl('g', { class: 'armies' }, svg);
    this.enablePanZoom();
    this.apply();
  },
  apply() {
    this.svg.setAttribute('viewBox', this.vb.map(v => v.toFixed(1)).join(' '));
    const r = this.svg.getBoundingClientRect();
    const scale = r.width ? Math.min(r.width / this.vb[2], r.height / this.vb[3]) : 1;
    const fs = Math.max(3.2, Math.min(9, 11 / scale));
    this.k = fs / 7;
    this.svg.style.setProperty('--fs', fs + 'px');
    for (const d of REGIONS) {
      const big = Math.sqrt(GEO.area[d.id]) * scale;
      const e = this.els[d.id];
      e.name.style.display = (d.wild ? big > 70 : big > 26) || d.id === this.focusId ? '' : 'none';
      e.pol.style.display = big > 55 ? '' : 'none';
    }
    const ik = Math.max(0.45, Math.min(1.3, this.k));
    for (const d of REGIONS) { const [x, y] = GEO.center[d.id], e = this.els[d.id]; e.icon.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${ik.toFixed(3)})`); e.name.setAttribute('y', (y - 2 - 4 * ik).toFixed(1)); e.pol.setAttribute('y', (y + 4 + 4 * ik).toFixed(1)); }
    // 지역 이름은 멀리서 볼 때 보이고, 가까이 가면 취락 이름에 자리를 내준다 (지역 보기에서는 늘 보인다)
    this.svg.classList.toggle('z-near', scale > 1.5);
    if (this.provLayer) { const far = clamp((2.6 - scale) / 1.4, 0, 1); this.provLayer.style.opacity = this.provAlways ? 1 : far; }
    if (typeof PIX !== 'undefined' && PIX.canvas) PIX.place(this.vb, this.svg.getBoundingClientRect());
    if (this.onZoom) this.onZoom();
  },
  focus(id, w = 260) {
    const [x, y] = GEO.center[id];
    const r = this.svg.getBoundingClientRect(), h = w * (r.height / Math.max(1, r.width));
    this.vb = [x - w / 2, y - h / 2, w, h];
    this.apply();
  },
  reset() { this.vb = [0, 0, MAP.W, MAP.H]; this.apply(); },
  home() { this.vb = [...MAP.HOME]; this.apply(); }, // 처음 화면: 한반도 중심 (북쪽 만주는 스크롤·확대로 본다)
  enablePanZoom() {
    const svg = this.svg;
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const r = svg.getBoundingClientRect(), [x, y, w, h] = this.vb;
      const k = e.deltaY > 0 ? 1.18 : 1 / 1.18;
      const nw = Math.min(MAP.W * 1.5, Math.max(80, w * k)), kk = nw / w;
      const scale = Math.min(r.width / w, r.height / h);
      const ox = (r.width - w * scale) / 2, oy = (r.height - h * scale) / 2;
      const mx = x + (e.clientX - r.left - ox) / scale, my = y + (e.clientY - r.top - oy) / scale;
      this.vb = [mx - (mx - x) * kk, my - (my - y) * kk, nw, h * kk];
      this.apply();
    }, { passive: false });
    let st = null;
    svg.addEventListener('mousedown', e => { st = { x: e.clientX, y: e.clientY, vb: [...this.vb] }; this.dragged = false; });
    window.addEventListener('mousemove', e => {
      if (!st) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.dragged = true;
      if (!this.dragged) return;
      const r = svg.getBoundingClientRect(), scale = Math.min(r.width / st.vb[2], r.height / st.vb[3]);
      this.vb = [st.vb[0] - dx / scale, st.vb[1] - dy / scale, st.vb[2], st.vb[3]];
      this.apply();
    });
    window.addEventListener('mouseup', () => { st = null; setTimeout(() => this.dragged = false, 0); });
    window.addEventListener('resize', () => this.apply());
  },
};
function starPath(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ',' + (cy + q * Math.sin(a)).toFixed(1); }
  return d + 'Z';
}
