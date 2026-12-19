// ===== 전투의 현장감: 포위(여러 계절), 전투 결단 카드, 전투 이야기, 지도 위 전투 흔적, 전투 장면 =====
// 근거 [가설]: 고대 전투는 몇 시간~며칠 이어지며 전열이 밀고 밀리다 한쪽이 무너질 때 끝났고,
// 사상자 대부분은 교전보다 패주·추격 때 나왔다 (P. Sabin, "The Face of Roman Battle", JRS 2000 등).
// 성을 가진 취락은 한 번 싸움으로 떨어지지 않는다: 들판 싸움에서 진 수비군은 성 안으로 물러나 버티고,
// 공격군은 굶기거나(포위) 성벽을 오른다(총공격). 포위 진영에는 병이 돌고, 구원군이 오면 다시 들판 싸움이 된다.
// 규칙 계산은 war.js의 battle()을 그대로 쓰고, 여기서는 그 앞뒤에 끼워 넣기만 한다. 끄기: BAL.battlefx = false

const BFX_ON = () => !(typeof BAL !== 'undefined' && BAL.battlefx === false);
const STANCE = {
  commit: { name: '예비대 투입', pow: 1.15, loss: 1.2, say: '예비대를 모두 밀어 넣었다' },
  hold: { name: '진지를 지킴', pow: 0.9, loss: 0.75, say: '진지를 굳게 지키며 버텼다' },
};
// 장수의 성격대로 정하는 결단 (카드를 무시하거나 AI일 때)
function persStance(arr) { const c = sideCmd(arr); if (!c) return null; return c.pers === 'aggr' || c.pers === 'reck' ? 'commit' : c.pers === 'caut' || c.pers === 'def' ? 'hold' : null; }
// 이어지는 전투(2계절째부터)에만 결단이 들어간다: 첫 계절 판은 기존 밸런스 그대로
// 싸움 전 결단(맞닥뜨림 카드)으로 정한 군대의 태도: 그 해 첫 교전에만
function armyStance(arr) { const a = arr.find(x => x.stance && x.stance.t === G.turn && STANCE[x.stance.k]); return a ? a.stance.k : null; }
function fightStance(fgt, atk, def) {
  if (!BFX_ON()) return null;
  if (fgt.seasons < 2) { const a = armyStance(atk), d = armyStance(def); return a || d ? { a, d } : null; }
  const o = fgt.order || {};
  const st = { a: o.a && STANCE[o.a] ? o.a : persStance(atk), d: o.d && STANCE[o.d] ? o.d : persStance(def) };
  fgt.order = null;
  return st;
}
// 물러나기로 한 쪽: 전투를 끝내고 진 쪽으로 처리 (추격 손실 조금)
function fightWithdraw(fgt, atk, def) {
  const o = fgt.order || {}, side = o.a === 'withdraw' ? 'a' : o.d === 'withdraw' ? 'd' : null;
  if (!side) return false;
  fgt.order = null;
  const last = fgt.log[fgt.log.length - 1]; if (!last) return false;
  const goers = side === 'a' ? atk : def, n0 = goers.reduce((s, a) => s + armySize(a), 0);
  goers.forEach(a => { for (const u in UNITS) a.units[u] = Math.round(a.units[u] * 0.96); a.morale = Math.max(5, a.morale - 6); });
  const n1 = goers.reduce((s, a) => s + armySize(a), 0);
  const rep = Object.assign({}, last, { id: last.id + 'w', attWin: side === 'd', cont: false, routed: null, scattered: 0, pursuit: n0 - n1, captured: Math.round((n0 - n1) * 0.3), withdrew: side,
    lossA: side === 'a' ? n0 - n1 : 0, lossD: side === 'd' ? n0 - n1 : 0,
    phases: [{ k: 'end', l: '물러남', note: `${side === 'a' ? '공격군' : '방어군'}이 싸움을 멈추고 물러났다. 뒤를 물려 ${fmt(n0 - n1)}명을 잃었다` }], rounds: [] });
  fgt.log.push(rep);
  finishFight(fgt, atk, def, rep);
  return true;
}

