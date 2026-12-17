// ===== 기술 방식 고르기 · 기술체계 보기 (화면 전용, 규칙은 inst.js·civ.js·game.js) =====
// 연결 관계는 손으로 적지 않고 규칙 코드에서 읽어 낸다. 규칙이 바뀌면 그림도 따라 바뀐다.

const TV = {
  sg: v => (v > 0 ? '+' : '') + v,
  fxText(o) { return Object.entries(o || {}).filter(([, v]) => v).map(([k, v]) => `${FX_NAMES[k] || k} ${v > 0 ? '+' : ''}${Math.abs(v) < 1 ? Math.round(v * 100) + '%' : v}`).join(', '); },
  attText(o) { return Object.entries(o || {}).map(([g, v]) => `<span class="${v > 0 ? 'pos' : 'neg'}">${SOC[g].name} ${TV.sg(v)}</span>`).join(' '); },
  varLine(V) {
    const extra = [V.central ? `중앙 통제 ${TV.sg(V.central)}` : '', V.legit ? `정당성 ${TV.sg(V.legit)}` : '', V.foreign ? `외래 문물 ${TV.sg(V.foreign)}` : '', V.cult ? `국가 제례가 ${FAITHS[V.cult].name}이면 정당성 +3` : ''].filter(Boolean).join(' · ');
    return `<small class="pos">${TV.fxText(V.fx) || '추가 효과 없음'}${extra ? ' · ' + extra : ''}</small>${V.att ? `<small>${TV.attText(V.att)}</small>` : ''}`;
  },
};

// ---------- 규칙 코드에서 연결 읽기 ----------
const TECH_LINKS = (() => {
  let cache = null;
  const ids = src => [...String(src).matchAll(/hasTech\(\w+,\s*'(\w+)'\)/g)].map(m => m[1]);
  return () => {
    if (cache) return cache;
    const L = {}; for (const t of TECHS) L[t.id] = { bld: [], unit: [], stage: [], law: [], pol: [], trad: [], tech: [], soc: {}, path: [], sys: [] };
    const put = (id, k, v) => { if (L[id] && !L[id][k].includes(v)) L[id][k].push(v); };
    for (const k in BUILDINGS) if (BUILDINGS[k].tech) put(BUILDINGS[k].tech, 'bld', k);
    for (const u in UNITS) if (UNITS[u].tech) put(UNITS[u].tech, 'unit', u);
    STAGES.forEach((S, i) => { if (S.req && S.req.tech) put(S.req.tech, 'stage', i); });
    if (typeof STATE_REQ !== 'undefined' && STATE_REQ.tech) put(STATE_REQ.tech, 'stage', 5);
    for (const k in LAWS) for (const o in LAWS[k].opts) { const O = LAWS[k].opts[o]; if (O.req) ids(O.req).forEach(id => put(id, 'law', k + '.' + o)); }
    for (const k in POLICY2) if (POLICY2[k].req) ids(POLICY2[k].req).forEach(id => put(id, 'pol', k));
    for (const k in TRADITIONS) ids(TRADITIONS[k].cond).forEach(id => put(id, 'trad', k));
    for (const k in TECH_COND) ids(TECH_COND[k]).forEach(id => id !== k && put(id, 'tech', k));
    // 한 해의 문명 계산(civYear)에서: 어느 줄에 쓰였는지로 사회 집단·발전 경로·중앙 통제·정당성·외래 문물을 가린다
    for (const line of String(civYear).split('\n')) {
      const found = ids(line); if (!found.length) continue;
      const key = (line.match(/^\s*(\w+):/) || [])[1];
      for (const id of found) {
        if (key && SOC[key]) L[id].soc[key] = 1;
        else if (key && PATHS[key]) put(id, 'path', key);
        else if (/\bcen\b/.test(line)) put(id, 'sys', 'central');
        else if (/\blg\b/.test(line)) put(id, 'sys', 'legit');
        else if (/fTarget/.test(line)) put(id, 'sys', 'foreign');
      }
    }
    return (cache = L);
  };
})();

