// ===== HAN 전쟁 체계 (A·B단계): 계절 이동 · 조우 · 지휘관 · 전술 전투 =====
// 1턴(1년)을 4계절로 나누어 군대를 움직인다. 군대는 계절마다 이동력을 쌓아 다음 칸으로 간다.
// 조우: 같은 칸 진입, 같은 경계를 마주 건너는 경우(경계 조우). 적 통제 지역(ZOC)에 들어가면 그 계절 이동이 끝난다.
// 전투는 고유 ID를 가지며 여러 계절 이어질 수 있다. 전투 중인 군대는 움직이지 않는다.

const SEASONS = ['봄', '여름', '가을', '겨울'];
const CPERS = {
  aggr: { name: '공격적', pref: ['charge', 'flank'], rout: 18, surprise: 0.03, desc: '먼저 치고 들어간다' },
  caut: { name: '신중함', pref: ['shield', 'volley'], rout: 28, surprise: 0, desc: '불리한 싸움을 피한다' },
  def: { name: '방어적', pref: ['shield', 'delay'], rout: 22, surprise: 0, desc: '지키는 싸움에 강하다' },
  mob: { name: '기동전 선호', pref: ['flank', 'ambush'], rout: 22, surprise: 0.08, desc: '빠른 우회와 기습을 즐긴다' },
  reck: { name: '무모함', pref: ['charge'], rout: 12, surprise: 0.02, desc: '물러설 줄 모른다' },
};
const ROUGH = ['hill', 'mountain', 'forest', 'marsh'];
// 전술 상성: 각 전술은 둘을 이기고 둘에게 진다
const TACTICS = {
  charge: { name: '정면 돌격', beats: ['volley', 'delay'], desc: '근접 전투력 ×1.1, 아군 손실 +10%' },
  shield: { name: '방진', beats: ['charge', 'flank'], desc: '아군 손실 -15%, 전투력 ×0.95' },
  volley: { name: '궁수 사격', beats: ['shield', 'ambush'], desc: '초기 교전 ×1.6 (궁병 15% 이상)' },
  ambush: { name: '매복', beats: ['charge', 'flank'], desc: '첫 근접전 ×1.25 (험지에서만)' },
  flank: { name: '기병 측면', beats: ['volley', 'delay'], desc: '기병 전투력 ×1.4 (기병 10% 이상)' },
  delay: { name: '지연 후퇴', beats: ['ambush', 'shield'], desc: '양측 손실 -30%, 전투력 ×0.85 (전투를 끈다)' },
};
const TAC_WIN = 1.2, TAC_READ = 1.1;

// ---------- 지휘관 (독립 인물) ----------
function newChar(fid, lv = 1) {
  G.chars = G.chars || {}; G.nextChar = (G.nextChar || 1);
  const st = () => clamp(Math.round(rand(1, 3.5) + lv * 1.4 + rand(0, 2)), 1, 10);
  const id = 'c' + (G.nextChar++);
  G.chars[id] = { id, fid, name: pick(NAME_A) + pick(NAME_B) + (rnd() < 0.4 ? pick(NAME_B) : ''), mu: st(), tac: st(), mob: st(), loyalty: Math.round(rand(55, 85)), pers: pick(Object.keys(CPERS)), age: Math.round(rand(22, 40)), army: null, wins: 0, losses: 0, merit: 0 };
  ambOf(G.chars[id]);
  return G.chars[id];
}
const cmdOf = a => (a && a.cmd && G.chars && G.chars[a.cmd]) || null;
const cmdScore = c => c.mu + c.tac + c.mob;
function cmdText(c) { return c ? `${c.name} (무용 ${c.mu}·전술 ${c.tac}·기동 ${c.mob}, ${CPERS[c.pers].name}, 야망 ${ambOf(c)}, 충성 ${Math.round(c.loyalty)})` : '없음'; }
function assignCmd(a, c) {
  bondOnCmd(a, c);
  const old = cmdOf(a); if (old) old.army = null;
  a.cmd = c ? c.id : null;
  if (c) { const prev = c.army && G.armies[c.army]; if (prev && prev !== a) prev.cmd = null; c.army = a.id; c.fid = a.fid; }
}
function idleChars(fid) { return Object.values(G.chars || {}).filter(c => c.fid === fid && (!c.army || !G.armies[c.army] || G.armies[c.army].cmd !== c.id)); }
function appointGeneral(fid, aid) {
  const f = G.factions[fid], a = G.armies[aid];
  if (!a || a.fid !== fid) return { ok: false, msg: '' };
  const idle = idleChars(fid).sort((x, y) => cmdScore(y) - cmdScore(x))[0];
  if (idle) { assignCmd(a, idle); return { ok: true, msg: `${a.name}의 지휘관으로 대기 중이던 ${cmdText(idle)}을(를) 임명했다.` }; }
  if (f.stock.wealth < 15 || f.influence < 5) return { ok: false, msg: '재화 15, 영향력 5 필요' };
  f.stock.wealth -= 15; f.influence -= 5;
  const c = newChar(fid, (f.stage >= 3 ? 1 : 0) + (hasTech(f, 'org') ? 1 : 0));
  assignCmd(a, c);
  return { ok: true, msg: `${a.name}의 지휘관으로 ${cmdText(c)}을(를) 등용했다.` };
}
function rewardCmd(fid, aid) {
  const f = G.factions[fid], c = cmdOf(G.armies[aid]);
  if (!c) return { ok: false, msg: '지휘관이 없습니다.' };
  if (f.stock.wealth < 20) return { ok: false, msg: '재화 20 필요' };
  f.stock.wealth -= 20; c.loyalty = clamp(c.loyalty + 15, 0, 100);
  return { ok: true, msg: `${c.name}에게 하사품을 내렸다. (충성 ${Math.round(c.loyalty)})` };
}
// 매년: 나이 · 죽음 · 충성 변화 · 이탈
function phaseCommanders() {
  for (const c of Object.values(G.chars || {})) {
    const f = G.factions[c.fid];
    if (!f || !f.alive) { delete G.chars[c.id]; continue; }
    c.age++;
    const a = c.army && G.armies[c.army] && G.armies[c.army].cmd === c.id ? G.armies[c.army] : null;
    if (c.age > 55 && rnd() < 0.05 + (c.age - 55) * 0.01) {
      if (a) a.cmd = null; delete G.chars[c.id];
      if (f.isPlayer) log(`⚱ 지휘관 ${c.name}이(가) ${c.age}세로 세상을 떠났다.`, 'warn', null, 'battle');
      continue;
    }
    // 야망이 높을수록, 병사가 자기를 따를수록 마음이 나라에서 멀어진다. 봉토를 가진 장수는 조금씩 다가온다
    const ambPull = Math.max(0, ambOf(c) - 5) * 0.4 + (a && bondOf(a) >= BOND_LOYAL && ambOf(c) >= DEMAND_AMB ? 1 : 0) - (c.fief ? 1 : 0);
    c.loyalty = clamp(c.loyalty + (f.stock.wealth > 0 ? 1 : -5) + (f.stab < 35 ? -3 : f.stab > 65 ? 1 : 0) + (c.pers === 'reck' ? -1 : 0) + (warsOf(f.id).length && !a ? -1 : 0) - ambPull, 0, 100);
    if (warlordReady(c, a) && rnd() < WARLORD.p && riseWarlord(c, a, f)) continue;   // 군벌 자립 (command.js)
    if (c.loyalty < 20 && a && rnd() < 0.15) { defect(c, a, f); continue; }
    maybeDemand(c, a, f);
  }
  bondYear();
  fiefTick();
}
// 이탈: 병사 가운데 유대만큼(30%~100%)이 장수를 따라간다. 나머지는 지휘관 없이 나라에 남는다
function defect(c, a, f) {
  if (warlordReady(c, a) && riseWarlord(c, a, f)) return;   // 병사가 장수를 따르면 투항 대신 자립한다
  const foes = warsOf(f.id), bond = bondOf(a), share = clamp(0.3 + bond / 100, 0.3, 1);
  const go = {}; for (const u in UNITS) go[u] = Math.round(a.units[u] * share);
  const goN = go.inf + go.arc + go.cav, stayN = armySize(a) - goN;
  const split = stayN >= 50;
  const stayTxt = split ? ` 병사 ${fmt(stayN)}명은 따르지 않고 남았다.` : '';
  if (c.fief && G.regions[c.fief]) { G.regions[c.fief].fief = null; c.fief = null; }
  let b = a;
  if (split) {
    for (const u in UNITS) a.units[u] -= go[u];
    assignCmd(a, null); a.bond = 0; a.bondCmd = null; a.order = null; a.thought = null;
    b = createArmy(a.fid, a.loc, go); b.morale = a.morale; b.supply = a.supply; b.exp = a.exp;
    assignCmd(b, c); b.bond = bond; b.bondCmd = c.id;
  }
  if (foes.length) {
    const to = G.factions[foes[0]];
    b.fid = to.id; c.fid = to.id; b.path = []; b.dest = null; b.fight = null; b.order = null; b.lat = undefined; b.name = `${to.name} ${c.name}군`; c.loyalty = 60; c.merit = 0;
    log(`🗡 ${f.name}의 지휘관 ${c.name}이(가) 군대(${fmt(goN)}명)를 이끌고 ${to.name}에 투항했다!${stayTxt}`, f.isPlayer ? 'bad' : 'warn', null, 'battle');
  } else {
    if (b.cmd === c.id) b.cmd = null;
    delete G.armies[b.id]; delete G.chars[c.id];
    log(`🗡 ${f.name}의 지휘관 ${c.name}이(가) 군대(${fmt(goN)}명)를 이끌고 이탈해 흩어졌다.${stayTxt}`, f.isPlayer ? 'bad' : 'info', null, 'battle');
  }
}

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

