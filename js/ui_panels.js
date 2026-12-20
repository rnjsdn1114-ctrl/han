// ===== HAN 화면: 좌우·하단 패널 (탭: 내정·문명·건설·경제·군사·외교·기술) =====
Object.assign(UI, {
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
  checklist(list) { return `<ul class="check">${list.map(c => `<li class="${c.ok ? 'ok' : ''}">${c.info ? '◆' : c.ok ? '✔' : '○'} ${c.t} <span>${c.v}</span></li>`).join('')}</ul>`; },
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
    // 한 화면에 셋: 나라 전체 공사 현황 → 고른 취락의 공사 → 지을 수 있는 것 / 모자란 것 / 잠긴 것
    const r = G.regions[this.sel], mine = r && r.owner === f.id, regs = owned(f.id);
    const have = k => k === 'labor' ? f.labor : k === 'inf' ? f.influence : f.stock[k];
    const qbar = q => { const T = BUILDINGS[q.k].time, p = clamp(1 - q.left / T, 0, 1); return `<span class="bq" title="${BUILDINGS[q.k].name}: ${q.left}년 남음 (전체 ${T}년)">${BUILDINGS[q.k].icon} ${BUILDINGS[q.k].name}<i><u style="width:${Math.round(p * 100)}%"></u></i><small>${q.left}년</small></span>`; };
    const stat = x => { const ok = Object.keys(BUILDINGS).filter(k => buildWhy(f, x, k) === '').length; return { ok, free: 2 - x.queue.length }; };
    // 보유 자원 (모자람 판단의 기준)
    const resLine = `<div class="bres">${['food', 'wood', 'stone', 'iron', 'wealth', 'labor'].map(k => `<span>${RES_NAMES[k]} <b>${fmt(have(k))}</b></span>`).join('')}</div>`;
    const rows = regs.slice().sort((a, b) => b.queue.length - a.queue.length || stat(b).ok - stat(a).ok).map(x => { const s = stat(x);
      return `<div class="bsum ${mine && x.id === r.id ? 'on' : ''}" onclick="UI.click('${x.id}')"><b>${esc(x.name)}</b><span class="bqs">${x.queue.map(qbar).join('') || '<small class="muted">공사 없음</small>'}</span><small class="${s.free && s.ok ? 'pos' : 'muted'}">${s.free ? (s.ok ? `지을 수 있음 ${s.ok}` : '지을 것 없음') : '자리 꽉 참'}</small></div>`; }).join('');
    let h = `<h3>건설</h3>${resLine}<details class="civ" ${mine ? '' : 'open'}><summary>나라 전체 공사 현황 — 공사 중 ${regs.reduce((n, x) => n + x.queue.length, 0)} · 취락 ${regs.length}</summary><div class="bsums">${rows}</div><p class="small muted">취락마다 공사는 동시에 2개까지. 줄을 누르면 그 취락을 고릅니다.</p></details>`;
    if (!mine) return h + '<p class="muted">지도나 위 목록에서 직접 지배하는 취락을 고르세요.</p>';
    const now = [], short = [], locked = [];
    for (const [k, B] of Object.entries(BUILDINGS)) {
      const lv = bl(r, k), q = r.queue.filter(x => x.k === k).length, m = buildCostMult(r, k), mx = maxLevel(f, k), why = buildWhy(f, r, k);
      const eff = B.eff[r.terrain];
      const effTag = eff && eff !== 1 ? `<em class="${eff > 1 ? 'pos' : 'neg'}">${TERRAIN[r.terrain].name} 효율 ×${eff}</em>` : '';
      const cost = Object.entries(B.cost).map(([c, v]) => { const n = v * m, lack = n - have(c); return `<span class="${lack > 0 ? 'lack' : ''}">${RES_NAMES[c]} ${fmt(n)}${lack > 0 ? ` (−${fmt(Math.ceil(lack))})` : ''}</span>`; }).join(' · ') || '없음';
      const card = `<button class="bld ${why ? 'off' : ''}" ${why ? 'disabled' : ''} onclick="UI.build('${k}')">
        <span class="bi">${B.icon}</span><span class="bt"><b>${B.name} <span class="lv">${lv}/${mx}${q ? ` (+${q} 공사중)` : ''}</span></b><small>${B.desc} ${effTag}</small>
        <small class="cost">${cost} · ${B.time}년 · 유지 ${B.upkeep}</small>${why && why !== 'short' ? `<small class="why">${why}</small>` : ''}</span></button>`;
      (why === '' || why === '공사 자리 꽉 참' ? now : why === 'short' ? short : locked).push(card);
    }
    const lackAll = {}; for (const [k, B] of Object.entries(BUILDINGS)) if (buildWhy(f, r, k) === 'short') { const m = buildCostMult(r, k); for (const c in B.cost) { const l = B.cost[c] * m - have(c); if (l > 0) lackAll[c] = 1; } }
    h += `<h4>${esc(r.name)} <small class="muted">${TERRAIN[r.terrain].name} · 공사 ${r.queue.length}/2</small></h4>
      <div class="bqs big">${r.queue.map(qbar).join('') || '<small class="muted">진행 중인 공사 없음</small>'}</div>
      <div class="blist">${Object.entries(r.b).filter(([, v]) => v > 0).map(([k, v]) => `<span title="${BUILDINGS[k].desc}">${BUILDINGS[k].icon} ${BUILDINGS[k].name} ${v}</span>`).join('') || '<span class="muted small">완성된 시설 없음</span>'}</div>
      <h5 class="bh">지을 수 있음 (${now.length})</h5>${now.join('') || '<p class="small muted">지금 바로 지을 수 있는 시설이 없습니다.</p>'}
      ${short.length ? `<h5 class="bh">자원이 모자람 (${short.length}) <small class="neg">${Object.keys(lackAll).map(c => RES_NAMES[c]).join('·')} 부족</small></h5>${short.join('')}` : ''}
      ${locked.length ? `<details class="civ"><summary>잠김·최대 단계 (${locked.length})</summary>${locked.join('')}</details>` : ''}`;
    if (typeof roadWhy === 'function' && BAL.transport) h += this.roadPanel(f, r, have);
    return h;
  },
  // 길 잇기: 고른 취락의 경계마다 길 등급·물길·공사 단추 (transport.js)
  roadPanel(f, r, have) {
    const kindTxt = (a, b) => { const k = (GEO.edgeKind[a + '|' + b] || {}).kind; return (k === 'ridge' ? '⛰ 산줄기' : k === 'river' ? '〰 강 건너' : '평지') + (NATURE.passEdge[a + '|' + b] ? '·고개' : ''); };
    const costTxt = c => Object.entries(c).map(([k, v]) => `<span class="${have(k) < v ? 'lack' : ''}">${RES_NAMES[k]} ${fmt(v)}</span>`).join(' · ');
    const rows = GEO.adj[r.id].filter(n => G.regions[n] && GEO.group[n] === GEO.group[r.id]).map(n => {
      const o = G.regions[n], lv = roadLvl(r.id, n), w = waterLink(r.id, n), busy = roadBusy(r.id, n);
      const btn = how => { const why = roadWhy(f, r.id, n, how); if (why && why !== 'short') return ''; return `<button class="btn xs ${why ? 'off' : ''}" ${why ? 'disabled' : ''} onclick="UI.buildRoad('${r.id}','${n}','${how}')" title="${how === 'corvee' ? '부역: 빠르지만 안정도가 잠시 떨어진다' : '호족에게 맡김: 재화만 들지만 양쪽 호족의 힘이 커진다'}">${how === 'corvee' ? '부역' : '호족에게'} ${costTxt(roadCost(r.id, n, how))} · ${roadTime(r.id, n, how)}년</button>`; };
      const why = roadWhy(f, r.id, n, 'corvee');
      const act = busy ? `<small class="muted">${TR.lvlName[busy.lvl]} 공사 중 · ${busy.left}년</small>` : (btn('corvee') + btn('gentry')) || `<small class="muted">${why === 'short' ? '자원 부족' : why}</small>`;
      return `<div class="road-row"><b>${esc(o.name)}</b> <small class="muted">${kindTxt(r.id, n)}</small> <span class="rl l${lv}">${TR.lvlName[lv]}</span>${w ? ` <span class="rw" title="같은 수계: 물길로 이어진다">⛵ 물길 ${waterCost(r.id, n).toFixed(2)}</span>` : ''} <small>육로 ${landCost(r.id, n).toFixed(2)}</small><div>${act}</div></div>`;
    }).join('');
    return `<h5 class="bh">🛤 길 잇기 <small class="muted">도읍까지 ${trInfo(r) || '-'}</small></h5>
      <p class="small muted">길이 좋을수록 세금이 덜 새고(조운) 통합이 빠르다. 우리 땅만으로 도읍에 닿지 못하는 칸은 '끊긴 칸'이 된다. 시장·교역 결절끼리는 오가는 사람이 저절로 오솔길을 낸다. 수레길은 수레와 우마, 관도는 행정 체계가 필요하다.</p>${rows}`;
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
      <div class="kv"><span>군대 유지 (재화 · 식량)${armyUpkeepMul(f) > 1.05 ? ` <small class="neg" title="병력이 인구의 ${Math.round(ECO.armyShare * 100)}%를 넘으면 유지비가 가파르게 는다">대군 부담 ×${armyUpkeepMul(f).toFixed(1)}</small>` : ''}</span><b>${fmt(t.armyWealth, 1)} · ${fmt(t.armyFood, 1)}</b></div>
      <div class="kv"><span>행정 비용 (직할 ${f.regionsN}/${adminCap(f)})</span><b class="${t.admin > 3 ? 'neg' : ''}">${fmt(t.admin, 1)}</b></div>
      <div class="kv" title="단계·호족·귀족이 늘수록 거둔 재화에서 지배층이 쓰는 몫이 커진다"><span>지배층 소비 (${Math.round(eliteShare(f) * 100)}%)</span><b>${fmt(t.elite || 0, 1)}</b></div>
      <div class="kv" title="재화 ${ECO.hoardAt}을 넘게 쌓으면 넘는 몫의 ${Math.round(ECO.hoard * 100)}%가 해마다 사치·선물로 흩어진다"><span>쌓인 재물의 흩어짐</span><b>${fmt(t.hoard || 0, 1)}</b></div>
      <div class="kv"><span>연구 / 영향력 (연)</span><b>${fmt(t.rp, 1)} / ${fmt(t.inf, 1)}</b></div>
      <div class="kv"><span>생산 배율 (안정도)</span><b>×${prodMul(f).toFixed(2)}</b></div>
      <h4>교역</h4><p class="small">세력: ${tradeF.map(esc).join(', ') || '없음'}<br>취락: ${tieList('trade').join(', ') || '없음'}</p>
      <h4>공납을 바치는 곳</h4><p class="small">복속 취락: ${subjects(f.id).map(r => r.name).join(', ') || '없음'}<br>조공 취락: ${tieList('tribute').join(', ') || '없음'}<br>조공 세력: ${tributariesOf(f.id).map(x => esc(G.factions[x].name)).join(', ') || '없음'}</p>
      <h4>직할지 현황</h4><table class="eco small"><tr><th>취락</th><th>인구</th><th>식량</th><th>재화</th><th>통합</th></tr>${owned(f.id).map(r => { const p = regionProd(r, f); return `<tr onclick="UI.click('${r.id}')"><td>${r.name}</td><td>${fmt(r.pop)}</td><td>${fmt(p.food - p.cons, 1)}</td><td>${fmt(p.wealth, 1)}</td><td>${fmt(r.integ)}%</td></tr>`; }).join('')}</table>`;
  },
  // 적 취락 수비대: 우리 군대가 가까이 있지 않으면 어림한 수만 (첩보 안개, battlefx.js intel과 같은 기준)
  garText(r) {
    const c = ctlOf(r);
    if (this.mode !== 'play' || !c || c === G.player || !atWar(G.player, c) || typeof BattleFX === 'undefined') return `${fmt(r.garrison)}명`;
    const err = armiesOf(G.player).reduce((e, m) => Math.min(e, scoutErr(m, r.id)), 0.4);
    if (err < 0.12) return `${fmt(r.garrison)}명`;
    const mid = r.garrison * (1 + err * 0.6 * (hash01(r.id + '|' + G.turn) * 2 - 1)), r10 = v => Math.max(10, Math.round(v / 50) * 50);
    return `약 ${fmt(r10(mid * (1 - err)))}~${fmt(r10(mid * (1 + err)))}명 <small class="muted">(어림)</small>`;
  },
  // 포위 상황판: 우리가 에워싼 성이면 굶기기·총공격·풀기, 우리 성이면 출격·항복
  siegeBox(r, sg) {
    const atk = sg.aFid === G.player, def = sg.dFid === G.player, aF = G.factions[sg.aFid];
    const camp = armiesAt(sg.rid, sg.aFid), n = camp.reduce((t, a) => t + armySize(a), 0);
    const pl = atk ? (sg.planT === G.turn ? sg.plan : null) : (sg.dplanT === G.turn ? sg.dplan : null);
    const btn = (k, l, t) => `<button class="btn xs ${pl === k ? 'primary' : ''}" title="${t}" onclick="UI.siegePlan('${r.id}','${k}')">${l}</button>`;
    const food = sg.food > 1 ? '남은 듯' : sg.food >= 0 ? '바닥이 보임' : '떨어져 굶주림';
    return `<div class="strat-box breach"><b>🏯 포위 ${sg.s}계절째</b> — ${esc(aF ? aF.name : '')} 진영 ${atk ? fmt(n) + '명' : BattleFX.guess(camp)}, 성 안 ${def ? fmt(r.garrison) + '명' : '약 ' + fmt(Math.round(r.garrison / 50) * 50) + '명'} · 식량 ${def ? sg.food + '계절치' : food} · 성벽 ${Math.round(sg.breach * 100)}% 약해짐 · 진영의 병 ${fmt(Math.round(sg.sick / 10) * 10)}명
      ${atk ? `<div class="row">${btn('wait', '굶긴다', '올해는 총공격 없이 포위만')}${btn('storm', '총공격', '다음 계절 성벽에 오른다')}${btn('lift', '포위를 푼다', '가까운 우리 땅으로 물린다')}${pl ? btn('', '장수에게', '장수가 형세대로') : ''}</div>` : ''}
      ${def ? `<div class="row">${btn('sally', '⚔ 출격', `다음 계절 성문을 열고 진영을 친다 (형세 ${sallyOdds(r, camp) >= 1 ? '좋음' : sallyOdds(r, camp) >= 0.6 ? '비슷함' : '나쁨'})`)}${sg.food <= 1 ? btn('yield', '성문을 연다', '항복한다') : ''}${pl ? btn('', '버틴다', '성벽 뒤에서 기다린다') : ''}</div>` : ''}</div>`;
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
        ${typeof WGUI !== 'undefined' && WG.on ? (r.war ? WGUI.card(f, t) : diploBlock(f.id, t.id, 'war') ? '' : WGUI.pickHTML(f, t)) : ''}
        <div class="dacts">${acts.map(a => { const b = diploBlock(f.id, t.id, a); const inf = a === 'annex' ? annexCost(t.id) : DIPLO[a].inf; if (['peace', 'surrender'].includes(a) && (!r.war || (typeof WGUI !== 'undefined' && WG.on))) return ''; if (a === 'war' && r.war) return '';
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
        ${stat('수비대', this.garText(r))}
        ${stat('방어 시설', `${bl(r, 'walls')}단계`)}
        ${stat('문화', r.culture.toFixed(1))}
        ${stat('농업 생산력', r.agri.toFixed(2))}
        ${r.owner ? stat('통합도', `<span class="${r.integ < 50 ? 'neg' : ''}">${fmt(r.integ)}%</span>${r.occ > 0 ? ` <small class="neg">점령 ${r.occ}년</small>` : ''}${fiefHolder(r) ? ` <small class="muted">봉토: ${esc(fiefHolder(r).name)}</small>` : ''}`) : ''}
        ${r.owner && typeof trInfo === 'function' && trInfo(r) ? stat('도읍까지', trInfo(r)) : ''}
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
        <div class="row"><button class="btn sm" onclick="UI.goTab('build')">건설</button><button class="btn sm" onclick="UI.goTab('military')">모집·군사</button></div>
        <h4>마을 ${r.vil.length}/${villageCap(r)}</h4>${(() => { const b = integBlock(G.player, r.id, 'resettle'), A = INTEG_ACTS.resettle; return `<div class="iacts"><button class="btn sm" ${b ? 'disabled' : ''} title="${A.desc}" onclick="UI.integ('resettle')">${A.name}<small>${b || costText(A.cost)}</small></button></div>`; })()}`;
    }
    if (play && typeof siegeAt === 'function' && siegeAt(r.id)) html += this.siegeBox(r, siegeAt(r.id));
    if (here.length) html += `<h4>이 지역의 군대</h4>${here.map(a => a.fid === G.player ? this.armyCard(a, false) : `<div class="acard other ${play && atWar(G.player, a.fid) ? 'enemy' : ''}"><div class="ahead">${flagHTML(G.factions[a.fid], 14)} <b>${esc(a.name)}</b></div><div class="small">${(() => { const iv = play && BattleFX.intel(a); return iv ? `약 ${fmt(iv[0])}~${fmt(iv[1])}명 <span class="muted">(정찰이 닿지 않아 어림한 수)</span>` : `${fmt(armySize(a))}명`; })()}</div></div>`).join('')}`;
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
    // 지금 할 수 있는 행동: 비어 있는 결정을 버튼으로 먼저 보여 준다 (화면 전용, 판정은 기존 값만 읽음)
    const todo = [];
    if (!f.research.cur) todo.push(`<button class="todo" onclick="UI.goTab('tech')" title="기술 탭에서 연구할 기술을 고르세요">⚠ 연구 고르기</button>`);
    if (f.famine) todo.push(`<button class="todo bad" onclick="UI.goTab('economy')" title="경제 탭에서 식량 흐름을 확인하세요">⚠ 기근 대처</button>`);
    $('#status').innerHTML = `<div class="st-row ${wars ? 'war' : 'peace'}">${wars ? `⚔ <b>전쟁 ${wars}건</b>` : '☮ 평화'}</div><div class="st-row" onclick="UI.goTab('military')" title="군사 탭 열기">⚑ 군대 ${armiesOf(f.id).length}개${moving ? ` · 이동 ${moving}` : ''}</div>${f.exile ? `<div class="st-row neg">유랑 ${f.exile}년</div>` : ''}${todo.join('')}`;
  },
});
