// ===== HAN 정적 데이터 (지도 렌더링 코드와 분리) =====
// 지역: id, 현대 지명(게임용 구분), 고대 세력명, 경도, 위도, 지형, 초기 인구, 특성
// 새 지역은 이 배열에 한 줄을 추가하면 지도·인접·게임 시스템에 자동 반영된다.
const REGIONS = [
  // ── 영남 (세분화) ──
  { id: 'miryang', name: '밀양', polity: '미리미동국', lon: 128.75, lat: 35.50, terrain: 'river', pop: 3600 },
  { id: 'gyeongju', name: '경주', polity: '사로국', lon: 129.22, lat: 35.84, terrain: 'plain', pop: 5200 },
  { id: 'gimhae', name: '김해', polity: '구야국', lon: 128.88, lat: 35.23, terrain: 'river', pop: 5000, iron: true, coastal: true },
  { id: 'changnyeong', name: '창녕', polity: '비사벌', lon: 128.49, lat: 35.54, terrain: 'river', pop: 3200 },
  { id: 'yangsan', name: '양산', polity: '삽량', lon: 129.04, lat: 35.36, terrain: 'river', pop: 2800 },
  { id: 'ulsan', name: '울산', polity: '우시산국', lon: 129.31, lat: 35.55, terrain: 'coast', pop: 3400, iron: true },
  { id: 'busan', name: '부산', polity: '독로국', lon: 129.06, lat: 35.15, terrain: 'coast', pop: 3600 },
  { id: 'daegu', name: '대구', polity: '달구벌', lon: 128.60, lat: 35.87, terrain: 'plain', pop: 4600 },
  { id: 'cheongdo', name: '청도', polity: '이서국', lon: 128.73, lat: 35.66, terrain: 'mountain', pop: 2600 },
  { id: 'uiseong', name: '의성', polity: '소문국', lon: 128.70, lat: 36.35, terrain: 'plain', pop: 3000 },
  { id: 'andong', name: '안동', polity: '고타야', lon: 128.73, lat: 36.60, terrain: 'mountain', pop: 2800 },
  { id: 'pohang', name: '포항', polity: '근기국', lon: 129.36, lat: 36.03, terrain: 'coast', pop: 3000 },
  { id: 'yeongcheon', name: '영천', polity: '골벌국', lon: 128.94, lat: 35.97, terrain: 'plain', pop: 3000 },
  { id: 'hapcheon', name: '합천', polity: '다라국', lon: 128.17, lat: 35.57, terrain: 'mountain', pop: 2700, iron: true },
  { id: 'geochang', name: '거창', polity: '거타', lon: 127.91, lat: 35.69, terrain: 'mountain', pop: 2400 },
  { id: 'jinju', name: '진주', polity: '거열', lon: 128.08, lat: 35.20, terrain: 'river', pop: 3600 },
  { id: 'changwon', name: '창원', polity: '탁순국', lon: 128.64, lat: 35.24, terrain: 'coast', pop: 3200, iron: true },
  { id: 'haman', name: '함안', polity: '안라국', lon: 128.41, lat: 35.28, terrain: 'river', pop: 3800 },
  { id: 'goryeong', name: '고령', polity: '반로국', lon: 128.26, lat: 35.73, terrain: 'river', pop: 3400 },
  { id: 'seongju', name: '성주', polity: '성산', lon: 128.28, lat: 35.92, terrain: 'plain', pop: 2800 },
  { id: 'sangju', name: '상주', polity: '사벌국', lon: 128.16, lat: 36.41, terrain: 'plain', pop: 3400 },
  { id: 'gimcheon', name: '김천', polity: '감문국', lon: 128.11, lat: 36.12, terrain: 'mountain', pop: 2600 },
  { id: 'goseong', name: '고성', polity: '고자미동국', lon: 128.32, lat: 34.97, terrain: 'coast', pop: 2800 },
  { id: 'yeongdeok', name: '영덕', polity: '야시홀', lon: 129.36, lat: 36.41, terrain: 'coast', pop: 2000 },
  { id: 'yeongju', name: '영주', polity: '내기', lon: 128.62, lat: 36.82, terrain: 'mountain', pop: 2200 },
  // ── 호남 ──
  { id: 'iksan', name: '익산', polity: '건마국', lon: 126.96, lat: 36.00, terrain: 'plain', pop: 3400 },
  { id: 'jeonju', name: '전주', polity: '완산', lon: 127.15, lat: 35.80, terrain: 'plain', pop: 3200 },
  { id: 'jeongeup', name: '정읍', polity: '고사부리', lon: 126.86, lat: 35.57, terrain: 'plain', pop: 2800 },
  { id: 'namwon', name: '남원', polity: '고룡', lon: 127.39, lat: 35.42, terrain: 'mountain', pop: 2400 },
  { id: 'gwangju', name: '광주', polity: '무진', lon: 126.90, lat: 35.16, terrain: 'plain', pop: 3000 },
  { id: 'naju', name: '나주', polity: '신미국', lon: 126.70, lat: 34.98, terrain: 'river', pop: 3600 },
  { id: 'suncheon', name: '순천', polity: '감해비리', lon: 127.49, lat: 34.95, terrain: 'coast', pop: 2400 },
  { id: 'haenam', name: '해남', polity: '침미다례', lon: 126.55, lat: 34.57, terrain: 'coast', pop: 2600 },
  { id: 'jeju', name: '제주', polity: '탐라', lon: 126.55, lat: 33.38, terrain: 'coast', pop: 2200 },
  // ── 충청 ──
  { id: 'cheonan', name: '천안', polity: '목지국', lon: 127.15, lat: 36.81, terrain: 'plain', pop: 4200 },
  { id: 'gongju', name: '공주', polity: '웅진', lon: 127.12, lat: 36.46, terrain: 'river', pop: 2800 },
  { id: 'buyeo', name: '부여', polity: '사비', lon: 126.91, lat: 36.27, terrain: 'river', pop: 2800 },
  { id: 'cheongju', name: '청주', polity: '상당', lon: 127.49, lat: 36.64, terrain: 'plain', pop: 3000 },
  { id: 'chungju', name: '충주', polity: '국원', lon: 127.93, lat: 36.99, terrain: 'river', pop: 2800, iron: true },
  { id: 'daejeon', name: '대전', polity: '우술', lon: 127.38, lat: 36.35, terrain: 'plain', pop: 2600 },
  { id: 'seosan', name: '서산', polity: '치리국', lon: 126.45, lat: 36.78, terrain: 'coast', pop: 2200 },
  // ── 한강·경기 ──
  { id: 'hanam', name: '하남', polity: '십제', lon: 127.10, lat: 37.53, terrain: 'river', pop: 4500 },
  { id: 'incheon', name: '인천', polity: '미추홀', lon: 126.68, lat: 37.45, terrain: 'coast', pop: 3000 },
  { id: 'suwon', name: '수원', polity: '모수국', lon: 127.00, lat: 37.26, terrain: 'plain', pop: 2800 },
  { id: 'paju', name: '파주', polity: '임진', lon: 126.78, lat: 37.76, terrain: 'river', pop: 2400 },
  { id: 'yangpyeong', name: '양평', polity: '양근', lon: 127.49, lat: 37.49, terrain: 'river', pop: 2000 },
  // ── 강원 ──
  { id: 'chuncheon', name: '춘천', polity: '맥국', lon: 127.73, lat: 37.88, terrain: 'mountain', pop: 2600 },
  { id: 'gangneung', name: '강릉', polity: '동예', lon: 128.78, lat: 37.72, terrain: 'coast', pop: 3200 },
  { id: 'wonju', name: '원주', polity: '평원', lon: 127.95, lat: 37.34, terrain: 'mountain', pop: 2200 },
  { id: 'samcheok', name: '삼척', polity: '실직국', lon: 129.05, lat: 37.40, terrain: 'coast', pop: 2000 },
  { id: 'cheorwon', name: '철원', polity: '철원 부족', lon: 127.31, lat: 38.18, terrain: 'plain', pop: 2000 },
  // ── 황해 ──
  { id: 'kaesong', name: '개성', polity: '동비홀', lon: 126.55, lat: 37.97, terrain: 'plain', pop: 2600 },
  { id: 'haeju', name: '해주', polity: '낙랑군', lon: 125.72, lat: 38.04, terrain: 'coast', pop: 3500 },
  { id: 'sariwon', name: '사리원', polity: '낙랑군', lon: 125.76, lat: 38.50, terrain: 'plain', pop: 5000 },
  // ── 평안 ──
  { id: 'pyongyang', name: '평양', polity: '낙랑군', lon: 125.75, lat: 39.03, terrain: 'river', pop: 9000, iron: true },
  { id: 'anju', name: '안주', polity: '청천', lon: 125.66, lat: 39.61, terrain: 'plain', pop: 3600 },
  { id: 'uiju', name: '의주', polity: '압록', lon: 124.55, lat: 40.05, terrain: 'river', pop: 3000 },
  { id: 'kanggye', name: '강계', polity: '구려', lon: 126.60, lat: 40.95, terrain: 'mountain', pop: 3400, iron: true },
  // ── 함경 ──
  { id: 'wonsan', name: '원산', polity: '불내', lon: 127.30, lat: 39.12, terrain: 'coast', pop: 2600 },
  { id: 'hamhung', name: '함흥', polity: '옥저', lon: 127.55, lat: 39.92, terrain: 'coast', pop: 3600 },
  { id: 'bukcheong', name: '북청', polity: '남옥저', lon: 128.30, lat: 40.25, terrain: 'coast', pop: 2200 },
  { id: 'chongjin', name: '청진', polity: '북옥저', lon: 129.60, lat: 41.75, terrain: 'coast', pop: 2400 },
  { id: 'hyesan', name: '혜산', polity: '개마', lon: 128.20, lat: 41.35, terrain: 'mountain', pop: 1600 },
];
// 바다 건너 연결
const EXTRA_ADJ = [['jeju', 'haenam'], ['jeju', 'suncheon']];
// 여러 지역을 가진 초기 세력
const INITIAL_GROUPS = [
  { name: '낙랑군', regions: ['pyongyang', 'sariwon', 'haeju'], capital: 'pyongyang', personality: 'military', era: 2, techs: ['rice', 'pottery', 'archery', 'iron', 'fort'], culture: 3, color: '#8a6d3b' },
];
// 시작 추천
const RECOMMENDED = [
  { id: 'miryang', note: '대체 역사: 영남 중부의 강변 소국에서 새 국가를 세운다' },
  { id: 'gyeongju', note: '역사 경로: 사로국을 키워 신라를 건국한다' },
  { id: 'gimhae', note: '철의 나라 구야국, 가야 연맹을 이끈다' },
  { id: 'hanam', note: '한강 유역의 십제, 백제의 길' },
  { id: 'kanggye', note: '북방 산악의 구려, 고구려의 길' },
];

