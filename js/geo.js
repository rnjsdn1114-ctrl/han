// ===== 한반도 지도: 보로노이 지역 분할 · 자연환경 · SVG 렌더링 =====
// 지리 데이터·기하 유틸·고도장은 terrain.js에 있다. 지역 데이터(REGIONS)는 data.js.
// ---------- 지역 기하 생성: 자연경계 칸 (비용 거리 보로노이) ----------
// 고도장(TERRAIN_FIELD) 격자 위에서 모든 취락을 동시에 출발점으로 두고(다중 출발 다익스트라) 땅 격자마다 가장 적은 비용으로 닿는 취락의 칸에 넣는다.
// 높은 땅·가파른 비탈·강을 건너는 걸음이 비싸므로 양쪽에서 오르는 비용이 능선 마루에서 만나고, 경계가 강줄기에 붙는다 (docs/DESIGN_natural_borders.md)
// 출발값. 바꾸면 칸·인접이 달라진다 (tools/test_geo.js, docs/NATBORDER_diff.md로 확인)
const NB_COST = {
  elev: 12,      // a: 고도 1당 걸음 비용 (+1이 평지 기본)
  slope: 20,     // b: 경사(고도 차/거리) 1당 걸음 비용
  river: 15,     // c: 강 띠 격자로 들어가는 걸음마다 더하는 비용
  riverBand: 1.8, // 강 띠 반폭(지도 단위). 격자 간격 2에서 8방향 이동이 새지 않으려면 √2 이상
  seaExt: 24,    // 표시용 다각형을 바다 쪽으로 늘이는 거리 (그림은 땅 모양으로 잘린다)
  wildStart: 0,  // 미개척지 칸 출발 비용 보정 (0 = 보정 없음. 측정 결과는 NATBORDER_diff.md)
  riverKind: 0.35, // 경계 사슬 중 강 가까이 놓인 비율이 이 이상이면 강 경계 → riverEdge
  riverNear: 2.6,  // '강 가까이' 판정 거리 (지도 단위)
  ridgeKind: 0.3,  // 능선 강도(정규화한 높이 차)가 이 이상이면 산줄기 경계 → passEdge
  ridgeNorm: 0.04, // 경계가 양쪽 안쪽보다 평균 이만큼 높으면 능선 강도 1
  prof: 7,         // 능선 판정: 경계에서 수직으로 양쪽 이만큼 안쪽의 고도와 견준다
};
const GEO = (() => {
  const t0 = Date.now();
  const TF = TERRAIN_FIELD, { GS, GW, GH, N, grp, elev, rivD, rivN } = TF;
  const ids = REGIONS.map(d => d.id), n = ids.length;
  const seeds = REGIONS.map(d => proj(d.lon, d.lat));
  const grpOf = REGIONS.map(d => d.north ? 1 : 0);
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
  const band = new Uint8Array(N); for (let i = 0; i < N; i++) band[i] = grp[i] >= 0 && rivD[i] < NB_COST.riverBand ? 1 : 0;
  // ---- 다중 출발 다익스트라 (이진 힙, 동률은 칸 순서로 깬다) ----
  const dist = new Float64Array(N).fill(Infinity), lab = new Int16Array(N).fill(-1), done = new Uint8Array(N);
  const hk = new Float64Array(N * 4), hi = new Int32Array(N * 4), hl = new Int16Array(N * 4); let hn = 0;
  const less = (a, b) => hk[a] < hk[b] || (hk[a] === hk[b] && (hl[a] < hl[b] || (hl[a] === hl[b] && hi[a] < hi[b])));
  const swap = (a, b) => { let t = hk[a]; hk[a] = hk[b]; hk[b] = t; t = hi[a]; hi[a] = hi[b]; hi[b] = t; t = hl[a]; hl[a] = hl[b]; hl[b] = t; };
  const push = (k, i, l) => { let c = hn++; hk[c] = k; hi[c] = i; hl[c] = l; while (c > 0) { const p = (c - 1) >> 1; if (!less(c, p)) break; swap(c, p); c = p; } };
  const pop = () => { hn--; swap(0, hn); let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < hn && less(l, m)) m = l; if (r < hn && less(r, m)) m = r; if (m === c) break; swap(c, m); c = m; } return hn; };
  // 출발 격자: 취락 좌표의 격자. 바다 위면 같은 땅의 가장 가까운 땅 격자
  const startOf = seeds.map((s, k) => {
    let q = TF.idx(s[0], s[1]); if (q >= 0 && grp[q] === grpOf[k]) return q;
    const ci = Math.round(s[0] / GS), cj = Math.round(s[1] / GS); let best = -1, bd = 1e18;
    for (let r = 1; r < 20 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const qq = j * GW + i; if (grp[qq] !== grpOf[k]) continue;
      const d = (i * GS - s[0]) ** 2 + (j * GS - s[1]) ** 2; if (d < bd) { bd = d; best = qq; } }
    return best;
  });
  const startCost = REGIONS.map(d => d.wild ? NB_COST.wildStart : 0);
  startOf.forEach((q, k) => { if (q >= 0) push(startCost[k], q, k); });
  const stepCost = (p, q, len) => {
    const ep = elev[p] > 0 ? elev[p] : 0, eq = elev[q] > 0 ? elev[q] : 0;
    return len * GS * (1 + NB_COST.elev * (ep + eq) / 2) + NB_COST.slope * Math.abs(eq - ep) + (band[q] ? NB_COST.river : 0);
  };
  while (hn) {
    pop(); const k = hk[hn], p = hi[hn], l = hl[hn];
    if (done[p]) continue; done[p] = 1; dist[p] = k; lab[p] = l;
    const x = p % GW, y = (p / GW) | 0, g = grp[p];
    for (let d = 0; d < 8; d++) { const xx = x + DX[d], yy = y + DY[d]; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue; const q = yy * GW + xx; if (done[q] || grp[q] !== g) continue;
      if (d >= 4 && grp[y * GW + xx] !== g && grp[yy * GW + x] !== g) continue;   // 대각선으로 바다를 건너뛰지 않는다
      const nk = k + stepCost(p, q, DL[d]); if (nk < dist[q]) { dist[q] = nk; push(nk, q, l); } }
  }
  // 출발점에서 닿지 않은 땅 조각(작은 섬 등)은 같은 땅의 가장 가까운 취락 칸으로 (조각 수는 GEO.orphans)
  let orphans = 0;
  for (let q = 0; q < N; q++) if (grp[q] >= 0 && lab[q] < 0) { orphans++; const x = (q % GW) * GS, y = ((q / GW) | 0) * GS; let b = -1, bd = 1e18; for (let k = 0; k < n; k++) { if (grpOf[k] !== grp[q]) continue; const d = (seeds[k][0] - x) ** 2 + (seeds[k][1] - y) ** 2; if (d < bd) { bd = d; b = k; } } lab[q] = b; }
  const label = lab;   // 땅 격자 → 칸 번호 (바다 -1)
  // ---- 표시용 라벨: 땅마다(한반도·만주) 바다 쪽으로 늘인다 (예전 보로노이 칸처럼 다각형이 해안 밖까지 이어지고 그림은 땅 모양으로 잘린다) ----
  const extend = g => {
    const L = new Int16Array(N).fill(-1), D = new Float64Array(N).fill(Infinity); hn = 0; done.fill(0);
    for (let q = 0; q < N; q++) if (grp[q] === g) { L[q] = lab[q]; D[q] = 0; push(0, q, lab[q]); }
    while (hn) { pop(); const k = hk[hn], p = hi[hn], l = hl[hn]; if (done[p]) continue; done[p] = 1; L[p] = l;
      if (grp[p] >= 0 && grp[p] !== g) continue;
      const x = p % GW, y = (p / GW) | 0;
      for (let d = 0; d < 8; d++) { const xx = x + DX[d], yy = y + DY[d]; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue; const q = yy * GW + xx; if (done[q] || grp[q] >= 0) continue;
        const nk = k + DL[d] * GS; if (nk > NB_COST.seaExt || nk >= D[q]) continue; D[q] = nk; push(nk, q, l); } }
    // 바다 위 취락: 취락 점에서 땅 출발 격자까지의 선을 제 칸으로 (취락 점이 제 칸 다각형 안에 있도록)
    seeds.forEach((s, k) => { if (grpOf[k] !== g || startOf[k] < 0) return; const q0 = startOf[k], tx = (q0 % GW) * GS, ty = ((q0 / GW) | 0) * GS;
      for (let t = 0; t <= 8; t++) { const q = TF.idx(s[0] + (tx - s[0]) * t / 8, s[1] + (ty - s[1]) * t / 8); if (q >= 0 && grp[q] < 0) L[q] = k; } });
    return L;
  };
  const labG = [extend(0), extend(1)];
  // ---- 격자 라벨 → 다각형 ----
  // 격자점 (i, j)의 칸은 정사각형 [i-½, i+½]×[j-½, j+½]. 꼭짓점 번호 v = (j)·(GW+1) + i 는 정사각형 왼쪽 위 모서리 (i-½, j-½)
  const VW = GW + 1, vxy = v => [((v % VW) - 0.5) * GS, (((v / VW) | 0) - 0.5) * GS];
  const labAt = (L, i, j) => (i < 0 || j < 0 || i >= GW || j >= GH) ? -1 : L[j * GW + i];
  // 칸 k의 경계 고리들 (칸을 왼쪽에 두고 도는 방향). 각 변에는 건너편 라벨을 붙인다
  const loopsOf = (L, k, cellsK) => {
    const out = new Map();   // 시작 꼭짓점 → [{to, nb}]
    const add = (a, b, nb) => { if (!out.has(a)) out.set(a, []); out.get(a).push({ to: b, nb }); };
    for (const q of cellsK) { const i = q % GW, j = (q / GW) | 0, v = j * VW + i;
      // 화면 좌표(y 아래로)에서 칸을 왼쪽에 두려면 시계 반대(수학 좌표) = 화면에서 위→왼→아래→오른 순서가 아니라, 아래 순서로 둔다
      let nb = labAt(L, i, j - 1); if (nb !== k) add(v + 1, v, nb);                 // 위 변: 오른→왼
      nb = labAt(L, i - 1, j); if (nb !== k) add(v, v + VW, nb);                    // 왼 변: 위→아래
      nb = labAt(L, i, j + 1); if (nb !== k) add(v + VW, v + VW + 1, nb);           // 아래 변: 왼→오른
      nb = labAt(L, i + 1, j); if (nb !== k) add(v + VW + 1, v + 1, nb); }          // 오른 변: 아래→위
    const loops = [];
    const keys = [...out.keys()].sort((a, b) => a - b);
    for (const s of keys) {
      while (out.get(s).length) {
        const loop = []; let v = s, prevDir = null;
        for (let guard = 0; guard < 1e6; guard++) {
          const lst = out.get(v); if (!lst || !lst.length) break;
          // 한 꼭짓점에서 나가는 변이 둘이면(대각선으로 맞닿은 곳) 오른쪽으로 꺾는 쪽을 고른다: 고리가 서로 꼬이지 않는다
          let pick = 0;
          if (lst.length > 1 && prevDir) { let best = -9; lst.forEach((e, t) => { const a = vxy(v), b = vxy(e.to), dx = b[0] - a[0], dy = b[1] - a[1], cr = prevDir[0] * dy - prevDir[1] * dx; if (cr > best) { best = cr; pick = t; } }); }
          const e = lst.splice(pick, 1)[0]; const a = vxy(v), b = vxy(e.to); prevDir = [b[0] - a[0], b[1] - a[1]];
          loop.push({ v, nb: e.nb }); v = e.to; if (v === s && !(out.get(s) || []).length) break; if (v === s) break;
        }
        loops.push(loop);
      }
    }
    return loops;
  };
  const sArea = pts => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return a / 2; };
  // 다듬기: Douglas–Peucker → Chaikin 2회 (끝점 고정) → 강 가까운 점은 강 곡선에 붙인다
  const dp = (pts, tol) => { if (pts.length < 3) return pts.slice(); const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let m = -1, md = tol; for (let i = a + 1; i < b; i++) { const d = TN.segDist(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]); if (d > md) { md = d; m = i; } } if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); } }
    return pts.filter((p, i) => keep[i]); };
  const chaikin = pts => { if (pts.length < 3) return pts; const out = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1]; out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); } out.push(pts[pts.length - 1]); return out; };
  const nearRiverPt = (x, y) => { const q = TF.idx(x, y); if (q < 0 || TF.rivSeg[q] < 0 || rivD[q] > NB_COST.riverNear) return null;
    const P = RIVER_POLYS[TF.rivSeg[q]].pts; let best = null, bd = 1e9;
    for (const rp of [RIVER_POLYS[TF.rivSeg[q]]]) for (let k = 0; k < P.length - 1; k++) { const [ax, ay] = P[k], [bx, by] = P[k + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = [px, py]; } }
    return bd <= NB_COST.riverNear ? best : null; };
  const smooth = raw => { let p = chaikin(chaikin(dp(raw, GS * 0.45)));
    if (p.length > 2) p = p.map((q, i) => { if (i === 0 || i === p.length - 1) return q; const s = nearRiverPt(q[0], q[1]); return s ? [q[0] * 0.15 + s[0] * 0.85, q[1] * 0.15 + s[1] * 0.85] : q; });
    return p; };
  const chainCache = new Map();   // 같은 두 칸이 같은 사슬을 공유한다 (예전 noisyEdge 캐시의 역할)
  const chainOf = (g, a, b, vs) => {   // vs: a 쪽에서 본 꼭짓점 번호 줄 (끝점 포함)
    const fwd = a < b || b < 0, s = vs[0], e = vs[vs.length - 1];
    const key = g + ':' + Math.min(a, b) + ':' + Math.max(a, b) + ':' + (fwd ? s + '>' + e : e + '>' + s) + ':' + vs.length;
    if (!chainCache.has(key)) { const can = fwd ? vs : vs.slice().reverse(); chainCache.set(key, { a: fwd ? a : b, b: fwd ? b : a, raw: can.map(vxy), pts: smooth(can.map(vxy)) }); }
    const c = chainCache.get(key); return fwd ? c.pts : c.pts.slice().reverse();
  };
  const cellsOf = [0, 1].map(g => { const c = Array.from({ length: n }, () => []); const L = labG[g]; for (let q = 0; q < N; q++) { const k = L[q]; if (k >= 0 && grpOf[k] === g) c[k].push(q); } return c; });
  const cell = {}, poly = {}, runsOf = {};
  ids.forEach((id, k) => {
    const g = grpOf[k], L = labG[g], loops = loopsOf(L, k, cellsOf[g][k]);
    if (!loops.length) { cell[id] = [seeds[k]]; poly[id] = [seeds[k]]; runsOf[id] = []; return; }
    // 고리를 건너편 라벨이 바뀌는 곳에서 끊어 사슬로 나눈다 (닫힌 고리 하나가 한 이웃뿐이면 가장 작은 꼭짓점에서 시작)
    const rings = loops.map(loop => {
      let st = loop.findIndex((e, t) => e.nb !== loop[(t - 1 + loop.length) % loop.length].nb);
      if (st < 0) { let m = 0; loop.forEach((e, t) => { if (e.v < loop[m].v) m = t; }); st = m; }
      const rot = [...loop.slice(st), ...loop.slice(0, st)], runs = [];
      for (const e of rot) { const last = runs[runs.length - 1]; if (last && last.nb === e.nb) last.vs.push(e.v); else { if (last) last.vs.push(e.v); runs.push({ nb: e.nb, vs: [e.v] }); } }
      runs[runs.length - 1].vs.push(rot[0].v);
      const raw = rot.map(e => vxy(e.v)), pts = [];
      for (const r of runs) { r.pts = chainOf(g, k, r.nb, r.vs); pts.push(...r.pts.slice(0, -1)); }
      return { raw, pts, runs, area: Math.abs(sArea(raw)) };
    }).sort((p, q) => q.area - p.area);
    // 바깥 고리 + 구멍(다른 칸을 둘러싼 경우)은 0폭 다리로 이어 한 다각형으로 (pointInPoly 홀짝 규칙과 SVG 채우기 모두 맞다)
    const join = key => { const o = rings[0][key].slice(); for (const h of rings.slice(1)) { if (sArea(h.raw) * sArea(rings[0].raw) > 0) continue; o.push(o[0], ...h[key], h[key][0]); } return o; };
    cell[id] = join('raw').length > 2 ? dp(join('raw'), GS * 0.3) : join('raw'); poly[id] = join('pts'); runsOf[id] = rings.flatMap(r => r.runs);
  });
  // ---- 인접: 땅 위에서 맞닿은 격자 쌍이 있어야 이웃 (바다 쪽으로 늘인 부분만 맞닿은 쌍은 이웃이 아니다) ----
  const contact = new Map();
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const p = y * GW + x; if (grp[p] < 0) continue;
    for (const [dx, dy] of [[1, 0], [0, 1]]) { const xx = x + dx, yy = y + dy; if (xx >= GW || yy >= GH) continue; const q = yy * GW + xx; if (grp[q] !== grp[p] || lab[q] === lab[p]) continue;
      const a = Math.min(lab[p], lab[q]), b = Math.max(lab[p], lab[q]), key = a * 1000 + b; contact.set(key, (contact.get(key) || 0) + 1); } }
  const adj = {}; ids.forEach(id => adj[id] = new Set());
  for (const [key, c] of contact) if (c >= 2) { const a = ids[Math.floor(key / 1000)], b = ids[key % 1000]; adj[a].add(b); adj[b].add(a); }
  const edges = [];
  for (const c of chainCache.values()) if (c.b >= 0 && adj[ids[c.a]].has(ids[c.b])) edges.push({ a: ids[c.a], b: ids[c.b], pts: c.pts });
  EXTRA_ADJ.forEach(([a, b]) => { adj[a].add(b); adj[b].add(a); });
  // ---- 압록강을 사이에 둔 한반도 칸 ↔ 만주 칸: 강줄기를 따라 점을 찍어 양쪽 땅의 가장 가까운 칸이 같은 구간이 길면 이웃 ----
  const riverEdge = {}, crossEdges = [];
  {
    const near = (p, g) => { const ci = Math.round(p[0] / GS), cj = Math.round(p[1] / GS); let b = -1, bd = 1e18;
      for (let r = 0; r < 6 && b < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (i < 0 || j < 0 || i >= GW || j >= GH) continue; const q = j * GW + i; if (grp[q] !== g) continue; const d = (i * GS - p[0]) ** 2 + (j * GS - p[1]) ** 2; if (d < bd) { bd = d; b = lab[q]; } }
      return b; };
    const yalu = MAINLAND_LL.slice(0, YALU_N).map(p => proj(p[0], p[1]));
    const runs = []; let cur = null;
    for (let s = 0; s < YALU_N - 1; s++) {
      const A = yalu[s], B = yalu[s + 1], m = Math.max(2, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 2));
      for (let t = 0; t < m; t++) {
        const p = [A[0] + (B[0] - A[0]) * t / m, A[1] + (B[1] - A[1]) * t / m], k = near(p, 0), mm = near(p, 1);
        if (k < 0 || mm < 0) { cur = null; continue; }
        if (cur && cur.k === k && cur.m === mm) { cur.pts.push(p); cur.seg = Math.min(cur.seg, s); }
        else { cur = { k, m: mm, pts: [p], seg: s }; runs.push(cur); }
      }
    }
    for (const r of runs) {
      if (r.pts.length < 3) continue;
      const a = ids[r.k], b = ids[r.m];
      if (!adj[a].has(b)) { adj[a].add(b); adj[b].add(a); crossEdges.push({ a, b, pts: [], cross: true }); }
      const ce = crossEdges.find(e => e.a === a && e.b === b); if (ce) ce.pts.push(...r.pts);
      if (r.seg <= 7) riverEdge[a + '|' + b] = riverEdge[b + '|' + a] = '압록강';
    }
    edges.push(...crossEdges);
  }
  // ---- 경계의 성격: 실제 경계 사슬을 따라 표본을 찍어 강·산줄기·트인 땅을 가른다 ----
  const cntE = new Float64Array(n); for (let q = 0; q < N; q++) if (grp[q] >= 0) cntE[lab[q]]++;
  const edgeKind = {}, passAt = {}, passEdge = {};
  const byPair = new Map(); for (const e of edges) { if (e.cross) continue; const key = e.a + '|' + e.b; if (!byPair.has(key)) byPair.set(key, []); byPair.get(key).push(e); }
  for (const [key, es] of byPair) {
    const [a, b] = key.split('|');
    // 표본마다 경계에 수직으로 양쪽 PROF 단위 안쪽의 고도와 견준다: 경계가 양쪽보다 높으면(마루) 능선 경계
    let len = 0, nearLen = 0, rise = 0, low = null; const rn = {};
    for (const e of es) for (let t = 0; t < e.pts.length - 1; t++) { const p = e.pts[t], q = e.pts[t + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.ceil(L));
      if (L < 1e-9) continue; const nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L;
      for (let s = 0; s < m; s++) { const x = p[0] + (q[0] - p[0]) * (s + 0.5) / m, y = p[1] + (q[1] - p[1]) * (s + 0.5) / m, c = TF.idx(x, y); if (c < 0 || grp[c] < 0) continue;
        const dl = L / m, ev = Math.max(0, TF.bil(elev, x, y)); len += dl;
        let side = 0; for (const sg of [1, -1]) { const xx = x + sg * nx * NB_COST.prof, yy = y + sg * ny * NB_COST.prof, cc = TF.idx(xx, yy); side = Math.max(side, cc >= 0 && grp[cc] >= 0 ? Math.max(0, TF.bil(elev, xx, yy)) : ev); }
        rise += Math.max(0, ev - side) * dl;
        if (rivD[c] < NB_COST.riverNear && rivN[c] >= 0) { nearLen += dl; rn[rivN[c]] = (rn[rivN[c]] || 0) + dl; }
        if (!low || ev < low[2]) low = [x, y, ev]; } }
    if (len < 1e-6) continue;
    const rFrac = nearLen / len, rgS = Math.max(0, Math.min(1, rise / len / NB_COST.ridgeNorm));
    const rName = Object.keys(rn).length ? RIVERS_LL[+Object.keys(rn).sort((x, y) => rn[y] - rn[x] || x - y)[0]].name : null;
    const kind = rFrac >= NB_COST.riverKind && rFrac >= rgS ? 'river' : rgS >= NB_COST.ridgeKind ? 'ridge' : rFrac >= NB_COST.riverKind ? 'river' : 'open';
    const info = { kind, len: +len.toFixed(2), river: +rFrac.toFixed(3), riverName: rName, ridge: +rgS.toFixed(3), strength: +(kind === 'river' ? rFrac : kind === 'ridge' ? rgS : 0).toFixed(3) };
    edgeKind[a + '|' + b] = edgeKind[b + '|' + a] = info;
    if (rFrac >= NB_COST.riverKind && rName) riverEdge[a + '|' + b] = riverEdge[b + '|' + a] = rName;
    if (rgS >= NB_COST.ridgeKind) { passEdge[a + '|' + b] = passEdge[b + '|' + a] = true; passAt[a + '|' + b] = passAt[b + '|' + a] = [low[0], low[1]]; }
  }
  for (const e of crossEdges) { const info = { kind: 'river', len: e.pts.length * 2, river: 1, riverName: '압록강', ridge: 0, strength: 1, cross: true }; edgeKind[e.a + '|' + e.b] = edgeKind[e.b + '|' + e.a] = info; }
  const area = {}, center = {}, adjArr = {}, group = {};
  ids.forEach((id, k) => { area[id] = cntE[k] * GS * GS; center[id] = seeds[k]; adjArr[id] = [...adj[id]]; group[id] = grpOf[k]; });
  const onK = LAND.onLandK, onN = LAND.onLandN;
  const onLandOf = (id, p) => group[id] ? onN(p) : onK(p);
  // 점이 속한 칸 (땅 격자 라벨). 바다면 null
  const regionAt = (x, y) => { const q = TF.idx(x, y); return q >= 0 && grp[q] >= 0 ? ids[lab[q]] : null; };
  return { mainland: LAND.mainland, jeju: LAND.jeju, north: LAND.north, center, cell, poly, adj: adjArr, edges, area, riverEdge, passEdge, passAt, edgeKind, label, labelSea: labG, grid: { GS, GW, GH }, regionAt, orphans, startOf,
    onLand: p => onK(p) || onN(p), onLandOf, onLandK: onK, onLandN: onN, group, ms: Date.now() - t0 };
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
  // 고개: 산줄기를 넘는 인접 관계. 실제 경계 사슬의 능선 강도에서 정한다 (GEO.edgeKind)
  Object.assign(passEdge, GEO.passEdge);
  // ---- 소지형 구역: 칸 안의 땅 격자를 지형 종류로 나누고, 작은 조각은 이웃 큰 덩어리에 합쳐 칸당 2~4개 구역으로 ----
  // 분류는 고도장(TERRAIN_FIELD)에서만 한다 (출발값). data.js의 terrain(사람이 정한 대표 지형)은 덮어쓰지 않는다
  const ZONE = { shoreD: 8, shoreE: 0.3, wet: 0.45, wetE: 0.2, valleyD: 7, valleyE: 0.3, mountain: 0.5, hill: 0.25, minShare: 0.08, max: 4 };
  const ZK = ['valley', 'plain', 'hill', 'mountain', 'wetland', 'shore'];
  const TF = TERRAIN_FIELD, { GW, GH, grp, elev: E } = TF, lab = GEO.label, ids = REGIONS.map(d => d.id);
  const zk = new Int8Array(TF.N).fill(-1);
  for (let q = 0; q < TF.N; q++) { if (grp[q] < 0) continue; const e = Math.max(0, E[q]);
    zk[q] = TF.wet[q] > ZONE.wet && e < ZONE.wetE ? 4 : TF.coastD[q] < ZONE.shoreD && e < ZONE.shoreE ? 5 : TF.rivD[q] < ZONE.valleyD && e < ZONE.valleyE ? 0 : e > ZONE.mountain ? 3 : e > ZONE.hill ? 2 : 1; }
  const zones = {}, zoneMix = [];
  const cellsBy = ids.map(() => []); for (let q = 0; q < TF.N; q++) if (grp[q] >= 0) cellsBy[lab[q]].push(q);
  ids.forEach((id, k) => {
    const cs = cellsBy[k], tot = cs.length || 1;
    // 종류끼리 맞닿은 길이(합칠 곳을 고를 때 쓴다)
    const touch = () => { const t = {}; for (const q of cs) { const x = q % GW, y = (q / GW) | 0; for (const [dx, dy] of [[1, 0], [0, 1]]) { const r = (y + dy) * GW + x + dx; if (x + dx >= GW || y + dy >= GH || lab[r] !== k || grp[r] < 0 || zk[r] === zk[q]) continue; const a = Math.min(zk[q], zk[r]), b = Math.max(zk[q], zk[r]); t[a + ',' + b] = (t[a + ',' + b] || 0) + 1; } } return t; };
    for (let guard = 0; guard < 8; guard++) {
      const cnt = {}; for (const q of cs) cnt[zk[q]] = (cnt[zk[q]] || 0) + 1;
      const kinds = Object.keys(cnt).map(Number).sort((a, b) => cnt[a] - cnt[b] || a - b);
      if (kinds.length <= 1) break;
      const small = kinds[0]; if (cnt[small] / tot >= ZONE.minShare && kinds.length <= ZONE.max) break;
      // 가장 작은 종류를 가장 길게 맞닿은 종류에 합친다 (맞닿은 것이 없으면 가장 큰 종류)
      const t = touch(); let to = kinds[kinds.length - 1], best = 0;
      for (const o of kinds) { if (o === small) continue; const v = t[Math.min(o, small) + ',' + Math.max(o, small)] || 0; if (v > best) { best = v; to = o; } }
      for (const q of cs) if (zk[q] === small) zk[q] = to;
    }
    const cnt = {}, sx = {}, sy = {}, nb = {};
    for (const q of cs) { const z = zk[q], x = q % GW, y = (q / GW) | 0; cnt[z] = (cnt[z] || 0) + 1; sx[z] = (sx[z] || 0) + x * TF.GS; sy[z] = (sy[z] || 0) + y * TF.GS;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue; const r = yy * GW + xx; if (grp[r] !== grp[q] || lab[r] === k) continue; const m = ids[lab[r]]; if (GEO.adj[id].includes(m)) (nb[z] = nb[z] || new Set()).add(m); } }
    zones[id] = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || a - b).map(z => ({ kind: ZK[z], share: +(cnt[z] / tot).toFixed(3), center: [+(sx[z] / cnt[z]).toFixed(1), +(sy[z] / cnt[z]).toFixed(1)], edges: [...(nb[z] || [])].sort() }));
    // 합계를 정확히 1로
    const sum = zones[id].reduce((s, z) => s + z.share, 0); if (zones[id].length) zones[id][0].share = +(zones[id][0].share + 1 - sum).toFixed(3);
  });
  // 구역 종류 → 점 (격자 라벨). 마을 입지·전투 지형이 쓴다
  const zoneAt = (x, y) => { const q = TF.idx(x, y); return q >= 0 && zk[q] >= 0 ? ZK[zk[q]] : null; };
  const zoneShare = (id, kind) => { const z = (zones[id] || []).find(z => z.kind === kind); return z ? z.share : 0; };
  // 공격군이 a 쪽에서 b로 들어올 때 맞닿는 b의 구역 (그 경계 옆 구역 중 가장 넓은 것)
  const zoneFacing = (b, a) => { const zs = (zones[b] || []).filter(z => z.edges.includes(a)); return zs.length ? zs[0].kind : null; };
  // 가장 가까운 강줄기까지의 거리 (마을 입지 판단용)
  const riverDist = p => { let m = 1e9; for (const rv of rivers) for (let k = 0; k < rv.pts.length - 1; k++) m = Math.min(m, distSeg(p, rv.pts[k], rv.pts[k + 1])); return m; };
  return { region: out, passEdge, riverDist, zones, zoneKind: zk, ZONE_KINDS: ZK, zoneAt, zoneShare, zoneFacing };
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
    // 소지형 구역 경계: '땅과 삶' 보기에서 가까이 볼 때만 옅은 점선 (css .zonelines)
    { let d = ''; const TF = TERRAIN_FIELD, { GW, GH, GS } = TF, zk = NATURE.zoneKind, lab = GEO.label, h = GS / 2;
      const diff = (p, q) => zk[p] >= 0 && zk[q] >= 0 && lab[p] === lab[q] && zk[p] !== zk[q];
      for (let y = 0; y < GH; y++) { let run = -1; for (let x = 0; x <= GW; x++) { const on = x < GW && y + 1 < GH && diff(y * GW + x, (y + 1) * GW + x); if (on && run < 0) run = x; if (!on && run >= 0) { d += `M${(run * GS - h).toFixed(0)},${(y * GS + h).toFixed(0)}H${(x * GS - h).toFixed(0)}`; run = -1; } } }
      for (let x = 0; x < GW; x++) { let run = -1; for (let y = 0; y <= GH; y++) { const on = y < GH && x + 1 < GW && diff(y * GW + x, y * GW + x + 1); if (on && run < 0) run = y; if (!on && run >= 0) { d += `M${(x * GS + h).toFixed(0)},${(run * GS - h).toFixed(0)}V${(y * GS - h).toFixed(0)}`; run = -1; } } }
      svgEl('path', { d, class: 'zonelines nohit' }, svg); }
    // 고개(산줄기를 넘는 경계) 표시
    const ps = svgEl('g', { class: 'nohit passes' }, svg);
    for (const k in GEO.passAt) { const [a, b] = k.split('|'); if (a > b) continue; const m = GEO.passAt[k]; svgEl('path', { d: `M${m[0] - 1.5},${m[1] + 0.8}L${m[0]},${m[1] - 0.9}L${m[0] + 1.5},${m[1] + 0.8}`, class: 'pass' }, ps); }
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
