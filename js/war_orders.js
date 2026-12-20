// ===== 전쟁 4: 작전 위임 — 명령·경로·지휘관의 계절 판단 (war.js에서 나눔) =====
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