// ---------- 포위 ----------
// 성(방어 시설)이 있거나 도읍인 취락은 들판 싸움에서 져도 바로 떨어지지 않는다
function siegeable(r) {
  if (!BFX_ON() || r.wild) return false;
  const c = ctlOf(r), f = c && G.factions[c];
  return bl(r, 'walls') >= 1 || !!(f && f.capital === r.id);
}
// 성 안 식량(계절 수) [가설]: 기본 2 + 방어 시설 단계 + 저장 시설 + 도읍 2
function siegeStores(r) { const c = ctlOf(r), f = c && G.factions[c]; return 2 + bl(r, 'walls') + bl(r, 'granary') + (f && f.capital === r.id ? 2 : 0) + (rnd() < 0.5 ? 1 : 0); }
function siegeAt(rid) { return G.sieges && G.sieges[rid] || null; }
function startSiege(r, aFid, besiegers, holdout, why) {
  G.sieges = G.sieges || {};
  if (G.sieges[r.id]) return G.sieges[r.id];
  const dFid = ctlOf(r);
  r.garrison = Math.max(r.garrison || 0, Math.round(holdout));
  const sg = { rid: r.id, aFid, dFid, y: G.year, s: 0, food: siegeStores(r), food0: 0, gar0: r.garrison, sick: 0, breach: 0, plan: null, why };
  sg.food0 = sg.food;
  G.sieges[r.id] = sg;
  besiegers.forEach(a => { if (a.dest === r.id) { a.path = []; } });
  const aF = G.factions[aFid], name = dFid ? G.factions[dFid].name : (r.polity || r.name);
  if (aFid === G.player || dFid === G.player) log(`🏯 ${aF.name} 군이 ${r.name}을(를) 에워쌌다. 성 안 ${fmt(r.garrison)}명이 버틴다 (식량 약 ${sg.food}계절).`, dFid === G.player ? 'bad' : 'info', null, 'battle');
  BattleFX.note({ kind: 'siege', rid: r.id, aFid, dFid, start: true });
  return sg;
}
function endSiege(sg, how) {
  delete G.sieges[sg.rid];
  const r = G.regions[sg.rid], aF = G.factions[sg.aFid], who = aF ? aF.name : '';
  if (how === 'lift') {
    BattleFX.note({ kind: 'lift', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid });
    if (sg.aFid === G.player || sg.dFid === G.player) log(`🏯 ${r.name} 포위가 풀렸다 (${sg.s}계절). ${who} 군이 물러났다.`, sg.dFid === G.player ? 'good' : 'warn', null, 'battle');
    if (sg.s >= 3 && typeof annal === 'function') annal('battle', { f: [sg.aFid, sg.dFid].filter(Boolean), r: sg.rid, t: `${r.name}이(가) ${who}의 포위를 ${sg.s}계절 동안 버텨 냈다.`, w: 1 });
  }
}
function siegeTick() {
  if (!G.sieges) return;
  for (const sg of Object.values(G.sieges)) {
    const r = G.regions[sg.rid], aF = G.factions[sg.aFid];
    const dead = !aF || !aF.alive || ctlOf(r) !== sg.dFid || (sg.dFid && !atWar(sg.aFid, sg.dFid));
    if (dead) { delete G.sieges[sg.rid]; continue; }
    if (Object.values(G.fights || {}).some(f => f.rid === sg.rid)) continue;   // 구원군과 들판 싸움 중
    const camp = armiesAt(sg.rid, sg.aFid).filter(a => !a.fight);
    if (!camp.length) { endSiege(sg, 'lift'); continue; }
    sg.s++; sg.food--; sg.breach = Math.min(0.5, sg.breach + 0.08);   // 공성 작업: 계절마다 성벽 효과 −8% (최대 −50%) [가설]
    // 포위 진영의 병 [가설]: 오래 머물수록, 여름에 더하고, 추운 땅의 겨울에 더한다
    const s = G.season, cold = s === 3 && FREEZE[climOf(sg.rid)];
    const sick = Math.min(0.06, 0.012 + 0.006 * sg.s + (s === 1 ? 0.012 : 0) + (cold ? 0.015 : 0));
    let lost = 0;
    camp.forEach(a => { const n0 = armySize(a); for (const u in UNITS) a.units[u] = Math.round(a.units[u] * (1 - sick)); lost += n0 - armySize(a); a.morale = Math.max(5, a.morale - 2 - (sg.s > 4 ? 2 : 0)); });
    sg.sick += lost;
    // 성 안: 식량이 떨어지면 굶주림
    if (sg.food < 0) r.garrison = Math.round(r.garrison * 0.9);
    const campN = camp.reduce((t, a) => t + armySize(a), 0), wallsM = 1 + 0.2 * bl(r, 'walls') * (1 - sg.breach);
    const ratio = campN / Math.max(10, r.garrison * wallsM * 1.6);
    // 성 밖으로 나와 치기 (기습) — 진영이 지치고 성 안이 아직 힘 있을 때
    if (r.garrison >= 40 && sg.food >= 0 && rnd() < (ratio < 2 ? 0.18 : 0.07)) {
      const k = 0.02 + rnd() * 0.03; camp.forEach(a => { for (const u in UNITS) a.units[u] = Math.round(a.units[u] * (1 - k)); });
      r.garrison = Math.round(r.garrison * 0.94);
      BattleFX.note({ kind: 'sally', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid });
      if (sg.aFid === G.player || sg.dFid === G.player) log(`🌙 ${r.name}: 성 안 군사가 밤에 나와 포위 진영을 쳤다. (진영 ${Math.round(k * 100)}% 손실)`, sg.dFid === G.player ? 'good' : 'bad', null, 'battle');
    }
    // 항복: 식량이 떨어지면 계절마다 높아진다
    const chosen = sg.planT === G.turn ? sg.plan : null, dChosen = sg.dplanT === G.turn ? sg.dplan : null;
    // 출격: 성 안 군사가 성문을 열고 나가 포위 진영과 들판에서 맞붙는다 (플레이어가 고르거나, AI 수비군이 형세를 보고)
    const campMor = wAvg(camp, 'morale', 50);
    const sallyAI = !dChosen && sg.dFid && sg.dFid !== G.player && r.garrison >= 60 && sallyOdds(r, camp) > 0.8 && rnd() < 0.3;
    if (dChosen === 'sally' || sallyAI) { sg.dplan = null; if (siegeSally(sg, r, camp, campMor)) continue; }
    const starve = !chosen && camp.some(a => a.order && a.order.type === 'siege' && a.order.target === sg.rid);   // 포위 명령: 굶기는 데 힘쓴다
    const give = dChosen === 'yield' ? 1 : sg.food < 0 ? 0.3 + 0.25 * (-sg.food - 1) + (r.garrison < 15 ? 0.4 : 0) : 0;
    if (rnd() < give) { siegeFall(sg, 'yield'); continue; }
    if (chosen === 'lift') { camp.forEach(a => { a.order = null; const to = nearestSafe(a); if (to && to !== a.loc) routeTo(a, to); }); endSiege(sg, 'lift'); continue; }
    // 총공격: 플레이어가 고르거나, 장수의 성격·형세로 (굶기기로 한 해에는 치지 않는다)
    const c = sideCmd(camp), pers = c ? c.pers : 'none';
    const storm = chosen === 'storm' || (!chosen && starve ? ratio > 6 || (sg.food < -1 && ratio > 2.5) : !chosen && ((pers === 'reck' && ratio > 2) || (pers === 'aggr' && ratio > 3) || ratio > 5 || (sg.food < 0 && ratio > 2 && rnd() < 0.35) || (sg.s >= 6 && ratio > 1.6)));
    if (storm) {
      if (chosen === 'storm') sg.plan = null;
      BattleFX.note({ kind: 'assault', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid });
      startFight(sg.rid, camp, [], { hostileSettle: true, assault: true, breach: sg.breach, siege: sg.s });
      continue;
    }
    // 오래 버티면 포위군이 지쳐 물러난다
    if (camp.every(a => a.morale < 15) || sg.s >= 12) { camp.forEach(a => { const to = nearestSafe(a); if (to && to !== a.loc) routeTo(a, to); }); endSiege(sg, 'lift'); continue; }
    BattleFX.note({ kind: 'siege', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid, s: sg.s, food: sg.food, food0: sg.food0 });
  }
}
// 출격의 형세: 성 안 군사(기습 보정 1.3) 대 지치고 병든 포위 진영
function sallyOdds(r, camp) {
  const campN = camp.reduce((t, a) => t + armySize(a), 0), mor = wAvg(camp, 'morale', 50);
  return r.garrison * 1.3 / Math.max(10, campN * (0.55 + 0.45 * mor / 60));
}
// 출격 [가설]: 형세(q)가 좋을수록 진영을 크게 치고, 1을 넘으면 포위가 무너질 수 있다. 나쁘면 성문 앞에서 많이 잃는다
function siegeSally(sg, r, camp, campMor) {
  const q = sallyOdds(r, camp), mine = sg.dFid === G.player || sg.aFid === G.player;
  const n0 = camp.reduce((t, a) => t + armySize(a), 0), g0 = r.garrison;
  const k = clamp(0.04 + 0.12 * q, 0.04, 0.32) * (0.8 + 0.4 * rnd()), kg = clamp(0.28 - 0.12 * q, 0.06, 0.35) * (0.8 + 0.4 * rnd());
  camp.forEach(a => { for (const u in UNITS) a.units[u] = Math.round(a.units[u] * (1 - k)); a.morale = Math.max(5, a.morale - 4 - 12 * Math.min(1.5, q)); });
  r.garrison = Math.max(5, Math.round(g0 * (1 - kg)));
  const lostC = n0 - camp.reduce((t, a) => t + armySize(a), 0), lostG = g0 - r.garrison;
  const broke = q > 0.9 && rnd() < Math.min(0.8, q - 0.5);
  const bad = !broke && q < 0.45;
  if (bad) sg.breach = Math.min(0.5, sg.breach + 0.1);   // 출격이 꺾여 성문 앞이 흔들렸다
  BattleFX.note({ kind: 'sally', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid, big: true });
  const aF = G.factions[sg.aFid], t = `${r.name}: 성 안 군사 ${fmt(g0)}명이 성문을 열고 출격해 ${aF ? aF.name : ''} 진영을 쳤다. 진영 ${fmt(lostC)}명, 성 안 ${fmt(lostG)}명을 잃었다.${broke ? ' 포위 진영이 무너져 흩어졌다!' : bad ? ' 출격이 꺾여 성문 앞에서 쫓겨 들어왔다.' : ''}`;
  if (mine) log(`⚔ ${t}`, (sg.dFid === G.player) === (broke || q >= 0.7) ? 'good' : 'bad', null, 'battle');
  if (broke) {
    camp.forEach(a => { a.order = null; a.morale = Math.max(5, a.morale - 10); const to = nearestSafe(a); if (to && to !== a.loc) routeTo(a, to); });
    if (typeof annal === 'function') annal('battle', { f: [sg.aFid, sg.dFid].filter(Boolean), r: sg.rid, t, w: 1 });
    endSiege(sg, 'lift');
    return true;
  }
  return false;
}
function siegeFall(sg, how) {
  const r = G.regions[sg.rid], aF = G.factions[sg.aFid], prev = sg.dFid && G.factions[sg.dFid];
  delete G.sieges[sg.rid];
  const gar = r.garrison;
  occupy(r, sg.aFid);
  if (r.vil.length && rnd() < 0.2) loseVillage(r, '포위 끝에 불타 버려졌다');
  armiesAt(sg.rid, sg.aFid).forEach(a => { if (a.dest === r.id) { a.path = []; a.dest = null; } addBond(a, 4); });
  BattleFX.note({ kind: 'fall', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid });
  const t = `${r.name}이(가) ${sg.s}계절의 포위 끝에 ${how === 'yield' ? '성문을 열었다' : '떨어졌다'}. ${prev ? prev.name + '의 ' : ''}수비군 ${fmt(gar)}명${how === 'yield' ? '이 굶주림 끝에 항복했다' : ''}.${sg.sick > 200 ? ` 포위 진영에서는 ${fmt(sg.sick)}명이 병으로 쓰러졌다.` : ''}`;
  if (typeof annal === 'function') annal('battle', { f: [sg.aFid, sg.dFid].filter(Boolean), r: sg.rid, t, w: prev && prev.capital === r.id ? 2 : 1 });
  if (sg.aFid === G.player || sg.dFid === G.player) log(`🏯 ${t}`, sg.aFid === G.player ? 'good' : 'bad', null, 'battle');
}
function siegeOnPeace(a, b) { for (const sg of Object.values(G.sieges || {})) if ([a, b].includes(sg.aFid) && [a, b].includes(sg.dFid)) delete G.sieges[sg.rid]; }

