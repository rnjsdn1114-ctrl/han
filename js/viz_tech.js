// ===== 계통도 2: 기술 계통도 (viz.js에서 나눔) =====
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

