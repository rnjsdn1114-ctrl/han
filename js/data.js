// ===== HAN 정적 데이터 (지도 렌더링 코드와 분리) =====
// 취락: id, 현대 지명(위치 구분용), 고대 공동체명, 경도, 위도, 지형, 초기 인구, 특성
// 새 취락/미개척지는 아래 배열에 한 줄을 추가하면 지도·인접·게임 시스템에 자동 반영된다.
const REGIONS = [
  // ── 영남 (세분화) ──
  { id: 'miryang', name: '밀양', polity: '미리미동국', lon: 128.75, lat: 35.50, terrain: 'river', pop: 3600 },
  { id: 'gyeongju', name: '경주', polity: '사로국', lon: 129.22, lat: 35.84, terrain: 'plain', pop: 5200 },
  { id: 'gimhae', name: '김해', polity: '구야국', lon: 128.88, lat: 35.23, terrain: 'river', pop: 5000, iron: true, coastal: true },
  { id: 'changnyeong', name: '창녕', polity: '비사벌', lon: 128.49, lat: 35.54, terrain: 'marsh', pop: 3000 },
  { id: 'yangsan', name: '양산', polity: '삽량', lon: 129.04, lat: 35.36, terrain: 'hill', pop: 2800 },
  { id: 'ulsan', name: '울산', polity: '우시산국', lon: 129.31, lat: 35.55, terrain: 'coast', pop: 3400, iron: true },
  { id: 'busan', name: '부산', polity: '독로국', lon: 129.06, lat: 35.15, terrain: 'coast', pop: 3600 },
  { id: 'daegu', name: '대구', polity: '달구벌', lon: 128.60, lat: 35.87, terrain: 'plain', pop: 4600, basin: true },
  { id: 'cheongdo', name: '청도', polity: '이서국', lon: 128.73, lat: 35.66, terrain: 'hill', pop: 2600 },
  { id: 'uiseong', name: '의성', polity: '소문국', lon: 128.70, lat: 36.35, terrain: 'hill', pop: 3000 },
  { id: 'andong', name: '안동', polity: '고타야', lon: 128.73, lat: 36.60, terrain: 'hill', pop: 2800 },
  { id: 'pohang', name: '포항', polity: '근기국', lon: 129.36, lat: 36.03, terrain: 'coast', pop: 3000 },
  { id: 'yeongcheon', name: '영천', polity: '골벌국', lon: 128.94, lat: 35.97, terrain: 'plain', pop: 3000 },
  { id: 'hapcheon', name: '합천', polity: '다라국', lon: 128.17, lat: 35.57, terrain: 'mountain', pop: 2700, iron: true },
  { id: 'geochang', name: '거창', polity: '거타', lon: 127.91, lat: 35.69, terrain: 'mountain', pop: 2400 },
  { id: 'jinju', name: '진주', polity: '거열', lon: 128.08, lat: 35.20, terrain: 'river', pop: 3600 },
  { id: 'changwon', name: '창원', polity: '탁순국', lon: 128.64, lat: 35.24, terrain: 'coast', pop: 3200, iron: true },
  { id: 'haman', name: '함안', polity: '안라국', lon: 128.41, lat: 35.28, terrain: 'river', pop: 3800 },
  { id: 'goryeong', name: '고령', polity: '반로국', lon: 128.26, lat: 35.73, terrain: 'hill', pop: 3400 },
  { id: 'seongju', name: '성주', polity: '성산', lon: 128.28, lat: 35.92, terrain: 'plain', pop: 2800 },
  { id: 'sangju', name: '상주', polity: '사벌국', lon: 128.16, lat: 36.41, terrain: 'plain', pop: 3400 },
  { id: 'gimcheon', name: '김천', polity: '감문국', lon: 128.11, lat: 36.12, terrain: 'hill', pop: 2600 },
  { id: 'goseong', name: '고성', polity: '고자미동국', lon: 128.32, lat: 34.97, terrain: 'coast', pop: 2800 },
  { id: 'yeongdeok', name: '영덕', polity: '야시홀', lon: 129.36, lat: 36.41, terrain: 'coast', pop: 2000 },
  { id: 'yeongju', name: '영주', polity: '내기', lon: 128.62, lat: 36.82, terrain: 'mountain', pop: 2200 },
  // ── 호남 ──
  { id: 'iksan', name: '익산', polity: '건마국', lon: 126.96, lat: 36.00, terrain: 'plain', pop: 3400 },
  { id: 'jeonju', name: '전주', polity: '완산', lon: 127.15, lat: 35.80, terrain: 'plain', pop: 3200 },
  { id: 'jeongeup', name: '정읍', polity: '고사부리', lon: 126.86, lat: 35.57, terrain: 'plain', pop: 2800 },
  { id: 'namwon', name: '남원', polity: '고룡', lon: 127.39, lat: 35.42, terrain: 'hill', pop: 2400 },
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
  { id: 'daejeon', name: '대전', polity: '우술', lon: 127.38, lat: 36.35, terrain: 'hill', pop: 2600 },
  { id: 'seosan', name: '서산', polity: '치리국', lon: 126.45, lat: 36.78, terrain: 'coast', pop: 2200 },
  // ── 한강·경기 ──
  { id: 'hanam', name: '하남', polity: '십제', lon: 127.10, lat: 37.53, terrain: 'river', pop: 4500 },
  { id: 'incheon', name: '인천', polity: '미추홀', lon: 126.68, lat: 37.45, terrain: 'coast', pop: 3000 },
  { id: 'suwon', name: '수원', polity: '모수국', lon: 127.00, lat: 37.26, terrain: 'plain', pop: 2800 },
  { id: 'paju', name: '파주', polity: '임진', lon: 126.78, lat: 37.76, terrain: 'river', pop: 2400 },
  { id: 'yangpyeong', name: '양평', polity: '양근', lon: 127.49, lat: 37.49, terrain: 'forest', pop: 2000 },
  // ── 강원 ──
  { id: 'chuncheon', name: '춘천', polity: '맥국', lon: 127.73, lat: 37.88, terrain: 'hill', pop: 2600, basin: true },
  { id: 'gangneung', name: '강릉', polity: '동예', lon: 128.78, lat: 37.72, terrain: 'coast', pop: 3200 },
  { id: 'wonju', name: '원주', polity: '평원', lon: 127.95, lat: 37.34, terrain: 'hill', pop: 2200 },
  { id: 'samcheok', name: '삼척', polity: '실직국', lon: 129.05, lat: 37.40, terrain: 'coast', pop: 2000 },
  { id: 'cheorwon', name: '철원', polity: '철원 부족', lon: 127.31, lat: 38.18, terrain: 'plain', pop: 2000 },
  // ── 황해 ──
  { id: 'kaesong', name: '개성', polity: '동비홀', lon: 126.55, lat: 37.97, terrain: 'hill', pop: 2600 },
  { id: 'haeju', name: '해주', polity: '낙랑군', lon: 125.72, lat: 38.04, terrain: 'coast', pop: 3500 },
  { id: 'sariwon', name: '사리원', polity: '낙랑군', lon: 125.76, lat: 38.50, terrain: 'plain', pop: 5000 },
  // ── 평안 ──
  { id: 'pyongyang', name: '평양', polity: '낙랑군', lon: 125.75, lat: 39.03, terrain: 'river', pop: 9000, iron: true },
  { id: 'anju', name: '안주', polity: '청천', lon: 125.66, lat: 39.61, terrain: 'plain', pop: 3600 },
  { id: 'uiju', name: '의주', polity: '압록', lon: 124.55, lat: 40.05, terrain: 'river', pop: 3000 },
  { id: 'kanggye', name: '강계', polity: '구려', lon: 126.60, lat: 40.95, terrain: 'mountain', pop: 3400, iron: true },
  // ── 함경 ──
  { id: 'wonsan', name: '원산', polity: '불내', lon: 127.30, lat: 39.12, terrain: 'coast', pop: 2600 },
  { id: 'hamhung', name: '함흥', polity: '옥저', lon: 127.55, lat: 39.92, terrain: 'plain', pop: 3600 },
  { id: 'bukcheong', name: '북청', polity: '남옥저', lon: 128.30, lat: 40.25, terrain: 'coast', pop: 2200 },
  { id: 'chongjin', name: '청진', polity: '북옥저', lon: 129.60, lat: 41.75, terrain: 'coast', pop: 2400 },
  { id: 'hyesan', name: '혜산', polity: '개마', lon: 128.20, lat: 41.35, terrain: 'forest', pop: 1600 },
  // ── 만주 (압록강 중류 ~ 송화강 상류). north: 한반도 칸과 따로 보로노이를 나눠 한반도 칸의 모양·이웃이 바뀌지 않게 한다 (geo.js) ──
  // climate: 평야인 요동·부여·송화강은 냉량으로 둔다 (위도만으로는 '고원 한랭') — docs/DECISIONS_north.md
  { id: 'huanren', name: '환인', polity: '졸본', lon: 125.35, lat: 41.27, terrain: 'river', basin: true, pop: 2600, north: true },
  { id: 'jian', name: '집안', polity: '국내', lon: 126.15, lat: 41.22, terrain: 'river', basin: true, pop: 2400, north: true },
  { id: 'xinbin', name: '신빈', polity: '현도군', lon: 124.95, lat: 41.73, terrain: 'hill', pop: 2200, north: true },
  { id: 'jilin', name: '길림', polity: '부여', lon: 126.55, lat: 43.85, terrain: 'river', pop: 4200, north: true, climate: 'cool' },
  { id: 'shulan', name: '서란', polity: '송화강 읍락', lon: 126.9, lat: 44.4, terrain: 'plain', pop: 2600, north: true, climate: 'cool' },
  { id: 'liaoyang', name: '요양', polity: '요동군', lon: 123.17, lat: 41.27, terrain: 'plain', basin: false, pop: 5500, north: true, climate: 'cool' },
  // 북방 확장 (docs/DESIGN_north_expand.md): 혼강 상류·휘발하·요하 상류·송화강 서쪽·압록 하구. 위치는 오늘날 도시로 잡은 [위치 추정]
  { id: 'tonghua', name: '통화', polity: '비류', lon: 125.93, lat: 41.73, terrain: 'river', basin: true, pop: 2000, north: true },          // [기록: 비류국 송양왕] 위치 [추정]
  { id: 'meihekou', name: '매하구', polity: '휘발하 읍락', lon: 125.65, lat: 42.53, terrain: 'river', pop: 1800, north: true, climate: 'cool' },
  { id: 'fushun', name: '무순', polity: '혼하 읍락', lon: 123.95, lat: 41.87, terrain: 'hill', pop: 1800, north: true, climate: 'cool' },     // 뒤에 현도군이 옮겨 온 곳 [기록: 제2·3 현도군]
  { id: 'xianping', name: '서안평', polity: '서안평', lon: 124.1, lat: 40.55, terrain: 'hill', pop: 1600, north: true },                     // 압록강 하구 요충 [기록: 146·311년 고구려의 공격]
  { id: 'kaiyuan', name: '개원', polity: '요하 상류 읍락', lon: 124.03, lat: 42.55, terrain: 'plain', pop: 1800, north: true, climate: 'cool' },
  { id: 'nongan', name: '농안', polity: '부여 서북 읍락', lon: 125.17, lat: 44.43, terrain: 'plain', pop: 2200, north: true, climate: 'cool' }, // 부여 후기 중심이라는 설 [가설]
  { id: 'dunhua', name: '돈화', polity: '목단강 읍락', lon: 128.23, lat: 43.37, terrain: 'forest', pop: 1200, north: true, climate: 'cool' },  // 읍루와 맞닿는 동쪽 숲 [가설]

  // ── 미개척지 (취락 없음: 산악·삼림·습지) ──
  { id: 'w_longgang', name: '용강 산지', wild: true, north: true, lon: 126.3, lat: 42.4, terrain: 'mountain' },
  { id: 'w_changbai', name: '장백 삼림', wild: true, north: true, lon: 127.4, lat: 42.1, terrain: 'forest' },
  { id: 'w_hada', name: '합달령 산지', wild: true, north: true, lon: 124.9, lat: 43.2, terrain: 'forest' },
  { id: 'w_zhang', name: '장광재령 삼림', wild: true, north: true, lon: 127.9, lat: 44.3, terrain: 'forest' },
  { id: 'w_gaji', name: '가지산 일대', wild: true, lon: 129.02, lat: 35.64, terrain: 'mountain' },
  { id: 'w_gaya', name: '가야산 일대', wild: true, lon: 128.05, lat: 35.84, terrain: 'forest' },
  { id: 'w_jiri', name: '지리산 일대', wild: true, lon: 127.73, lat: 35.33, terrain: 'mountain' },
  { id: 'w_deogyu', name: '덕유산 일대', wild: true, lon: 127.72, lat: 35.86, terrain: 'mountain' },
  { id: 'w_noryeong', name: '노령 산지', wild: true, lon: 127.12, lat: 35.45, terrain: 'forest' },
  { id: 'w_yeongsan', name: '영산강 하구 갯벌', wild: true, lon: 126.40, lat: 34.86, terrain: 'marsh' },
  { id: 'w_songni', name: '속리산 일대', wild: true, lon: 127.85, lat: 36.55, terrain: 'mountain' },
  { id: 'w_sobaek', name: '소백산 일대', wild: true, lon: 128.40, lat: 36.97, terrain: 'mountain' },
  { id: 'w_juwang', name: '주왕산 일대', wild: true, lon: 129.08, lat: 36.30, terrain: 'forest' },
  { id: 'w_taebaek', name: '태백산 일대', wild: true, lon: 128.95, lat: 37.10, terrain: 'mountain' },
  { id: 'w_asan', name: '아산만 갯벌', wild: true, lon: 126.85, lat: 36.95, terrain: 'marsh' },
  { id: 'w_odae', name: '오대산 일대', wild: true, lon: 128.50, lat: 37.55, terrain: 'mountain' },
  { id: 'w_seorak', name: '설악산 일대', wild: true, lon: 128.40, lat: 38.10, terrain: 'mountain' },
  { id: 'w_hwacheon', name: '화천 산림', wild: true, lon: 127.78, lat: 38.28, terrain: 'forest' },
  { id: 'w_geumgang', name: '금강산 일대', wild: true, lon: 128.05, lat: 38.65, terrain: 'mountain' },
  { id: 'w_masik', name: '마식령 산지', wild: true, lon: 127.00, lat: 38.62, terrain: 'mountain' },
  { id: 'w_myeorak', name: '멸악 산림', wild: true, lon: 126.30, lat: 38.70, terrain: 'forest' },
  { id: 'w_myohyang', name: '묘향산 일대', wild: true, lon: 126.30, lat: 40.00, terrain: 'mountain' },
  { id: 'w_nangnim', name: '낭림 산맥', wild: true, lon: 126.95, lat: 40.40, terrain: 'mountain' },
  { id: 'w_amnok', name: '압록강 상류 삼림', wild: true, lon: 125.75, lat: 40.55, terrain: 'forest' },
  { id: 'w_gaema', name: '개마고원', wild: true, lon: 127.60, lat: 40.65, terrain: 'forest' },
  { id: 'w_baekdu', name: '백두산 일대', wild: true, lon: 128.45, lat: 41.82, terrain: 'mountain' },
  { id: 'w_musan', name: '무산 삼림', wild: true, lon: 128.95, lat: 41.85, terrain: 'forest' },
  { id: 'w_chilbo', name: '칠보산 일대', wild: true, lon: 129.05, lat: 41.05, terrain: 'mountain' },
  { id: 'w_hoeryong', name: '두만강 삼림', wild: true, lon: 129.75, lat: 42.30, terrain: 'forest' },
];
// 바다 건너 연결
const EXTRA_ADJ = [['jeju', 'haenam'], ['jeju', 'suncheon']];

