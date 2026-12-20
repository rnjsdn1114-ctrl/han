// ===== 전쟁 5: 계절 이동 · 가을걷이 방해 (war.js에서 나눔) =====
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
