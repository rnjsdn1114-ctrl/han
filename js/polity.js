// ===== 취락에서 정치체로: 형성의 바탕 · 형성의 길 · 독립 취락의 자율과 소국의 탄생 =====
// 나라는 인구와 땅이 차면 저절로 서지 않는다. 사람들을 하나로 묶는 '바탕'이 쌓여야 한다.
// 바탕은 일곱 가지다: 교역과 상호 의존, 공동 방어, 맹주와 유력 집단의 결합, 권력의 세습, 조세와 공납, 제의와 권위, 정복.
// 바탕은 해마다 실제 상태(교역 관계·강한 이웃·복속 취락·상속법·공납 수입·정당성·승전)에서 읽어 천천히 따라간다.
// 바탕 셋이 겹치면 '형성의 길'이 된다: 연맹·정복·제의·교역. 길은 하나로 정해져 있지 않고, 가장 강한 길로 다음 단계에 오른다.
// 근거: 삼한 소국의 연맹과 목지국 진왕 [기록: 삼국지 위서 동이전], 사로국 6촌 연합 [기록: 삼국사기], 변진의 철 교역 [기록],
// 국읍의 천군·소도 [기록]. 길의 구분과 모든 수치는 [가설].

const BASIS = {
  trade: { name: '교역과 상호 의존', short: '교역', why: '교역 관계·시장·교역 수입' },
  defense: { name: '공동 방어', short: '방어', why: '더 강한 이웃·전쟁·적의 침입' },
  chiefs: { name: '맹주와 유력 집단의 결합', short: '결합', why: '복속·혼인으로 묶인 취락, 끌어들인 맹주' },
  heredity: { name: '권력의 세습', short: '세습', why: '직계 상속·순탄한 계승·후계자·우두머리의 정당성' },
  tribute: { name: '조세와 공납', short: '공납', why: '공납·조공 수입, 기록과 호적' },
  rite: { name: '제의와 권위', short: '제의', why: '정당성·제단·국가 제례를 믿는 이' },
  conquest: { name: '정복', short: '정복', why: '승전·정복한 땅' },
};
const FORM_PATHS = {
  confed: { name: '연맹', parts: ['chiefs', 'defense', 'trade'], desc: '여러 읍락의 수장들이 공동의 위협과 교역으로 묶인다',
    state: '여러 읍락의 수장들이 한 사람을 왕으로 받들었다', hist: '[기록: 삼한 소국 연맹, 사로 6촌] [가설: 길의 구분]' },
  conquest: { name: '정복', parts: ['conquest', 'defense', 'tribute'], desc: '싸워 이긴 세력이 이웃을 꺾고 공납을 받는다',
    state: '싸움으로 이웃을 꺾고 공납을 받으며 왕권을 세웠다', hist: '[기록: 고구려의 주변 복속과 공납] [가설]' },
  rite: { name: '제의', parts: ['rite', 'heredity', 'chiefs'], desc: '하늘과 조상의 제사를 주관하는 집안이 권위를 쥔다',
    state: '하늘과 조상의 제사를 주관하던 집안이 왕이 되었다', hist: '[기록: 천군·소도, 시조 신화] [가설]' },
  trade: { name: '교역', parts: ['trade', 'tribute', 'heredity'], desc: '포구와 시장, 쇠의 흐름을 쥔 세력이 이웃을 묶는다',
    state: '포구와 시장을 쥔 세력이 물자의 흐름으로 이웃을 묶었다', hist: '[기록: 변진의 철 교역, 낙랑·왜와의 교역] [가설]' },
};
// 다음 단계에 오르는 데 필요한 가장 강한 길의 힘 (0~1) [가설]
const FORM_NEED = { 2: 0.24, 3: 0.32, 4: 0.40, state: 0.46, 6: 0.5 };
const POL = { ema: 0.12, emergeAge: 10, emergePop: 4200, emergeMax: 26, emergeP: 0.035, emergeThreat: 0.06, emergeTrade: 0.02 };