Object.assign(UI, {
  // 기술을 누르면: 들여오는 길이 있으면 고르는 창, 없으면 바로 연구
  techPick(id) {
    const f = G.factions[G.player], t = TECH_BY[id], vs = TECH_ROUTES[id];
    if (!vs || (f.techVar && f.techVar[id])) return this.act(setResearch(G.player, id));
    const raw = TECH_COND[id] ? TECH_COND[id](f) : null, best = bestVariant(f, t);
    const row = (v, V) => {
      const b = varBlock(f, t, v), cost = Math.round(techCost(f, t) / varCostMul(f, t) * (V.cost || 1));
      return `<button class="lawopt varopt" ${b ? 'disabled' : ''} onclick="UI.close();UI.act(setResearch(G.player,'${id}','${v}'))">
        <b>${V.name}${v === best ? ' <small class="muted">· 우리 사회에 가장 맞음</small>' : ''}<span class="vcost">${cost} RP${V.cost && V.cost !== 1 ? ` (×${V.cost})` : ''}</span></b>
        <small>${V.desc}</small>${TV.varLine(V)}${V.hist ? `<small class="muted">${V.hist}</small>` : ''}${b ? `<small class="why">조건: ${b}</small>` : ''}</button>`;
    };
    this.modal(`<h2>${t.name} — 어디서 어떻게 들여올까?</h2>
      <p class="small muted">${t.desc}</p>
      <p class="small">기술의 기본 효과는 어느 길이든 같습니다. 길마다 비용과 사회·중앙 통제·정당성에 주는 영향이 다릅니다. 열리는 길은 우리 사회와 교류 상대에 따라 달라집니다. 들어온 기술이 어떤 모습(예: 장부의 문자, 의례의 문자)으로 자리 잡는지는 정착이 절반쯤 되었을 때 나라의 성격으로 정해집니다.</p>
      ${Object.entries(vs).map(([v, V]) => row(v, V)).join('')}
      <button class="lawopt varopt" ${raw ? 'disabled' : ''} onclick="UI.close();UI.act(setResearch(G.player,'${id}','plain'))"><b>기본 길<span class="vcost">${Math.round(techCost(f, t) / varCostMul(f, t))} RP</span></b><small>특별한 길 없이 익힌다. 추가 효과도 부작용도 없다.</small>${raw ? `<small class="why">조건: ${raw}</small>` : ''}</button>
      <div class="row"><button class="btn ghost" onclick="UI.close()">닫기</button></div>`);
  },
  techVarLabel(f, t) {
    const V = varOf(f, t.id); if (V) return V.name;
    if (f.research.cur === t.id && f.research.var) return TECH_ROUTES[t.id][f.research.var].name;
    return '';
  },

  // ---------- 기술체계 보기 ----------
  techMap(sel) {
    const f = G.factions[G.player]; if (!f) return;
    this.tvSel = sel || this.tvSel || f.research.cur || TECHS[0].id;
    const BR = Object.keys(TECH_BRANCHES), W = 168, H = 34, GX = 34, GY = 10, X0 = 70, Y0 = 26;
    // 갈래(행) × 단계(열) 배치
    const pos = {}, rowsH = [];
    let y = Y0;
    for (const br of BR) {
      let maxN = 1;
      for (let s = 0; s <= 3; s++) {
        const ts = TECHS.filter(t => t.br === br && t.stage === s && !t.future);
        ts.forEach((t, i) => pos[t.id] = { x: X0 + s * (W + GX), y: y + i * (H + 6) });
        maxN = Math.max(maxN, ts.length);
      }
      rowsH.push({ br, y, h: maxN * (H + 6) }); y += maxN * (H + 6) + GY;
    }
    const gw = X0 + 4 * (W + GX), gh = y;
    const L = TECH_LINKS(), sl = this.tvSel, S = L[sl] || {};
    const near = new Set([sl, ...((TECH_BY[sl] || {}).req || []), ...TECHS.filter(t => t.req.includes(sl)).map(t => t.id), ...(S.tech || [])]);
    // 선행 관계 선
    let edges = '';
    for (const t of TECHS) for (const r of t.req) {
      if (!pos[t.id] || !pos[r]) continue;
      const a = pos[r], b = pos[t.id], hot = t.id === sl || r === sl;
      edges += `<path d="M${a.x + W},${a.y + H / 2} C${a.x + W + GX / 2 + 10},${a.y + H / 2} ${b.x - GX / 2 - 10},${b.y + H / 2} ${b.x},${b.y + H / 2}" class="tv-e ${hot ? 'hot' : ''}"/>`;
    }
    for (const k of S.tech || []) if (pos[k]) { const a = pos[sl], b = pos[k]; edges += `<path d="M${a.x + W / 2},${a.y + H} L${b.x + W / 2},${b.y}" class="tv-e cond"/>`; }
    const st = t => techState(f, t);
    const nodes = TECHS.filter(t => pos[t.id]).map(t => {
      const p = pos[t.id], s = st(t), hasV = !!TECH_ROUTES[t.id] || !!TECH_FORMS[t.id];
      const Fm = formOf(f, t.id), vl = [this.techVarLabel(f, t), Fm && Fm.name].filter(Boolean).join(' · ');
      const am = affMul(f, t), shade = am < 0.95 ? `fill-opacity:${(0.35 + (1 - am) * 2.4).toFixed(2)}` : '', ad = hasTech(f, t.id) ? adoptOf(f, t.id) : 100, per = 2 * (W + H);
      return `<g class="tv-n ${s} ${t.id === sl ? 'sel' : ''} ${near.has(t.id) ? 'near' : ''} ${f.research.cur === t.id ? 'cur' : ''} ${am < 0.95 ? 'aff' : am > 1.05 ? 'strange' : ''}" onclick="UI.techMap('${t.id}')">
        <title>${esc(t.name)} — 친화 ×${am.toFixed(2)}${hasTech(f, t.id) ? ` · 정착 ${Math.round(ad)}%` : ''}</title>
        <rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="4" style="${shade}"/>
        ${ad < 100 ? `<rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="4" class="tv-adopt" stroke-dasharray="${(per * ad / 100).toFixed(0)} ${per}"/>` : ''}
        <text x="${p.x + 7}" y="${p.y + 14}" class="t1">${esc(t.name)}${hasV ? ' ◇' : ''}</text>
        <text x="${p.x + 7}" y="${p.y + 28}" class="t2">${vl ? esc(vl) + (ad < 100 ? ` ${Math.round(ad)}%` : '') : s === 'done' ? (ad < 100 ? `정착 ${Math.round(ad)}%` : '습득') : s === 'open' ? techCost(f, t) + ' RP' : s === 'cond' ? '조건 미충족' : s === 'req' ? '선행 기술 필요' : '단계 필요'}</text></g>`;
    }).join('');
    const X = xpOf(f), xmax = Math.max(20, ...Object.values(X));
    const rowsLbl = rowsH.map(r => `<text x="6" y="${r.y + 18}" class="tv-br">${TECH_BRANCHES[r.br]}</text><rect x="6" y="${r.y + 24}" width="${(52 * (X[r.br] || 0) / xmax).toFixed(1)}" height="4" class="tv-xp"><title>실천 경험 ${fmt(X[r.br] || 0, 1)}</title></rect><line x1="0" x2="${gw}" y1="${r.y - GY / 2}" y2="${r.y - GY / 2}" class="tv-sep"/>`).join('');
    const colsLbl = [0, 1, 2, 3].map(s => `<text x="${X0 + s * (W + GX) + W / 2}" y="16" class="tv-col">${STAGES[s].name}</text>`).join('');
    const svg = `<svg class="tv" viewBox="0 0 ${gw} ${gh}" width="${gw}" height="${gh}">${colsLbl}${rowsLbl}${edges}${nodes}</svg>`;
    this.modal(`<div class="tvwrap"><div class="tvhead"><h2>기술체계</h2><small class="muted">기술을 누르면 나라의 어디와 이어지는지 오른쪽에 보입니다. 진한 칸은 우리 나라에 맞는 기술, 금빛 테두리는 정착도, 갈래 이름 아래 막대는 실천 경험입니다. ◇는 길이나 모습을 고를 수 있는 기술입니다.</small><button class="btn ghost sm" onclick="UI.close()">닫기</button></div>
      <div class="tvbody"><div class="tvgraph">${svg}</div><div class="tvside">${this.techSide(f, sl)}</div></div></div>`);
  },
  techSide(f, id) {
    const t = TECH_BY[id]; if (!t) return '';
    const L = TECH_LINKS()[id], c = civOf(f), s = techState(f, t);
    const li = (lab, arr) => arr.length ? `<div class="tvl"><b>${lab}</b>${arr.join('')}</div>` : '';
    const chip = (txt, ok, tip) => `<span class="chip ${ok === true ? 'ok' : ok === false ? 'no' : ''}" ${tip ? `title="${esc(tip)}"` : ''}>${txt}</span>`;
    const opens = [
      ...L.bld.map(k => chip(`${BUILDINGS[k].icon} ${BUILDINGS[k].name}`, null, BUILDINGS[k].desc)),
      ...L.unit.map(u => chip(`⚔ ${UNITS[u].name}`, null, UNITS[u].note)),
    ];
    const polity = L.stage.map(i => chip(i === 5 ? '국가 선포' : `${STAGES[i].name} 단계`, f.stage >= i, '이 기술이 있어야 오를 수 있다'));
    const laws = L.law.map(x => { const [k, o] = x.split('.'), O = LAWS[k].opts[o]; return chip(`⚖ ${LAWS[k].name}: ${O.name}`, c.laws[k] === o ? true : null, O.desc); });
    const pols = L.pol.map(k => chip(`📜 ${POLICY2[k].name}`, c.pol[k] ? true : null, POLICY2[k].desc));
    const trads = L.trad.map(k => chip(`🏛 ${TRADITIONS[k].name}`, c.trad[k] ? true : null, TRADITIONS[k].why));
    const techs = L.tech.map(k => chip(`🔬 ${TECH_BY[k].name}의 조건`, hasTech(f, k), ''));
    const SYS = { central: '중앙 통제력', legit: '정당성', foreign: '외래 문물' };
    const soc = [...Object.keys(L.soc).map(g => chip(`👥 ${SOC[g].name} 증가`, null, SOC[g].desc)), ...L.path.map(p => chip(`${PATHS[p].icon} ${PATHS[p].name} 성향`, c.char === p ? true : null, PATHS[p].good)), ...L.sys.map(k => chip(`◎ ${SYS[k]}`, null))];
    const vs = TECH_ROUTES[id], my = f.techVar && f.techVar[id];
    const varRows = vs ? Object.entries(vs).map(([v, V]) => { const b = my ? null : varBlock(f, t, v);
      return `<div class="tvv ${my === v ? 'on' : b ? 'off' : ''}"><b>${V.name}${my === v ? ' ✔' : ''}<span class="vcost">×${V.cost || 1}</span></b><small>${V.desc}</small>${TV.varLine(V)}${!my && b ? `<small class="why">우리 나라: ${b}</small>` : !my ? '<small class="pos">우리 나라: 고를 수 있음</small>' : ''}</div>`; }).join('') : '';
    const stateTxt = { done: '습득함', open: `연구 가능 · ${techCost(f, t)} RP`, req: '선행 기술 필요: ' + t.req.filter(x => !hasTech(f, x)).map(x => TECH_BY[x].name).join(', '), cond: '조건: ' + techCond(f, t), stage: `${STAGES[t.stage].name} 단계 필요`, future: '향후 확장' }[s];
    return `<h3>${t.name}</h3><p class="small">${t.desc}</p><p class="small ${s === 'open' ? 'pos' : s === 'done' ? 'muted' : 'warn-text'}">${stateTxt}</p>
      ${s === 'open' && f.research.cur !== id ? `<button class="btn sm" onclick="UI.close();UI.techPick('${id}')">연구하기</button>` : ''}
      ${s !== 'done' && !t.future && f.research.cur !== id && !autoOf(f).rq.some(q => q.id === id) ? `<button class="btn sm ghost" onclick="UI.close();UI.rqPick('${id}')">연구 대기열에 넣기</button>` : ''}
      <div class="tvl"><b>기본 효과</b><span class="small pos">${TV.fxText(t.fx)}</span></div>
      ${li('여는 것', opens)}${li('정치체 발전', polity)}${li('제도·법', laws)}${li('정책', pols)}${li('전통이 생기는 조건', trads)}${li('다른 기술', techs)}
      ${li('사회·국가 특성에 주는 영향', soc)}
      ${this.techCivSide(f, id)}
      ${vs ? `<div class="tvl"><b>들여오는 길 ${my ? '(고른 길)' : '(연구할 때 하나를 고른다)'}</b>${varRows}</div>` : ''}`;
  },

  // ---------- 기술과 나라 (techciv.js) ----------
  techPush(id) { this.act(pushAdopt(G.player, id)); if (!$('#modal').classList.contains('hidden')) this.techMap(id); },
  techReform(id, k) { this.act(reformForm(G.player, id, k)); if (!$('#modal').classList.contains('hidden')) this.techMap(id); },
  techForm(id, k) { this.act(pickForm(G.player, id, k)); if (!$('#modal').classList.contains('hidden')) this.techMap(id); },
  affText(f, t) { const A = techAffinity(f, t); return A.why.map(w => `${w.v > 0 ? '▲' : '▼'} ${w.t}`).join('\n'); },
  techCivTag(f, t) {
    const am = affMul(f, t), hp = hardPath(f, t), out = [];
    if (!hasTech(f, t.id) && !t.future) {
      if (am <= 0.92) out.push(`<em class="aff good" title="${esc(this.affText(f, t))}">우리에게 맞음 ×${am.toFixed(2)}</em>`);
      else if (am >= 1.08) out.push(`<em class="aff bad" title="${esc(this.affText(f, t))}">낯선 기술 ×${am.toFixed(2)}</em>`);
      if (hp > 1) out.push(`<em class="aff bad" title="조건을 채우지 못해 비싸게 배운다">어려운 길 ×${hp}</em>`);
    }
    if (hasTech(f, t.id)) {
      const a = adoptOf(f, t.id), Fm = formOf(f, t.id);
      if (a < 100) out.push(`<em class="adopt" title="사회에 자리 잡는 중: 효과도 이만큼만 나타난다"><i style="width:${a.toFixed(0)}%"></i>정착 ${Math.round(a)}%</em>`);
      if (Fm) out.push(`<em class="form" title="${esc(Fm.desc)}">${Fm.name}</em>`);
    }
    return out.length ? `<div class="tctags">${out.join('')}</div>` : '';
  },
  techCivBlock(f) {
    const X = xpOf(f), cur = f.research.cur && TECH_BY[f.research.cur];
    const adopting = f.techs.filter(id => adoptOf(f, id) < 100);
    const xpRow = Object.keys(XP_NAMES).map(b => `<span title="실천 경험: 하는 일에서 쌓인다. 같은 갈래 연구에 그대로, 다른 갈래에 1/4이 더해진다">${XP_NAMES[b]} <b>${fmt(X[b], 0)}</b></span>`).join(' · ');
    const row = id => {
      const t = TECH_BY[id], a = adoptOf(f, id), S = TECH_SOC[id] || {}, sp = adoptSpeed(f, id), pb = pushBlock(f, id), FM = TECH_FORMS[id], Fm = formOf(f, id);
      const pick = FM && !Fm ? `<select onchange="UI.techForm('${id}', this.value)"><option value="">모습: 저절로 (${FM[bestForm(f, id)].name})</option>${Object.entries(FM).map(([k, V]) => `<option value="${k}" ${f.formPick && f.formPick[id] === k ? 'selected' : ''}>${V.name}</option>`).join('')}</select>` : Fm ? `<small class="pos">${Fm.name}</small>` : '';
      return `<div class="aq"><span><b>${t.name}</b> ${bar(a, 100)} <small class="muted">${Math.round(a)}% · 해마다 +${fmt(sp.v, 1)}${(S.up || []).length ? ` · 반김 ${S.up.map(g => SOC[g].name).join('·')}` : ''}${(S.down || []).length ? ` · <span class="neg">꺼림 ${S.down.map(g => SOC[g].name).join('·')}</span>` : ''}</small></span>
        <span>${pick}<button class="btn xs" ${pb ? 'disabled' : ''} title="${esc(pb || `재화 ${TC.pushCost.wealth}·영향력 ${TC.pushCost.inf}: 정착 +${TC.pushAmt}, 꺼리는 집단의 반발이 ${TC.pushYears}년 동안 커진다`)}" onclick="UI.techPush('${id}')">밀어붙이기</button></span></div>`;
    };
    return `<div class="kv"><span>실천 경험</span><b class="small">${xpRow}</b></div>
      ${cur ? `<div class="kv"><span>경험이 연구에 더하는 몫</span><b>+${fmt(f.tcXpRp || xpRp(f), 1)}/년</b></div>` : ''}
      ${adopting.length ? `<details class="civ" open><summary>자리 잡는 중인 기술 (${adopting.length})</summary><p class="small muted">얻은 기술은 몇 해에 걸쳐 사회에 자리 잡고, 효과도 그만큼만 나타납니다. 꺼리는 집단이 무거우면 느리고, 그동안 그 집단의 태도가 떨어집니다. 절반쯤 자리 잡으면 나라의 성격에 따라 모습이 정해집니다.</p>${adopting.map(row).join('')}</details>` : ''}`;
  },
  techCivSide(f, id) {
    const t = TECH_BY[id], A = techAffinity(f, t), S = TECH_SOC[id] || {}, FM = TECH_FORMS[id], Fm = formOf(f, id), c = civOf(f);
    const fits = FM ? formFits(f, id) : [], top = fits.length ? fits[0].v : 0;
    const formRows = FM ? Object.entries(FM).map(([k, V]) => { const fit = fits.find(x => x.k === k).v, mine = f.techForm && f.techForm[id] === k, picked = f.formPick && f.formPick[id] === k;
      return `<div class="tvv ${mine ? 'on' : ''}"><b>${V.name}${mine ? ' ✔' : picked ? ' (고름)' : ''}<span class="vcost">적합 ${fit.toFixed(2)}${fit === top ? ' · 가장 맞음' : ''}</span></b><small>${V.desc}</small><small class="pos">${TV.fxText(V.fx)}${V.legit ? ` · 정당성 +${V.legit}` : ''}${V.central ? ` · 중앙 ${TV.sg(V.central)}` : ''}${V.path ? ' · 성향 ' + Object.keys(V.path).map(p => PATHS[p].name).join('·') : ''}</small>${V.att ? `<small>${TV.attText(V.att)}</small>` : ''}${V.hist ? `<small class="muted">${V.hist}</small>` : ''}${!Fm && !mine ? `<button class="btn xs" onclick="UI.techForm('${id}','${k}')">이 모습으로</button>` : ''}${Fm && !mine && REFORM.ids.includes(id) ? (rb => `<button class="btn xs" ${rb ? 'disabled' : ''} title="${esc(rb || `${costText(REFORM.cost(f))} · 결속 −${REFORM.coh} · 정착이 ${REFORM.adoptTo}%로 돌아가 다시 자리 잡는다 · ${REFORM.cool}년에 한 번`)}" onclick="UI.techReform('${id}','${k}')">개혁: 이 모습으로</button>`)(reformBlock(f, id, k)) : ''}</div>`; }).join('') : '';
    const res = Object.entries(RESONANCE).filter(([k, R]) => R.why.includes(t.name.slice(0, 2)) || String(R.cond).includes(`'${id}'`) || String(R.cond).includes(`.${id} `) || String(R.cond).includes(`.${id} ===`));
    return `<div class="tvl"><b>우리 나라와의 친화 ×${A.m.toFixed(2)} ${A.m < 0.95 ? '(맞는 기술)' : A.m > 1.05 ? '(낯선 기술)' : ''}</b>${A.why.map(w => `<span class="chip ${w.v > 0 ? 'ok' : 'no'}">${w.v > 0 ? '▲' : '▼'} ${esc(w.t)}</span>`).join('') || '<small class="muted">특별한 요인 없음</small>'}${hardPath(f, t) > 1 ? `<small class="why">어려운 길: 조건(${esc(TECH_COND[id](f))})을 채우지 못해 비용 ×${hardPath(f, t)}</small>` : ''}</div>
      <div class="tvl"><b>정착: 반기는·꺼리는 집단</b>${(S.up || []).map(g => `<span class="chip ok">👍 ${SOC[g].name}</span>`).join('')}${(S.down || []).map(g => `<span class="chip no">👎 ${SOC[g].name}</span>`).join('')}${S.why ? `<small class="muted">${S.why} [가설]</small>` : ''}
        ${hasTech(f, id) ? `<small>정착 ${Math.round(adoptOf(f, id))}% · 해마다 +${fmt(adoptSpeed(f, id).v, 1)}</small>` : ''}</div>
      ${FM ? `<div class="tvl"><b>자리 잡을 모습 ${Fm ? (REFORM.ids.includes(id) ? '(정해짐 · 대가를 치르고 개혁할 수 있다)' : '(정해짐)') : '(정착 50%에서 정해진다. 맞지 않는 모습을 고르면 정착이 느려진다)'}</b>${formRows}</div>` : ''}
      ${res.length ? `<div class="tvl"><b>낄 수 있는 공명</b>${res.map(([k, R]) => `<span class="chip ${c.res && c.res[k] ? 'ok' : ''}" title="${esc(R.why)}">✨ ${R.name}${c.res && c.res[k] ? '' : c.resCnt && c.resCnt[k] ? ` ${c.resCnt[k]}/${R.years}년` : ''}</span>`).join('')}</div>` : ''}`;
  },
  civResBlock(f) {
    const c = civOf(f), on = Object.keys(c.res || {});
    return `<details class="civ" ${on.length ? 'open' : ''}><summary>공명 — 기술이 만든 나라의 특성 (${on.length})</summary>
      <p class="small muted">기술의 모습과 지리·신앙·정책이 함께 갖춰져 몇 해 이어지면 공명이 생깁니다. 조건이 깨지면 ${TC.resYearsOff}년 뒤 흩어지고 기억에 남습니다.</p>
      ${on.map(k => { const R = RESONANCE[k]; return `<div class="trad on"><b>✨ ${R.name}</b> <small>${yearStr(c.res[k])} 형성${c.resOff && c.resOff[k] ? ` · <span class="neg">조건이 깨진 지 ${c.resOff[k]}년</span>` : ''}</small><small>${R.desc} ${R.hist || ''}</small><small class="pos">${TV.fxText(R.fx)}${R.legit ? ` · 정당성 +${R.legit}` : ''}${R.foreign ? ` · 외래 문물 +${R.foreign}` : ''}</small></div>`; }).join('')}
      <h5>생길 수 있는 공명</h5>${Object.entries(RESONANCE).filter(([k]) => !(c.res && c.res[k])).map(([k, R]) => `<div class="trad"><b>${R.name}</b>${c.resCnt && c.resCnt[k] ? ` <small class="pos">${c.resCnt[k]}/${R.years}년</small>` : ''}<small class="muted">조건: ${R.why} · ${R.years}년</small></div>`).join('')}</details>`;
  },
});
