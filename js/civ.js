// ===== 국가 문명: 문화 · 사회 · 법률 · 정책 · 종교 · 발전 경로 · 역사적 기억 =====
// 여섯 영역은 따로 노는 메뉴가 아니다. 모두 한 해의 civYear()에서 서로를 읽고 바꾸며,
// 효과는 fx(f, key)에 더해져 기존 생산·성장·통합·동원·교역·전투 공식에 그대로 들어간다.
// 기록에 근거한 것은 [기록], 게임을 위한 추정은 [가설]로 표시한다. 수치는 모두 [가설].

// ---------- 문화 집단 (지역 기반) ----------
// 삼국지 위서 동이전 등의 서술을 바탕으로 한 대략의 구분. 경계와 성격은 [가설].
const CULTURES = {
  jin: { name: '진한', color: '#c4a35a', faith: { nature: 0.25, ancestor: 0.3, shaman: 0.2, heaven: 0.25 }, cult: 'ancestor', lean: 'rit',
    myth: { k: 'egg', name: '알에서 난 시조', faith: 'heaven', text: '하늘에서 내려온 알에서 시조가 났고, 여섯 마을의 촌장들이 그를 받들었다고 전한다. [기록: 삼국유사 박혁거세 설화의 형태]' },
    el: { lang: '진한의 말 — 마한과 다르고 진(秦) 사람의 말과 닮았다고 기록됨 [기록]', dress: '넓은 소매 옷, 구슬보다 비단을 귀히 여김 [가설]', food: '벼·조와 물고기, 소금', burial: '널무덤에서 덧널무덤으로 [고고]', music: '현악기와 노래·춤 [기록]', arch: '나무 울타리를 두른 읍락, 귀틀집 [가설]' } },
  byeon: { name: '변한·가야', color: '#6f8fb0', faith: { nature: 0.25, ancestor: 0.25, shaman: 0.2, heaven: 0.3 }, cult: 'heaven', lean: 'trd',
    myth: { k: 'descent', name: '구지봉에 내린 금합', faith: 'heaven', text: '하늘에서 내려온 금합의 알에서 여섯 시조가 났다고 전한다. [기록: 삼국유사 가락국기의 형태]' },
    el: { lang: '진한과 말이 비슷함 [기록]', dress: '진한과 의복이 같음 [기록]', food: '벼와 바닷물고기', burial: '덧널무덤, 철기를 껴묻음 [고고]', music: '현악기(뒷날 가야금의 바탕) [가설]', arch: '바닷가 포구와 제철 작업장 [고고]' } },
  mahan: { name: '마한', color: '#9fae5a', faith: { nature: 0.3, ancestor: 0.2, shaman: 0.35, heaven: 0.15 }, cult: 'shaman', lean: 'agr',
    myth: { k: 'king', name: '진왕(辰王)의 오랜 권위', faith: 'ancestor', text: '목지국의 진왕이 여러 나라를 아울렀다는 오랜 권위를 잇는다. [기록: 삼국지 위서 동이전의 진왕 기사, 해석은 가설]' },
    el: { lang: '마한의 말 [기록]', dress: '구슬을 귀히 여겨 옷에 꿰매 단다 [기록]', food: '벼농사 중심', burial: '주구묘(도랑 두른 무덤) [고고]', music: '5월 씨뿌리기·10월 추수 뒤 떼 지어 노래하고 춤춤 [기록]', arch: '움집, 문이 위에 있는 흙방 [기록]' } },
  ye: { name: '예(동예)', color: '#5f9a8a', faith: { nature: 0.35, ancestor: 0.15, shaman: 0.15, heaven: 0.35 }, cult: 'heaven', lean: 'agr',
    myth: { k: 'tiger', name: '범을 신으로 섬기는 공동체', faith: 'nature', text: '범을 신으로 섬기고 10월 무천에 하늘에 제사한다. [기록: 동예의 범 숭배와 무천]' },
    el: { lang: '고구려와 같은 계통의 말 [기록]', dress: '삼베 옷, 남녀 모두 둥근 옷깃 [기록]', food: '삼·누에·물고기', burial: '[가설] 움무덤', music: '무천 때 밤낮으로 노래하고 춤춤 [기록]', arch: '여(呂)·철(凸)자형 집터 [고고]' } },
  okjeo: { name: '옥저', color: '#7f8a9a', faith: { nature: 0.3, ancestor: 0.4, shaman: 0.15, heaven: 0.15 }, cult: 'ancestor', lean: 'agr',
    myth: { k: 'clan', name: '한 곽에 모이는 조상들', faith: 'ancestor', text: '가족이 죽으면 뼈를 추려 한 덧널에 함께 모신다. 조상의 자리가 공동체의 중심이다. [기록: 옥저의 가족 공동묘]' },
    el: { lang: '고구려와 대체로 같음 [기록]', dress: '고구려와 비슷 [기록]', food: '오곡과 바닷물고기·소금 [기록]', burial: '가족 공동 덧널(골장제) [기록]', music: '[가설]', arch: '[가설] 해안 마을' } },
  maek: { name: '맥(고구려계)', color: '#8a5a8a', faith: { nature: 0.2, ancestor: 0.3, shaman: 0.15, heaven: 0.35 }, cult: 'heaven', lean: 'mil',
    myth: { k: 'sun', name: '해모수의 아들', faith: 'heaven', text: '하늘의 아들과 물의 신의 딸 사이에서 난 시조가 나라를 세웠다고 전한다. [기록: 주몽 설화의 형태]' },
    el: { lang: '부여 계통의 말 [기록]', dress: '절풍(깃 꽂은 모자), 바지 [기록·벽화]', food: '잡곡과 사냥감, 장 담그기 [가설]', burial: '돌무지무덤 [고고]', music: '10월 동맹 때 노래와 춤 [기록]', arch: '산성과 큰 집, 집마다 작은 창고 부경 [기록]' } },
  han: { name: '낙랑(한 군현)', color: '#b0703a', faith: { nature: 0.15, ancestor: 0.4, shaman: 0.1, heaven: 0.15, foreign: 0.2 }, cult: 'ancestor', lean: 'trd',
    myth: { k: 'empire', name: '제국의 군현', faith: 'ancestor', text: '한(漢)이 둔 군현이다. 황제의 권위와 문서 행정이 통치의 근거다. [기록]' },
    el: { lang: '한자와 한어(관리층), 토착어(주민) [기록]', dress: '한식 관복과 칠기 장신구 [고고]', food: '벼·조, 술과 장', burial: '덧널무덤에서 벽돌무덤으로 [고고]', music: '한의 예악 [가설]', arch: '흙성(토성)과 기와 건물 [고고]' } },
  tamna: { name: '탐라', color: '#5a8ab0', faith: { nature: 0.45, ancestor: 0.25, shaman: 0.25, heaven: 0.05 }, cult: 'nature', lean: 'trd',
    myth: { k: 'earth', name: '땅에서 솟은 세 시조', faith: 'nature', text: '땅의 구멍에서 세 시조가 솟아났다고 전한다. [기록: 삼성혈 설화의 형태]' },
    el: { lang: '섬의 말 [가설]', dress: '가죽 옷 [기록: 주호의 가죽옷]', food: '소·돼지, 바다', burial: '[가설]', music: '[가설]', arch: '[가설] 돌담 마을' } },
};
const CULT_EL = { lang: '언어·문자', dress: '복식·장신구', food: '음식·생활', burial: '장례·매장', music: '음악·예술', arch: '건축' };
const PROV_CULTURE = {
  p_hyeongsan: 'jin', p_geumho: 'jin', p_andong: 'jin', p_sangju: 'jin',
  p_nakdong_low: 'byeon', p_namgang: 'byeon', p_gaya: 'byeon',
  p_mangyeong: 'mahan', p_yeongsan: 'mahan', p_seomjin: 'mahan', p_naepo: 'mahan', p_geum: 'mahan', p_han_low: 'mahan',
  p_namhan: 'ye', p_bukhan: 'ye', p_yeongdong: 'ye', p_wonsan: 'ye',
  p_hamhung: 'okjeo', p_gwanbuk: 'okjeo', p_gaema: 'okjeo',
  p_amnok: 'maek', p_chongchon: 'maek', p_hun_amnok: 'maek', p_songhua: 'maek', p_huifa: 'maek', p_liaoup: 'maek', p_mudan: 'okjeo', p_liaodong: 'han', // 목단강 숲은 읍루 문화가 없어 옥저로 둔다 [가설] // 부여는 맥 문화로 두고 지역 이름만 붙인다 (DECISIONS_north)
  p_daedong: 'han', p_imjin: 'han', p_tamna: 'tamna',
};
function baseCulture(r) { const p = provinceOf(r.id); return (p && PROV_CULTURE[p.id]) || 'jin'; }
function cgOf(r) { if (!r.cg) r.cg = { [baseCulture(r)]: 1 }; return r.cg; }
function domCulture(r) { const c = cgOf(r); let b = null; for (const k in c) if (!b || c[k] > c[b]) b = k; return b; }
function cultureMixText(r) { const c = cgOf(r); return Object.keys(c).sort((a, b) => c[b] - c[a]).map(k => `${CULTURES[k].name} ${Math.round(c[k] * 100)}%`).join(' · '); }
function shiftCulture(r, k, amt) {
  const c = cgOf(r); if (amt <= 0) return;
  const other = 1 - (c[k] || 0); if (other <= 0) return;
  const a = Math.min(amt, other);
  for (const x in c) if (x !== k) c[x] -= c[x] / other * a;
  c[k] = (c[k] || 0) + a;
  for (const x in c) if (c[x] < 0.02 && x !== k) { c[k] += c[x]; delete c[x]; }
}

