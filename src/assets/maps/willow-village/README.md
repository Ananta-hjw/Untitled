# 버들목 아트 (`willow-village`)

3장 메인 1 신규 마을 맵(`docs/story-chapter3.md`). 바닥은 `4800 × 3200` 원화(`ground.png`)를 1:1로 6조각 WebP(`ground-0.webp`~`ground-5.webp`, `ground.json`)로 표시한다.

- **출입구 4방향**:
  - 서쪽(왼쪽 가운데): `강가 길`(`river-road`)에서 들어오는 흙길.
  - 북쪽(위쪽 가운데): `버들밭`(`willow-field`)으로 나가는 길.
  - 동쪽(오른쪽 가운데 강변): `강길 끝 작은 나루터` 목재 잔교(메인 2 조안 이별 지점, 막다른 곳).
  - 남동쪽(오른쪽 아래 육지): `순례자 길`(`pilgrim-road`)로 이어지는 길.
- **빈 집터 5곳**(`ferry-village`와 동일하게 건물은 별도 소품으로 얹는다):
  - 좌상단: 역참 터 (앞마당 포함)
  - 우상단: 여관 터
  - 좌하단 중앙: 잡화점 터
  - 우하단 중앙(나루터 길목): 도나와 아린의 집 터
  - 좌하단 구석: 마을 집 터
- 건물·버드나무·NPC·소품은 바닥에 넣지 않았으며(`containsSolidObjects: false`), 게임에서 Y정렬 소품으로 배치한다.

## 야외 건물 (`buildings/`, `objects/`, `objects.json`)

물안개 나루(`ferry-village`)와 같은 규격으로 `buildings/<이름>.png`(`1536 × 1024` 투명 RGBA 원화)와 여백을 잘라 긴 변을 `1024px`로 줄인 런타임 `objects/<이름>.webp`, 크기·크롭 정보 `objects.json`을 둔다.

| 파일 | 내용 | 런타임 크기 (`objects/*.webp`) |
| --- | --- | --- |
| `buildings/station.png` / `objects/station.webp` | **버들목 역참** — 청록 지붕·아치형 좌측 창·게시판·우측 여행 물품 처마·편지/나침반 간판 | `1024 × 680` |
| `buildings/inn.png` / `objects/inn.webp` | **버들목 여관** — 연초록 지붕·좌측 돌 굴뚝(`in-willow-inn`과 일치)·2층 발코니·버들잎/잔 간판 | `1024 × 755` |
| `buildings/store.png` / `objects/store.webp` | **버들목 잡화점** — 청록/크림 줄무늬 차양·진열대(물약 병·천·사과/약초 바구니)·주머니/바구니 간판 | `1024 × 742` |
| `buildings/dona-house.png` / `objects/dona-house.webp` | **도나와 아린의 집** — 연초록 지붕·흰 들꽃 창가 화분·꽃통/화분·나무 벤치 | `1024 × 745` |
| `buildings/house.png` / `objects/house.webp` | **버들목 민가** — 연초록 지붕·돌 굴뚝·측면 처마 장작·바구니와 물통 | `1024 × 736` |
| `buildings/tree.png` / `objects/tree.webp` | **강가 버드나무** — 늘어진 버들가지 소품 (버들목·버들밭 공용) | `512 × 499` |

## 실내 (`interiors/rooms/`)

- `in-willow-inn.png` / `in-willow-inn.webp` (`1536 × 1024`): **버들목 여관** — 벽난로·여관 카운터(뒤편 NPC 공간 확보)·2층 계단·버들 연초록 천 소품·중앙 넓은 바닥.
- `in-willow-station.png` / `in-willow-station.webp` (`1536 × 1024`): **버들목 역참** — 편지 선반·바스크 카운터(여행 물품 진열)·우측 렌의 지도 탁자·중앙 넓은 바닥.
