// HAN — 남은 역사 연결 (평가 반영): 전쟁의 사회적 여파 · 신앙이 바꾸는 행동 · 천재와 왕의 책임 · 모든 세력의 사건 기록
// 새 체계를 늘리지 않는다. 이미 있는 것(점령, 전쟁의 끝, 물의 해, 제단과 국가 제례, 정당성, 계승, 사건)을 서로 잇고,
// 그 결과를 연대기에 남긴다. 기록은 상태가 바뀌는 그 자리에서만 남긴다 (annals.js 원칙).
// 플레이어와 AI가 같은 규칙을 탄다. 수치는 모두 [가설]. 끄는 스위치: BAL.aftermath (sim --set aftermath=0).
//
// 1. 전쟁의 여파
//   - 끌려간 사람들: 점령한 칸 사람의 3%가 포로로 이긴 쪽 도읍에 끌려간다 (전에는 '포로' 숫자만 늘고 사람은 그대로였다).
//     [기록] 고구려·백제·신라의 전쟁 기사에 '남녀 몇 천 명을 사로잡아 돌아왔다'는 표현이 거듭 나온다. 비율은 [가설]
//   - 피란민: 점령된 칸 사람의 5%가 옛 주인의 가까운 땅으로 달아난다.
//   - 무너진 취락과 재건: 점령으로 줄어든 취락을 기억해 두었다가, 사람이 옛 수를 되찾으면 '다시 일어섰다'고 남긴다.
//   - 패전의 뒤끝: 진 쪽의 결속·유력자 충성이 떨어지고(권위의 약화), 국가 제례를 믿는 이가 줄며(신앙의 의심) 정당성이 깎인다.
//   - 오랜 동원의 피로: 6년 넘게 싸우거나 백성이 10% 넘게 줄면 끝난 뒤에도 몇 해 민심이 가라앉는다.
// 2. 신앙이 바꾸는 행동
//   - 제의의 중심지: 국가 제례를 믿는 이가 30%를 넘고 제단이 있는 칸이 있으면, 가장 큰 제단 칸으로 이웃 직할지 사람이 조금씩 모인다.
//     [기록] 소도·제천 행사에 나라 사람이 모였다는 동이전 기사, [고고] 의례 공간을 중심으로 한 대형 취락. 흐름의 크기는 [가설]
// 3. 천재와 왕의 책임
//   - 큰물·가뭄이 도읍이나 땅의 절반을 덮치면, 하늘·자연 신앙이 짙은 나라일수록 그 허물이 우두머리에게 돌아간다 (정당성·안정도↓).
//     15년 안에 거듭되고 나라가 흔들리면 유력자들이 우두머리를 갈아 세울 수 있다.
//     [기록] 부여: 날씨가 고르지 못해 오곡이 익지 않으면 허물을 왕에게 돌렸다(『삼국지』 부여전). 이를 다른 나라로 넓힌 것은 [가설].
//     부여 계열은 이미 north.js의 '흉년의 허물' 사건이 있으므로 여기서는 빼고 겹치지 않게 한다.
// 5. 호족이 쥔 칸: 토착 유력 가문(dynasty.js r.hj)이 센 칸은 통합이 끝까지 차지 않는다 (상한 100 − 힘×0.25).
//    전에는 호족의 힘이 최고(100)인 칸도 통합이 100이어서, 지방 세력과 중앙의 줄다리기가 안정도·세수에 드러나지 않았다.
//    호족을 누르거나(숙청)·자리를 주면(관직) 다시 오른다. [기록] 삼국 초기 지방 유력자의 자치, 수치는 [가설]
// 4. 사건: 모든 세력이 겪는 사건(ai.js EVENTS)을 연대기에 남긴다. 전에는 AI의 사건이 상태만 바꾸고 기록되지 않았다.
const AFT = {
  captive: 0.03, captiveLive: 0.8, refugee: 0.05,           // 점령: 끌려가는 몫, 살아서 닿는 몫, 달아나는 몫
  ruinMin: 1200, ruinBack: 0.95, ruinForget: 80, ruinYears: 8,            // 재건: 기억할 최소 인구, 되찾았다고 볼 비율, 잊는 햇수
  defeatMod: 2, defeatModPer: 1, defeatCoh: 2, defeatElite: 3, doubt: 0.05, doubtMax: 0.25, doubtLegit: 1, // 패전 (sev 1~6 당)
  strainYears: 6, strainPop: 0.1, strainMod: -3, strainY: 4,
  cultShare: 0.3, cultPull: 0.002, cultFull: 0.95,          // 제의의 중심지
  hjHold: 0.25,
  omenShare: 0.6, omenGap: 8, omenMin: 0.25, omenMod: 3, omenModK: 8, omenLegit: 10, omenRites: 0.6, omenAgain: 15, omenDepose: 0.4, // 천재
};
if (typeof BAL !== 'undefined' && BAL.aftermath == null) BAL.aftermath = true;
Object.assign(ANNAL_KINDS, {
  aftermath: { icon: '🏚', name: '전쟁의 여파', cat: 'war' },
  rebuild: { icon: '🧱', name: '재건', cat: 'people' },
  omen: { icon: '☁', name: '천재와 왕의 책임', cat: 'society' },
  event: { icon: '📌', name: '사건', cat: 'society' },
});
const aftOn = () => typeof BAL === 'undefined' || BAL.aftermath !== false;

