// 칸 안 전술 (규칙): 큰 싸움이 벌어지는 칸의 소지형 구역(NATURE.zones)과 양군 병종 구성으로
// 고른 전술이 실제로 먹혔는지 판정한다. war.js battle()이 부른다. 수치는 모두 [가설] 초안.
// 끄기: TACF.on = false (그러면 전술은 예전처럼 상성·고정 배수만 쓴다)
const TACF = { on: true };
const TZN = { valley: '골짜기', plain: '들', hill: '구릉', mountain: '산자락', wetland: '습지', shore: '물가' };

// 싸움터: 방어군은 가장 넓은 구역(main)에, 맞붙는 곳은 공격군 쪽을 바라보는 구역(front)
function battleField(rid, from, tKey, o = {}) {
  const r = G.regions[rid];
  const zOn = typeof NATURE !== 'undefined' && NATURE.zones && (typeof nbOn !== 'function' || nbOn());
  const zs = zOn ? (NATURE.zones[rid] || []) : [];
  const sh = { valley: 0, plain: 0, hill: 0, mountain: 0, wetland: 0, shore: 0 };
  let main, front;
  if (zs.length) {
    main = zs[0].kind;
    const fk = from && NATURE.zoneFacing ? NATURE.zoneFacing(rid, from) : null;
    front = fk || (zs[1] || zs[0]).kind;
    zs.forEach(z => { sh[z.kind] += z.share; });
  } else {
    main = front = { plain: 'plain', river: 'valley', coast: 'shore', hill: 'hill', forest: 'hill', marsh: 'wetland', mountain: 'mountain' }[tKey] || 'plain';
    sh[main] = 1;
  }
  const forest = r.terrain === 'forest' || tKey === 'forest';
  return {
    main, front, zones: zs.map(z => z.kind),
    open: clamp(sh.plain + sh.shore * 0.8 + sh.valley * 0.6 - (forest ? 0.3 : 0), 0, 1),                 // 기병이 돌 수 있는 트인 땅
    cover: clamp(sh.hill * 0.8 + sh.mountain + sh.wetland * 0.6 + (forest ? 0.5 : 0), 0, 1),              // 숨을 곳
    high: ['hill', 'mountain'].includes(main) || ['hill', 'mountain'].includes(front),                     // 방어군이 높은 곳을 쥠
    wet: front === 'wetland' || !!o.crossing,                                                             // 맞붙는 곳이 진창·물
    narrow: front === 'mountain' || (front === 'valley' && sh.valley > 0.4) || !!o.pass,                  // 좁은 목
    depth: zs.length >= 3 ? 1 : zs.length === 2 ? 0.6 : ROUGH.includes(tKey) ? 0.6 : 0.4,                  // 물러설 땅
  };
}
// 숨을 곳이 있어야 매복할 수 있다 (구역이 없으면 예전처럼 험지 여부)
function fieldAllows(k, f, terrain) { return k !== 'ambush' || (f ? f.cover >= 0.2 : ROUGH.includes(terrain)); }

