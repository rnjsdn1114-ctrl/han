// ===== 작전 판단 (M1) · 원정의 계절 (M3) · 지휘 체계 (M4) =====
// 지휘관이 "어디서, 언제 싸울지"를 스스로 고른다: 유리한 지형에 자리 잡기, 적 규모의 어림(오판 가능),
// 승리 뒤 추격 판단, 보급을 내다본 작전 한계, 겨울 원정 자제. AI는 여러 군대를 모아 한 목표를 친다.
// 국가와 군대: 재량(엄수·보통·위임), 수도에서 먼 군대로 가는 전령의 지연, 복속 취락의 병력 동원.

// ---------- 재량 ----------
const LATITUDE = {
  strict: { name: '엄수', desc: '명령을 글자 그대로 따른다. 목표를 바꾸지 않고 기회 공격·추격·작전 중단을 하지 않는다. 불복종이 절반으로 준다.' },
  normal: { name: '보통', desc: '지휘관이 자리 잡기·후퇴·추격·작전 중단을 스스로 판단한다.' },
  free: { name: '위임', desc: '지휘관에게 넓게 맡긴다. 지키는 범위가 1칸 넓고, 더 과감히 싸우고 멀리 쫓는다.' },
};
const latOf = a => (a && LATITUDE[a.lat] ? a.lat : 'normal');
function setLatitude(aid, k) {
  const a = G.armies[aid]; if (!a || !LATITUDE[k]) return { ok: false, msg: '' };
  a.lat = k === 'normal' ? undefined : k;
  return { ok: true, msg: `${a.name}: 재량 ${LATITUDE[k].name} — ${LATITUDE[k].desc}` };
}

// ---------- 정찰과 오판 [가설] ----------
// 지휘관이 보는 적 전력에는 오차가 있다: ±(25% − 2%×전술), 3칸 이상 떨어지면 2배, 맞닿으면 절반.
// 같은 해 같은 대상에는 같은 오차(판단이 계절마다 흔들리지 않게). 전투 결과는 실제 전력으로 정한다.
function hash01(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; }
const HOPS = {};   // 칸 사이 걸음 수 (인접 관계는 변하지 않으므로 한 번만 계산)
function hops(from, to) { if (from === to) return 0; const d = HOPS[from] || (HOPS[from] = cellsWithin(from, 9)); return d[to] === undefined ? 9 : d[to]; }
function scoutErr(a, rid) { const c = cmdOf(a), d = hops(a.loc, rid); return Math.max(0.03, (25 - 2 * (c ? c.tac : 2)) / 100) * (d >= 3 ? 2 : d <= 1 ? 0.5 : 1); }
function perceived(a, rid, v) { if (!v) return v; return v * (1 + scoutErr(a, rid) * (hash01(a.id + '|' + rid + '|' + G.turn) * 2 - 1)); }
function hostileSize(fid, rid) {
  const r = G.regions[rid], c = ctlOf(r);
  let n = !r.wild && c !== fid && !(c && rel(fid, c).alliance) ? r.garrison : 0;
  for (const b of armiesAt(rid)) if (b.fid !== fid && atWar(fid, b.fid)) n += armySize(b);
  return n;
}
// 그 칸에서 맞붙는다면의 전력비 (어림): 전열 폭으로 대군의 이점이 줄어드는 것까지 따진다
function estRatio(a, rid, str = armyStrength(a)) {
  const def = perceived(a, rid, localDefense(a.fid, rid)); if (!def) return Infinity;
  const cap = FRONTAGE[G.regions[rid].terrain] || 3000;
  return str * engagedShare(armySize(a), cap) / Math.max(1, def * engagedShare(hostileSize(a.fid, rid), cap));
}

