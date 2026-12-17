// ===== 지리 데이터 · 기하 유틸 · 규칙용 고도장 (TERRAIN_FIELD) =====
// 규칙(헤드리스)과 그림 지도가 같이 쓴다. index.html에서 data.js 다음, geo.js 앞. 화면(document)을 쓰지 않는다.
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


// ---------- 땅 (해안선을 거칠게 만든 다각형과 땅 판정) ----------
// 계산은 예전 지도 좌표(경도 123.6·위도 43.3 기준, P0)에서 하고 끝에 옮긴다: 해안선 잡음 곡선이 예전과 똑같이 나온다
const LAND = (() => {
  const P0 = (lon, lat) => [(lon - 123.6) * MAP.K * MAP.COS, (43.3 - lat) * MAP.K], OFF = proj(123.6, 43.3);
  const mv = p => [p[0] + OFF[0], p[1] + OFF[1]], mvA = a => a.map(mv);
  const mainlandRaw = MAINLAND_LL.map(p => P0(p[0], p[1]));
  const jejuRaw = JEJU_LL.map(p => P0(p[0], p[1]));
  // 만주: 남쪽 경계는 압록강 구간(한반도 해안선 0~10번 점)을 거꾸로 따라간다
  const northRaw = [...MAINLAND_LL.slice(0, YALU_N).reverse(), ...NORTH_LL.slice().reverse()].map(p => P0(p[0], p[1]));
  // 해안선도 약간 불규칙하게 (starts: 각 원래 꼭짓점이 결과에서 시작하는 자리)
  const roughen = (poly, key, starts) => { const out = []; for (let i = 0; i < poly.length; i++) { if (starts) starts.push(out.length); const seg = noisyLine(poly[i], poly[(i + 1) % poly.length], 0.12, 2, seededRng(key + i)); out.push(...seg.slice(0, -1)); } return out; };
  const st = [], mainland = roughen(mainlandRaw, 'coast', st);
  // 만주 땅: 거칠게 만든 압록강 구간을 그대로 공유해 두 땅이 빈틈 없이 맞닿는다
  const yaluR = mainland.slice(0, st[YALU_N - 1] + 1);
  const tail = [MAINLAND_LL[0], ...NORTH_LL.slice().reverse(), MAINLAND_LL[YALU_N - 1]].map(p => P0(p[0], p[1])), tailR = [];
  for (let i = 0; i < tail.length - 1; i++) tailR.push(...noisyLine(tail[i], tail[i + 1], 0.12, 2, seededRng('ncoast' + i)).slice(0, -1));
  const north = [...yaluR.slice().reverse(), ...tailR.slice(1)];
  // 땅 판정(지금 지도 좌표). 판정은 거칠게 만들기 전 다각형으로 한다 (예전과 같음)
  const mlF = mvA(mainlandRaw), jjF = mvA(jejuRaw), nF = mvA(northRaw);
  const onLandK = p => pointInPoly(p, mlF) || pointInPoly(p, jjF), onLandN = p => pointInPoly(p, nF);
  return { P0, OFF, mv, mvA, mainlandRaw, jejuRaw, northRaw, mainland: mvA(mainland), jeju: mvA(jejuRaw), north: mvA(north), polyK: [mlF, jjF], polyN: [nF], onLandK, onLandN };
})();

// ---------- 잡음·거리 함수 (규칙과 그림 지도가 같이 쓴다) ----------
const TN = (() => {
  const Math = globalThis.Math && { imul: globalThis.Math.imul, floor: globalThis.Math.floor, abs: globalThis.Math.abs, sqrt: globalThis.Math.sqrt, min: globalThis.Math.min }; // vm 안에서 전역 조회가 느려 지역으로 잡아 둔다
  const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1013904223) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const fbm = (x, y, s, o = 4) => { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i * 31); n += a; a *= 0.5; f *= 2.03; } return t / n; };
  const ridged = (x, y, s, o = 4) => { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += a * (1 - Math.abs(2 * vnoise(x * f, y * f, s + i * 37) - 1)); n += a; a *= 0.5; f *= 2.1; } return t / n; };
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + t * dx - px, y = ay + t * dy - py; return Math.sqrt(x * x + y * y); };
  const lineDist = (px, py, pts) => { let m = 1e9; for (let k = 0; k < pts.length - 1; k++) m = Math.min(m, segDist(px, py, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1])); return m; };
  return { hash, vnoise, fbm, ridged, clamp01, sstep, segDist, lineDist };
})();

