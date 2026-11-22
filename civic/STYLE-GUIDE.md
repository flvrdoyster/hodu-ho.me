# 시빅 정비수첩 스타일 가이드

디자인 변경의 기준 문서다. CSS·마크업을 고치기 전에 읽고, 여기 있는 값과 패턴만 쓴다. 새 값이 필요하면 이 문서부터 고친다.

## 1. 색 토큰

`style.css`의 `:root`. 어두운 테마는 `prefers-color-scheme:dark`(단 `data-theme="light"`가 아닐 때)와 `:root[data-theme="dark"]` 두 곳에 같은 값을 둔다. 어두운 테마에서는 `color-scheme:dark`도 켠다.

| 토큰 | 밝은 | 어두운 | 쓰임 |
| --- | --- | --- | --- |
| `--bg` | `#eceff2` | `#0e1215` | 페이지 배경, 툴팁·토스트 글자 |
| `--surface` | `#fafbfc` | `#161b1f` | 면(패널, 버튼, 입력칸, 날씨 칸, 알약) |
| `--sunk` | `#e1e6ea` | `#0b0f11` | 들어간 면(계기판 칸, 막대 트랙) |
| `--ink` | `#0f1418` | `#eef1f3` | 본문 글자, 번호판 테두리, 툴팁·토스트 배경 |
| `--ink2` | `#47525a` | `#b4bdc3` | 보조 글자(메타, 섹션 제목, 라벨) |
| `--muted` | `#6f7c85` | `#8b969d` | 흐린 글자(힌트, 단위, 0 자리), 중립 상태 |
| `--line` | `#d3d9dd` | `#272e33` | 테두리, 행 구분선 |
| `--accent` | `#256abf` | `#5598e7` | 강조(선택 탭 밑줄, primary 버튼, ghost 글자, 포커스 링, 미터) |
| `--accent-ink` | `#ffffff` | `#0b1218` | accent 위 글자 |
| `--accent-soft` | `#dbe8f7` | `#16273a` | 눌린 칩 배경, 파일 목록 hover |
| `--good` | `#0ca30c` | `#4cc96a` | 상태 양호 `ok` |
| `--warn` | `#fab219` | `#f2c25a` | 상태 곧 `soon` |
| `--crit` | `#d03b3b` | `#f07474` | 상태 초과 `over`(점·기호·미터) |
| `--crit-text` | `#b32d2d` | `#ee7a7a` | 위험 글자(danger 버튼, 오류, 동기화 실패) |
| `--s1` | `#2a78d6` | `#3987e5` | 차트 1계열(막대·선·점), 강수량, 혼다 알약 |
| `--s2` | `#eb6834` | `#d95926` | 차트 2계열, 일반 정비소 알약 |
| `--grid` | `#e1e5e8` | `#252b2f` | 차트 격자선 |
| `--axis` | `#c3cbd0` | `#384046` | 차트 축 |

`theme-color` 메타는 `--bg` 값(`#eceff2`, `#0e1215`)과 같다.

## 2. 글꼴

| 토큰 | 값 | 쓰임 |
| --- | --- | --- |
| `--font` | Pretendard Variable → Pretendard → 시스템 고딕 | 전체 |
| `--pixel` | Dokkaebi DNR Gothic → `--font` | `.px`(제목 `h1`, 번호판) |

- `.px`: `-webkit-font-smoothing:none`, `font-synthesis:none`. 16×16 비트맵 기반이라 **16px·32px에서만** 쓴다. 굵기는 400·700만 있다.
- 숫자를 세로로 맞출 곳은 Pretendard + `tabular-nums`(`.num`, `.date`, 차트 `.tick`·`.vlab`, `.hb .vl`, `.km-edit input`). 픽셀 폰트는 `tnum`이 없다.
- 차트(SVG)에는 픽셀 폰트를 쓰지 않는다.
- 본문 기본: 14px, `line-height:1.55`.

### 글자 크기

