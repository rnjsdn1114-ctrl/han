// ===== 자연국경 규칙 (BAL.natborder로 끈다) =====
// 데이터: GEO.edgeKind(경계 성격·길이, geo.js), NATURE.zones(소지형 구역, geo.js). 칸 나누기 자체는 스위치와 무관하게 늘 자연경계다
const NBR = {
  landMix: 0.5,   // 초기 토지 구성: 대표 지형 기본값과 소지형 구성의 섞는 비율 (0 = 예전과 같음)
  vilZone: 3,     // 마을 자리 점수: 강변 들·들·해안 띠 구역이면 더함 (물가 −0.25/단위, 중심 거리 −0.3/단위와 견줌)
  aiOpen: 0.5,    // AI 공격 목표 점수: 이 칸을 얻으면 줄어드는 열린(open) 접경 길이 30단위당 (인구 1000명 = 1과 견줌)
};
const ZONE_TERRAIN = { valley: 'river', plain: 'plain', hill: 'hill', mountain: 'mountain', wetland: 'marsh', shore: 'coast' };
const nbOn = () => typeof BAL === 'undefined' || BAL.natborder !== false;
// 소지형 구역을 지형 키로 (구릉은 대표 지형이 숲이면 숲)
function zoneTerrain(kind, r) { const t = ZONE_TERRAIN[kind]; return t === 'hill' && r && r.terrain === 'forest' ? 'forest' : t; }
// 경계 a|b 의 성격과 길이 (없으면 트인 땅, 길이 0)
function edgeInfo(a, b) { return (GEO.edgeKind && GEO.edgeKind[a + '|' + b]) || { kind: 'open', len: 0, strength: 0 }; }
// 세력의 접경: 다른 세력이 지배하는 칸과 맞닿은 경계 길이를 성격별로. G 밖에 캐시를 두지 않고 매번 계산한다
function frontierOf(fid) {
  const out = { river: 0, ridge: 0, open: 0, total: 0 };
  for (const r of regionList()) { if (ctlOf(r) !== fid) continue;
    for (const n of GEO.adj[r.id]) { const o = ctlOf(G.regions[n]); if (!o || o === fid) continue; const e = edgeInfo(r.id, n), L = e.len || 1; out[e.kind] += L; out.total += L; } }
  return out;
}
// 자연국경 비율: 다른 세력과 맞닿은 경계 길이 중 강·산줄기 경계의 비율 (0~1, 접경이 없으면 1)
function naturalFrontier(fid) { const f = frontierOf(fid); return f.total ? (f.river + f.ridge) / f.total : 1; }
// fid가 rid를 얻으면 열린 접경이 얼마나 줄어드는가 (양수 = 줄어듦). 우리 칸과의 열린 경계는 사라지고, 다른 세력 칸과의 열린 경계는 새로 생긴다
function openGain(fid, rid) {
  let g = 0;
  for (const n of GEO.adj[rid]) { const o = ctlOf(G.regions[n]), e = edgeInfo(rid, n); if (e.kind !== 'open') continue; const L = e.len || 1;
    if (o === fid) g += L; else if (o) g -= L; }
  return g;
}
// AI 공격 목표 점수 보정 (ai.js)
function aiNatBonus(fid, rid) { return nbOn() ? NBR.aiOpen * openGain(fid, rid) / 30 : 0; }
// 초기 토지 기본값: 대표 지형 기본값(LAND_T[terrain])과 소지형 구성의 가중 평균을 섞는다 (supply.js initLand)
function landBaseOf(r) {
  const B = LAND_T[r.terrain], zs = nbOn() && NATURE.zones ? NATURE.zones[r.id] : null;
  if (!zs || !zs.length || !NBR.landMix) return B;
  const out = {}; for (const k of LAND_KEYS) { let z = 0; for (const s of zs) z += s.share * LAND_T[zoneTerrain(s.kind, r)][k]; out[k] = (1 - NBR.landMix) * B[k] + NBR.landMix * z; }
  out.soil = B.soil; out.max = B.max; return out;
}
// 경계 조우전의 수비 지형: 공격군이 들어오는 경계에 맞닿은 수비 칸의 구역 (war.js battle)
function edgeBattleTerrain(rid, from) {
  if (!nbOn() || !NATURE.zoneFacing) return null;
  const z = NATURE.zoneFacing(rid, from); return z ? zoneTerrain(z, G.regions[rid]) : null;
}
// 마을 자리 점수 보정 (game.js placeVillage)
function vilZoneBonus(x, y) { if (!nbOn() || !NATURE.zoneAt) return 0; const z = NATURE.zoneAt(x, y); return z === 'valley' || z === 'plain' || z === 'shore' ? NBR.vilZone : 0; }