// ---------- 자리 잡기 ----------
// 적이 이 칸으로 들어올 때의 공격 배율 (강·고개를 건너야 하면 낮다 = 지키기 좋다)
function approachMul(rid, enemyLocs) {
  const dirs = GEO.adj[rid].filter(n => enemyLocs.some(e => e === n || GEO.adj[e].includes(n)));
  if (!dirs.length) return 1;
  let m = 0;
  for (const n of dirs) m += (GEO.riverEdge[n + '|' + rid] && !riverFrozen(n, rid) ? RIVER_CROSS : 1) * (NATURE.passEdge[n + '|' + rid] ? PASS_ATK : 1);
  return m / dirs.length;
}
// 이 칸에서 버틸 때의 방어 가치 (평지 ≈ 1)
function holdValue(a, rid, enemyLocs, enemyN) {
  const r = G.regions[rid], cap = FRONTAGE[r.terrain] || 3000;
  let v = TERRAIN[r.terrain].def / approachMul(rid, enemyLocs);
  if (natureOf(r).basin) v *= 1.1;
  const w = ctlOf(r) === a.fid ? bl(r, 'walls') : 0;
  if (w) v *= 1 + 0.2 * w * (BUILDINGS.walls.eff[r.terrain] || 1);
  // 좁은 곳은 적이 많을수록 이득
  if (enemyN > armySize(a)) v *= engagedShare(armySize(a), cap) / engagedShare(enemyN, cap);
  return v;
}
function enemiesNear(a, rid, rad) {
  const out = [], d = cellsWithin(rid, rad);
  for (const c in d) for (const b of armiesAt(c)) if (b.fid !== a.fid && atWar(a.fid, b.fid)) out.push(b);
  return out;
}
// 지킬 곳 C를 덮는 칸 가운데, 다가오는 적의 길목에서 방어 가치가 가장 큰 곳
function defensePos(a, C, foes) {
  const locs = foes.map(b => b.loc), n = foes.reduce((s, b) => s + armySize(b), 0);
  const cand = new Set([C]);
  for (const b of foes) { const p = findPath(b.fid, b.loc, C); if (p) p.path.forEach(x => { if (hops(C, x) <= 1) cand.add(x); }); }
  for (const x of GEO.adj[C]) if (locs.some(l => GEO.adj[l].includes(x))) cand.add(x);
  let best = null;
  for (const rid of cand) {
    const r = G.regions[rid], c = ctlOf(r);
    if (!(r.wild || c === a.fid || (c && rel(a.fid, c).alliance))) continue;
    if (armiesAt(rid).some(b => b.fid !== a.fid && atWar(a.fid, b.fid))) continue;
    const p = rid === a.loc ? { cost: 0 } : findPath(a.fid, a.loc, rid); if (!p || p.cost > 3) continue;
    const v = holdValue(a, rid, locs, n) - p.cost * 0.02 + (rid === C ? 0.03 : 0);
    if (!best || v > best.v) best = { rid, v };
  }
  return best;
}

// ---------- 보급 예측 ----------
// 경로를 따라 계절마다 보급이 어떻게 변할지 미리 계산한다 (supplyTick과 같은 식, 창고 고갈은 무시)
function projectSupply(a, path) {
  const f = G.factions[a.fid], size = Math.max(1, armySize(a)), per = maxMp(a) / 4;
  const drain0 = 14 * clamp(1 + (fx(f, 'supplyDrain') || 0), 0.5, 1.5);
  let sup = a.supply, low = sup, s = G.season || 0, mp = a.mpc || 0, cur = a.loc, n = 0;
  const tick = rid => {
    const r = G.regions[rid], c = ctlOf(r), own = c === a.fid || (c && rel(a.fid, c).alliance);
    const line = supplyLineAt(a.fid, rid), fr = clamp(forageCap(rid, s) / size, 0, 1);
    let d = 32 * line + 22 * fr - drain0 * winterDrain(r, s, own, f);
    if (own && line > 0) d = Math.max(d, 12);
    sup = clamp(sup + d, 0, 100); low = Math.min(low, sup); s = (s + 1) % 4; n++;
  };
  for (const nx of path) { const c = moveCost(cur, nx); while (mp + 1e-9 < c && n < 16) { mp = Math.min(Math.max(maxMp(a), c), mp + per); tick(cur); } mp -= c; cur = nx; }
  tick(cur);
  return { arrive: Math.round(sup), low: Math.round(low) };
}
// 경로에서 보급선이 닿는 마지막 칸 (작전 한계의 대기 지점)
function stagingOn(a, path) {
  let st = supplyLineAt(a.fid, a.loc) >= 0.5 ? a.loc : null;
  for (const x of path) { if (supplyLineAt(a.fid, x) >= 0.5) st = x; else break; }
  return st;
}

// ---------- 승리 뒤 판단 ----------
// 이긴 군대의 지휘관이 패주한 적을 쫓을지 정한다. 명령을 받은 군대만 (직접 조종하는 군대는 건드리지 않는다)
const PURSUE_AT = { aggr: 1.0, mob: 1.0, reck: 0, caut: 2.5, def: 2.0, none: 1.5 };
function afterVictory(winners, losers) {
  for (const w of winners) {
    if (!G.armies[w.id] || !w.order || w.order.type === 'retreat' || w.order.type === 'pursue' || latOf(w) === 'strict') continue;
    { const sg = typeof siegeAt === 'function' && siegeAt(w.loc); if (sg && sg.aFid === w.fid) continue; }   // 성을 에워싼 군대는 쫓지 않는다 (battlefx.js)
    const pers = persOf(w), lat = latOf(w);
    let best = null;
    for (const l of losers) {
      if (!G.armies[l.id]) continue;
      const rr = armyStrength(w) / Math.max(1, armyStrength(l));
      if (maxMp(l) > maxMp(w) + 0.01) continue;
      if (!best || rr > best.rr) best = { l, rr };
    }
    if (!best) continue;
    const need = PURSUE_AT[pers] * (lat === 'free' ? 0.8 : 1);
    if (w.morale < 50 || w.supply < 40 || best.rr < need) continue;
    const prev = w.order;
    w.order = { type: 'pursue', target: best.l.id, since: G.year, resume: prev, lim: lat === 'free' ? 5 : 3 };
    sayThought(w, `승리 뒤 패주하는 ${best.l.name}을(를) 추격 (아군 약 ${ratioTxt(best.rr)})`);
    holdPos(w);
  }
}
function endPursuit(a, why) {
  const o = a.order;
  if (o.resume) { a.order = o.resume; holdPos(a); return `${why}, 원래 임무로 돌아간다`; }
  a.order = { type: 'defend', target: a.loc, since: G.year }; holdPos(a); return why;
}
function sayThought(a, say) {
  if (!say || say === a.thought) return;
  const key = say.replace(/[\d.]+배|압도|[\d,]+/g, '');
  const changed = key !== a.thoughtKey;
  a.thought = say; a.thoughtKey = key;
  if (changed && a.fid === G.player) log(`🧭 ${cmdOf(a) ? cmdOf(a).name : a.name}: ${say}`, 'info', null, 'battle', a.id);
}

