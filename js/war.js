// ===== HAN 전쟁 체계 (A·B단계): 계절 이동 · 조우 · 지휘관 · 전술 전투 =====
// 나눈 파일(로딩 순서): war.js 지휘관 → war_battle.js 전투 계산 → war_fight.js 여러 계절 전투·조우 → war_orders.js 작전 위임 → war_move.js 계절 이동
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

