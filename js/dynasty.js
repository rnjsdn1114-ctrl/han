// ===== 결속과 우두머리 (밸런스 v2, 2단계) =====
// 권위의 출처를 셋으로 나눈다: 결속(아사비야), 우두머리 개인, 제도. 정치 단계는 권위를 크게 올리지 않는다.
// 번영·오랜 평화·큰 영토가 결속을 갉아먹고, 외적의 위협과 건국기의 기억이 결속을 세운다 [가설: 이븐 할둔·Turchin].
// 수치는 모두 [가설]이며 tools/sim.js 로 조정한다. 새 필드(f.coh, f.ruler)는 처음 필요할 때 만든다(옛 저장 호환).

// 단계별 규칙 스위치: 시뮬레이션에서 하나씩 끄고 켜서 각 규칙의 효과를 따로 잰다 (node tools/sim.js --set cohesion=0)
const BAL = { events: true, cohesion: true, gentry: true, techs: true, economy: true, polity: true, society: true, capacity: true, frontier: true, natborder: true, settle: true, transport: true }; // settle: 안정화(2026-12-20) — 정당성 체감·높은 데서 더 크게 흔들리는 변란 // transport: 교통망(transport.js) // natborder: 자연국경 규칙(natborder.js) // 3차: 형성의 길(polity.js)·사회의 요구(society.js)·수용 능력(techkeep.js)·개척의 조건(game.js)
const COH = {
  start: 72, commandery: 45,
  revert: 0.05,                // 해마다 50 쪽으로 돌아가는 비율
  war: 1.2, invaded: 2.5, win: 1.5, capLost: 12,
  peaceAfter: 20, peace: 0.5,  // 전쟁 없는 해가 이만큼 넘으면 해마다 −
  threat: 0.8,                 // 우리보다 1.3배 넘게 강한 이웃이 있으면 해마다 +
  luxAt: 400, lux: 1 / 600, luxMax: 1.0,
  perRegion: 0.1, overCap: 0.8, foreignShare: 2.5,
  succession: 4,
};
const NAME_R = ['해', '고', '박', '석', '김', '부여', '을', '우', '마', '신'];
const NAME_R2 = ['모', '루', '지', '수', '해', '거', '로', '태', '미', '탈', '라', '정'];

function cohOf(f) { if (f.coh == null) f.coh = f.commandery ? COH.commandery : COH.start; return f.coh; }
function newRuler(f, legit) {
  return { name: pick(NAME_R) + pick(NAME_R2) + (rnd() < 0.5 ? pick(NAME_R2) : ''), abil: clamp(Math.round(rand(2, 9)), 1, 10), age: Math.round(rand(22, 40)), legit: Math.round(legit), since: G.year };
}
function rulerOf(f) { if (!f.ruler) f.ruler = newRuler(f, 60); return f.ruler; }
// 제도: 문자·기록·행정·성문법·중앙 사법·관료. 우두머리 개인에게 덜 기대게 한다 (0~10)
function institutions(f) {
  const c = f.civ || {}, L = c.laws || {};
  return clamp((hasTech(f, 'writing') ? 2 : 0) + (hasTech(f, 'records') ? 2 : 0) + (hasTech(f, 'admin') ? 2 : 0) + (L.code === 'written' ? 2 : 0) + (L.justice === 'central' ? 1 : 0) + Math.min(2, ((c.soc && c.soc.official) || 0) * 60), 0, 10);
}
// 후계자의 정당성: 상속법·제도·나라의 정당성·책봉 여부
function heirLegit(f) {
  const c = f.civ || {}, R = rulerOf(f);
  return clamp((c.laws && c.laws.inherit === 'lineal' ? 55 : 38) + institutions(f) * 2.5 + ((c.legit || 50) - 50) / 3 + (R.heir ? 20 : 0), 0, 100);
}
// 권위 = 우두머리 + 결속 + 제도 (+ 작은 단계 몫). stabilityParts 의 authority 를 대신한다.
function authorityParts(f) {
  const R = rulerOf(f), coh = cohOf(f);
  return {
    ruler: Math.round((R.abil - 5) * 0.8 + (R.legit - 50) / 10),
    coh: Math.round((coh - 50) / 3),
    inst: Math.round(institutions(f) * 0.6),
    stage: Math.round(f.stage * 0.5 + (f.isState ? 2 : 0)),
  };
}
function authorityScore(f, altar) {
  if (!BAL.cohesion) return Math.round(2 + f.stage * 2 + fx(f, 'stab') + (f.isState ? 4 : 0) + Math.min(10, f.prestige * 0.5) + altar); // 예전 공식
  const p = authorityParts(f);
  return Math.round(1 + p.ruler + p.coh + p.inst + p.stage + softStab(fx(f, 'stab')) + Math.min(6, f.prestige * 0.4) + altar);
}

