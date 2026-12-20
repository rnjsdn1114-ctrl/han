// ===== 전쟁 2: 전투 계산 — 전술·전열·손실·battle() (war.js에서 나눔) =====
// ---------- 전투 ----------
function sideCmd(arr) { return arr.map(cmdOf).filter(Boolean).sort((x, y) => cmdScore(y) - cmdScore(x))[0] || null; }
function tacticOk(k, U, terrain, f) {
  const n = Math.max(1, U.inf + U.arc + U.cav);
  if (k === 'volley') return U.arc >= 0.15 * n;
  if (k === 'flank') return U.cav >= 0.1 * n;
  if (k === 'ambush') return typeof fieldAllows === 'function' ? fieldAllows(k, f, terrain) : ROUGH.includes(terrain);
  return true;
}
function instinctTactic(c, U, terrain, rnd, f) {
  const ok = Object.keys(TACTICS).filter(k => tacticOk(k, U, terrain, f));
  if (!c) return ok[Math.floor(rnd() * ok.length)];
  const pref = CPERS[c.pers].pref.filter(k => ok.includes(k));
  return pref.length ? pref[Math.floor(rnd() * pref.length)] : ok.includes('charge') ? 'charge' : ok[0];
}
// 지휘관의 전술 능력이 높을수록 상대의 성향을 읽고 이기는 전술로 바꾼다
function readTactic(c, mine, theirs, U, terrain, rnd, f) {
  if (!c || rnd() > c.tac / 12) return mine;
  const counters = Object.keys(TACTICS).filter(k => TACTICS[k].beats.includes(theirs) && tacticOk(k, U, terrain, f));
  return counters.length ? counters[Math.floor(rnd() * counters.length)] : mine;
}
function sumUnits(arr) { const s = { inf: 0, arc: 0, cav: 0 }; arr.forEach(a => { for (const u in UNITS) s[u] += a.units[u]; }); return s; }
const uTot = u => u.inf + u.arc + u.cav;
function wAvg(arr, k, def = 0) { const n = arr.reduce((s, a) => s + armySize(a), 0); return n ? arr.reduce((s, a) => s + (a[k] === undefined ? def : a[k]) * armySize(a), 0) / n : def; }
function supplyFactor(s) { return s >= 50 ? 1 : 0.55 + 0.45 * s / 50; }
// 전열 폭 [가설]: 지형마다 한 번에 맞붙을 수 있는 병력에 한계가 있다. 넘치는 병력은 예비대가 되어
// 전열을 교대하고 사기를 받쳐 주지만, 전투력에는 40%만 보탠다. 강을 건너거나 고개를 넘으면 더 좁다.
const FRONTAGE = { plain: 4000, river: 3500, coast: 3000, hill: 2500, forest: 1800, marsh: 1500, mountain: 1200 };
// 병종별 손실 가중치: 원거리 교전은 앞줄 보병이, 근접은 보병·기병이, 패주 뒤 추격은 걸음이 느린 보병·궁병이 받는다
const LOSS_W = { ranged: { inf: 1.3, arc: 0.6, cav: 0.7 }, melee: { inf: 1.1, arc: 0.6, cav: 1.0 }, chase: { inf: 1.1, arc: 1.2, cav: 0.4 } };
// 대열(응집): 사기와 따로 교전마다 깎인다. 무너지면 전투력 ×0.7, 사기 하락 ×1.5
const COH_BREAK = 25;
function engagedShare(n, cap) { return n <= cap ? 1 : (cap + 0.4 * (n - cap)) / n; }
function takeLoss(U, frac, kind, extra) {
  const n = uTot(U); if (!n || frac <= 0) return;
  const w = Object.assign({}, LOSS_W[kind]); if (extra) for (const u in extra) w[u] *= extra[u];
  const sw = Object.keys(UNITS).reduce((s, u) => s + w[u] * U[u], 0) / n;
  for (const u in UNITS) U[u] = Math.round(U[u] * (1 - clamp(frac * w[u] / sw, 0, 0.9)));
}