// ---------- 전투 상태 (여러 계절) ----------
function fightKey(rid, ids) { return rid + '|' + ids.slice().sort().join(','); }
// 전투 시작 또는 기존 전투에 합류. 반환: 전투가 벌어졌으면 true
function startFight(rid, atk, def, ctx) {
  G.fights = G.fights || {}; G.seasonKeys = G.seasonKeys || {};
  atk = atk.filter(a => G.armies[a.id] && !a.fight); def = def.filter(a => G.armies[a.id] && !a.fight);
  if (!atk.length || (!def.length && !ctx.hostileSettle)) return false;
  const key = fightKey(rid, [...atk, ...def].map(a => a.id)) + '|' + G.turn + '|' + (G.season || 0);
  if (G.seasonKeys[key]) return false;            // 같은 계절 같은 군대 쌍의 중복 전투 방지
  G.seasonKeys[key] = true;
  const id = 'f' + G.turn + '_' + (G.season || 0) + '_' + Object.keys(G.fights).length + '_' + Math.floor(rnd() * 1e4);
  const fgt = { id, rid, aFid: atk[0].fid, dFid: def.length ? def[0].fid : ctlOf(G.regions[rid]), from: ctx.from || null, edge: !!ctx.edge, hostileSettle: !!ctx.hostileSettle, assault: !!ctx.assault, breach: ctx.breach || 0, siege: ctx.siege || 0, seasons: 0, log: [] };
  G.fights[id] = fgt;
  runFight(fgt, atk, def);
  return true;
}
function fightSides(fgt) {
  const at = Object.values(G.armies).filter(a => a.fight === fgt.id && a.fid === fgt.aFid);
  const df = Object.values(G.armies).filter(a => a.fight === fgt.id && a.fid !== fgt.aFid);
  return [at, df];
}
function runFight(fgt, atk, def) {
  fgt.seasons++;
  // 같은 칸의 아군·적군 증원이 합류한다
  if (!fgt.edge) for (const x of armiesAt(fgt.rid)) if (!x.fight || !G.fights[x.fight]) {
    if (x.fid === fgt.aFid && !atk.includes(x)) atk.push(x);
    else if (x.fid !== fgt.aFid && atWar(x.fid, fgt.aFid) && !def.includes(x)) def.push(x);
  }
  atk.concat(def).forEach(a => { a.fight = fgt.id; a.path = a.path || []; });
  const rep = battle(fgt.rid, atk, def, { garrison: fgt.hostileSettle && !fgt.edge, from: fgt.from, edge: fgt.edge, allowCont: true, season: fgt.seasons, stance: fightStance(fgt, atk, def), assault: fgt.assault, breach: fgt.breach, siege: fgt.siege });
  fgt.log.push(rep);
  if (rep.cont) BattleFX.fight(fgt, rep, false);
  if (rep.cont) { if (isPlayerFight(fgt)) log(`⚔ ${rep.region} 전투가 ${SEASONS[G.season || 0]}에도 승부 없이 이어진다. (${fmt(rep.lossA)} / ${fmt(rep.lossD)} 손실)`, 'warn', null, 'battle'); return; }
  finishFight(fgt, atk, def, rep);
}
function isPlayerFight(fgt) { return fgt.aFid === G.player || fgt.dFid === G.player; }
function continueFights() {
  for (const fgt of Object.values(G.fights || {})) {
    const [at, df] = fightSides(fgt);
    if (!at.length || (!df.length && !(fgt.hostileSettle && G.regions[fgt.rid].garrison >= 5 && ctlOf(G.regions[fgt.rid]) !== fgt.aFid))) {
      // 한쪽이 사라졌다: 남은 쪽의 승리로 끝낸다
      at.concat(df).forEach(a => a.fight = null); delete G.fights[fgt.id]; continue;
    }
    if (fightWithdraw(fgt, at, df)) continue;   // 결단 카드에서 물러나기로 했다 (battlefx.js)
    runFight(fgt, at, df);
  }
}
// 전투 종료 처리: 패자 후퇴·와해, 점령, 지휘관 전과, 기록
function finishFight(fgt, atk, def, rep) {
  const r = G.regions[fgt.rid];
  const merged = mergeReports(fgt.log);
  const aF = G.factions[fgt.aFid];
  atk.concat(def).forEach(a => { if (G.armies[a.id]) a.fight = null; });
  const winners = rep.attWin ? atk : def, losers = rep.attWin ? def : atk;
  const seized = rep.attWin && fgt.hostileSettle && !fgt.edge;
  for (const x of winners) addBond(x, 6 + (seized ? 4 : 0));
  for (const x of losers) addBond(x, -8);
  for (const c of winners.map(cmdOf).filter(Boolean)) { c.wins++; c.loyalty = clamp(c.loyalty + 4, 0, 100); addMerit(c, 3 + (seized ? 2 : 0)); }
  for (const c of losers.map(cmdOf).filter(Boolean)) {
    c.losses++; c.loyalty = clamp(c.loyalty - 3, 0, 100); addMerit(c, -2);
    if (rnd() < 0.06) { merged.cmdKilled = c.name; const a = G.armies[c.army]; if (a) a.cmd = null; delete G.chars[c.id]; }
  }
  if (rep.attWin) {
    // 방어군 후퇴 (퇴로가 없으면 와해)
    def.forEach(e => { if (G.armies[e.id]) { const res = retreat(e, fgt.aFid, fgt.edge ? null : null); if (res === 'broken') merged.broken = (merged.broken || []).concat(e.name); } });
    if (fgt.hostileSettle && !fgt.edge && !fgt.assault && siegeable(r)) {
      // 성이 있는 취락: 들판 싸움에서 진 수비군이 성 안으로 들어가 버틴다 (battlefx.js 포위)
      merged.siegeStart = true; startSiege(r, fgt.aFid, atk.filter(a => G.armies[a.id]), Math.max(20, rep.def.garrison[0] * 0.6), 'field');
    } else if (fgt.hostileSettle && !fgt.edge) {
      merged.occupied = true; occupy(r, fgt.aFid);
      if (fgt.assault) { merged.stormed = true; BattleFX.note({ kind: 'fall', rid: r.id, aFid: fgt.aFid, dFid: fgt.dFid }); }
      if (r.vil.length && rnd() < 0.35) { const v = loseVillage(r, '전란으로 불타 버려졌다'); if (v) { merged.burned = v.name; warScar({ k: 'burn', rid: r.id, px: v.x, py: v.y, name: v.name }); } }
      atk.forEach(a => { if (G.armies[a.id] && a.dest === r.id) { a.path = []; a.dest = null; } });
    }
    aF.prestige += 2;
  } else {
    // 공격군 후퇴: 출발 칸으로, 막히면 다른 아군 방향, 그래도 없으면 와해
    atk.forEach(x => { if (!G.armies[x.id]) return; if (fgt.from && !fgt.edge && safeFor(x, fgt.from, fgt.dFid)) { x.loc = fgt.from; x.path = []; x.dest = null; } else { const res = retreat(x, fgt.dFid); if (res === 'broken') merged.broken = (merged.broken || []).concat(x.name); } });
    if (fgt.dFid && G.factions[fgt.dFid]) G.factions[fgt.dFid].prestige += 2;
  }
  afterVictory(winners.filter(x => G.armies[x.id]), losers.filter(x => G.armies[x.id]));
  aF.warWeary += merged.lossA / 120;
  if (fgt.dFid && G.factions[fgt.dFid]) G.factions[fgt.dFid].warWeary += merged.lossD / 120;
  for (const x of [...atk, ...def]) if (G.armies[x.id] && armySize(x) < 10) delete G.armies[x.id];
  if (!ctlOf(r) && !r.wild && fgt.hostileSettle) GEO.adj[r.id].forEach(n => { const z = G.regions[n]; if (!z.wild && !ctlOf(z)) z.op[fgt.aFid] = (z.op[fgt.aFid] || 0) - 8; });
  delete G.fights[fgt.id];
  merged.routTo = [...new Set(losers.filter(x => G.armies[x.id]).map(x => x.loc))];
  BattleFX.fight(fgt, merged, true);
  recordBattle(merged);
}
// 여러 계절 보고를 하나로 묶는다
function mergeReports(list) {
  if (list.length === 1) return list[0];
  const f = list[0], l = list[list.length - 1];
  return Object.assign({}, l, {
    id: f.id, season: f.season + '~' + l.season, seasons: list.length,
    att: Object.assign({}, l.att, { start: f.att.start, morale: [f.att.morale[0], l.att.morale[1]] }),
    def: Object.assign({}, l.def, { start: f.def.start, garrison: [f.def.garrison[0], l.def.garrison[1]], morale: [f.def.morale[0], l.def.morale[1]] }),
    phases: list.flatMap((r, i) => [{ k: 'season', l: `${i + 1}번째 계절 (${r.season})`, note: `전술 ${r.att.tactic} vs ${r.def.tactic}` }, ...r.phases.filter(p => p.k !== 'tac' && p.k !== 'meet' || i === 0)]),
    rounds: list.flatMap(r => r.rounds), lossA: list.reduce((s, r) => s + r.lossA, 0), lossD: list.reduce((s, r) => s + r.lossD, 0), powA: f.powA, powD: f.powD,
  });
}
function safeFor(army, rid, victorFid) {
  const x = G.regions[rid], c = ctlOf(x);
  if (armiesAt(rid).some(b => b.fid !== army.fid && atWar(army.fid, b.fid))) return false;
  return c === army.fid || x.wild || (c && (rel(army.fid, c).alliance || rel(army.fid, c).access)) || (!c && false);
}
// 후퇴: 아군 칸 우선, 그다음 미개척지. 퇴로가 없거나 사기가 바닥이면 와해(해산)
function retreat(army, victorFid) {
  if (army.morale <= 5 && rnd() < 0.5) { breakArmy(army); return 'broken'; }
  const opts = GEO.adj[army.loc].filter(n => safeFor(army, n, victorFid) && !armiesAt(n).some(b => b.fid === victorFid))
    .sort((x, y) => (ctlOf(G.regions[y]) === army.fid) - (ctlOf(G.regions[x]) === army.fid));
  if (!opts.length) { breakArmy(army); return 'broken'; }
  army.loc = opts[0]; army.path = []; army.dest = null; army.fight = null;
  return 'ok';
}
function breakArmy(army) {
  const c = cmdOf(army); if (c) c.army = null;
  const f = G.factions[army.fid];
  if (f && f.isPlayer) log(`💀 ${army.name}이(가) 퇴로를 잃고 와해되었다. (${fmt(armySize(army))}명 흩어짐·포로)`, 'bad', null, 'battle');
  delete G.armies[army.id];
}

