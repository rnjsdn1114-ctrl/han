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

// 나눈 파일(로딩 순서): viz.js 바탕(VIZ 공용) → viz_tech.js 기술 계통도 → viz_civ.js 문명 계통도 → viz_map.js 지도 장치·기술–국가 층·화면 잇기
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

