// ===== HAN 사용자 인터페이스 =====
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PERS = { econ: '경제 발전형', military: '군사 확장형', diplo: '외교형', player: '플레이어' };
const kfmt = n => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));
const unitsText = u => Object.keys(UNITS).filter(k => u[k] > 0).map(k => `${UNITS[k].name} ${fmt(u[k])}`).join(' · ') || '없음';
const pct = v => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;

function flagHTML(f, size = 22) {
  const h = Math.round(size * 2 / 3);
  if (!f) return `<span class="swatch" style="background:#888;width:${size}px;height:${h}px"></span>`;
  if (!f.flag) return `<span class="swatch" style="background:${f.color};width:${size}px;height:${h}px"></span>`;
  return `<svg class="flag" width="${size}" height="${h}" viewBox="0 0 30 20"><rect width="30" height="20" fill="${f.flag.bg}"/><text x="15" y="15" fill="${f.flag.fg}" font-size="13" text-anchor="middle" font-weight="700">${esc(f.flag.sym)}</text></svg>`;
}
function bar(v, max = 100, cls = '') { return `<div class="bar ${cls}"><i style="width:${clamp(v / max * 100, 0, 100)}%"></i></div>`; }
function stabClass(v) { return v >= 60 ? 'good' : v >= 40 ? 'mid' : 'low'; }