// ---------- 전투 이야기 ----------
const DAYW = ['첫날', '이튿날', '사흗날', '나흗날', '닷새째', '엿새째', '이레째', '여드레째', '아흐레째', '열흘째'];
const josa = (w, a, b) => { const c = (w || '').charCodeAt((w || '').length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
const iga = w => w + josa(w, '이', '가'), eunn = w => w + josa(w, '은', '는'), eulr = w => w + josa(w, '을', '를'), gwa = w => w + josa(w, '과', '와');
// 전투 보고서의 단계를 날짜가 있는 이야기로 바꾼다. 장면(scene)도 같은 단계를 따라 움직인다
function battleStory(rep) {
  const A = rep.att, D = rep.def, out = [];
  const an = A.general ? `${A.name}의 ${A.general}` : A.name, dn = D.general ? `${D.name}의 ${D.general}` : D.name;
  const nA = uTot(A.start), nD = uTot(D.start) + (D.garrison ? D.garrison[0] : 0);
  const T = TERRAIN[rep.terrain] || { name: '' };
  let day = 0, season = rep.season ? String(rep.season).split('~')[0] : '';
  const push = (k, text, p) => out.push({ k, day, season, text, p });
  for (const p of rep.phases || []) {
    if (p.k === 'season') { const m = /\((.+)\)/.exec(p.l); season = m ? m[1] : season; day = 0; if (out.length) push('season', `— ${season}, 다시 맞붙다 —`, p); continue; }
    if (p.k === 'meet') {
      push('meet', `${season ? season + ', ' : ''}${rep.region}의 ${T.name}. ${an} ${fmt(nA)}명이 ${rep.crossing ? `${rep.crossing}을 건너 ` : rep.pass ? '고개를 넘어 ' : ''}다가오고, ${dn} ${fmt(nD)}명이 ${rep.edge ? '마주 오다 맞닥뜨렸다' : D.armies && D.armies.length ? '맞서 진을 쳤다' : '목책 뒤에서 기다렸다'}.${rep.surprise ? ` ${rep.surprise === 'att' ? '공격군' : '방어군'}이 기습으로 먼저 쳤다.` : ''}`, p);
      continue;
    }
    if (p.k === 'tac') { push('tac', `${eunn(A.general || '공격군')} ${A.tactic}, ${eunn(D.general || '방어군')} ${D.tactic}${rep.tacWin ? ` — ${rep.tacWin === 'att' ? '공격군' : '방어군'}의 수가 맞아떨어졌다` : '으로 맞섰다'}.`, p); continue; }
    if (p.k === 'plan') { const f = rep.plan && rep.plan.field; if (f) push('plan', `싸움터는 ${BTZ(f.front)}. ${D.armies && D.armies.length ? '방어군' : '수비대'}은 ${BTZ(f.main)}${f.high ? '의 높은 곳' : ''}에 자리 잡았다${f.wet ? '. 맞붙는 곳은 진창과 물이었다' : f.narrow ? '. 길목이 좁았다' : ''}.`, p); continue; }
    if (p.k === 'tacfx') { push('tacfx', `${p.side === 'a' ? eunn(A.general || '공격군') : eunn(D.general || '방어군')} 노린 ${p.l}: ${p.note.replace(/^(공격군|방어군): /, '')}.`, p); continue; }
    if (p.k === 'front') { push('front', `땅이 좁아 한 번에 다 맞붙지 못하고, 남은 병력은 뒤에서 교대할 차례를 기다렸다.`, p); continue; }
    if (p.k === 'ranged') { push('ranged', `${DAYW[day] || day + 1 + '일째'}, 화살비가 오갔다. 공격군 ${bfPct(p.lossA)}, 방어군 ${bfPct(p.lossD)}가 쓰러졌다.`, p); day++; continue; }
    if (p.k === 'melee') {
      const r = p.A / Math.max(1, p.D), who = r > 1.15 ? '공격군이 밀어붙였다' : r < 0.87 ? '방어군이 밀어냈다' : '전열이 밀고 밀리며 버텼다';
      push('melee', `${DAYW[day] || day + 1 + '일째'}, 주력이 맞부딪쳤다. ${who}. (손실 ${bfPct(p.lossA)} / ${bfPct(p.lossD)})`, p); day++; continue;
    }
    if (p.k === 'stance') { push('stance', p.note, p); continue; }
    if (p.k === 'coh') { push('coh', `${p.note.startsWith('공격군') ? '공격군' : '방어군'} 대열이 흐트러졌다. 앞줄이 뒤섞이고 깃발이 흔들렸다.`, p); continue; }
    if (p.k === 'cont') { push('cont', `해가 저물도록 승부가 나지 않았다. 양군은 진을 치고 마주 보며 다음 계절을 기다렸다.`, p); continue; }
    if (p.k === 'end') {
      if (rep.withdrew) { push('end', `${rep.withdrew === 'a' ? an : dn}${josa(rep.withdrew === 'a' ? an : dn, '은', '는')} 싸움을 멈추고 물러났다. 뒤를 물려 ${fmt(rep.pursuit)}명을 잃었다.`, p); continue; }
      const W = rep.attWin ? an : dn, L = rep.attWin ? dn : an;
      push('rout', rep.routed ? `${L}의 군사가 무너져 달아났다.${rep.scattered > 0 ? ` ${fmt(rep.scattered)}명이 흩어졌다.` : ''}` : `${L}${josa(L, '은', '는')} 더 버티지 못하고 물러났다.`, p);
      if (rep.pursuit > 0) push('chase', `${W}${josa(W, '이', '가')} 뒤쫓았다. 달아나는 적 ${fmt(rep.pursuit)}명을 더 쓰러뜨리고 ${fmt(rep.captured)}명을 사로잡았다.`, p);
      continue;
    }
  }
  const tail = [];
  if (rep.siegeStart) tail.push(`살아남은 수비군은 성 안으로 들어가 문을 닫았다. 포위가 시작된다.`);
  if (rep.occupied) tail.push(`${rep.region}에 ${rep.att.name}의 깃발이 올랐다.`);
  if (rep.burned) tail.push(`${rep.burned} 마을이 불탔다.`);
  if (rep.broken) tail.push(`${rep.broken.join(', ')}${josa(rep.broken[rep.broken.length - 1], '은', '는')} 퇴로를 잃고 와해되었다.`);
  if (rep.cmdKilled) tail.push(`장수 ${rep.cmdKilled}${josa(rep.cmdKilled, '이', '가')} 전사했다.`);
  if (tail.length) push('after', tail.join(' '), null);
  return out;
}
const bfPct = x => Math.round((x || 0) * 100) + '%';
// 연대기에 남길 한 줄: 이야기의 절정
const BTZ = k => (typeof TZN !== 'undefined' && TZN[k]) || '들';
function battleTale(rep) {
  if (rep.withdrew) return '한쪽이 싸움을 접고 물러났다.';
  const L = rep.attWin ? rep.def : rep.att;
  const bits = [];
  if (rep.seasons > 1) bits.push(`${rep.seasons}계절을 끈 싸움이었다`);
  if (rep.surprise) bits.push(`${rep.surprise === 'att' ? '공격군' : '방어군'}의 기습으로 시작되었다`);
  if (rep.routed && rep.pursuit > 200) bits.push(`무너진 ${L.name.endsWith('주민') ? L.name : L.name + ' 군'}을 뒤쫓아 ${fmt(rep.pursuit)}명을 더 베었다`);
  else if (rep.routed) bits.push(`${L.name.endsWith('주민') ? L.name : L.name + ' 군'}이 무너져 달아났다`);
  if (rep.siegeStart) bits.push('남은 수비군은 성에 들어가 버텼다');
  return bits.length ? bits.join(', ') + '.' : '';
}

// ---------- 지도 위 전투 흔적 ----------
// ---------- 전쟁의 흔적·큰 싸움 (지도 그림은 ui_warmap.js) ----------
// 흔적은 화면 전용 기록이다: 규칙·난수에 쓰지 않는다. 몇 해 동안 지도에 남았다가 옅어진다
const WARMAP = { big: 2500, scarYears: 8, scarMax: 300 };
function warScar(e) {
  if (!BFX_ON() || !G) return;
  G.scars = G.scars || []; e.yr = G.year; G.scars.push(e);
  if (G.scars.length > WARMAP.scarMax) G.scars.splice(0, G.scars.length - WARMAP.scarMax);
}
// 전투 장면 창은 큰 싸움에만 뜬다: 양군 합계가 WARMAP.big 이상이거나, 성벽을 넘었거나, 여러 계절을 끈 싸움. 나머지는 기록·지도에서 눌러 본다
function bigBattle(rep) {
  if (!BFX_ON()) return true;
  const n = uTot(rep.att.start) + uTot(rep.def.start) + (rep.def.garrison ? rep.def.garrison[0] : 0);
  return n >= WARMAP.big || !!rep.stormed || (rep.seasons || 0) >= 2;
}

const BattleFX = {
  list: [],
  reset() { this.list = []; },
  note(e) { if (!BFX_ON()) return; e.s = G.season || 0; e.t = G.turn; this.list.push(e); if (this.list.length > 400) this.list.splice(0, 100); },
  // war.js에서 부른다: 이어지는 싸움(cont)·끝난 싸움(end)
  fight(fgt, rep, end) {
    this.note({ kind: end ? 'end' : 'cont', rid: fgt.rid, from: fgt.edge || fgt.hostileSettle || fgt.from ? fgt.from : null, aFid: fgt.aFid, dFid: fgt.dFid, win: end ? (rep.attWin ? 'a' : 'd') : null, routTo: rep.routTo || [], burned: !!rep.burned, routed: !!rep.routed, chase: rep.pursuit || 0, n: (rep.lossA || 0) + (rep.lossD || 0), id: rep.id, assault: !!fgt.assault });
  },
  // 그 계절에 볼거리가 얼마나 있나: 우리 싸움이면 2, 남의 싸움만 있으면 1, 없으면 0 (계절 넘김 속도에 쓴다)
  count(s) { const xs = this.list.filter(e => e.s === s && e.t === this.list[this.list.length - 1].t); return xs.some(e => e.aFid === G.player || e.dFid === G.player) ? 2 : xs.length ? 1 : 0; },
  layer() {
    if (!MapView.svg) return null;
    if (!this.g || !this.g.isConnected) {
      this.g = svgEl('g', { class: 'bfx' }, MapView.svg); MapView.svg.insertBefore(this.g, MapView.armyLayer);
    }
    return this.g;
  },
  col(fid) { const f = fid && G.factions[fid]; return f ? f.color : '#9a8c70'; },
  // 맞붙는 자리: 공격해 온 쪽에서 들어오는 경계 가까이
  spot(e) {
    const [x, y] = GEO.center[e.rid];
    if (!e.from || !GEO.center[e.from]) return { x, y, ang: 0, len: 9 };
    const [fx_, fy] = GEO.center[e.from], dx = x - fx_, dy = y - fy, d = Math.hypot(dx, dy) || 1, t = 0.62;
    return { x: fx_ + dx * t, y: fy + dy * t, ang: Math.atan2(dy, dx), len: Math.min(16, d * 0.45) };
  },
  drawSeason(s, marches) {
    const g = this.layer(); if (!g) return; g.innerHTML = '';
    const last = this.list.length ? this.list[this.list.length - 1].t : -1, anim = UI.motion();
    if (typeof WarMap !== 'undefined') WarMap.season(g, marches, anim);   // 진군로 (ui_warmap.js)
    const seen = {};
    for (const e of this.list) if (e.t === last && e.s === s) { const k = e.kind + e.rid; if (seen[k]) continue; seen[k] = 1; this.draw(g, e, anim, true); }
  },
  drawStatic() {
    const g = this.layer(); if (!g || !G) return; g.innerHTML = '';
    if (!BFX_ON()) return;
    const anim = UI.motion();
    // 올해·지난해 싸움터: 작은 ⚔ (누르면 전투 보고)
    const sites = {};
    for (const b of G.battles || []) if (b.year >= G.year - 1 && !sites[b.rid]) sites[b.rid] = b;
    for (const rid in sites) {
      const b = sites[rid], [x, y] = GEO.center[rid], k = clamp(MapView.k, 0.5, 1.3) * 1.7, old = b.year < G.year - 1 + (G.year === 1 ? 1 : 0);
      const mine = b.att.fid === G.player || b.def.fid === G.player;
      const m = svgEl('g', { class: 'bfx-site' + (mine ? ' mine' : '') + (old ? ' old' : ''), transform: `translate(${(x - 6 * k).toFixed(1)},${(y + 6 * k).toFixed(1)}) scale(${k.toFixed(2)})` }, g);
      svgEl('circle', { r: 3.2, class: 'bfx-sitebg', stroke: this.col(b.attWin ? b.att.fid : b.def.fid) }, m);
      const t = svgEl('text', { y: 1.5, class: 'bfx-siteic' }, m); t.textContent = b.burned ? '🔥' : '⚔';
      const tt = svgEl('title', {}, m); tt.textContent = `${yearStr(b.year)} ${b.region} 전투: ${b.att.name} vs ${b.def.name} → ${b.attWin ? b.att.name : b.def.name} 승리 (누르면 전투 보고)`;
      m.addEventListener('click', ev => { ev.stopPropagation(); UI.showBattle(b.id); });
    }
    for (const f of Object.values(G.fights || {})) this.draw(g, { kind: 'cont', rid: f.rid, from: f.from, aFid: f.aFid, dFid: f.dFid }, anim, false);
    for (const sg of Object.values(G.sieges || {})) this.draw(g, { kind: 'siege', rid: sg.rid, aFid: sg.aFid, dFid: sg.dFid, s: sg.s, food: sg.food, food0: sg.food0 }, anim, false);
    if (typeof WarMap !== 'undefined') WarMap.draw(anim);   // 전선·보급선·포위망·전쟁의 흔적 (ui_warmap.js)
  },
  draw(g, e, anim, live) {
    if (!GEO.center[e.rid]) return;
    const k = clamp(MapView.k, 0.5, 1.4) * 2, cA = this.col(e.aFid), cD = this.col(e.dFid), P = this.spot(e);
    const grp = svgEl('g', { class: 'bfx-e ' + e.kind + (anim ? ' anim' : '') }, g);
    const dust = (x, y, n, r) => { for (let i = 0; i < n; i++) { const a = i * 2.4, rr = r * (0.4 + (i % 3) * 0.3); svgEl('circle', { cx: (x + Math.cos(a) * rr).toFixed(1), cy: (y + Math.sin(a) * rr * 0.6).toFixed(1), r: (r * 0.55).toFixed(1), class: 'bfx-dust', style: `animation-delay:${(i * 0.17).toFixed(2)}s` }, grp); } };
    const band = (len, w) => {
      // 전선 띠: 공격군 색(들어오는 쪽)과 방어군 색이 맞닿은 두 줄
      const nx = -Math.sin(P.ang), ny = Math.cos(P.ang), ox = Math.cos(P.ang) * w * 0.55, oy = Math.sin(P.ang) * w * 0.55;
      const seg = (dx, dy, c) => svgEl('line', { x1: (P.x - nx * len / 2 + dx).toFixed(1), y1: (P.y - ny * len / 2 + dy).toFixed(1), x2: (P.x + nx * len / 2 + dx).toFixed(1), y2: (P.y + ny * len / 2 + dy).toFixed(1), stroke: c, 'stroke-width': w, class: 'bfx-band' }, grp);
      if (e.from) { seg(-ox, -oy, cA); seg(ox, oy, cD); } else svgEl('circle', { cx: P.x, cy: P.y, r: len * 0.45, stroke: cA, 'stroke-width': w * 0.8, class: 'bfx-ring' }, grp);
    };
    if (e.kind === 'cont' || e.kind === 'end' || e.kind === 'assault') {
      band(P.len * 1.2 * Math.max(1, k) * (e.kind === 'end' ? 0.85 : 1), 2.6 * k);
      dust(P.x, P.y, live ? 9 : 5, 6 * k);
      if (live || e.kind === 'cont') { const t = svgEl('text', { x: P.x, y: P.y + 1.6 * k, class: 'bfx-clash', 'font-size': 7 * k }, grp); t.textContent = e.kind === 'assault' ? '🪜' : '⚔'; }
    }
    if (e.kind === 'end' && live) {
      // 패주 화살표(진 쪽 색) + 추격 화살표(이긴 쪽 색)
      const lc = e.win === 'a' ? cD : cA, wc = e.win === 'a' ? cA : cD;
      const tos = (e.routTo || []).filter(r => r !== e.rid && GEO.center[r]);
      if (!tos.length && e.win === 'd' && e.from && GEO.center[e.from]) tos.push(e.from);
      for (const to of tos.slice(0, 2)) {
        const [tx, ty] = GEO.center[to], mx = (P.x + tx) / 2 + (ty - P.y) * 0.15, my = (P.y + ty) / 2 - (tx - P.x) * 0.15;
        svgEl('path', { d: `M${P.x.toFixed(1)},${P.y.toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}`, stroke: lc, 'stroke-width': 1.8 * k, class: 'bfx-rout' }, grp);
        this.head(grp, tx, ty, Math.atan2(ty - my, tx - mx), lc, 4 * k);
        if (e.chase > 0) { const cx = P.x + (tx - P.x) * 0.45, cy = P.y + (ty - P.y) * 0.45; svgEl('path', { d: `M${P.x.toFixed(1)},${P.y.toFixed(1)}L${cx.toFixed(1)},${cy.toFixed(1)}`, stroke: wc, 'stroke-width': 1.6 * k, class: 'bfx-chase' }, grp); this.head(grp, cx, cy, Math.atan2(cy - P.y, cx - P.x), wc, 3.4 * k); }
      }
      if (e.burned) this.fire(grp, e.rid, k);
    }
    if (e.kind === 'fall' && live) {
      const [x, y] = GEO.center[e.rid];
      svgEl('circle', { cx: x, cy: y, r: 6 * k, stroke: cA, class: 'bfx-fall' }, grp);
      this.fire(grp, e.rid, k);
    }
    if (e.kind === 'sally' && live) { const [x, y] = GEO.center[e.rid]; dust(x + 5 * k, y + 3 * k, 4, 3 * k); const t = svgEl('text', { x: x + 5 * k, y: y + 4 * k, class: 'bfx-clash', 'font-size': 4 * k }, grp); t.textContent = '🌙'; }
    if (e.kind === 'siege' || e.kind === 'assault') {
      // 포위: 공격군 색의 끊긴 고리(천천히 돈다) + 연기 + 계절·식량 표시
      const [x, y] = GEO.center[e.rid], R = 6.5 * k;
      const ring = svgEl('circle', { cx: x, cy: y, r: R, stroke: cA, 'stroke-width': 1.5 * k, class: 'bfx-siege', 'stroke-dasharray': `${(2.2 * k).toFixed(1)} ${(1.4 * k).toFixed(1)}` }, grp);
      ring.style.transformOrigin = `${x}px ${y}px`;
      for (let i = 0; i < 3; i++) svgEl('circle', { cx: (x - 2 * k + i * 2 * k).toFixed(1), cy: (y - 4 * k).toFixed(1), r: 1.6 * k, class: 'bfx-smoke', style: `animation-delay:${(i * 0.6).toFixed(1)}s` }, grp);
      if (e.s !== undefined) {
        const food = Math.max(0, e.food || 0), f0 = Math.max(1, e.food0 || food);
        const t = svgEl('text', { x, y: y + R + 4.5 * k, class: 'bfx-slabel', 'font-size': 2.6 * k }, grp);
        t.textContent = `🏯 포위 ${e.s}계절 · 식량 ${'▮'.repeat(Math.min(food, 8))}${'▯'.repeat(Math.max(0, Math.min(f0, 8) - Math.min(food, 8)))}${(e.food || 0) < 0 ? ' 굶주림' : ''}`;
      }
      const tt = svgEl('title', {}, grp); tt.textContent = `${G.regions[e.rid].name} 포위 중`;
    }
  },
  head(grp, x, y, ang, col, sz) {
    const p = (a, r) => `${(x + Math.cos(ang + a) * r).toFixed(1)},${(y + Math.sin(ang + a) * r).toFixed(1)}`;
    svgEl('path', { d: `M${p(0, sz * 0.4)}L${p(2.5, sz)}L${p(Math.PI, sz * 0.2)}L${p(-2.5, sz)}Z`, fill: col, stroke: 'rgba(0,0,0,.5)', 'stroke-width': 0.3, class: 'bfx-head' }, grp);
  },
  // 첩보: 적 군대의 크기는 가까이 있는 우리 군대·장수의 눈으로만 어림한다 (보기 전용, 규칙은 그대로)
  intel(a) {
    if (!BFX_ON() || !G.player || a.fid === G.player || !atWar(G.player, a.fid)) return null;
    let err = ctlOf(G.regions[a.loc]) === G.player ? 0.08 : 0.4;
    for (const m of armiesOf(G.player)) err = Math.min(err, scoutErr(m, a.loc));
    if (err < 0.12) return null;
    const n = armySize(a), mid = n * (1 + err * 0.6 * (hash01(a.id + '|' + G.turn) * 2 - 1)), r10 = v => Math.max(10, Math.round(v / 50) * 50);
    return [r10(mid * (1 - err)), r10(mid * (1 + err))];
  },
  fire(grp, rid, k) {
    const [x, y] = GEO.center[rid];
    for (let i = 0; i < 3; i++) svgEl('circle', { cx: (x + (i - 1) * 2.2 * k).toFixed(1), cy: (y - 3 * k).toFixed(1), r: 1.8 * k, class: 'bfx-smoke dark', style: `animation-delay:${(i * 0.4).toFixed(1)}s` }, grp);
    const t = svgEl('text', { x, y: y + 1.5 * k, class: 'bfx-fire', 'font-size': 5.5 * k }, grp); t.textContent = '🔥';
  },
  banner(s) {
    const last = this.list.length ? this.list[this.list.length - 1].t : -1, xs = this.list.filter(e => e.t === last && e.s === s);
    const nb = new Set(xs.filter(e => e.kind === 'end' || e.kind === 'cont' || e.kind === 'assault').map(e => e.rid)).size, ns = new Set(xs.filter(e => e.kind === 'siege').map(e => e.rid)).size, nf = xs.filter(e => e.kind === 'fall').length;
    return (nb ? ` <span class="bfx-b">⚔ 싸움 ${nb}</span>` : '') + (ns ? ` <span class="bfx-b">🏯 포위 ${ns}</span>` : '') + (nf ? ` <span class="bfx-b">🏴 함락 ${nf}</span>` : '');
  },

  // ---------- 결단 카드 (해를 넘겨 이어지는 우리 싸움·포위에서만, 한 해 한 장) ----------
  card(ui) {
    if (!BFX_ON() || !G) return false;
    for (const f of Object.values(G.fights || {})) {
      const side = f.aFid === G.player ? 'a' : f.dFid === G.player ? 'd' : null;
      if (!side || f.askT === G.turn) continue;
      f.askT = G.turn;
      const [at, df] = fightSides(f), me = side === 'a' ? at : df, foe = side === 'a' ? df : at;
      if (!me.length) continue;
      const c = sideCmd(me), r = G.regions[f.rid], auto = persStance(me);
      const last = f.log[f.log.length - 1];
      this.ask(ui, `${r.name} 싸움이 해를 넘긴다`, `우리 ${fmt(me.reduce((s, a) => s + armySize(a), 0))}명과 적 ${this.guess(foe)}이 ${f.seasons}계절째 맞서 있다. 사기 ${Math.round(wAvg(me, 'morale', 50))}${last ? ` · 지금까지 손실 ${fmt(side === 'a' ? last.lossA : last.lossD)}명` : ''}. 장수 ${c ? c.name : '없음'}의 뜻은 "${auto ? STANCE[auto].name : '하던 대로'}".`, [
        { l: '예비대를 모두 넣는다', d: '다음 교전 전투력 ×1.15, 손실 ×1.2', fn: () => { f.order = Object.assign(f.order || {}, { [side]: 'commit' }); } },
        { l: '진지를 지킨다', d: '전투력 ×0.9, 손실 ×0.75 — 버티며 상대가 지치기를 기다린다', fn: () => { f.order = Object.assign(f.order || {}, { [side]: 'hold' }); } },
        { l: '물러난다', d: '싸움을 접는다. 뒤를 물려 4%를 잃는다', fn: () => { f.order = Object.assign(f.order || {}, { [side]: 'withdraw' }); } },
        { l: '장수에게 맡긴다', d: c ? `${CPERS[c.pers].name} 장수가 성격대로 정한다` : '하던 대로 싸운다', fn: () => {} },
      ]);
      return true;
    }
    for (const sg of Object.values(G.sieges || {})) {
      if (sg.askT === G.turn) continue;
      const r = G.regions[sg.rid];
      if (sg.aFid === G.player) {
        sg.askT = G.turn;
        const camp = armiesAt(sg.rid, sg.aFid), n = camp.reduce((s, a) => s + armySize(a), 0);
        this.ask(ui, `${r.name} 포위 ${sg.s}계절째`, `우리 ${fmt(n)}명이 성을 에워싸고 있다. 성 안 수비군 약 ${fmt(Math.round(r.garrison / 50) * 50)}명, 성 안 식량은 ${sg.food > 1 ? '아직 남은 듯하다' : sg.food >= 0 ? '바닥이 보인다는 소문이다' : '떨어져 굶주린다'}. 진영에서 병으로 ${fmt(sg.sick)}명을 잃었다. 성벽은 공성 작업으로 ${Math.round(sg.breach * 100)}% 약해졌다.`, [
          { l: '굶긴다', d: '올해는 총공격 없이 포위만 한다. 진영에 병이 돈다', fn: () => { sg.plan = 'wait'; sg.planT = G.turn; } },
          { l: '성벽에 오른다 (총공격)', d: '다음 계절 성을 친다. 성벽 보정이 있어 피가 많이 흐른다', fn: () => { sg.plan = 'storm'; sg.planT = G.turn; } },
          { l: '포위를 푼다', d: '군대를 가까운 우리 땅으로 물린다', fn: () => { sg.plan = 'lift'; sg.planT = G.turn; } },
          { l: '장수에게 맡긴다', d: '장수가 형세를 보고 굶기거나 친다', fn: () => { sg.plan = null; } },
        ]);
        return true;
      }
      if (sg.dFid === G.player) {
        sg.askT = G.turn;
        const camp = armiesAt(sg.rid, sg.aFid), est = this.guess(camp), q = sallyOdds(r, camp), hungry = sg.food <= 1;
        const opts = [
          { l: '끝까지 버틴다', d: hungry ? '구원군을 기다린다. 굶주림으로 항복할 수 있다' : '성벽 뒤에서 구원군을 기다린다', fn: () => { sg.dplan = null; } },
          { l: '성문을 열고 출격한다', d: `다음 계절 성 안 군사가 나가 진영을 친다. 형세 ${q >= 1 ? '좋음 — 포위를 깰 수도 있다' : q >= 0.6 ? '비슷함' : '나쁨 — 성문 앞에서 많이 잃는다'}`, fn: () => { sg.dplan = 'sally'; sg.dplanT = G.turn; } },
        ];
        if (hungry) opts.push({ l: '성문을 연다', d: '곧바로 항복한다. 남은 사람은 살린다', fn: () => { sg.dplan = 'yield'; sg.dplanT = G.turn; } });
        this.ask(ui, hungry ? `${r.name}이(가) 포위되어 굶주린다` : `${r.name}이(가) 포위되었다`, `${G.factions[sg.aFid].name} 군 ${est}이 ${sg.s}계절째 성을 에워싸고 있다. 성 안 ${fmt(r.garrison)}명, 식량이 ${sg.food > 1 ? `약 ${sg.food}계절치 남았다` : sg.food >= 1 ? '한 계절치 남았다' : '떨어졌다'}. 적 진영에서 병으로 약 ${fmt(Math.round(sg.sick / 50) * 50)}명이 쓰러졌다. 구원군을 보내 포위를 풀 수도 있다.`, opts);
        return true;
      }
    }
    return this.meet(ui);
  },
  // 적 병력 어림: 정찰이 닿으면 정확히, 아니면 범위로 (intel과 같은 기준)
  guess(arr) {
    let lo = 0, hi = 0, fog = false;
    for (const a of arr) { const iv = this.intel(a), n = armySize(a); if (iv) { fog = true; lo += iv[0]; hi += iv[1]; } else { lo += n; hi += n; } }
    return fog ? `약 ${fmt(lo)}~${fmt(hi)}명` : `${fmt(lo)}명`;
  },
  // 맞닥뜨림 카드: 우리 군대 옆 칸에 맞먹는 적 군대가 있으면, 첫 교전의 태도를 고른다 (한 해 두 장까지)
  meet(ui) {
    if ((this.meetT === G.turn ? this.meetN : 0) >= 2) return false;
    for (const a of armiesOf(G.player)) {
      if (a.fight || (a.stance && a.stance.t === G.turn) || a.meetT === G.turn || armySize(a) < 300) continue;
      const foes = enemiesNear(a, a.loc, 1); if (!foes.length) continue;
      const fN = foes.reduce((t, b) => t + armySize(b), 0), rr = armySize(a) / Math.max(1, fN);
      if (fN < 300 || rr < 0.4 || rr > 2.5) continue;
      a.meetT = G.turn; if (this.meetT !== G.turn) { this.meetT = G.turn; this.meetN = 0; } this.meetN++;
      const c = cmdOf(a), auto = persStance([a]), f0 = foes[0], where = G.regions[f0.loc].name;
      this.ask(ui, `${G.regions[a.loc].name}: 적이 코앞에 있다`, `${a.name} ${fmt(armySize(a))}명 앞, ${where}에 ${G.factions[f0.fid].name} 군 ${this.guess(foes)}이 진을 쳤다. 올해 맞붙을 공산이 크다. 사기 ${Math.round(a.morale)} · 보급 ${Math.round(a.supply)}. 장수 ${c ? c.name : '없음'}의 뜻은 "${auto ? STANCE[auto].name : '하던 대로'}".`, [
        { l: '예비대까지 모두 넣는다', d: '올해 첫 교전 전투력 ×1.15, 손실 ×1.2', fn: () => { a.stance = { k: 'commit', t: G.turn }; } },
        { l: '진지를 굳힌다', d: '올해 첫 교전 전투력 ×0.9, 손실 ×0.75', fn: () => { a.stance = { k: 'hold', t: G.turn }; } },
        { l: '물러난다', d: '가까운 우리 땅으로 후퇴 명령을 내린다', fn: () => { issueOrder(a.id, 'retreat', null, true); } },
        { l: '장수에게 맡긴다', d: '하던 대로 싸운다', fn: () => {} },
      ]);
      return true;
    }
    return false;
  },
  ask(ui, title, text, opts) {
    ui.modal(`<div class="ev bfx-card"><div class="ev-tag">${yearStr(G.year)} · 결단</div><h2>${esc(title)}</h2><p>${esc(text)}</p>
      ${opts.map((o, i) => `<button class="opt" data-i="${i}"><b>${esc(o.l)}</b><small>${esc(o.d)}</small></button>`).join('')}</div>`);
    document.querySelectorAll('#modal .opt').forEach(b => b.onclick = () => { opts[+b.dataset.i].fn(); ui.close(); ui.render(); ui.queue(); });
  },
};

// ---------- 전투 장면 (전투 보고 맨 위) ----------
// 보고서 숫자를 그대로 따라 움직이는 작은 싸움터. '움직임'을 끄면 마지막 모습만 보여 준다
const BattleScene = {
  html(rep) {
    const story = battleStory(rep);
    this.story = story;
    return `<div class="bscene"><svg viewBox="0 0 400 128" class="bsvg" id="bsvg"></svg>
      <div class="bcap" id="bcap"></div>
      <div class="bctl"><button class="btn ghost small" id="bReplay">▶ 다시 보기</button><button class="btn ghost small" id="bSkip">⏭ 끝으로</button></div></div>
      <ol class="bstory" id="bstory">${story.map((x, i) => `<li data-i="${i}" class="k-${x.k}">${esc(x.text)}</li>`).join('')}</ol>`;
  },
  mount(rep) {
    const svg = document.getElementById('bsvg'); if (!svg) return;
    clearTimeout(this.timer);
    const story = this.story || battleStory(rep);
    this.build(svg, rep);
    const lis = [...document.querySelectorAll('#bstory li')], cap = document.getElementById('bcap');
    let i = 0;
    const show = j => { lis.forEach((li, n) => li.classList.toggle('on', n <= j)); lis.forEach((li, n) => li.classList.toggle('cur', n === j)); if (cap) cap.textContent = story[j] ? story[j].text : ''; };
    const step = () => {
      if (!document.getElementById('bsvg')) return;
      if (i >= story.length) return;
      this.apply(story[i], rep); show(i); i++;
      this.timer = setTimeout(step, story[i - 1].k === 'chase' || story[i - 1].k === 'rout' ? 1500 : 1250);
    };
    const toEnd = () => { clearTimeout(this.timer); svg.classList.add('instant'); for (; i < story.length; i++) this.apply(story[i], rep); show(story.length - 1); setTimeout(() => svg.classList.remove('instant'), 50); };
    document.getElementById('bSkip').onclick = toEnd;
    document.getElementById('bReplay').onclick = () => { clearTimeout(this.timer); this.build(svg, rep); i = 0; step(); };
    if (UI.motion()) step(); else toEnd();
  },
  build(svg, rep) {
    svg.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg', el = (t, a, p) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); (p || svg).appendChild(e); return e; };
    const T = TERRAIN[rep.terrain] || TERRAIN.plain;
    el('rect', { x: 0, y: 0, width: 400, height: 128, fill: T.color, class: 'bs-ground' });
    this.ground(el, rep);   // 그 칸의 소지형 구역을 싸움터 바탕으로
    el('rect', { x: 0, y: 0, width: 400, height: 128, fill: 'url(#bsShade)' });
    const defs = el('defs', {}); const lg = el('linearGradient', { id: 'bsShade', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.18 }, lg); el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0.28 }, lg);
    // 지형 무늬
    const rs = typeof seededRng === 'function' ? seededRng('bs' + rep.id) : Math.random;
    if (rep.terrain === 'forest') for (let i = 0; i < 26; i++) { const x = rs() * 400, y = rs() < 0.5 ? rs() * 18 : 110 + rs() * 18; el('path', { d: `M${x},${y - 7}L${x - 4},${y + 2}L${x + 4},${y + 2}Z`, fill: '#2f4a2c', opacity: 0.8 }); }
    if (rep.terrain === 'hill' || rep.terrain === 'mountain') for (let i = 0; i < 5; i++) { const x = rs() * 400, w = 60 + rs() * 80; el('path', { d: `M${x - w / 2},128Q${x},${rep.terrain === 'mountain' ? 40 : 80} ${x + w / 2},128Z`, fill: '#000', opacity: 0.1 }); }
    if (rep.terrain === 'marsh') for (let i = 0; i < 18; i++) el('ellipse', { cx: rs() * 400, cy: rs() * 128, rx: 8 + rs() * 10, ry: 2, fill: '#5a7a80', opacity: 0.35 });
    if (rep.crossing || rep.terrain === 'river') el('path', { d: 'M215,0C200,40 225,85 208,128', stroke: '#5a8ab0', 'stroke-width': rep.crossing ? 12 : 6, fill: 'none', opacity: 0.75 });
    const walls = rep.def.mods && rep.def.mods.some(m => m.l.startsWith('방어 시설'));
    if (walls) for (let y = 14; y < 118; y += 6) el('rect', { x: 352, y, width: 4, height: 5, fill: '#5a4020', class: 'bs-wall' });
    // 병력 덩이: 보병(네모)은 앞, 궁병(작은 네모)은 뒤, 기병(세모)은 양 날개
    this.units = { a: [], d: [] };
    const make = (side, U, extra, col) => {
      const tot = uTot(U) + extra; if (!tot) return;
      const N = clamp(Math.round(Math.sqrt(tot) / 2.6), 4, 26), sgn = side === 'a' ? 1 : -1, base = side === 'a' ? 70 : 330;
      const kinds = [];
      const share = u => Math.round(N * U[u] / tot);
      for (let i = 0; i < share('inf') + Math.round(N * extra / tot); i++) kinds.push('inf');
      for (let i = 0; i < share('arc'); i++) kinds.push('arc');
      for (let i = 0; i < share('cav'); i++) kinds.push('cav');
      if (!kinds.length) kinds.push('inf');
      let fi = 0, ai = 0, ci = 0;
      for (const k of kinds) {
        let x, y;
        if (k === 'inf') { const col_ = Math.floor(fi / 7), row = fi % 7; x = base + sgn * (18 - col_ * 11); y = 28 + row * 12; fi++; }
        else if (k === 'arc') { const col_ = Math.floor(ai / 7), row = ai % 7; x = base - sgn * (16 + col_ * 9); y = 30 + row * 12; ai++; }
        else { const top = ci % 2 === 0, j = Math.floor(ci / 2); x = base + sgn * (4 - j * 10); y = top ? 12 : 116; ci++; }
        const g = el('g', { class: 'bs-u ' + k });
        const sh = k === 'cav' ? el('path', { d: side === 'a' ? 'M-5,-4L6,0L-5,4Z' : 'M5,-4L-6,0L5,4Z', fill: col, stroke: '#1a140c', 'stroke-width': 0.8 }, g)
          : el('rect', { x: k === 'arc' ? -3 : -4.5, y: k === 'arc' ? -2.5 : -4, width: k === 'arc' ? 6 : 9, height: k === 'arc' ? 5 : 8, fill: col, stroke: '#1a140c', 'stroke-width': 0.8, rx: 0.8 }, g);
        const u = { g, k, x, y, x0: x, y0: y, rot: 0, dead: false, side };
        this.put(u); this.units[side].push(u);
      }
    };
    const aCol = (G.factions[rep.att.fid] || {}).color || '#c44', dCol = rep.def.fid && G.factions[rep.def.fid] ? G.factions[rep.def.fid].color : '#887';
    make('a', rep.att.start, 0, aCol); make('d', rep.def.start, rep.def.garrison ? rep.def.garrison[0] : 0, dCol);
    // 깃발
    const flag = (x, col) => { const g = el('g', { class: 'bs-flag' }); el('line', { x1: x, y1: 4, x2: x, y2: 22, stroke: '#2a1e10', 'stroke-width': 1 }, g); el('rect', { x, y: 4, width: 10, height: 6, fill: col }, g); return g; };
    this.flagA = flag(18, aCol); this.flagD = flag(372, dCol);
    this.fx = el('g', { class: 'bs-fx' });
    this.alive = { a: 1, d: 1 }; this.svg = svg; this.el = el;
  },
  // 소지형 구역(geo.js NATURE.zones)을 왼쪽(공격군이 들어오는 쪽)→오른쪽(방어군 자리)으로 늘어놓는다. 보기 전용
  ground(el, rep) {
    this.zoneAt = null; this.tacDone = false;
    const zs = typeof NATURE !== 'undefined' && NATURE.zones && rep.rid ? (NATURE.zones[rep.rid] || []).slice() : [];
    if (zs.length < 2) return;
    const face = rep.from && NATURE.zoneFacing ? NATURE.zoneFacing(rep.rid, rep.from) : null;
    // 방어군 자리 = 가장 넓은 구역, 맞붙는 곳 = 공격군 쪽을 바라보는 구역, 나머지는 공격군 뒤
    const main = zs[0], fz = zs.find(z => z.kind === face && z !== main) || zs[1], rest = zs.filter(z => z !== main && z !== fz);
    const order = [...rest, fz, main], tot = order.reduce((s, z) => s + Math.max(0.12, z.share), 0);
    const ZC = { valley: '#6f9a58', plain: '#b8ab6a', hill: '#8f8a55', mountain: '#6e675a', wetland: '#5f8478', shore: '#c9b98a' };
    const ZN = { valley: '골짜기', plain: '들', hill: '구릉', mountain: '산자락', wetland: '습지', shore: '물가' };
    const rs = typeof seededRng === 'function' ? seededRng('bz' + rep.id) : Math.random;
    let x = 0; this.zoneAt = [];
    for (const z of order) {
      const w = 400 * Math.max(0.12, z.share) / tot, x2 = x + w, j = () => (rs() - 0.5) * 14;
      const d = `M${x + (x ? j() : 0)},0L${x2 + j()},0L${x2 + j()},64L${x2 + j()},128L${x + (x ? j() : 0)},128L${x + (x ? j() : 0)},64Z`;
      el('path', { d, fill: ZC[z.kind] || '#9a9070', opacity: 0.78, class: 'bs-zone' });
      if (z.kind === 'hill' || z.kind === 'mountain') for (let i = 0; i < 3; i++) { const cx = x + w * (0.2 + rs() * 0.6), cy = 20 + rs() * 90, r = z.kind === 'mountain' ? 26 : 18; el('path', { d: `M${cx - r},${cy + 8}Q${cx},${cy - r * 0.9} ${cx + r},${cy + 8}Z`, fill: '#000', opacity: 0.12 }); }
      if (z.kind === 'wetland') for (let i = 0; i < 7; i++) el('ellipse', { cx: x + rs() * w, cy: rs() * 128, rx: 6 + rs() * 8, ry: 1.8, fill: '#4d7480', opacity: 0.5 });
      if (z.kind === 'valley') el('path', { d: `M${x + w * 0.5},0C${x + w * 0.3},40 ${x + w * 0.7},80 ${x + w * 0.45},128`, stroke: '#6a9ac0', 'stroke-width': 3, fill: 'none', opacity: 0.6 });
      if (z.kind === 'plain') for (let i = 0; i < 4; i++) el('line', { x1: x + 6, y1: 18 + i * 28, x2: x2 - 6, y2: 22 + i * 28, stroke: '#8a7a40', 'stroke-width': 0.6, opacity: 0.4 });
      if (z.kind === 'shore') el('rect', { x, y: 0, width: w, height: 10, fill: '#5a8ab0', opacity: 0.55 });
      const t = el('text', { x: x + w / 2, y: 9, class: 'bs-zlabel' }); t.textContent = ZN[z.kind] || z.kind;
      this.zoneAt.push({ kind: z.kind, x0: x, x1: x2 });
      x = x2;
    }
  },
  // 전술 그림: 양군이 고른 수를 장면 위에 보여 준다 (모루와 망치·방진·매복·화살비·지연 후퇴)
  tactic(side, rep, stage) {
    const S = side === 'a' ? rep.att : rep.def, name = S.tactic || '', sgn = side === 'a' ? 1 : -1, foe = side === 'a' ? 'd' : 'a';
    const us = this.units[side].filter(u => !u.dead && !u.fled), them = this.units[foe].filter(u => !u.dead && !u.fled);
    const label = (x, y, txt) => { const t = this.el('text', { x, y, class: 'bs-tlabel' }, this.fx); t.textContent = txt; };
    if (stage === 'tac') { label(side === 'a' ? 70 : 330, 22, name); return; }
    if (!us.length || !them.length) return;
    const fx = them.reduce((s, u) => s + u.x, 0) / them.length;
    if (name === '기병 측면') {
      // 모루와 망치: 보병이 정면을 붙잡고, 기병이 날개를 돌아 적의 등 뒤를 친다
      const cav = us.filter(u => u.k === 'cav'), inf = us.filter(u => u.k === 'inf');
      if (!cav.length) return;
      if (rep.plan) {   // 규칙이 있으면 여기서는 노림수(점선)만, 결과는 outcome()이 그린다
        const ax = cav[0].x0, tx = fx + sgn * 24;
        for (const top of [true, false]) this.el('path', { d: `M${ax},${top ? 14 : 114}Q${(ax + tx) / 2},${top ? -6 : 134} ${tx},${top ? 30 : 98}`, class: 'bs-hammer intent' }, this.fx);
        const ix = inf.length ? inf.reduce((s, u) => s + u.x, 0) / inf.length : 200;
        label(ix, 62, '모루'); label(tx, 50, '망치?'); return;
      }
      cav.forEach((u, i) => { const top = u.y0 < 64; u.x = fx + sgn * (26 + (i % 3) * 6); u.y = top ? 22 + (i % 2) * 8 : 106 - (i % 2) * 8; u.rot = sgn * (top ? 40 : -40); this.put(u); });
      const ax = cav[0].x0, tx = fx + sgn * 24;
      for (const top of [true, false]) { const y0 = top ? 14 : 114, y1 = top ? 30 : 98; this.el('path', { d: `M${ax},${y0}Q${(ax + tx) / 2},${top ? -6 : 134} ${tx},${y1}`, class: 'bs-hammer' }, this.fx); }
      const ix = inf.length ? inf.reduce((s, u) => s + u.x, 0) / inf.length : 200;
      label(ix, 62, '모루'); label(tx, 50, '망치');
    } else if (name === '방진') {
      const inf = us.filter(u => u.k === 'inf'); if (!inf.length) return;
      const xs = inf.map(u => u.x), ys = inf.map(u => u.y), x0 = Math.min(...xs) - 7, x1 = Math.max(...xs) + 7, y0 = Math.min(...ys) - 7, y1 = Math.max(...ys) + 7;
      this.el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 3, class: 'bs-shieldwall' }, this.fx); label((x0 + x1) / 2, y0 - 2, '방진');
    } else if (name === '매복') {
      // 숨어 있던 무리가 구릉·숲에서 튀어나와 옆구리를 친다
      const pick = us.filter((u, i) => i % 3 === 0).slice(0, 5);
      pick.forEach((u, i) => { u.x = fx - sgn * 4 + (i - 2) * 6; u.y = i % 2 ? 8 + i * 3 : 120 - i * 3; this.put(u); });
      label(fx, 20, '매복!');
    } else if (name === '궁수 사격') { this.arrows(side, 14); label(side === 'a' ? 60 : 340, 20, '화살비'); }
    else if (name === '지연 후퇴') { us.forEach(u => { u.x -= sgn * 18; this.put(u); }); label(side === 'a' ? 80 : 320, 20, '물러나며 싸움'); }
    else if (name === '정면 돌격') { us.filter(u => u.k !== 'arc').forEach(u => { u.x += sgn * 8; this.put(u); }); label(side === 'a' ? 150 : 250, 20, '돌격'); }
  },
  // 전술이 먹혔는지(tactics.js 판정)를 장면에 그린다
  outcome(side, rep, res) {
    const sgn = side === 'a' ? 1 : -1, foe = side === 'a' ? 'd' : 'a';
    const us = this.units[side].filter(u => !u.dead && !u.fled), them = this.units[foe].filter(u => !u.dead && !u.fled);
    if (!us.length) return;
    const fx = them.length ? them.reduce((s, u) => s + u.x, 0) / them.length : 200;
    const good = typeof TAC_GOOD !== 'undefined' && TAC_GOOD[res];
    const label = (x, y, txt) => { const t = this.el('text', { x, y, class: 'bs-tlabel ' + (good ? 'good' : 'bad') }, this.fx); t.textContent = txt; };
    const cav = us.filter(u => u.k === 'cav'), inf = us.filter(u => u.k === 'inf'), arc = us.filter(u => u.k === 'arc');
    const shake = arr => arr.forEach(u => { u.rot = (Math.random() - 0.5) * 50; u.x -= sgn * (4 + Math.random() * 6); this.put(u); });
    if (res === 'hit' && cav.length && rep.plan[side].k === 'flank') {
      cav.forEach((u, i) => { const top = u.y0 < 64; u.x = fx + sgn * (26 + (i % 3) * 6); u.y = top ? 22 + (i % 2) * 8 : 106 - (i % 2) * 8; u.rot = sgn * (top ? 40 : -40); this.put(u); });
      const ax = cav[0].x0, tx = fx + sgn * 24;
      for (const top of [true, false]) this.el('path', { d: `M${ax},${top ? 14 : 114}Q${(ax + tx) / 2},${top ? -6 : 134} ${tx},${top ? 30 : 98}`, class: 'bs-hammer' }, this.fx);
      shake(them); label(fx, 50, '망치가 등을 쳤다'); this.dust(fx + sgn * 20, 0, 5);
    } else if (res === 'screen') {
      const fc = them.filter(u => u.k === 'cav');
      cav.forEach((u, i) => { const top = u.y0 < 64; u.x = 200 - sgn * 10 + (i % 3) * 4; u.y = top ? 14 + (i % 2) * 6 : 114 - (i % 2) * 6; this.put(u); });
      fc.forEach((u, i) => { const top = u.y0 < 64; u.x = 200 + sgn * 6 - (i % 3) * 4; u.y = top ? 16 : 112; this.put(u); });
      label(200, 34, '기병끼리 엉킴'); this.dust(200, 0, 3);
    } else if (res === 'closed') { label(cav.length ? cav[0].x : 200, 30, '날개가 막힘'); }
    else if (res === 'anvil') { shake(inf); label(inf.length ? inf[0].x : 200, 62, '모루가 밀림'); }
    else if (res === 'hit') { label(fx, 20, '옆구리를 쳤다'); shake(them); }
    else if (res === 'found') { shake(us.filter((u, i) => i % 3 === 0)); label(fx, 20, '매복이 들킴'); }
    else if (res === 'hold') { label(inf.length ? inf[0].x : 200, 18, '방패벽이 버팀'); }
    else if (res === 'wrapped') { them.filter(u => u.k === 'cav').forEach((u, i) => { u.x = (inf[0] ? inf[0].x : 200) - sgn * 20; u.y = i % 2 ? 10 : 118; this.put(u); }); label(200, 18, '둘러싸임'); }
    else if (res === 'rain') { this.arrows(side, 18); label(side === 'a' ? 70 : 330, 20, '쏟아지는 화살'); }
    else if (res === 'cut') { shake(arc); label(arc.length ? arc[0].x : 200, 20, '궁수 줄이 뚫림'); }
    else if (res === 'shock') { shake(them); label(fx, 20, '대열이 찢김'); this.dust(fx, 0, 4); }
    else if (res === 'stuck') { us.forEach(u => { u.x -= sgn * 6; this.put(u); }); label(side === 'a' ? 150 : 250, 20, '돌격이 꺾임'); }
    else if (res === 'deep') { label(side === 'a' ? 80 : 320, 20, '끌려다니는 적'); shake(them); }
    else if (res === 'pinned') { label(side === 'a' ? 80 : 320, 20, '등을 진 싸움'); }
  },
  put(u) { u.g.style.transform = `translate(${u.x.toFixed(1)}px,${u.y.toFixed(1)}px) rotate(${u.rot.toFixed(0)}deg)`; },
  // 살아남은 몫에 맞춰 덩이를 쓰러뜨린다
  kill(side, frac) {
    const xs = this.units[side].filter(u => !u.dead), n = Math.round(xs.length * clamp(frac, 0, 1));
    const pick = xs.filter(u => u.k !== 'arc').concat(xs.filter(u => u.k === 'arc'));
    for (let i = 0; i < n && i < pick.length; i++) { const u = pick[(i * 7) % pick.length]; if (u.dead) { continue; } u.dead = true; u.g.classList.add('dead'); }
  },
  dust(x, y, n) { for (let i = 0; i < n; i++) { const c = this.el('circle', { cx: x + (Math.random() - 0.5) * 30, cy: 14 + Math.random() * 100, r: 6 + Math.random() * 6, class: 'bs-dust' }, this.fx); c.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's'; } },
  arrows(from, n) {
    for (let i = 0; i < n; i++) {
      const y = 25 + Math.random() * 80, x1 = from === 'a' ? 55 : 345, x2 = from === 'a' ? 290 + Math.random() * 40 : 75 + Math.random() * 40;
      const p = this.el('path', { d: `M${x1},${y}Q${(x1 + x2) / 2},${y - 40} ${x2},${y + (Math.random() - 0.5) * 20}`, class: 'bs-arrow' }, this.fx);
      p.style.animationDelay = (Math.random() * 0.4).toFixed(2) + 's';
    }
  },
  front(shift, gap) {
    // 앞줄을 가운데로 모은다. shift>0이면 공격군이 밀고 나간 것
    const mid = 200 + shift;
    for (const side of ['a', 'd']) for (const u of this.units[side]) {
      if (u.dead || u.fled) continue;
      const sgn = side === 'a' ? 1 : -1, off = u.k === 'inf' ? 0 : u.k === 'arc' ? 30 : 14;
      const depth = Math.abs(u.x0 - (side === 'a' ? 88 : 312));
      u.x = mid - sgn * (gap + depth * 0.6 + off * 0.5) + (Math.random() - 0.5) * 3;
      u.y = u.k === 'cav' ? (u.y0 < 64 ? 16 : 112) : u.y0 + (Math.random() - 0.5) * 3;
      this.put(u);
    }
  },
  apply(st, rep) {
    const p = st.p || {};
    this.fx.innerHTML = '';
    const tot = s => this.units[s].length;
    if (st.k === 'season') { this.front(0, 40); return; }
    if (st.k === 'meet' && rep.surprise) this.dust(rep.surprise === 'att' ? 150 : 250, 0, 4);
    if (st.k === 'ranged') { this.arrows('a', 10); this.arrows('d', 10); this.kill('a', p.lossA || 0); this.kill('d', p.lossD || 0); }
    if (st.k === 'tac') { this.tactic('a', rep, 'tac'); this.tactic('d', rep, 'tac'); this.tacDone = false; }
    if (st.k === 'tacfx') this.outcome(p.side, rep, p.res);
    if (st.k === 'melee') {
      const r = p.A / Math.max(1, p.D), shift = clamp((r - 1) * 35, -45, 45);
      this.front(shift, 5); this.dust(200 + shift, 0, 8);
      if (!this.tacDone) { this.tacDone = true; this.tactic('a', rep, 'melee'); this.tactic('d', rep, 'melee'); }
      this.kill('a', (p.lossA || 0) * 1.4); this.kill('d', (p.lossD || 0) * 1.4);
    }
    if (st.k === 'coh') { const side = p.note && p.note.startsWith('공격군') ? 'a' : 'd'; for (const u of this.units[side]) if (!u.dead) { u.rot = (Math.random() - 0.5) * 60; u.x += (Math.random() - 0.5) * 10; u.y += (Math.random() - 0.5) * 8; this.put(u); } }
    if (st.k === 'cont') { this.front(0, 38); for (let i = 0; i < 4; i++) { const f = this.el('circle', { cx: 120 + i * 50, cy: 64 + (i % 2 ? 30 : -30), r: 2, class: 'bs-camp' }, this.fx); f.style.animationDelay = i * 0.3 + 's'; } }
    if (st.k === 'rout' || (st.k === 'end' && rep.withdrew)) {
      const lose = rep.withdrew ? rep.withdrew : rep.attWin ? 'd' : 'a', sgn = lose === 'a' ? -1 : 1;
      for (const u of this.units[lose]) if (!u.dead) { u.fled = true; u.x += sgn * (90 + Math.random() * 80); u.y += (Math.random() - 0.5) * 40; u.rot = (Math.random() - 0.5) * 120; this.put(u); u.g.classList.add('fled'); }
      this.dust(lose === 'a' ? 120 : 280, 0, 6);
      (lose === 'a' ? this.flagA : this.flagD).classList.add('down');
    }
    if (st.k === 'chase') {
      const win = rep.attWin ? 'a' : 'd', lose = win === 'a' ? 'd' : 'a', sgn = win === 'a' ? 1 : -1;
      for (const u of this.units[win]) if (!u.dead && (u.k === 'cav' || Math.random() < 0.35)) { u.x += sgn * (u.k === 'cav' ? 120 : 50); this.put(u); }
      const fl = this.units[lose].filter(u => !u.dead), n0 = uTot(rep.attWin ? rep.def.end : rep.att.end) + rep.pursuit, k = n0 ? rep.pursuit / n0 : 0;
      const n = Math.round(fl.length * clamp(k * 3, 0, 0.8));
      for (let i = 0; i < n; i++) { fl[i].dead = true; fl[i].g.classList.add('dead'); }
    }
    if (st.k === 'after') {
      if (rep.occupied) { this.flagD.classList.add('down'); const g = this.el('g', { class: 'bs-flag up' }); this.el('line', { x1: 372, y1: 4, x2: 372, y2: 22, stroke: '#2a1e10', 'stroke-width': 1 }, g); this.el('rect', { x: 372, y: 4, width: 10, height: 6, fill: (G.factions[rep.att.fid] || {}).color || '#c44' }, g); }
      if (rep.burned) for (let i = 0; i < 5; i++) { const f = this.el('circle', { cx: 345 + i * 9, cy: 60 + (i % 2) * 14, r: 5, class: 'bs-fire' }, this.fx); f.style.animationDelay = i * 0.2 + 's'; }
      if (rep.siegeStart) for (const u of this.units.d) if (!u.dead && !u.fled) { u.x = 365; this.put(u); }
    }
  },
};