// ---------- 1. 점령: 끌려간 사람·피란민·무너진 취락 ----------
// annalConquest 에서 부른다 (occupy 가 주인과 인구를 바꾼 직후)
function afterConquest(r, fid, prev, conqId) {
  if (!aftOn() || r.wild) return;
  const f = G.factions[fid], pf = prev && G.factions[prev];
  const pop0 = r.pop / 0.92, moved = [];
  if (prev && prev !== fid) warScar({ k: 'conq', rid: r.id, from: prev, to: fid });
  // 끌려간 사람들: 이긴 쪽 도읍으로
  const cap = f && f.capital && f.capital !== r.id && G.regions[f.capital];
  if (cap && ctlOf(cap) === fid) {
    const n = Math.round(r.pop * AFT.captive);
    if (n >= 50) { r.pop -= n; cap.pop += Math.round(n * AFT.captiveLive); moved.push(`${fmt(n)}명이 포로로 ${cap.name}에 끌려갔다`); warScar({ k: 'capt', rid: r.id, to: cap.id, n }); }
  }
  // 피란민: 옛 주인의 이웃 땅(없으면 도읍)으로
  if (pf && pf.alive) {
    const near = GEO.adj[r.id].map(n => G.regions[n]).filter(x => !x.wild && x.owner === prev).sort((a, b) => b.pop - a.pop)[0] || (pf.capital && G.regions[pf.capital] && G.regions[pf.capital].owner === prev ? G.regions[pf.capital] : null);
    if (near) { const n = Math.round(r.pop * AFT.refugee); if (n >= 50) { r.pop -= n; near.pop += n; moved.push(`${fmt(n)}명이 ${pf.name}의 ${near.name}(으)로 달아났다`); warScar({ k: 'flee', rid: r.id, to: near.id, n }); } }
  }
  if (moved.length) annal('aftermath', { f: [fid, prev].filter(Boolean), r: r.id, t: `${r.name}이(가) 함락된 뒤 ${moved.join(', ')}.`, c: [conqId], w: 1, d: { act: 'move' } });
  // 무너진 취락: 옛 인구를 기억한다 (같은 칸이 다시 함락되면 더 큰 쪽을 기억)
  if (pop0 >= AFT.ruinMin) { const old = r.ruin; if (!old || old.pop0 < pop0) r.ruin = { y: G.year, pop0: Math.round(pop0), id: conqId }; }
}