// ---------- 신앙 ----------
const FAITHS = {
  nature: { name: '자연신앙', desc: '산·강·나무·짐승의 신. 마을과 땅에 뿌리내린 믿음', color: '#6f9a5a' },
  ancestor: { name: '조상 숭배', desc: '시조와 조상의 무덤·사당. 혈통과 상속의 정당성', color: '#a07a4a' },
  shaman: { name: '무격 신앙', desc: '무당·천군이 신과 사람을 잇는다. 소도 같은 성역 [기록]', color: '#8a5a9a' },
  heaven: { name: '하늘 숭배', desc: '하늘에 지내는 큰 제사(영고·동맹·무천) [기록]. 왕권과 잘 맞는다', color: '#5a7ab0' },
  foreign: { name: '외래 신앙', desc: '바깥에서 들어온 사상과 신앙', color: '#c08a3a' },
};
function foreignName() { return G.year >= 300 ? '불교' : '한(漢)의 예제·신선 사상'; }
function faithName(k) { return k === 'foreign' ? `외래 신앙(${foreignName()})` : FAITHS[k].name; }

// ---------- 사회 집단 ----------
// 정치적 무게(w): 같은 비중이라도 귀족·유력자의 목소리가 크다
const SOC = {
  clan: { name: '씨족·부족민', w: 1, desc: '혈연 공동체. 결속이 강하지만 세금과 국가 명령에 둔하다' },
  noble: { name: '귀족(수장층)', w: 4, desc: '읍락의 수장과 그 친족. 땅과 사람을 거느린다' },
  farmer: { name: '농민(하호)', w: 0.7, desc: '먹을거리를 대고 세금과 병력의 바탕이 된다' },
  artisan: { name: '수공업자', w: 0.8, desc: '토기·철기·직물을 만든다' },
  merchant: { name: '상인', w: 1.5, desc: '포구와 시장을 오가며 물건을 나른다' },
  bonded: { name: '노비·예속민', w: 0.2, desc: '전쟁 포로·빚·형벌로 매인 사람들. 노동력이지만 불만이 쌓인다' },
  local: { name: '지방 유력자', w: 3, desc: '중앙에 복속했지만 자기 읍락을 그대로 쥔 세력' },
  official: { name: '중앙 관료', w: 2, desc: '왕을 대신해 기록하고 거두고 다스리는 사람들' },
};
const SOC_KEYS = Object.keys(SOC);

// ---------- 법률 ----------
// att: 사회 집단의 태도 변화, fx: 효과, central: 중앙 통제력, legit: 정당성, tol: 문화 관용
const LAWS = {
  code: { name: '법의 형태', opts: {
    custom: { name: '관습법', desc: '마을과 씨족의 오랜 관습으로 다스린다', att: { clan: 8, local: 5 }, fx: {}, central: 0 },
    written: { name: '성문 율령', desc: '글로 적은 법을 반포한다. 통치가 고르게 미친다', req: f => hasTech(f, 'writing') && f.stage >= 4 ? null : '문자 수용 기술, 초기 정치체 단계 필요', att: { clan: -10, official: 15, local: -8 }, fx: { integ: 0.2, tax: 0.05 }, central: 12, hist: '고구려 소수림왕 3년(373) 율령 반포 [기록]' } } },
  land: { name: '토지 소유', opts: {
    communal: { name: '공동체 소유', desc: '땅은 읍락 공동체가 함께 쓴다', att: { clan: 10, noble: -5, farmer: 4 }, fx: { growth: 0.05 }, central: 0 },
    noble: { name: '귀족 사유', desc: '수장층이 땅과 사람을 거느린다', req: f => f.stage >= 2 ? null : '부족 연맹 단계 필요', att: { noble: 15, farmer: -10, clan: -6 }, fx: { wealth: 0.08, levy: 0.01 }, central: -4 },
    royal: { name: '왕토 사상', desc: '모든 땅은 왕의 것이며 백성에게 나누어 준다', req: f => hasTech(f, 'records') && f.stage >= 5 ? null : '기록과 호적 기술, 초기 국가 필요', att: { official: 10, noble: -15, local: -10, farmer: 6 }, fx: { tax: 0.1 }, central: 10, legit: 3 } } },
  inherit: { name: '혼인·상속', opts: {
    clan: { name: '씨족 공유 상속', desc: '재산과 지위가 씨족 안에서 돈다. 족외혼 [기록: 동예]', att: { clan: 8 }, fx: { stab: 2 }, central: 0 },
    lineal: { name: '부계 직계 상속', desc: '아버지에서 아들로 잇는다. 왕위도 부자 상속', req: f => f.stage >= 3 ? null : '지역 유력 세력 단계 필요', att: { noble: 10, clan: -8 }, fx: {}, central: 4, legit: 6 } } },
  punish: { name: '형벌과 범죄', opts: {
    compensation: { name: '배상과 속죄', desc: '도둑은 열두 배로 갚고, 갚지 못하면 노비가 된다 [기록: 1책 12법]', att: { clan: 5, local: 5, bonded: -6 }, fx: {}, central: 0, bonded: 0.02 },
    state: { name: '국가 형벌', desc: '국가가 죄를 묻고 벌한다', req: f => f.stage >= 3 ? null : '지역 유력 세력 단계 필요', att: { official: 8, local: -8, clan: -5 }, fx: { wealth: 0.03 }, central: 6 } } },
  status: { name: '신분별 지위', opts: {
    fluid: { name: '느슨한 위계', desc: '공로와 재물로 지위가 오르내린다', att: { farmer: 5, merchant: 6 }, fx: { growth: 0.03 }, central: 0 },
    rank: { name: '엄격한 신분 위계', desc: '혈통에 따라 오를 수 있는 자리가 정해진다 [기록: 골품제는 이보다 뒤]', req: f => f.stage >= 4 ? null : '초기 정치체 단계 필요', att: { noble: 15, farmer: -8, merchant: -6, bonded: -5 }, fx: { levy: 0.01 }, central: 5, legit: 5 } } },
  justice: { name: '재판', opts: {
    local: { name: '지방 재판', desc: '읍락의 수장과 유력자가 송사를 가린다', att: { local: 10 }, fx: {}, central: 0 },
    central: { name: '중앙 사법', desc: '중앙에서 보낸 관리와 왕이 최종 판결한다', req: f => hasTech(f, 'writing') && civOf(f).soc.official >= 0.02 ? null : '문자 수용, 중앙 관료 2% 이상 필요', att: { official: 10, local: -15 }, fx: { integ: 0.3 }, central: 10 } } },
  power: { name: '국가의 권한', opts: {
    council: { name: '연맹 합의', desc: '여러 읍락의 수장이 모여 큰일을 정한다 [기록: 제가회의·화백]', att: { noble: 10, local: 10 }, fx: { stab: 3 }, central: -6, tol: 0.3 },
    royal: { name: '왕권 중심', desc: '왕이 명령하고 수장들은 따른다', req: f => f.stage >= 3 ? null : '지역 유력 세력 단계 필요', att: { noble: -10, local: -10, official: 10 }, fx: { infl: 0.1 }, central: 15, legit: 4 } } },
};
const LAW_DEFAULT = { code: 'custom', land: 'communal', inherit: 'clan', punish: 'compensation', status: 'fluid', justice: 'local', power: 'council' };
const LAW_COOLDOWN = 10;