// ---------- 바탕: 지금 상태에서 읽는 값 ----------
function basisRaw(f) {
  const c = f.civ || {}, regs = owned(f.id), n = Math.max(1, regs.length), subs = subjects(f.id);
  const cnt = k => regs.reduce((s, r) => s + bl(r, k), 0);
  const tiesR = regionList().filter(r => r.ties[f.id] && r.ties[f.id].trade).length, tiesF = contacts(f).filter(o => rel(f.id, o.id).trade).length;
  const marr = regionList().filter(r => r.ties[f.id] && r.ties[f.id].marriage).length + contacts(f).filter(o => rel(f.id, o.id).marriage).length;
  const stronger = neighborsOf(f.id).filter(o => G.factions[o] && G.factions[o].alive && G.factions[o].power > 1.2 * (f.power + 1) && !rel(f.id, o).alliance).length;
  const wars = warsOf(f.id), invaded = regs.some(r => armiesAt(r.id).some(a => wars.includes(a.fid)));
  const L = c.laws || {}, R = f.ruler || { legit: 50 };
  const wealth = Math.max(5, (f.last.wealth || 0));
  return {
    trade: clamp((tiesF + 0.35 * tiesR + 0.4 * cnt('market') + 0.4 * cnt('port') + (f.last.trade || 0) / 12) / 14, 0, 1),
    defense: clamp(0.3 * stronger + (wars.length ? 0.35 : 0) + (invaded ? 0.3 : 0) + ((f.peaceYears || 0) < 15 ? 0.1 : 0), 0, 1),
    chiefs: clamp((subs.length + 0.5 * marr + 1.5 * Math.min(3, f.chiefsJoined || 0) + 0.4 * vassalsOf(f.id).length) / 9, 0, 1),
    heredity: clamp((L.inherit === 'lineal' ? 0.25 : 0) + (R.heir ? 0.1 : 0) + 0.07 * Math.min(3, f.smoothSucc || 0) + Math.max(0, (R.legit || 50) - 50) / 200, 0, 1),
    tribute: clamp((f.last.tribIn || 0) / wealth * 1.6 + 0.12 * tributariesOf(f.id).length + (hasTech(f, 'records') ? 0.15 : 0) + (c.pol && (c.pol.survey || c.pol.taxHeavy) ? 0.1 : 0), 0, 1),
    rite: clamp(Math.max(0, (c.legit || 50) - 60) / 70 + (cnt('altar') ? 0.1 : 0) + 0.2 * ((c.faith && c.faith[c.cult]) || 0), 0, 1),
    conquest: clamp(Math.min(1, (c.wins || 0) / 12) * 0.55 + 0.12 * Math.min(4, c.conquered || 0) + 0.06 * Math.min(4, (f.newLand || []).length), 0, 1),
  };
}
function basisOf(f) {
  if (!f.basis) { f.basis = basisRaw(f); if (typeof northBasis === 'function') northBasis(f, f.basis); }
  return f.basis;
}
function pathScore(f, k) { const b = basisOf(f), P = FORM_PATHS[k].parts; return 0.45 * b[P[0]] + 0.35 * b[P[1]] + 0.2 * b[P[2]]; }
function bestPath(f) { let best = null; for (const k in FORM_PATHS) { const s = pathScore(f, k); if (!best || s > best.s) best = { k, s }; } return best; }
function formNeedFor(stage) { return FORM_NEED[stage] || 0; }
// stageChecks·stateChecks 에 더해지는 조건 한 줄
function formCheck(f, need) {
  const b = bestPath(f);
  return { t: `정치적 결속 — 가장 강한 형성의 길 ${Math.round(need * 100)} 이상`, ok: !BAL.polity || b.s >= need, v: `${FORM_PATHS[b.k].name} ${Math.round(b.s * 100)}`, form: true };
}
function formWhy(f) {
  const b = bestPath(f), P = FORM_PATHS[b.k];
  f.formPath = b.k;
  const top = P.parts.slice().sort((x, y) => basisOf(f)[y] - basisOf(f)[x]).slice(0, 2).map(k => BASIS[k].short);
  return `${P.name}의 길 (${top.join('·')})`;
}
// 건국 때: 형성의 길이 나라의 첫 모습을 정한다 [가설]
function stateFounding(f) {
  const b = bestPath(f); f.formPath = b.k;
  const c = civOf(f);
  if (b.k === 'confed') { c.legit = Math.min(95, c.legit + 4); f.coh = clamp(cohOf(f) + 4, 0, 100); }
  else if (b.k === 'conquest') { c.central = Math.min(95, c.central + 10); f.coh = clamp(cohOf(f) + 6, 0, 100); f.elite = clamp(f.elite - 5, 0, 100); }
  else if (b.k === 'rite') { c.legit = Math.min(95, c.legit + 8); }
  else if (b.k === 'trade') { c.foreign = Math.min(100, c.foreign + 10); f.stock.wealth = Math.min(999, f.stock.wealth + 40); }
  civDirty(f);
}
const FORM_EFFECT = { confed: '정당성 +4, 결속 +4 (수장들의 합의)', conquest: '중앙 통제력 +10, 결속 +6, 유력자 충성 −5', rite: '정당성 +8', trade: '외래 문물 +10, 재화 +40' };