| 크기 | 굵기 | 쓰임 |
| --- | --- | --- |
| 32px | 700 | `h1`(픽셀, `line-height:40px`), 계기판 숫자 `.odo .d` |
| 24px | 700 | 타일의 큰 숫자 `.big`(`letter-spacing:-.01em`, `line-height:1.2`) |
| 16px | — | 번호판 `.plate`(픽셀, `line-height:24px`), 계기판 단위 `.odo .u`, 모든 입력칸, 주유 시작 버튼 |
| 15px | 기본 | `.panel h3`, `.empty b` |
| 14px | 500(dd) | 본문, `.qsum` |
| 13px | 600 / 500 | 섹션 제목 `h2.sec`(600, `letter-spacing:.01em`), `.sub`, `.tile .big small`(500), `.toggle`, `.toast`, `.notice`, `.out`, 보조 글자 전부: `.row .meta`, `.tile .meta`, `.hint`, `.facts`, `.date`(500), `.legend`, `.hb .nm`, `.editbar`, `.qkm-l`, 작은 ghost 버튼, `.pill`(600), `label.f`, `.odo-label`, `.vin .lbl`, `.tip`, `.hb .vl`(600) |
| 12px | 600 | 짧은 표지만: `.tag`, 날씨 요일 `.wd .dw`·기온 `.wd .tp`·강수 `.wd .rn`, 차트 `.tick`·`.axl`·`.vlab`(600) |
| 9px | — | 알약 안 상태 기호 `.pill i` |

- 읽는 글(본문, 설명, 메타, 날짜, 금액, 폼 라벨, 알약)은 **13px 아래로 내리지 않는다**. 본문 14px에서 한 단계 아래까지만 줄이고, 그보다 낮은 위계는 크기 대신 색(`--ink2` → `--muted`)으로 나눈다.
- 12px은 짧은 표지(요일, 날씨 기온, 강수량, 차트 눈금, "편집 모드" 태그)에만 쓴다. 12px 아래는 알약 안 기호(9px)뿐이다.
- 폭이 모자라면 글자를 줄이지 말고 배치를 바꾼다(줄을 나누거나 쌓기).

굵기: 700(큰 숫자·제목), 600(섹션 제목·선택 탭·알약·눌린 칩·강조 값), 500(행 제목·날짜·dd).

## 3. 간격·모서리·테두리

- 간격 값: 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28px. 이 밖의 값을 쓰지 않는다.
- 큰 덩어리 사이는 28px(`.grid`, `.stack`, `.kpis` 아래, `.charts`, `.mt-sec`, `.mb-sec`). 덩어리 안 요소 사이는 12px(`.mt`).
- 마크업에 `style=`로 간격·색을 쓰지 않는다. 데이터에 따라 바뀌는 막대 폭(`width:%`)만 인라인으로 둔다.
- 행(`.row`, `details.rec summary`)은 위아래 11px, `.part`는 13px.
- 테두리는 모두 1px `--line`. 예외: 선택 탭 밑줄 2px `--accent`, `.notice` 왼쪽 3px `--muted`, 포커스 링 2px `--accent`(offset 2px), 번호판 1px `--ink`.
- 목록은 위 테두리 + 마지막 항목 아래 테두리로 구분한다(`.row`, `.part`, `details.rec`, `.files button`).

| 모서리 | 쓰임 |
| --- | --- |
| 99px | 알약 `.pill`, 태그 `.tag`, 칩 `.chip` |
| 8px | `.panel`, `.toast` |
| 6px | `.btn`, 입력칸, `.search`, `.wd`, `.tip` |
| 3px | 계기판 칸 `.odo .d`, 미터, 가로 막대 트랙과 막대 끝 |
| 2px | 범례 견본 `.sw` |
| 50% | 상태 점 `.dot` |

## 4. 레이아웃

- 본문 좌우 여백 16px(노치 안전 영역 이상), 아래 56px. `.wrap` 최대 960px 가운데.
- `.grid`: 3fr : 2fr 두 열, gap 28px. `.stack`: 세로 묶음 gap 28px.
- `.kpis`: 4열, gap 12px. 타일 padding `14px 16px`.
- `.formgrid`: `auto-fit, minmax(210px,1fr)`, gap 12px. `.wide`는 한 줄 전체.

| 경계 | 바뀌는 것 |
| --- | --- |
| 761px 이상 | 헤더에서 계기판이 오른쪽 끝 정렬, 차가 그 아래 줄 |
| 760px 이하 | `.grid` 한 열, `.kpis` 2열 |
| 430px 이하 | 탭 gap 0, 탭 좌우 padding 8px |
| 359px 이하 | 날씨 칸 사이 1px, 기온 자간 −.1em |