// ---------- 정책 (지속되는 국가 운영 방향) ----------
// cost: 해마다 드는 비용. fx는 행정 효율(eff)만큼만 나타난다.
const POLICY2 = {
  agri: { name: '권농', area: '농업 진흥', cost: { wealth: 3 }, fx: { food: 0.08 }, att: { farmer: 6 }, path: { agr: 1 }, desc: '씨앗과 농기구를 나누고 농사철을 지킨다', side: '재화 소모' },
  survey: { name: '토지 조사(양전)', area: '토지 관리', cost: { wealth: 4 }, fx: { tax: 0.08, integ: 0.15 }, att: { local: -8, noble: -5 }, central: 5, req: f => hasTech(f, 'writing') ? null : '문자 수용 필요', desc: '땅과 사람을 조사해 장부에 올린다', side: '지방 유력자·귀족 반발' },
  taxLight: { name: '가벼운 수취', area: '조세', cost: {}, fx: { tax: -0.15, stab: 4 }, att: { farmer: 10, merchant: 5 }, excl: 'taxHeavy', desc: '공납을 줄여 민심을 얻는다', side: '재화 수입 −15%' },
  taxHeavy: { name: '무거운 수취', area: '조세', cost: {}, fx: { tax: 0.2, stab: -4 }, att: { farmer: -12, local: -5 }, excl: 'taxLight', desc: '공납과 부역을 늘린다', side: '농민 불만, 안정도 −4' },
  resettle: { name: '사민(인구 이주)', area: '인구 이주', cost: { wealth: 3 }, fx: {}, att: { clan: -8 }, desc: '붐비는 곳의 사람을 빈 곳으로 옮긴다 (해마다 3%)', side: '씨족 반발' },
  frontier: { name: '개척 장려', area: '신규 정착지', cost: { wealth: 3 }, fx: { growth: 0.05 }, att: { farmer: 5, clan: -3 }, path: { agr: 0.5 }, desc: '우리 땅에서 새 마을이 생기기 쉽고, 새 마을은 우리를 따른다', side: '재화 소모' },
  infra: { name: '도로·제방 정비', area: '기반시설', cost: { wealth: 4 }, fx: { integ: 0.2, buildCost: 0.2 }, att: { farmer: -3 }, desc: '도로·관개 공사의 비용을 줄이고 통합을 돕는다', side: '부역 부담' },
  mobilize: { name: '상비 동원', area: '군사 동원', cost: { food: 4, wealth: 3 }, fx: { levy: 0.03, morale: 8 }, att: { farmer: -10, clan: -5 }, path: { mil: 1 }, desc: '장정을 늘 동원할 수 있게 편성한다', side: '농민 반발, 식량 소모' },
  commerce: { name: '교역 진흥', area: '외교·교역', cost: { wealth: 2 }, fx: { trade: 0.25, wealth: 0.04 }, att: { merchant: 12, clan: -5 }, path: { trd: 1 }, foreign: 8, desc: '포구와 시장을 열고 외부 상인을 맞는다', side: '외래 문물 유입, 씨족 반발' },
  indirect: { name: '간접 통치', area: '지방 통치', cost: {}, fx: { adminCap: 1, integ: -0.25, stab: 2 }, att: { local: 12, noble: 5, official: -8 }, excl: 'direct', tol: 0.3, desc: '복속한 수장에게 자기 땅을 맡긴다', side: '통합이 느림, 중앙 통제 약화' },
  direct: { name: '관리 파견', area: '지방 통치', cost: { wealth: 4 }, fx: { integ: 0.35, tax: 0.05 }, att: { local: -12, official: 10 }, excl: 'indirect', central: 8, req: f => hasTech(f, 'authority') ? null : '정치적 권위 필요', desc: '중앙에서 사람을 보내 다스린다', side: '지방 유력자 반발' },
  resource: { name: '산림·광산 관리', area: '생산·자원', cost: { wealth: 2 }, fx: { prod: 0.15, ironMul: 0.3 }, att: { artisan: 8, clan: -3 }, desc: '나무와 돌, 쇠를 계획적으로 거둔다', side: '씨족 반발' },
  rites: { name: '제례 정비', area: '국가 제례', cost: { wealth: 3 }, fx: { infl: 0.1 }, att: { noble: 3 }, path: { rit: 1 }, legit: 4, desc: '국가 제사를 정례화한다. 국가 제례 쪽으로 신앙이 빨리 기운다', side: '재화 소모' },
  assimilate: { name: '동화 정책', area: '지방 통치', cost: { wealth: 2 }, fx: {}, att: { clan: -5, local: -4 }, excl: 'tolerate', tol: -0.3, desc: '지배 문화를 빠르게 퍼뜨린다 (동화 ×2)', side: '다른 문화 지역의 불만' },
  tolerate: { name: '포용 정책', area: '지방 통치', cost: {}, fx: {}, att: { local: 5 }, excl: 'assimilate', tol: 0.4, desc: '지역의 풍속과 신앙을 인정한다 (동화 ×0.5)', side: '통합된 정체성이 늦게 생김' },
};
const POLICY_MIN_YEARS = 5;

// ---------- 발전 경로 · 전통 ----------
const PATHS = {
  agr: { name: '농경 국가', icon: '🌾', good: '식량 +8%, 인구 증가 +10%', bad: '교역 −10%', fx: { food: 0.08, growth: 0.1, trade: -0.1 } },
  mil: { name: '군사 국가', icon: '⚔', good: '공격 +5%, 동원 +2%p, 사기 +5', bad: '인구 증가 −5%, 안정도 −2, 이웃의 경계', fx: { atk: 0.05, levy: 0.02, morale: 5, growth: -0.05, stab: -2 } },
  trd: { name: '교역 국가', icon: '⚖', good: '교역 +20%, 재화 +5%, 외래 문물 유입', bad: '방어 −5%, 안정도 −1', fx: { trade: 0.2, wealth: 0.05, def: -0.05, stab: -1 } },
  rit: { name: '제의 국가', icon: '⛩', good: '영향력 +15%, 안정도 +3, 정당성', bad: '연구 −10%, 재화 −5%', fx: { infl: 0.15, stab: 3, rp: -0.1, wealth: -0.05 } },
};
const TRADITIONS = {
  agriRite: { name: '농경 제례', desc: '씨뿌리기와 추수의 큰 제사가 나라의 일이 되었다', fx: { food: 0.04 }, legit: 3,
    cond: (f, c) => c.char === 'agr' && (c.faith.nature + c.faith.heaven) >= 0.4 && hasBuilding(f, 'altar'), years: 15, why: '농경 국가 성격 + 자연·하늘 신앙 40% + 제단이 15년' },
  ironLand: { name: '쇠의 나라', desc: '쇠를 만들어 이웃에 내다 판다 [기록: 변진의 철]', fx: { ironMul: 0.3, trade: 0.1 },
    cond: (f, c) => hasTech(f, 'iron') && hasBuilding(f, 'smelter') && (c.char === 'mil' || c.char === 'trd'), years: 10, why: '철기 기술 + 제련 시설 + 군사·교역 국가 성격 10년' },
  letters: { name: '문자 기록', desc: '관리가 글로 기록하고 장부를 남긴다', fx: { rp: 0.1, adminCap: 1 },
    cond: (f, c) => hasTech(f, 'writing') && (c.foreign >= 45 || c.soc.official >= 0.035), years: 10, why: '문자 수용 + (외래 문물 45 또는 관료 3.5%) 10년' },
  tumuli: { name: '큰 무덤의 전통', desc: '수장층이 거대한 무덤으로 권위를 드러낸다 [고고]', fx: { wealth: -0.03 }, legit: 6,
    cond: (f, c) => c.soc.noble >= 0.08 && c.faith.ancestor >= 0.3 && f.stage >= 3, years: 15, why: '귀족 8% + 조상 숭배 30% + 지역 유력 세력 15년' },
  openness: { name: '외래 문물 수용', desc: '바깥의 기술과 사상을 받아들이는 데 익숙하다', fx: { rp: 0.1 }, techDisc: 0.1,
    cond: (f, c) => c.foreign >= 60, years: 10, why: '외래 문물 60 이상 10년' },
  syncretism: { name: '신앙의 습합', desc: '외래 신앙과 옛 신들이 한 제사 안에 함께 모셔진다', legit: 5,
    cond: (f, c) => c.faith.foreign >= 0.15 && (c.faith.shaman + c.faith.nature) >= 0.3, years: 20, why: '외래 신앙 15% 이상과 옛 신앙 30% 이상이 20년 공존' },
  centralized: { name: '중앙 집권의 전통', desc: '왕의 명령이 지방 끝까지 닿는 것이 당연해졌다', fx: { integ: 0.2, adminCap: 1 },
    cond: (f, c) => c.central >= 70 && c.legit >= 60, years: 10, why: '중앙 통제력 70·정당성 60 이상 10년' },
  confed: { name: '연맹의 전통', desc: '수장들이 함께 정하는 것이 나라의 방식이다', fx: { stab: 3 }, tol: 0.2,
    cond: (f, c) => c.laws.power === 'council' && c.soc.local + c.soc.noble >= 0.15, years: 20, why: '연맹 합의 20년 + 귀족·유력자 15%' },
  martial: { name: '무사의 기풍', desc: '전쟁에서 이긴 기억이 사람들을 키운다', fx: { morale: 5, atk: 0.03 },
    cond: (f, c) => c.char === 'mil' && c.wins >= 5, why: '군사 국가 성격 + 승전 5회' },
  nativeUnion: { name: '토착 세력과의 연합', desc: '정복한 땅의 수장들과 혼인하고 제사를 함께 지낸다', fx: { stab: 2 }, tol: 0.2,
    cond: (f, c) => c.conquered >= 2 && (c.laws.power === 'council' || c.pol.tolerate || c.pol.indirect), years: 10, why: '다른 문화 정복 2회 + 연맹 합의·포용·간접 통치 10년' },
};