// ---------- 원정의 계절 (M3) ----------
// 겨울 북부 [가설]: 냉량·한랭 기후의 겨울 이동은 더 느리고, 남의 땅에서는 보급 소모가 크고 추위로 병력을 잃는다.
// 냉량·한랭 기후 칸끼리의 강은 겨울에 얼어 도하 부담이 없어진다 — 겨울에는 북쪽 강이 길이 된다.
const climOf = rid => natureOf(G.regions[rid]).climate;
const FREEZE = { cold: 1, cool: 1 };
function riverFrozen(from, to) { return G.season === 3 && !!from && !!FREEZE[climOf(from)] && !!FREEZE[climOf(to)]; }
function winterCost(from, to) {
  if (G.season !== 3) return 0;
  const c = climOf(to), r = G.regions[to];
  return ({ cold: 0.5, cool: 0.25 }[c] || 0) + (r.terrain === 'mountain' && c !== 'warm' ? 0.3 : 0);
}
function winterDrain(r, s, own, f) { if (s !== 3 || own) return 1; const c = natureOf(r).climate, m = c === 'cold' ? 1.3 : c === 'cool' ? 1.15 : 1; return 1 + (m - 1) * (1 - (f ? fx(f, 'coldAdapt') : 0)); } // 쪽구들: 늘어나는 몫을 줄인다
function coldLoss(r, s, own) {
  if (s !== 3 || own) return 0;
  const c = natureOf(r).climate;
  return (c === 'cold' ? 0.006 : c === 'cool' ? 0.002 : 0) + (r.terrain === 'mountain' && (c === 'cold' || c === 'cool') ? 0.004 : 0);
}

// ---------- 전령 (M4) ----------
// 수도에서 4칸 이상 떨어진 군대에는 새 명령이 1계절, 7칸 이상이면 2계절 늦게 닿는다. 그 사이에도 지휘관은 기존 명령대로 판단한다.
const COURIER_AT = [4, 7];
function courierDelay(a) {
  const f = G.factions[a.fid]; if (!f || !f.capital || !G.regions[f.capital]) return 0;
  const d = hops(f.capital, a.loc);
  return d >= COURIER_AT[1] ? 2 : d >= COURIER_AT[0] ? 1 : 0;
}
const nowSeason = () => G.turn * 4 + (G.season || 0);
function courierText(a) { const c = a.courier; if (!c) return ''; const k = c.at - nowSeason(); return `📜 전령이 가는 중: ${c.kind === 'move' ? '이동 → ' + G.regions[c.target].name : c.kind === 'halt' ? '정지' : orderText({ type: c.type, target: c.target })} (${k <= 0 ? '곧' : SEASONS[c.at % 4]} 도착)`; }
// 명령을 보낸다: 가까우면 바로, 멀면 전령에 실어 보낸다. 반환: 지연 계절 수 (0이면 바로 실행해야 함)
function sendCourier(a, kind, type, target) {
  const d = courierDelay(a); if (!d) return 0;
  const c = a.courier;
  if (c && c.kind === kind && c.type === type && c.target === target) return d;
  a.courier = { kind, type: type || null, target: target || null, at: nowSeason() + d };
  return d;
}
// 정지 (명령 해제 + 제자리)
function stopOrder(aid) {
  const a = G.armies[aid]; if (!a) return { ok: false, msg: '' };
  const d = sendCourier(a, 'halt');
  if (d) return { ok: true, msg: `${a.name}: 정지 명령을 전령에 실어 보냈다 (${d}계절 뒤 도착)` };
  a.courier = null; clearOrder(aid); a.path = []; a.dest = null;
  return { ok: true, msg: `${a.name}: 명령 해제, 제자리에 선다` };
}
function deliverCouriers() {
  const now = nowSeason();
  for (const a of Object.values(G.armies)) {
    const c = a.courier; if (!c || c.at > now) continue;
    a.courier = null;
    let r;
    if (c.kind === 'move') { a.order = null; a.thought = null; r = setDest(a.id, c.target, true); }
    else if (c.kind === 'halt') { a.order = null; a.thought = null; a.path = []; a.dest = null; r = { ok: true, msg: `${a.name}: 정지` }; }
    else r = issueOrder(a.id, c.type, c.target, true);
    if (a.fid === G.player) log(`📜 전령이 ${a.name}에 닿았다 — ${r && r.msg ? r.msg.replace(/^.*?: /, '') : '명령을 따를 수 없다'}`, r && r.ok ? 'info' : 'warn', null, 'battle', a.id);
  }
}

