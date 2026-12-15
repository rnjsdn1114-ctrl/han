// ===== 한반도 지도: 지리 데이터 · 보로노이 지역 분할 · SVG 렌더링 =====
// 지역 데이터(REGIONS)는 data.js에 있고, 이 파일은 좌표로부터 경계와 인접 관계를 계산해 그린다.
const MAP = { LON0: 123.6, LAT0: 43.3, K: 100, COS: Math.cos(38 * Math.PI / 180) };
MAP.W = (132.0 - MAP.LON0) * MAP.K * MAP.COS;
MAP.H = (MAP.LAT0 - 33.0) * MAP.K;
function proj(lon, lat) { return [(lon - MAP.LON0) * MAP.K * MAP.COS, (MAP.LAT0 - lat) * MAP.K]; }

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

// 주변국 (장식)
const FOREIGN_LL = {
  china: [[123.6, 39.55], [124.1, 39.8], [124.3, 39.95], ...MAINLAND_LL.slice(1, 19), [130.75, 42.42], [130.6, 42.7], [130.5, 43.3], [123.6, 43.3]],
  russia: [[130.7, 42.3], [130.75, 42.42], [130.6, 42.7], [130.5, 43.3], [132.0, 43.3], [132.0, 43.1], [131.5, 42.9], [131.2, 42.6], [130.9, 42.55]],
  kyushu: [[129.55, 33.0], [129.7, 33.3], [129.85, 33.55], [130.2, 33.65], [130.5, 33.9], [130.9, 33.95], [131.0, 34.0], [131.5, 34.45], [132.0, 34.6], [132.0, 33.0]],
  tsushima: ellipseLL(129.33, 34.45, 0.1, 0.28, 16),
  ulleung: ellipseLL(130.87, 37.5, 0.07, 0.05, 10),
  dokdo: ellipseLL(131.87, 37.24, 0.025, 0.02, 8),
};