// ---------- 상태 ----------
const hasBuilding = (f, k) => owned(f.id).some(r => bl(r, k) > 0);
function civOf(f) {
  if (f.civ) return f.civ;
  const cap = f.capital && G.regions[f.capital], cg = cap ? domCulture(cap) : 'jin', C = CULTURES[cg];
  const c = f.civ = {
    court: cg, soc: { clan: 0.5, noble: 0.04, farmer: 0.3, artisan: 0.03, merchant: 0.01, bonded: 0.04, local: 0.07, official: 0.01 },
    att: {}, laws: Object.assign({}, LAW_DEFAULT), lawSince: {}, pending: null, pol: {},
    faith: Object.assign({ nature: 0, ancestor: 0, shaman: 0, heaven: 0, foreign: 0 }, C.faith), cult: C.cult, cultSince: G.year,
    legit: 50, central: 15, foreign: 10, eff: 1, div: 0, path: { agr: 5, mil: 5, trd: 5, rit: 5 }, char: null,
    trad: {}, cnt: {}, mem: [], wins: 0, conquered: 0, conqSeen: {}, captives: 0, parts: {}, why: [],
  };
  if (f.commandery) { c.laws.code = 'written'; c.laws.power = 'royal'; c.laws.land = 'royal'; c.soc.official = 0.05; c.central = 60; c.legit = 55; c.foreign = 80; }
  remember(f, 'myth', `건국 신화 — ${C.myth.name}`, C.myth.text, { legit: 6, faith: C.myth.faith, keep: true });
  return c;
}
function remember(f, k, title, text, o = {}) {
  const c = f.civ; if (!c) return;
  c.mem.push({ y: G.year, k, title, text, legit: o.legit || 0, faith: o.faith || null, w: 1, keep: !!o.keep });
  if (c.mem.length > 40) { const i = c.mem.findIndex(m => !m.keep); if (i >= 0) c.mem.splice(i, 1); }
  if (G.turn > 0) annalCiv(f, k, title, text, o.cause); // 연대기 (annals.js)
  if (f.isPlayer && G.turn > 0) log(`📜 역사의 기억: ${title}`, 'info', null, 'civ');
}

// ---------- 효과 (fx에 더해진다) ----------
const CIVFX = {};
function civDirty(f) { if (f) delete CIVFX[f.id]; }
function civFx(f, key) {
  if (!f.civ) return 0;
  let e = CIVFX[f.id];
  if (!e || e.g !== G || e.t !== G.turn) e = CIVFX[f.id] = { g: G, t: G.turn, v: civFxAll(f) };
  return e.v[key] || 0;
}
function civFxAll(f) {
  const c = f.civ, v = {}, add = (o, m = 1) => { if (o) for (const k in o) v[k] = (v[k] || 0) + o[k] * m; };
  // 사회 구성
  const s = c.soc;
  add({ food: 0.5 * (s.farmer - 0.3), wealth: 0.8 * s.artisan + 0.5 * s.merchant, rp: 1.2 * s.artisan, trade: 3 * s.merchant, labor: 1.5 * s.bonded, growth: -0.5 * s.bonded,
    integ: 2 * s.official - 0.8 * s.local, tax: s.official * 1.5 - 0.3 * s.clan, stab: Math.round(8 * s.clan) });
  // 중앙 통제력
  add({ tax: c.central / 400, integ: c.central / 150, adminCap: Math.floor(c.central / 35) });
  // 법률
  for (const k in c.laws) { const o = LAWS[k].opts[c.laws[k]]; if (o) add(o.fx); }
  // 정책 (행정 효율만큼)
  for (const k in c.pol) add(POLICY2[k].fx, c.eff);
  // 국가 성격
  if (c.char) add(PATHS[c.char].fx, 0.5 + 0.5 * (c.charStr || 0));
  // 전통
  for (const k in c.trad) add(TRADITIONS[k].fx);
  // 결속 → 사기·동원 (dynasty.js) [가설]
  if (typeof cohOf === 'function') { const k = cohOf(f) - 50; add({ morale: k / 5, levy: k / 2500 }); }
  // 기술 방식 (inst.js)
  add(varFxAll(f));
  add(techCivFx(f)); // 기술의 모습·공명 (techciv.js)
  // 정당성 → 영향력
  add({ infl: (c.legit - 50) / 400 });
  return v;
}