const TERRAIN = {
  plain: { name: '평야', food: 1.15, wood: 1.0, stone: 0.6, commerce: 1.0, def: 1.0, cap: 6000, desc: '농업에 유리하다' },
  river: { name: '강 유역', food: 1.25, wood: 1.0, stone: 0.6, commerce: 1.25, def: 1.15, cap: 6500, desc: '농업과 교역에 유리하다' },
  mountain: { name: '산악', food: 0.8, wood: 1.8, stone: 1.6, commerce: 0.8, def: 1.5, cap: 4000, desc: '방어와 목재·석재 채취에 유리하다' },
  coast: { name: '해안', food: 0.95, fish: 0.25, wood: 1.0, stone: 0.7, commerce: 1.2, def: 1.0, cap: 5000, desc: '어업과 해상 교역에 유리하다' },
};

const RES_NAMES = { food: '식량', wood: '목재', stone: '석재', iron: '철', wealth: '재화', labor: '노동력' };

// 시대 (MVP: 0~3 구현, 4~5는 확장용 데이터)
const ERAS = [
  { id: 0, name: '부족 사회', capacity: 2 },
  { id: 1, name: '취락 사회', capacity: 3, req: { pop: 5000, buildings: 3, techs: 2 }, cost: 10 },
  { id: 2, name: '지역 연맹', capacity: 5, req: { regions: 3, influence: 30, techs: 4 }, cost: 20 },
  { id: 3, name: '초기 국가', capacity: 9, viaState: true },
  { id: 4, name: '고대 왕국', capacity: 14, future: true },
  { id: 5, name: '삼국 시대', capacity: 20, future: true },
];