// ---------- 해마다 ----------
function polityYear(f) {
  if (!f.alive) return;
  const raw = basisRaw(f), b = basisOf(f);
  if (typeof northBasis === 'function') northBasis(f, raw);   // 오부의 연맹 (north.js)
  for (const k in raw) b[k] = +(b[k] + (raw[k] - b[k]) * POL.ema).toFixed(3);
}
// 우두머리 교체가 순탄했는지 센다 (세습의 바탕)
function politySuccession(f, S) { if (S < 0.15) f.smoothSucc = (f.smoothSucc || 0) + 1; else if (S > 0.5) f.smoothSucc = 0; }

// ---------- 독립 취락의 자율 ----------
// 맹주와 그를 따르는 취락, 다른 문화의 취락은 바깥 세력에 쉽게 들어가지 않는다 [가설]
function autonomyOf(r, fid) {
  if (!isFree(r) || !BAL.polity) return 0;
  const f = G.factions[fid];
  let a = 0;
  if (isChief(r)) a += 15 + 4 * followersOf(r).length;
  else if (r.lead && G.regions[r.lead] && isChief(G.regions[r.lead])) a += 8;
  if (f && f.civ && domCulture(r) !== f.civ.court) a += 10;
  a += Math.min(12, Math.floor(r.pop / 700));   // 큰 읍락일수록 스스로 서려 한다
  if (isOldPolity(r)) a += 12;                  // 옛 읍락·소국: 자기 국읍과 제사가 있다 [기록: 삼한 78국]
  return a;
}
// 통치 범위: 복속 취락을 몇 곳까지 거느릴 수 있나. 정치 단계와 통치 체계가 정한다 [가설]
// (기록: 삼한의 대국도 '만여 가', 소국은 '수천 가' — 한 수장이 거느릴 수 있는 읍락에는 한계가 있었다)
function isOldPolity(r) { return r.founded == null && !r.wild; } // 처음부터 있던 읍락·소국 (새로 일군 마을이 아닌 곳)
function subCap(f) { return 1 + Math.floor(f.stage * 0.75) + Math.floor(Math.max(0, fx(f, 'adminCap')) / 2) + (f.formPath === 'confed' ? 1 : 0); }
// 독립 취락에 미치는 영향력 증가의 배율: 독립 맹주를 따르는 취락과 다른 문화는 더디게 기운다
function inflGainMul(r, f) {
  if (!BAL.polity) return 1;
  let m = 1;
  if (r.lead && G.regions[r.lead] && isChief(G.regions[r.lead])) m *= 0.7;
  if (f.civ && domCulture(r) !== f.civ.court) m *= 0.8;
  if (isOldPolity(r)) m *= 0.8;
  return m;
}

