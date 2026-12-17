// ===== 연대기 (역사의 기록과 인과) =====
// 규칙이 실제로 일으킨 변화만 적는다. 무작위로 지어낸 사건은 없다. 모든 항목은 그 순간의 게임 상태에서 나온다.
// 항목마다 '까닭'(c: 앞선 항목의 번호)을 단다. 까닭은 같은 세력·같은 칸·같은 수계에서 실제로 앞서 일어난 기록 가운데
// 규칙상 이 변화를 밀어 준 것만 고른다 (예: 큰물 → 그 수계의 기근 → 그 칸에서 떠난 이주 → 새 취락 → 맹주 → 소국).
// 플레이어만이 아니라 모든 세력과 독립 취락을 적는다. 저장: G.annals (없으면 새로 만든다, 옛 저장 호환).
//
// 항목: { id, y, k(종류), f:[세력], r:[칸], t(문장), c:[까닭 id], w(무게 1~3), d(자료), p:[인물] }
// 무게 1 = 작은 일(오래되면 지운다), 2 = 나라의 일, 3 = 나라의 탄생·분열·멸망 같은 큰 일 (지우지 않는다)

const ANNAL_KINDS = {
  water: { icon: '🌊', name: '자연', cat: 'land' }, famine: { icon: '🌾', name: '기근', cat: 'land' },
  migrate: { icon: '🚶', name: '이주', cat: 'people' }, found: { icon: '🏘', name: '새 취락', cat: 'people' }, abandon: { icon: '🏚', name: '버려진 취락', cat: 'people' },
  chief: { icon: '🚩', name: '맹주', cat: 'polity' }, union: { icon: '🤝', name: '통합', cat: 'polity' }, polity: { icon: '🛖', name: '소국 형성', cat: 'polity' },
  stage: { icon: '⬆', name: '정치 발전', cat: 'polity' }, state: { icon: '👑', name: '건국', cat: 'polity' }, split: { icon: '💔', name: '분열', cat: 'polity' },
  fall: { icon: '⚱', name: '멸망', cat: 'polity' }, secede: { icon: '🔓', name: '이탈', cat: 'polity' }, decline: { icon: '📉', name: '쇠퇴', cat: 'polity' }, rise: { icon: '📈', name: '융성', cat: 'polity' },
  war: { icon: '⚔', name: '전쟁', cat: 'war' }, battle: { icon: '🗡', name: '전투', cat: 'war' }, conquest: { icon: '🏴', name: '점령', cat: 'war' }, peace: { icon: '🕊', name: '전쟁의 끝', cat: 'war' },
  ruler: { icon: '🧑‍⚖️', name: '인물', cat: 'people' }, law: { icon: '⚖', name: '법과 제도', cat: 'inst' }, cult: { icon: '⛩', name: '신앙', cat: 'inst' },
  trad: { icon: '📜', name: '전통', cat: 'inst' }, path: { icon: '🧭', name: '나라의 성격', cat: 'inst' }, tech: { icon: '🔧', name: '기술', cat: 'inst' }, techloss: { icon: '🕳', name: '잊힌 기술', cat: 'inst' },
  conflict: { icon: '🔥', name: '사회 갈등', cat: 'society' }, demand: { icon: '📣', name: '사회의 요구', cat: 'society' }, diplo: { icon: '🕊', name: '외교', cat: 'war' }, north: { icon: '🏯', name: '중원과 군현', cat: 'war' },
};
const ANNAL_CATS = { all: '전체', polity: '정치체', war: '전쟁', society: '사회', inst: '제도·문화', people: '사람·취락', land: '땅과 물' };
const ANNAL_MAX = 3200, ANNAL_KEEP_YEARS = 80;
let ANNAL_MUTE = 0;