// ===== 재미 조정: 작은 나라도 잔잔하게 굳지 않게 (밸런스 v2 이후) =====
// 문제: 기술·법·제도의 '안정도 +' 효과가 하나하나는 작지만 쌓이면 +10~16이 되어, 작은 나라는 80~90에 굳는다.
// 해법은 수치를 깎는 대신 '이야기의 박자'를 넣는 것이다. 모두 [가설].
//  ① 제도 효과의 체감: 안정도 효과는 처음 6까지는 그대로, 그 위는 절반만 든다 (제도는 겹칠수록 덜 새롭다)
//  ② 늙은 우두머리: 60세가 넘으면 조정이 다음 사람을 보며 술렁인다. 후계자를 세우면 절반. (예고: 나이가 보인다 / 대응: 후계자 책봉 / 다음 장: 계승)
//  ③ 오랜 태평의 해이: 시련 없이 20년이 넘으면 기강이 풀리고, 깊어지면 변란이 터진다. 큰 무덤·새 우두머리는 잠시 늦출 뿐이다.
// 밸런스 다듬기(태평의 박자): 해이는 시련 없이 20년부터 5년마다 1씩, 최대 10. 큰 무덤(6년)·승전(3년)·다툼 끝의 계승(10년)은 셈을 덜 뿐 지우지 못한다.
// 셈을 지우는 것은 시련(적의 침입·안정도 50 아래·변란)뿐이다. 순탄한 계승과 남의 땅을 치는 전쟁은 해이를 막지 못한다. 해이가 깊으면 해마다 변란(정변·민란)이 일어날 수 있다. [가설]
const FUN = { softAt: 6, softK: 0.5, oldAt: 60, oldPer: 3, oldMax: 6, noHeir: 1.5, slackAt: 20, slackPer: 5, slackMax: 10, renewGrace: 10, crisisAt: 50, riotFrom: 2, riotP: 0.03, riotHit: 10, riotHigh: 0.5, riotHighAt: 60, legitAt: 70, legitK: 0.5, riotBoostAt: 70, riotBoostPer: 20, cohCrisisAt: 25, cohCrisisK: 0.02 };
// 큰 무덤·평범한 계승: 기강을 잠시 다잡는다 (쌓인 태평의 셈에서 n년을 덜어 낸다)
function renewSome(f, n = FUN.renewGrace, slackOnly = true) {
  const y = (f.renewY == null ? G.year : f.renewY) + n;
  if (!slackOnly) f.renewY = Math.min(G.year, y);
  else if (calmYears(f) > FUN.slackAt) f.renewY = Math.min(G.year - FUN.slackAt, y);   // 이미 풀린 기강만 다잡는다 (미리 쌓아 둘 수 없다)
}
// 안정화(2026-12-20): 법·전통·제례의 정당성은 70까지는 그대로, 그 위는 절반만 쌓인다 (오래된 권위는 당연해져 덜 빛난다) [가설]
function softLegit(v) { return BAL.settle && v > FUN.legitAt ? FUN.legitAt + (v - FUN.legitAt) * FUN.legitK : v; }
// 안정화: 잘나갈 때 방심한다. 안정도 70 위로 20마다 변란 확률 +100% [가설]
function riotBoost(f) { return BAL.settle ? 1 + Math.max(0, f.stab - FUN.riotBoostAt) / FUN.riotBoostPer : 1; }
// 안정화: 결속이 바닥난 나라는 제도와 정당성이 아무리 두꺼워도 계승 때 갈라선다 (이븐 할둔의 왕조 말기). 결속 25 아래 1마다 +0.02 [가설]
// 예전에는 큰 나라가 결속 7로도 정당성 90·후계자 책봉으로 계승 위기 0을 받아, 패권이 300년 내내 바뀌지 않았다
function cohCrisis(f) { return BAL.settle && BAL.cohesion ? Math.max(0, FUN.cohCrisisAt - cohOf(f)) * FUN.cohCrisisK : 0; }
function softStab(v) { return v > FUN.softAt ? FUN.softAt + (v - FUN.softAt) * FUN.softK : v; }
function ageWorry(f) {
  if (!BAL.cohesion || !f.ruler) return 0;
  const R = f.ruler; if (R.age < FUN.oldAt) return 0;
  const v = Math.min(FUN.oldMax, Math.ceil((R.age - FUN.oldAt + 1) / FUN.oldPer)) * (R.heir ? 1 : FUN.noHeir);
  return Math.round(v);
}
function ageWhy(f) { const R = f.ruler; return !R ? '-' : R.age < FUN.oldAt ? `${R.name} ${R.age}세` : `${R.name} ${R.age}세 · ${R.heir ? '후계자 있음' : '후계자 없음 — 책봉하면 절반'}`; }
// 태평의 햇수: 마지막 시련(적의 침입·안정도 50 아래·변란) 뒤부터 센다. 큰 무덤·승전·다툼 끝의 계승은 몇 해를 덜어 낸다.
// (밸런스 다듬기) 예전에는 전쟁만 나면 셈이 지워져, 남의 땅만 치는 나라는 끝내 해이를 몰랐다.
function calmYears(f) { return f.renewY == null ? 0 : Math.max(0, G.year - f.renewY); }
function slackYears(f) { return Math.max(0, calmYears(f) - FUN.slackAt); }
function slackOf(f) { return BAL.cohesion ? Math.min(FUN.slackMax, Math.floor(slackYears(f) / FUN.slackPer)) : 0; }
function slackWhy(f) { const n = calmYears(f); return n < FUN.slackAt ? `시련 없는 ${n}년 (${FUN.slackAt}년부터 느슨해짐)` : `시련 없는 ${n}년 — 깊어지면 변란이 터진다. 큰 무덤·승전은 잠시 늦출 뿐`; }