// ---------- 복속 취락의 동원 (M4) [가설] ----------
// 복속 취락에 병력을 요청하면 그 취락 사람들이 따로 군대를 이루어 나온다. 직할 동원율의 절반, 해마다 한 번, 호감 −10.
// 동원군은 사기가 낮고(상한 60), 호감이 −10 아래로 떨어지거나 복속이 풀리면 고향으로 흩어진다. 평화가 오면 돌아간다.
const SUBJECT_LEVY = 0.5, LEVY_MORALE = 60;
function subjectLevyN(f, r) { return Math.floor(r.pop * (STAGES[f.stage].levy + fx(f, 'levy')) * SUBJECT_LEVY); }
function subjectLevy(fid, rid) {
  const f = G.factions[fid], r = G.regions[rid];
  if (!r || r.subOf !== fid) return { ok: false, msg: '복속 취락에만 요청할 수 있습니다.' };
  if (r.levyYear === G.year) return { ok: false, msg: '올해 이미 병력을 요청했습니다.' };
  if ((r.op[fid] || 0) < 0) return { ok: false, msg: `호감이 낮아 거절당할 것입니다 (호감 ${Math.round(r.op[fid] || 0)}, 0 이상 필요).` };
  const n = subjectLevyN(f, r);
  if (n < 50) return { ok: false, msg: '내놓을 장정이 너무 적습니다.' };
  r.pop -= n; r.levyYear = G.year; r.levied = n; r.op[fid] = (r.op[fid] || 0) - 10;
  const arc = hasTech(f, 'weapons') ? Math.round(n * 0.2) : 0;
  const a = createArmy(fid, rid, { inf: n - arc, arc });
  a.morale = 50; a.exp = 10; a.levyOf = rid; a.name = `${r.polity || r.name} 동원군`;
  return { ok: true, msg: `${r.name}에서 ${fmt(n)}명이 ${a.name}으로 나왔다. (호감 −10)`, aid: a.id };
}
function levyHome(a, why) {
  const r = G.regions[a.levyOf];
  if (r && !r.wild) r.pop += armySize(a);
  const c = cmdOf(a); if (c) c.army = null;
  if (a.fid === G.player) log(`🏠 ${a.name} ${fmt(armySize(a))}명이 ${why}`, why.includes('흩어') ? 'warn' : 'info', null, 'battle');
  delete G.armies[a.id];
}
function levyTick() {
  for (const a of Object.values(G.armies)) {
    if (!a.levyOf || a.fight) continue;
    const r = G.regions[a.levyOf];
    a.morale = Math.min(a.morale, LEVY_MORALE);
    if (!r || r.subOf !== a.fid) levyHome(a, '복속이 풀려 고향으로 흩어졌다.');
    else if ((r.op[a.fid] || 0) < -10 && rnd() < 0.25) levyHome(a, '고향의 민심이 돌아서 흩어졌다.');
    else if (!warsOf(a.fid).length) levyHome(a, '전쟁이 끝나 고향으로 돌아갔다.');
  }
}