// ---------- 기술 조건 · 전파 ----------
// 기술이 연구 점수만으로 열리지 않는다: 인구·자원·생산 기반·교류가 필요하다
const TECH_COND = {
  iron: f => owned(f.id).some(r => r.iron) || contacts(f).some(o => hasTech(o, 'iron')) ? null : '철산지를 다스리거나, 철기를 아는 세력과 교류해야 한다',
  smelt: f => hasBuilding(f, 'workshop') ? null : '수공업 시설이 있어야 한다',
  writing: f => civOf(f).foreign >= 25 || contacts(f).some(o => hasTech(o, 'writing')) ? null : '외래 문물 25 이상, 또는 문자를 아는 세력과 교류',
  records: f => f.pop >= 12000 ? null : '직할 인구 12,000 이상',
  calendar: f => hasBuilding(f, 'altar') || hasTech(f, 'rite') ? null : '제단 또는 제사 체계',
  ship: f => owned(f.id).some(r => r.coastal) ? null : '바닷가 취락을 다스려야 한다',
  kiln: f => hasBuilding(f, 'workshop') ? null : '수공업 시설이 있어야 한다',
  masonry: f => f.stock.stone >= 20 ? null : '석재 20 이상 비축',
  tools: f => f.stock.iron >= 5 || hasTech(f, 'iron') ? null : '철 5 이상 비축 또는 철기 기술',
  // 지역 기술 (data.js region: true, 근거 docs/RESEARCH_north.md) — 지리·문화 조건이라 '어려운 길'이 없다
  maekBow: f => cultureShare(f, 'maek') >= 0.2 || contacts(f).some(o => o.civ && o.civ.court === 'maek') ? null : '맥 문화 20% 이상, 또는 맥 문화 세력과 교류',
  horse: f => owned(f.id).some(r => ['cool', 'cold'].includes(natureOf(r).climate)) && tcRegs(f).pasture >= 0.15 ? null : '북방(냉량·한랭) 칸과 초지 15% 이상',
  sanseong: f => { const rs = owned(f.id), n = rs.filter(r => ['hill', 'mountain', 'forest'].includes(r.terrain)).length; return n >= 2 && n / Math.max(1, rs.length) >= 0.4 ? null : '구릉·산악·삼림 칸이 직할의 40% 이상, 2곳 이상'; },
  ondol: f => owned(f.id).some(r => ['cool', 'cold'].includes(natureOf(r).climate)) ? null : '냉량·한랭 기후 칸을 다스려야 한다',
  salt: f => owned(f.id).some(r => r.coastal) ? null : '해안 칸을 다스려야 한다',
  lacquer: f => contacts(f).some(o => (o.commandery && rel(f.id, o.id).trade) || (hasTech(o, 'lacquer') && rel(f.id, o.id).trade)) || sealOf(f) ? null : '낙랑과 교역하거나 인수를 받거나, 이 기술을 아는 세력과 교역',
};
// 직할 인구 가운데 한 문화 집단의 몫
function cultureShare(f, k) { const rs = owned(f.id), P = rs.reduce((s, r) => s + r.pop, 0) || 1; return rs.reduce((s, r) => s + (cgOf(r)[k] || 0) * r.pop, 0) / P; }
function techCond(f, t) { const c = TECH_COND[t.id], w = c ? c(f) : null; return w && (varBypass(f, t) || TC.hard[t.id]) ? null : w; } // 사회 조건은 '어려운 길'로 비싸게 배울 수 있다 (techciv.js)
// 교류 상대: 교역·동맹 관계 세력과 이웃 세력
function contacts(f) {
  const out = new Set();
  for (const k in G.rel) { const r = G.rel[k]; if (!(r.trade || r.alliance || r.marriage || r.tribute || r.vassal || r.war)) continue; const [a, b] = k.split('|'); if (a === f.id) out.add(b); else if (b === f.id) out.add(a); }
  for (const n of neighborsOf(f.id)) out.add(n);
  return [...out].map(x => G.factions[x]).filter(o => o && o.alive);
}
function techCost(f, t) {
  let m = 1;
  if (contacts(f).some(o => hasTech(o, t.id))) m -= 0.25;
  if (f.civ && f.civ.trad.openness) m -= TRADITIONS.openness.techDisc;
  return Math.round(t.cost * m * varCostMul(f, t) * affMul(f, t) * hardPath(f, t) * (typeof techDiffMul === 'function' ? techDiffMul(f, t) : 1)); // 기술 방식(inst.js) · 확산·첫 개발·다시 배우기 (techkeep.js)
}

// ---------- 행정 효율 · 슬롯 ----------
function policySlots(f) { return 1 + Math.floor(f.stage / 2) + (hasTech(f, 'records') ? 1 : 0); }
function policyEff(f) {
  const cap = adminCap(f), n = Math.max(1, f.regionsN || owned(f.id).length);
  return clamp(Math.min(1, cap / n) * (f.stock.wealth < 0 ? 0.5 : 1) * (0.6 + 0.4 * civOf(f).central / 100), 0.3, 1);
}

// ---------- 플레이어 조작 ----------
function lawBlock(f, k, o) {
  const c = civOf(f), L = LAWS[k], O = L.opts[o];
  if (!O) return '없는 제도';
  if (c.laws[k] === o) return '시행 중';
  if (c.pending) return `${LAWS[c.pending.k].name} 개정이 진행 중`;
  if (c.lawSince[k] && G.year - c.lawSince[k] < LAW_COOLDOWN) return `${LAW_COOLDOWN - (G.year - c.lawSince[k])}년 뒤에 다시 바꿀 수 있음`;
  if (O.req) { const w = O.req(f); if (w && !(typeof linkLawAlt === 'function' && linkLawAlt(f, k, o))) return w; } // 문화가 대신 여는 문 (links.js)
  if (f.influence < lawCost(f)) return `영향력 ${lawCost(f)} 필요`;
  return null;
}
const lawCost = f => 20 + 5 * f.stage;
function proposeLaw(fid, k, o) {
  const f = G.factions[fid], b = lawBlock(f, k, o); if (b) return { ok: false, msg: b };
  const c = civOf(f);
  f.influence -= lawCost(f);
  c.pending = { k, o, prog: 0, since: G.year };
  addMod(f, `${LAWS[k].name} 개정 논란`, -3, 3);
  return { ok: true, msg: `${LAWS[k].name}: '${LAWS[k].opts[o].name}' 도입을 시작했다. 사람들이 받아들이기까지 몇 해가 걸린다.` };
}
function lawSpeed(f) { const c = civOf(f); return Math.round(12 + 0.3 * c.legit + 300 * c.soc.official + 0.15 * c.central); }
function policyBlock(f, k) {
  const c = civOf(f), P = POLICY2[k];
  if (c.pol[k]) return G.year - c.pol[k] < POLICY_MIN_YEARS ? `${POLICY_MIN_YEARS - (G.year - c.pol[k])}년 뒤 폐지 가능` : null;
  if (P.excl && c.pol[P.excl]) return `${POLICY2[P.excl].name}과 함께 쓸 수 없음`;
  if (Object.keys(c.pol).length >= policySlots(f)) return `정책 슬롯 ${policySlots(f)}개가 모두 찼음`;
  if (P.req) { const w = P.req(f); if (w) return w; }
  if (!canAfford(f, P.cost)) return `첫해 비용 ${costText(P.cost)} 필요`;
  return null;
}
function togglePolicy(fid, k) {
  const f = G.factions[fid], c = civOf(f), P = POLICY2[k], b = policyBlock(f, k);
  if (c.pol[k]) { if (b) return { ok: false, msg: b }; delete c.pol[k]; civDirty(f); return { ok: true, msg: `${P.name} 정책을 거두었다.` }; }
  if (b) return { ok: false, msg: b };
  pay(f, P.cost); c.pol[k] = G.year; civDirty(f);
  return { ok: true, msg: `${P.name} 정책을 시행한다. (${P.desc})` };
}
function cultBlock(f, k) {
  const c = civOf(f);
  if (c.cult === k) return '현재 국가 제례';
  if (k === 'foreign' && c.foreign < 30) return '외래 문물 30 이상 필요';
  if (G.year - c.cultSince < 10) return `${10 - (G.year - c.cultSince)}년 뒤 바꿀 수 있음`;
  if (f.influence < 30) return '영향력 30 필요';
  return null;
}
function setCult(fid, k) {
  const f = G.factions[fid], b = cultBlock(f, k); if (b) return { ok: false, msg: b };
  const c = civOf(f), share = c.faith[k] || 0;
  f.influence -= 30; c.cult = k; c.cultSince = G.year; civDirty(f);
  let msg = `국가 제례를 ${faithName(k)}(으)로 바꾸었다.`;
  if (share < 0.25) {
    addMod(f, '제례 강요의 반발', -6, 5); c.forced = { k, y: G.year };
    msg += ` 아직 믿는 이가 ${Math.round(share * 100)}%뿐이라 반발이 크다.`;
  }
  remember(f, 'cult', `국가 제례 변경: ${faithName(k)}`, msg, { legit: share < 0.25 ? -4 : 2 });
  return { ok: true, msg };
}

