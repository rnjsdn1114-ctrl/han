#!/usr/bin/env node
// HAN 헤드리스 실행기: 브라우저 없이 규칙 코드(js/)만 불러와 AI끼리 N년을 돌리고 지표를 기록한다.
// 플레이어 자리도 AI가 맡는다. 판마다 G.rng 씨앗이 고정이라 같은 코드·같은 씨앗이면 같은 역사가 나온다.
//
//   node tools/sim.js --seeds 1-30 --years 500 --out results/baseline.json [--jobs 4] [--start miryang]
//   node tools/sim.js --verify 7 --years 200     같은 씨앗을 두 번 돌려 상태 해시가 같은지 확인
//   --root DIR: 다른 폴더(예: 기준선용 git worktree)의 js/ 규칙을 불러온다. 돌리는 도중 파일을 고쳐도 섞이지 않게 쓴다.
//   --set cohesion=0,gentry=0: 규칙 스위치(BAL, js/dynasty.js)를 바꿔 한 규칙만 끄고 돌린다
//   옵션: --allmil (모든 세력 군사 성향), --passive (플레이어 세력은 아무것도 하지 않음), --quiet
//
// 출력 JSON: { meta, runs: [ { seed, ms, errors, checks, series: [10년마다 지표], summary } ] }
// 분포 비교와 그래프는 tools/report.js 가 만든다.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const { fork } = require('child_process');
const ROOT_ARG = process.argv.indexOf('--root'), ROOT = ROOT_ARG > 0 ? path.resolve(process.argv[ROOT_ARG + 1]) : path.join(__dirname, '..');


function parseArgs(argv) {
  const o = { seeds: '1-5', years: 500, out: null, jobs: Math.max(1, require('os').cpus().length), start: 'miryang', root: null, verify: null, allmil: false, passive: false, quiet: false, worker: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''), v = argv[i + 1];
    if (['allmil', 'passive', 'quiet', 'worker'].includes(k)) o[k] = true;
    else { o[k] = ['years', 'jobs', 'verify'].includes(k) ? +v : v; i++; }
  }
  return o;
}
function seedList(s) { const out = []; for (const part of String(s).split(',')) { const [a, b] = part.split('-').map(Number); for (let x = a; x <= (b || a); x++) out.push(x); } return out; }

// ---------- 한 판 ----------
// 규칙 파일은 index.html 의 <script> 순서대로, 화면 전용(ui·ui_*·pixelmap 등)만 빼고 불러온다
const RULE_FILES = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="js\/(\w+)\.js"/g)].map(m => m[1]).filter(f => !/^(ui|viz|pixelmap)_/.test(f) && !['ui', 'pixelmap', 'techview', 'autoview', 'viz', 'annalsview'].includes(f));
const SRC = RULE_FILES.map(f => fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8')).join('\n;\n');
const DRIVER = fs.readFileSync(path.join(ROOT, 'tools', 'sim_driver.js'), 'utf8');
function makeCtx(opt) {
  const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub(), apply: () => stub(), set: () => true });
  const ctx = { console, OPT: opt, localStorage: { getItem() { return null; }, setItem() {} }, document: stub(), window: stub(), setTimeout: () => 0, structuredClone };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\n;\n' + DRIVER, ctx, { filename: 'han-rules.js' });
  return ctx;
}
function runSeed(seed, opt) {
  const t0 = Date.now();
  const set = {}; if (opt.set) for (const kv of String(opt.set).split(',')) { const [k, v] = kv.split('='); set[k] = v !== '0' && v !== 'false'; }
  const ctx = makeCtx({ start: opt.start, allmil: opt.allmil, passive: opt.passive, set });
  ctx.SIM.init(seed);
  for (let y = 0; y < opt.years; y++) ctx.SIM.step();
  const res = ctx.SIM.result();
  res.seed = seed; res.ms = Date.now() - t0;
  res.hash = crypto.createHash('sha1').update(ctx.SIM.stateJSON()).digest('hex').slice(0, 16);
  return res;
}

// ---------- 병렬 ----------
function runAll(seeds, opt) {
  return new Promise(resolve => {
    const queue = seeds.slice(), runs = [], jobs = Math.min(opt.jobs, seeds.length); let live = 0;
    const next = () => {
      if (!queue.length) { if (!live) resolve(runs.sort((a, b) => a.seed - b.seed)); return; }
      const seed = queue.shift(); live++;
      const w = fork(__filename, ['--worker', '--root', ROOT, '--years', opt.years, '--start', opt.start, ...(opt.set ? ['--set', opt.set] : []), ...(opt.allmil ? ['--allmil'] : []), ...(opt.passive ? ['--passive'] : [])]);
      w.on('message', r => { runs.push(r); if (!opt.quiet) console.log(`seed ${r.seed}: ${(r.ms / 1000).toFixed(1)}s, 오류 ${r.errors.length}, 세력 ${r.summary.aliveEnd}, 패권 교체 ${r.summary.hegemonyChanges}`); w.kill(); live--; next(); });
      w.send(seed);
    };
    for (let i = 0; i < jobs; i++) next();
  });
}

const opt = parseArgs(process.argv.slice(2));
if (opt.worker) process.on('message', seed => process.send(runSeed(seed, opt)));
else if (opt.verify != null) {
  const a = runSeed(opt.verify, opt), b = runSeed(opt.verify, opt);
  console.log(`seed ${opt.verify} × ${opt.years}년: ${a.hash} / ${b.hash} → ${a.hash === b.hash ? '같음 (재현됨)' : '다름 (재현 안 됨!)'}`);
  process.exit(a.hash === b.hash ? 0 : 1);
} else {
  const t0 = Date.now();
  runAll(seedList(opt.seeds), opt).then(runs => {
    const out = { meta: { root: ROOT, set: opt.set || '', seeds: opt.seeds, years: opt.years, start: opt.start, allmil: opt.allmil, passive: opt.passive, wallSec: Math.round((Date.now() - t0) / 1000), date: new Date().toISOString() }, runs };
    if (opt.out) { fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true }); fs.writeFileSync(opt.out, JSON.stringify(out)); }
    const errs = runs.reduce((s, r) => s + r.errors.length, 0);
    console.log(`\n${runs.length}판 × ${opt.years}년, ${out.meta.wallSec}초 (판당 평균 ${(runs.reduce((s, r) => s + r.ms, 0) / runs.length / 1000).toFixed(1)}초), 오류 ${errs}건${opt.out ? ' → ' + opt.out : ''}`);
  });
}