function annalsOf() { if (!G.annals) G.annals = { n: 1, list: [] }; return G.annals; }
const arr = v => v == null ? [] : Array.isArray(v) ? v.filter(x => x != null) : [v];
// 기록한다. 반환: 항목 번호 (다른 항목의 까닭으로 쓴다)
function annal(k, o) {
  if (ANNAL_MUTE || !G) return null;
  const A = annalsOf(), id = A.n++;
  const e = { id, y: G.year, k, f: arr(o.f), r: arr(o.r), t: o.t, c: [...new Set(arr(o.c))].filter(x => x && x !== id), w: o.w || 1 };
  if (o.d) e.d = o.d;
  if (o.p) e.p = arr(o.p);
  A.list.push(e);
  if (A.list.length > ANNAL_MAX) annalPrune();
  return id;
}
// 오래된 작은 일은 지운다. 다른 항목의 까닭으로 쓰인 것은 남긴다
function annalPrune() {
  const A = annalsOf(), used = new Set();
  for (const e of A.list) for (const c of e.c) used.add(c);
  const cut = G.year - ANNAL_KEEP_YEARS;
  A.list = A.list.filter(e => e.w >= 2 || e.y >= cut || used.has(e.id));
  if (A.list.length > ANNAL_MAX) { const n = A.list.length - ANNAL_MAX * 0.9; let k = 0; A.list = A.list.filter(e => e.w >= 3 || used.has(e.id) || k++ >= n); }
}
function annalById(id) { const L = annalsOf().list; let lo = 0, hi = L.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m].id === id) return L[m]; if (L[m].id < id) lo = m + 1; else hi = m - 1; } return null; }
// 최근 기록에서 찾는다 (새것부터). back: 몇 해 전까지
function annalFind(pred, back = 30) {
  const L = annalsOf().list, y0 = G.year - back;
  for (let i = L.length - 1; i >= 0; i--) { const e = L[i]; if (e.y < y0) break; if (pred(e)) return e; }
  return null;
}
const aHas = (e, key, v) => e[key].includes(v);
// 세력의 최근 기록 (종류 목록)
function lastOf(fid, kinds, back = 30) { return annalFind(e => kinds.includes(e.k) && aHas(e, 'f', fid), back); }
function lastAt(rid, kinds, back = 30) { return annalFind(e => kinds.includes(e.k) && aHas(e, 'r', rid), back); }
const idOf = e => e ? e.id : null;
const fName = fid => G.factions[fid] ? G.factions[fid].name : '?';
const rName = rid => G.regions[rid] ? G.regions[rid].name : '?';
const sName = r => (r.polity || r.name);

// ---------- 땅과 물 ----------
// 큰물·가뭄이 사람이 사는 칸에 닥쳤을 때 (nature.js waterYear 에서)
function annalWater(kind, key) {
  const rs = regionList().filter(r => !r.wild && waterKey(r) === key); if (!rs.length) return;
  const fs = [...new Set(rs.map(ctlOf).filter(Boolean))];
  const id = annal('water', { f: fs, r: rs.map(r => r.id), t: `${kind === 'flood' ? '큰물' : '가뭄'}: ${key} 수계 (${rs.slice(0, 4).map(r => r.name).join('·')}${rs.length > 4 ? ' 등' : ''})`, w: 1, d: { kind, key } });
  if (typeof afterWater === 'function') afterWater(kind, rs, id); // 천재와 왕의 책임 (aftermath.js)
}
// 사람이 떠난 까닭: 그 칸의 최근 큰물·가뭄·기근·전쟁, 없으면 인구 압력
function pushCause(r) {
  const fid = ctlOf(r);
  return idOf(lastAt(r.id, ['water', 'conquest', 'battle'], 6) || (fid && lastOf(fid, ['famine'], 6)));
}

// ---------- 한 해의 끝: 상태 변화로 읽는 기록 ----------
// 기근의 시작과 끝, 인구의 큰 흐름(10년 단위 융성·쇠퇴)
function annalsYear() {
  for (const f of Object.values(G.factions)) {
    if (!f.alive) continue;
    const m = f.amem || (f.amem = { famine: false, pop: [] });
    if (f.famine && !m.famine) {
      const regs = owned(f.id), wet = regs.map(r => lastAt(r.id, ['water'], 2)).find(Boolean), war = warsOf(f.id).length ? lastOf(f.id, ['war'], 15) : null;
      const why = wet ? `${wet.d && wet.d.kind === 'flood' ? '큰물' : '가뭄'}로 거둔 것이 줄었다` : war ? '전쟁에 사람과 곡식이 들어갔다' : (f.last.cons || 0) > (f.last.food || 0) * 0.95 ? '사람이 땅이 먹일 수 있는 것보다 늘었다' : '곡식이 모자랐다';
      m.famineId = annal('famine', { f: f.id, r: f.capital, t: `${f.name}에 기근이 들었다 — ${why}.`, c: [idOf(wet), idOf(war)], w: 2 });
    } else if (!f.famine && m.famine && m.famineId) annal('famine', { f: f.id, t: `${f.name}이(가) 기근을 넘겼다.`, c: [m.famineId], w: 1 });
    m.famine = !!f.famine;
    if (G.turn % 10 === 0) {
      const p = totalPop(f); m.pop.push([G.year, p, controlled(f.id).length]); if (m.pop.length > 4) m.pop.shift();
      if (m.pop.length >= 3) {
        const [y0, p0, n0] = m.pop[m.pop.length - 3];
        if (p < p0 * 0.8 && !m.down) {
          const cs = [lastOf(f.id, ['split'], 25), lastOf(f.id, ['famine'], 20), lastOf(f.id, ['conquest', 'peace'], 20), lastOf(f.id, ['conflict', 'secede'], 20), lastOf(f.id, ['ruler'], 20)].filter(Boolean);
          annal('decline', { f: f.id, r: f.capital, t: `${f.name}이(가) 기울었다: ${yearStr(y0)}부터 20년 사이 백성 ${fmt(p0)} → ${fmt(p)}, 다스리는 곳 ${n0} → ${controlled(f.id).length}. ${cs.length ? '까닭: ' + cs.map(e => ANNAL_KINDS[e.k].name).join('·') : ''}`, c: cs.map(idOf), w: 2 });
          m.down = true; m.up = false;
        } else if (p > p0 * 1.5 && p > 8000 && !m.up) {
          const cs = [lastOf(f.id, ['union', 'polity'], 25), lastOf(f.id, ['conquest'], 25), lastOf(f.id, ['tech'], 25), lastOf(f.id, ['law', 'stage', 'state'], 25)].filter(Boolean);
          annal('rise', { f: f.id, r: f.capital, t: `${f.name}이(가) 크게 자랐다: 20년 사이 백성 ${fmt(p0)} → ${fmt(p)}, 다스리는 곳 ${n0} → ${controlled(f.id).length}.`, c: cs.map(idOf), w: 2 });
          m.up = true; m.down = false;
        } else if (p >= p0 * 0.95 && p <= p0 * 1.2) { m.up = false; m.down = false; }
      }
    }
  }
  if (typeof aftermathYear === 'function') aftermathYear(); // 재건·제의의 중심지 (aftermath.js)
  if (G.turn % 10 === 0) annalPrune();
}

