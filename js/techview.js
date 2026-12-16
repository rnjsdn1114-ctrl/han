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
  // 기술을 누르면: 방식이 있으면 고르는 창, 없으면 바로 연구
  techPick(id) {
    const f = G.factions[G.player], t = TECH_BY[id], vs = TECH_VARIANTS[id];
    if (!vs || (f.techVar && f.techVar[id])) return this.act(setResearch(G.player, id));
    const raw = TECH_COND[id] ? TECH_COND[id](f) : null, best = bestVariant(f, t);
    const row = (v, V) => {
      const b = varBlock(f, t, v), cost = Math.round(techCost(f, t) / varCostMul(f, t) * (V.cost || 1));
      return `<button class="lawopt varopt" ${b ? 'disabled' : ''} onclick="UI.close();UI.act(setResearch(G.player,'${id}','${v}'))">
        <b>${V.name}${v === best ? ' <small class="muted">· 우리 사회에 가장 맞음</small>' : ''}<span class="vcost">${cost} RP${V.cost && V.cost !== 1 ? ` (×${V.cost})` : ''}</span></b>
        <small>${V.desc}</small>${TV.varLine(V)}${V.hist ? `<small class="muted">${V.hist}</small>` : ''}${b ? `<small class="why">조건: ${b}</small>` : ''}</button>`;
    };
    this.modal(`<h2>${t.name} — 어떤 방식으로?</h2>
      <p class="small muted">${t.desc}</p>
      <p class="small">기술의 기본 효과는 어느 방식이든 같습니다. 방식은 비용과, 사회·중앙 통제·정당성에 주는 영향이 다릅니다. 열리는 방식은 우리 사회의 신앙·사회 집단·국가 성격에 따라 달라지고, 익힌 뒤에는 바꿀 수 없습니다.</p>
      ${Object.entries(vs).map(([v, V]) => row(v, V)).join('')}
      <button class="lawopt varopt" ${raw ? 'disabled' : ''} onclick="UI.close();UI.act(setResearch(G.player,'${id}','plain'))"><b>기본 방식<span class="vcost">${Math.round(techCost(f, t) / varCostMul(f, t))} RP</span></b><small>특별한 방식 없이 익힌다. 추가 효과도 부작용도 없다.</small>${raw ? `<small class="why">조건: ${raw}</small>` : ''}</button>
      <div class="row"><button class="btn ghost" onclick="UI.close()">닫기</button></div>`);
  },
  techVarLabel(f, t) {
    const V = varOf(f, t.id); if (V) return V.name;
    if (f.research.cur === t.id && f.research.var) return TECH_VARIANTS[t.id][f.research.var].name;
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
      const p = pos[t.id], s = st(t), vl = this.techVarLabel(f, t), hasV = !!TECH_VARIANTS[t.id];
      return `<g class="tv-n ${s} ${t.id === sl ? 'sel' : ''} ${near.has(t.id) ? 'near' : ''} ${f.research.cur === t.id ? 'cur' : ''}" onclick="UI.techMap('${t.id}')">
        <rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="4"/>
        <text x="${p.x + 7}" y="${p.y + 14}" class="t1">${esc(t.name)}${hasV ? ' ◇' : ''}</text>
        <text x="${p.x + 7}" y="${p.y + 28}" class="t2">${vl ? esc(vl) : s === 'done' ? '습득' : s === 'open' ? techCost(f, t) + ' RP' : s === 'cond' ? '조건 미충족' : s === 'req' ? '선행 기술 필요' : '단계 필요'}</text></g>`;
    }).join('');
    const rowsLbl = rowsH.map(r => `<text x="6" y="${r.y + 18}" class="tv-br">${TECH_BRANCHES[r.br]}</text><line x1="0" x2="${gw}" y1="${r.y - GY / 2}" y2="${r.y - GY / 2}" class="tv-sep"/>`).join('');
    const colsLbl = [0, 1, 2, 3].map(s => `<text x="${X0 + s * (W + GX) + W / 2}" y="16" class="tv-col">${STAGES[s].name}</text>`).join('');
    const svg = `<svg class="tv" viewBox="0 0 ${gw} ${gh}" width="${gw}" height="${gh}">${colsLbl}${rowsLbl}${edges}${nodes}</svg>`;
    this.modal(`<div class="tvwrap"><div class="tvhead"><h2>기술체계</h2><small class="muted">기술을 누르면 그 기술이 나라의 어디와 이어지는지 오른쪽에 보입니다. ◇는 방식을 고를 수 있는 기술입니다.</small><button class="btn ghost sm" onclick="UI.close()">닫기</button></div>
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
    const vs = TECH_VARIANTS[id], my = f.techVar && f.techVar[id];
    const varRows = vs ? Object.entries(vs).map(([v, V]) => { const b = my ? null : varBlock(f, t, v);
      return `<div class="tvv ${my === v ? 'on' : b ? 'off' : ''}"><b>${V.name}${my === v ? ' ✔' : ''}<span class="vcost">×${V.cost || 1}</span></b><small>${V.desc}</small>${TV.varLine(V)}${!my && b ? `<small class="why">우리 나라: ${b}</small>` : !my ? '<small class="pos">우리 나라: 고를 수 있음</small>' : ''}</div>`; }).join('') : '';
    const stateTxt = { done: '습득함', open: `연구 가능 · ${techCost(f, t)} RP`, req: '선행 기술 필요: ' + t.req.filter(x => !hasTech(f, x)).map(x => TECH_BY[x].name).join(', '), cond: '조건: ' + techCond(f, t), stage: `${STAGES[t.stage].name} 단계 필요`, future: '향후 확장' }[s];
    return `<h3>${t.name}</h3><p class="small">${t.desc}</p><p class="small ${s === 'open' ? 'pos' : s === 'done' ? 'muted' : 'warn-text'}">${stateTxt}</p>
      ${s === 'open' && f.research.cur !== id ? `<button class="btn sm" onclick="UI.close();UI.techPick('${id}')">연구하기</button>` : ''}
      ${s !== 'done' && !t.future && f.research.cur !== id && !autoOf(f).rq.some(q => q.id === id) ? `<button class="btn sm ghost" onclick="UI.close();UI.rqPick('${id}')">연구 대기열에 넣기</button>` : ''}
      <div class="tvl"><b>기본 효과</b><span class="small pos">${TV.fxText(t.fx)}</span></div>
      ${li('여는 것', opens)}${li('정치체 발전', polity)}${li('제도·법', laws)}${li('정책', pols)}${li('전통이 생기는 조건', trads)}${li('다른 기술', techs)}
      ${li('사회·국가 특성에 주는 영향', soc)}
      ${vs ? `<div class="tvl"><b>방식 ${my ? '(고른 방식)' : '(연구할 때 하나를 고른다)'}</b>${varRows}</div>` : ''}`;
  },
});