// ---------- 장수와 병사 (자율성 2단계) [가설] ----------
// 야망(지휘관 1~10): 높을수록 공을 탐하고 보상을 요구하며, 해마다 충성이 조금씩 깎인다.
// 유대(군대 0~100): 병사가 장수를 따르는 정도. 같은 장수 아래 해가 쌓이고 이기고 빼앗을수록 오른다.
//   장수가 바뀌거나 지거나 굶거나 급료가 밀리면 내린다. 높으면 사기 상한이 오르고 잘 무너지지 않는다.
//   대신 병사는 나라보다 장수를 따른다: 장수가 이탈하면 유대만큼 병사가 함께 떠난다.
// 공적(지휘관): 승리·점령으로 쌓인다. 야망 높은 장수는 공이 쌓이면 보상(재화·봉토·원정 재량)을 요구한다.
const AMB_BASE = { reck: 6, aggr: 6, mob: 5, def: 3, caut: 3 };
const BOND_LOYAL = 60;                       // 이 이상이면 병사가 나라보다 장수를 따른다
const DEMAND_AMB = 6, DEMAND_MERIT = 6, DEMAND_GAP = 5;
function ambOf(c) { if (c.amb === undefined) c.amb = clamp(Math.round((AMB_BASE[c.pers] || 4) + rand(-1, 2)), 1, 10); return c.amb; }
function bondOf(a) { if (a.bond === undefined) { a.bond = a.cmd ? 30 : 0; a.bondCmd = a.cmd || null; } return a.bond; }
function addBond(a, d) { bondOf(a); a.bond = clamp(Math.round(a.bond + d), 0, 100); }
function addMerit(c, d) { c.merit = Math.max(0, Math.round((c.merit || 0) + d)); }
function armyMoraleCap(a) { return Math.min(100, moraleCap(G.factions[a.fid]) + Math.round(bondOf(a) / 10)); }
// 여러 군대의 병력 가중 평균 유대 (전투 측)
function sideBond(arr) { const n = arr.reduce((s, a) => s + armySize(a), 0); return n ? arr.reduce((s, a) => s + bondOf(a) * armySize(a), 0) / n : 0; }
// 지휘관이 바뀌면 병사와의 유대는 30%만 남는다
function bondOnCmd(a, c) {
  bondOf(a);
  const id = c ? c.id : null;
  if (id && a.bondCmd !== id) { a.bond = Math.round(a.bond * 0.3); a.bondCmd = id; }
}
// 해마다: 같은 장수 아래 +2~4, 장수 없음 −8, 급료 체불 −12, 굶주림 −5. 동원군은 고향을 따르므로 오르지 않는다
function bondYear() {
  for (const a of Object.values(G.armies)) {
    const f = G.factions[a.fid]; if (!f) continue;
    const c = cmdOf(a);
    let d = c ? 2 + Math.floor(ambOf(c) / 4) : -8;
    if (f.stock.wealth < 0) d -= 12;
    if (a.supply < 30) d -= 5;
    if (a.levyOf) d = Math.min(d, 0);
    addBond(a, d);
  }
}
function bondText(a) {
  const b = bondOf(a);
  return b >= BOND_LOYAL ? '병사들이 나라보다 장수를 따른다' : b >= 30 ? '병사들이 장수를 믿는다' : '병사들이 장수를 잘 모른다';
}
// 봉토: 지휘관에게 내린 직할 칸. 장수가 죽거나 떠나거나 땅 주인이 바뀌면 풀린다
function fiefHolder(r) { const c = r.fief && G.chars && G.chars[r.fief]; return c && c.fid === r.owner ? c : null; }
function fiefTick() {
  for (const r of regionList()) if (r.fief && !fiefHolder(r)) { const c = G.chars && G.chars[r.fief]; if (c && c.fief === r.id) c.fief = null; r.fief = null; }
  for (const c of Object.values(G.chars || {})) if (c.fief && (!G.regions[c.fief] || G.regions[c.fief].fief !== c.id)) c.fief = null;
}