// 시작 시점의 지역 유력 세력 (나머지 취락은 독립 공동체)
const START_FACTIONS = [
  { capital: 'gyeongju', personality: 'diplo' },
  { capital: 'gimhae', personality: 'econ' },
  { capital: 'haman', personality: 'econ' },
  { capital: 'daegu', personality: 'military' },
  { capital: 'goryeong', personality: 'econ' },
  { capital: 'uiseong', personality: 'diplo' },
  { capital: 'cheonan', personality: 'diplo' },
  { capital: 'iksan', personality: 'diplo' },
  { capital: 'naju', personality: 'econ' },
  { capital: 'hanam', personality: 'military' },
  { capital: 'chuncheon', personality: 'military' },
  { capital: 'gangneung', personality: 'military' },
  { capital: 'hamhung', personality: 'econ' },
  { capital: 'kanggye', personality: 'military' },
  { capital: 'huanren', personality: 'military' },
  { capital: 'jilin', personality: 'econ' },
  { capital: 'jeju', personality: 'econ' },
  { name: '낙랑군', capital: 'pyongyang', extra: ['sariwon', 'haeju', 'xinbin'], personality: 'military', commandery: true, stage: 4, color: '#8a6d3b',
    techs: ['agri1', 'bronze', 'weapons', 'village', 'route', 'storage', 'fort', 'craft', 'iron', 'authority', 'org', 'writing', 'kiln', 'cart'] },
];
// 시작 추천
const RECOMMENDED = [
  { id: 'miryang', note: '독립 취락: 영남 강변의 작은 공동체에서 새 나라를 세운다' },
  { id: 'gyeongju', note: '역사 경로: 사로국을 키워 신라를 건국한다' },
  { id: 'gimhae', note: '철의 공동체 구야국, 가야 연맹을 이끈다' },
  { id: 'hanam', note: '한강 유역의 십제, 백제의 길' },
  { id: 'kanggye', note: '북방 산악의 구려, 고구려의 길' },
  { id: 'huanren', note: '혼강 골짜기의 졸본, 현도를 몰아내고 나라를 세운다' },
  { id: 'jilin', note: '송화강 평야의 부여, 넉넉하지만 가(加)들의 힘이 세다' },
];

