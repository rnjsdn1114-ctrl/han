// ===== HAN 사용자 인터페이스 =====
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PERS = { econ: '경제 발전형', military: '군사 확장형', diplo: '외교형', player: '플레이어' };

function flagHTML(f, size = 22) {
  const h = Math.round(size * 2 / 3);
  if (!f.flag) return `<span class="swatch" style="background:${f.color};width:${size}px;height:${h}px"></span>`;
  return `<svg class="flag" width="${size}" height="${h}" viewBox="0 0 30 20"><rect width="30" height="20" fill="${f.flag.bg}"/><text x="15" y="15" fill="${f.flag.fg}" font-size="13" text-anchor="middle" font-weight="700">${esc(f.flag.sym)}</text></svg>`;
}
function internalAction(k) {
  const f = G.factions[G.player], regs = owned(f.id);
  if (k === 'corvee') { if (f.corveeYear === G.year) return { ok: false, msg: '올해는 이미 동원했습니다.' }; f.corveeYear = G.year; f.labor += f.last.labor * 0.6; regs.forEach(r => r.stability -= 6); return { ok: true, msg: `부역 동원: 노동력 +${fmt(f.last.labor * 0.6)}, 안정도 -6` }; }
  if (k === 'levy') { if (f.levyYear === G.year) return { ok: false, msg: '올해는 이미 징수했습니다.' }; f.levyYear = G.year; const w = Math.max(5, f.last.wealth * 0.6); f.stock.wealth += w; regs.forEach(r => r.stability -= 5); return { ok: true, msg: `특별 공납 징수: 재화 +${fmt(w)}, 안정도 -5` }; }
  if (k === 'relief') { if (f.stock.food < 20) return { ok: false, msg: '식량 20 필요' }; f.stock.food -= 20; regs.forEach(r => r.stability = Math.min(100, r.stability + 5)); return { ok: true, msg: '구휼: 식량 -20, 안정도 +5' }; }
  if (k === 'rite') { if (f.stock.wealth < 12) return { ok: false, msg: '재화 12 필요' }; f.stock.wealth -= 12; G.regions[f.capital].culture += 0.25; f.influence += 4; return { ok: true, msg: '제천 의례: 수도 문화 +0.25, 영향력 +4' }; }
}

