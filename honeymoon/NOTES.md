# 신혼여행 앱

`hodu-ho.me/honeymoon/`. 2026-12-17 ~ 12-24 스페인 신혼여행(바르셀로나·그라나다·마드리드)의 일정, 예약, 짐 맡기기, 준비 체크리스트를 보여 주는 보기 전용 모바일 웹앱이다. 데이터 원본은 구글 시트이고 앱은 읽기만 한다(로그인 없음, 편집은 구글 시트 앱에서). 청첩장·시빅과 같은 레포에 있지만 코드·스타일은 공유하지 않는 독립 페이지다. 빌드 없음.

## 파일

| 파일 | 역할 |
| --- | --- |
| `data.js` | 데이터 최초 원본이자 시트를 못 읽을 때의 대체본. `window.HONEYMOON_DATA` |
| `NOTES.md` | 이 문서 |

## 운영 방식

- 공개 주소이므로 예약번호·바우처·결제정보·예약자 이름은 데이터에 넣지 않는다. 예약마다 예약처 이름(`vendor`)과 예약 없는 일반 홈페이지 주소(`vendorUrl`)만 둔다.
- 장소를 탭하면 구글맵이 열린다: `https://www.google.com/maps/search/?api=1&query=<mapQuery>`.
- `data.js`는 `window.HONEYMOON_DATA = { ... };` 한 문장이고 `{ ... }`는 엄격한 JSON이다(키 큰따옴표, 끝 쉼표·주석 없음). Apps Script가 `=`와 마지막 `;` 사이를 `JSON.parse`해서 시트를 채운다.
- 도시별 체류 기간 같은 'AI 제안 요약'은 넣지 않는다.

## 구글 시트 연동

### 동작

- 데이터 원본은 구글 시트이고 앱은 읽기만 한다. 로그인·편집 모드·쓰기 엔드포인트가 없다. 수정은 구글 시트 앱에서 직접 한다.
- `load.js`(`HoneymoonLoad(render)`): ① `localStorage`의 `honeymoon:data`가 있으면 그것으로, 없으면 `data.js`(`HONEYMOON_DATA`)로 즉시 `render(data)`. ② `config.js`의 `api`가 있으면 `?action=get`을 받아 내용이 다르면 저장값을 갱신하고 `render(data, {fresh: true})`. ③ 실패하면 기존 데이터를 그대로 두고 `render(data, {offline: true})`. 저장값이 깨졌거나 모양이 틀린 응답은 버린다. `api`가 비어 있으면 `data.js`만 쓴다.
- 로드 순서는 `data.js → config.js → load.js → script.js`.
- 웹앱 `doGet`(`?action=get`)은 `data.js`와 같은 모양의 JSON 전체를 준다. 웹앱 주소가 공개 레포에 있으므로 예약번호 같은 민감정보는 시트에 넣지 않는다.

### 시트 구성

| 탭 | 내용 |
| --- | --- |
| 설정 | `항목`·`값` 두 열. 제목, 시작일, 종료일 |
| 날짜, 일정, 예약, 장소, 체크리스트 | 한 행이 한 항목. 일정·예약·장소 탭에는 `위도`·`경도` 열이 있고(문자열, 없으면 빈 칸), 서식을 일반 텍스트로 고정해 소수점이 잘리지 않게 한다. 손으로 숫자를 넣어도 문자열로 읽는다. 첫 행은 한글 머리글이고 `id` 열만 영문. 머리글 이름으로 열을 찾아서 열 순서를 바꿔도 된다 |

- 체크리스트의 완료 칸은 체크박스, 예약의 종류 칸(`flight`/`train`/`hotel`/`ticket`/`tour`)은 드롭다운이다.
- 텍스트 칸은 서식을 "일반 텍스트"로 고정해서 `08:35`나 `2026-12-17`이 날짜·시각으로 바뀌지 않는다.
- 손으로 넣은 날짜·시각 셀(Date)은 시트의 시간대로 `yyyy-MM-dd`·`HH:mm`으로 바꿔 읽는다. Date 판별은 `Object.prototype.toString`을 쓴다. `8:35`처럼 쓴 문자열 시각은 `08:35`로 맞춘다.
- 빈 행은 건너뛴다. `id`가 비어 있으면 내용으로 만든 임시 id를 붙인다(`날짜`·`설정`은 id 없음).

