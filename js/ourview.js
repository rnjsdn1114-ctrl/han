// ===== 우리 나라가 잘 보이게 (화면 전용, 규칙은 바꾸지 않는다) =====
// 1. 지도: 우리 취락에 금빛 고리, '우리 나라' 표(직할·복속 수, 취락 돌아보기), '우리 땅 또렷이'(남의 땅을 어둡게).
// 2. 결속: 위 막대에 결속·나라를 묶는 힘(정치적 결속)을 늘 보이고, 누르면 국가 탭의 해당 칸을 펴서 보여 준다.
// 3. 연대기: 우리 나라 연대기 맨 위에 '사관의 눈'(지금 이어지는 걱정의 실타래, 되풀이되는 일, 할 일 단추),
//    한 해 결산 카드에 '올해의 기록'(누르면 그 기록의 까닭으로).
// ui.js·annalsview.js 의 함수를 감싸기만 한다.
const OUR = {
  focus: false, idx: 0,
  regs() { return G && G.player ? regionList().filter(r => !r.wild && ctlOf(r) === G.player).sort((a, b) => (b.owner === G.player) - (a.owner === G.player) || b.pop - a.pop) : []; },
  // 결속(사람들의 한마음)과 나라를 묶는 힘(정치적 결속, 형성의 길)
  bond(f) {
    const coh = typeof cohOf === 'function' ? Math.round(cohOf(f)) : null;
    let form = null;
    if (typeof bestPath === 'function') { const b = bestPath(f), nx = f.isState ? null : STAGES[f.stage + 1] && STAGES[f.stage + 1].viaState ? FORM_NEED.state : FORM_NEED[f.stage + 1];
      form = { name: FORM_PATHS[b.k].name, v: Math.round(b.s * 100), need: nx ? Math.round(nx * 100) : null }; }
    return { coh, form };
  },
  goBond(which) {
    UI.tab = 'civ'; UI.render();
    const el = document.getElementById(which === 'form' ? 'civForm' : 'civCoh');
    if (el) { el.open = true; el.scrollIntoView({ block: 'start', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); }
  },
  // 지도 표: 우리 나라
  chip() {
    let el = document.getElementById('ourChip');
    if (!el) { el = document.createElement('div'); el.id = 'ourChip'; $('#center').appendChild(el); }
    if (UI.mode !== 'play' || !G.factions[G.player]) { el.innerHTML = ''; el.className = ''; return; }
    const f = G.factions[G.player], d = owned(f.id).filter(r => !r.wild).length, s = subjects(f.id).length;
    el.className = 'on';
    el.innerHTML = `<i class="sw" style="background:${f.color}"></i><b>우리 나라</b> <span>직할 ${d} · 복속 ${s}</span>
      <button class="btn xs" title="우리 취락을 차례로 보기" onclick="OUR.cycle(-1)">◀</button><button class="btn xs" title="우리 취락을 차례로 보기" onclick="OUR.cycle(1)">▶</button>
      <button class="btn xs ${this.focus ? 'on' : ''}" title="남의 땅을 어둡게 해 우리 영역만 또렷이 (단축키 U)" onclick="OUR.toggle()">◎ 우리 땅 또렷이</button>`;
  },
  cycle(dir) { const xs = this.regs(); if (!xs.length) return; this.idx = (this.idx + dir + xs.length) % xs.length; const r = xs[this.idx]; UI.sel = r.id; UI.render(); MapView.focus(r.id); },
  toggle() { this.focus = !this.focus; UI.render(); },
  // 지도 위 표시: renderMap 뒤에 덧그린다
  paint() {
    if (!G || typeof MapView === 'undefined' || !MapView.els) return;
    const play = UI.mode === 'play';
    MapView.svg.classList.toggle('our-focus', play && this.focus);
    for (const id in G.regions) {
      const r = G.regions[id], e = MapView.els[id]; if (!e) continue;
      const c = play ? ctlOf(r) : null, mine = c && c === G.player;
      e.path.classList.toggle('mine-r', !!mine);
      // 우리 땅 또렷이: 남의 땅(미개척지 포함)에 어두운 막
      if (play && this.focus && !mine) { e.ov.setAttribute('fill', '#0c0a07'); e.ov.setAttribute('fill-opacity', 0.55); }
      if (!mine || r.wild || !e.icon) continue;
      // 우리 취락: 금빛 고리 (직할은 실선, 복속은 점선). 아이콘 맨 뒤에 깐다
      const s = 1.3 + Math.sqrt(r.pop / 1000) * 0.8, R = s + 5.2;
      const h = svgEl('circle', { r: R, class: 'our-halo ' + (r.owner === G.player ? 'd' : 's') }, e.icon);
      e.icon.insertBefore(h, e.icon.firstChild);
    }
    this.chip();
  },
  // 연대기 '사관의 눈': 우리 나라 기록에서 지금 쓸모 있는 것만 골라 할 일과 잇는다
  ADVICE: {
    famine: ['굶주림이 다시 올 수 있다 — 창고·관개로 비축을 늘려라', "UI.goTab('domestic')", '내정'],
    water: ['큰물·가뭄이 지나갔다 — 둑·관개와 비축을 살펴라', "UI.goTab('domestic')", '내정'],
    abandon: ['사람이 떠난 곳이 있다 — 인구 압력과 땅을 살펴라', null, null],
    migrate: ['사람들이 옮겨 갔다 — 남은 곳의 인구 압력을 살펴라', null, null],
    secede: ['떨어져 나간 곳이 있다 — 결속과 유력자 충성을 다져라', "OUR.goBond('coh')", '결속'],
    split: ['나라가 갈라졌다 — 결속을 다시 세워라', "OUR.goBond('coh')", '결속'],
    decline: ['기울고 있다 — 무엇이 안정도를 깎는지 보라', 'UI.stabilityDialog()', '안정도'],
    conflict: ['사회 갈등이 터졌다 — 사회의 요구에 답하라', "UI.goTab('civ')", '국가'],
    demand: ['사회가 요구하고 있다 — 받아들일지 정하라', "UI.goTab('civ')", '국가'],
    techloss: ['기술을 잊었다 — 기록·문자로 앎을 지켜라', "UI.goTab('tech')", '기술'],
    war: ['전쟁 중이다 — 군대와 보급을 살펴라', "UI.goTab('military')", '군사'],
    battle: ['싸움이 있었다 — 군대를 추슬러라', "UI.goTab('military')", '군사'],
    conquest: ['땅의 주인이 바뀌었다 — 새 땅의 통합과 수비를 살펴라', "UI.goTab('military')", '군사'],
    aftermath: ['싸움의 뒤끝이 남았다 — 결속과 유력자 충성을 다져라', "OUR.goBond('coh')", '결속'],
    north: ['군현과 중원이 움직인다 — 외교를 살펴라', "UI.goTab('diplomacy')", '외교'],
  },
  advisor(fid) {
    const f = G.factions[fid]; if (!f || fid !== G.player) return '';
    const L = annalsOf().list.filter(e => e.f.includes(fid)), esc = AV.esc;
    const recent = L.filter(e => G.year - e.y <= 12 && this.ADVICE[e.k]).slice(-40);
    // 같은 종류는 가장 최근 것 하나만
    const seen = new Set(), open = []; for (let i = recent.length - 1; i >= 0 && open.length < 5; i--) { const e = recent[i]; if (seen.has(e.k)) continue; seen.add(e.k); open.push(e); }
    // 되풀이: 50년 안에 같은 종류가 3번 이상
    const cnt = {}; L.filter(e => G.year - e.y <= 50).forEach(e => cnt[e.k] = (cnt[e.k] || 0) + 1);
    const rep = Object.entries(cnt).filter(([k, n]) => n >= 3 && this.ADVICE[k]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const B = this.bond(f);
    const row = e => { const A = this.ADVICE[e.k], K = ANNAL_KINDS[e.k] || { icon: '·' };
      return `<div class="our-adv"><span class="av-y">${yearStr(e.y)}</span>${K.icon} <a onclick="AV.pick(${e.id})">${esc(e.t)}</a><div class="small">→ ${A[0]} ${A[1] ? `<button class="btn xs" onclick="VIZ.close();${A[1]}">${A[2]}</button>` : ''}${e.r.length ? `<button class="btn xs" onclick="AV.showMap('${e.r[0]}')">🗺 ${esc(rName(e.r[0]))}</button>` : ''}</div></div>`; };
    return `<div class="our-eye"><h3>🧭 사관의 눈 — 지금 ${esc(f.name)}</h3>
      <p class="small muted">연대기는 지난 일의 기록이자 지금의 경고다. 최근 12년의 기록 가운데 아직 이어지는 걱정과, 되풀이되는 일을 골라 할 일과 잇는다. 기록을 누르면 '왜?'가 오른쪽에 나온다.</p>
      <div class="our-bond"><span>결속 <b>${B.coh}</b></span>${B.form ? `<span>나라를 묶는 힘 <b>${B.form.name} ${B.form.v}</b>${B.form.need ? ` / 다음 단계 ${B.form.need}` : ''}</span>` : ''}<button class="btn xs" onclick="VIZ.close();OUR.goBond('form')">자세히</button></div>
      ${open.length ? open.map(row).join('') : '<p class="small pos">최근 12년, 이어지는 걱정거리가 없다.</p>'}
      ${rep.length ? `<div class="our-rep"><b>되풀이되는 일 (50년)</b> ${rep.map(([k, n]) => `<span>${(ANNAL_KINDS[k] || {}).icon || ''} ${(ANNAL_KINDS[k] || {}).name || k} ${n}번</span>`).join(' ')}<div class="small muted">같은 일이 거듭되면 원인이 남아 있다는 뜻이다 — 위 단추로 원인을 다뤄라.</div></div>` : ''}</div>`;
  },
  // 올해의 기록: 결산 카드에 우리 나라의 올해 가장 무거운 기록 하나
  yearLine() {
    const c = G.yearCard; if (!c) return '';
    const xs = annalsOf().list.filter(e => e.y === c.y && e.f.includes(G.player));
    if (!xs.length) return '';
    const e = xs.slice().sort((a, b) => b.w - a.w || b.c.length - a.c.length || b.id - a.id)[0], K = ANNAL_KINDS[e.k] || { icon: '📜' };
    return `<div class="yc-annal" onclick="AV.open('${G.player}');AV.pick(${e.id})" title="누르면 연대기에서 이 일의 까닭(왜?)과 이어진 일을 본다">📜 <b>올해의 기록</b> ${K.icon} ${AV.esc(e.t)}${e.c.length ? ` <span class="av-why">왜 ${e.c.length}</span>` : ''}${xs.length > 1 ? ` <small>외 ${xs.length - 1}건</small>` : ''}</div>`;
  },
};

(() => {
  if (typeof UI === 'undefined') return;
  const rm = UI.renderMap; UI.renderMap = function () { const r = rm.apply(this, arguments); try { OUR.paint(); } catch (e) { console.error(e); } return r; };
  // 위 막대: 결속 칸
  const rt = UI.renderTop; UI.renderTop = function () {
    const r = rt.apply(this, arguments);
    if (this.mode === 'play' && G.factions[G.player]) {
      const f = G.factions[G.player], B = OUR.bond(f), cls = B.coh < 35 ? 'warn' : '';
      const lack = B.form && B.form.need && B.form.v < B.form.need;
      const t = `결속 = 사람들의 한마음(안정도·사기·분열에 영향). 나라를 묶는 힘 = 정치적 결속(형성의 길, 다음 단계에 오르는 조건). 클릭: 국가 탭에서 자세히`;
      $('#top-stats').insertAdjacentHTML('beforeend', `<div class="st bondst ${cls}" onclick="OUR.goBond(${lack ? "'form'" : "'coh'"})" title="${t}"><span>결속 · 묶는 힘</span><b>${B.coh ?? '–'}${B.form ? ` <small class="${lack ? 'neg' : 'pos'}">${B.form.name} ${B.form.v}${B.form.need ? '/' + B.form.need : ''}</small>` : ''}</b></div>`);
    }
    return r;
  };
  // 국가 탭: 두 결속을 한눈에 + 칸에 이름표(id)
  const tc = UI.tab_civ; UI.tab_civ = function (f) {
    let h = tc.apply(this, arguments);
    h = h.replace('<details class="civ"><summary>나라를 묶는 힘', '<details class="civ" id="civForm"><summary>나라를 묶는 힘 (정치적 결속)')
      .replace('<details class="civ" open><summary>결속과 우두머리', '<details class="civ" id="civCoh" open><summary>결속과 우두머리');
    const B = OUR.bond(f);
    const box = `<div class="bond-box"><div onclick="OUR.goBond('coh')"><span>결속</span><b>${B.coh}</b><small>사람들의 한마음 → 안정도·사기, 낮으면 이탈·분열</small></div>${B.form ? `<div onclick="OUR.goBond('form')"><span>정치적 결속</span><b>${B.form.name} ${B.form.v}${B.form.need ? `<em class="${B.form.v < B.form.need ? 'neg' : 'pos'}"> / ${B.form.need}</em>` : ''}</b><small>나라를 묶는 힘 → 다음 단계에 오르는 조건</small></div>` : ''}</div>`;
    return h.replace('</h3>', '</h3>' + box);
  };
  // 결산 카드: 올해의 기록
  const yc = UI.renderYearCard; UI.renderYearCard = function () {
    const r = yc.apply(this, arguments), el = document.getElementById('yearCard');
    if (el && el.classList.contains('open')) { const s = OUR.yearLine(); if (s) { const head = el.querySelector('.yc-nums'); if (head) head.insertAdjacentHTML('beforebegin', s); } }
    return r;
  };
  document.addEventListener('keydown', e => { if ((e.key === 'u' || e.key === 'U') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName) && UI.mode === 'play') OUR.toggle(); });
})();
if (typeof AV !== 'undefined') { const m = AV.main; AV.main = function () { m.apply(this, arguments); if (!this.world && this.fid === G.player) { const el = document.querySelector('#avMain .av-story .av-sub') || $('#avMain'); if (el) el.insertAdjacentHTML(el.id ? 'afterbegin' : 'afterend', OUR.advisor(this.fid)); } }; }
