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

`index.html`(껍데기·하단 탭), `style.css`, `script.js`(단일 IIFE). 디자인은 `STYLE-GUIDE.md`. 시안은 `_drafts/`에 남겨 둔다(v2/c가 채택안).

배포할 때 바뀐 파일이 있으면 `index.html`의 v 값(`?v=`)을 올린다(날짜+영문 한 글자).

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

### 약도 지형

`geo.js`(`window.HONEYMOON_GEO`)를 `script.js` 앞에서 읽어 약도 점·선 아래에 바다·녹지·호수·큰길·강을 그린다(진하기 한 가지로 고정, 동네 이름 `labels`는 그리지 않고 데이터만 둔다). 도시는 약도의 도시(바르셀로나·그라나다·마드리드)로 정하고, 데이터가 없으면 지형 없이 그린다. 오른쪽 아래 `© OpenStreetMap` 표기가 붙는다. 값은 `STYLE-GUIDE.md` 약도 지형 배경 절.

### 바로 쓰는 스페인어

`phrases.js`의 `window.HONEYMOON_PHRASES`(`group, es, ko, meaning, lang?`)를 앱에 고정해 둔다. 하단 탭 바 오른쪽 끝 `Hola` 칸이 시트를 열고, 줄을 누르면 `speechSynthesis`로 읽는다(`es-ES`, 카탈루냐어 줄은 `ca-ES` 음성이 있으면 그것, 없으면 `es-ES`). 음성 API가 없으면 글자만 보인다. `크게`는 전체 화면 보기. 시트·크게 보기는 history 항목을 하나씩 쌓아 뒤로 가기로 닫힌다. 규칙은 `STYLE-GUIDE.md` 레이어 절.

### 확인한 것

Playwright `file://`, 375·420px, 높이 812px. 1~8일차 약도의 번호·이름·상자 겹침 0, 본문 글자 15px 미만 0, 가로 넘침 0. 오늘 탭 5상태(D-3, 출국 당일, `12-18T08:40`, `12-24T07:00`, 종료 후)·탭 이동·날짜 이동·예약 점프와 뒤로 가기·스크롤 연동·오프라인 재렌더 유지, JS 오류 없음.

## 데이터 구조 (`data.js`)

모든 값은 문자열이고 빈 값은 빈 문자열이다(`done`만 불리언). id는 짧은 영문 슬러그이고 컬렉션을 가리지 않고 겹치지 않는다.

- `settings`: title, start, end
- `days`: date, label(Day 1~8), title, city. city는 그날 밤 묵는 도시이고, 12/24는 귀국일이라 인천
- `schedule`: id, date, time, endTime, title, place, mapQuery, lat, lng, bookingId, note
  - 시간 범위는 time·endTime. 시각이 없는 줄(`미식`, `야식`, `오전 ~ 12:00`)은 time을 비우고 문구를 title에 둔다. `저녁 |`처럼 시작 시각이 있는 줄은 time에 시작 시각을 두고 `저녁 |`을 title에 남긴다
  - place는 그 줄의 대표 장소 한 곳(이동 줄은 도착지), 장소가 없으면 비운다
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

- 원본의 'Day 7~8'은 하루 일정이라 `days`에 Day 7(12/23)과 Day 8(12/24)로 나누고 제목은 같게 뒀다. 12/24 16:05 인천 도착은 12/24 일정이다.
- 라마로호텔 바르셀로나 예약처는 원문 "트립비토즈/트립닷컴(막날 것만)"을 첫 2박 트립비토즈, 마지막 1박 트립닷컴으로 읽었다.
- 12/19 부엘링 예약처는 마이트립, 12/22 부엘링은 부엘링(원문에 예약처 표기가 없어 항공사로 둠). 시르쿨로 그란비아는 원문에 예약처가 없어 비워 뒀다.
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
    1. 같은 이름의 OSM 조각 중 이미 남긴 조각과 60m 안에서 나란한 것(양방향 차도)을 뺀다.
    2. 조각을 길의 주방향(가장 먼 두 끝점)으로 정렬해 앞 조각 끝에서 250m 안이면 직선으로 잇는다. 250m가 넘는 틈은 사슬을 끊고, 뒤로 20m 넘게 되돌아가는 조각은 버린다.
    3. bbox로 자른 뒤 가장 긴 사슬 하나만 남긴다.
    4. 끝에서 100m 이내로 꺾여 되돌아오는 갈고리를 자르고, 허용오차 50m로 단순화한다. 300m보다 짧은 길은 뺀다.
  - 틈을 잇는 직선과 단순화 때문에 선은 실제 길에서 최대 50m쯤 벗어날 수 있다. OSM에서 이름이 끊긴 구간(바르셀로나 Gran Via·Diagonal의 북동쪽 끝 등)은 선이 거기서 멈춘다.
  - `labels`: `place=neighbourhood|quarter|suburb` 중 스크립트에 적은 동네만. `ko`는 OSM `name:ko`가 있으면 그것, 없으면 스크립트에 적은 한글 표기다.
- 좌표는 소수 5자리, Douglas–Peucker 허용오차 40m(지형)·50m(길)다. 대략적인 모양만 필요해서 크게 잡았다.
- 재생성: Node 18 이상에서 레포 루트에 다음을 실행한다. 도시당 Overpass 요청 2번, 응답은 임시 폴더(`GEO_CACHE`로 바꿀 수 있음)에 캐시한다. 캐시를 지우면 다시 받는다.

```bash
node scripts/honeymoon-geo.mjs
node scripts/honeymoon-geo.mjs --candidates
```

- 두 번째는 동네 후보 이름을 함께 출력한다. 좌표·일정이 바뀌어 bbox가 달라지면 캐시를 지우고 다시 돌린다.