// 지형: 이동 비용, 공격(진입) 보정, 방어 보정, 보급 소모, 기병 효율, 생산 배율, 성장, 인구 한도, 색
const TERRAIN = {
  plain: { name: '평야', move: 1, atk: 1.0, def: 0.95, supply: 10, cav: 1.3, food: 1.2, wood: 0.7, stone: 0.5, growth: 1.15, cap: 6500, color: '#a6a86a', desc: '대규모 병력 이동과 농업에 유리하다. 방어에는 불리하다.' },
  hill: { name: '구릉', move: 1.5, atk: 0.97, def: 1.1, supply: 15, cav: 0.9, food: 0.95, wood: 1.1, stone: 1.2, growth: 1.0, cap: 5000, color: '#999760', desc: '완만한 언덕. 수비군에게 다소 유리하다.' },
  mountain: { name: '산악', move: 2.5, atk: 0.9, def: 1.3, supply: 28, cav: 0.5, food: 0.7, forage: 0.4, wood: 1.4, stone: 1.8, growth: 0.8, cap: 3500, color: '#7b7058', desc: '험준한 산지. 수비군에게 크게 유리하고 이동과 보급이 어렵다. 사냥과 채집이 먹을거리를 보탠다.' },
  forest: { name: '삼림', move: 2, atk: 0.93, def: 1.18, supply: 22, cav: 0.6, food: 0.8, forage: 0.35, wood: 2.0, stone: 0.8, growth: 0.85, cap: 4000, color: '#4e6a45', desc: '울창한 숲. 목재가 풍부하고 기병이 힘을 쓰지 못한다. 사냥과 채집이 먹을거리를 보탠다.' },
  river: { name: '하천', move: 1.2, atk: 0.95, def: 1.08, supply: 8, cav: 1.0, food: 1.35, wood: 0.8, stone: 0.5, growth: 1.2, cap: 7000, color: '#8daf78', desc: '비옥한 강 유역. 농업과 교역에 최적이며 강은 방어선이 된다.' },
  marsh: { name: '습지', move: 2.5, atk: 0.88, def: 1.15, supply: 26, cav: 0.5, food: 0.85, wood: 0.8, stone: 0.3, growth: 0.8, cap: 4000, color: '#6c806c', desc: '질척한 습지와 갯벌. 공격과 이동이 매우 어렵다.' },
  coast: { name: '해안', move: 1.2, atk: 1.0, def: 1.0, supply: 12, cav: 1.0, food: 0.95, fish: 0.3, wood: 0.8, stone: 0.7, growth: 1.05, cap: 5500, color: '#b6aa7c', desc: '어업과 해상 교역에 유리하다.' },
};
const RIVER_CROSS = 0.75;   // 강을 건너 공격할 때 공격력 배율

