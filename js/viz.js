// ===== 계통도 시각화: 기술 계통도 · 문명 계통도 · 지도와 이어지는 작은 장치 (화면 전용) =====
// pixelmap.js와 같은 원칙: 게임 상태를 읽기만 한다. 규칙·수치·저장 형식은 건드리지 않는다.
// 미감은 '고대의 기록물' — 먹색·황토 한지, 붓으로 그은 듯 끝이 가늘어지는 선, 청동거울·민무늬토기·세형동검의 단순한 문양.
// 문양은 모두 직접 그린 도형이고, 모든 수치는 올려 두기(툴팁)나 작은 글자로 읽을 수 있다.
//
// 다른 층 붙이기 (기술–국가 특성 연결 작업용):
//   VIZ.techLayers.push({ id: 'affinity', node(ctx) { return 'SVG 문자열' }, tip(ctx) { return 'HTML 문자열' }, under: false })
//   ctx = { f, t, x, y, r, st, col, cur } — 노드 중심(x, y), 인장 반지름 r, 상태 st(done·open·cond·req·stage·future), 갈래 색 col
//   node()는 인장 위(under: true면 인장 아래)에 그려지고, tip()은 툴팁 끝에 붙는다. 둘 다 상태를 읽기만 해야 한다.
//   예: 친화도 음영 = under 층의 원, 채택률 고리 = r+6 둘레의 호, 방식 표시 = 오른쪽 위 작은 마름모, 숙련 막대 = 이름 아래 막대.

const VIZ = {
  // 갈래별 광물 안료 색 (세력 색은 채도 0.34~0.48·밝기 0.42~0.57의 고른 색상환이라, 갈래 색은 그보다 진하거나 흙빛으로 비켜 잡았다)
  BR_COL: { agri: '#cf9f4e', prod: '#b2543a', mil: '#4f9c84', soc: '#8a90b8', trade: '#2f78b8' },
  BR_PIG: { agri: '황토', prod: '대자(쇠)', mil: '동록', soc: '먹청', trade: '쪽빛' },
  techLayers: [],
  bandLayers: [],      // (f, band{br,y,h}, col) → SVG 문자열: 갈래 띠 왼쪽에 붙는 층
  mirrorLayers: [],    // (f, c, {cx, cy, R}) → SVG 문자열: 청동거울에 붙는 층
  seen: {},            // 이번 접속 중에 본 기술 습득 해 { fid: { techId: year } } — 저장하지 않는다
  open: null,          // 'tech' | 'civ' | null

  // ---------- 공통 ----------
  routes() { return typeof TECH_ROUTES !== 'undefined' ? TECH_ROUTES : typeof TECH_VARIANTS !== 'undefined' ? TECH_VARIANTS : {}; },
  still() { return !(typeof UI !== 'undefined' && UI.motion && UI.motion()); },
  f() { return G && G.player && G.factions[G.player]; },
  n: v => (+v).toFixed(1),
  esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  mix(a, b, t) {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  },
  // 근거 표시 [기록]·[고고]·[가설]을 작은 낙관 배지로
  seals(text) {
    const out = [], K = { '기록': 'rec', '고고': 'arc', '가설': 'hyp' };
    const body = String(text || '').replace(/\[(기록|고고|가설)([^\]]*)\]/g, (m, k, rest) => { out.push(`<span class="vz-seal ${K[k]}" title="${VIZ.esc(k + rest)}">${k}</span>`); return ''; }).replace(/\s+$/, '');
    return { body, badges: out.join('') };
  },
  // 붓선: 3차 곡선을 따라 폭이 처음에 차오르고 끝으로 가늘어지는 면으로 그린다
  brush(p0, c1, c2, p3, w, tail = 0.18) {
    const N = 20, L = [], R = [];
    const at = (t, i) => { const u = 1 - t; return u * u * u * p0[i] + 3 * u * u * t * c1[i] + 3 * u * t * t * c2[i] + t * t * t * p3[i]; };
    for (let k = 0; k <= N; k++) {
      const t = k / N, x = at(t, 0), y = at(t, 1), t2 = Math.min(1, t + 0.01), t1 = Math.max(0, t - 0.01);
      let dx = at(t2, 0) - at(t1, 0), dy = at(t2, 1) - at(t1, 1); const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const ww = w * (t < 0.12 ? 0.55 + 0.45 * t / 0.12 : 1 - (1 - tail) * Math.pow((t - 0.12) / 0.88, 1.4)) / 2;
      L.push([x - dy * ww, y + dx * ww]); R.push([x + dy * ww, y - dx * ww]);
    }
    const n = VIZ.n;
    return 'M' + L.map(p => n(p[0]) + ',' + n(p[1])).join('L') + 'L' + R.reverse().map(p => n(p[0]) + ',' + n(p[1])).join('L') + 'Z';
  },
  // 갈래 문양 (지름 약 2s): 이삭 · 덩이쇠 · 세형동검 · 잔줄무늬 거울 · 둥근 돈
  glyph(br, s) {
    const n = VIZ.n;
    if (br === 'agri') { // 이삭: 줄기 + 낟알 세 쌍 + 잎
      let d = `M0,${n(s)}L0,${n(-s * 0.95)}`;
      for (let i = 0; i < 3; i++) { const y = -s * 0.75 + i * s * 0.38; d += `M0,${n(y + s * 0.18)}q${n(-s * 0.42)},${n(-s * 0.08)} ${n(-s * 0.4)},${n(-s * 0.36)}q${n(s * 0.3)},${n(s * 0.02)} ${n(s * 0.4)},${n(s * 0.36)}M0,${n(y + s * 0.18)}q${n(s * 0.42)},${n(-s * 0.08)} ${n(s * 0.4)},${n(-s * 0.36)}q${n(-s * 0.3)},${n(s * 0.02)} ${n(-s * 0.4)},${n(s * 0.36)}`; }
      d += `M0,${n(s * 0.55)}q${n(s * 0.5)},${n(-s * 0.1)} ${n(s * 0.75)},${n(-s * 0.5)}`;
      return { d, fill: false };
    }
    if (br === 'prod') { // 덩이쇠: 양끝이 벌어진 쇠판
      const w = s * 0.32, h = s * 0.95, e = s * 0.62;
      return { d: `M${n(-e)},${n(-h)}L${n(e)},${n(-h)}Q${n(w)},${n(-h * 0.55)} ${n(w)},0Q${n(w)},${n(h * 0.55)} ${n(e)},${n(h)}L${n(-e)},${n(h)}Q${n(-w)},${n(h * 0.55)} ${n(-w)},0Q${n(-w)},${n(-h * 0.55)} ${n(-e)},${n(-h)}Z M0,${n(-h * 0.7)}L0,${n(h * 0.7)}`, fill: true };
    }
    if (br === 'mil') { // 세형동검: 가는 날, 마디(결입부), 등대
      const h = s * 1.05, w = s * 0.24;
      return { d: `M0,${n(-h)}Q${n(w * 1.1)},${n(-h * 0.4)} ${n(w)},${n(-h * 0.05)}L${n(w * 0.55)},${n(h * 0.1)}L${n(w * 0.95)},${n(h * 0.3)}L${n(w * 0.7)},${n(h * 0.62)}L${n(w * 1.9)},${n(h * 0.66)}L${n(w * 1.9)},${n(h * 0.76)}L${n(w * 0.4)},${n(h * 0.76)}L${n(w * 0.4)},${n(h)}L${n(-w * 0.4)},${n(h)}L${n(-w * 0.4)},${n(h * 0.76)}L${n(-w * 1.9)},${n(h * 0.76)}L${n(-w * 1.9)},${n(h * 0.66)}L${n(-w * 0.7)},${n(h * 0.62)}L${n(-w * 0.95)},${n(h * 0.3)}L${n(-w * 0.55)},${n(h * 0.1)}L${n(-w)},${n(-h * 0.05)}Q${n(-w * 1.1)},${n(-h * 0.4)} 0,${n(-h)}Z`, fill: true, ridge: `M0,${n(-h * 0.85)}L0,${n(h * 0.6)}` };
    }
    if (br === 'soc') { // 잔줄무늬 거울: 테 + 꼭지 둘 + 빗금
      let d = `M${n(-s)},0a${n(s)},${n(s)} 0 1,0 ${n(2 * s)},0a${n(s)},${n(s)} 0 1,0 ${n(-2 * s)},0M${n(-s * 0.62)},0a${n(s * 0.62)},${n(s * 0.62)} 0 1,0 ${n(s * 1.24)},0a${n(s * 0.62)},${n(s * 0.62)} 0 1,0 ${n(-s * 1.24)},0`;
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; d += `M${n(Math.cos(a) * s * 0.66)},${n(Math.sin(a) * s * 0.66)}L${n(Math.cos(a) * s * 0.95)},${n(Math.sin(a) * s * 0.95)}`; }
      d += `M${n(-s * 0.36)},${n(-s * 0.08)}a${n(s * 0.13)},${n(s * 0.13)} 0 1,0 ${n(s * 0.26)},0a${n(s * 0.13)},${n(s * 0.13)} 0 1,0 ${n(-s * 0.26)},0M${n(s * 0.1)},${n(-s * 0.08)}a${n(s * 0.13)},${n(s * 0.13)} 0 1,0 ${n(s * 0.26)},0a${n(s * 0.13)},${n(s * 0.13)} 0 1,0 ${n(-s * 0.26)},0`;
      return { d, fill: false };
    }
    // trade: 둥근 돈 (가운데 네모 구멍)
    const q = s * 0.3;
    return { d: `M${n(-s * 0.9)},0a${n(s * 0.9)},${n(s * 0.9)} 0 1,0 ${n(s * 1.8)},0a${n(s * 0.9)},${n(s * 0.9)} 0 1,0 ${n(-s * 1.8)},0Z M${n(-q)},${n(-q)}L${n(-q)},${n(q)}L${n(q)},${n(q)}L${n(q)},${n(-q)}Z`, fill: 'evenodd', rim: true };
  },
  glyphSVG(br, s, cls) {
    const g = this.glyph(br, s);
    if (g.fill === 'evenodd') return `<path d="${g.d}" class="${cls} gf" fill-rule="evenodd"/><path d="M${this.n(-s * 0.72)},0a${this.n(s * 0.72)},${this.n(s * 0.72)} 0 1,0 ${this.n(s * 1.44)},0a${this.n(s * 0.72)},${this.n(s * 0.72)} 0 1,0 ${this.n(-s * 1.44)},0" class="${cls} gs2"/>`;
    return g.fill ? `<path d="${g.d}" class="${cls} gf"/>${g.ridge ? `<path d="${g.ridge}" class="${cls} gs2"/>` : ''}` : `<path d="${g.d}" class="${cls} gs"/>`;
  },
  // 한지 바탕: 섬유 질감을 SVG 필터(feTurbulence)로 한 번 그려 CSS 배경으로 재사용한다
  paper() {
    if (this._paper) return this._paper;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360'><filter id='p' x='0' y='0'><feTurbulence type='fractalNoise' baseFrequency='0.012 0.09' numOctaves='3' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.86  0 0 0 0 0.72  0 0 0 0 0.48  0 0 0 0.9 -0.32'/></filter><filter id='q' x='0' y='0'><feTurbulence type='fractalNoise' baseFrequency='0.55' numOctaves='2' seed='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.1  0 0 0 0 0.07  0 0 0 0 0.04  0 0 0 0.55 -0.2'/></filter><rect width='360' height='360' filter='url(%23p)' opacity='.12'/><rect width='360' height='360' filter='url(%23q)' opacity='.55'/></svg>`;
    return (this._paper = `url("data:image/svg+xml;utf8,${svg.replace(/#/g, '%23').replace(/"/g, "'")}")`);
  },
  // 전체 화면 판 열기
  shell(kind, title, sub, body) {
    let el = document.getElementById('viz');
    if (!el) { el = document.createElement('div'); el.id = 'viz'; document.body.appendChild(el); this.keys(); }
    el.className = 'vz-' + kind + (this.still() ? ' still' : '');
    el.style.setProperty('--paper', this.paper());
    el.innerHTML = `<div class="vz-head"><div class="vz-title"><h2>${title}</h2><small>${sub}</small></div><div class="vz-tools" id="vzTools"></div><button class="vz-x" onclick="VIZ.close()" title="닫기 (Esc)">닫기 ✕</button></div>${body}`;
    this.open = kind;
    return el;
  },
  close() { const el = document.getElementById('viz'); if (el) el.remove(); this.open = null; this.hideTip(); },
  keys() {
    if (this._keys) return; this._keys = true;
    document.addEventListener('keydown', e => {
      if (!this.open || !document.getElementById('viz')) return;
      const modalOpen = !document.getElementById('modal').classList.contains('hidden');
      if (modalOpen) return;
      if (e.key === 'Escape') { this.close(); e.stopPropagation(); }
      else if (e.key === 'Enter') e.stopPropagation();   // 계통도를 보는 동안 Enter로 해가 넘어가지 않게
    }, true);
  },
  // ---------- 툴팁 ----------
  showTip(html, ev) {
    let t = document.getElementById('vzTip');
    if (!t) { t = document.createElement('div'); t.id = 'vzTip'; document.body.appendChild(t); }
    t.innerHTML = html; t.style.display = 'block';
    this.moveTip(ev);
  },
  moveTip(ev) {
    const t = document.getElementById('vzTip'); if (!t || !ev) return;
    const w = t.offsetWidth, h = t.offsetHeight, W = window.innerWidth, H = window.innerHeight;
    let x = ev.clientX + 18, y = ev.clientY + 14;
    if (x + w > W - 8) x = ev.clientX - w - 18;
    if (y + h > H - 8) y = Math.max(8, H - h - 8);
    t.style.left = x + 'px'; t.style.top = y + 'px';
  },
  hideTip() { const t = document.getElementById('vzTip'); if (t) t.style.display = 'none'; },
  // ---------- 확대·이동 (휠·끌기) ----------
  panZoom(svg, fit) {
    const st = { vb: fit.slice(), fit, drag: null, moved: false };
    const apply = () => svg.setAttribute('viewBox', st.vb.map(v => v.toFixed(1)).join(' '));
    const pt = e => { const r = svg.getBoundingClientRect(), s = Math.max(st.vb[2] / r.width, st.vb[3] / r.height), ox = (r.width * s - st.vb[2]) / 2, oy = (r.height * s - st.vb[3]) / 2; return [st.vb[0] - ox + (e.clientX - r.left) * s, st.vb[1] - oy + (e.clientY - r.top) * s, s]; };
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const [x, y] = pt(e), k = Math.exp(Math.sign(e.deltaY) * 0.14), [vx, vy, vw, vh] = st.vb;
      const nw = clamp(vw * k, fit[2] * 0.25, fit[2] * 1.6), kk = nw / vw;
      st.vb = [x - (x - vx) * kk, y - (y - vy) * kk, vw * kk, vh * kk]; apply();
    }, { passive: false });
    svg.addEventListener('pointerdown', e => { if (e.button !== 0) return; st.drag = [e.clientX, e.clientY, st.vb[0], st.vb[1]]; st.moved = false; });
    window.addEventListener('pointermove', e => {
      if (!st.drag) return; const [sx, sy, vx, vy] = st.drag, dx = e.clientX - sx, dy = e.clientY - sy;
      if (!st.moved && Math.hypot(dx, dy) < 4) return;
      st.moved = true; svg.classList.add('dragging'); VIZ.hideTip();
      const s = pt(e)[2]; st.vb[0] = vx - dx * s; st.vb[1] = vy - dy * s; apply();
    });
    window.addEventListener('pointerup', () => { st.drag = null; svg.classList.remove('dragging'); setTimeout(() => { st.moved = false; }, 0); });
    st.reset = () => { st.vb = fit.slice(); apply(); };
    apply();
    return st;
  },
};