// ---------- 한 해 ----------
function civYear(f) {
  const c = civOf(f), why = [];
  const regs = owned(f.id), subs = subjects(f.id), all = regs.concat(subs);
  const n = Math.max(1, regs.length), popAll = all.reduce((s, r) => s + r.pop, 0) || 1;
  const cnt = k => regs.reduce((s, r) => s + bl(r, k), 0);
  c.court = f.capital && G.regions[f.capital] ? domCulture(G.regions[f.capital]) : c.court;
  c.eff = policyEff(f);
  // 1. 정책 비용 (못 내면 거둔다)
  for (const k of Object.keys(c.pol)) {
    const P = POLICY2[k];
    if (!canAfford(f, P.cost)) { delete c.pol[k]; if (f.isPlayer) log(`📉 ${P.name} 정책: 비용(${costText(P.cost)})을 대지 못해 멈췄다.`, 'warn', null, 'civ'); continue; }
    pay(f, P.cost);
  }
  // 2. 외래 문물
  const commandery = Object.values(G.factions).find(o => o.alive && o.commandery && o.id !== f.id);
  const tradeN = contacts(f).filter(o => rel(f.id, o.id).trade).length + regionList().filter(r => r.ties[f.id] && r.ties[f.id].trade).length / 3;
  const nearCmd = commandery && (neighborsOf(f.id).includes(commandery.id) || rel(f.id, commandery.id).trade);
  const fTarget = clamp(8 + 12 * tradeN + (nearCmd ? 25 : 0) + 30 * c.faith.foreign + (hasTech(f, 'writing') ? 10 : 0) + (c.pol.commerce ? POLICY2.commerce.foreign : 0) + (c.char === 'trd' ? 8 : 0) + (f.commandery ? 70 : 0) + varSum(f, 'foreign') + techCivSum(f, 'foreign') + northSum(f, 'foreign'), 0, 100);
  c.foreign += (fTarget - c.foreign) * 0.1;
  if (nearCmd) why.push(`낙랑과 맞닿거나 교역 → 외래 문물 +25`);
  // 3. 사회 구성 목표
  const farmLv = (cnt('farm') + cnt('irrigation')) / n, warsN = warsOf(f.id).length;
  c.captives = (c.captives || 0) * 0.85;
  const T = {
    clan: Math.max(0.05, 0.5 - 0.07 * f.stage - c.central / 400),
    noble: 0.03 + 0.01 * f.stage + (c.laws.land === 'noble' ? 0.03 : 0) + (c.laws.status === 'rank' ? 0.02 : 0),
    farmer: 0.25 + 0.04 * farmLv + (c.pol.agri ? 0.04 : 0) + (c.laws.land === 'royal' ? 0.04 : 0) + (hasTech(f, 'tools') ? 0.03 : 0),
    artisan: 0.02 + 0.03 * Math.min(2, cnt('workshop') / n) + 0.025 * Math.min(2, cnt('smelter') / n) + (hasTech(f, 'craft') ? 0.01 : 0) + (hasTech(f, 'iron') ? 0.01 : 0) + (hasTech(f, 'kiln') ? 0.01 : 0),
    merchant: 0.005 + 0.025 * Math.min(2, cnt('market') / n) + 0.015 * Math.min(2, cnt('port') / n) + Math.min(0.05, (f.last.trade || 0) / 300) + (c.pol.commerce ? 0.02 : 0),
    bonded: 0.02 + Math.min(0.12, c.captives / popAll) + (c.laws.punish === 'compensation' ? LAWS.punish.opts.compensation.bonded : 0),
    local: 0.05 + 0.08 * regs.filter(r => r.integ < 60).length / n + 0.01 * Math.min(6, subs.length) + (c.pol.indirect ? 0.03 : 0) - c.central / 1000,
    official: (hasTech(f, 'authority') ? 0.006 : 0) + (hasTech(f, 'writing') ? 0.008 : 0) + (hasTech(f, 'records') ? 0.012 : 0) + (hasTech(f, 'admin') ? 0.01 : 0) + (c.laws.code !== 'custom' ? 0.01 : 0) + (c.pol.direct ? 0.01 : 0) + (f.commandery ? 0.04 : 0),
  };
  varSoc(f, T); techCivSoc(f, T); northSoc(f, T); if (typeof linkSoc === 'function') linkSoc(f, T); // 문화→사회 (links.js)
  let tot = 0; for (const k of SOC_KEYS) { T[k] = Math.max(0.002, T[k]); tot += T[k]; }
  for (const k of SOC_KEYS) c.soc[k] += (T[k] / tot - c.soc[k]) * 0.08;
  c.socTarget = Object.fromEntries(SOC_KEYS.map(k => [k, T[k] / tot]));
  // 4. 중앙 통제력
  let cen = 5 + 3.5 * f.stage + 250 * c.soc.official + (hasTech(f, 'records') ? 8 : 0) + Math.min(10, cnt('road') * 2) - 60 * c.soc.local - 25 * c.soc.clan;
  for (const k in c.laws) cen += LAWS[k].opts[c.laws[k]].central || 0;
  for (const k in c.pol) cen += (POLICY2[k].central || 0) * c.eff;
  cen += varSum(f, 'central') + techCivSum(f, 'central') + northSum(f, 'central');
  c.central += (clamp(cen, 0, 95) - c.central) * 0.15;
  // 5. 집단 태도 (−50~+50): 법·정책·신앙·사정
  const att = Object.fromEntries(SOC_KEYS.map(k => [k, 0]));
  const addA = (o, m = 1) => { if (o) for (const k in o) att[k] += o[k] * m; };
  for (const k in c.laws) addA(LAWS[k].opts[c.laws[k]].att);
  if (c.pending) addA(LAWS[c.pending.k].opts[c.pending.o].att, 0.5);
  for (const k in c.pol) addA(POLICY2[k].att);
  addA(varAtt(f)); addA(techCivAtt(f)); addA(societyAtt(f)); if (typeof linkAtt === 'function') addA(linkAtt(f)); // 사회의 요구를 기다리거나 받아들여진 집단 (society.js)
  addA({ farmer: f.famine ? -20 : 0, bonded: -10 - 40 * c.soc.bonded, clan: c.forced && G.year - c.forced.y < 10 ? -10 : 0, local: -c.central / 8 + 5, noble: c.legit / 10 - 5, merchant: Math.min(10, (f.last.trade || 0) / 4) - 3, official: c.central / 10 - 3 });
  if (c.faith.foreign > 0.15 && !c.trad.syncretism) addA({ clan: -6, noble: -3 });
  for (const k of SOC_KEYS) att[k] = clamp(Math.round(att[k]), -50, 50);
  c.att = att;
  const W = SOC_KEYS.reduce((s, k) => s + c.soc[k] * SOC[k].w, 0) || 1;
  const sat = SOC_KEYS.reduce((s, k) => s + c.soc[k] * SOC[k].w * att[k], 0) / W;
  // 지역 유력자 충성(기존 elite)은 귀족·유력자의 태도를 따라간다
  f.elite = clamp(f.elite + ((att.local + att.noble) / 2) * 0.06, 0, 100);
  // 6. 신앙
  const fb = { nature: 0, ancestor: 0, shaman: 0, heaven: 0, foreign: 0 };
  for (const r of all) { const cg = cgOf(r); for (const g in cg) { const F = CULTURES[g].faith; for (const k in F) fb[k] += F[k] * cg[g] * r.pop / popAll; } }
  const ft = {}; for (const k in fb) ft[k] = 0.6 * fb[k];
  ft[c.cult] = (ft[c.cult] || 0) + 0.22;
  if (c.char === 'agr') { ft.nature += 0.05; ft.heaven += 0.03; }
  if (c.char === 'rit') ft.ancestor += 0.05;
  if (c.soc.noble > 0.07) ft.ancestor += 0.04;
  if (c.foreign >= 30) ft.foreign += 0.25 * (c.foreign - 30) / 70;
  techCivFaith(f, ft);
  let ftot = 0; for (const k in ft) ftot += ft[k];
  const fRate = c.pol.rites ? 0.08 : 0.04;
  for (const k in c.faith) c.faith[k] += (ft[k] / ftot - c.faith[k]) * fRate;
  // 7. 문화: 지배 문화가 천천히 번진다 (옛 문화는 사라지지 않고 비중이 줄 뿐)
  const asm = c.pol.assimilate ? 2 : c.pol.tolerate ? 0.5 : 1;
  for (const r of regs) if (r.id !== f.capital) shiftCulture(r, c.court, 0.012 * asm * r.integ / 100 * (1 + 0.4 * bl(r, 'road')));
  for (const r of subs) shiftCulture(r, c.court, 0.004 * asm);
  const courtPop = all.reduce((s, r) => s + r.pop * (cgOf(r)[c.court] || 0), 0);
  c.div = 1 - courtPop / popAll;
  // 8. 정당성
  const myth = c.mem.find(m => m.k === 'myth');
  let lg = 18 + 30 * (c.faith[c.cult] || 0) + 3 * f.stage + (f.isState ? 8 : 0) + Math.min(10, f.prestige * 0.5) + (myth && myth.faith === c.cult ? 5 : 0);
  for (const k in c.laws) lg += LAWS[k].opts[c.laws[k]].legit || 0;
  for (const k in c.pol) lg += (POLICY2[k].legit || 0) * c.eff;
  for (const k in c.trad) lg += TRADITIONS[k].legit || 0;
  lg += varSum(f, 'legit') + techCivSum(f, 'legit') + northSum(f, 'legit') + (typeof linkLegit === 'function' ? linkLegit(f) : 0);
  for (const m of c.mem) { lg += m.legit * m.w; if (!m.keep) m.w *= 0.97; }
  if (c.char === 'rit') lg += 6;
  if (hasTech(f, 'calendar')) lg += 4;
  c.legit += (clamp(typeof softLegit === 'function' ? softLegit(lg) : lg, 0, 95) - c.legit) * 0.12;
  // 9. 발전 경로 (누적, 해마다 5%씩 잊힌다)
  const py = G.year === 1 ? -1 : G.year - 1, wins = (G.battles || []).filter(b => b.year === py && (b.attWin ? b.att.fid : b.def.fid) === f.id).length;
  const inc = {
    agr: 0.7 * Math.min(3, farmLv) + Math.max(0, c.soc.farmer - 0.3) * 8 + (c.pol.agri ? 1 : 0) + (c.pol.frontier ? 0.5 : 0) + (hasTech(f, 'irrig') ? 0.3 : 0),
    mil: warsN * 1.2 + wins * 0.4 + Math.min(2, (f.troops || 0) / Math.max(1, f.pop) * 25) + (c.pol.mobilize ? 1 : 0) + cnt('walls') / n * 0.6,
    trd: Math.min(1.8, ((f.last.trade || 0) + (f.last.tribIn || 0)) / Math.max(3, f.last.wealth || 1) * 2) + cnt('market') / n + cnt('port') / n + c.soc.merchant * 12 + (c.pol.commerce ? 1 : 0) + regs.filter(r => r.coastal).length / n * 0.6,
    rit: Math.min(2, cnt('altar')) * 0.5 + Math.max(0, c.legit - 45) / 25 + (c.soc.noble > 0.07 ? 0.5 : 0) + (c.pol.rites ? 1 : 0) + (c.faith[c.cult] || 0) * 2,
  };
  techCivPath(f, inc);
  for (const k in c.path) c.path[k] = c.path[k] * 0.95 + inc[k];
  const ord = Object.keys(c.path).sort((a, b) => c.path[b] - c.path[a]), top = ord[0];
  const str = (c.path[top] - c.path[ord[1]]) / Math.max(1, c.path[top]);
  const prev = c.char;
  if (str >= 0.12 || (prev && prev === top)) { c.char = top; c.charStr = clamp(str * 3, 0, 1); }
  else if (str < 0.05) { c.char = null; c.charStr = 0; }
  if (c.char !== prev && G.turn > 5) {
    const t = c.char ? `${PATHS[c.char].name}의 길로 들어섰다` : '뚜렷한 성격 없이 여러 길을 오간다';
    if (c.char) remember(f, 'path', `국가의 성격: ${PATHS[c.char].name}`, `${t}. (${PATHS[c.char].good} / 한계: ${PATHS[c.char].bad})`, { legit: c.char === 'rit' ? 2 : 0 });
    if (f.isPlayer) log(`🧭 나라가 ${t}.`, 'info', null, 'civ');
  }
  // 10. 전통
  for (const k in TRADITIONS) {
    if (c.trad[k]) continue;
    const D = TRADITIONS[k], ok = D.cond(f, c);
    c.cnt[k] = ok ? (c.cnt[k] || 0) + 1 : 0;
    if (ok && c.cnt[k] >= (D.years || 1)) { c.trad[k] = G.year; remember(f, 'trad', `전통 형성: ${D.name}`, D.desc, { legit: 2, keep: true }); }
  }
  // 11. 법 개정 진행
  if (c.pending) {
    const p = c.pending, O = LAWS[p.k].opts[p.o];
    const opp = Object.entries(O.att || {}).filter(([g, v]) => v < 0).reduce((s, [g, v]) => s + c.soc[g] * SOC[g].w * -v, 0);
    p.prog += Math.max(4, lawSpeed(f) - opp * 2) * (typeof linkLawSpeedMul === 'function' ? linkLawSpeedMul(f, p.k, p.o) : 1); // 반대 전통 (links.js)
    if (p.prog >= 100) {
      c.laws[p.k] = p.o; c.lawSince[p.k] = G.year; c.pending = null;
      remember(f, 'law', `제도 확립: ${LAWS[p.k].name} — ${O.name}`, O.desc + (O.hist ? ' ' + O.hist : ''), { legit: O.legit ? 2 : 0, cause: lawCause(f, p.k, p.o) });
      if (f.isPlayer) log(`⚖ ${LAWS[p.k].name}: '${O.name}'이(가) 뿌리내렸다.`, 'good', null, 'civ');
    }
  }
  // 12. 사민
  if (c.pol.resettle && regs.length > 1) {
    const s = regs.slice().sort((a, b) => crowding(b) - crowding(a)), from = s[0], to = s[s.length - 1];
    if (crowding(from) > 0.8 && crowding(to) < 0.6) { const m = Math.round(from.pop * 0.03 * c.eff); from.pop -= m; to.pop += m; shiftCulture(to, domCulture(from), m / Math.max(1, to.pop) * 0.5); why.push(`사민: ${from.name} → ${to.name} ${m}명`); }
  }
  // 13. 갈등: 무게 있는 집단의 큰 불만
  for (const g of SOC_KEYS) {
    const share = c.soc[g] * SOC[g].w / W;
    if (share < 0.12 || att[g] > -20 || rnd() > 0.2) continue;
    conflictEvent(f, g);
  }
  // 14. 이웃: 같은 국가 제례·문화는 가까워지고, 군사 국가는 경계받는다
  for (const o of contacts(f)) {
    const oc = o.civ; if (!oc) continue;
    const r = rel(f.id, o.id);
    if (oc.cult === c.cult) r.op = Math.min(100, r.op + 0.3);
    if (oc.court === c.court) r.op = Math.min(100, r.op + 0.2);
    if (c.char === 'mil') r.op = Math.max(-100, r.op - 0.4);
  }
  // 15. 안정도 요인
  const tol = clamp((LAWS.power.opts[c.laws.power].tol || 0) + Object.keys(c.pol).reduce((s, k) => s + (POLICY2[k].tol || 0), 0) + Object.keys(c.trad).reduce((s, k) => s + (TRADITIONS[k].tol || 0), 0), -0.3, 0.8);
  const relConf = c.faith.foreign > 0.15 && (c.faith.shaman + c.faith.nature) > 0.3 && !c.trad.syncretism ? -Math.round(c.faith.foreign * 20) : 0;
  c.tol = tol;
  c.parts = {
    society: clamp(Math.round(sat / 3), -10, 10),
    legit: Math.round((c.legit - 50) / 5),
    culture: -Math.round(c.div * 12 * (1 - tol)),
    faith: relConf,
  };
  // 왜 이렇게 되었나 (상호작용 설명)
  why.push(`올해 쌓인 성향: ${Object.keys(inc).map(k => `${PATHS[k].icon}+${inc[k].toFixed(1)}`).join(' ')} → 가장 많이 쌓인 길이 나라의 성격이 된다`);
  if (c.soc.clan > 0.3) why.push(`씨족·부족민 ${Math.round(c.soc.clan * 100)}% → 결속(안정도 +${Math.round(8 * c.soc.clan)})은 강하지만 세금이 잘 걷히지 않음(세수 −${Math.round(30 * c.soc.clan)}%) — 정치 단계가 오를수록 줄어든다`);
  if (c.legit < 40) why.push(`정당성 ${Math.round(c.legit)} → 영향력 ${Math.round((c.legit - 50) / 4)}% · 국가 제례를 믿는 이를 늘리거나 제례 정비·전통으로 높일 수 있다`);
  if (farmLv > 1) why.push(`농경지·관개 평균 ${farmLv.toFixed(1)}단계 → 농민 비중 목표 +${Math.round(4 * farmLv)}%p → 농경 성향`);
  if (c.soc.official > 0.02) why.push(`중앙 관료 ${Math.round(c.soc.official * 100)}% → 중앙 통제력 +${Math.round(250 * c.soc.official)} → 세금·통합↑, 지방 유력자 태도 ${Math.round(-c.central / 8 + 5)}`);
  if (c.captives > 50) why.push(`전쟁 포로 ${fmt(c.captives)}명 → 노비·예속민 증가 → 노동력↑·불만↑`);
  if (c.foreign >= 30) why.push(`외래 문물 ${Math.round(c.foreign)} → ${foreignName()} 유입 (신앙의 ${Math.round(c.faith.foreign * 100)}%)`);
  if (relConf) why.push(`외래 신앙과 무격·자연신앙의 충돌 → 안정도 ${relConf}`);
  if (c.div > 0.15) why.push(`다른 문화 인구 ${Math.round(c.div * 100)}% → 안정도 ${c.parts.culture}${tol > 0 ? ` (관용 ${Math.round(tol * 100)}%로 줄어듦)` : ''}`);
  if (hasTech(f, 'iron')) why.push('철기 → 수공업자 증가·군사력↑' + (hasTech(f, 'tools') ? ' · 농기구로 농민 증가' : ''));
  c.why = why;
  civDirty(f);
}
function conflictEvent(f, g, cause) {
  const c = f.civ, name = SOC[g].name;
  let t;
  if (g === 'noble' || g === 'local') {
    f.elite = Math.max(0, f.elite - 10);
    const r = owned(f.id).filter(x => x.id !== f.capital).sort((a, b) => a.integ - b.integ)[0];
    if (r) r.integ = Math.max(0, r.integ - 15);
    t = `${name}이(가) 중앙의 처사에 반발한다${r ? ` — ${r.name}의 통합 −15` : ''}, 충성도 −10`;
  } else if (g === 'farmer' || g === 'bonded') {
    addMod(f, `${name}의 소요`, -5, 3);
    const r = owned(f.id).sort((a, b) => b.pop - a.pop)[0]; if (r) r.pop *= 0.98;
    t = `${name}이(가) 들고일어났다 — 안정도 −5 (3년)`;
  } else {
    addMod(f, `${name}의 불만`, -3, 2);
    t = `${name}의 불만이 커졌다 — 안정도 −3 (2년)`;
  }
  // 연대기: 갈등의 까닭 = 미뤄 둔 요구, 아니면 그 집단에 가장 불리한 현행 법·정책이 자리 잡은 기록
  if (!cause) { const hurt = Object.keys(c.laws).map(k => [LAWS[k].opts[c.laws[k]], (LAWS[k].opts[c.laws[k]].att || {})[g] || 0]).concat(Object.keys(c.pol).map(k => [POLICY2[k], (POLICY2[k].att || {})[g] || 0])).sort((a, b) => a[1] - b[1])[0]; cause = idOf(hurt && hurt[1] < 0 ? annalFind(e => (e.k === 'law' || e.k === 'demand') && e.f.includes(f.id) && e.t.includes(hurt[0].name), 200) : null); }
  annal('conflict', { f: f.id, t: `${f.name}: ${t}.`, c: [cause], w: 2, d: { g } });
  if (f.isPlayer) log(`🔥 사회 갈등: ${t}. (태도 ${c.att[g]})`, 'bad', null, 'civ');
}

