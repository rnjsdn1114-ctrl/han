// ===== AI 세력 · 이벤트 =====
const AI_PREF = {
  military: ['bronze', 'weapons', 'fort', 'org', 'iron', 'drill', 'agri1', 'smelt', 'authority', 'masonry', 'cart', 'maekBow', 'horse', 'sanseong'],
  econ: ['agri1', 'route', 'storage', 'irrig', 'market', 'craft', 'tools', 'tradeTech', 'village', 'ship', 'kiln', 'ferment', 'salt', 'lacquer', 'ondol'],
  diplo: ['village', 'route', 'rite', 'authority', 'market', 'admin', 'tradeTech', 'agri1', 'writing', 'calendar', 'records', 'lacquer', 'ondol'],
};
const AI = {
  turn(f) {
    if (!f.alive) return;
    if (!owned(f.id).length) { this.moveArmies(f, true); return; }
    this.research(f);
    this.develop(f);
    civAI(f);
    warlordAI(f);
    gentryAI(f);
    economyAI(f);
    this.integrate(f);
    this.army(f);
    this.diplomacy(f);
    this.war(f);
    this.moveArmies(f, false);
  },
  research(f) {
    if (f.research.cur) return;
    const opts = TECHS.filter(t => techAvailable(f, t));
    if (!opts.length) return;
    // 다음 단계에 필요한 기술 우선
    const next = STAGES[f.stage + 1];
    const need = (next && next.req && next.req.tech) || (f.stage >= 3 && !f.isState ? STATE_REQ.tech : null);
    const n = need && opts.find(t => t.id === need);
    if (n && setResearch(f.id, n.id).ok) return;
    const pref = AI_PREF[f.personality] || [];
    // 성향 우선순위 × 친화 × 실천 경험 (techciv.js)
    setResearch(f.id, opts.map(t => [t, aiTechScore(f, t, pref)]).sort((a, b) => b[1] - a[1])[0][0].id);
  },
  develop(f) {
    const ch = stageChecks(f);
    if (ch && ch.every(c => c.ok) && f.influence >= STAGES[f.stage + 1].cost) advanceStage(f.id);
    if (!f.isState && !f.commandery && stateChecks(f).every(c => c.ok)) {
      const H = HISTORIC_STATES.find(h => historicStatus(f, h).ok);
      const name = H ? H.name : f.name.replace(/(국|군|부족)$/, '') + '국';
      const flag = H ? { bg: H.color, fg: '#f2efe6', sym: H.sym } : { bg: f.color.startsWith('#') ? f.color : '#555555', fg: '#f2efe6', sym: pick(FLAG_SYMBOLS.slice(0, 9)) };
      declareState(f.id, name === f.name ? name + ' 왕국' : name, flag);
    }
    { const R = rulerOf(f); if (R.age >= 45 && !R.heir && f.influence > 40 + 25 + f.stage * 5) designateHeir(f.id); }
    if (f.stab < 40) { for (const k of ['relief', 'rite', 'elites']) if (!policy(f.id, k).ok) continue; }
    const weights = {
      econ: { port: 2, farm: 4, market: 3, workshop: 2, irrigation: 3, settlement: 2, granary: 1, road: 1, smelter: 1, walls: 0.5, altar: 1, ferry: 1.5 },
      military: { port: 0.5, farm: 3, walls: 3, smelter: 3, workshop: 1, settlement: 1.5, market: 1, granary: 1, irrigation: 1.5, road: 1, altar: 0.5, ferry: 0.5 },
      diplo: { port: 1, farm: 3, market: 3, road: 2, settlement: 2.5, workshop: 1.5, irrigation: 2, granary: 1, walls: 1, smelter: 0.5, altar: 2, ferry: 1 },
    }[f.personality];
    const regs = owned(f.id);
    for (let n = 0; n < 2; n++) {
      const r = pick(regs);
      if (r.queue.length >= 2) continue;
      const opts = Object.keys(weights).filter(k => buildingAvailable(f, k) && (!BUILDINGS[k].coastal || r.coastal) && (!BUILDINGS[k].river || trOnRiver(r)) && bl(r, k) + r.queue.filter(q => q.k === k).length < maxLevel(f, k) && canAfford(f, BUILDINGS[k].cost, buildCostMult(r, k)));
      if (!opts.length) continue;
      if (f.last.netFood < f.last.cons * 0.05 && opts.includes('farm')) { build(f.id, r.id, 'farm'); continue; }
      let tot = opts.reduce((s, k) => s + weights[k], 0), x = rnd() * tot;
      for (const k of opts) { x -= weights[k]; if (x <= 0) { build(f.id, r.id, k); break; } }
    }
  },
  // 주변 취락 통합: 교역 → 혼인·보호 → 조공·복속 → 직접 편입
  integrate(f) {
    const d = distFrom(f.id, 2);
    let acts = 0;
    // 단계 발전에 영향력만 부족하면 아껴 둔다
    const ch = stageChecks(f);
    if (ch && ch.filter(c => !c.ok).every(c => c.t.startsWith('영향력')) && f.influence < STAGES[f.stage + 1].cost + 10) return;
    if (f.commandery) { for (const r of regionList()) if (!r.wild && !ctlOf(r) && d[r.id] === 1 && !integBlock(f.id, r.id, 'trade') && acts < 1) { integrate(f.id, r.id, 'trade'); acts++; } return; }
    for (const r of subjects(f.id)) if (acts < 2 && f.regionsN < adminCap(f) && !integBlock(f.id, r.id, 'annex')) { integrate(f.id, r.id, 'annex'); acts++; }
    const cands = regionList().filter(r => !r.wild && !r.owner && (!r.subOf || r.subOf === f.id) && d[r.id] !== undefined && d[r.id] > 0)
      .sort((a, b) => (b.infl[f.id] || 0) + (isChief(b) ? 15 : 0) + gogPull(f, b) - (a.infl[f.id] || 0) - (isChief(a) ? 15 : 0) - gogPull(f, a)); // 유력 취락을 먼저 끌어들이면 주변이 따라온다
    const order = f.personality === 'military' ? ['coerce', 'subjugate', 'tribute', 'trade', 'envoy'] :
      f.personality === 'econ' ? ['subjugate', 'trade', 'tribute', 'marriage', 'envoy'] : ['subjugate', 'marriage', 'protect', 'trade', 'envoy'];
    const maxActs = rnd() < (f.personality === 'diplo' ? 0.6 : 0.4) ? 1 : 0;
    for (const r of cands.slice(0, 5)) {
      if (acts >= maxActs) break;
      for (const act of order) {
        if (act === 'envoy' && f.stock.wealth < 30) continue;
        if (!integBlock(f.id, r.id, act)) { integrate(f.id, r.id, act); acts++; break; }
      }
    }
    // 개척
    // 개척은 사람이 넘칠 때(가장 붐비는 직할 취락이 수용력의 82% 이상)나 개척 장려 정책이 있을 때만 한다 (3차)
    const push = owned(f.id).reduce((m, r) => Math.max(m, crowding(r)), 0), fr = f.civ && f.civ.pol && f.civ.pol.frontier;
    // 사민: 붐비는 취락이 있으면 마을 자리가 남은 직할 칸으로 사람을 옮긴다
    if (acts < 2 && push >= 0.85 && rnd() < 0.3) { const t = owned(f.id).filter(r => !integBlock(f.id, r.id, 'resettle')).sort((a, b) => crowding(a) - crowding(b))[0]; if (t) { integrate(f.id, t.id, 'resettle'); acts++; } }
    if (acts < 2 && (BAL.frontier ? (push >= 0.82 || fr) && rnd() < (fr ? 0.25 : 0.15) : f.personality !== 'military' && rnd() < 0.15)) {
      const w = regionList().filter(r => r.wild && !integBlock(f.id, r.id, 'colonize')).sort((a, b) => popCap(b) - popCap(a))[0];
      if (w && f.stock.food > 80) integrate(f.id, w.id, 'colonize');
    }
  },
  army(f) {
    const wars = warsOf(f.id).length;
    // 지휘관 없는 큰 군대에 지휘관 임명, 충성이 낮으면 하사품
    for (const a of armiesOf(f.id).sort((x, y) => armySize(y) - armySize(x))) {
      if (!cmdOf(a) && armySize(a) >= 150 && (idleChars(f.id).length || f.stock.wealth > 40)) appointGeneral(f.id, a.id);
      const c = cmdOf(a); if (c && c.loyalty < 35 && f.stock.wealth > 40) rewardCmd(f.id, a.id);
    }
    const rate = { military: 0.06, econ: 0.035, diplo: 0.04 }[f.personality] * (wars ? 1.6 : 1);
    const target = totalPop(f) * rate;
    if (f.troops >= target || f.stock.food < 25 || f.last.netWealth < 0) return;
    const regs = owned(f.id).sort((a, b) => b.pop - a.pop);
    const r = regs[0];
    const u = hasTech(f, 'drill') && f.stock.iron > 10 && rnd() < 0.3 ? 'cav' : hasTech(f, 'weapons') && rnd() < 0.4 ? 'arc' : 'inf';
    const arm = armiesOf(f.id).find(a => a.loc === r.id);
    recruit(f.id, r.id, u, Math.min(300, Math.round(target - f.troops)), arm && arm.id);
  },
  diplomacy(f) {
    const ns = neighborsOf(f.id);
    if (!ns.length) return;
    const n = pick(ns), r = rel(f.id, n), o = G.factions[n];
    const ratio = powerRatio(f.id, n), toPlayer = o.isPlayer;
    const propose = act => {
      if (diploBlock(f.id, n, act)) return false;
      if (toPlayer) {
        if (G.pending.length >= 3 || G.pending.some(p => p.from === f.id)) return false;
        const D = DIPLO[act]; f.influence -= D.inf; if (D.cost) pay(f, D.cost);
        G.pending.push({ from: f.id, act });
        return true;
      }
      doDiplo(f.id, n, act); return true;
    };
    const P = f.personality;
    if (r.war) return;
    if (P === 'diplo' && rnd() < 0.4 && f.stock.wealth > 20 && !diploBlock(f.id, n, 'envoy')) { doDiplo(f.id, n, 'envoy'); return; }
    if (rnd() < 0.25 && propose('trade')) return;
    if (P !== 'military' && rnd() < 0.15 && propose('marriage')) return;
    if (rnd() < 0.12 && propose('alliance')) return;
    if (ratio >= 2.2 && rnd() < 0.15 && propose('demandTribute')) return;
    if (r.tribute === n && rnd() < 0.2 && propose('vassalize')) return;
    if (r.vassal === n && rnd() < 0.25 && !toPlayer && !diploBlock(f.id, n, 'annex')) { doDiplo(f.id, n, 'annex'); return; }
    if (!toPlayer && ratio < 0.35 && r.op > -20 && rnd() < 0.1 && !overlordOf(f.id) && !diploBlock(f.id, n, 'offerTribute')) doDiplo(f.id, n, 'offerTribute');
  },
  war(f) {
    for (const e of warsOf(f.id)) {
      if (typeof WG !== 'undefined' && WG.on) { wgAIThink(f, e); continue; }   // 전쟁 목적·강화 협상 (wargoal.js)
      const r = rel(f.id, e);
      const losing = powerRatio(f.id, e) < 0.8 || warScore(f.id, e) < 0 || f.warWeary > 50 || f.stab < 30 || f.regionsN > adminCap(f) + 2;
      if ((losing || G.year - r.warStart > 6) && rnd() < 0.35) {
        if (G.factions[e].isPlayer) { if (!G.pending.some(p => p.from === f.id)) G.pending.push({ from: f.id, act: 'peace' }); }
        else if (!diploBlock(f.id, e, 'peace')) doDiplo(f.id, e, 'peace');
      }
      if (!G.factions[e].isPlayer && G.factions[e].alive && !diploBlock(f.id, e, 'surrender') && rnd() < 0.3) doDiplo(f.id, e, 'surrender');
    }
    // 전쟁을 거는 동기: 자리 부족(정복할 땅)·낮은 결속(외적으로 뭉치기)·이웃의 약점·잃은 땅. 성향은 가중치 (dynasty.js warMotive)
    if (warsOf(f.id).length || f.commandery || f.stab <= 30 || f.regionsN > adminCap(f) + 2) return;
    const M = BAL.gentry ? warMotive(f) : { p: f.personality === 'military' ? 0.1 : 0, why: 'base' }; if (!M.p) return;
    const cand = neighborsOf(f.id).map(n => {
      const r = rel(f.id, n), o = G.factions[n];
      if (r.alliance || r.marriage || r.vassal || r.tribute || r.truce > G.year || r.op > 30) return null;
      if (o.isPlayer && G.turn < 12) return null; // 초반 유예
      const weak = weakNeighbor(o), claim = f.claims && owned(n).some(x => f.claims[x.id] && G.year - f.claims[x.id] < 100);
      const pr = powerRatio(f.id, n);
      if (pr < (weak ? 0.9 : claim ? 1.1 : 1.3)) return null;
      const rich = BAL.economy && o.stock.wealth > ECO.richAt;   // 많이 쌓은 이웃은 약탈 목표
      return { n, s: pr + (weak ? 1 : 0) + (claim ? 1 : 0) + (rich ? 0.5 : 0) - (r.op > 10 ? 0.5 : 0), why: claim ? 'claim' : weak ? 'opportunity' : rich && M.why === 'base' ? 'plunder' : M.why };
    }).filter(Boolean).sort((a, b) => b.s - a.s);
    if (!cand.length) return;
    const bonus = cand[0].why === 'claim' ? 0.06 : cand[0].why === 'opportunity' ? 0.08 : cand[0].why === 'plunder' ? 0.03 : 0;
    if (rnd() < M.p + bonus) { f.warCause = cand[0].why; doDiplo(f.id, cand[0].n, 'war'); }
  },
  moveArmies(f, exile) {
    const enemies = new Set(warsOf(f.id));
    // 열세면 복속 취락에 병력을 요청한다
    if (enemies.size && rnd() < 0.4) {
      const mine = armiesOf(f.id).reduce((s, a) => s + armyStrength(a), 0), foe = Math.max(...[...enemies].map(e => armiesOf(e).reduce((s, a) => s + armyStrength(a), 0)));
      if (mine < foe) for (const r of subjects(f.id)) if ((r.op[f.id] || 0) >= 20 && rnd() < 0.5) subjectLevy(f.id, r.id);
    }
    // 작전 계획: 여러 군대를 집결지에 모은 뒤 한 목표를 함께 친다
    const camp = enemies.size ? planCampaign(f, enemies) : (f.camp = null);
    const inCamp = new Set(camp ? camp.ids : []);
    if (camp) runCampaign(f, camp);
    const myArmies = armiesOf(f.id);
    for (const a of myArmies) {
      if (!G.armies[a.id] || inCamp.has(a.id)) continue;
      { const sg = typeof siegeAt === 'function' && siegeAt(a.loc); if (sg && sg.aFid === f.id) continue; }   // 포위 중인 군대는 진영을 지킨다 (battlefx.js)
      if (a.order && a.order.type !== 'defend' && rnd() < 0.7) continue;
      const str = armyStrength(a);
      // 1) 위협받는 자기 취락 방어
      const threatened = owned(f.id).filter(r => GEO.adj[r.id].concat(r.id).some(n => armiesAt(n).some(b => enemies.has(b.fid))));
      // 2) 공격 목표
      let best = null, bestScore = -1;
      const consider = (rid, bonus) => {
        if (targetBlock(f.id, rid)) return;
        const p = findPath(f.id, a.loc, rid); if (!p || p.cost > 7) return;
        const def = localDefense(f.id, rid);
        if (str < def * 1.3) return;
        const r = G.regions[rid];
        const ek = ctlOf(r) && ctlOf(r) !== f.id ? strategicKeys(ctlOf(r))[rid] : null;   // 적의 필수 방어지 = 돌파 목표
        const score = bonus + (r.pop / 1000) - p.cost * 0.8 + (G.factions[ctlOf(r)] && G.factions[ctlOf(r)].capital === rid ? 3 : 0) + (ek ? Math.min(6, ek.score) * 0.8 : 0) + (typeof aiNatBonus === 'function' ? aiNatBonus(f.id, rid) : 0);   // 자연국경: 열린 접경을 줄이는 칸
        if (score > bestScore) { bestScore = score; best = rid; }
      };
      if (enemies.size || exile) {
        for (const r of regionList()) {
          const c = ctlOf(r);
          if (c && enemies.has(c)) consider(r.id, 4);
          else if (armiesAt(r.id).some(b => enemies.has(b.fid))) consider(r.id, 3);
          else if (exile && !r.wild && !c) consider(r.id, 5);
        }
      } else if (!f.commandery && (f.personality === 'military' || (f.personality === 'econ' && rnd() < 0.3)) && f.stab > 40 && f.regionsN < adminCap(f) && rnd() < 0.1) {
        const d = distFrom(f.id, 1);
        for (const r of regionList()) if (!r.wild && !ctlOf(r) && d[r.id] === 1 && (r.op[f.id] || 0) < 20 && !protectorOf(r)) consider(r.id, 1);
      }
      if (threatened.length && !best) {
        const sk = strategicKeys(f.id), val = x => (sk[x.id] ? sk[x.id].score : 0) * 1.5 - findPathCost(f.id, a.loc, x.id);
        const t = threatened.sort((x, y) => val(y) - val(x))[0];
        if (!(a.order && a.order.type === 'defend' && a.order.target === t.id)) issueOrder(a.id, 'defend', t.id);
        continue;
      }
      // AI도 플레이어와 같은 명령 체계를 쓴다: 진격(기동형 지휘관은 우회), 방어
      if (best) { if (!(a.order && a.order.target === best)) issueOrder(a.id, cmdOf(a) && cmdOf(a).pers === 'mob' ? 'detour' : 'advance', best); continue; }
      if (a.order && a.order.type === 'retreat') continue;
      // 3) 할 일이 없으면 필수 방어지를 지킨다: 전쟁 중이면 관문, 아니면 중심지
      const sk = strategicKeys(f.id);
      const gates = Object.keys(sk).filter(k => sk[k].why.some(w => w.k === 'gate') && sk[k].must && G.regions[k].owner === f.id)
        .filter(k => !armiesOf(f.id).some(b => b.id !== a.id && b.order && b.order.type === 'defend' && b.order.target === k));
      const post = enemies.size && gates.length ? gates.sort((x, y) => sk[y].score - sk[x].score)[0] : f.capital;
      if (post && !(a.order && a.order.type === 'defend' && a.order.target === post)) issueOrder(a.id, 'defend', post);
    }
    // 같은 곳의 군대 합치기
    const seen = {};
    for (const a of armiesOf(f.id)) { if (a.path.length || a.levyOf || a.fight) continue; if (seen[a.loc]) mergeArmies(seen[a.loc]); else seen[a.loc] = a.id; }
  },
};
// ---------- 작전 계획 (M1) ----------
// 혼자서는 칠 수 없는 목표를 여러 군대가 함께 친다: 목표 앞 아군 땅(집결지)에 모였다가 전력의 70% 이상이 모이면 함께 진격한다.
const sumStr = arr => arr.reduce((s, a) => s + armyStrength(a), 0);
function planCampaign(f, enemies) {
  let c = f.camp;
  if (c) c.ids = c.ids.filter(id => G.armies[id] && G.armies[id].fid === f.id);
  const ok = c && c.ids.length && G.regions[c.target] && !targetBlock(f.id, c.target) && enemies.has(ctlOf(G.regions[c.target])) && G.year - c.since < 6;
  if (ok) return c;
  f.camp = null;
  const free = armiesOf(f.id).filter(a => !a.fight && armySize(a) >= 200 && !(a.order && a.order.type === 'retreat'));
  if (free.length < 2) return null;
  let best = null;
  for (const r of regionList()) {
    const owner = ctlOf(r); if (!owner || !enemies.has(owner) || targetBlock(f.id, r.id)) continue;
    const def = localDefense(f.id, r.id);
    const near = free.map(a => ({ a, d: findPathCost(f.id, a.loc, r.id) })).filter(x => x.d <= 8).sort((x, y) => x.d - y.d);
    if (near.length < 2 || near.some(x => armyStrength(x.a) >= def * 1.3)) continue;   // 혼자 칠 수 있으면 군대별 판단에 맡긴다
    const mem = []; let s = 0;
    for (const x of near) { mem.push(x); s += armyStrength(x.a); if (s >= def * 1.6 && mem.length >= 2) break; }
    if (s < def * 1.4) continue;
    const ek = strategicKeys(owner)[r.id];
    const score = r.pop / 1000 + (G.factions[owner].capital === r.id ? 3 : 0) + (ek ? Math.min(6, ek.score) * 0.8 : 0) + (typeof aiNatBonus === 'function' ? aiNatBonus(f.id, r.id) : 0) - mem.reduce((t, x) => t + x.d, 0) / mem.length * 0.5;
    if (!best || score > best.score) best = { r, mem, score };
  }
  if (!best) return null;
  const lead = best.mem.slice().sort((x, y) => armyStrength(y.a) - armyStrength(x.a))[0].a;
  const p = findPath(f.id, lead.loc, best.r.id);
  let rally = lead.loc;
  if (p) for (const x of p.path) { const cc = ctlOf(G.regions[x]); if (cc === f.id || (cc && rel(f.id, cc).alliance)) rally = x; else break; }
  return (f.camp = { target: best.r.id, rally, ids: best.mem.map(x => x.a.id), since: G.year, go: false });
}
function runCampaign(f, c) {
  const mem = c.ids.map(id => G.armies[id]).filter(Boolean), def = localDefense(f.id, c.target);
  const near = mem.filter(a => a.loc === c.rally || GEO.adj[c.rally].includes(a.loc));
  if (!c.go && sumStr(near) >= def * 1.3 && sumStr(near) >= sumStr(mem) * 0.7) c.go = true;
  if (c.go && sumStr(mem) < def) { f.camp = null; return; }   // 전력이 꺾였다: 작전 포기
  for (const a of mem) {
    if (a.fight || (a.order && a.order.type === 'retreat')) continue;
    if (c.go) { if (!(a.order && (a.order.type === 'advance' || a.order.type === 'detour') && a.order.target === c.target)) issueOrder(a.id, 'advance', c.target); }
    else if (!(a.order && a.order.type === 'defend' && a.order.target === c.rally)) issueOrder(a.id, 'defend', c.rally);
  }
}
function findPathCost(fid, from, to) { const p = findPath(fid, from, to); return p ? p.cost : 99; }

