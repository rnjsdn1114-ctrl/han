// ===== 이번 해의 판단 (읽기 전용) =====
// 여러 화면에 흩어진 기존 판정(기근·안정도·계승·호족·기술 퇴화·보급·사회의 요구·단계 발전·약한 이웃·건설 자리)을 한곳에 모아
// '지금 가장 위험한 문제 / 가장 유리한 기회 / 이번 해 핵심 행동' 세 갈래로 점수를 매겨 돌려준다.
// 새 규칙은 없다: 상태를 바꾸지 않고 기존 값과 판정 함수만 읽는다. 화면(ui_panels.js renderBottom)이 맨 위 하나씩 보여 준다.
// 항목: { k, icon, t(짧은 제목), why(까닭 한 줄), go(누르면 실행할 화면 이동 코드), tab(이동할 화면 이름), s(급한 정도 0~100) }
const AGENDA = {
  has: name => typeof globalThis[name] === 'function',
  risks(f) {
    const out = [], add = (k, icon, t, why, go, tab, s) => out.push({ k, icon, t, why, go, tab, s });
    const wars = warsOf(f.id), regs = owned(f.id);
    // 적군이 우리 땅에
    const inv = regs.filter(r => armiesAt(r.id).some(a => wars.includes(a.fid) && armySize(a) >= 50));
    if (inv.length) add('invaded', '⚔', `적군이 ${inv[0].name}에`, `우리 땅 ${inv.length}곳에 적군이 들어왔다 — 군대를 보내거나 수비를 세워라`, "UI.goTab('military')", '군사', 92);
    if (f.famine) add('famine', '🌾', '기근', `식량 창고가 비었다 — 인구가 줄고 안정도가 떨어진다`, "UI.goTab('economy')", '경제', 95);
    // 보급이 끊긴 우리 군대
    const hungry = armiesOf(f.id).filter(a => a.supply != null && a.supply < 25);
    if (hungry.length) add('supply', '🍚', `보급 위기 (군대 ${hungry.length})`, `보급 ${Math.round(Math.min(...hungry.map(a => a.supply)))} — 25 아래면 해마다 병사가 굶어 흩어진다. 우리 땅 쪽으로 물려라`, "UI.goTab('military')", '군사', 80);
    if (f.stab < 35) add('stab', '⚖', `안정도 ${Math.round(f.stab)}`, `35 아래면 반란·이탈이 잦다 — 무엇이 깎는지 보라`, 'UI.stabilityDialog()', '안정도', 85 - f.stab / 2);
    // 호족: 힘센 가문(분열 직전)·자리 부족
    if (this.has('gentryState') && !f.commandery && BAL.gentry) {
      const gs = gentryState(f);
      if (gs.strong.length) add('gentry', '🏯', `호족 이탈 위험 (${gs.strong[0].name})`, `힘 ${GENTRY.splitAt} 넘은 가문 ${gs.strong.length}곳 — 계승 위기·낮은 안정도를 틈타 떨어져 나간다. 관직·숙청·분봉`, "UI.goTab('civ')", '국가', 78);
      else if (gs.short) add('gentry', '🏯', `호족 자리 부족 ${gs.short}`, `자리를 요구하는 호족 ${gs.hojok}곳, 자리 ${gs.seats} — 안정도·충성이 깎인다`, "UI.goTab('civ')", '국가', 55 + 5 * gs.short);
    }
    // 계승: 늙은 우두머리·후계자 없음 / 막 지나간 계승 다툼
    if (f.ruler && BAL.cohesion) {
      const R = f.ruler;
      if (R.age >= FUN.oldAt) add('succ', '👑', R.heir ? `우두머리 ${R.age}세` : `후계자 없음 (${R.age}세)`, R.heir ? '조정이 다음 사람을 보며 술렁인다 — 해마다 안정도가 깎인다' : '이대로 세상을 떠나면 계승 다툼이 난다 — 후계자를 책봉하면 걱정이 절반', "UI.goTab('civ')", '국가', R.heir ? 45 + R.age - FUN.oldAt : 70 + R.age - FUN.oldAt);
      if (f.crisis && G.year - f.crisis.y < 5 && f.crisis.s > 0.3) add('crisis', '👑', '계승 다툼의 여파', `${f.crisis.old}의 뒤를 두고 유력자들이 갈라섰다 — 호족이 이 틈을 노린다`, "UI.goTab('civ')", '국가', 50 + 30 * f.crisis.s);
    }
    // 기술 퇴화: 바탕이 흔들리는 기술 / 수용 능력 초과
    const lapse = Object.entries(f.techLapse || {}).filter(([id]) => TECH_BY[id]).sort((a, b) => b[1] - a[1]);
    if (lapse.length) {
      const [id, n] = lapse[0], left = TK.lapseYears - n;
      add('techloss', '📉', `기술 퇴화: ${TECH_BY[id].name}`, `${this.has('keepWhy') ? keepWhy(f, id) + ' — ' : ''}${left}년 안에 되살리지 못하면 잊힌다${lapse.length > 1 ? ` (외 ${lapse.length - 1})` : ''}`, "UI.goTab('tech')", '기술', 62 + 10 * n);
    }
    if ((f.capOver || 0) > 0 && this.has('capacityParts')) add('capacity', '📚', '앎이 수용 능력을 넘었다', `${CAP.dropYears - f.capOver}년 더 이어지면 가장 얕은 기술 하나를 잃는다 — 장인·관리·교역·인구로 한도를 키워라`, "UI.goTab('tech')", '기술', 48 + 4 * f.capOver);
    // 사회의 요구: 미루면 갈등이 터진다
    const d = f.civ && f.civ.demand;
    if (d && typeof DEM_BY !== 'undefined' && DEM_BY[d.id]) {
      const D = DEM_BY[d.id], left = Math.max(0, SOCY.escalate - (G.year - d.since));
      add('demand', '📣', `${socName(D.g)}의 요구`, `${demandWantText(D)}을(를) 원한다 — ${left}년 안에 답하지 않으면 갈등이 터진다`, "UI.goTab('civ')", '국가', 52 + (SOCY.escalate - left) * 4);
    }
    // 오랜 태평의 해이
    if (this.has('slackOf')) { const sl = slackOf(f); if (sl >= FUN.riotFrom) add('slack', '🍶', `기강 해이 ${sl}`, `시련 없는 ${calmYears(f)}년 — 해마다 변란 확률 ${Math.round(sl * FUN.riotP * 100)}%. 큰 무덤·제사로 늦춘다`, "UI.goTab('domestic')", '내정', 40 + 3 * sl); }
    if (f.coh != null && f.coh < 30 && BAL.cohesion) add('coh', '🪢', `결속 ${Math.round(f.coh)}`, '사람들이 한마음이 아니다 — 안정도·사기가 함께 흔들린다', "UI.goTab('civ')", '국가', 50 - f.coh / 3);
    if (f.regionsN > adminCap(f)) add('admin', '🗺', `직접 지배 한도 초과 ${f.regionsN}/${adminCap(f)}`, '한도를 넘은 땅은 통합이 느리고 안정도가 깎인다 — 복속으로 돌리거나 단계를 올려라', "UI.goTab('domestic')", '내정', 42);
    return out.sort((a, b) => b.s - a.s);
  },
  chances(f) {
    const out = [], add = (k, icon, t, why, go, tab, s) => out.push({ k, icon, t, why, go, tab, s });
    const ch = this.has('stageChecks') ? stageChecks(f) : null;
    if (ch && ch.every(c => c.ok)) add('stage', '⬆', `${STAGES[f.stage + 1].name}(으)로 발전 가능`, '조건을 모두 채웠다 — 직접 지배 한도·동원력이 오른다', "UI.goTab('domestic')", '내정', 85);
    if (!f.isState && this.has('stateChecks') && f.stage >= STATE_REQ.stage - 1 && stateChecks(f).every(c => c.ok)) add('state', '🏛', '국가 선포 가능', '조건을 모두 채웠다 — 초기 국가로 올라선다', "UI.goTab('domestic')", '내정', 90);
    // 흔들리는 이웃: 계승 다툼·낮은 안정도·갓 생긴 세력 (AI도 같은 판정으로 전쟁을 노린다)
    if (this.has('weakNeighbor')) {
      const ws = neighborsOf(f.id).map(n => G.factions[n]).filter(o => o && o.alive && !rel(f.id, o.id).alliance && !rel(f.id, o.id).war && weakNeighbor(o));
      if (ws.length) { const o = ws.sort((a, b) => a.stab - b.stab)[0];
        add('weak', '🎯', `${o.name}이(가) 흔들린다`, `${o.crisis && G.year - o.crisis.y < 5 ? '계승 다툼' : o.stab < 35 ? `안정도 ${Math.round(o.stab)}` : '갓 생긴 세력'} — 복속·조공 요구나 전쟁의 기회`, `UI.setDip('${o.id}')`, '외교', 60 + (35 - Math.min(35, o.stab)) / 2); }
    }
    // 전쟁 중 이기고 있다: 지금 강화하면 얻는 것이 많다
    for (const e of warsOf(f.id)) { const w = warScore(f.id, e); if (w >= 30) { add('peace', '🕊', `${G.factions[e].name}과의 전쟁 우세`, `전과 ${Math.round(w)} — 유리할 때 강화해 땅이나 공물을 받아 낼 수 있다`, `UI.setDip('${e}')`, '외교', 55 + Math.min(30, w / 3)); break; } }
    // 남는 재화·노동: 지을 수 있는 건물이 있는데 공사 자리가 비었다
    const b = this.buildable(f);
    if (b.n && f.stock.wealth >= 60) add('build', '🔨', `지을 곳 ${b.n}곳 · 재화 넉넉`, `${b.first} 등 — 지금 쌓인 재화로 바로 지을 수 있다`, "UI.goTab('build')", '건설', 35 + Math.min(20, f.stock.wealth / 20));
    if (f.ruler && !f.ruler.heir && f.ruler.age >= 45 && f.ruler.age < FUN.oldAt && f.influence >= 25 + f.stage * 5) add('heir', '👑', '후계자를 미리 세울 때', `우두머리 ${f.ruler.age}세 — 영향력이 넉넉하다. 늙기 전에 세우면 계승이 순탄하다`, "UI.goTab('civ')", '국가', 45);
    return out.sort((a, b) => b.s - a.s);
  },
  // 지금 바로 지을 수 있는 건물이 있는, 공사 자리가 빈 직할 취락
  buildable(f) {
    if (!this.has('buildWhy') || typeof BUILDINGS === 'undefined') return { n: 0 };
    let n = 0, first = '';
    for (const r of owned(f.id)) {
      if (!r.queue || r.queue.length) continue;
      const k = Object.keys(BUILDINGS).find(key => buildWhy(f, r, key) === '');
      if (k) { n++; if (!first) first = `${r.name}에 ${BUILDINGS[k].name}`; }
    }
    return { n, first };
  },
  // 이번 해에 내릴 결정: 비어 있는 결정 + 위험·기회 가운데 손으로 답할 수 있는 것
  acts(f, risks = this.risks(f), chances = this.chances(f)) {
    const out = [], add = (k, icon, t, why, go, tab, s) => out.push({ k, icon, t, why, go, tab, s });
    if (!f.research.cur) add('research', '📜', '연구 고르기', '연구가 비어 있다 — 올해 연구 점수가 버려진다', "UI.goTab('tech')", '기술', 100);
    const R = risks.reduce((m, x) => (m[x.k] = x, m), {}), C = chances.reduce((m, x) => (m[x.k] = x, m), {});
    if (R.famine) add('famine', '🌾', '식량 대책', '세금을 줄이거나 곳간·관개를 지어 식량을 늘려라', "UI.goTab('economy')", '경제', 96);
    if (C.state) add('state', '🏛', '국가 선포', C.state.why, C.state.go, C.state.tab, 94);
    if (C.stage) add('stage', '⬆', '단계 올리기', C.stage.why, C.stage.go, C.stage.tab, 90);
    if (R.demand) add('demand', '📣', '요구에 답하기', R.demand.why, R.demand.go, R.demand.tab, 60 + R.demand.s / 3);
    if (R.succ && !f.ruler.heir) add('heir', '👑', '후계자 책봉', R.succ.why, R.succ.go, R.succ.tab, 78);
    if (R.gentry) add('gentry', '🏯', '호족 다루기', R.gentry.why, R.gentry.go, R.gentry.tab, 55 + R.gentry.s / 4);
    if (R.supply) add('supply', '🍚', '굶는 군대 물리기', R.supply.why, R.supply.go, R.supply.tab, 82);
    if (R.invaded) add('invaded', '⚔', '침입 막기', R.invaded.why, R.invaded.go, R.invaded.tab, 88);
    const b = this.buildable(f);
    if (b.n) add('build', '🔨', `건설 (${b.n}곳 빔)`, `${b.first} 등을 바로 지을 수 있다`, "UI.goTab('build')", '건설', 30);
    return out.sort((a, b) => b.s - a.s);
  },
  of(f) { const risks = this.risks(f), chances = this.chances(f); return { risks, chances, acts: this.acts(f, risks, chances) }; },
};