// ---------- 조우 · ZOC ----------
function hostileSettleFor(a, r) { const c = ctlOf(r); return !r.wild && c !== a.fid && (c ? atWar(a.fid, c) : a.dest === r.id); }
// 칸에 들어선 군대의 조우 처리. 전투가 시작되면 true
function encounter(a, prev) {
  const r = G.regions[a.loc];
  // 이미 이 칸에서 벌어지는 전투가 있으면 합류
  const ongoing = Object.values(G.fights || {}).find(f => f.rid === r.id && !f.edge && (f.aFid === a.fid || atWar(a.fid, f.aFid)));
  if (ongoing) { a.fight = ongoing.id; a.path = a.path || []; return true; }
  const enemies = armiesAt(r.id).filter(b => b.fid !== a.fid && atWar(a.fid, b.fid) && !b.fight);
  const hs = hostileSettleFor(a, r);
  if (!enemies.length && !hs) return false;
  const atk = armiesAt(r.id, a.fid).filter(x => !x.fight);
  if (hs && !enemies.length && r.garrison < 5) { occupy(r, a.fid); if (a.dest === r.id) { a.path = []; a.dest = null; } return true; }
  // 성이 있는 취락은 바로 치지 않고 에워싼다 (battlefx.js). 이미 우리가 에워싼 곳이면 진영에 합류
  if (hs && !enemies.length) { const sg = siegeAt(r.id); if (sg && sg.aFid === a.fid) { a.path = []; return true; } if (!sg && siegeable(r)) { startSiege(r, a.fid, atk, r.garrison, 'march'); a.path = []; return true; } }
  return startFight(r.id, atk, enemies, { from: prev, hostileSettle: hs });
}
// 적 통제 지역: 적의 수비대 취락(30명 이상)이나 적 군대(100명 이상)와 맞닿은 비우호 칸
function zocStop(a) {
  const r = G.regions[a.loc], c = ctlOf(r);
  if (c === a.fid || (c && rel(a.fid, c).alliance)) return null;
  for (const n of GEO.adj[a.loc]) {
    const z = G.regions[n], zc = ctlOf(z);
    if (zc && zc !== a.fid && atWar(a.fid, zc) && z.garrison >= 30) return z.name;
    if (armiesAt(n).some(b => b.fid !== a.fid && atWar(a.fid, b.fid) && armySize(b) >= 100)) return z.name;
  }
  return null;
}