## 5. 컴포넌트

### 헤더 `.top`
- 제목 `h1.px` 32px + 번호판 `.plate.px` 16px(비면 숨김). 아래 `.sub` 차종 줄, 편집 모드에서 `.vin`(차대번호, 전체 선택).
- 차 캔버스 `.car`: `image-rendering:pixelated`, 한 줄 전체(`.garage`).
- 계기판 `.odo`: 칸 34×48px, `--sunk` 면, 1px `--line`, 3px 모서리, 숫자 32px 700, 가운데 1px 이음선. 0 자리는 `--muted`(`.z`). 넘김 애니메이션 `flap` .08s. 아래 `.odo-label` 12px `--muted`.

### 탭 `.tabs`
- 아래 1px 선, 가로 스크롤. 탭 padding `10px 14px`, `--ink2`. 선택: `--ink`, 600, 밑줄 2px `--accent`.

### 편집 모드 바 `.editbar`
- 13px `--ink2`. 동기화 실패·충돌·인증 상태는 `--crit-text` 600, 저장됨은 `--muted`.

### 섹션 제목 `h2.sec`
- 13px 600 `--ink2`. 오른쪽에 ghost 버튼(13px 500, padding 0으로 글자가 오른쪽 끝선에 맞는다)이나 `.hint`.

### 타일 `.tile`, 큰 숫자 `.big`
- 숫자 24px 700, 단위 `small` 13px 500 `--muted`. 아래 `.meta` 13px `--ink2`(흐리면 `.muted`). 2열 타일이 좁아 `.tile .meta`는 `word-break:keep-all`로 단어 단위로만 줄을 바꾼다.

### 패널 `.panel`
- `--surface`, 1px `--line`, 8px, padding 16px. 패널끼리 16px.

### 행 `.row`, 접는 행 `details.rec`
- `.main`(제목 `.ttl` 500, `.meta` 13px) + `.end`(오른쪽 정렬). 정비 이력의 `details.rec summary`도 같은 클래스 규칙을 쓴다(`.end` 안 금액은 위 4px). 추정 항목 `.est`는 제목도 `--ink2`.

### 알약 `.pill`
- 13px 600, padding `1px 9px`, 99px, `--surface` + 1px `--line`. 앞의 기호 `i`만 색을 바꾼다.

| 클래스 | 기호 색 |
| --- | --- |
| `ok` | `--good` |
| `soon` | `--warn` |
| `over` | `--crit` |
| `none`, `ins` | `--muted` |
| `honda` | `--s1` |
| `general` | `--s2` |

상태 알약(`pill(s)`): ● 정상(`ok`), ▲ 임박(`soon`), ■ 교체 필요(`over`), – 기록 없음(`none`). 기호는 `aria-hidden`이고 글자가 뜻을 전한다.

| 알약 | 기호 · 글자 | 클래스 |
| --- | --- | --- |
| 기록 종류 | ● 수리 / ◆ 보험 / ○ 견적 | 수리 `ok`, 보험·견적 `ins` |
| 정비소 | ● 혼다 공식 / ● 일반 | `honda` / `general` |

### 태그·점·칩·미터
- `.tag`: 편집 모드 바의 "편집 모드" 표시. 12px `--ink2`, padding `1px 8px`, 99px 테두리.
- `.dot`: "요즘 챙길 것" 행 제목 앞 7px 원, 기본 `--muted`, `ok`/`soon`/`over` = good/warn/crit.
- `.chip`: padding `4px 12px`, 99px. 눌림(`aria-pressed`)은 `--accent-soft` 바탕, `--accent` 테두리, 600.
- `.meter`: 높이 6px `--sunk`, 채움 `--accent`(soon=warn, over=crit).

