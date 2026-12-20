// ===== HAN 규칙: 군대 (편성·이동·징병·점령·세력 소멸) =====
// ---------- 군대 ----------
const armySize = a => a.units.inf + a.units.arc + a.units.cav;
const armiesOf = fid => Object.values(G.armies).filter(a => a.fid === fid);
const armiesAt = (rid, fid) => Object.values(G.armies).filter(a => a.loc === rid && (!fid || a.fid === fid));
function armyName(f) { const n = armiesOf(f.id).length + 1; return `${f.name} 제${n}군`; }
function createArmy(fid, loc, units, cmd) {
  const f = G.factions[fid], id = 'a' + (G.nextArmy++);
  G.armies[id] = { id, fid, loc, dest: null, path: [], units: Object.assign({ inf: 0, arc: 0, cav: 0 }, units), morale: 70, supply: 100, cmd: null, exp: 20, fatigue: 0, mpc: 0, fight: null, name: armyName(f) };
  if (cmd) assignCmd(G.armies[id], cmd);
  return G.armies[id];
}
function maxMp(a) { const f = G.factions[a.fid], c = cmdOf(a); return ARMY_MP + fx(f, 'move') + (a.units.cav > 0 && a.units.inf + a.units.arc === 0 ? 1 : 0) + (c ? (c.mob >= 7 ? 0.5 : 0) + (c.mob >= 9 ? 0.5 : 0) : 0); }
function moraleCap(f) { return clamp(40 + f.stab * 0.5 + fx(f, 'morale'), 30, 100); }
function unitPower(units, mode) { let p = 0; for (const u in UNITS) p += (units[u] || 0) * (mode === 'atk' ? UNITS[u].atk : mode === 'def' ? UNITS[u].def : (UNITS[u].atk + UNITS[u].def) / 2); return p; }
function armyStrength(a) { const f = G.factions[a.fid]; return unitPower(a.units, 'avg') * (1 + fx(f, 'atk') / 2 + fx(f, 'def') / 2) * (0.5 + a.morale / 200) * (a.supply < 50 ? 0.6 + 0.4 * a.supply / 50 : 1) * (cmdOf(a) ? 1 + 0.02 * (cmdOf(a).mu + cmdOf(a).tac) : 0.85); }
function armyPower(f) { return armiesOf(f.id).reduce((s, a) => s + armyStrength(a), 0) + owned(f.id).reduce((s, r) => s + r.garrison * 0.5, 0); }
function moveCost(from, to) {
  const r = G.regions[to];
  return Math.max(1, TERRAIN[r.terrain].move - 0.4 * bl(r, 'road')) + (GEO.riverEdge[from + '|' + to] && !riverFrozen(from, to) ? 0.5 : 0) + waterCrossCost(from, to) + (NATURE.passEdge[from + '|' + to] ? 1 : 0) + winterCost(from, to);
}
// 이동 가능한 지역: 미개척지, 자기·동맹·전쟁 상대 지역. 중립 세력의 땅과 독립 취락은 목적지로만.
function passable(fid, rid, dest) {
  const r = G.regions[rid];
  if (rid === dest) return true;
  if (r.wild) return true;
  const c = ctlOf(r);
  if (!c) return false;
  if (c === fid) return true;
  const rr = rel(fid, c);
  return rr.alliance || rr.war || rr.access;
}
// 목적지로 지정할 수 없는 이유 (없으면 null)
function targetBlock(fid, dest) {
  const r = G.regions[dest], c = ctlOf(r);
  if (r.wild || c === fid) return null;
  if (c) {
    if (rel(fid, c).alliance) return null;
    if (!atWar(fid, c)) return `${G.factions[c].name}과(와) 전쟁 중이 아닙니다.`;
    return null;
  }
  const p = protectorOf(r);
  if (p && p !== fid && !atWar(fid, p)) return `${G.factions[p].name}의 보호를 받는 취락입니다. (먼저 ${G.factions[p].name}과 전쟁 필요)`;
  return null;
}
function findPath(fid, from, to) {
  if (from === to) return { path: [], cost: 0 };
  const dist = { [from]: 0 }, prev = {}, done = new Set();
  const q = [from];
  while (q.length) {
    q.sort((a, b) => dist[a] - dist[b]);
    const u = q.shift();
    if (done.has(u)) continue; done.add(u);
    if (u === to) break;
    for (const v of GEO.adj[u]) {
      if (done.has(v) || !passable(fid, v, to)) continue;
      const nd = dist[u] + moveCost(u, v);
      if (dist[v] === undefined || nd < dist[v]) { dist[v] = nd; prev[v] = u; q.push(v); }
    }
  }
  if (dist[to] === undefined) return null;
  const path = []; let c = to;
  while (c !== from) { path.unshift(c); c = prev[c]; }
  return { path, cost: dist[to] };
}
// 도착까지 걸리는 계절 수 (계절마다 이동력의 1/4을 쌓아 다음 칸으로 간다)
function seasonsFor(a, path) {
  const per = maxMp(a) / 4; let n = 0, mp = a.mpc || 0, cur = a.loc;
  for (const nx of path) { const c = moveCost(cur, nx); while (mp + 1e-9 < c) { mp = Math.min(Math.max(maxMp(a), c), mp + per); n++; } mp -= c; cur = nx; }
  return Math.max(1, n);
}
function etaText(a, path) { const n = seasonsFor(a, path); return n < 4 ? `${n}계절` : `약 ${(n / 4).toFixed(n % 4 ? 1 : 0)}년`; }
function setDest(aid, dest, now) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '군대가 없습니다.' };
  if (dest === a.loc) { a.dest = null; a.path = []; return { ok: true, msg: `${a.name}: 이동 명령 취소` }; }
  const block = targetBlock(a.fid, dest); if (block) return { ok: false, msg: block };
  const p = findPath(a.fid, a.loc, dest);
  if (!p) return { ok: false, msg: '갈 수 있는 경로가 없습니다. (중립 세력·독립 취락은 통과할 수 없음)' };
  if (!now) { const d = sendCourier(a, 'move', null, dest); if (d) return { ok: true, msg: `${a.name} → ${G.regions[dest].name}: 수도에서 멀어 전령이 ${d}계절 뒤에 닿는다`, courier: d }; }
  a.courier = null;
  a.dest = dest; a.path = p.path;
  const r = G.regions[dest], hostile = !r.wild && ctlOf(r) !== a.fid && !(ctlOf(r) && rel(a.fid, ctlOf(r)).alliance);
  return { ok: true, msg: `${a.name} → ${r.name} ${hostile ? '공격' : '이동'} (${etaText(a, p.path)})`, hostile };
}
// 동원 기준은 플레이어·AI·위임(auto.js)이 모두 같다: 취락별 연간 한도 + 나라 전체 상한.
function levyRate(f) { return STAGES[f.stage].levy + fx(f, 'levy'); }
function levyCap(f, r) { return Math.floor(r.pop * levyRate(f)); }
function levyLeft(f, r) { return Math.max(0, levyCap(f, r) - (r.levyYear === G.year ? r.levied : 0)); }
// 나라 전체 무리한 동원 제한: 병력이 총인구 × 동원율 × 2를 넘지 않는다 (한 해 한도의 두 해치)
const NATION_LEVY_MUL = 2;
function nationLevyLeft(f) {
  const troops = armiesOf(f.id).reduce((s, a) => s + armySize(a), 0);
  return Math.max(0, Math.floor(totalPop(f) * levyRate(f) * NATION_LEVY_MUL) - troops);
}
// 여러 직할 취락을 돌며 n명까지 모집한다 (손으로 취락마다 누르는 것과 같은 결과).
// 이미 군대가 있는 취락을 먼저, 그다음 남은 한도가 큰 순. 반환: 실제 모집 인원
function recruitAcross(fid, u, n, opt = {}) {
  const f = G.factions[fid], minChunk = opt.minChunk || 50;
  const hasArmy = r => armiesAt(r.id, fid).some(a => !a.dest && !a.levyOf);
  const regs = owned(fid).filter(r => levyLeft(f, r) >= minChunk)
    .sort((a, b) => (hasArmy(b) - hasArmy(a)) || (levyLeft(f, b) - levyLeft(f, a)));
  let got = 0; const msgs = [];
  for (const r of regs) {
    const want = Math.min(n - got, levyLeft(f, r), nationLevyLeft(f));
    if (want < minChunk) break;
    if (opt.afford && !opt.afford(UNITS[u].cost, want / 100)) break;
    const arm = armiesAt(r.id, fid).filter(a => !a.dest && !a.levyOf).sort((x, y) => armySize(y) - armySize(x))[0];
    const res = recruit(fid, r.id, u, want, arm && arm.id);
    if (!res.ok) break;
    got += want; msgs.push(res.msg);
  }
  return { n: got, msgs };
}
function recruit(fid, rid, u, n, aid) {
  const f = G.factions[fid], r = G.regions[rid], U = UNITS[u];
  if (r.owner !== fid) return { ok: false, msg: '직접 지배하는 취락에서만 모집할 수 있습니다.' };
  if (U.tech && !hasTech(f, U.tech)) return { ok: false, msg: `${U.name}: '${TECH_BY[U.tech].name}' 기술이 필요합니다.` };
  n = Math.min(n, levyLeft(f, r));
  if (n < 10) return { ok: false, msg: `올해 이 취락의 동원 한도를 넘었습니다 (인구의 ${Math.round(levyRate(f) * 100)}%).` };
  n = Math.min(n, nationLevyLeft(f));
  if (n < 10) return { ok: false, msg: `나라 전체 동원 한도에 닿았습니다 (병력 ≤ 총인구의 ${Math.round(levyRate(f) * NATION_LEVY_MUL * 100)}%).` };
  if (!canAfford(f, U.cost, n / 100)) return { ok: false, msg: '자원이 부족합니다.' };
  pay(f, U.cost, n / 100);
  if (r.levyYear !== G.year) { r.levyYear = G.year; r.levied = 0; }
  r.levied += n; r.pop -= n;
  let a = aid && G.armies[aid] && G.armies[aid].loc === rid && G.armies[aid].fid === fid ? G.armies[aid] : armiesAt(rid, fid)[0];
  if (!a) a = createArmy(fid, rid, {});
  const old = armySize(a);
  a.units[u] += n;
  a.morale = Math.round((a.morale * old + 60 * n) / Math.max(1, old + n));
  a.bond = Math.round(bondOf(a) * old / Math.max(1, old + n));   // 새로 온 병사는 장수를 아직 모른다
  return { ok: true, msg: `${r.name}: ${U.name} ${fmt(n)}명 → ${a.name}`, army: a.id };
}
function splitArmy(aid) {
  const a = G.armies[aid]; if (!a || armySize(a) < 40) return { ok: false, msg: '병력이 너무 적습니다.' };
  const half = {}; for (const u in UNITS) { half[u] = Math.floor(a.units[u] / 2); a.units[u] -= half[u]; }
  const b = createArmy(a.fid, a.loc, half, null); b.morale = a.morale; b.supply = a.supply; b.bond = 0; b.bondCmd = null;
  return { ok: true, msg: `${a.name}을(를) 나누어 ${b.name}을(를) 편성했다.`, army: b.id };
}
function mergeArmies(aid) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '' };
  const others = armiesAt(a.loc, a.fid).filter(x => x.id !== aid && (x.levyOf || null) === (a.levyOf || null));
  if (!others.length) return { ok: false, msg: '같은 지역에 합칠 군대가 없습니다. (복속 취락의 동원군은 따로 움직인다)' };
  for (const o of others) {
    const s1 = armySize(a), s2 = armySize(o);
    for (const u in UNITS) a.units[u] += o.units[u];
    a.morale = Math.round((a.morale * s1 + o.morale * s2) / Math.max(1, s1 + s2)); a.supply = Math.round((a.supply * s1 + o.supply * s2) / Math.max(1, s1 + s2));
    const ca = cmdOf(a), co = cmdOf(o);
    // 합친 군대의 유대: 남는 장수를 따르던 쪽은 그대로, 다른 쪽 병사는 30%만
    const keepO = co && (!ca || cmdScore(co) > cmdScore(ca)), bA = bondOf(a) * (keepO ? 0.3 : 1), bO = bondOf(o) * (keepO ? 1 : 0.3);
    if (keepO) assignCmd(a, co); else if (co) co.army = null;
    a.bond = Math.round((bA * s1 + bO * s2) / Math.max(1, s1 + s2)); a.bondCmd = a.cmd || null;
    delete G.armies[o.id];
  }
  return { ok: true, msg: `${a.name}: 군대 ${others.length}개를 합쳤다.` };
}
function disband(aid) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '' };
  const r = G.regions[a.loc];
  if (r.owner === a.fid) r.pop += armySize(a);
  delete G.armies[aid];
  return { ok: true, msg: `${a.name} 해산 (병력 ${r.owner === a.fid ? '귀향' : '흩어짐'})` };
}
function recordBattle(rep) {
  G.battles.unshift(rep); if (G.battles.length > 40) G.battles.length = 40;
  techXpBattle(rep);
  civBattle(rep); annalBattle(rep);
  const mine = rep.att.fid === G.player || rep.def.fid === G.player;
  const t = `⚔ ${rep.region} 전투: ${rep.att.name} ${fmt(uTot(rep.att.start))}명 vs ${rep.def.name} ${fmt(uTot(rep.def.start) + rep.def.garrison[0])}명 → ${rep.attWin ? '공격측 승리' : '방어측 승리'}${rep.occupied ? ' · 점령' : ''} (손실 ${fmt(rep.lossA)} / ${fmt(rep.lossD)})`;
  if (mine) { log(t, (rep.attWin === (rep.att.fid === G.player)) ? 'good' : 'bad', null, 'battle', rep.id); if (bigBattle(rep)) G.reportQueue.push(rep.id); }
  else if (rep.occupied) log(t, 'info', null, 'battle', rep.id);
}
function occupy(r, fid, quiet) {
  const prev = ctlOf(r), pf = prev && G.factions[prev];
  const wasCap = pf && pf.capital === r.id;
  const wasIndep = !prev;
  soilHit(r, 8);
  r.owner = fid; r.subOf = null; r.integ = 15; r.occ = 4; r.queue = []; r.pop = Math.round(r.pop * 0.92);
  if (bl(r, 'walls') > 0) r.b.walls--;
  r.garrison = Math.round(r.pop * 0.01); r.ties = {}; r.infl[fid] = Math.max(r.infl[fid] || 0, 50); r.colonize = null;
  const f = G.factions[fid];
  if (pf) { const rw = rel(fid, prev); rw.gain = rw.gain || {}; rw.gain[fid] = (rw.gain[fid] || 0) + 1; }
  if (f) civConquest(r, fid, prev);
  r.ownSince = G.year; annalConquest(r, fid, prev); // 연대기 (annals.js)
  lootOnOccupy(r, fid, prev); // 점령지 몫의 재물 (economy.js)
  if (!quiet) {
    if (fid === G.player) log(`🏴 ${r.name}을(를) 점령했다. (${wasIndep ? '독립 취락' : pf.name + '의 땅'})`, 'good');
    else if (prev === G.player) log(`🔥 ${f.name}이(가) 우리의 ${r.name}을(를) 점령했다!`, 'bad');
  }
  if (wasCap) relocateCapital(pf, r.name);
}
// 중심 취락을 잃었을 때만 새 중심지를 정한다 (군대 이동과 무관)
function relocateCapital(f, lostName) {
  const rs = owned(f.id).sort((a, b) => b.pop - a.pop);
  if (rs.length) { f.capital = rs[0].id; if (f.isPlayer) log(`중심 취락 ${lostName}을(를) 잃었다. ${rs[0].name}을(를) 새 중심지로 삼는다.`, 'bad'); return; }
  const ss = subjects(f.id).sort((a, b) => b.pop - a.pop);
  if (ss.length) { claim(f.id, ss[0].id, 60); f.capital = ss[0].id; if (f.isPlayer) log(`중심 취락을 잃고 복속 취락 ${ss[0].name}으로 근거지를 옮겼다.`, 'bad'); return; }
  f.capital = null;
  if (armiesOf(f.id).length) { f.exile = 5; log(`${f.name}이(가) 모든 취락을 잃고 군대와 함께 유랑한다. (5년 안에 취락을 되찾아야 한다)`, f.isPlayer ? 'bad' : 'info'); }
}
function checkFactions() {
  for (const f of Object.values(G.factions)) {
    if (!f.alive) continue;
    if (f.capital && G.regions[f.capital].owner !== f.id) relocateCapital(f, G.regions[f.capital].name);
    if (owned(f.id).length) { if (f.exile) { f.exile = 0; if (!f.capital) f.capital = owned(f.id)[0].id; log(`${f.name}이(가) 근거지를 되찾았다.`, f.isPlayer ? 'good' : 'info'); } continue; }
    if (!f.capital && !armiesOf(f.id).length) eliminate(f, '모든 취락과 군대를 잃었다');
  }
}
function eliminate(f, why) {
  annalFall(f, why); // 연대기: 멸망과 그 까닭
  f.alive = false;
  for (const k in G.rel) if (k.split('|').includes(f.id)) delete G.rel[k];
  for (const a of armiesOf(f.id)) delete G.armies[a.id];
  for (const r of regionList()) { if (r.subOf === f.id) r.subOf = null; delete r.ties[f.id]; delete r.infl[f.id]; if (r.colonize && r.colonize.fid === f.id) r.colonize = null; }
  log(`${f.name}이(가) 소멸했다. (${why})`, f.isPlayer ? 'bad' : 'info');
}