// ===== B단계: 작전 위임 =====
// 군대에 '명령'을 주면 지휘관이 계절마다 상황을 보고 경로를 스스로 정한다. 직접 클릭 이동도 그대로 쓸 수 있다(명령 해제).
const ORDERS = {
  advance: { name: '진격', icon: '⚔', need: 'cell', desc: '목표 지역으로 진군해 점령한다' },
  detour: { name: '우회', icon: '↪', need: 'cell', desc: '적 통제 지역과 적군을 피해 돌아서 목표로 간다' },
  defend: { name: '방어', icon: '🛡', need: 'cell', desc: '지정 지역과 맞닿은 1칸을 지킨다' },
  intercept: { name: '요격', icon: '🎯', need: 'cell', desc: '지정 지역 2칸 안에 들어온 적 군대를 친다' },
  pursue: { name: '추격', icon: '🏹', need: 'army', desc: '지정한 적 군대를 쫓는다' },
  retreat: { name: '후퇴', icon: '↩', need: null, desc: '가장 가까운 아군 지역으로 물러난다' },
  siege: { name: '포위', icon: '🏯', need: 'cell', desc: '적의 성·도읍으로 가서 에워싸고 굶긴다. 총공격은 성 안이 굶주리거나 압도할 때만' },
};
// 성격별 판단 기준: 교전을 거는 전력비 / 물러서는 전력비 (지휘관 없음 = none)
const ENGAGE = { aggr: 0.9, caut: 1.5, def: 1.3, mob: 1.1, reck: 0.6, none: 1.2 };
const FALLBACK = { aggr: 0.7, caut: 1.0, def: 0.85, mob: 0.9, reck: 0.4, none: 0.85 };
const persOf = a => (cmdOf(a) ? cmdOf(a).pers : 'none');
const ratioTxt = x => (x >= 10 ? '압도' : x.toFixed(1) + '배');