const RES_NAMES = { food: '식량', wood: '목재', stone: '석재', iron: '철', wealth: '재화', labor: '노동력', inf: '영향력' };

// 정치적 발전 단계 (0~6). 연도 경과로 자동 상승하지 않으며 조건 충족 후 선택해야 한다.
const STAGES = [
  { id: 0, name: '소규모 취락', admin: 1, levy: 0.06, tax: 1.0, inflMul: 1.0, diplo: '사절·교역', mil: '촌락 장정' },
  { id: 1, name: '지역 공동체', admin: 2, levy: 0.07, tax: 1.05, inflMul: 1.1, req: { pop: 4500, buildings: 2, techs: 2 }, cost: 10, diplo: '+혼인·보호', mil: '무리 단위' },
  { id: 2, name: '부족 연맹', admin: 3, levy: 0.08, tax: 1.1, inflMul: 1.2, req: { settlements: 3, techs: 4, influence: 25 }, cost: 20, diplo: '+조공·복속', mil: '연맹군' },
  { id: 3, name: '지역 유력 세력', admin: 4, levy: 0.09, tax: 1.15, inflMul: 1.3, req: { settlements: 5, pop: 15000, techs: 6, tech: 'authority' }, cost: 30, diplo: '+직접 편입', mil: '상비 전사단' },
  { id: 4, name: '초기 정치체', admin: 5, levy: 0.10, tax: 1.2, inflMul: 1.4, req: { settlements: 7, direct: 3, pop: 22000, techs: 9 }, cost: 40, diplo: '+속국화', mil: '부대 편제' },
  { id: 5, name: '초기 국가', admin: 7, levy: 0.11, tax: 1.3, inflMul: 1.6, viaState: true, diplo: '+병합', mil: '국가 군대' },
  { id: 6, name: '고대 왕국', admin: 10, levy: 0.12, tax: 1.4, inflMul: 1.8, req: { settlements: 12, direct: 7, pop: 45000, techs: 15, tech: 'admin', stateYears: 10 }, cost: 80, diplo: '전 외교', mil: '왕국군' },
];
// 국가 선포 조건 (단계 4 → 5)
const STATE_REQ = { stage: 4, settlements: 9, pop: 30000, influence: 60, tech: 'admin', stab: 45 };

