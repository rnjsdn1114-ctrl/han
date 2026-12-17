#!/usr/bin/env node
// tools/sim.js 결과 JSON 여러 개를 분포(중앙값·사분위)로 비교한다.
//   node tools/report.js results/baseline.json results/stage1.json [--md 표.md] [--html results/graphs.html]
// 성공 기준(docs/BALANCE_LOG.md, [가설])에 대한 통과 여부도 함께 적는다.
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), files = [], opt = {};
for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i]; else files.push(args[i]); }
// results/*.json 은 저장소에 없다(.gitignore). 먼저 sim.js --out 으로 만들거나 archive/sim-results-backup-2026-12-17 브랜치에서 꺼낸다
const missing = files.filter(f => !fs.existsSync(f));
if (!files.length || missing.length) {
  console.error(files.length ? `결과 파일이 없습니다: ${missing.join(', ')}` : '비교할 결과 JSON을 지정하세요.');
  console.error('만들기: node tools/sim.js --seeds 1-30 --years 500 --out results/x.json');
  console.error('예전 결과: git fetch origin archive/sim-results-backup-2026-12-17 && git restore --source=FETCH_HEAD --worktree results/');
  process.exit(1);
}
const sets = files.map(f => ({ name: path.basename(f, '.json'), d: JSON.parse(fs.readFileSync(f, 'utf8')) }));

