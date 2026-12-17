// ===== 나라의 걸음: 한 해 결산 · 성장 기록 · 이정표 · 버팀 =====
// 규칙에는 손대지 않는다. 플레이어 나라의 한 해 전후를 비교해 '무엇이 자랐고, 무엇이 위태로운가'를 기록한다.
// 저장: f.hist(해마다 숫자 몇 개), f.miles(이정표), G.yearCard(지난 한 해 결산). 없으면 새로 만든다 (이전 저장과 호환)

// 겨울을 몇 달 버틸 수 있나: 비축 식량 ÷ 한 해 먹는 양 × 12
function reserveMonths(f) {
  const t = f.last || {}, use = (t.cons || 0) + (t.armyFood || 0);
  if (use <= 0) return 99;
  return Math.max(0, f.stock.food / use * 12);
}
function reserveKind(m) { return m < 3 ? 'danger' : m < 6 ? 'tight' : 'safe'; }
const RESERVE_NAME = { danger: '위태', tight: '빠듯', safe: '넉넉' };

function nationSnap(f) {
  const regs = owned(f.id);
  return {
    y: G.year, pop: totalPop(f), direct: regs.length, subs: subjects(f.id).length, food: f.stock.food, troops: f.troops || 0, stab: f.stab,
    stage: f.stage, isState: !!f.isState, techs: [...f.techs], trad: Object.keys((f.civ && f.civ.trad) || {}), res: Object.keys((f.civ && f.civ.res) || {}), famine: !!f.famine,
    regs: Object.fromEntries(regs.map(r => [r.id, { b: Object.assign({}, r.b), vil: (r.vil || []).map(v => v.name) }])),
    subIds: subjects(f.id).map(r => r.id),
  };
}

// 이정표: 처음 한 번만 기록한다
const MILESTONES = [
  ...[5000, 10000, 20000, 50000, 100000].map(n => ({ k: 'pop' + n, icon: '👪', t: `백성 ${fmt(n)}명`, ok: (f, s) => s.pop >= n })),
  ...[3, 5, 10, 20].map(n => ({ k: 'land' + n, icon: '🗺', t: `다스리는 취락 ${n}곳`, ok: (f, s) => s.direct + s.subs >= n })),
  { k: 'walls2', icon: '🏯', t: '첫 토성', ok: (f, s) => Object.values(s.regs).some(r => (r.b.walls || 0) >= 2) },
  ...['walls', 'granary', 'market', 'port', 'workshop', 'smelter', 'altar', 'road', 'irrigation'].map(b => ({ k: 'b_' + b, icon: '🏗', t: () => `첫 ${BUILDINGS[b] ? BUILDINGS[b].name : b}`, ok: (f, s) => Object.values(s.regs).some(r => (r.b[b] || 0) >= 1) })),
  { k: 'state', icon: '👑', t: '국가 선포', ok: (f, s) => s.isState },
  { k: 'trad', icon: '📜', t: '첫 전통', ok: (f, s) => s.trad.length > 0 },
  { k: 'tech10', icon: '🔧', t: '기술 10가지', ok: (f, s) => s.techs.length >= 10 },
  ...[50, 100, 200, 300].map(n => ({ k: 'years' + n, icon: '⏳', t: `나라를 이어 온 지 ${n}년`, ok: () => G.turn >= n })),
];

