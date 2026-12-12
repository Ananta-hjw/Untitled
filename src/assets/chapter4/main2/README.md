# 4장 메인 2 「역참의 정보상」 원화

| 위치 | 원화 |
| --- | --- |
| `post-village/` | 역참 마을 바닥. 남쪽 공터는 피난민 수레 세 대를 놓는 자리다. 역참과 주막 외관은 `objects/`의 독립 이미지다. |
| `tavern/` | 주막 홀과 뒷방의 바닥. `furnishings-source.png`의 윗줄은 카운터·둥근 탁자·벤치, 아랫줄은 지도 탁자·의자·선반이다. 각 가구는 `objects/`에서 따로 쓸 수 있다. |
| `tavern/backroom-door-source.png` | 왼쪽 닫힌 문, 오른쪽 열린 문. `objects/`의 두 파일은 같은 셀 크기와 배치 기준을 쓴다. |
| `messenger-outpost/` | 언덕길과 초소 마당 바닥. `ruins-source.png`는 무너진 초소 본체·돌담·잔해 순이다. 각각 `objects/`에 분리했다. |
| `messenger-outpost/entrance-source.png` | 왼쪽 파쇄 전의 막힌 입구, 오른쪽 열린 입구. `objects/`의 두 파일은 같은 셀 크기와 배치 기준을 쓴다. |

바닥은 게임에 1:1로 배치할 수 있도록 원화 해상도로 저장했다. 외관과 가구, 문, 잔해는 투명 PNG로 분리했다. 피난민 수레는 메인 1의 `../caravan/objects/wagon.png`를 재사용할 수 있다.

## 인물·몬스터·보상 원화

| 대상 | 파일과 프레임 순서 |
| --- | --- |
| 고드 | `characters/gord/`. 대화 초상화, 기본 SD, 정방향·대각선 걷기. |
| 주막 주인 | `characters/tavernkeeper/`. 대화 초상화와 카운터에서 쓸 기본 SD. |
| 눈더미 두더지 | `monsters/snowdrift-mole/`. 기본 SD와 정방향·대각선 걷기·공격. `burrow-emerge-source.png`는 4×2. 윗줄은 파고들기, 아랫줄은 눈더미 예고부터 튀어나오기까지다. 아랫줄 첫 두 칸은 `mound-small.png`와 `mound-warning.png`로도 분리했다. |
| 바위 등딱지 | `monsters/rock-shell/`. 기본 SD와 정방향·대각선 걷기·공격. `guard-break-source.png`는 4×2. 윗줄은 등딱지 방어, 아랫줄은 등딱지가 갈라지고 깨진 상태다. |
| 전언 상자·라젠의 쪽지 | 상자 소품은 `messenger-outpost/objects/dispatch-box.png`에 있다. 회수·보상 아이콘은 각각 `items/dispatch-box.png`, `items/razen-note.png`다. |

4×4 정방향 시트의 행은 아래·왼쪽·오른쪽·위, 대각선 시트의 행은 아래 왼쪽·아래 오른쪽·위 왼쪽·위 오른쪽이다. 각 행에서 걷기는 대기·첫발·교차·반대발, 공격은 대기·예고·타격·회복 순서다.

## 게임 연결

피난민 야영지 동쪽에서 재너미 역참에 들어간다. 주막 홀과 뒷방, 전령 초소를 각각 등록했다. 야외 바닥은 기존 길과 배치에 맞춘 3432×2288 원본을 타일로 나눠 사용한다. 홀과 뒷방은 1536×1024 바닥에 가구를 따로 올린다. 모든 바닥은 1:1 배율로 표시한다. 인물·소품·몬스터 원화는 `tools/build_chapter4_main2_art.py`, 야외 바닥 타일은 `tools/build_map_art.py`로 갱신한다.
