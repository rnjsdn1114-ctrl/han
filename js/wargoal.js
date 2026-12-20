// 전쟁 목적과 강화 협상 (규칙 파일)
// - 전쟁을 걸 때 목적(땅·조공·재물·굴복·기세)을 정하고, 지키는 쪽은 '지켜 내기'나 '되찾기'를 갖는다.
// - 전쟁 점수(-100~100): 차지한 땅 + 이긴 싸움 + 목적을 붙든 햇수 + 상대의 지침. 두 세력의 점수는 서로 부호만 반대.
// - 강화는 조건 묶음(땅 할양·반환·배상·조공·속국·위신)으로 맺는다. 조건마다 점수 값이 있고,
//   받는 쪽은 '조건 값 ≤ 제안자 점수 + 받는 쪽의 여유(지침·불안·오래 끈 전쟁)'일 때 받아들인다.
// - 강화가 끝나면 목적을 이룬 쪽은 위신·안정을 얻고, 목적 없이 끝낸 공격자는 명분을 잃는다. 내준 땅에는 되찾을 명분이 남는다.
// 상태: G.rel[k].wg = { goal: {fid: {k, rid}}, orig: {rid: 원래 주인}, bat: {fid: 점수}, tick: {fid: 점수}, paid: {fid: 재화} }
// 끄기: WG.on = false (예전처럼 휴전만)

const WG = { on: true, pick: null,   // pick: 플레이어가 고른 다음 전쟁의 목적 (UI가 넣고 선포 때 쓴다)
  batMax: 40, tickMax: 20, wearyDiv: 5, wearyMax: 10 };   // [가설]
const WAR_GOALS = {
  land:      { name: '땅 차지', icon: '🏴', desc: '정한 땅을 빼앗는다. 강화 때 그 땅을 받으면 이룬다.', atk: true },
  tribute:   { name: '조공 받기', icon: '🪙', desc: '상대를 조공국으로 만든다.', atk: true },
  plunder:   { name: '재물 약탈', icon: '💰', desc: '배상을 받아 낸다.', atk: true },
  subjugate: { name: '굴복시키기', icon: '⛓', desc: '상대를 속국으로 만든다. 큰 승리가 있어야 한다.', atk: true },
  humble:    { name: '기세 꺾기', icon: '🗡', desc: '싸움에서 이겨 위신을 빼앗는다. 점수 20 이상으로 끝내면 이룬다.', atk: true },
  defend:    { name: '지켜 내기', icon: '🛡', desc: '땅을 하나도 잃지 않고 상대의 목적을 막는다. 버틸수록 점수가 쌓인다.' },
  reclaim:   { name: '잃은 땅 되찾기', icon: '⚑', desc: '예전에 잃은 우리 땅을 되찾는다.' },
};
// 강화 조건: ben = 얻는 쪽, by = 내주는 쪽
const PEACE_TERMS = {
  cede:    { name: '땅 할양', icon: '🏴' },
  ret:     { name: '점령지 반환', icon: '↩' },
  gold:    { name: '배상', icon: '💰' },
  tribute: { name: '조공', icon: '🪙' },
  vassal:  { name: '속국', icon: '⛓' },
  humble:  { name: '위신', icon: '🗡' },
};