// ---------- 1b. 전쟁의 끝: 패전의 뒤끝과 동원의 피로 ----------
// annalWarEnd 에서 부른다. W = 전쟁 기록, (a, b) = makePeace 에 넘어온 순서, how = 끝난 방식
function afterWar(W, a, b, how, peaceId) {
  if (!aftOn()) return;
  const sides = [W.a, W.b], lost = {};
  for (const s of sides) { const o = s === W.a ? W.b : W.a; lost[s] = (W.took[o] || []).length - (W.took[s] || []).length + (W.capLost && W.capLost[s] ? 2 : 0); }
  let loser = null;
  if (/멸망/.test(how)) loser = null;                 // 멸망한 쪽은 남은 것이 없다
  else if (how === '항복') loser = b;
  else if (lost[W.a] > 0 && lost[W.a] > lost[W.b]) loser = W.a;
  else if (lost[W.b] > 0 && lost[W.b] > lost[W.a]) loser = W.b;
  const yrs = Math.max(1, G.year - W.y);
  for (const s of sides) {
    const f = G.factions[s]; if (!f || !f.alive || !owned(s).length) continue;
    const out = [];
    if (s === loser) {
      const sev = clamp(Math.max(1, lost[s]) + (how === '항복' ? 2 : 0), 1, 6);
      addMod(f, '패전의 상처', -(AFT.defeatMod + AFT.defeatModPer * sev), 3 + Math.ceil(sev / 2));
      f.coh = clamp(cohOf(f) - AFT.defeatCoh * sev, 0, 100);
      f.elite = clamp(f.elite - AFT.defeatElite * sev, 0, 100);
      out.push(`우두머리의 권위가 꺾여 결속과 유력자들의 충성이 떨어졌다`);
      const c = f.civ;
      if (c && c.faith[c.cult] > 0.05) {
        const s0 = c.faith[c.cult], cut = Math.min(s0 * AFT.doubtMax, s0 * AFT.doubt * sev), rest = 1 - s0;
        if (rest > 0) for (const k in c.faith) if (k !== c.cult) c.faith[k] += cut * c.faith[k] / rest;
        c.faith[c.cult] = s0 - cut;
        remember(f, 'doubt', `패전 뒤 흔들린 ${faithName(c.cult)}`, '싸움에 진 뒤 국가 제례가 나라를 지켜 주지 못했다는 의심', { legit: -AFT.doubtLegit * sev });
        out.push(`${faithName(c.cult)}이(가) 나라를 지켜 주지 못했다는 말이 돌아 믿는 이가 ${Math.round(s0 * 100)}% → ${Math.round(c.faith[c.cult] * 100)}%로 줄었다`);
      }
    }
    const dp = (W.pop0[s] || 0) - totalPop(f);
    if (yrs >= AFT.strainYears || dp > (W.pop0[s] || 1) * AFT.strainPop) { addMod(f, '오랜 동원의 피로', AFT.strainMod, AFT.strainY); out.push(`${yrs >= AFT.strainYears ? `${yrs}년의 동원` : '많은 죽음'}에 지친 민심이 한동안 가라앉았다`); }
    if (out.length) annal('aftermath', { f: s, r: f.capital, t: `${f.name}: ${out.join('. ')}.`, c: [peaceId], w: s === loser ? 2 : 1, d: { act: s === loser ? 'defeat' : 'strain' } });
  }
}

// ---------- 2·재건: 해마다 (annalsYear 에서) ----------
function aftermathYear() {
  if (!aftOn()) return;
  // 재건: 사람이 옛 수를 되찾은 취락
  for (const r of regionList()) {
    const R = r.ruin; if (!R) continue;
    if (r.wild) { delete r.ruin; continue; }
    if (r.pop >= R.pop0 * AFT.ruinBack && G.year - R.y < AFT.ruinYears) delete r.ruin; // 곧바로 되찾은 곳은 무너졌다고 보지 않는다
    else if (r.pop >= R.pop0 * AFT.ruinBack) { annal('rebuild', { f: ctlOf(r), r: r.id, t: `${r.name}이(가) ${yearStr(R.y)}에 함락된 뒤 ${G.year - R.y}년 만에 옛 모습(${fmt(R.pop0)}명)을 되찾았다${ctlOf(r) ? ` — ${fName(ctlOf(r))}의 땅으로` : ''}.`, c: [annalById(R.id) ? R.id : null], w: 1 }); delete r.ruin; }
    else if (G.year - R.y > AFT.ruinForget) delete r.ruin;
  }
  // 제의의 중심지: 국가 제례를 믿는 이가 많고 제단이 있으면 이웃 직할지 사람이 모인다
  for (const f of Object.values(G.factions)) {
    if (!f.alive || !f.civ) continue;
    const c = f.civ, share = c.faith[c.cult] || 0;
    const ctr = share >= AFT.cultShare ? owned(f.id).filter(r => bl(r, 'altar')).sort((x, y) => bl(y, 'altar') - bl(x, 'altar') || (y.id === f.capital) - (x.id === f.capital) || y.pop - x.pop)[0] : null;
    if (!ctr) { f.cultCtr = null; continue; }
    if (f.cultCtr !== ctr.id) {
      f.cultCtr = ctr.id;
      annal('cult', { f: f.id, r: ctr.id, t: `${f.name} — ${ctr.name}이(가) ${faithName(c.cult)}의 제의 중심지가 되었다. 제사 때마다 이웃 마을 사람들이 모여들고 눌러앉는다 (믿는 이 ${Math.round(share * 100)}%, 제단 ${bl(ctr, 'altar')}).`, c: [idOf(lastOf(f.id, ['cult', 'law'], 60))], w: 1, d: { act: 'center' } });
    }
    if (crowding(ctr) >= AFT.cultFull) continue;
    const k = AFT.cultPull * Math.min(2, bl(ctr, 'altar')) * share / AFT.cultShare;
    for (const n of GEO.adj[ctr.id]) { const x = G.regions[n]; if (x.owner !== f.id || x.wild) continue; const m = x.pop * k; x.pop -= m; ctr.pop += m; }
  }
}