### 버튼 `.btn`
| 변형 | 모양 |
| --- | --- |
| 기본 | padding `6px 12px`, `--surface`, 1px `--line`, 6px. hover 테두리 `--muted` |
| `.primary` | `--accent` 바탕, `--accent-ink` 글자 |
| `.ghost` | 테두리·배경 없음, `--accent` 글자, padding `4px 8px`. 글줄 안(편집 바, 차대번호)에서는 13px·padding `2px 6px`, 섹션 제목 안에서는 padding 0 |
| `.danger` | 글자 `--crit-text` |
| `[disabled]` | 불투명도 .5 |
| `.push` | 줄 안에서 오른쪽 끝으로 민다(폼의 삭제 버튼) |
| `.file-btn` | 버튼 위에 투명한 파일 입력을 덮는다 |

### 폼 `label.f`
- 라벨 13px `--ink2`, 라벨과 칸 gap 4px. 칸 padding `7px 9px`, `--surface`, 1px `--line`, 6px. 메모칸 최소 높이 92px.
- 입력칸은 **16px**. iOS 사파리가 16px 미만 칸에 포커스하면 화면을 확대해서다.

### 주유 입력 `.qpanel`
- 세로 gap 12px. 시작 버튼(`.qstart .btn.primary`) padding `12px 20px`, 16px.
- 읽은 값 `.qsum`: 2열 정의 목록, dt `--muted`, dd `--ink` 500.
- 6칸 주행거리 `.qkm`: 헤더 계기판과 같은 칸 위에 투명 입력칸. 포커스 시 칸 테두리 `--accent`. 오류 `.qerr` `--crit-text`.
- 홈 화면 앱(`body.quick-app`)에서는 차와 탭을 숨긴다.

### 날씨 `.wx`
- 7열. 칸 `.wd`: padding `8px 0`, `--surface`, 1px `--line`, 6px. 요일 12px `--muted`, 아이콘 32×32, 강수 12px `--s1`.
- 기온 `.tp`는 **어떤 폭에서도 한 줄**이다. 짧은 표지라 12px, 자간 −.08em, 비례 숫자(`font-variant-numeric:normal`), 최고·최저 사이 2px. 최고 `b`는 `--ink` 600, 최저 `i`는 `--ink2`. 칸 사이 2px(359px 이하 1px, 자간 −.1em).
- 한 줄에 넣을 때는 자간·간격만 줄이고 12px 아래로 내리지 않는다. `-12° -18°`가 360px부터 칸 안에 들어간다. 아이콘 이름은 `.sr`로 숨긴다.

### 간격 클래스

| 클래스 | 값 | 쓰임 |
| --- | --- | --- |
| `.mt` | `margin-top:12px` | 패널·빈 상태·CSV 결과 안 `.actions`, 폼의 저장 줄, 로그인 칸, 패널 안 `.formgrid` |
| `.mt-sec` | `margin-top:28px` | 교체 주기 탭의 종합검사·자동차보험 섹션 |
| `.mb-sec` | `margin-bottom:28px` | 주유 탭 연비 차트 섹션, "시트가 비어 있어요" 패널 |
| `.cbox + .hint` | `margin-top:8px` | 차트 바로 아래 설명 |
| `.hint.loose` | `line-height:1.8` | CSV 열 구성 힌트 |

### 차트
| 클래스 | 값 |
| --- | --- |
| `.tick` | `--muted`, 12px, tabular |
| `.axl` | `--ink2`, 12px |
| `.vlab` | `--ink2`, 600 12px, tabular |
| `.gl` / `.ax` | `--grid` / `--axis` 1px |
| `.bar`, `.ln`, `.pt` | `--s1`. 선 2px, 점 테두리 2px `--surface` |
| `.hl` | 강조 테두리 2px `--ink` |
| `.tip` | `--ink` 바탕, `--bg` 글자, 13px, 6px 모서리 |
| `.legend` | 13px `--ink2`, 견본 10px(`.sw.s1`, `.sw.s2`) |
| `.hb` | 가로 막대: 이름 84~130px, 트랙 14px `--sunk`, 값 600 13px. 막대 끝 3px, 막대색은 정비소 유형 클래스 `.s1`/`.s2` |