// ---------- 요구 ----------
// 무엇을 요구할지: 전쟁 중이고 재량이 위임이 아니면 원정 재량, 공이 아주 크고 줄 땅이 있으면 봉토, 아니면 재화
function demandFor(c, a, f) {
  const amt = 20 + 2 * Math.min(20, c.merit || 0);
  if (warsOf(f.id).length && latOf(a) !== 'free') return { kind: 'campaign', amt: 0 };
  if ((c.merit || 0) >= 14 && !c.fief) {
    const land = owned(f.id).filter(r => r.id !== f.capital && !r.fief).sort((x, y) => hops(a.loc, x.id) - hops(a.loc, y.id));
    if (owned(f.id).length >= 3 && land.length) return { kind: 'fief', amt: 0, rid: land[0].id };
  }
  return { kind: 'wealth', amt };
}
const DEMAND_KIND = {
  wealth: { name: '재화', ask: d => `재화 ${d.amt}을(를) 상으로 달라고 한다`, grant: d => `재화 −${d.amt}, 충성 +12` },
  fief: { name: '봉토', ask: d => `${G.regions[d.rid].name}을(를) 봉토로 달라고 한다`, grant: d => `${G.regions[d.rid].name} 통합 −15, 충성 +20 (봉토를 가진 동안 해마다 충성 +1)` },
  campaign: { name: '원정 재량', ask: () => '전장의 일은 자기에게 맡겨 달라고 한다', grant: () => '재량이 위임으로 바뀐다, 충성 +8' },
};
function refuseText(c) { return `충성 −${6 + ambOf(c)}`; }
function demandOk(f, c, a, d) {
  if (!c || !a || c.fid !== f.id || a.fid !== f.id || a.cmd !== c.id) return false;
  if (d.kind === 'wealth') return f.stock.wealth >= d.amt;
  if (d.kind === 'fief') { const r = G.regions[d.rid]; return !!r && r.owner === f.id && r.id !== f.capital && !r.fief && !c.fief; }
  return true;
}
function grantDemand(f, c, a, d) {
  if (d.kind === 'wealth') { f.stock.wealth -= d.amt; c.loyalty += 12; c.merit = 0; }
  else if (d.kind === 'fief') { const r = G.regions[d.rid]; r.fief = c.id; c.fief = r.id; r.integ = Math.max(0, r.integ - 15); c.loyalty += 20; c.merit = 0; }
  else { a.lat = 'free'; c.loyalty += 8; c.merit = Math.round((c.merit || 0) / 2); }
  c.loyalty = clamp(c.loyalty, 0, 100);
}
function refuseDemand(f, c, a, d) { c.loyalty = clamp(c.loyalty - 6 - ambOf(c), 0, 100); c.merit = Math.round((c.merit || 0) / 2); }
// AI는 형편을 보고 정한다: 재화가 넉넉하면, 땅이 넓으면, 무모한 장수가 아니면 들어준다. 충성이 낮으면 더 쉽게 들어준다
function aiGrants(f, c, d) {
  const low = c.loyalty < 45;
  if (d.kind === 'wealth') return f.stock.wealth >= d.amt * (low ? 1 : 2);
  if (d.kind === 'fief') return owned(f.id).length >= (low ? 3 : 6);
  return c.pers !== 'reck' || low;
}
function maybeDemand(c, a, f) {
  if (!a || a.levyOf || ambOf(c) < DEMAND_AMB || (c.merit || 0) < DEMAND_MERIT) return;
  if (c.demandY !== undefined && G.year - c.demandY < DEMAND_GAP) return;
  if (rnd() > 0.08 * (ambOf(c) - 4)) return;
  const d = demandFor(c, a, f);
  if (!demandOk(f, c, a, d) && d.kind !== 'wealth') return;   // 재화가 모자라도 요구는 한다 (못 들어주면 거절과 같다)
  c.demandY = G.year;
  if (f.id === G.player) {
    if (G.events.some(e => e.id === 'demand')) return;
    G.events.push({ id: 'demand', rid: a.loc, cid: c.id, aid: a.id, kind: d.kind, amt: d.amt, target: d.rid || null });
    return;
  }
  if (demandOk(f, c, a, d) && aiGrants(f, c, d)) grantDemand(f, c, a, d); else refuseDemand(f, c, a, d);
}
// 플레이어에게 보이는 사건 카드 (EVENT_DEFS와 같은 모양)
function demandEvent(ev) {
  const c = G.chars && G.chars[ev.cid], a = G.armies[ev.aid], d = { kind: ev.kind, amt: ev.amt, rid: ev.target };
  const K = DEMAND_KIND[ev.kind];
  return {
    id: 'demand', title: `장수의 요구 — ${K.name}`,
    text: () => c && a ? `${a.name}의 지휘관 ${c.name}(야망 ${ambOf(c)}, 공적 ${c.merit || 0}, 충성 ${Math.round(c.loyalty)})이(가) 세운 공을 내세우며 ${K.ask(d)}. 병사와의 유대는 ${bondOf(a)}이다 — ${bondText(a)}.` : '요구한 장수가 이제 없다.',
    opts: [
      { l: '들어준다', d: K.grant(d), fx: f => { if (demandOk(f, c, a, d)) { grantDemand(f, c, a, d); log(`🎖 ${c.name}의 요구를 들어주었다. (충성 ${Math.round(c.loyalty)})`, 'info', null, 'battle'); } else log('요구를 들어줄 형편이 못 되어 흐지부지되었다.', 'warn', null, 'battle'); } },
      { l: '거절한다', d: c ? `${refuseText(c)}, 공적 절반` : '', fx: f => { if (c && a) { refuseDemand(f, c, a, d); log(`😠 ${c.name}의 요구를 거절했다. (충성 ${Math.round(c.loyalty)})`, c.loyalty < 40 ? 'warn' : 'info', null, 'battle'); } } },
    ],
  };
}