// ---------- 전쟁의 배경과 뒤끝 ----------
const WAR_WHY = {
  gentry: '자리를 달라는 호족들의 불만을 바깥으로 돌리려', coh: '흐트러진 결속을 외적 앞에서 다시 모으려', opportunity: '이웃의 약해진 틈을 노려',
  claim: '잃은 옛 땅을 되찾으려', plunder: '이웃이 쌓은 재물을 노려', base: '세력을 넓히려', player: '우두머리의 결단으로', warlord: '장수가 스스로 군대를 이끌고', other: '',
};
function warKey(a, b) { return relKey(a, b); }
function annalWarStart(a, b) {
  const fa = G.factions[a], fb = G.factions[b]; if (!fa || !fb) return;
  const why = fa.isPlayer ? 'player' : (fa.warCause || 'other'), cs = [];
  if (why === 'opportunity') cs.push(lastOf(b, ['ruler', 'split', 'famine', 'conflict', 'decline'], 8));
  if (why === 'claim') cs.push(annalFind(e => (e.k === 'split' || e.k === 'conquest') && aHas(e, 'f', a) && aHas(e, 'f', b), 100));
  if (why === 'gentry') cs.push(lastOf(a, ['conflict', 'demand'], 10));
  if (why === 'coh') cs.push(lastOf(a, ['ruler', 'decline'], 15));
  const prev = annalFind(e => e.k === 'peace' && aHas(e, 'f', a) && aHas(e, 'f', b), 60);
  if (prev) cs.push(prev);
  const ctx = [];
  const ra = rel(a, b);
  if (fb.power > fa.power * 1.3) ctx.push(`${fb.name}이(가) 더 강했지만`);
  if (prev) ctx.push(`${yearStr(prev.y)}의 싸움 뒤 다시`);
  const W = (G.wars = G.wars || {});
  const id = annal('war', { f: [a, b], r: [fa.capital, fb.capital], t: `${fa.name}이(가) ${WAR_WHY[why] ? WAR_WHY[why] + ' ' : ''}${ctx.join(', ')}${ctx.length ? ' ' : ''}${fb.name}에 전쟁을 걸었다.`, c: cs.filter(Boolean).map(idOf), w: 2, d: { why, pa: Math.round(fa.power), pb: Math.round(fb.power), op: Math.round(ra.op) } });
  W[warKey(a, b)] = { id, y: G.year, a, b, why, battles: 0, dead: 0, took: { [a]: [], [b]: [] }, pop0: { [a]: totalPop(fa), [b]: totalPop(fb) }, cap0: { [a]: (fa.civ && fa.civ.captives) || 0, [b]: (fb.civ && fb.civ.captives) || 0 }, coh0: { [a]: fa.coh, [b]: fb.coh }, gen: {} };
}
function warRecOf(a, b) { return G.wars && G.wars[warKey(a, b)]; }
function annalBattle(rep) {
  const a = rep.att.fid, b = rep.def.fid, W = b && warRecOf(a, b);
  const dead = (rep.lossA || 0) + (rep.lossD || 0);
  if (W) { W.battles++; W.dead += dead; const g = rep.attWin ? rep.att.general : rep.def.general; if (g) W.gen[g] = (W.gen[g] || 0) + 1; }
  if (dead < 1500 && !rep.occupied && !rep.siegeStart) return;
  const win = rep.attWin ? rep.att : rep.def, lose = rep.attWin ? rep.def : rep.att;
  annal('battle', { f: [a, b].filter(Boolean), r: rep.rid, t: `${rep.region} 싸움: ${win.name}${win.general ? `(${win.general})` : ''}이(가) ${lose.name}${lose.general ? `(${lose.general})` : ''}을(를) 이겼다. ${typeof battleTale === 'function' && battleTale(rep) ? battleTale(rep) + ' ' : ''}${fmt(dead)}명이 쓰러졌다.`, c: [W && W.id], w: dead >= 3000 ? 2 : 1, p: [win.general, lose.general].filter(Boolean), d: { dead } });
}
function annalConquest(r, fid, prev) {
  const f = G.factions[fid]; if (!f) return;
  const W = prev && warRecOf(fid, prev); if (W) W.took[fid].push(r.id);
  const pf = prev && G.factions[prev], wasCap = pf && pf.capital === r.id;
  if (W && wasCap) (W.capLost = W.capLost || {})[prev] = true;
  const id = annal('conquest', { f: [fid, prev].filter(Boolean), r: r.id, t: `${f.name}이(가) ${pf ? pf.name + '의 ' : '독립 취락 '}${r.name}을(를) 점령했다${wasCap ? ' — 도읍이 떨어졌다' : ''}.`, c: [W ? W.id : idOf(lastAt(r.id, ['battle'], 2))], w: wasCap || !pf ? 2 : 1 });
  if (typeof afterConquest === 'function') afterConquest(r, fid, prev, id); // 끌려간 사람·피란민·무너진 취락 (aftermath.js)
}
// 전쟁이 끝났을 때: 얻고 잃은 땅, 쓰러진 사람, 그 뒤 사회에 남은 것
function annalWarEnd(a, b, how) {
  const W = warRecOf(a, b); if (!W) return;
  delete G.wars[warKey(a, b)];
  const fa = G.factions[W.a], fb = G.factions[W.b]; if (!fa || !fb) return;
  const ta = W.took[W.a].length, tb = W.took[W.b].length, yrs = Math.max(1, G.year - W.y);
  const res = ta > tb ? `${fa.name}이(가) ${W.took[W.a].map(rName).join('·')}을(를) 얻었다` : tb > ta ? `${fb.name}이(가) ${W.took[W.b].map(rName).join('·')}을(를) 얻었다` : '땅의 주인은 바뀌지 않았다';
  const after = [];
  for (const f of [fa, fb]) {
    const cap = ((f.civ && f.civ.captives) || 0) - (W.cap0[f.id] || 0); if (cap > 150) after.push(`${f.name}에 포로 ${fmt(cap)}명이 예속민으로 들어왔다`);
    const dp = totalPop(f) - (W.pop0[f.id] || 0); if (dp < -(W.pop0[f.id] || 1) * 0.1) after.push(`${f.name}의 백성이 ${fmt(-dp)}명 줄었다`);
    const dc = (f.coh || 0) - (W.coh0[f.id] || 0); if (Math.abs(dc) >= 6) after.push(`${f.name}의 결속이 ${dc > 0 ? '단단해졌다' : '느슨해졌다'}`);
    if (f.famine) after.push(`${f.name}은(는) 굶주림 속에 전쟁을 끝냈다`);
  }
  const gens = Object.entries(W.gen).sort((x, y) => y[1] - x[1]).slice(0, 2).map(x => x[0]);
  const pid = annal('peace', { f: [W.a, W.b], r: [...W.took[W.a], ...W.took[W.b]], t: `${fa.name}과(와) ${fb.name}의 ${yrs}년 전쟁이 ${how}(으)로 끝났다. 싸움 ${W.battles}번, ${fmt(W.dead)}명이 쓰러졌고 ${res}.${after.length ? ' 그 뒤: ' + after.join(', ') + '.' : ''}${gens.length ? ` 이름을 떨친 장수: ${gens.join('·')}.` : ''}`, c: [W.id], w: 2, p: gens, d: { yrs, battles: W.battles, dead: W.dead, ta, tb } });
  if (typeof afterWar === 'function') afterWar(W, a, b, how, pid); // 패전의 뒤끝·동원의 피로 (aftermath.js)
}