const UI = {
  mode: 'setup', sel: null, selArmy: null, tab: 'domestic', mapMode: 'political', dipTarget: null, logFilter: 'all',

  init() {
    MapView.init($('#map'), id => this.click(id));
    MapView.onZoom = () => this.renderArmies();
    $('#map').addEventListener('click', () => { if (!MapView.dragged && this.selArmy) { this.selArmy = null; this.render(); } });
    $('#map').addEventListener('contextmenu', e => { e.preventDefault(); if (this.pendingOrder) { this.pendingOrder = null; this.render(); return; } if (this.selArmy) { this.selArmy = null; this.render(); } });
    $('#btnEnd').onclick = () => this.endTurn();
    $('#btnSave').onclick = () => this.toast(this.mode === 'play' && saveGame() ? '저장했습니다.' : '저장할 게임이 없습니다.', 'good');
    $('#btnLoad').onclick = () => { if (loadGame()) this.enterPlay('불러왔습니다.'); else this.toast(hasOldSave() ? '칸 경계가 바뀌어(자연경계) 이전 버전 저장은 불러올 수 없습니다. 새 게임을 시작하세요.' : '저장된 게임이 없습니다.', 'bad'); };
    $('#btnNew').onclick = () => this.setup();
    $('#mapMode').onchange = e => this.setMapMode(e.target.value);
    document.querySelectorAll('.map-tools .mt-mode').forEach(b => b.onclick = () => this.setMapMode(b.dataset.mode));
    $('#zoomIn').onclick = () => { const [x, y, w, h] = MapView.vb; MapView.vb = [x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.7]; MapView.apply(); };
    $('#zoomOut').onclick = () => { const [x, y, w, h] = MapView.vb; MapView.vb = [x - w * 0.2, y - h * 0.2, w * 1.4, h * 1.4]; MapView.apply(); };
    $('#zoomAll').onclick = () => MapView.reset();
    $('#motion').onclick = () => this.setMotion(!this.motion());
    if (typeof PIX !== 'undefined') PIX.attach($('#center'));
    $('#pixel').onclick = () => this.setPixel(!this.pixOn());
    { const b = $('#pixHelp'); if (b) b.onclick = () => this.pixGuide(); }
    $('#pixSeason').onchange = e => { this.pixSea = e.target.value === 'auto' ? null : +e.target.value; this.renderMap(); };
    $('#zoomHome').onclick = () => { const f = G && G.factions[G.player]; if (f && f.capital) MapView.focus(f.capital, 300); };
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') { if (!$('#modal').classList.contains('hidden')) return; if (this.pendingOrder) { this.pendingOrder = null; this.render(); return; } this.selArmy = null; this.render(); }
      if (e.key === 'Enter' && this.mode === 'play' && $('#modal').classList.contains('hidden') && !(e.target && e.target.tagName === 'BUTTON')) this.endTurn(); // 버튼에 초점이 있으면 버튼 클릭이 처리한다 (두 번 진행 방지)
    });
    const tabs = [['domestic', '내정', '세금·정책 등 나라 살림의 큰 방향'], ['civ', '국가', '문화·법·종교와 나라의 성격'], ['build', '건설', '지역마다 지을 건물 정하기'], ['economy', '경제', '식량·재화·자원의 흐름'], ['military', '군사', '군대 편성·징병 — 군대를 고르고 지도에서 갈 곳 클릭'], ['diplomacy', '외교', '교역·혼인·조공·복속·전쟁 선포'], ['tech', '기술', '다음에 연구할 기술 고르기'], ['auto', '위임', '반복되는 일을 규칙으로 맡기기']];
    $('#tabs').innerHTML = tabs.map(([k, n, t]) => `<button data-t="${k}" title="${n}: ${t}">${n}</button>`).join('');
    $('#tabs').querySelectorAll('button').forEach(b => b.onclick = () => { this.setTab(b.dataset.t); });
    document.querySelectorAll('#logTabs button[data-f]').forEach(b => b.onclick = () => { this.logFilter = b.dataset.f; this.renderBottom(); });
    this.setup();
    if (hasOldSave() && !hasSave()) setTimeout(() => this.toast('칸 경계가 바뀌어(자연경계) 이전 버전 저장은 불러올 수 없습니다. 새 게임을 시작하세요.', 'bad'), 300);
  },

  // ---------- 시작 ----------
  setup() {
    this.mode = 'setup'; this.selArmy = null;
    newGame('miryang'); G.player = null;
    for (const f of Object.values(G.factions)) f.isPlayer = false;
    const pf = G.factions['f_miryang']; if (pf) { delete G.factions['f_miryang']; G.regions.miryang.owner = null; Object.values(G.armies).filter(a => a.fid === 'f_miryang').forEach(a => delete G.armies[a.id]); }
    this.sel = 'miryang';
    document.body.classList.add('setup');
    this.close();
    MapView.home();
    this.render();
  },
  start() {
    const id = this.sel;
    if (!id || G.regions[id].wild) return this.toast('취락을 선택하세요. (미개척지에서는 시작할 수 없습니다)', 'bad');
    { const o = G.regions[id].owner && G.factions[G.regions[id].owner]; if (o && o.commandery) return this.toast('낙랑군은 고를 수 없습니다 (AI 전용 군현). 다른 취락을 선택하세요.', 'bad'); }
    newGame(id);
    this.enterPlay(`${G.factions[G.player].name}의 통치가 시작되었습니다.`);
  },
  enterPlay(msg) {
    this.mode = 'play'; this.tab = 'domestic'; this.selArmy = null;
    document.body.classList.remove('setup');
    const f = G.factions[G.player];
    this.sel = f.capital || (armiesOf(f.id)[0] || {}).loc;
    this.render();
    if (this.sel) MapView.focus(this.sel, 300);
    if (msg) this.toast(msg, 'good');
  },
  // 군대 선택은 군사 탭에서만 유지한다: 다른 탭(건설 등)에서 지역을 누르면 군대가 움직이지 않도록
  setTab(t) { if (t !== 'military') this.clearArmySel(); this.tab = t; this.render(); },
  clearArmySel() { this.selArmy = null; this.pendingOrder = null; },
  cont() { if (loadGame()) this.enterPlay('불러왔습니다.'); },

  // ---------- 상호작용 ----------
  click(id) {
    let a = this.selArmy && G.armies[this.selArmy];
    const po = this.mode === 'play' && this.tab !== 'military' ? (this.pendingOrder = null) : this.pendingOrder;
    if (this.mode === 'play' && po && G.armies[po.aid]) {
      this.pendingOrder = null;
      let target = id;
      if (ORDERS[po.type].need === 'army') {
        const e = armiesAt(id).find(b => b.fid !== G.player && atWar(G.player, b.fid));
        if (!e) { this.toast('그 지역에 전쟁 중인 적 군대가 없습니다.', 'bad'); this.render(); return; }
        target = e.id;
      }
      const res = issueOrder(po.aid, po.type, target);
      this.toast(res.msg, res.ok ? 'good' : 'bad');
      this.sel = id; MapView.focusId = id;
      this.render(); MapView.apply(); return;
    }
    if (this.mode === 'play' && a && this.tab !== 'military') { this.clearArmySel(); a = null; }
    if (this.mode === 'play' && a && a.fid === G.player && id === a.loc) { if (a.dest || a.courier) { clearOrder(a.id); a.courier = null; const r = setDest(a.id, a.loc); this.toast(r.msg, 'good'); } this.clearArmySel(); this.sel = id; MapView.focusId = id; this.render(); MapView.apply(); return; }
    if (this.mode === 'play' && a && a.fid === G.player && id !== a.loc) {
      if (!courierDelay(a)) clearOrder(a.id);
      const res = setDest(a.id, id);
      this.toast(res.msg, res.ok ? (res.hostile ? 'warn' : 'good') : 'bad');
      this.sel = id; MapView.focusId = id;
      this.render(); MapView.apply(); return;
    }
    this.sel = id; MapView.focusId = id;
    if (this.mode === 'play') { const c = ctlOf(G.regions[id]); if (c && c !== G.player) this.dipTarget = c; }
    this.render(); MapView.apply();
  },
  selectArmy(id) {
    const a = G.armies[id]; if (!a) return;
    const mine = this.mode === 'play' && this.tab === 'military' && this.selArmy && G.armies[this.selArmy];
    if (mine && a.fid !== G.player && !this.pendingOrder) return this.click(a.loc);
    if (this.mode === 'play' && a.fid === G.player) { this.selArmy = this.selArmy === id ? null : id; this.tab = 'military'; }
    this.sel = a.loc; MapView.focusId = a.loc;
    this.render();
  },
  act(res) { if (!res) return; if (res.msg) this.toast(res.msg, res.ok ? 'good' : 'bad'); if (res.army) this.selArmy = res.army; this.render(); },
  build(k) { this.act(build(G.player, this.sel, k)); },
  buildRoad(a, b, how) { this.act(buildRoad(G.player, a, b, how)); },
  recruit(u, n) { this.act(recruit(G.player, this.sel, u, n, this.selArmy)); },
  stopArmy(id) { this.act(stopOrder(id)); },
  latitude(id, k) { this.act(setLatitude(id, k)); },
  subjectLevy(rid) { const r = subjectLevy(G.player, rid); if (r.aid) { this.selArmy = r.aid; this.tab = 'military'; } this.act(r); },
  order(id, type) {
    const a = G.armies[id]; if (!a) return;
    const O = ORDERS[type];
    if (O.off) { this.toast(`${O.name}: ${O.desc}`, 'warn'); return; }
    if (type === 'retreat') { this.act(issueOrder(id, 'retreat')); return; }
    if ((type === 'defend' || type === 'intercept') && this.sel && this.pendingOrder && this.pendingOrder.aid === id && this.pendingOrder.type === type) { this.pendingOrder = null; this.act(issueOrder(id, type, a.loc)); return; }
    this.pendingOrder = { aid: id, type };
    this.toast(`${O.icon} ${O.name}: 지도에서 ${O.need === 'army' ? '적 군대가 있는 지역' : '목표 지역'}을 클릭하세요.${type === 'defend' || type === 'intercept' ? ' (같은 버튼을 한 번 더 누르면 현재 위치)' : ''} 우클릭·Esc로 취소`, 'info');
    this.render();
  },
  siegePlan(rid, k) {
    const sg = siegeAt(rid); if (!sg) return;
    const atk = sg.aFid === G.player, key = atk ? 'plan' : 'dplan';
    if (!atk && sg.dFid !== G.player) return;
    sg[key] = k || null; sg[key + 'T'] = G.turn;
    const say = { wait: '올해는 굶긴다', storm: '다음 계절 총공격', lift: '포위를 푼다', sally: '다음 계절 성문을 열고 출격한다', yield: '성문을 연다', '': '장수에게 맡긴다' }[k || ''];
    this.toast(`🏯 ${G.regions[rid].name}: ${say}`, 'info'); this.render();
  },
  clearOrd(id) { this.act(stopOrder(id)); },
  haltAll() { this.pendingOrder = null; this.act(haltAll(G.player)); },
  split(id) { this.act(splitArmy(id)); },
  merge(id) { this.act(mergeArmies(id)); },
  disband(id) { this.confirm(`${G.armies[id].name}을(를) 해산하시겠습니까?`, () => { this.selArmy = null; this.act(disband(id)); }); },
  general(id) { this.act(appointGeneral(G.player, id)); },
  reward(id) { this.act(rewardCmd(G.player, id)); },
  recall(id) { this.act(recallCmd(G.player, id)); },
  integ(act) {
    const r = G.regions[this.sel];
    if (act === 'annex') return this.confirm(`${r.name}을(를) 직접 지배로 편입하시겠습니까? 직접 지배 한도(${adminCap(G.factions[G.player])})를 넘으면 안정도가 떨어집니다.`, () => this.act(integrate(G.player, this.sel, act)));
    this.act(integrate(G.player, this.sel, act));
  },
  diplo(act) {
    const t = this.dipTarget; if (!t) return;
    if (act === 'war') { const g = typeof WGUI !== 'undefined' && WG.on ? WAR_GOALS[WGUI.goalK] : null;
      return this.confirm(`${G.factions[t].name}에 전쟁을 선포하시겠습니까?${g ? ` (전쟁 목적: ${g.icon} ${g.name})` : ''}`, () => { if (g) WG.pick = { k: WGUI.goalK }; const res = doDiplo(G.player, t, 'war'); WG.pick = null; this.act(res); }); }
    if (act === 'annex') return this.confirm(`${G.factions[t].name}을(를) 병합하시겠습니까? (영향력 ${annexCost(t)})`, () => this.act(doDiplo(G.player, t, 'annex')));
    this.act(doDiplo(G.player, t, act));
  },
  setDip(id) { this.dipTarget = id; this.setTab('diplomacy'); },
  research(id) { this.act(setResearch(G.player, id)); },
  stage() { this.act(advanceStage(G.player)); },
  policy(k) { this.act(policy(G.player, k)); },
  heir() { this.act(designateHeir(G.player)); },
  tomb() { this.act(buildTomb(G.player)); },
  gentry(k) { this.act(gentryAct(G.player, k)); },
  switchTo(fid) { if (switchPlayer(fid)) { calcAll(); this.render(); this.toast(`${G.factions[fid].name}을(를) 이어서 다스린다.`, 'good'); } },
  law(k, o) { this.act(proposeLaw(G.player, k, o)); },
  pol(k) { this.act(togglePolicy(G.player, k)); },
  cult(k) { this.act(setCult(G.player, k)); },
  goTab(t) { this.tab = t; this.render(); },

  endTurn() {
    if (this.mode !== 'play' || G.over) return;
    if (this.playing) { if (this.skipNow) this.skipNow(); return; }
    G.events = [];
    { const yc = $('#yearCard'); if (yc) { yc.className = ''; yc.innerHTML = ''; } }
    endTurn();
    if (this.selArmy && !G.armies[this.selArmy]) this.selArmy = null;
    const after = () => { this.yearCardOpen = !this.yearCardFolded;  // 접어 둔 사람에게는 다음 해에도 작은 단추로만
      this.render(); this.queue(); };
    if (this.motion() && SEASON_PLAY.snaps.length === 4) this.playSeasons(after); else after();
  },
  // 계절 노동 달력: 지난 1년을 봄→여름→가을→겨울로 짧게 되돌려 보여 준다 (클릭·Enter로 건너뛰기, '움직임' 끄면 생략)
  seasonLook(r, s, raided) {
    if (r.wild) return s === 3 ? this.snowOf(r) : ['#000', 0];
    const L = landOf(r);
    if (s === 0) return ['#b8e86a', 0.18 + L.farm * 0.7];                                  // 봄: 갈이·파종
    if (s === 1) return ['#2f8a4a', 0.16 + (L.farm + L.pasture + L.wet) * 0.5];             // 여름: 김매기·목축·고기잡이
    if (s === 2) return raided ? ['#5a2418', 0.75] : ['#f0b030', 0.2 + L.farm * 0.8];      // 가을: 추수 (적군이 들면 불탄 들)
    return this.snowOf(r);                                                                  // 겨울: 땔감·눈
  },
  snowOf(r) { const n = natureOf(r); return ['#f4f6f8', ({ cold: 0.62, cool: 0.42, temperate: 0.14, warm: 0.04 })[n.climate] + n.elev * 0.05]; },
  playSeasons(done) {
    const snaps = SEASON_PLAY.snaps, real = {}; for (const a of Object.values(G.armies)) real[a.id] = a.loc;
    const NAMES = ['봄 — 갈이와 씨뿌리기', '여름 — 김매기·목축·고기잡이', '가을 — 추수', '겨울 — 땔감과 눈'];
    let ban = $('#seasonBanner'); if (!ban) { ban = document.createElement('div'); ban.id = 'seasonBanner'; $('#map').parentNode.appendChild(ban); }
    this.playing = true; $('#btnEnd').classList.add('playing');
    let timer = null, ended = false;
    const skip = () => { clearTimeout(timer); finish(); }; this.skipNow = skip; MapView.svg.addEventListener('click', skip, { once: true });
    const year = G.year === 1 ? -1 : G.year - 1;
    let i = 0;
    const finish = () => {
      if (ended) return; ended = true; this.skipNow = null;
      for (const a of Object.values(G.armies)) if (real[a.id]) a.loc = real[a.id];
      for (const id in G.regions) MapView.els[id].sea.setAttribute('fill-opacity', 0);
      ban.classList.remove('on'); this.playing = false; BattleFX.drawStatic(); $('#btnEnd').classList.remove('playing'); MapView.svg.removeEventListener('click', skip);
      done();
    };
    const step = () => {
      if (i >= snaps.length) return finish();
      const sn = snaps[i], raided = new Set(sn.raids);
      for (const id in G.regions) { const [c, o] = this.seasonLook(G.regions[id], sn.s, raided.has(id)), el = MapView.els[id].sea; el.setAttribute('fill', c); el.setAttribute('fill-opacity', clamp(o, 0, 0.8).toFixed(2)); }
      // 그림 지도도 그 계절의 모습으로 (바탕을 미리 칠해 둔 계절만)
      if (this.pixOn() && PIX.S && PIX.ready(sn.s)) this.pixUpdate(sn.s);
      for (const a of Object.values(G.armies)) if (sn.locs[a.id]) a.loc = sn.locs[a.id];
      this.renderArmies();
      for (const a of Object.values(G.armies)) if (real[a.id]) a.loc = real[a.id];
      BattleFX.drawSeason(sn.s, sn.marches);   // 그 계절의 진군로·싸움·패주·포위 (battlefx.js, ui_warmap.js)
      const nfx = BattleFX.count(sn.s);
      ban.innerHTML = `<small>${yearStr(year)}</small> ${NAMES[sn.s]}${sn.raids.length ? ` <span class="raid">🔥 가을걷이 피해 ${sn.raids.length}곳</span>` : ''}${BattleFX.banner(sn.s)}`; ban.classList.add('on');
      i++; const mw = typeof WarMap !== 'undefined' ? WarMap.seasonMs : 0;   // 우리 전쟁의 진군이 있으면 화살표가 끝까지 가도록 기다린다
      timer = setTimeout(step, Math.max(mw, nfx === 2 ? 1400 : nfx ? 650 : sn.s === 2 && sn.raids.length ? 520 : 340));
    };
    step();
  },
  queue() {
    const ev = G.events.shift();
    if (ev) {
      const E = eventDef(ev), r = G.regions[ev.rid];
      if (!E) return this.queue();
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
      return;
    }
    if (BattleFX.card(this)) return;   // 해를 넘기는 싸움·포위의 결단 (battlefx.js)
    const bid = G.reportQueue.shift();
    if (bid) { const rep = G.battles.find(b => b.id === bid); if (rep) return this.battleReport(rep, true); return this.queue(); }
    if (G.over) this.modal(`<h2>${G.over.win ? '천하 통일' : '멸망'}</h2><p>${G.over.text}</p><div class="row"><button class="btn" onclick="UI.setup()">새 게임</button><button class="btn ghost" onclick="UI.close()">지도 보기</button></div>`);
  },

  // (대화창 → ui_dialogs.js, 지도 렌더 → ui_map.js, 패널·탭 → ui_panels.js)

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
    setTimeout(() => t.classList.add('out'), 3000); setTimeout(() => t.remove(), 3500);
  },
};
const HIST_YEARS = 30;
// 칸의 신앙: 사는 사람들의 문화가 지닌 신앙 60% + 다스리는 나라의 신앙 40% (보기 전용, civ.js 의 값으로 계산)
function regionFaith(r) {
  const out = {}, cg = cgOf(r);
  for (const g in cg) { const F = CULTURES[g].faith; for (const k in F) out[k] = (out[k] || 0) + F[k] * cg[g] * 0.6; }
  const c = ctlOf(r), f = c && G.factions[c];
  if (f && f.civ) for (const k in f.civ.faith) out[k] = (out[k] || 0) + f.civ.faith[k] * 0.4;
  return out;
}
function mix(c1, c2, t) {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
window.addEventListener('DOMContentLoaded', () => UI.init());

// 소지형 구성비 막대 (NATURE.zones, 고도장에서 계산). 대표 지형(data.js terrain)과 따로 보여 준다
const ZONE_LOOK = { valley: ['강변 들', '#7fae6a'], plain: ['들', '#b9c27a'], hill: ['구릉', '#a08a5a'], mountain: ['산지', '#6e6458'], wetland: ['습지·갯벌', '#5f8c8a'], shore: ['해안 띠', '#d2c290'] };
function zoneBarHTML(id) {
  const zs = (typeof NATURE !== 'undefined' && NATURE.zones && NATURE.zones[id]) || []; if (!zs.length) return '';
  const bar = zs.map(z => `<i style="width:${(z.share * 100).toFixed(1)}%;background:${ZONE_LOOK[z.kind][1]}" title="${ZONE_LOOK[z.kind][0]} ${Math.round(z.share * 100)}%"></i>`).join('');
  return `<div class="zonebar">${bar}</div><div class="small zonetxt">${zs.map(z => `${ZONE_LOOK[z.kind][0]} ${Math.round(z.share * 100)}%`).join(' · ')}</div>`;
}