// ---------- 다른 체계와의 연결 ----------
// 정복: 포로가 예속민이 되고, 다른 문화를 처음 정복하면 '정복의 기억'이 남는다
function civConquest(r, fid, prevFid) {
  const f = G.factions[fid]; if (!f) return;
  const c = civOf(f);
  c.captives = (c.captives || 0) + r.pop * 0.03;
  const cg = domCulture(r);
  if (cg !== c.court && !c.conqSeen[cg]) {
    c.conqSeen[cg] = G.year; c.conquered++;
    remember(f, 'conquest', `정복의 기억: ${CULTURES[cg].name}의 땅`, `${r.name}을(를) 정복해 ${CULTURES[cg].name} 사람들을 다스리게 되었다. 정복한 자와 토착민의 관계가 나라의 숙제가 된다.`, { legit: 2 });
  }
  if (prevFid && G.factions[prevFid] && G.factions[prevFid].civ && G.factions[prevFid].capital === r.id) remember(G.factions[prevFid], 'loss', `중심지 상실: ${r.name}`, '조상의 땅을 잃은 기억', { legit: -6 });
}
function civBattle(rep) {
  const w = rep.attWin ? rep.att.fid : rep.def.fid, f = G.factions[w];
  if (!f || !f.civ) return;
  f.civ.wins = (f.civ.wins || 0) + 1;
  if ((rep.lossA + rep.lossD) >= 3000) remember(f, 'battle', `큰 승리: ${rep.region}`, `${rep.region}에서 ${fmt(rep.lossA + rep.lossD)}명이 쓰러진 큰 싸움을 이겼다.`, { legit: 4 });
  const l = G.factions[rep.attWin ? rep.def.fid : rep.att.fid];
  if (l && l.civ && (rep.lossA + rep.lossD) >= 3000) remember(l, 'defeat', `큰 패배: ${rep.region}`, `${rep.region}의 패배를 잊지 않는다.`, { legit: -3 });
}
function civStateFounded(f, name) { civOf(f); remember(f, 'state', `건국: ${name}`, `${name}을(를) 세우고 왕을 칭했다.`, { legit: 8, keep: true }); }

