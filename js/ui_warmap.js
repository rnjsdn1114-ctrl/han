// ===== HAN 화면: 지도 위의 전쟁 — 진군로·전선·보급선·포위망·전쟁의 흔적 =====
// 보기 전용. 규칙이 남긴 기록(SEASON_PLAY.snaps[].marches, G.scars, r.ruin, G.sieges, 보급망)만 읽고 아무것도 바꾸지 않는다.
// 세력권 보기에서는 우리 전쟁만 옅게, '전쟁' 보기에서는 모든 전쟁과 적의 노림수까지 진하게 그린다.
const WarMap = {
  seasonMs: 0,
  layer() {
    if (!MapView.svg) return null;
    if (!this.g || !this.g.isConnected) {
      this.g = svgEl('g', { class: 'wm' }, MapView.svg);
      const before = BattleFX.g && BattleFX.g.isConnected ? BattleFX.g : MapView.armyLayer;
      MapView.svg.insertBefore(this.g, before);
    }
    return this.g;
  },
  mode() { return UI.mapMode === 'war' ? 'full' : UI.mapMode === 'political' || UI.mapMode === 'relation' ? 'lite' : null; },
  k() { return clamp(MapView.k, 0.5, 1.4); },
  C(id) { return GEO.center[id]; },
  tip(el, text) { const t = svgEl('title', {}, el); t.textContent = text; return el; },
  curve(a, b, bend) {
    const [x1, y1] = a, [x2, y2] = b, mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
    return `M${x1.toFixed(1)},${y1.toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
  },
  line(pts) { return 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L'); },

  // ---------- 계절 재생: 그 계절에 실제로 지난 길 ----------
  season(g, marches, anim) {
    this.seasonMs = 0;
    if (!marches || !G) return;
    const k = this.k(), P = G.player;
    let n = 0, ms = 0;
    const list = Object.entries(marches).map(([id, m]) => ({ id, ...m, war: warsOf(m.fid).length > 0, mine: m.fid === P || (P && atWar(P, m.fid)) }))
      .sort((a, b) => (b.mine - a.mine) || (b.war - a.war));
    for (const m of list) {
      if (n++ >= 80) break;
      const pts = m.path.map(id => this.C(id)).filter(Boolean); if (pts.length < 2) continue;
      const f = G.factions[m.fid]; if (!f) continue;
      const d = this.line(pts), strong = m.mine || m.war;
      const grp = svgEl('g', { class: 'wm-march' + (m.mine ? ' mine' : '') + (strong ? '' : ' calm') }, g);
      svgEl('path', { d, class: 'wm-mline-bg', 'stroke-width': (strong ? 3.2 : 1.8) * k }, grp);
      svgEl('path', { d, class: 'wm-mline', stroke: f.color, 'stroke-width': (strong ? 1.8 : 1) * k }, grp);
      const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1];
      BattleFX.head(grp, x2, y2, Math.atan2(y2 - y1, x2 - x1), f.color, (strong ? 4.2 : 2.8) * k);
      if (anim && strong) {
        // 행군하는 깃발 하나가 길을 따라간다
        const u = svgEl('g', { class: 'wm-unit' }, grp);
        svgEl('path', { d: `M0,0V${(-6 * k).toFixed(1)}`, stroke: '#241b12', 'stroke-width': 0.5 * k }, u);
        svgEl('rect', { x: 0, y: -6 * k, width: 4.4 * k, height: 2.8 * k, fill: f.color, stroke: '#241b12', 'stroke-width': 0.35 * k }, u);
        const dur = 0.45 * (pts.length - 1), begin = 0.25 * (m.t0 || 0);
        svgEl('animateMotion', { path: d, dur: dur.toFixed(2) + 's', begin: begin.toFixed(2) + 's', fill: 'freeze' }, u);
        if (m.mine || m.war) ms = Math.max(ms, (begin + dur) * 1000 + 250);
      }
      this.tip(grp, `${f.name} ${G.armies[m.id] ? G.armies[m.id].name : '군대'}: ${m.path.map(id => G.regions[id].name).join(' → ')}`);
    }
    this.seasonMs = Math.min(2600, ms);
  },

  // ---------- 평소 지도 ----------
  draw(anim) {
    const g = this.layer(); if (!g) return; g.innerHTML = '';
    const md = this.mode(); if (!md || !G || UI.mode !== 'play') return;
    const full = md === 'full';
    g.setAttribute('class', 'wm ' + md);
    this.scars(g, full);
    this.fronts(g, full);
    this.sieges(g);
    this.supply(g, full);
    if (full) this.intents(g);
  },
  // 전선: 서로 싸우는 두 나라 땅이 맞닿은 경계
  fronts(g, full) {
    const P = G.player;
    for (const b of MapView.borderEls || []) {
      const ca = ctlOf(G.regions[b.a]), cb = ctlOf(G.regions[b.b]);
      if (!ca || !cb || ca === cb || !atWar(ca, cb)) continue;
      const mine = ca === P || cb === P; if (!full && !mine) continue;
      const d = b.el.getAttribute('d'); if (!d) continue;
      svgEl('path', { d, class: 'wm-front-glow' + (mine ? ' mine' : '') }, g);
      svgEl('path', { d, class: 'wm-front' + (mine ? ' mine' : '') }, g);
    }
  },
  // 포위망: 포위된 성에서 밖으로 나가는 길 가운데 끊긴 길에 빗장 표시
  sieges(g) {
    const k = this.k();
    for (const sg of Object.values(G.sieges || {})) {
      const c = this.C(sg.rid); if (!c) continue;
      const col = BattleFX.col(sg.aFid);
      for (const n of GEO.adj[sg.rid]) {
        const o = this.C(n); if (!o) continue;
        const shut = armiesAt(n, sg.aFid).length > 0 || !supplyPass(sg.dFid, n);
        if (!shut) continue;
        const t = 0.42, x = c[0] + (o[0] - c[0]) * t, y = c[1] + (o[1] - c[1]) * t, ang = Math.atan2(o[1] - c[1], o[0] - c[0]);
        const nx = -Math.sin(ang) * 3.2 * k, ny = Math.cos(ang) * 3.2 * k;
        svgEl('line', { x1: (c[0]).toFixed(1), y1: c[1].toFixed(1), x2: x.toFixed(1), y2: y.toFixed(1), stroke: col, class: 'wm-cordon-ray' }, g);
        this.tip(svgEl('line', { x1: (x - nx).toFixed(1), y1: (y - ny).toFixed(1), x2: (x + nx).toFixed(1), y2: (y + ny).toFixed(1), stroke: col, 'stroke-width': 1.6 * k, class: 'wm-cordon' }, g),
          `${G.regions[sg.rid].name} 포위망: ${G.regions[n].name} 쪽 길이 끊겼다`);
      }
    }
  },
  // 보급선: 우리 땅 밖에 나간 군대에서 가장 가까운 보급 거점까지. 끊겼으면 붉은 끊긴 줄과 ✂
  supplyRoute(a) {
    const fid = a.fid, cut = cutSet(fid), base = id => ctlOf(G.regions[id]) === fid && !cut.has(id);
    if (base(a.loc)) return null;
    const bfs = ok => {
      const prev = { [a.loc]: null }, q = [a.loc];
      while (q.length) {
        const u = q.shift();
        if (u !== a.loc && base(u)) { const out = []; for (let x = u; x; x = prev[x]) out.push(x); return out.reverse(); }
        if (Object.keys(prev).length > 60) break;
        for (const v of GEO.adj[u]) if (!(v in prev) && (ok(v) || base(v))) { prev[v] = u; q.push(v); }
      }
      return null;
    };
    const open = bfs(v => supplyPass(fid, v));
    if (open) return { path: open, cut: false };
    const any = bfs(v => supplyLand(fid, v) || ctlOf(G.regions[v]) !== fid);
    return any ? { path: any, cut: true } : null;
  },
  supply(g, full) {
    const P = G.player, k = this.k();
    const armies = Object.values(G.armies).filter(a => a.fid === P ? warsOf(P).length : full && P && atWar(P, a.fid) && this.seen(a));
    for (const a of armies.slice(0, 30)) {
      const R = this.supplyRoute(a); if (!R) continue;
      const pts = R.path.map(id => this.C(id)).filter(Boolean); if (pts.length < 2) continue;
      const line = a.sup ? a.sup.line : 100, mine = a.fid === P;
      const col = R.cut ? '#d0402a' : line >= 60 ? '#8fcf6a' : line >= 25 ? '#e2c04a' : '#e07a3a';
      const p = svgEl('path', { d: this.line(pts), stroke: col, 'stroke-width': (mine ? 1.5 : 1) * k, class: 'wm-supply' + (R.cut ? ' cut' : '') + (mine ? ' mine' : ' foe') }, g);
      this.tip(p, `${a.name}의 보급선${R.cut ? ' — 끊김! 적군이 길을 막고 있다' : ` (세기 ${line}%)`} · ${R.path.map(id => G.regions[id].name).join(' ← ')}`);
      if (R.cut) {
        const at = R.path.findIndex((id, i) => i > 0 && enemyArmyAt(a.fid, id)), q = pts[Math.max(1, at)] || pts[1], o = pts[Math.max(0, at - 1)] || pts[0];
        const t = svgEl('text', { x: ((q[0] + o[0]) / 2).toFixed(1), y: ((q[1] + o[1]) / 2 + 1.8 * k).toFixed(1), class: 'wm-snip', 'font-size': 5 * k }, g); t.textContent = '✂';
      }
    }
  },
  // 적이 우리 눈에 보이는가: 우리 땅이나 우리 군대에서 두 칸 안
  seen(a) {
    const P = G.player, near = new Set([a.loc, ...GEO.adj[a.loc]]);
    for (const n of [...near]) for (const m of GEO.adj[n]) near.add(m);
    for (const id of near) { if (ctlOf(G.regions[id]) === P) return true; if (armiesAt(id, P).length) return true; }
    return false;
  },
  // 적의 노림수: 보이는 적군이 가려는 길 (전쟁 보기에서만)
  intents(g) {
    const P = G.player; if (!P) return;
    const k = this.k();
    for (const a of Object.values(G.armies)) {
      if (a.fid === P || !atWar(P, a.fid) || !a.path || !a.path.length || !this.seen(a)) continue;
      const pts = [a.loc, ...a.path].map(id => this.C(id)).filter(Boolean); if (pts.length < 2) continue;
      const col = BattleFX.col(a.fid), grp = svgEl('g', { class: 'wm-intent' }, g);
      svgEl('path', { d: this.line(pts), stroke: col, 'stroke-width': 1.4 * k }, grp);
      const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1];
      BattleFX.head(grp, x2, y2, Math.atan2(y2 - y1, x2 - x1), col, 4 * k);
      const dest = a.dest && G.regions[a.dest];
      this.tip(grp, `적의 노림수: ${a.name} (${G.factions[a.fid].name}) → ${dest ? dest.name : G.regions[a.path[a.path.length - 1]].name}`);
    }
  },
  // ---------- 전쟁의 흔적: 불탄 마을·망친 들·피란 행렬·끌려간 사람·바뀐 국경·무너진 취락 ----------
  scars(g, full) {
    const k = this.k() * 1.7, Y = WARMAP.scarYears, seen = {}, P = G.player;
    const list = (G.scars || []).slice().reverse();
    // 그림 지도가 켜져 있으면 불탄 마을·망친 들·무너진 집은 캔버스에 도트로 그려진다: 여기서는 설명용 투명 영역만 둔다
    const pix = UI.pixOn && UI.pixOn() && typeof PIX !== 'undefined' && PIX.S;
    const hit = (grp, x, y, r) => svgEl('circle', { cx: x, cy: y, r, class: 'wm-hit' }, grp);
    for (const e of list) {
      const age = G.year - e.yr; if (age > Y) continue;
      const key = e.k + e.rid + (e.to || '') + (e.px || ''); if (seen[key]) continue; seen[key] = 1;
      const c = this.C(e.rid); if (!c) continue;
      if (!full && !(e.from === P || e.to === P || ctlOf(G.regions[e.rid]) === P || e.by === P)) continue;
      const op = clamp(1 - age / (Y + 1), 0.15, 1) * (full ? 1 : 0.7), when = age ? `${age}년 전` : '올해';
      const grp = svgEl('g', { class: 'wm-scar ' + e.k, opacity: op.toFixed(2) }, g);
      if (e.k === 'burn') {
        const x = e.px != null ? e.px : c[0] + 5, y = e.py != null ? e.py : c[1] + 4;
        if (pix) hit(grp, x, y, 3.2 * k); else {
        svgEl('circle', { cx: x, cy: y, r: 2.2 * k, class: 'wm-ash' }, grp);
        svgEl('path', { d: `M${(x - 1.6 * k).toFixed(1)},${(y + 0.8 * k).toFixed(1)}l${(1.6 * k).toFixed(1)},${(-2 * k).toFixed(1)}l${(1.6 * k).toFixed(1)},${(2 * k).toFixed(1)}`, class: 'wm-roof' }, grp);
        if (age < 2) svgEl('circle', { cx: x, cy: y - 3 * k, r: 1.6 * k, class: 'wm-smoke' }, grp); }
        this.tip(grp, `${when} 불탄 마을${e.name ? ' ' + e.name : ''} (${G.regions[e.rid].name})`);
      } else if (e.k === 'field') {
        const x = c[0] - 8 * k, y = c[1] + 5 * k;
        if (pix) { hit(grp, c[0], c[1] + 4 * k, 7 * k); this.tip(grp, `${when} 가을걷이를 망친 들 — 검게 탄 논밭 (${G.regions[e.rid].name}${e.by && G.factions[e.by] ? ` · ${G.factions[e.by].name} 군대` : ''})`); continue; }
        const r = svgEl('g', { transform: `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(-12)` }, grp);
        svgEl('rect', { x: -5 * k, y: -2.6 * k, width: 10 * k, height: 5.2 * k, rx: 1, class: 'wm-field' }, r);
        for (let i = -1; i <= 1; i++) svgEl('line', { x1: (i * 3 - 1) * k, y1: -2.2 * k, x2: (i * 3 + 1) * k, y2: 2.2 * k, class: 'wm-furrow' }, r);
        this.tip(grp, `${when} 가을걷이를 망친 들 (${G.regions[e.rid].name}${e.by && G.factions[e.by] ? ` · ${G.factions[e.by].name} 군대` : ''})`);
      } else if (e.k === 'flee' || e.k === 'capt') {
        const o = this.C(e.to); if (!o) continue;
        svgEl('path', { d: this.curve(c, o, e.k === 'flee' ? 0.18 : -0.18), class: 'wm-trek', 'stroke-width': clamp(Math.sqrt(e.n || 100) / 9, 1, 3) * k }, grp);
        this.tip(grp, `${when} ${G.regions[e.rid].name} 함락 뒤 ${fmt(e.n || 0)}명이 ${e.k === 'flee' ? '피란 갔다' : '포로로 끌려갔다'} → ${G.regions[e.to].name}`);
      } else if (e.k === 'conq') {
        const f0 = G.factions[e.from], f1 = G.factions[e.to];
        svgEl('circle', { cx: c[0], cy: c[1], r: 11 * k, stroke: f0 ? f0.color : '#999', 'stroke-width': 1.4 * k, class: 'wm-ghost' }, grp);
        this.tip(grp, `${when} 국경이 바뀌었다: ${G.regions[e.rid].name} ${f0 ? f0.name : '?'} → ${f1 ? f1.name : '?'} (점선 = 옛 주인의 색)`);
      }
    }
    // 무너진 취락: 아직 옛 인구를 되찾지 못한 곳
    for (const r of regionList()) {
      if (!r.ruin || r.wild) continue;
      if (!full && ctlOf(r) !== P) continue;
      const c = this.C(r.id), age = G.year - r.ruin.y; if (!c) continue;
      let t;
      if (pix) t = svgEl('circle', { cx: c[0], cy: c[1], r: 6 * k, class: 'wm-hit' }, g);
      else { t = svgEl('g', { class: 'wm-ruin', opacity: full ? 0.95 : 0.7, transform: `translate(${(c[0] - 8 * k).toFixed(1)},${(c[1] - 4 * k).toFixed(1)}) scale(${k.toFixed(2)})` }, g);
        svgEl('path', { d: 'M-2.4,1.4h4.8M-2,1.4v-2l1.3,-1.2M1.8,1.4v-1.3M0.2,-1.2l1.6,0.6', class: 'wm-ruin-line' }, t); }
      this.tip(t, `무너진 취락: ${age}년 전 함락 (옛 인구 ${fmt(r.ruin.pop0)}명, 지금 ${fmt(r.pop)}명)`);
    }
  },
  legend() {
    return `<b>전쟁</b><span><i class="lg-front"></i>전선 (싸우는 두 나라의 경계)</span><span><i class="lg-supply"></i>보급선 (초록 강함 · 노랑 약함 · 붉은 ✂ 끊김)</span>`
      + `<span><i class="lg-intent"></i>적의 노림수 (보이는 적의 진군로)</span><span>⊣ 포위망 (끊긴 길)</span>`
      + `<span><i class="lg-burn"></i>불탄 마을 (잿더미·검은 기둥)</span><span><i class="lg-field"></i>망친 들 (검게 탄 논밭)</span><span><i class="lg-trek"></i>피란·포로 행렬</span><span>◌ 바뀐 국경 (옛 주인 색)</span><span><i class="lg-ruin"></i>무너진 집터 (잃은 인구만큼, 되찾으면 사라짐)</span>`
      + `<small>흔적은 ${WARMAP.scarYears}년에 걸쳐 옅어진다 · 해를 넘길 때 실제로 지난 진군로가 계절마다 그려진다 · 세력권 보기에서는 우리 전쟁만 옅게</small>`;
  },
};