// ---------- 정치체의 탄생과 변화 ----------
function annalFall(f, why) {
  const cs = [lastOf(f.id, ['conquest'], 10), lastOf(f.id, ['war'], 20), lastOf(f.id, ['decline', 'split'], 40)].filter(Boolean);
  const W = G.wars ? Object.values(G.wars).filter(w => w.a === f.id || w.b === f.id) : [];
  W.forEach(w => annalWarEnd(w.a, w.b, `${f.name}의 멸망`));
  annal('fall', { f: f.id, r: f.capital, t: `${f.name}이(가) 사라졌다 (${why}). ${f.born != null ? `${yearStr(f.born)}에 일어나 ` : ''}${G.year - (f.born != null ? f.born : -100)}년을 이었다.`, c: cs.map(idOf), w: 3 });
}
function annalAbsorb(a, b, n) { // 평화적 병합 (외교 annex)
  annal('union', { f: [a, b], r: G.factions[b] && G.factions[b].capital, t: `${fName(a)}이(가) 속국 ${fName(b)}의 취락 ${n}곳을 평화롭게 병합했다.`, c: [annalFind(e => e.k === 'diplo' && aHas(e, 'f', a) && aHas(e, 'f', b), 80)].map(idOf), w: 3, d: { act: 'absorb' } });
}
// 독립 취락의 통합 (복속·무력 시위·편입·혼인)
function annalUnion(fid, r, act) {
  const f = G.factions[fid];
  const how = { subjugate: '스스로 복속해 왔다', coerce: '무력 시위에 굴복해 복속했다', annex: '직할로 편입되었다', marriage: '유력 가문과 혼인으로 묶였다', tribute: '조공을 바치기로 했다' }[act];
  if (!how) return;
  const cs = [];
  if (act === 'annex') cs.push(lastAt(r.id, ['union'], 60));
  else {
    cs.push(lastAt(r.id, ['chief', 'found'], 60));
    const ti = r.ties[fid] || {};
    if (ti.marriage && act !== 'marriage') cs.push(annalFind(e => e.k === 'union' && aHas(e, 'r', r.id) && e.d && e.d.act === 'marriage', 80));
    if (act === 'subjugate' && r.lead) cs.push(lastAt(r.lead, ['union'], 20));
  }
  const fol = act !== 'marriage' && act !== 'annex' ? followersOf(r) : [];
  annal('union', { f: fid, r: [r.id, ...fol.map(x => x.id)], t: `${sName(r)}(${r.name})이(가) ${f.name}에 ${how}.${fol.length ? ` 그를 따르던 ${fol.map(x => x.name).join('·')}도 ${f.name} 쪽으로 기운다.` : ''}`, c: cs.filter(Boolean).map(idOf), w: act === 'annex' || r.chief != null ? 2 : 1, d: { act } });
}
function annalStage(f, why) {
  const cs = [lastOf(f.id, ['union', 'polity'], 30), lastOf(f.id, ['conquest', 'peace'], 30), lastOf(f.id, ['tech'], 20), lastOf(f.id, ['stage'], 200)].filter(Boolean);
  annal('stage', { f: f.id, r: f.capital, t: `${f.name}이(가) '${STAGES[f.stage].name}'(으)로 올라섰다${why ? ` — ${why}` : ''}.`, c: cs.map(idOf), w: 2, d: { stage: f.stage } });
}
function annalState(f, why) {
  const cs = [lastOf(f.id, ['stage'], 200), lastOf(f.id, ['union', 'polity'], 40), lastOf(f.id, ['peace', 'conquest'], 40), lastOf(f.id, ['law'], 60)].filter(Boolean);
  annal('state', { f: f.id, r: f.capital, t: `${f.oldName || f.name}이(가) 나라 '${f.name}'을(를) 세우고 왕을 칭했다${why ? ` — ${why}` : ''}.`, c: cs.map(idOf), w: 3 });
}
function annalSplit(f, nf, r, why, regs) {
  const cs = [lastOf(f.id, ['ruler'], 4), lastOf(f.id, ['conflict', 'demand'], 15), lastOf(f.id, ['decline', 'famine'], 15)].filter(Boolean);
  annal('split', { f: [f.id, nf.id], r: regs.map(x => x.id), t: `${f.name}에서 ${r.name}의 호족이 ${regs.map(x => x.name).join('·')}을(를) 데리고 떨어져 나가 ${nf.name}을(를) 세웠다 (${why}).`, c: cs.map(idOf), w: 3 });
}
function annalRuler(f, old, S) {
  (f.rulers = f.rulers || []).push({ name: old.name, from: old.since, to: G.year, abil: old.abil, age: old.age });
  if (f.rulers.length > 40) f.rulers.shift();
  const R = f.ruler, dep = f.deposeBy, cs = dep ? [dep] : S > 0.15 ? [lastOf(f.id, ['conflict', 'demand'], 15)] : [];
  annal('ruler', { f: f.id, r: f.capital, p: [old.name, R.name], t: `${f.name}: ${old.name}(재위 ${Math.max(0, G.year - old.since)}년)이(가) ${dep ? `${old.age}세에 쫓겨나고` : `${old.age}세로 죽고`} ${R.name}이(가) 뒤를 이었다${S > 0.5 ? ' — 유력자들이 갈라섰다' : S > 0.15 ? ' — 계승에 불만이 남았다' : ''}.`, c: cs.filter(Boolean).map(idOf), w: S > 0.3 || f.isPlayer ? 2 : 1, d: { s: S } });
}
// 외교: 동맹·혼인·조공·속국 (나라 사이)
function annalDiplo(a, b, act) {
  const T = { alliance: '동맹을 맺었다', marriage: '지배층이 혼인으로 묶였다', demandTribute: `${fName(b)}이(가) ${fName(a)}에 조공을 바치기로 했다`, offerTribute: `${fName(a)}이(가) ${fName(b)}에 스스로 조공을 바쳤다`, vassalize: `${fName(b)}이(가) ${fName(a)}의 속국이 되었다`, surrender: `${fName(b)}이(가) 항복해 ${fName(a)}의 속국이 되었다`, trade: '교역을 텄다' }[act];
  if (!T) return;
  const pair = ['alliance', 'marriage', 'trade'].includes(act);
  const cs = act === 'surrender' ? [warRecOf(a, b) && { id: warRecOf(a, b).id }] : act === 'alliance' ? [annalFind(e => e.k === 'war' && (aHas(e, 'f', a) || aHas(e, 'f', b)), 10)] : [];
  annal('diplo', { f: [a, b], t: pair ? `${fName(a)}과(와) ${fName(b)}이(가) ${T}.` : T + '.', c: cs.filter(Boolean).map(x => x.id), w: act === 'trade' ? 1 : 2, d: { act } });
}