// ---------- AI ----------
// 성향(personality)과 지금의 국가 성격·상황에 따라 법과 정책을 고른다. 모든 AI가 같은 길로 가지 않게 한다.
const AI_POL = {
  military: ['mobilize', 'direct', 'resource', 'agri', 'rites'],
  econ: ['commerce', 'agri', 'resource', 'infra', 'taxLight'],
  diplo: ['rites', 'tolerate', 'commerce', 'indirect', 'agri'],
};
const AI_LAW = {
  military: [['power', 'royal'], ['status', 'rank'], ['punish', 'state'], ['inherit', 'lineal'], ['code', 'written']],
  econ: [['land', 'noble'], ['code', 'written'], ['punish', 'state'], ['inherit', 'lineal'], ['land', 'royal']],
  diplo: [['inherit', 'lineal'], ['code', 'written'], ['justice', 'central'], ['land', 'royal'], ['status', 'rank']],
};
function civAI(f) {
  const c = civOf(f), pers = AI_POL[f.personality] ? f.personality : 'econ';
  societyAI(f); // 사회의 요구에 먼저 답한다 (society.js)
  if (G.turn % 3 !== (f.id.length % 3)) return;
  // 정책: 상황 우선
  const want = [];
  if (f.famine || (f.last.netFood || 0) < 0) want.push('agri');
  if (warsOf(f.id).length) want.push('mobilize');
  if (c.div > 0.25) want.push('tolerate');
  if (owned(f.id).some(r => crowding(r) > 0.85)) want.push('frontier');
  want.push(...AI_POL[pers]);
  for (const k of want) { if (Object.keys(c.pol).length >= policySlots(f)) break; if (!c.pol[k] && !policyBlock(f, k)) togglePolicy(f.id, k); }
  // 전쟁이 끝났으면 동원을 푼다
  if (c.pol.mobilize && !warsOf(f.id).length && !policyBlock(f, 'mobilize')) togglePolicy(f.id, 'mobilize');
  // 법: 불만이 크지 않을 때 한 가지씩
  if (!c.pending && f.stab > 45) for (const [k, o0] of AI_LAW[pers]) { const o = lawFitPick(f, k, o0); if (lawBlock(f, k, o)) continue; proposeLaw(f.id, k, o); break; }
}

// 효과 이름 (화면 표시용)
const FX_NAMES = { food: '식량', wealth: '재화', trade: '교역', tax: '세수', levy: '동원', adminCap: '직할 한도', integ: '통합', stab: '안정도', infl: '영향력', growth: '인구 증가', rp: '연구', labor: '노동력', morale: '사기', atk: '공격', def: '방어', prod: '목재·석재', ironMul: '철', storage: '저장', supplyDrain: '보급 소모', range: '보급 거리', buildCost: '건설비 절감', wallMax: '성벽 한도', wallMul: '성벽', arc: '궁병', cav: '기병', defRough: '험지 방어', coldAdapt: '추위 적응', garrison: '수비대' };
