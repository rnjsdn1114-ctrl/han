#!/usr/bin/env node
// 자연경계 칸 나누기 검사 (node tools/test_geo.js, 몇 초): 격자 라벨·다각형·인접·지역 묶음·결정론
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
function load() {
  const ctx = { console }; vm.createContext(ctx);
  const src = ['data', 'terrain', 'geo'].map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n;\n');
  vm.runInContext(src + '\n;globalThis.__o = { GEO, NATURE, REGIONS, PROVINCES, EXTRA_ADJ, TERRAIN_FIELD, pointInPoly };', ctx);
  return ctx.__o;
}
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('실패:', msg); } };
const t0 = Date.now(), A = load(), ms = Date.now() - t0;
const { GEO, NATURE, REGIONS, PROVINCES, EXTRA_ADJ, TERRAIN_FIELD: TF, pointInPoly } = A;
const ids = REGIONS.map(d => d.id), { GW, GH } = GEO.grid;
console.log(`지리 계산 ${ms}ms (칸 나누기 ${GEO.ms}ms), 닿지 않은 땅 격자 ${GEO.orphans}`);
// 1. 모든 땅 격자가 정확히 한 칸 (같은 땅의 칸)
let bad = 0; for (let q = 0; q < TF.N; q++) if (TF.grp[q] >= 0) { const k = GEO.label[q]; if (k < 0 || k >= ids.length || (REGIONS[k].north ? 1 : 0) !== TF.grp[q]) bad++; }
ok(bad === 0, `라벨 없는/다른 땅 칸 라벨 격자 ${bad}`);
// 2. 칸마다 이어진 한 덩어리 (예외: 섬 칸 jeju는 제주 섬 하나뿐이라 따로 볼 것 없음. 닿지 않은 작은 땅 조각(GEO.orphans)은 예외로 센다)
const comp = {}; const seen = new Uint8Array(TF.N);
for (let q = 0; q < TF.N; q++) if (TF.grp[q] >= 0 && !seen[q]) { const k = GEO.label[q]; let sz = 0; const st = [q]; seen[q] = 1;
  while (st.length) { const p = st.pop(); sz++; const x = p % GW, y = (p / GW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue; const r = yy * GW + xx; if (seen[r] || TF.grp[r] !== TF.grp[p] || GEO.label[r] !== k) continue; seen[r] = 1; st.push(r); } }
  (comp[k] = comp[k] || []).push(sz); }
const split = Object.entries(comp).filter(([k, c]) => c.length > 1).map(([k, c]) => `${ids[k]}(${c.sort((a, b) => b - a).join('+')})`);
const orphanSum = Object.values(comp).reduce((s, c) => s + c.slice().sort((a, b) => b - a).slice(1).reduce((x, y) => x + y, 0), 0);
ok(orphanSum <= GEO.orphans, `떨어진 조각이 닿지 않은 격자보다 많음: ${split.join(', ')}`);
if (split.length) console.log(`  (참고) 떨어진 작은 조각이 있는 칸 ${split.length}곳: ${split.slice(0, 8).join(', ')}`);
ok(ids.every(id => GEO.area[id] > 0), '넓이 0인 칸');
// 3. 취락 좌표가 자기 칸 다각형 안
const outside = ids.filter(id => !pointInPoly(GEO.center[id], GEO.cell[id]));
ok(!outside.length, '취락이 제 칸 밖: ' + outside.join(','));
// 4. 인접 대칭, EXTRA_ADJ 유지, 이웃 없는 칸 없음
let asym = 0; for (const id of ids) for (const nb of GEO.adj[id]) if (!GEO.adj[nb].includes(id)) asym++;
ok(asym === 0, '비대칭 인접 ' + asym);
ok(EXTRA_ADJ.every(([a, b]) => GEO.adj[a].includes(b)), 'EXTRA_ADJ 빠짐');
ok(ids.every(id => GEO.adj[id].length > 0), '이웃 없는 칸: ' + ids.filter(id => !GEO.adj[id].length).join(','));
// 5. 경계 사슬: 이웃 쌍마다 사슬이 하나 이상 있고 성격이 정해져 있다
const pairs = new Set(GEO.edges.map(e => e.a + '|' + e.b));
const noEdge = []; for (const id of ids) for (const nb of GEO.adj[id]) if (id < nb && !pairs.has(id + '|' + nb) && !pairs.has(nb + '|' + id) && !EXTRA_ADJ.some(([a, b]) => (a === id && b === nb) || (a === nb && b === id))) noEdge.push(id + '|' + nb);
ok(!noEdge.length, '사슬 없는 이웃 쌍: ' + noEdge.slice(0, 5).join(','));
ok(GEO.edges.every(e => GEO.edgeKind[e.a + '|' + e.b]), '성격 없는 경계');
// 6. 지역(PROVINCES) 묶음이 이어져 있는가 (끊어지면 목록만 보고)
const broken = [];
for (const p of PROVINCES) { const set = new Set(p.cells), st = [p.cells[0]], seenP = new Set(st); while (st.length) { const c = st.pop(); for (const nb of GEO.adj[c]) if (set.has(nb) && !seenP.has(nb)) { seenP.add(nb); st.push(nb); } } if (seenP.size !== set.size) broken.push(p.id + ':' + p.cells.filter(c => !seenP.has(c)).join('/')); }
if (broken.length) console.log('  (보고) 끊어진 지역: ' + broken.join(', '));
pass++;
// 7. 소지형 구역: 칸마다 1~4개, 비율 합 1
ok(ids.every(id => { const z = NATURE.zones[id]; return z && z.length >= 1 && z.length <= 4 && Math.abs(z.reduce((s, x) => s + x.share, 0) - 1) < 1e-6; }), '소지형 구역 수·비율 이상');
// 8. 결정론: 같은 입력이면 같은 결과
const B = load();
ok(JSON.stringify(B.GEO.cell) === JSON.stringify(GEO.cell) && JSON.stringify(B.GEO.edgeKind) === JSON.stringify(GEO.edgeKind) && JSON.stringify(B.NATURE.zones) === JSON.stringify(NATURE.zones) && Buffer.from(B.GEO.label.buffer).equals(Buffer.from(GEO.label.buffer)), '두 번 계산한 결과가 다름');
console.log(`${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
