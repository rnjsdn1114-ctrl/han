# Claude Code instructions

Follow the repository-wide rules in [AGENTS.md](AGENTS.md).

In particular, do not read or load `results/` JSON simulation outputs or inspect `docs/img/` binary assets unless the user explicitly requests it. Preserve local simulation outputs; do not delete or overwrite them during routine work.

## 읽기 규칙 (토큰 절약)

- 큰 파일(20KB 이상)은 통째로 읽지 말 것. `grep -n "function 이름\|이름(" js/*.js`로 위치를 찾고 그 함수 주변만 `sed -n 'A,Bp'`나 Read offset/limit으로 읽는다.
- README.md(50KB)와 docs/*.md는 필요한 절만 grep으로 찾아 읽는다. docs/의 PLAN_·PROMPT_ 문서는 과거 계획이라 지금 코드와 다를 수 있다.
- 테스트·시뮬 출력은 `| tail`로 끝부분만 본다. 시뮬(`tools/sim.js`)은 사용자에게 먼저 묻는다.
- 스크린샷은 꼭 필요할 때만 찍는다.

## 파일 지도 (index.html의 <script> 순서 = 로딩 순서, 빌드 없음)

규칙(헤드리스 테스트·시뮬도 이 파일들을 순서대로 합쳐 불러옴):
- `data.js` 정적 데이터(지역·기술·건물·병종) · `terrain.js` 고도장·기하 · `geo.js` 칸 나누기와 SVG 지도(MapView)
- `game.js` 상태 G·난수 rnd()·생성(newGame)·관계·파생 수치·취락/마을
- `game_army.js` 군대 편성·이동 경로·징병·점령·세력 소멸 · `game_faction.js` 세력 집계·로그·안정도·정책·건설
- `game_diplo.js` 취락 통합·외교·전쟁 선포·정치 단계·기술 연구 · `game_turn.js` endTurn과 각 단계·개척·유력 취락·저장
- `war.js` 지휘관 · `war_battle.js` 전투 계산(battle) · `war_fight.js` 여러 계절 전투·후퇴·조우/ZOC · `war_orders.js` 작전 위임(명령·commandThink) · `war_move.js` 계절 이동
- `supply.js` 토지·보급 · `command.js` 작전 판단·지휘 · `nature.js`·`province.js`
- `civ.js` 문화·법·정책·종교 · `dynasty.js` 결속·우두머리·BAL 스위치 · `techkeep.js` 기술 상실 · `economy.js`
- `chronicle.js` 한 해 결산 · `annals.js` 연대기 · `polity.js` 정치체 형성 · `society.js` 사회의 요구
- `ai.js` AI·사건 · `inst.js` 기술 들여오는 길 · `techciv.js` 기술과 나라 성격 · `links.js` 네 축 고리(LINKS, docs/DESIGN_tree_links.md) · `transport.js` 교통망: 길 등급·물길·도읍까지 닿는 비용(capDist 대체, docs/DESIGN_transport.md) · `north.js` 낙랑·만주
- `natborder.js` 자연국경 · `aftermath.js` 전쟁 여파·신앙 · `battlefx.js` 포위·결단 카드·전투 장면 · `wargoal.js` 전쟁 목적·전쟁 점수·강화 조건 · `auto.js` 위임 규칙

화면 전용(테스트에서 제외):
- `pixelmap_base.js` 그림 지도 바탕(잡음·팔레트·스프라이트·정적 층) · `pixelmap.js` 그림 지도 칠하기·전쟁의 흔적·바깥 연결 · `ui.js` UI 객체 상태·시작·클릭·명령·턴 재생 · `ui_dialogs.js` 전투 결과·안정도·국가 선포 창
- `ui_map.js` 상단바·지도 색·한 해 카드·지도 덧그림·군대 깃발 · `ui_panels.js` 좌우·하단 패널과 탭(tab_*)
- `ui_warmap.js` 지도 위의 전쟁: 계절 진군로·전선·보급선·포위망·적의 노림수·전쟁의 흔적 ('전쟁' 지도 보기)
- `ui_wargoal.js` 외교 탭의 전쟁 목적 고르기·강화 협상판(WGUI)
- `techview.js` 기술 방식 보기 · `autoview.js` 위임 탭 · `viz.js` 계통도 공용 · `viz_tech.js` 기술 계통도 · `viz_civ.js` 문명 계통도 · `viz_map.js` 지도 장치·화면 잇기(UI 메서드를 감쌈, 맨 뒤) · `annalsview.js` 연대기 보기

테스트: `node tools/test_annals.js`, `test_geo.js`, `test_north.js`, `test_techciv.js`, `test_links.js`, `test_transport.js`, `test_warlord.js`, `test_siege.js`, `test_wargoal.js` (모두 1분 안쪽).
새 js 파일을 넣으면 index.html에 추가하고, 화면 전용이면 `ui_`·`viz_`·`pixelmap_` 접두어를 붙이거나 tools의 제외 목록에 넣는다.