// 플레이어가 AI 제안에 응답
function answerPending(p, yes) {
  const f = G.factions[p.from];
  if (!f || !f.alive) return;
  const r = rel(p.from, G.player);
  if (!yes) {
    r.op -= p.act === 'demandTribute' ? 10 : 5;
    log(`${f.name}의 ${DIPLO[p.act].name} 제안을 거절했다.`, 'info');
    if (p.act === 'demandTribute' && !r.war && r.truce <= G.year && rnd() < (f.personality === 'military' ? 0.6 : 0.3)) {
      f.influence += DIPLO.war.inf; doDiplo(p.from, G.player, 'war');
    }
    return;
  }
  if (p.act === 'peace' && !r.war) return;
  if (p.act === 'peace' && p.terms) return wgConclude(p.from, G.player, p.terms);
  applyDiplo(p.from, G.player, p.act);
}
function pendingText(p) {
  const f = G.factions[p.from];
  const t = {
    trade: `${f.name}이(가) 교역 협정을 제안해 왔습니다. 양측 모두 매년 재화를 얻습니다.`,
    alliance: `${f.name}이(가) 동맹을 제안해 왔습니다. 동맹의 땅은 군대가 지나갈 수 있습니다.`,
    marriage: `${f.name}이(가) 지배층 간의 혼인을 제안해 왔습니다. 관계가 크게 좋아집니다.`,
    demandTribute: `${f.name}이(가) 조공을 요구합니다! 수락하면 매년 재화 15%와 식량 일부를 바칩니다. 거절하면 전쟁이 날 수 있습니다.`,
    vassalize: `${f.name}이(가) 우리를 속국으로 삼겠다고 합니다. 수락하면 독자적인 국가 선포가 어려워집니다.`,
    peace: `${f.name}이(가) 휴전을 제안해 왔습니다. (5년간 전쟁 불가)`,
    seal: `${f.name}이(가) 우리 수장에게 한(漢)의 관직과 도장(인수)을 내리겠다고 합니다. 받으면 위신과 외래 문물이 오르고 낙랑과 교역이 열립니다. 다만 군현의 질서 아래 들어간다는 뜻이기도 합니다.`,
  }[p.act];
  if (p.act === 'peace' && p.terms) return wgPendingText(p);
  if (p.salt && p.act === 'demandTribute') return `${f.name}이(가) 물고기와 소금을 바치라고 요구합니다 (어염 공납). 수락하면 매년 재화 15%와 식량 일부를 바칩니다. 거절하면 전쟁이 날 수 있습니다.`;
  return t || `${f.name}의 제안: ${DIPLO[p.act].name}`;
}

