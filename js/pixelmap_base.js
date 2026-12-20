// ===== 그림 지도 바탕 (pixelmap.js에서 나눔): 잡음·색·계절 팔레트·스프라이트·정적 층(build) =====
// 게임 상태를 읽지 않는다. pixelmap.js의 PIX가 이 값들을 그대로 꺼내 쓴다. 규칙과 무관한 화면 전용 파일.
const PIXBASE = (() => {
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

  // 해안선 살리기 (그림 지도 전용, 규칙의 땅 모양은 그대로): 다각형 해안은 매끈해서 몰입이 깨진다.
  // 서해·남해는 리아스식(손가락 같은 반도·깊은 만·다도해), 동해는 비교적 곧은 해안으로 땅 마스크를 흔든다.
  function roughCoast(land, foreign, seeds) {
    const L = i => land[i] > 127, sd = distField(L), cd = distField(i => !L(i));
    const out = new Uint8Array(land);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, sg = L(i) ? cd[i] : -sd[i]; if (sg > 80 || sg < -160 || foreign[i] > 127) continue;
      const lx = x / W, ly = y / H;
      // 리아스 정도: 반도 서해안·남해안이 가장 높고, 동해안·만주 북쪽은 낮다
      const ria = Math.max(sstep(0.6, 0.42, lx) * sstep(0.5, 0.62, ly), sstep(0.8, 0.86, ly) * sstep(0.74, 0.62, lx), 0.35 * sstep(0.62, 0.42, lx) * sstep(0.56, 0.42, ly));
      const A = 4 + 52 * ria;
      // 굽은 좌표로 비틀어 만과 곶이 한 방향으로 늘어서지 않게
      const wx = x + 60 * (fbm(x / 90, y / 90, 90) - 0.5), wy = y + 60 * (fbm(x / 90, y / 90, 91) - 0.5);
      const n = 0.5 * (ridged(wx / 40, wy / 40, 92) - 0.5) + 0.3 * (fbm(wx / 15, wy / 15, 93) - 0.5) + 0.2 * (fbm(x / 5, y / 5, 94) - 0.5);
      let v = sg + A * n * 2.6;
      // 다도해: 바다 쪽 멀리까지 작은 섬들 (남해·서해에 많이)
      if (sg < 0 && ria > 0.2) { const isl = fbm(x / 10, y / 10, 95) * 0.7 + fbm(x / 45, y / 45, 96) * 0.5; if (isl > 0.79 + (-sg) / (480 * ria)) v = 1; }
      out[i] = v > 0 ? 255 : 0;
    }
    // 취락 자리는 물에 잠기지 않게 원래 땅을 둘레째 지킨다
    for (const s of seeds) { if (!s) continue; const cx = Math.round(s[0] / T), cy = Math.round(s[1] / T);
      for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) { if (dx * dx + dy * dy > 196) continue; const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const j = y * W + x; if (land[j] > 127) out[j] = 255; } }
    // 외딴 한 점짜리 뭍·물은 지운다 (도트가 지저분해 보이지 않게)
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, me = out[i] > 127; let same = 0;
      for (const j of [i - 1, i + 1, i - W, i + W]) if ((out[j] > 127) === me) same++;
      land[i] = same === 0 ? (me ? 0 : 255) : out[i]; }
  }

  function build() {
    const t0 = performance.now();
    const ids = REGIONS.map(d => d.id), seeds = ids.map(id => GEO.center[id]), terr = REGIONS.map(d => d.terrain);
    const land = maskOf(g => { polyPath(g, GEO.mainland); g.fill(); polyPath(g, GEO.jeju); g.fill(); polyPath(g, GEO.north); g.fill(); });
    const landN = maskOf(g => { polyPath(g, GEO.north); g.fill(); });   // 만주 땅: 칸 나누기를 한반도와 따로 한다 (geo.js와 같게)
    const foreign = maskOf(g => { for (const k in FOREIGN_LL) { polyPath(g, FOREIGN_LL[k].map(p => proj(p[0], p[1]))); g.fill(); } });
    // 하천: 상류는 가늘고 하류로 갈수록 넓다. 게임과 같은 잡음 곡선을 쓴다
    const riverPolys = RIVER_POLYS;
    const riverA = maskOf(g => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const rp of riverPolys) { g.lineWidth = rp.w; g.beginPath(); rp.pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); } });
    roughCoast(land, foreign, seeds);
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
    // 고도 층: 16비트 지도처럼 높이를 몇 단으로 끊어, 단이 바뀌는 곳에 벼랑 선(그늘·햇빛)을 그린다
    const band = new Int8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, e = elev[i]; if (e < 0) { band[i] = -1; continue; }
      const eb = e + (fbm(x / 13, y / 13, 62) - 0.5) * 0.05; band[i] = eb < 0.22 ? 0 : Math.min(9, 1 + Math.floor((eb - 0.22) / 0.085)); }
    S = { band, relief, land, foreign, riverA, seaDist, coastDist, elev, shade, forest, marsh, south, rivD, rid, stream, ids, seeds, isLand, isRiver, riverPolys };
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


  return { T, W, H, N, hash, vnoise, fbm, ridged, BAYER, dith, clamp01, sstep, hex, pack, P, mixc, ramp, unpack, blendP, PAL, HOUSE, SPR, maskOf, polyPath, distField, segDist, lineDist, build };
})();