// 변란: 오랜 태평에 기강이 풀려 정변·민란이 터진다. 한바탕 흔들린 뒤 기강을 새로 세운다 (예고: 해이 항목 / 대응: 큰 무덤·제사·전쟁 / 다음 장: 낮은 안정도)
function slackRiot(f, sl) {
  // 안정화: 높이 굳은 조정일수록 크게 무너진다 (안정도 60 위로 1마다 +0.5). 예전에는 80대 나라가 변란을 맞아도 70 아래로 내려가지 않았다
  const hit = Math.round(FUN.riotHit + sl + (BAL.settle ? Math.max(0, f.stab - FUN.riotHighAt) * FUN.riotHigh : 0));
  addMod(f, '기강 해이의 변란', -hit, 5);
  f.elite = clamp(f.elite - 8, 0, 100); f.coh = clamp(cohOf(f) - 4, 0, 100); f.renewY = G.year;
  const kind = rnd() < 0.5 ? '조정에서 정변이 일어났다' : '풀린 기강 속에 민란이 일었다';
  if (typeof annal === 'function') annal('conflict', { f: f.id, r: f.capital, t: `${f.name} — 오랜 태평 끝에 ${kind}.`, w: 1 });
  if (f.isPlayer) log(`🔥 오랜 태평 끝에 ${kind}. 안정도 −${hit} (5년), 유력자 충성 −8, 결속 −4. 한바탕 흔들린 뒤 기강을 새로 세운다.`, 'bad', null, 'civ');
}