function chronicleYear(before) {
  const f = G.factions[G.player]; if (!f || !f.alive) { G.yearCard = null; return; }
  const after = nationSnap(f);
  const built = [], newVil = [], lostVil = [];
  for (const id in after.regs) {
    const a = after.regs[id], b = before.regs[id], r = G.regions[id];
    if (b) for (const k in a.b) if ((a.b[k] || 0) > (b.b[k] || 0) && BUILDINGS[k]) built.push({ rid: id, k, lv: a.b[k], t: `${r.name} ${BUILDINGS[k].name}${a.b[k] > 1 ? ` ${a.b[k]}단계` : ''}`, icon: BUILDINGS[k].icon });
    for (const v of a.vil) if (!b || !b.vil.includes(v)) newVil.push({ rid: id, t: `${r.name} · ${v}` });
    if (b) for (const v of b.vil) if (!a.vil.includes(v)) lostVil.push({ rid: id, t: `${r.name} · ${v}` });
  }
  const gained = Object.keys(after.regs).filter(id => !before.regs[id]).concat(after.subIds.filter(id => !before.subIds.includes(id) && !before.regs[id]));
  const lost = Object.keys(before.regs).filter(id => !after.regs[id] && !after.subIds.includes(id)).concat(before.subIds.filter(id => !after.subIds.includes(id) && !after.regs[id]));
  const techs = after.techs.filter(t => !before.techs.includes(t)).map(t => TECH_BY[t] ? TECH_BY[t].name : t);
  const ress = (after.res || []).filter(t => !(before.res || []).includes(t)).map(t => typeof RESONANCE !== 'undefined' && RESONANCE[t] ? RESONANCE[t].name : t);
  const trads = after.trad.filter(t => !before.trad.includes(t)).map(t => (typeof TRADITIONS !== 'undefined' && TRADITIONS[t]) ? TRADITIONS[t].name : t);
  const fights = G.battles.filter(b => b.year === before.y && (b.att.fid === f.id || b.def.fid === f.id));
  const wins = fights.filter(b => b.attWin === (b.att.fid === f.id)).length, losses = fights.length - wins;
  const raids = (SEASON_PLAY.snaps || []).reduce((s, sn) => s + (sn.raids || []).filter(id => G.regions[id] && G.regions[id].owner === f.id).length, 0);
  const cap = f.capital && G.regions[f.capital], wk = cap ? waterKind(waterOf(cap)) : 'normal';
  const months = reserveMonths(f), net = f.last.netFood;
  const wars = Object.values(G.factions).filter(o => o.alive && atWar(f.id, o.id)).map(o => o.name);
  // 걱정거리: 백성의 생존을 위협하는 것
  const worries = [];
  if (f.famine) worries.push({ t: '굶주림 — 사람이 줄고 있다', lv: 2 });
  else if (months < 3) worries.push({ t: `식량이 ${Math.round(months)}개월치밖에 없다`, lv: 2 });
  if (!f.famine && net < 0 && f.stock.food > 0) worries.push({ t: `식량이 해마다 ${fmt(-net)}씩 준다 → 약 ${Math.max(1, Math.round(f.stock.food / -net))}년 뒤 바닥`, lv: net * 3 + f.stock.food < 0 ? 2 : 1 });
  if (f.stab < 35) worries.push({ t: `안정도 ${fmt(f.stab)} — 반란과 이탈이 일어날 수 있다`, lv: f.stab < 20 ? 2 : 1 });
  if (wars.length) worries.push({ t: `${wars.join('·')}와(과) 전쟁 중`, lv: 1 });
  const foes = Object.values(G.armies).filter(a => a.fid !== f.id && atWar(a.fid, f.id) && G.regions[a.loc] && ctlOf(G.regions[a.loc]) === f.id);
  if (foes.length) worries.push({ t: `적군이 ${[...new Set(foes.map(a => G.regions[a.loc].name))].join('·')}에 들어와 있다`, lv: 2 });
  if (f.regionsN > adminCap(f)) worries.push({ t: '다스릴 수 있는 것보다 땅이 많다 (통치 한도 초과)', lv: 1 });
  // 한 해의 이름
  const dPop = after.pop - before.pop, growth = before.pop ? dPop / before.pop : 0;
  let name, tone;
  if (f.famine) { name = '굶주린 해'; tone = 'bad'; }
  else if (lost.length || losses > wins + 1) { name = '시련의 해'; tone = 'bad'; }
  else if (after.isState && !before.isState) { name = '나라를 세운 해'; tone = 'great'; }
  else if (after.stage > before.stage) { name = '도약의 해'; tone = 'great'; }
  else if (gained.length || wins > losses) { name = gained.length ? '땅을 넓힌 해' : '이긴 해'; tone = 'good'; }
  else if (raids) { name = '가을걷이를 빼앗긴 해'; tone = 'bad'; }
  else if (wk === 'flood' || wk === 'drought') { const ok = net > 0 && dPop >= 0; name = wk === 'flood' ? (ok ? '큰물을 견딘 해' : '큰물 진 해') : (ok ? '가뭄을 견딘 해' : '가문 해'); tone = ok ? 'calm' : 'warn'; }
  else if (built.length >= 2 || newVil.length) { name = newVil.length ? '새 마을이 선 해' : '일군 해'; tone = 'good'; }
  else if (growth > 0.03 && net > 0) { name = '풍요로운 해'; tone = 'good'; }
  else if (built.length) { name = '일군 해'; tone = 'good'; }
  else if (techs.length) { name = '새 앎을 얻은 해'; tone = 'good'; }
  else if (dPop < 0) { name = '움츠린 해'; tone = 'warn'; }
  else if (growth > 0.01) { name = '자라는 해'; tone = 'calm'; }
  else { name = '평온한 해'; tone = 'calm'; }
  // 이정표
  f.miles = f.miles || []; const have = new Set(f.miles.map(m => m.k)), miles = [];
  for (const M of MILESTONES) if (!have.has(M.k) && M.ok(f, after)) { const m = { k: M.k, y: before.y, icon: M.icon, t: typeof M.t === 'function' ? M.t() : M.t }; f.miles.push(m); miles.push(m); }
  if (before.famine && !f.famine) { const m = { k: 'famine' + before.y, y: before.y, icon: '🌾', t: '굶주림을 이겨냄' }; f.miles.push(m); miles.push(m); }
  if (f.miles.length > 80) f.miles.splice(0, f.miles.length - 80);
  // 해마다 숫자 몇 개 (그래프)
  f.hist = f.hist || [];
  f.hist.push({ y: before.y, pop: after.pop, land: after.direct + after.subs, food: Math.round(f.stock.food), troops: Math.round(after.troops), stab: Math.round(f.stab) });
  if (f.hist.length > 600) f.hist.splice(0, f.hist.length - 600);
  G.yearCard = {
    y: before.y, name, tone, turn: G.turn,
    d: { pop: [after.pop, dPop], land: [after.direct + after.subs, after.direct + after.subs - before.direct - before.subs], troops: [after.troops, after.troops - before.troops], stab: [f.stab, f.stab - before.stab], food: [f.stock.food, net] },
    months, built, newVil, lostVil, gained: gained.map(id => G.regions[id].name), lost: lost.map(id => G.regions[id].name), techs, trads, ress,
    stage: after.stage > before.stage ? STAGES[after.stage].name : null, wins, losses, raids, worries, miles,
    marks: [...new Set(built.map(b => b.rid).concat(newVil.map(v => v.rid)).concat(gained))],
  };
}