// 지휘관이 싸움터를 읽고 고를 전술이 얼마나 맞는지(대략) — 선택에만 쓴다
function tacFit(k, side, f, U, foeU) {
  const n = Math.max(1, uTot(U)), fn = Math.max(1, uTot(foeU));
  if (k === 'flank') return (f.open - 0.35) * 2 - (f.narrow ? 0.6 : 0) - (foeU.cav >= 0.6 * U.cav ? 0.5 : 0) + (U.inf >= 0.35 * fn ? 0.1 : -0.4);
  if (k === 'ambush') return f.cover - 0.3 - foeU.cav / fn;
  if (k === 'shield') return (f.narrow || (side === 'd' && f.high) ? 0.5 : 0) + (foeU.cav >= 0.25 * fn ? 0.4 : 0) - (!f.narrow && f.open >= 0.5 && fn >= 1.6 * n ? 0.6 : 0);
  if (k === 'volley') return ((side === 'd' && (f.high || f.wet)) ? 0.6 : 0) - (f.open >= 0.5 && foeU.cav >= 0.25 * fn ? 0.6 : 0);
  if (k === 'charge') return (side === 'a' && (f.high || f.wet || f.narrow) || (side === 'd' && f.wet) ? -0.7 : 0) + (f.open >= 0.5 && !f.wet ? 0.4 : 0);
  if (k === 'delay') return (f.depth + (side === 'd' ? 0.2 : 0) >= 0.8 ? 0.1 : -0.5);
  return 0;
}
// 전술 능력이 높을수록 땅에 맞지 않는 수를 버리고 맞는 수로 바꾼다
function fieldTactic(c, t, side, f, U, foeU, ok, rng) {
  if (!TACF.on || !c || !f || rng() > c.tac / 14) return t;
  const cur = tacFit(t, side, f, U, foeU);
  if (cur >= 0) return t;
  let best = t, bv = cur;
  for (const k of ok) { const v = tacFit(k, side, f, U, foeU); if (v > bv + 0.15) { best = k; bv = v; } }
  return best;
}