// ---------- 군벌 자립 (자율성 3단계) [가설] ----------
// 충성을 잃은 야심가가 자기를 따르는 큰 군대를 쥐고 있으면, 투항하거나 흩어지는 대신 스스로 나라를 세운다.
// 결정(2026-12): 새 세력 탄생 허용, 플레이어 군대도 자립할 수 있다. 대신 군대 카드에 미리 경고하고,
// 회유(하사품)·소환으로 막을 수 있으며, 자립한 쪽으로 옮겨 다스리는 길도 열어 둔다.
// 역사적 실마리(가설): 망명 무장이 기존 왕위를 차지한 이야기들. 특정 사건을 재현하지는 않는다.
const WARLORD = { loy: 25, amb: 6, bond: BOND_LOYAL, size: 1000, p: 0.25, warn: 35, legit: 40, coh: 85, follow: 1 };
// 자립 조건 (확률 판정 전)
function warlordReady(c, a) {
  return !!(c && a && !a.levyOf && a.cmd === c.id && c.loyalty < WARLORD.loy && ambOf(c) >= WARLORD.amb && bondOf(a) >= WARLORD.bond && armySize(a) >= WARLORD.size);
}
// 경고용: 조건 가운데 몇 개가 찼는지와 남은 것
function warlordRisk(c, a) {
  if (!c || !a) return null;
  const parts = [
    { ok: c.loyalty < WARLORD.loy, t: `충성 ${Math.round(c.loyalty)} (${WARLORD.loy} 미만이면)` },
    { ok: ambOf(c) >= WARLORD.amb, t: `야망 ${ambOf(c)} (${WARLORD.amb} 이상)` },
    { ok: bondOf(a) >= WARLORD.bond, t: `유대 ${bondOf(a)} (${WARLORD.bond} 이상)` },
    { ok: armySize(a) >= WARLORD.size, t: `병력 ${fmt(armySize(a))} (${fmt(WARLORD.size)} 이상)` },
  ];
  return { n: parts.filter(p => p.ok).length, parts, near: parts.slice(1).every(p => p.ok) && c.loyalty < WARLORD.warn };
}
// 근거지: 봉토 → 군대가 선 칸 → 두 칸 안의 가장 가까운 직할 칸. 수도는 안 된다
function warlordSeat(c, a, f) {
  const ok = r => r && r.owner === f.id && r.id !== f.capital && !r.wild;
  if (c.fief && ok(G.regions[c.fief]) && hops(a.loc, c.fief) <= 3) return G.regions[c.fief];
  if (ok(G.regions[a.loc])) return G.regions[a.loc];
  const near = owned(f.id).filter(ok).map(r => ({ r, d: hops(a.loc, r.id) })).filter(x => x.d <= 2).sort((x, y) => x.d - y.d || x.r.integ - y.r.integ);
  return near.length ? near[0].r : null;
}
function riseWarlord(c, a, f) {
  const seat = warlordSeat(c, a, f); if (!seat) return null;
  // 이웃 직할 칸 가운데 아직 덜 묶인 곳 하나가 따라온다
  const fol = GEO.adj[seat.id].map(n => G.regions[n]).filter(x => x.owner === f.id && x.id !== f.capital && x.integ < 50).sort((x, y) => x.integ - y.integ).slice(0, WARLORD.follow);
  const regs = [seat, ...fol];
  let id = 'f_w' + c.id + '_' + seat.id; while (G.factions[id]) id += 'x';
  const base = seat.polity && !/마을|신촌/.test(seat.polity) ? seat.polity : seat.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '');
  const name = `${base} ${c.name}`;
  const nf = newFaction(id, name, factionColor(Object.keys(G.factions).length + 5), seat.id, c.pers === 'caut' || c.pers === 'def' ? 'econ' : 'military');
  Object.assign(nf, { origin: f.id, born: G.year, stage: 1, techs: f.techs.slice(), stab: 55, elite: 50, influence: 10, coh: WARLORD.coh,
    stock: { food: 50, wood: 20, stone: 10, iron: 5, wealth: 30 }, warlord: { cid: c.id, from: f.id, y: G.year } });
  G.factions[id] = nf;
  for (const x of regs) { x.owner = id; x.subOf = null; x.fief = null; x.infl[id] = 100; x.queue = []; x.integ = Math.max(x.integ, 50); (f.claims = f.claims || {})[x.id] = G.year; }
  c.fief = null;
  // 군대: 유대만큼 따라오고 나머지는 옛 나라에 남는다 (이탈과 같은 규칙)
  const share = clamp(0.3 + bondOf(a) / 100, 0.3, 1), go = {}; for (const u in UNITS) go[u] = Math.round(a.units[u] * share);
  const goN = go.inf + go.arc + go.cav, stayN = armySize(a) - goN;
  let b = a;
  if (stayN >= 50) {
    const bond = a.bond;
    for (const u in UNITS) a.units[u] -= go[u];
    assignCmd(a, null); a.bond = 0; a.bondCmd = null; a.order = null; a.thought = null;
    b = createArmy(f.id, a.loc, go); b.morale = a.morale; b.supply = a.supply; b.exp = a.exp;
    assignCmd(b, c); b.bond = bond; b.bondCmd = c.id;
  }
  b.fid = id; c.fid = id; b.path = []; b.dest = null; b.fight = null; b.order = null; b.lat = undefined; b.courier = null; b.name = `${c.name}의 본군`;
  c.loyalty = 100; c.merit = 0;
  b.morale = Math.max(b.morale, 70);   // 자립의 기세
  // 우두머리는 그 장수다. 정당성은 낮고 능력은 장수의 재주를 따른다
  civOf(nf);
  nf.ruler = { name: c.name, abil: clamp(Math.round((c.mu + c.tac + c.mob) / 3), 1, 10), age: c.age, legit: WARLORD.legit, since: G.year, warlord: true };
  nf.warCause = 'warlord'; nf.born = G.year; for (const x of regs) x.ownSince = G.year;
  annal('split', { f: [f.id, id], r: regs.map(x => x.id), p: [c.name], t: `${f.name}의 장수 ${c.name}이(가) 군사 ${fmt(goN)}명을 이끌고 ${regs.map(x => x.name).join('·')}에서 자립해 ${nf.name}을(를) 세웠다.`, c: [idOf(lastOf(f.id, ['conflict', 'ruler', 'peace'], 10))], w: 3 });
  declareWar(id, f.id);
  const rl = rel(id, f.id); rl.op = -80;
  calcFaction(nf); calcFaction(f);
  const where = regs.map(x => x.name).join('·');
  remember(f, 'warlord', `${c.name}의 자립`, `장수 ${c.name}이(가) 자기를 따르는 군사 ${fmt(goN)}명을 이끌고 ${where}에서 스스로 우두머리가 되었다. 되찾아야 할 땅이다.`, { legit: -5 });
  remember(nf, 'warlord', `${c.name}의 기병(起兵)`, `${f.name}의 장수였던 ${c.name}이(가) ${where}을(를) 근거로 나라를 세웠다.`, { legit: 3, keep: true });
  const mine = f.id === G.player;
  log(`👑 ${f.name}의 장수 ${c.name}이(가) 군사 ${fmt(goN)}명을 이끌고 ${where}에서 자립해 ${name}을(를) 세웠다!${stayN >= 50 ? ` 병사 ${fmt(stayN)}명은 따르지 않고 남았다.` : ''}`, mine ? 'bad' : 'warn', null, 'battle');
  if (mine) { G.splitOffer = { id, y: G.year, warlord: true }; G.events.push({ id: 'warlord', rid: seat.id, fid: id, from: f.id, cid: c.id, n: goN }); }
  return nf;
}
// 소환: 지휘관을 군대에서 떼어 도읍으로 부른다. 자립은 막지만 장수는 모욕을 느끼고(충성 −8), 병사와의 유대는 새 지휘관이 오면 30%만 남는다
function recallCmd(fid, aid) {
  const a = G.armies[aid], c = cmdOf(a);
  if (!a || a.fid !== fid || !c) return { ok: false, msg: '지휘관이 없습니다.' };
  if (a.fight) return { ok: false, msg: '전투 중에는 소환할 수 없습니다.' };
  assignCmd(a, null); c.army = null; c.loyalty = clamp(c.loyalty - 8, 0, 100);
  return { ok: true, msg: `${c.name}을(를) ${a.name}에서 불러들였다. (충성 ${Math.round(c.loyalty)}) 새 지휘관을 임명하세요.` };
}
// AI도 위험한 장수를 본다: 자립 직전이면 재화로 달래고, 못 달래면 불러들인다
function warlordAI(f) {
  for (const a of armiesOf(f.id)) {
    const c = cmdOf(a), w = warlordRisk(c, a); if (!w || !w.near) continue;
    if (f.stock.wealth >= 60) rewardCmd(f.id, a.id);
    else if (!a.fight && rnd() < 0.5) recallCmd(f.id, a.id);
  }
}
// 플레이어의 장수가 자립했을 때 뜨는 사건 카드: 되찾을지, 장수 편에 설지
function warlordEvent(ev) {
  const nf = G.factions[ev.fid], c = G.chars && G.chars[ev.cid], r = G.regions[ev.rid];
  return {
    id: 'warlord', title: '장수의 자립',
    text: () => nf ? `${c ? c.name : '장수'}이(가) 군사 ${fmt(ev.n)}명을 이끌고 ${r ? r.name : ''}에서 스스로 우두머리가 되어 ${nf.name}을(를) 세웠다. 병사들은 나라보다 장수를 따랐다. 이제 그 땅은 되찾아야 할 땅이다.` : '자립한 장수의 나라는 이미 무너졌다.',
    opts: [
      { l: '반역자를 친다', d: '이 나라를 계속 다스린다. 위신 +2, 다른 장수들의 충성 +5 (본보기)', fx: f => { f.prestige += 2; for (const x of Object.values(G.chars || {})) if (x.fid === f.id) x.loyalty = clamp(x.loyalty + 5, 0, 100); } },
      { l: '장수의 편에 선다', d: nf && nf.alive ? `${nf.name}(으)로 옮겨 다스린다. 작은 땅과 강한 군대로 다시 시작한다` : '이미 무너져 옮길 수 없다', fx: () => { if (nf && nf.alive) { switchPlayer(nf.id); calcAll(); log(`👑 ${nf.name}을(를) 이어서 다스린다. 옛 나라와는 전쟁 중이다.`, 'good'); } } },
    ],
  };
}
