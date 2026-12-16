// ===== HAN 지역(프로빈스) =====
// 지역은 자연 경계로 묶인 칸 묶음이며 소유 단위가 아니다 (data.js의 PROVINCES).
// 여기서는 지역 단위 집계만 계산한다: 인구·농지·식량, 중심 취락(끌림이 가장 큰 곳), 지역 패권(누가 지역 인구를 얼마나 다스리나), 이웃 지역과의 연결.
// 모든 값은 게임 상태에서 매번 계산하며 저장하지 않는다.

const PROV_OF = {}; for (const p of PROVINCES) for (const c of p.cells) PROV_OF[c] = p.id;
const PROV_BY = Object.fromEntries(PROVINCES.map(p => [p.id, p]));
const provinceOf = rid => PROV_BY[PROV_OF[rid]];

// 취락의 끌림: 사람·물자·권위가 모이는 정도 (중심 취락 판정에 쓴다)
function settlementPull(r) {
  if (r.wild) return 0;
  const river = GEO.adj[r.id].some(n => GEO.riverEdge[r.id + '|' + n]);
  return mainPop(r) * (1 + 0.6 * hubOf(r.id)) * (1 + 0.15 * bl(r, 'market') + 0.1 * bl(r, 'walls') + 0.1 * bl(r, 'road'))
    * (river || r.coastal ? 1.1 : 1) * (1 + 0.04 * (r.culture || 0)) * (r.occ > 0 ? 0.7 : 1);
}

function provinceStats(pid) {
  const C = scache('pv', false); if (C[pid]) return C[pid];
  const p = PROV_BY[pid], out = { id: pid, p, pop: 0, settled: 0, wild: 0, vil: 0, food: 0, farm: 0, forest: 0, soil: 0, settles: [], share: {}, center: null, cocenter: null };
  let area = 0;
  for (const id of p.cells) {
    const r = G.regions[id], L = landOf(r), a = GEO.area[id] || 1;
    area += a; out.farm += L.farm * a; out.forest += L.forest * a; out.soil += L.soil * a;
    if (r.wild) { out.wild++; continue; }
    out.settled++; out.pop += r.pop; out.vil += r.vil.length;
    out.food += regionProd(r, r.owner ? G.factions[r.owner] : null).food;
    const k = ctlOf(r) || 'indep'; out.share[k] = (out.share[k] || 0) + r.pop;
    out.settles.push({ rid: id, name: r.polity || r.name, pop: mainPop(r), pull: settlementPull(r) });
    for (const v of r.vil) out.settles.push({ rid: id, name: v.name, pop: villagePop(r, v), village: true });
  }
  out.farm /= area; out.forest /= area; out.soil /= area;
  out.settles.sort((a, b) => b.pop - a.pop);
  // 중심 취락: 끌림이 가장 큰 곳. 2위가 85% 이상이면 공동 중심
  const cs = out.settles.filter(s => !s.village).sort((a, b) => b.pull - a.pull);
  if (cs.length) { out.center = cs[0].rid; if (cs[1] && cs[1].pull >= cs[0].pull * 0.85) out.cocenter = cs[1].rid; }
  // 지역 패권: 지역 정착 인구 중 각 세력(직접 지배+복속)이 다스리는 비율
  out.hege = Object.entries(out.share).map(([k, v]) => ({ k, v: out.pop ? v / out.pop : 0 })).sort((a, b) => b.v - a.v);
  const top = out.hege[0];
  out.hegeText = !top ? '사람이 살지 않음'
    : top.k === 'indep' ? (top.v >= 0.99 ? '독립 취락들의 땅' : top.v >= 0.6 ? '대부분 독립 취락' : '독립 취락과 세력이 섞여 있음')
    : top.v >= 0.99 ? `${G.factions[top.k].name}의 땅`
    : top.v >= 0.6 ? `${G.factions[top.k].name} 우세`
    : '여러 세력이 나눠 가짐';
  return (C[pid] = out);
}

// 이웃 지역과 어떻게 이어지는가: 강길·바닷길·평지·고개
function provinceLinks(pid) {
  const p = PROV_BY[pid], link = {};
  for (const a of p.cells) for (const b of GEO.adj[a]) {
    const q = PROV_OF[b]; if (q === pid) continue;
    const L = link[q] = link[q] || { river: 0, sea: 0, pass: 0, land: 0 };
    if (GEO.riverEdge[a + '|' + b]) L.river++;
    else if (NATURE.passEdge[a + '|' + b]) L.pass++;
    else if (G.regions[a].coastal && G.regions[b].coastal) L.sea++;
    else L.land++;
  }
  return Object.entries(link).map(([q, L]) => ({
    q, L, w: L.river * 2 + L.sea * 1.8 + L.land - L.pass * 0.3,
    text: [L.river && '강길', L.sea && '바닷길', L.land && '평지', L.pass && '고개 넘어'].filter(Boolean).join('·'),
  })).sort((a, b) => b.w - a.w);
}

// 지역 이름 배치: 칸 중심들의 면적 가중 평균과 주축 방향 (강줄기·분지의 긴 방향을 따른다)
function provinceLabelGeom(pid) {
  const p = PROV_BY[pid]; let sx = 0, sy = 0, sw = 0;
  for (const c of p.cells) { const [x, y] = GEO.center[c], w = GEO.area[c] || 1; sx += x * w; sy += y * w; sw += w; }
  const mx = sx / sw, my = sy / sw; let xx = 0, yy = 0, xy = 0;
  for (const c of p.cells) { const [x, y] = GEO.center[c], w = GEO.area[c] || 1; xx += w * (x - mx) ** 2; yy += w * (y - my) ** 2; xy += w * (x - mx) * (y - my); }
  let ang = p.cells.length > 1 ? 0.5 * Math.atan2(2 * xy, xx - yy) * 180 / Math.PI : 0;
  ang = Math.max(-32, Math.min(32, ang));
  return { x: mx, y: my, ang, size: Math.max(10, Math.min(22, Math.sqrt(sw) * 0.13)) };
}