// ---------- 이벤트 (선택지) ----------
const allMod = (f, n, v, y) => addMod(f, n, v, y);
const EVENT_DEFS = [
  { id: 'harvest', title: '풍년', w: f => 1.2 * (1 - droughtShare(f)), text: r => `${r.name}에 풍년이 들었다. 곳간이 넘친다.`,
    opts: [{ l: '곡식을 비축한다', d: '식량 +30', fx: f => { f.stock.food += 30; } },
      { l: '잔치를 열어 하늘에 감사한다', d: '식량 +12, 안정도 +5 (2년), 영향력 +5', fx: f => { f.stock.food += 12; allMod(f, '풍년 잔치', 5, 2); f.influence += 5; } }] },
  { id: 'famine', title: '흉년', w: f => 0.5 + 2.5 * droughtShare(f), region: f => pick(droughtRegions(f).length ? droughtRegions(f) : owned(f.id)), text: r => `가뭄으로 ${r.name}의 작황이 좋지 않다. 백성들이 굶주린다.`,
    opts: [{ l: '창고를 열어 구휼한다', d: '식량 -25, 안정도 +3 (2년)', fx: f => { f.stock.food -= 25; allMod(f, '흉년 구휼', 3, 2); } },
      { l: '그대로 둔다', d: '인구 -4%, 안정도 -8 (3년)', fx: (f, r) => { r.pop *= 0.96; allMod(f, '흉년 방치', -8, 3); } }] },
  { id: 'migrants', title: '유이민 유입', w: () => 0.8, text: r => `북쪽에서 전란을 피해 온 유이민 무리가 ${r.name}에 정착을 청한다.`,
    opts: [{ l: '받아들인다', d: '인구 +700, 문화 +0.2, 안정도 -3 (2년)', fx: (f, r) => { r.pop += 700; r.culture += 0.2; allMod(f, '유이민 갈등', -3, 2); } },
      { l: '돌려보낸다', d: '변화 없음', fx: () => {} }] },
  { id: 'plague', title: '전염병', w: f => 0.5 + f.pop / 40000, text: r => `${r.name}에 역병이 돌기 시작했다.`,
    opts: [{ l: '마을을 격리한다', d: '재화 -10, 인구 -2%', fx: (f, r) => { f.stock.wealth -= 10; r.pop *= 0.98; } },
      { l: '천군을 불러 제사를 지낸다', d: '식량 -10, 인구 -6%, 문화 +0.3', fx: (f, r) => { f.stock.food -= 10; r.pop *= 0.94; r.culture += 0.3; } }] },
  { id: 'ironTech', title: '이방의 장인', w: f => hasTech(f, 'iron') ? 0.3 : 0.8, text: () => '낙랑 땅에서 온 장인이 단단한 쇠를 다루는 비법을 안다고 한다.',
    opts: [{ l: '장인을 초빙한다', d: '재화 -15, 연구 +12', fx: f => { f.stock.wealth -= 15; f.research.prog += 12; } },
      { l: '관심 없다', d: '변화 없음', fx: () => {} }] },
  { id: 'tradeRoute', title: '교역로 개척', w: () => 0.6, text: r => `상인들이 ${r.name}을(를) 거쳐 가는 새 교역로를 열자고 청한다.`,
    opts: [{ l: '상단을 지원한다', d: '재화 -12, 지역 상업 +0.4', fx: (f, r) => { f.stock.wealth -= 12; r.commerce += 0.4; } },
      { l: '거절한다', d: '변화 없음', fx: () => {} }] },
  { id: 'leader', title: '인재의 등장', w: () => 0.6, text: r => `${r.name}에서 용맹과 지혜를 겸비한 인물이 이름을 떨치고 있다.`,
    opts: [{ l: '장수로 중용한다', d: '뛰어난 지휘관 등장, 보병 150명 합류', fx: (f, r) => { const g = newChar(f.id, 3); const a = armiesAt(r.id, f.id)[0]; if (a) { assignCmd(a, g); a.units.inf += 150; } else createArmy(f.id, r.id, { inf: 150 }, g); log(`지휘관 ${cmdText(g)}이(가) 군을 이끈다.`, 'good'); } },
      { l: '유력자로 대우한다', d: '유력자 충성도 +10, 영향력 +10', fx: f => { f.elite += 10; f.influence += 10; } }] },
  { id: 'elites', title: '유력자 간의 다툼', w: f => owned(f.id).length > 1 ? 0.6 : 0.2, text: r => `${r.name}의 유력 가문들이 땅과 물길을 두고 다툰다.`,
    opts: [{ l: '중재한다', d: '재화 -10, 충성도 +6', fx: f => { f.stock.wealth -= 10; f.elite += 6; } },
      { l: '강한 쪽 편을 든다', d: '충성도 -6, 영향력 +6', fx: f => { f.elite -= 6; f.influence += 6; } }] },
  { id: 'rebellion', title: '지역 반란', w: f => f.stab < 35 && owned(f.id).some(r => r.id !== f.capital && r.integ < 60) ? 2.5 : 0,
    region: f => owned(f.id).filter(r => r.id !== f.capital && r.integ < 60).sort((a, b) => a.integ - b.integ)[0],
    text: r => `통합되지 않은 ${r.name}의 토착 세력이 들고 일어났다!`,
    opts: [{ l: '무력으로 진압한다', d: '인구 -5%, 통합 +20, 충성도 -5', fx: (f, r) => { r.pop *= 0.95; r.integ = Math.min(100, r.integ + 20); f.elite -= 5; } },
      { l: '토착 세력과 협상한다', d: '재화 -20, 통합 +10, 안정도 +3 (2년)', fx: (f, r) => { f.stock.wealth -= 20; r.integ += 10; allMod(f, '반란 협상', 3, 2); } },
      { l: '방치한다', d: '이 취락이 독립할 수 있다', fx: (f, r) => { if (rnd() < 0.6) { r.owner = null; r.integ = 0; r.garrison = r.pop * 0.07; r.op[f.id] = -40; r.infl[f.id] = 20; log(`🔥 ${r.name}이(가) 떨어져 나가 독립 취락이 되었다!`, 'bad'); } else allMod(f, '반란 방치', -5, 2); } }] },
  { id: 'raid', title: '외적의 침입', w: f => owned(f.id).some(r => r.coastal || REG[r.id].lat > 40.3) ? 0.7 : 0, region: f => pick(owned(f.id).filter(r => r.coastal || REG[r.id].lat > 40.3)),
    text: r => r.coastal ? `왜(倭)의 해적선이 ${r.name} 앞바다에 나타났다!` : `말갈 기병이 ${r.name}을(를) 노리고 남하한다!`,
    opts: [{ l: '맞서 싸운다', d: '수비대·주둔군으로 막는다 (약하면 피해)', fx: (f, r) => { const raid = 150 + G.turn * 4; const def = settlementDefense(r) + armiesAt(r.id, f.id).reduce((s, a) => s + armyStrength(a), 0); if (def > raid) { r.garrison *= 0.8; f.influence += 8; f.prestige += 3; log('외적을 물리쳤다! 영향력 +8', 'good'); } else { r.pop *= 0.93; f.stock.food -= 15; allMod(f, '약탈 피해', -6, 2); log('외적에게 약탈당했다.', 'bad'); } } },
      { l: '재물을 주어 돌려보낸다', d: '재화 -20', fx: f => { f.stock.wealth -= 20; } }] },
  { id: 'agriTech', title: '새로운 농법', w: () => 0.6, text: () => '쇠스랑과 보습을 쓰는 새 농법이 전해졌다.',
    opts: [{ l: '널리 보급한다', d: '재화 -15, 모든 직할지 농업 +0.15', fx: f => { f.stock.wealth -= 15; owned(f.id).forEach(x => x.agri += 0.15); } },
      { l: '전통 농법을 지킨다', d: '안정도 +2 (2년)', fx: f => allMod(f, '전통 존중', 2, 2) }] },
  { id: 'festival', title: '제천 행사', w: () => 0.7, text: () => '10월, 하늘에 제사를 올리는 시기가 다가왔다. 백성들이 며칠 밤낮 노래하고 춤추기를 기다린다.',
    opts: [{ l: '성대하게 치른다', d: '식량 -15, 중심지 문화 +0.4, 영향력 +8', fx: f => { f.stock.food -= 15; if (f.capital) G.regions[f.capital].culture += 0.4; f.influence += 8; } },
      { l: '간소하게 치른다', d: '안정도 +2 (2년)', fx: f => allMod(f, '제천 행사', 2, 2) }] },
  { id: 'popBoom', title: '인구 증가', w: f => f.last.netFood > 5 ? 0.6 : 0, text: r => `${r.name}의 마을마다 아이 울음소리가 끊이지 않는다.`,
    opts: [{ l: '새 마을을 일군다', d: '인구 +5%, 목재 -8', fx: (f, r) => { r.pop *= 1.05; f.stock.wood -= 8; } },
      { l: '좋은 일이다', d: '인구 +2%', fx: (f, r) => { r.pop *= 1.02; } }] },
];
// 가뭄·메마름이 든 직할지 (물은 한 해 앞서 정해지므로 지도에서 미리 보인다 → 흉년이 예고된 위기가 된다)
function droughtRegions(f) { return owned(f.id).filter(r => ['drought', 'dry'].includes(waterKind(waterOf(r)))); }
function droughtShare(f) { const rs = owned(f.id); return rs.length ? droughtRegions(f).reduce((s, r) => s + (waterKind(waterOf(r)) === 'drought' ? 1 : 0.5), 0) / rs.length : 0; }
// AI의 사건 선택: 형편(식량·재화·안정도)을 먼저 보고, 성향으로 기운다 [가설]
function aiEventChoice(f, E, r) {
  const P = f.personality, W = f.stock.wealth, Fd = f.stock.food, cons = (f.last && f.last.cons) || 1;
  const foodOk = Fd > 30 + cons * 0.3;
  switch (E.id) {
    case 'harvest': return Fd < ((f.last && f.last.storage) || 100) * 0.5 ? 0 : f.stab < 60 || P === 'diplo' ? 1 : 0;
    case 'famine': return foodOk ? 0 : 1;
    case 'migrants': return f.stab > 50 ? 0 : 1;
    case 'plague': return W >= 15 ? 0 : 1;
    case 'ironTech': return W >= 30 ? 0 : 1;
    case 'tradeRoute': return W >= (P === 'econ' ? 20 : 45) ? 0 : 1;
    case 'leader': return P === 'military' || warsOf(f.id).length ? 0 : 1;
    case 'elites': return P === 'military' || W < 20 ? 1 : 0;
    case 'rebellion': { if (W >= 30 && P !== 'military') return 1; if (rnd() < 0.1) return 2; return 0; }
    case 'raid': { const raid = 150 + G.turn * 4, def = settlementDefense(r) + armiesAt(r.id, f.id).reduce((s, a) => s + armyStrength(a), 0); return def > raid || W < 25 ? 0 : 1; }
    case 'agriTech': return W >= 20 ? 0 : 1;
    case 'festival': return Fd > 40 && P === 'diplo' ? 0 : 1;
    case 'popBoom': return f.stock.wood >= 10 ? 0 : 1;
    case 'warlord': return 0;   // 대신 맡은 AI는 나라를 옮기지 않는다
  }
  { const n = northEventChoice(f, E); if (n != null) return n; } // 북방 사건 (north.js)
  return Math.floor(rnd() * E.opts.length);
}
// 사건 정의: 장수의 요구는 그때그때 만든다 (command.js)
const eventDef = ev => ev.id === 'demand' ? demandEvent(ev) : ev.id === 'warlord' ? warlordEvent(ev) : EVENT_DEFS.find(e => e.id === ev.id);
const EVENTS = {
  // 모든 살아 있는 세력이 같은 확률로 사건을 겪는다. 플레이어는 선택창으로, AI는 aiEventChoice로 고른다.
  roll() {
    for (const f of Object.values(G.factions)) {
      if (!f.alive || !owned(f.id).length || (!BAL.events && f.id !== G.player) || rnd() > 0.45) continue;
      const ws = EVENT_DEFS.map(e => Math.max(0, e.w(f)));
      let x = rnd() * ws.reduce((a, b) => a + b, 0);
      for (let i = 0; i < ws.length; i++) {
        x -= ws[i];
        if (x > 0) continue;
        const E = EVENT_DEFS[i], r = E.region ? E.region(f) : pick(owned(f.id));
        if (!r) break;
        if (f.id === G.player) G.events.push({ id: E.id, rid: r.id });
        else this.apply(f, E, r, aiEventChoice(f, E, r));
        break;
      }
    }
  },
  apply(f, E, r, optIdx) {
    const wasOwner = r.owner;
    LOG_MUTE++;
    try { E.opts[optIdx].fx(f, r); } finally { LOG_MUTE--; }
    f.elite = clamp(f.elite, 0, 100);
    if (E.id === 'rebellion' && wasOwner === f.id && r.owner !== f.id) annalSecede(r, f.id, '토착 세력이 들고일어났다');
    if (E.id === 'rebellion' && wasOwner === f.id && r.owner !== f.id) log(`🔥 ${r.name}의 토착 세력이 ${f.name}에 맞서 일어나 독립 취락이 되었다.`, 'info');
    else if (E.id === 'rebellion' && GEO.adj[r.id].some(n => ctlOf(G.regions[n]) === G.player)) log(`${f.name}의 ${r.name}에서 반란이 일어났다 (${E.opts[optIdx].l}).`, 'info');
  },
  resolve(ev, optIdx) {
    const E = eventDef(ev), f = G.factions[G.player], r = G.regions[ev.rid];
    if (!E || !r || (ev.id !== 'demand' && ev.id !== 'warlord' && r.owner !== G.player)) return;
    E.opts[optIdx].fx(f, r);
    f.elite = clamp(f.elite, 0, 100);
    log(`📜 ${E.title}: ${E.opts[optIdx].l}`, 'info', null, 'event');
  },
};