// 시설: 비용, 기간(년), 유지비(재화/년), 최대 단계, 필요 단계·기술, 지형 효율
const BUILDINGS = {
  farm: { name: '농경지', icon: '🌾', cost: { wood: 6, labor: 8 }, time: 1, upkeep: 0, max: 6, stage: 0, eff: { plain: 1.2, river: 1.2, hill: 0.9, mountain: 0.5, forest: 0.6, marsh: 0.6, coast: 0.8 }, desc: '농업 생산력 +0.2' },
  walls: { name: '목책·방어 시설', icon: '🏯', cost: { wood: 12, stone: 10, labor: 12 }, time: 1, upkeep: 0.8, max: 2, stage: 0, eff: { mountain: 1.3, hill: 1.15 }, desc: '취락 방어 +20%/단계, 수비대 +15% (방어 시설 기술: 최대 4단계, 효과 +50%)' },
  granary: { name: '저장 시설', icon: '🏚', cost: { wood: 10, stone: 6, labor: 8 }, time: 1, upkeep: 0, max: 3, stage: 0, tech: 'storage', eff: {}, desc: '식량 저장 한도 +120, 흉년 피해 감소' },
  settlement: { name: '취락 확장', icon: '🏘', cost: { wood: 16, stone: 6, wealth: 8, labor: 18 }, time: 2, upkeep: 0.8, max: 4, stage: 1, tech: 'village', eff: {}, desc: '인구 한도 +35%, 문화 +0.3' },
  market: { name: '시장', icon: '⚖', cost: { wood: 10, wealth: 10, labor: 8 }, time: 1, upkeep: 0.5, max: 3, stage: 1, tech: 'market', eff: { river: 1.3, coast: 1.3, mountain: 0.7, forest: 0.8 }, desc: '상업력 +0.6, 문화 성장' },
  workshop: { name: '수공업 시설', icon: '🏺', cost: { wood: 10, stone: 4, labor: 10 }, time: 1, upkeep: 0.5, max: 3, stage: 1, tech: 'craft', eff: {}, desc: '재화 +2/년, 연구 +1.5/년' },
  altar: { name: '제단', icon: '⛩', cost: { wood: 8, stone: 10, wealth: 10, labor: 10 }, time: 1, upkeep: 0.5, max: 1, stage: 1, tech: 'rite', eff: {}, desc: '안정도 +3, 영향력 +0.6/년, 문화 +' },
  irrigation: { name: '관개 시설', icon: '💧', cost: { wood: 8, stone: 8, wealth: 5, labor: 14 }, time: 2, upkeep: 0.5, max: 3, stage: 1, tech: 'irrig', eff: { river: 1.6, plain: 1, hill: 0.7, mountain: 0.4, forest: 0.5, marsh: 0.8, coast: 0.7 }, desc: '식량 생산 +15%' },
  ferry: { name: '나루·조창', icon: '⛵', cost: { wood: 10, wealth: 6, labor: 8 }, time: 1, upkeep: 0.3, max: 2, stage: 1, tech: 'route', eff: {}, river: true, desc: '강 물길: 1단계 나루, 2단계 조창(세곡을 모아 배로 보냄). 같은 수계 이웃까지 수송비 ↓ → 세금·통합 (transport.js)' },
  road: { name: '도로', icon: '🛤', cost: { stone: 10, wealth: 6, labor: 12 }, time: 1, upkeep: 0.5, max: 2, stage: 1, tech: 'route', eff: {}, desc: '진입 이동 비용 -0.4, 상업 +0.3, 통합 +2/년' },
  port: { name: '포구', icon: '⚓', cost: { wood: 12, stone: 4, wealth: 6, labor: 10 }, time: 1, upkeep: 0.5, max: 2, stage: 1, tech: 'ship', coastal: true, eff: {}, desc: '바닷가 전용: 상업력 +0.5, 어획, 외래 문물·상인 증가' },
  smelter: { name: '제련 시설', icon: '🔥', cost: { wood: 12, stone: 12, wealth: 12, labor: 16 }, time: 2, upkeep: 1, max: 3, stage: 3, tech: 'smelt', eff: {}, desc: '철 생산 (철산지 +3, 그 외 +1)' },
  // 향후 시대 확장용
  temple: { name: '사찰', icon: '☸', cost: { wood: 20, stone: 20, wealth: 30, labor: 25 }, time: 3, upkeep: 2, max: 2, stage: 6, future: true, eff: {}, desc: '문화 +1 (향후 확장)' },
  palace: { name: '궁궐', icon: '🏛', cost: { wood: 40, stone: 40, wealth: 60, labor: 40 }, time: 4, upkeep: 3, max: 1, stage: 6, future: true, eff: {}, desc: '수도 전용 (향후 확장)' },
};

// 병종: 100명당 비용, 유지비(재화), 이동력 보정
const UNITS = {
  inf: { name: '보병', atk: 1.0, def: 1.2, cost: { food: 5, wealth: 3, wood: 2 }, upkeep: 0.3 },
  arc: { name: '궁병', atk: 0.9, def: 1.5, cost: { food: 5, wealth: 5, wood: 5 }, upkeep: 0.45, tech: 'weapons', note: '구릉·산악·삼림 방어 +20%' },
  cav: { name: '기병', atk: 2.0, def: 1.0, cost: { food: 8, wealth: 12, iron: 4 }, upkeep: 1.2, tech: 'drill', note: '평야에서 강력, 험지에서 약함' },
};
const ARMY_MP = 3;          // 기본 이동력 (1년)
const ARMY_FOOD = 1.0;      // 100명당 연간 식량

