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
    $('#mapMode').onchange = e => { this.mapMode = e.target.value; this.renderMap(); };
    $('#zoomIn').onclick = () => { const [x, y, w, h] = MapView.vb; MapView.vb = [x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.7]; MapView.apply(); };
    $('#zoomOut').onclick = () => { const [x, y, w, h] = MapView.vb; MapView.vb = [x - w * 0.2, y - h * 0.2, w * 1.4, h * 1.4]; MapView.apply(); };
    $('#zoomAll').onclick = () => MapView.reset();
    $('#motion').onclick = () => this.setMotion(!this.motion());
    if (typeof PIX !== 'undefined') PIX.attach($('#center'));
    $('#pixel').onclick = () => this.setPixel(!this.pixOn());
    $('#pixSeason').onchange = e => { this.pixSea = e.target.value === 'auto' ? null : +e.target.value; this.renderMap(); };
    $('#zoomHome').onclick = () => { const f = G && G.factions[G.player]; if (f && f.capital) MapView.focus(f.capital, 300); };
    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') { if (!$('#modal').classList.contains('hidden')) return; if (this.pendingOrder) { this.pendingOrder = null; this.render(); return; } this.selArmy = null; this.render(); }
      if (e.key === 'Enter' && this.mode === 'play' && $('#modal').classList.contains('hidden') && !(e.target && e.target.tagName === 'BUTTON')) this.endTurn(); // 버튼에 초점이 있으면 버튼 클릭이 처리한다 (두 번 진행 방지)
    });
    const tabs = [['domestic', '내정'], ['civ', '국가'], ['build', '건설'], ['economy', '경제'], ['military', '군사'], ['diplomacy', '외교'], ['tech', '기술'], ['auto', '위임']];
    $('#tabs').innerHTML = tabs.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('');
    $('#tabs').querySelectorAll('button').forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.render(); });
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
  cont() { if (loadGame()) this.enterPlay('불러왔습니다.'); },

  // ---------- 상호작용 ----------
  click(id) {
    const a = this.selArmy && G.armies[this.selArmy];
    const po = this.pendingOrder;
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
    if (this.mode === 'play' && a.fid === G.player) { this.selArmy = this.selArmy === id ? null : id; this.tab = 'military'; }
    this.sel = a.loc; MapView.focusId = a.loc;
    this.render();
  },
  act(res) { if (!res) return; if (res.msg) this.toast(res.msg, res.ok ? 'good' : 'bad'); if (res.army) this.selArmy = res.army; this.render(); },
  build(k) { this.act(build(G.player, this.sel, k)); },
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
    if (act === 'war') return this.confirm(`${G.factions[t].name}에 전쟁을 선포하시겠습니까?`, () => this.act(doDiplo(G.player, t, 'war')));
    if (act === 'annex') return this.confirm(`${G.factions[t].name}을(를) 병합하시겠습니까? (영향력 ${annexCost(t)})`, () => this.act(doDiplo(G.player, t, 'annex')));
    this.act(doDiplo(G.player, t, act));
  },
  setDip(id) { this.dipTarget = id; this.tab = 'diplomacy'; this.render(); },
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
    const after = () => { this.yearCardOpen = true; this.render(); this.queue(); };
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
      BattleFX.drawSeason(sn.s);   // 그 계절의 싸움·패주·포위 (battlefx.js)
      const nfx = BattleFX.count(sn.s);
      ban.innerHTML = `<small>${yearStr(year)}</small> ${NAMES[sn.s]}${sn.raids.length ? ` <span class="raid">🔥 가을걷이 피해 ${sn.raids.length}곳</span>` : ''}${BattleFX.banner(sn.s)}`; ban.classList.add('on');
      i++; timer = setTimeout(step, nfx === 2 ? 1400 : nfx ? 650 : sn.s === 2 && sn.raids.length ? 520 : 340);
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

  // ---------- 전투 결과창 ----------
  battleReport(rep, chained) {
    const T = TERRAIN[rep.terrain];
    const side = (s, isAtt) => {
      const g = isAtt ? 0 : s.garrison[0], gEnd = isAtt ? 0 : s.garrison[1];
      const start = uTot(s.start) + g, end = uTot(s.end) + gEnd;
      return `<div class="bside ${isAtt ? 'att' : 'def'}"><h4>${isAtt ? '공격군' : '방어군'} · ${esc(s.name)}</h4>
        <div class="kv"><span>병력</span><b>${fmt(start)}명</b></div>
        <div class="small muted">${unitsText(s.start)}${g ? ` · 수비대 ${fmt(g)}` : ''}</div>
        <div class="kv"><span>지휘관</span><b>${s.cmd ? `${esc(s.cmd.name)} <small>무${s.cmd.mu}·전${s.cmd.tac}·기${s.cmd.mob} · ${s.cmd.pers}</small>` : (isAtt || s.armies.length ? '<span class="neg">없음 (×0.85)</span>' : '수비대')}</b></div>
        <div class="kv"><span>전술</span><b class="${rep.tacWin === (isAtt ? 'att' : 'def') ? 'pos' : ''}">${esc(s.tactic || '-')}${rep.tacWin === (isAtt ? 'att' : 'def') ? ' ✔ 상성 우세 ×1.2' : ''}</b></div>
        <div class="mods">${s.mods.map(m => `<div><span>${esc(m.l)}</span><b class="${m.v >= 1 ? 'pos' : 'neg'}">×${m.v.toFixed(2)}</b></div>`).join('')}</div>
        <div class="kv"><span>사기</span><b>${s.morale[0]} → ${s.morale[1]}</b></div>
        <div class="kv"><span>생존</span><b>${fmt(end)}명</b></div></div>`;
    };
    const won = rep.attWin ? rep.att : rep.def;
    const mine = rep.att.fid === G.player || rep.def.fid === G.player;
    const good = mine && ((rep.attWin && rep.att.fid === G.player) || (!rep.attWin && rep.def.fid === G.player));
    const more = chained && G.reportQueue.length ? `<button class="btn ghost" onclick="G.reportQueue=[];UI.close();UI.queue()">나머지 ${G.reportQueue.length}건 건너뛰기</button>` : '';
    this.modal(`<div class="ev battle"><div class="ev-tag">${yearStr(rep.year)} · 전투 보고</div>
      <h2>⚔ ${esc(rep.region)} 전투</h2>
      <p class="small">${rep.season ? `${esc(rep.season)}${rep.seasons ? ` · ${rep.seasons}계절에 걸친 전투` : ''} · ` : ''}지형: <b>${T.name}</b> (공격 ×${T.atk} · 방어 ×${T.def})${rep.edge ? ' · <b>경계 조우전</b> (마주 오다 맞닥뜨림)' : ''}${rep.crossing ? ` · <b class="neg">도하 공격: ${esc(rep.crossing)}</b>` : ''}${rep.pass ? ' · <b class="neg">고개 넘어 공격</b>' : ''}${rep.surprise ? ` · <b class="warn-text">${rep.surprise === 'att' ? '공격군' : '방어군'} 기습</b>` : ''}</p>
      ${BattleScene.html(rep)}
      <details class="bnums"><summary>숫자로 보기 (양군·보정·교전표)</summary>
      <div class="bgrid">${side(rep.att, true)}${side(rep.def, false)}</div>
      <h4>전투 경과</h4>
      <table class="eco rounds"><tr><th>단계</th><th>공격 전투력</th><th>방어 전투력</th><th>공격측 손실</th><th>방어측 손실</th><th>사기</th></tr>
        ${(rep.phases || rep.rounds.map((x, i) => Object.assign({ l: (i + 1) + '합' }, x))).map(x => x.A === undefined ? `<tr class="pnote"><td>${esc(x.l)}</td><td colspan="5">${esc(x.note || '')}</td></tr>` : `<tr><td>${esc(x.l)}</td><td>${fmt(x.A)}</td><td>${fmt(x.D)}</td><td class="neg">${Math.round(x.lossA * 100)}%</td><td class="neg">${Math.round(x.lossD * 100)}%</td><td>${x.aM} / ${x.dM}</td></tr>`).join('')}</table></details>
      <div class="bres"><div><span>공격측 사상자</span><b>${fmt(rep.lossA)}</b></div><div><span>방어측 사상자</span><b>${fmt(rep.lossD)}</b></div><div><span>${rep.routed ? '패주' : '후퇴 중 이탈'}</span><b>${fmt(rep.scattered)}</b></div>${rep.pursuit !== undefined ? `<div><span>추격 손실 · 포로</span><b>${fmt(rep.pursuit)} · ${fmt(rep.captured)}</b></div>` : ''}</div>
      <div class="bfinal ${mine ? (good ? 'good' : 'bad') : ''}">${rep.attWin ? '공격측 승리' : '방어측 승리'} — ${esc(won.name)}${rep.routed ? ` (${rep.routed === 'att' ? '공격군' : '방어군'} 패주)` : ''}${rep.occupied ? ` · <b>${esc(rep.region)} ${rep.stormed ? '성벽을 넘어 ' : ''}점령</b>` : rep.siegeStart ? ` · 🏯 <b>${esc(rep.region)} 포위 시작</b>` : rep.attWin ? '' : ' · 공격군은 출발지로 후퇴'}${rep.burned ? ` · 🔥 ${esc(rep.burned)} 소실` : ''}${rep.broken ? ` · 💀 ${esc(rep.broken.join(', '))} 와해` : ''}${rep.cmdKilled ? ` · ⚱ 지휘관 ${esc(rep.cmdKilled)} 전사` : ''}</div>
      <div class="row"><button class="btn" onclick="UI.close();UI.queue()">확인</button>${more}</div></div>`);
    BattleScene.mount(rep);
  },
  showBattle(id) { const rep = G.battles.find(b => b.id === id); if (rep) this.battleReport(rep, false); },

  // ---------- 안정도 상세 ----------
  stabilityDialog() {
    const f = G.factions[G.player], p = f.parts || stabilityParts(f);
    this.modal(`<h2>안정도 ${fmt(f.stab)} <small class="${f.stabDelta >= 0 ? 'pos' : 'neg'}">${f.stabDelta >= 0 ? '+' : ''}${fmt(f.stabDelta, 1)}</small></h2>
      ${bar(f.stab, 100, 'stab ' + stabClass(f.stab))}
      <p class="small muted">목표치 ${fmt(f.stabTarget || STAB_BASE)} 쪽으로 매년 35%씩 움직입니다. (기준 ${STAB_BASE} + 아래 요인)</p>
      ${this.stabTable(f)}
      ${this.stabEffects(f)}
      <div class="row"><button class="btn" onclick="UI.close();UI.goTab('domestic')">안정 정책 보기</button><button class="btn ghost" onclick="UI.close()">닫기</button></div>`);
  },
  stabTable(f) {
    const p = f.parts || {};
    const extra = { food: f.famine ? '기근' : `순 식량 ${fmt(f.last.netFood, 1)}`, authority: `${STAGES[f.stage].name}${f.isState ? ' · 국가' : ''}`, elite: `충성도 ${fmt(f.elite)}`, war: `전쟁 피로 ${fmt(f.warWeary)}`, integ: `평균 통합 ${fmt(f.integAvg || 0)}%`, conflict: `직할 ${f.regionsN}/${adminCap(f)}`, society: '집단들의 만족 (국가 탭)', legit: `정당성 ${fmt((f.civ && f.civ.legit) || 50)}`, culture: `다른 문화 ${Math.round(((f.civ && f.civ.div) || 0) * 100)}%`, faith: (p.faith || 0) < 0 ? '외래 신앙과 옛 신앙의 충돌' : '충돌 없음', age: typeof ageWhy === 'function' ? ageWhy(f) : '-', slack: typeof slackWhy === 'function' ? slackWhy(f) : '-', mods: f.mods.map(m => `${m.name} ${m.v > 0 ? '+' : ''}${m.v}(${m.y}년)`).join(', ') || '-' };
    return `<table class="eco stab">${Object.keys(STAB_LABELS).map(k => `<tr><td>${STAB_LABELS[k]}</td><td class="muted small">${esc(extra[k])}</td><td class="${(p[k] || 0) >= 0 ? 'pos' : 'neg'}"><b>${(p[k] || 0) >= 0 ? '+' : ''}${p[k] || 0}</b></td></tr>`).join('')}</table>`;
  },
  stabEffects(f) {
    const out = [];
    if (prodMul(f) < 1) out.push(`생산력 ×${prodMul(f).toFixed(2)}`);
    if (f.stab < 40) out.push('호감 낮은 복속 취락의 이탈 위험');
    if (f.stab < 35) out.push('통합 속도 감소, 주변 취락에 대한 영향력 약화');
    if (f.stab < 30) out.push('통합도 낮은 직할지 반란 위험');
    out.push(`군대 사기 상한 ${fmt(moraleCap(f))}`);
    return `<div class="effects ${f.stab < 40 ? 'warn' : ''}"><b>현재 영향</b><br>${out.join(' · ')}</div>`;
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
        <div class="row"><button class="btn gold" id="stGo">건국 선포 (영향력 50)</button><button class="btn ghost" onclick="UI.close()">취소</button></div>`);
      $('#stName').oninput = e => this.stName = e.target.value;
      document.querySelectorAll('.hbtn').forEach(b => b.onclick = () => { const H = HISTORIC_STATES.find(h => h.name === b.dataset.n); this.stName = H.name; this.flagSel = { bg: H.color, fg: '#f2efe6', sym: H.sym }; draw(); });
      document.querySelectorAll('.csw').forEach(b => b.onclick = () => { this.flagSel.bg = b.dataset.c; this.flagSel.fg = b.dataset.c === '#f2efe6' ? '#222222' : '#f2efe6'; draw(); });
      document.querySelectorAll('.ssw').forEach(b => b.onclick = () => { this.flagSel.sym = b.dataset.s; draw(); });
      $('#stGo').onclick = () => {
        const res = declareState(G.player, $('#stName').value, { ...this.flagSel });
        this.toast(res.msg, res.ok ? 'good' : 'bad');
        if (res.ok) { this.close(); this.render(); this.modal(`<div class="ev"><div class="ev-tag">${yearStr(G.year)}</div><h2>${flagHTML(G.factions[G.player], 40)} ${esc(G.factions[G.player].name)} 건국</h2><p>여러 취락을 하나로 묶은 ${esc(G.factions[G.player].name)}이(가) 마침내 국가를 선포했다. 정치 단계가 '초기 국가'로 발전했다.</p><button class="btn" onclick="UI.close()">계속</button></div>`); }
      };
    };
    draw();
  },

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
    else if (this.mapMode === 'trade') el.innerHTML = `<b>교역과 이동</b><span><i style="background:#f0d890"></i>나라 사이 교역 (도읍과 도읍)</span><span><i style="background:#e9c46a"></i>나라와 취락의 교역</span><span><i style="background:#f07a32"></i>최근 ${HIST_YEARS}년의 이주·개척</span><small>모두 실제 교역 관계와 연대기에 남은 이주 기록에서 그린다</small>`;
    else if (this.mapMode === 'change') el.innerHTML = `<b>최근 ${HIST_YEARS}년의 변화</b><span><i style="background:#e0533a"></i>점령 (국경 변화)</span><span><i style="background:#c070e0"></i>분열·자립</span><span><i style="background:#e9c46a"></i>소국 형성</span><span><i style="background:#9fd37a"></i>새 취락</span><span><i style="background:#8a8a8a"></i>버려진 취락</span><small>연대기의 기록을 그대로 칸에 찍는다 · 진할수록 최근 · 올려 두면 무슨 일이었는지</small>`;
    else if (this.mapMode === 'war') {
      const active = Object.values(G.wars || {}).filter(w => G.factions[w.a] && G.factions[w.b]).length;
      el.innerHTML = `<b>전쟁의 흐름</b><span><i class="war-dot start"></i>발발</span><span><i class="war-dot battle"></i>주요 전투</span><span><i class="war-dot conquest"></i>점령</span><span><i class="war-dot peace"></i>종전</span><span><i class="war-dot aftermath"></i>전후 여파</span><span><i class="war-dot rebuild"></i>재건</span><span><i class="war-dot ruin"></i>회복되지 않은 폐허</span><small>최근 ${HIST_YEARS}년의 연대기 + 현재 진행 중인 전쟁 ${active}건. 점선은 도읍 간 전쟁 관계이며 실제 전선·행군로가 아니다. 현재 전투·공성은 기존 전투 표시를 따른다.</small>`;
    }
    el.style.display = ['land', 'strategy', 'province', 'life', 'culture', 'faith', 'trade', 'change', 'war'].includes(this.mapMode) ? '' : 'none';
  },
  renderMap() {
    this.mapLegend();
    this.pixUpdate();
    MapView.provAlways = this.mapMode === 'province';
    MapView.svg.classList.toggle('m-province', this.mapMode === 'province');
    MapView.svg.classList.toggle('m-life', this.mapMode === 'life');
    MapView.svg.classList.toggle('m-trade', this.mapMode === 'trade');
    MapView.svg.classList.toggle('m-change', this.mapMode === 'change');
    MapView.svg.classList.toggle('m-war', this.mapMode === 'war');
    MapView.svg.classList.toggle('m-ov', this.mapMode === 'political' || this.mapMode === 'relation');
    MapView.svg.classList.toggle('still', !this.motion());
    { const mb = $('#motion'); if (mb) mb.classList.toggle('on', this.motion()); }
    this.drawLife();
    this.drawHistory();
    this.drawWater();
    this.drawTrails();
    if (MapView.provEls) { const cur = this.sel && provinceOf(this.sel); for (const k in MapView.provEls) MapView.provEls[k].classList.toggle('on', !!cur && cur.id === k); }
    const play = this.mode === 'play';
    const showOv = this.mapMode === 'political' || this.mapMode === 'relation';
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
    $('#hint').textContent = a ? `${a.name} 선택됨 — 이동·공격할 지역을 클릭하세요 · 같은 지역 클릭: 정지 · 우클릭/ESC: 선택 해제` : (play ? '지역 클릭: 정보 · 군대 깃발 클릭: 군대 선택 · 휠: 확대/축소 · 드래그: 이동' : '시작할 취락을 클릭하세요 · 휠: 확대/축소');
    $('#hint').classList.toggle('on', !!a);
  },
  // ---------- 나라의 걸음 ----------
  // 한 해 결산 카드: 턴이 끝나면 지도 위에 뜬다. 닫으면 작은 단추로 남아 다시 열 수 있다
  renderYearCard() {
    let el = $('#yearCard'); if (!el) { el = document.createElement('div'); el.id = 'yearCard'; $('#center').appendChild(el); }
    const c = G && G.yearCard, f = G && G.factions[G.player];
    if (this.mode !== 'play' || !c || !f || c.turn !== G.turn || this.playing) { el.className = ''; el.innerHTML = ''; return; }
    if (!this.yearCardOpen) { el.className = 'chip tone-' + c.tone; el.innerHTML = `<button onclick="UI.yearCardOpen=true;UI.renderYearCard()">${yearStr(c.y)} · <b>${c.name}</b> ▾</button>`; return; }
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
    el.innerHTML = `<button class="yc-x" title="접기" onclick="UI.yearCardOpen=false;UI.renderYearCard()">▴</button>
      <div class="yc-head"><small>${yearStr(c.y)}의 결산 · ${esc(f.name)}</small><h3>${c.name}</h3></div>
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
  pixMode() { return this.mapMode === 'nature' ? 'nature' : this.mapMode === 'political' ? 'political' : 'life'; },
  pixSeason() { return this.pixSea != null ? this.pixSea : (G && G.season) || 0; },
  pixUpdate(season) {
    const on = this.pixOn(), svg = MapView.svg, base = ['terrain', 'nature', 'political', 'relation'].includes(this.mapMode);
    svg.classList.toggle('pix', on); svg.classList.toggle('pix-base', on && base); svg.classList.toggle('pix-data', on && !base);
    svg.classList.toggle('m-nature', this.mapMode === 'nature'); svg.classList.toggle('m-terrain', this.mapMode === 'terrain'); svg.classList.toggle('m-land', this.mapMode === 'land');
    document.body.classList.toggle('pix', on);
    { const b = $('#pixel'); if (b) b.classList.toggle('on', on); const ss = $('#pixSeason'); if (ss) ss.style.display = on ? '' : 'none'; }
    if (!on) return;
    const go = () => { PIX.update({ season: season != null ? season : this.pixSeason(), mode: this.pixMode() }); PIX.place(MapView.vb, svg.getBoundingClientRect()); for (let s = 0; s < 4; s++) PIX.warm(s); };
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
    const L = MapView.lifeLayer; if (!L || !G || !['trade', 'change', 'war'].includes(this.mapMode)) return;
    const C = id => GEO.center[id], since = G.year - HIST_YEARS;
    const line = (a, b, cls, tip, bend = 0.1) => {
      if (!C(a) || !C(b)) return null;
      const [x1, y1] = C(a), [x2, y2] = C(b), dx = x2 - x1, dy = y2 - y1;
      const p = svgEl('path', { d: `M${x1.toFixed(1)},${y1.toFixed(1)}Q${((x1 + x2) / 2 - dy * bend).toFixed(1)},${((y1 + y2) / 2 + dx * bend).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`, class: cls }, L);
      const t = svgEl('title', {}, p); t.textContent = tip; return p;
    };
    if (this.mapMode === 'trade') {
      for (const k in G.rel) { const r = G.rel[k]; if (!r.trade) continue; const [a, b] = k.split('|').map(x => G.factions[x]); if (a && b && a.alive && b.alive && a.capital && b.capital) line(a.capital, b.capital, 'trade-line ff', `${a.name} ↔ ${b.name} 교역`, 0.08); }
      for (const r of regionList()) for (const fid in r.ties) { const f = G.factions[fid]; if (r.ties[fid].trade && f && f.alive && f.capital && !r.owner) line(f.capital, r.id, 'trade-line', `${f.name} ↔ ${r.name} 교역`, 0.12); }
    }
    const events = annalsOf().list;
    if (this.mapMode === 'war') {
      // 진행 중인 전쟁: 수도를 잇는 점선은 당사국 관계를 나타낼 뿐 전선이 아니다.
      for (const w of Object.values(G.wars || {})) {
        const a = G.factions[w.a], b = G.factions[w.b];
        if (a && b && a.alive && b.alive && a.capital && b.capital) {
          const p = line(a.capital, b.capital, 'war-link', `${a.name} ↔ ${b.name}: 진행 중인 전쟁 · 실제 전선이나 행군 경로가 아님`, 0.06);
          if (p) p.dataset.war = 'active';
        }
      }
      const kinds = { war: 'start', battle: 'battle', conquest: 'conquest', peace: 'peace', aftermath: 'aftermath', rebuild: 'rebuild' };
      const offsets = {};
      for (const e of events) {
        if (e.y < since || !kinds[e.k]) continue;
        const ids = (e.r || []).filter(id => C(id)).slice(0, e.k === 'war' ? 2 : 3);
        for (const rid of ids) {
          const n = offsets[rid] || 0; offsets[rid] = n + 1;
          const [x, y] = C(rid), angle = n * 2.399, radius = n ? 3.5 + Math.min(5, n * 0.8) : 0;
          const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
          const g = svgEl('g', { class: 'war-event ' + kinds[e.k], transform: `translate(${px.toFixed(1)},${py.toFixed(1)})`, opacity: (0.42 + 0.58 * clamp((e.y - since) / Math.max(1, HIST_YEARS), 0, 1)).toFixed(2) }, L);
          if (e.k === 'battle') svgEl('path', { d: 'M-3,-3L3,3M3,-3L-3,3', class: 'war-symbol' }, g);
          else if (e.k === 'conquest') svgEl('path', { d: 'M-3,3L-3,-3L3,-1L-3,1', class: 'war-symbol' }, g);
          else if (e.k === 'peace') svgEl('path', { d: 'M-3,0Q0,-4 3,0Q0,4 -3,0', class: 'war-symbol' }, g);
          else if (e.k === 'aftermath') svgEl('path', { d: 'M-3,3L-2,-1L0,1L2,-3L3,3Z', class: 'war-symbol' }, g);
          else if (e.k === 'rebuild') svgEl('path', { d: 'M-3,2L-3,-1L0,-3L3,-1L3,2Z', class: 'war-symbol' }, g);
          else svgEl('circle', { r: 3.4, class: 'war-symbol' }, g);
          const t = svgEl('title', {}, g); t.textContent = `${yearStr(e.y)} · ${e.t}`;
        }
      }
      // 현재까지 복구되지 않은 취락만 지속 표식으로 남긴다.
      for (const id in G.regions) {
        const r = G.regions[id]; if (!r.ruin || !C(id)) continue;
        const [x, y] = C(id), g = svgEl('g', { class: 'war-event ruin', transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` }, L);
        svgEl('path', { d: 'M-4,3L-4,-1L0,-4L4,-1L4,3Z', class: 'war-symbol' }, g);
        const t = svgEl('title', {}, g); t.textContent = `${r.name}: 아직 옛 인구를 회복하지 못한 취락 · 함락 ${yearStr(r.ruin.y)} · 당시 인구 약 ${fmt(r.ruin.pop0)}명`;
      }
    }
    for (const e of events) {
      if (e.y < since) continue;
      if (this.mapMode !== 'war' && e.k === 'found' && e.d && e.d.from && e.r[0] !== e.d.from) { const p = line(e.d.from, e.r[0], 'mig-past', `${yearStr(e.y)} ${e.t}`, -0.15); if (p) p.setAttribute('stroke-opacity', (0.35 + 0.65 * (e.y - since) / HIST_YEARS).toFixed(2)); }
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
  renderLeft() {
    if (this.mode === 'setup') {
      $('#tabs').style.display = 'none';
      $('#left-body').innerHTML = `<h1 class="logo">HAN</h1><p class="lead">기원전 100년, 한반도에는 아직 나라가 없다. 강가와 들판에 흩어진 취락, 산과 숲의 부족, 이름 없는 미개척지가 있을 뿐이다. 작은 취락 하나에서 시작해 이웃을 교역과 혼인, 복속과 정복으로 묶어 나라를 세워라.</p>
        <h4>추천 시작 지역</h4>
        ${RECOMMENDED.map(x => `<button class="rec ${this.sel === x.id ? 'on' : ''}" onclick="UI.click('${x.id}')"><b>${G.regions[x.id].name} · ${G.regions[x.id].polity}</b><small>${x.note}</small></button>`).join('')}
        ${hasSave() ? '<button class="btn full" onclick="UI.cont()">저장된 게임 이어하기</button>' : ''}
        ${hasOldSave() && !hasSave() ? '<p class="warn-text small">이전 버전 저장 데이터가 있지만 새 체계와 호환되지 않아 불러올 수 없습니다. 새 게임으로 시작해 주세요.</p>' : ''}
        <div class="legend-box">${this.legendHTML()}</div>`;
      return;
    }
    $('#tabs').style.display = '';
    $('#tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === this.tab));
    $('#left-body').innerHTML = this['tab_' + this.tab](G.factions[G.player]);
  },
  legendHTML() {
    return `<h4>지도 보기</h4><div class="legend">
      <div><i class="lg-direct"></i>직접 지배 — 취락·마을 주변 생활권</div><div><i class="lg-subject"></i>복속 취락 (빗금)</div>
      <div><i class="lg-sphere"></i>영향권 (옅은 색)</div><div><i class="lg-indep"></i>독립 취락 (자연색)</div>
      <div><i class="lg-vil"></i>마을 (작은 점)</div><div><i class="lg-nat"></i>그 사이의 땅 — 자연 그대로</div>
      <div><i class="lg-wild"></i>미개척지 (정착 취락 없음)</div><div><i class="lg-army"></i>군대 (깃발)</div>
      <div><i class="lg-river"></i>강 — 건너서 공격하면 불리</div><div><i class="lg-mt"></i>산악·삼림 — 수비 유리</div></div>`;
  },
  checklist(list) { return `<ul class="check">${list.map(c => `<li class="${c.ok ? 'ok' : ''}">${c.ok ? '✔' : '○'} ${c.t} <span>${c.v}</span></li>`).join('')}</ul>`; },
  tab_domestic(f) {
    const ch = stageChecks(f), next = STAGES[f.stage + 1];
    const goals = HISTORIC_STATES.map(H => { const s = historicStatus(f, H); return `<div class="goal"><b>${H.name}</b> <span>${s.coreOk ? '중심지 ✔' : '중심지 ✘'} · 지역 ${s.n}/${H.need}</span>${bar(s.n / H.need * (s.coreOk ? 1 : 0.6), 1)}</div>`; }).join('');
    return `<h3>내정</h3>${this.growthPanel(f)}
      <div class="stages">${STAGES.map(S => `<div class="stg ${S.id < f.stage ? 'done' : S.id === f.stage ? 'cur' : ''}" title="${S.id + 1}. ${S.name} — 직접 지배 한도 ${S.admin} · 동원 ${Math.round(S.levy * 100)}% · 외교 ${S.diplo} · 군사 ${S.mil}"><i>${S.id + 1}</i></div>`).join('')}</div>
      <div class="kv"><span>현재 단계</span><b>${STAGES[f.stage].name}</b></div>
      <div class="kv"><span>직접 지배 / 한도</span><b class="${f.regionsN > adminCap(f) ? 'neg' : ''}">${f.regionsN} / ${adminCap(f)}</b></div>
      <div class="kv"><span>복속 취락 · 속국</span><b>${f.subsN} · ${vassalsOf(f.id).length}</b></div>
      <div class="kv"><span>중심 취락</span><b>${f.capital ? G.regions[f.capital].name : '<span class="neg">없음 (유랑 ' + f.exile + '년)</span>'}</b></div>
      ${ch ? `<h4>다음 단계: ${next.name}</h4>${this.checklist(ch)}<button class="btn full" ${ch.every(c => c.ok) ? '' : 'disabled'} onclick="UI.stage()">${next.name}(으)로 발전 (영향력 ${next.cost})</button>` : ''}
      ${!f.isState && f.stage >= STATE_REQ.stage - 1 ? `<h4>국가 선포 → 초기 국가</h4>${this.checklist(stateChecks(f))}<button class="btn full gold" ${stateChecks(f).every(c => c.ok) ? '' : 'disabled'} onclick="UI.stateDialog()">👑 국가 선포</button>` : ''}
      <h4>안정도 <b class="${stabClass(f.stab)}-text">${fmt(f.stab)}</b> <small class="${f.stabDelta >= 0 ? 'pos' : 'neg'}">${f.stabDelta >= 0 ? '+' : ''}${fmt(f.stabDelta, 1)}</small></h4>
      ${bar(f.stab, 100, 'stab ' + stabClass(f.stab))}
      ${this.stabTable(f)}${this.stabEffects(f)}
      <h4>통치 정책</h4>
      <div class="grid2b">${Object.entries(POLICIES).map(([k, P]) => { const c = P.cost(f); return `<button class="btn sm" ${f.used[k] === G.year ? 'disabled' : ''} onclick="UI.policy('${k}')" title="${P.desc}">${P.name}<small>${Object.keys(c).length ? costText(c) : P.desc.split('.')[0]}</small></button>`; }).join('')}</div>
      <details class="civ"><summary>역사적 국가 형성 목표</summary>${goals}</details>`;
  },
  // 사회의 요구 (society.js): 무엇을 요구하나, 왜, 받아들이면/미루면
  demandPanel(f) {
    const c = civOf(f), d = c.demand; if (!d || typeof DEM_BY === 'undefined') return '';
    const D = DEM_BY[d.id], b = demandBlock(f, D), left = SOCY.escalate - (G.year - d.since);
    const e = annalById(d.aid);
    return `<div class="demand"><b>📣 ${socName(D.g)}의 요구</b> — "${esc(D.t)}"<div class="small">${e ? esc(e.t.split('— ').slice(1).join('— ')) : ''}</div>
      <div class="small">받아들이면: ${demandWantText(D)} → ${socName(D.g)} 태도 +${SOCY.metAtt} (${SOCY.metYears}년). 미루면: 기다리는 동안 태도 ${SOCY.waitAtt}, ${left > 0 ? `${left}년 뒤` : '곧'} 갈등이 터진다.</div>
      <button class="btn sm" ${b ? 'disabled' : ''} onclick="UI.act(acceptDemand(G.player))" title="${esc(b || '')}">받아들이기</button>${b ? ` <small class="muted">${esc(b)}</small>` : ''}</div>`;
  },
  // 형성의 바탕과 길 (polity.js): 무엇이 사람들을 하나로 묶고 있나
  formPanel(f) {
    if (typeof BASIS === 'undefined') return '';
    const b = basisOf(f), best = bestPath(f);
    const rows = Object.keys(BASIS).map(k => `<div class="kv" title="${BASIS[k].why}"><span>${BASIS[k].name}</span><b><i class="fbar"><i style="width:${Math.round(b[k] * 100)}%"></i></i> ${Math.round(b[k] * 100)}</b></div>`).join('');
    const paths = Object.keys(FORM_PATHS).map(k => { const P = FORM_PATHS[k], s = pathScore(f, k); return `<div class="kv ${k === best.k ? 'pos' : ''}" title="${P.desc} ${P.hist}"><span>${P.name}의 길 <small class="muted">${P.parts.map(x => BASIS[x].short).join('·')}</small></span><b>${Math.round(s * 100)}</b></div>`; }).join('');
    const nx = f.isState ? null : STAGES[f.stage + 1] && STAGES[f.stage + 1].viaState ? FORM_NEED.state : FORM_NEED[f.stage + 1];
    return `<details class="civ"><summary>나라를 묶는 힘 — ${FORM_PATHS[best.k].name}의 길 ${Math.round(best.s * 100)}${nx ? ` / 다음 단계에 ${Math.round(nx * 100)} 필요` : ''}</summary>
      <p class="small muted">나라는 인구와 땅만으로 서지 않는다. 아래 일곱 가지 바탕이 실제 상태(교역·강한 이웃·복속 취락·상속법·공납·정당성·승전)에서 천천히 쌓이고, 셋이 겹친 '길'이 다음 단계를 연다. 건국 때 길에 따라: ${Object.keys(FORM_EFFECT).map(k => `${FORM_PATHS[k].name} — ${FORM_EFFECT[k]}`).join(' / ')}. 복속 취락은 ${subCap(f)}곳까지 거느릴 수 있다.</p>${rows}<h4>형성의 길</h4>${paths}</details>`;
  },
  tab_civ(f) {
    const c = civOf(f), pct = x => Math.round(x * 100), sg = v => (v > 0 ? '+' : '') + v;
    const fxText = o => Object.entries(o || {}).filter(([k, v]) => v).map(([k, v]) => `${FX_NAMES[k] || k} ${v > 0 ? '+' : ''}${Math.abs(v) < 1 ? Math.round(v * 100) + '%' : v}`).join(', ');
    const attText = o => Object.entries(o || {}).map(([g, v]) => `<span class="${v > 0 ? 'pos' : 'neg'}">${SOC[g].name} ${sg(v)}</span>`).join(' ');
    // 1. 국가의 성격
    const pmax = Math.max(...Object.values(c.path), 1);
    let h = `<h3>국가 · ${esc(f.name)} <button class="btn sm" onclick="VIZ.civTree()">문명 계통도</button> <button class="btn sm" onclick="AV.open()">📜 연대기</button></h3>${this.demandPanel(f)}${this.formPanel(f)}
      <div class="civ-char">${c.char ? `<b>${PATHS[c.char].icon} ${PATHS[c.char].name}</b> <small>(뚜렷함 ${pct(c.charStr || 0)}%)</small><div class="small"><span class="pos">강점: ${PATHS[c.char].good}</span><br><span class="neg">한계: ${PATHS[c.char].bad}</span></div>` : '<b>뚜렷한 성격 없음</b><div class="small muted">여러 길이 비슷하게 섞여 있다. 한 길이 앞서면 성격이 생긴다.</div>'}</div>
      <div class="paths">${Object.entries(PATHS).map(([k, P]) => `<div class="kv"><span>${P.icon} ${P.name}</span><b>${Math.round(c.path[k])}</b></div>${bar(c.path[k], pmax, c.char === k ? 'gold' : '')}`).join('')}</div>
      <p class="small muted">성격은 고르는 것이 아니라 쌓인다: 농경지·농민(농경), 전쟁·승전·동원(군사), 교역·시장·포구·상인(교역), 제단·정당성·제례(제의). 해마다 5%씩 옅어지므로 방향을 바꾸면 성격도 바뀐다.</p>
      <div class="kv"><span>정당성</span><b>${Math.round(c.legit)}</b></div>${bar(c.legit)}
      <div class="kv"><span>중앙 통제력</span><b>${Math.round(c.central)}</b></div>${bar(c.central)}
      <div class="kv"><span>외래 문물</span><b>${Math.round(c.foreign)}</b></div>${bar(c.foreign)}
      <div class="kv"><span>행정 효율 (정책 효과 배율)</span><b>${pct(c.eff)}%</b></div>`;
    // 1b. 결속과 우두머리 (dynasty.js)
    { const R = rulerOf(f), ap = authorityParts(f), hl = Math.round(heirLegit(f)), coh = Math.round(cohOf(f));
      h += `<details class="civ" open><summary>결속과 우두머리</summary>
      <div class="kv"><span>결속</span><b class="${coh < 35 ? 'neg' : coh > 65 ? 'pos' : ''}">${coh}</b></div>${bar(coh)}
      ${(f.cohWhy || []).length ? `<ul class="why">${f.cohWhy.map(([t, v]) => `<li class="${v > 0 ? 'pos' : 'neg'}">${t} ${v > 0 ? '+' : ''}${v}</li>`).join('')}</ul>` : ''}
      <p class="small muted">결속은 건국기와 외적 앞에서 강하고, 오랜 평화·쌓인 재물·넓은 영토·다른 문화가 늘수록 약해진다. 번영할수록 결속이 풀린다.</p>
      <div class="kv"><span>우두머리</span><b>${esc(R.name)} · ${R.age}세 · 능력 ${R.abil} · 정당성 ${R.legit}</b></div>
      <div class="kv"><span>후계자 정당성</span><b class="${hl < 45 ? 'neg' : hl >= 65 ? 'pos' : ''}">${hl}${R.heir ? ' (책봉함)' : ''}</b></div>
      <div class="kv"><span>제도</span><b>${institutions(f).toFixed(1)} / 10</b></div>
      <div class="small">권위 = 우두머리 ${sg(ap.ruler)} · 결속 ${sg(ap.coh)} · 제도 ${sg(ap.inst)} · 단계 ${sg(ap.stage)}</div>
      ${f.crisis && G.year - f.crisis.y < 5 ? `<div class="small neg">최근 계승: ${esc(f.crisis.old)} → ${esc(R.name)}, 위기 ${Math.round(f.crisis.s * 100)}%</div>` : ''}
      <p class="small muted">우두머리가 늙으면 계승이 다가온다. 후계자 정당성이 낮고 제도(문자·기록·행정·성문법·중앙 사법·관료)가 얕을수록, 귀족·지방 유력자가 등을 돌렸을수록 계승이 흔들린다. 부계 직계 상속 법과 후계자 책봉이 계승을 다진다.</p>
      <button class="btn sm" ${R.heir ? 'disabled' : ''} onclick="UI.heir()">후계자 책봉 <small>영향력 ${25 + f.stage * 5} · 유력자 충성 −4</small></button>
      <button class="btn sm" ${f.used.tomb && G.year - f.used.tomb < 10 ? 'disabled' : ''} onclick="UI.tomb()" title="재물로 정당성·결속·위신을 산다 (10년에 한 번)">큰 무덤과 제례 <small>${costText(tombCost(f))}</small></button></details>`; }
    // 1c. 호족 (dynasty.js)
    if (!f.commandery) { const gs = gentryState(f), d = capDist(f), hs = gentryRegions(f).sort((a, b) => b.hj - a.hj);
      const risk = r => r.hj >= GENTRY.splitAt && gs.short > 0;
      h += `<details class="civ" open><summary>호족과 자리 <small>(호족 ${gs.hojok} · 자리 ${gs.seats}${gs.short ? ` · <span class="neg">부족 ${gs.short}</span>` : ''})</small></summary>
      <div class="small">자리 = 기본 ${gs.S.base} (1 + 단계 + 제도/2) · 정책 ${gs.S.pol} · 최근 정복지 ${gs.S.newLand} · 관직 확대 ${gs.S.offices}</div>
      ${hs.length ? `<table class="soc"><tr><th>취락</th><th>호족의 힘</th><th>도읍에서</th><th></th></tr>${hs.slice(0, 8).map(r => `<tr><td>${r.name}</td><td>${Math.round(r.hj)}</td><td>${d[r.id] == null ? '–' : d[r.id] + '칸'}${distTaxMul(r, f) < 1 ? ` <small class="neg">세금 ×${distTaxMul(r, f)}</small>` : ''}</td><td>${risk(r) ? '<span class="neg">이탈 위험</span>' : r.hj >= GENTRY.seatAt ? '자리 요구' : ''}</td></tr>`).join('')}</table>` : '<p class="small muted">아직 자리를 요구할 만한 호족이 없다.</p>'}
      <p class="small muted">도읍에서 멀수록(4칸·7칸), 통합이 덜 될수록 호족이 빨리 크고, 중앙 통제력·관리 파견이 누른다. 힘 ${GENTRY.seatAt} 이상인 호족은 자리를 요구한다. 자리가 모자라면 안정도가 떨어지고, 힘 ${GENTRY.splitAt} 이상인 호족은 계승 위기나 낮은 안정도(40 미만)를 틈타 이웃 칸을 데리고 떨어져 나간다. 정복한 땅은 20년 동안 자리를 하나씩 준다.</p>
      <div class="grid2b">${Object.entries(GENTRY_ACTS).map(([k, A]) => { const c = A.cost(f), b = A.ok && A.ok(f); return `<button class="btn sm" ${b || f.used['g_' + k] === G.year ? 'disabled' : ''} onclick="UI.gentry('${k}')" title="${esc(A.desc)}">${A.name}<small>${Object.keys(c).length ? costText(c) : A.desc.split('.')[0]}</small></button>`; }).join('')}</div></details>`; }
    if (G.splitOffer && G.factions[G.splitOffer.id] && G.factions[G.splitOffer.id].alive && G.year - G.splitOffer.y < 5) { const nf = G.factions[G.splitOffer.id];
      h += `<div class="civ"><b>${G.splitOffer.warlord ? '👑 자립한 장수의 나라' : '갈라져 나간'} ${esc(nf.name)}</b><p class="small">원한다면 이 나라를 버리고 ${G.splitOffer.warlord ? '반기를 든 장수의 편에 서서 ' : ''}${esc(nf.name)}을(를) 이어서 다스릴 수 있다 (${G.splitOffer.y + 5 > G.year ? `${yearStr(G.splitOffer.y + 5)}까지` : ''}).</p><button class="btn sm" onclick="UI.switchTo('${nf.id}')">${esc(nf.name)}(으)로 옮겨 다스리기</button></div>`; }
    // 2. 변화의 원인
    h += `<details class="civ" open><summary>왜 이렇게 되었나 — 상호작용</summary>${c.why && c.why.length ? `<ul class="why">${c.why.map(w => `<li>${w}</li>`).join('')}</ul>` : '<p class="small muted">아직 뚜렷한 흐름이 없다. 한 해가 지나면 원인이 보인다.</p>'}
      <div class="small">안정도 영향: 사회 ${sg(c.parts.society || 0)} · 정당성 ${sg(c.parts.legit || 0)} · 문화 ${sg(c.parts.culture || 0)} · 신앙 ${sg(c.parts.faith || 0)}</div></details>`;
    // 3. 사회
    h += `<details class="civ" open><summary>사회 구성</summary><table class="soc"><tr><th>집단</th><th>비중</th><th>목표</th><th>태도</th></tr>${SOC_KEYS.map(k => { const a = c.att[k] || 0, t = c.socTarget ? c.socTarget[k] : c.soc[k];
      return `<tr title="${SOC[k].desc} · 정치적 무게 ×${SOC[k].w}"><td>${SOC[k].name}</td><td>${pct(c.soc[k])}%</td><td class="${t > c.soc[k] + 0.005 ? 'pos' : t < c.soc[k] - 0.005 ? 'neg' : 'muted'}">${t > c.soc[k] + 0.005 ? '▲' : t < c.soc[k] - 0.005 ? '▼' : '–'}${pct(t)}%</td><td class="${a > 5 ? 'pos' : a < -5 ? 'neg' : ''}">${sg(a)}</td></tr>`; }).join('')}</table>
      <p class="small muted">비중은 해마다 목표 쪽으로 8%씩 움직인다. 목표는 농경지·공방·시장·기술·법·정책·전쟁 포로에서 나온다. 무게 있는 집단(귀족 ×4, 지방 유력자 ×3)의 태도가 −20 아래면 반발이 일어날 수 있다.</p></details>`;
    // 4. 법
    h += `<details class="civ"><summary>법과 제도 <small>(개정 영향력 ${lawCost(f)} · 진행 속도 ${lawSpeed(f)}/년)</small></summary>
      ${c.pending ? `<div class="prog"><span>개정 중: <b>${LAWS[c.pending.k].name} → ${LAWS[c.pending.k].opts[c.pending.o].name}</b> ${Math.round(c.pending.prog)}/100</span>${bar(c.pending.prog, 100)}<small class="muted">반대하는 집단의 무게만큼 느려진다</small></div>` : ''}
      ${Object.entries(LAWS).map(([k, L]) => `<div class="law"><b>${L.name}</b>${Object.entries(L.opts).map(([o, O]) => { const cur = c.laws[k] === o, b = cur ? null : lawBlock(f, k, o);
        return `<button class="lawopt ${cur ? 'on' : ''}" ${cur || b ? 'disabled' : ''} onclick="UI.law('${k}','${o}')" title="${esc(O.desc)}${O.hist ? ' · ' + esc(O.hist) : ''}"><b>${O.name}${cur ? ' ✔' : ''}</b><small>${O.desc}</small><small>${fxText(O.fx)}${O.central ? ` · 중앙 ${sg(O.central)}` : ''}${O.legit ? ` · 정당성 ${sg(O.legit)}` : ''}</small><small>${attText(O.att)}</small>${!cur && b ? `<small class="why">${b}</small>` : ''}</button>`; }).join('')}</div>`).join('')}</details>`;
    // 5. 정책
    const nPol = Object.keys(c.pol).length;
    h += `<details class="civ" open><summary>정책 <small>(${nPol}/${policySlots(f)} 슬롯 · 최소 ${POLICY_MIN_YEARS}년 유지)</small></summary>
      <p class="small muted">시행 중인 정책은 해마다 비용을 낸다. 효과는 행정 효율 ${pct(c.eff)}%만큼 나타난다. 슬롯 = 1 + 정치 단계/2 + 기록과 호적.</p>
      <div class="pols">${Object.entries(POLICY2).map(([k, P]) => { const on = !!c.pol[k], b = policyBlock(f, k);
        return `<button class="polopt ${on ? 'on' : ''}" ${b && !on ? 'disabled' : ''} ${on && b ? 'disabled' : ''} onclick="UI.pol('${k}')" title="${esc(P.desc)}"><b>${P.name}${on ? ` ✔ <small>${G.year - c.pol[k]}년째</small>` : ''}</b><small class="muted">${P.area} · 연 ${Object.keys(P.cost).length ? costText(P.cost) : '비용 없음'}</small><small>${P.desc}</small><small class="pos">${fxText(P.fx)}${P.central ? ` · 중앙 +${P.central}` : ''}${P.legit ? ` · 정당성 +${P.legit}` : ''}</small><small class="neg">부작용: ${P.side}</small><small>${attText(P.att)}</small>${b ? `<small class="why">${b}</small>` : on ? '<small class="why">눌러서 거두기</small>' : ''}</button>`; }).join('')}</div></details>`;
    // 6. 종교
    h += `<details class="civ"><summary>신앙과 국가 제례</summary>
      <div class="faithbar">${Object.keys(FAITHS).map(k => c.faith[k] > 0.005 ? `<i style="width:${c.faith[k] * 100}%;background:${FAITHS[k].color}" title="${faithName(k)} ${pct(c.faith[k])}%"></i>` : '').join('')}</div>
      ${Object.keys(FAITHS).map(k => { const b = cultBlock(f, k); return `<div class="kv"><span><i class="dot" style="background:${FAITHS[k].color}"></i>${faithName(k)} ${c.cult === k ? '<b class="gold-text">· 국가 제례</b>' : ''}</span><b>${pct(c.faith[k])}% ${c.cult !== k ? `<button class="btn xs" ${b ? `disabled title="${b}"` : ''} onclick="UI.cult('${k}')">제례로</button>` : ''}</b></div>`; }).join('')}
      <p class="small muted">국가 제례를 믿는 사람이 많을수록 정당성이 오른다. 믿는 이가 25%도 안 되는 신앙을 제례로 세우면 반발(안정도 −6, 5년)이 생긴다. 바꾸는 데 영향력 30, 10년에 한 번.</p></details>`;
    // 7. 문화
    const C = CULTURES[c.court];
    h += `<details class="civ"><summary>문화 — 지배 문화: ${C.name}</summary>
      ${Object.entries(CULT_EL).map(([k, n]) => `<div class="kv small"><span>${n}</span><b class="wrap">${C.el[k]}</b></div>`).join('')}
      <div class="kv"><span>다른 문화 인구</span><b>${pct(c.div || 0)}%</b></div><div class="kv"><span>문화 관용</span><b>${pct(c.tol || 0)}%</b></div>
      <p class="small muted">지배 문화는 통합도와 도로를 따라 천천히 번진다(동화 정책 ×2, 포용 정책 ×0.5). 옛 문화는 사라지지 않고 비중이 줄 뿐이다. 이주한 사람은 자기 문화를 가져간다. 지도 보기 '문화'에서 분포를 볼 수 있다.</p></details>`;
    // 8. 전통 (공명은 techview.js)
    h += this.civResBlock(f);
    const tr = Object.keys(c.trad);
    h += `<details class="civ" ${tr.length ? 'open' : ''}><summary>전통 (${tr.length})</summary>
      ${tr.map(k => `<div class="trad on"><b>${TRADITIONS[k].name}</b> <small>${yearStr(c.trad[k])} 형성</small><small>${TRADITIONS[k].desc}</small><small class="pos">${fxText(TRADITIONS[k].fx)}${TRADITIONS[k].legit ? ` · 정당성 +${TRADITIONS[k].legit}` : ''}</small></div>`).join('')}
      <h5>형성될 수 있는 전통</h5>${Object.entries(TRADITIONS).filter(([k]) => !c.trad[k]).map(([k, T]) => `<div class="trad"><b>${T.name}</b>${c.cnt[k] ? ` <small class="pos">${c.cnt[k]}/${T.years || 1}년</small>` : ''}<small class="muted">조건: ${T.why}</small></div>`).join('')}</details>`;
    // 9. 역사적 기억
    h += `<details class="civ" open><summary>역사적 기억 (${c.mem.length})</summary><div class="mem">${c.mem.slice().reverse().map(m => `<div class="m ${m.keep ? 'keep' : ''}"><small>${yearStr(m.y)}</small> <b>${m.title}</b>${m.legit ? ` <small class="${m.legit > 0 ? 'pos' : 'neg'}">정당성 ${sg(Math.round(m.legit * m.w * 10) / 10)}</small>` : ''}<div class="small">${m.text}</div></div>`).join('')}</div>
      <p class="small muted">기억은 정당성에 남는다. 전통·건국 신화는 오래 가고, 나머지는 해마다 조금씩 옅어진다.</p></details>`;
    return h;
  },
  tab_build(f) {
    const r = G.regions[this.sel];
    if (!r || r.owner !== f.id) return `<h3>건설</h3><p class="muted">지도에서 직접 지배하는 취락을 선택하세요.</p>${owned(f.id).map(x => `<button class="chip-btn" onclick="UI.click('${x.id}')">${x.name}</button>`).join('')}`;
    const rows = Object.entries(BUILDINGS).map(([k, B]) => {
      const lv = bl(r, k), q = r.queue.filter(x => x.k === k).length, m = buildCostMult(r, k), mx = maxLevel(f, k);
      let why = '';
      if (B.future) why = `향후 확장 (${STAGES[B.stage].name})`;
      else if (B.stage > f.stage) why = `${STAGES[B.stage].name} 단계 필요`;
      else if (B.tech && !hasTech(f, B.tech)) why = `기술: ${TECH_BY[B.tech].name}`;
      else if (B.coastal && !r.coastal) why = '바닷가 취락에서만';
      else if (lv + q >= mx) why = '최대 단계';
      else if (r.queue.length >= 2) why = '공사 슬롯 부족';
      else if (!canAfford(f, B.cost, m)) why = '자원 부족';
      const eff = B.eff[r.terrain];
      const effTag = eff && eff !== 1 ? `<em class="${eff > 1 ? 'pos' : 'neg'}">${TERRAIN[r.terrain].name} 효율 ×${eff}</em>` : '';
      return `<button class="bld ${why ? 'off' : ''} ${B.future ? 'future' : ''}" ${why ? 'disabled' : ''} onclick="UI.build('${k}')">
        <span class="bi">${B.icon}</span><span class="bt"><b>${B.name} <span class="lv">${lv}/${mx}${q ? ` (+${q} 공사중)` : ''}</span></b><small>${B.desc} ${effTag}</small>
        <small class="cost">${costText(B.cost, m)} · ${B.time}년 · 유지 ${B.upkeep}</small>${why ? `<small class="why">${why}</small>` : ''}</span></button>`;
    }).join('');
    return `<h3>건설 · ${r.name}</h3><div class="kv"><span>지형</span><b>${TERRAIN[r.terrain].name}</b></div>
      <div class="kv"><span>공사 중</span><b>${r.queue.map(q => `${BUILDINGS[q.k].name}(${q.left}년)`).join(', ') || '없음'}</b></div>
      <div class="kv"><span>올해 남은 노동력</span><b>${fmt(f.labor)}</b></div>${rows}`;
  },
  tab_economy(f) {
    const t = f.last;
    const row = (n, p, c, s) => `<tr><td>${n}</td><td class="pos">+${fmt(p, 1)}</td><td class="neg">${c ? '-' + fmt(c, 1) : ''}</td><td><b>${fmt(p - c, 1)}</b></td><td>${s}</td></tr>`;
    const tradeF = Object.keys(G.rel).filter(k => G.rel[k].trade && k.split('|').includes(f.id)).map(k => G.factions[k.split('|').find(x => x !== f.id)].name);
    const tieList = key => regionList().filter(r => r.ties[f.id] && r.ties[f.id][key] && !r.owner).map(r => r.name);
    return `<h3>경제</h3><table class="eco"><tr><th>자원</th><th>생산</th><th>소비</th><th>순</th><th>보유</th></tr>
      ${row('식량', t.food, t.cons + t.armyFood, fmt(f.stock.food) + '/' + fmt(t.storage))}
      ${row('재화', t.wealth + t.trade + t.tribIn, t.upkeep + t.armyWealth + t.admin + (t.elite || 0) + (t.hoard || 0), fmt(f.stock.wealth))}
      ${row('목재', t.wood, 0, fmt(f.stock.wood))}${row('석재', t.stone, 0, fmt(f.stock.stone))}${row('철', t.iron + fx(f, 'ironFlat') + (hasTech(f, 'iron') ? 1 : 0), 0, fmt(f.stock.iron))}
      ${row('노동력', t.labor, 0, fmt(f.labor))}</table>
      <div class="kv"><span>교역 수입</span><b>${fmt(t.trade, 1)}</b></div>
      <div class="kv"><span>공납·조공 수입</span><b>${fmt(t.tribIn, 1)}</b></div>
      <div class="kv"><span>시설 유지비</span><b>${fmt(t.upkeep, 1)}</b></div>
      <div class="kv"><span>군대 유지 (재화 · 식량)</span><b>${fmt(t.armyWealth, 1)} · ${fmt(t.armyFood, 1)}</b></div>
      <div class="kv"><span>행정 비용 (직할 ${f.regionsN}/${adminCap(f)})</span><b class="${t.admin > 3 ? 'neg' : ''}">${fmt(t.admin, 1)}</b></div>
      <div class="kv" title="단계·호족·귀족이 늘수록 거둔 재화에서 지배층이 쓰는 몫이 커진다"><span>지배층 소비 (${Math.round(eliteShare(f) * 100)}%)</span><b>${fmt(t.elite || 0, 1)}</b></div>
      <div class="kv" title="재화 ${ECO.hoardAt}을 넘게 쌓으면 넘는 몫의 ${Math.round(ECO.hoard * 100)}%가 해마다 사치·선물로 흩어진다"><span>쌓인 재물의 흩어짐</span><b>${fmt(t.hoard || 0, 1)}</b></div>
      <div class="kv"><span>연구 / 영향력 (연)</span><b>${fmt(t.rp, 1)} / ${fmt(t.inf, 1)}</b></div>
      <div class="kv"><span>생산 배율 (안정도)</span><b>×${prodMul(f).toFixed(2)}</b></div>
      <h4>교역</h4><p class="small">세력: ${tradeF.map(esc).join(', ') || '없음'}<br>취락: ${tieList('trade').join(', ') || '없음'}</p>
      <h4>공납을 바치는 곳</h4><p class="small">복속 취락: ${subjects(f.id).map(r => r.name).join(', ') || '없음'}<br>조공 취락: ${tieList('tribute').join(', ') || '없음'}<br>조공 세력: ${tributariesOf(f.id).map(x => esc(G.factions[x].name)).join(', ') || '없음'}</p>
      <h4>직할지 현황</h4><table class="eco small"><tr><th>취락</th><th>인구</th><th>식량</th><th>재화</th><th>통합</th></tr>${owned(f.id).map(r => { const p = regionProd(r, f); return `<tr onclick="UI.click('${r.id}')"><td>${r.name}</td><td>${fmt(r.pop)}</td><td>${fmt(p.food - p.cons, 1)}</td><td>${fmt(p.wealth, 1)}</td><td>${fmt(r.integ)}%</td></tr>`; }).join('')}</table>`;
  },
  armyCard(a, full) {
    const f = G.factions[a.fid], r = G.regions[a.loc];
    const sel = a.id === this.selArmy;
    return `<div class="acard ${sel ? 'on' : ''}" onclick="UI.selectArmy('${a.id}')">
      <div class="ahead"><b>${esc(a.name)}</b><span>${r.name}${a.dest ? ` → <b>${G.regions[a.dest].name}</b> (${etaText(a, a.path)})` : ''}</span></div>
      <div class="small">${unitsText(a.units)} <b>(${fmt(armySize(a))})</b></div>
      <div class="ameters"><span>사기 ${Math.round(a.morale)}</span>${bar(a.morale, 100, a.morale < 30 ? 'low' : '')}<span>보급 ${Math.round(a.supply)}</span>${bar(a.supply, 100, a.supply < 30 ? 'low' : 'sup')}<span title="병사가 장수를 따르는 정도. 높으면 사기 상한 +${Math.round(bondOf(a) / 10)}, 패주가 줄지만 장수가 이탈하면 그만큼 함께 떠난다">유대 ${bondOf(a)}</span>${bar(bondOf(a), 100, bondOf(a) >= BOND_LOYAL ? 'low' : '')}</div>
      ${(() => { const c = cmdOf(a); if (!c || a.fid !== G.player) return ''; const risk = c.loyalty < 40 && bondOf(a) >= BOND_LOYAL; return bondOf(a) >= BOND_LOYAL || c.loyalty < 30 ? `<div class="small ${risk || c.loyalty < 20 ? 'neg' : 'muted'}">${risk ? '⚠ ' : ''}${bondText(a)}${c.loyalty < 20 ? ` — 충성 ${Math.round(c.loyalty)}: 해마다 15% 확률로 이탈, 병사 ${Math.round(clamp(0.3 + bondOf(a) / 100, 0.3, 1) * 100)}%가 따라간다` : ''}</div>` : ''; })()}
      ${(() => { const c = cmdOf(a), w = a.fid === G.player && warlordRisk(c, a); if (!w || w.n < 3) return ''; const ready = warlordReady(c, a);
        return `<div class="small ${ready || w.near ? 'neg' : 'warn-text'}">👑 ${ready ? `자립 직전 — 해마다 ${Math.round(WARLORD.p * 100)}% 확률로 ${esc(c.name)}이(가) 이 군대로 나라를 세운다` : '자립의 조짐'}: ${w.parts.map(p => p.ok ? `<b>${p.t}</b>` : `<span class="muted">${p.t}</span>`).join(' · ')}. 하사품으로 달래거나 지휘관을 소환해 막을 수 있다.</div>`; })()}
      ${(() => { const c = cmdOf(a); return c ? `<div class="small cmdline">🎖 <b>${esc(c.name)}</b> 무용 ${c.mu} · 전술 ${c.tac} · 기동 ${c.mob} · ${CPERS[c.pers].name} · 야망 ${ambOf(c)} · <span class="${c.loyalty < 40 ? 'neg' : ''}">충성 ${Math.round(c.loyalty)}</span> <small class="muted">(${c.age}세, ${c.wins}승 ${c.losses}패, 공적 ${c.merit || 0}${c.fief && G.regions[c.fief] ? `, 봉토 ${G.regions[c.fief].name}` : ''})</small></div>` : '<div class="small neg">지휘관 없음 — 전투력 ×0.85, 전술 무작위</div>'; })()}
      ${a.sup ? `<div class="small muted">보급선 ${a.sup.line}% · 현지 조달 ${a.sup.forage}% · 계절 변화 <span class="${a.sup.d < 0 ? 'neg' : 'pos'}">${a.sup.d > 0 ? '+' : ''}${a.sup.d}</span></div>` : ''}
      <div class="small muted">이동력 ${maxMp(a)}/년 · 숙련 ${Math.round(a.exp || 0)} · 피로 ${Math.round(a.fatigue || 0)}${a.fight ? ' · <b class="warn-text">⚔ 전투 중 (이동 불가)</b>' : ''}${a.zoc && a.path.length ? ` · <span class="warn-text">적 통제 지역(${esc(a.zoc)} 인접)에서 정지</span>` : ''}</div>
      ${a.order ? `<div class="small orderline"><b>${orderText(a.order)}</b>${a.thought ? ` <span class="muted">— ${esc(a.thought)}</span>` : ''}</div>` : ''}
      ${a.courier ? `<div class="small courier">${esc(courierText(a))}</div>` : ''}
      ${a.levyOf ? `<div class="small muted">복속 취락 ${esc(G.regions[a.levyOf].name)}의 동원군 — 사기 상한 ${LEVY_MORALE}, 그 취락 호감이 −10 아래면 흩어진다</div>` : ''}
      ${full && sel ? `<div class="row lat" onclick="event.stopPropagation()"><span class="small muted">재량</span>${Object.keys(LATITUDE).map(k => `<button class="btn xs ${latOf(a) === k ? 'primary' : ''}" title="${LATITUDE[k].desc}" onclick="UI.latitude('${a.id}','${k}')">${LATITUDE[k].name}</button>`).join('')}${courierDelay(a) ? `<span class="small muted">· 수도에서 멀어 명령이 ${courierDelay(a)}계절 늦게 닿는다</span>` : ''}</div>
      <div class="row orders" onclick="event.stopPropagation()">
        ${Object.keys(ORDERS).map(k => { const O = ORDERS[k], on = this.pendingOrder && this.pendingOrder.aid === a.id && this.pendingOrder.type === k; return `<button class="btn xs ${on ? 'primary' : ''} ${O.off ? 'off' : ''}" ${O.off ? 'disabled' : ''} title="${O.off ? 'C단계 예정 — ' : ''}${O.desc}" onclick="UI.order('${a.id}','${k}')">${O.icon} ${O.name}${O.off ? ' (C단계 예정)' : ''}</button>`; }).join('')}
        ${a.order ? `<button class="btn xs" onclick="UI.clearOrd('${a.id}')">명령 해제</button>` : ''}</div>
      <div class="row" onclick="event.stopPropagation()">
        ${a.dest ? `<button class="btn xs" onclick="UI.stopArmy('${a.id}')">정지</button>` : ''}
        <button class="btn xs" onclick="UI.split('${a.id}')">분할</button><button class="btn xs" onclick="UI.merge('${a.id}')">합치기</button>
        ${cmdOf(a) ? `<button class="btn xs" onclick="UI.reward('${a.id}')" title="재화 20: 충성 +15">하사품</button><button class="btn xs" onclick="UI.recall('${a.id}')" title="지휘관을 도읍으로 불러들인다. 자립은 막지만 충성 −8, 새 지휘관과의 유대는 낮게 시작">소환</button>` : `<button class="btn xs" onclick="UI.general('${a.id}')">지휘관 임명</button>`}
        <button class="btn xs danger" onclick="UI.disband('${a.id}')">해산</button></div>` : ''}</div>`;
  },
  tab_military(f) {
    const r = G.regions[this.sel], own = r && r.owner === f.id;
    const wars = warsOf(f.id);
    const mine = armiesOf(f.id);
    const unitRow = u => { const U = UNITS[u], lock = U.tech && !hasTech(f, U.tech); return `<div class="unit ${lock ? 'off' : ''}"><b>${U.name}</b><small>공${U.atk} 방${U.def} · 100명당 ${costText(U.cost)}${U.note ? ' · ' + U.note : ''}</small>${lock ? `<small class="why">기술: ${TECH_BY[U.tech].name}</small>` : `<span><button class="btn xs" onclick="UI.recruit('${u}',100)">+100</button><button class="btn xs" onclick="UI.recruit('${u}',300)">+300</button></span>`}</div>`; };
    const battles = G.battles.filter(b => b.att.fid === f.id || b.def.fid === f.id).slice(0, 8);
    return `<h3>군사</h3>
      <div class="kv"><span>총 병력 (군대)</span><b>${fmt(f.troops)}명 · ${mine.length}개 군</b></div>
      <div class="kv"><span>수비대 (취락 주둔 민병)</span><b>${fmt(f.garrisonN)}명</b></div>
      <div class="kv"><span>공격 / 방어 기술 보정</span><b>${pct(1 + fx(f, 'atk'))} / ${pct(1 + fx(f, 'def'))}</b></div>
      <div class="kv"><span>사기 상한 (군대마다 유대에 따라 +0~10)</span><b>${fmt(moraleCap(f))}</b></div>
      <h4>군대 <small class="muted">— 선택한 뒤 지도를 클릭하면 직접 이동, 명령 버튼을 누르면 지휘관에게 위임</small> ${mine.length ? `<button class="btn xs danger" onclick="UI.haltAll()">전군 정지</button>` : ''}</h4>
      ${mine.length ? mine.map(a => this.armyCard(a, true)).join('') : '<p class="muted small">군대가 없습니다. 직할 취락에서 병력을 모집하세요.</p>'}
      ${(() => { const sk = strategicKeys(f.id), keep = Object.keys(sk).filter(k => sk[k].must).sort((a, b) => sk[b].score - sk[a].score);
        const brs = wars.flatMap(e => breachTargets(f.id, e).map(b => ({ ...b, e }))).sort((a, b) => b.score - a.score).slice(0, 6);
        const cut = [...cutSet(f.id)].map(k => G.regions[k].name);
        const row = (rid, why, cls, extra) => `<button class="srow ${cls}" onclick="UI.click('${rid}')"><b>${G.regions[rid].name}</b>${extra || ''}<small>${esc(strategicText(why))}</small></button>`;
        return `<h4>필수 방어지 <small class="muted">— 곡창·보급 결절·관문·자원지</small></h4>${keep.length ? keep.map(k => row(k, sk[k].why, 'keep', armiesOf(f.id).some(a => a.loc === k || (a.order && a.order.target === k)) ? ' <span class="pos small">수비군 있음</span>' : ' <span class="neg small">수비군 없음</span>')).join('') : '<p class="muted small">아직 없습니다.</p>'}
          ${cut.length ? `<p class="neg small">⚠ 고립된 우리 땅: ${cut.join(', ')} — 중심지와의 길이 끊겨 생산 ×0.6, 보급 약화</p>` : ''}
          ${wars.length ? `<h4>돌파 요충지 <small class="muted">— 전쟁 상대의 필수 방어지</small></h4>${brs.length ? brs.map(b => row(b.rid, b.why, 'breach', ` <small class="muted">${esc(G.factions[b.e].name)}</small>`)).join('') : '<p class="muted small">없음</p>'}` : ''}`; })()}
      <h4>모집: ${r ? r.name : '-'}</h4>
      ${own ? `<div class="kv"><span>올해 동원 가능</span><b>${fmt(levyLeft(f, r))}명 (인구의 ${Math.round((STAGES[f.stage].levy + fx(f, 'levy')) * 100)}%)</b></div>
        <p class="small muted">모집한 병력은 ${this.selArmy && G.armies[this.selArmy] && G.armies[this.selArmy].loc === r.id ? '선택한 군대' : '이 지역의 군대(없으면 새 군대)'}에 편성됩니다.</p>
        ${['inf', 'arc', 'cav'].map(unitRow).join('')}` : '<p class="muted small">직접 지배하는 취락을 선택하면 병력을 모집할 수 있습니다.</p>'}
      <h4>전쟁</h4>${wars.length ? wars.map(w => `<div class="war-row">${flagHTML(G.factions[w], 18)} ${esc(G.factions[w].name)} <small class="muted">${fmt(G.factions[w].troops)}명</small> <button class="btn xs" onclick="UI.setDip('${w}')">외교</button></div>`).join('') : '<p class="muted small">전쟁 중인 세력 없음</p>'}
      <h4>최근 전투</h4>${battles.length ? battles.map(b => `<button class="brow ${(b.attWin === (b.att.fid === f.id)) ? 'win' : 'lose'}" onclick="UI.showBattle('${b.id}')">${yearStr(b.year)} ${esc(b.region)} <small>${esc(b.att.name)} vs ${esc(b.def.name)}</small></button>`).join('') : '<p class="muted small">없음</p>'}
      <p class="muted small">원정 중인 군대는 지형에 따라 보급이 줄어듭니다. 보급 25 미만이면 병력이 줄고 사기가 떨어지며, 식량이 바닥나면 모든 군대의 보급이 무너집니다.</p>`;
  },
  tab_diplomacy(f) {
    const ns = neighborsOf(f.id);
    const known = Object.values(G.factions).filter(x => x.alive && x.id !== f.id).sort((a, b) => (ns.includes(b.id) - ns.includes(a.id)) || b.power - a.power);
    if (!this.dipTarget || !G.factions[this.dipTarget] || !G.factions[this.dipTarget].alive || this.dipTarget === f.id) this.dipTarget = ns[0] || null;
    const t = this.dipTarget ? G.factions[this.dipTarget] : null;
    let card = '<p class="muted">대상 세력을 선택하세요.</p>';
    if (t) {
      const r = rel(f.id, t.id), ratio = powerRatio(f.id, t.id);
      const status = [r.war ? '<span class="tag war">전쟁</span>' : '', r.trade ? '<span class="tag">교역</span>' : '', r.access ? '<span class="tag">통행</span>' : '', r.alliance ? '<span class="tag">동맹</span>' : '', r.marriage ? '<span class="tag">혼인</span>' : '',
        r.tribute === t.id ? '<span class="tag gold">조공국</span>' : '', r.tribute === f.id ? '<span class="tag">우리가 조공</span>' : '', r.vassal === t.id ? '<span class="tag gold">속국</span>' : '', r.vassal === f.id ? '<span class="tag war">우리가 속국</span>' : '', r.truce > G.year ? `<span class="tag">휴전~${yearStr(r.truce)}</span>` : '', r.seal ? '<span class="tag gold">인수</span>' : ''].join('');
      const acts = ['envoy', 'trade', 'access', 'alliance', 'marriage', 'demandTribute', 'offerTribute', 'vassalize', 'annex', 'war', 'peace', 'surrender'];
      card = `<div class="dcard"><div class="dhead">${flagHTML(t, 30)}<div><b>${esc(t.name)}</b><small>${PERS[t.personality]} · ${STAGES[t.stage].name}</small></div></div>
        <div class="kv"><span>호감도</span><b class="${r.op < 0 ? 'neg' : 'pos'}">${fmt(r.op)}</b></div>
        <div class="kv"><span>직할 · 복속 · 인구</span><b>${t.regionsN} · ${t.subsN} · ${fmt(totalPop(t))}</b></div>
        <div class="kv"><span>군사력 (우리 대비)</span><b>${fmt(t.power)} (×${(1 / ratio).toFixed(2)})</b></div>
        ${t.commandery ? `<div class="kv" title="본국(한)의 정세. 높으면 낙랑에 재화와 병력이 들어오고, 낮으면 먼 땅을 버리거나 군 안에서 반란이 난다"><span>중원의 정세</span><b>${fmt(G.han || 0)} · ${hanText()}</b></div>${t.hanSup ? `<div class="kv"><span>본국 지원 (지난해)</span><b>재화 ${fmt(t.hanSup.w, 1)} · 병력 ${fmt(t.hanSup.n)}</b></div>` : ''}` : ''}
        <div class="tags">${status || '<span class="muted small">관계 없음</span>'}</div>
        <div class="dacts">${acts.map(a => { const b = diploBlock(f.id, t.id, a); const inf = a === 'annex' ? annexCost(t.id) : DIPLO[a].inf; if (['peace', 'surrender'].includes(a) && !r.war) return ''; if (a === 'war' && r.war) return '';
          return `<button class="btn sm ${a === 'war' ? 'danger' : ''}" ${b ? 'disabled' : ''} title="${b || ''}" onclick="UI.diplo('${a}')">${DIPLO[a].name}<small>${b ? b : `영향력 ${inf}${DIPLO[a].cost ? ' · 재화 ' + DIPLO[a].cost.wealth : ''}`}</small></button>`; }).join('')}</div></div>`;
    }
    const myTies = regionList().filter(r => !r.owner && (r.ties[f.id] && Object.values(r.ties[f.id]).some(Boolean) || r.subOf === f.id || sphereOf(r) === f.id));
    return `<h3>외교</h3>
      <p class="small muted">주변 <b>독립 취락</b>과의 관계(교역·혼인·보호·조공·복속)는 지도에서 취락을 선택해 오른쪽 패널에서 진행합니다.</p>
      <h4>우리와 관계 맺은 취락</h4>${myTies.length ? myTies.map(r => `<button class="frow" onclick="UI.click('${r.id}')"><span class="swatch" style="background:${r.subOf === f.id ? f.color : '#c9b98a'};width:12px;height:8px"></span><span>${r.name}</span><small>${r.subOf === f.id ? '복속' : Object.entries(r.ties[f.id] || {}).filter(([, v]) => v).map(([k]) => ({ trade: '교역', marriage: '혼인', protect: '보호', tribute: '조공' }[k])).join('·') || '영향권'}</small><em>${fmt(r.infl[f.id] || 0)}</em></button>`).join('') : '<p class="muted small">없음</p>'}
      <h4>세력 외교</h4>${card}<h4>세력 목록</h4><div class="flist">${known.slice(0, 40).map(x => { const r = rel(f.id, x.id); return `<button class="frow ${x.id === this.dipTarget ? 'on' : ''}" onclick="UI.setDip('${x.id}')">${flagHTML(x, 16)}<span>${esc(x.name)}</span><small>${ns.includes(x.id) ? '인접 · ' : ''}${x.regionsN}+${x.subsN}</small><em class="${r.war ? 'neg' : r.op < 0 ? 'neg' : 'pos'}">${r.war ? '전쟁' : fmt(r.op)}</em></button>`; }).join('')}</div>`;
  },
  tab_tech(f) {
    const cur = f.research.cur && TECH_BY[f.research.cur];
    const why = t => ({ done: '습득', future: '향후 확장', stage: `${STAGES[t.stage].name} 필요`, req: '선행: ' + t.req.filter(x => !hasTech(f, x)).map(x => TECH_BY[x].name).join(', '), cond: '조건: ' + techCond(f, t), open: techCost(f, t) < t.cost ? `${techCost(f, t)} RP (교류로 할인, 원래 ${t.cost})` : `${t.cost} RP` }[techState(f, t)]);
    return `<h3>기술 <button class="btn sm" onclick="VIZ.techTree()">기술 계통도</button></h3><div class="kv"><span>보유 기술</span><b>${f.techs.length} / ${TECHS.filter(t => !t.future).length}</b></div>${typeof techCapacity === 'function' ? (() => { const p = capacityParts(f), cap = techCapacity(f), m = capMul(f); return `<div class="kv" title="사회가 받아들일 수 있는 앎의 한도 = 기본 ${p.base} + 정치 단계 ${p.stage.toFixed(1)} + 장인·상인·관리 ${p.spec.toFixed(1)} + 인구 ${p.pop.toFixed(1)} + 생산 시설 ${p.prod.toFixed(1)} + 외래 문물 ${p.foreign.toFixed(1)} + 교역 ${p.trade.toFixed(1)} + 안정 ${p.stab} + 앞선 이웃 ${p.rival}. 지역 기술은 세지 않는다. 한도를 넘으면 배우기가 몹시 비싸고, 크게 넘긴 채 몇 해가 지나면 앎 하나가 이어지지 못한다."><span>수용 능력</span><b class="${p.mine >= cap ? 'warn-text' : ''}">${p.mine} / ${cap.toFixed(1)}${m > 1 ? ` · 비용 ×${m.toFixed(1)}` : ''}</b></div>`; })() : ''}<div class="kv"><span>연구 속도</span><b>${fmt(f.last.rp, 1)}/년</b></div>
      ${cur ? `<div class="prog"><span>연구 중: <b>${cur.name}${this.techVarLabel(f, cur) ? ` — ${this.techVarLabel(f, cur)}` : ''}</b> (${fmt(f.research.prog)}/${techCost(f, cur)}, 약 ${Math.max(1, Math.ceil((techCost(f, cur) - f.research.prog) / Math.max(0.1, f.last.rp)))}년)</span>${bar(f.research.prog, techCost(f, cur))}</div>` : '<p class="warn-text small">연구 중인 기술이 없습니다. 연구 포인트가 낭비됩니다!</p>'}
      ${this.techCivBlock(f)}
      ${Object.entries(TECH_BRANCHES).map(([br, bn]) => `<h4>${bn}</h4>` + TECHS.filter(t => t.br === br).map(t => { const s = techState(f, t); return `<button class="tech ${s} ${f.research.cur === t.id ? 'on' : ''}" ${s === 'open' ? '' : 'disabled'} onclick="UI.techPick('${t.id}')"><b>${t.name}${TECH_ROUTES[t.id] ? ' ◇' : ''}${this.techVarLabel(f, t) ? ` <small class="pos">· ${this.techVarLabel(f, t)}</small>` : ''}</b><small>${t.desc}</small><span>${why(t)}</span>${this.techCivTag(f, t)}</button>`; }).join('')).join('')}`;
  },
  renderRight() {
    const r = G.regions[this.sel];
    if (!r) { $('#right').innerHTML = ''; return; }
    const play = this.mode === 'play', st = statusOf(r), f = st.fid ? G.factions[st.fid] : null, T = TERRAIN[r.terrain];
    const p = regionProd(r, r.owner ? G.factions[r.owner] : null);
    const stat = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    const N = NATURE.region[r.id], passes = GEO.adj[r.id].filter(n => NATURE.passEdge[r.id + '|' + n]).map(n => G.regions[n].name);
    const rivers = GEO.adj[r.id].filter(n => GEO.riverEdge[r.id + '|' + n]).map(n => `${GEO.riverEdge[r.id + '|' + n]}(${G.regions[n].name})`);
    const inflRows = Object.entries(r.infl).filter(([k, v]) => G.factions[k] && G.factions[k].alive && v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const here = armiesAt(r.id);
    let html = `<div class="rhead"><h2>${r.name}</h2><span class="pol">${r.wild ? '' : esc(r.polity)}</span><span class="cls">${settlementClass(r)}</span></div>
      <div class="status s-${st.k}">${f ? flagHTML(f, 20) : ''} <b>${statusText(st)}</b>${f && st.k === 'direct' && f.capital === r.id ? ' · 중심 취락' : ''}${r.colonize ? ` · ${G.factions[r.colonize.fid].name} 개척 중(${r.colonize.left}년)` : ''}</div>${f && f.commandery ? `<div class="small" title="본국(한)의 정세. 높으면 낙랑에 재화와 병력이 들어오고, 낮으면 먼 땅을 버리거나 군 안에서 반란이 난다">중원의 정세 <b>${fmt(G.han || 0)}</b> · ${hanText()}${cmdFar(f, r) ? ' · <span class="neg">치소에서 먼 땅 (유지비↑·통합 느림)</span>' : ''}</div>` : ''}${r.id === 'liaoyang' && !r.owner ? `<div class="small">한(漢)의 요동군 · 중원의 정세 <b>${fmt(G.han || 0)}</b>${(G.han || 0) >= NORTH.liaoHan ? ' — 지금은 굽히지 않는다' : ' — 본국이 흔들려 틈이 생겼다'}</div>` : ''}
      ${(() => { if (!isFree(r)) return ''; const fol = followersOf(r), ld = r.lead && isChief(G.regions[r.lead]) ? G.regions[r.lead] : null, ct = contestOf(r), parts = [];
        if (fol.length) parts.push(`🚩 <b>유력 취락</b> (${r.chief != null ? yearStr(r.chief) + '부터' : ''}) — 따르는 취락 ${fol.map(x => `<a href="#" onclick="UI.click('${x.id}');return false">${esc(x.name)}</a>`).join(', ')}. 공격받으면 이들이 수비대의 ${Math.round(LEAD_AID * 100)}%를 보내고, 이 취락이 복속하면 이들의 호감이 오른다.`);
        if (ld) parts.push(`<a href="#" onclick="UI.click('${ld.id}');return false">${esc(ld.name)}</a>을(를) 따르는 취락 — 맹주가 공격받으면 수비대 일부를 보낸다.`);
        if (ct) parts.push(`⚔ <b>경합 지대</b> — ${esc(G.factions[ct[0]].name)} ${Math.round(ct[2])} · ${esc(G.factions[ct[1]].name)} ${Math.round(ct[3])}`);
        return parts.length ? `<div class="leadbox small">${parts.join('<br>')}</div>` : ''; })()}
      <div class="terrain"><b>${T.name}</b>${r.iron ? ' · <b class="iron">철산지</b>' : ''} — ${T.desc}
        <div class="chips"><span>이동 ${T.move}</span><span class="${T.atk < 1 ? 'neg' : ''}">공격 ×${T.atk}</span><span class="${T.def > 1 ? 'pos' : 'neg'}">방어 ×${T.def}</span><span>식량 ×${T.food}</span>${T.cav !== 1 ? `<span class="${T.cav > 1 ? 'pos' : 'neg'}">기병 ×${T.cav}</span>` : ''}</div>
        ${rivers.length ? `<div class="small rv">〰 강 경계 (도하 공격 ×${RIVER_CROSS}): ${rivers.join(', ')}</div>` : ''}
        ${passes.length ? `<div class="small rv">⛰ 고개 (이동 +1, 넘어 공격 ×${PASS_ATK}): ${passes.join(', ')}</div>` : ''}
        ${r.wild ? '' : `<div class="small rv">🏺 문화: ${cultureMixText(r)}</div>`}
        <div class="chips nat"><span>${CLIMATES[N.climate].name} (식량 ×${CLIMATES[N.climate].food})</span>${N.watershed ? `<span class="pos">${N.watershed} 수계</span>` : '<span>수계 밖</span>'}${N.basin ? '<span class="pos">분지 (방어 ×1.1, 수용력↑)</span>' : ''}</div>${zoneBarHTML(r.id)}</div>`;
    { const pv = provinceOf(r.id), ps = provinceStats(pv.id), links = provinceLinks(pv.id).slice(0, 4);
      const hcol = k => k === 'indep' ? '#8a7c66' : G.factions[k] ? G.factions[k].color : '#555', hname = k => k === 'indep' ? '독립 취락' : G.factions[k] ? G.factions[k].name : '?';
      const cname = id => G.regions[id].polity || G.regions[id].name;
      html += `<h4>지역 · ${esc(pv.name)} <small class="muted">${PROVINCE_KINDS[pv.kind]} · ${pv.cells.length}칸</small></h4>
        <div class="prov">
          <div class="small">${esc(ps.hegeText)}${ps.center ? ` · 중심 취락 <b>${esc(cname(ps.center))}</b>${ps.cocenter ? `·<b>${esc(cname(ps.cocenter))}</b> (공동)` : ''}` : ' · 중심 취락 없음'}</div>
          ${ps.pop ? `<div class="hege">${ps.hege.map(h => `<i style="width:${(h.v * 100).toFixed(1)}%;background:${hcol(h.k)}" title="${esc(hname(h.k))} ${Math.round(h.v * 100)}%"></i>`).join('')}</div>
          <div class="small muted">${ps.hege.slice(0, 3).map(h => `${esc(hname(h.k))} ${Math.round(h.v * 100)}%`).join(' · ')}</div>` : ''}
          <div class="chips nat"><span>인구 ${fmt(ps.pop)}</span><span>취락 ${ps.settled}곳 · 마을 ${ps.vil}곳</span><span>빈 땅 ${ps.wild}칸</span><span>농지 ${Math.round(ps.farm * 100)}% · 산림 ${Math.round(ps.forest * 100)}%</span><span>식량 ${fmt(ps.food)}</span></div>
          ${ps.settles.length ? `<div class="setl">${ps.settles.slice(0, 6).map(x => `<span>${x.village ? '·' : '◉'} ${esc(x.name)}${x.rid === r.id ? ' <small class="muted">(여기)</small>' : ''}</span><span>${fmt(x.pop)}명</span>`).join('')}${ps.settles.length > 6 ? `<span class="muted">외 ${ps.settles.length - 6}곳</span><span></span>` : ''}</div>` : ''}
          ${(() => { const ch = provinceCenterHistory(pv.id), dr = provinceDrift(pv.id), H = (G.phist && G.phist[pv.id]) || [];
            const nm = id => esc(G.regions[id].polity || G.regions[id].name);
            const cols = H.slice(-20).map(e => `<span title="${yearStr(e[0])}: ${e[5].map(h => (h[0] === 'indep' ? '독립 취락' : (G.factions[h[0]] ? G.factions[h[0]].name : '사라진 세력')) + ' ' + h[1] + '%').join(', ')} · 인구 ${fmt(e[3] * 100)}">${e[5].map(h => `<i style="height:${h[1]}%;background:${h[0] === 'indep' ? '#8a7c66' : G.factions[h[0]] ? G.factions[h[0]].color : '#555'}"></i>`).join('')}</span>`).join('');
            return `<div class="phist">${ch.length ? `<div class="small"><b>중심 취락 변천</b> ${ch.map((x, i) => `${nm(x.c)} <small class="muted">(${yearStr(x.from)}${i === ch.length - 1 ? '~' : x.to !== x.from ? '~' + yearStr(x.to) : ''})</small>`).join(' → ')}</div>` : ''}
              ${dr ? `<div class="small muted">${esc(dr.text)}</div>` : ''}
              ${H.length >= 2 ? `<div class="small muted">패권 변화 (10년마다)</div><div class="hcols">${cols}</div>` : '<div class="small muted">10년마다 지역의 변화가 기록된다.</div>'}</div>`; })()}
          ${links.length ? `<div class="small muted">이웃 지역: ${links.map(l => `<a href="#" onclick="UI.click('${PROV_BY[l.q].cells.find(c => !G.regions[c].wild) || PROV_BY[l.q].cells[0]}');return false">${esc(PROV_BY[l.q].name)}</a> (${l.text})`).join(', ')}</div>` : ''}
        </div>`; }
    { const L = landOf(r), sl = play ? supplyLineAt(G.player, r.id) : 0;
      const mine = play ? strategicKeys(G.player)[r.id] : null, c = ctlOf(r), foe = play && c && c !== G.player ? strategicKeys(c)[r.id] : null;
      html += `<h4>토지와 보급</h4><div class="landbar">${LAND_KEYS.map(k => `<i style="width:${(L[k] * 100).toFixed(1)}%;background:${LAND_COLORS[k]}" title="${LAND_NAMES[k]} ${Math.round(L[k] * 100)}%"></i>`).join('')}</div>
        <div class="chips land">${LAND_KEYS.map(k => `<span>${LAND_NAMES[k]} ${Math.round(L[k] * 100)}%</span>`).join('')}</div>
        <div class="chips nat"><span class="${L.soil < 55 ? 'neg' : ''}">지력 ${Math.round(L.soil)}${L.soil < L.base - 5 ? ` (본래 ${Math.round(L.base)}, 회복 중)` : ''}</span><span>농지 상한 ${Math.round(landMax(r) * 100)}%</span><span>교역 결절 ${Math.round(hubOf(r.id) * 100)}</span><span>현지 조달 ${fmt(forageCap(r.id, 1))}명(여름)·${fmt(forageCap(r.id, 3))}명(겨울)</span>
        ${play ? `<span class="${sl > 0 ? 'pos' : ''}">우리 보급선 ${sl > 0 ? Math.round(sl * 100) + '%' : '닿지 않음'}</span>` : ''}${r.owner && isCut(r) ? '<span class="neg">고립 (생산 ×0.6)</span>' : ''}</div>
        ${(() => { const W = waterText(r), sc = soilScar(r); return `<div class="chips nat water"><span class="w-${W.k}">${W.k === 'flood' ? '🌊' : W.k === 'drought' ? '☀' : '💧'} 올해의 물: ${esc(W.text)}</span>${W.eff.map(e => `<span class="${/×0|조달|이주|\+0\.5|줄어/.test(e) ? 'neg' : 'pos'}">${e}</span>`).join('')}${r.harvestHit === G.turn - 1 ? `<span class="neg">🔥 지난 가을걷이를 적군이 망침 (식량 −${Math.round(HARVEST_HIT * 100)}%)</span>` : ''}${sc >= 3 ? `<span class="neg">땅의 상처: 지력 −${Math.round(sc)} (약 ${scarYears(r)}년 뒤 회복)</span>` : ''}</div>`; })()}
        ${mine ? `<div class="strat-box ${mine.must ? 'keep' : ''}">${mine.must ? '🛡 <b>필수 방어지</b>' : '우리에게 중요한 땅'} — ${esc(strategicText(mine.why))}</div>` : ''}
        ${foe ? `<div class="strat-box ${foe.must ? 'breach' : ''}">${foe.must ? '◎ <b>' + esc(G.factions[c].name) + '의 필수 방어지</b>' + (atWar(G.player, c) ? ' (돌파 요충지)' : '') : esc(G.factions[c].name) + '에게 중요한 땅'} — ${esc(strategicText(foe.why))}</div>` : ''}`; }
    if (!r.wild) html += `<div class="stats">
        ${stat('인구', `${fmt(r.pop)} / ${fmt(popCap(r))}`)}
        ${stat('식량 생산', `${fmt(p.food, 1)} (소비 ${fmt(p.cons, 1)})`)}
        ${stat('재화', fmt(p.wealth, 1) + '/년')}
        ${stat('목재·석재·철', `${fmt(p.wood, 1)} · ${fmt(p.stone, 1)} · ${fmt(p.iron, 1)}`)}
        ${stat('수비대', `${fmt(r.garrison)}명`)}
        ${stat('방어 시설', `${bl(r, 'walls')}단계`)}
        ${stat('문화', r.culture.toFixed(1))}
        ${stat('농업 생산력', r.agri.toFixed(2))}
        ${r.owner ? stat('통합도', `<span class="${r.integ < 50 ? 'neg' : ''}">${fmt(r.integ)}%</span>${r.occ > 0 ? ` <small class="neg">점령 ${r.occ}년</small>` : ''}${fiefHolder(r) ? ` <small class="muted">봉토: ${esc(fiefHolder(r).name)}</small>` : ''}`) : ''}
        ${play && r.owner !== G.player ? stat('우리에 대한 호감', `<span class="${(r.op[G.player] || 0) < 0 ? 'neg' : 'pos'}">${fmt(r.op[G.player] || 0)}</span>`) : ''}
      </div>`;
    if (!r.wild) html += `<h4>생활권 취락 (${1 + r.vil.length}곳 · 마을 한도 ${villageCap(r)})</h4><div class="setl"><span>◉ ${esc(r.polity || r.name)} (중심)</span><span>${fmt(mainPop(r))}명</span>${r.vil.map(v => `<span>· ${esc(v.name)}</span><span>${fmt(villagePop(r, v))}명</span>`).join('')}</div><p class="small muted">인구가 수용력의 80%를 넘으면 새 마을(농경지)이 생겨 수용력 +10%, 식량 +4%. 인구가 줄거나 전쟁에 휘말리면 마을이 사라집니다.</p>`;
    if (!r.wild) { const pr = pressureOf(r), age = settleAge(r), ds = daughtersOf(r), og = r.origin && G.regions[r.origin];
      const nm = x => `<a href="#" onclick="UI.click('${x.id}');return false">${esc(x.name)}</a>`;
      html += `<h4>취락의 생애</h4><div class="lifebox">
        <div class="pbar"><i class="k-${pr.k}" style="width:${Math.min(100, pr.crowd * 100).toFixed(0)}%"></i><b style="left:${VIL_ABANDON_AT * 100}%"></b><b style="left:${VIL_FOUND_AT * 100}%"></b></div>
        <div class="small"><span class="pk k-${pr.k}">●</span> ${esc(pr.text)} <small class="muted">(수용력의 ${Math.round(pr.crowd * 100)}%)</small></div>
        <div class="small">${age == null ? '처음부터 있던 <b>고촌</b>' : `${yearStr(r.founded)}에 생긴 ${age < NEW_SETTLE_YEARS ? '<b>신촌</b>' : '취락'} (${age}년)`}${og ? ` · 모촌 ${nm(og)}` : ''}${ds.length ? ` · 자촌 ${ds.map(nm).join(', ')}` : ''}</div>
      </div>`; }
    else html += `<p class="small muted">정착 취락이 없는 ${T.name} 지대. 사람이 없는 땅은 아니며, 주변 공동체가 채집·수렵·목축 등으로 계절마다 이용합니다. 인구가 찬 이웃 취락에서 이주민이 들어와 새 마을이 생길 수 있습니다. 군대는 지나갈 수 있지만 보급이 소모됩니다.${play ? ' 인접한 직할지가 있으면 개척할 수 있습니다.' : ''}</p>`;
    if (!r.wild && !r.owner && inflRows.length) html += `<h4>영향력</h4>${inflRows.map(([k, v]) => `<div class="infl"><span>${esc(G.factions[k].name)}</span><div class="bar"><i style="width:${v}%;background:${G.factions[k].color}"></i></div><b>${fmt(v)}</b></div>`).join('')}`;
    // 통합 행동
    if (play && (r.wild || !r.owner) && G.factions[G.player].alive) {
      const acts = r.wild ? ['colonize'] : r.subOf === G.player ? ['envoy', 'annex'] : ['envoy', 'trade', 'marriage', 'protect', 'tribute', 'subjugate', 'coerce'];
      const ti = r.ties[G.player] || {};
      html += `<h4>${r.wild ? '개척' : '취락 통합'}</h4>${!r.wild ? `<div class="tags">${['trade', 'marriage', 'protect', 'tribute'].filter(k => ti[k]).map(k => `<span class="tag">${INTEG_ACTS[k].name}</span>`).join('') || '<span class="muted small">맺은 관계 없음</span>'}</div>` : ''}
        <div class="iacts">${acts.map(a => { const b = integBlock(G.player, r.id, a), A = INTEG_ACTS[a]; return `<button class="btn sm" ${b ? 'disabled' : ''} title="${A.desc}" onclick="UI.integ('${a}')">${A.name}<small>${b ? b : [A.inf ? `영향력 ${A.inf}` : '', A.cost ? costText(A.cost) : ''].filter(Boolean).join(' · ')}</small></button>`; }).join('')}</div>
        ${r.subOf === G.player ? (() => { const n = subjectLevyN(G.factions[G.player], r), why = r.levyYear === G.year ? '올해 이미 요청함' : (r.op[G.player] || 0) < 0 ? '호감 0 이상 필요' : n < 50 ? '장정이 너무 적음' : ''; return `<div class="iacts"><button class="btn sm" ${why ? 'disabled' : ''} title="그 취락 사람들이 따로 군대를 이루어 나온다 (직할 동원율의 절반, 사기 낮음, 호감 −10, 평화가 오면 돌아간다)" onclick="UI.subjectLevy('${r.id}')">병력 요청<small>${why || `약 ${fmt(n)}명 · 호감 −10`}</small></button></div>`; })() : ''}
        ${!r.wild && !r.subOf ? `<p class="small muted">공격하려면 군대를 선택하고 이 지역을 클릭하세요.${protectorOf(r) && protectorOf(r) !== G.player ? ` (${G.factions[protectorOf(r)].name}의 보호 중)` : ''}</p>` : ''}`;
    }
    if (play && r.owner === G.player) {
      html += `<h4>시설</h4><div class="blist">${Object.entries(r.b).filter(([, v]) => v > 0).map(([k, v]) => `<span title="${BUILDINGS[k].desc}">${BUILDINGS[k].icon} ${BUILDINGS[k].name} ${v}</span>`).join('') || '<span class="muted">없음</span>'}
        ${r.queue.map(q => `<span class="q">🔨 ${BUILDINGS[q.k].name} (${q.left}년)</span>`).join('')}</div>
        <div class="row"><button class="btn sm" onclick="UI.goTab('build')">건설</button><button class="btn sm" onclick="UI.goTab('military')">모집·군사</button></div>`;
    }
    if (here.length) html += `<h4>이 지역의 군대</h4>${here.map(a => a.fid === G.player ? this.armyCard(a, false) : `<div class="acard other ${play && atWar(G.player, a.fid) ? 'enemy' : ''}"><div class="ahead">${flagHTML(G.factions[a.fid], 14)} <b>${esc(a.name)}</b></div><div class="small">약 ${fmt(Math.round(armySize(a) / 50) * 50)}명</div></div>`).join('')}`;
    html += `<h4>인접 지역</h4><div class="neigh">${GEO.adj[r.id].map(a => { const x = G.regions[a], s = statusOf(x), o = s.fid ? G.factions[s.fid] : null; return `<button onclick="UI.click('${a}')"><i style="background:${o ? o.color : TERRAIN[x.terrain].color}"></i>${x.name}${GEO.riverEdge[r.id + '|' + a] ? ' <span class="rv">〰</span>' : ''}<small>${statusText(s)} · ${TERRAIN[x.terrain].name}</small></button>`; }).join('')}</div>`;
    if (this.mode === 'setup') html += r.wild ? '<p class="warn-text small">미개척지에서는 시작할 수 없습니다.</p>' : `<button class="btn full big gold" onclick="UI.start()">${r.name}의 ${esc(r.polity)}(으)로 시작</button><p class="muted small">${r.owner ? '이미 지역 유력 세력인 공동체로 시작합니다.' : '어느 세력에도 속하지 않은 독립 취락에서 시작합니다.'}</p>`;
    $('#right').innerHTML = html;
  },
  renderBottom() {
    document.querySelectorAll('#logTabs button[data-f]').forEach(b => b.classList.toggle('on', b.dataset.f === this.logFilter));
    if (this.mode === 'setup') { $('#log').innerHTML = '<div class="muted">취락을 선택하고 오른쪽의 시작 버튼을 누르세요.</div>'; $('#btnEnd').disabled = true; $('#status').innerHTML = ''; return; }
    $('#btnEnd').disabled = !!G.over;
    const L = G.log.filter(l => this.logFilter === 'all' || l.cat === this.logFilter).slice(0, 50);
    $('#log').innerHTML = L.map(l => `<div class="lg ${l.type} ${l.ref ? 'link' : ''}" ${l.ref ? `onclick="UI.showBattle('${l.ref}')"` : ''}><span>${yearStr(l.y)}</span>${esc(l.text)}</div>`).join('') || '<div class="muted">기록 없음</div>';
    const f = G.factions[G.player];
    const wars = warsOf(f.id).length;
    const moving = armiesOf(f.id).filter(a => a.dest).length;
    $('#status').innerHTML = `<div>${wars ? `<b class="neg">전쟁 ${wars}건</b>` : '평화'}</div><div>군대 ${armiesOf(f.id).length}개${moving ? ` · 이동 ${moving}` : ''}</div><div>${f.famine ? '<span class="neg">기근!</span>' : ''}${f.exile ? `<span class="neg">유랑 ${f.exile}년</span>` : ''}</div>`;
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
