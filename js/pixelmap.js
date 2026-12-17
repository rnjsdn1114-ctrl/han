// ===== HAN 픽셀 아트 지도 =====
// 게임 상태(G)와 지리 데이터(GEO, REGIONS, RIVERS_LL …)를 읽기만 한다. 규칙·저장 자료는 건드리지 않는다.
// 구조: [정적 층] 땅·바다·고도·하천·지형 성분 (처음 한 번 계산)
//       [계절 바탕] 정적 층을 계절 팔레트로 칠한 바탕 (계절마다 한 번, 저장해 둠)
//       [동적 층] 농경지·길·취락·숲의 밀도·물의 해·정치 표시 (바뀐 칸만 다시 칠함)
// 화면: SVG 아래 캔버스 하나. 확대·이동은 CSS 변환으로만 한다 (다시 그리지 않음)
const PIX = (() => {
  const T = 0.5;                                   // 텍셀 하나 = 지도 0.5단위
  const W = Math.ceil(MAP.W / T), H = Math.ceil(MAP.H / T), N = W * H;

  // ---------- 잡음 ----------
  const { hash, vnoise, fbm, ridged } = TN;   // 잡음 함수는 terrain.js (규칙과 같이 쓴다)
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const dith = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const { clamp01, sstep } = TN;

  // ---------- 색 ----------
  const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const pack = c => (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  const P = s => pack(hex(s));
  const mixc = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
  const ramp = (...hs) => hs.map(P);
  const unpack = v => [v & 255, v >> 8 & 255, v >> 16 & 255];
  const blendP = (v, c, t) => pack(mixc(unpack(v), c, t));

  // 계절 팔레트 (0 봄 1 여름 2 가을 3 겨울). 채도를 낮춘 흙빛·짙은 녹색 기조
  const PAL = {
    grass: [ramp('#4a6438', '#5b7841', '#6f8c4c', '#86a05c'), ramp('#304a2a', '#3d5c33', '#4f6f3d', '#63844a'), ramp('#47492c', '#595a33', '#6d6c3c', '#817d46'), ramp('#5e5644', '#72684f', '#877b5c', '#9b8e6a')],
    meadow: [ramp('#5a6e3c', '#6c8245', '#809552', '#97aa62'), ramp('#3f552e', '#4e6737', '#617a42', '#768f50'), ramp('#5a5232', '#6d633b', '#817545', '#958850'), ramp('#665c48', '#7a6f57', '#8f8266', '#a39574')],
    rock: ramp('#403b34', '#544c42', '#6c6252', '#877b67'),
    rockG: [ramp('#3a4433', '#4a5440', '#5e6650', '#767c62'), ramp('#2e3a2b', '#3c4936', '#4f5a45', '#666f57'), ramp('#4a4532', '#5c553c', '#716848', '#877d58'), ramp('#58554f', '#706c64', '#8c877e', '#aaa59b')],
    snow: ramp('#8e98a2', '#aeb7bf', '#cdd3d7', '#e9ecec'),
    marsh: [ramp('#3b4e3c', '#4a5f48', '#5b7055', '#6c8262'), ramp('#2f4233', '#3c5240', '#4c634c', '#5e7658'), ramp('#544f35', '#665f40', '#7a714c', '#8e8458'), ramp('#545446', '#686853', '#7c7b62', '#908e71')],
    sand: ramp('#8f7f5c', '#a6936a', '#bba87b', '#cdbb8e'),
    sea: ramp('#172d3a', '#1c3644', '#23404e', '#2a4b59', '#335765', '#3e6670', '#4d777d', '#6b9692'),
    foam: P('#9cbdb5'),
    river: ramp('#2f5866', '#3a6876', '#4a7a86'), ice: ramp('#9fb4bb', '#b8cad0', '#d3e0e3'),
    leaf: [ramp('#3f5f2e', '#5a7d3c', '#7d9d50'), ramp('#22391f', '#2f4a29', '#406036'), null, ramp('#3e342b', '#4f4236', '#605142')],
    autumn: [ramp('#5f2a1d', '#86402a', '#a95a35'), ramp('#6b4219', '#946026', '#b88037'), ramp('#6a5c20', '#8f7e2f', '#b09d43'), ramp('#3d4a26', '#536133', '#6c7a40')],
    blossom: P('#c4909a'),
    pine: ramp('#1b3022', '#263f2b', '#335136'),
    trunk: P('#36281d'),
    dry: [ramp('#6c5638', '#7c6643', '#8d7750'), ramp('#6d8236', '#7d9240', '#8fa54c'), ramp('#9a7e37', '#b29443', '#c8a952'), ramp('#7f7768', '#999283', '#b3ad9f')],
    paddy: [ramp('#5b8279', '#6b9387', '#80a690'), ramp('#5f8f3a', '#70a244', '#86b552'), ramp('#a3883b', '#bb9f47', '#d0b455'), ramp('#7c7462', '#958d7a', '#aea692')],
    bund: P('#4a3e2c'),
    road: ramp('#6e5d44', '#8a7656', '#a28c66'), path: P('#76654a'), bridge: ramp('#4e3a28', '#6d5238'),
  };
  // 집·건물 색 (역할 문자 → 색)
  const HOUSE = {
    o: P('#241b13'), R: P('#dcba70'), r: P('#b48e50'), s: P('#76583a'), e: P('#2c2219'), w: P('#7a6248'), W: P('#93795a'), d: P('#2a2119'), p: P('#5a4030'),
    t: P('#5f686e'), T: P('#454c52'), k: P('#30363b'), b: P('#8b877c'), B: P('#6e6a61'), c: P('#8a5a40'), C: P('#5a6270'), m: P('#7d7a72'),
    f: P('#d8701f'), F: P('#f0b040'), a: P('#3a322b'), g: P('#8e8a83'), G: P('#b3afa7'), n: P('#c9a65a'), y: P('#3a2c20'), Y: P('#5f4630'),
  };

  // ---------- 스프라이트 ----------
  const SPR = {
    pit: ['..R..', '.RRr.', 'RRrrs', '.rdr.'],
    hut: ['.RRRrr.', 'RRRrrrs', 'eeeeeee', '.wWdWw.'],
    granary: ['.Rr.', 'RRrs', 'ewwe', 'p..p'],
    hall: ['..RRRRr..', '.RRRRrrr.', 'RRRRRrrrs', 'eeeeeeeee', '.wWwdwWw.'],
    tile: ['k.......k', '.ttttttt.', 'tTTTTTTTk', '.w.wdw.w.', 'bbbbbbbbb'],
    palace: ['k...........k', '.ttttttttttt.', 'tTTTTTTTTTTTk', '.kwwcwdwcwwk.', '.kwwcwdwcwwk.', 'bbbbbbbbbbbbb', 'BBBBBBBBBBBBB'],
    sotdae: ['.yy', 'yY.', '.Y.', '.Y.', '.Y.', '.Y.', '.Y.', 'mYm'],      // 솟대: 장대 위의 새
    stall: ['ccccc', 'cCcCc', '.p.p.'], stall2: ['CCCCC', 'CcCcC', '.p.p.'],
    kiln: ['.g.', 'ggg', 'gmg', 'mdm'], furnace: ['.mm.', 'mFfm', 'mfFm', 'mmmm'],
    boat: ['.....p', 'yyyyyY', '.yYYy.'],
    // 전쟁의 흔적: 무너진 집(돌·꺾인 서까래), 불탄 집(검은 기둥과 재)
    rubble: ['.e...', '.re.m', 'gmeBg'], rubble2: ['..r..', '.e.em', 'mBgmg'],
    burnt: ['.e.e..', 'ee.ee.', 'aaaaaa'],
  };

  // ---------- 정적 층 ----------
  let S = null;
  function maskOf(draw) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.setTransform(1 / T, 0, 0, 1 / T, 0, 0); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; draw(g);
    const d = g.getImageData(0, 0, W, H).data, out = new Uint8Array(N); for (let i = 0; i < N; i++) out[i] = d[i * 4 + 3]; return out;
  }
  const polyPath = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  // 2단계 체스판 거리 변환 (텍셀 단위)
  function distField(isSrc) {
    const d = new Float32Array(N); const INF = 1e9;
    for (let i = 0; i < N; i++) d[i] = isSrc(i) ? 0 : INF;
    const a = 1, b = 1.414;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = d[i]; if (!v) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + a); if (y > 0) { v = Math.min(v, d[i - W] + a); if (x > 0) v = Math.min(v, d[i - W - 1] + b); if (x < W - 1) v = Math.min(v, d[i - W + 1] + b); } d[i] = v; }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = d[i]; if (!v) continue;
      if (x < W - 1) v = Math.min(v, d[i + 1] + a); if (y < H - 1) { v = Math.min(v, d[i + W] + a); if (x < W - 1) v = Math.min(v, d[i + W + 1] + b); if (x > 0) v = Math.min(v, d[i + W - 1] + b); } d[i] = v; }
    return d;
  }
  const { segDist, lineDist } = TN;

  function build() {
    const t0 = performance.now();
    const ids = REGIONS.map(d => d.id), seeds = ids.map(id => GEO.center[id]), terr = REGIONS.map(d => d.terrain);
    const land = maskOf(g => { polyPath(g, GEO.mainland); g.fill(); polyPath(g, GEO.jeju); g.fill(); polyPath(g, GEO.north); g.fill(); });
    const landN = maskOf(g => { polyPath(g, GEO.north); g.fill(); });   // 만주 땅: 칸 나누기를 한반도와 따로 한다 (geo.js와 같게)
    const foreign = maskOf(g => { for (const k in FOREIGN_LL) { polyPath(g, FOREIGN_LL[k].map(p => proj(p[0], p[1]))); g.fill(); } });
    // 하천: 상류는 가늘고 하류로 갈수록 넓다. 게임과 같은 잡음 곡선을 쓴다
    const riverPolys = RIVER_POLYS;
    const riverA = maskOf(g => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const rp of riverPolys) { g.lineWidth = rp.w; g.beginPath(); rp.pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); } });
    const isLand = i => land[i] > 127, isRiver = i => riverA[i] > 110;
    const seaDist = distField(i => isLand(i)), coastDist = distField(i => !isLand(i));
    // 굵은 격자: 지형 성분은 규칙 쪽 고도장(TERRAIN_FIELD, terrain.js)을 그대로 읽는다. 격자 간격(2단위)이 텍셀 4개와 같다
    const TF = TERRAIN_FIELD;
    const bil = (arr, x, y) => TF.bil(arr, x * T, y * T);
    // 텍셀 단위 고도
    const elev = new Float32Array(N), forest = new Float32Array(N), marsh = new Float32Array(N), south = new Float32Array(N), rivD = new Float32Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!isLand(i)) { elev[i] = -1; continue; }
      let e = bil(TF.base, x, y); const mtn = sstep(0.35, 0.7, e);
      e += 0.2 * mtn * (ridged(x / 22, y / 22, 7) - 0.55) + 0.035 * (fbm(x / 6, y / 6, 9) - 0.5);
      e *= 0.3 + 0.7 * sstep(0, 14, coastDist[i]);
      elev[i] = e; forest[i] = bil(TF.forestW, x, y); marsh[i] = bil(TF.marshW, x, y); south[i] = bil(TF.cold, x, y); rivD[i] = Math.min(bil(TF.rivD, x, y), 1e6) / T;
    }
    // 언덕 음영(입체감): 두 축척의 경사로 면의 기울기를 구하고, 북서쪽 위에서 비치는 빛과 견준다.
    // 0.5 = 평지, 1에 가까울수록 해를 받는 비탈, 0에 가까울수록 그늘진 비탈
    const shade = new Float32Array(N).fill(0.5);
    { const E = (x, y) => { x = x < 0 ? 0 : x >= W ? W - 1 : x; y = y < 0 ? 0 : y >= H ? H - 1 : y; const v = elev[y * W + x]; return v < 0 ? 0 : v; };
      const Lx = -0.62, Ly = -0.62, Lz = 0.48, flat = Lz;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!isLand(i)) continue;
        let gx = 0, gy = 0;
        for (const [r, wgt] of [[1, 0.3], [3, 0.3], [7, 0.22], [14, 0.18]]) { gx += wgt * (E(x + r, y) - E(x - r, y)) / (2 * r); gy += wgt * (E(x, y + r) - E(x, y - r)) / (2 * r); }
        const Z = 40, nx = -gx * Z, ny = -gy * Z, nl = Math.sqrt(nx * nx + ny * ny + 1);
        const d = (nx * Lx + ny * Ly + Lz) / nl;
        shade[i] = clamp01(0.5 + (d - flat) * 1.5); } }
    // 텍셀이 속한 생활권 칸: 규칙 쪽 칸 나누기(GEO.labelSea, 자연경계 격자 라벨)를 읽는다. 가장 가까운 격자점의 라벨, 없으면 둘레 격자
    const rid = new Int16Array(N).fill(-1), GR = GEO.grid;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!isLand(i)) continue;
      const L = GEO.labelSea[landN[i] > 127 ? 1 : 0], fx = x * T / GR.GS, fy = y * T / GR.GS, ci = Math.round(fx), cj = Math.round(fy);
      let k = (ci >= 0 && cj >= 0 && ci < GR.GW && cj < GR.GH) ? L[cj * GR.GW + ci] : -1;
      if (k < 0) { let bd = 1e9; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= GR.GW || jj >= GR.GH) continue; const kk = L[jj * GR.GW + ii], d = (ii - fx) ** 2 + (jj - fy) ** 2; if (kk >= 0 && d < bd) { bd = d; k = kk; } } }
      rid[i] = k; }
    // 작은 개울: 산에서 내려와 강이나 바다로 (경사를 따라)
    const stream = new Uint8Array(N);
    const rng = seededRng('streams');
    for (let s = 0; s < 260; s++) {
      let x = Math.floor(rng() * W), y = Math.floor(rng() * H), i = y * W + x;
      if (!isLand(i) || elev[i] < 0.42 || elev[i] > 0.85) continue;
      const path = []; let ok = false;
      for (let st = 0; st < 500; st++) {
        path.push(i); if (isRiver(i) || stream[i] || !isLand(i)) { ok = true; break; }
        let best = i, be = elev[i] + 0.004; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx, ee = isLand(j) ? elev[j] + (hash(xx, yy, s) - 0.5) * 0.01 : -2; if (ee < be) { be = ee; best = j; } }
        if (best === i) break; // 웅덩이
        const nx = best % W, ny = (best / W) | 0; // 사이를 이어 그린다
        const sx = Math.sign(nx - x), sy = Math.sign(ny - y); while (x !== nx || y !== ny) { if (x !== nx) x += sx; if (y !== ny) y += sy; path.push(y * W + x); }
        i = best;
      }
      if (ok && path.length > 12) for (const p of path) if (isLand(p) && !isRiver(p)) stream[p] = 1;
    }
    // 바다 쪽 하천 끝: 강 마스크는 육지 안에서만 쓴다
    // 기복: 주변 평균보다 높으면 능선(+), 낮으면 골짜기(-). 능선 밝은 선·골짜기 그늘에 쓴다
    const relief = new Float32Array(N);
    { const tmp = new Float32Array(N), R = 7, E0 = i => elev[i] < 0 ? 0 : elev[i];
      for (let y = 0; y < H; y++) { let acc = 0; for (let x = -R; x < W + R; x++) { const xa = x + R, xr = x - R - 1; if (xa >= 0 && xa < W) acc += E0(y * W + xa); if (xr >= 0 && xr < W) acc -= E0(y * W + xr); if (x >= 0 && x < W) tmp[y * W + x] = acc / (2 * R + 1); } }
      for (let x = 0; x < W; x++) { let acc = 0; for (let y = -R; y < H + R; y++) { const ya = y + R, yr = y - R - 1; if (ya >= 0 && ya < H) acc += tmp[ya * W + x]; if (yr >= 0 && yr < H) acc -= tmp[yr * W + x]; if (y >= 0 && y < H) { const i = y * W + x; relief[i] = elev[i] < 0 ? 0 : elev[i] - acc / (2 * R + 1); } } } }
    S = { relief, land, foreign, riverA, seaDist, coastDist, elev, shade, forest, marsh, south, rivD, rid, stream, ids, seeds, isLand, isRiver, riverPolys };
    // 산 봉우리 자리 (지역 극대값) · 나무 자리 (지터 격자)
    const mts = [];
    for (let y = 4; y < H - 4; y += 6) for (let x = 4; x < W - 4; x += 6) {
      const jx = x + Math.floor(hash(x, y, 3) * 6) - 3, jy = y + Math.floor(hash(x, y, 4) * 6) - 3, i = jy * W + jx; if (!isLand(i)) continue;
      const e = elev[i], m = sstep(0.48, 0.8, e); if (m <= 0 || hash(x, y, 5) > m * 1.15) continue;
      mts.push({ x: jx, y: jy, e, w: Math.round(8 + 16 * m + hash(x, y, 6) * 5), s: hash(x, y, 7) });
    }
    const trees = [];
    for (let y = 2; y < H - 2; y += 3) for (let x = 2; x < W - 2; x += 3) {
      const jx = x + Math.floor(hash(x, y, 13) * 3) - 1, jy = y + Math.floor(hash(x, y, 14) * 3) - 1, i = jy * W + jx;
      if (!isLand(i) || isRiver(i) || stream[i]) continue;
      const e = elev[i]; if (e > 0.9) continue;
      const base = Math.pow(forest[i], 1.4) * (0.35 + 1.1 * fbm(jx / 18, jy / 18, 15)) * (1 - 0.7 * sstep(0.78, 0.9, e)) + 0.35 * sstep(0.5, 0.7, e) * (1 - sstep(0.8, 0.9, e));
      trees.push({ x: jx, y: jy, i, d: base, r: hash(x, y, 16), conifer: e > 0.55 || south[i] < 0.25 ? hash(x, y, 17) < 0.75 : hash(x, y, 17) < 0.2, k: Math.floor(hash(x, y, 18) * 4) });
    }
    S.mts = mts; S.trees = trees;
    // 칸마다 경작 후보 텍셀 (기본 순서: 중심에서 가깝고, 낮고, 강가인 곳부터)
    S.cand = ids.map(() => []);
    for (let i = 0; i < N; i++) { const k = rid[i]; if (k < 0 || isRiver(i) || stream[i] || elev[i] > 0.6) continue; S.cand[k].push(i); }
    S.landN = ids.map((id, k) => S.cand[k].length);
    // 경작 후보의 고정 점수 (잡음 배율·높이·강가) — 해마다 다시 계산하지 않는다
    S.cMul = S.cand.map(c => Float32Array.from(c, i => 0.75 + 0.5 * fbm((i % W) * T / 6, ((i / W) | 0) * T / 6, 61)));
    S.cAdd = S.cand.map(c => Float32Array.from(c, i => elev[i] * 45 - (S.rivD[i] < 14 ? 6 : 0)));
    // 칸의 테두리 상자(텍셀)와 포구 자리(가장 가까운 바다)
    S.box = ids.map(id => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of GEO.poly[id]) { x0 = Math.min(x0, x / T); y0 = Math.min(y0, y / T); x1 = Math.max(x1, x / T); y1 = Math.max(y1, y / T); } return [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)]; });
    S.pier = ids.map(id => { const cx = Math.round(GEO.center[id][0] / T), cy = Math.round(GEO.center[id][1] / T); let best = null, bd = 1e9;
      for (let dy = -60; dy <= 60; dy += 2) for (let dx = -60; dx <= 60; dx += 2) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= W || y >= H || isLand(y * W + x)) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [x, y]; } }
      return best; });
    S.kOf = {}; ids.forEach((id, k) => S.kOf[id] = k);
    S.ms = performance.now() - t0;
    return S;
  }


  // ---------- 칠하기 ----------
  // clip: 이번에 다시 칠하는 직사각형 [x0, y0, x1, y1) — 그 밖의 텍셀은 건드리지 않는다
  let buf = null, occ = null, clip = [0, 0, 0, 0];
  const inClip = (x, y) => x >= clip[0] && y >= clip[1] && x < clip[2] && y < clip[3];
  const put = (x, y, v) => { if (inClip(x, y)) buf[y * W + x] = v; };
  function shadow(rows, x0, y0) { for (let r = 0; r < rows.length; r++) { const row = rows[r]; for (let c = 0; c < row.length; c++) { if (row[c] === '.') continue; const x = x0 + c + 1, y = y0 + r + 1; if (inClip(x, y) && (row[c + 1] === undefined || row[c + 1] === '.' || r === rows.length - 1)) buf[y * W + x] = blendP(buf[y * W + x], [16, 14, 10], 0.38); } } }
  // 집 둘레의 어두운 테두리: 땅과 맞붙어 보이지 않고 한 채 한 채가 사물로 떨어져 보이게
  function outline(rows, x0, y0) { const at = (r, c) => r >= 0 && r < rows.length && c >= 0 && c < rows[r].length && rows[r][c] !== '.';
    for (let r = -1; r <= rows.length; r++) for (let c = -1; c <= (rows[0] || '').length; c++) { if (at(r, c)) continue;
      if (at(r - 1, c) || at(r + 1, c) || at(r, c - 1) || at(r, c + 1)) { const x = x0 + c, y = y0 + r; if (inClip(x, y)) buf[y * W + x] = blendP(buf[y * W + x], [22, 16, 10], 0.55); } } }
  function blit(rows, x0, y0, colorOf) { for (let r = 0; r < rows.length; r++) { const row = rows[r]; for (let c = 0; c < row.length; c++) { const ch = row[c]; if (ch === '.') continue; const v = colorOf(ch, r, c); if (v != null) put(x0 + c, y0 + r, v); } } }
  // 빛과 그늘의 색: 해 받는 비탈은 따뜻하게, 그늘진 비탈은 푸르스름하게. 높은 곳은 조금 서늘하게
  const SUN = [246, 226, 170], SHADOW = [14, 24, 40];
  function lightTint(v, sh, e) {
    if (sh > 0.52) v = blendP(v, SUN, Math.min(0.3, (sh - 0.52) * 0.6));
    else if (sh < 0.48) v = blendP(v, SHADOW, Math.min(0.4, (0.48 - sh) * 0.9));
    if (e > 0.45) v = blendP(v, [70, 84, 96], Math.min(0.16, (e - 0.45) * 0.4));
    return v;
  }
  // 바탕은 채도를 조금 낮춘 흙빛으로: 집·논밭·국경 같은 도트 사물이 또렷이 떠 보이게
  const desat = v => { const [r, g, b] = unpack(v), l = r * 0.3 + g * 0.55 + b * 0.15; return pack([r, g, b].map(c => Math.round(c + (l - c) * 0.16 + (c < 128 ? -3 : 0)))); };
  const lvl = (v, x, y, n = 4) => Math.min(n - 1, Math.floor(v * n + (dith(x, y) - 0.5)));
  function snowLine(i, season) { const s = S.south[i]; return season === 3 ? 0.3 + 0.45 * s : season === 0 ? 0.84 + 0.3 * s : season === 2 ? 0.95 + 0.2 * s : 1.3; }

  // 계절 바탕: 땅·바다·강·눈. 게임 상태와 무관하므로 계절마다 한 번만 칠해 둔다
  const groundCache = [];
  function groundOf(season) {
    if (groundCache[season]) return groundCache[season];
    const keep = buf; buf = new Uint32Array(N); paintGround(season); const g = buf; buf = keep;
    return groundCache[season] = g;
  }
  // 화면을 멈추지 않도록 다른 계절 바탕은 조금씩 나눠 미리 칠해 둔다
  const warming = {};
  function warm(season) {
    if (!S || groundCache[season] || warming[season]) return; warming[season] = true;
    const g = new Uint32Array(N); let y = 0;
    const step = () => { const keep = buf; buf = g; const y1 = Math.min(H, y + 120); paintGround(season, y, y1); buf = keep; y = y1; if (y < H) setTimeout(step, 0); else { groundCache[season] = g; delete warming[season]; } };
    setTimeout(step, 0);
  }
  function paintGround(season, ya = 0, yb = H) {
    const { elev, isLand, isRiver, seaDist, coastDist, foreign, marsh, stream, south } = S;
    for (let y = ya; y < yb; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!isLand(i)) {
        if (foreign[i] > 127) { const sh = 0.5 + (fbm(x / 20, y / 20, 41) - 0.5) * 0.6, fade = clamp01(seaDist[i] / 160 + (fbm(x / 30, y / 30, 40) - 0.5) * 0.5); const v = PAL.rockG[season][lvl(sh, x, y)]; if (fade > 0.75 + (dith(x, y) - 0.5) * 0.2) { buf[i] = PAL.sea[1]; continue; } buf[i] = blendP(v, [26, 40, 46], 0.4 + 0.5 * fade); continue; }
        const d0 = seaDist[i], d = d0 < 3 ? d0 : d0 * (0.6 + 0.8 * fbm(x / 40, y / 40, 42)) + (dith(x, y) - 0.5) * 3;
        let k = d < 2 ? 7 : d < 7 ? 6 : d < 16 ? 5 : d < 34 ? 4 : d < 70 ? 3 : 2;
        const nz = fbm(x / 14, y / 7, 43); if (k > 2 && k < 7 && nz > 0.66 && ((x + y) & 1)) k--;
        if (d >= 2 && d < 3.5 && hash(x, y, 44) < 0.35) { buf[i] = PAL.foam; continue; }
        buf[i] = PAL.sea[k]; if (k <= 4 && hash(x >> 1, y, 45) < 0.004) buf[i] = PAL.sea[k + 2];
        if (d0 < 26) buf[i] = blendP(buf[i], [92, 150, 138], 0.3 * Math.pow(1 - d0 / 26, 1.5) * (0.8 + 0.4 * dith(x, y)));                       // 얕은 물: 옅은 청록
        else if (k >= 3 && k <= 5 && y % 5 === 0 && (x + ((y / 5) | 0) * 7) % 13 < 2 && fbm(x / 18, y / 18, 47) > 0.5) buf[i] = PAL.sea[k + 1];   // 잔물결
        // 갯벌: 서해·남해의 낮은 바닷가 (만조선 바깥 얕은 곳에 진흙빛)
        if (d0 < 7 && x < W * 0.5 && !foreign[i] && fbm(x / 10, y / 10, 48) > 0.55 - 0.03 * (7 - d0) && season !== 3) { const m = 1 - d0 / 7; if (dith(x, y) < m * 1.4) buf[i] = blendP(buf[i], hash(x, y, 49) < 0.2 ? [96, 112, 104] : [112, 100, 78], 0.55 + 0.3 * m); }
        // 물가 그늘: 북서쪽 빛을 받은 땅이 남동쪽 물에 드리우는 그림자 (뭍이 물 위로 솟아 보이게)
        if (d0 < 6 && x > 2 && y > 2 && (isLand(i - W - 1) || isLand(i - 2 * W - 2) || isLand(i - 3 * W - 2))) buf[i] = blendP(buf[i], [8, 16, 24], 0.32);
        continue;
      }
      if (isRiver(i)) { const cold = season === 3 && south[i] < 0.45; const ed = !isRiver(i - 1) || !isRiver(i - W);   // 북서쪽 기슭에 그늘
        buf[i] = cold ? PAL.ice[hash(x, y, 46) < 0.15 ? 2 : (x + y) & 1] : ed ? PAL.river[0] : (x + 2 * y) % 9 === 0 && hash(x, y, 46) < 0.6 ? P('#6f9ea2') : PAL.river[(x + y) & 1 ? 1 : 2]; continue; }
      if (stream[i]) { buf[i] = season === 3 && south[i] < 0.5 ? PAL.ice[1] : PAL.river[1]; continue; }
      const e = elev[i], sh = S.shade[i], mtn = sstep(0.55, 0.72, e + (fbm(x / 9, y / 9, 47) - 0.5) * 0.1);
      let r;
      if (e > snowLine(i, season) + (fbm(x / 7, y / 7, 48) - 0.5) * 0.12) r = PAL.snow;
      else if (mtn > 0.5) r = e > 0.86 + (fbm(x / 10, y / 10, 49) - 0.5) * 0.16 ? PAL.rock : PAL.rockG[season];
      else if (coastDist[i] < 3 && e < 0.2 && S.marsh[i] < 0.4) r = PAL.sand;
      else if (marsh[i] > 0.35 && fbm(x / 12, y / 12, 50) < marsh[i] + 0.15 || (S.rivD[i] < 5 && e < 0.12 && fbm(x / 8, y / 8, 51) > 0.62)) r = PAL.marsh[season];
      else r = fbm(x / 26, y / 26, 52) > 0.55 ? PAL.meadow[season] : PAL.grass[season];
      // 남쪽 겨울: 눈이 드문드문
      if (season === 3 && r !== PAL.snow && r !== PAL.rock) { const cover = clamp01(1.25 - 1.35 * south[i] + e * 0.6); if (fbm(x / 9, y / 9, 53) * 0.6 + dith(x, y) * 0.4 < cover) { buf[i] = PAL.snow[lvl(sh, x, y)]; continue; } }
      { const rl = S.relief[i], v2 = sh * 1.25 - 0.12 + rl * 2.2 + (fbm(x / 16, y / 16, 54) - 0.5) * 0.26 + (hash(x, y, 57) - 0.5) * 0.08;
        let v = lightTint(r[Math.min(3, Math.max(0, Math.floor(v2 * 4 + (dith(x, y) - 0.5) * 0.45)))], sh, e);
        // 골짜기·낮은 들은 살짝 그늘지고, 산 능선은 해 받는 쪽에 밝은 등줄기
        if (rl < -0.012) v = blendP(v, SHADOW, Math.min(0.28, -rl * 5));
        else if (rl > 0.03 && e > 0.4 && sh > 0.5 && hash(x, y, 58) < 0.55) v = blendP(v, r === PAL.snow ? [250, 250, 245] : [222, 206, 160], Math.min(0.35, (rl - 0.03) * 6));
        else if (rl > 0.045 && e > 0.5 && sh < 0.45) v = blendP(v, [30, 28, 34], 0.3);   // 그늘진 바위 등성이
        // 숲 가장자리: 관목·풀결 점
        if (r !== PAL.snow && S.forest[i] > 0.22 && S.forest[i] < 0.5 && season !== 3 && hash(x, y, 59) < 0.07) v = (season === 2 ? PAL.autumn[3] : PAL.leaf[1])[hash(x, y, 60) < 0.5 ? 1 : 2];
        // 물가는 강보다 살짝 높아 보이게: 강 바로 옆 땅에 그늘진 둑
        if (S.rivD[i] < 1.6 && !isRiver(i)) v = blendP(v, [40, 34, 24], 0.3);
        buf[i] = desat(v); }
      if (r === PAL.marsh[season]) { const w = fbm(x / 4, y / 3, 55); if (w > 0.62) buf[i] = season === 3 ? PAL.ice[0] : PAL.river[w > 0.7 ? 1 : 0]; else if (hash(x, y, 56) < 0.06 && season !== 3) buf[i] = PAL.dry[2][1]; }
    }
  }

  // 경작지: 칸의 농지 비중 × 넓이만큼, 중심 취락과 마을에서 가까운 곳부터 채운다.
  // FIELD_SHOW: 데이터의 농지 비중을 얼마나 그대로 그릴지 (1 = 전부). 들판이 논밭으로만 덮이지 않게 줄여 그린다
  const FIELD_SHOW = 0.45, FIELD_WILD = 0.1;
  function fieldCount(r, k) { const L = landOf(r); return Math.round(S.landN[k] * L.farm * (r.wild ? FIELD_WILD : FIELD_SHOW)); }
  function fieldsFor(r, k, core) {
    const n = fieldCount(r, k);
    if (!n) return [];
    const pts = [GEO.center[r.id]].concat((r.vil || []).map(v => [v.x, v.y]));
    const [ccx, ccy] = GEO.center[r.id], cand = S.cand[k], mul = S.cMul[k], add = S.cAdd[k], sc = [];
    for (let j = 0; j < cand.length; j++) { const i = cand[j], x = (i % W) * T, y = ((i / W) | 0) * T;
      if (plotFallow(i)) continue;                                   // 묵정밭·덤불: 논밭이 한 덩어리로 붙지 않게 사이를 비운다
      if (((x - ccx) / 1.3) ** 2 + ((y - ccy) / 0.8) ** 2 <= core * core) continue;
      let d = 1e9; for (const p of pts) { const dd = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (dd < d) d = dd; }
      sc.push([Math.sqrt(d) * mul[j] + add[j], i]); }
    sc.sort((a, b) => a[0] - b[0]);
    return sc.slice(0, n).map(s => s[1]);
  }
  // 논밭 한 뙈기(7×5 텍셀)의 자리와 그 뙈기를 비워 둘지
  const plotOf = i => { const x = i % W, y = (i / W) | 0, off = Math.floor(hash(0, (y / 5) | 0, 62) * 7); return [Math.floor((x + off) / 7), (y / 5) | 0, off]; };
  const plotFallow = i => { const [px, py] = plotOf(i); return hash(px, py, 66) < 0.22; };
  function paintFields(season, fieldSet, k2w) {
    for (const [i, irr, k] of fieldSet) {
      const x = i % W, y = (i / W) | 0; if (!inClip(x, y)) continue;
      const wk = k2w[k];
      const off = Math.floor(hash(0, (y / 5) | 0, 62) * 7), px = Math.floor((x + off) / 7), py = (y / 5) | 0, h = hash(px, py, 63);   // 논밭 한 뙈기
      const paddy = (S.rivD[i] < 16 || irr) && h < (irr ? 0.85 : 0.6) && wk !== 'drought';
      const R = (paddy ? PAL.paddy : PAL.dry)[wk === 'drought' && season < 3 ? 2 : season];
      const bund = y % 5 === 0 || (x + off) % 7 === 0;
      let v = R[h < 0.33 ? 0 : h < 0.66 ? 1 : 2];
      const h2 = hash(px, py, 66);
      if (season < 3 && !paddy && h2 < 0.14) v = blendP(PAL.dry[0][1], [120, 98, 66], 0.3);           // 쉬는 밭: 갈아엎은 흙
      else if (season === 1 && h2 > 0.86) v = blendP(v, [196, 176, 92], 0.3);                          // 일찍 익는 뙈기
      if (bund) v = season === 3 && S.south[i] < 0.6 ? PAL.snow[2] : blendP(R[0], season === 2 ? [110, 96, 56] : [78, 100, 52], 0.5);   // 두렁: 풀이 난 둑
      else if (wk === 'drought' && season < 3 && hash(x, y, 65) < 0.18) v = PAL.dry[0][0];                 // 가뭄: 갈라진 흙
      else if (!paddy && season < 2 && (y & 1)) v = R[0];
      else if (paddy && season === 0 && hash(x, y, 64) < 0.12) v = PAL.river[2];
      else if (season === 3 && fbm(x / 9, y / 9, 53) * 0.6 + dith(x, y) * 0.4 < clamp01(1.25 - 1.35 * S.south[i])) v = PAL.snow[3];
      buf[i] = v;
    }
  }
  function paintYard(cx, cy, rx, ry, season) {
    const C2 = season === 3 ? [196, 196, 190] : [152, 130, 90];
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (!inClip(x, y)) continue; const i = y * W + x; if (!S.isLand(i) || S.isRiver(i) || S.stream[i]) continue;
      const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2); if (d > 1) continue;
      if (d < 0.7 || dith(x, y) < (1 - d) * 3.3) buf[i] = blendP(buf[i], C2, 0.42 + (hash(x, y, 91) - 0.5) * 0.12);
    }
  }
  // 물의 해: 큰물은 강가 낮은 땅을 물에 잠기게, 가뭄은 풀빛을 누렇게 바랜다 (칸 단위, 그해의 물)
  function paintWater(k2w, season) {
    for (let y = clip[1]; y < clip[3]; y++) for (let x = clip[0]; x < clip[2]; x++) {
      const i = y * W + x, k = S.rid[i]; if (k < 0) continue; const wk = k2w[k]; if (wk !== 'flood' && wk !== 'drought') continue;
      if (S.isRiver(i) || S.stream[i]) continue;
      // 큰물: 강에서 가까운 낮은 땅만 잠긴다 (가장자리는 점점이 물웅덩이)
      // 여름에 가장 넓고, 봄·가을엔 물웅덩이만 남으며, 겨울엔 보이지 않는다
      if (wk === 'flood') { if (season === 3) continue; const rd = S.rivD[i]; if (rd > 10) continue; const e = S.elev[i], v = 1 - rd / 10 - e * 4 + (fbm(x / 5, y / 5, 81) - 0.5) * 0.7 - (season === 1 ? 0 : 0.3);
        if (v > 0.45 || (v > 0.15 && dith(x, y) < v)) buf[i] = PAL.river[hash(x, y, 82) < 0.2 ? 2 : (x ^ y) & 1]; }
      else if (season !== 3 && S.elev[i] < 0.6 && ((x + 2 * y) % 3 === 0)) buf[i] = blendP(buf[i], [150, 122, 72], 0.4);
    }
  }
  // 픽셀 선 (브레젠험)
  function pline(a, b, fn) { let [x0, y0] = a, [x1, y1] = b; x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, n = 0;
    for (;;) { fn(x0, y0, n++); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
  const toT = p => [p[0] / T, p[1] / T];
  function paintRoad(a, b, main, season, seed) {
    const pts = noisyLine(a, b, 0.12, 3, seededRng('road' + seed)).map(toT);
    for (let k = 0; k < pts.length - 1; k++) pline(pts[k], pts[k + 1], (x, y, n) => {
      const i = y * W + x; if (!S.isLand(i)) return;
      if (S.isRiver(i) || S.stream[i]) { put(x, y, PAL.bridge[n & 1]); if (main) put(x + 1, y, PAL.bridge[0]); return; }
      if (S.elev[i] > 0.75) return;
      if (!main && (n & 3) === 3) return;
      const v = main ? PAL.road[season === 3 ? 0 : 1] : PAL.path; put(x, y, v); occ[i] = 1; if (main) { occ[i + 1] = 1; put(x + 1, y, PAL.road[season === 3 ? 1 : 2]); }
    });
  }

  // 취락: 인구로 집 수가, 시설로 특수 건물이, 단계로 집 모양이 정해진다. 집 i의 자리는 늘 같다 → 자라면 집이 '더해진다'
  function houseCount(pop) { return Math.max(2, Math.round(Math.sqrt(pop) / 7.5)); }
  function tierOf(r) { return r.pop >= 9000 ? 3 : r.pop >= 5000 ? 2 : r.pop >= 2500 ? 1 : 0; }
  const advOf = f => !!(f && (f.stage >= 5 || f.commandery));
  const vilHuts = (r, v) => Math.max(1, Math.min(4, Math.round(Math.sqrt(villagePop(r, v)) / 12)));
  function settlementSprites(r, season, list, mode) {
    const f = r.owner ? G.factions[r.owner] : null, tier = tierOf(r), [wx, wy] = GEO.center[r.id], cx = Math.round(wx / T), cy = Math.round(wy / T);
    const n = houseCount(mainPop(r)), adv = advOf(f), cap = f && f.capital === r.id;
    const spots = []; const GA = 2.39996;
    const spacing = tier >= 2 ? 2.5 : 2.8;
    for (let k = 0, tries = 0; spots.length < n + 6 && tries < 400; k++, tries++) {
      const a = k * GA + hash(k, 0, r.id.length) * 0.6, rad = Math.sqrt(k + 0.5) * spacing + hash(k, 1, 7) * 1.5;
      const x = Math.round(cx + Math.cos(a) * rad * 1.3), y = Math.round(cy + Math.sin(a) * rad * 0.8), i = y * W + x;
      if (!S.isLand(i) || S.isRiver(i) || S.elev[i] > 0.72) continue; spots.push([x, y, rad]);
    }
    const outer = spots.slice(0, n).reduce((m, s) => Math.max(m, s[2]), 3);
    // 공공 건물은 중심 가까이
    let idx = 0; const take = () => spots[idx++] || [cx, cy, 0];
    const add = (name, x, y, extra) => list.push(Object.assign({ spr: name, x, y, z: y }, extra || {}));
    if (tier >= 2 || cap) { const [x, y] = take(); if (cap && f && f.isState || cap && adv) add(adv ? 'palace' : 'hall', x - (adv ? 6 : 4), y - (adv ? 6 : 4)); else add(adv && tier >= 3 ? 'tile' : 'hall', x - 4, y - 4); }
    if (bl(r, 'market')) { const [x, y] = take(); add('stall', x - 4, y - 2); add('stall2', x + 1, y - 1); add('stall', x - 1, y + 2); }
    if (bl(r, 'granary')) for (let g = 0; g < Math.min(3, bl(r, 'granary') + tier); g++) { const [x, y] = take(); add('granary', x - 2, y - 4); }
    if (bl(r, 'workshop')) { const [x, y] = take(); add('kiln', x - 1, y - 3, { smoke: 1 }); }
    if (bl(r, 'smelter')) { const [x, y] = take(); add('furnace', x - 2, y - 3, { smoke: 2 }); }
    for (; idx < n; ) { const [x, y] = take(); const h = hash(idx, 9, r.id.length);
      const kind = tier === 0 ? (h < 0.85 ? 'pit' : 'hut') : tier === 1 ? (h < 0.5 ? 'pit' : 'hut') : tier === 2 ? (h < 0.2 ? 'pit' : adv && h > 0.85 ? 'tile' : 'hut') : (adv && h > 0.6 ? 'tile' : h < 0.1 ? 'pit' : 'hut');
      // 밥 짓는 연기: 굶주리는 해에는 오르지 않는다. 겨울엔 더 많은 집에서
      const s = SPR[kind], hungry = f && f.famine, sm = !hungry && kind !== 'tile' && hash(idx, 11, r.id.length) < (season === 3 ? 0.45 : 0.22);
      add(kind, x - (s[0].length >> 1), y - s.length + 1, sm ? { smoke: 3, sw: s[0].length } : null); }
    // 무너진 취락: 잃은 인구만큼 무너진 집터가 남는다 (인구를 되찾으면 사라짐)
    { const lost = ruinLost(r); if (lost > 0.05) for (let j = 0, m = Math.max(1, Math.min(6, Math.round(lost * 8))); j < m; j++) { const [x, y] = take(); add(j & 1 ? 'rubble2' : 'rubble', x - 2, y - 2); } }
    if (bl(r, 'altar')) { const a = -0.9 + hash(1, 2, 3); add('sotdae', Math.round(cx + Math.cos(a) * (outer + 5)), Math.round(cy + Math.sin(a) * (outer + 5)) - 8); }
    // 방어 시설: 목책(1단계) → 토성(2단계 이상)
    const wl = bl(r, 'walls');
    if (wl) list.push({ ring: wl >= 2 ? 'earth' : 'pal', x: cx, y: cy, rx: Math.round((outer + 2.5) * 1.3), ry: Math.round((outer + 2.5) * 0.8), z: cy - 1000 });
    // 포구: 가장 가까운 바닷가에 잔교와 배
    const best = bl(r, 'port') && S.pier[S.kOf[r.id]];
    if (best) { list.push({ pier: [cx, cy, best[0], best[1]], z: best[1] }); add('boat', best[0] + 2, best[1] + 1); if (bl(r, 'port') > 1 || tier >= 2) add('boat', best[0] - 6, best[1] + 4); }
    if (cap && f && mode === 'political') add('flag', cx + 4, cy - 14, { color: hex(f.color) });
    // 마을: 작은 움집 무리
    for (const v of r.vil || []) { const vx = Math.round(v.x / T), vy = Math.round(v.y / T), m = vilHuts(r, v);
      for (let k = 0; k < m; k++) { const a = k * GA + hash(k, 3, vx) * 2, rad = Math.sqrt(k) * 3.6; const x = Math.round(vx + Math.cos(a) * rad * 1.1), y = Math.round(vy + Math.sin(a) * rad * 0.8);
        if (!S.isLand(y * W + x) || S.isRiver(y * W + x)) continue; add(hash(k, 4, vy) < 0.7 ? 'pit' : 'hut', x - 2, y - 3); } }
    return { cx, cy, outer };
  }
  function drawRing(o, season) {
    const pal = o.ring === 'pal';
    for (let a = 0; a < 6.283; a += 0.5 / Math.max(o.rx, o.ry)) {
      if (a > 1.35 && a < 1.8) continue;                      // 남문
      const x = Math.round(o.x + Math.cos(a) * o.rx), y = Math.round(o.y + Math.sin(a) * o.ry), i = y * W + x;
      if (!S.isLand(i) || S.isRiver(i)) continue;
      if (pal) { put(x, y, HOUSE.y); if (((x + y) & 1) === 0) put(x, y - 1, season === 3 ? PAL.snow[3] : HOUSE.Y); else put(x, y - 1, HOUSE.p); }
      else { const top = y < o.y; put(x, y - 1, season === 3 ? PAL.snow[3] : RING_C[top ? 0 : 1]); put(x, y, RING_C[2]); put(x, y + 1, RING_C[3]); if ((x * 7 + y) % 9 === 0) put(x, y - 2, RING_C[4]); }
    }
  }
  const SMOKE = ['#9a958c', '#b5b0a6', '#cbc6bc'].map(P);
  const RING_C = ['#b49a68', '#a68d5e', '#7e6844', '#4f4129', '#6f6250'].map(P), INK = P('#1d1812');
  function treeSprite(t, season) {
    const x = t.x, y = t.y, sh = S.shade[t.i], tint = v => lightTint(v, sh, 0);
    if (t.conifer) {
      const g = PAL.pine; const rows = TREE_C;
      shadow(rows, x - 2, y - 6); blit(rows, x - 2, y - 6, ch => ch === 't' ? PAL.trunk : tint(season === 3 && (ch === 'a') ? PAL.snow[3] : ch === 'a' ? g[2] : ch === 'b' ? g[1] : g[0]));
    } else {
      const g = season === 2 ? PAL.autumn[t.k] : PAL.leaf[season];
      const rows = season === 3 ? TREE_W : TREE_D;
      shadow(rows, x - 2, y - 4); blit(rows, x - 2, y - 4, ch => ch === 't' ? PAL.trunk : tint(g[ch === 'a' ? 2 : ch === 'b' ? 1 : 0]));
      if (season === 0 && t.r < 0.12) put(x - 1, y - 3, PAL.blossom);           // 봄: 진달래·산벚
    }
  }
  const TREE_C = ['..a..', '.aab.', '.abb.', 'aabbc', '.abc.', 'aabbc', '..t..'], TREE_W = ['.a.a.', 'a.b.a', '.bab.', '..b..', '..t..'], TREE_D = ['.aab.', 'aaabc', 'abbbc', '.bcc.', '..t..'];
  function mountainSprite(m, season) {
    const w = m.w, h = Math.round(w * (0.55 + 0.25 * m.s)), x0 = m.x, y0 = m.y, cap = m.e > snowLine(m.y * W + m.x, season) - 0.05, bare = m.e > 0.95 || cap;
    const L = PAL.rock, G2 = PAL.rockG[season];
    for (let r = 0; r < h; r++) {
      const t = r / h, half = Math.round((w / 2) * (0.08 + 0.92 * t) + (hash(x0, y0 + r, 70) - 0.5) * 1.6), mid = Math.round((hash(x0, y0 + r, 71) - 0.5) * 2 * t);
      for (let c = -half; c <= half; c++) {
        const x = x0 + c, y = y0 - h + r; if (!inClip(x, y)) continue; const lit = c < mid;
        const snow = cap && t < 0.3 + 0.08 * Math.sin(c * 1.7 + x0) + (season === 3 ? 0.3 : 0);
        const rocky = bare ? t < 0.45 + (hash(x, y, 72) - 0.5) * 0.2 : t < 0.12; let v = snow ? PAL.snow[lit ? 3 : 1] : (rocky ? L : G2)[lit ? (c < mid - half * 0.5 ? 3 : 2) : (c > half - 1 ? 0 : 1)];
        if (!snow && !rocky && hash(x, y, 73) < 0.18) v = PAL.pine[lit ? 2 : 0];
        if (c === half || (c === -half && r > 0)) v = snow ? PAL.snow[0] : rocky ? L[0] : PAL.pine[0];
        buf[y * W + x] = lightTint(v, S.shade[y * W + x], 0);
      }
    }
  }
  const SPR_COLOR = (season, ch, r) => { if (season === 3 && r <= 1 && /[oRrtk]/.test(ch)) return PAL.snow[ch === 'R' || ch === 't' ? 3 : 2]; if (season === 3 && r === 2 && ch === 'R') return PAL.snow[2]; return HOUSE[ch]; };

  // ---------- 칸의 표시 서명: 그림을 바꾸는 값이 달라졌을 때만 다시 칠한다 ----------
  const BLD = ['market', 'granary', 'workshop', 'smelter', 'altar', 'walls', 'port', 'irrigation', 'road'];
  function roadOK(r, q) { if (!q || q.wild || r.wild) return false; const ca = ctlOf(r), cb = ctlOf(q); return !!(ca && ca === cb) || !!(bl(r, 'road') || bl(q, 'road')); }
  // ---------- 전쟁의 흔적 (도트) ----------
  // 규칙이 남긴 기록(G.scars의 불탄 마을·망친 들, r.ruin)만 읽는다. 해가 갈수록 옅어지고 풀이 덮는다
  const scarYears = () => (typeof WARMAP !== 'undefined' ? WARMAP.scarYears : 8);
  const scarFade = e => clamp01(1 - (G.year - e.yr) / (scarYears() + 1));
  function scarsOf(id) {
    const out = [], Y = scarYears(); if (!G.scars) return out;
    for (const e of G.scars) if (e.rid === id && (e.k === 'burn' || e.k === 'field') && G.year - e.yr <= Y && G.year >= e.yr) out.push(e);
    return out;
  }
  const ruinLost = r => r.ruin && !r.wild && r.ruin.pop0 > 0 ? clamp01(1 - r.pop / r.ruin.pop0) : 0;
  function scarSig(r) { return scarsOf(r.id).map(e => e.k[0] + (G.year - e.yr) + (e.px != null ? Math.round(e.px * 4) : '')).join(',') + (ruinLost(r) > 0.05 ? 'R' + Math.round(ruinLost(r) * 6) : ''); }
  // 망친 들: 이 칸의 논밭을 검게 탄 그루터기와 짓밟힌 줄로
  const ASH = [[34, 27, 21], [58, 44, 31], [86, 68, 46]];
  function paintFieldScars(fieldSet, ks) {
    const f = {}; for (const k of ks) { let m = 0; for (const e of scarsOf(S.ids[k])) if (e.k === 'field') m = Math.max(m, scarFade(e)); if (m) f[k] = m; }
    for (const [i, , k] of fieldSet) { const t = f[k]; if (!t) continue; const x = i % W, y = (i / W) | 0; if (!inClip(x, y)) continue;
      const h = hash(x, y, 141); if (h > 0.25 + 0.7 * t) continue;
      const c = (x + y) % 4 === 0 ? ASH[0] : ASH[h < 0.4 ? 1 : 2]; buf[i] = blendP(buf[i], c, 0.35 + 0.5 * t); }
  }
  // 불탄 마을: 잿더미 얼룩 + 검은 기둥. 그해에는 불씨, 두 해까지는 연기
  function paintBurns(ks, list) {
    for (const k of ks) { const r = G.regions[S.ids[k]];
      for (const e of scarsOf(r.id)) { if (e.k !== 'burn') continue; const t = scarFade(e), age = G.year - e.yr;
        const c = GEO.center[r.id], cx = Math.round((e.px != null ? e.px : c[0] + 5) / T), cy = Math.round((e.py != null ? e.py : c[1] + 4) / T), rx = 6, ry = 4;
        for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) { if (!inClip(x, y)) continue; const i = y * W + x; if (!S.isLand(i) || S.isRiver(i)) continue;
          const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2); if (d > 1) continue;
          if ((d < 0.55 || dith(x, y) < (1 - d) * 2.2) && hash(x, y, 142) < 0.35 + 0.65 * t) buf[i] = blendP(buf[i], ASH[hash(x, y, 143) < 0.5 ? 0 : 1], 0.45 + 0.45 * t); }
        if (t > 0.3) list.push({ spr: 'burnt', x: cx - 3, y: cy - 2, z: cy, ember: age < 1 });
        if (age < 1) for (let j = 0; j < 4; j++) { const ex = cx - 3 + Math.floor(hash(j, cx, 144) * 7), ey = cy - 1 + Math.floor(hash(j, cy, 145) * 3); put(ex, ey, j & 1 ? HOUSE.f : HOUSE.F); }
        if (age < 2) list.push({ smokeCol: 1, x: cx, y: cy - 3, z: cy + 0.5, n: age < 1 ? 7 : 4 });
      } }
  }
  function sigOf(k, mode, fr) {
    const r = G.regions[S.ids[k]]; if (!r) return '-';
    const life = mode !== 'nature', c = ctlOf(r), f = r.owner ? G.factions[r.owner] : null;
    let s = (life ? 'L' : 'N') + Math.round(fr * 40);
    if (life) {
      const wk = waterKind(waterOf(r));
      s += '|' + (r.wild ? 'w' : '') + houseCount(mainPop(r)) + '/' + tierOf(r) + '/' + (advOf(f) ? 1 : 0) + (f && f.famine ? 'F' : '') + (f && f.capital === r.id ? 'c' + (f.isState ? 1 : 0) : '') +
        '|' + BLD.map(b => bl(r, b) || 0).join('') + '|' + fieldCount(r, k) + '|' + (wk === 'flood' || wk === 'drought' ? wk : '') +
        '|' + (r.vil || []).map(v => Math.round(v.x * 4) + ',' + Math.round(v.y * 4) + ':' + vilHuts(r, v)).join(';') +
        '|' + GEO.adj[r.id].filter(nb => roadOK(r, G.regions[nb]) || roadOK(G.regions[nb] || {}, r)).sort().join(',') + '|' + scarSig(r);
    }
    if (mode === 'political') s += '|' + (c ? c + G.factions[c].color + (r.owner ? '' : 's') : '') + '|' + GEO.adj[r.id].map(nb => { const q = G.regions[nb]; return q ? ctlOf(q) || '' : ''; }).join(',') + (f && f.capital === r.id ? '*' : '');
    return s;
  }
  // 숲의 밀도는 칸의 산림 비중을 따른다 (개간하면 숲이 줄어든다)
  const forestFrac = () => S.ids.map(id => { const r = G.regions[id]; if (!r) return 1; const L = landOf(r), B = LAND_T[r.terrain]; return Math.round(40 * clamp01(0.35 + 0.9 * L.forest / Math.max(0.05, B.forest + 0.1))) / 40; });

  // ---------- 직사각형 하나 칠하기 ----------
  function paintRect(rect, season, mode, fr) {
    clip = rect;
    const g = groundOf(season);
    for (let y = rect[1]; y < rect[3]; y++) buf.set(g.subarray(y * W + rect[0], y * W + rect[2]), y * W + rect[0]);
    const life = mode !== 'nature';
    // 이 직사각형에 닿을 수 있는 칸만 계산한다 (여백: 집·담장·나무가 칸 밖으로 조금 나간다)
    const M = 24, near = k => { const b = S.box[k], p = S.pier[k]; const hit = (x0, y0, x1, y1) => x0 - M < rect[2] && x1 + M > rect[0] && y0 - M < rect[3] && y1 + M > rect[1]; return hit(b[0], b[1], b[2], b[3]) || (p && hit(p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8)); };
    const ks = []; for (let k = 0; k < S.ids.length; k++) if (G.regions[S.ids[k]] && near(k)) ks.push(k);
    occ = new Uint8Array(N);
    const list = [];
    const clearE = (cx, cy, rx, ry) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (x >= 0 && y >= 0 && x < W && y < H && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) occ[y * W + x] = 1; };
    const k2w = {};
    if (life) {
      const cores = {};
      for (const k of ks) { const r = G.regions[S.ids[k]]; const wk = waterKind(waterOf(r)); k2w[k] = wk;
        if (r.wild) continue; const c = settlementSprites(r, season, list, mode); cores[k] = c; clearE(c.cx, c.cy, (c.outer + 3) * 1.3, (c.outer + 3) * 0.8);
        for (const v of r.vil || []) clearE(v.x / T, v.y / T, 5, 4); }
      // 취락 마당: 집들 아래만 다져진 흙빛. 가장자리는 점점이 풀로 흩어져 땅과 구분된다
      for (const k in cores) { const c = cores[k], r = G.regions[S.ids[k]]; paintYard(c.cx, c.cy, (c.outer + 1.5) * 1.3, (c.outer + 1.5) * 0.8, season);
        for (const v of r.vil || []) paintYard(Math.round(v.x / T), Math.round(v.y / T), 4.5, 3, season); }
      const fieldSet = [];
      for (const k of ks) { const r = G.regions[S.ids[k]], irr = bl(r, 'irrigation') > 0, c = cores[k];
        for (const i of fieldsFor(r, k, c ? (c.outer + 4.5) * T : 0)) { if (occ[i]) continue; fieldSet.push([i, irr, k]); occ[i] = 1; } }
      paintFields(season, fieldSet, k2w);
      paintFieldScars(fieldSet, ks);
      paintWater(k2w, season);
      paintBurns(ks, list);
      // 길: 같은 세력의 이웃 취락 사이. 도로 시설이 있으면 큰길
      const done = new Set();
      for (const k of ks) { const r = G.regions[S.ids[k]]; if (r.wild) continue;
        for (const nb of GEO.adj[r.id]) { const q = G.regions[nb]; if (!q || q.wild || done.has(nb + '|' + r.id) || !roadOK(r, q)) continue; done.add(r.id + '|' + nb);
          paintRoad(GEO.center[r.id], GEO.center[nb], bl(r, 'road') || bl(q, 'road'), season, r.id < nb ? r.id + nb : nb + r.id); }
        for (const v of r.vil || []) paintRoad(GEO.center[r.id], [v.x, v.y], false, season, r.id + v.name);
      }
    }
    // 스프라이트 (위에서 아래로) — 직사각형에 닿는 것만
    const R0 = rect[0] - 14, R1 = rect[2] + 14, Y0 = rect[1] - 2, Y1 = rect[3] + 22;
    for (const m of S.mts) if (m.x + m.w > rect[0] && m.x - m.w < rect[2] && m.y >= rect[1] && m.y - m.w < rect[3]) list.push({ mt: m, z: m.y });
    for (const t of S.trees) { if (t.x < R0 || t.x > R1 || t.y < Y0 || t.y > Y1) continue; const k = S.rid[t.i]; if (occ[t.i] || occ[t.i - 2 * W]) continue; const d = t.d * (k >= 0 ? fr[k] : 1); if (t.r < d * 0.95) list.push({ tree: t, z: t.y }); }
    list.sort((a, b) => a.z - b.z);
    for (const o2 of list) {
      if (o2.mt) mountainSprite(o2.mt, season);
      else if (o2.tree) treeSprite(o2.tree, season);
      else if (o2.ring) drawRing(o2, season);
      else if (o2.smokeCol) { for (let j = 0; j < o2.n; j++) { const sx = o2.x + Math.round(Math.sin(j * 0.9) * (j / 3)), sy = o2.y - j * 2; put(sx, sy, SMOKE[Math.min(2, j >> 1)]); if (j > 2) put(sx + 1, sy, SMOKE[2]); } }
      else if (o2.pier) { pline([o2.pier[0] + (o2.pier[2] - o2.pier[0]) * 0.6, o2.pier[1] + (o2.pier[3] - o2.pier[1]) * 0.6], [o2.pier[2] + 2, o2.pier[3] + 1], (x, y) => { put(x, y, PAL.bridge[1]); put(x, y + 1, PAL.bridge[0]); }); }
      else if (o2.spr === 'flag') { for (let k = 0; k < 7; k++) put(o2.x, o2.y + k, HOUSE.y); const fc = pack(o2.color), fd = pack(mixc(o2.color, [0, 0, 0], 0.35)); for (let k = 0; k < 4; k++) { put(o2.x + 1 + k, o2.y, fc); put(o2.x + 1 + k, o2.y + 1, k === 3 ? fd : fc); put(o2.x + 1 + k, o2.y + 2, fd); } }
      else if (o2.spr === 'burnt') { blit(SPR.burnt, o2.x, o2.y, ch => ch === 'e' ? (o2.ember && hash(o2.x, o2.y, 146) < 0.5 ? HOUSE.f : HOUSE.e) : HOUSE[ch]); }
      else { const tone = hash(o2.x, o2.y, 90); if (o2.spr !== 'sotdae') { shadow(SPR[o2.spr], o2.x, o2.y); outline(SPR[o2.spr], o2.x, o2.y); } blit(SPR[o2.spr], o2.x, o2.y, (ch, r) => { const v = SPR_COLOR(season, ch, r); return (ch === 'R' || ch === 'r' || ch === 's') && v === HOUSE[ch] ? (tone < 0.3 ? blendP(v, [70, 60, 40], 0.25) : tone > 0.75 ? blendP(v, [210, 190, 140], 0.18) : v) : v; });
        if (o2.smoke === 3) { const cx = o2.x + o2.sw - 2; put(cx, o2.y - 1, SMOKE[0]); put(cx + 1, o2.y - 3, SMOKE[1]); put(cx, o2.y - 5, SMOKE[2]); }
        else if (o2.smoke) for (let k = 0; k < 4; k++) put(o2.x + 1 + (k & 1), o2.y - 2 - k * 2, o2.smoke === 2 && k === 0 ? HOUSE.F : HOUSE[k < 2 ? 'g' : 'G']); }
    }
    if (mode === 'political') paintPolitics(ks);
    occ = null;
  }
  // 정치 지도: 자연을 덮지 않도록 옅은 점무늬 + 세력 경계선(양쪽 색 두 줄)
  function paintPolitics(ks) {
    const col = S.ids.map(id => { const r = G.regions[id], c = r && ctlOf(r); return c ? hex(G.factions[c].color) : null; });
    const sub = S.ids.map(id => { const r = G.regions[id]; return r && !r.owner && ctlOf(r); });
    for (let y = clip[1]; y < clip[3]; y++) for (let x = clip[0]; x < clip[2]; x++) { const i = y * W + x, k = S.rid[i]; if (k < 0 || !col[k]) continue;
      if (sub[k] ? ((x + y) % 6 === 0) : ((x + y) & 1) === 0 && (x & 1) === 0) buf[i] = blendP(buf[i], col[k], sub[k] ? 0.55 : 0.28); }
    const kset = new Set(ks.map(k => S.ids[k]));
    for (const e of GEO.edges) {
      if (!kset.has(e.a) && !kset.has(e.b)) continue;
      const ra = G.regions[e.a], rb = G.regions[e.b], ca = ra && ctlOf(ra), cb = rb && ctlOf(rb); if (ca === cb) continue;
      const [ax, ay] = GEO.center[e.a], [bx, by] = GEO.center[e.b], pts = e.pts.map(toT);
      const colA = ca && pack(mixc(hex(G.factions[ca].color), [255, 255, 255], 0.15)), colB = cb && pack(hex(G.factions[cb].color));
      for (let k = 0; k < pts.length - 1; k++) pline(pts[k], pts[k + 1], (x, y, n) => {
        if (ca) put(x + Math.sign(ax / T - x), y + Math.sign(ay / T - y), colA);
        if (cb) put(x + Math.sign(bx / T - x), y + Math.sign(by / T - y), colB);
        if ((n & 1) === 0) put(x, y, INK);
      });
    }
  }

  // ---------- 바깥에서 쓰는 부분 ----------
  // 화면에 붙은 캔버스 하나와, 마지막으로 칠한 상태(계절·모드·칸 서명)를 기억한다
  let cv = null, g2 = null, img = null, last = null, diffs = [];
  // 범례용: 스프라이트 하나를 작은 캔버스로 (실제 지도와 같은 색)
  function icon(name, z = 3) {
    const rows = SPR[name], h = rows.length, w = Math.max(...rows.map(r => r.length)), c = document.createElement('canvas'); c.width = w * z; c.height = h * z;
    const g = c.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < rows[y].length; x++) { const ch = rows[y][x]; if (ch === '.') continue; const v = HOUSE[ch]; if (v == null) continue; const [R, G2, B] = unpack(v); g.fillStyle = `rgb(${R},${G2},${B})`; g.fillRect(x * z, y * z, z, z); }
    return c.toDataURL();
  }
  function attach(parent) {
    cv = document.createElement('canvas'); cv.id = 'pixmap'; cv.width = W; cv.height = H; cv.setAttribute('aria-hidden', 'true');
    parent.insertBefore(cv, parent.firstChild); g2 = cv.getContext('2d');
    return cv;
  }
  // 바뀐 칸만 다시 칠한다. 계절이나 보기가 바뀌면 전체를 다시 칠한다. 반환: 다시 칠한 칸 수 (-1 = 전체)
  function update(o) {
    const season = o.season | 0, mode = o.mode || 'life';
    if (!S) build();
    const t0 = performance.now();
    const fr = forestFrac(), sig = S.ids.map((id, k) => sigOf(k, mode, fr[k]));
    // 무엇이 바뀌었나: 집·논밭·숲·성벽·집터를 지난번 그림과 견준다 (지도에 잠깐 띄우는 변화 표시용)
    const sum = S.ids.map((id, k) => { const r = G.regions[id]; if (!r || r.wild) return null; return [houseCount(mainPop(r)), fieldCount(r, k), tierOf(r), bl(r, 'walls') || 0, Math.round(fr[k] * 40), Math.round(ruinLost(r) * 6)]; });
    diffs = [];
    if (last && last.sum && mode !== 'nature') for (let k = 0; k < sum.length; k++) { const a = last.sum[k], b = sum[k]; if (!a || !b) continue;
      const p = [], d = (j, name, up) => { const v = b[j] - a[j]; if (v) p.push({ t: `${name} ${v > 0 ? '+' : '−'}${Math.abs(v)}`, up: up ? v > 0 : v < 0 }); };
      d(0, '집', 1); d(1, '논밭', 1); if (b[2] !== a[2]) p.push({ t: b[2] > a[2] ? '마을이 커짐' : '마을이 줄어듦', up: b[2] > a[2] });
      if (b[3] !== a[3]) p.push({ t: b[3] > a[3] ? (b[3] >= 2 ? '토성' : '목책') : '성벽 무너짐', up: b[3] > a[3] });
      if (b[4] < a[4]) p.push({ t: '숲 개간', up: true }); else if (b[4] > a[4]) p.push({ t: '숲이 돌아옴', up: true });
      if (b[5] > a[5]) p.push({ t: '집터 무너짐', up: false }); else if (b[5] < a[5]) p.push({ t: '다시 지음', up: true });
      if (p.length) diffs.push({ id: S.ids[k], parts: p }); }
    let dirty;
    if (!last || last.season !== season || last.mode !== mode || o.full) dirty = null;
    else { dirty = []; for (let k = 0; k < sig.length; k++) if (sig[k] !== last.sig[k]) dirty.push(k); if (!dirty.length) { S.updMs = 0; last.sum = sum; return 0; } if (dirty.length > 30) dirty = null; }
    if (!buf || buf.length !== N) buf = new Uint32Array(N);
    if (!img) img = new ImageData(new Uint8ClampedArray(buf.buffer), W, H);
    if (!dirty) { paintRect([0, 0, W, H], season, mode, fr); if (g2) g2.putImageData(img, 0, 0); }
    else {
      // 바뀐 칸의 상자(+여백)를 겹치는 것끼리 합쳐 칠한다
      const M = 20; let rects = dirty.map(k => { const b = S.box[k], p = bl(G.regions[S.ids[k]], 'port') || (last.port && last.port[k]) ? S.pier[k] : null; let r = [b[0] - M, b[1] - M, b[2] + M, b[3] + M]; if (p) r = [Math.min(r[0], p[0] - 12), Math.min(r[1], p[1] - 10), Math.max(r[2], p[0] + 12), Math.max(r[3], p[1] + 10)]; return r.map((v, j) => Math.max(0, Math.min(j & 1 ? H : W, v))); });
      for (let merged = true; merged;) { merged = false; for (let a = 0; a < rects.length && !merged; a++) for (let b = a + 1; b < rects.length; b++) { const A = rects[a], B = rects[b]; if (A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3]) { rects[a] = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])]; rects.splice(b, 1); merged = true; break; } } }
      for (const r of rects) { paintRect(r, season, mode, fr); if (g2) g2.putImageData(img, 0, 0, r[0], r[1], r[2] - r[0], r[3] - r[1]); }
    }
    last = { season, mode, sig, sum, port: S.ids.map(id => { const r = G.regions[id]; return !!(r && bl(r, 'port')); }) };
    S.updMs = performance.now() - t0;
    return dirty ? dirty.length : -1;
  }
  // 확대·이동: 다시 칠하지 않고 CSS 변환만 바꾼다. 텍셀이 화면에서 1.5px보다 크면 계단 모양을 그대로 살린다
  function place(vb, rect) {
    if (!cv) return;
    const s = Math.min(rect.width / vb[2], rect.height / vb[3]), ox = (rect.width - vb[2] * s) / 2 - vb[0] * s, oy = (rect.height - vb[3] * s) / 2 - vb[1] * s;
    cv.style.transform = `translate(${ox.toFixed(2)}px,${oy.toFixed(2)}px) scale(${(s * T).toFixed(5)})`;
    cv.classList.toggle('crisp', s * T >= 1.5);
  }
  function reset() { last = null; }
  // 한 장으로 그려 돌려준다 (시험·저장용)
  function render(o) { const keepLast = last, keepG = g2; g2 = null; last = null; update(o); last = keepLast; g2 = keepG;
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.slice().buffer), W, H), 0, 0); if (cv && keepLast) { last = null; } return c; }
  return { icon, get diff() { return diffs; }, T, W, H, build, update, place, attach, reset, render, warm, ready: s => !!groundCache[s], get S() { return S; }, get canvas() { return cv; }, houseCount, tierOf, SPR, HOUSE, PAL, FIELD_SHOW };
})();
