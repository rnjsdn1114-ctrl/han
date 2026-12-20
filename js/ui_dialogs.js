// ===== HAN 화면: 대화창 (전투 결과·안정도·국가 선포) — UI 객체에 메서드를 더한다 =====
Object.assign(UI, {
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
        <div class="kv"><span>전술</span><b class="${rep.tacWin === (isAtt ? 'att' : 'def') ? 'pos' : ''}">${esc(s.tactic || '-')}${rep.tacWin === (isAtt ? 'att' : 'def') ? ` ✔ 상성 우세 ×${rep.plan ? TAC_READ : TAC_WIN}` : ''}</b></div>
        ${rep.plan && rep.plan[isAtt ? 'a' : 'd'].say ? `<div class="small ${TAC_GOOD[rep.plan[isAtt ? 'a' : 'd'].res] ? 'pos' : 'neg'}">${TAC_GOOD[rep.plan[isAtt ? 'a' : 'd'].res] ? '✔' : '✘'} ${esc(rep.plan[isAtt ? 'a' : 'd'].say)}</div>` : ''}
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
});
