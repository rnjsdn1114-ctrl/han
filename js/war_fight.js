// ===== 전쟁 3: 여러 계절 전투 · 후퇴 · 조우와 ZOC (war.js에서 나눔) =====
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