### 설치 순서 (처음 한 번)

1. 새 구글 시트를 만든다.
2. 확장 프로그램 › Apps Script를 열고 `apps-script.gs` 내용을 붙여 넣어 저장한다.
3. `setup` 함수를 한 번 실행한다(권한 승인 필요). 탭·머리글·서식·체크박스·드롭다운이 만들어진다.
4. 배포 › 새 배포 › 웹 앱. 실행 사용자는 "나", 액세스 권한은 "모든 사용자". 나온 주소(`.../exec`)를 복사한다.
5. 그 주소를 `config.js`의 `api`에 넣고 푸시한다.
6. `data.js`가 `hodu-ho.me`에 배포된 것을 확인한 뒤 `seed` 함수를 실행한다. 배포된 `data.js`를 받아 빈 탭만 채운다(내용이 있는 탭은 덮어쓰지 않는다).

- 코드를 고친 뒤에는 배포 관리 › 편집 › 버전 "새 버전"으로 올린다. "새 배포"는 주소가 바뀌어 `config.js`가 깨진다.
- 시트를 고치면 앱은 다음에 열 때(저장값을 먼저 그린 뒤) 반영한다. 웹앱은 콜드 스타트로 첫 응답이 1~3초 걸릴 수 있다.

### 검증

- Apps Script는 시트·변환 서비스를 흉내 낸 가짜 환경(Node)에서 확인했다: `setup` → `seed`(data.js 형식) → `doGet` 왕복에서 값이 같고, 이미 채운 탭은 덮어쓰지 않으며, 손으로 넣은 Date·시각 셀, 문자열 시각, id 없는 행, 빈 행이 의도대로 읽힌다.
- `load.js`는 가짜 `localStorage`·`fetch`로 data.js만 / 저장값 우선 / 저장값 깨짐 / 새 값으로 갱신 / 네트워크 실패 / 잘못된 응답을 확인했다.
- 실제 배포 후 확인할 것: 웹앱 주소로 `?action=get`이 JSON으로 오는지, 시간대(Asia/Seoul)와 손으로 넣은 시각이 맞는지.

## 화면

### 파일

`index.html`(껍데기·하단 탭), `style.css`, `script.js`(단일 IIFE), `daymap.js`(하루 지도 배치·마커), `routes.js`(구간 실제 경로, 없어도 동작), `weather.js`(날씨 요청·캐시·표시). 디자인은 `STYLE-GUIDE.md`. 시안은 `_drafts/`에 남겨 둔다(v2/c가 채택안).

### 구성

- 탭은 해시(`#today` `#plan` `#book` `#pack`). `?now=YYYY-MM-DDTHH:MM`(마드리드 시각)으로 현재 시각을 고정하고, `?day=YYYY-MM-DD`로 일정 날짜를 고른다.
- `HoneymoonLoad(render)`가 render를 여러 번 불러도 탭·날짜·스크롤을 유지한다. 오프라인이면 상단에 안내 줄.
- 현재 시각은 `Europe/Madrid` 기준. 한국 시각 예외 두 가지는 8시간(`KST`)을 빼서 비교한다: 출국 항공편(`type=flight`, `from=인천`)의 `time`, `mapQuery`에 Incheon이 든 일정. 단계는 출국 전 / 여행 중(출국 시각 ~ 마지막 일정 시작) / 종료 후.

### 오늘

출국 전엔 D-카운트와 첫 일정·첫 숙소, 여행 중엔 지금·다음 일정과 오늘 지도, 종료 후엔 인사 한 줄.

### 일정

