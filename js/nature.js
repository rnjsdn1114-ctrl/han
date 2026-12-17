'use strict';
// ===== 물과 땅의 해 =====
// 수계(강 유역)마다 그해의 물 지수가 있다: -1(가뭄) ~ +1(큰물). 해마다 이어지며(가뭄이 몇 해 갈 수 있다),
// 한반도 전체 날씨(g)를 함께 타서 이웃 수계는 비슷하게 움직인다.
// 모든 세력과 독립 취락에 똑같이 적용된다. 값은 가설이며 시뮬레이션으로 맞춘 것이다.
const FLOOD_AT = 0.75, DROUGHT_AT = -0.75;
// 수계 밖의 칸은 기후대 단위로 묶는다
function waterKey(r) { const n = natureOf(r); return n.watershed || ('기후:' + n.climate); }
function waterOf(r) { return (G.water && G.water[waterKey(r)]) || 0; }
function waterKind(w) { return w > FLOOD_AT ? 'flood' : w < DROUGHT_AT ? 'drought' : w > 0.35 ? 'wet' : w < -0.35 ? 'dry' : 'normal'; }
const WATER_NAMES = { flood: '큰물', drought: '가뭄', wet: '비가 넉넉함', dry: '메마름', normal: '보통 해' };
// 큰물에 잠기기 쉬운 정도 (강가·습지 > 평야 > 해안 > 산지)
function floodExposure(r) { const ws = natureOf(r).watershed; return { river: 1, marsh: 1, plain: ws ? 0.6 : 0.25, coast: ws ? 0.4 : 0.15 }[r.terrain] || 0.12; }
// 가뭄에 약한 정도 (빗물에 기대는 들 > 구릉 > 강가·습지·산림)
const DROUGHT_SENS = { plain: 1, hill: 0.9, coast: 0.8, river: 0.65, forest: 0.6, mountain: 0.6, marsh: 0.5 };
function waterSev(w) { return clamp((Math.abs(w) - FLOOD_AT) / (1 - FLOOD_AT), 0, 1); }
// 그해 식량 배율
function waterFoodMul(r) {
  const w = waterOf(r), k = waterKind(w), s = 0.5 + 0.5 * waterSev(w);
  if (k === 'flood') { const e = floodExposure(r); return e >= 0.3 ? 1 - 0.25 * e * s : 1.03; }
  if (k === 'drought') return 1 - 0.22 * (DROUGHT_SENS[r.terrain] || 0.8) * s;
  return 1 + 0.05 * w;
}
// 현지 조달 배율: 가뭄에는 들에 거둘 것이 적고, 큰물에는 낮은 땅이 잠긴다
function waterForageMul(r) {
  const k = waterKind(waterOf(r));
  return k === 'drought' ? 0.7 : k === 'flood' && floodExposure(r) >= 0.6 ? 0.85 : 1;
}
// 큰물 진 수계의 강은 건너기 어렵다
function waterCrossCost(from, to) {
  if (!GEO.riverEdge[from + '|' + to]) return 0;
  return waterKind(waterOf(G.regions[from])) === 'flood' || waterKind(waterOf(G.regions[to])) === 'flood' ? 0.5 : 0;
}
// 가뭄이 든 곳에서는 사람들이 더 자주 떠난다
function waterMigrateMul(r) { return waterKind(waterOf(r)) === 'drought' ? 2 : 1; }
// 매년 땅에 남는 흔적: 큰물은 충적토를 쌓고(지력↑, 습지↑), 가뭄은 습지를 말린다
function waterLand() {
  if (!G.water) return;
  for (const r of regionList()) {
    const k = waterKind(waterOf(r)), L = landOf(r);
    if (k === 'flood' && floodExposure(r) >= 0.6) { L.soil = Math.min(L.base + 12, L.soil + 4); const d = Math.min(0.01, L.rough + L.farm * 0.05); L.wet += d; L.rough = Math.max(0, L.rough - d); normLand(L); }
    else if (k === 'drought' && L.wet > 0.02) { const d = Math.min(0.02, L.wet - 0.01); L.wet -= d; L.rough += d; normLand(L); }
  }
}
// 땅의 상처: 본래 지력 대비 잃은 정도 (전쟁·징발·점령). 회복은 해마다 12%씩
function soilScar(r) { const L = landOf(r); return Math.max(0, L.base - L.soil); }
function scarYears(r) { const d = soilScar(r); return d < 3 ? 0 : Math.ceil(Math.log(3 / d) / Math.log(0.88)); }
// 다음 해의 물을 정한다 (턴이 끝날 때). 플레이어는 그해 조건을 보고 계획할 수 있다.
function waterYear() {
  const gs = () => (rnd() + rnd() + rnd() - 1.5) * 2;
  const W = G.water || (G.water = {});
  W._g = 0.5 * (W._g || 0) + 0.5 * gs();
  const keys = new Set(regionList().map(waterKey));
  const before = {};
  for (const k of keys) { before[k] = waterKind(W[k] || 0); W[k] = +clamp(0.6 * (W[k] || 0) + 0.6 * (0.35 * W._g + 0.7 * gs()), -1, 1).toFixed(3); }
  // 수계 단위로 기록 (새로 시작된 큰물·가뭄만)
  const fl = [], dr = [];
  for (const k of keys) { const now = waterKind(W[k]); if (k.startsWith('기후:')) continue; if (now === 'flood' && before[k] !== 'flood') fl.push(k); if (now === 'drought' && before[k] !== 'drought') dr.push(k); }
  fl.forEach(k => annalWater('flood', k)); dr.forEach(k => annalWater('drought', k)); // 연대기
  if (G.player && (fl.length || dr.length)) {
    const mine = new Set(regionList().filter(r => ctlOf(r) === G.player).map(waterKey));
    const tag = k => mine.has(k) ? `${k}(우리 땅)` : k;
    log(`${fl.length ? '🌊 큰물: ' + fl.map(tag).join('·') + ' 수계' : ''}${fl.length && dr.length ? ' / ' : ''}${dr.length ? '☀ 가뭄: ' + dr.map(tag).join('·') + ' 수계' : ''}${[...fl, ...dr].some(k => mine.has(k)) ? ' — 우리 땅이 영향을 받는다' : ''}`, [...fl, ...dr].some(k => mine.has(k)) ? 'warn' : 'info');
  }
}
// 칸의 물 상태 설명
function waterText(r) {
  const w = waterOf(r), k = waterKind(w), key = waterKey(r), name = key.startsWith('기후:') ? CLIMATES[key.slice(3)].name + ' 지대' : key + ' 수계';
  const m = waterFoodMul(r), eff = [];
  if (Math.abs(m - 1) >= 0.01) eff.push(`식량 ×${m.toFixed(2)}`);
  if (k === 'flood') { eff.push('강 건너기 +0.5'); if (floodExposure(r) >= 0.6) eff.push('충적토로 지력↑'); }
  if (k === 'drought') eff.push('현지 조달 ×0.7', '이주 ×2', '습지 줄어듦');
  return { k, name, text: `${name} · ${WATER_NAMES[k]}`, eff };
}