// 시설: 비용, 기간(년), 유지비(재화/년), 최대 단계, 해금 조건, 지형 효율
const BUILDINGS = {
  farm: { name: '농경지', icon: '🌾', cost: { wood: 6, labor: 8 }, time: 1, upkeep: 0, max: 6, era: 0, eff: { plain: 1.2, river: 1.2, mountain: 0.6, coast: 0.8 }, desc: '농업 생산력 +0.2', },
  market: { name: '시장', icon: '⚖', cost: { wood: 10, wealth: 10, labor: 8 }, time: 1, upkeep: 0.5, max: 3, era: 0, eff: { plain: 1, river: 1.3, mountain: 0.7, coast: 1.3 }, desc: '상업력 +0.6, 문화 성장' },
  workshop: { name: '수공업 시설', icon: '🏺', cost: { wood: 10, stone: 4, labor: 10 }, time: 1, upkeep: 0.5, max: 3, era: 0, eff: {}, desc: '재화 +2/년, 연구 +1.5/년' },
  granary: { name: '저장 시설', icon: '🏚', cost: { wood: 10, stone: 6, labor: 8 }, time: 1, upkeep: 0, max: 3, era: 0, eff: {}, desc: '식량 저장 한도 +100, 흉년 피해 감소' },
  walls: { name: '방어 시설', icon: '🏯', cost: { wood: 12, stone: 14, labor: 14 }, time: 2, upkeep: 1, max: 4, era: 0, eff: { mountain: 1.3 }, desc: '방어력 +25%, 안정도 +2' },
  settlement: { name: '취락 확장', icon: '🏘', cost: { wood: 16, stone: 6, wealth: 8, labor: 18 }, time: 2, upkeep: 1, max: 4, era: 0, eff: {}, desc: '인구 한도 +40%, 문화 +0.3' },
  irrigation: { name: '관개 시설', icon: '💧', cost: { wood: 8, stone: 8, wealth: 5, labor: 14 }, time: 2, upkeep: 0.5, max: 3, era: 1, tech: 'irrig', eff: { river: 1.6, plain: 1, mountain: 0.5, coast: 0.7 }, desc: '식량 생산 +15%' },
  road: { name: '도로', icon: '🛤', cost: { stone: 10, wealth: 6, labor: 12 }, time: 1, upkeep: 0.5, max: 2, era: 1, eff: {}, desc: '상업 +0.3, 영향력 +0.3/년, 안정도 +2' },
  smelter: { name: '제련 시설', icon: '🔥', cost: { wood: 12, stone: 12, wealth: 12, labor: 16 }, time: 2, upkeep: 1, max: 3, era: 1, tech: 'iron', eff: {}, desc: '철 생산 (철산지 +3, 그 외 +1)' },
  // 향후 시대 확장용
  temple: { name: '사찰', icon: '⛩', cost: { wood: 20, stone: 20, wealth: 30, labor: 25 }, time: 3, upkeep: 2, max: 2, era: 4, future: true, eff: {}, desc: '문화 +1 (고대 왕국 시대)' },
  palace: { name: '궁궐', icon: '🏛', cost: { wood: 40, stone: 40, wealth: 60, labor: 40 }, time: 4, upkeep: 3, max: 1, era: 4, future: true, eff: {}, desc: '수도 전용 (고대 왕국 시대)' },
};