- 날짜 띠 → 날짜 제목 → 도시별 구역(제목 + SVG 약도 + 일정 행). 도시가 바뀌는 날은 구간 띠(항공·열차 시각)로 나누고 환승 행은 새 도시 쪽 첫 행이다.
- 약도는 일정 좌표만으로 그린다. 도시 중심 3개(바르셀로나·그라나다·마드리드)만 코드에 상수로 있다. 도시 중심에서 8km 넘는 점은 가장자리에 점선·방향·거리로, 60km 넘는 점(인천)은 그리지 않는다.
- 시작점은 전날 밤 숙소(예약 `hotel`의 `date ≤ 전날 < endDate`)를 "출발" 사각형으로 둔다. 그날 일정 점과 같은 자리면 약도에서 합쳐 `출발·N 이름` 라벨로 달고(목록 출발 줄은 그대로), 1일차는 없다.
- 이름 배치·겹침 처리·거리 표기 규칙은 `STYLE-GUIDE.md`의 약도 규칙.
- 스크롤하면 보이는 행과 지도 번호가 함께 강조되고, 번호 원이나 행을 누르면 서로 선택된다. `bookingId`가 있는 행은 "예약 ›"로 예약 카드로 이동해 깜빡이고 뒤로 가기로 돌아온다.

### 예약

종류별 목록. 업체 링크(예약 사이트)는 밑줄 글자. 예약번호는 넣지 않는다.

### 짐

장소 목록(지도 링크)과 읽기 전용 체크리스트.

### 이동 표시

- 구간 줄(`.leg`)은 `schedule[].mode`(walk·taxi·train·flight, 앞 지점 → 이 지점 수단)로 아이콘을 고른다. 값이 없으면 직선 아이콘. 한 구간의 수단은 그 구간을 시작하는 점의 첫 일정 행의 `mode`.
- 지도에 그려지는 구간(양 끝이 모두 시내 점)은 ink 아이콘과 선 표본, 안 그려지는 구간(공항·시내 밖 점이 낀 구간)은 dim 아이콘, 위아래 점선, `· 지도 밖`.
- 지도 선은 `routes.js`(`window.HONEYMOON_ROUTES["lat,lng|lat,lng"] = {walk, car}`)의 경로를 쓴다. walk면 `walk`, taxi면 `car`. 키는 소수 다섯째 자리로 맞춰 찾고, 반대 방향 키만 있으면 뒤집어 쓴다. 경로가 없거나 train·flight·수단 불명이면 직선 점선. 거리도 경로가 있으면 경로 길이(`도보 1.2km`), 없으면 `직선 …`. SVG 약도도 같은 규칙.
- 지도 위 선 가운데에는 수단 아이콘을 넣지 않았다(번호·이름과 겹침).
- 수단 아이콘 출처: Lucide(lucide-static v1.91.0, ISC), `script.js`의 `ICONS`에 인라인. 라이선스 원문은 `vendor/lucide.LICENSE`.

### 벡터 지도(약도 자리)

