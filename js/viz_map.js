// ===== 계통도 4: 지도와 이어지는 장치 · 기술–국가 특성 층 · 기존 화면에 잇기 (viz.js에서 나눔, 맨 마지막에 불러야 함) =====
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
