// tools/sim.js 가 규칙 코드와 같은 vm 컨텍스트에서 실행하는 구동기. 규칙을 바꾸지 않고, 함수를 감싸 사건을 센다.
// 모든 무작위는 규칙 난수(rnd → G.rng)만 쓴다. 그래야 같은 씨앗에서 같은 역사가 나온다.
var SIM = (function () {
  const ev = { declare: 0, battle: 0, occupy: 0, eliminate: 0, peace: 0, stage: 0, state: 0 };
  const sec = { rebel_lowstab: 0, sub_lowstab: 0, sub_op: 0, vassal_indep: 0, event_rebel: 0 };
  const born = {}, died = {}, techYear = {}, streak = {}, stagnant = new Set(), everSeen = new Set();
  const lostSeen = new Set(), evc = {}, causes = {}, splitSizes = [], leaders = [], counts = [], series = [], errors = [], checks = new Set();
  const reforms = []; let y0 = 0, years = 0, peak = { share: 0, fid: null, t: 0 }, nTech = 0;

  const wrap = (name, fn) => { const orig = globalThis[name]; globalThis[name] = function (...a) { fn(...a); return orig.apply(this, a); }; };
  function hooks() {
    // 화면용 계산 끄기: 저장(JSON 직렬화)과 로그 숫자 서식(toLocaleString)은 결과와 무관하고 느리다
    globalThis.saveGame = () => true;
    Number.prototype.toLocaleString = function () { return String(Math.round(this)); };
    wrap('declareWar', a => { ev.declare++; const f = G.factions[a]; const k = (f && f.warCause) || (f && f.isPlayer ? 'player' : 'other'); causes[k] = (causes[k] || 0) + 1; });
    if (typeof splitOff === 'function') wrap('splitOff', (f, r) => { splitSizes.push(1 + GEO.adj[r.id].filter(n => G.regions[n].owner === f.id).length); });
    if (typeof reformForm === 'function') wrap('reformForm', (fid, id, k) => { reforms.push(k); });
    wrap('makePeace', () => ev.peace++);
    wrap('recordBattle', () => ev.battle++);
    wrap('occupy', () => ev.occupy++);
    wrap('advanceStage', () => ev.stage++);
    wrap('declareState', () => ev.state++);
    wrap('eliminate', f => { ev.eliminate++; died[f.id] = years; });
    if (EVENTS.apply) { const oa = EVENTS.apply; EVENTS.apply = function (f, E, r, i) { evc[E.id] = (evc[E.id] || 0) + 1; return oa.call(this, f, E, r, i); }; }
    wrap('log', text => {
      const t = String(text);
      if (/반기를 들고 독립했다/.test(t)) sec.rebel_lowstab++;
      else if (/혼란을 틈타 복속 관계를 끊고/.test(t)) sec.sub_lowstab++;
      else if (/복속을 거부하고 독립했다/.test(t)) sec.sub_op++;
      else if (/지배에서 벗어나 독립을 선언했다/.test(t)) sec.vassal_indep++;
      else if (/떨어져 나가 독립 취락이 되었다/.test(t)) sec.event_rebel++;
    });
  }
  const liveF = () => Object.values(G.factions).filter(f => f.alive);
  const landF = () => liveF().filter(f => owned(f.id).length);
  const q = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;

  function check() {
    const bad = [];
    const walk = (o, p, d) => { if (d > 4 || o == null) return; for (const k in o) { const v = o[k]; if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`NaN/무한대 ${p}.${k}`); else if (typeof v === 'object') walk(v, p + '.' + k, d + 1); } };
    for (const f of Object.values(G.factions)) walk(f, 'faction', 0);
    for (const r of Object.values(G.regions)) {
      walk(r, 'region', 0);
      if (r.owner && !(G.factions[r.owner] && G.factions[r.owner].alive)) bad.push('죽은 세력의 직할지');
      if (r.subOf && !(G.factions[r.subOf] && G.factions[r.subOf].alive)) bad.push('죽은 세력의 복속지');
      if (r.owner && r.subOf) bad.push('직할이면서 복속');
      if (r.wild && (r.owner || r.subOf)) bad.push('미개척지인데 소유됨');
    }
    for (const a of Object.values(G.armies)) {
      walk(a, 'army', 0);
      if (!G.factions[a.fid] || !G.factions[a.fid].alive) bad.push('죽은 세력의 군대');
      if (!G.regions[a.loc]) bad.push('군대 위치 없음');
    }
    for (const f of liveF()) { for (const k in f.stock) if (f.stock[k] < -50) bad.push('자원 크게 음수: ' + k); }
    bad.forEach(b => checks.add(b));
  }

  function record() {
    const fs = landF(), pops = fs.map(f => f.pop + f.subPop), tot = pops.reduce((s, x) => s + x, 0) || 1;
    let top = null, topP = -1; fs.forEach((f, i) => { if (pops[i] > topP) { topP = pops[i]; top = f; } });
    const share = topP / tot;
    leaders.push(top ? top.id : null); counts.push(liveF().length);
    if (share > peak.share) peak = { share, fid: top.id, t: years };
    for (const f of Object.values(G.factions)) if (!f.alive && everSeen.has(f.id) && died[f.id] == null) died[f.id] = years; // 병합·소멸
    for (const f of liveF()) {
      if (!everSeen.has(f.id)) { everSeen.add(f.id); if (born[f.id] == null) born[f.id] = years; }
      streak[f.id] = f.stab >= 70 ? (streak[f.id] || 0) + 1 : 0;
      if (streak[f.id] > 50) stagnant.add(f.id);
      for (const t of f.techs) { const k = f.id + '|' + t; if (techYear[k] == null) techYear[k] = years; }
      for (const t in (f.techLost || {})) { const k = f.id + '|' + t + '|' + f.techLost[t]; if (!lostSeen.has(k)) { lostSeen.add(k); ev.techLoss = (ev.techLoss || 0) + 1; } }
    }
    if (years % 10 === 0) {
      const stabs = fs.map(f => f.stab), techs = fs.map(f => f.techs.length);
      let wars = 0; for (const k in G.rel) if (G.rel[k].war) wars++;
      series.push({
        t: years, year: G.year, alive: liveF().length, landed: fs.length,
        stabMean: +mean(stabs).toFixed(1), stabMed: +q(stabs, 0.5).toFixed(1), stabDec: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map(p => +q(stabs, p).toFixed(0)),
        techMean: +mean(techs).toFixed(1), techMin: Math.min(...techs), techMax: Math.max(...techs), allTech: +(fs.filter(f => f.techs.length >= nTech).length / Math.max(1, fs.length)).toFixed(3),
        wealthMean: Math.round(mean(fs.map(f => f.stock.wealth))), foodMean: Math.round(mean(fs.map(f => f.stock.food))),
        netWealthMean: +mean(fs.map(f => f.last.netWealth || 0)).toFixed(1), netFoodMean: +mean(fs.map(f => f.last.netFood || 0)).toFixed(1),
        regMean: +mean(fs.map(f => owned(f.id).length)).toFixed(1), regMax: Math.max(0, ...fs.map(f => owned(f.id).length)),
        wild: regionList().filter(r => r.wild).length, free: regionList().filter(r => isFree(r)).length, subs: regionList().filter(r => r.subOf).length, settled: regionList().filter(r => !r.wild).length,
        techShare: +(mean(techs) / Math.max(1, nTech)).toFixed(3), states: liveF().filter(f => f.isState).length, stageMean: +mean(fs.map(f => f.stage)).toFixed(2),
        annals: G.annals ? G.annals.n - 1 : 0, annalKept: G.annals ? G.annals.list.length : 0, annalLinked: G.annals ? +(G.annals.list.filter(a => a.c.length).length / Math.max(1, G.annals.list.length)).toFixed(2) : 0, polities: Object.values(G.factions).filter(f => f.emerged).length,
        wars, topShare: +share.toFixed(3), topId: top && top.id, hhi: +pops.reduce((s, p) => s + (p / tot) ** 2, 0).toFixed(4),
        orgForms: (() => { const o = {}; for (const f of liveF()) { const k = f.techForm && f.techForm.org; if (k) o[k] = (o[k] || 0) + 1; } return o; })(),
      reforms: reforms.filter(k => true).length, reformTo: reforms.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}),
      partsEnd: (() => { const o = {}, fs = liveF(); for (const f of fs) for (const k in f.parts || {}) o[k] = (o[k] || 0) + f.parts[k] / fs.length; for (const k in o) o[k] = +o[k].toFixed(1); return o; })(),
      ev: Object.assign({}, ev), sec: Object.assign({}, sec),
      });
    }
  }

  function summary() {
    // 패권 교체: 20년 이상 이어진 1위만 남겨 그 사이의 교체를 센다
    const runs = []; for (const l of leaders) { const r = runs[runs.length - 1]; if (r && r.id === l) r.n++; else runs.push({ id: l, n: 1 }); }
    const kept = runs.filter(r => r.n >= 20 && r.id); let heg = 0; for (let i = 1; i < kept.length; i++) if (kept[i].id !== kept[i - 1].id) heg++;
    // 세력 수 반등: 세력 수가 늘고 10년 이상 그 위에 머문 구간
    let rebounds = 0, inEp = false;
    for (let t = 1; t < counts.length; t++) {
      const up = counts[t] > counts[t - 1] && counts.slice(t, t + 10).length >= 10 && Math.min(...counts.slice(t, t + 10)) > counts[t - 1];
      if (up && !inEp) { rebounds++; inEp = true; } else if (counts[t] < counts[t - 1]) inEp = false;
    }
    // 최강자 비중: 최고점과 그 뒤 같은 세력의 최대 낙폭
    const dd = peakDrawdown;
    const lifespans = Object.keys(died).map(id => died[id] - (born[id] || 0));
    const fsAll = [...everSeen];
    const at400 = series.find(s => s.t === 400) || series[series.length - 1];
    const techMedYear = {}; for (const T of TECHS.filter(t => !t.future)) { const ys = Object.keys(techYear).filter(k => k.endsWith('|' + T.id)).map(k => techYear[k]); techMedYear[T.id] = ys.length ? q(ys, 0.5) : null; }
    const splits = fsAll.filter(id => born[id] > 0).length;
    const firstT = pred => { const x = series.find(pred); return x ? x.t : null; };
    const atT = (t, k) => { const x = series.find(s => s.t === t); return x ? x[k] : null; };
    return {
      techHalfT: firstT(s => s.techShare >= 0.5), tech80T: firstT(s => s.techShare >= 0.8), firstStateT: firstT(s => s.states > 0),
      wild0: series[0].wild, wild100: atT(100, 'wild'), wild200: atT(200, 'wild'), wild300: atT(300, 'wild'),
      free0: series[0].free, free50: atT(50, 'free'), free100: atT(100, 'free'), free200: atT(200, 'free'), free300: atT(300, 'free'),
      emerged: fsAll.filter(id => born[id] > 0 && !(G.factions[id] && G.factions[id].origin)).length, topShare300: atT(300, 'topShare'),
      hegemonyChanges: heg, rebounds, topSharePeak: +peak.share.toFixed(3), topPeakT: peak.t, topDrawdown: +dd.toFixed(3),
      hhiEnd: series[series.length - 1].hhi, splits, lifespans, stagnantShare: +(stagnant.size / Math.max(1, fsAll.length)).toFixed(3),
      allTechAt400: at400.allTech, aliveEnd: liveF().length, natFrontier: typeof naturalFrontier === 'function' && liveF().length ? +(liveF().reduce((s, f) => s + naturalFrontier(f.id), 0) / liveF().length).toFixed(3) : null, aliveMin: Math.min(...counts), techMedYear,
      ev: Object.assign({}, ev), sec: Object.assign({}, sec), events: Object.assign({}, evc), warCauses: Object.assign({}, causes), splitSizes,
    };
  }
  // 최강 세력(최고점 시점)의 비중을 해마다 따라가며 낙폭을 잰다
  let peakDrawdown = 0; const shareHist = {};
  function trackShares() {
    const fs = landF(), tot = fs.reduce((s, f) => s + f.pop + f.subPop, 0) || 1;
    for (const f of fs) (shareHist[f.id] = shareHist[f.id] || []).push([years, (f.pop + f.subPop) / tot]);
    for (const f of Object.values(G.factions)) if (!f.alive || !owned(f.id).length) (shareHist[f.id] = shareHist[f.id] || []).push([years, 0]);
    if (peak.fid) { const h = shareHist[peak.fid].filter(([t]) => t >= peak.t); const mn = Math.min(...h.map(x => x[1])); peakDrawdown = peak.share > 0 ? (peak.share - mn) / peak.share : 0; }
  }

  return {
    init(seed) {
      hooks();
      if (OPT.set && typeof BAL === 'object') Object.assign(BAL, OPT.set);
      newGame(OPT.start, seed);
      nTech = TECHS.filter(t => !t.future).length;
      const p = G.factions[G.player];
      if (!OPT.passive) { p.isPlayer = false; p.personality = 'econ'; }
      if (OPT.allmil) for (const f of Object.values(G.factions)) if (!f.commandery) f.personality = 'military';
      y0 = G.year; years = 0; record(); trackShares();
    },
    step() {
      try {
        G.over = null; endTurn(); G.over = null;
        for (const e of G.events.splice(0)) { const E = (typeof eventDef === 'function' ? eventDef(e) : EVENT_DEFS.find(d => d.id === e.id)), f = G.factions[G.player], r = G.regions[e.rid]; if (!E) continue; evc[E.id] = (evc[E.id] || 0) + 1; EVENTS.resolve(e, typeof aiEventChoice === 'function' ? aiEventChoice(f, E, r) : Math.floor(rnd() * E.opts.length)); }
        for (const pd of G.pending.splice(0)) answerPending(pd, rnd() < 0.5);
      } catch (e) { if (errors.length < 20) errors.push(`${G.year}: ${String(e.stack || e).split('\n').slice(0, 4).join(' | ')}`); }
      years++; record(); trackShares();
      if (years % 10 === 0) check();
    },
    result() { return { errors, checks: [...checks], series, summary: summary() }; },
    stateJSON() { return JSON.stringify(G); },
  };
})();