- 일정·오늘 탭의 약도 자리(`.mv`)에 먼저 SVG 약도를 두고, `daymap.js`가 MapLibre 지도를 만들어 준비되면(load) 지도로 바꿔 보인다. 지도를 못 만들면(WebGL 없음, 스타일·타일 읽기 실패) SVG 약도가 그대로 남는다. SVG 코드와 `geo.js`는 폴백으로 유지한다.
- 라이브러리(`vendor/`)와 `map/map.js`는 첫 지도를 만들 때 동적으로 읽는다. 첫 화면은 이를 기다리지 않는다.
- 도시는 그날 점이 속한 도시 중심(SVG와 같은 3개)으로 고른다. 점·선·시작점·출발 합치기·도시 밖 점(8km 넘으면 지도에서 빼고 가장자리 상자 `BCN 공항 ↙ 13km`)·인천 제외는 SVG의 `build`/`layoutP` 결과를 그대로 쓴다. 지도 범위는 도시별 bbox(`map/…` 타일 범위와 같은 값, `daymap.js`의 `BOX`)를 `maxBounds`로 걸고, 지도 박스 크기에 맞춰 그 범위를 꽉 채우는 최소 줌을 계산해(`setMinZoom`, 박스 크기가 바뀌면 다시) 어떤 축소·이동에서도 범위 밖이 보이지 않는다. 일정 점은 bbox 가장자리에서 모두 1.8km 이상 안쪽이다.
- 번호 원은 화면 좌표에서 서로 8px 이상 떨어지게 밀어내고(실제 위치는 작은 점과 가는 선), 이름은 SVG와 같은 규칙(원에서 5px, 8방향, 전체→136px→76px 순 줄임)으로 줌이 바뀔 때마다 다시 배치한다. 이름을 누르면 구글맵 링크가 열리고, 번호 원을 누르면 해당 일정 행으로 이동한다(행에 구글맵 링크).
- 손가락 한 개 드래그는 페이지 스크롤, 두 손가락은 지도 이동·확대(`cooperativeGestures`, 안내 문구 한국어). 확대·축소 버튼 44px.
- 지도 색은 `scripts/honeymoon-map-style.mjs`의 `recolor`가 `style.json`에 적용한다(기존 파일에는 `--recolor map/style.json`). POI·번지·동네·국가 라벨과 경계선은 뺐다.
- 앱 진입 때 서비스 워커를 등록하고 세 도시 지도를 자동으로 받는다(와이파이 여부와 상관없음, 합계 약 10MB). 저장 상태는 오늘·일정 탭 맨 아래 작은 한 줄(`지도 저장 중 n/3` · `지도 저장됨` · `지도 저장 안 됨`). 못 받았으면 다음 진입 때 다시 받는다.

### 약도 지형 (SVG 폴백)

`geo.js`(`window.HONEYMOON_GEO`)를 `script.js` 앞에서 읽어 약도 점·선 아래에 바다·녹지·호수·큰길·강을 그린다(진하기 한 가지로 고정, 동네 이름 `labels`는 그리지 않고 데이터만 둔다). 도시는 약도의 도시(바르셀로나·그라나다·마드리드)로 정하고, 데이터가 없으면 지형 없이 그린다. 오른쪽 아래 `© OpenStreetMap` 표기가 붙는다. 값은 `STYLE-GUIDE.md` 약도 지형 배경 절.

### 바로 쓰는 스페인어

`phrases.js`의 `window.HONEYMOON_PHRASES`(`group, es, ko, meaning, lang?`)를 앱에 고정해 둔다. 하단 탭 바 오른쪽 끝 `Hola` 칸이 시트를 열고, 줄을 누르면 `speechSynthesis`로 읽는다(`es-ES`, 카탈루냐어 줄은 `ca-ES` 음성이 있으면 그것, 없으면 `es-ES`). 음성 API가 없으면 글자만 보인다. `크게`는 전체 화면 보기. 시트·크게 보기는 history 항목을 하나씩 쌓아 뒤로 가기로 닫힌다. 규칙은 `STYLE-GUIDE.md` 레이어 절.

### 확인한 것

Playwright `file://`(SVG 약도), 375·420px, 높이 812px. 1~8일차 약도의 번호·이름·상자 겹침 0, 본문 글자 15px 미만 0, 가로 넘침 0. 오늘 탭 5상태(D-3, 출국 당일, `12-18T08:40`, `12-24T07:00`, 종료 후)·탭 이동·날짜 이동·예약 점프와 뒤로 가기·스크롤 연동·오프라인 재렌더 유지, JS 오류 없음.

벡터 지도: `localhost:1217`, 375·420px, 12/18·12/19·12/21·12/22. 번호·이름·상자 겹침 0, 말줄임 0, 지도 밖으로 나간 요소 0, 오프라인 새로고침 후에도 지도와 저장 상태 유지. WebGL을 끄면 SVG 약도가 보이고 JS 오류가 없다.

## 날씨 (`weather.js`)