// ---------- 사람과 취락 ----------
function annalMigrate(r, t, n) {
  const c = pushCause(r), fid = ctlOf(r);
  const why = c ? ({ water: '물난리와 가뭄을 피해', conquest: '싸움에 쫓겨', battle: '싸움에 쫓겨', famine: '굶주림을 피해' }[annalById(c).k] || '') : '땅이 비좁아';
  return annal('found', { f: fid, r: [t.id, r.id], t: `${r.name}에서 ${why} 떠난 ${fmt(n)}명이 ${t.name}에 새 마을을 일궜다.`, c: [c], w: 1, d: { from: r.id, n: Math.round(n), how: 'migrate' } });
}
function annalColony(r, fid) {
  annal('found', { f: fid, r: [r.id, r.origin].filter(Boolean), t: `${fName(fid)}이(가) ${r.origin ? rName(r.origin) + '의 사람들을 보내 ' : ''}${r.name}을(를) 개척했다.`, c: [lastOf(fid, ['famine', 'demand'], 10)].map(idOf), w: 1, d: { from: r.origin, how: 'colony' } });
}
function annalAbandon(r, why) {
  annal('abandon', { f: ctlOf(r), r: r.id, t: `${r.name}의 취락이 버려져 다시 빈 땅이 되었다 — ${why}.`, c: [lastAt(r.id, ['conquest', 'battle', 'water'], 10) || (ctlOf(r) && lastOf(ctlOf(r), ['famine'], 10))].map(idOf), w: 1 });
}
function annalChief(r, fol) {
  const cs = [lastAt(r.id, ['found'], 120), annalFind(e => e.k === 'found' && e.r.some(x => fol.includes(x)), 30)].filter(Boolean);
  const ex = Object.entries(r.infl).filter(([k, v]) => v >= 25 && G.factions[k] && G.factions[k].alive).sort((a, b) => b[1] - a[1])[0];
  annal('chief', { r: [r.id, ...fol], f: ex ? ex[0] : null, t: `${sName(r)}(${r.name})이(가) 이웃 ${fol.map(rName).join('·')}을(를) 이끄는 맹주가 되었다${ex ? ` (${fName(ex[0])}의 영향력이 짙어지는 가운데)` : ''}.`, c: cs.map(idOf), w: 1 });
}
function annalSecede(r, fid, why) { annal('secede', { f: fid, r: r.id, t: `${r.name}이(가) ${fName(fid)}에서 떨어져 나갔다 — ${why}.`, c: [lastOf(fid, ['conflict', 'ruler', 'decline', 'famine'], 10)].map(idOf), w: 1 }); }