// 기술 트리: 분야 5개 × 4개. stage = 필요 정치 단계, req = 선행 기술, fx = 실제 효과
const TECH_BRANCHES = { agri: '농업', prod: '생산', mil: '군사', soc: '사회', trade: '교역' };
const TECHS = [
  { id: 'agri1', br: 'agri', name: '농경 기술', stage: 0, cost: 14, req: [], fx: { food: 0.1 }, desc: '식량 생산 +10%' },
  { id: 'storage', br: 'agri', name: '식량 저장', stage: 0, cost: 18, req: ['agri1'], fx: { storage: 0.5, supplyDrain: -0.3 }, desc: '저장 한도 +50%, 원정 보급 소모 -30%, 저장 시설 해금' },
  { id: 'irrig', br: 'agri', name: '관개 기술', stage: 1, cost: 26, req: ['agri1'], fx: { food: 0.1, foodRiver: 0.15 }, desc: '식량 +10% (하천·평야 추가 +15%), 관개 시설 해금' },
  { id: 'ferment', br: 'agri', name: '식량 가공', stage: 1, cost: 22, req: ['storage'], fx: { storage: 0.3, supplyDrain: -0.15, growth: 0.05 }, desc: '장·젓갈·말린 고기: 저장 +30%, 원정 보급 소모 −15%, 인구 증가 +5%' },
  { id: 'calendar', br: 'agri', name: '천문과 역법', stage: 2, cost: 32, req: ['irrig'], fx: { food: 0.05 }, desc: '농사철을 하늘로 가늠한다: 식량 +5%, 정당성 +4 (조건: 제단 또는 제사 체계)' },
  { id: 'tools', br: 'agri', name: '농기구 개선', stage: 2, cost: 34, req: ['irrig', 'bronze'], fx: { food: 0.12, labor: 0.15 }, desc: '식량 +12%, 노동력 +15%' },
  { id: 'bronze', br: 'prod', name: '청동기 기술', stage: 0, cost: 15, req: [], fx: { wealth: 0.08, atk: 0.05 }, desc: '재화 +8%, 공격력 +5%' },
  { id: 'craft', br: 'prod', name: '수공업', stage: 1, cost: 24, req: ['bronze'], fx: { wealth: 0.1, rp: 0.15 }, desc: '재화 +10%, 연구 +15%, 수공업 시설 해금' },
  { id: 'iron', br: 'prod', name: '철기 기술', stage: 2, cost: 36, req: ['bronze'], fx: { atk: 0.15, def: 0.1, prod: 0.2, iron: 1 }, desc: '무기 품질: 공격 +15%·방어 +10%, 목재·석재 +20%, 철 +1/년' },
  { id: 'kiln', br: 'prod', name: '가마와 경질 토기', stage: 1, cost: 24, req: ['craft'], fx: { wealth: 0.06, storage: 0.1, trade: 0.1 }, desc: '높은 온도의 가마: 재화 +6%, 저장 +10%, 교역 +10% (조건: 수공업 시설)' },
  { id: 'smelt', br: 'prod', name: '제련 기술', stage: 3, cost: 48, req: ['iron', 'craft'], fx: { ironMul: 1.0, atk: 0.05 }, desc: '철 생산 2배, 공격 +5%, 제련 시설 해금' },
  { id: 'weapons', br: 'mil', name: '무기 제작', stage: 0, cost: 16, req: ['bronze'], fx: { atk: 0.1 }, desc: '공격력 +10%, 궁병 해금' },
  { id: 'fort', br: 'mil', name: '방어 시설', stage: 1, cost: 22, req: [], fx: { wallMul: 0.5, garrison: 0.3, wallMax: 2 }, desc: '방어 시설 효과 +50%·최대 4단계, 수비대 +30%' },
  { id: 'org', br: 'mil', name: '군사 조직', stage: 2, cost: 34, req: ['weapons'], fx: { upkeep: -0.25, move: 1, levy: 0.03 }, desc: '군 유지비 -25%, 이동력 +1, 동원 한도 +3%p' },
  { id: 'masonry', br: 'mil', name: '토목과 축성', stage: 2, cost: 30, req: ['fort'], fx: { wallMax: 1, wallMul: 0.25, buildCost: 0.1 }, desc: '돌로 쌓은 성과 둑: 방어 시설 최대 +1단계·효과 +25%, 공사비 −10% (조건: 석재 20)' },
  { id: 'drill', br: 'mil', name: '군사 훈련', stage: 3, cost: 46, req: ['org'], fx: { morale: 15, def: 0.1 }, desc: '사기 상한·회복 +15, 방어 +10%, 기병 해금' },
  { id: 'village', br: 'soc', name: '취락 조직', stage: 0, cost: 14, req: [], fx: { growth: 0.25, labor: 0.1 }, desc: '인구 증가 +25%, 노동력 +10%, 취락 확장 해금' },
  { id: 'rite', br: 'soc', name: '제사 체계', stage: 1, cost: 22, req: ['village'], fx: { stab: 5, infl: 0.1 }, desc: '안정도 +5, 영향력 +10%, 제단 해금' },
  { id: 'authority', br: 'soc', name: '정치적 권위', stage: 1, cost: 26, req: ['village'], fx: { infl: 0.2, stab: 3, adminCap: 1 }, desc: '영향력 +20%, 안정도 +3, 직접 지배 한도 +1' },
  { id: 'writing', br: 'soc', name: '문자 수용', stage: 2, cost: 30, req: ['authority'], fx: { rp: 0.1, adminCap: 1 }, desc: '한자를 빌려 적는다: 연구 +10%, 직접 지배 한도 +1, 성문법·양전의 바탕 (조건: 외래 문물 25 또는 문자를 아는 세력과 교류) [기록: 다호리 붓]' },
  { id: 'records', br: 'soc', name: '기록과 호적', stage: 3, cost: 40, req: ['writing'], fx: { tax: 0.08, integ: 0.2, levy: 0.01 }, desc: '사람과 땅을 장부에 올린다: 세금 +8%, 통합 +20%, 동원 +1%p, 정책 슬롯 +1 (조건: 직할 인구 12,000)' },
  { id: 'admin', br: 'soc', name: '행정 체계', stage: 3, cost: 46, req: ['authority'], fx: { adminCap: 3, integ: 0.6 }, desc: '직접 지배 한도 +3, 통합 속도 +60%' },
  { id: 'route', br: 'trade', name: '교역로 개척', stage: 0, cost: 15, req: [], fx: { trade: 0.25 }, desc: '교역 수입 +25%, 도로 해금' },
  { id: 'market', br: 'trade', name: '시장 형성', stage: 1, cost: 22, req: ['route'], fx: { wealth: 0.1 }, desc: '재화 +10%, 시장 해금' },
  { id: 'cart', br: 'trade', name: '수레와 우마', stage: 1, cost: 24, req: ['route', 'bronze'], fx: { trade: 0.15, range: 0.5 }, desc: '소와 말이 끄는 수레: 교역 +15%, 보급 거리 +0.5' },
  { id: 'ship', br: 'trade', name: '배와 포구', stage: 1, cost: 24, req: ['route'], fx: { trade: 0.2 }, desc: '바닷길 교역: 교역 +20%, 포구 해금 (조건: 바닷가 취락)' },
  { id: 'tradeTech', br: 'trade', name: '교역 기술', stage: 2, cost: 34, req: ['market'], fx: { trade: 0.5, infl: 0.1 }, desc: '교역 수입 +50%, 영향력 +10%' },
  { id: 'extRes', br: 'trade', name: '외부 자원 확보', stage: 3, cost: 44, req: ['tradeTech'], fx: { ironFlat: 2, wealth: 0.1 }, desc: '철 +2/년, 재화 +10%' },
  // ── 지역 기술: 지역·문화 조건이 붙는다 (조건은 civ.js TECH_COND, 근거는 docs/RESEARCH_north.md). 배울 때만 조건을 보고 잃는 조건은 두지 않는다 ──
  { id: 'maekBow', br: 'mil', region: true, name: '맥궁', stage: 1, cost: 24, req: ['weapons'], fx: { arc: 0.25 }, desc: '맥(貊) 사람들의 단단하고 멀리 나가는 활: 궁병 전투력 +25% (조건: 맥 문화 20% 이상 또는 맥 문화 세력과 교류) [기록: 소수맥에서 좋은 활이 난다]' },
  { id: 'horse', br: 'mil', region: true, name: '말갖춤과 기마', stage: 1, cost: 26, req: ['bronze'], fx: { cav: 0.3 }, desc: '말을 부리는 굴레·재갈과 말 타는 법: 기병 전투력 +30% (조건: 북방(냉량·한랭) 칸을 다스리고 초지 15% 이상) [고고]' },
  { id: 'sanseong', br: 'mil', region: true, name: '산성 축조', stage: 2, cost: 32, req: ['masonry'], fx: { defRough: 0.2, garrison: 0.1 }, desc: '험한 산을 성벽 삼아 돌로 쌓는다: 구릉·산악·삼림·습지에서 방어 +20%, 수비대 +10% (조건: 험지 칸이 직할의 40% 이상·2곳 이상) [고고: 고구려 산성]' },
  { id: 'ondol', br: 'soc', region: true, name: '쪽구들', stage: 0, cost: 16, req: ['village'], fx: { coldAdapt: 0.5 }, desc: '방 한쪽에 고래를 놓고 불을 땐다: 냉량·한랭 땅의 인구 증가 손해와 겨울 원정의 보급 소모 증가를 절반으로 (조건: 냉량·한랭 기후 칸) [고고]' },
  { id: 'salt', br: 'prod', region: true, name: '어염', stage: 0, cost: 16, req: [], fx: { food: 0.04, wealth: 0.05 }, desc: '물고기를 말리고 바닷물로 소금을 굽는다: 식량 +4%, 재화 +5% (조건: 해안 칸) [기록: 옥저가 고구려에 어염을 바쳤다]' },
  { id: 'lacquer', br: 'prod', region: true, name: '칠기와 비단', stage: 2, cost: 30, req: ['craft'], fx: { wealth: 0.08, infl: 0.05 }, desc: '낙랑에서 들어온 옻칠 그릇과 비단을 다루고 흉내 낸다: 재화 +8%, 영향력 +5%, 외래 문물 +8 (조건: 낙랑과 교역·인수, 또는 이 기술을 아는 세력과 교역) [고고: 낙랑 고분 출토품]' },
  // 향후 확장
  { id: 'buddhism', br: 'soc', name: '불교 수용', stage: 6, cost: 70, req: ['admin'], fx: { stab: 5 }, desc: '고대 왕국 이후 (향후 확장)', future: true },
];