- API: Open-Meteo forecast(`api.open-meteo.com/v1/forecast`), 키 없음. 도시 3곳의 좌표를 한 요청에 넣고 `current`(기온·날씨 코드), `daily`(날씨 코드·최고·최저·강수 확률), `timezone=auto`, `forecast_days=16`을 받는다.
- 오늘 탭 도시는 오늘 일정 중 이미 시작한 마지막 행의 도시(없으면 첫 행), 여행 전에는 바르셀로나, 여행 후에는 표시하지 않는다. 날짜 띠는 `days[].city`를 쓰고, 세 도시가 아니면(12/24 인천) `–`.
- 캐시: `localStorage`의 `honeymoon:weather`에 받은 시각과 함께 저장한다. 1시간이 지나면 다시 받고, 실패하면 5분 뒤에 재시도하며 그동안 캐시를 쓴다. 지난 날의 예보 값은 지우지 않고 남긴다. `sw.js`는 다른 출처 요청을 건드리지 않는다.
- 라이선스: 데이터는 CC BY 4.0, 무료 API는 비상업 용도 조건. 화면에 출처 링크를 둔다. 아이콘은 Lucide(`vendor/lucide.LICENSE`).

## 데이터 구조 (`data.js`)

모든 값은 문자열이고 빈 값은 빈 문자열이다(`done`만 불리언). id는 짧은 영문 슬러그이고 컬렉션을 가리지 않고 겹치지 않는다.

- `settings`: title, start, end
- `days`: date, label(Day 1~8), title, city. city는 그날 밤 묵는 도시이고, 12/24는 귀국일이라 인천
- `schedule`: id, date, time, endTime, title, place, mapQuery, lat, lng, mode, bookingId, note
  - 시간 범위는 time·endTime. 시각이 없는 줄(`미식`, `야식`, `오전 ~ 12:00`)은 time을 비우고 문구를 title에 둔다. `저녁 |`처럼 시작 시각이 있는 줄은 time에 시작 시각을 두고 `저녁 |`을 title에 남긴다
  - place는 그 줄의 대표 장소 한 곳(이동 줄은 도착지), 장소가 없으면 비운다
  - mode는 바로 앞 지점에서 이 지점으로 올 때의 수단: walk | taxi | train | flight | 빈 값(첫 지점이거나 같은 장소라 이동 없음). 하루의 첫 지점은 전날 숙소에서 오는 수단. 항공·열차 탑승 줄은 도착지가 `place`이고 flight/train. 시트의 '이동' 열에는 도보·택시·기차·비행기로 적고 Apps Script가 영문과 오간다
  - bookingId는 그 줄과 이어지는 예약(항공·열차·호텔 체크인·입장권)
- `bookings`: id, type(flight|train|hotel|ticket|tour), title, date, endDate, time, endTime, from, to, place, mapQuery, lat, lng, vendor, vendorUrl, note
  - 항공은 endDate가 도착일(귀국편 +1). 호텔은 date가 체크인, endDate가 체크아웃
  - 항공·열차는 from·to, 호텔·입장권·투어는 place·mapQuery
- `places`: id, group(짐 보관), name, address, mapQuery, lat, lng, note. 짐 맡기기 업체
- `checklist`: id, text, done

### 좌표 (`lat`, `lng`)

- `schedule`·`bookings`·`places`의 모든 항목에 있다. 십진 도(WGS84) 문자열이고 소수 다섯째 자리다. 하루 동선 약도에서 장소 점의 위치를 잡는 용도다.
- 좌표는 `mapQuery`가 가리키는 장소의 것이다. 같은 `mapQuery`는 같은 좌표다. 이동 줄은 도착지(`place`)의 좌표다.
- 출처는 OpenStreetMap Nominatim 검색 결과다. 도시 중심 같은 어림값은 넣지 않는다. 공항·역은 터미널·역 건물 좌표이고, 거리·구역·광장(Gran Vía, Serrano 거리, 알바이신)은 OSM이 주는 대표점이라 건물처럼 정확하지 않다.
- 빈 값은 "좌표 없음"이다: `mapQuery`가 비었거나(락커 줄 `d3-checkout`·`d6-locker`, 장소 없는 줄, 앱형 업체), 출처에서 찾지 못한 경우(Stow Your Bags). 락커는 Bounce 매장이 정해지면 `place`·`mapQuery`·좌표를 함께 채운다.

