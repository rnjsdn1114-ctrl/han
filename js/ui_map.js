// ===== HAN 화면: 지도 렌더 (상단바·지도·한 해 카드·그림 지도 덧그림·군대 깃발) =====
Object.assign(UI, {
  // ---------- 렌더 ----------
  render() {
    if (!G) return;
    calcAll();
    this.renderTop(); this.renderMap(); this.renderLeft(); this.renderRight(); this.renderBottom(); this.renderYearCard();
  },
  renderTop() {
    $('#year').textContent = yearStr(G.year);
    if (this.mode === 'setup') { $('#top-stats').innerHTML = `<div class="setup-title">시작할 취락을 지도에서 선택하세요 <span>${yearStr(G.year)} · 삼한 소국 이전, 취락과 부족의 시대</span></div>`; return; }
    const f = G.factions[G.player], t = f.last;
    const st = (l, v, d, cls = '', click = '', title = '') => `<div class="st ${cls}" ${click ? `onclick="${click}"` : ''} title="${title}"><span>${l}</span><b>${v}${d !== undefined ? `<small class="${d < 0 ? 'neg' : 'pos'}">${d >= 0 ? '+' : ''}${fmt(d)}</small>` : ''}</b></div>`;
    const cur = f.research.cur && TECH_BY[f.research.cur];
    $('#top-stats').innerHTML = `<div class="st name">${flagHTML(f, 30)}<div><b>${esc(f.name)}</b><span>${STAGES[f.stage].name}</span></div></div>` +
      st('인구', fmt(totalPop(f)), undefined, '', '', `직할 ${fmt(f.pop)} · 복속 ${fmt(f.subPop)}`) +
      (() => { const m = reserveMonths(f), k = reserveKind(m); return `<div class="st food-st r-${k} ${f.famine || t.netFood < 0 ? 'warn' : ''}" title="비축 식량으로 버틸 수 있는 기간 (한 해 먹는 양 ${fmt(t.cons + t.armyFood)}) · 저장 한도 ${fmt(t.storage)}"><span>식량 · <em>${f.famine ? '굶주림' : m >= 24 ? '2년 넘게' : Math.round(m) + '개월'} 버팀</em></span><b>${fmt(f.stock.food)}<small class="${t.netFood < 0 ? 'neg' : 'pos'}">${t.netFood >= 0 ? '+' : ''}${fmt(t.netFood)}</small></b></div>`; })() +
      `<div class="st" title="목재 · 석재 · 철"><span>자원 (목·석·철)</span><b>${fmt(f.stock.wood)} · ${fmt(f.stock.stone)} · ${fmt(f.stock.iron)}</b></div>` +
      st('재정 (재화)', fmt(f.stock.wealth), t.netWealth, f.stock.wealth < 0 ? 'warn' : '') +
      `<div class="st stabst ${stabClass(f.stab)}" onclick="UI.stabilityDialog()" title="클릭: 안정도 상세"><span>안정도</span><b>${fmt(f.stab)}<small class="${f.stabDelta >= 0 ? 'pos' : 'neg'}">${f.stabDelta >= 0 ? '▲' : '▼'}${fmt(Math.abs(f.stabDelta), 1)}</small></b>${bar(f.stab, 100, 'stab ' + stabClass(f.stab))}</div>` +
      st('군사력', `${fmt(f.troops)}명`, undefined, '', "UI.goTab('military')", `군대 ${armiesOf(f.id).length}개 · 수비대 ${fmt(f.garrisonN)}`) +
      st('영향력', fmt(f.influence), t.inf) +
      st('통치', `${f.regionsN}/${adminCap(f)} <small class="muted">+${f.subsN}</small>`, undefined, f.regionsN > adminCap(f) ? 'warn' : '', '', '직접 지배 / 한도 (+복속)') +
      `<div class="st techst" onclick="UI.goTab('tech')" title="클릭: 기술"><span>연구 ${fmt(t.rp, 1)}/년</span><b class="${cur ? '' : 'warn-text'}">${cur ? cur.name : '연구 없음'}</b>${cur ? bar(f.research.prog, cur.cost) : ''}</div>`;
  },
  baseColor(r) {
    const scale = (v, a, b) => mix(a, b, clamp(v, 0, 1));
    const T = TERRAIN[r.terrain];
    switch (this.mapMode) {
      case 'province': {
        // 지역마다 자연 색조를 지형색에 얹는다. 경계선은 그리지 않고, 고른 지역만 밝힌다
        const pv = provinceOf(r.id), i = PROVINCES.indexOf(pv);
        const tint = { plain: ['#d6c07a', '#c9b36a', '#e0c98a'], basin: ['#b8a46a', '#c4ad78'], coast: ['#9fb8a8', '#a9c2b0', '#93ad9c'], upland: ['#7f8f6a', '#8a9873', '#75855f'], island: ['#a6b9c4'] }[pv.kind];
        const sel = this.sel && provinceOf(this.sel) === pv;
        return mix(mix(T.color, tint[i % tint.length], 0.55), '#fff4d0', sel ? 0.22 : 0);
      }
      case 'land': { const L = landOf(r); let c = LAND_COLORS.rough, acc = 0; const ks = LAND_KEYS.slice().sort((a, b) => L[b] - L[a]);
        // 가장 넓은 두 용도를 섞고, 지력이 낮으면 어둡게
        c = mix(LAND_COLORS[ks[0]], LAND_COLORS[ks[1]], clamp(L[ks[1]] / (L[ks[0]] + L[ks[1]]), 0, 0.5));
        return mix('#2a261e', c, clamp(0.45 + L.soil / 160, 0.5, 1)); }
      case 'strategy': {
        if (this.mode !== 'play') return mix('#2e3328', T.color, 0.5);
        const v = supplyLineAt(G.player, r.id);
        if (r.owner === G.player && isCut(r)) return '#8a3a2c';
        return v > 0 ? mix('#3a4030', '#7fb069', v) : mix('#2e3328', T.color, 0.35);
      }
      case 'life': {
        if (r.wild) return mix('#2a2e26', T.color, 0.35);
        const c = crowding(r), base = c < VIL_ABANDON_AT ? mix('#4a5a6a', '#6f8a72', c / VIL_ABANDON_AT) : c < VIL_FOUND_AT ? mix('#6f8a72', '#c8b45a', (c - VIL_ABANDON_AT) / (VIL_FOUND_AT - VIL_ABANDON_AT)) : mix('#c8b45a', '#d0743a', clamp((c - VIL_FOUND_AT) / 0.25, 0, 1));
        return mix(base, '#2a2418', 0.15);
      }
      case 'culture': { if (r.wild) return mix('#2a2e26', T.color, 0.35); const cg = cgOf(r), d = domCulture(r); return mix(mix('#3a3a34', CULTURES[d].color, 0.35 + 0.65 * cg[d]), T.color, 0.18); }
      case 'faith': { if (r.wild) return mix('#2a2e26', T.color, 0.35); const fm = regionFaith(r), k = Object.keys(fm).sort((a, b) => fm[b] - fm[a])[0]; return mix(mix('#3a3a34', FAITHS[k].color, 0.3 + 0.7 * clamp(fm[k] * 1.6, 0, 1)), T.color, 0.15); }
      case 'trade': { const c = ctlOf(r), f = c && G.factions[c]; return r.wild ? mix('#2a2e26', T.color, 0.3) : f ? mix(mix('#3a3a34', f.color, 0.45), T.color, 0.2) : mix('#4a463a', T.color, 0.3); }
      case 'change': { const c = ctlOf(r), f = c && G.factions[c]; return r.wild ? mix('#26281f', T.color, 0.3) : f ? mix(mix('#34342e', f.color, 0.35), T.color, 0.15) : mix('#45423a', T.color, 0.25); }
      case 'pop': return r.wild ? '#2e3328' : scale(r.pop / 9000, '#3a3f30', '#e8d36a');
      case 'integ': return r.owner ? scale(r.integ / 100, '#7a2a20', '#59b36a') : '#3a3a34';
      case 'influence': return this.mode === 'play' && !r.wild ? scale((r.owner === G.player ? 100 : (r.infl[G.player] || 0)) / 100, '#2a2c34', '#e0b04a') : '#2e3328';
      default: return T.color;
    }
  },
  // 보급·전략 보기: 우리 필수 방어지(방패), 전쟁 상대의 필수 방어지 = 돌파 요충지(과녁)
  stratMark(r, e) {
    const mine = strategicKeys(G.player)[r.id];
    const c = ctlOf(r), foe = c && c !== G.player && atWar(G.player, c) ? strategicKeys(c)[r.id] : null;
    const put = (txt, cls, tip) => { const t = svgEl('text', { x: 0, y: -7, class: 'strat ' + cls, 'text-anchor': 'middle' }, e.icon); t.textContent = txt; const ti = svgEl('title', {}, t); ti.textContent = tip; };
    if (mine && mine.must) put('🛡', 'keep', '필수 방어지: ' + strategicText(mine.why));
    else if (foe && foe.must) put('◎', 'breach', '돌파 요충지: ' + strategicText(foe.why));
    if (mine && !mine.must && mine.why.some(w => w.k === 'granary')) put('🌾', 'minor', strategicText(mine.why));
  },
  mapLegend() {
    let el = $('#mapLegend');
    if (!el) { el = document.createElement('div'); el.id = 'mapLegend'; $('#map').parentNode.appendChild(el); }
    if (this.mapMode === 'land') el.innerHTML = `<b>토지 이용</b> ${LAND_KEYS.map(k => `<span><i style="background:${LAND_COLORS[k]}"></i>${LAND_NAMES[k]}</span>`).join('')}<span><i class="lg-flood"></i>큰물</span><span><i class="lg-dry"></i>가뭄</span><span><i class="lg-scar"></i>땅의 상처</span><small>가장 넓은 두 용도를 섞은 색 · 어두울수록 지력이 낮음 · 강 굵기 = 강가의 인구·농지·교역 × 그해의 물</small>`;
    else if (this.mapMode === 'province') el.innerHTML = `<b>지역 (자연 경계)</b><span>산줄기·수계·바다로 나뉜 생활 공간 ${PROVINCES.length}곳</span><span>소유 단위가 아니며 여러 세력이 나눠 가질 수 있음</span><small>경계선 대신 색조로 구분 · 고개(⌃)와 강이 실제 경계 · 지역을 고르면 밝아짐</small>`;
    else if (this.mapMode === 'strategy') el.innerHTML = `<b>보급·전략</b><span><i style="background:#7fb069"></i>보급선 닿는 곳 (진할수록 강함)</span><span><i style="background:#8a3a2c"></i>고립된 우리 땅</span><span>🛡 필수 방어지</span><span>◎ 돌파 요충지 (전쟁 상대)</span><span>🌾 곡창</span>`;
    else if (this.mapMode === 'life') el.innerHTML = `<b>취락의 생애</b><span><i style="background:#4a5a6a"></i>사람이 적음</span><span><i style="background:#6f8a72"></i>여유</span><span><i style="background:#c8b45a"></i>새 마을이 생길 만큼 참</span><span><i style="background:#d0743a"></i>가득 참</span><span>⇢ 이주 예고</span><span>— 모촌·자촌 계보</span><small>취락 둘레 고리 = 수용력 대비 인구 · 기울임 이름 = 생긴 지 ${NEW_SETTLE_YEARS}년 안 된 신촌</small>`;
    else if (this.mapMode === 'culture') el.innerHTML = `<b>문화 분포</b>${Object.values(CULTURES).map(C => `<span><i style="background:${C.color}"></i>${C.name}</span>`).join('')}<small>가장 큰 문화 집단의 색 · 옅을수록 여러 문화가 섞인 곳 · 경계와 구분은 [가설]</small>`;
    else if (this.mapMode === 'faith') el.innerHTML = `<b>신앙 분포</b>${Object.keys(FAITHS).map(k => `<span><i style="background:${FAITHS[k].color}"></i>${FAITHS[k].name}</span>`).join('')}<small>칸마다 사는 사람들의 문화가 지닌 신앙에, 다스리는 나라의 신앙(국가 제례 포함)을 반쯤 섞은 값 · 진할수록 한 신앙이 우세</small>`;
    else if (this.mapMode === 'trade') el.innerHTML = `<b>교역과 이동</b><span><i style="background:#c9a66b"></i>오솔길</span><span><i style="background:#e2c48a"></i>수레길</span><span><i style="background:#fff0b0"></i>관도</span><span><i style="background:#5fb0e8"></i>나루·조창 물길</span><span><i style="background:#d0463a"></i>끊긴 칸</span><span><i style="background:#f0d890"></i>나라 사이 교역 (도읍과 도읍)</span><span><i style="background:#e9c46a"></i>나라와 취락의 교역</span><span><i style="background:#f07a32"></i>최근 ${HIST_YEARS}년의 이주·개척</span><small>모두 실제 교역 관계와 연대기에 남은 이주 기록에서 그린다</small>`;
    else if (this.mapMode === 'change') el.innerHTML = `<b>최근 ${HIST_YEARS}년의 변화</b><span><i style="background:#e0533a"></i>점령 (국경 변화)</span><span><i style="background:#c070e0"></i>분열·자립</span><span><i style="background:#e9c46a"></i>소국 형성</span><span><i style="background:#9fd37a"></i>새 취락</span><span><i style="background:#8a8a8a"></i>버려진 취락</span><small>연대기의 기록을 그대로 칸에 찍는다 · 진할수록 최근 · 올려 두면 무슨 일이었는지</small>`;
    else if (this.mapMode === 'war' && typeof WarMap !== 'undefined') el.innerHTML = WarMap.legend();
    el.style.display = ['war', 'land', 'strategy', 'province', 'life', 'culture', 'faith', 'trade', 'change'].includes(this.mapMode) ? '' : 'none';
  },
  // 지도 보기 바꾸기: 빠른 버튼과 드롭다운을 한 값으로 맞춘다 (화면 전용)
  setMapMode(m) { this.mapMode = m; this.renderMap(); },
  syncMapTools() {
    const sel = $('#mapMode'); if (sel && sel.value !== this.mapMode) sel.value = this.mapMode;
    let quick = false;
    document.querySelectorAll('.map-tools .mt-mode').forEach(b => { const on = b.dataset.mode === this.mapMode; b.classList.toggle('on', on); if (on) quick = true; });
    if (sel) sel.classList.toggle('on', !quick);
  },
  // 처음 몇 해 동안 지도 위 안내 띠 — 어디를 누르고 언제 턴을 넘기는지 (닫으면 다시 안 뜸)
  renderCoach() {
    const el = $('#coach'); if (!el) return;
    let off = false; try { off = localStorage.getItem('han_coach') === '0'; } catch (e) {}
    const show = !off && this.mode === 'play' && G && !G.over && G.turn < 5;
    document.body.classList.toggle('coach', show);
    el.classList.toggle('hidden', !show);
    if (!show) return;
    el.innerHTML = `<b>처음이라면</b><ol><li><em>지도</em>에서 지역을 클릭해 살펴보기</li><li><em>왼쪽 탭</em>에서 건설·기술 등 할 일 정하기</li><li>오른쪽 아래 <em>턴 종료</em>(Enter)로 1년 넘기기</li></ol><button class="btn xs ghost" onclick="UI.closeCoach()" title="안내 닫기 (다시 뜨지 않음)">✕</button>`;
  },
  closeCoach() { try { localStorage.setItem('han_coach', '0'); } catch (e) {} this.renderCoach(); },
  renderMap() {
    this.syncMapTools(); this.renderCoach();
    this.mapLegend();
    this.pixUpdate();
    MapView.provAlways = this.mapMode === 'province';
    MapView.svg.classList.toggle('m-province', this.mapMode === 'province');
    MapView.svg.classList.toggle('m-life', this.mapMode === 'life');
    MapView.svg.classList.toggle('m-trade', this.mapMode === 'trade');
    MapView.svg.classList.toggle('m-change', this.mapMode === 'change');
    MapView.svg.classList.toggle('m-ov', this.mapMode === 'political' || this.mapMode === 'relation' || this.mapMode === 'war');
    MapView.svg.classList.toggle('m-war', this.mapMode === 'war');
    MapView.svg.classList.toggle('still', !this.motion());
    { const mb = $('#motion'); if (mb) mb.classList.toggle('on', this.motion()); }
    this.drawLife();
    this.drawHistory();
    this.drawWater();
    this.drawTrails();
    this.drawRoads();
    if (MapView.provEls) { const cur = this.sel && provinceOf(this.sel); for (const k in MapView.provEls) MapView.provEls[k].classList.toggle('on', !!cur && cur.id === k); }
    const play = this.mode === 'play';
    const showOv = this.mapMode === 'political' || this.mapMode === 'relation' || this.mapMode === 'war';
    for (const id in G.regions) {
      const r = G.regions[id], e = MapView.els[id], st = statusOf(r), f = st.fid ? G.factions[st.fid] : null;
      e.path.setAttribute('fill', this.baseColor(r));
      e.path.classList.toggle('sel', id === this.sel);
      // 세력 색 오버레이: 직접 지배 > 복속 > 영향권. 미개척지·독립 취락은 자연색
      let col = f ? f.color : null, op = 0;
      if (showOv && f) {
        op = st.k === 'direct' ? 0.72 : st.k === 'subject' ? 0.45 : 0.22;
        if (this.mapMode === 'relation' && play) {
          if (st.fid === G.player) col = '#d9a531';
          else { const rr = rel(G.player, st.fid); col = rr.war ? '#c0392b' : rr.alliance ? '#3f8fbf' : mix('#8a3a30', '#4f9a6a', clamp((rr.op + 100) / 200, 0, 1)); }
        }
      }
      // 세력권/관계 보기: 칸을 채우지 않고 취락·마을 주변 생활권에만 색을 입힌다
      e.ov.setAttribute('fill', 'none'); e.ov.setAttribute('fill-opacity', 0);
      e.hatch.style.display = showOv && r.colonize ? '' : 'none';
      this.drawTerritory(r, e, showOv && f ? { col, op, st, mine: play && st.fid === G.player } : null);
      e.vg.innerHTML = '';
      if (!r.wild) for (const v of r.vil) { const vs = 0.9 + Math.sqrt(villagePop(r, v) / 1000) * 0.6; const c = svgEl('circle', { cx: v.x, cy: v.y, r: vs, class: 'vil ' + st.k + (isNewVillage(v) ? ' young' : '') }, e.vg); if (f && st.k !== 'sphere') c.setAttribute('stroke', mix(f.color, '#000000', 0.35)); }
      // 취락 아이콘
      e.icon.innerHTML = '';
      e.g.classList.toggle('mine', play && ctlOf(r) === G.player);
      const x = 0, y = 0;
      if (!r.wild) {
        const s = 1.3 + Math.sqrt(r.pop / 1000) * 0.8;
        const isCap = f && st.k === 'direct' && f.capital === id;
        if (bl(r, 'walls')) svgEl('circle', { cx: x, cy: y, r: s + 1.6, class: 'palisade' }, e.icon);
        if (isCap) svgEl('path', { d: starPath(x, y, s + 2.2, (s + 2.2) * 0.45), class: 'cap-star', fill: f.isPlayer ? '#ffd84a' : '#f3e6c4' }, e.icon);
        else svgEl('circle', { cx: x, cy: y, r: s, class: 'settle ' + st.k, fill: st.k === 'direct' ? mix(f.color, '#ffffff', 0.25) : st.k === 'subject' ? '#efe4c8' : '#e2d6b4', stroke: f && st.k !== 'sphere' ? mix(f.color, '#000000', 0.35) : '#4a3a20' }, e.icon);
        // 인구 압력 고리: 둘레가 찬 만큼 수용력에 가까움, 색은 곧 일어날 변화
        const pr = pressureOf(r), R = s + (bl(r, 'walls') ? 3 : 2.4), C = 2 * Math.PI * R, fill = clamp(pr.crowd, 0.02, 1);
        svgEl('circle', { cx: x, cy: y, r: R, class: 'pring bg' }, e.icon);
        if (isChief(r)) { const fg = svgEl('g', { class: 'chief' }, e.icon), px = R + 1, h = 6; svgEl('line', { x1: px, y1: 1.5, x2: px, y2: -h }, fg); svgEl('path', { d: `M${px},${-h}L${px + 4.4},${-h + 1.4}L${px},${-h + 2.8}Z` }, fg); const t = svgEl('title', {}, fg); t.textContent = `유력 취락 — 따르는 취락 ${followersOf(r).length}곳`; }
        svgEl('circle', { cx: x, cy: y, r: R, class: 'pring k-' + pr.k, 'stroke-dasharray': `${(C * fill).toFixed(2)} ${C.toFixed(2)}`, transform: `rotate(-90)` }, e.icon);
        // 우리 취락의 공사 표시 (건설 탭을 열지 않아도 어디서 짓는지 보이게)
        if (play && r.owner === G.player && r.queue.length && this.mapMode !== 'nature') { const t = svgEl('text', { x: -R - 1, y: -R + 1, class: 'mapq', 'text-anchor': 'end' }, e.icon); t.textContent = '🔨'; }
      } else if (r.colonize) svgEl('circle', { cx: x, cy: y, r: 2.4, class: 'colonize' }, e.icon);
      // 올해 우리 나라에서 자란 곳: 새 시설·새 마을·얻은 땅 (다음 턴까지)
      const yc = G.yearCard; if (play && yc && yc.turn === G.turn && yc.marks.includes(id) && this.mapMode !== 'nature') { const gm = svgEl('g', { class: 'grow' }, e.icon); svgEl('circle', { r: 7 }, gm); const t = svgEl('title', {}, gm); t.textContent = '올해 자란 곳: ' + [...yc.built.filter(b => b.rid === id).map(b => b.t), ...yc.newVil.filter(v => v.rid === id).map(v => '새 마을 ' + v.t), ...(yc.gained.includes(r.name) ? ['새로 얻은 땅'] : [])].join(', '); }
      if (showOv) this.drawContest(r, e);
      if (this.mapMode === 'strategy' && play) this.stratMark(r, e);
      e.pol.textContent = r.wild ? (r.colonize ? '개척 중' : '') : (st.k === 'direct' || st.k === 'subject' ? f.name : r.polity);
      e.name.setAttribute('class', (r.wild ? 'wname' : 'rname') + (isNewSettle(r) ? ' young' : r.wild || r.founded != null ? '' : ' old') + (play && ctlOf(r) === G.player ? ' mine' : ''));
    }
    for (const b of MapView.borderEls) {
      const ca = ctlOf(G.regions[b.a]), cb = ctlOf(G.regions[b.b]);
      let cls = 'bd-none';
      if (showOv || this.mapMode === 'province' || this.mapMode === 'nature') { b.el.setAttribute('class', cls); continue; }
      if (ca !== cb && (ca || cb)) cls = play && (ca === G.player || cb === G.player) ? 'bd-player' : 'bd-faction';
      else if (ca && ca === cb && (G.regions[b.a].owner !== G.regions[b.b].owner)) cls = 'bd-sub';
      // 자연국경: 세력 경계가 강·산줄기에 걸린 구간은 무늬로 구분한다 (GEO.edgeKind)
      if (cls === 'bd-faction' || cls === 'bd-player') { const k = GEO.edgeKind && GEO.edgeKind[b.a + '|' + b.b]; if (k && k.kind !== 'open') cls += ' nk-' + k.kind; }
      b.el.setAttribute('class', cls);
    }
    this.renderArmies();
    const a = this.selArmy && G.armies[this.selArmy];
    $('#hint').innerHTML = a ? `⚑ ${a.name} 선택됨 — 갈 지역을 클릭 · 제자리 클릭: 멈추고 해제 · 깃발 다시 클릭·우클릭·ESC·다른 탭: 해제 <button class="btn xs" onclick="UI.clearArmySel();UI.render()">✕ 해제</button>` : (play ? '지역 클릭: 정보 · 군대 깃발 클릭: 군대 선택 · 휠: 확대/축소 · 드래그: 이동' : '👆 시작할 취락을 지도에서 클릭하세요 · 왼쪽 추천 지역도 가능 · 휠: 확대/축소');
    $('#hint').classList.toggle('on', !!a);
    $('#hint').classList.toggle('setup', !a && !play);
  },
  // ---------- 나라의 걸음 ----------
  // 한 해 결산 카드: 턴이 끝나면 지도 위에 뜬다. 닫으면 작은 단추로 남아 다시 열 수 있다
  renderYearCard() {
    let el = $('#yearCard'); if (!el) { el = document.createElement('div'); el.id = 'yearCard'; $('#center').appendChild(el); }
    const c = G && G.yearCard, f = G && G.factions[G.player];
    if (this.mode !== 'play' || !c || !f || c.turn !== G.turn || this.playing) { el.className = ''; el.innerHTML = ''; return; }
    if (!this.yearCardOpen) { el.className = 'chip tone-' + c.tone; el.innerHTML = `<button title="한 해 결산 펼치기" onclick="UI.yearCardFolded=false;UI.yearCardOpen=true;UI.renderYearCard()">${yearStr(c.y)} · <b>${c.name}</b> ▾</button>`; return; }
    const arrow = (v, unit = '') => !v ? '<i class="flat">–</i>' : `<i class="${v > 0 ? 'pos' : 'neg'}">${v > 0 ? '▲' : '▼'}${fmt(Math.abs(v))}${unit}</i>`;
    const m = c.months, k = reserveKind(m), mw = Math.min(100, m / 12 * 100);
    const got = [
      ...(c.stage ? [`<span class="g-big">📈 '${c.stage}' 단계로</span>`] : []),
      ...c.gained.map(n => `<span>🗺 ${n}</span>`), ...c.built.map(b => `<span>${b.icon} ${b.t}</span>`), ...c.newVil.map(v => `<span>🏘 새 마을 ${v.t}</span>`),
      ...c.techs.map(t => `<span>🔧 ${t}</span>`), ...c.trads.map(t => `<span>📜 전통: ${t}</span>`), ...(c.ress || []).map(t => `<span class="g-big">✨ 공명: ${t}</span>`), ...(c.wins ? [`<span>⚔ 승전 ${c.wins}</span>`] : []),
    ];
    const lostL = [...c.lost.map(n => `<span>🔥 ${n}을(를) 잃음</span>`), ...c.lostVil.map(v => `<span>🏚 마을이 비었다: ${v.t}</span>`), ...(c.losses ? [`<span>⚔ 패전 ${c.losses}</span>`] : []), ...(c.raids ? [`<span>🔥 가을걷이 피해 ${c.raids}곳</span>`] : [])];
    const ch = stageChecks(f), next = STAGES[f.stage + 1], nOk = ch ? ch.filter(x => x.ok).length : 0, todo = ch && ch.find(x => !x.ok);
    el.className = 'open tone-' + c.tone;
    el.innerHTML = `<button class="yc-x" title="접기 (다음 해에도 접힌 채로)" onclick="UI.yearCardFolded=true;UI.yearCardOpen=false;UI.renderYearCard()">접기 ▴</button>
      <div class="yc-head" title="눌러서 접기" onclick="UI.yearCardFolded=true;UI.yearCardOpen=false;UI.renderYearCard()"><small>${yearStr(c.y)}의 결산 · ${esc(f.name)}</small><h3>${c.name}</h3></div>
      <div class="yc-nums">
        <div><span>백성</span><b>${fmt(c.d.pop[0])}</b>${arrow(c.d.pop[1])}</div>
        <div><span>다스리는 곳</span><b>${c.d.land[0]}</b>${arrow(c.d.land[1])}</div>
        <div><span>군사</span><b>${fmt(c.d.troops[0])}</b>${arrow(Math.round(c.d.troops[1]))}</div>
        <div><span>안정도</span><b>${fmt(c.d.stab[0])}</b>${arrow(Math.round(c.d.stab[1]))}</div>
      </div>
      <div class="yc-surv r-${k}"><div class="yc-surv-l"><span>식량 비축</span><b>${f.famine ? '바닥 — 굶주림' : m >= 24 ? '2년 넘게 버팀' : Math.round(m) + '개월 버팀'}</b><em>${RESERVE_NAME[k]}</em></div><div class="mbar"><i style="width:${mw}%"></i><s style="left:25%"></s><s style="left:50%"></s></div><small>올해 식량 ${c.d.food[1] >= 0 ? '+' : ''}${fmt(c.d.food[1])} · 3개월 아래면 위태, 6개월 아래면 빠듯</small></div>
      ${got.length ? `<div class="yc-got"><h5>올해 일군 것</h5>${got.join('')}</div>` : '<div class="yc-got"><h5>올해 일군 것</h5><span class="muted">새로 생긴 것은 없다 — 건설·연구·외교로 나라를 키우자</span></div>'}
      ${lostL.length ? `<div class="yc-got lost"><h5>잃은 것</h5>${lostL.join('')}</div>` : ''}
      ${c.miles.length ? `<div class="yc-miles">${c.miles.map(x => `<div>🏆 <b>이정표</b> ${x.icon} ${x.t}</div>`).join('')}</div>` : ''}
      ${c.worries.length ? `<ul class="yc-worry">${c.worries.map(w => `<li class="lv${w.lv}">${w.t}</li>`).join('')}</ul>` : '<div class="yc-ok">백성이 걱정 없이 한 해를 났다</div>'}
      ${ch ? `<div class="yc-next"><span>다음 단계 <b>${next.name}</b> · ${nOk}/${ch.length}</span>${bar(nOk, ch.length)}${todo ? `<small>남은 일: ${todo.t} (지금 ${todo.v})</small>` : '<small class="pos">모든 조건을 채웠다 — 내정에서 발전할 수 있다</small>'}</div>` : ''}`;
  },
  // 우리 나라의 걸음: 해마다의 기록 그래프와 이정표
  growthPanel(f) {
    const h = f.hist || [], m = reserveMonths(f), k = reserveKind(m);
    const spark = (key, color, label, fmtv = fmt) => {
      const pts = h.slice(-120); if (pts.length < 2) return `<div class="spark"><span>${label}</span><b>${fmtv(key === 'pop' ? totalPop(f) : key === 'land' ? f.regionsN + f.subsN : key === 'stab' ? f.stab : 0)}</b><small class="muted">한 해가 지나면 그래프가 생긴다</small></div>`;
      const vs = pts.map(p => p[key]), lo = Math.min(...vs), hi = Math.max(...vs), W = 150, H = 30, sx = i => (i / (pts.length - 1) * W).toFixed(1), sy = v => (H - 2 - (hi > lo ? (v - lo) / (hi - lo) : 0.5) * (H - 4)).toFixed(1);
      const d = vs.map((v, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(v)}`).join(''), first = vs[0], last = vs[vs.length - 1], ch = last - first;
      const ms = (f.miles || []).filter(x => x.y >= pts[0].y).map(x => { const i = pts.findIndex(p => p.y >= x.y); return i < 0 ? '' : `<line x1="${sx(i)}" x2="${sx(i)}" y1="0" y2="${H}" class="ms"><title>${yearStr(x.y)} ${x.t}</title></line>`; }).join('');
      return `<div class="spark"><span>${label}</span><b>${fmtv(last)}</b><small class="${ch >= 0 ? 'pos' : 'neg'}">${ch >= 0 ? '▲' : '▼'}${fmtv(Math.abs(ch))} <em>${pts.length}년</em></small><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${ms}<path d="${d}L${W},${H}L0,${H}Z" fill="${color}" opacity=".16"/><path d="${d}" fill="none" stroke="${color}" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg></div>`;
    };
    const miles = (f.miles || []).slice(-5).reverse();
    return `<div class="growth">
      <div class="surv r-${k}"><span>백성 ${fmt(totalPop(f))}명의 식량</span><b>${f.famine ? '굶주림' : m >= 24 ? '2년 넘게' : Math.round(m) + '개월'} 버팀 <em>${RESERVE_NAME[k]}</em></b><div class="mbar"><i style="width:${Math.min(100, m / 12 * 100)}%"></i><s style="left:25%"></s><s style="left:50%"></s></div></div>
      <h4>우리 나라의 걸음</h4>
      ${spark('pop', '#d9b35a', '백성')}${spark('land', '#7fb069', '다스리는 곳', v => fmt(v))}${spark('food', '#c9a06a', '식량 비축')}${spark('stab', '#8ab4d8', '안정도')}
      ${miles.length ? `<div class="miles">${miles.map(x => `<div><i>${x.icon}</i><b>${x.t}</b><small>${yearStr(x.y)}</small></div>`).join('')}</div>` : '<p class="small muted">이정표: 백성 수·땅·첫 시설·국가 선포 같은 순간이 여기에 남는다.</p>'}
    </div>`;
  },
  // 그림 지도(픽셀): 기본으로 켜져 있고 '그림 지도' 단추로 예전 색칠 지도로 돌아갈 수 있다. 게임 규칙·저장과 무관한 보기 설정
  pixOn() { if (typeof PIX === 'undefined') return false; let v = null; try { v = localStorage.getItem('han_pixel'); } catch (e) {} return v !== '0'; },
  setPixel(on) { try { localStorage.setItem('han_pixel', on ? '1' : '0'); } catch (e) {} this.renderMap(); },
  pixMode() { return this.mapMode === 'nature' ? 'nature' : this.mapMode === 'political' || this.mapMode === 'war' ? 'political' : 'life'; },
  // 그림이 바뀐 까닭을 우리 땅 위에 잠깐 띄운다 (집 +2 · 논밭 +3 · 숲 개간 …)
  pixMarks(list) {
    const svg = MapView.svg; let g = svg.querySelector('#pixMarks');
    if (!g) g = svgEl('g', { id: 'pixMarks' }, svg); else svg.appendChild(g);
    if (!list || !list.length || !G || !G.player) return;
    const mine = list.filter(d => { const r = G.regions[d.id]; return r && ctlOf(r) === G.player; }).slice(0, 12);
    if (!mine.length) return;
    g.innerHTML = ''; clearTimeout(this.pixMarkT);
    const rc = svg.getBoundingClientRect(), sc = rc.width ? Math.min(rc.width / MapView.vb[2], rc.height / MapView.vb[3]) : 1, fs = 12 / sc;   // 화면에서 늘 12px
    for (const d of mine) { const c = GEO.center[d.id]; if (!c) continue;
      const t = svgEl('text', { x: c[0], y: c[1] + Math.max(9, fs * 2.2), class: 'pm-mark', 'font-size': fs.toFixed(2), 'stroke-width': (fs * 0.25).toFixed(2) }, g);
      d.parts.slice(0, 3).forEach((p, j) => { const s = svgEl('tspan', { class: p.up ? 'up' : 'down' }, t); s.textContent = (j ? ' · ' : '') + p.t; });
      const ti = svgEl('title', {}, t); ti.textContent = `${G.regions[d.id].name}: 그림 지도가 바뀐 까닭 — ${d.parts.map(p => p.t).join(', ')}`; }
    this.pixMarkT = setTimeout(() => { g.innerHTML = ''; }, 9000);
  },
  pixGuide() {
    let el = $('#pixGuideBox'); if (el) { el.remove(); return; }
    el = document.createElement('div'); el.id = 'pixGuideBox';
    const I = n => `<img src="${PIX.icon(n)}" alt="">`;
    const sw = (c, extra = '') => `<i class="pg-sw" style="background:${c};${extra}"></i>`;
    el.innerHTML = `<b>그림 지도 읽는 법</b><button class="btn xs" id="pixGuideX">닫기</button>
      <p>그림은 규칙이 정한 수치를 그대로 그린다. 해가 바뀌어 수치가 달라지면 그 칸만 다시 그리고, 우리 땅에는 바뀐 까닭이 잠깐 뜬다.</p>
      <dl>
      <dt>${I('pit')}${I('hut')}${I('tile')}</dt><dd><b>집</b> 수 = 인구 (√인구 ÷ 7.5, 2,500명이면 7채·1만 명이면 13채). 움집 → 초가 → 기와는 취락 크기와 나라 단계(5단계·군현)</dd>
      <dt>${I('hall')}${I('palace')}</dt><dd><b>큰 집·궁궐</b> = 큰 취락(5,000명↑)이나 도읍</dd>
      <dt>${I('granary')}${I('kiln')}${I('stall')}</dt><dd><b>시설</b>: 창고·가마·장터 등 지은 건물이 그대로 서고, 성벽은 목책 → 토성 고리로 두른다</dd>
      <dt>${sw('#70a244')}${sw('#8d7750')}</dt><dd><b>논밭</b> 넓이 = 칸의 농지 × 인구. 강가·관개가 있으면 논(물빛), 아니면 밭. 가뭄엔 누렇게, 큰물엔 잠긴다</dd>
      <dt>${sw('#2f4a29')}</dt><dd><b>숲</b> 밀도 = 칸의 산림 비중. 개간하면 나무가 사라지고 버려두면 돌아온다</dd>
      <dt>${sw('#9a958c')}</dt><dd><b>굴뚝 연기</b> = 밥 짓는 집. 굶주리는 나라에서는 연기가 끊긴다</dd>
      <dt>${I('burnt')}${sw('#3a2c20', 'background-image:repeating-linear-gradient(45deg,#22180f 0 2px,#5a4430 2px 4px)')}</dt><dd><b>전쟁의 흔적</b>: 불탄 마을은 잿더미와 검은 기둥(그해엔 불씨, 2년까지 연기), 망친 들은 검게 탄 논밭. ${typeof WARMAP !== 'undefined' ? WARMAP.scarYears : 8}년에 걸쳐 풀이 덮는다</dd>
      <dt>${I('rubble')}${I('rubble2')}</dt><dd><b>무너진 집터</b> = 함락 뒤 잃은 인구만큼. 옛 인구를 되찾으면 사라진다</dd>
      </dl><small>새 취락은 빈 땅에 저절로 생기지 않는다: 마을(작은 움집 무리)이 붙고 커지는 것만 그린다.</small>`;
    $('#center').appendChild(el); $('#pixGuideX').onclick = () => el.remove();
  },
  pixSeason() { return this.pixSea != null ? this.pixSea : (G && G.season) || 0; },
  pixUpdate(season) {
    const on = this.pixOn(), svg = MapView.svg, base = ['terrain', 'nature', 'political', 'relation'].includes(this.mapMode);
    svg.classList.toggle('pix', on); svg.classList.toggle('pix-base', on && base); svg.classList.toggle('pix-data', on && !base);
    svg.classList.toggle('m-nature', this.mapMode === 'nature'); svg.classList.toggle('m-terrain', this.mapMode === 'terrain'); svg.classList.toggle('m-land', this.mapMode === 'land');
    document.body.classList.toggle('pix', on);
    { const b = $('#pixel'); if (b) b.classList.toggle('on', on); const ss = $('#pixSeason'); if (ss) ss.style.display = on ? '' : 'none'; const hb = $('#pixHelp'); if (hb) hb.style.display = on ? '' : 'none'; }
    if (!on) return;
    const go = () => { PIX.update({ season: season != null ? season : this.pixSeason(), mode: this.pixMode() }); PIX.place(MapView.vb, svg.getBoundingClientRect()); this.pixMarks(PIX.diff); for (let s = 0; s < 4; s++) PIX.warm(s); };
    if (PIX.S) return go();
    // 처음 한 번은 지형 계산에 1초 남짓 걸린다: 화면을 먼저 띄우고 그린다
    if (this.pixWait) return; this.pixWait = true;
    let msg = $('#pixMsg'); if (!msg) { msg = document.createElement('div'); msg.id = 'pixMsg'; msg.textContent = '그림 지도를 그리는 중…'; $('#center').appendChild(msg); }
    setTimeout(() => { try { go(); } finally { this.pixWait = false; msg.remove(); } }, 30);
  },
  // 지도 움직임: 설정에서 끌 수 있고, 운영체제의 '동작 줄이기'가 켜져 있으면 기본으로 꺼진다
  motion() {
    let v = null; try { v = localStorage.getItem('han_motion'); } catch (e) {}
    if (v === '0') return false; if (v === '1') return true;
    return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  },
  setMotion(on) { try { localStorage.setItem('han_motion', on ? '1' : '0'); } catch (e) {} this.renderMap(); },
  // 물과 땅의 해: 강 굵기(강가의 삶 × 그해의 물), 칸 무늬(큰물·가뭄·땅의 상처)
  drawWater() {
    if (!MapView.riverSegs) return;
    const life = MapView.riverSegs.map(sg => sg.cells.reduce((s, id, i) => { const r = G.regions[id]; return s + (r.wild ? 0 : r.pop / 1000 * (0.6 + landOf(r).farm) * (1 + 0.5 * hubOf(id))) * sg.wts[i]; }, 0));
    const vmax = Math.max(1, ...life);
    MapView.riverSegs.forEach((sg, i) => {
      const v = Math.sqrt(life[i] / vmax), w = (G.water && sg.ws && G.water[sg.ws]) || 0, k = waterKind(w);
      const wm = k === 'flood' ? 1.5 : k === 'drought' ? 0.55 : k === 'wet' ? 1.15 : k === 'dry' ? 0.8 : 1;
      sg.el.setAttribute('stroke-width', ((sg.border ? 1.8 : 1.3) * (0.5 + 0.35 * sg.down + 0.75 * v) * wm).toFixed(2));
      sg.el.setAttribute('class', (sg.border ? 'river wide' : 'river') + (k === 'flood' ? ' flood' : k === 'drought' ? ' dry' : ''));
      sg.el.style.opacity = (0.6 + 0.4 * v).toFixed(2);
    });
    for (const id in G.regions) {
      const r = G.regions[id], el = MapView.els[id].wat, k = waterKind(waterOf(r)), sc = soilScar(r);
      let cls = '', op = 0;
      if (k === 'flood' && floodExposure(r) >= 0.6) { cls = 'flood'; op = 0.55 + 0.45 * waterSev(waterOf(r)); }
      else if (k === 'drought') { cls = 'dry'; op = (0.45 + 0.4 * waterSev(waterOf(r))) * (0.6 + 0.4 * (DROUGHT_SENS[r.terrain] || 0.8)); }
      else if (sc >= 6) { cls = 'scar'; op = clamp(sc / 30, 0.3, 0.9); }
      const was = el.dataset.k || '';
      el.setAttribute('class', 'wat ' + cls + (cls && cls !== was && G.turn > 0 ? ' fresh' : ''));
      el.dataset.k = cls; el.style.opacity = op.toFixed(2);
    }
  },
  // 교통망: 칸 경계마다 놓인 길과 나루가 있는 물길 (transport.js). 16비트 픽셀 느낌으로 각진 선
  drawRoads() {
    if (typeof roadLvl !== 'function' || !G) return;
    let L = MapView.roadLayer;
    if (!L) { L = MapView.roadLayer = svgEl('g', { class: 'nohit roads' }, MapView.svg); MapView.svg.insertBefore(L, MapView.trailLayer); }
    L.innerHTML = '';
    if (this.mapMode === 'nature' || !BAL.transport) return;
    const C = id => GEO.center[id], seg = (a, b, cls) => { const [x1, y1] = C(a), [x2, y2] = C(b); svgEl('line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), class: cls }, L); };
    const seen = {};
    for (const a in G.regions) { const ra = G.regions[a]; if (!bl(ra, 'ferry')) continue;
      for (const b of GEO.adj[a]) { if (!waterLink(a, b)) continue; const k = rkey(a, b); if (seen[k]) continue; seen[k] = 1; seg(a, b, 'wroute w' + bl(ra, 'ferry')); } }
    for (const k in (G.roads || {})) { const [a, b] = k.split('|'), lv = G.roads[k].lvl; if (lv >= 3) seg(a, b, 'road-edge'); seg(a, b, 'road l' + lv); }
    for (const w of (G.roadWork || [])) seg(w.a, w.b, 'road work');
    if (this.mapMode === 'trade' && G.player && G.factions[G.player]) for (const r of owned(G.player)) if (trCut(r)) { const [x, y] = C(r.id); const c = svgEl('rect', { x: (x - 4).toFixed(1), y: (y - 4).toFixed(1), width: 8, height: 8, class: 'road-cut' }, L); const t = svgEl('title', {}, c); t.textContent = `${r.name}: 끊긴 칸 — 우리 땅만으로는 도읍에 닿지 못한다 (통합 느림·상한 ${TR.cutCeil})`; }
  },
  // 지역의 무게중심 궤적: 10년 눈금 점, 오래된 점일수록 옅게, 끝에 방향 화살표 (지역 보기 전용)
  drawTrails() {
    const L = MapView.trailLayer; if (!L) return;
    L.innerHTML = '';
    if (this.mapMode !== 'province') return;
    const cur = this.sel && provinceOf(this.sel);
    for (const p of PROVINCES) {
      const t = provinceTrail(p.id); if (!t.length) continue;
      const on = cur && cur.id === p.id, g = svgEl('g', { class: 'trail' + (on ? ' on' : '') }, L);
      const last = t[t.length - 1], first = t[0], moved = Math.hypot(last.x - first.x, last.y - first.y);
      if (t.length >= 2 && moved >= 1.5) {
        svgEl('path', { d: 'M' + t.map(q => q.x.toFixed(1) + ',' + q.y.toFixed(1)).join('L'), class: 'tline', 'marker-end': 'url(#trailHead)' }, g);
        if (on) t.forEach((q, i) => { if (q.now) return; const c = svgEl('circle', { cx: q.x, cy: q.y, r: on ? 1.3 : 0.9, class: 'tdot', 'fill-opacity': (0.35 + 0.65 * (i + 1) / t.length).toFixed(2) }, g); const ti = svgEl('title', {}, c); ti.textContent = `${p.name} 무게중심 · ${yearStr(q.yr)}`; });
      }
      const n = svgEl('circle', { cx: last.x, cy: last.y, r: on ? 2.4 : 1.7, class: 'tnow' }, g);
      const ti = svgEl('title', {}, n); const dr = provinceDrift(p.id); ti.textContent = `${p.name} 무게중심 (지금)${dr ? ' — ' + dr.text : ''}`;
    }
  },
  // 경합 지대: 두 세력 색이 엇갈리는 빗금을 취락 둘레에 그린다
  drawContest(r, e) {
    const c = contestOf(r); if (!c) return;
    const [cx, cy] = GEO.center[r.id], R = 16, g = svgEl('g', { class: 'contest', opacity: 0.55 }, e.terr);
    const cols = [G.factions[c[0]].color, G.factions[c[1]].color];
    for (let k = -R * 2, i = 0; k <= R * 2; k += 2.6, i++) svgEl('line', { x1: cx + k - R, y1: cy + R, x2: cx + k + R, y2: cy - R, stroke: cols[i % 2], 'stroke-width': 1.3 }, g);
    const t = svgEl('title', {}, g); t.textContent = `경합 지대: ${G.factions[c[0]].name} ${Math.round(c[2])} · ${G.factions[c[1]].name} ${Math.round(c[3])}`;
  },
  // 취락의 생애 레이어: 모촌→자촌 계보 실(오래될수록 옅게), 이주 예고 화살표
  // 역사 지도 (3차): 교역로·이주 경로·최근의 변화. 연대기와 실제 관계에서만 그린다 (꾸며 넣지 않는다)
  drawHistory() {
    const L = MapView.lifeLayer; if (!L || !G || !['trade', 'change'].includes(this.mapMode)) return;
    const C = id => GEO.center[id], line = (a, b, cls, tip, bend = 0.1) => { if (!C(a) || !C(b)) return; const [x1, y1] = C(a), [x2, y2] = C(b), dx = x2 - x1, dy = y2 - y1; const p = svgEl('path', { d: `M${x1.toFixed(1)},${y1.toFixed(1)}Q${((x1 + x2) / 2 - dy * bend).toFixed(1)},${((y1 + y2) / 2 + dx * bend).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`, class: cls }, L); const t = svgEl('title', {}, p); t.textContent = tip; return p; };
    const since = G.year - HIST_YEARS;
    if (this.mapMode === 'trade') {
      for (const k in G.rel) { const r = G.rel[k]; if (!r.trade) continue; const [a, b] = k.split('|').map(x => G.factions[x]); if (a && b && a.alive && b.alive && a.capital && b.capital) line(a.capital, b.capital, 'trade-line ff', `${a.name} ↔ ${b.name} 교역`, 0.08); }
      for (const r of regionList()) for (const fid in r.ties) { const f = G.factions[fid]; if (r.ties[fid].trade && f && f.alive && f.capital && !r.owner) line(f.capital, r.id, 'trade-line', `${f.name} ↔ ${r.name} 교역`, 0.12); }
    }
    for (const e of annalsOf().list) {
      if (e.y < since) continue;
      if (e.k === 'found' && e.d && e.d.from && e.r[0] !== e.d.from) { const p = line(e.d.from, e.r[0], 'mig-past', `${yearStr(e.y)} ${e.t}`, -0.15); if (p) p.setAttribute('stroke-opacity', (0.35 + 0.65 * (e.y - since) / HIST_YEARS).toFixed(2)); }
      if (this.mapMode !== 'change') continue;
      const cls = { conquest: 'conq', split: 'split', polity: 'polity', found: 'found', abandon: 'aband' }[e.k]; if (!cls) continue;
      for (const rid of e.r.slice(0, e.k === 'found' ? 1 : 4)) { if (!C(rid)) continue; const g = svgEl('g', { class: 'chg-mark ' + cls, transform: `translate(${C(rid)[0].toFixed(1)},${C(rid)[1].toFixed(1)})`, opacity: (0.35 + 0.65 * (e.y - since) / HIST_YEARS).toFixed(2) }, L); svgEl('circle', { r: e.k === 'polity' || e.k === 'split' ? 14 : 11 }, g); const t = svgEl('title', {}, g); t.textContent = `${yearStr(e.y)} ${e.t}`; }
    }
  },
  drawLife() {
    const L = MapView.lifeLayer; if (!L) return;
    L.innerHTML = '';
    const curve = (a, b, bend, shrinkA, shrinkB) => {
      const [x1, y1] = a, [x2, y2] = b, dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
      const sx = x1 + dx / d * shrinkA, sy = y1 + dy / d * shrinkA, ex = x2 - dx / d * shrinkB, ey = y2 - dy / d * shrinkB;
      const mx = (sx + ex) / 2 - dy / d * d * bend, my = (sy + ey) / 2 + dx / d * d * bend;
      return `M${sx.toFixed(1)},${sy.toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`;
    };
    for (const id in G.regions) {
      const r = G.regions[id];
      if (r.wild) continue;
      if (r.origin && G.regions[r.origin]) {
        const age = settleAge(r) || 0, op = 0.18 + 0.6 * Math.exp(-age / 50);
        const p = svgEl('path', { d: curve(GEO.center[r.origin], GEO.center[id], 0.12, 5, 5), class: 'lineage', 'stroke-opacity': op.toFixed(2) }, L);
        const t = svgEl('title', {}, p); t.textContent = `${G.regions[r.origin].name} → ${r.name} (${yearStr(r.founded)}에 나뉨)`;
      }
      if (r.lead && isFree(r) && isChief(G.regions[r.lead])) {
        const p = svgEl('path', { d: curve(GEO.center[id], GEO.center[r.lead], 0.06, 4, 6), class: 'follow' }, L);
        const t = svgEl('title', {}, p); t.textContent = `${r.name}은(는) ${G.regions[r.lead].name}을(를) 따른다`;
      }
      const pr = pressureOf(r);
      if (pr.k === 'migrate') {
        const p = svgEl('path', { d: curve(GEO.center[id], GEO.center[pr.target], -0.18, 7, 6), class: 'migr', 'marker-end': 'url(#migHead)' }, L);
        const t = svgEl('title', {}, p); t.textContent = `${r.name}: ${pr.text}`;
      }
    }
  },
  // 취락(중심)과 마을을 원과 길로 이은 생활권 영역. 겹침 없이 하나의 덩어리로 보이도록 그룹 불투명도를 쓴다.
  drawTerritory(r, e, o) {
    e.terr.innerHTML = '';
    if (!o || r.wild) return;
    const [cx, cy] = GEO.center[r.id], k = o.st.k;
    const scale = k === 'sphere' ? 1.25 : k === 'direct' ? 0.75 + 0.25 * clamp(r.integ / 100, 0, 1) : 1;
    const pts = [{ x: cx, y: cy, R: clamp(6 + Math.sqrt(mainPop(r)) / 6, 8, 24) * scale }]
      .concat(r.vil.map(v => ({ x: v.x, y: v.y, R: clamp(3.5 + Math.sqrt(villagePop(r, v)) / 7, 5, 11) * scale })));
    const opG = k === 'direct' ? 0.6 : k === 'subject' ? 0.42 : 0.2;
    const g = svgEl('g', { opacity: opG }, e.terr);
    const edge = k === 'sphere' ? null : (o.mine ? '#ffd84a' : mix(o.col, '#000000', 0.45));
    const shape = (pass) => {
      const sw = pass === 0 && edge ? 1.6 : 0;
      for (const p of pts.slice(1)) svgEl('line', { x1: cx, y1: cy, x2: p.x, y2: p.y, stroke: pass === 0 && edge ? edge : o.col, 'stroke-width': Math.min(pts[0].R, p.R) * 1.1 + sw * 2, 'stroke-linecap': 'round' }, g);
      for (const p of pts) svgEl('circle', { cx: p.x, cy: p.y, r: p.R + sw, fill: pass === 0 && edge ? edge : o.col }, g);
    };
    if (edge) shape(0);
    shape(1);
    if (k === 'subject' || r.occ > 0) for (const p of pts) svgEl('circle', { cx: p.x, cy: p.y, r: p.R, fill: 'url(#hatch)' }, e.terr);
  },
  renderArmies() {
    if (!G) return;
    const L = MapView.armyLayer, P = MapView.pathLayer; L.innerHTML = ''; P.innerHTML = '';
    const k = clamp(MapView.k, 0.55, 1.4);
    const byLoc = {};
    Object.values(G.armies).forEach(a => (byLoc[a.loc] = byLoc[a.loc] || []).push(a));
    // 이동 경로
    if (this.mode === 'play') for (const a of armiesOf(G.player)) {
      if (!a.path.length) continue;
      const pts = [a.loc, ...a.path].map(id => GEO.center[id]);
      const hostile = (() => { const r = G.regions[a.dest]; const c = ctlOf(r); return !r.wild && c !== G.player && !(c && rel(G.player, c).alliance); })();
      svgEl('path', { d: toLine(pts), class: 'apath ' + (hostile ? 'attack' : 'move') + (a.id === this.selArmy ? ' sel' : ''), 'marker-end': `url(#arr-${hostile ? 'attack' : 'move'})` }, P);
    }
    for (const loc in byLoc) {
      const [cx, cy] = GEO.center[loc];
      byLoc[loc].forEach((a, i) => {
        const f = G.factions[a.fid]; if (!f) return;
        // 깃발은 취락 이름(중심 위 5단위, 글자 크기 7·MapView.k)의 오른쪽 끝 옆에 둔다. 이름을 가리지 않도록
        const fs = 7 * MapView.k, nameShown = MapView.els[loc] && MapView.els[loc].name.style.display !== 'none';
        const half = nameShown ? (G.regions[loc].name.length * fs) / 2 : 0;
        const intel = BattleFX.intel(a);   // 첩보 안개: 적 병력은 범위로만 (battlefx.js)
        const w = (intel ? 24 : 15) * k, h = 8 * k, base = cy, x = cx + Math.max(4 * k, half + 2 * k), y = cy - 5 - fs * 0.4 - h / 2 - i * (h + 1.5 * k);
        const enemy = this.mode === 'play' && a.fid !== G.player && atWar(G.player, a.fid);
        const g = svgEl('g', { class: 'army' + (a.id === this.selArmy ? ' sel' : '') + (enemy ? ' enemy' : '') + (a.fid === G.player ? ' mine' : '') }, L);
        svgEl('line', { x1: x, y1: y, x2: x, y2: base, class: 'pole' }, g);
        svgEl('rect', { x, y, width: w, height: h, rx: 1, fill: f.color, class: 'banner' }, g);
        const t = svgEl('text', { x: x + w / 2, y: y + h * 0.75, class: 'atext', 'font-size': 5.6 * k }, g); t.textContent = intel ? `${kfmt(intel[0])}~${kfmt(intel[1])}` : kfmt(armySize(a));
        if (a.supply < 30) svgEl('circle', { cx: x + w, cy: y, r: 1.8 * k, class: 'alert' }, g);
        const tt = svgEl('title', {}, g); tt.textContent = intel ? `${a.name} (${f.name}) 약 ${fmt(intel[0])}~${fmt(intel[1])}명 (정찰이 닿지 않아 어림한 수)` : `${a.name} (${f.name}) ${fmt(armySize(a))}명 · 사기 ${Math.round(a.morale)} · 보급 ${Math.round(a.supply)}`;
        g.addEventListener('click', ev => { ev.stopPropagation(); if (!MapView.dragged) this.selectArmy(a.id); });
      });
    }
    if (!this.playing && typeof BattleFX !== 'undefined') BattleFX.drawStatic();   // 싸움터·이어지는 싸움·포위 (battlefx.js)
  },
});