const UNITS = {
  inf: { name: '보병', atk: 1.0, def: 1.2, cost: { food: 6, wealth: 3, wood: 2 }, upkeep: 0.4 },
  arc: { name: '궁병', atk: 0.9, def: 1.6, cost: { food: 6, wealth: 5, wood: 5 }, upkeep: 0.6, tech: 'archery' },
  cav: { name: '기병', atk: 2.0, def: 1.0, cost: { food: 10, wealth: 12, iron: 4 }, upkeep: 1.5, tech: 'horse' },
};

const TECHS = [
  { id: 'rice', name: '벼농사 개량', era: 0, cost: 12, desc: '식량 생산 +10%' },
  { id: 'pottery', name: '토기 제작', era: 0, cost: 12, desc: '상업 +15%, 연구 +10%' },
  { id: 'archery', name: '궁술', era: 0, cost: 14, desc: '궁병 모집 가능' },
  { id: 'iron', name: '철기 제작', era: 1, cost: 22, desc: '제련 시설 해금, 전투력 +15%' },
  { id: 'irrig', name: '관개 기술', era: 1, cost: 20, desc: '관개 시설 해금' },
  { id: 'fort', name: '성곽 축조', era: 1, cost: 22, desc: '방어 시설 효과 +50%' },
  { id: 'tradeNet', name: '교역망', era: 1, cost: 22, desc: '교역 수입 +50%, 재화 +10%' },
  { id: 'horse', name: '기마술', era: 2, cost: 30, desc: '기병 모집 가능' },
  { id: 'rank', name: '관등 체계', era: 2, cost: 32, desc: '영향력 +20%, 국가 선포에 필요' },
  { id: 'writing', name: '문자 기록', era: 2, cost: 30, desc: '연구 +25%, 문화 성장 +' },
  { id: 'law', name: '율령 반포', era: 3, cost: 45, desc: '안정도 +8, 영토 수용 한도 +2' },
  { id: 'buddhism', name: '불교 수용', era: 4, cost: 60, desc: '문화 +, (고대 왕국 시대)', future: true },
];

