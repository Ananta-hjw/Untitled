# 순례자 길 아트 (`pilgrim-road`)

3장 메인 3 신규 필드 맵(`docs/story-chapter3.md`). 바닥은 `3432 × 2288` 원화(`ground.png`)를 1:1로 6조각 WebP(`ground-0.webp`~`ground-5.webp`, `1144 × 1144`, `ground.json`)로 표시한다.

- **출입구 2방향**:
  - 좌상단(`x: 160..480, y: 0`): `버들목`(`willow-village`)으로 이어지는 길.
  - 우측 중앙(`x: 3432, y: 980..1320`): `연못골`(`pond-village`)로 이어지는 길.
- **옛 역참 터**(`OLD_STATION_RUIN`, 중앙 하단 `1800, 1600`): 이끼 낀 석판·포석 광장과 남쪽으로 갈라진 디딤돌 샛길이 바닥에 깔려 있고, 그 둘레에 Y정렬 소품 3종을 배치한다.

## 옛 역참 터 소품

| 파일 | 내용 | 런타임 크기 (`*.webp`) |
| --- | --- | --- |
| `ruined-wall-a.png` / `ruined-wall-a.webp` | **무너진 돌담 A** — 이끼 낀 옛 석축 돌담과 떨어진 돌무더기 | `512 × 222` |
| `ruined-wall-b.png` / `ruined-wall-b.webp` | **무너진 돌기둥·담 모서리 B** — 선각이 닳은 모서리 기둥과 계단식 붕괴 석벽 | `512 × 498` |
| `old-station-remnant.png` / `old-station-remnant.webp` | **옛 역참 흔적** — 무너진 돌 화덕·부러진 들보와 등불 걸이·편지함·기와 잔해 | `512 × 301` |