// 한 쪽의 전술 전개. 반환: 교전별(0 원거리, 1 첫 근접, 2 둘째 근접) 배수와 대열·사기 타격
function tacPlan(side, t, U, foeU, foeT, f, mob, foeMob, rng) {
  const P = { k: t, res: 'ok', say: '', at: 1, pow: [1, 1, 1], foeCoh: [0, 0, 0], foeMor: [0, 0, 0], selfCoh: [0, 0, 0], foeLoss: [1, 1, 1], loss: 1, cav: 1, foeCav: 1, pursuit: 1 };
  if (!TACF.on || !f) { if (t === 'flank') P.cav = 1.4; if (t === 'ambush') { P.pow[1] = 1.25; } return P; }
  const n = Math.max(1, uTot(U)), fn = Math.max(1, uTot(foeU)), zn = k => TZN[k] || '땅';
  if (t === 'flank') {
    // 모루와 망치: 보병(모루)이 정면을 붙잡고, 기병(망치)이 트인 날개를 돌아 등 뒤를 친다
    const p = clamp(0.3 + 0.65 * f.open - (f.narrow ? 0.25 : 0) - (f.wet ? 0.15 : 0) + 0.05 * (mob - foeMob), 0.05, 0.9);
    const screened = foeU.cav > 30 && foeU.cav >= 0.6 * U.cav, anvil = U.inf >= 0.35 * fn || foeT === 'delay';
    P.at = 2;
    if (rng() >= p) { P.res = 'closed'; P.at = 1; P.pow[1] = 0.88; P.say = `날개를 돌 트인 땅이 없어 기병이 ${zn(f.front)}에 갇혀 놀았다`; }
    else if (screened) { P.res = 'screen'; P.cav = 1.1; P.pow[2] = 0.95; P.say = '적 기병이 날개를 막아 기병끼리 엉겼다'; }
    else if (!anvil) { P.res = 'anvil'; P.at = 1; P.cav = 1.2; P.selfCoh[1] = 15; P.say = '모루(보병)가 버티지 못해 망치가 닿기 전에 정면이 밀렸다'; }
    else { P.res = 'hit'; P.cav = 1.4; P.pow[2] = 1.25; P.foeCoh[2] = 30; P.foeMor[2] = 10; P.foeLoss[2] = 1.3; P.pursuit = 1.3; P.say = '보병이 정면을 붙잡는 사이 기병이 날개를 돌아 등 뒤를 쳤다'; }
  } else if (t === 'ambush') {
    const detect = clamp(0.38 + 0.05 * (foeMob - mob) + 0.5 * foeU.cav / fn - 0.3 * f.cover, 0.08, 0.75);
    const hide = ['hill', 'mountain', 'wetland'].find(k => f.zones.includes(k) || f.main === k) || 'hill';
    if (rng() < detect) { P.res = 'found'; P.pow[1] = 0.85; P.selfCoh[1] = 10; P.say = `${zn(hide)}에 숨긴 무리가 들켜, 쪼개진 채로 맞았다`; }
    else { P.res = 'hit'; P.pow[1] = 1.4; P.foeCoh[1] = 20; P.foeMor[1] = 6; P.say = `${zn(hide)}에 숨어 있던 무리가 옆구리를 쳤다`; }
  } else if (t === 'shield') {
    const strong = f.narrow || (side === 'd' && f.high) || foeU.cav >= 0.25 * fn;
    const wrap = !f.narrow && f.open >= 0.5 && fn >= 1.6 * n && foeU.cav >= 0.1 * fn;
    if (wrap) { P.res = 'wrapped'; P.selfCoh[1] = 15; P.loss = 1.1; P.say = '넓은 들에서 수가 많은 적에게 둘러싸여 방진 옆구리가 열렸다'; }
    else if (strong) { P.res = 'hold'; P.loss = 0.85; P.foeCav = 0.8; P.say = f.narrow ? '좁은 목에 방패벽을 세워 단단히 버텼다' : side === 'd' && f.high ? `${zn(f.main)} 위에 방패벽을 세워 내려다보며 버텼다` : '창을 세운 방진 앞에서 적 기병이 멈췄다'; }
  } else if (t === 'volley') {
    const cut = f.open >= 0.5 && foeU.cav >= 0.25 * fn && foeT !== 'shield';
    const rain = side === 'd' && (f.high || f.wet);
    P.at = 0;
    if (cut) { P.res = 'cut'; P.pow[0] = 0.8; P.selfCoh[1] = 10; P.say = '트인 들에서 적 기병이 궁수 줄로 파고들었다'; }
    else if (rain) { P.res = 'rain'; P.pow[0] = 1.35; P.foeMor[0] = 5; P.foeCoh[0] = 8; P.say = f.high ? '높은 곳에서 쏘아 내린 화살이 오르는 적을 꺾었다' : '물·진창에 발이 묶인 적에게 화살이 쏟아졌다'; }
  } else if (t === 'charge') {
    const bad = (side === 'a' && (f.high || f.wet || f.narrow)) || (side === 'd' && f.wet);
    const good = f.open >= 0.5 && !f.wet && !(side === 'a' && f.high);
    if (bad) { P.res = 'stuck'; P.pow[1] = 0.82; P.selfCoh[1] = 10; P.say = f.wet ? '진창·물을 건너다 돌격의 기세가 꺾였다' : side === 'a' && f.high ? '비탈을 거슬러 오르다 숨이 찼다' : '좁은 목에서 돌격이 막혔다'; }
    else if (good) { P.res = 'shock'; P.pow[1] = 1.15; P.foeCoh[1] = 12; P.say = `탁 트인 ${zn(f.front)}에서 돌격이 대열을 찢었다`; }
  } else if (t === 'delay') {
    P.at = 2;
    if (f.depth + (side === 'd' ? 0.2 : 0) >= 0.8 && rng() < 0.8) { P.res = 'deep'; P.foeCoh[2] = 12; P.pursuit = 0.6; P.say = '뒤로 물러설 땅이 넓어 적을 끌고 다니며 지치게 했다'; }
    else { P.res = 'pinned'; P.at = 1; P.loss = 1.15; P.selfCoh[1] = 8; P.say = '물러설 땅이 없어 등을 진 채 싸웠다'; }
  }
  return P;
}
// 잘 먹힌 수인가 (보고·장면용)
const TAC_GOOD = { hit: 1, hold: 1, rain: 1, shock: 1, deep: 1 };
const TAC_BAD = { closed: 1, screen: 1, anvil: 1, found: 1, wrapped: 1, cut: 1, stuck: 1, pinned: 1 };