### 원문과 그대로 둔 것

- 일정 문구는 원본 문서(Apple 메모)를 그대로 옮기고 마크다운 강조·공백만 정리했다.
- 굵게 쓴 티켓 줄(사그라다 파밀리아, 구엘공원, 알함브라, 프라도, 부엘링 항공 예약처)은 일정이 아니라 `bookings`로 갔다.
- 알함브라는 티켓과 투어 가이드를 따로 예약해서 예약 두 건이다. 일정의 14:00 줄은 투어에 잇는다.

## 원본 문서와 다르게 확정한 값

| 항목 | 원본 문서 | 확정 |
| --- | --- | --- |
| 부엘링 12/19 바르셀로나>그라나다 | 항공 칸 08:45~10:20 | 07:40~09:15 |
| 렌페 12/20 그라나다>마드리드 (ALVIA 02087) | 남은 예약 건 10:30 | 11:04~14:38 |

## 데이터 주의점

- 원본의 'Day 7~8'은 하루 일정이라 `days`에 Day 7(12/23)과 Day 8(12/24)로 나누고 제목은 같게 뒀다. 12/24 17:00 인천 도착은 12/24 일정이다.
- 라마로호텔 바르셀로나 예약처는 원문 "트립비토즈/트립닷컴(막날 것만)"을 첫 2박 트립비토즈, 마지막 1박 트립닷컴으로 읽었다.
- 12/19 부엘링 예약처는 마이트립이다. 시르쿨로 그란비아는 원문에 예약처가 없어 비워 뒀다.
- 마이트립 `vendorUrl`(mytrip.com)은 웹 검색으로 서비스 존재만 확인했고 원문이 가리키는 곳인지는 확정하지 못했다.

## 지형 데이터 (`geo.js`)

- 하루 동선 약도의 배경용 정적 데이터다. `window.HONEYMOON_GEO = {barcelona|granada|madrid: {...}, attribution}`. 지도 타일은 쓰지 않고, 오프라인에서도 보인다.
- 출처는 OpenStreetMap(Overpass API)이다. 라이선스는 ODbL이고, 화면 어딘가에 `attribution`("© OpenStreetMap contributors")을 표기해야 한다.
- 도시별 키: `bbox [남,서,북,동]`, `sea`·`green`·`water`(폴리곤 `[[[lat,lng],...], ...]`, 첫 링이 외곽·나머지는 구멍), `rivers`(`{name, line}`), `roads`(`{name, rank, line}`), `labels`(`{name, ko, lat, lng}`).
- `bbox`: `data.js`의 `schedule`·`bookings`·`places` 좌표 중 공항·인천(`mapQuery`에 Airport·Incheon)을 뺀 점의 범위를 짧은 변의 25%(최소 600m)만큼 사방으로 늘린 것이다.
- 레이어 기준
  - `sea`: 바르셀로나만. `natural=coastline`을 bbox 가장자리와 이어 닫는다(진행 방향 오른쪽이 바다).
  - `green`: `leisure=park`, `landuse=forest|grass|recreation_ground`, `natural=wood` 중 12ha 이상, 도시당 큰 순서로 5개까지.
  - `water`·`rivers`: `natural=water` 면 15ha 이상, 이름 있는 `waterway=river|stream` 선 중 bbox 안 길이 800m 이상.
  - `roads`: 도시 정체성 있는 큰길만 이름으로 고른다(스크립트의 `keyRoads`). 길 이름 하나에 선 하나(`line` 하나)이고 `rank`는 모두 1이다. 만드는 순서:
    1. 같은 이름의 모든 OSM 조각을 10m 간격 점으로 펼친다.
    2. 길의 주방향(가장 먼 두 끝점)을 축으로 삼아 30m 구간으로 나누고, 구간마다 가운데 절반 점의 평균 위치를 잡는다. 양방향 차도는 두 차도의 한가운데 한 점이 되고, 조각이 끊긴 곳도 이어진다.
    3. 구간 점을 순서대로 잇고, 이웃 점 사이가 250m 넘으면 사슬을 끊는다. bbox로 자른 뒤 가장 긴 사슬 하나만 남긴다.
    4. 끝에서 100m 이내로 꺾여 되돌아오는 갈고리를 자르고, 허용오차 50m로 단순화한다. 300m보다 짧은 길은 뺀다.
  - 선은 실제 길의 중심선 근처를 지나지만 단순화로 최대 50m쯤 벗어날 수 있다. 이름이 다른 구간(마드리드 Paseo del Prado와 Recoletos 사이 등)은 선이 거기서 끊긴다. 길이 크게 굽은 곳은 축 방향 구간화 때문에 모양이 무뎌진다.
  - `labels`: `place=neighbourhood|quarter|suburb` 중 스크립트에 적은 동네만. `ko`는 OSM `name:ko`가 있으면 그것, 없으면 스크립트에 적은 한글 표기다.