- SVG `viewBox` 폭은 그릴 때 `#view` 폭(320~640)으로 잡는다(`chartW`). 폰에서는 한 단위가 화면 1px이라 눈금 글자가 적힌 크기 그대로 보이고, 640px보다 넓은 화면에서는 폭 640 그림을 늘려 보인다. 높이는 폭의 0.39배(최소 180, 정비비·주행거리), 연비는 0.34배(최소 160).
- 그림 영역 여백(왼·오·위·아래)은 차트마다 다르다: 연도별 정비비 48·10·22·28(위는 막대 값 글자 자리), 주행거리 56·14·16·28(눈금 숫자가 6자리), 연비 44·14·16·28.
- 막대 윗모서리 반지름 4(낮으면 높이의 절반), 막대 폭 최대 54·칸의 0.55배.
- 점 `.pt` 반지름 4, 강조 원 `.hl` 반지름 7.
- 눈금 글자는 축에서 6 떨어지고, x 눈금은 아래 끝에서 8 위. x 눈금 표시선 길이 4.

### 토스트·빈 상태·안내
- `.toast`: 아래 가운데, `--ink` 바탕 `--bg` 글자, padding `8px 14px`, 8px, 13px.
- `.empty`: padding `28px 0`, 제목 `b` 15px `--ink`.
- `.notice`: 왼쪽 3px `--muted`, 13px `--ink2`.

## 6. 도트 그림

- 확대는 정수배만, `image-rendering:pixelated`.
- 차(`car.js`): 내부 해상도 가로 최대 150px × 56px를 3배(차 상자 폭 600px 이상이면 4배)로. 외곽선 1px `#1b2026`. 그림자는 `--bg`를 어둡게 곱한 두 톤(테마를 따르는 유일한 색).
- 차 팔레트(`PAL`, 재질마다 밝음 → 어두움 3단):

| 재질 | 색 |
| --- | --- |
| `body` 차체(흰색) | `#f7f7f2` `#d8dadb` `#a9aeb3` |
| `glass` 유리 | `#6a7f95` `#465769` `#2d3845` |
| `trim` 몰딩 | `#50555b` `#383c41` `#26292d` |
| `tire` 타이어 | `#3b3e43` `#2c2f33` `#1f2124` |
| `hub` 휠 | `#d7dbdf` `#a7adb3` `#7a8188` |
| `lamp` 헤드램프 | `#9fb4c8` `#7790a6` `#536a80` |
| `tail` 테일램프 | `#e0524b` `#b63b36` `#7f2925` |
| `lens` 테일 렌즈 | `#ff8a7c` `#e8564d` `#a8352f` |
| `chrome` 엠블럼 | `#f2f4f6` `#c3c9cf` `#8d949b` |

- 파비콘: 16×16, `shape-rendering="crispEdges"`. 검정 `#0a0c0e` 바탕에 은색 혼다 H. 은색은 `#f6f8fa`(밝음) `#c3cbd1`(중간) `#869199`(어두움) 세 톤. png 32×32.
- 홈 화면 아이콘: 파비콘 16×16을 정수배(180·192는 한 칸 9px, 512는 24px)로 키워 검정 여백 가운데.
- 날씨 아이콘(`WXI`): 16×16 격자 문자열을 `<rect>`로 바꿔 32px(2배)로 표시, `crispEdges`. 외곽선은 차와 같은 `#1b2026` 1px. 해의 햇살 8개는 2px 굵기(상하좌우 3px, 대각선 2×2). 테마를 따르지 않는 고정색이다.
- 날씨 팔레트(`WXC`): 파비콘 은색 세 톤을 같이 쓴다.

| 글자 | 색 | 쓰임 |
| --- | --- | --- |
| `k` | `#1b2026` | 외곽선 |
| `w` `s` | `#f6f8fa` | 흰 구름·눈 |
| `g` `G` `S` `f` | `#c3cbd1` | 구름 그늘, 안개 |
| `H` `F` | `#869199` | 짙은 구름, 안개 아래줄 |
| `D` | `#5f6b74` | 뇌운 그늘 |
| `y` | `#f6c344` | 해 |
| `o` | `#e09a1f` | 해 그늘 |
| `b` | `#5598e7` | 빗방울 |

## 7. 문구

- 해요체로 짧게 쓴다. 상태는 "~했어요"("차대번호를 복사했어요", "저장하지 못했어요"), 안내는 "~하세요"("현재 주행거리를 먼저 입력하세요"), 확인은 "맞나요?".
- 빈 상태는 굵은 한 줄 + 할 일 안내("아직 기록이 없어요").