// 역사적 국가명 조건
const HISTORIC_STATES = [
  { name: '신라', core: ['gyeongju'], area: ['gyeongju', 'yeongcheon', 'pohang', 'ulsan', 'daegu', 'cheongdo', 'miryang', 'yangsan', 'yeongdeok', 'uiseong'], need: 4, color: '#2f6f4f', sym: '新', desc: '경주(사로국)를 포함하고 진한 지역 4곳 이상 확보' },
  { name: '가야', coreAny: ['gimhae', 'goryeong'], area: ['gimhae', 'haman', 'goryeong', 'changwon', 'hapcheon', 'goseong', 'jinju', 'geochang', 'changnyeong', 'busan'], need: 4, color: '#3a5a8c', sym: '加', desc: '김해 또는 고령을 포함하고 변한·가야 지역 4곳 이상 확보' },
  { name: '백제', core: ['hanam'], area: ['hanam', 'incheon', 'suwon', 'paju', 'yangpyeong', 'cheonan', 'cheongju', 'gongju', 'buyeo', 'daejeon', 'iksan', 'seosan'], need: 4, color: '#8c3a3a', sym: '百', desc: '하남(위례)을 포함하고 한강·마한 지역 4곳 이상 확보' },
  { name: '고구려', coreAny: ['kanggye', 'pyongyang'], area: ['kanggye', 'pyongyang', 'uiju', 'anju', 'hamhung', 'wonsan', 'hyesan', 'sariwon'], need: 4, color: '#5a3a7a', sym: '高', desc: '강계 또는 평양을 포함하고 북방 지역 4곳 이상 확보' },
];

const FLAG_COLORS = ['#b8322a', '#2f6f4f', '#3a5a8c', '#5a3a7a', '#c08a1e', '#222222', '#f2efe6', '#2a7f8f'];
const FLAG_SYMBOLS = ['☀', '☽', '✦', '◆', '▲', '鳥', '龍', '山', '火', '新', '加', '百', '高'];