// 강줄기의 실제 곡선 (그림 지도·SVG와 같은 잡음 곡선). 상류는 가늘고 하류로 갈수록 넓다
const RIVER_POLYS = (() => {
  const out = [];
  RIVERS_LL.forEach((r, ri) => { const pts = r.pts.map(p => proj(p[0], p[1])), n = pts.length - 1;
    for (let i = 0; i < n; i++) out.push({ pts: noisyLine(pts[i], pts[i + 1], 0.15, 2, seededRng(r.name + i)), w: r.border ? 1.6 : 0.55 + 1.0 * (n > 1 ? i / (n - 1) : 1), name: r.name, ri, border: !!r.border }); });
  return out;
})();

// ---------- 규칙용 굵은 격자 고도장 ----------
// 칸 나누기보다 먼저 만든다: 취락 지형 힌트는 칸 다각형이 아니라 취락 점(REGIONS 좌표·terrain)의 거리 가중으로만 계산한다 (순환 없음)
// 격자 (i, j)의 점 = (i·GS, j·GS). 그림 지도의 굵은 격자(텍셀 4개 = 2단위)와 같은 간격이라 그림이 예전과 거의 같다
const TERR_E = { mountain: 0.92, forest: 0.5, hill: 0.52, plain: 0.12, river: 0.06, coast: 0.12, marsh: 0.04 };
const TERR_F = { mountain: 0.6, forest: 1, hill: 0.62, plain: 0.12, river: 0.06, coast: 0.14, marsh: 0.08 };
const TERRAIN_FIELD = (() => {
  const Math = Object.fromEntries(['floor', 'ceil', 'round', 'min', 'max', 'exp', 'hypot', 'sqrt', 'abs', 'pow', 'SQRT2'].map(k => [k, globalThis.Math[k]])); // vm 안에서 전역 조회가 느려 지역으로 잡아 둔다
  const { fbm, clamp01, sstep, segDist, lineDist } = TN;
  const GS = 2, GW = Math.ceil(MAP.W / GS) + 2, GH = Math.ceil(MAP.H / GS) + 2, N = GW * GH;
  // 땅 표시: 0 한반도(제주 포함) 1 만주 -1 바다. 다각형을 줄마다 훑어 칠한다
  const grp = new Int8Array(N).fill(-1);
  const scan = (poly, val) => {
    for (let j = 0; j < GH; j++) { const y = j * GS, xs = [];
      for (let k = 0, m = poly.length - 1; k < poly.length; m = k++) { const a = poly[m], b = poly[k]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((p, q) => p - q);
      for (let t = 0; t + 1 < xs.length; t += 2) for (let i = Math.max(0, Math.ceil(xs[t] / GS)); i <= Math.min(GW - 1, Math.floor(xs[t + 1] / GS)); i++) grp[j * GW + i] = val; }
  };
  LAND.polyN.forEach(p => scan(p, 1)); LAND.polyK.forEach(p => scan(p, 0));   // 압록강 위 격자는 한반도 쪽이 먼저 (예전 onLandK 우선과 같음)
  // 체스판 거리 변환 (초깃값을 받아 바깥으로 퍼뜨린다, 단위: 지도 단위). lab이 있으면 가장 가까운 출처 번호도 같이 옮긴다
  const chamfer = (d, lab) => {
    const a = GS, b = GS * Math.SQRT2;
    const relax = (i, k, c) => { if (d[k] + c < d[i]) { d[i] = d[k] + c; if (lab) lab[i] = lab[k]; } };
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x;
      if (x > 0) relax(i, i - 1, a); if (y > 0) { relax(i, i - GW, a); if (x > 0) relax(i, i - GW - 1, b); if (x < GW - 1) relax(i, i - GW + 1, b); } }
    for (let y = GH - 1; y >= 0; y--) for (let x = GW - 1; x >= 0; x--) { const i = y * GW + x;
      if (x < GW - 1) relax(i, i + 1, a); if (y < GH - 1) { relax(i, i + GW, a); if (x < GW - 1) relax(i, i + GW + 1, b); if (x > 0) relax(i, i + GW - 1, b); } }
  };
  // 해안까지 거리: 땅 격자는 바다까지, 바다 격자는 땅까지
  const coastD = new Float32Array(N), seaToLand = new Float32Array(N);
  for (let i = 0; i < N; i++) { coastD[i] = grp[i] < 0 ? 0 : 1e9; seaToLand[i] = grp[i] < 0 ? 1e9 : 0; }
  chamfer(coastD); chamfer(seaToLand);
  // 강까지 거리: 강 곡선 가까이(RB 안)는 정확히, 그 밖은 거리 변환으로. rivN = 가장 가까운 강(RIVERS_LL 번호), rivW = 그 구간의 강 폭
  const RB = 24, rivD = new Float32Array(N).fill(1e9), rivN = new Int16Array(N).fill(-1), rivSeg = new Int16Array(N).fill(-1);
  RIVER_POLYS.forEach((rp, si) => { const P = rp.pts;
    for (let k = 0; k < P.length - 1; k++) { const [ax, ay] = P[k], [bx, by] = P[k + 1];
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RB) / GS)), i1 = Math.min(GW - 1, Math.ceil((Math.max(ax, bx) + RB) / GS));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - RB) / GS)), j1 = Math.min(GH - 1, Math.ceil((Math.max(ay, by) + RB) / GS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = segDist(i * GS, j * GS, ax, ay, bx, by), q = j * GW + i; if (d < rivD[q]) { rivD[q] = d; rivSeg[q] = si; } } } });
  for (let i = 0; i < N; i++) if (rivD[i] > RB) { rivD[i] = 1e9; rivSeg[i] = -1; }
  chamfer(rivD, rivSeg);
  for (let i = 0; i < N; i++) if (rivSeg[i] >= 0) rivN[i] = RIVER_POLYS[rivSeg[i]].ri;
  // 고도 성분
  const seeds = REGIONS.map(d => proj(d.lon, d.lat)), terr = REGIONS.map(d => d.terrain);
  const ridge = RIDGE_LL.map(p => proj(p[0], p[1])), ranges = RANGES_LL.map(r => r.map(p => proj(p[0], p[1]))), peaks = PEAKS.map(p => [p[0], ...proj(p[1], p[2])]);
  const base = new Float32Array(N), elev = new Float32Array(N), forestW = new Float32Array(N), marshW = new Float32Array(N), cold = new Float32Array(N), wet = new Float32Array(N);
  // 가까운 4곳 찾기: 덩이(BK단위 정사각형)마다 후보를 미리 추린다. 덩이 안의 점이면 4번째로 가까운 거리는 (중심의 4번째 거리 + 반대각선)을 넘지 않으므로
  // 후보 = 중심에서 (4번째 거리 + 대각선) 안의 취락. 결과는 전수 탐색과 같다
  const BK = 24, bx0 = -40, by0 = -40, bw = Math.ceil((MAP.W + 80) / BK), bh = Math.ceil((MAP.H + 80) / BK), cand = new Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const cx = bx0 + (bx + 0.5) * BK, cy = by0 + (by + 0.5) * BK, ds = seeds.map((s, k) => Math.hypot(s[0] - cx, s[1] - cy)), d4 = ds.slice().sort((p, q) => p - q)[3];
    cand[by * bw + bx] = ds.map((d, k) => d <= d4 + BK * Math.SQRT2 ? k : -1).filter(k => k >= 0);
  }
  const nb = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const near4 = (wx, wy) => {
    const bx = Math.min(bw - 1, Math.max(0, Math.floor((wx - bx0) / BK))), by = Math.min(bh - 1, Math.max(0, Math.floor((wy - by0) / BK)));
    let n = 0;
    for (const k of cand[by * bw + bx]) { const dx = seeds[k][0] - wx, dy = seeds[k][1] - wy, d = dx * dx + dy * dy;
      if (n < 4) { let t = n++; while (t > 0 && nb[t - 1][0] > d) { nb[t][0] = nb[t - 1][0]; nb[t][1] = nb[t - 1][1]; t--; } nb[t][0] = d; nb[t][1] = k; }
      else if (d < nb[3][0]) { let t = 3; while (t > 0 && nb[t - 1][0] > d) { nb[t][0] = nb[t - 1][0]; nb[t][1] = nb[t - 1][1]; t--; } nb[t][0] = d; nb[t][1] = k; } }
    return nb;
  };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const q = j * GW + i; if (grp[q] < 0 && seaToLand[q] > 8) { elev[q] = -1; continue; }   // 먼 바다는 계산하지 않는다
    const x = i * GS, y = j * GS;
    const wx = x + (fbm(x / 45, y / 45, 11) - 0.5) * 34, wy = y + (fbm(x / 45, y / 45, 23) - 0.5) * 34;
    let sw = 0, e = 0, f = 0, m = 0;
    for (const [d, k] of near4(wx, wy)) { const w = 1 / Math.pow(d + 40, 1.6); sw += w; e += w * TERR_E[terr[k]]; f += w * TERR_F[terr[k]]; m += w * (terr[k] === 'marsh' ? 1 : terr[k] === 'coast' || terr[k] === 'river' ? 0.25 : 0); }
    e /= sw; f /= sw; m /= sw;
    let rg = 0.42 * Math.exp(-((lineDist(x, y, ridge) / 26) ** 2));
    for (const rr of ranges) rg = Math.max(rg, 0.26 * Math.exp(-((lineDist(x, y, rr) / 14) ** 2)));
    for (const [nm, px, py] of peaks) { const d = Math.hypot(x - px, y - py), big = nm === '한라산' || nm === '백두산'; rg += (big ? 0.55 : 0.3) * Math.exp(-((d / (big ? 9 : 8)) ** 2)); }
    base[q] = 0.62 * e + rg + 0.16 * (fbm(x / 30, y / 30, 5) - 0.5) - 0.12 * Math.exp(-rivD[q] / 9);
    forestW[q] = f; marshW[q] = m;
    cold[q] = clamp01((y - MAP.HOME[1] - 120) / 700);                         // 0 = 북쪽(추움) … 1 = 남쪽
    if (grp[q] < 0) { elev[q] = -1; continue; }
    // 산지에는 그림 지도와 같은 능선 잡음(ridged)을 더한다: 산 속에 마루와 골이 생겨 칸 경계가 마루를 따라갈 수 있다
    const mtn = sstep(0.35, 0.7, base[q]);
    const ev = (base[q] + 0.2 * mtn * (TN.ridged(x / 11, y / 11, 7) - 0.55)) * (0.3 + 0.7 * sstep(0, 7, coastD[q]));   // 해안 가까이는 낮게 (그림 지도와 같은 감쇠)
    elev[q] = ev;
    // 습지 성향: 습지 취락의 힌트 + 낮은 강가 + 낮은 해안(갯벌)
    const low = 1 - sstep(0.12, 0.4, ev);
    wet[q] = clamp01(0.8 * m + 0.55 * low * Math.exp(-rivD[q] / 5) + 0.35 * low * Math.exp(-coastD[q] / 4));
  }
  // 점 → 격자 번호, 쌍선형 보간 (바깥은 가장자리 값)
  const idx = (x, y) => { const i = Math.round(x / GS), j = Math.round(y / GS); return (i < 0 || j < 0 || i >= GW || j >= GH) ? -1 : j * GW + i; };
  const bil = (arr, x, y) => { let fx = x / GS, fy = y / GS; fx = fx < 0 ? 0 : fx > GW - 1.001 ? GW - 1.001 : fx; fy = fy < 0 ? 0 : fy > GH - 1.001 ? GH - 1.001 : fy;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, j = y0 * GW + x0;
    return (arr[j] * (1 - tx) + arr[j + 1] * tx) * (1 - ty) + (arr[j + GW] * (1 - tx) + arr[j + GW + 1] * tx) * ty; };
  return { GS, GW, GH, N, grp, elev, base, rivD, rivN, rivSeg, wet, coastD, seaToLand, forestW, marshW, cold, idx, bil };
})();
