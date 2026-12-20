// ===== 위임 탭 (화면 전용, 규칙은 auto.js) =====
Object.assign(UI, {
  autoSet(k, v) { const A = autoOf(G.factions[G.player]); A[k] = v; this.render(); },
  govSet(rid, v) { const A = autoOf(G.factions[G.player]); if (v) A.gov[rid] = v; else delete A.gov[rid]; this.render(); },
  govAll(v) { const f = G.factions[G.player], A = autoOf(f); for (const r of owned(f.id)) { if (v) A.gov[r.id] = v; else delete A.gov[r.id]; } this.render(); },
  rqAdd(id, v) {
    const A = autoOf(G.factions[G.player]);
    A.rq = A.rq.filter(q => q.id !== id); A.rq.push({ id, v: v || null });
    this.toast(`연구 대기열에 '${TECH_BY[id].name}${v && v !== 'plain' ? ` — ${TECH_ROUTES[id][v].name}` : ''}'을(를) 넣었다.`, 'good'); this.render();
  },
  rqDel(i) { autoOf(G.factions[G.player]).rq.splice(i, 1); this.render(); },
  rqUp(i) { const q = autoOf(G.factions[G.player]).rq; if (i > 0) [q[i - 1], q[i]] = [q[i], q[i - 1]]; this.render(); },
  // 대기열에 넣을 때 방식 고르기 (아직 열리지 않은 방식도 고를 수 있다. 그때 막혀 있으면 사회에 맞는 방식으로 바뀐다)
  rqPick(id) {
    const vs = TECH_ROUTES[id], f = G.factions[G.player];
    if (!vs || (f.techVar && f.techVar[id])) return this.rqAdd(id);
    const t = TECH_BY[id];
    this.modal(`<h2>대기열: ${t.name} — 어떤 방식으로?</h2>
      <p class="small muted">차례가 왔을 때 고른 방식의 조건이 맞지 않으면, 그때 우리 사회에 가장 맞는 방식으로 연구한다.</p>
      ${Object.entries(vs).map(([v, V]) => { const b = varBlock(f, t, v); return `<button class="lawopt varopt" onclick="UI.close();UI.rqAdd('${id}','${v}')"><b>${V.name}<span class="vcost">×${V.cost || 1}</span></b><small>${V.desc}</small>${TV.varLine(V)}${b ? `<small class="why">지금은: ${b}</small>` : ''}</button>`; }).join('')}
      <button class="lawopt varopt" onclick="UI.close();UI.rqAdd('${id}')"><b>그때 사회에 맞는 방식</b><small>차례가 오면 자동으로 고른다</small></button>
      <div class="row"><button class="btn ghost" onclick="UI.close()">닫기</button></div>`);
  },
  tab_auto(f) {
    const A = autoOf(f), regs = owned(f.id).sort((a, b) => b.pop - a.pop);
    const opt = (cur, v, label) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${label}</option>`;
    const govSel = r => `<select onchange="UI.govSet('${r.id}', this.value)">${opt(A.gov[r.id] || '', '', '직접 관리')}${Object.entries(GOV_FOCUS).map(([k, G2]) => opt(A.gov[r.id], k, `${G2.icon} ${G2.name}`)).join('')}</select>`;
    const queue = A.rq.map((q, i) => { const t = TECH_BY[q.id], s = techState(f, t); return `<div class="aq"><span>${i + 1}. <b>${t.name}</b>${q.v && q.v !== 'plain' && TECH_ROUTES[q.id] ? ` <small class="pos">${TECH_ROUTES[q.id][q.v].name}</small>` : ''} <small class="muted">${s === 'open' ? '가능' : s === 'done' ? '습득' : '대기'}</small></span><span><button class="btn xs" onclick="UI.rqUp(${i})">▲</button><button class="btn xs" onclick="UI.rqDel(${i})">✕</button></span></div>`; }).join('');
    const addable = TECHS.filter(t => !t.future && !hasTech(f, t.id) && !A.rq.some(q => q.id === t.id) && f.research.cur !== t.id);
    const units = Object.keys(UNITS).filter(u => !UNITS[u].tech || hasTech(f, UNITS[u].tech));
    const chk = (k, label) => `<label class="achk"><input type="checkbox" ${A[k] ? 'checked' : ''} onchange="UI.autoSet('${k}', this.checked)"> ${label}</label>`;
    const num = (k, min, max, step) => `<input type="number" class="anum" value="${A[k]}" min="${min}" max="${max}" step="${step}" onchange="UI.autoSet('${k}', Math.max(${min}, Math.min(${max}, +this.value || 0)))">`;
    return `<h3>위임과 상비 명령</h3>
      <p class="small muted">맡긴 일은 해마다 턴이 끝날 때 처리합니다. 직접 할 때와 같은 규칙·비용을 쓰며, AI 세력도 같은 함수로 움직입니다. 처리한 일은 아래 기록의 '위임' 칸에 남습니다.</p>
      <div class="kv"><span>비축 하한 (목재·석재·재화·철)</span><b>${num('reserve', 0, 500, 5)}</b></div>
      <p class="small muted">위임된 건설·모집·하사는 자원이 이 아래로 내려가지 않게 합니다.</p>
      ${chk('stage', '정치 단계의 조건을 모두 채우면 자동으로 올린다 (영향력 소모, 국가 선포는 직접)')}
      <details class="civ" open><summary>🔬 연구 <small>(대기열 ${A.rq.length})</small></summary>
        <div class="kv"><span>대기열이 비면</span><b><select onchange="UI.autoSet('rFocus', this.value || null)">${opt(A.rFocus || '', '', '멈춤')}${Object.entries(RESEARCH_FOCUS).map(([k, R]) => opt(A.rFocus, k, `${R.name} 위주로 자동`)).join('')}</select></b></div>
        ${queue || '<p class="muted small">대기열이 비어 있습니다.</p>'}
        <div class="row"><select id="rqNew">${addable.map(t => `<option value="${t.id}">${t.name}${TECH_ROUTES[t.id] ? ' ◇' : ''} (${techState(f, t) === 'open' ? '가능' : '대기'})</option>`).join('')}</select><button class="btn sm" onclick="UI.rqPick(document.getElementById('rqNew').value)">대기열에 넣기</button></div>
      </details>
      <details class="civ" open><summary>🏛 지방관 위임 <small>(맡김 ${regs.filter(r => A.gov[r.id]).length}/${regs.length})</small></summary>
        <p class="small muted">맡긴 취락은 건설 대기열이 비면 방침에 맞는 시설을 하나씩 짓습니다. 식량이 모자라면 농경지를 먼저 짓습니다.</p>
        <div class="row">${Object.entries(GOV_FOCUS).map(([k, G2]) => `<button class="btn xs" title="${G2.desc}" onclick="UI.govAll('${k}')">모두 ${G2.icon} ${G2.name}</button>`).join('')}<button class="btn xs ghost" onclick="UI.govAll('')">모두 직접</button></div>
        ${regs.map(r => `<div class="aq"><span><a href="#" onclick="UI.click('${r.id}');return false">${esc(r.name)}</a> <small class="muted">${fmt(r.pop)}명${r.queue.length ? ` · 건설 중: ${r.queue.map(q => BUILDINGS[q.k].name).join(', ')}` : ''}</small></span>${govSel(r)}</div>`).join('')}
      </details>
      <details class="civ" open><summary>⚔ 군사 상비 명령</summary>
        <div class="kv"><span>상비 병력 목표 (인구 대비 %, 0이면 끔)</span><b>${num('troopPct', 0, 15, 0.5)}</b></div>
        <div class="kv"><span>보충 병종</span><b><select onchange="UI.autoSet('unit', this.value)">${units.map(u => opt(A.unit, u, UNITS[u].name)).join('')}</select></b></div>
        <p class="small muted">현재 병력 ${fmt(f.troops || 0)}명 / 목표 ${fmt(totalPop(f) * A.troopPct / 100)}명. 모자라면 손으로 모집할 때와 같이 여러 직할 취락에서 취락별 동원 한도까지 보충합니다(나라 전체 한도·식량·재화 수지가 허락할 때).</p>
        ${chk('generals', '150명 이상 군대에 지휘관 자동 임명')}<br>${chk('reward', '충성 35 미만 지휘관에게 하사품')}
      </details>
      <details class="civ" open><summary>🤝 외교적 통합</summary>
        ${chk('diplo', '영향력이 남으면 가까운 독립 취락과 교역·혼인·사절 (해마다 하나)')}
        <div class="kv"><span>남겨 둘 영향력</span><b>${num('inflKeep', 0, 400, 5)}</b></div>
        <p class="small muted">무력 시위·복속·편입처럼 되돌리기 어려운 일은 맡기지 않습니다.</p>
      </details>
      ${A.notes && A.notes.length ? `<h4>지난해 위임 처리</h4><ul class="small">${A.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
  },
});