// 목표 지역의 예상 방어력 (적 취락 방어 + 적 군대 × 지형)
function localDefense(fid, rid) {
  const r = G.regions[rid], c = ctlOf(r);
  let d = !r.wild && c !== fid && !(c && rel(fid, c).alliance) ? settlementDefense(r) : 0;
  for (const b of armiesAt(rid)) if (b.fid !== fid && atWar(fid, b.fid)) d += armyStrength(b) * TERRAIN[r.terrain].def;
  return d;
}
// 칸과 맞닿은 칸에 있는 적 군대 전력 (지금 위협)
function threatNear(a, rid = a.loc) {
  let t = 0;
  for (const n of [rid].concat(GEO.adj[rid])) for (const b of armiesAt(n)) if (b.fid !== a.fid && atWar(a.fid, b.fid)) t += armyStrength(b);
  return t;
}
function cellsWithin(rid, rad) {
  const d = { [rid]: 0 }, q = [rid];
  while (q.length) { const u = q.shift(); if (d[u] >= rad) continue; for (const v of GEO.adj[u]) if (d[v] === undefined) { d[v] = d[u] + 1; q.push(v); } }
  return d;
}
// 적 통제 지역과 적군을 피하는 경로 (우회)
function findPathAvoid(fid, from, to) {
  const pen = {};
  for (const r of regionList()) {
    if (r.id === to) continue;
    let p = 0;
    if (armiesAt(r.id).some(b => b.fid !== fid && atWar(fid, b.fid))) p += 4;
    for (const n of GEO.adj[r.id]) {
      const z = G.regions[n], zc = ctlOf(z);
      if ((zc && zc !== fid && atWar(fid, zc) && z.garrison >= 30) || armiesAt(n).some(b => b.fid !== fid && atWar(fid, b.fid) && armySize(b) >= 100)) { p += 2; break; }
    }
    if (p) pen[r.id] = p;
  }
  const dist = { [from]: 0 }, prev = {}, done = new Set(), q = [from];
  while (q.length) {
    q.sort((x, y) => dist[x] - dist[y]);
    const u = q.shift(); if (done.has(u)) continue; done.add(u);
    if (u === to) break;
    for (const v of GEO.adj[u]) {
      if (done.has(v) || !passable(fid, v, to)) continue;
      const nd = dist[u] + moveCost(u, v) + (pen[v] || 0);
      if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; q.push(v); }
    }
  }
  if (dist[to] === undefined) return null;
  const path = []; let c = to;
  while (c !== from) { path.unshift(c); c = prev[c]; }
  return { path };
}
// 명령을 유지한 채 경로만 바꾼다
function routeTo(a, dest, avoid) {
  if (dest === a.loc) { a.path = []; a.dest = null; return true; }
  if (targetBlock(a.fid, dest)) return false;
  const p = avoid ? findPathAvoid(a.fid, a.loc, dest) : findPath(a.fid, a.loc, dest);
  if (!p) return false;
  a.dest = dest; a.path = p.path; return true;
}
function holdPos(a) { a.path = []; a.dest = null; }
function nearestSafe(a) {
  let best = null, bc = Infinity;
  const d = cellsWithin(a.loc, 4);
  for (const rid in d) {
    const r = G.regions[rid], c = ctlOf(r);
    if (!(c === a.fid || (c && rel(a.fid, c).alliance))) continue;
    if (armiesAt(rid).some(b => b.fid !== a.fid && atWar(a.fid, b.fid))) continue;
    const p = rid === a.loc ? { cost: 0 } : findPath(a.fid, a.loc, rid); if (!p) continue;
    const cost = p.cost + threatNear(a, rid) / Math.max(1, armyStrength(a)) * 2;
    if (cost < bc) { bc = cost; best = rid; }
  }
  return best;
}
function orderText(o) {
  if (!o) return '';
  const O = ORDERS[o.type];
  const t = o.type === 'pursue' ? (G.armies[o.target] ? G.armies[o.target].name : '사라진 군대') : o.target ? G.regions[o.target].name : '';
  return `${O.icon} ${O.name}${t ? ' → ' + t : ''}`;
}

// 명령 내리기 (플레이어·AI 공통)
function issueOrder(aid, type, target, now) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '군대가 없습니다.' };
  const O = ORDERS[type]; if (!O) return { ok: false, msg: '알 수 없는 명령' };
  if (O.off) return { ok: false, msg: `${O.name}: ${O.desc}` };
  if (O.need === 'cell') {
    if (!target || !G.regions[target]) return { ok: false, msg: '목표 지역을 지정하세요.' };
    if (type === 'siege') {
      const z = G.regions[target], sg = siegeAt(target);
      if (!(sg && sg.aFid === a.fid) && !(typeof siegeable === 'function' && siegeable(z) && ctlOf(z) && ctlOf(z) !== a.fid)) return { ok: false, msg: '포위는 성(방어 시설)이 있거나 도읍인 적 취락에만 걸 수 있습니다. 다른 곳은 진격 명령을 쓰세요.' };
    }
    if (type === 'advance' || type === 'detour' || (type === 'siege' && target !== a.loc)) {
      if (target === a.loc) return { ok: false, msg: '이미 그 지역에 있습니다.' };
      const b = targetBlock(a.fid, target); if (b) return { ok: false, msg: b };
      if (!findPath(a.fid, a.loc, target)) return { ok: false, msg: '갈 수 있는 경로가 없습니다.' };
    }
  }
  if (O.need === 'army') {
    const e = G.armies[target];
    if (!e || e.fid === a.fid || !atWar(a.fid, e.fid)) return { ok: false, msg: '전쟁 중인 적 군대를 지정하세요.' };
  }
  if (!now) { const d = sendCourier(a, 'order', type, target); if (d) return { ok: true, msg: `${a.name}: ${orderText({ type, target })} 명령을 전령에 실어 보냈다 (수도에서 멀어 ${d}계절 뒤 도착)`, courier: d }; }
  a.courier = null;
  a.order = { type, target: target || null, since: G.year };
  a.thought = null; a.thoughtKey = null;
  commandThink(a, true);
  return { ok: true, msg: `${a.name}: ${orderText(a.order)} 명령${a.thought ? ' — ' + a.thought : ''}` };
}
function clearOrder(aid) { const a = G.armies[aid]; if (a) { a.order = null; a.thought = null; } }
function haltAll(fid) {
  let n = 0;
  let late = 0;
  for (const a of armiesOf(fid)) { if (sendCourier(a, 'halt')) { late++; continue; } a.courier = null; a.order = null; a.thought = null; if (a.path.length) n++; a.path = []; a.dest = null; }
  return { ok: true, msg: `전군 정지: ${n}개 군이 이동을 멈췄다. (명령 모두 해제)${late ? ` 먼 곳의 ${late}개 군에는 전령을 보냈다.` : ''}` };
}