// atk/def: 군대 배열. opts: { garrison, from, edge, rng, dry, season }
function battle(rid, atk, def, opts = {}) {
  const r = G.regions[rid], rng = opts.rng || rnd;
  let tKey = r.terrain;
  if (opts.edge && opts.from) { const zt = typeof edgeBattleTerrain === 'function' ? edgeBattleTerrain(rid, opts.from) : null;   // 자연국경: 맞닿은 구역의 지형 (강·고개 보정은 RIVER_CROSS·PASS_ATK가 따로 하므로 더하지 않는다)
    if (zt) tKey = zt; else { const o = G.regions[opts.from]; if (TERRAIN[o.terrain].def < TERRAIN[tKey].def) tKey = o.terrain; } }
  const T = TERRAIN[tKey];
  const aF = G.factions[atk[0].fid];
  const dFid = def.length ? def[0].fid : ctlOf(r);
  const dF = dFid ? G.factions[dFid] : null;
  const withG = !!opts.garrison && !r.wild && !opts.edge;
  const crossing = opts.from && !opts.edge && !riverFrozen(opts.from, rid) ? GEO.riverEdge[opts.from + '|' + rid] : null;
  const pass = opts.from && !opts.edge && NATURE.passEdge[opts.from + '|' + rid];
  const aid = withG ? leadAid(r) : [], aidN = aid.reduce((s, o) => s + o.n, 0), gOwn = withG ? Math.round(r.garrison) : 0;
  const aU0 = sumUnits(atk), dU0 = sumUnits(def), g0 = gOwn + aidN;
  const aC = sideCmd(atk), dC = sideCmd(def);
  // --- 보정 ---
  const aMods = [{ l: opts.edge ? `경계 조우전 (${T.name})` : `지형(${T.name}) 진입 공격`, v: opts.edge ? 1 : T.atk }];
  if (crossing) aMods.push({ l: `도하 공격 (${crossing})`, v: RIVER_CROSS });
  if (pass) aMods.push({ l: '고개 넘어 공격 (산줄기)', v: PASS_ATK });
  if (opts.assault) aMods.push({ l: `성벽 오르기 (포위 ${opts.siege || 0}계절째 총공격)`, v: 0.85 });
  const stA = opts.stance && STANCE[opts.stance.a], stD = opts.stance && STANCE[opts.stance.d];   // 이어지는 싸움의 결단 (battlefx.js)
  if (stA) aMods.push({ l: stA.name, v: stA.pow });
  const aSup = wAvg(atk, 'supply', 100); aMods.push({ l: `보급 ${Math.round(aSup)}`, v: supplyFactor(aSup) });
  aMods.push(aC ? { l: `지휘관 ${aC.name} 무용 ${aC.mu}`, v: 1 + 0.03 * aC.mu } : { l: '지휘관 없음', v: 0.85 });
  const aExp = wAvg(atk, 'exp', 20), aFat = wAvg(atk, 'fatigue', 0);
  aMods.push({ l: `숙련도 ${Math.round(aExp)}`, v: 0.88 + 0.004 * aExp });
  if (aFat > 5) aMods.push({ l: `피로 ${Math.round(aFat)}`, v: 1 - 0.003 * aFat });
  const aTech = 1 + fx(aF, 'atk'); if (aTech > 1) aMods.push({ l: '기술 (무기·철기)', v: aTech });
  const dMods = [{ l: opts.edge ? `경계 조우전 (${T.name})` : `지형(${T.name}) 방어`, v: opts.edge ? 1 : T.def }];
  if (!opts.edge && natureOf(r).basin) dMods.push({ l: '분지 (산으로 둘러싸임)', v: 1.1 });
  if (!opts.edge && ROUGH.includes(r.terrain) && fx(dF, 'defRough')) dMods.push({ l: '산성 (험지 방어)', v: 1 + fx(dF, 'defRough') });
  if (aidN) dMods.push({ l: `따르는 취락의 지원 (${aid.map(o => o.r.name).join('·')}) +${aidN}명`, v: 1 });
  const walls = withG ? bl(r, 'walls') : 0;
  if (walls) dMods.push({ l: `방어 시설 ${walls}단계${opts.breach ? ` (공성으로 −${Math.round(opts.breach * 100)}%)` : ''}`, v: 1 + 0.2 * walls * (BUILDINGS.walls.eff[r.terrain] || 1) * (1 + fx(dF, 'wallMul')) * (1 - (opts.breach || 0)) });
  if (stD) dMods.push({ l: stD.name, v: stD.pow });
  const dSupN = def.reduce((s, a) => s + armySize(a), 0) + g0;
  const dSup = dSupN ? (def.reduce((s, a) => s + a.supply * armySize(a), 0) + 100 * g0) / dSupN : 100;
  dMods.push({ l: `보급 ${Math.round(dSup)}`, v: supplyFactor(dSup) });
  if (def.length) dMods.push(dC ? { l: `지휘관 ${dC.name} 무용 ${dC.mu}`, v: 1 + 0.03 * dC.mu } : { l: '지휘관 없음', v: 0.85 });
  if (def.length) { const dExp = wAvg(def, 'exp', 20), dFat = wAvg(def, 'fatigue', 0); dMods.push({ l: `숙련도 ${Math.round(dExp)}`, v: 0.88 + 0.004 * dExp }); if (dFat > 5) dMods.push({ l: `피로 ${Math.round(dFat)}`, v: 1 - 0.003 * dFat }); }
  const dTech = 1 + fx(dF, 'def') + fx(dF, 'atk') * 0.5; if (dTech > 1) dMods.push({ l: '기술 (무기·방어)', v: dTech });
  const statA = aMods.reduce((p, m) => p * m.v, 1), statD = dMods.reduce((p, m) => p * m.v, 1);
  const capD = Math.round(FRONTAGE[tKey] * (crossing ? 0.7 : 1) * (pass ? 0.7 : 1)), capA = Math.round(capD * (walls ? 0.8 : 1));

  const aU = { ...aU0 }, dU = { ...dU0 }; let gar = g0;
  let aM = wAvg(atk, 'morale', 60), dM = dSupN ? (def.reduce((s, a) => s + a.morale * armySize(a), 0) + 60 * g0) / dSupN : 60;
  const aM0 = aM, dM0 = dM;
  let cA = clamp(100 - aFat * 0.4 + (aExp - 20) * 0.25, 55, 115), cD = clamp(100 - wAvg(def, 'fatigue', 0) * 0.4 + (wAvg(def, 'exp', 20) - 20) * 0.25 + (withG ? 10 : 0), 55, 115);
  let brkA = false, brkD = false;
  const phases = [];
  if (stA || stD) phases.push({ k: 'stance', l: '결단', note: [stA && `공격군 ${aC ? aC.name : ''}: ${stA.say}`, stD && `방어군 ${dC ? dC.name : ''}: ${stD.say}`].filter(Boolean).join(' · ') });
  // 1. 조우: 기습 판정
  const mobA = aC ? aC.mob : 2, mobD = dC ? dC.mob : 2;
  const surpA = aC ? clamp(0.04 + 0.03 * (mobA - mobD) + CPERS[aC.pers].surprise + (ROUGH.includes(tKey) ? 0.06 : 0), 0, 0.4) : 0;
  const surpD = dC ? clamp(0.03 + 0.03 * (mobD - mobA) + CPERS[dC.pers].surprise + (ROUGH.includes(tKey) ? 0.06 : 0), 0, 0.4) : 0;
  const sr = rng(); let surprise = null;
  if (sr < surpA && surpA >= surpD) surprise = 'att'; else if (sr < surpD) surprise = 'def';
  if (surprise === 'att') dM -= 8; if (surprise === 'def') aM -= 8;
  phases.push({ k: 'meet', l: '조우', note: surprise ? `${surprise === 'att' ? '공격군' : '방어군'} 기습 성공 (상대 사기 -8, 첫 교전 ×1.35)` : '기습 없음' });
  // 2. 전술 선택: 본능 → 상대 읽기 → 싸움터 읽기 (tactics.js)
  const fld = typeof battleField === 'function' && TACF.on ? battleField(rid, opts.from, tKey, { crossing, pass }) : null;
  const dUg = { ...dU, inf: dU.inf + gar };
  const iA = instinctTactic(aC, aU, tKey, rng, fld), iD = instinctTactic(dC, dU, tKey, rng, fld);
  let tA = readTactic(aC, iA, iD, aU, tKey, rng, fld), tD = def.length ? readTactic(dC, iD, iA, dU, tKey, rng, fld) : 'shield';
  if (fld) { const okA = Object.keys(TACTICS).filter(k => tacticOk(k, aU, tKey, fld)), okD = Object.keys(TACTICS).filter(k => tacticOk(k, dU, tKey, fld));
    tA = fieldTactic(aC, tA, 'a', fld, aU, dUg, okA, rng); if (def.length) tD = fieldTactic(dC, tD, 'd', fld, dU, aU, okD, rng); }
  const noPlan = { pow: [1, 1, 1], foeCoh: [0, 0, 0], foeMor: [0, 0, 0], selfCoh: [0, 0, 0], foeLoss: [1, 1, 1], loss: 1, cav: tA === 'flank' ? 1.4 : 1, foeCav: 1, pursuit: 1, res: 'ok' };
  const PA = typeof tacPlan === 'function' ? tacPlan('a', tA, aU, dUg, tD, fld, aC ? aC.mob : 2, dC ? dC.mob : 2, rng) : noPlan;
  const PD = typeof tacPlan === 'function' ? tacPlan('d', tD, dUg, aU, tA, fld, dC ? dC.mob : 2, aC ? aC.mob : 2, rng) : { ...noPlan, cav: tD === 'flank' ? 1.4 : 1 };
  const tw = fld ? TAC_READ : TAC_WIN, tacA = TACTICS[tA].beats.includes(tD) ? tw : 1, tacD = TACTICS[tD].beats.includes(tA) ? tw : 1;   // 싸움터 규칙이 켜지면 상성은 '수 읽기' 몫만 작게
  phases.push({ k: 'tac', l: '전술 선택', note: `${TACTICS[tA].name} vs ${TACTICS[tD].name} — ${tacA > 1 ? '공격군 전술 우세' : tacD > 1 ? '방어군 전술 우세' : '상성 없음'}` });
  if (fld) phases.push({ k: 'plan', l: '싸움터와 전개', note: `싸움터: ${TZN[fld.front]}에서 맞붙고 방어군은 ${TZN[fld.main]}에 자리함${fld.high ? ' (높은 곳)' : ''}${fld.wet ? ' (진창·물)' : ''}${fld.narrow ? ' (좁은 목)' : ''}`, a: { res: PA.res, say: PA.say, at: PA.at }, d: { res: PD.res, say: PD.say, at: PD.at } });
  { const nA = uTot(aU), nD = uTot(dU) + gar;
    if (nA > capA || nD > capD) phases.push({ k: 'front', l: '전열 폭', note: `${T.name}${crossing ? '·강' : ''}${pass ? '·고개' : ''}의 전열은 약 ${fmt(capA)}${capA !== capD ? '/' + fmt(capD) : ''}명 — 공격군 ${fmt(Math.min(nA, capA))}명${nA > capA ? `(예비 ${fmt(nA - capA)})` : ''}, 방어군 ${fmt(Math.min(nD, capD))}명${nD > capD ? `(예비 ${fmt(nD - capD)})` : ''}이 맞붙는다` }); }
  const muA = aC ? aC.mu : 2, muD = dC ? dC.mu : 2;
  // 장수를 따르는 병사(유대)는 잘 무너지지 않는다: 유대 100이면 패주 기준 −5
  const routA = (aC ? CPERS[aC.pers].rout : 20) - sideBond(atk) / 20, routD = (dC ? CPERS[dC.pers].rout : 20) - (def.length ? sideBond(def) / 20 : 0);
  const power = (U, side, kind, g) => {
    // 병종 값: 공격측은 공격력, 방어측은 공격·방어의 평균. 방어 이점은 주로 지형·시설 보정에서 나온다.
    const tac = side === 'a' ? tA : tD, opp = side === 'a' ? tD : tA, uv = u => side === 'a' ? UNITS[u].atk : (UNITS[u].atk + UNITS[u].def) / 2;
    // 방진을 친 보병 앞에서 기병 돌격은 힘을 잃는다
    const cavM = T.cav * (side === 'a' ? PA.cav * PD.foeCav : PD.cav * PA.foeCav) * (opp === 'shield' ? 0.75 : 1);
    const arcTerr = (side === 'd' && ['hill', 'mountain', 'forest'].includes(tKey) ? 1.2 : 1) * (1 + fx(side === 'a' ? aF : dF, 'arc')); // 맥궁 (지역 기술)
    const cavT = 1 + fx(side === 'a' ? aF : dF, 'cav');                                                                             // 말갖춤과 기마
    if (kind === 'ranged') return (U.arc * 1.5 * arcTerr * (tac === 'volley' ? 1.6 : 1) + U.inf * 0.3 + U.cav * 0.2 * cavT) + g * 0.4;
    return U.inf * uv('inf') + U.cav * uv('cav') * cavM * cavT + U.arc * 0.5 * uv('arc') * arcTerr + g * 0.9;
  };
  const tacPow = t => t === 'charge' ? 1.1 : t === 'shield' ? 0.95 : t === 'delay' ? 0.85 : 1;
  const lossMul = (mine, other) => (mine === 'charge' ? 1.1 : 1) * (mine === 'shield' ? 0.85 : 1) * (mine === 'delay' || other === 'delay' ? 0.7 : 1);
  let routed = null;
  // 전투 운: 전투 전체의 기세(0.8~1.2)와 매 교전의 운(0.75~1.25)
  const fortA = 0.8 + rng() * 0.4, fortD = 0.8 + rng() * 0.4;
  let ri = 0;
  const round = (label, kind, k, first) => {
    const i = ri++;
    const surA = first && surprise === 'att' ? 1.35 : 1, surD = first && surprise === 'def' ? 1.35 : 1;
    const ambA = PA.pow[i], ambD = PD.pow[i];   // 전술 전개 (tactics.js): 교전마다 먹힌 수·꺾인 수
    const nA = uTot(aU), nD = uTot(dU) + gar, eA = engagedShare(nA, capA), eD = engagedShare(nD, capD);
    const lineA = Math.min(1, capA / Math.max(1, nA)), lineD = Math.min(1, capD / Math.max(1, nD));
    const A = power(aU, 'a', kind, 0) * eA * statA * tacA * tacPow(tA) * surA * ambA * (0.5 + aM / 200) * (brkA ? 0.7 : 1) * fortA * (0.75 + rng() * 0.5);
    const D = power(dU, 'd', kind, gar) * eD * statD * tacD * tacPow(tD) * surD * ambD * (0.5 + dM / 200) * (brkD ? 0.7 : 1) * fortD * (0.75 + rng() * 0.5);
    const ratio = A / Math.max(1, D);
    // 손실률은 맞붙은 전열 기준. 예비대는 다치지 않는다
    const lD = clamp(k * Math.pow(ratio, 0.75), 0.01, 0.4) * lossMul(tD, tA) * (stD ? stD.loss : 1) * PD.loss * PA.foeLoss[i], lA = clamp(k * Math.pow(1 / Math.max(ratio, 0.01), 0.75), 0.01, 0.4) * lossMul(tA, tD) * (stA ? stA.loss : 1) * PA.loss * PD.foeLoss[i];
    const flankA = kind === 'melee' && tA === 'flank' && (fld ? PA.res === 'hit' && i === 2 : tacA > 1), flankD = kind === 'melee' && tD === 'flank' && (fld ? PD.res === 'hit' && i === 2 : tacD > 1);
    takeLoss(aU, lA * lineA, kind, flankD ? { arc: 1.5 } : null); takeLoss(dU, lD * lineD, kind, flankA ? { arc: 1.5 } : null);
    gar = Math.round(gar * (1 - lD * lineD));
    aM -= PD.foeMor[i]; dM -= PA.foeMor[i];
    aM -= (lA * 100 * (0.5 + 0.5 * lineA) + (ratio < 0.8 ? 6 : 0)) * (1 - 0.025 * muA) * (tA === 'delay' ? 0.7 : 1) * (brkA ? 1.5 : 1);
    dM -= (lD * 100 * (0.5 + 0.5 * lineD) + (ratio > 1.25 ? 6 : 0)) * (1 - 0.025 * muD) * (tD === 'delay' ? 0.7 : 1) * (brkD ? 1.5 : 1);
    // 대열: 손실, 기습, 전술 패배, 험지 공격, 밀리는 기세가 깎는다. 지휘관 전술이 높을수록 덜 흐트러진다
    const tacOfA = aC ? aC.tac : 2, tacOfD = dC ? dC.tac : 2, roughAtk = kind === 'melee' && !opts.edge && ROUGH.includes(tKey);
    cA -= PD.foeCoh[i] + PA.selfCoh[i]; cD -= PA.foeCoh[i] + PD.selfCoh[i];
    cA -= (lA * 110 + (first && surprise === 'def' ? 15 : 0) + (tacD > 1 ? 8 : 0) + (roughAtk ? 6 : 0) + (ratio < 0.8 ? 6 : 0) + rng() * 24) * (1 - 0.03 * tacOfA);
    cD -= (lD * 110 + (first && surprise === 'att' ? 15 : 0) + (tacA > 1 ? 8 : 0) + (ratio > 1.25 ? 6 : 0) + rng() * 24) * (1 - 0.03 * tacOfD);
    phases.push({ k: kind, l: label, A: Math.round(A), D: Math.round(D), lossA: lA * lineA, lossD: lD * lineD, aM: Math.round(aM), dM: Math.round(dM) });
    if (fld) for (const [sd, P, t] of [['a', PA, tA], ['d', PD, tD]]) if (P.at === i && P.res !== 'ok') phases.push({ k: 'tacfx', l: TACTICS[t].name, side: sd, res: P.res, note: `${sd === 'a' ? '공격군' : '방어군'}: ${P.say}` });
    if (!brkA && cA < COH_BREAK) { brkA = true; aM -= 6; phases.push({ k: 'coh', l: '대열 붕괴', note: `공격군 대열이 무너졌다 (이후 전투력 ×0.7, 사기 하락 ×1.5)` }); }
    if (!brkD && cD < COH_BREAK) { brkD = true; dM -= 6; phases.push({ k: 'coh', l: '대열 붕괴', note: `방어군 대열이 무너졌다 (이후 전투력 ×0.7, 사기 하락 ×1.5)` }); }
    // 5. 사기 판정
    if (aM < routA || uTot(aU) < 10) routed = 'att';
    else if (dM < routD || uTot(dU) + gar < 10) routed = 'def';
    return ratio;
  };
  // 3. 초기 교전 4. 주력 충돌 (사기 판정은 매 교전 뒤)
  round('초기 교전 (원거리)', 'ranged', 0.05, true);
  if (!routed) round('주력 충돌 1', 'melee', 0.09, true);
  if (!routed) round('주력 충돌 2', 'melee', 0.09, false);
  // 6. 지속 또는 패주
  const curA = power(aU, 'a', 'melee', 0) * engagedShare(uTot(aU), capA) * statA * tacA * (0.5 + aM / 200) * (brkA ? 0.7 : 1) * fortA, curD = power(dU, 'd', 'melee', gar) * engagedShare(uTot(dU) + gar, capD) * statD * tacD * (0.5 + dM / 200) * (brkD ? 0.7 : 1) * fortD;
  const close = curA / Math.max(1, curD);
  const band = tA === 'delay' || tD === 'delay' ? [0.6, 1.6] : [0.7, 1.4];
  const cont = !routed && opts.allowCont && (opts.season || 1) < 3 && close > band[0] && close < band[1] && aM > 30 && dM > 30;
  let attWin = null, scattered = 0, pursuit = 0, captured = 0;
  if (cont) phases.push({ k: 'cont', l: '전투 지속', note: '승부가 나지 않아 다음 계절에도 전투가 이어진다' });
  else {
    // 7. 승패 판정
    attWin = routed ? routed === 'def' : rng() < Math.pow(curA, 1.6) / (Math.pow(curA, 1.6) + Math.pow(curD, 1.6));   // 결전의 운: 우세한 쪽이 이길 가능성이 크지만 숫자대로만 끝나지는 않는다
    // 8. 추격 및 후퇴
    const loserU = attWin ? dU : aU, wMob = attWin ? mobA : mobD, lMob = attWin ? mobD : mobA;
    const routK = routed ? 0.12 : 0.05;
    scattered = Math.round(uTot(loserU) * routK);
    const pk = clamp((0.03 + 0.015 * (wMob - lMob) + (routed ? 0.05 : 0) + ((attWin ? aU : dU).cav > 0 && T.cav >= 1 ? 0.03 : 0)) * Math.max(1, attWin ? PA.pursuit : PD.pursuit) * Math.min(1, attWin ? PD.pursuit : PA.pursuit), 0.01, 0.18);
    pursuit = Math.round(uTot(loserU) * (1 - routK) * pk); captured = Math.round(pursuit * 0.4);
    for (const u in UNITS) loserU[u] = Math.round(loserU[u] * (1 - routK));
    takeLoss(loserU, pk, 'chase');
    if (attWin) gar = 0;
    aM = clamp(aM + (attWin ? 10 : -12), 5, 100); dM = clamp(dM + (attWin ? -12 : 10), 5, 100);
    phases.push({ k: 'end', l: '승패 · 추격', note: `${attWin ? '공격군' : '방어군'} 승리${routed ? ` (${routed === 'att' ? '공격군' : '방어군'} 패주)` : ''}. 추격으로 ${fmt(pursuit)}명 추가 손실, 포로 ${fmt(captured)}명` });
  }
  const apply = (arr, U0, U, M) => arr.forEach(a => { for (const u in UNITS) a.units[u] = U0[u] ? Math.round(a.units[u] * U[u] / U0[u]) : 0; a.morale = Math.round(M); a.exp = Math.min(100, (a.exp || 20) + 6); });
  if (!opts.dry) { apply(atk, aU0, aU, aM); apply(def, dU0, dU, dM); if (withG) { const k = g0 ? gar / g0 : 0; r.garrison = Math.round(gOwn * k); aid.forEach(o => { o.r.garrison = Math.max(0, o.r.garrison - Math.round(o.n * (1 - k))); }); } }
  const melee = phases.filter(p => p.A !== undefined);
  const cmdInfo = c => c ? { name: c.name, mu: c.mu, tac: c.tac, mob: c.mob, pers: CPERS[c.pers].name } : null;
  return {
    id: 'b' + G.turn + '_' + (G.season || 0) + '_' + Math.floor(rng() * 1e6), year: G.year, season: SEASONS[G.season || 0], rid, region: r.name, terrain: tKey, crossing, pass: !!pass, edge: !!opts.edge, from: opts.from || null,
    att: { fid: aF.id, name: aF.name, armies: atk.map(a => a.name), start: aU0, end: { ...aU }, mods: aMods, morale: [Math.round(aM0), Math.round(aM)], general: aC ? aC.name : null, cmd: cmdInfo(aC), tactic: TACTICS[tA].name },
    def: { fid: dFid, name: dF ? dF.name : `${r.polity || r.name} 주민`, armies: def.map(a => a.name), start: dU0, end: { ...dU }, garrison: [g0, gar], mods: dMods, morale: [Math.round(dM0), Math.round(dM)], general: dC ? dC.name : null, cmd: cmdInfo(dC), tactic: TACTICS[tD].name },
    tacWin: tacA > 1 ? 'att' : tacD > 1 ? 'def' : null, plan: fld ? { a: { k: tA, res: PA.res, say: PA.say }, d: { k: tD, res: PD.res, say: PD.say }, field: { front: fld.front, main: fld.main, high: fld.high, wet: fld.wet, narrow: fld.narrow } } : null, surprise, front: [capA, capD], broke: [brkA, brkD], phases, rounds: melee, routed, scattered, pursuit, captured, attWin, cont,
    powA: melee[0] ? melee[0].A : 0, powD: melee[0] ? melee[0].D : 0, finalA: Math.round(curA), finalD: Math.round(curD),
    lossA: uTot(aU0) - uTot(aU), lossD: uTot(dU0) + g0 - uTot(dU) - gar,
  };
}