// =====================================================================
// 1단계 — 기술 계통도
// =====================================================================
Object.assign(VIZ, {
  T: { R: 22, CW: 196, RH: 80, X0: 112, Y0: 70, SG: 30, PAD: 10 },
  // 배치: 가로 = 정치 단계(같은 단계 안의 선후는 작은 열), 세로 = 갈래 띠. 같은 칸은 세로로 나눈다. 좌표는 모두 데이터에서 계산
  techLayout() {
    const { CW, RH, X0, Y0, SG, PAD } = this.T;
    const ts = TECHS.filter(t => !t.future), BR = Object.keys(TECH_BRANCHES), sub = {};
    const subOf = t => sub[t.id] != null ? sub[t.id] : (sub[t.id] = Math.max(0, ...t.req.map(id => TECH_BY[id]).filter(r => r && r.stage === t.stage && !r.future).map(r => subOf(r) + 1)));
    ts.forEach(subOf);
    const stages = [...new Set(ts.map(t => t.stage))].sort((a, b) => a - b);
    const cols = {}; let x = X0;
    for (const s of stages) { const n = 1 + Math.max(...ts.filter(t => t.stage === s).map(t => sub[t.id])); cols[s] = { x, n, w: n * CW }; x += n * CW + SG; }
    const W = x - SG + 24, pos = {}, bands = [];
    let y = Y0;
    for (const br of BR) {
      const cell = {};
      for (const t of ts.filter(t => t.br === br)) (cell[t.stage + '|' + sub[t.id]] = cell[t.stage + '|' + sub[t.id]] || []).push(t);
      const rows = Math.max(1, ...Object.values(cell).map(a => a.length)), h = rows * RH + PAD * 2;
      for (const k in cell) {
        const [s, c] = k.split('|').map(Number), arr = cell[k];
        // 선행 기술이 위에 있는 것을 위로: 선행의 평균 높이로 정렬 (교차 줄이기)
        arr.sort((a, b) => { const m = t => { const ps = t.req.map(id => pos[id]).filter(Boolean); return ps.length ? ps.reduce((q, p) => q + p.y, 0) / ps.length : 0; }; return m(a) - m(b); });
        arr.forEach((t, i) => { pos[t.id] = { x: cols[s].x + c * CW + CW / 2, y: y + PAD + (rows - arr.length) * RH / 2 + (i + 0.5) * RH - 8, t }; });
      }
      bands.push({ br, y, h }); y += h;
    }
    return { pos, bands, cols, stages, W, H: y + 20 };
  },
  // 선행 경로(조상)와 뒤에 열리는 기술(자손)
  techAnc(id, acc = new Set()) { for (const r of (TECH_BY[id] || {}).req || []) if (!acc.has(r)) { acc.add(r); this.techAnc(r, acc); } return acc; },
  techDesc(id, acc = new Set()) { for (const t of TECHS) if (t.req.includes(id) && !acc.has(t.id)) { acc.add(t.id); this.techDesc(t.id, acc); } return acc; },
  techYears(f, t) {
    const cost = techCost(f, t), prog = f.research.cur === t.id ? f.research.prog : 0, rp = (f.last && f.last.rp) || 0;
    return rp > 0.05 ? Math.max(1, Math.ceil((cost - prog) / rp)) : null;
  },
  knowers(f, t) { return contacts(f).filter(o => hasTech(o, t.id)); },
  techStateLine(f, t, s) {
    if (s === 'done') { const v = UI.techVarLabel ? UI.techVarLabel(f, t) : ''; return v || '앎'; }
    if (f.research.cur === t.id) { const y = this.techYears(f, t); return `연구 중 ${Math.round(f.research.prog)}/${techCost(f, t)}${y ? ` · ${y}년` : ''}`; }
    if (s === 'open') { const y = this.techYears(f, t); return `${techCost(f, t)} RP${y ? ` · 약 ${y}년` : ''}`; }
    if (s === 'cond') return techCond(f, t);
    if (s === 'req') return '선행: ' + t.req.filter(x => !hasTech(f, x)).map(x => TECH_BY[x].name).join('·');
    if (s === 'stage') return `${STAGES[t.stage].name} 단계에서`;
    return '';
  },
  short(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; },

  techTree(sel) {
    const f = this.f(); if (!f) return;
    if (sel) this.tvSel = sel;
    const keepVB = this.open === 'tech' && this.tvPZ ? this.tvPZ.vb.slice() : null;
    const L = this.techLayout();
    const el = this.shell('tech', '기술 계통도', `${VIZ.esc(f.name)} · ${STAGES[f.stage].name} · 앎 ${f.techs.length}/${TECHS.filter(t => !t.future).length} · 연구력 ${fmt((f.last && f.last.rp) || 0, 1)}/년`,
      `<div class="vz-tbody"><svg id="vzTech" class="vz-tree" preserveAspectRatio="xMidYMid meet"></svg><aside id="vzSide" class="vz-side"></aside></div><div class="vz-steps" id="vzSteps"></div>`);
    $('#vzTools').innerHTML = `<span class="vz-leg"><i class="lg done"></i>앎 <i class="lg cur"></i>연구 중 <i class="lg open"></i>지금 연구 가능 <i class="lg lock"></i>조건 미충족 <i class="lg lost"></i>퇴화</span>
      <span class="vz-leg">${Object.keys(TECH_BRANCHES).map(b => `<i class="dot" style="background:${this.BR_COL[b]}"></i>${TECH_BRANCHES[b]}<small>${this.BR_PIG[b]}</small>`).join(' ')}</span>
      <button class="btn xs" onclick="VIZ.tvPZ&&VIZ.tvPZ.reset()">전체 보기</button>`;
    const svg = $('#vzTech');
    svg.innerHTML = this.techSVG(f, L);
    this.tvPZ = this.panZoom(svg, [0, 0, L.W, L.H]);
    if (keepVB) { this.tvPZ.vb = keepVB; svg.setAttribute('viewBox', keepVB.join(' ')); }
    this.techBind(svg, f, L);
    this.techSideRender(f);
    $('#vzSteps').innerHTML = this.stepsSVG(f);
  },
  techSVG(f, L) {
    const { R, CW, Y0 } = this.T, n = this.n, out = [];
    // 띠와 단계 머리
    for (const b of L.bands) {
      const col = this.BR_COL[b.br];
      out.push(`<rect x="8" y="${b.y + 3}" width="${L.W - 16}" height="${b.h - 6}" rx="10" fill="${col}" class="vz-band"/>`);
      out.push(`<g class="vz-brlab" transform="translate(52,${n(b.y + b.h / 2)})"><circle r="21" class="rimr" stroke="${col}"/>${this.glyphSVG(b.br, 12, 'bg')}<text y="38">${TECH_BRANCHES[b.br]}</text></g>`);
      out.push(`<path d="${this.brush([16, b.y + b.h], [L.W * 0.4, b.y + b.h + 1.5], [L.W * 0.7, b.y + b.h - 1.5], [L.W - 16, b.y + b.h], 1.6, 0.05)}" class="vz-rule"/>`);
      for (const l of this.bandLayers) { try { out.push(l(f, b, col) || ''); } catch (e) { /* 층 하나가 틀려도 계통도는 그린다 */ } }
    }
    for (const s of L.stages) {
      const c = L.cols[s], cx = c.x + c.w / 2;
      out.push(`<text x="${n(cx)}" y="${Y0 - 40}" class="vz-colh">${STAGES[s].name}</text><text x="${n(cx)}" y="${Y0 - 24}" class="vz-colsub">${s === 0 ? '처음부터' : `정치 단계 ${s}`}</text>`);
      if (s !== L.stages[0]) { const x = c.x - this.T.SG / 2; out.push(`<path d="${this.brush([x, Y0 - 30], [x + 1, Y0 + 200], [x - 1, L.H - 200], [x, L.H - 24], 1.4, 0.1)}" class="vz-colsep"/>${this.daggerMark(x, Y0 - 44)}`); }
    }
    // 선 (req)
    for (const id in L.pos) {
      const b = L.pos[id], t = b.t;
      for (const rid of t.req) {
        const a = L.pos[rid]; if (!a) continue;
        const x0 = a.x + R + 3, x1 = b.x - R - 5, dx = Math.max(30, (x1 - x0) * 0.5);
        const w = hasTech(f, rid) ? (hasTech(f, id) ? 3.6 : 3.0) : 2.4;
        out.push(`<path d="${this.brush([x0, a.y], [x0 + dx, a.y], [x1 - dx, b.y], [x1, b.y], w)}" class="vz-e ${hasTech(f, rid) ? 'k' : ''} ${hasTech(f, id) ? 'kk' : ''}" data-a="${rid}" data-b="${id}" fill="${this.BR_COL[TECH_BY[rid].br]}"/>`);
      }
    }
    // 노드
    for (const id in L.pos) out.push(this.techNode(f, L.pos[id]));
    return `<defs><radialGradient id="vzSealHi" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient></defs>${out.join('')}`;
  },
  // 세형동검 날 모양의 단계 구분 장식
  daggerMark(x, y) { return `<g transform="translate(${this.n(x)},${this.n(y)})" class="vz-dag">${this.glyphSVG('mil', 9, 'dg')}</g>`; },
  techNode(f, p) {
    const { R } = this.T, n = this.n, t = p.t, s = techState(f, t), col = this.BR_COL[t.br], cur = f.research.cur === t.id;
    const lapse = f.techLapse && f.techLapse[t.id], lost = !hasTech(f, t.id) && f.techLost && f.techLost[t.id] != null;
    const cls = ['vz-n', 'st-' + s, cur ? 'cur' : '', lapse || lost ? 'crack' : '', this.tvSel === t.id ? 'sel' : ''].join(' ');
    const ctx = { f, t, x: p.x, y: p.y, r: R, st: s, col, cur };
    const under = this.techLayers.filter(l => l.under && l.node).map(l => { try { return l.node(ctx) || ''; } catch (e) { return ''; } }).join('');
    const over = this.techLayers.filter(l => !l.under && l.node).map(l => { try { return l.node(ctx) || ''; } catch (e) { return ''; } }).join('');
    const C = 2 * Math.PI * (R + 3.5), prog = cur ? clamp(f.research.prog / Math.max(1, techCost(f, t)), 0, 1) : 0;
    // 전파: 교류하는 세력 중 이 기술을 아는 세력의 색 점
    const kn = s === 'done' ? [] : this.knowers(f, t), dots = kn.slice(0, 10).map((o, i) => { const a = -Math.PI / 2 + (i - (Math.min(10, kn.length) - 1) / 2) * 0.34; return `<circle cx="${n(Math.cos(a) * (R + 9))}" cy="${n(Math.sin(a) * (R + 9))}" r="3.4" fill="${o.color}" class="vz-kd"/>`; }).join('');
    const disc = kn.length && s !== 'done';
    const line = this.techStateLine(f, t, s), routes = this.routes()[t.id];
    const fill = s === 'done' ? col : s === 'open' || cur ? this.mix(col, '#1b150e', 0.45) : this.mix(col, '#1b150e', 0.78);
    return `<g class="${cls}" data-id="${t.id}" transform="translate(${n(p.x)},${n(p.y)})">
      ${s === 'open' && !cur ? `<circle r="${R + 7}" class="vz-breath" stroke="${col}"/>` : ''}
      ${under}
      <circle r="${R}" class="vz-seal" fill="${fill}" stroke="${s === 'done' ? '#e9c46a' : this.mix(col, '#000000', 0.3)}"/>
      ${s === 'done' || s === 'open' || cur ? `<circle r="${R}" fill="url(#vzSealHi)" class="nohit"/>` : ''}
      <circle r="${R - 4.5}" class="vz-inner"/>
      ${this.glyphSVG(t.br, R * 0.5, s === 'done' ? 'gk' : s === 'open' || cur ? 'go' : 'gl')}
      ${s === 'done' ? `<circle r="${R + 2.6}" class="vz-gold"/>` : ''}
      ${cur ? `<circle r="${R + 3.5}" class="vz-track"/><circle r="${R + 3.5}" class="vz-prog" stroke="${col}" stroke-dasharray="${n(C * prog)} ${n(C)}" transform="rotate(-90)"/>` : ''}
      ${lapse || lost ? `<path d="M${n(-R * 0.15)},${n(-R)}L${n(R * 0.05)},${n(-R * 0.45)}L${n(-R * 0.22)},${n(-R * 0.1)}L${n(R * 0.12)},${n(R * 0.3)}L${n(-R * 0.05)},${n(R)}M${n(R * 0.05)},${n(-R * 0.45)}L${n(R * 0.5)},${n(-R * 0.3)}M${n(-R * 0.22)},${n(-R * 0.1)}L${n(-R * 0.62)},${n(R * 0.02)}" class="vz-crackl"/>` : ''}
      ${dots}
      ${routes ? `<path d="M${n(-R * 0.95)},${n(-R * 0.95)}l4.5,4.5l-4.5,4.5l-4.5,-4.5z" class="vz-route ${f.techVar && f.techVar[t.id] ? 'on' : ''}"/>` : ''}
      ${over}
      <text y="${R + 18}" class="vz-name">${VIZ.esc(t.name)}</text>
      <text y="${R + 33}" class="vz-line ${s === 'cond' ? 'lk' : ''}">${VIZ.esc(this.short(line, 22))}</text>
      ${disc ? `<g transform="translate(${n(R * 0.5)},${n(-R - 8)})" class="vz-heard"><rect x="0" y="-8" width="74" height="16" rx="3"/><text x="37" y="4">전해 들음 −25%</text></g>` : ''}
    </g>`;
  },
  techBind(svg, f, L) {
    const nodes = svg.querySelectorAll('.vz-n');
    nodes.forEach(g => {
      const id = g.dataset.id;
      g.addEventListener('mouseenter', e => this.techHover(svg, id, e));
      g.addEventListener('mousemove', e => this.moveTip(e));
      g.addEventListener('mouseleave', () => this.techHover(svg, null));
      g.addEventListener('click', () => {
        if (this.tvPZ && this.tvPZ.moved) return;
        this.tvSel = id; this.hideTip();
        const t = TECH_BY[id];
        if (techState(f, t) === 'open' && f.research.cur !== id) { UI.techPick(id); return; }   // 지금처럼 연구 시작 (방식이 있으면 고르는 창 → setResearch)
        svg.querySelectorAll('.vz-n.sel').forEach(x => x.classList.remove('sel')); g.classList.add('sel');
        this.techSideRender(f);
      });
    });
  },
  techHover(svg, id, ev) {
    svg.classList.toggle('hov', !!id);
    svg.querySelectorAll('.vz-n').forEach(g => g.classList.remove('anc', 'desc', 'me'));
    svg.querySelectorAll('.vz-e').forEach(p => p.classList.remove('anc', 'desc'));
    if (!id) { this.hideTip(); return; }
    const anc = this.techAnc(id), desc = this.techDesc(id);
    svg.querySelectorAll('.vz-n').forEach(g => { const k = g.dataset.id; if (k === id) g.classList.add('me'); else if (anc.has(k)) g.classList.add('anc'); else if (desc.has(k)) g.classList.add('desc'); });
    svg.querySelectorAll('.vz-e').forEach(p => { const a = p.dataset.a, b = p.dataset.b; if ((b === id || anc.has(b)) && (anc.has(a))) p.classList.add('anc'); else if ((a === id || desc.has(a)) && desc.has(b)) p.classList.add('desc'); });
    this.showTip(this.techTip(this.f(), TECH_BY[id]), ev);
  },
  techTip(f, t) {
    const s = techState(f, t), cost = techCost(f, t), kn = this.knowers(f, t), y = this.techYears(f, t), sd = this.seals(t.desc);
    const stTxt = { done: '앎', open: '지금 연구할 수 있다', cond: '조건 미충족', req: '선행 기술이 필요하다', stage: '정치 단계가 더 올라야 한다', future: '향후 확장' }[s];
    const lapse = f.techLapse && f.techLapse[t.id], lost = !hasTech(f, t.id) && f.techLost && f.techLost[t.id] != null;
    const keep = typeof TECH_KEEP !== 'undefined' && TECH_KEEP[t.id];
    const opens = TECHS.filter(x => x.req.includes(t.id)).map(x => x.name);
    const Lk = typeof TECH_LINKS === 'function' ? TECH_LINKS()[t.id] : null;
    const unlock = Lk ? [...Lk.bld.map(k => `${BUILDINGS[k].icon} ${BUILDINGS[k].name}`), ...Lk.unit.map(u => `⚔ ${UNITS[u].name}`)] : [];
    const routes = this.routes()[t.id];
    const ctx = { f, t, st: s, col: this.BR_COL[t.br], cur: f.research.cur === t.id };
    const extra = this.techLayers.filter(l => l.tip).map(l => { try { return l.tip(ctx) || ''; } catch (e) { return ''; } }).join('');
    const rows = [
      `<div class="vt-h"><i style="background:${this.BR_COL[t.br]}"></i><b>${VIZ.esc(t.name)}</b><small>${TECH_BRANCHES[t.br]} · ${STAGES[t.stage].name}</small></div>`,
      `<div class="vt-st st-${s}">${stTxt}${f.research.cur === t.id ? ` · 연구 중 ${Math.round(f.research.prog)}/${cost}` : ''}</div>`,
      `<div class="vt-d">${VIZ.esc(sd.body)} ${sd.badges}</div>`,
      typeof TV !== 'undefined' ? `<div class="vt-r"><span>효과</span><b class="pos">${TV.fxText(t.fx) || '—'}</b></div>` : '',
      s !== 'done' ? `<div class="vt-r"><span>비용</span><b>${cost} RP <small class="muted">(기본 ${t.cost})</small></b></div>` : '',
      s !== 'done' ? `<div class="vt-r"><span>남은 해</span><b>${y ? `약 ${y}년 <small class="muted">(연구력 ${fmt(f.last.rp, 1)}/년 기준${s !== 'open' && f.research.cur !== t.id ? ', 조건을 채운 뒤' : ''})</small>` : '— <small class="muted">(연구력 없음)</small>'}</b></div>` : '',
      s === 'cond' ? `<div class="vt-r lk"><span>조건</span><b>${VIZ.esc(techCond(f, t))}</b></div>` : '',
      s === 'req' ? `<div class="vt-r lk"><span>선행</span><b>${t.req.map(x => `<em class="${hasTech(f, x) ? 'pos' : 'neg'}">${TECH_BY[x].name}</em>`).join(' · ')}</b></div>` : '',
      s === 'stage' ? `<div class="vt-r lk"><span>단계</span><b>${STAGES[t.stage].name} (지금 ${STAGES[f.stage].name})</b></div>` : '',
      kn.length && s !== 'done' ? `<div class="vt-r"><span>아는 이웃</span><b>${kn.map(o => `<i class="dot" style="background:${o.color}"></i>${VIZ.esc(o.name)}`).join(' ')}<br><small class="pos">전해 들음 −25% 적용</small></b></div>` : '',
      keep ? `<div class="vt-r"><span>유지 조건</span><b class="small">${VIZ.esc(keep.why)}${lapse ? ` <em class="neg">— 흔들림 ${lapse}/${TK.lapseYears}년</em>` : ''}</b></div>` : '',
      lost ? `<div class="vt-r"><span>퇴화</span><b class="neg">${yearStr(f.techLost[t.id])}에 잊힘 — 다시 배우면 싸다</b></div>` : '',
      routes ? `<div class="vt-r"><span>방식 ◇</span><b>${Object.values(routes).map(V => V.name).join(' · ')}${f.techVar && f.techVar[t.id] && routes[f.techVar[t.id]] ? ` <em class="pos">(고름: ${routes[f.techVar[t.id]].name})</em>` : ''}</b></div>` : '',
      unlock.length ? `<div class="vt-r"><span>여는 것</span><b>${unlock.join(' · ')}</b></div>` : '',
      opens.length ? `<div class="vt-r"><span>뒤에 열리는 기술</span><b class="desc-t">${opens.join(' · ')}</b></div>` : '',
      extra,
      `<div class="vt-hint">${s === 'open' && f.research.cur !== t.id ? '누르면 연구를 시작한다' : '누르면 오른쪽에 자세히'} · 금빛 선은 선행 경로, 푸른 선은 뒤에 열리는 기술</div>`,
    ];
    return rows.join('');
  },
  techSideRender(f) {
    const el = $('#vzSide'); if (!el) return;
    const id = this.tvSel || f.research.cur;
    const cur = f.research.cur && TECH_BY[f.research.cur];
    const head = cur ? `<div class="vz-curbox"><small>연구 중</small><b>${cur.name}</b>${bar(f.research.prog, techCost(f, cur))}<small>${Math.round(f.research.prog)}/${techCost(f, cur)} RP${this.techYears(f, cur) ? ` · 약 ${this.techYears(f, cur)}년` : ''}</small></div>` : '<div class="vz-curbox warn"><b>연구 중인 기술이 없다</b><small>숨 쉬는 테두리의 기술을 누르면 연구를 시작한다</small></div>';
    el.innerHTML = head + (id && UI.techSide ? `<div class="vz-sidebody">${UI.techSide(f, id)}</div>` : '<p class="small muted">기술을 누르면 그 기술이 나라의 어디와 이어지는지 여기에 보인다.</p>');
  },
  // 우리 나라의 걸음: 기술을 얻은 해 (이번 접속 중 본 것) + 이정표 (f.miles)
  stepsSVG(f) {
    const seen = this.seen[f.id] || {}, miles = f.miles || [];
    const y0 = Math.min(G.year - G.turn - (G.year - G.turn <= 0 && G.year > 0 ? 1 : 0), ...miles.map(m => m.y), ...Object.values(seen)), y1 = Math.max(G.year, y0 + 10);
    const W = 1000, X = y => 40 + (y - y0) / (y1 - y0) * (W - 80), n = this.n;
    const tk = [], step = Math.max(10, Math.ceil((y1 - y0) / 8 / 10) * 10);
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) tk.push(`<line x1="${n(X(y))}" x2="${n(X(y))}" y1="38" y2="44" class="tk"/><text x="${n(X(y))}" y="56" class="tkl">${yearStr(y)}</text>`);
    const ms = miles.map(m => `<g transform="translate(${n(X(m.y))},26)" class="ms"><circle r="7"/><text y="3.5">${m.icon}</text><title>${yearStr(m.y)} · ${VIZ.esc(m.t)}</title></g>`).join('');
    const tc = Object.entries(seen).map(([id, y], i) => { const t = TECH_BY[id]; if (!t) return ''; return `<g transform="translate(${n(X(y))},41)" class="tg"><circle r="5" fill="${this.BR_COL[t.br]}"/><title>${yearStr(y)} · ${t.name} 습득</title></g>`; }).join('');
    const known = f.techs.filter(id => !seen[id]).length;
    return `<div class="vz-stephead"><b>우리 나라의 걸음</b><small>점: 이번에 화면을 연 뒤 본 기술 습득 · 동그라미: 이정표. 기술을 얻은 해는 저장에 남지 않아${known ? ` 그 전에 익힌 ${known}가지는 점이 없다` : ''}.</small></div>
      <svg viewBox="0 0 ${W} 62" preserveAspectRatio="none" class="vz-steps-svg"><path d="${this.brush([30, 41], [300, 42], [700, 40], [W - 30, 41], 2.4, 0.3)}" class="ax"/>${tk.join('')}<line x1="${n(X(G.year))}" x2="${n(X(G.year))}" y1="14" y2="48" class="now"/><text x="${n(X(G.year))}" y="11" class="nowl">지금</text>${tc}${ms}</svg>`;
  },
});
UI.techMap = function (sel) { VIZ.techTree(sel); };   // PR 4의 기술체계 보기를 계통도가 흡수한다 (옆 패널에 같은 내용)

