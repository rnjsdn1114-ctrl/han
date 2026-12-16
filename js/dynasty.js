// ===== 결속과 우두머리 (밸런스 v2, 2단계) =====
// 권위의 출처를 셋으로 나눈다: 결속(아사비야), 우두머리 개인, 제도. 정치 단계는 권위를 크게 올리지 않는다.
// 번영·오랜 평화·큰 영토가 결속을 갉아먹고, 외적의 위협과 건국기의 기억이 결속을 세운다 [가설: 이븐 할둔·Turchin].
// 수치는 모두 [가설]이며 tools/sim.js 로 조정한다. 새 필드(f.coh, f.ruler)는 처음 필요할 때 만든다(옛 저장 호환).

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
  const p = authorityParts(f);
  return Math.round(1 + p.ruler + p.coh + p.inst + p.stage + fx(f, 'stab') + Math.min(6, f.prestige * 0.4) + altar);
}

// 해마다 (endTurn 5c): 결속 변화와 우두머리의 나이·죽음·계승
function dynastyYear(f) {
  if (!f.alive) return;
  const why = [], add = (v, t) => { if (Math.abs(v) >= 0.05) why.push([t, +v.toFixed(1)]); return v; };
  let d = (50 - cohOf(f)) * COH.revert;
  const wars = warsOf(f.id), regs = owned(f.id);
  if (wars.length) { d += add(COH.war, '전쟁 중: 외적 앞에서 뭉친다'); f.peaceYears = 0; } else f.peaceYears = (f.peaceYears || 0) + 1;
  if (regs.some(r => armiesAt(r.id).some(a => wars.includes(a.fid)))) d += add(COH.invaded, '적군이 우리 땅에 들어왔다');
  if (neighborsOf(f.id).some(n => G.factions[n] && G.factions[n].alive && (G.factions[n].power + 1) > 1.3 * (f.power + 1) && !rel(f.id, n).alliance)) d += add(COH.threat, '더 강한 이웃이 있다');
  const c = f.civ, wins = c ? c.wins || 0 : 0;
  if (f.cohWins != null && wins > f.cohWins) d += add(COH.win * (wins - f.cohWins), '승전');
  f.cohWins = wins;
  if (f.cohCap && f.cohCap !== f.capital && G.regions[f.cohCap] && G.regions[f.cohCap].owner !== f.id) d += add(COH.capLost, '도읍을 잃었다: 되찾자는 뜻이 모인다');
  f.cohCap = f.capital;
  if (f.peaceYears > COH.peaceAfter) d -= add(COH.peace, `${f.peaceYears}년 동안 전쟁이 없었다: 느슨해진다`);
  const lux = Math.min(COH.luxMax, Math.max(0, f.stock.wealth - COH.luxAt) * COH.lux); if (lux) d -= add(lux, '쌓인 재물: 사치가 번진다');
  const size = regs.length * COH.perRegion + Math.max(0, regs.length - adminCap(f)) * COH.overCap; if (size) d -= add(size, '넓은 영토: 서로 모르는 사람이 늘어난다');
  if (c) { const pop = regs.reduce((s, r) => s + r.pop, 0) || 1, other = regs.filter(r => domCulture(r) !== c.court).reduce((s, r) => s + r.pop, 0) / pop; if (other > 0.05) d -= add(other * COH.foreignShare, '다른 문화의 비중'); }
  f.coh = clamp(cohOf(f) + d, 0, 100);
  f.cohWhy = why;
  // 우두머리
  const R = rulerOf(f);
  R.age++;
  const pDie = 0.015 + Math.max(0, R.age - 45) * 0.007 + (wars.length ? 0.01 : 0);
  if (rnd() < pDie) succession(f);
}
// 계승: 후계자의 정당성이 낮고 제도가 얕을수록, 귀족·지방 유력자가 등을 돌렸을수록 흔들린다
function succession(f) {
  const old = rulerOf(f), hl = heirLegit(f), inst = institutions(f), c = f.civ || {}, att = c.att || {};
  const elite = ((att.noble || 0) + (att.local || 0)) / 2;
  const S = clamp((65 - hl) / 45 * (1 - inst * 0.06) + (elite < -10 ? 0.2 : 0), 0, 1);   // 계승 위기의 정도 0~1
  f.ruler = newRuler(f, hl);
  f.coh = clamp(cohOf(f) - COH.succession, 0, 100);
  f.crisis = { y: G.year, s: +S.toFixed(2), old: old.name };
  if (S > 0.15) addMod(f, '계승 다툼', -Math.round(20 * S), 5);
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