- 좌표는 소수 5자리, Douglas–Peucker 허용오차 40m(지형)·50m(길)다. 대략적인 모양만 필요해서 크게 잡았다.
- 재생성: Node 18 이상에서 레포 루트에 다음을 실행한다. 도시당 Overpass 요청 2번, 응답은 임시 폴더(`GEO_CACHE`로 바꿀 수 있음)에 캐시한다. 캐시를 지우면 다시 받는다.

```bash
node scripts/honeymoon-geo.mjs
node scripts/honeymoon-geo.mjs --candidates
```

- 두 번째는 동네 후보 이름을 함께 출력한다. 좌표·일정이 바뀌어 bbox가 달라지면 캐시를 지우고 다시 돌린다.

## 오프라인 지도

### 출처·라이선스

- 타일: Protomaps 기본맵 일일 빌드(`build.protomaps.com`, 2026-12-12 빌드)에서 `pmtiles extract`(go-pmtiles v1.31.2). 데이터는 © OpenStreetMap contributors(ODbL), 기본맵 스키마·스타일은 Protomaps. 표기는 지도 우하단 attribution에 들어 있다.
- 라이브러리: MapLibre GL JS 5.24.1(BSD-3), pmtiles JS 4.5.0(BSD-3). `vendor/`에 dist와 라이선스 파일을 두고 CDN은 쓰지 않는다.
- 스타일: `@protomaps/basemaps` 5.7.2의 light flavor, 라벨 언어 `es`(현지어). 글리프(Noto Sans Regular·Medium·Italic, 0-255·256-511·8192-8447)와 스프라이트(`light`)는 `protomaps/basemaps-assets`에서 가져와 `map/`에 둔다.

### 범위·크기

| 도시 | bbox (경도, 위도) | 크기 |
|---|---|---|
| barcelona | 2.128,41.361 ~ 2.217,41.433 | 4.4MB |
| granada | -3.634,37.158 ~ -3.563,37.200 | 2.8MB |
| madrid | -3.735,40.387 ~ -3.655,40.439 | 2.8MB |

- bbox는 `data.js` 시내 좌표 바깥으로 사방 약 2km. 공항·인천은 범위 밖이다.
- 최대 줌 14(합계 약 10MB). 줌 15는 합계 약 26MB라 목표(약 20MB)를 넘어 14로 했다. 14보다 확대하면 벡터라 같은 타일을 키워 그린다(거리 이름은 읽힌다).
- `map/` 전체 10MB, `vendor/` 1.1MB.

### 재생성

`scripts/honeymoon-map.sh`: go-pmtiles 내려받기 → 최신 빌드 탐색 → 도시별 extract → vendor·글리프·스프라이트 복사 → `scripts/honeymoon-map-style.mjs`로 `style.json` 생성. `MAXZOOM`, `BUILD`, `MAP_WORK` 환경변수로 조정한다. bbox는 스크립트 상단.

### 모듈