// 지휘관의 계절 판단. force=true면 지휘관 유무와 상관없이 지금 판단한다
function commandThink(a, force) {
  const o = a.order; if (!o || a.fight) return;
  const c = cmdOf(a);
  // AI 포위군은 구원군이 너무 강하지 않으면 진영을 지킨다 (battlefx.js)
  { const sg = typeof siegeAt === 'function' && siegeAt(a.loc), F = G.factions[a.fid];
    if (sg && sg.aFid === a.fid && F && (!F.isPlayer || o.type === 'siege') && o.type !== 'retreat') { const thr = threatNear(a); if (!thr || armyStrength(a) / thr >= FALLBACK[persOf(a)]) { holdPos(a); if (o.type === 'siege') sayThought(a, `${G.regions[a.loc].name}을(를) 에워싸고 굶긴다 (${sg.s}계절째, 성 안 식량 ${sg.food > 1 ? '남은 듯' : sg.food >= 0 ? '바닥이 보임' : '떨어짐'})`); return; } } }
  if (!c && !force && G.season !== 0 && a.path.length) return; // 지휘관이 없으면 봄에만 다시 판단
  const pers = persOf(a), lat = latOf(a), strict = lat === 'strict', free = lat === 'free';
  const eng = ENGAGE[pers] * (free ? 0.9 : 1), fb = FALLBACK[pers] * (strict ? 0.6 : 1);
  const str = armyStrength(a);
  let say = null;
  const adv = o.type === 'advance' || o.type === 'detour' || o.type === 'siege';
  if (adv && !o.started && ctlOf(G.regions[a.loc]) !== a.fid) o.started = true;
  const retreatNow = why => {
    const to = nearestSafe(a);
    a.order = { type: 'retreat', target: null, since: G.year, resume: o.type === 'retreat' ? o.resume : o.type === 'pursue' && o.resume ? o.resume : o };
    if (to && to !== a.loc) { routeTo(a, to); say = `${why}, ${G.regions[to].name}(으)로 후퇴`; }
    else { holdPos(a); say = `${why}, 물러설 곳이 없어 버틴다`; }
  };
  // 공통: 바로 옆 적이 너무 강하면 물러선다. 지키기 좋은 자리에 버티고 있으면 그만큼 더 견딘다
  const thr = threatNear(a);
  let tr = thr ? str / thr : Infinity, held = 1;
  if (thr && (o.type === 'defend' || o.type === 'intercept') && !a.path.length && pers !== 'reck') {
    const foes = enemiesNear(a, a.loc, 1);
    held = holdValue(a, a.loc, foes.map(b => b.loc), foes.reduce((s, b) => s + armySize(b), 0));
    tr *= held / 0.95;
  }
  const fortified = o.type === 'defend' && a.loc === o.target && ctlOf(G.regions[a.loc]) === a.fid && pers !== 'caut';
  if (o.type !== 'retreat' && thr && tr < fb && !fortified) retreatNow(`적 약 ${ratioTxt(1 / tr)} 전력 확인${held > 1.1 ? ' (지형 이점을 따져도 불리)' : ''}`);
  else if (adv && a.supply < 30 && pers !== 'reck' && !strict) retreatNow(`보급 ${Math.round(a.supply)}로 바닥`);
  else if (adv) {
    const T = o.target;
    if (o.type === 'siege' && ctlOf(G.regions[T]) === a.fid) { a.order = { type: 'defend', target: T, since: G.year }; holdPos(a); say = `${G.regions[T].name}이(가) 떨어졌다, 방어로 전환`; }
    else if (o.type === 'siege' && a.loc === T) { holdPos(a); say = `${G.regions[T].name} 성 앞에 진을 쳤다`; }
    else if (targetBlock(a.fid, T)) { a.order = { type: 'defend', target: a.loc, since: G.year }; holdPos(a); say = `${G.regions[T].name} 공격 명분이 사라져 제자리 방어로 전환`; }
    else if (a.loc === T) { a.order = { type: 'defend', target: T, since: G.year }; holdPos(a); say = `${G.regions[T].name} 도착, 방어로 전환`; }
    else if (!o.started && G.season === 3 && !strict && pers !== 'reck' && (pers === 'caut' || pers === 'def' || climOf(a.loc) === 'cold' || climOf(T) === 'cold')) {
      holdPos(a); say = `겨울이라 ${G.regions[T].name} 진군을 봄까지 미룬다`;
    } else {
      // 공격적인 지휘관은 가까운 약한 적군을 먼저 친다. 가을에는 적의 곡창을 노린다
      let opp = null;
      if (!strict && (pers === 'aggr' || pers === 'reck' || pers === 'mob')) for (const n of GEO.adj[a.loc]) {
        if (targetBlock(a.fid, n)) continue;
        const z = G.regions[n], foeArmy = armiesAt(n).find(b => b.fid !== a.fid && atWar(a.fid, b.fid));
        if (foeArmy && pers !== 'mob') { const rr = estRatio(a, n, str); if (rr >= eng * 1.3 && (!opp || rr > opp.rr)) opp = { n, rr, say: `가까운 ${foeArmy.name}(약 ${ratioTxt(rr)} 우세)을 먼저 친다` }; }
        else if (!foeArmy && G.season === 2 && pers !== 'reck' && z.owner && z.owner !== a.fid && atWar(a.fid, z.owner) && z.harvestHit !== G.turn && G.factions[z.owner].capital !== n && !bl(z, 'walls')) {
          const rr = estRatio(a, n, str);
          if (rr >= eng * 1.5 && (!opp || rr > opp.rr)) opp = { n, rr, say: `가을걷이 철, ${z.name}의 수확을 노린다` };
        }
      }
      const r = estRatio(a, T, str), tdef = localDefense(a.fid, T);
      const near = GEO.adj[a.loc].includes(T);
      const avoid = o.type === 'detour' || pers === 'mob' || pers === 'caut';
      if (opp) { routeTo(a, opp.n); say = opp.say; }
      else if (near && r < eng && !strict) { holdPos(a); say = `${G.regions[T].name} 공략 전력비 약 ${ratioTxt(r)}로 부족, 대기`; }
      else {
        const p = avoid ? findPathAvoid(a.fid, a.loc, T) : findPath(a.fid, a.loc, T);
        const proj = p && !strict && pers !== 'reck' ? projectSupply(a, p.path) : null;
        if (proj && proj.arrive < 20) {
          // 작전 한계: 도착할 때 보급이 바닥나면 보급선 끝에서 기다린다
          const st = stagingOn(a, p.path);
          if (st && st !== a.loc) { routeTo(a, st); say = `${G.regions[T].name}까지 보급이 닿지 않아 (도착 시 예상 ${proj.arrive}) ${G.regions[st].name}에서 대기`; }
          else { holdPos(a); say = `${G.regions[T].name}까지 보급이 닿지 않아 (도착 시 예상 ${proj.arrive}) 진군을 멈춘다`; }
        } else if (routeTo(a, T, avoid)) say = `${G.regions[T].name}(으)로 ${avoid ? '우회 ' : ''}진군${near && tdef > 0 ? ` (전력비 약 ${ratioTxt(r)})` : ''}`;
        else { holdPos(a); say = `${G.regions[T].name}(으)로 가는 길이 막혀 대기`; }
      }
    }
  } else if (o.type === 'defend' || o.type === 'intercept') {
    const C = o.target, rad = (o.type === 'defend' ? 1 : 2) + (free ? 1 : 0), area = cellsWithin(C, rad);
    let best = null;
    for (const rid in area) for (const b of armiesAt(rid)) {
      if (b.fid === a.fid || !atWar(a.fid, b.fid) || targetBlock(a.fid, rid)) continue;
      const rr = estRatio(a, rid, str), p = findPath(a.fid, a.loc, rid); if (!p) continue;
      const sc = rr - p.cost * 0.15 + (ctlOf(G.regions[rid]) === a.fid ? 0.5 : 0);
      if (!best || sc > best.sc) best = { rid, rr, b, sc, p };
    }
    // 출격하려면 그곳까지 보급이 버텨야 한다
    const sortieOk = best && best.rr >= eng && (strict || pers === 'reck' || projectSupply(a, best.p.path).arrive >= 20);
    const foes = !strict && pers !== 'reck' ? enemiesNear(a, C, rad + 1) : [];
    const pos = !sortieOk && foes.length ? defensePos(a, C, foes) : null;
    const here = pos && a.loc !== pos.rid ? holdValue(a, a.loc, foes.map(b => b.loc), foes.reduce((s, b) => s + armySize(b), 0)) : 0;
    const gain = pers === 'caut' || pers === 'def' ? 1.05 : 1.1;
    if (sortieOk) { routeTo(a, best.rid); say = `${best.b.name}이(가) ${G.regions[best.rid].name}에 나타남 (아군 약 ${ratioTxt(best.rr)}), ${o.type === 'defend' ? '출격' : '요격'}`; }
    else if (pos && a.loc !== pos.rid && pos.v > here * gain && pos.v >= 1.05) {
      routeTo(a, pos.rid);
      const why = []; const pr = G.regions[pos.rid];
      if (TERRAIN[pr.terrain].def > 1.05) why.push(TERRAIN[pr.terrain].name);
      if (approachMul(pos.rid, foes.map(b => b.loc)) < 0.99) why.push('강·고개 너머');
      if (bl(pr, 'walls') && ctlOf(pr) === a.fid) why.push('성');
      say = `${foes[0].name} 접근${best ? ` (아군 약 ${ratioTxt(best.rr)})` : ''}, 지키기 좋은 ${pr.name}${why.length ? '(' + why.join('·') + ')' : ''}에서 맞선다`;
    }
    else if (pos && a.loc === pos.rid) { holdPos(a); say = `${foes[0].name}에 맞서 ${G.regions[a.loc].name}에 진을 쳤다 (방어 가치 ×${pos.v.toFixed(2)})`; }
    else if (a.loc !== C && !(pos && pos.rid === a.loc)) { routeTo(a, C); say = best ? `${best.b.name}이(가) 강하다 (아군 약 ${ratioTxt(best.rr)}), ${G.regions[C].name}(으)로 돌아가 지킨다` : `${G.regions[C].name}(으)로 가서 지킨다`; }
    else { holdPos(a); say = best ? `${best.b.name}이(가) 강하다 (아군 약 ${ratioTxt(best.rr)}), 자리를 지킨다` : `${G.regions[C].name} 경계 중`; }
  } else if (o.type === 'pursue') {
    const e = G.armies[o.target];
    if (!e || !atWar(a.fid, e.fid)) say = endPursuit(a, '추격 대상이 사라졌다');
    else {
      const p = findPath(a.fid, a.loc, e.loc), rr = estRatio(a, e.loc, str), lim = (o.lim || 6) + (free ? 2 : 0);
      if (!p || p.cost > lim) say = endPursuit(a, `${e.name}을(를) 놓쳤다, 추격 중단`);
      else if (rr < fb) say = endPursuit(a, `${e.name}이(가) 더 강하다 (아군 약 ${ratioTxt(rr)}), 추격 중단`);
      else if (a.supply < 35 && !strict && pers !== 'reck') say = endPursuit(a, `보급 ${Math.round(a.supply)}, 추격 중단`);
      else { routeTo(a, e.loc); say = `${e.name}을(를) ${G.regions[e.loc].name}까지 추격`; }
    }
  } else if (o.type === 'retreat') {
    const r = G.regions[a.loc], safe = (ctlOf(r) === a.fid || (ctlOf(r) && rel(a.fid, ctlOf(r)).alliance)) && !threatNear(a, a.loc);
    if (safe) {
      const back = o.resume && (o.resume.type !== 'advance' && o.resume.type !== 'detour' && o.resume.type !== 'siege' || (a.supply >= 50 && a.morale >= 40));
      if (back && a.path.length === 0 && o.since < G.year) { a.order = o.resume; a.thought = null; return commandThink(a, true); }
      holdPos(a); say = `${r.name}에서 전열을 정비한다`;
    } else {
      const to = nearestSafe(a);
      if (to && to !== a.loc) { routeTo(a, to); say = `${G.regions[to].name}(으)로 후퇴`; }
      else { holdPos(a); say = '물러설 곳이 없어 버틴다'; }
    }
  }
  sayThought(a, say);
}

