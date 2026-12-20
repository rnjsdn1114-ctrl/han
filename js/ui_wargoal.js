// 화면: 외교 탭의 전쟁 목적 고르기와 강화 협상판 (규칙은 wargoal.js)
const WGUI = {
  goalK: 'land',      // 다음 전쟁에 쓸 목적
  sel: null,          // { t: 대상 세력, keys: Set(wgKey) }
  pickHTML(f, t) {
    const opts = Object.entries(WAR_GOALS).filter(([, g]) => g.atk);
    const g = WAR_GOALS[this.goalK] || WAR_GOALS.land, rid = this.goalK === 'land' ? wgPickTarget(f.id, t.id) : null;
    return `<div class="wg wg-pick"><label>전쟁 목적 <select onchange="WGUI.goalK=this.value;UI.render()">${opts.map(([k, x]) => `<option value="${k}" ${k === this.goalK ? 'selected' : ''}>${x.icon} ${x.name}</option>`).join('')}</select></label>
      <small>${g.desc}${this.goalK === 'land' ? ` 목표: <b>${rid ? rName(rid) : '맞닿은 땅 없음 (기세 꺾기로 바뀜)'}</b>` : ''}</small></div>`;
  },
  card(f, t) {
    if (!WG.on || !atWar(f.id, t.id)) return '';
    const w = wgOf(f.id, t.id), s = wgScore(f.id, t.id), p = wgParts(f.id, t.id);
    if (!this.sel || this.sel.t !== t.id) this.sel = { t: t.id, keys: new Set() };
    const all = [...wgTermsFor(f.id, t.id), ...wgTermsFor(t.id, f.id)], pickd = all.filter(x => this.sel.keys.has(wgKey(x)));
    this.sel.keys = new Set(pickd.map(wgKey));
    const v = wgValue(pickd, f.id, t.id), L = wgLimit(f.id, t.id), yes = wgAccepts(f.id, t.id, pickd);
    const sg = x => (x > 0 ? '+' : '') + Math.round(x);
    const goal = x => { const g = w.goal[x], G_ = WAR_GOALS[g.k], met = wgGoalMet(f.id, t.id, x); return `<span class="wg-goal ${met ? 'met' : ''}" title="${G_.desc}">${G_.icon} ${G_.name}${g.rid ? ` (${rName(g.rid)})` : ''} <i>${met ? '이룸' : '아직'}</i></span>`; };
    const row = x => `<label class="wg-t ${x.ben === f.id ? 'gain' : 'give'}"><input type="checkbox" ${this.sel.keys.has(wgKey(x)) ? 'checked' : ''} onchange="WGUI.toggle('${wgKey(x)}')"><span>${PEACE_TERMS[x.k].icon} ${esc(wgDescribe(x))}</span><em>${x.ben === f.id ? '+' : '−'}${x.c}</em></label>`;
    const gain = all.filter(x => x.ben === f.id), give = all.filter(x => x.ben === t.id);
    const pct = (s + 100) / 2;
    return `<div class="wg">
      <div class="wg-h"><span>⚔ 전쟁 점수</span><b class="${s > 0 ? 'pos' : s < 0 ? 'neg' : ''}">${sg(s)}</b><small>${s >= 20 ? '우리 우세' : s <= -20 ? '상대 우세' : '팽팽함'}</small></div>
      <div class="wg-bar" title="왼쪽 끝 −100 (상대 완승), 오른쪽 끝 +100 (우리 완승)"><i class="${s >= 0 ? 'pos' : 'neg'}" style="left:${Math.min(50, pct)}%;width:${Math.abs(pct - 50)}%"></i><u></u></div>
      <div class="wg-parts" title="땅: 빼앗아 쥔 칸의 값 · 싸움: 이긴 싸움 (최대 ${WG.batMax}) · 목적: 목적을 붙든 햇수 (최대 ${WG.tickMax}) · 지침: 전쟁 피로의 차이">땅 ${sg(p.land)} · 싸움 ${sg(p.bat)} · 목적 ${sg(p.tick)} · 지침 ${sg(p.weary)}</div>
      <div class="wg-goals"><div><small>우리</small>${goal(f.id)}</div><div><small>${esc(t.name)}</small>${goal(t.id)}</div></div>
      <div class="wg-sub">강화 조건 <small>점령지는 돌려주지 않으면 그대로 남는다</small></div>
      <div class="wg-terms">${gain.length ? '<div class="wg-g">우리가 받을 것</div>' + gain.map(row).join('') : ''}${give.length ? '<div class="wg-g">우리가 내줄 것</div>' + give.map(row).join('') : ''}</div>
      <div class="wg-sum ${yes ? 'ok' : 'no'}" title="조건 값(점령지 포함)이 상대의 한도(전쟁 점수 + 상대의 지침·불안·오래 끈 전쟁) 안이면 받아들인다">조건 값 <b>${sg(v)}</b> / 한도 <b>${sg(L)}</b> → ${yes ? '받아들일 듯' : '거절할 듯'}</div>
      <div class="wg-btns"><button class="btn sm" onclick="WGUI.auto()">알맞게 고르기</button><button class="btn sm" onclick="WGUI.clear()">비우기</button><button class="btn sm gold" ${diploBlock(f.id, t.id, 'peace') ? 'disabled' : ''} onclick="WGUI.send()">${pickd.length ? '강화 제안' : '현상 유지 강화 제안'}<small>영향력 ${DIPLO.peace.inf}</small></button></div>
    </div>`;
  },
  toggle(k) { if (!this.sel) return; this.sel.keys.has(k) ? this.sel.keys.delete(k) : this.sel.keys.add(k); UI.render(); },
  clear() { if (this.sel) this.sel.keys.clear(); UI.render(); },
  auto() { const t = UI.dipTarget; if (!t) return; this.sel = { t, keys: new Set(wgBuild(G.player, t, wgLimit(G.player, t)).map(wgKey)) }; UI.render(); },
  send() {
    const t = UI.dipTarget; if (!t || !this.sel) return;
    const terms = [...wgTermsFor(G.player, t), ...wgTermsFor(t, G.player)].filter(x => this.sel.keys.has(wgKey(x)));
    const res = wgPropose(G.player, t, terms); if (res.ok) this.sel = null;
    UI.act(res);
  },
};
