// ===== 계통도 3: 문명 계통도 (viz.js에서 나눔) =====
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