// ---------- 3. 천재와 왕의 책임 ----------
// annalWater 에서 부른다 (그 해 큰물·가뭄이 사람 사는 칸을 덮쳤을 때)
function afterWater(kind, rs, waterId) {
  if (!aftOn() || !rs.length) return;
  const hit = new Set(rs.map(r => r.id));
  for (const f of Object.values(G.factions)) {
    if (!f.alive || !f.civ || f.commandery || (typeof isBuyeo === 'function' && isBuyeo(f))) continue;
    if (f.omenY != null && G.year - f.omenY < AFT.omenGap) continue; // 한 번 허물을 물은 뒤 몇 해는 다시 묻지 않는다
    const regs = owned(f.id); if (!regs.length) continue;
    const capHit = f.capital && hit.has(f.capital), share = regs.filter(r => hit.has(r.id)).length / regs.length;
    if (!capHit && share < AFT.omenShare) continue;
    const c = f.civ, belief = (c.faith.heaven || 0) + 0.5 * (c.faith.nature || 0); // 하늘이 내린 우두머리일수록 하늘의 꾸짖음도 그에게 간다
    const k = belief * (c.pol.rites ? AFT.omenRites : 1);
    if (k < AFT.omenMin) continue;
    const again = f.omenY != null && G.year - f.omenY <= AFT.omenAgain;
    const what = kind === 'flood' ? '큰물' : '가뭄';
    addMod(f, '하늘의 꾸짖음', -Math.round(AFT.omenMod + AFT.omenModK * k), 3);
    remember(f, 'omen', `${what}의 허물`, '하늘이 내린 재앙의 허물을 우두머리에게 돌렸다', { legit: -Math.round(AFT.omenLegit * k) });
    let t = `${f.name}: ${capHit ? '도읍' : '땅의 절반'}에 ${what}이 들자 사람들이 그 허물을 우두머리에게 돌렸다 (하늘·자연 신앙 ${Math.round(belief * 100)}%${c.pol.rites ? ', 제례를 정비해 누그러짐' : ''})`;
    const deposeP = again && f.stab < 45 ? AFT.omenDepose * Math.min(1, k * 2) : 0;
    const depose = deposeP > 0 && rnd() < deposeP;
    if (again && !depose) { f.coh = clamp(cohOf(f) - 4, 0, 100); t += ` — 거듭된 ${what}에 우두머리를 바꾸어야 한다는 말이 돈다`; }
    if (depose) t += ` — 거듭된 천재에 유력자들이 ${rulerOf(f).name}을(를) 끌어내렸다`;
    const id = annal('omen', { f: f.id, r: f.capital, t: t + '.', c: [waterId, again ? idOf(lastOf(f.id, ['omen'], AFT.omenAgain + 1)) : null], w: again ? 2 : 1, d: { kind, depose } });
    if (depose && typeof succession === 'function') { f.deposeBy = id; succession(f); f.deposeBy = null; }
    f.omenY = G.year;
  }
}

// ---------- 5. 호족이 쥔 칸의 통합 상한 ----------
const integCeil = r => !aftOn() || !BAL.gentry ? 100 : Math.round(100 - AFT.hjHold * (r.hj || 0));

// ---------- 4. 모든 세력의 사건을 연대기에 ----------
const EVENT_ANNAL = { famine: 1, migrants: 1, plague: 2, leader: 1, elites: 1, raid: 1 };
function annalEvent(f, E, r, optIdx) {
  if (!E || !EVENT_ANNAL[E.id] || !r) return;
  const o = E.opts[optIdx]; if (!o) return;
  const cs = E.id === 'famine' ? [lastAt(r.id, ['water'], 2)] : E.id === 'elites' ? [lastOf(f.id, ['conflict', 'ruler'], 10)] : E.id === 'raid' ? [] : [];
  annal('event', { f: f.id, r: r.id, t: `${f.name}: ${E.title} (${r.name}) — ${o.l}.`, c: cs.map(idOf), w: EVENT_ANNAL[E.id], d: { ev: E.id, opt: optIdx } });
}
if (typeof EVENTS !== 'undefined') {
  const apply0 = EVENTS.apply, resolve0 = EVENTS.resolve;
  EVENTS.apply = function (f, E, r, i) { const v = apply0.call(this, f, E, r, i); annalEvent(f, E, r, i); return v; };
  EVENTS.resolve = function (ev, i) { const v = resolve0.call(this, ev, i); const E = eventDef(ev); if (E && EVENT_DEFS.includes(E)) annalEvent(G.factions[G.player], E, G.regions[ev.rid], i); return v; };
}