function wgOf(a, b) {
  const r = rel(a, b);
  if (!r.wg) r.wg = { goal: {}, orig: {}, bat: {}, tick: {}, paid: {} };
  const w = r.wg; for (const f of [a, b]) if (!w.goal[f]) w.goal[f] = { k: 'defend' };
  return w;
}
const wgOther = (a, b, x) => x === a ? b : a;
const wgWorth = r => Math.round(8 + Math.min(18, r.pop / 500) + (Object.values(G.factions).some(f => f.alive && f.capital === r.id) ? 15 : 0) + 4 * bl(r, 'walls'));
function wgHeld(a, b) { const w = wgOf(a, b); return Object.keys(w.orig).filter(rid => w.orig[rid] === b && G.regions[rid] && G.regions[rid].owner === a); }
// 공격자의 '땅 차지' 목표: 오래된 연고 > 우리 땅과 붙은 상대 칸 가운데 값진 곳
function wgPickTarget(a, b) {
  const fa = G.factions[a], mine = new Set(owned(a).map(x => x.id));
  const cand = owned(b).filter(x => x.id !== G.factions[b].capital || owned(b).length > 2).filter(x => GEO.adj[x.id].some(n => mine.has(n)) || (fa.claims && fa.claims[x.id]));
  const cap = G.factions[b].capital, val = x => (fa.claims && fa.claims[x.id] ? 30 : 0) + wgWorth(x) - (x.id === cap ? 25 : 0);   // 도읍은 웬만하면 노리지 않는다
  cand.sort((x, y) => val(y) - val(x));
  return cand[0] ? cand[0].id : null;
}
// AI의 전쟁 동기(f.warCause)를 목적으로
function wgGoalFor(a, b) {
  const fa = G.factions[a];
  if (fa.isPlayer && WG.pick) { const g = WG.pick; WG.pick = null; return g.k === 'land' ? { k: 'land', rid: g.rid && G.regions[g.rid].owner === b ? g.rid : wgPickTarget(a, b) } : { k: g.k }; }
  const why = fa.warCause, ratio = powerRatio(a, b);
  const land = () => { const rid = wgPickTarget(a, b); return rid ? { k: 'land', rid } : { k: 'humble' }; };
  if (why === 'claim' || why === 'warlord') return land();
  if (why === 'plunder') return { k: 'plunder' };
  if (why === 'opportunity') return ratio > 2.5 && !G.factions[b].commandery ? { k: 'subjugate' } : land();
  if (ratio > 2 && !G.factions[b].commandery && !rel(a, b).tribute && rnd() < 0.4) return { k: 'tribute' };
  return rnd() < 0.75 ? land() : { k: 'humble' };
}
// declareWar 에서 부른다
function wgOnWar(a, b) {
  if (!WG.on) return;
  const r = rel(a, b); r.wg = null; const w = wgOf(a, b);
  w.goal[a] = wgGoalFor(a, b);
  const fb = G.factions[b], lost = fb.claims && owned(a).filter(x => fb.claims[x.id] && G.year - fb.claims[x.id] < 100).sort((x, y) => wgWorth(y) - wgWorth(x))[0];
  w.goal[b] = lost ? { k: 'reclaim', rid: lost.id } : { k: 'defend' };
}
// occupy 에서 부른다: 처음 빼앗긴 칸의 원래 주인을 적어 둔다 (되찾으면 지운다)
function wgOccupy(r, fid, prev) {
  if (!WG.on || !prev || !G.factions[prev] || !atWar(fid, prev)) return;
  const w = wgOf(fid, prev);
  if (w.orig[r.id] === fid) delete w.orig[r.id]; else if (!w.orig[r.id]) w.orig[r.id] = prev;
}
// recordBattle 에서 부른다: 이긴 쪽이 상대 손실만큼 점수를 얻는다
function wgBattle(rep) {
  if (!WG.on || !rep || !rep.att || !rep.def) return;
  const a = rep.att.fid, d = rep.def.fid; if (!a || !d || !G.factions[a] || !G.factions[d] || !atWar(a, d)) return;
  const w = wgOf(a, d), win = rep.attWin ? a : d, loss = rep.attWin ? rep.lossD : rep.lossA;
  w.bat[win] = (w.bat[win] || 0) + Math.min(12, 1 + (loss || 0) / 200);
}
function wgGoalMet(a, b, x) {
  const g = wgOf(a, b).goal[x], y = wgOther(a, b, x), r = rel(a, b);
  switch (g.k) {
    case 'land': case 'reclaim': return !!g.rid && G.regions[g.rid] && G.regions[g.rid].owner === x;
    case 'tribute': return r.tribute === y || r.vassal === y;
    case 'subjugate': return r.vassal === y;
    case 'plunder': return (wgOf(a, b).paid[x] || 0) >= 20;
    case 'humble': return wgScore(x, y) >= 20;
    case 'defend': return wgHeld(y, x).length === 0 && (wgOf(a, b).goal[y].k === 'defend' || !wgGoalMet(a, b, y));
  }
  return false;
}
// 전쟁 점수: x 쪽에서 본 값 (-100~100). parts는 화면용 내역
function wgParts(x, y) {
  const w = wgOf(x, y), fx_ = G.factions[x], fy = G.factions[y];
  const land = wgHeld(x, y).reduce((s, rid) => s + wgWorth(G.regions[rid]), 0) - wgHeld(y, x).reduce((s, rid) => s + wgWorth(G.regions[rid]), 0);
  const bat = clamp((w.bat[x] || 0) - (w.bat[y] || 0), -WG.batMax, WG.batMax);
  const tick = (w.tick[x] || 0) - (w.tick[y] || 0);
  const weary = clamp(((fy.warWeary || 0) - (fx_.warWeary || 0)) / WG.wearyDiv, -WG.wearyMax, WG.wearyMax);
  return { land, bat, tick, weary };
}
function wgScore(x, y) { const p = wgParts(x, y); return Math.round(clamp(p.land + p.bat + p.tick + p.weary, -100, 100)); }
// 받는 쪽(x)이 얼마나 양보할 마음이 있는가
function wgSlack(x, y) {
  const f = G.factions[x], r = rel(x, y), yrs = G.year - (r.warStart || G.year);
  return Math.round((f.warWeary || 0) / 4 + (f.stab < 30 ? 10 : 0) + Math.max(0, yrs - 5) * 3 + (f.famine ? 8 : 0) + (wgGoalMet(x, y, x) ? 8 : 0));
}
// 해마다: 목적을 붙든 쪽의 점수가 쌓인다 (game_turn.js endTurn, AI 앞)
function warGoalYear() {
  if (!WG.on) return;
  for (const k in G.rel) {
    const r = G.rel[k]; if (!r.war) continue;
    const [a, b] = k.split('|'); if (!G.factions[a] || !G.factions[b] || !G.factions[a].alive || !G.factions[b].alive) continue;
    const w = wgOf(a, b);
    for (const x of [a, b]) {
      const y = wgOther(a, b, x), g = w.goal[x];
      let add = 0;
      if ((g.k === 'land' || g.k === 'reclaim') && wgGoalMet(a, b, x)) add = 3;
      else if (g.k === 'defend' && wgGoalMet(a, b, x)) add = 1.5;
      else if (g.k === 'land' && g.rid && G.regions[g.rid].owner !== y && G.regions[g.rid].owner !== x) g.rid = wgPickTarget(x, y);   // 목표가 남의 손에 넘어갔으면 다시 고른다
      w.tick[x] = Math.min(WG.tickMax, (w.tick[x] || 0) + add);
    }
  }
}