// ---------- 제도·문화 (civ.js remember 와 함께) ----------
function annalCiv(f, k, title, text, cause) {
  const kk = { law: 'law', cult: 'cult', trad: 'trad', res: 'trad', path: 'path', techloss: 'techloss' }[k]; if (!kk) return null;
  const cs = [cause];
  if (kk === 'trad' || kk === 'path') cs.push(lastOf(f.id, ['law', 'tech', 'peace', 'cult'], 30));
  if (kk === 'techloss') cs.push(lastOf(f.id, ['split', 'decline', 'conquest', 'famine'], 10));
  return annal(kk, { f: f.id, r: f.capital, t: `${f.name} — ${title}. ${text}`, c: cs.filter(Boolean).map(x => typeof x === 'number' ? x : x.id), w: kk === 'path' ? 1 : 2 });
}
const ANNAL_TECH_BIG = { iron: 1, writing: 1, records: 1, admin: 1, smelt: 1, irrig: 1, ship: 1, horse: 1 };
function annalTech(f, id) {
  const T = TECH_BY[id]; if (!T) return;
  const big = ANNAL_TECH_BIG[id];
  const from = contacts(f).find(o => hasTech(o, id));
  const lost = f.techLost && f.techLost[id] != null;
  annal('tech', { f: f.id, t: `${f.name}이(가) ${T.name}을(를) ${lost ? '다시 ' : ''}익혔다${from ? ` (${from.name}에게서 전해진 앎)` : ' (스스로 깨쳤다)'}.`, c: [from ? lastOf(f.id, ['diplo', 'war'], 30) : null].map(idOf), w: big ? 2 : 1 });
}

