// ===== 연대기 보기 (화면 전용, annals.js 를 읽기만 한다) =====
// 왼쪽: 나라 목록(살아 있는 나라·사라진 나라·온 세상). 가운데: 나라의 역사(여섯 물음에 답) + 연표.
// 오른쪽: 고른 기록의 '왜?'(까닭의 사슬)와 '그래서'(이어진 일), 지도에서 보기.
// 모든 문장은 기록과 지금 상태에서 나온다. 계통도(viz.js)의 판과 미감을 함께 쓴다.
const AV = {
  fid: null, sel: null, cat: 'all', order: 'new', world: false,
  open(fid) {
    if (!G) return;
    this.fid = fid || this.fid || G.player; this.world = fid === 'world' ? true : this.world && !fid;
    if (fid === 'world') this.fid = null;
    this.render();
  },
  esc: s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  dot(f) { return `<i class="av-dot" style="background:${f && f.color || '#777'}"></i>`; },
  entryHTML(e, sel) {
    const K = ANNAL_KINDS[e.k] || { icon: '·', name: e.k }, n = e.c.length, m = effectsOf(e.id).length;
    return `<div class="av-e w${e.w} ${sel ? 'on' : ''}" onclick="AV.pick(${e.id})"><span class="av-y">${yearStr(e.y)}</span><span class="av-i" title="${K.name}">${K.icon}</span><span class="av-t">${this.esc(e.t)}</span>${n ? `<span class="av-why" title="까닭 ${n}">왜 ${n}</span>` : ''}${m ? `<span class="av-so" title="이어진 일 ${m}">→${m}</span>` : ''}</div>`;
  },
  list() {
    const L = annalsOf().list;
    let xs = this.world ? L.filter(e => e.w >= 2) : L.filter(e => e.f.includes(this.fid));
    if (this.cat !== 'all') xs = xs.filter(e => (ANNAL_KINDS[e.k] || {}).cat === this.cat);
    return this.order === 'new' ? xs.slice().reverse() : xs;
  },
  render() {
    const el = VIZ.shell('annals', '연대기', `${yearStr(G.year)} · 기록 ${annalsOf().list.length}건 (모든 기록은 실제로 일어난 일과 그 까닭)`,
      `<div class="av-body"><nav class="av-nav" id="avNav"></nav><main class="av-main" id="avMain"></main><aside class="av-side" id="avSide"></aside></div>`);
    el.classList.add('vz-annals');
    $('#vzTools').innerHTML = `<span class="vz-leg small">'왜'를 누르면 까닭의 사슬, '→'는 그 뒤에 이어진 일</span>`;
    this.nav(); this.main(); this.side();
  },
  nav() {
    const fs = Object.values(G.factions), alive = fs.filter(f => f.alive && owned(f.id).length + subjects(f.id).length > 0).sort((a, b) => totalPop(b) - totalPop(a));
    const dead = fs.filter(f => !f.alive && annalsOf().list.some(e => e.f.includes(f.id))).slice(-20).reverse();
    const row = f => `<button class="${!this.world && this.fid === f.id ? 'on' : ''}" onclick="AV.world=false;AV.fid='${f.id}';AV.sel=null;AV.render()">${this.dot(f)}${this.esc(f.name)}${f.isPlayer ? ' ★' : ''}<small>${f.alive ? `${STAGES[f.stage].name} · ${fmt(totalPop(f))}명` : '사라짐'}</small></button>`;
    $('#avNav').innerHTML = `<button class="${this.world ? 'on' : ''}" onclick="AV.open('world')">🌏 온 세상의 큰일</button><h4>지금의 나라</h4>${alive.map(row).join('')}${dead.length ? `<h4>사라진 나라</h4>${dead.map(row).join('')}` : ''}`;
  },
  main() {
    let h = '';
    if (!this.world) {
      const S = nationStory(this.fid);
      if (S) {
        const f = S.f;
        h += `<div class="av-story"><h2>${this.dot(f)}${this.esc(f.name)}의 역사</h2><p class="av-sub">${f.alive ? `${STAGES[f.stage].name}${f.isState ? ' · 국가' : ''} · 백성 ${fmt(totalPop(f))} · 다스리는 곳 ${controlled(f.id).length}` : '이미 사라진 나라'} · 기록 ${S.count}건</p>`;
        for (const s of S.sections) h += `<section><h3>${s.q}?</h3>${s.a.length ? s.a.map(x => `<p${x.ref ? ` class="ref" onclick="AV.pick(${x.ref})"` : ''}>${this.esc(x.t)}${x.ref ? ' <span class="av-why">기록</span>' : ''}</p>`).join('') : '<p class="muted">아직 기록이 없다.</p>'}</section>`;
        if (S.people.length) h += `<section><h3>우두머리들</h3><p>${S.people.map(this.esc).join(' → ')}</p></section>`;
        h += `</div>`;
      }
    }
    const xs = this.list();
    h += `<div class="av-tl"><div class="av-filter">${Object.entries(ANNAL_CATS).map(([k, n]) => `<button class="${this.cat === k ? 'on' : ''}" onclick="AV.cat='${k}';AV.main()">${n}</button>`).join('')}<button onclick="AV.order=AV.order==='new'?'old':'new';AV.main()">${this.order === 'new' ? '최근부터 ▾' : '처음부터 ▴'}</button></div>`;
    h += xs.slice(0, 400).map(e => this.entryHTML(e, e.id === this.sel)).join('') || '<p class="muted">기록이 없다.</p>';
    if (xs.length > 400) h += `<p class="muted small">… ${xs.length - 400}건 더 (분류를 골라 좁혀 보라)</p>`;
    $('#avMain').innerHTML = h + '</div>';
  },
  pick(id) { this.sel = id; this.main(); this.side(); },
  side() {
    const e = this.sel && annalById(this.sel);
    if (!e) { $('#avSide').innerHTML = `<h3>기록 읽기</h3><p class="muted">왼쪽 연표에서 기록을 고르면, 그 일이 왜 일어났는지(앞선 기록의 사슬)와 그 뒤에 무엇이 이어졌는지가 여기 나온다.</p><p class="muted small">기록의 까닭은 같은 나라·같은 칸·같은 수계에서 실제로 앞서 일어난 일 가운데 규칙상 이 일을 밀어 준 것만 이어 둔다. 오래된 작은 기록은 흐려져 사라질 수 있다.</p>`; return; }
    const chain = chainOf(e.id).filter(x => x.id !== e.id), eff = effectsOf(e.id), K = ANNAL_KINDS[e.k];
    const fs = e.f.map(x => G.factions[x]).filter(Boolean);
    $('#avSide').innerHTML = `<h3>${K.icon} ${K.name} · ${yearStr(e.y)}</h3><p class="av-big">${this.esc(e.t)}</p>
      <p class="small">${fs.map(f => `<a onclick="AV.world=false;AV.fid='${f.id}';AV.render()">${this.dot(f)}${this.esc(f.name)}</a>`).join(' ')}</p>
      ${e.r.length ? `<button class="btn xs" onclick="AV.showMap('${e.r[0]}')">🗺 지도에서 보기 (${this.esc(e.r.map(rName).slice(0, 3).join('·'))})</button>` : ''}
      <h4>왜? — 까닭의 사슬</h4>${chain.length ? `<div class="av-chain">${chain.map(x => this.entryHTML(x)).join('<div class="av-arrow">↓</div>')}<div class="av-arrow">↓</div>${this.entryHTML(e, true)}</div>` : '<p class="muted small">이 기록에 이어 둔 앞선 일이 없다 (처음 일어난 일이거나, 까닭이 이미 흐려졌다).</p>'}
      <h4>그래서 — 이어진 일</h4>${eff.length ? eff.map(x => this.entryHTML(x)).join('') : '<p class="muted small">아직 이 일에서 이어진 기록이 없다.</p>'}`;
  },
  showMap(rid) { VIZ.close(); if (typeof UI !== 'undefined') { UI.sel = rid; UI.render(); if (MapView.focus) MapView.focus(rid); } },
};
