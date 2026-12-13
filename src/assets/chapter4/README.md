# 4장 원화

연못골을 떠나는 피난민 호위, 라젠의 공개, 하겔의 시험, 하얀 샘 도착 후보 장면의 제작용 PNG다. 메인 1의 고갯길·야영지에서 피난민과 탈영병, 서리 늑대와 서리갈기 곰, 수레와 바리케이드 원화를 쓴다. 라젠의 주사위는 메인 2 뒷방 대화에서 보인다.

| 파일 | 프레임 배치 |
| --- | --- |
| `bram/attack_cardinal.png` | 4×4. 행은 아래·왼쪽·오른쪽·위. 열은 준비·들기·베기·회복. |
| `bram/defense-orders.png` | 3×2. 윗줄은 막기·피격·회복. 아랫줄은 정지 신호·이동 신호·팔 내리기. |
| `refugees/*/walk_cardinal.png` | 4×4. 행은 아래·왼쪽·오른쪽·위. 행마다 대기 1장과 보행 3장. |
| `refugees/*/walk_diagonal.png` | 4×4. 행은 왼쪽 아래·오른쪽 아래·왼쪽 위·오른쪽 위. 행마다 대기 1장과 보행 3장. |
| `refugees/shelter.png` | 3×2. 열은 성인·노인·아이. 윗줄은 피신 직전, 아랫줄은 머리를 감싸고 몸을 낮춘 모습. 각 인물 폴더에 정면 `sd_idle.png`도 있다. |
| `caravan/props.png` | 3×2. 위는 피난민 수레·천막·짐꾸러미. 아래는 예비 바퀴·물통·침낭과 가방. 개별 객체는 `caravan/objects/`에 있다. |
| `razen/reveal-die.png` | 2×2. 주머니에 손 넣기·꺼내기·손바닥 펼치기·주사위 들어 보이기. `relic-die.png`는 단독 소품. |
| `hagel/walk_cardinal.png`, `hagel/walk_diagonal.png` | 4×4. 피난민 걷기 시트와 같은 방향 순서. |
| `hagel/shield-skills.png`, `hagel/shield-effects.png` | 4×3. 열은 성벽 세우기·서리 쐐기·솟는 땅·방패 밀치기. 각 열을 위에서 아래로 재생한다. |
| `hagel/frost-wagon.png` | 3×1. 서리 수레 온전함·균열·붕괴. |
| `mirel/treat-patient.png`, `mirel/healing-effects.png` | 각각 2×2. 치료 동작과 꽃잎 이펙트를 따로 재생한다. |
| `white-spring/infirmary.png` | 하얀 샘 치유원 외관. 독립 건물 객체. |
| `white-spring/ward-props.png` | 3×2. 위는 병상·가림막·세면대. 아래는 약장·백합 부조·붕대 바구니. 개별 객체는 `white-spring/objects/`에 있다. |

바닥은 `southeast-pass/ground.png`와 `white-spring/ward-ground.png`다. 둘 다 RGB 1536×1024 원본이다. 구현된 서릿재에는 고갯길 질감을 실제 지형에 맞춰 3432×2288 바닥으로 구성해 확대 없이 사용한다(`tools/build_frost_ridge_ground.py`). 서릿재 고갯길의 절벽과 고목에는 기존 `maps/east-pass/` 소품을, 야영지 모닥불에는 `maps/pond-village/odel-campfire.webp`를 재사용한다. 나머지 시트와 객체는 투명 PNG다.

## 메인 1 보강 원화

| 대상 | 파일과 프레임 순서 |
| --- | --- |
| 서리 늑대 | `../monsters/frost-wolf/`. 기본 SD, 정방향·대각선 걷기와 물기. 각 4×4 시트의 방향 순서는 위의 피난민 시트와 같다. 걷기 열은 대기·첫발·발 교차·반대발이다. 물기 열은 대기·몸 낮추기·물기·회복이다. |
| 서리갈기 곰 | `../monsters/frost-mane/`. 기본 SD, 정방향·대각선 걷기. `skills-source.png`는 4×3으로 첫 행 앞발 내려찍기, 둘째 행 수레 돌진, 셋째 행 포효다. 각 행은 왼쪽에서 오른쪽으로 재생한다. |
| 브람 | `bram/shove-shout-source.png`. 3×2. 첫 행 어깨 밀치기, 둘째 행 호통. |
| 쓰러진 수레·바퀴 자국 | `caravan/objects/overturned-wagon.png`, `convoy-wheel-tracks.png`, `handcart-wheel-track.png`. 바퀴 자국 원화는 `caravan/wheel-tracks-source.png`의 왼쪽이 행렬 자국, 오른쪽이 손수레 자국이다. |
| 녹슨 용병단 표식 | `caravan/mercenary-crest-source.png`. 방패꼴 철제 표식과 엇갈린 두 칼 문양. 512×512 아이콘은 `caravan/mercenary-crest.png`. |
| 연습용 바리케이드 | `caravan/barricade-states-source.png`. 3×1. 온전함·갈라짐·붕괴 순서이며 `caravan/objects/`에 상태별 파일도 있다. |
| 탈영병 세 사람 | `caravan/deserters-source.png`. 3×2. 열마다 같은 인물이며 위는 기본 SD, 아래는 항복 자세다. `caravan/deserters/{a,b,c}/`에 개별 파일도 있다. |
| 피난민 야영지 | `../maps/refugee-camp/ground.png`. 3432×2288 RGB. 서쪽 진입로와 중앙 공터, 북동쪽 샛길을 기존 좌표에 맞췄다. 텍스처를 원본 배율로 배치했다. |
| 연못골 뒷숲 옛 샘 | `../maps/pond-backwood/spring-states-source.png`. 2×1. 고인 샘·맑아진 샘. |
| 연못골 뒷숲 물꼬 | `../maps/pond-backwood/outlet-states-source.png`. 2×2. 위는 서쪽, 아래는 동쪽. 왼쪽은 막힘, 오른쪽은 열림. 샘과 물꼬의 상태별 파일은 `../maps/pond-backwood/objects/`에 있다. |

## 메인 2 「역참의 정보상」

재너미 역참과 주막, 무너진 전령 초소의 바닥·건물·상태별 소품은 [메인 2 원화 목록](main2/README.md)에 정리했다.

## 메인 3과 후속 장면 원화

하겔의 이동·방패 기술과 서리 수레는 4장 메인 3 「서리 수레」에서 쓴다. 하겔의 초상화와 기본 SD 원본은 `../commanders/hagel/`에 있다. 하얀 샘 치유원과 미렐의 치료는 후속 퀘스트용 원화다.

`python3 tools/build_chapter4_supplement.py`로 보강 원화의 런타임 텍스처와 프레임을 갱신한다. 브람 결투 시트는 `python3 tools/build_bram_duelist.py`를 사용한다.