// 해마다 (endTurn 5c): 결속 변화와 우두머리의 나이·죽음·계승
function dynastyYear(f) {
  if (!f.alive || !BAL.cohesion) return;
  const why = [], add = (v, t) => { if (Math.abs(v) >= 0.05) why.push([t, +v.toFixed(1)]); return v; };
  let d = (50 - cohOf(f)) * COH.revert;
  const wars = warsOf(f.id), regs = owned(f.id);
  if (wars.length) { d += add(COH.war, '전쟁 중: 외적 앞에서 뭉친다'); f.peaceYears = 0; } else f.peaceYears = (f.peaceYears || 0) + 1;
  if (f.renewY == null) f.renewY = G.year;
  if (regs.some(r => armiesAt(r.id).some(a => wars.includes(a.fid)))) { d += add(COH.invaded, '적군이 우리 땅에 들어왔다'); f.renewY = G.year; }   // 침입은 시련이다
  if (neighborsOf(f.id).some(n => G.factions[n] && G.factions[n].alive && (G.factions[n].power + 1) > 1.3 * (f.power + 1) && !rel(f.id, n).alliance)) d += add(COH.threat, '더 강한 이웃이 있다');
  const c = f.civ, wins = c ? c.wins || 0 : 0;
  if (f.cohWins != null && wins > f.cohWins) { d += add(COH.win * (wins - f.cohWins), '승전'); renewSome(f, 3 * (wins - f.cohWins)); }
  f.cohWins = wins;
  if (f.cohCap && f.cohCap !== f.capital && G.regions[f.cohCap] && G.regions[f.cohCap].owner !== f.id) d += add(COH.capLost, '도읍을 잃었다: 되찾자는 뜻이 모인다');
  f.cohCap = f.capital;
  if (f.peaceYears > COH.peaceAfter) d -= add(COH.peace, `${f.peaceYears}년 동안 전쟁이 없었다: 느슨해진다`);
  const lux = Math.min(COH.luxMax, Math.max(0, f.stock.wealth - COH.luxAt) * COH.lux); if (lux) d -= add(lux, '쌓인 재물: 사치가 번진다');
  const size = regs.length * COH.perRegion + Math.max(0, regs.length - adminCap(f)) * COH.overCap; if (size) d -= add(size, '넓은 영토: 서로 모르는 사람이 늘어난다');
  if (c) { const pop = regs.reduce((s, r) => s + r.pop, 0) || 1, other = regs.filter(r => domCulture(r) !== c.court).reduce((s, r) => s + r.pop, 0) / pop; if (other > 0.05) d -= add(other * COH.foreignShare, '다른 문화의 비중'); }
  f.coh = clamp(cohOf(f) + d, 0, 100);
  f.cohWhy = why;
  // 시련은 기강을 되살린다 / 깊은 해이는 변란을 부른다 (태평의 박자)
  if (f.stab < FUN.crisisAt) f.renewY = G.year;
  else { const sl = slackOf(f); if (sl >= FUN.riotFrom && rnd() < sl * FUN.riotP * riotBoost(f)) slackRiot(f, sl); }
  // 우두머리
  const R = rulerOf(f);
  R.age++;
  if (f.isPlayer && R.age === FUN.oldAt) log(`👴 ${R.name}이(가) ${R.age}세가 되었다. 조정이 다음 사람을 보며 술렁이기 시작한다${R.heir ? '' : ' — 후계자를 세우면 덜하다'}.`, 'warn', null, 'civ');
  if (f.isPlayer && calmYears(f) === FUN.slackAt) log(`🍶 ${FUN.slackAt}년 동안 나라를 흔든 시련이 없었다. 이대로면 기강이 풀리고, 깊어지면 변란이 터진다 (큰 무덤·제사로 늦출 수 있다).`, 'warn', null, 'civ');
  const pDie = 0.015 + Math.max(0, R.age - 45) * 0.007 + (wars.length ? 0.01 : 0);
  if (rnd() < pDie) succession(f);
}
// 계승: 후계자의 정당성이 낮고 제도가 얕을수록, 귀족·지방 유력자가 등을 돌렸을수록 흔들린다
function succession(f) {
  const old = rulerOf(f), hl = heirLegit(f), inst = institutions(f), c = f.civ || {}, att = c.att || {};
  const elite = ((att.noble || 0) + (att.local || 0)) / 2;
  const S = clamp((70 - hl) / 45 * (1 - inst * 0.06) + (elite < -10 ? 0.2 : 0) + cohCrisis(f), 0, 1);   // 계승 위기의 정도 0~1
  f.ruler = newRuler(f, hl); if (S > 0.3) renewSome(f, FUN.renewGrace, false);   // 다툼 끝에 선 우두머리는 기강을 잠시 다잡는다 (순탄한 계승은 해이를 그대로 물려받는다)
  f.coh = clamp(cohOf(f) - COH.succession, 0, 100);
  f.crisis = { y: G.year, s: +S.toFixed(2), old: old.name };
  annalRuler(f, old, S); politySuccession(f, S); // 연대기: 우두머리의 교체 (모든 세력) · 세습의 바탕
  if (S > 0.15) addMod(f, '계승 다툼', -Math.round(25 * S), 6);
  if (S > 0.5) f.elite = clamp(f.elite - Math.round(15 * S), 0, 100);
  const msg = `${f.name}: ${old.name}이(가) ${old.age}세로 세상을 떠나고 ${f.ruler.name}이(가) 뒤를 이었다` + (S > 0.5 ? ' — 계승을 두고 유력자들이 갈라섰다.' : S > 0.15 ? ' — 계승에 불만이 있다.' : '.');
  if (f.isPlayer) { log('👑 ' + msg, S > 0.5 ? 'bad' : S > 0.15 ? 'warn' : 'info', null, 'civ'); remember(f, 'succession', `${f.ruler.name}의 즉위`, msg, { legit: S < 0.15 ? 2 : -2 }); }
  else if (S > 0.5 && GEO.adj[f.capital || ''] && neighborsOf(f.id).includes(G.player)) log(`👑 ${msg}`, 'info');
}
// 후계자 책봉 (정책): 영향력을 들여 다음 계승을 미리 다진다. 우두머리 한 사람에 한 번
function designateHeir(fid) {
  const f = G.factions[fid], R = rulerOf(f), cost = 25 + f.stage * 5;
  if (R.heir) return { ok: false, msg: '이미 후계자를 세웠습니다.' };
  if (f.influence < cost) return { ok: false, msg: `영향력 ${cost} 필요` };
  f.influence -= cost; R.heir = G.year; f.elite = clamp(f.elite - 4, 0, 100);
  return { ok: true, msg: `후계자를 책봉했다 (계승 정당성 +20, 유력자 충성 −4)` };
}


