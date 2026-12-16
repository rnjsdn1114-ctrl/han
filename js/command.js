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
    let d = 32 * line + 22 * fr - drain0 * winterDrain(r, s, own);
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
function winterDrain(r, s, own) { if (s !== 3 || own) return 1; const c = natureOf(r).climate; return c === 'cold' ? 1.3 : c === 'cool' ? 1.15 : 1; }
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
    else if ((r.op[a.fid] || 0) < -10 && Math.random() < 0.25) levyHome(a, '고향의 민심이 돌아서 흩어졌다.');
    else if (!warsOf(a.fid).length) levyHome(a, '전쟁이 끝나 고향으로 돌아갔다.');
  }
}