// ---------- 소국의 탄생: 맹주와 따르는 취락이 스스로 나라가 된다 ----------
function polityWorld() {
  if (!BAL.polity) return;
  const alive = Object.values(G.factions).filter(f => f.alive).length;
  if (alive >= POL.emergeMax) return;
  for (const r of shuffle(regionList())) {
    if (!isChief(r) || G.year - r.chief < POL.emergeAge) continue;
    const fol = followersOf(r); if (fol.length < 2) continue;
    const pop = r.pop + fol.reduce((s, x) => s + x.pop, 0); if (pop < POL.emergePop) continue;
    // 바깥의 압력: 어떤 세력의 영향력이 짙어지거나, 이웃에서 싸움이 벌어지거나, 교역으로 묶여 있을 때 뭉친다
    const grp = [r, ...fol];
    const ext = Object.entries(grp.reduce((o, x) => { for (const k in x.infl) if (G.factions[k] && G.factions[k].alive) o[k] = Math.max(o[k] || 0, x.infl[k]); return o; }, {})).sort((a, b) => b[1] - a[1])[0];
    const threat = ext && ext[1] >= 30 ? ext[0] : null;
    const warNear = grp.some(x => GEO.adj[x.id].some(n => armiesAt(n).length && ctlOf(G.regions[n]) !== null && warsOf(ctlOf(G.regions[n])).length));
    const trade = grp.some(x => Object.values(x.ties).some(t => t.trade));
    const p = POL.emergeP + (threat || warNear ? POL.emergeThreat : 0) + (trade ? POL.emergeTrade : 0);
    if (rnd() > p) continue;
    return emergePolity(r, fol, { threat, warNear, trade });
  }
}
function emergePolity(r, fol, why) {
  let id = 'f_' + r.id + '_e' + (G.year < 0 ? 'm' + -G.year : G.year); while (G.factions[id]) id += 'x';
  const base = r.polity && !/마을|신촌/.test(r.polity) ? r.polity : r.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + '국';
  const name = Object.values(G.factions).some(o => o.alive && o.name === base) ? base.replace(/국$/, '') + ' 연맹' : base;
  const nbr = [...new Set([r, ...fol].flatMap(x => GEO.adj[x.id]).map(n => ctlOf(G.regions[n])).filter(Boolean))].map(x => G.factions[x]).filter(o => o && o.alive);
  // 이웃이 아는 낮은 단계 기술은 이미 건너와 있다 (확산)
  const techs = TECHS.filter(t => !t.future && !t.region && t.stage <= 1 && nbr.filter(o => hasTech(o, t.id)).length >= 1).map(t => t.id).filter(t => !(TECH_BY[t].req || []).some(q => !nbr.some(o => hasTech(o, q)))).slice(0, 5);
  const pers = why.threat || why.warNear ? (rnd() < 0.6 ? 'military' : 'diplo') : why.trade ? 'econ' : pick(['econ', 'diplo']);
  const nf = newFaction(id, name, factionColor(Object.keys(G.factions).length + 7), r.id, pers);
  Object.assign(nf, { born: G.year, emerged: true, stage: fol.length >= 3 ? 2 : 1, techs, stab: 62, elite: 60, influence: 15, coh: 70, formPath: 'confed',
    stock: { food: 60, wood: 30, stone: 15, iron: 2, wealth: 30 }, chiefsJoined: 1 });
  G.factions[id] = nf;
  claim(id, r.id, 100);
  for (const x of fol) { makeSubject(x, id); x.op[id] = 35; x.infl[id] = 65; }
  r.chief = null;
  createArmy(id, r.id, { inf: Math.round(r.pop * 0.04) });
  civOf(nf); nf.ruler = newRuler(nf, 62);
  for (const o of Object.values(G.factions)) if (o.alive && o.id !== id) rel(id, o.id).op = Math.round(rand(-10, 10)) - (why.threat === o.id ? 20 : 0);
  nf.basis = { trade: why.trade ? 0.35 : 0.1, defense: why.threat || why.warNear ? 0.45 : 0.15, chiefs: 0.4, heredity: 0.1, tribute: 0.1, rite: 0.2, conquest: 0 };
  calcFaction(nf);
  const cs = [lastAt(r.id, ['chief'], 80), why.threat ? lastOf(why.threat, ['union', 'conquest', 'war'], 20) : null, annalFind(e => e.k === 'polity' && nbr.some(o => e.f.includes(o.id)), 30)].filter(Boolean);
  const wtxt = [why.threat ? `${G.factions[why.threat].name}의 영향력이 짙어지자` : '', why.warNear ? '이웃에서 싸움이 벌어지자' : '', why.trade ? '교역으로 이미 서로 기대고 있던 터라' : ''].filter(Boolean).join(', ') || '오래 맹주를 따르던 끝에';
  annal('polity', { f: id, r: [r.id, ...fol.map(x => x.id)], t: `${wtxt} 맹주 ${sName(r)}(${r.name})을(를) 중심으로 ${fol.map(x => x.name).join('·')}이(가) 뭉쳐 '${name}'을(를) 이루었다.`, c: cs.map(idOf), w: 3, d: { why } });
  remember(nf, 'myth', '맹주의 나라', `${r.name}의 맹주 아래 ${fol.length}곳이 뭉쳐 섰다. 함께 정하는 것이 이 나라의 방식이다.`, { legit: 4, keep: true });
  if (fol.concat(r).some(x => GEO.adj[x.id].some(n => ctlOf(G.regions[n]) === G.player))) log(`🛖 ${r.name}의 맹주를 중심으로 ${fol.length + 1}곳이 뭉쳐 '${name}'을(를) 이루었다.`, 'warn');
  return nf;
}