// =====================================================================
// 2단계 — 문명 계통도
// =====================================================================
Object.assign(VIZ, {
  civTree() {
    const f = this.f(); if (!f) return;
    const c = civOf(f);
    this.shell('civ', '문명 계통도', `${VIZ.esc(f.name)} · ${STAGES[f.stage].name} · ${yearStr(G.year)}`,
      `<div class="vz-civ">
        <section class="vz-p strata"><h3>사회 — 계층의 지층</h3><div class="vz-pb">${this.strataSVG(f, c)}</div></section>
        <section class="vz-p mirror"><h3>나라의 성격 — 청동거울</h3><div class="vz-pb">${this.mirrorSVG(f, c)}</div>${this.mirrorCaption(f, c)}</section>
        <section class="vz-p laws"><h3>법 — 비석 <small>개정 영향력 ${lawCost(f)} · 진행 ${lawSpeed(f)}/년</small></h3><div class="vz-pb">${this.stelesSVG(f, c)}</div>
          <h3>정책 — 죽간 <small>${Object.keys(c.pol).length}/${policySlots(f)} 슬롯 · 행정 효율 ${Math.round(c.eff * 100)}%</small></h3><div class="vz-pb">${this.slipsSVG(f, c)}</div></section>
        <section class="vz-p scroll"><h3>전통과 역사적 기억 — 연대기 두루마리</h3><div class="vz-scroll">${this.scrollSVG(f, c)}</div></section>
      </div>`);
    $('#vzTools').innerHTML = `<span class="vz-leg small">숫자는 모두 올려 두면 자세히 보인다</span><button class="btn xs" onclick="VIZ.close();UI.goTab('civ')">국가 탭에서 바꾸기</button>`;
    // 툴팁: data-tip
    document.querySelectorAll('#viz [data-tip]').forEach(e => {
      e.addEventListener('mouseenter', ev => this.showTip(e.getAttribute('data-tip'), ev));
      e.addEventListener('mousemove', ev => this.moveTip(ev));
      e.addEventListener('mouseleave', () => this.hideTip());
    });
    const sc = document.querySelector('#viz .vz-scroll'); if (sc) sc.scrollLeft = sc.scrollWidth;
  },
  tipAttr(html) { return `data-tip="${VIZ.esc(html)}"`; },
  arc(cx, cy, r0, r1, a0, a1) {
    if (a1 - a0 > Math.PI) { const m = (a0 + a1) / 2; return this.arc(cx, cy, r0, r1, a0, m + 0.002) + this.arc(cx, cy, r0, r1, m, a1); }   // 반 바퀴 넘는 호(한 바퀴 포함)는 둘로 나눈다
    const n = this.n, p = (r, a) => `${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))}`, big = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(r1, a0)}A${r1},${r1} 0 ${big},1 ${p(r1, a1)}L${p(r0, a1)}A${r0},${r0} 0 ${big},0 ${p(r0, a0)}Z`;
  },
  // 나라 전체의 문화 구성 (직할 + 복속, 인구 가중) — r.cg가 아직 없으면 기본 문화로 본다 (읽기만)
  cultureMix(f) {
    const all = owned(f.id).concat(subjects(f.id)), out = {}; let tot = 0;
    for (const r of all) { const cg = r.cg || { [baseCulture(r)]: 1 }; for (const k in cg) { out[k] = (out[k] || 0) + cg[k] * r.pop; tot += cg[k] * r.pop; } }
    for (const k in out) out[k] /= tot || 1;
    return out;
  },
  mirrorSVG(f, c) {
    const W = 600, H = 560, cx = 300, cy = 272, R = 168, n = this.n, out = [];
    const PK = ['agr', 'mil', 'trd', 'rit'], ANG = { agr: -Math.PI / 2, mil: 0, trd: Math.PI / 2, rit: Math.PI };
    const pmax = Math.max(1, ...PK.map(k => c.path[k])), top = PK.slice().sort((a, b) => c.path[b] - c.path[a])[0];
    const lean = c.char ? 0.12 + 0.2 * (c.charStr || 0) : 0.06;
    const fx = 50 + Math.cos(ANG[top]) * lean * 100, fy = 50 + Math.sin(ANG[top]) * lean * 100;
    out.push(`<defs><radialGradient id="vzBronze" cx="50%" cy="50%" r="55%" fx="${n(fx)}%" fy="${n(fy)}%"><stop offset="0" stop-color="#e8d39a"/><stop offset=".28" stop-color="#a5824a"/><stop offset=".7" stop-color="#5c4527"/><stop offset="1" stop-color="#2c2114"/></radialGradient>
      <radialGradient id="vzPatina" cx="50%" cy="50%" r="50%"><stop offset=".78" stop-color="#4f9c84" stop-opacity="0"/><stop offset="1" stop-color="#4f9c84" stop-opacity=".35"/></radialGradient></defs>`);
    // 바깥 한 바퀴: 문화 구성
    const cm = this.cultureMix(f), ck = Object.keys(cm).sort((a, b) => cm[b] - cm[a]);
    let a = -Math.PI / 2;
    for (const k of ck) {
      const da = cm[k] * Math.PI * 2, a1 = a + da, gap = ck.length > 1 ? 0.012 : 0;
      out.push(`<path d="${this.arc(cx, cy, R + 34, R + 50, a + gap, a1 - gap)}" fill="${CULTURES[k].color}" class="vz-cring" ${this.tipAttr(`<b>문화: ${CULTURES[k].name}</b> ${Math.round(cm[k] * 100)}%<br><small>직할·복속 취락의 인구로 가중한 문화 구성${k === c.court ? ' · 지배 문화' : ''}</small>`)}/>`);
      if (cm[k] >= 0.05) { const m = (a + a1) / 2, rr = R + 64; out.push(`<text x="${n(cx + Math.cos(m) * rr)}" y="${n(cy + Math.sin(m) * rr + 4)}" class="vz-clab ${k === c.court ? 'court' : ''}">${CULTURES[k].name} ${Math.round(cm[k] * 100)}%</text>`); }
      a = a1;
    }
    // 테두리: 신앙 구성 (국가 제례는 굵게)
    a = -Math.PI / 2;
    for (const k of Object.keys(FAITHS)) {
      const v = c.faith[k] || 0; if (v < 0.003) continue;
      const da = v * Math.PI * 2, a1 = a + da, cult = c.cult === k;
      out.push(`<path d="${this.arc(cx, cy, cult ? R - 2 : R + 4, cult ? R + 28 : R + 22, a + 0.01, a1 - 0.01)}" fill="${FAITHS[k].color}" class="vz-fring ${cult ? 'cult' : ''}" ${this.tipAttr(`<b>신앙: ${faithName(k)}</b> ${Math.round(v * 100)}%${cult ? '<br><span class="gold-text">국가 제례</span>' : ''}<br><small>${FAITHS[k].desc}</small>`)}/>`);
      if (v >= 0.07) { const m = (a + a1) / 2, rr = R + 13; out.push(`<text x="${n(cx + Math.cos(m) * rr)}" y="${n(cy + Math.sin(m) * rr + 3.5)}" class="vz-flab">${Math.round(v * 100)}</text>`); }
      a = a1;
    }
    // 거울 몸: 청동, 앞선 성향 쪽으로 빛이 기운다
    out.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#vzBronze)" class="vz-mbody"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#vzPatina)" class="nohit"/>`);
    // 잔줄무늬: 동심원 띠 + 빗금 삼각 띠 + 가는 방사선
    let hatch = '';
    for (let i = 0; i < 240; i++) { const t = i / 240 * Math.PI * 2; hatch += `M${n(cx + Math.cos(t) * (R - 14))},${n(cy + Math.sin(t) * (R - 14))}L${n(cx + Math.cos(t) * (R - 5))},${n(cy + Math.sin(t) * (R - 5))}`; }
    let zig = '';
    for (let i = 0; i <= 48; i++) { const t = i / 48 * Math.PI * 2, r = i % 2 ? R - 20 : R - 40; zig += (i ? 'L' : 'M') + n(cx + Math.cos(t) * r) + ',' + n(cy + Math.sin(t) * r); }
    let fine = '';
    for (let i = 0; i < 48; i++) { const t0 = i / 48 * Math.PI * 2, t1 = (i + 1) / 48 * Math.PI * 2, inner = i % 2 === 0; for (let j = 1; j < 5; j++) { const u = j / 5, r0 = inner ? R - 40 : R - 20, r1 = inner ? R - 20 : R - 40, tm = t0 + (t1 - t0) * u; fine += `M${n(cx + Math.cos(tm) * (R - 20))},${n(cy + Math.sin(tm) * (R - 20))}L${n(cx + Math.cos(tm) * (R - 40))},${n(cy + Math.sin(tm) * (R - 40))}`; void r0; void r1; } }
    out.push(`<g class="vz-mpat nohit"><circle cx="${cx}" cy="${cy}" r="${R - 3}"/><circle cx="${cx}" cy="${cy}" r="${R - 16}"/><circle cx="${cx}" cy="${cy}" r="${R - 20}"/><circle cx="${cx}" cy="${cy}" r="${R - 40}"/><circle cx="${cx}" cy="${cy}" r="${R - 44}"/><path d="${hatch}" class="h"/><path d="${zig}" class="z"/><path d="${fine}" class="h"/></g>`);
    // 안쪽: 발전 경로 4성향 레이더
    const RR = R - 58, pt = (k, v) => [cx + Math.cos(ANG[k]) * RR * v, cy + Math.sin(ANG[k]) * RR * v];
    for (const g of [0.25, 0.5, 0.75, 1]) out.push(`<path d="${PK.map((k, i) => (i ? 'L' : 'M') + pt(k, g).map(n).join(',')).join('')}Z" class="vz-rgrid"/>`);
    for (const k of PK) { const [x, y] = pt(k, 1); out.push(`<line x1="${cx}" y1="${cy}" x2="${n(x)}" y2="${n(y)}" class="vz-raxis"/>`); }
    const poly = PK.map((k, i) => (i ? 'L' : 'M') + pt(k, Math.max(0.04, c.path[k] / pmax)).map(n).join(',')).join('') + 'Z';
    out.push(`<path d="${poly}" class="vz-radar"/>`);
    for (const k of PK) {
      const [x, y] = pt(k, Math.max(0.04, c.path[k] / pmax)), [lx, ly] = pt(k, 1.08), P = PATHS[k];
      out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${k === c.char ? 6 : 4}" class="vz-rdot ${k === c.char ? 'on' : ''}" ${this.tipAttr(`<b>${P.icon} ${P.name} 성향</b> ${Math.round(c.path[k])}<br><span class="pos">강점: ${P.good}</span><br><span class="neg">한계: ${P.bad}</span><br><small>성향은 해마다 5%씩 옅어지고, 가장 많이 쌓인 길이 나라의 성격이 된다</small>`)}/>`);
      const anchor = k === 'mil' ? 'start' : k === 'rit' ? 'end' : 'middle', dy = k === 'agr' ? -4 : k === 'trd' ? 14 : 4;
      out.push(`<text x="${n(lx + (k === 'mil' ? 6 : k === 'rit' ? -6 : 0))}" y="${n(ly + dy)}" text-anchor="${anchor}" class="vz-rlab ${k === c.char ? 'on' : ''}">${P.icon} ${P.name.replace(' 국가', '')} ${Math.round(c.path[k])}</text>`);
    }
    for (const l of this.mirrorLayers) { try { out.push(l(f, c, { cx, cy, R }) || ''); } catch (e) { /* 무시 */ } }
    // 꼭지 둘 (다뉴)
    out.push(`<g class="vz-knob nohit"><ellipse cx="${cx - 11}" cy="${cy}" rx="8" ry="5.5"/><ellipse cx="${cx + 11}" cy="${cy}" rx="8" ry="5.5"/></g>`);
    // 아래: 세 가지 수치
    const nums = [['정당성', c.legit], ['중앙 통제력', c.central], ['외래 문물', c.foreign]];
    out.push(nums.map(([k, v], i) => `<g transform="translate(${130 + i * 170},${H - 26})" ${this.tipAttr(`<b>${k}</b> ${Math.round(v)} / 100`)}><text class="vz-numk" y="-6">${k}</text><rect x="-60" y="0" width="120" height="5" rx="2" class="vz-nbar"/><rect x="-60" y="0" width="${n(1.2 * clamp(v, 0, 100))}" height="5" rx="2" class="vz-nbar on"/><text class="vz-numv" x="66" y="6">${Math.round(v)}</text></g>`).join(''));
    return `<svg viewBox="0 0 ${W} ${H}" class="vz-mir">${out.join('')}</svg>`;
  },
  mirrorCaption(f, c) {
    const P = c.char && PATHS[c.char];
    return `<div class="vz-mcap">${P ? `<b>${P.icon} ${P.name}</b> <small>뚜렷함 ${Math.round((c.charStr || 0) * 100)}%</small><div><span class="pos">강점 ${P.good}</span> · <span class="neg">한계 ${P.bad}</span></div>` : '<b>뚜렷한 성격 없음</b><div class="muted">여러 길이 비슷하게 섞여 있다. 한 길이 앞서면 거울의 빛이 그쪽으로 기운다.</div>'}
      <small class="muted">안: 발전 경로 4성향 · 테: 신앙(굵은 호 = 국가 제례 ${faithName(c.cult)}) · 바깥: 문화 구성 (지배 문화 ${CULTURES[c.court].name})</small></div>`;
  },
  strataSVG(f, c) {
    const W = 380, H = 560, X0 = 14, X1 = 236, GX0 = 246, GX1 = 266, Y0 = 34, HH = H - Y0 - 40, MIN = 24, n = this.n;
    const keys = SOC_KEYS, Wt = keys.reduce((s, k) => s + c.soc[k] * SOC[k].w, 0) || 1;
    const tgt = c.socTarget || c.soc;
    const thick = sh => { const tot = keys.reduce((s, k) => s + sh[k], 0) || 1; return keys.map(k => MIN + (HH - MIN * keys.length) * sh[k] / tot); };
    const th = thick(c.soc), tt = thick(tgt), wmax = Math.log(20);
    const out = [`<text x="${(X0 + X1) / 2}" y="20" class="vz-colsub">지금 비중</text><text x="${(GX0 + GX1) / 2}" y="20" class="vz-colsub">가려는</text><text x="${GX1 + 54}" y="20" class="vz-colsub">태도</text>`];
    let y = Y0, yt = Y0;
    keys.forEach((k, i) => {
      const h = th[i], ht = tt[i], wn = clamp(Math.log(SOC[k].w / 0.2) / wmax, 0, 1);
      const base = ['#c9a86f', '#b39064', '#a37f55', '#c0a274', '#ad8a5c', '#b79a6c', '#a88559', '#bfa06e'][i];
      const col = this.mix(this.mix(base, '#f0e2bf', 0.25), '#3a2513', wn * 0.78), ink = wn > 0.45 ? '#f3e6c8' : '#2a1d10';
      const a = c.att[k] || 0, share = c.soc[k] * SOC[k].w / Wt, risk = a <= -20 && share >= 0.12;
      // 물결진 윗면 (지층)
      let top = `M${X0},${n(y)}`; for (let x = X0; x <= X1; x += 14) top += `L${x},${n(y + Math.sin(x * 0.07 + i * 1.7) * 1.6)}`; top += `L${X1},${n(y)}`;
      const d = `${top}L${X1},${n(y + h)}L${X0},${n(y + h)}Z`;
      const tip = `<b>${SOC[k].name}</b><br>비중 ${(c.soc[k] * 100).toFixed(1)}% → 목표 ${(tgt[k] * 100).toFixed(1)}% <small>(해마다 8%씩 다가감)</small><br>정치적 무게 ×${SOC[k].w} · 목소리 몫 ${Math.round(share * 100)}%<br>태도 <b class="${a > 5 ? 'pos' : a < -5 ? 'neg' : ''}">${a > 0 ? '+' : ''}${a}</b>${risk ? '<br><span class="neg">반발 위험: 태도 −20 아래이고 무게가 있다 (해마다 20% 확률로 갈등)</span>' : ''}<br><small>${SOC[k].desc}</small>`;
      out.push(`<g class="vz-layer ${risk ? 'risk' : ''}" ${this.tipAttr(tip)}><path d="${d}" fill="${col}"/>`);
      // 알갱이 (흙 결)
      let grit = ''; for (let j = 0; j < Math.min(40, h * 1.2); j++) { const gx = X0 + 6 + ((j * 53 + i * 31) % (X1 - X0 - 12)), gy = y + 4 + ((j * 29 + i * 17) % Math.max(4, h - 8)); grit += `M${gx},${n(gy)}h${1 + (j % 3)}`; }
      out.push(`<path d="${grit}" class="vz-grit" stroke="${ink}"/>`);
      if (risk) { let cr = `M${X0},${n(y + 2)}`; for (let x = X0; x <= X1; x += 9) cr += `L${x},${n(y + 2 + ((x / 9) % 2 ? 3.5 : -0.5))}`; out.push(`<path d="${cr}" class="vz-riskl"/><path d="M${X1 - 40},${n(y + 2)}l6,${n(h * 0.35)}l-5,${n(h * 0.2)}l7,${n(h * 0.3)}" class="vz-riskl"/><rect x="${X0}" y="${n(y)}" width="${X1 - X0}" height="${n(h)}" class="vz-riskr"/>`); }
      out.push(`<text x="${X0 + 8}" y="${n(y + Math.min(h / 2 + 4, 17))}" fill="${ink}" class="vz-lname">${SOC[k].name}</text><text x="${X1 - 8}" y="${n(y + Math.min(h / 2 + 4, 17))}" fill="${ink}" class="vz-lpct">${(c.soc[k] * 100).toFixed(1)}%</text></g>`);
      // 가려는 두께 (점선)
      const diff = Math.abs(tgt[k] - c.soc[k]) > 0.004;
      out.push(`<rect x="${GX0}" y="${n(yt + 1)}" width="${GX1 - GX0}" height="${n(ht - 2)}" class="vz-ghost ${diff ? (tgt[k] > c.soc[k] ? 'up' : 'down') : ''}" fill="${col}"/>`);
      if (diff) out.push(`<text x="${GX1 + 3}" y="${n(yt + ht / 2 + 4)}" class="vz-garr ${tgt[k] > c.soc[k] ? 'pos' : 'neg'}">${tgt[k] > c.soc[k] ? '▲' : '▼'}</text>`);
      // 태도: 불씨(불만)·물방울(만족)
      const ix = GX1 + 34, iy = y + h / 2;
      const icon = a < -5 ? `<path d="M0,-8C4,-3 6,0 4,4C3,7 -3,7 -4,4C-6,0 -2,-2 0,-8Z" class="vz-ember" transform="translate(${ix},${n(iy)}) scale(${n(0.8 + Math.min(1, -a / 40) * 0.5)})"/>` : a > 5 ? `<path d="M0,-8C3,-3 6,0 6,3A6,6 0 0,1 -6,3C-6,0 -3,-3 0,-8Z" class="vz-drop" transform="translate(${ix},${n(iy)}) scale(${n(0.8 + Math.min(1, a / 40) * 0.5)})"/>` : `<circle cx="${ix}" cy="${n(iy)}" r="3.5" class="vz-calm"/>`;
      out.push(`${icon}<text x="${ix + 12}" y="${n(iy + 4)}" class="vz-att ${a > 5 ? 'pos' : a < -5 ? 'neg' : ''}">${a > 0 ? '+' : ''}${a}</text>`);
      y += h; yt += ht;
    });
    out.push(`<text x="${X0}" y="${H - 18}" class="vz-note">진하기 = 정치적 무게 · 점선 = 목표 비중 (해마다 8%씩 움직인다)</text><text x="${X0}" y="${H - 4}" class="vz-note">붉게 갈라진 층 = 반발 위험 · 🔥 불만 · 💧 만족</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" class="vz-strata">${out.join('')}</svg>`;
  },
  stelesSVG(f, c) {
    const keys = Object.keys(LAWS), W = 560, H = 250, sw = 66, gap = (W - 20 - sw * keys.length) / (keys.length - 1), n = this.n, out = [];
    keys.forEach((k, i) => {
      const L = LAWS[k], o = c.laws[k], O = L.opts[o], x = 10 + i * (sw + gap), y = 46, h = 176;
      const pend = c.pending && c.pending.k === k, P = pend && L.opts[c.pending.o];
      const cool = c.lawSince[k] && G.year - c.lawSince[k] < LAW_COOLDOWN ? LAW_COOLDOWN - (G.year - c.lawSince[k]) : 0;
      const changed = o !== LAW_DEFAULT[k];
      const tip = `<b>${L.name}</b><br>시행 중: <b>${O.name}</b>${c.lawSince[k] ? ` (${yearStr(c.lawSince[k])}부터)` : ' (처음부터)'}<br><small>${O.desc}</small>${pend ? `<br><span class="gold-text">개정 중 → ${P.name} ${Math.round(c.pending.prog)}/100</span>` : ''}${cool ? `<br>다시 바꿀 수 있기까지 ${cool}년` : ''}<br><small class="muted">다른 선택지: ${Object.entries(L.opts).filter(([q]) => q !== o).map(([, Q]) => Q.name).join(', ')}</small>`;
      out.push(`<g class="vz-stele ${changed ? 'chg' : ''}" ${this.tipAttr(tip)}>
        <path d="M${x},${y + h}L${x},${y + 18}Q${x},${y} ${x + sw / 2},${y - 2}Q${x + sw},${y} ${x + sw},${y + 18}L${x + sw},${y + h}Z" class="st-body"/>
        <rect x="${x - 6}" y="${y + h}" width="${sw + 12}" height="12" rx="3" class="st-base"/>
        <text x="${x + sw / 2}" y="${y + 18}" class="st-name">${L.name}</text>
        <line x1="${x + 8}" x2="${x + sw - 8}" y1="${y + 26}" y2="${y + 26}" class="st-rule"/>
        <text x="${pend ? x + sw * 0.32 : x + sw / 2}" y="${y + 36}" class="st-carve">${O.name}</text>`);
      if (pend) {
        const cid = 'vzClip' + k, hh = (h - 40) * clamp(c.pending.prog / 100, 0, 1);
        out.push(`<clipPath id="${cid}"><rect x="${x}" y="${y + 32}" width="${sw}" height="${n(hh)}"/></clipPath><text x="${x + sw * 0.72}" y="${y + 36}" class="st-carve new" clip-path="url(#${cid})">${P.name}</text><text x="${x + sw * 0.72}" y="${y + 36}" class="st-carve ghost">${P.name}</text><text x="${x + sw / 2}" y="${y + h - 6}" class="st-prog">${Math.round(c.pending.prog)}%</text>`);
      }
      if (cool) { out.push(`<g transform="translate(${x + sw / 2},${y - 22})"><circle r="9" class="st-sun"/>${Array.from({ length: 8 }, (_, j) => { const a = j / 8 * Math.PI * 2; return `<line x1="${n(Math.cos(a) * 11)}" y1="${n(Math.sin(a) * 11)}" x2="${n(Math.cos(a) * 14)}" y2="${n(Math.sin(a) * 14)}" class="st-ray"/>`; }).join('')}<text y="4" class="st-cool">${cool}</text></g>`); }
      out.push('</g>');
    });
    out.push(`<text x="10" y="${H - 6}" class="vz-note">새겨진 글 = 시행 중인 법 · 개정 중이면 새 글자가 진행만큼 드러난다 · ☉ 숫자 = 다시 바꿀 수 없는 남은 해</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" class="vz-steles">${out.join('')}</svg>`;
  },
  slipsSVG(f, c) {
    const slots = policySlots(f), pols = Object.keys(c.pol).sort((a, b) => c.pol[a] - c.pol[b]), n = this.n;
    const W = 560, sw = Math.min(96, (W - 20) / Math.max(slots, 1) - 14), H = 196, out = [];
    for (let i = 0; i < slots; i++) {
      const k = pols[i], P = k && POLICY2[k], x = 10 + i * (sw + 14), y = 14, h = 150;
      const yrs = k ? G.year - c.pol[k] : 0, tied = k && yrs < POLICY_MIN_YEARS;
      const tip = P ? `<b>${P.name}</b> · ${P.area}<br>${yrs}년째 시행${tied ? ` · ${POLICY_MIN_YEARS - yrs}년 뒤 거둘 수 있다` : ''}<br><small>${P.desc}</small><br>연 비용 ${Object.keys(P.cost).length ? costText(P.cost) : '없음'}<br><span class="neg">부작용: ${P.side}</span>` : '<b>빈 죽간</b><br><small>국가 탭에서 정책을 하나 더 시행할 수 있다</small>';
      out.push(`<g class="vz-slip ${P ? '' : 'empty'}" ${this.tipAttr(tip)}>`);
      for (let j = 0; j < 5; j++) { const sx = x + j * sw / 5; out.push(`<rect x="${n(sx + 1)}" y="${y}" width="${n(sw / 5 - 2)}" height="${h}" rx="2" class="sl"/><line x1="${n(sx + 2)}" x2="${n(sx + sw / 5 - 2)}" y1="${y + 18}" y2="${y + 18}" class="nd"/><line x1="${n(sx + 2)}" x2="${n(sx + sw / 5 - 2)}" y1="${y + h - 18}" y2="${y + h - 18}" class="nd"/>`); }
      if (P) out.push(`<text x="${n(x + sw / 2)}" y="${y + 28}" class="sl-t">${P.name}</text>`);
      if (tied) out.push(`<path d="M${x - 3},${y + 50}Q${n(x + sw / 2)},${y + 56} ${n(x + sw + 3)},${y + 50}M${x - 3},${y + h - 50}Q${n(x + sw / 2)},${y + h - 44} ${n(x + sw + 3)},${y + h - 50}" class="sl-cord"/><circle cx="${n(x + sw + 3)}" cy="${y + 50}" r="3" class="sl-knot"/>`);
      out.push(`<text x="${n(x + sw / 2)}" y="${y + h + 16}" class="sl-y">${P ? (tied ? `묶임 · ${POLICY_MIN_YEARS - yrs}년` : `${yrs}년째`) : '빈 죽간'}</text></g>`);
    }
    out.push(`<text x="10" y="${H - 2}" class="vz-note">슬롯 = 1 + 정치 단계/2 + 기록과 호적 · 끈으로 묶인 죽간 = 최소 유지 ${POLICY_MIN_YEARS}년이 남음</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" class="vz-slips">${out.join('')}</svg>`;
  },
  memIcon(k) { return ({ myth: '☀', trad: '🏛', battle: '⚔', defeat: '🩸', loss: '🏚', law: '⚖', state: '👑', cult: '⛩', path: '🧭', conquest: '🚩', techloss: '📉' })[k] || '📜'; },
  scrollSVG(f, c) {
    const mem = c.mem.slice().sort((a, b) => a.y - b.y || (a.k === 'myth' ? -1 : 0));
    const forming = Object.entries(TRADITIONS).filter(([k]) => !c.trad[k] && c.cnt[k] > 0).map(([k, T]) => ({ k, T, n: c.cnt[k], left: Math.max(0, (T.years || 1) - c.cnt[k]) }));
    const SP = 168, X0 = 130, n = this.n, H = 190, W = Math.max(1400, X0 * 2 + SP * (mem.length + forming.length + (forming.length ? 0.6 : 0)));
    const out = [];
    // 두루마리 종이와 말린 끝
    out.push(`<rect x="22" y="10" width="${W - 44}" height="${H - 20}" class="sc-paper"/><path d="${this.brush([40, 128], [W * 0.3, 130], [W * 0.7, 126], [W - 40, 128], 2.2, 0.4)}" class="sc-line"/>`);
    for (const x of [16, W - 16]) out.push(`<rect x="${x - 10}" y="2" width="20" height="${H - 4}" rx="9" class="sc-roll"/><rect x="${x - 4}" y="-4" width="8" height="${H + 8}" rx="3" class="sc-rod"/>`);
    const wrap = (s, m) => { const w = []; s = String(s); while (s.length > m && w.length < 2) { let i = s.lastIndexOf(' ', m); if (i < m * 0.5) i = m; w.push(s.slice(0, i)); s = s.slice(i).trim(); } if (s) w.push(w.length >= 2 ? VIZ.short(s, m) : s); return w.slice(0, 3); };
    mem.forEach((m, i) => {
      const x = X0 + i * SP, lg = Math.round(m.legit * m.w * 10) / 10, sd = this.seals(m.text);
      const tip = `<b>${VIZ.esc(m.title)}</b> <small>${yearStr(m.y)}</small><br>${VIZ.esc(sd.body)} ${sd.badges}${m.legit ? `<br>정당성 <b class="${lg > 0 ? 'pos' : 'neg'}">${lg > 0 ? '+' : ''}${lg}</b> <small>(처음 ${m.legit > 0 ? '+' : ''}${m.legit}${m.keep ? ', 옅어지지 않음' : ', 해마다 3%씩 옅어짐'})</small>` : ''}`;
      out.push(`<g class="sc-m ${m.keep ? 'keep' : ''} k-${m.k}" ${this.tipAttr(tip)}><text x="${x}" y="34" class="sc-y">${yearStr(m.y)}</text>
        <circle cx="${x}" cy="128" r="15" class="sc-seal"/><text x="${x}" y="134" class="sc-ic">${this.memIcon(m.k)}</text>
        ${wrap(m.title, 11).map((t, j) => `<text x="${x}" y="${56 + j * 15}" class="sc-t">${VIZ.esc(t)}</text>`).join('')}
        ${m.legit ? `<text x="${x}" y="164" class="sc-lg ${lg > 0 ? 'pos' : 'neg'}">정당성 ${lg > 0 ? '+' : ''}${lg}</text>` : ''}
        ${sd.badges ? `<text x="${x + 20}" y="133" class="sc-src" text-anchor="start">${(String(m.text).match(/\[(기록|고고|가설)/g) || []).map(s => s.slice(1)).join('·')}</text>` : ''}</g>`);
    });
    if (forming.length) {
      const xs = X0 + mem.length * SP - SP * 0.2;
      out.push(`<line x1="${n(xs)}" x2="${n(xs)}" y1="24" y2="${H - 24}" class="sc-div"/><text x="${n(xs + 8)}" y="30" class="sc-y fut">앞으로 — 형성 중인 전통</text>`);
      forming.forEach((o, i) => {
        const x = xs + SP * 0.6 + i * SP;
        out.push(`<g class="sc-m forming" ${this.tipAttr(`<b>${o.T.name}</b> (형성 중)<br>${o.T.desc}<br>조건: ${o.T.why}<br>${o.n}/${o.T.years || 1}년째 이어지는 중 — 남은 해 ${o.left}`)}><circle cx="${n(x)}" cy="128" r="15" class="sc-seal f"/><text x="${n(x)}" y="134" class="sc-ic">🏛</text>
          ${wrap(o.T.name, 11).map((t, j) => `<text x="${n(x)}" y="${56 + j * 15}" class="sc-t">${t}</text>`).join('')}<text x="${n(x)}" y="164" class="sc-lg">${o.n}/${o.T.years || 1}년 · 남은 ${o.left}년</text></g>`);
      });
    }
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="vz-sc">${out.join('')}</svg>`;
  },
});

// =====================================================================
// 3단계 — 지도와 이어지는 작은 장치들
// =====================================================================
Object.assign(VIZ, {
  mapLayer(cls) {
    const svg = MapView.svg; if (!svg) return null;
    let g = svg.querySelector('g.' + cls);
    if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'nohit ' + cls); const lab = svg.querySelector('g.labels'); svg.insertBefore(g, lab || null); }
    return g;
  },
  // 문화 분포: 칸마다 문화 구성을 동심원 무늬로, 지배 문화가 번지는 방향을 옅은 결로
  mapCulture() {
    const g = this.mapLayer('vz-cult'); if (!g) return;
    if (UI.mapMode !== 'culture') { g.innerHTML = ''; return; }
    const n = this.n, out = [];
    // 결: 세력의 지배 문화가 이웃 칸으로 번지는 방향 (직할·복속에서만 번진다)
    for (const f of Object.values(G.factions)) {
      if (!f.alive || !f.civ) continue;
      const k = f.civ.court, regs = owned(f.id).concat(subjects(f.id)), mine = new Set(regs.map(r => r.id));
      for (const r of regs) {
        if (r.id === f.capital) continue;
        const sh = (r.cg || {})[k] || 0; if (sh > 0.97) continue;
        const src = (GEO.adj[r.id] || []).filter(id => mine.has(id) || id === f.capital).map(id => G.regions[id]).filter(o => o && ((o.cg || {})[k] || 0) > sh + 0.04).sort((a, b) => ((b.cg || {})[k] || 0) - ((a.cg || {})[k] || 0))[0];
        if (!src) continue;
        const [x0, y0] = GEO.center[src.id], [x1, y1] = GEO.center[r.id], dx = x1 - x0, dy = y1 - y0;
        for (const off of [-0.18, 0, 0.18]) {
          const ox = -dy * off, oy = dx * off;
          out.push(`<path d="${this.brush([x0 + dx * 0.28 + ox, y0 + dy * 0.28 + oy], [x0 + dx * 0.45 + ox, y0 + dy * 0.45 + oy], [x0 + dx * 0.6 + ox * 0.6, y0 + dy * 0.6 + oy * 0.6], [x0 + dx * 0.78 + ox * 0.3, y0 + dy * 0.78 + oy * 0.3], 1.3, 0.05)}" fill="${CULTURES[k].color}" class="vz-grain"/>`);
        }
      }
    }
    // 동심원: 가장 큰 문화가 바깥, 비중만큼의 너비로 안쪽으로
    for (const id in G.regions) {
      const r = G.regions[id]; if (r.wild) continue;
      const cg = r.cg || { [baseCulture(r)]: 1 }, ks = Object.keys(cg).sort((a, b) => cg[b] - cg[a]), [x, y] = GEO.center[id], R = 7.5;
      let rr = R;
      out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${R + 0.9}" class="vz-crim"/>`);
      for (const k of ks) { out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(Math.max(0.6, rr))}" fill="${CULTURES[k].color}" class="vz-cc"/>`); rr -= R * cg[k]; }
      out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="1" class="vz-cdot"/>`);
    }
    g.innerHTML = out.join('');
  },
  // 기술 전파의 물결: 그해 새 기술을 얻은 세력의 수도에서 교류 상대 쪽으로 한 번 퍼진다 (움직임 꺼지면 생략)
  techWave(gains) {
    const g = this.mapLayer('vz-wave'); if (!g) return;
    g.innerHTML = '';
    if (this.still() || !gains.length) return;
    const n = this.n, out = [];
    for (const { fid, ids } of gains.slice(0, 12)) {
      const f = G.factions[fid]; if (!f || !f.capital || !GEO.center[f.capital]) continue;
      const [x, y] = GEO.center[f.capital], t = TECH_BY[ids[0]], col = t ? this.BR_COL[t.br] : '#e9c46a';
      out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="40" class="vz-ripple" stroke="${col}"/><circle cx="${n(x)}" cy="${n(y)}" r="40" class="vz-ripple d2" stroke="${col}"/>`);
      for (const o of contacts(f).slice(0, 8)) {
        if (!o.capital || !GEO.center[o.capital]) continue;
        const [x1, y1] = GEO.center[o.capital], mx = (x + x1) / 2 - (y1 - y) * 0.15, my = (y + y1) / 2 + (x1 - x) * 0.15;
        out.push(`<path d="M${n(x)},${n(y)}Q${n(mx)},${n(my)} ${n(x1)},${n(y1)}" class="vz-wline" stroke="${col}" pathLength="100"/>`);
      }
      if (t) out.push(`<text x="${n(x)}" y="${n(y - 14)}" class="vz-wtxt" font-size="${n(clamp(MapView.vb[2] / 90, 3, 9))}">${t.name}${ids.length > 1 ? ` 외 ${ids.length - 1}` : ''}</text>`);
    }
    g.innerHTML = out.join('');
    clearTimeout(this._waveT); this._waveT = setTimeout(() => { g.innerHTML = ''; }, 3200);
  },
  // 한 해 결산 카드에 계통도 조각: 그해 얻은 기술·전통의 인장
  yearSeals() {
    const el = document.getElementById('yearCard'); if (!el || !el.classList.contains('open')) return;
    const c = G.yearCard; if (!c) return;
    const techs = (c.techs || []).map(nm => TECHS.find(t => t.name === nm)).filter(Boolean), trads = c.trads || [];
    if (!techs.length && !trads.length) return;
    const head = el.querySelector('.yc-head'); if (!head || head.querySelector('.vz-ycs')) return;
    const box = document.createElement('div'); box.className = 'vz-ycs';
    box.innerHTML = techs.map(t => `<svg viewBox="-20 -20 40 40" width="34" height="34" title="${t.name}"><circle r="16" fill="${this.BR_COL[t.br]}" stroke="#e9c46a" stroke-width="1.6"/><circle r="12.5" class="vz-inner"/>${this.glyphSVG(t.br, 8, 'gk')}<title>${t.name}</title></svg>`).join('')
      + trads.map(nm => `<svg viewBox="-20 -20 40 40" width="34" height="34"><rect x="-15" y="-15" width="30" height="30" rx="3" class="vz-nak"/><text y="5.5" class="vz-nakt">${String(nm).slice(0, 1)}</text><title>전통: ${nm}</title></svg>`).join('');
    head.appendChild(box);
  },
});