// ---------- 강화 조건 ----------
function wgTermCost(t) {
  const fb = G.factions[t.by];
  switch (t.k) {
    case 'cede': case 'ret': return wgWorth(G.regions[t.rid]);
    case 'gold': return Math.round(4 + t.n / 3);
    case 'tribute': return 35;
    case 'vassal': return 75 + Math.round(Math.min(25, fb.regionsN * 2));
    case 'humble': return 8;
  }
  return 0;
}
// ben 이 by 에게서 받을 수 있는 조건들
function wgTermsFor(ben, by) {
  const out = [], fb = G.factions[by], r = rel(ben, by), mine = new Set(owned(ben).map(x => x.id));
  const byRegs = owned(by);
  for (const rid of wgHeld(by, ben)) out.push({ k: 'ret', ben, by, rid });   // 빼앗긴 우리 땅 돌려받기
  const held = new Set(wgHeld(by, ben));
  for (const x of byRegs) if (!held.has(x.id) && byRegs.length > 1 && GEO.adj[x.id].some(n => mine.has(n))) out.push({ k: 'cede', ben, by, rid: x.id });
  const n = Math.round(Math.min(80, (fb.stock.wealth || 0) * 0.5)); if (n >= 10) out.push({ k: 'gold', ben, by, n });
  const free = !fb.commandery && !overlordOf(by) && !G.factions[ben].commandery;
  if (free && r.tribute !== by && !vassalsOf(by).length) out.push({ k: 'tribute', ben, by });
  if (free && !vassalsOf(by).length && G.factions[ben].stage >= 2) out.push({ k: 'vassal', ben, by });
  out.push({ k: 'humble', ben, by });
  out.forEach(t => t.c = wgTermCost(t));
  return out;
}
const wgKey = t => `${t.k}:${t.ben}:${t.rid || ''}`;
// 묶음의 값: from 쪽에서 본 순이익. 강화하면 점령지는 그대로 남으므로(돌려주는 조건이 없으면) 그 값도 센다
function wgValue(terms, from, to) {
  const back = new Set(terms.filter(t => t.k === 'ret').map(t => t.rid));
  const keep = (x, y) => wgHeld(x, y).filter(rid => !back.has(rid)).reduce((s, rid) => s + wgWorth(G.regions[rid]), 0);
  return terms.reduce((s, t) => s + (t.k === 'ret' ? 0 : t.ben === from ? t.c : -t.c), 0) + keep(from, to) - keep(to, from);
}
const wgLimit = (from, to) => wgScore(from, to) + wgSlack(to, from);   // to 가 받아들일 수 있는 값의 한도
// to 가 from 의 제안을 받아들이는가
function wgAccepts(from, to, terms) {
  if (terms.some(t => t.k === 'vassal' && t.by === to) && wgScore(from, to) < 60) return false;   // 속국은 크게 졌을 때만
  if (G.year - rel(from, to).warStart >= 10 && wgValue(terms, from, to) <= wgValue([], from, to)) return true;   // 오래 끈 전쟁: 덤 없는 강화는 받는다
  return wgValue(terms, from, to) <= wgLimit(from, to);
}
// from 이 낼 강화안: 한도 L 안에서 from 이 얻을 것을 고르고, 한도를 넘으면 to 가 원하는 것을 내준다. 목적에 맞는 조건 먼저
function wgBuild(from, to, L) {
  const pri = (ben, by) => { const g = wgOf(from, to).goal[ben];
    return t => (t.k === 'ret' ? 100 : 0) + ((g.k === 'land' || g.k === 'reclaim') && t.rid === g.rid ? 90 : 0) + (g.k === 'tribute' && t.k === 'tribute' ? 80 : 0) + (g.k === 'subjugate' && t.k === 'vassal' ? 80 : 0)
      + (g.k === 'plunder' && t.k === 'gold' ? 80 : 0) + (g.k === 'humble' && t.k === 'humble' ? 80 : 0) + (t.k === 'cede' ? 20 + t.c : t.k === 'gold' ? 15 : t.k === 'humble' ? 5 : 0); };
  const out = [], clash = t => (t.k === 'vassal' && out.some(o => o.k === 'tribute')) || (t.k === 'tribute' && out.some(o => o.k === 'vassal'));
  if (wgValue([], from, to) <= L) {
    const p = pri(from, to);
    for (const t of wgTermsFor(from, to).filter(t => t.k !== 'ret').sort((x, y) => p(y) - p(x))) {
      if (clash(t) || (t.k === 'vassal' && wgScore(from, to) < 60)) continue;
      out.push(t); if (wgValue(out, from, to) > L) out.pop();
    }
  } else {
    const p = pri(to, from);
    for (const t of wgTermsFor(to, from).filter(t => t.k !== 'vassal').sort((x, y) => p(y) - p(x))) {
      if (wgValue(out, from, to) <= L) break;
      if (!clash(t)) out.push(t);
    }
  }
  return out;
}
function wgDescribe(t) {
  const fb = G.factions[t.by], fa = G.factions[t.ben];
  switch (t.k) {
    case 'cede': return `${fb.name} → ${fa.name}: ${rName(t.rid)} 할양`;
    case 'ret': return `${fb.name} → ${fa.name}: ${rName(t.rid)} 반환`;
    case 'gold': return `${fb.name} → ${fa.name}: 배상 재화 ${t.n}`;
    case 'tribute': return `${fb.name}이(가) ${fa.name}의 조공국이 된다`;
    case 'vassal': return `${fb.name}이(가) ${fa.name}의 속국이 된다`;
    case 'humble': return `${fb.name}이(가) 고개를 숙인다 (위신 ${fa.name}에게)`;
  }
  return t.k;
}
function wgMoveRegion(r, to, from) {
  claim(to, r.id, 25); r.queue = [];
  const fl = G.factions[from]; (fl.claims = fl.claims || {})[r.id] = G.year;    // 내준 땅에는 되찾을 명분이 남는다
  if (typeof civConquest === 'function') civConquest(r, to, from);
  for (const x of armiesOf(from)) if (x.loc === r.id && fl.capital) { x.loc = fl.capital; x.path = []; x.dest = null; }
  if (fl.capital === r.id) relocateCapital(fl, r.name);
}
// 강화를 맺는다: 조건을 실행하고, 목적을 따지고, 전쟁을 끝낸다
function wgConclude(from, to, terms) {
  const a = from, b = to, w = wgOf(a, b), r = rel(a, b);
  terms = terms.filter(t => G.factions[t.by] && G.factions[t.ben]);
  const after = [];
  for (const t of terms) {
    const fb = G.factions[t.by], fa = G.factions[t.ben];
    if ((t.k === 'cede' || t.k === 'ret') && G.regions[t.rid].owner === t.by) { wgMoveRegion(G.regions[t.rid], t.ben, t.by); if (t.k === 'ret') delete w.orig[t.rid]; }
    if (t.k === 'gold') { const n = Math.min(t.n, fb.stock.wealth || 0); fb.stock.wealth -= n; fa.stock.wealth += n; w.paid[t.ben] = (w.paid[t.ben] || 0) + n; }
    if (t.k === 'humble') { fa.prestige += 10; fb.prestige = Math.max(0, fb.prestige - 10); }
    if (t.k === 'tribute' || t.k === 'vassal') after.push(t);
  }
  const how = terms.length ? (terms.some(t => t.k === 'vassal') ? '항복' : `강화(${terms.map(t => PEACE_TERMS[t.k].name).filter((x, i, s) => s.indexOf(x) === i).join('·')})`) : '현상 유지 강화';
  // 목적은 조건을 실행한 뒤, 종속 관계는 휴전 뒤에 정해지므로 미리 셈한다
  const met = {}; for (const x of [a, b]) { const g = w.goal[x]; met[x] = wgGoalMet(a, b, x) || (g.k === 'tribute' && after.some(t => t.ben === x)) || (g.k === 'subjugate' && after.some(t => t.ben === x && t.k === 'vassal')); }
  G.peaceHow = how; makePeace(a, b); G.peaceHow = null;
  for (const t of after) { if (t.k === 'vassal') r.vassal = t.by; r.tribute = t.by; r.since = G.year; r.op = Math.max(r.op, 10); }
  r.truce = G.year + 5 + Math.round(terms.reduce((s, t) => s + t.c, 0) / 25);   // 무거운 조약일수록 휴전이 길다
  for (const x of [a, b]) {
    const f = G.factions[x], g = w.goal[x], G_ = WAR_GOALS[g.k];
    if (met[x]) { f.prestige += 8; addMod(f, `전쟁 목적 달성 (${G_.name})`, 5, 4); f.elite += 3; }
    else if (G_.atk) { f.prestige = Math.max(0, f.prestige - 5); addMod(f, `명분 없는 전쟁 (${G_.name} 실패)`, -6, 4); f.elite -= 3; }
  }
  const fa = G.factions[a], fb = G.factions[b];
  const text = `${fa.name}과(와) ${fb.name}이(가) ${how}을(를) 맺었다.${terms.length ? ' ' + terms.map(wgDescribe).join(' / ') + '.' : ''}`;
  if (typeof annal === 'function') annal('diplo', { f: [a, b], r: terms.filter(t => t.rid).map(t => t.rid), t: text + ` 목적: ${[a, b].map(x => `${G.factions[x].name} ${WAR_GOALS[w.goal[x].k].name} ${met[x] ? '이룸' : '못 이룸'}`).join(', ')}.`, w: 2 });
  log(`🕊 ${text}`, isPlayerRel(a, b) ? (met[G.player] ? 'good' : 'info') : 'info', a);
  r.wg = null;
  return { ok: true, msg: text };
}
// from 이 to 에게 강화를 제안한다. AI 끼리는 바로 답하고, 플레이어에게는 G.pending 으로 묻는다
function wgPropose(from, to, terms) {
  const fa = G.factions[from], fb = G.factions[to];
  if (!atWar(from, to)) return { ok: false, msg: '전쟁 중이 아님' };
  if (fb.isPlayer) { if (!G.pending.some(p => p.from === from)) G.pending.push({ from, act: 'peace', terms }); return { ok: true, msg: '제안을 보냈다' }; }
  if (fa.influence < DIPLO.peace.inf) return { ok: false, msg: `영향력 ${DIPLO.peace.inf} 필요` };
  fa.influence -= DIPLO.peace.inf;
  if (!wgAccepts(from, to, terms)) { if (fa.isPlayer) log(`${fb.name}이(가) 강화 조건을 거절했다.`, 'info'); return { ok: false, msg: `${fb.name}이(가) 조건을 거절했다.`, refused: true }; }
  return wgConclude(from, to, terms);
}
// AI: 한 해에 한 번 전쟁마다 강화를 따진다 (ai.js AI.war)
function wgAIThink(f, e) {
  const r = rel(f.id, e), s = wgScore(f.id, e), yrs = G.year - r.warStart, fe = G.factions[e];
  const goalMet = wgGoalMet(f.id, e, f.id), losing = s < -10 || f.warWeary > 50 || f.stab < 30 || f.regionsN > adminCap(f) + 2;
  if (!(goalMet || losing || yrs > 4 || s >= 50)) return;
  if (rnd() > (goalMet || s >= 50 ? 0.5 : 0.35)) return;
  // 플레이어에게는 점수만큼, AI 에게는 상대의 여유 절반까지 얹어 요구한다
  const L = s >= 0 ? s + (fe.isPlayer ? 0 : Math.round(wgSlack(e, f.id) * 0.5)) : wgLimit(f.id, e);
  wgPropose(f.id, e, wgBuild(f.id, e, L));
}
function wgPendingText(p) {
  const f = G.factions[p.from], s = wgScore(G.player, p.from);
  return `${f.name}이(가) 강화를 제안해 왔습니다. ${p.terms.length ? '조건: ' + p.terms.map(wgDescribe).join(' / ') : '조건 없이 지금 쥔 땅대로 끝내자고 합니다.'} (지금 전쟁 점수: 우리 ${s > 0 ? '+' : ''}${s})`;
}