// 역사적 국가명 조건 (직접 지배 + 복속 취락 기준)
const HISTORIC_STATES = [
  { name: '신라', core: ['gyeongju'], area: ['gyeongju', 'yeongcheon', 'pohang', 'ulsan', 'daegu', 'cheongdo', 'miryang', 'yangsan', 'yeongdeok', 'uiseong'], need: 5, color: '#2f6f4f', sym: '新', desc: '경주(사로국)를 직접 지배하고 진한 지역 5곳 이상 통합' },
  { name: '가야', coreAny: ['gimhae', 'goryeong'], area: ['gimhae', 'haman', 'goryeong', 'changwon', 'hapcheon', 'goseong', 'jinju', 'geochang', 'changnyeong', 'busan'], need: 5, color: '#3a5a8c', sym: '加', desc: '김해 또는 고령을 직접 지배하고 변한·가야 지역 5곳 이상 통합' },
  { name: '백제', core: ['hanam'], area: ['hanam', 'incheon', 'suwon', 'paju', 'yangpyeong', 'cheonan', 'cheongju', 'gongju', 'buyeo', 'daejeon', 'iksan', 'seosan'], need: 5, color: '#8c3a3a', sym: '百', desc: '하남(위례)을 직접 지배하고 한강·마한 지역 5곳 이상 통합' },
  { name: '고구려', coreAny: ['kanggye', 'pyongyang', 'huanren', 'jian', 'tonghua'], area: ['huanren', 'jian', 'xinbin', 'tonghua', 'meihekou', 'xianping', 'fushun', 'kanggye', 'pyongyang', 'uiju', 'anju', 'hamhung', 'wonsan', 'hyesan', 'sariwon'], need: 5, color: '#5a3a7a', sym: '高', desc: '졸본·국내·비류·강계·평양 가운데 한 곳을 직접 지배하고 북방 지역 5곳 이상 통합 (혼강 골짜기만으로도 가능)' },
];