const q = (a, p) => { a = a.filter(x => x != null && !Number.isNaN(x)); if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const f2 = v => v == null ? '–' : Math.abs(v) >= 100 ? Math.round(v).toString() : (+v.toFixed(2)).toString();
const dist = a => `${f2(q(a, 0.5))} [${f2(q(a, 0.25))}–${f2(q(a, 0.75))}]`;
const at = (run, t, k) => { const s = run.series.find(x => x.t === t) || run.series[run.series.length - 1]; return s[k]; };
const secTot = s => Object.values(s.sec).reduce((a, b) => a + b, 0);

// 지표: [이름, 판마다 값, 기준(중앙값을 받아 통과 여부), 기준 설명]
const METRICS = [
  ['패권 교체 (20년 이상 유지)', r => r.summary.hegemonyChanges, m => m >= 2, '≥ 2'],
  ['세력 수 반등 구간', r => r.summary.rebounds, m => m >= 1, '≥ 1'],
  ['최강자 비중 최고점', r => r.summary.topSharePeak],
  ['최고점 뒤 최대 낙폭', r => r.summary.topDrawdown],
  ['낙폭 30% 이상인 판의 비율', null, null, '≥ 0.5', rs => rs.filter(r => r.summary.topDrawdown >= 0.3).length / rs.length, v => v >= 0.5],
  ['400년 시점 모든 기술 완성 비율', r => r.summary.allTechAt400, m => m <= 0.3, '≤ 0.3'],
  ['안정도 정체 세력 비율 (70↑ 50년↑)', r => r.summary.stagnantShare, m => m <= 0.2, '≤ 0.2'],
  ['분열 사건 (새 세력 탄생)', r => r.summary.splits, m => m >= 5 && m <= 15, '5–15'],
  ['마지막 세력 수', r => r.summary.aliveEnd, m => m >= 2, '≥ 2'],
  ['가장 적었던 세력 수', r => r.summary.aliveMin],
  ['집중도 HHI (마지막)', r => r.summary.hhiEnd],
  ['기술 퇴화 사건', r => r.summary.ev.techLoss || 0],
  ['기술 수 격차 (마지막, 최대−최소)', r => { const x = r.series[r.series.length - 1]; return x.techMax - x.techMin; }],
  ['전쟁 선포', r => r.summary.ev.declare],
  ['전투', r => r.summary.ev.battle],
  ['취락·복속 이탈 합계', r => secTot(r.summary)],
  ['  ㄴ 낮은 안정도로 직할지 반기', r => r.summary.sec.rebel_lowstab],
  ['  ㄴ 낮은 안정도로 복속지 이탈', r => r.summary.sec.sub_lowstab],
  ['  ㄴ 호감 낮은 복속지 이탈', r => r.summary.sec.sub_op],
  ['  ㄴ 속국 독립', r => r.summary.sec.vassal_indep],
  ['  ㄴ 반란 사건', r => r.summary.sec.event_rebel],
  ['안정도 중앙값 (100년)', r => at(r, 100, 'stabMed')],
  ['안정도 중앙값 (250년)', r => at(r, 250, 'stabMed')],
  ['안정도 중앙값 (마지막)', r => r.series[r.series.length - 1].stabMed],
  ['기술 수 평균 (100년)', r => at(r, 100, 'techMean')],
  ['재화 보유 평균 (마지막)', r => r.series[r.series.length - 1].wealthMean],
  ['식량 보유 평균 (마지막)', r => r.series[r.series.length - 1].foodMean],
  ['직할 취락 최대 (마지막)', r => r.series[r.series.length - 1].regMax],
  ['기술 절반 도달 (년)', r => r.summary.techHalfT],
  ['기술 80% 도달 (년)', r => r.summary.tech80T],
  ['첫 국가 선포 (년)', r => r.summary.firstStateT],
  ['미개척지 (시작)', r => r.summary.wild0],
  ['미개척지 (100년)', r => r.summary.wild100],
  ['미개척지 (200년)', r => r.summary.wild200],
  ['미개척지 (300년)', r => r.summary.wild300],
  ['독립 취락 (시작)', r => r.summary.free0],
  ['독립 취락 (50년)', r => r.summary.free50],
  ['독립 취락 (100년)', r => r.summary.free100],
  ['독립 취락 (200년)', r => r.summary.free200],
  ['독립 취락 (300년)', r => r.summary.free300],
  ['독립 취락에서 솟은 새 세력', r => r.summary.emerged],
  ['최강자 비중 (300년)', r => r.summary.topShare300],
  ['세력 수명 중앙값 (사라진 세력)', r => q(r.summary.lifespans, 0.5)],
];

let md = `| 지표 | 기준 | ${sets.map(s => `${s.name} (${s.d.runs.length}판×${s.d.meta.years}년)`).join(' | ')} |\n|---|---|${sets.map(() => '---').join('|')}|\n`;
for (const [name, get, pass, crit, agg, aggPass] of METRICS) {
  const cells = sets.map(s => {
    if (agg) { const v = agg(s.d.runs); return `${f2(v)}${aggPass ? (aggPass(v) ? ' ✓' : ' ✗') : ''}`; }
    const vals = s.d.runs.map(get), m = q(vals, 0.5);
    return dist(vals) + (pass && m != null ? (pass(m) ? ' ✓' : ' ✗') : '');
  });
  md += `| ${name} | ${crit || ''} | ${cells.join(' | ')} |\n`;
}
md += `\n값은 판들의 중앙값 [1사분위–3사분위]. ✓/✗는 중앙값이 성공 기준([가설])을 만족하는지.\n`;
const errs = sets.map(s => `${s.name}: 오류 ${s.d.runs.reduce((a, r) => a + r.errors.length, 0)}건, 상태 이상 ${[...new Set(s.d.runs.flatMap(r => r.checks))].join(', ') || '없음'}, 판당 ${(s.d.runs.reduce((a, r) => a + r.ms, 0) / s.d.runs.length / 1000).toFixed(0)}초`);
md += '\n' + errs.map(e => `- ${e}`).join('\n') + '\n';
console.log(md);
if (opt.md) fs.writeFileSync(opt.md, md);

// ---------- 그래프 HTML: 판들의 중앙값 선 + 사분위 띠 ----------
if (opt.html) {
  const COLORS = ['#7a5c2e', '#2e6b7a', '#8a3b3b', '#4b7a2e', '#6b4b8a'];
  const chart = (title, key, yMax, fmt) => {
    const W = 560, H = 220, L = 44, B = 28, T = 24, R = 12;
    const maxT = Math.max(...sets.map(s => s.d.meta.years));
    const X = t => L + (W - L - R) * t / maxT, Y = v => T + (H - T - B) * (1 - v / yMax);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><text x="${L}" y="16" class="tt">${title}</text>`;
    for (let i = 0; i <= 4; i++) { const v = yMax * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${L - 6}" y="${Y(v) + 4}" class="ax" text-anchor="end">${fmt(v)}</text>`; }
    for (let t = 0; t <= maxT; t += 100) g += `<text x="${X(t)}" y="${H - 8}" class="ax" text-anchor="middle">${t}년</text>`;
    sets.forEach((s, si) => {
      const ts = s.d.runs[0].series.map(x => x.t);
      const band = ts.map(t => { const v = s.d.runs.map(r => (r.series.find(x => x.t === t) || {})[key]); return [t, q(v, 0.25), q(v, 0.5), q(v, 0.75)]; });
      g += `<path d="M${band.map(b => `${X(b[0])},${Y(b[3])}`).join('L')}L${band.slice().reverse().map(b => `${X(b[0])},${Y(b[1])}`).join('L')}Z" fill="${COLORS[si % 5]}" opacity="0.15"/>`;
      g += `<path d="M${band.map(b => `${X(b[0])},${Y(b[2])}`).join('L')}" fill="none" stroke="${COLORS[si % 5]}" stroke-width="2"/>`;
    });
    return g + '</svg>';
  };
  const legend = sets.map((s, i) => `<span><i style="background:${COLORS[i % 5]}"></i>${s.name}</span>`).join('');
  const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>HAN 밸런스 시뮬레이션</title><style>
body{font-family:system-ui,sans-serif;background:#f6f1e7;color:#2b2418;margin:24px;max-width:1200px}h1{font-size:20px}.grid{stroke:#d9cfbb}.ax{font-size:11px;fill:#6b5f4a}.tt{font-size:13px;font-weight:600;fill:#2b2418}
.charts{display:flex;flex-wrap:wrap;gap:16px}.lg span{margin-right:16px}.lg i{display:inline-block;width:12px;height:12px;margin-right:4px;vertical-align:-1px}
table{border-collapse:collapse;font-size:13px;margin-top:16px}td,th{border:1px solid #d9cfbb;padding:4px 8px;text-align:left}</style></head><body>
<h1>HAN 밸런스 시뮬레이션</h1><p class="lg">${legend} · 선은 판들의 중앙값, 띠는 1–3사분위</p>
<div class="charts">${chart('살아 있는 세력 수', 'alive', 18, v => Math.round(v))}${chart('최강 세력의 인구 비중', 'topShare', 1, v => Math.round(v * 100) + '%')}${chart('안정도 평균', 'stabMean', 100, v => Math.round(v))}${chart('모든 기술을 완성한 세력 비율', 'allTech', 1, v => Math.round(v * 100) + '%')}${chart('집중도 HHI', 'hhi', 1, v => v.toFixed(2))}${chart('진행 중인 전쟁 수', 'wars', 6, v => Math.round(v))}</div>
${mdToTable(md)}</body></html>`;
  fs.writeFileSync(opt.html, html);
  console.log('그래프 → ' + opt.html);
}
function mdToTable(m) {
  const rows = m.split('\n').filter(l => l.startsWith('|') && !l.startsWith('|---'));
  return '<table>' + rows.map((l, i) => '<tr>' + l.split('|').slice(1, -1).map(c => i ? `<td>${c.trim()}</td>` : `<th>${c.trim()}</th>`).join('') + '</tr>').join('') + '</table>';
}