// ===== 호족과 분열 (밸런스 v2, 3단계) =====
// 직할 취락마다 토착 유력 가문(호족)의 힘 r.hj(0~100)가 있다. 도읍에서 멀수록, 통합이 덜 될수록 빨리 크고,
// 중앙 통제력·관리 파견이 누른다. 힘이 40을 넘은 호족은 '자리'(관직·땅·몫)를 요구한다.
// 자리 = 1 + 단계 + 제도/2 + 정책 + 최근 정복한 땅 + 관직 확대. 자리가 모자라면 안정도·충성이 떨어지고,
// 힘센 호족은 계승 위기나 낮은 안정도를 틈타 자기 칸과 따르는 칸을 데리고 새 세력으로 떨어져 나간다 [가설: Turchin 엘리트 과잉].
const GENTRY = {
  seatAt: 40, splitAt: 70, initChief: 45, init: 15, minPop: 1500,
  grow: 0.8, growFar: 0.5, growLowInteg: 0.5, growPop: 0.12, centralDiv: 80, directDamp: 0.4,
  stabPer: 2.5, stabMax: 25, elitePer: 0.5, eliteMax: 4, newLandYears: 20, newLandMax: 5,
  splitP: 0.12, splitMaxFollow: 3, splitCoh: 82,
  far1: 4, far2: 7, tax1: 0.85, tax2: 0.7,   // 전령 지연과 같은 4칸·7칸 기준
};
const CAPD = {};
// 도읍에서 몇 칸 떨어졌나 (지형과 무관한 칸 수, 해마다 한 번 계산)
function capDist(f) {
  if (BAL.transport && typeof trDist === 'function') return trDist(f);   // 교통망: 지형·길·물길을 따진 닿는 비용 (transport.js)
  return capHops(f);
}
// 지형과 무관한 칸 수 (낙랑군 '먼 땅' 등 칸 수로 정한 규칙이 쓴다)
function capHops(f) {
  const k = f.id, e = CAPD[k];
  if (e && e.g === G && e.t === G.turn && e.cap === f.capital) return e.d;
  const d = {}; if (f.capital) { d[f.capital] = 0; let front = [f.capital]; for (let s = 1; front.length && s < 30; s++) { const nx = []; for (const id of front) for (const n of GEO.adj[id]) if (d[n] === undefined) { d[n] = s; nx.push(n); } front = nx; } }
  CAPD[k] = { g: G, t: G.turn, cap: f.capital, d }; return d;
}
// 거리에 따른 세금 배율 (regionProd 에서 곱한다)
function distTaxMul(r, f) {
  if (!f || !f.capital || !BAL.gentry) return 1;
  const d = capDist(f)[r.id]; if (d == null) return GENTRY.tax2;
  return d >= GENTRY.far2 ? GENTRY.tax2 : d >= GENTRY.far1 ? GENTRY.tax1 : 1;
}
function gentryRegions(f) { return owned(f.id).filter(r => r.id !== f.capital && r.hjOwner === f.id && (r.hj || 0) > 0); }
function seatsOf(f) {
  const c = f.civ || {}, pol = c.pol || {};
  const newLand = Math.min(GENTRY.newLandMax, (f.newLand || []).filter(y => G.year - y < GENTRY.newLandYears).length);
  const offices = (f.offices || []).filter(y => G.year - y < 10).length;
  return { base: 1 + Math.floor(f.stage / 2) + Math.floor(institutions(f) / 3), pol: (pol.direct ? 2 : 0) + (pol.indirect ? 1 : 0), newLand, offices, fief: 0 };
}
function gentryState(f) {
  const S = seatsOf(f), seats = S.base + S.pol + S.newLand + S.offices;
  const hj = gentryRegions(f).filter(r => r.hj >= GENTRY.seatAt);
  return { seats, S, hojok: hj.length, short: Math.max(0, hj.length - seats), strong: hj.filter(r => r.hj >= GENTRY.splitAt) };
}
function gentryYear(f) {
  if (!f.alive || f.commandery || !BAL.gentry) { if (f.gentry) f.gentry = null; return; }
  const d = capDist(f), c = f.civ || {}, central = c.central || 0, direct = c.pol && c.pol.direct;
  for (const r of owned(f.id)) {
    if (r.id === f.capital) { r.hj = 0; r.hjOwner = f.id; continue; }
    if (r.hjOwner !== f.id) {   // 새로 얻은 땅: 맹주였던 곳·큰 취락은 처음부터 힘센 가문이 있다
      const big = r.chief != null || r.pop >= 4000 || Object.values(G.factions).some(o => o.id !== f.id && o.cohCap === r.id);
      r.hj = r.pop >= GENTRY.minPop ? (big ? GENTRY.initChief : GENTRY.init) : 0;
      if (!r.hjSplit && G.turn > 1) (f.newLand = f.newLand || []).push(G.year);
      r.hjOwner = f.id; r.hjSplit = false;
      continue;
    }
    if (r.pop < GENTRY.minPop) { r.hj = Math.max(0, (r.hj || 0) - 1); continue; }
    const dd = d[r.id] == null ? 8 : d[r.id];
    let g = GENTRY.grow + GENTRY.growFar * Math.max(0, dd - 2) + (r.integ < 60 ? GENTRY.growLowInteg : 0) + GENTRY.growPop * r.pop / 1000 - central / GENTRY.centralDiv - (direct ? GENTRY.directDamp : 0);
    if (typeof formSum === 'function') g += formSum(f, 'hj');   // 군사 조직의 모습: 부족 징병은 호족을 키우고, 상비 직업군은 누른다 (techciv.js)
    if (g > 0) g *= 1 - (r.hj || 0) / 120;   // 힘이 클수록 더디게 큰다
    r.hj = clamp((r.hj || 0) + g, 0, 100);
  }
  f.newLand = (f.newLand || []).filter(y => G.year - y < GENTRY.newLandYears);
  const st = gentryState(f);
  f.gentry = { seats: st.seats, hojok: st.hojok, short: st.short };
  if (st.short) f.elite = clamp(f.elite - Math.min(GENTRY.eliteMax, st.short * GENTRY.elitePer), 0, 100);
  // 분열: 힘센 호족 + (계승 위기 또는 낮은 안정도) + 자리 부족
  // 재미 조정: 계승 다툼(위기 0.3↑) 때는 자리가 남아도 가장 힘센 호족(70↑)이 왕위 공백을 틈탈 수 있다. 호족 표에 '위험'으로 미리 보인다
  const crisis = f.crisis && G.year - f.crisis.y < 3 && f.crisis.s > 0.3;
  const big = gentryRegions(f).filter(r => r.hj >= GENTRY.splitAt && (d[r.id] || 9) >= 2).sort((a, b) => b.hj - a.hj)[0];
  if (crisis && st.short === 0 && big) { if (rnd() < GENTRY.splitP) splitOff(f, big, '계승 다툼'); }
  else if ((crisis || f.stab < 40) && st.short > 0) {
    const cand = gentryRegions(f).filter(r => r.hj >= GENTRY.splitAt - 5 && (d[r.id] || 9) >= 2).sort((a, b) => b.hj - a.hj)[0];
    if (cand && rnd() < GENTRY.splitP * (crisis ? 1.5 : 1) * (f.stab < 25 ? 1.5 : 1)) splitOff(f, cand, crisis ? '계승 다툼' : '혼란');
  }
}
// 떨어져 나간 나라는 옛 나라의 기술을 다 가져가지 못한다: 단계가 높은(정치 단계 +1을 넘는) 기술은 잊히고, 다시 배우면 싸다 [가설]
function splitTechs(f) { const st = Math.max(0, f.stage - 2) + 1; return f.techs.filter(id => !TECH_BY[id] || TECH_BY[id].stage <= st); }
// 호족이 자기 칸과 따르는 칸을 데리고 새 세력이 된다
function splitOff(f, r, why) {
  const d = capDist(f);
  const fol = GEO.adj[r.id].map(n => G.regions[n]).filter(x => x.owner === f.id && x.id !== f.capital && ((x.hj || 0) >= 30 || x.integ < 60) && (d[x.id] || 9) >= (d[r.id] || 9) - 1)
    .sort((a, b) => (b.hj || 0) - (a.hj || 0)).slice(0, GENTRY.splitMaxFollow);
  const regs = [r, ...fol];
  let id = 'f_' + r.id + '_' + (G.year < 0 ? 'm' + -G.year : G.year); while (G.factions[id]) id += 'x';
  const name = (r.polity && !/마을|신촌/.test(r.polity) ? r.polity : r.name.replace(/ 일대| 산림| 삼림| 산지| 산맥| 갯벌/g, '') + '국');
  const nf = newFaction(id, name, factionColor(Object.keys(G.factions).length + 3), r.id, rnd() < 0.5 ? 'military' : 'econ');
  Object.assign(nf, { origin: f.id, born: G.year, stage: Math.max(0, f.stage - 2), techs: splitTechs(f), stab: 60, elite: 60, influence: 20, coh: GENTRY.splitCoh,
    stock: { food: 60, wood: 30, stone: 20, iron: 5, wealth: Math.round(Math.min(200, f.stock.wealth * 0.2)) } });
  G.factions[id] = nf; f.stock.wealth -= nf.stock.wealth;
  for (const x of regs) { x.owner = id; x.subOf = null; x.integ = Math.max(x.integ, 60); x.hj = 0; x.hjOwner = id; x.hjSplit = true; x.infl[id] = 100; x.queue = []; (f.claims = f.claims || {})[x.id] = G.year; }
  G.regions[r.id].culture = Math.max(1, G.regions[r.id].culture);
  // 그 땅에 있던 옛 나라의 군대 일부가 새 나라를 따른다
  for (const a of armiesOf(f.id).filter(a => regs.some(x => x.id === a.loc))) { a.fid = id; a.order = null; a.path = []; a.dest = null; if (a.cmd && G.chars[a.cmd]) G.chars[a.cmd].fid = id; }
  if (!armiesOf(id).length) createArmy(id, r.id, { inf: Math.round(r.pop * 0.04) });
  nf.techLost = {}; for (const t of f.techs) if (!nf.techs.includes(t)) nf.techLost[t] = G.year;   // 다시 배우기 할인 (techkeep.js)
  civOf(nf); nf.ruler = newRuler(nf, 70);
  const rl = rel(f.id, id); rl.op = -45;
  calcFaction(nf); calcFaction(f);
  annalSplit(f, nf, r, why, regs); for (const x of regs) x.ownSince = G.year;
  remember(f, 'split', `${name}의 이탈`, `${why}을(를) 틈타 ${r.name}의 호족이 ${regs.map(x => x.name).join('·')}을(를) 데리고 떨어져 나갔다. 되찾아야 할 땅이다.`, { legit: -4 });
  const mine = f.id === G.player;
  log(`💔 ${f.name}에서 ${r.name}의 호족이 ${regs.length}곳을 데리고 떨어져 나가 ${name}을(를) 세웠다 (${why}).`, mine ? 'bad' : 'info');
  if (mine) G.splitOffer = { id, y: G.year };
  return nf;
}
// 호족 대응 (플레이어·AI 공통). 각각 대가가 있다.
const GENTRY_ACTS = {
  office: { name: '관직 확대', desc: '호족에게 관직을 나눠 준다. 자리 +1 (10년). 관직이 늘수록 비싸지고, 2 + 단계/2 개까지', cost: f => ({ wealth: 30 + 10 * f.stage + 25 * (f.offices || []).filter(y => G.year - y < 10).length }),
    ok: f => (f.offices || []).filter(y => G.year - y < 10).length >= 2 + Math.floor(f.stage / 2) ? '관직이 이미 가득하다' : null,
    run: f => { (f.offices = f.offices || []).push(G.year); } },
  purge: { name: '숙청', desc: '가장 힘센 호족을 꺾는다. 그 가문 힘 → 10, 결속 −6, 공포(안정도 −4, 3년), 충성 −8', cost: () => ({}),
    ok: f => gentryRegions(f).length ? null : '꺾을 호족이 없다',
    run: f => { const r = gentryRegions(f).sort((a, b) => b.hj - a.hj)[0]; r.hj = 10; f.coh = clamp(cohOf(f) - 6, 0, 100); addMod(f, '숙청의 공포', -4, 3); f.elite = clamp(f.elite - 8, 0, 100); return r.name; } },
  fief: { name: '분봉', desc: '가장 힘센 호족의 땅을 복속 취락으로 내준다. 호족이 만족하지만 그 땅은 직할에서 빠지고, 호감이 떨어지면 독립한다', cost: () => ({}),
    ok: f => gentryRegions(f).length ? null : '내줄 호족 땅이 없다',
    run: f => { const r = gentryRegions(f).sort((a, b) => b.hj - a.hj)[0]; r.owner = null; r.subOf = f.id; r.op[f.id] = 25; r.hj = 0; r.hjOwner = null; return r.name; } },
};
function gentryAct(fid, k) {
  const f = G.factions[fid], A = GENTRY_ACTS[k], c = A.cost(f), b = A.ok && A.ok(f);
  if (b) return { ok: false, msg: b };
  if (f.used['g_' + k] === G.year) return { ok: false, msg: '올해는 이미 했습니다.' };
  if (!canAfford(f, c)) return { ok: false, msg: `필요: ${costText(c)}` };
  pay(f, c); f.used['g_' + k] = G.year; const x = A.run(f); calcFaction(f);
  return { ok: true, msg: `${A.name}${x ? ': ' + x : ''}` };
}
// AI의 호족 대응: 자리가 모자라면 재화가 있으면 관직, 군사 성향은 숙청, 그 밖에는 분봉
function gentryAI(f) {
  const g = f.gentry; if (!g || !g.short) return;
  if (!GENTRY_ACTS.office.ok(f) && canAfford(f, GENTRY_ACTS.office.cost(f)) && f.stock.wealth > 150) gentryAct(f.id, 'office');
  else if (f.personality === 'military' && cohOf(f) > 40 && rnd() < 0.3) gentryAct(f.id, 'purge');
  else if (g.short >= 2 && rnd() < 0.3) gentryAct(f.id, 'fief');
}
// AI 전쟁 동기: 내부 사정 + 이웃의 약점. 성향은 가중치로만 [가설]
function warMotive(f) {
  if (f.famine || (f.crisis && G.year - f.crisis.y < 3)) return { p: 0, why: '계승 직후·기근: 전쟁을 피한다' };
  let p = { military: 0.08, econ: 0.025, diplo: 0.015 }[f.personality] || 0.03, why = 'base';
  const g = f.gentry || {};
  if (g.short) { p += 0.04 * g.short; why = 'gentry'; }
  if (cohOf(f) < 35) { p += 0.04; if (why === 'base') why = 'coh'; }
  return { p, why };
}
function weakNeighbor(o) { return (o.crisis && G.year - o.crisis.y < 5 && o.crisis.s > 0.4) || o.stab < 35 || (o.born && G.year - o.born < 10); }
// 플레이어가 다스리는 나라를 바꾼다 (분열 뒤 계승국을 고를 때)
function switchPlayer(fid) {
  const old = G.factions[G.player], nf = G.factions[fid]; if (!nf || !nf.alive) return false;
  if (old) { old.isPlayer = false; if (old.personality === 'player') old.personality = 'econ'; }
  nf.isPlayer = true; nf.personality = 'player'; G.player = fid; G.splitOffer = null; G.events = []; G.pending = [];
  return true;
}