- `map/offline.js`: `HoneymoonOffline.register()`, `.status()`(도시별 저장 여부), `.prefetch([도시])`, `.onProgress(fn)`.
- `map/map.js`: `HoneymoonMap.create(el, {city, onFail})` → `.setRoute([{n,name,lat,lng}])`, `.fitTo(points)`, `.highlight(n)`, `.destroy()`. `create`의 `mapOptions`는 MapLibre `Map` 생성 옵션에 덧씌워진다(앱은 bounds·maxBounds·cooperativeGestures 등에 사용). 스타일·타일을 못 읽으면 `onFail`이 한 번 불린다.
- 데모는 `_drafts/map-demo.html`.

### 캐시 전략 (`sw.js`, 범위 `/honeymoon/`)

- 앱 파일(html·js·css·data·geo·phrases 등): network-first, 실패하면 캐시. 온라인이면 항상 최신이라 버전 쿼리가 필요 없다.
- `map/`(`offline.js`·`map.js` 제외)와 `vendor/`: cache-first.
- pmtiles는 첫 Range 요청 때 전체 파일을 받아 캐시에 넣고, 이후 Range 응답은 캐시에서 잘라 206으로 준다. 서버가 Range를 지원하지 않아도 동작한다. `prefetch()`는 세 파일을 미리 받는다.
- 서비스 워커는 첫 방문 페이지 자체를 캐시하지 못한다. 한 번 더 열어야 앱 파일이 캐시에 들어가 오프라인 새로고침이 된다.

### 주의

- Range 응답마다 캐시된 파일 전체를 메모리로 읽어 자르므로 큰 파일에서는 느려질 수 있다(현재 최대 4.4MB).
- iOS Safari는 캐시를 오래 안 쓰면 지울 수 있어 출국 전에 `prefetch()`를 한 번 더 확인하는 게 안전하다.
- 항공편은 대한항공·아시아나 통합 안내 기준으로 바꿨다: 가는 편 KE915(인천 12/17 12:00 → 바르셀로나 18:55), 오는 편 KE916(바르셀로나 12/23 20:40 → 인천 12/24 17:00). 예약 id(`bk-oz-out`, `bk-oz512`)는 일정이 참조해서 그대로 뒀다.
- 12/22 마드리드 → 바르셀로나 편은 원문의 부엘링이 아니라 이베리아 IB0417(MAD T4 출발)이다(탑승권 기준). 도착 17:10은 탑승권에 없어 원문 값을 유지한다. 예약 id `bk-vy-0722`는 일정이 참조해서 그대로 뒀다.

## 길 따라가는 경로 (`routes.js`)

- 일정 약도의 구간선을 실제 길로 그리기 위한 오프라인용 경로 데이터다. `window.HONEYMOON_ROUTES = {"<lat1>,<lng1>|<lat2>,<lng2>": {"walk": [[lng,lat],...], "car": [[lng,lat],...]}}`.
- 키는 `data.js` 좌표 문자열 그대로(`lat,lng|lat,lng`)다. 시트에서 데이터가 바뀌어 키가 없으면 앱이 직선으로 대신한다.
- 출처는 OpenStreetMap 데이터를 쓰는 공개 OSRM 서버 `routing.openstreetmap.de`(`routed-foot`, `routed-car`)이다. 키가 없다. 데이터 라이선스는 ODbL이고 표기는 "© OpenStreetMap contributors"다.
- 구간은 앱의 약도 구성과 같다. 날짜 순서로, 도시 구간마다 [전날 밤 숙소] + 일정 지점을 이은 연속 쌍이다. 같은 좌표(20m 이내) 연속은 건너뛰고, 도시 중심에서 8km 넘는 점(공항)과 도시 밖(인천)이 낀 구간은 뺀다. 같은 키는 한 번만 계산한다.
- 구간마다 도보와 차량 경로를 둘 다 계산한다. 좌표는 소수 5자리, Douglas–Peucker 허용오차 10m다.
- 재생성: 일정 좌표가 바뀌면 레포 루트에서 다음을 실행한다. 요청 사이 1.5초를 두고, 구간 수 × 2회 요청한다.

```bash
node scripts/honeymoon-routes.mjs
```