const RIVERS_LL = [
  { name: '압록강', pts: MAINLAND_LL.slice(0, 11) },
  { name: '두만강', pts: MAINLAND_LL.slice(11, 19) },
  { name: '대동강', pts: [[126.9, 39.75], [126.4, 39.35], [125.75, 39.03], [125.4, 38.8], [125.25, 38.72]] },
  { name: '청천강', pts: [[126.8, 40.35], [126.3, 40.0], [125.9, 39.75], [125.55, 39.6], [125.3, 39.55]] },
  { name: '한강', pts: [[128.4, 37.15], [128.0, 37.3], [127.5, 37.5], [127.3, 37.53], [126.98, 37.53], [126.8, 37.62], [126.6, 37.73]] },
  { name: '임진강', pts: [[127.3, 38.6], [127.0, 38.1], [126.75, 37.85], [126.62, 37.75]] },
  { name: '금강', pts: [[127.5, 35.85], [127.55, 36.3], [127.35, 36.45], [127.0, 36.3], [126.75, 36.02]] },
  { name: '낙동강', pts: [[128.75, 37.0], [128.5, 36.6], [128.35, 36.3], [128.45, 35.85], [128.45, 35.45], [128.75, 35.35], [128.95, 35.12]] },
  { name: '영산강', pts: [[126.95, 35.32], [126.7, 35.05], [126.45, 34.82]] },
];
// 백두대간
const RIDGE_LL = [[128.08, 41.95], [128.0, 41.3], [127.6, 40.6], [127.15, 40.0], [127.2, 39.5], [127.4, 39.0], [127.9, 38.7], [128.3, 38.25], [128.6, 37.8], [128.85, 37.3], [128.65, 36.95], [128.2, 36.75], [127.85, 36.3], [127.7, 35.85], [127.72, 35.35]];
const PEAKS = [
  ['백두산', 128.08, 42.0], ['금강산', 128.1, 38.6], ['설악산', 128.46, 38.12], ['태백산', 128.92, 37.1], ['지리산', 127.73, 35.33], ['한라산', 126.53, 33.36], ['낭림산', 126.9, 40.4],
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
const toPath = pts => 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
const toLine = pts => 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');


// ---------- 지역 기하 생성 ----------
const GEO = (() => {
  const mainland = MAINLAND_LL.map(p => proj(p[0], p[1]));
  const jeju = JEJU_LL.map(p => proj(p[0], p[1]));
  const onLand = p => pointInPoly(p, mainland) || pointInPoly(p, jeju);
  const ids = REGIONS.map(d => d.id);
  const seeds = REGIONS.map(d => proj(d.lon, d.lat));
  const box = [[0, 0], [MAP.W, 0], [MAP.W, MAP.H], [0, MAP.H]];
  const cells = seeds.map((s, i) => { let poly = box; seeds.forEach((o, j) => { if (i !== j) poly = clipHalf(poly, s, o); }); return poly; });
  const adj = {}; ids.forEach(id => adj[id] = new Set());
  const edges = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = seeds[i], b = seeds[j];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[0] - a[0], ny = b[1] - a[1], nl = Math.hypot(nx, ny);
    const onB = cells[i].filter(p => Math.abs(((p[0] - mx) * nx + (p[1] - my) * ny) / nl) < 0.05);
    if (onB.length < 2) continue;
    let best = [onB[0], onB[1]], bd = 0;
    for (const p of onB) for (const q of onB) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > bd) { bd = d; best = [p, q]; } }
    if (bd < 0.5) continue;
    edges.push({ a: ids[i], b: ids[j], seg: best });
    let land = false;
    for (let k = 0; k <= 16 && !land; k++) {
      const t = k / 16, p = [best[0][0] + (best[1][0] - best[0][0]) * t, best[0][1] + (best[1][1] - best[0][1]) * t];
      if (onLand(p)) land = true;
    }
    if (land) { adj[ids[i]].add(ids[j]); adj[ids[j]].add(ids[i]); }
  }
  EXTRA_ADJ.forEach(([a, b]) => { adj[a].add(b); adj[b].add(a); });
  // 육지 안의 셀 면적 근사 (라벨 표시 판단용)
  const area = {};
  ids.forEach((id, i) => {
    const c = cells[i]; let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    c.forEach(p => { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
    let inside = 0, n = 0;
    for (let x = minx; x <= maxx; x += 3) for (let y = miny; y <= maxy; y += 3) { n++; if (pointInPoly([x, y], c) && onLand([x, y])) inside++; }
    area[id] = inside * 9;
  });
  const center = {}, cell = {}, adjArr = {};
  ids.forEach((id, i) => { center[id] = seeds[i]; cell[id] = cells[i]; adjArr[id] = [...adj[id]]; });
  return { mainland, jeju, center, cell, adj: adjArr, edges, area };
})();

// ---------- SVG ----------
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