// ---------- 나라의 역사 (연대기를 읽고 답한다) ----------
// 지어내지 않는다: 모든 문장은 기록(annals)과 지금 상태에서 나오며, 근거 항목 번호를 함께 돌려준다.
function annalsOfFaction(fid) { return annalsOf().list.filter(e => e.f.includes(fid)); }
function chainOf(id, depth = 6) {
  const out = [], seen = new Set(), walk = (x, d) => { const e = annalById(x); if (!e || seen.has(x) || d > depth) return; seen.add(x); for (const c of e.c) walk(c, d + 1); out.push(e); };
  walk(id, 0); return out.sort((a, b) => a.id - b.id);
}
function effectsOf(id) { return annalsOf().list.filter(e => e.c.includes(id)); }
function nationStory(fid) {
  const f = G.factions[fid]; if (!f) return null;
  const L = annalsOfFaction(fid), S = [];
  const first = (ks) => L.find(e => ks.includes(e.k)), all = ks => L.filter(e => ks.includes(e.k));
  const cap = f.capital && G.regions[f.capital];
  // 1. 어떻게 태어났나
  const birth = [];
  const sp = L.find(e => e.k === 'split' && e.f[1] === fid), po = L.find(e => e.k === 'polity' && e.f[0] === fid);
  if (sp) birth.push({ t: `${yearStr(sp.y)}, ${fName(sp.f[0])}에서 떨어져 나와 섰다.`, ref: sp.id });
  else if (po) birth.push({ t: `${yearStr(po.y)}, 독립 취락들이 맹주를 중심으로 뭉쳐 섰다. ${po.t}`, ref: po.id });
  else if (f.commandery) birth.push({ t: '한(漢)이 둔 군현에서 시작했다. [기록]' });
  else if (f.warlord || f.fromGeneral) birth.push({ t: '장수가 군대를 이끌고 자립해 섰다.' });
  else birth.push({ t: `${yearStr(-100)}, ${f.oldName || f.name}의 족장 세력으로 시작했다${f.born != null && f.born > -100 ? '' : ''}.` });
  if (cap) { const fo = cap.origin ? lastAt(cap.id, ['found'], 999) : null; birth.push({ t: `중심지 ${cap.name}: ${cap.founded != null ? `${yearStr(cap.founded)}에 ${cap.origin ? rName(cap.origin) + '에서 온 사람들이 ' : ''}일군 신촌` : '오래된 고촌'}.`, ref: idOf(fo) }); }
  const st = first(['state']); if (st) birth.push({ t: `${yearStr(st.y)}, 나라를 세웠다${f.formPath ? ` — ${FORM_PATHS[f.formPath].name}의 길` : ''}.`, ref: st.id });
  S.push({ q: '이 나라는 어떻게 탄생했는가', a: birth });
  // 2. 기반이 된 취락과 집단
  const base = [];
  const core = owned(fid).filter(r => r.ownSince != null).sort((a, b) => a.ownSince - b.ownSince).slice(0, 4);
  if (core.length) base.push({ t: `가장 오래 다스린 곳: ${core.map(r => `${r.name}(${yearStr(r.ownSince)}부터)`).join(', ')}.` });
  const un = all(['union']).filter(e => e.f[0] === fid);
  if (un.length) base.push({ t: `스스로 들어오거나 묶인 취락 ${un.length}번: ${un.slice(0, 4).map(e => rName(e.r[0])).join('·')}${un.length > 4 ? ' 등' : ''}.`, ref: un[0].id });
  if (f.civ) { const s = f.civ.soc, top = SOC_KEYS.slice().sort((a, b) => s[b] * SOC[b].w - s[a] * SOC[a].w).slice(0, 2); base.push({ t: `목소리가 큰 집단: ${top.map(k => `${SOC[k].name} ${Math.round(s[k] * 100)}%`).join(', ')}. 문화: ${CULTURES[f.civ.court] ? CULTURES[f.civ.court].name : '-'} 중심.` }); }
  S.push({ q: '어떤 취락과 집단이 기반이 되었는가', a: base });
  // 3. 무엇이 성장을 밀었나: 기록의 종류를 세어 가장 많이 밀어 준 것
  const grow = [];
  const cnt = { '통합(복속·편입)': un.length, '정복': all(['conquest']).filter(e => e.f[0] === fid).length, '기술': all(['tech']).length, '교역·외교': all(['diplo']).length, '새 취락·개척': all(['found']).filter(e => e.f[0] === fid).length };
  const ord = Object.entries(cnt).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  if (ord.length) grow.push({ t: `기록에 가장 많이 남은 성장의 길: ${ord.slice(0, 3).map(([k, n]) => `${k} ${n}번`).join(', ')}.` });
  const rise = all(['rise']); rise.slice(-2).forEach(e => grow.push({ t: e.t, ref: e.id }));
  if (f.civ && f.civ.char) grow.push({ t: `나라의 성격: ${PATHS[f.civ.char].name} (${PATHS[f.civ.char].good}).`, ref: idOf(L.filter(e => e.k === 'path').pop()) });
  if (f.basis) { const b = Object.entries(f.basis).sort((a, c) => c[1] - a[1]).slice(0, 2); grow.push({ t: `지금 나라를 묶는 힘: ${b.map(([k, v]) => `${BASIS[k].name} ${Math.round(v * 100)}`).join(', ')}.` }); }
  S.push({ q: '무엇이 성장을 촉진했는가', a: grow });
  // 4. 사회적 갈등과 정치적 선택
  const pol = [];
  all(['law', 'demand', 'conflict', 'split', 'cult', 'aftermath', 'omen']).slice(-6).forEach(e => pol.push({ t: `${yearStr(e.y)} ${ANNAL_KINDS[e.k].icon} ${e.t.replace(f.name + ' — ', '')}`, ref: e.id }));
  const rc = all(['ruler']).filter(e => e.d && e.d.s > 0.3).length; if (rc) pol.push({ t: `흔들린 계승 ${rc}번.` });
  S.push({ q: '어떤 사회적 갈등과 정치적 선택이 있었는가', a: pol });
  // 5. 주변과의 관계
  const nb = [];
  const foes = {}, friends = {};
  for (const e of all(['war', 'peace'])) for (const o of e.f) if (o !== fid && e.k === 'war') foes[o] = (foes[o] || 0) + 1;
  for (const e of all(['diplo'])) for (const o of e.f) if (o !== fid) friends[o] = (friends[o] || 0) + 1;
  const fo = Object.entries(foes).sort((a, b) => b[1] - a[1]).slice(0, 3), fr = Object.entries(friends).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (fo.length) nb.push({ t: `가장 자주 싸운 상대: ${fo.map(([o, n]) => `${fName(o)} ${n}번`).join(', ')}.` });
  if (fr.length) nb.push({ t: `맺은 관계: ${fr.map(([o]) => fName(o)).join(', ')}.` });
  all(['war', 'peace', 'diplo']).slice(-4).forEach(e => nb.push({ t: `${yearStr(e.y)} ${e.t}`, ref: e.id }));
  if (f.alive) { const now = neighborsOf(fid).map(o => { const r = rel(fid, o); return `${fName(o)}(${r.war ? '전쟁' : r.alliance ? '동맹' : r.vassal ? '속국 관계' : r.trade ? '교역' : '호감 ' + Math.round(r.op)})`; }); if (now.length) nb.push({ t: `지금의 이웃: ${now.join(', ')}.` }); }
  S.push({ q: '주변 세력과의 관계는 어떻게 변했는가', a: nb });
  // 6. 지금의 문화와 제도는 어디서 왔나
  const inst = [];
  if (f.civ) {
    const c = f.civ;
    for (const k in c.laws) { if (c.laws[k] === LAW_DEFAULT[k]) continue; const e = L.filter(x => x.k === 'law' && x.t.includes(LAWS[k].opts[c.laws[k]].name)).pop(); inst.push({ t: `${LAWS[k].name}: ${LAWS[k].opts[c.laws[k]].name}${e ? ` — ${yearStr(e.y)}에 자리 잡음` : ''}${e && e.c.length ? ' (까닭이 있음)' : ''}.`, ref: idOf(e) }); }
    for (const k in c.trad) { const e = L.filter(x => x.k === 'trad' && x.t.includes(TRADITIONS[k].name)).pop(); inst.push({ t: `전통 '${TRADITIONS[k].name}': ${TRADITIONS[k].why}.`, ref: idOf(e) }); }
    inst.push({ t: `국가 제례: ${faithName(c.cult)} (믿는 이 ${Math.round((c.faith[c.cult] || 0) * 100)}%).`, ref: idOf(L.filter(x => x.k === 'cult').pop()) });
    if (!inst.length) inst.push({ t: '아직 옛 관습 그대로다.' });
  }
  S.push({ q: '지금의 문화와 제도는 어떤 과정을 거쳐 형성되었는가', a: inst });
  // 인물
  const people = (f.rulers || []).slice(-8).map(R => `${R.name} (${yearStr(R.from)}~${yearStr(R.to)})`);
  if (f.ruler) people.push(`${f.ruler.name} (${yearStr(f.ruler.since)}~, 재위 중)`);
  return { f, sections: S, people, count: L.length };
}