const FLAG_COLORS = ['#b8322a', '#2f6f4f', '#3a5a8c', '#5a3a7a', '#c08a1e', '#222222', '#f2efe6', '#2a7f8f'];
const FLAG_SYMBOLS = ['☀', '☽', '✦', '◆', '▲', '鳥', '龍', '山', '火', '新', '加', '百', '高'];
const NAME_A = ['을', '명', '부', '고', '우', '연', '해', '소', '달', '마', '가', '비', '진', '혁', '무', '석', '거', '이', '탈', '구'];
const NAME_B = ['지', '두', '로', '루', '개', '리', '미', '소', '발', '근', '수', '태', '방', '하', '손', '해', '부', '라'];

// ── 지역(프로빈스): 산줄기·수계·바다 같은 자연 경계로 묶은 칸 묶음 ──
// 소유 단위가 아니다. 세력은 지금처럼 칸을 다스리고, 한 지역을 여러 세력이 나눠 가질 수 있다.
// 자동 묶음(자연 결합도) 초안을 손으로 고친 고정 데이터. 칸마다 정확히 한 지역에 속한다.
// kind: plain 평야 · basin 분지 · coast 해안 · upland 산간 · island 섬
const PROVINCES = [
  { id: 'p_nakdong_low', name: '낙동강 하류 평야', kind: 'plain', cells: ['miryang', 'cheongdo', 'changnyeong', 'gimhae', 'yangsan', 'busan'] },
  { id: 'p_namgang', name: '남강·마산만', kind: 'coast', cells: ['jinju', 'haman', 'changwon', 'goseong'] },
  { id: 'p_gaya', name: '가야산·황강 산간', kind: 'upland', cells: ['goryeong', 'hapcheon', 'geochang', 'w_gaya', 'w_deogyu'] },
  { id: 'p_geumho', name: '금호강 분지', kind: 'basin', cells: ['daegu', 'yeongcheon', 'seongju'] },
  { id: 'p_sangju', name: '낙동강 상류 들', kind: 'plain', cells: ['sangju', 'gimcheon'] },
  { id: 'p_andong', name: '안동 분지·태백 산록', kind: 'basin', cells: ['andong', 'uiseong', 'yeongju', 'w_taebaek', 'w_juwang'] },
  { id: 'p_hyeongsan', name: '형산강·동해 남안', kind: 'coast', cells: ['gyeongju', 'ulsan', 'pohang', 'yeongdeok', 'w_gaji'] },
  { id: 'p_mangyeong', name: '만경·동진 평야', kind: 'plain', cells: ['iksan', 'jeonju', 'jeongeup'] },
  { id: 'p_yeongsan', name: '영산강 유역', kind: 'plain', cells: ['gwangju', 'naju', 'haenam', 'w_yeongsan'] },
  { id: 'p_seomjin', name: '섬진강·노령 산간', kind: 'upland', cells: ['namwon', 'suncheon', 'w_jiri', 'w_noryeong'] },
  { id: 'p_tamna', name: '탐라', kind: 'island', cells: ['jeju'] },
  { id: 'p_naepo', name: '아산만·내포', kind: 'coast', cells: ['cheonan', 'seosan', 'w_asan'] },
  { id: 'p_geum', name: '금강 중류', kind: 'plain', cells: ['gongju', 'buyeo', 'daejeon', 'cheongju', 'w_songni'] },
  { id: 'p_han_low', name: '한강 하류', kind: 'plain', cells: ['hanam', 'incheon', 'suwon'] },
  { id: 'p_namhan', name: '남한강 상류', kind: 'upland', cells: ['chungju', 'wonju', 'yangpyeong', 'w_sobaek'] },
  { id: 'p_bukhan', name: '북한강 산간', kind: 'basin', cells: ['chuncheon', 'w_hwacheon', 'w_seorak'] },
  { id: 'p_yeongdong', name: '영동 해안', kind: 'coast', cells: ['gangneung', 'samcheok', 'w_odae'] },
  { id: 'p_imjin', name: '임진·예성강', kind: 'plain', cells: ['paju', 'kaesong', 'cheorwon', 'w_masik'] },
  { id: 'p_daedong', name: '대동강·재령 평야', kind: 'plain', cells: ['pyongyang', 'sariwon', 'haeju', 'w_myeorak'] },
  { id: 'p_chongchon', name: '청천강·묘향 산간', kind: 'upland', cells: ['anju', 'w_myohyang', 'w_nangnim'] },
  { id: 'p_amnok', name: '압록강 유역', kind: 'upland', cells: ['uiju', 'kanggye', 'w_amnok'] },
  { id: 'p_wonsan', name: '원산만·금강 산록', kind: 'coast', cells: ['wonsan', 'w_geumgang'] },
  { id: 'p_hamhung', name: '함흥 평야', kind: 'plain', cells: ['hamhung', 'bukcheong'] },
  { id: 'p_gaema', name: '개마고원', kind: 'upland', cells: ['hyesan', 'w_gaema', 'w_baekdu'] },
  { id: 'p_gwanbuk', name: '관북 해안·두만강', kind: 'coast', cells: ['chongjin', 'w_chilbo', 'w_musan', 'w_hoeryong'] },
  { id: 'p_hun_amnok', name: '혼강·압록 중류', kind: 'upland', cells: ['huanren', 'jian', 'xinbin', 'tonghua', 'w_changbai'] },
  { id: 'p_huifa', name: '휘발하·용강 산지', kind: 'basin', cells: ['meihekou', 'w_longgang', 'w_hada'] },
  { id: 'p_songhua', name: '송화강 상류', kind: 'plain', cells: ['jilin', 'shulan', 'nongan'] },
  { id: 'p_mudan', name: '목단강 상류 삼림', kind: 'upland', cells: ['dunhua', 'w_zhang'] },
  { id: 'p_liaodong', name: '요동', kind: 'plain', cells: ['liaoyang', 'fushun', 'xianping'] },
  { id: 'p_liaoup', name: '요하 상류', kind: 'plain', cells: ['kaiyuan'] },
];
const PROVINCE_KINDS = { plain: '평야', basin: '분지', coast: '해안', upland: '산간', island: '섬' };