const MapView = {
  svg: null, els: {}, borderEls: [], vb: null, dragged: false,
  init(svg, onClick) {
    this.svg = svg;
    this.vb = [0, 0, MAP.W, MAP.H];
    const defs = svgEl('defs', {}, svg);
    const clip = svgEl('clipPath', { id: 'landClip' }, defs);
    svgEl('path', { d: toPath(GEO.mainland) }, clip);
    svgEl('path', { d: toPath(GEO.jeju) }, clip);
    const pat = svgEl('pattern', { id: 'hatch', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    svgEl('rect', { width: 1.6, height: 5, fill: 'rgba(0,0,0,0.3)' }, pat);
    const grad = svgEl('radialGradient', { id: 'sea', cx: '50%', cy: '50%', r: '75%' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#3b6a78' }, grad);
    svgEl('stop', { offset: '100%', 'stop-color': '#1d3c48' }, grad);
    for (const t of ['move', 'attack']) {
      const m = svgEl('marker', { id: 'arr-' + t, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto' }, defs);
      svgEl('path', { d: 'M0,0L10,5L0,10z', fill: t === 'move' ? '#f6e7b0' : '#ff5a3c' }, m);
    }
    svgEl('rect', { x: -1000, y: -1000, width: MAP.W + 2000, height: MAP.H + 2000, fill: 'url(#sea)' }, svg);
    const fg = svgEl('g', { class: 'foreign' }, svg);
    for (const k in FOREIGN_LL) svgEl('path', { d: toPath(FOREIGN_LL[k].map(p => proj(p[0], p[1]))) }, fg);
    const lbl = (t, lon, lat, cls) => { const p = proj(lon, lat); svgEl('text', { x: p[0], y: p[1], class: cls }, svg).textContent = t; };
    lbl('요 동', 125.4, 42.5, 'geo-label big'); lbl('동 해', 130.6, 39.5, 'sea-label'); lbl('서 해', 124.4, 36.8, 'sea-label');
    lbl('왜', 131.0, 33.5, 'geo-label'); lbl('우산국', 130.87, 37.38, 'geo-label tiny');

    const rg = svgEl('g', { 'clip-path': 'url(#landClip)' }, svg);
    for (const d of REGIONS) {
      const el = svgEl('path', { d: toPath(GEO.cell[d.id]), class: 'region' }, rg);
      el.addEventListener('click', ev => { ev.stopPropagation(); if (!this.dragged) onClick(d.id); });
      const hatch = svgEl('path', { d: toPath(GEO.cell[d.id]), fill: 'url(#hatch)', class: 'nohit' }, rg);
      this.els[d.id] = { path: el, hatch };
    }
    const bl = svgEl('g', { 'clip-path': 'url(#landClip)', class: 'nohit' }, svg);
    for (const e of GEO.edges) this.borderEls.push({ a: e.a, b: e.b, el: svgEl('line', { x1: e.seg[0][0], y1: e.seg[0][1], x2: e.seg[1][0], y2: e.seg[1][1] }, bl) });
    svgEl('path', { d: toPath(GEO.mainland), class: 'coast' }, svg);
    svgEl('path', { d: toPath(GEO.jeju), class: 'coast' }, svg);
    const rv = svgEl('g', { class: 'nohit' }, svg);
    RIVERS_LL.forEach((r, i) => svgEl('path', { d: toLine(r.pts.map(p => proj(p[0], p[1]))), class: i < 2 ? 'river wide' : 'river' }, rv));
    const mt = svgEl('g', { class: 'nohit' }, svg);
    svgEl('path', { d: toLine(RIDGE_LL.map(p => proj(p[0], p[1]))), class: 'ridge' }, mt);
    PEAKS.forEach(([n, lon, lat]) => {
      const [x, y] = proj(lon, lat);
      svgEl('path', { d: `M${x - 5},${y + 4}L${x},${y - 5}L${x + 5},${y + 4}Z`, class: 'peak' }, mt);
    });
    this.orderLayer = svgEl('g', { class: 'nohit' }, svg);
    const lab = svgEl('g', { class: 'nohit labels' }, svg);
    for (const d of REGIONS) {
      const [x, y] = GEO.center[d.id];
      const g = svgEl('g', {}, lab);
      const star = svgEl('path', { d: starPath(x, y, 4.5, 2), class: 'cap-star' }, g);
      const dot = svgEl('circle', { cx: x, cy: y, r: 1.6, class: 'city' }, g);
      const name = svgEl('text', { x, y: y - 4, class: 'rname' }, g); name.textContent = d.name;
      const pol = svgEl('text', { x, y: y + 8, class: 'rpol' }, g);
      const troop = svgEl('text', { x, y: y + 15, class: 'rtroop' }, g);
      Object.assign(this.els[d.id], { g, star, dot, name, pol, troop });
    }
    this.enablePanZoom();
    this.apply();
  },
  apply() {
    this.svg.setAttribute('viewBox', this.vb.map(v => v.toFixed(1)).join(' '));
    // 확대 수준에 따라 라벨 크기·표시 조정
    const r = this.svg.getBoundingClientRect();
    const scale = r.width ? Math.min(r.width / this.vb[2], r.height / this.vb[3]) : 1;
    const fs = Math.max(3.2, Math.min(9, 11 / scale));
    this.svg.style.setProperty('--fs', fs + 'px');
    for (const d of REGIONS) {
      const big = Math.sqrt(GEO.area[d.id]) * scale;
      const e = this.els[d.id];
      e.name.style.display = big > 26 || d.id === this.focusId ? '' : 'none';
      e.pol.style.display = big > 60 ? '' : 'none';
      e.troop.style.display = big > 45 ? '' : 'none';
    }
  },
  focus(id, w = 260) {
    const [x, y] = GEO.center[id];
    const r = this.svg.getBoundingClientRect(), h = w * (r.height / Math.max(1, r.width));
    this.vb = [x - w / 2, y - h / 2, w, h];
    this.apply();
  },
  reset() { this.vb = [0, 0, MAP.W, MAP.H]; this.apply(); },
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