// =====================================================================
// 기술–국가 특성 층 (js/techciv.js가 있을 때만 그린다 — 함수가 없으면 아무것도 하지 않는다)
// 친화도 음영 · 정착도 고리 · 정해진 모습 표시 · 갈래 경험 막대 · 공명 문양. 모두 읽기만 한다.
// =====================================================================
(function techCivLayers() {
  const has = n => typeof window[n] === 'function' || (typeof globalThis !== 'undefined' && typeof globalThis[n] === 'function');
  const fnN = n => { try { return eval('typeof ' + n) === 'function'; } catch (e) { return false; } };   // const/function 선언은 window에 없을 수 있다
  const ok = n => has(n) || fnN(n);
  const val = n => { try { return eval('typeof ' + n) !== 'undefined' ? eval(n) : undefined; } catch (e) { return undefined; } };
  const n1 = VIZ.n;
  // 친화도: 맞는 기술일수록 인장 둘레가 진하게 물든다 (m 0.75 = 가장 맞음, 1.3 = 가장 안 맞음)
  VIZ.techLayers.push({ id: 'affinity', under: true,
    node(x) { if (!ok('techAffinity') || x.st === 'done') return ''; const a = techAffinity(x.f, x.t); if (!a) return ''; const k = clamp((1.3 - a.m) / 0.55, 0, 1);
      return `<circle r="${x.r + 6}" fill="${x.col}" opacity="${(0.08 + 0.42 * k).toFixed(2)}" class="vz-aff"/>${a.m > 1.08 ? `<circle r="${x.r + 6}" class="vz-aff-hard"/>` : ''}`; },
    tip(x) { if (!ok('techAffinity')) return ''; const a = techAffinity(x.f, x.t); if (!a) return ''; const hp = ok('hardPath') ? hardPath(x.f, x.t) : null;
      return `<div class="vt-r"><span>우리와 맞음</span><b>비용 ×${a.m.toFixed(2)} ${a.m < 0.95 ? '<em class="pos">잘 맞는다</em>' : a.m > 1.05 ? '<em class="neg">낯설다</em>' : ''}${(a.why || []).length ? '<br><small>' + a.why.map(w => `${VIZ.esc(w.t)} ${w.v > 0 ? '+' : ''}${typeof w.v === 'number' ? (Math.abs(w.v) < 1 ? Math.round(w.v * 100) + '%' : w.v) : w.v}`).join(' · ') + '</small>' : ''}${hp && hp !== 1 ? `<br><small>어려운 길 ×${(+hp).toFixed(2)}</small>` : ''}</b></div>`; } });
  // 정착도: 익힌 기술이 사회에 뿌리내린 정도를 인장 바깥 고리로
  VIZ.techLayers.push({ id: 'adopt',
    node(x) { if (!ok('adoptOf') || x.st !== 'done') return ''; const v = clamp(+adoptOf(x.f, x.t.id) || 0, 0, 100); if (v >= 100) return ''; const r = x.r + 6.5, C = 2 * Math.PI * r;
      return `<circle r="${r}" class="vz-adp-t"/><circle r="${r}" class="vz-adp" stroke-dasharray="${n1(C * v / 100)} ${n1(C)}" transform="rotate(-90)"/>`; },
    tip(x) { if (!ok('adoptOf') || x.st !== 'done') return ''; const v = Math.round(adoptOf(x.f, x.t.id)); const sp = ok('adoptSpeed') ? adoptSpeed(x.f, x.t.id) : null;
      return `<div class="vt-r"><span>정착도</span><b>${v}%${sp && sp.v != null ? ` <small>(해마다 +${(+sp.v).toFixed(1)})</small>` : ''}</b></div>`; } });
  // 정해진 모습 (forms): 채운 마름모 = 정해짐, 빈 마름모 = 고를 수 있음
  VIZ.techLayers.push({ id: 'form',
    node(x) { const TF = val('TECH_FORMS'); if (!TF || !TF[x.t.id]) return ''; const fm = ok('formOf') ? formOf(x.f, x.t.id) : null, pre = x.f.formPick && x.f.formPick[x.t.id];
      return `<path d="M${n1(-x.r * 0.95)},${n1(x.r * 0.55)}l5,5l-5,5l-5,-5z" class="vz-form ${fm ? 'on' : pre ? 'pre' : ''}"/>`; },
    tip(x) { const TF = val('TECH_FORMS'); if (!TF || !TF[x.t.id]) return ''; const fm = ok('formOf') ? formOf(x.f, x.t.id) : null, fits = ok('formFits') ? formFits(x.f, x.t.id) : null, pre = x.f.formPick && x.f.formPick[x.t.id];
      const fit = {}; if (Array.isArray(fits) && fits.length) fits.forEach((o, i) => { fit[o.k] = i === 0 ? 'best' : o.v < fits[0].v - 0.5 ? 'off' : ''; });   // 첫 항목이 가장 맞음, 0.5 넘게 낮으면 정착이 느려진다
      const list = Object.entries(TF[x.t.id]).map(([k, F]) => `${fit[k] === 'best' ? '<em class="pos">' : fit[k] === 'off' ? '<em class="neg">' : '<em>'}${VIZ.esc(F.name)}</em>${fit[k] === 'best' ? ' <small>가장 맞음</small>' : fit[k] === 'off' ? ' <small>맞지 않아 정착이 느림</small>' : ''}${pre === k ? ' <em class="gold-text">(미리 고름)</em>' : ''}`).join(' · ');
      return `<div class="vt-r"><span>모습</span><b>${fm ? `<em class="pos">${VIZ.esc(fm.name)}</em> — <small>${VIZ.esc(fm.desc || '')}</small>` : list}</b></div>`; } });
  // 반기는·꺼리는 집단, 경험 RP
  VIZ.techLayers.push({ id: 'soc',
    tip(x) { const TS = val('TECH_SOC'), S = TS && TS[x.t.id], out = [];
      if (S) out.push(`<div class="vt-r"><span>사회</span><b>${(S.up || []).map(g => `<em class="pos">${SOC[g] ? SOC[g].name : g}</em>`).join(' ')}${(S.up || []).length ? ' 반김 ' : ''}${(S.down || []).map(g => `<em class="neg">${SOC[g] ? SOC[g].name : g}</em>`).join(' ')}${(S.down || []).length ? ' 꺼림' : ''}</b></div>`);
      if (ok('xpRp') && x.st !== 'done') { const v = xpRp(x.f, x.t.id); if (v) out.push(`<div class="vt-r"><span>쌓인 경험</span><b>해마다 +${(+v).toFixed(1)} RP</b></div>`); }
      return out.join(''); } });
  // 갈래 경험 막대: 갈래 띠 왼쪽 문양 아래
  VIZ.bandLayers.push((f, b, col) => {
    if (!ok('xpOf')) return ''; const xp = xpOf(f) || {}, all = Object.values(xp).map(Number).filter(v => v > 0), mx = Math.max(1, ...all), v = +xp[b.br] || 0;
    const x0 = 22, y = b.y + b.h / 2 + 46, w = 60;
    return `<g class="vz-xp"><rect x="${x0}" y="${n1(y)}" width="${w}" height="5" rx="2" class="t"/><rect x="${x0}" y="${n1(y)}" width="${n1(w * v / mx)}" height="5" rx="2" fill="${col}"/><text x="${x0 + w / 2}" y="${n1(y + 16)}">경험 ${Math.round(v)}</text><title>${TECH_BRANCHES[b.br]} 갈래에 쌓인 경험 ${Math.round(v)}</title></g>`;
  });
  // 공명: 거울 테두리 바깥에 작은 문양 (형성됨 = 금빛, 형성 중 = 빈 테와 햇수)
  VIZ.mirrorLayers.push((f, c, g) => {
    const RS = val('RESONANCE'); if (!RS) return '';
    const res = c.res || {}, cnt = c.resCnt || {}, ks = Object.keys(RS).filter(k => res[k] != null || cnt[k] > 0); if (!ks.length) return '';
    return ks.map((k, i) => { const a = -Math.PI / 2 + (i - (ks.length - 1) / 2) * 0.2 + Math.PI, r = g.R + 31, x = g.cx + Math.cos(a) * r, y = g.cy + Math.sin(a) * r, R = RS[k], on = res[k] != null;
      return `<g transform="translate(${n1(x)},${n1(y)})" class="vz-res ${on ? 'on' : ''}" ${VIZ.tipAttr(`<b>공명: ${VIZ.esc(R.name)}</b> ${on ? `<span class="gold-text">${yearStr(res[k])} 형성</span>` : `형성 중 ${cnt[k]}/${R.years || '?'}년`}<br><small>${VIZ.esc(R.desc || '')}</small>${R.why ? `<br><small class="muted">조건: ${VIZ.esc(R.why)}</small>` : ''}`)}><path d="M0,-8L2.4,-2.4L8,0L2.4,2.4L0,8L-2.4,2.4L-8,0L-2.4,-2.4Z"/></g>`; }).join('');
  });
})();

