// ===== 경제의 소비처와 군사 부담 (밸런스 v2, 5단계) =====
// 재화와 식량이 쌓이기만 하지 않게 한다: 상비군 유지비는 규모에 대해 가파르게 늘고, 동원이 많으면 농사짓는 손이 줄며,
// 큰 무덤·제례가 재물을 쓰고, 많이 쌓인 재물은 결속을 갉아먹고(2단계) 이웃의 약탈 목표가 된다. 수치는 모두 [가설].
const ECO = { eliteBase: 0.15, eliteStage: 0.08, eliteHj: 0.03, eliteNoble: 1.5, eliteMax: 0.75, hoardAt: 300, hoard: 0.15, armyShare: 0.05, armyCurve: 1.5, armyK: 1.5, armyMulMax: 4, levyFree: 0.02, levyFood: 1.5, levyFoodMax: 0.4, lootShare: 0.25, richAt: 500 };
// 병력이 인구의 5%를 넘어서면 넘는 만큼 유지비가 가파르게 는다: ×(1 + 1.5 × (병력비/5% − 1)^1.5), 5% 이하는 ×1
// (3%였을 때는 시작 군대(도읍 인구의 4%)부터 이미 2배 넘게 물어, 조금만 모집해도 재화가 마이너스로 굴렀다)
function armyUpkeepMul(f) {
  if (!BAL.economy) return 1;
  const q = (f.troops || 0) / Math.max(1, totalPop(f) * ECO.armyShare);
  return Math.min(ECO.armyMulMax, 1 + ECO.armyK * Math.pow(Math.max(0, q - 1), ECO.armyCurve)); // 땅을 잃은 군대(인구 0)에서 끝없이 커지지 않게
}
// 인구의 2%를 넘는 동원은 농사짓는 손을 뺀다: 식량 ×(1 − 1.5 × 초과분), 최대 −40%
function levyFoodMul(f) {
  if (!BAL.economy) return 1;
  const over = Math.max(0, (f.troops || 0) / Math.max(1, totalPop(f)) - ECO.levyFree);
  const keep = typeof formSum === 'function' ? Math.min(1, formSum(f, 'levyFood')) : 0;   // 상비 직업군은 농사짓는 손을 덜 뺀다 (techciv.js)
  return 1 - Math.min(ECO.levyFoodMax, ECO.levyFood * over) * (1 - keep);
}
// 점령하면 그 취락 몫의 재물을 빼앗는다 (많이 쌓은 나라일수록 노릴 만하다)
function lootOnOccupy(r, fid, prev) {
  if (!BAL.economy || !prev || !G.factions[prev] || !G.factions[fid]) return;
  const pf = G.factions[prev], share = r.pop / Math.max(1, totalPop(pf));
  const w = Math.max(0, pf.stock.wealth * share * ECO.lootShare * 2);
  pf.stock.wealth -= w; G.factions[fid].stock.wealth = Math.min(999, G.factions[fid].stock.wealth + w);
}
// 큰 무덤과 국가 제례: 재물을 들여 정당성·결속·위신을 산다 (전통 '큰 무덤'과 이어진다)
function tombCost(f) { return { wealth: 80 + 30 * f.stage, labor: 20 + 10 * f.stage }; }
function buildTomb(fid) {
  const f = G.factions[fid], c = tombCost(f);
  if (f.used.tomb && G.year - f.used.tomb < 10) return { ok: false, msg: `${10 - (G.year - f.used.tomb)}년 뒤에 다시 할 수 있습니다.` };
  if (!canAfford(f, c)) return { ok: false, msg: `필요: ${costText(c)}` };
  pay(f, c); f.used.tomb = G.year;
  const cv = civOf(f); cv.legit = Math.min(100, cv.legit + 4); cv.cnt.tomb = (cv.cnt.tomb || 0) + 1;
  f.coh = clamp(cohOf(f) + 3, 0, 100); f.prestige += 5; renewSome(f, 6); // 큰 역사(役事)는 풀린 기강을 잠시 다잡는다 (dynasty.js)
  if (f.isPlayer) log('⛰ 큰 무덤을 쌓고 제사를 올렸다. 정당성 +4, 결속 +3, 위신 +5, 태평의 해이를 다잡음', 'good', null, 'civ');
  return { ok: true, msg: '큰 무덤을 쌓았다 (정당성 +4, 결속 +3, 위신 +5)' };
}
// AI: 재물이 넘치면 무덤·제례에 쓴다
function economyAI(f) {
  if (!BAL.economy) return;
  if (f.stock.wealth > 600 && rnd() < 0.15) buildTomb(f.id);
  else if (typeof slackOf === 'function' && slackOf(f) >= 3 && canAfford(f, tombCost(f)) && rnd() < 0.3) buildTomb(f.id); // 풀린 기강을 다잡는다 (플레이어와 같은 수단)
}
// 지배층의 소비: 단계가 오르고 호족·귀족이 늘수록 거둔 재화 가운데 더 많은 몫을 쓴다 (엘리트 과잉의 비용)
function eliteShare(f) {
  if (!BAL.economy) return 0;
  const c = f.civ || {}, soc = c.soc || {};
  return clamp(ECO.eliteBase + ECO.eliteStage * f.stage + ECO.eliteHj * ((f.gentry && f.gentry.hojok) || 0) + ECO.eliteNoble * (soc.noble || 0), 0, ECO.eliteMax);
}
// 쌓아 둔 재물은 해마다 일부가 사치와 선물로 흩어진다
function hoardLoss(f) { return BAL.economy ? Math.max(0, f.stock.wealth - ECO.hoardAt) * ECO.hoard : 0; }