const UI = {
  mode: 'setup', sel: null, tab: 'domestic', mapMode: 'faction', moveMode: false, frac: 0.5, dipTarget: null,

  init() {
    MapView.init($('#map'), id => this.click(id));
    $('#map').addEventListener('click', () => { if (!MapView.dragged && this.moveMode) { this.moveMode = false; this.render(); } });
    $('#btnEnd').onclick = () => this.endTurn();
    $('#btnSave').onclick = () => this.toast(saveGame() ? '저장했습니다.' : '저장 실패', 'good');
    $('#btnLoad').onclick = () => { if (loadGame()) { this.mode = 'play'; this.sel = G.factions[G.player].capital; this.render(); MapView.focus(this.sel, 320); this.toast('불러왔습니다.', 'good'); } else this.toast('저장된 게임이 없습니다.', 'bad'); };
    $('#btnNew').onclick = () => this.setup();
    $('#mapMode').onchange = e => { this.mapMode = e.target.value; this.renderMap(); };
    $('#zoomIn').onclick = () => { const [x, y, w, h] = MapView.vb; MapView.vb = [x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.7]; MapView.apply(); };
    $('#zoomOut').onclick = () => { const [x, y, w, h] = MapView.vb; MapView.vb = [x - w * 0.2, y - h * 0.2, w * 1.4, h * 1.4]; MapView.apply(); };
    $('#zoomAll').onclick = () => MapView.reset();
    $('#zoomHome').onclick = () => { if (G && this.mode === 'play') MapView.focus(G.factions[G.player].capital, 320); };
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') { this.moveMode = false; this.render(); }
      if (e.key === 'Enter' && this.mode === 'play' && $('#modal').classList.contains('hidden')) this.endTurn();
    });
    const tabs = [['domestic', '내정'], ['build', '건설'], ['economy', '경제'], ['military', '군사'], ['diplomacy', '외교'], ['tech', '기술']];
    $('#tabs').innerHTML = tabs.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('');
    $('#tabs').querySelectorAll('button').forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.render(); });
    this.setup();
  },

  // ---------- 시작 ----------
  setup() {
    this.mode = 'setup'; this.moveMode = false;
    newGame('miryang'); G.player = null; // 미리보기용 세계
    for (const f of Object.values(G.factions)) { f.isPlayer = false; }
    G.factions['f_miryang'].color = factionColor(0); G.factions['f_miryang'].personality = 'econ';
    this.sel = 'miryang';
    document.body.classList.add('setup');
    MapView.reset();
    this.render();
  },
  start() {
    const id = this.sel;
    newGame(id);
    this.mode = 'play'; this.tab = 'domestic';
    document.body.classList.remove('setup');
    this.render();
    MapView.focus(id, 300);
    this.toast(`${G.factions[G.player].name}의 통치가 시작되었습니다.`, 'good');
  },
  cont() { if (loadGame()) { this.mode = 'play'; document.body.classList.remove('setup'); this.sel = G.factions[G.player].capital; this.render(); MapView.focus(this.sel, 320); } },

  // ---------- 상호작용 ----------
  click(id) {
    if (this.mode === 'play' && this.moveMode && this.sel && GEO.adj[this.sel].includes(id)) {
      const res = issueOrder(G.player, this.sel, id, this.frac);
      this.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) this.moveMode = false;
      this.render(); return;
    }
    this.moveMode = false;
    this.sel = id;
    if (this.mode === 'play') { const o = G.regions[id].owner; if (o !== G.player) this.dipTarget = o; }
    MapView.focusId = id;
    this.render();
    MapView.apply();
  },
  act(res) { if (!res) return; this.toast(res.msg, res.ok ? 'good' : 'bad'); this.render(); },
  build(k) { this.act(build(G.player, this.sel, k)); },
  recruit(u, n) { this.act(recruit(G.player, this.sel, u, n)); },
  setFrac(v) { this.frac = v; this.render(); },
  startMove() { const r = G.regions[this.sel]; if (!r || r.owner !== G.player || troopCount(r) < 1) return this.toast('병력이 있는 자기 영토를 선택하세요.', 'bad'); this.moveMode = true; this.render(); },
  cancelOrder(i) { cancelOrder(i); this.render(); },
  diplo(act) {
    const t = this.dipTarget; if (!t) return;
    if (act === 'war') return this.confirm(`${G.factions[t].name}에 전쟁을 선포하시겠습니까?`, () => this.act(doDiplo(G.player, t, 'war')));
    if (act === 'annex') return this.confirm(`${G.factions[t].name}을(를) 병합하시겠습니까? (영향력 ${annexCost(t)})`, () => this.act(doDiplo(G.player, t, 'annex')));
    this.act(doDiplo(G.player, t, act));
  },
  setDip(id) { this.dipTarget = id; this.tab = 'diplomacy'; this.render(); },
  research(id) { G.factions[G.player].research.cur = id; this.render(); },
  era() { this.act(advanceEra(G.player)); },
  internal(k) { this.act(internalAction(k)); },

  endTurn() {
    if (this.mode !== 'play' || G.over) return;
    this.moveMode = false;
    G.events = [];
    endTurn();
    this.render();
    this.queue();
  },
  queue() {
    if (G.over) return this.modal(`<h2>${G.over.win ? '천하 통일' : '멸망'}</h2><p>${G.over.text}</p><div class="row"><button class="btn" onclick="UI.setup();UI.close()">새 게임</button><button class="btn ghost" onclick="UI.close()">지도 보기</button></div>`);
    const ev = (G.events || []).shift();
    if (ev) {
      const E = EVENT_DEFS.find(e => e.id === ev.id), r = G.regions[ev.rid];
      this.modal(`<div class="ev"><div class="ev-tag">${yearStr(G.year)} · 사건</div><h2>${E.title}</h2><p>${E.text(r)}</p>
        ${E.opts.map((o, i) => `<button class="opt" data-i="${i}"><b>${o.l}</b><small>${o.d}</small></button>`).join('')}</div>`);
      document.querySelectorAll('#modal .opt').forEach(b => b.onclick = () => { EVENTS.resolve(ev, +b.dataset.i); this.close(); this.render(); this.queue(); });
      return;
    }
    const p = G.pending.shift();
    if (p) {
      const f = G.factions[p.from];
      if (!f || !f.alive) return this.queue();
      this.modal(`<div class="ev"><div class="ev-tag">외교 제안</div><h2>${flagHTML(f, 26)} ${esc(f.name)}</h2><p>${pendingText(p)}</p>
        <div class="row"><button class="btn" id="pY">수락</button><button class="btn ghost" id="pN">거절</button></div></div>`);
      $('#pY').onclick = () => { answerPending(p, true); this.close(); this.render(); this.queue(); };
      $('#pN').onclick = () => { answerPending(p, false); this.close(); this.render(); this.queue(); };
    }
  },

  // ---------- 국가 선포 ----------
  stateDialog() {
    const f = G.factions[G.player];
    const hs = HISTORIC_STATES.map(H => ({ H, s: historicStatus(f, H) }));
    this.flagSel = this.flagSel || { bg: FLAG_COLORS[0], fg: '#f2efe6', sym: FLAG_SYMBOLS[0] };
    const draw = () => {
      const fs = this.flagSel;
      this.modal(`<h2>국가 선포</h2>
        <p class="muted">역사적 국가명은 조건을 충족해야 선택할 수 있습니다. 새로운 이름으로 건국할 수도 있습니다.</p>
        <div class="hist">${hs.map(({ H, s }) => `<button class="hbtn ${s.ok ? '' : 'off'}" ${s.ok ? '' : 'disabled'} data-n="${H.name}"><b>${H.name}</b><small>${H.desc}<br>${s.ok ? '선택 가능' : (G.takenNames.includes(H.name) ? '이미 다른 세력이 사용' : `중심지 ${s.coreOk ? '✔' : '✘'} · 지역 ${s.n}/${H.need}`)}</small></button>`).join('')}</div>
        <label class="lbl">국가 이름</label><input id="stName" maxlength="12" value="${esc(this.stName || '')}" placeholder="예: 밀국, 신라">
        <label class="lbl">국기</label>
        <div class="flagpick"><svg width="90" height="60" viewBox="0 0 30 20"><rect width="30" height="20" fill="${fs.bg}"/><text x="15" y="15" fill="${fs.fg}" font-size="13" text-anchor="middle" font-weight="700">${esc(fs.sym)}</text></svg>
          <div><div class="sw-row">${FLAG_COLORS.map(c => `<button class="csw ${c === fs.bg ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
          <div class="sw-row">${FLAG_SYMBOLS.map(s => `<button class="ssw ${s === fs.sym ? 'on' : ''}" data-s="${s}">${s}</button>`).join('')}</div></div></div>
        <div class="row"><button class="btn" id="stGo">건국 선포 (영향력 50)</button><button class="btn ghost" onclick="UI.close()">취소</button></div>`);
      $('#stName').oninput = e => this.stName = e.target.value;
      document.querySelectorAll('.hbtn').forEach(b => b.onclick = () => { const H = HISTORIC_STATES.find(h => h.name === b.dataset.n); this.stName = H.name; this.flagSel = { bg: H.color, fg: '#f2efe6', sym: H.sym }; draw(); });
      document.querySelectorAll('.csw').forEach(b => b.onclick = () => { this.flagSel.bg = b.dataset.c; this.flagSel.fg = b.dataset.c === '#f2efe6' ? '#222222' : '#f2efe6'; draw(); });
      document.querySelectorAll('.ssw').forEach(b => b.onclick = () => { this.flagSel.sym = b.dataset.s; draw(); });
      $('#stGo').onclick = () => {
        const res = declareState(G.player, $('#stName').value, { ...this.flagSel });
        this.toast(res.msg, res.ok ? 'good' : 'bad');
        if (res.ok) { this.close(); this.render(); this.modal(`<div class="ev"><div class="ev-tag">${yearStr(G.year)}</div><h2>${flagHTML(G.factions[G.player], 40)} ${esc(G.factions[G.player].name)} 건국</h2><p>여러 지역을 하나로 묶은 ${esc(G.factions[G.player].name)}이(가) 마침내 국가를 선포했다. 시대가 '초기 국가'로 발전했다.</p><button class="btn" onclick="UI.close()">계속</button></div>`); }
      };
    };
    draw();
  },

  // ---------- 렌더 ----------
  render() {
    if (!G) return;
    calcAll();
    this.renderTop(); this.renderMap(); this.renderLeft(); this.renderRight(); this.renderBottom();
  },
  renderTop() {
    if (this.mode === 'setup') { $('#top-stats').innerHTML = `<div class="setup-title">시작할 지역을 지도에서 선택하세요 <span>${yearStr(G.year)} · 삼한 소국 시대</span></div>`; $('#year').textContent = yearStr(G.year); return; }
    const f = G.factions[G.player], t = f.last;
    $('#year').textContent = yearStr(G.year);
    const st = (l, v, d, cls = '') => `<div class="st ${cls}"><span>${l}</span><b>${v}${d !== undefined ? `<small class="${d < 0 ? 'neg' : 'pos'}">${d >= 0 ? '+' : ''}${fmt(d)}</small>` : ''}</b></div>`;
    $('#top-stats').innerHTML = `<div class="st name">${flagHTML(f, 30)}<div><b>${esc(f.name)}</b><span>${ERAS[f.era].name}</span></div></div>` +
      st('인구', fmt(f.pop)) + st('식량', fmt(f.stock.food), t.netFood, f.stock.food < 10 ? 'warn' : '') + st('재화', fmt(f.stock.wealth), t.netWealth, f.stock.wealth < 0 ? 'warn' : '') +
      st('목재', fmt(f.stock.wood)) + st('석재', fmt(f.stock.stone)) + st('철', fmt(f.stock.iron)) + st('노동력', `${fmt(f.labor)}/${fmt(t.labor)}`) +
      st('영향력', fmt(f.influence)) + st('군사력', fmt(f.power)) + st('영토', f.regionsN);
  },
  regionColor(r) {
    const f = G.factions[r.owner];
    const scale = (v, a, b) => mix(a, b, clamp(v, 0, 1));
    switch (this.mapMode) {
      case 'pop': return scale(r.pop / 9000, '#2f3a2e', '#e8d36a');
      case 'agri': return scale((regionAgri(r, f) * TERRAIN[r.terrain].food - 0.7) / 1.6, '#3a3222', '#8fd16a');
      case 'culture': return scale((r.culture - 1) / 4, '#2c2f3e', '#c59bff');
      case 'stability': return scale(r.stability / 100, '#7a2a20', '#59b36a');
      case 'terrain': return { plain: '#b9c27a', river: '#7fb3a0', mountain: '#8a7a5e', coast: '#9fb8c8' }[r.terrain];
      case 'relation': {
        if (this.mode !== 'play') return f.color;
        if (r.owner === G.player) return '#d9a531';
        const rr = rel(G.player, r.owner);
        if (rr.war) return '#b8322a';
        if (rr.vassal === r.owner || rr.tribute === r.owner) return '#c9b06a';
        return scale((rr.op + 100) / 200, '#7a3a30', '#4f9a6a');
      }
      default: return f.color;
    }
  },
  renderMap() {
    const targets = new Set(this.moveMode && this.sel ? GEO.adj[this.sel] : []);
    for (const id in G.regions) {
      const r = G.regions[id], e = MapView.els[id], f = G.factions[r.owner];
      e.path.setAttribute('fill', this.regionColor(r));
      e.path.classList.toggle('sel', id === this.sel);
      e.path.classList.toggle('mine', this.mode === 'play' && r.owner === G.player);
      e.path.classList.toggle('tgt', targets.has(id));
      e.path.classList.toggle('tgt-enemy', targets.has(id) && r.owner !== G.player);
      e.hatch.style.display = r.occupied > 0 ? '' : 'none';
      const cap = f.capital === id && (f.regionsN > 1 || f.isState || r.owner === G.player);
      e.star.style.display = cap ? '' : 'none'; e.dot.style.display = cap ? 'none' : '';
      e.pol.textContent = f.name;
      const tc = troopCount(r);
      e.troop.textContent = tc > 0 ? '⚔' + (tc >= 1000 ? (tc / 1000).toFixed(1) + 'k' : tc) : '';
    }
    for (const b of MapView.borderEls) b.el.setAttribute('class', G.regions[b.a].owner !== G.regions[b.b].owner ? 'bd-faction' : 'bd-in');
    const L = MapView.orderLayer; L.innerHTML = '';
    if (this.mode === 'play') G.orders.filter(o => o.fid === G.player).forEach(o => {
      const a = GEO.center[o.from], b = GEO.center[o.to];
      svgEl('line', { x1: a[0], y1: a[1], x2: a[0] + (b[0] - a[0]) * 0.8, y2: a[1] + (b[1] - a[1]) * 0.8, class: 'ord ' + o.type, 'marker-end': `url(#arr-${o.type})` }, L);
    });
    $('#hint').textContent = this.moveMode ? `${G.regions[this.sel].name}에서 이동/공격할 인접 지역을 클릭하세요 (병력 ${this.frac * 100}%) · ESC 취소` : '클릭: 지역 선택 · 휠: 확대/축소 · 드래그: 이동';
    $('#hint').classList.toggle('on', this.moveMode);
  },
  renderLeft() {
    if (this.mode === 'setup') {
      $('#tabs').style.display = 'none';
      $('#left-body').innerHTML = `<h1 class="logo">HAN</h1><p class="lead">삼국이 서기 전, 한반도에는 수십 개의 작은 나라들이 있었다. 작은 공동체 하나에서 시작해 농사를 짓고, 마을을 키우고, 이웃을 통합하여 나라를 세워라.</p>
        <h4>추천 시작 지역</h4>
        ${RECOMMENDED.map(x => `<button class="rec ${this.sel === x.id ? 'on' : ''}" onclick="UI.click('${x.id}')"><b>${G.regions[x.id].name} · ${G.regions[x.id].polity}</b><small>${x.note}</small></button>`).join('')}
        ${hasSave() ? '<button class="btn full" onclick="UI.cont()">저장된 게임 이어하기</button>' : ''}
        <p class="muted small">지도의 어느 지역이든 클릭해 시작할 수 있습니다. 낙랑군(평양 일대)은 처음부터 강대한 세력이다.</p>`;
      return;
    }
    $('#tabs').style.display = '';
    $('#tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === this.tab));
    const f = G.factions[G.player];
    $('#left-body').innerHTML = this['tab_' + this.tab](f);
  },
  checklist(list) { return `<ul class="check">${list.map(c => `<li class="${c.ok ? 'ok' : ''}">${c.ok ? '✔' : '○'} ${c.t} <span>${c.v}</span></li>`).join('')}</ul>`; },
  tab_domestic(f) {
    const ec = eraChecks(f), next = ERAS[f.era + 1];
    const goals = HISTORIC_STATES.map(H => { const s = historicStatus(f, H); return `<div class="goal"><b>${H.name}</b> <span>${s.coreOk ? '중심지 ✔' : '중심지 ✘'} · 지역 ${s.n}/${H.need}</span><div class="bar"><i style="width:${Math.min(100, (s.n / H.need) * 100 * (s.coreOk ? 1 : 0.6))}%"></i></div></div>`; }).join('');
    return `<h3>내정</h3>
      <div class="kv"><span>세력</span><b>${esc(f.name)}</b></div>
      <div class="kv"><span>시대</span><b>${ERAS[f.era].name}</b></div>
      <div class="kv"><span>도읍</span><b>${G.regions[f.capital].name}</b></div>
      <div class="kv"><span>영토 / 수용 한도</span><b class="${f.regionsN > capacity(f) ? 'neg' : ''}">${f.regionsN} / ${capacity(f)}</b></div>
      <div class="kv"><span>속국 · 조공국</span><b>${vassalsOf(f.id).length} · ${tributariesOf(f.id).length}</b></div>
      <h4>시대 발전</h4>
      ${f.isState ? `<p class="muted small">국가를 선포했습니다. 다음 시대(고대 왕국)는 향후 확장 예정입니다.</p>` :
        ec ? `<p class="small">다음 단계: <b>${next.name}</b></p>${this.checklist(ec)}<button class="btn full" ${ec.every(c => c.ok) ? '' : 'disabled'} onclick="UI.era()">${next.name}(으)로 발전 (영향력 ${next.cost})</button>` : ''}
      ${!f.isState ? `<h4>국가 선포</h4>${this.checklist(stateChecks(f))}<button class="btn full gold" ${stateChecks(f).every(c => c.ok) ? '' : 'disabled'} onclick="UI.stateDialog()">👑 국가 선포</button>` : ''}
      <h4>역사적 국가 형성 목표</h4>${goals}
      <h4>통치 행동</h4>
      <div class="grid2b">
        <button class="btn sm" onclick="UI.internal('corvee')">부역 동원<small>노동력↑ 안정도-6</small></button>
        <button class="btn sm" onclick="UI.internal('levy')">특별 공납<small>재화↑ 안정도-5</small></button>
        <button class="btn sm" onclick="UI.internal('relief')">구휼<small>식량-20 안정도+5</small></button>
        <button class="btn sm" onclick="UI.internal('rite')">제천 의례<small>재화-12 문화·영향력↑</small></button>
      </div>`;
  },
  tab_build(f) {
    const r = G.regions[this.sel];
    if (!r || r.owner !== f.id) return `<h3>건설</h3><p class="muted">지도에서 자기 영토를 선택하세요.</p>${owned(f.id).map(x => `<button class="chip-btn" onclick="UI.click('${x.id}')">${x.name}</button>`).join('')}`;
    const rows = Object.entries(BUILDINGS).map(([k, B]) => {
      const lv = bl(r, k), q = r.queue.filter(x => x.k === k).length, m = buildCostMult(r, k);
      let why = '';
      if (B.future) why = `향후 시대 (${ERAS[B.era].name})`;
      else if (B.era > f.era) why = `${ERAS[B.era].name} 필요`;
      else if (B.tech && !hasTech(f, B.tech)) why = `기술: ${TECHS.find(t => t.id === B.tech).name}`;
      else if (lv + q >= B.max) why = '최대 단계';
      else if (r.queue.length >= 2) why = '공사 슬롯 부족';
      else if (!canAfford(f, B.cost, m)) why = '자원 부족';
      const eff = B.eff[r.terrain];
      const effTag = eff && eff !== 1 ? `<em class="${eff > 1 ? 'pos' : 'neg'}">${TERRAIN[r.terrain].name} 효율 ×${eff}</em>` : '';
      return `<button class="bld ${why ? 'off' : ''} ${B.future ? 'future' : ''}" ${why ? 'disabled' : ''} onclick="UI.build('${k}')">
        <span class="bi">${B.icon}</span><span class="bt"><b>${B.name} <span class="lv">${lv}/${B.max}${q ? ` (+${q} 공사중)` : ''}</span></b><small>${B.desc} ${effTag}</small>
        <small class="cost">${costText(B.cost, m)} · ${B.time}년 · 유지 ${B.upkeep}</small>${why ? `<small class="why">${why}</small>` : ''}</span></button>`;
    }).join('');
    return `<h3>건설 · ${r.name}</h3><div class="kv"><span>지형</span><b>${TERRAIN[r.terrain].name}</b></div>
      <div class="kv"><span>공사 중</span><b>${r.queue.map(q => `${BUILDINGS[q.k].name}(${q.left}년)`).join(', ') || '없음'}</b></div>
      <div class="kv"><span>올해 남은 노동력</span><b>${fmt(f.labor)}</b></div>${rows}`;
  },
  tab_economy(f) {
    const t = f.last;
    const row = (n, p, c, s) => `<tr><td>${n}</td><td class="pos">+${fmt(p, 1)}</td><td class="neg">${c ? '-' + fmt(c, 1) : ''}</td><td><b>${fmt(p - c, 1)}</b></td><td>${s}</td></tr>`;
    const tradeList = Object.keys(G.rel).filter(k => G.rel[k].trade && k.split('|').includes(f.id)).map(k => G.factions[k.split('|').find(x => x !== f.id)].name);
    return `<h3>경제</h3><table class="eco"><tr><th>자원</th><th>생산</th><th>소비</th><th>순</th><th>보유</th></tr>
      ${row('식량', t.food, t.cons, fmt(f.stock.food) + '/' + fmt(t.storage))}
      ${row('재화', t.wealth + t.trade, t.upkeep, fmt(f.stock.wealth))}
      ${row('목재', t.wood, 0, fmt(f.stock.wood))}${row('석재', t.stone, 0, fmt(f.stock.stone))}${row('철', t.iron, 0, fmt(f.stock.iron))}
      ${row('노동력', t.labor, 0, fmt(f.labor))}</table>
      <div class="kv"><span>교역 수입</span><b>${fmt(t.trade, 1)}</b></div>
      <div class="kv"><span>시설·군대 유지비</span><b>${fmt(t.upkeep, 1)}</b></div>
      <div class="kv"><span>연구 / 영향력 (연)</span><b>${fmt(t.rp, 1)} / ${fmt(t.inf, 1)}</b></div>
      <h4>교역 상대</h4><p class="small">${tradeList.map(esc).join(', ') || '없음'}</p>
      <h4>조공을 받는 곳</h4><p class="small">${tributariesOf(f.id).map(x => esc(G.factions[x].name)).join(', ') || '없음'}</p>
      <p class="muted small">인구가 늘면 식량 소비가 늘어납니다. 식량이 바닥나면 인구가 줄고 안정도가 떨어집니다. 저장 한도를 넘는 식량은 썩어 버립니다.</p>
      <h4>지역별 현황</h4><table class="eco small">${owned(f.id).map(r => { const p = regionProd(r, f); return `<tr onclick="UI.click('${r.id}')"><td>${r.name}</td><td>${fmt(r.pop)}</td><td>식 ${fmt(p.food - p.cons, 1)}</td><td>재 ${fmt(p.wealth, 1)}</td><td>안 ${fmt(r.stability)}</td></tr>`; }).join('')}</table>`;
  },
  tab_military(f) {
    const r = G.regions[this.sel], own = r && r.owner === f.id;
    const wars = Object.keys(G.rel).filter(k => G.rel[k].war && k.split('|').includes(f.id)).map(k => k.split('|').find(x => x !== f.id));
    const myOrders = G.orders.map((o, i) => [o, i]).filter(([o]) => o.fid === f.id);
    const unitRow = u => { const U = UNITS[u], lock = U.tech && !hasTech(f, U.tech); return `<div class="unit ${lock ? 'off' : ''}"><b>${U.name}</b><small>공${U.atk} 방${U.def} · 100명당 ${costText(U.cost)}</small>${lock ? `<small class="why">기술: ${TECHS.find(t => t.id === U.tech).name}</small>` : `<span><button class="btn xs" onclick="UI.recruit('${u}',100)">+100</button><button class="btn xs" onclick="UI.recruit('${u}',300)">+300</button></span>`}</div>`; };
    return `<h3>군사</h3>
      <div class="kv"><span>총 병력</span><b>${fmt(f.troops)}명</b></div>
      <div class="kv"><span>군사력</span><b>${fmt(f.power)}</b></div>
      <div class="kv"><span>전투 보정 (기술·철기·사기)</span><b>×${unitMult(f).toFixed(2)}</b></div>
      <h4>전쟁</h4>${wars.length ? wars.map(w => `<div class="war-row">${flagHTML(G.factions[w], 18)} ${esc(G.factions[w].name)} <button class="btn xs" onclick="UI.setDip('${w}')">외교</button></div>`).join('') : '<p class="muted small">전쟁 중인 세력 없음</p>'}
      <h4>선택 지역: ${r ? r.name : '-'}</h4>
      ${own ? `<div class="kv"><span>주둔</span><b>보병 ${fmt(r.troops.inf)} · 궁병 ${fmt(r.troops.arc)} · 기병 ${fmt(r.troops.cav)}</b></div>
        <div class="kv"><span>모집 한도</span><b>${fmt(Math.max(0, r.pop * 0.15 - troopCount(r)))}명</b></div>
        ${['inf', 'arc', 'cav'].map(unitRow).join('')}
        <h4>군대 이동 · 공격</h4>
        <div class="seg">${[0.25, 0.5, 0.75, 1].map(v => `<button class="${this.frac === v ? 'on' : ''}" onclick="UI.setFrac(${v})">${v * 100}%</button>`).join('')}</div>
        <button class="btn full ${this.moveMode ? 'gold' : ''}" onclick="UI.startMove()">${this.moveMode ? '대상 지역을 클릭…' : '이동 / 공격 명령'}</button>
        <p class="muted small">인접 지역으로만 이동합니다. 공격은 전쟁 중인 세력에게만 가능하며 턴 종료 시 처리됩니다.</p>`
        : '<p class="muted small">자기 영토를 선택하면 병력을 모집하고 움직일 수 있습니다.</p>'}
      <h4>이번 해 명령</h4>${myOrders.length ? myOrders.map(([o, i]) => `<div class="order ${o.type}">${o.type === 'move' ? '➜' : '⚔'} ${G.regions[o.from].name} → ${G.regions[o.to].name} (${fmt(o.force.inf + o.force.arc + o.force.cav)}명) <button class="btn xs" onclick="UI.cancelOrder(${i})">취소</button></div>`).join('') : '<p class="muted small">없음</p>'}`;
  },
  tab_diplomacy(f) {
    const ns = neighborsOf(f.id);
    const known = Object.values(G.factions).filter(x => x.alive && x.id !== f.id).sort((a, b) => (ns.includes(b.id) - ns.includes(a.id)) || b.power - a.power);
    if (!this.dipTarget || !G.factions[this.dipTarget] || !G.factions[this.dipTarget].alive || this.dipTarget === f.id) this.dipTarget = ns[0] || null;
    const t = this.dipTarget ? G.factions[this.dipTarget] : null;
    let card = '<p class="muted">대상 세력을 선택하세요.</p>';
    if (t) {
      const r = rel(f.id, t.id), ratio = powerRatio(f.id, t.id);
      const status = [r.war ? '<span class="tag war">전쟁</span>' : '', r.trade ? '<span class="tag">교역</span>' : '', r.alliance ? '<span class="tag">동맹</span>' : '', r.marriage ? '<span class="tag">혼인</span>' : '',
        r.tribute === t.id ? '<span class="tag gold">조공국</span>' : '', r.tribute === f.id ? '<span class="tag">우리가 조공</span>' : '', r.vassal === t.id ? '<span class="tag gold">속국</span>' : '', r.vassal === f.id ? '<span class="tag war">우리가 속국</span>' : '', r.truce > G.year ? `<span class="tag">휴전~${yearStr(r.truce)}</span>` : ''].join('');
      const acts = ['envoy', 'trade', 'alliance', 'marriage', 'demandTribute', 'offerTribute', 'vassalize', 'annex', 'war', 'peace', 'surrender'];
      card = `<div class="dcard"><div class="dhead">${flagHTML(t, 30)}<div><b>${esc(t.name)}</b><small>${PERS[t.personality]} · ${ERAS[t.era].name}</small></div></div>
        <div class="kv"><span>호감도</span><b class="${r.op < 0 ? 'neg' : 'pos'}">${fmt(r.op)}</b></div>
        <div class="kv"><span>영토 · 인구</span><b>${t.regionsN}곳 · ${fmt(t.pop)}</b></div>
        <div class="kv"><span>군사력 (우리 대비)</span><b>${fmt(t.power)} (×${(1 / ratio).toFixed(2)})</b></div>
        <div class="tags">${status || '<span class="muted small">관계 없음</span>'}</div>
        <div class="dacts">${acts.map(a => { const b = diploBlock(f.id, t.id, a); const inf = a === 'annex' ? annexCost(t.id) : DIPLO[a].inf; if (['peace', 'surrender'].includes(a) && !r.war) return ''; if (a === 'war' && r.war) return '';
          return `<button class="btn sm ${a === 'war' ? 'danger' : ''}" ${b ? 'disabled' : ''} title="${b || ''}" onclick="UI.diplo('${a}')">${DIPLO[a].name}<small>${b ? b : `영향력 ${inf}${DIPLO[a].cost ? ' · 재화 ' + DIPLO[a].cost.wealth : ''}`}</small></button>`; }).join('')}</div></div>`;
    }
    return `<h3>외교</h3>${card}<h4>세력 목록</h4><div class="flist">${known.slice(0, 40).map(x => { const r = rel(f.id, x.id); return `<button class="frow ${x.id === this.dipTarget ? 'on' : ''}" onclick="UI.setDip('${x.id}')">${flagHTML(x, 16)}<span>${esc(x.name)}</span><small>${ns.includes(x.id) ? '인접 · ' : ''}${x.regionsN}곳</small><em class="${r.war ? 'neg' : r.op < 0 ? 'neg' : 'pos'}">${r.war ? '전쟁' : fmt(r.op)}</em></button>`; }).join('')}</div>`;
  },
  tab_tech(f) {
    const cur = f.research.cur && TECHS.find(t => t.id === f.research.cur);
    return `<h3>기술</h3><div class="kv"><span>보유 기술</span><b>${f.techs.length}개</b></div><div class="kv"><span>연구 속도</span><b>${fmt(f.last.rp, 1)}/년</b></div>
      ${cur ? `<div class="prog"><span>연구 중: ${cur.name} (${fmt(f.research.prog)}/${cur.cost})</span><div class="bar"><i style="width:${Math.min(100, f.research.prog / cur.cost * 100)}%"></i></div></div>` : '<p class="warn-text small">연구 중인 기술이 없습니다. 연구 포인트가 낭비됩니다!</p>'}
      ${ERAS.slice(0, 5).map(E => { const ts = TECHS.filter(t => t.era === E.id); if (!ts.length) return ''; return `<h4>${E.name}</h4>` + ts.map(t => { const has = hasTech(f, t.id), lock = t.future || t.era > f.era; return `<button class="tech ${has ? 'done' : ''} ${f.research.cur === t.id ? 'on' : ''}" ${has || lock ? 'disabled' : ''} onclick="UI.research('${t.id}')"><b>${t.name}</b><small>${t.desc}</small><span>${has ? '습득' : lock ? (t.future ? '향후' : '시대 필요') : t.cost}</span></button>`; }).join(''); }).join('')}`;
  },
  renderRight() {
    const r = G.regions[this.sel];
    if (!r) { $('#right').innerHTML = ''; return; }
    const f = G.factions[r.owner], p = regionProd(r, f), T = TERRAIN[r.terrain];
    const devel = Object.values(r.b).reduce((a, b) => a + b, 0);
    const stat = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    const relInfo = this.mode === 'play' && r.owner !== G.player ? (() => { const rr = rel(G.player, r.owner); return `<div class="kv"><span>우리와의 관계</span><b class="${rr.war || rr.op < 0 ? 'neg' : 'pos'}">${rr.war ? '전쟁 중' : '호감 ' + fmt(rr.op)}</b></div>`; })() : '';
    $('#right').innerHTML = `<div class="rhead"><h2>${r.name}</h2><span class="pol">${r.polity}</span></div>
      <div class="owner">${flagHTML(f, 22)} <b>${esc(f.name)}</b> <small>${PERS[f.personality]}${f.capital === r.id ? ' · 도읍' : ''}</small></div>
      ${relInfo}
      <div class="terrain"><b>${T.name}</b>${r.iron ? ' · <b class="iron">철산지</b>' : ''} — ${T.desc}</div>
      ${r.occupied > 0 ? `<div class="warn-text small">점령지: 생산 50% (${r.occupied}년 남음)</div>` : ''}
      <div class="stats">
        ${stat('인구', `${fmt(r.pop)} / ${fmt(popCap(r))}`)}
        ${stat('식량 생산', `${fmt(p.food, 1)} (소비 ${fmt(p.cons, 1)})`)}
        ${stat('농업 생산력', regionAgri(r, f).toFixed(2))}
        ${stat('상업력', p.comm.toFixed(2))}
        ${stat('재화', fmt(p.wealth, 1) + '/년')}
        ${stat('목재·석재·철', `${fmt(p.wood, 1)} · ${fmt(p.stone, 1)} · ${fmt(p.iron, 1)}`)}
        ${stat('기술 수준', f.techs.length)}
        ${stat('문화 수준', r.culture.toFixed(1))}
        ${stat('정치적 영향력', fmt(f.influence))}
        ${stat('군사력', `${fmt(troopCount(r))}명`)}
        ${stat('안정도', `<span class="${r.stability < 30 ? 'neg' : ''}">${fmt(r.stability)}</span>`)}
        ${stat('발전 수준', `${devel} · ${ERAS[f.era].name}`)}
      </div>
      <h4>시설</h4><div class="blist">${Object.entries(r.b).filter(([, v]) => v > 0).map(([k, v]) => `<span title="${BUILDINGS[k].desc}">${BUILDINGS[k].icon} ${BUILDINGS[k].name} ${v}</span>`).join('') || '<span class="muted">없음</span>'}
        ${r.queue.map(q => `<span class="q">🔨 ${BUILDINGS[q.k].name} (${q.left}년)</span>`).join('')}</div>
      <h4>주변 지역</h4><div class="neigh">${GEO.adj[r.id].map(a => { const x = G.regions[a], o = G.factions[x.owner]; return `<button onclick="UI.click('${a}')"><i style="background:${o.color}"></i>${x.name}<small>${esc(o.name)}</small></button>`; }).join('')}</div>
      ${this.mode === 'setup' ? `<button class="btn full big gold" onclick="UI.start()">${r.name}의 ${r.polity}(으)로 시작</button>${G.factions[r.owner].regionsN > 1 ? '<p class="muted small">여러 지역을 가진 세력으로 시작합니다.</p>' : ''}` : ''}
      ${this.mode === 'play' && r.owner === G.player ? `<div class="row"><button class="btn sm" onclick="UI.tab='build';UI.render()">건설</button><button class="btn sm" onclick="UI.tab='military';UI.render()">군사</button></div>` : ''}
      ${this.mode === 'play' && r.owner !== G.player ? `<button class="btn full sm" onclick="UI.setDip('${r.owner}')">${esc(f.name)}과(와) 외교</button>` : ''}`;
  },
  renderBottom() {
    if (this.mode === 'setup') { $('#log').innerHTML = '<div class="muted">지역을 선택하고 오른쪽의 시작 버튼을 누르세요.</div>'; $('#btnEnd').disabled = true; return; }
    $('#btnEnd').disabled = false;
    $('#log').innerHTML = G.log.slice(0, 40).map(l => `<div class="lg ${l.type}"><span>${yearStr(l.y)}</span>${esc(l.text)}</div>`).join('');
    const f = G.factions[G.player];
    const wars = Object.keys(G.rel).filter(k => G.rel[k].war && k.split('|').includes(f.id)).length;
    $('#status').innerHTML = `<div>${wars ? `<b class="neg">전쟁 ${wars}건</b>` : '평화'}</div><div>${f.research.cur ? '연구: ' + TECHS.find(t => t.id === f.research.cur).name : '<span class="warn-text">연구 없음</span>'}</div><div>${f.famine ? '<span class="neg">기근!</span>' : ''}</div>`;
  },

  // ---------- 모달 ----------
  modal(html) { $('#modal').innerHTML = `<div class="mbox">${html}</div>`; $('#modal').classList.remove('hidden'); },
  close() { $('#modal').classList.add('hidden'); },
  confirm(text, yes) {
    this.modal(`<p>${text}</p><div class="row"><button class="btn danger" id="cY">확인</button><button class="btn ghost" id="cN">취소</button></div>`);
    $('#cY').onclick = () => { this.close(); yes(); }; $('#cN').onclick = () => this.close();
  },
  toast(msg, type = 'info') {
    const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; $('#toasts').appendChild(t);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2800); setTimeout(() => t.remove(), 3300);
  },
};
function mix(c1, c2, t) {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
window.addEventListener('DOMContentLoaded', () => UI.init());