// ---------- 기존 화면에 잇기 (ui.js를 고치지 않고 감싼다) ----------
(function hook() {
  if (typeof UI === 'undefined') return;
  const rMap = UI.renderMap, rCard = UI.renderYearCard, rAll = UI.render, eTurn = UI.endTurn;
  UI.renderMap = function () { rMap.apply(this, arguments); try { VIZ.mapCulture(); } catch (e) { console.warn(e); } };
  UI.renderYearCard = function () { rCard.apply(this, arguments); try { VIZ.yearSeals(); } catch (e) { console.warn(e); } };
  UI.render = function () {
    rAll.apply(this, arguments);
    if (VIZ.open && this.mode === 'play' && G.factions[G.player]) { try { VIZ.open === 'tech' ? VIZ.techTree() : VIZ.open === 'annals' ? AV.render() : VIZ.civTree(); } catch (e) { console.warn(e); } }
    else if (VIZ.open && this.mode !== 'play') VIZ.close();
  };
  UI.endTurn = function () {
    const before = {}; if (G && G.factions) for (const f of Object.values(G.factions)) if (f.alive) before[f.id] = new Set(f.techs);
    const y = G.year;
    eTurn.apply(this, arguments);
    const gains = [];
    for (const f of Object.values(G.factions)) {
      if (!before[f.id]) continue;
      const ids = f.techs.filter(t => !before[f.id].has(t)); if (!ids.length) continue;
      const s = VIZ.seen[f.id] = VIZ.seen[f.id] || {}; for (const t of ids) s[t] = y;
      gains.push({ fid: f.id, ids });
    }
    try { VIZ.techWave(gains); } catch (e) { console.warn(e); }
  };
})();