// ---------- 계절 이동 ----------
// 계절 노동 달력: 계절마다 군대 위치와 가을걷이 피해를 적어 두었다가 화면에서 1년을 짧게 되돌려 보여 준다 (저장하지 않음)
const SEASON_PLAY = { snaps: [] };
// 가을걷이 방해 [가설]: 가을에 전쟁 상대의 군대(100명 이상)가 지나가거나 머문 직할 칸은 그해 식량의 15%를 잃는다.
// 손실은 군대가 들어온 때의 주인이 진다 (그 사이 점령되어도 마찬가지).
const HARVEST_HIT = 0.15;
const AUTUMN_TOUCH = {};
function autumnTouch(a, rid) {
  const r = G.regions[rid];
  if (r.wild || !r.owner || r.owner === a.fid || !atWar(a.fid, r.owner) || armySize(a) < 100) return;
  if (!AUTUMN_TOUCH[rid]) AUTUMN_TOUCH[rid] = { owner: r.owner, by: a.fid };
}
function harvestRaid() {
  const hits = [];
  for (const a of Object.values(G.armies)) autumnTouch(a, a.loc);
  for (const rid in AUTUMN_TOUCH) {
    const r = G.regions[rid], t = AUTUMN_TOUCH[rid]; delete AUTUMN_TOUCH[rid];
    const f = G.factions[t.owner]; if (!f || !f.alive || r.wild) continue;
    const foes = [{ fid: t.by }];
    const loss = regionProd(r, f).food * HARVEST_HIT;
    f.stock.food -= loss; r.harvestHit = G.turn; hits.push(r.id); warScar({ k: 'field', rid, by: t.by });
    if (t.owner === G.player) log(`🔥 ${r.name}: 가을걷이 철에 ${G.factions[foes[0].fid].name} 군대가 들어와 수확을 망쳤다. (식량 −${fmt(loss)})`, 'bad', null, 'battle');
    else if (foes.some(a => a.fid === G.player)) log(`🔥 우리 군대가 ${r.name}의 가을걷이를 방해했다. (${f.name} 식량 −${fmt(loss)})`, 'good', null, 'battle');
  }
  return hits;
}
function phaseMovement() {
  G.seasonKeys = {};
  SEASON_PLAY.snaps = []; for (const k in AUTUMN_TOUCH) delete AUTUMN_TOUCH[k]; BattleFX.reset();
  for (let s = 0; s < 4; s++) {
    G.season = s;
    deliverCouriers();
    continueFights();
    siegeTick();   // 포위: 굶주림·병·기습·총공격·항복 (battlefx.js)
    // B단계: 명령을 받은 군대의 지휘관이 계절마다 상황을 판단한다
    for (const a of shuffle(Object.values(G.armies))) if (a.order && !a.fight) commandThink(a);
    const stopped = new Set();
    // 이동력 적립 · 충성도 낮은 지휘관의 불복종
    for (const a of Object.values(G.armies)) {
      if (!a.path.length || a.fight) { a.mpc = 0; a.fatigue = Math.max(0, (a.fatigue || 0) - 25); continue; }
      a.mpc = Math.min(Math.max(maxMp(a), moveCost(a.loc, a.path[0])), (a.mpc || 0) + maxMp(a) / 4);
      const c = cmdOf(a);
      if (c && c.loyalty < 40 && rnd() < (40 - c.loyalty) / 100 * (latOf(a) === 'strict' ? 0.5 : 1)) {
        stopped.add(a.id);
        if (a.fid === G.player) log(`😠 ${a.name}: 지휘관 ${c.name}(충성 ${Math.round(c.loyalty)})이(가) ${SEASONS[s]} 이동 명령을 따르지 않았다.`, 'warn', null, 'battle');
      }
    }
    const marches = {}; // 화면 재생 전용: 이 계절에 군대가 실제로 지난 칸 (규칙·난수와 무관)
    for (let step = 0; step < 6; step++) {
      const intents = [];
      for (const a of shuffle(Object.values(G.armies))) {
        if (!a.path.length || a.fight || stopped.has(a.id)) continue;
        const next = a.path[0], cost = moveCost(a.loc, next);
        if ((a.mpc || 0) + 1e-9 < cost) continue;
        if (!passable(a.fid, next, a.dest) || targetBlock(a.fid, a.dest)) { a.path = []; a.dest = null; continue; }
        intents.push({ a, from: a.loc, to: next, cost });
      }
      if (!intents.length) break;
      // 경계 조우: 같은 경계를 서로 반대로 건너는 적군
      const blocked = new Set();
      for (let i = 0; i < intents.length; i++) for (let j = i + 1; j < intents.length; j++) {
        const A = intents[i], B = intents[j];
        if (blocked.has(A.a.id) || blocked.has(B.a.id)) continue;
        if (A.from === B.to && A.to === B.from && atWar(A.a.fid, B.a.fid)) {
          blocked.add(A.a.id); blocked.add(B.a.id);
          const first = (cmdOf(A.a) ? cmdOf(A.a).mob : 0) >= (cmdOf(B.a) ? cmdOf(B.a).mob : 0) ? A : B, second = first === A ? B : A;
          // 공격측(기동이 높은 쪽)의 진입 칸 = 상대의 출발 칸에서 맞붙는다
          const atkArr = armiesAt(first.from, first.a.fid).filter(x => !x.fight), defArr = armiesAt(second.from, second.a.fid).filter(x => !x.fight);
          atkArr.forEach(x => x.mpc = 0); defArr.forEach(x => x.mpc = 0);
          // 두 군대는 각자 출발 칸에 머문 채 경계에서 맞붙는다. 승자는 다음 계절에 경로를 이어 간다.
          startFight(second.from, atkArr, defArr, { from: first.from, edge: true });
        }
      }
      // 이동 실행
      const moved = [];
      for (const it of intents) {
        if (blocked.has(it.a.id) || !G.armies[it.a.id] || it.a.fight) continue;
        const a = it.a; if (s === 2) autumnTouch(a, it.to); a.loc = it.to; a.path.shift(); a.mpc -= it.cost; a.fatigue = Math.min(100, (a.fatigue || 0) + it.cost * 6);
        moved.push(it);
        (marches[a.id] = marches[a.id] || { fid: a.fid, path: [it.from], t0: step }).path.push(it.to);
      }
      // 칸 진입 조우 → ZOC
      for (const it of shuffle(moved)) {
        const a = it.a; if (!G.armies[a.id] || a.fight) continue;
        if (encounter(a, it.from)) { if (G.armies[a.id]) a.mpc = 0; continue; }
        if (!a.path.length) { a.dest = null; continue; }
        const z = zocStop(a);
        if (z) { stopped.add(a.id); a.mpc = 0; a.zoc = z; }
      }
    }
    // 계절 보급: 보급선 + 현지 조달
    for (const a of Object.values(G.armies)) supplyTick(a, s);
    levyTick();
    const raids = s === 2 ? harvestRaid() : [];
    const locs = {}; for (const a of Object.values(G.armies)) locs[a.id] = a.loc;
    SEASON_PLAY.snaps.push({ s, locs, raids, marches });
  }
  G.season = 0;
}
