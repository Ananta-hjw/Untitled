# GameScene 구조 개편 계획

GameScene이 커지는 문제를 객체지향 설계로 나누고, 읽기 쉽고 고치기 쉬운 구조로 옮기기 위한 계획이다. 한 번에 갈아엎지 않고, 매 단계가 게임 동작을 바꾸지 않은 채 테스트를 통과하도록 나눈다.

## 1. 지금 상태 (2026-12-09 기준)

| 항목 | 지금 | 뜻 |
|---|---|---|
| `scenes/GameScene.ts` | 7,633줄 | 한 파일에 거의 모든 장면 연결이 있다 |
| 메서드 | 약 240개 | 장·지역 연출 약 55개, 전투 약 40개, 상점·장비·가방·보상 약 28개 |
| 필드 | 145개 | `resetState()`가 210줄(766–975행)로 이것을 하나하나 되돌린다 |
| import 줄 | 145줄 | 거의 모든 모듈이 GameScene 하나로 모인다 |
| `mapId === '...'` 비교 | 79곳 | `preload()` 12곳, `create()` 9곳, 나머지 약 58곳이 파일 곳곳에 흩어져 있다 |
| 진행 저장 키 | 19개 (+ 설정 1, 옛 키 4) | 키마다 따로 저장하고, 버전 번호는 레벨·퀘스트 두 키에만 있다 |

이미 잘 되어 있는 점도 있다. 이 계획은 이것을 지키면서 그 위에 쌓는다.

- 규칙은 순수 모듈에 있다(`story/chapterThree.ts`, `combat/absorb.ts`, `combat/resonance.ts`, `combat/bossPattern.ts` 등). 그래서 Node 테스트 464개가 Phaser 없이 돈다.
- 그림은 일부가 이미 객체로 나뉘어 있다(`PondStage`, `IslandStage`, `BackwoodStage`, `FerryScenery`, `EastPassScenery`). 다만 모양이 조금씩 다르고, 언제 만들고 부를지는 GameScene이 맵 이름으로 하나하나 정한다.
- 게임 시계는 하나(`now`)이고, 장면은 `scene.restart()`를 견딘다.

## 2. 설계 원칙

1. **장면은 지휘자, 일은 객체가 한다.** GameScene에는 생성, 업데이트 순서, 입력 전달만 남긴다. 각 기능은 자기 상태를 가진 객체가 맡는다(단일 책임).
2. **상속보다 조합.** 깊은 상속 계층(`BaseStage → ChapterStage → FerryStage …`)은 만들지 않는다. 작은 인터페이스를 구현하는 객체를 장면이 목록으로 들고 부른다.
3. **좁은 인터페이스에 기대기(의존성 역전).** 새 객체는 `GameScene` 전체를 받지 않고, 필요한 기능만 담은 인터페이스(예: `StoryServices`)를 받는다. 그래야 무엇에 기대는지 한눈에 보이고, 서로를 직접 부르며 꼬이지 않는다.
4. **맵이 자기 연출을 안다(개방-폐쇄).** 새 맵이나 새 장을 넣을 때 GameScene을 고치지 않고, 그 맵의 연출 목록에 객체 하나를 등록한다.
5. **규칙은 계속 순수 모듈에.** 새 객체는 Phaser 쪽(그리기, 장면 연결)만 맡는다. 판단은 지금처럼 순수 함수로 두고 Node 테스트로 지킨다.
6. **한 시계, 한 생명주기.** 모든 객체는 장면이 넘겨주는 `now`만 쓴다(`delayedCall`, `Date.now()` 금지). `create()`에서 만들고 장면이 끝날 때 `destroy()`한다. 그러면 `resetState()`가 필드를 하나하나 되돌릴 필요가 줄어든다.
7. **명시적 호출을 우선한다.** 모든 것을 이벤트 버스로 바꾸면 흐름을 따라가기 어렵다. 여러 객체에 같은 일을 알릴 때만 목록을 돌며 부른다.
8. **동작은 한 번에 하나만 바뀐다.** 구조를 옮기는 커밋과 동작을 고치는 커밋을 섞지 않는다.

## 3. 목표 구조

```
src/scenes/GameScene.ts          지휘자: 생성, update 순서, 입력 전달 (목표 2,500줄 이하)
src/scenes/game/
  GameContext.ts                 객체들이 쓰는 좁은 인터페이스 모음
  systems/                       장면 전체에 걸친 기능 (맵과 무관)
    ResonanceSystem.ts           공명 게이지·버튼·금빛 고리
    AbsorbSystem.ts              흡수 단계·원소·반사탄
    AllySystem.ts                아군 화살·덫·축복, 수비병 회복
    CompanionSystem.ts           동료·손님 동료(조안·카야)
    BossArenaSystem.ts           결계 열기·닫기·걷기, 보스 경고·체력바
    EconomySystem.ts             골드·가방·장비·물약·보상 지급, 상점 열기
    QuestDirector.ts             questEvent, refreshQuests, 단계 보상, 서브 수락
    AfterglowSystem.ts           잔광 남기기·되찾기
src/world/stages/
  MapStage.ts                    맵 연출 인터페이스
  registry.ts                    맵 id → 연출 목록
  ferry/ (FerryNightStage, StealthStage, BellRingerStage …)
  island/ (IslandStage, HoldoutStage)
  pond/ (PondStage, GardenStage, BackwoodStage, SnareStage)
  village/ (FestivalStage, RaidStage, FernCartStage)
  …
src/save/
  SaveStore.ts                   저장 하나로 묶기·버전·옮기기
```

### 3-1. 좁은 인터페이스 (`GameContext.ts`)

```ts
/** 시계와 지금 맵 (모든 객체가 읽기만 한다) */
export interface Clock { readonly now: number; readonly mapId: MapId }

/** 이야기 연출이 쓰는 장면 기능 */
export interface StoryServices extends Clock {
  readonly quests: QuestState;
  callout(text: string): void;
  travel(to: MapId, at: Point): void;
  transitionToMorning(at: Point, map: MapId, caption: Caption): void;
  sendNpcAway(npc: Npc, path: readonly Point[]): void;
  questEvent(event: QuestEvent): void;
}

/** 적을 다루는 기능 */
export interface CombatServices extends Clock {
  readonly player: Character;
  spawnStoryEnemy(kind: MonsterKind, at: Point, level: number): Enemy;
  arena: ArenaControl;            // open / close / lift
}
```

GameScene이 이 인터페이스들을 구현해 객체에 넘긴다. 객체는 인터페이스만 import하므로 GameScene과 서로 import하며 꼬이지 않는다.

### 3-2. 맵 연출 (`MapStage`)

정의(`StageDefinition`)와 만들어진 연출(`MapStage`)을 나눈다. 정의는 맵에 들어오기 전에 "쓸지·무엇을 불러올지"를 답하고, 연출은 맵에 있는 동안 살아 있다.

```ts
// world/stages/MapStage.ts
export interface StageDefinition {
  readonly id: string;
  /** 이 맵·퀘스트 상태에서 쓰는가 (preload 전에 한 번 정한다) */
  active?(quests: QuestState, mapId: MapId): boolean;
  preload?(scene: Phaser.Scene, quests: QuestState, mapId: MapId): void;
  create(ctx: StageContext): MapStage;
}

export interface MapStage {
  /** 퀘스트가 바뀔 때 (지금의 refreshQuests 안 sync 호출들) */
  sync?(quests: QuestState): void;
  update?(now: number, dt: number): void;
  /** 이 맵의 출구를 막는다면 그 까닭 (지금의 exitBlockReason 분기) */
  exitBlock?(exit: MapExit, quests: QuestState): string | undefined;
  destroy?(): void;
}

// world/stages/registry.ts
export const MAP_STAGES: StageRegistry = {
  'east-pass': [EAST_PASS_SCENERY],
  'pond-village': [POND_STAGE, GARDEN_STAGE, SNARE_STAGE],
  …
};
```

GameScene은 `StageHost` 하나만 들고, 맵 이름 분기 대신 한 줄씩만 부른다.

```ts
this.stages.choose(this.mapId, this.quests);   // preload 처음
this.stages.update(time, dt);                  // update
const blocked = this.stages.exitBlock(exit, this.quests);
```

지금 있는 `PondStage`, `IslandStage` 등은 이미 `sync/update/destroy` 모양이라 이 약속에 거의 그대로 맞는다.

쓰러졌을 때 다시 일어날 자리(`restartPoint`)는 지금 맵이 아니라 퀘스트 상태로 정해진다(예: 연못골의 일을 하는 동안에는 어느 맵에서 쓰러져도 연못골 어귀). 그래서 맵 연출에 넣지 않고, 3단계에서 순수 모듈의 "다시 일어날 자리 규칙" 목록으로 옮긴다.

### 3-3. 장면 전체 기능 (`systems/`)

맵과 상관없이 늘 있는 기능이다. 각자 자기 필드를 가진다. 예를 들어 `ResonanceSystem`이 `resonanceUntil`, 게이지, 버튼 고리를 들고, `resonanceDamage()`와 `onParry()`를 내놓는다. GameScene의 145개 필드가 기능별로 흩어져 들어간다. 장면이 다시 시작될 때는 객체를 새로 만들면 되므로 `resetState()`의 해당 줄이 사라진다.

### 3-4. 저장 (`SaveStore`)

- 진행 키 19개를 하나의 저장 `untitled-rpg.game`(버전 포함)에 칸(slice)으로 담는다. 한 번의 `setItem`으로 통째로 쓰므로, 일부만 새 값인 상태가 생기지 않는다.
- 칸마다 지금의 순수 `parse…/serialize…` 함수를 그대로 쓴다. 잘못된 칸 하나만 버리는 지금의 방식도 유지한다.
- `migrations` 목록으로 버전을 올린다. 첫 실행 때 옛 키 19개를 읽어 새 저장으로 옮기고, 성공한 뒤에만 옛 키를 지운다.
- 직전 저장을 `untitled-rpg.game.bak`에 하나 남겨, 깨진 저장이면 그것을 읽는다.
- 설정(`untitled-rpg.settings`)은 진행과 일부러 떼어 둔 것이라 그대로 둔다.

## 4. 단계별 계획

각 단계는 여러 개의 작은 커밋으로 나눈다. 커밋마다 `npm run typecheck`, `npm test`, 관련 화면 테스트를 통과시키고, 단계 끝에는 화면 테스트 전체(지금 177개)를 돌린다.

### 0단계: 안전망 (작음) — 완료
- 화면 테스트에 **맵 연기 테스트(smoke test)**를 더한다. 맵마다 대표적인 퀘스트 상태 몇 개로 불러와 몇 초 돌린 뒤 오류가 없고, 사람·연출 객체·출구 막기가 기대대로인지 본다. 구조를 옮겨도 겉모습이 같은지 이것으로 지킨다.
- 지금 수치(줄 수, `mapId` 비교 수, 필드 수)를 기록해 단계마다 비교한다.
- 한 일: `tools/map-smoke-browser.mjs`(`npm run test:smoke`, 약 20분)와 공용 브라우저 틀 `tools/browser-harness.mjs`. 36개 맵 × 처음·1장 끝·2장 끝·3장 끝, 그리고 습격·나루의 밤·숨어들기·늪·안개섬·버티기·3장 단계·서브 단계 등 26개 장면, 모두 190개의 지문을 `tools/map-smoke.snapshot.json`에 떴다(페이지 오류 0). 연출을 등록부로 옮길 때는 `MOVED_STAGES`에 새 id → 옛 필드 이름을 적어 지문을 그대로 둔다.

### 1단계: 틀 만들기 (작음) — 완료
- `GameContext.ts`, `MapStage.ts`, `registry.ts`를 만든다.
- GameScene의 `preload/create/update/refreshQuests/exitBlockReason`과 장면 종료에 `StageHost` 호출을 한 줄씩 넣는다. 이 단계에서는 아직 아무 맵도 옮기지 않으므로 동작은 같다.
- `StageHost`는 등록부를 생성자로 받아 Phaser 없이 Node 테스트(`tools/stage-host.test.mjs`)로 확인한다.

### 2단계: 쉬운 맵부터 옮기기 (중간) — 완료
- 동쪽 고갯길, 순례자 길, 버들목, 연못골 뒷숲처럼 분기가 적은 맵부터 옮긴다. 맵 하나가 커밋 하나다.
- 옮길 때마다 GameScene에서 그 맵 이름의 분기가 사라졌는지 센다.
- 한 일: `world/stages/`에 맵마다 파일 하나(`eastPass.ts`, `pilgrimRoad.ts`, `willowVillage.ts`, `pondBackwood.ts`). 고갯길 모닥불·쉼터 지붕과 나루 출구 막기, 순례자 길 흙길, 아린의 화분과 순례자 길 출구 막기, 뒷숲 샘터와 카야 그림을 옮겼다. 물웅덩이는 맵 이름 대신 맵 데이터의 `waterPuddles` 표시로 정한다. 장면 필드 3개(`passScenery`, `arinPotStage`, `backwoodStage`)가 빠지고 `mapId` 비교는 79 → 72곳. 연못골 쪽 출구(뒷숲으로 가는 길)와 샘터 버티기·덫은 연못골과 함께 3단계에서 옮긴다. 맵 연기 테스트 지문은 그대로다.

### 3단계: 이야기가 무거운 맵 옮기기 (큼) — 완료
- 연못골(정원지기, 덫), 안개섬(버티기), 물안개 나루(밤, 숨어들기, 종지기, 페른 수레), 로웬(축제, 습격) 순서로 옮긴다. 나루는 분기가 40곳이라 연출 단위(밤, 숨어들기, 종지기 …)로 나눠 여러 커밋으로 한다.
- 이 단계가 끝나면 GameScene의 `mapId === '...'` 비교는 5곳 이하가 목표다(출구 처리처럼 정말 공통인 것만).
- 진행 상황 (첫 묶음): 그리는 연출부터 옮겼다.
  - 연못골 `world/stages/pondVillage.ts`: 흙길·`PondStage`·단계별 사람 맞추기(맥락의 `Cast`로 사람 세우기·치우기·떠나보내기)·뒷숲 출구 막기, 정원지기 기술 그림 `GARDEN_SKILLS`.
  - 안개섬 `world/stages/mistIsland.ts`: `IslandStage`와 고치 장애물.
  - 나루 `world/stages/ferryVillage.ts`: 나루 전용 그림 불러오기, 강 위 안개, 밤·주물터 출구 막기, 고친 여관 지붕.
  - 로웬 `world/stages/rowen.ts`: 습격 중 광장 출구 막기, 골목 단서 그림, 남쪽 들판 조사 물건 그림, 페른의 수레.
  - 장면에 남은 싸움·조사 코드가 연출 안의 객체를 써야 할 때는 `this.stages.get(정의)`로 받는다(`StageDefinition<T>`). 지금은 `gardenSkills`, `islandStage` 두 getter.
  - `mapId` 비교 72 → 56곳, GameScene 7,637 → 7,516줄. 맵 연기 테스트 지문은 그대로다.
- 진행 상황 (두 번째 묶음): 연출이 "대답"하는 훅을 더했다. 등록 순서대로 처음 답한 연출을 따른다.
  - `turnBack`(출구에서 독백으로 되돌려 보내기), `hint`(맵에 들어설 때의 안내 문구, 권장 Lv.은 장면이 붙인다), `worldMapNote`·`plannedRoad`(전체 지도의 막힌 길 설명과 계획된 길), `spots`(모든 연출의 자리를 모아 맵 자리 뒤에 둔다).
  - 옮긴 것: 습격 중 광장·북쪽 문구(`RAID_GATE`, `RAID_NORTH`), 남쪽 들판 나방 문구(`SOUTH_FIELD_STORY`), 동쪽 강변 문구(`world/stages/eastBank.ts`), 나루 배 타는 곳(`FERRY_BOATS`), 시온의 집·치유소 침대(`HOME_BED`, `CLINIC_BED`), 동쪽 개울가의 고갯길 되돌리기(`world/stages/eastStream.ts`), 버들목의 지도 안내·계획된 길, 강가 길 순례자(`world/stages/riverRoad.ts`, `Cast`로).
  - `mapId` 비교 56 → 50곳, GameScene 7,516 → 7,476줄. 맵 연기 테스트 지문은 그대로다.
- 진행 상황 (세 번째 묶음):
  - 다시 일어날 자리 규칙: 이야기 때문에 정해지는 자리(나루의 밤 → 안개섬 → 연못골 → 뒷숲)를 순수 `story/restPoints.ts`의 `STORY_RESTARTS` 목록과 `storyRestart(quests)`로 옮겼다. `restartPoint()`는 그 답이 없을 때만 쉰 자리나 시온의 집 앞을 쓴다.
  - 창고 숨어들기 `world/stages/warehouse.ts`: 일꾼 그림 불러오기(`WAREHOUSE_WORKER_ART`)와 감시자·시야·장애물(`WAREHOUSE_STEALTH`). 장면은 `stealth` getter로 받는다.
  - 나루의 밤 `FERRY_NIGHT`(`world/stages/ferryVillage.ts`): 잠든 걸음, 여관 주인의 대화 가능 여부(`Cast.setTalkable`), 강 위 안개 길(`fog` getter, 장면은 `ferryFog`). `syncFerryNight`가 없어졌다.
  - 새 훅 `layout(width)`: 화면 크기가 바뀔 때 연출이 화면 고정 그림을 다시 놓는다.
  - `mapId` 비교 37곳(커밋된 3f328b2 기준 56곳), GameScene 7,455줄. 맵 연기 테스트는 `MOVED_STAGES`에 새 id를 더하고, 장면 필드가 getter가 된 것(`nightBellStage` → `ferryFog`)도 같은 지문으로 본다.
- 진행 상황 (네 번째 묶음):
  - 지름길이 열릴 때(`openPhysicalPassage`) 맵 장애물을 다시 만들면서 연출이 더한 장애물(감시자, 페른의 수레, 고치)이 빠지던 문제: 장면이 `stageObstacles`로 기억해 두었다가 함께 되살린다.
  - 대화 훅 `dialoguePoses`(대사 줄마다 말하는 사람의 몸짓, 처음 답한 연출)와 `talked`(대화와 퀘스트 반영이 끝난 뒤, 모든 연출). 시아의 매듭(`SIA_KNOT`), 종지기(`BELL_RINGER_STAGE`), 사라진 다섯의 증인(`FERRY_WITNESSES`)을 옮겼다.
  - 대화 뒤에 여는 것(잡화점, 대장간, 페른의 수레, 에일라의 치료, 쉬어 가기, 조안의 배, 핀의 연)은 순수 `story/talkOffers.ts`의 규칙 목록이 고르고, 장면은 `openTalkOffer()`로 열기만 한다. 렌의 지도값 흐름만 장면에 남았다.
  - `mapId` 비교 37 → 31곳, GameScene 7,455 → 7,413줄. 맵 연기 테스트 지문은 그대로다.
- 남은 것: 정원지기 싸움·덫·샘터 버티기, 안개섬 버티기, 축제·습격 무리. 모두 싸움과 묶여 있다. 싸움 쪽은 4단계의 `BossArenaSystem`·`CompanionSystem`과 함께 옮기는 편이 덜 위험하다.

### 4단계: 장면 전체 기능 떼어 내기 (큼) — 완료
- 서로 덜 엉킨 것부터: `AfterglowSystem` → `ResonanceSystem` → `EconomySystem`(골드·가방·장비·물약·보상) → `CompanionSystem`/`AllySystem` → `BossArenaSystem` → `QuestDirector` → `AbsorbSystem`.
- 주인공의 공격·회피·막기 판정(`updateAttackTrace`, `onEnemyStrike` 일대)은 타이밍이 가장 민감하고 가장 많이 얽혀 있다. 맨 마지막에 하거나, 득보다 위험이 크면 GameScene에 남긴다.
- 진행 상황 (첫 묶음): `src/scenes/game/systems/`를 만들었다.
  - `AfterglowSystem`: 잔광 저장, 바닥의 빛, 되찾기(빛이 날아드는 연출), 쓰러질 때 남기기와 쓰러짐 창의 글, 보스 결계 가운데로 옮기기. 골드와 공명 게이지는 장면의 것이라 남길 때 값을 받고, 되찾을 때 돌려줄 값을 알린다.
  - `ResonanceSystem`: 게이지와 저장, 끝나는 시각과 맵을 옮길 때 넘기는 남은 시간, 공명 버튼·F 키, 금빛 고리. 켰을 때의 알림·퀘스트 이벤트·화면 번쩍임과 구슬 그리기(잔광의 금 포함)는 장면이 한다.
  - 둘 다 장면의 `init`에서 새로 만들므로 `resetState()`의 해당 줄이 없어졌다. 장면 곳곳과 화면 테스트가 쓰던 이름(`resonanceCharge`, `resonanceUntil`, `resonanceButton`, `afterglowSave` …)은 getter로 남겼다.
  - GameScene 7,413 → 7,313줄. 맵 연기 테스트 지문은 그대로다.
- 진행 상황 (두 번째 묶음): `EconomySystem`의 첫 부분.
  - 골드·가방과 그 저장, 회복 물약 병(마시기·재사용 시간·채우기·단계 보상·퀘스트 보상)과 그 저장, 가방 소모품의 재사용 시간과 맵을 옮길 때 넘기는 남은 시간.
  - Phaser를 모르는 순수 시스템이라 Node 테스트 `tools/economy-system.test.mjs`(5개)로 확인한다.
  - 장면은 HUD 골드·물약 버튼·팝업·퀘스트 이벤트만 맡는다. 상점·대장간·보상은 계산한 새 가방을 `setInventory`/`receive`/`changeGold`로 넘긴다. `inventory`, `flask`, `nextFlaskAt`, `nextUseAt`은 getter/setter로 남겼다(화면 테스트가 쓴다).
  - GameScene 7,313 → 7,268줄.
- 진행 상황 (세 번째 묶음): `EconomySystem`에 능력치와 장비를 더했다.
  - 캐릭터 저장(분배한 능력치·장비, `loadCharacter(level)`/`saveCharacter`), `setGear`/`setAlloc`.
  - 대장간 강화(`enhance`)·승급(`promote`, 못 하면 `'gold'`/`'material'`)·장신구 거래(`tradeGear`)는 가방과 장비를 한 번에 바꿔 둘 다 저장한다.
  - 퀘스트의 장비 보상(`grantGear`: 무료 승급 → 무료 강화 → 장신구)은 받기 전 장비와 오른 강화 단계를 돌려주고, 장면은 팝업·승급 축하 창·전투 수치 다시 계산만 한다.
  - Node 테스트 3개를 더했다(모두 8개). 장면에는 `character` getter/setter가 남았다(화면 테스트가 쓴다).
  - 상점·대장간 창을 여는 일과 승급 축하 창의 표 만들기(`showGearPromotion`)는 화면이라 장면에 둔다.
  - GameScene 7,268 → 7,225줄.
- 진행 상황 (네 번째 묶음): `CompanionSystem`.
  - 동료(조안)와 함께 싸우는 손님(카야)의 저장·읽기(`load`: 이야기에서 떠난 동료 지우기, 개발 빌드의 `?companion=`, 이 맵의 손님), 정하기(`set`, 손님은 저장하지 않는다), 세우기(`spawn`), 설 자리(`spot`), 주인공 곁으로 옮기기(`bringToHero`), 적이 노릴 수 있는 동료(`fighters`), 패링 뒤 집중(`focus`), 따라오기·싸우기·쓰러졌다 일어나기(`update`).
  - 장면은 좁은 `CompanionHost`(장면, 지금 주인공, 지금 걷는 땅, 설 수 있는 곳)를 건네고, 프레임마다 `CompanionFrame`(연출 중인지, 결계, 적 목록, 수비대와 같은 행동·축복할 아군)을 넘긴다.
  - 장면에는 `setCompanion()`과 getter `companion`, `companionId`, `companionDownAt`(setter 포함)이 남았다(이야기와 화면 테스트가 쓴다). 카야를 서 있는 사람과 바꾸는 `syncGuestCompanion()`과 조안을 나루터에 남기는 `joanStaysAtDock()`은 사람(`npcs`)을 다루므로 장면에 둔다.
  - GameScene 7,225 → 7,169줄.
- 진행 상황 (다섯 번째 묶음): `BossArenaSystem`.
  - 결계의 상태(`arena`, 닫혔는지, 걷히는 중인지, 열린 때), 결계 전의 걷는 땅(`base`), 물러난 사람들(`away`), 고리 그림과 가림막 캐시를 시스템이 갖는다.
  - 열기(`open`: 자리 고르기, 물러날 사람 받기), 경고 중 안으로 이끌기(`pushIn`), 닫기(`close`: 밖에 있던 주인공을 입구로 옮기고 걷는 땅을 고리 안으로 막는다), 걷기(`lift`: 걷는 땅을 되돌리고 돌아올 사람을 알린다), 그리기(`draw`), 결계 자리를 고르는 빈 땅 판정(`openGround`)과 결계 전 땅 판정(`baseContains`).
  - 장면은 좁은 `BossArenaHost`(장면, 맵, 주인공, 걷는 땅 읽기·쓰기)를 건넨다. 대화 자리 빼고 되돌리기, 말풍선, 먼지, 손님 동료 끌어들이기, 잔광 옮기기는 장면에 남았다.
  - 장면에는 getter `arena`(setter 포함), `arenaClosed`, `baseWalkArea`, `awayNpcs`가 남았다(보스 경고·잔광·화면 테스트가 쓴다).
  - GameScene 7,169 → 7,083줄.
- 진행 상황 (여섯 번째 묶음): `AllySystem`.
  - 아군(수비대·동료·손님)의 화살(`shots`), 덫(`traps`, 덫에 묶인 적 `boundUntil`), 주인공의 축복(`blessUntil`)과 그 그림판 셋을 시스템이 갖는다.
  - 싸우는 아군 한 사람의 행동(`acts`: 치기·쏘기·축복·덫), 축복할 아군 목록(`allies`)과 축복 걸기(`bless`), 덫 놓기(`placeTrap`), 밭고랑 덫 자리 놓기·거두기(`syncFixedTraps`), 한 프레임의 화살·덫·축복 고리(`update`), 묶였는지(`trapBound`).
  - 장면은 좁은 `AllyHost`(장면, 주인공, 적 목록, 축복할 아군, 일격이 닿는 길, 말풍선, 먼지)를 건넨다. 일격이 닿는 일(`allyStrike`: 피해·처치·경험치)은 주인공의 일격과 같은 길이라 장면에 둔다.
  - 수비병이 다쳤다 회복하는 일(`syncDefenderRecovery`)은 습격과 그 뒤 퀘스트 단계에 묶여 있어 장면에 남겼다.
  - 장면에는 getter `heroBlessed`, `allyTraps`, `trapBoundUntil`이 남았다(받는 피해와 화면 테스트가 쓴다).
  - GameScene 7,083 → 6,936줄.
- 진행 상황 (일곱 번째 묶음): `QuestDirector` 첫 부분.
  - 순수 모듈 `QuestDirector`(Node 테스트 `tools/quest-director.test.mjs`)가 퀘스트 상태와 그 저장을 갖는다: 만들 때 읽고 고친 결과를 다시 저장, 새 상태로 바꾸기(`commit`, 바뀌기 전 상태를 돌려준다), 받기로 한 서브 퀘스트 들이기(`accept`), 처치·살펴보기 같은 일 세기(`record`: 바뀌기 전 상태와 화면 알림 한 줄), 새로 마친 단계의 중간 보상(`stepRewards`).
  - 살펴보기 자리 위의 이름과 색(서브는 초록, 메인은 노랑)은 `refreshQuests()` 안의 표에서 순수 `story/spotLabels.ts`(`storySpotLabel`)로 옮겼다.
  - 장면에는 getter/setter `quests`(넣기만 한다)와 `saveQuests()`가 남았다(이야기 코드 130여 곳과 화면 테스트가 쓴다).
  - 남은 것: `refreshQuests()`가 맞추는 일(소환, 조사 지점 그림, 머리 위·문 표시)과 대화가 단계를 넘긴 뒤 이어지는 연출(밤·아침·배 건너기·컷신)의 갈래. 연출 갈래는 `talkOffers.ts`처럼 순수 규칙 목록으로 옮기는 것이 다음 차례다.
  - GameScene 6,936 → 6,883줄.
- 진행 상황 (여덟 번째 묶음): 대화·살펴보기 뒤의 연출 규칙.
  - 대화로 단계가 넘어가거나 퀘스트를 마친 뒤, 또는 살펴본 뒤에 이어지는 연출(하룻밤, 다음 날 아침, 배로 건너기, 권속이 일어서는 갈림길로 다시 들어가기, 여관·물가·대장간 컷신, 조안 합류, 시아의 환영, 조안이 잔교에 남기, 창고 문이 열리기)을 고르는 일을 순수 `story/talkScenes.ts`(Node 테스트 `tools/talk-scenes.test.mjs`)로 옮겼다.
  - 연출 하나는 `TalkScene`(`morning`·`night`·`travel`·`reenter`·`cutscene`·`callout`·`joan-joins`·`dissolve-sia`·`joan-stays`)이다. 고르는 함수는 장면에서 부르던 자리 그대로 넷이다: `stepMorningScene`(물약 병이 커지는 알림 뒤로 미룰 수 있어 따로), `talkStepScenes`(완료 보상 앞), `completionScenes`(완료 보상 뒤), `inspectScenes`.
  - 장면은 `playTalkScene()` 하나로 고른 것을 순서대로 하기만 한다. 대화 닫힘 콜백과 살펴보기 콜백의 `if` 갈래 스무 개와 그 import 열네 개가 빠졌다.
  - GameScene 6,883 → 6,842줄.
- 진행 상황 (아홉 번째 묶음): `refreshQuests()`가 맞추는 일.
  - 머리 위 표시(`npcMarker`), 문 안의 사람(`peopleInside`)과 문 위 표시(`doorMarker`), 이 맵에서 살펴볼 자리(`spots`)를 `QuestDirector`가 고른다. 축제·오프닝·떠나는 사람의 표시를 감추는 것은 장면에 남았다.
  - 살펴볼 자리 위의 물건 그림과 ◆ 이름표는 `scenes/game/StorySpotMarkers.ts`가 그린다(`sync`가 지우고 다시 그린다). 장면의 `storyMarkers`는 그 목록을 돌려주는 getter로 남았다(화면 테스트가 읽는다).
  - 퀘스트 단계가 불러내는 적의 장부는 순수 `StoryFoes`(Node 테스트 `tools/story-foes.test.mjs`)로 옮겼다. 다시 나오지 않는 이야기의 적, 낚시꾼의 물 마물, 3장 단계의 적(id마다 한 번)과 덫 사냥의 다시 나오는 덩굴이를 맡는다. 장면의 필드 다섯(`storyEnemies`, `riverAnglers`, `chapterThreeFoes`, `chapterThreeFoeIds`, `respawnFoes`)이 빠졌다. 적을 만드는 일은 장면이 넘긴 함수가 하고, 단계가 지나 물러날 적은 돌려받아 장면이 먼지를 일으키고 물린다.
  - GameScene 6,842 → 6,778줄.
- 진행 상황 (열 번째 묶음): `AbsorbSystem`.
  - 정밀 패링으로 칼에 담은 힘(단수와 속성)과 HUD 뱃지, 그 힘을 실은 첫 명중(`claimElement`, `release`: 서리는 얼림, 부식은 웅덩이), 패링으로 되돌려 보낸 원거리 공격(`reflect`, `updateShots`), 부식 웅덩이가 위에 선 적을 갉는 일과 칼날·발밑 고리·단수 마름모·서리 고리 그리기(`update`)를 옮겼다.
  - Phaser를 직접 쓰지 않는다. 판(`AbsorbPainter`)과 효과·피해 처리는 좁은 `AbsorbHost`로 빌린다. 그래서 Node 테스트 `tools/absorb-system.test.mjs`가 가짜 판과 가짜 적으로 상한·흩어짐·첫 명중·웅덩이·되돌린 공격을 확인한다.
  - 언제 담고(`gainAbsorb`, 잔광의 상한) 언제 흩어지는지(`lose`: 피격·불완전 막기·쓰러짐)와 칼질 피해 배율은 막기·공격 판정과 함께 장면에 남았다.
  - 화면 테스트가 쓰던 `absorb`(넣기 포함), `reflectedShots`, `allyPools`, `gainAbsorb`는 getter와 얇은 메서드로 남겼다.
  - GameScene 6,778 → 6,578줄.
  - 4단계의 시스템은 모두 떼어 냈다. 주인공의 공격·회피·막기 판정(`updateAttackTrace`, `onEnemyStrike` 일대)은 계획대로 장면에 남는다.

### 5단계: 저장 하나로 묶기 (중간) — 완료
- `SaveStore`와 옛 키 옮기기, 백업 저장을 만든다. 옛 저장으로 시작해도 이어지는지 Node 테스트(옮기기)와 화면 테스트(옛 키로 불러오기)로 확인한다.
- 앞 단계와 독립적이라 우선순위를 바꿔 먼저 할 수도 있다.
- 진행 상황: `src/save/SaveStore.ts`(순수, `tools/save-store.test.mjs` 9개).
  - `SaveStore`는 그 자체가 `SaveStorage`다. `browserStorage()`가 localStorage 대신 이것을 돌려주므로, 게임 코드의 `getItem(QUEST_SAVE_KEY)` 같은 부분은 그대로 두었다.
  - 진행 키(`untitled-rpg.`로 시작하고 설정·묶은 저장·백업·시험 키가 아닌 키, `isProgressKey`)는 `untitled-rpg.game`의 칸이 되어 한 번의 `setItem`으로 통째로 쓰인다(`{ v, slices }`). 칸의 내용은 옛 키의 문자열 그대로라 칸마다 지금의 `parse…`가 읽고, 잘못된 칸만 버린다. 설정은 그대로 낱개 키다.
  - 만들 때 낱개로 남은 옛 키를 칸으로 옮기고(낱개 키가 이긴다), 새 저장을 쓴 뒤에만 옛 키를 지운다. 쓰지 못하면 옛 키를 남기고 이번 실행은 메모리에서 읽는다.
  - 쓸 때마다 직전에 제대로 읽거나 쓴 저장을 `untitled-rpg.game.bak`에 남기고, 묶은 저장이 깨졌으면 백업을 읽는다. 깨진 저장은 백업으로 덮지 않는다.
  - 버전은 `GAME_SAVE_MIGRATIONS`의 길이 + 1이다(지금 1). 형식을 바꿀 때 옮기는 함수를 하나 더한다. 더 새 버전(앱을 되돌린 경우)은 칸을 그대로 읽는다.
  - 매번 원래 저장소의 문자열을 보고 바뀌었을 때만 다시 풀어서, 같은 localStorage를 쓰는 다른 `SaveStore`(타이틀·장면·테스트 창구)가 쓴 것도 바로 보인다.
  - 개발 빌드에는 `window.__saves`(같은 `SaveStore`)를 두었다. 화면 테스트가 진행 키를 읽고 바꾸던 `localStorage.getItem/setItem/removeItem` 234곳은 `__saves.…`로 바꾸었다. 테스트 틀이 페이지를 열기 전에 넣는 낱개 키는 옮기기가 칸으로 받으므로 그대로 둔다.
  - 화면 테스트 「옛 저장 키로 시작해도 묶은 저장 하나로 옮겨 이어지고, 설정은 따로 남는다」: 낱개 키만 넣고 불러와 레벨·퀘스트·쉼터가 이어지고, 남은 키가 묶은 저장·백업·설정뿐이며, 묶은 저장을 깨뜨려도 백업으로 이어지는지 본다.

### 6단계: 정리 (작음) — 완료
- `resetState()`에 남은 줄, 쓰지 않게 된 import, 문서(`CLAUDE.md`의 구조 설명)를 정리한다.
- 한 일:
  - `tsc --noUnusedLocals`로 찾은 쓰지 않는 것들을 지웠다. GameScene의 import 3개(`ferryOpen`, `CHAPTER_THREE_SPOT_LABELS`, `countOf`)와 아무도 부르지 않던 `rest()`(쉬기는 `restWithPresentation`/`applyRest`가 한다), `BossHud`의 쓰지 않는 `scene` 필드, 다른 파일의 쓰지 않는 import·상수 5개(`ItemId`, `NpcDef`, `POND_FIRE`, `Motion`, `RIVER_RIGHT`)다.
  - 남은 경고 13개는 화면 테스트가 쓰는 getter(`storyMarkers`, `reflectedShots`, `afterglowSave` …)와 `saveQuests`다. 테스트가 읽으므로 그대로 둔다.
  - `resetState()`에는 장면이 직접 들고 있는 상태만 남았다. 주인공의 공격·회피·막기 상태, UI 객체, 이야기 연출 객체다. 4단계에서 시스템으로 옮긴 상태는 `init()`에서 시스템을 새로 만들면서 함께 초기화되므로 이미 빠졌다. 같은 필드를 두 번 비우는 줄은 없다.
  - `CLAUDE.md`에서 옮기거나 이름이 바뀐 것을 가리키던 곳을 지금 이름으로 고쳤다. `storyEnemies`·`respawnFoes`·`chapterThreeFoeIds`는 `StoryFoes`로, `allyShots`·`placeAllyTrap`·`allyBless`는 `AllySystem`으로, 반사탄은 `AbsorbSystem.reflect`/`updateShots`로, `syncFerryNight`는 `FERRY_NIGHT` 연출로 바꿨다. 그 밖에 `useHealItem`, `reclaimAfterglow`, `acc1`/`acc2`, `fieldPoint`, `inRoom`, `plainTalk`, `NIGHT_FADE_MS`, `SLASH_GROW_MS`도 지금 이름이나 설명으로 고쳤다.

## 5. 다 끝났을 때의 목표

| 항목 | 계획 때 | 목표 | 0~6단계 뒤 | 7~12단계 뒤 |
|---|---|---|---|---|
| `GameScene.ts` | 7,633줄 | 2,500줄 이하 | 6,567줄 | 4,901줄 |
| GameScene 필드 | 145개 | 60개 이하 | 줄었다(같은 방식으로 센 필드 선언 208 → 176) | 클래스 본문의 필드 선언 줄 218(6단계 뒤) → 122 |
| GameScene의 `mapId` 비교 | 79곳 | 5곳 이하 | 32곳 | 19곳(`mapId ===`/`!==`로 센 값; 같은 방법으로 6단계 뒤는 37곳) |
| 새 맵을 넣을 때 GameScene 수정 | 여러 곳 | 등록 한 줄 (또는 없음) | 맵 연출은 등록부 한 줄. 이야기 분기가 있는 맵은 아직 장면도 고친다 | 맵 연출·미리 읽기·사건은 등록부 한 줄 |
| 진행 저장 | 키 19개, 버전 2곳 | 저장 1개 + 백업, 버전 1곳 | 달성(`untitled-rpg.game` + `.bak`, 칸별 버전은 칸 안에 그대로) | 그대로 |

남은 `mapId` 비교 19곳은 개발용 미리보기(갈대밭 몬스터·사람, 동쪽 개울 시험, 스트레스 모드) 약 9곳, 처음 시작(오프닝·방문 기록·동쪽 강변 건너기) 3곳, 맵에 묶인 이야기 규칙 몇 곳(남쪽 들판 나방, 강가 길 까치, 여관 피난, 강가 길 순례자, 나루·안개섬 퀘스트 목표, 안개섬 버티기 실패)이다. 12단계 끝의 정리는 8장 "12단계: 장면 틀·UI 정리"의 맨 끝("12단계 정리")에 있다.

0~6단계 뒤에는 줄 수·필드·`mapId` 비교가 목표에 못 미쳤다. 큰 덩어리가 아직 장면에 남아 있기 때문이다.
- 계획대로 장면에 둔 주인공의 공격·회피·막기 판정
- 습격·버티기·정원지기·샘터 버티기의 진행
- `refreshQuests()`와 대화 흐름(`openDialogue`, `afterTalk`)
- 맵마다 사람을 바꾸는 일(`syncGuestCompanion`, `syncInnEvacuation` …)

이것들을 더 떼어 내려면 새 단계로 계획해야 한다(예: `HeroCombat`, `EncounterSystem`, 대화 흐름 감독).

## 6. 위험과 대응

| 위험 | 대응 |
|---|---|
| `update()` 안 호출 순서가 바뀌어 미묘한 동작이 달라진다 | 연출 객체에 순서를 정하는 `phase`(예: `beforeCombat`, `afterCombat`)를 둔다. 옮기기 전과 같은 자리에서 부르게 하고, 순서 변경은 따로 커밋한다 |
| 장면 재시작 때 객체가 남아 두 번 그려진다 | 모든 객체에 `destroy()`를 두고, 장면의 `shutdown` 때 목록을 비운다. 연기 테스트가 재시작을 포함한다 |
| 휴대폰에서 매 프레임 메모리 할당이 늘어난다 | 목록은 `create()`에서 한 번 만들고, 매 프레임 배열이나 클로저를 새로 만들지 않는다 |
| 이야기 작업과 동시에 진행하면 GameScene에서 충돌이 잦다 | 한 커밋을 작게(맵 하나, 기능 하나) 하고 바로 합친다. 장 하나를 새로 넣는 동안에는 개편을 쉰다 |
| 옮기다가 "겸사겸사" 동작까지 고치게 된다 | 동작 수정은 따로 메모해 두었다가 개편 커밋과 분리한다 |
| 저장 형식을 바꾸다 진행이 날아간다 | 옛 키는 옮기기에 성공한 뒤에만 지우고, 백업 저장을 둔다. 옮기기 함수는 순수 함수로 두고 Node 테스트로 지킨다 |

## 7. 하지 않을 것

- 한 번에 전부 다시 쓰기.
- 게임 전체를 엔티티-컴포넌트 시스템(ECS) 같은 새 틀로 바꾸기. 지금 규모에는 과하다.
- 전부를 이벤트 버스로 잇기. 흐름을 따라가기 어려워진다.
- 순수 모듈에 Phaser 끌어들이기. Node 테스트가 멈춘다.

## 8. 2차 개편 계획 (7~12단계)

0~6단계가 끝난 뒤(2026-12-10) GameScene에 남은 것을 영역별로 세고, 남은 덩어리를 떼어 내는 순서를 정한다. 원칙(2장)과 안전망(맵 연기 테스트, 화면 테스트, Node 테스트)은 그대로 쓴다. 다만 이번에는 손맛이 걸린 전투 코드가 들어 있다. 그래서 7단계에서 전투용 안전망을 하나 더 만든 뒤에 시작한다.

### 8-1. 지금 남은 것 (6,567줄, 메서드 약 260개)

| 영역 | 대표 메서드 | 대략 줄 수 |
|---|---|---|
| 주인공 전투 | `onEnemyStrike`(317), `updatePlayer`(256), `updateAttackTrace`(216), `triggerUnboundCounter`(110), `startAttack`(107), `drawShield`(71), `resolveEnemyHit`, `hurtPlayer`, `startDodge`/`updateDodge`, `updateAttackLunge`, `onJustDodge`, 입력 걸쇠·버퍼, 타격 정지·화면 확대 | 약 1,500 |
| 장면 틀·UI | `update`(260), `resetState`(162), `init`(153), `create`(139), `buildCharacters`(128), `buildUi`(80), `layout`, `buildPause`, `stageContext`, `drawChapterShade` | 약 1,100 |
| 전투 사건 | 보스(`updateBoss`, `spawnBoss`, `startBossRoar`, `onBossDefeated`, `onBossHazard`), 정원지기(`onGardenHazard`, `spawnGardenCreepers`, 비 웅덩이), 안개 버티기(`updateHoldout`, `startHoldout`, `fail`/`finishHoldout`, `updateMistWeaver`), 샘터 버티기, 습격 무리(`syncRaidEnemies`), 결계 연결 (8단계에서 `encounters/`로, 아래 8단계 정리) | 약 650 |
| 대화 흐름 | `openDialogue`(200), `updateInteraction`(74), `openTalkOffer`, `offerSideQuest`, `offerRenRemainder`, `afterTalk`, `enterDoor`, `focusCrowd`, `playTalkScene`, `questEvent`, `refreshQuests` | 약 650 |
| 연출·넘어가기 | 축제(`startFestival`, `finishFestival`, 습격자 걷기·피난), 오프닝, 밤의 종·물가 깨우기·둔한 종, `transitionToMorning`(91), 쉬기 연출, 깨어나기, 연 날리기, 동쪽 강변 건너기 | 약 550 |
| 가진 것·장비 화면 연결 | `giveRewards`, `promoteGearSlot`, `showGearPromotion`, `onItemAction`, `openCharacterPanel`, 물약 병 버튼 | 약 350 |
| 길·지름길 | `loadWorldGates`, `openPhysicalPassage`, `usePassLadder`, `openFerrySwampShortcut`, `checkExit`, `travel` | 약 200 |

남은 `mapId` 비교 32곳은 대부분 `init()`/`preload()`의 미리 읽기(나루·늪·안개섬 사람, 미리보기 몬스터), 연출(`drawChapterShade`의 나루 밤), 조사 지점 그림(`drawStoryProps`), 습격·버티기에 있다.

### 8-2. 순서와 이유

손맛이 걸린 주인공 전투는 가장 위험하므로 맨 뒤(11단계)에 둔다. 그 앞에서는 덜 위험하고 `mapId` 비교를 많이 줄이는 일부터 한다.

| 단계 | 내용 | 크기 | 줄어들 줄 수(어림) |
|---|---|---|---|
| 7 | 전투 안전망: 전투 재생 지문 | 작음 | 0 |
| 8 | 전투 사건을 `Encounter`로 | 큼 | 약 550 |
| 9 | 대화 흐름을 `TalkFlow`로 | 큼 | 약 450 |
| 10 | 연출·넘어가기를 `cutscenes/`로 | 중간 | 약 450 |
| 11 | 순수 판정 `strikeOutcome`만 떼기(사용자 결정: 안전한 범위) | 작음 | 약 150 |
| 12 | 장면 틀·UI 정리 | 중간 | 약 500 |

다 하면 GameScene은 약 4,000줄로 어림한다(11단계를 안전한 범위로 줄였으므로, 처음 어림한 3,000줄보다 약 1,000줄 많다). 주인공 전투 약 1,400줄이 장면에 남으므로 처음 목표인 2,500줄 이하에는 닿지 않는다. 12단계 끝에 다시 재고 5장 표를 고친다.

### 7단계: 전투 안전망 (작음) — 완료

맵 연기 테스트는 사람·출구·연출을 본다. 하지만 패링이 몇 번 났는지, 피해가 얼마였는지 같은 전투의 결과는 보지 않는다. 그래서 주인공 전투를 옮기기 전에 전투 결과를 지문으로 남긴다.

- `tools/combat-replay-browser.mjs`(새, `npm run test:replay`): 정해진 맵에서 정해진 적 앞에 서서, 프레임마다 정해진 입력(공격·회피·막기·차지 패링·공명)을 넣고 고정 간격으로 `game.step()`을 돌린다.
- 무작위를 고정한다. 게임은 `Math.random`만 쓴다(7개 파일: 적의 연타 고르기·정원지기 비 위치, 치명타, 효과 입자 …). 그래서 테스트가 페이지를 열기 전에 시드를 받는 난수로 `Math.random`을 바꿔 끼운다(CDP `Page.addScriptToEvaluateOnNewDocument`). 게임 코드는 고치지 않는다.
- 남기는 지문(시나리오마다): 주인공 체력의 흐름, 입힌 피해 합, 패링·저스트 회피·차지 패링·반사 횟수, 흡수 단계, 공명 게이지, 적 상태 순서(windup → strike …), 처치 시각. `tools/combat-replay.snapshot.json`과 비교한다.
- 시나리오(8개 안팎): 슬라임 3연타, 추적자 연타 패링, 집행자 돌진 통과와 저스트 회피, 물 쏘는 적 반사, 서리 딱정벌레 껍질 막힘, 보스 1·2페이즈 일부, 카야와 함께 싸우기, 흡수 3단계와 원소.
- 완료 기준: 같은 코드로 세 번 돌려 지문이 같다(재현성). 그다음 일부러 `BLOCK.perfectWindowMs`를 1 바꾸면 지문이 달라지는지 확인하고, 되돌린다(민감도).

한 일(2026-12-10):

- `tools/combat-replay-browser.mjs`(`npm run test:replay`, 8개 시나리오, 약 1분)와 `tools/combat-replay.snapshot.json`. 공용 틀 `tools/browser-harness.mjs`에 `addInitScript()`를 더했다.
- 난수: 페이지보다 먼저 도는 스크립트가 `Math.random`을 시드 난수(mulberry32)로 바꾸고 `AudioContext`를 없앤다(소리 쪽 난수 호출이 비동기로 끼어들지 않게). 게임 코드는 고치지 않았다. 시나리오마다 시드를 정하고 `scene.restart()`로 장면을 처음부터 다시 세운 뒤 시작한다.
- 시계: 테스트가 `headlessStep`을 직접 돌린다. 프레임 길이는 8~25ms를 정해진 수열(게임 난수와 따로)로 오간다. 처음에는 16ms로 고정했는데, 그러면 누른 때와 맞은 때의 차이가 늘 16의 배수라서 막기 창이 1ms 바뀌어도 알아채지 못했다. 짧은 차례(12~20ms 12개)를 되풀이해도 차이가 158~163ms와 172~180ms에만 몰려 170이 빈칸에 들었다.
- 손(누르는 규칙): 버튼(공격·막기·회피·공명)과 조이스틱만 쓴다. 그래서 주인공 전투 코드를 옮겨도 그대로 쓸 수 있다. 적의 공격이 닿기 직전에 그쪽으로 조이스틱을 기울이고 막기를 한 번 누른다(돌진은 줄어드는 거리로 닿을 때를 어림한다). 날아오는 물방울도 막는다. 그 밖에는 다가가 벤다.
- 지문: 누른 버튼, 소리 호출(휘두르기·명중 종류·패링 등급과 연속 수·껍질 막힘·파훼·차지 준비…), 적마다 상태와 체력의 바뀜, 주인공 체력·흡수 단계·공명 게이지·느린 시간의 바뀜을 프레임 번호와 함께 적은 기록과 요약. 다르면 처음 갈라진 줄을 보여 준다.
- 시나리오: 슬라임 연타, 추적자 연타의 막기 창 가장자리(베지 않고, 앞서 누르는 시간을 정밀 패링 창 둘레로 바꿔 가며 44번 받는다), 집행자 저스트 회피·반격과 통과 패링, 물방울 반사(되돌린 물방울로 둘 다 쓰러뜨린다), 서리 딱정벌레 껍질(정면 40번 막힘, 뒤로 돌아가 벤다), 1장 보스(포효·물러남·2페이즈), 카야와 함께 싸우기, 흡수 3단계·원소와 공명 켜기.
- 재현성: 전체를 다섯 번, 이름으로 고른 일부를 따로 돌려도 지문이 같았다.
- 민감도: `BLOCK.perfectWindowMs`를 169·171로 바꿔도 지문이 그대로였다. 까닭을 찾아보니 이 값은 처음 값일 뿐이고, 막기를 누를 때마다 실제 창은 `BLOCK.whiffPerfectWindowsMs[0]`(역시 170)로 정해진다. 그래서 그 값을 169·171로 바꿔 보니 둘 다 잡았다(가장자리 시나리오의 첫 갈라짐: 정밀 ↔ 불완전). 저스트 회피 반격 배율 `JUST_DODGE.counterDamage` 3 → 2.9도 잡았다. 3 → 2.99는 피해가 정수로 반올림되어 게임 결과가 같으므로 지문도 같다.
- 알게 된 것: `BLOCK.perfectWindowMs`는 사실상 쓰이지 않았다(초기값과 `gradeParry`의 기본 인자뿐). 사용자의 요청으로 지웠고, 쓰던 곳은 `BLOCK.whiffPerfectWindowsMs[0]`를 읽는다(정밀 패링 창은 이 값 하나다). 전투 재생 지문은 그대로였다.

### 8단계: 전투 사건을 `Encounter`로 (큼)

보스, 중간 보스, 버티기, 습격 무리는 모두 같은 모양으로 흘러간다. 시작 조건을 보고, 경고를 띄우고, 결계를 열고, 적을 부르고, 진행을 돌리고, 끝나면 보상을 기록하고 결계를 걷는다. 이 공통 흐름을 하나의 인터페이스로 묶는다.

```ts
/** 전투 사건 하나: 보스·중간 보스·버티기·습격 무리 */
export interface Encounter {
  readonly id: QuestEncounter | 'raid' | 'boss';
  /** 지금 맵·퀘스트에서 이 사건이 열려 있나 */
  active(quests: QuestState, map: MapId): boolean;
  preload?(load: Preloader): void;
  /** 주인공이 들어오면 경고 → 결계 → 적 부르기 */
  update(now: number, dt: number): void;
  onHazard?(kind: BossHazardKind, enemy: Enemy): void;
  onDefeated?(enemy: Enemy): void;
  exitBlock?(): string | undefined;
  destroy(): void;
}
```

- 새 파일: `scenes/game/encounters/` 아래에 `BossEncounter`(집행자: 경고·포효·장막·웅덩이), `SwampMawEncounter`, `GardenerEncounter`(정원지기: 회복 실패·덩굴이·비 장막·물기둥, `WaterPuddles`), `MistHoldoutEncounter`(안개 버티기, 지금의 `updateHoldout`·`startHoldout`·`fail`·`finish`), `SpringHoldoutEncounter`, `RaidWaves`.
- 맵에 묶인 사건은 기존 맵 연출 등록부(`world/stages/registry.ts`)처럼 맵별로 등록한다(`MAP_ENCOUNTERS`). 그러면 `mapId === 'mist-island'` 같은 분기가 빠진다.
- 좁은 인터페이스 `EncounterHost`: 결계(`BossArenaSystem`), 적 부르기(`StoryFoes`), 보스 HUD, 말풍선, 퀘스트 기록, 잔광 옮기기.
- 순수 부분: 사건의 단계 전환(대기 → 경고 → 싸움 → 끝)을 `combat/encounterFlow.ts`로 떼고 Node 테스트를 붙인다. 버티기와 정원지기는 이미 순수 규칙(`combat/holdout.ts`, `combat/undyingGardener.ts`)이 있으므로 연결만 옮긴다.
- 지킬 것: 적 하나는 기술을 한 번에 하나씩 쓴다는 규칙. 이 단계는 구조만 옮기고 기술 규칙은 건드리지 않는다.
- 묶음: ① 틀과 `RaidWaves` ② 집행자 보스 ③ 늪·정원지기 ④ 두 버티기. 묶음마다 보스 화면 테스트 12개, 맵 연기 테스트, 전투 재생 지문을 확인한다.

한 일 ① 틀과 습격 무리(2026-12-10):

- `scenes/game/encounters/Encounter.ts`(타입): `EncounterDefinition`(`id`, `active?`, `preloadSpawns?`, `create(host)`), `Encounter`(`built?` 사람을 다 세운 뒤 한 번, `questsChanged?` refreshQuests마다, `update?`, `owns?` 그 사건이 부른 적인지, `destroy?`), 좁은 `EncounterHost`(퀘스트, 주인공, 밖에서 들어왔는지, 축제처럼 적을 내면 안 되는 연출, 보스 경고·보스 있음, 적 부르기, 보스 경고 띄우기, 말풍선). 처음 그린 안의 `update`만 있는 모양 대신 습격이 실제로 불리는 세 자리(만들 때·퀘스트가 바뀔 때·매 프레임)를 그대로 옮겼다. `onHazard`·`onDefeated`·`exitBlock`은 그것을 쓰는 보스를 옮기는 ②부터 더한다.
- `EncounterRunner`(Phaser 없음, `tools/encounter-runner.test.mjs`): `StageHost`처럼 `choose` → `preloadSpawns` → `create` → `built`/`questsChanged`/`update` → `destroy`, 그리고 `get(definition)`, `ownerOf(enemy)`. 등록부는 `encounters/registry.ts`의 `MAP_ENCOUNTERS`.
- `RaidWaves`(`village`, `village-north`): 습격이 부른 권속 묶음(`enemies`, 축제 연출의 첫 무리와 보스는 `adopt`), `sync(announce)`(예전 `syncRaidEnemies`), 보스 자리로 다가오기를 기다리는 `awaiting`(예전 `bossAwaitingApproach`)과 그 거리 확인(예전 `updateBoss` 가운데). 보스 경고 자체(`pendingBoss`, `bossWarningEnd`, HUD, 결계)는 ②까지 장면에 남고, 사건은 `host.warnBoss`로 부탁만 한다.
- 순수 흐름 `combat/encounterFlow.ts`(`tools/encounter-flow.test.mjs`): 다가옴 거리 `APPROACH_RADIUS` 460(늪 진흙 아가리도 같은 거리를 쓴다), `withinApproach`, 보스 차례에 할 일 `bossEntry`(`hold`/`await`/`warn`).
- 장면에는 화면 테스트가 쓰는 이름이 남는다: `syncRaidEnemies()`(사건에 넘긴다), 읽기 전용 getter `raidEnemies`, `bossAwaitingApproach`. 습격 권속 미리 읽기는 `encounters.preloadSpawns()`로 바뀌었다.
- 확인: 타입 검사, `npm test` 531개, 전투 재생 지문(그대로). 습격·보스·축제 화면 테스트와 맵 연기 테스트는 이 커밋 뒤에 확인한다.

한 일 ② 보스전의 공통 흐름(2026-12-10):

- `scenes/game/encounters/BossFight.ts`(Phaser 없음, `tools/boss-fight.test.mjs`): 경고 → 결계 열기·주인공 끌어들이기 → 등장(내려앉을 자리, 체력 막대, 외침) → 2페이즈 알림(중간 보스마다 한 번) → 쓰러짐. 장면의 `pendingBoss`·`bossWarningEnd`·`boss`·`midBossPhaseShown`과 `spawnBoss()`, `updateBoss()` 뒷부분이 여기로 왔다. 장면은 `init()`에서 새로 만들고, 좁은 `BossFightHost`(경고 HUD, 흔들림, 결계 비우기·열기·끌어들이기·닫기, 내려앉을 자리, 적 부르기, 등장 효과, 체력 막대, 2페이즈 여부)로 빌려 준다.
- 각 보스는 `warn(now, spawns, name, options)`로 부탁만 한다. `options`는 정해 둔 결계(`arena`), 자기 자리에서 솟아오르기(`rise`, 그 자리가 물러날 집), 등장 외침(`entrance`), 2페이즈에 할 일(`phaseTwo`). 습격의 `host.warnBoss`, 늪 진흙 아가리, 정원지기가 모두 이것을 쓴다. 늪과 정원지기가 언제 깨어나는지(장면의 `updateBoss()` 앞부분)와 쓰러진 뒤의 일(`onBossDefeated`)은 ③에서 각자의 사건으로 옮긴다.
- 장면에는 화면 테스트와 맵 연기 테스트가 읽는 getter `boss`, `bossWarningEnd`가 남는다. 포효(`startBossRoar`, `bossRoarUntil`)는 주인공 입력을 멈추는 일이라 장면에 둔다.
- 확인: 타입 검사, `npm test` 535개, 전투 재생 지문(그대로), 습격·보스·늪·정원지기 화면 테스트.

한 일 ③ 늪 진흙 아가리와 정원지기(2026-12-10):

- `encounters/SwampMaw.ts`(`reed-swamp`): 단계 3에 늪 한가운데 460px(`withinApproach`) 안으로 오면 늪 마물을 흩고(`host.clearMapFoes`) 보스 경고를 띄운다. 등장 외침과 2페이즈 외침도 여기 있다. 싸울 차례에 맵의 사냥터 몬스터를 막는 일은 새 훅 `quietMap()`이 맡는다(장면의 `buildCharacters`가 `encounters.quietMap()`을 묻는다).
- `encounters/UndyingGardener.ts`(`pond-village`): 앞마당 결계 자리에 들어서면 정해 둔 결계에서 솟아오르게 경고하고, 회복 시도와 2페이즈의 물풀 덩굴이(`creepers`, 결계 안 자리에서만, 다시 나오지 않음), 비 장막의 젖은 땅, 기술 그림(연못골 연출의 `GardenSkills`), 쓰러질 때의 무너짐과 덩굴이 풀어짐을 맡는다. 장면의 `gardenCreepers`·`downpourPuddleAt`·`spawnGardenCreepers`·`addDownpourPuddle`이 빠졌다.
- `Encounter`에 훅 셋을 더했다: `quietMap?()`, `hazard?(enemy, kind, hit, now)`(다 맡았으면 true), `defeated?(enemy, now)`. `EncounterRunner`가 그대로 넘긴다. 장면의 `onBossHazard`는 먼저 `encounters.hazard`에 묻고, 주인공이 맞는 일(피해, 넉백, 둔화)과 차지 패링 받아치기만 맡는다. `onBossDefeated`는 결계를 걷은 뒤 `encounters.defeated`를 부른다.
- `EncounterHost`가 늘었다: 이야기 속 적 부르기(`spawnStory`), 늪 마물 흩기, 중간 보스가 살아 있는지, 연출·대화 중인지, 지금 결계, 걸을 수 있는 땅, 물웅덩이, 먼지, 흔들림, 동료 id, 정원지기 기술 그림. `warnBoss`는 `BossWarnOptions`를 그대로 받고, 경고 뒤 부른 적을 넘겨받는 `spawned`가 생겨 습격 보스도 `RaidWaves`가 스스로 넘겨받는다(장면의 `bossFightHost.spawn`에서 `raidWaves.adopt`가 빠졌다).
- 진흙 아가리의 그림 미리 읽기(`preloadMonsterArt('mud-maw')`)와 주인공이 맞는 기술 판정은 장면에 남는다.
- 확인: 타입 검사, `npm test` 540개, 전투 재생 지문(그대로).

한 일 ④ 두 버티기(2026-12-10):

- `encounters/SpringHoldout.ts`(`pond-backwood`): 서브 「카야의 덫」의 샘터 버티기 전체. 샘 앞마당에 들어서면 숲 마물을 흩고 결계를 닫고, `SPRING_WAVES` 세 무리를 `SPRING_WAVE_GAP_MS` 간격으로 부르고, 다 버티면 결계를 걷고 `spring-holdout`을 기록한다. 버티는 동안 출구를 막는 말은 새 훅 `exitBlock()`(장면의 `exitBlockReason`이 맨 먼저 `encounters.exitBlock()`을 묻는다). 장면의 `springHoldout` 필드와 `updateSpringHoldout`이 빠지고, 화면 테스트가 읽는 `springHoldout`은 사건의 `state`를 돌려주는 getter가 되었다.
- `encounters/MistHoldoutFight.ts`(`mist-island`): 퀘스트 14 종 버티기의 흐름. 결계 자리에 들어서면 경고(아래 작은 글) → 결계 → 시작, 매 프레임 진행 막대와 안개 실에 붙잡힘, 성공(종이 울림, 고치 풀림, `mist-holdout` 기록, `HOLDOUT_RELOAD_MS` 뒤 맵 다시 열기), 실패는 장면에 넘긴다. 이 흐름은 주인공이 움직인 뒤에 돌아야 하므로(실에 붙잡히면 그 프레임에 세운다) 새 훅 `afterHero(now, dt)`로 예전 `updateHoldout` 자리에서 부른다. 시온이 쓰러지면 새 훅 `heroDown()`이 버티기를 거두고 본체를 숨긴다.
- `MistHoldout`(Phaser) 자체와 본체 만들기, 실패 대사·다시 시작(`failHoldout`), 칼로 본체를 흩는 일, 고치 베기, 안개 기술 효과는 장면에 남는다. 사건은 `host.startMistHoldout`이 만든 것을 `HoldoutRun`(진행, 이름표, 붙잡힘, 종 울리기, 치우기)으로만 쓴다. `MistHoldout`에 `heroCaught` getter를 더했다. 장면의 필드 `holdout`·`holdoutCaster`·`holdoutWarningEnd`·`holdoutReloadAt`은 사건을 읽는 getter가 되었다.
- `EncounterHost`에 버티기용 창구를 더했다: 이동 중인지, 구르는 중인지, 주인공 세우기, 한 종류만 남기고 적 없애기, 적 숨기기, 결계 열기·닫기·걷기, 보스 HUD(경고·막대 숨기기·버티기 막대), 화면 번쩍임, 퀘스트 기록, 맵 다시 열기, 그리고 안개섬만 쓰는 `startMistHoldout`·`failMistHoldout`·`releaseCocoons`.
- 확인: 타입 검사, `npm test` 545개, 전투 재생 지문(그대로), 맵 연기 테스트 30개(그대로), 전체 화면 테스트 179개 모두 통과. ①~③에서 보스 묶음만 골라 돌릴 때 실패하던 「2단 패링… 보스 산탄 직선 반사…」는 전체 순서로 돌리면 통과한다(앞에 도는 테스트에 따라 달라지는 문제로 보이며, 8단계 이전 커밋에서도 같았다).

8단계 정리: 습격 무리, 보스전의 공통 흐름, 진흙 아가리, 정원지기, 두 버티기가 `scenes/game/encounters/`로 옮겨 갔다. 장면은 6,567줄에서 6,401줄로 줄었다(어림 550줄보다 적다). 주인공이 맞는 기술 판정(`onBossHazard`, `onGardenHazard`), 보스 포효(`startBossRoar`), 안개 버티기의 Phaser 객체와 실패 연출, 갈대밭의 안개를 잣는 자 미리보기(`updateMistWeaver`)는 장면에 남겼고, 사건에 빌려 주는 창구(`encounterHost`, `bossFightHost`)가 늘어난 만큼 줄 수가 덜 줄었다. 대신 사건마다 장면에 흩어져 있던 상태 필드 열세 개가 빠졌고(남은 것은 화면 테스트가 읽는 getter), 사건 여섯 개의 흐름이 Node 테스트로 덮였다(`tools/encounter-runner.test.mjs`, `tools/boss-fight.test.mjs`).

### 9단계: 대화 흐름을 `TalkFlow`로 (큼)

`openDialogue`(200줄)는 다음 일을 한 곳에서 한다. 누구와 말하는지 고르고, 퀘스트에 먼저 묻고, 비용을 묻고, 줄을 고르고, 자세를 고르고, 연다. 닫은 뒤에는 퀘스트를 바꾸고, 연출을 고르고, 단계 보상을 주고, 서브 퀘스트 수락을 묻고, 가게·쉬기를 연다.

- 순수 `story/talkPlan.ts`(새, Node 테스트): 대화 하나를 "무엇을 할지"의 목록으로 바꾼다. `talkPlan(target, quests, context) → TalkStep[]`. 단계에는 `cost-choice`(값 치르기 선택), `lines`, `commit`, `side-offer`, `scenes`, `step-rewards`, `offer`, `ren-remainder`가 있다. 지금 흩어진 판단(`talkTo`, `talkOffer`, `talkStepScenes`, `completionScenes`)을 한 줄로 엮는 일만 하고, 규칙은 새로 만들지 않는다.
- Phaser 쪽 `scenes/game/TalkFlow.ts`: 목록을 차례로 실행한다(대화 상자 열기 → 닫히면 다음 단계). 좁은 인터페이스 `TalkHost`를 받는다.
- `updateInteraction`·`focusCrowd`·`enterDoor`·`setPrimaryAction`(가까운 대상 고르기와 대화 버튼)은 `InteractionSystem`으로 옮긴다.
- 안전망: 대화 관련 화면 테스트가 이미 많다(퀘스트·서브 수락·값 치르기·쉬기·가게). 여기에 `talkPlan` Node 테스트를 장별 대표 대화 20개 안팎으로 붙인다.
- 묶음: ① 순수 `talkPlan`과 장면이 그것을 따르게 ② 실행을 `TalkFlow`로 ③ `InteractionSystem`.

한 일 ① 순수 대화 계획(2026-12-10):

- `story/talkPlan.ts`(Phaser 없음, `tools/talk-plan.test.mjs` 19개): `talkPlan(target, quests, context)`가 말을 건 자리 하나를 계획으로 바꾼다. 대화 상자를 열기 전의 갈래는 `confirm-festival`(축제 전야의 로제타), `ring-bell`(안개섬 사당 종), `apparition`(시아의 환영), `home-bed`(쉴 수 있는지), `clinic-bed`, `inspect`(조사 지점의 줄), `purchase`(값 치르기 창), `talk`이다. `talk`은 퀘스트 결과, 보일 줄, 골드가 모자랄 때의 알림(`short`)과 닫힌 뒤 할 일 `after: TalkStep[]`를 가진다.
- `TalkStep`: `side-offer`(서브 의뢰를 받을지, '나중에'면 `later`), `commit`(상태 바꾸기·단계 보상·값 치르기, 그늘을 늦게 칠지 `deferShade`), `stage-talked`, `learn-skill`, `step-flask`(물약 병이 커지면 알림 뒤 아침), `scene`(`story/talkScenes.ts`가 고른 연출), `callout`, `rewards`, `ren-remainder`, `talk-again`(렌에게 바로 다시 말 걸기), `offer`(`story/talkOffers.ts`), `clear-input`, `phase`(1장의 때가 바뀜: 수확제 연출을 남기고 광장으로, 또는 습격 뒤 아침). 지금까지 `openDialogue`의 닫힘 콜백이 차례로 하던 일을 같은 차례로 적은 것이다. 새 규칙은 없다.
- 계획은 닫힌 뒤의 상태를 퀘스트 결과(`result.state`)로 미리 본다. 예전 코드는 닫힌 뒤 `this.quests`를 읽었지만, `commit`과 그 뒤 읽는 자리 사이에 퀘스트를 바꾸는 일이 없으므로(맵 연출의 `talked`, 기술 배우기, 물약 병 단계 보상) 같다.
- 장면: `openDialogue`가 계획을 고르고 갈래마다 하던 일을 한다. 조사 지점은 `openInspection`, 대화는 `openConversation`(말 걸기 준비 `prepareTalk`, 줄마다 몸짓)과 `runTalkSteps`(단계 실행)로 나뉘었다. `afterTalk`는 `afterTalkSteps`로 빠졌다. 안개섬 종과 환영 자리의 id는 `SHRINE_BELL_ID`, `SIA_APPARITION_ID`로 옮겨 `story/fogApparition.ts`가 가져다 쓴다(Vite 전용 가져오기가 있어 Node 테스트가 읽지 못하므로).
- 확인: 타입 검사, `npm test` 564개, 전투 재생 지문(그대로), 맵 연기 테스트 30개(그대로), 대화 관련 화면 테스트 63개 중 62개 통과. 남은 하나(「여관의 로제타에게 쉬어 가거나…」)는 묶음으로 돌릴 때 앞 테스트가 남긴 저장 때문에 여관에 로제타가 없어 대화를 열기도 전에 멈춘 것으로, 따로 돌리면 바꾸기 전·후 코드 모두 통과한다.

한 일 ② 대화 흐름(2026-12-10):

- `scenes/game/TalkFlow.ts`(Phaser 없음, `tools/talk-flow.test.mjs` 10개): 계획을 차례로 한다. `open(target, confirmed)`가 계획을 고르고 확인 창·대화 상자를 열며, 닫히면 `TalkStep`을 하나씩 한다(서브 의뢰는 '나중에'면 `later`, 렌의 나머지 값, 대화 뒤 상점·쉬기·치료·조안의 배·연). 장면의 일은 좁은 `TalkHost`(퀘스트·맵·골드·체력, 확인 창, 알림, 입력 비우기, 종 울리기, 환영, 쉬기, 치료, 살펴보기, 말 걸기 준비, 줄마다 몸짓, 대화 상자, 상태 바꾸기, 값 치르기, 맵 연출 알림, 기술, 물약 병 단계 보상, 연출, 완료 보상, 서브 수락, 렌의 작별, 상점, 배, 연, 1장의 때)로 빌린다.
- 확인 창의 글은 순수 `story/choicePrompts.ts`(`tools/choice-prompts.test.mjs`)로 옮겼다: `restPrompt`(집 침대와 쉼터들), `purchasePrompt`, `sideQuestPrompt`, `renRemainderPrompt`, `JOAN_BOAT_PROMPT`, `EILA_HEAL_PROMPT`, `KITE_PROMPT`. `ui/StoryChoice.ts`의 `ChoicePrompt`는 여기 것을 쓴다.
- 장면에서 `runTalkSteps`, `openConversation`, `openTalkOffer`, `offerSideQuest`, `offerRenRemainder`가 빠지고, `openDialogue`는 `talkFlow.open`을 부르는 한 줄(화면 테스트가 부르는 이름이라 남긴다)이 되었다. 값 치르기는 `payGold` 하나로 모았다. `openInspection`과 `prepareTalk`는 장면에 남는다(카메라·사람을 다룬다).
- GameScene: 6,401줄 → 6,254줄.
- 확인: 타입 검사, `npm test` 578개 통과. 화면 테스트는 ③과 함께 돌렸다(아래).

한 일 ③ 상호작용(2026-12-10):

- `scenes/game/systems/InteractionSystem.ts`(Phaser 없음, `tools/interaction-system.test.mjs` 7개): 장면의 `updateInteraction`, `focusCrowd`, `findDoorTarget`, `enterDoor`의 몸통과 `crowdFocus`가 여기로 왔다. `update()`가 가까운 자리를 찾고(싸우는 중에는 안개를 잣는 자 곁의 섬 종만), 모여 있는 사람의 이름표를 밝히거나 흐리고, 주 행동 버튼과 머리 위 표시를 바꾸고, 누르면 다리 내리기·늪 지름길·고개 사다리·문·살펴보기·대화·누구와 이야기할지 고르기를 한다. `doorTarget()`은 출구 안내와 문턱 빛이, `enterDoor()`는 출구 안내·조안의 배·화면 테스트가 쓴다. 장면의 일은 좁은 `InteractionHost`(오프닝·퀘스트·맵·사다리·주인공·회피·묶임·전투 여부, 자리 목록, 사람 목록, 버튼·표시, 눌림, 지름길, 대화, 알림, 고르기, 잠긴 문 대사, 이동)로 빌린다. `init()`에서 새로 만든다.
- 버튼이 무엇이 될지(아이콘, 글, 머리 위 표시, 문 표시, 누르면 할 일 `use`)는 순수 `world/interactionButton.ts`의 `interactionButton()`(`tools/interaction-button.test.mjs` 4개), 문이 잠긴 까닭(나루의 밤 알림, 습격·창고·섬 배의 대사)은 그 `doorLock()`이 정한다.
- 장면에는 공격 코드와 화면 테스트가 읽는 `primaryAction`과 `setPrimaryAction`, `talkPressed`, `hideTalkMarker`, 화면 테스트가 부르는 한 줄짜리 `updateInteraction`과 `enterDoor`가 남는다.
- GameScene: 6,254줄 → 6,194줄.
- 확인(②③ 함께): 타입 검사, `npm test` 581개, 전투 재생 지문 8개 그대로, 상호작용 화면 테스트 18개 통과(보스전 결계 하나는 부하로 `Runtime.evaluate` 30초를 넘겨 실패했으나 따로 돌리면 통과), 대화 화면 테스트 63개 중 62개 통과(남은 하나는 ①과 같은 로제타 저장 문제).

### 10단계: 연출·넘어가기를 `cutscenes/`로 (중간)

- `scenes/game/cutscenes/` 아래에 `FestivalCutscene`(축제·습격자 걷기·피난·끝내기), `OpeningCutscene`, `NightBellCutscene`(밤의 종·물가 깨우기), `DullBellCutscene`, `KiteCutscene`, `Transitions`(`transitionToMorning`, 쉬기 연출, 깨어나기, 동쪽 강변 건너기)를 둔다.
- 장면에는 `cutscenes.play(scene: TalkScene)` 하나만 남긴다. 지금의 `playTalkScene`이 고른 것을 그대로 넘긴다.
- `drawChapterShade`(밤·해 질 녘 그늘)는 맵 연출 등록부의 새 훅 `shade(quests) → ShadeKind`로 옮긴다. 그러면 나루 밤의 `mapId` 비교가 빠진다.
- `drawStoryProps`(창고 종·늪 종의 혀·강변 배)도 각 맵의 연출로 옮긴다.
- 안전망: 연출 화면 테스트(오프닝, 축제, 밤의 종, 물가, 둔한 종, 연)와 맵 연기 테스트.
- 묶음: ① 그늘과 이야기 소품을 고르는 순수 규칙 ② 넘어가기(아침 자막, 쉬기, 깨어나기)를 `cutscenes/Transitions` ③ 연출(오프닝, 축제, 밤의 종, 물가, 둔한 종, 연)을 `cutscenes/`로, `playTalkScene`을 `cutscenes.play`로.

한 일 ① 그늘과 이야기 소품(2026-12-10):

- 순수 `story/storyShade.ts`(`tools/story-shade.test.mjs` 5개): `shadeFor(quests, map, interior)`가 그늘의 종류(`ferry-night`, `ferry-night-indoor`, `raid`, `raid-indoor`, `dusk`)를, `SHADE_FILL`이 색과 짙기를 정한다. `storyProps(quests, map)`는 땅에 놓을 이야기 소품(어부 가족 재회, 창고의 종·밀랍 자루·장부, 진흙 속 종의 추)을 그림 이름·자리·높이·깊이로 돌려준다.
- 계획은 맵 연출 등록부의 `shade` 훅이었으나, 그늘은 습격(로웬 두 맵과 실내)·나루의 밤(나루와 여관)·해 질 녘처럼 여러 맵에 걸치므로 맵마다 나누지 않고 한 순수 함수로 두었다. 장면의 `drawChapterShade`와 `drawStoryProps`는 고른 것을 그리기만 하고, 그 안의 `mapId` 비교 7곳이 빠졌다.

한 일 ② 넘어가기(2026-12-10):

- `scenes/game/cutscenes/Transitions.ts`: 아침 자막(`morning(at, map, caption)`, 배로 건너는 그림과 누르면 일찍 넘어가기), 2장 끝 동쪽 강변 건너기(`eastBankCrossing`), 쉬기(`rest(id, options, finish)`: 집 침대·쉼터 모닥불·여관 잠, 체력이 차오르는 막대), 쓰러진 뒤 깨어나기(`awaken`)와 그 둘의 `RestStage`·`AwakenStage`가 여기로 왔다. 장면이 `init()`에서 새로 만들고, 좁은 `TransitionHost`(입력 멈추기·버튼 숨기기, 그 자리에서 다시 시작, 쉬기 적용, 주인공 체력, 내상, 체력 막대, 쉬기 소리, 되돌리기, 깨어날 때 할 말, 대사)로 빌린다. 자막·쉬기는 화면 연출이라 전처럼 그리기 시계를 쓴다.
- 장면에는 `transitionToMorning`과 `playRestStage`가 한 줄로 남고(이야기 연출들이 부른다), 화면 테스트가 읽는 `restStage`·`awakenStage`는 getter가 되었다. `update()`는 `transitions.update(step)` 한 줄로 쉬기·깨어나기 동안 멈춘다.

한 일 ③ 이야기 연출(2026-12-10):

- `scenes/game/cutscenes/Cutscenes.ts`: 대본 연출을 돌리는 틀(`start`: 화면 고정 UI 숨기기, `OpeningDirector`, 대본이 정한 시온의 걸음 `input`·`walkScale`)과 오프닝(`opening`, 끝나면 다시 보지 않게 저장), 1장 수확제(`festival`: 음악, 경보, 주민 피난, 남문을 넘는 권속의 걸음 `updateFestivalRaiders`, 끝나면 권속을 넘긴다), 종소리의 밤(`nightBell`), 물가에서 깨우기(`riverWake`), 둔한 종소리(`dullBell`), 연 날리기(`kite`)가 여기로 왔다. 그 그림 객체(`FestivalStage`, `NightBellStage`, `KiteStage`)도 들고 있다. 장면이 `init()`에서 새로 만들고, 좁은 `CutsceneHost`(시계, 저장소, 주인공, 사람 목록, 맵과 걷는 땅, 밤 그늘, 안개 길, 입력 비우기, 대사, 안내 글, 버튼 숨기기, 되돌리기, 퀘스트 다시 보기, 연의 퀘스트 이벤트, 소리, 화면 번쩍임, 사람 떠나보내기, 이동, 쉬기, 아침 자막, 그늘, 수확제 뒤 광장 바꾸기)로 빌린다.
- 계획과 다른 점: 장면의 `playTalkScene`은 남겼다. 그 갈래 가운데 연출은 `cutscenes.play(id)` 한 줄이 되었지만, 나머지(아침, 밤, 이동, 다시 들어가기, 알림, 조안 합류·남기, 시아 환영 흩기)는 장면의 일(쉬기 저장, `travel`, 동료)이라 그대로 두는 편이 짧다. 수확제가 끝난 뒤 광장 사람을 수비대로 바꾸고 권속을 `enemies`와 `RaidWaves`에 넘기는 일도 장면의 `festivalOver`에 남겼다.
- 장면에는 화면 테스트가 읽는 `opening`, `festivalStage`, `nightBellStage`, `kiteStage`, `festivalRaiders`가 getter로 남는다.
- GameScene: 6,194줄 → 5,766줄(①②③ 합쳐서).
- 확인(①②③ 함께): 타입 검사, `npm test` 593개(`story-shade` 5개 포함), 연출 화면 테스트 31개 통과(오프닝·수확제·종소리·물가·둔한 종·연·쉬기·깨어나기·해 질 녘·창고·늪·2장 끝·처음 화면), 맵 연기 테스트 30개 그대로, 전투 재생 지문 8개 그대로.

### 11단계: 주인공 전투를 `HeroCombat`으로 (가장 큼) — 안전한 범위로 줄임

**사용자 결정(2026-12-10): 안전한 방법으로 한다.** 그래서 11단계는 아래 ④의 순수 판정 `combat/strikeOutcome.ts`(와 그 Node 테스트)만 떼어 내고, `onEnemyStrike`가 그 결과를 쓰게만 바꾼다. 주인공의 공격·회피·막기 연출과 입력(①②③⑤, ④의 Phaser 쪽)은 장면에 그대로 둔다. 아래 묶음 목록은 나중에 다시 정할 때를 위해 남겨 둔다.

한 일(2026-12-10):

- 순수 `combat/strikeOutcome.ts`(새, Node 테스트 `tools/strike-outcome.test.mjs` 12개): 들어온 공격, 친 적(자리·정예·돌진 중·`lastStrikeAt`), 주인공의 막기·회피 상태, 닿는지 묻는 `reaches(x, y)`를 받아 결과 하나를 돌려준다. 판정 순서는 그대로다: 저스트 회피(`just-dodge`) → 회피 무적·닿지 않음(`miss`) → 차지 패링(`charge-parry`) → 정밀 패링(`perfect-parry`, 투사체는 `reflect`, 근접은 `melee`, 부채꼴은 `none`; 동시 다중 타격 연쇄는 `multi`) → 불완전 막기(`guard`) → 패링 직후 보호(`miss`) → 맞음(`hit`). 막기 방향 계산(몸이 겹친 근접은 정면, 막기 부채꼴, 밀어낼 방향, 정예 돌진 직진 통과 `pass`)은 `strikeGuard`가 한다.
- 처음 계획의 결과 이름 중 `parry`·`chain-parry`·`pass-through`는 따로 두지 않았다. 지금 코드에는 일반 `parry`가 없고(불완전 막기는 `guard`), 연쇄 파훼와 직진 통과는 적이 패링을 겪은 뒤(`Enemy.onParried`)에야 정해지기 때문이다. "바뀐 상태"도 돌려주지 않는다. 상태를 바꾸는 일은 사용자가 고른 안전한 범위대로 장면에 남겼다.
- `onEnemyStrike`는 주인공 대신 곁의 아군이 맞는 경우를 먼저 처리하고, 그다음 결과에 따라 흡수·공명·타격 정지·화면 효과·상태 변경을 한다. 칼날 위치는 막아 낸 경우에만 읽는다.
- 확인: 타입 검사, `npm test` 605개 통과, 전투 재생 지문 8개 그대로(완벽 패링 경계, 저스트 회피, 돌진 통과, 반사 포함). 전투 화면 테스트(패링·막기·회피·반사·돌진·흡수·공명·차지·연타·내상·나방·반점·껍질·보스) 45개 중 44개 통과, 남은 보스전 결계 하나는 부하 때문이며 따로 돌리면 바꾸기 전(41초)·후(37초) 모두 통과. 휴대폰(APK)에서 패링·저스트 회피·연타를 손으로 해 보는 확인은 사용자에게 부탁한다.
- GameScene: 5,766줄 → 5,761줄(판정은 빠졌지만 판정에 넘길 입력 묶음과 결과 분기가 들어와 줄 수는 거의 같다).

**사용자 결정(2026-12-10, 휴대폰 확인 뒤): 처음 계획의 ①~⑤를 하나씩 한다.** 묶음마다 전투 재생 지문이 그대로인지 확인한다.

한 일 ①(2026-12-10):

- 순수 `scenes/game/hero/HeroInput.ts`(새, Node 테스트 `tools/hero-input.test.mjs` 9개): 키보드 공격·막기 걸쇠(`attackKeyDown`, `blockKeyDown(repeat)`, 한 프레임에 한 번 꺼내는 `takePresses`), 막기 버퍼(`bufferBlock`: 눌린 프레임에 `BLOCK.parryBufferMs`로 채우고 아니면 걸음만큼 줄인다; `bufferParry`, `wantsParry`, `takeParry`, `dropBlock`), 공격 버퍼(`bufferAttack(time, pressed, notBefore)`: 지난 버퍼를 지우고, 다음 공격까지 쉬는 동안이면 그 뒤까지 남긴다; `wantsAttack`, `takeAttack`), 버튼을 뗄 때까지 공격을 받지 않는 막음(`suppressAttack`, `releaseAttack`), 손을 뗐다 눌러야 하는 막기(`requireBlockRelease`, `noteBlockHeld`, `blockReleased`), `dropBuffers`, `clear`. `init()`의 `resetState()`에서 새로 만든다(공격 막음은 원래 `buildUi()`에서 풀었는데, 새로 만들면 같은 값이다).
- 장면은 버튼·키를 읽어 넘기기만 한다. 히트스톱 중 막기 입력이 패링 히트스톱을 푸는 판단, 버튼 `consumePress()`, `chargeHoldStart`(④로 간다)는 장면에 남았다. 화면 테스트가 쓰는 `attackBufferedUntil`·`keyboardAttackPressed`·`keyboardBlockPressed`·`blockNeedsRelease`는 장면의 getter/setter로 남겼다.
- GameScene: 5,761줄 → 5,745줄.
- 확인: 타입 검사, `npm test` 614개 통과(새 9개 포함), 전투 재생 지문 8개 그대로. 입력 관련 화면 테스트(공격·막기·패링·연타·버퍼·대화·회피·키) 70개 중 69개 통과, 남은 하나(시아의 매듭 대화와 개울가 전투)는 긴 묶음에서 앞 테스트의 상태 때문에 시아를 못 찾은 것으로, 따로 돌리면 통과한다.

한 일 ②(2026-12-10):

- 순수 `scenes/game/hero/HeroDodge.ts`(새, Node 테스트 `tools/hero-dodge.test.mjs` 7개): 회피의 진행(`progress`, `active`), 끝나는 시각(`until`)과 유예를 더한 회피 중(`dodging(time)`), 재사용 대기(`readyAt`, `ready`, `refund`, `capCooldown`), 저스트 회피 판정에 쓰는 시작 시각과 자리(`startedAt`, `origin`), 한 번만 나는 저스트 회피(`justDodged`, `markJust`: 대기를 `cooldownRefundRatio`만큼 줄인다), 미끄러지는 방향과 잔상 간격(`ghostDue`, 45ms). `start(time, from, direction, cooldownMs)`는 무적이 끝나는 시각을 돌려주고, `step(time)`은 적분된 진행 곡선(`dodgeDistanceRatio`)의 차이로 이번 걸음의 거리(`dx`, 세로는 `VERTICAL_SPEED_RATIO`를 곱한 `dy`)를 돌려준다(테스트가 20/30/60/120fps에서 같은 거리임을 확인). `stop()`은 실에 묶임·죽음·보스 포효에서 쓴다. 회피 대기 규칙은 순수 `dodgeCooldownMs(town, fighting, dexScale)`.
- 장면에는 방향 고르기(`dodgeFacingFor`, 그림 방향), 벽을 따라 옮기기(`walkArea.move`), 먼지·잔상 그림, 퀘스트 사건, 저스트 회피의 느린 화면·일섬(`counterUntil`, ③에서 공격과 함께 옮긴다)·적 멈칫·화면 섬광이 남았다. 화면 테스트가 쓰는 `dodgeProgress`·`dodgeUntil`·`dodgeReadyAt`은 장면의 getter/setter로, `justDodged`는 getter로 남겼다.
- GameScene: 5,745줄 → 5,715줄.
- 확인: 타입 검사, `npm test` 621개 통과(새 7개 포함), 전투 재생 지문 8개 그대로. 회피 관련 화면 테스트(회피·저스트·일섬·돌진·대기·패링·막기·묶임·포효·안개) 50개 중 48개 통과. 하나는 화면 테스트가 읽는 `justDodged` getter를 빠뜨려서였고, 넣은 뒤 통과했다. 다른 하나(추적자가 예비 동작 중 따라오는 거리 13.2 < 15)는 회피 코드를 쓰지 않는 테스트로, 따로 돌리면 통과한다.

한 일 ③(2026-12-10):

- 순수 `scenes/game/hero/HeroAttack.ts`(새, Node 테스트 `tools/hero-attack.test.mjs` 14개): 콤보의 상태(`comboStage`, `comboExpiresAt`, `nextAttackAt`, `startedAt`, `stageActive`)와 일섬 기한(`counterUntil`, `openCounter`), 칼질 시작(`begin(time, riposteActive)`: 일섬은 마지막 단계로 나가고 콤보를 처음으로 돌리며, 정밀 패링 뒤 발도 반격은 1단, 기한이 지나면 처음 단계), 다음 칼질 시각 조절(`ready`, `holdUntil`: 회피·패링·차지 패링이 늦추고, `allowBy`: 패링 성공이 앞당긴다), `clearStage`, `resetCombo`, 전진(`startLunge`, `stepLunge(time, canGhost)`: 적분된 `lungeProgress`의 차이로 이번 걸음의 거리와 잔상(일섬 26ms, 3타 44ms 간격)을 돌려주고, 끝나면 `lunge`를 비운다). 자동 조준은 순수 함수 `aimAttack`(입력 → 일섬 대상 → 실에 붙잡힌 대상 → 가까운 적 → 바라보던 쪽, 입력으로 방향을 정한 일섬은 앞쪽의 가장 가까운 적까지), 전진 거리는 `lungeDistanceFor`.
- 장면에는 칼날 쓸기 판정(`updateAttackTrace`), 맞은 적 처리(`resolveEnemyHit`, `shellBlocked`), 전진의 간격 줄이기(`spacingStepScale`)와 벽을 따라 옮기기, 칼질 연출·소리·잔상 그림, 퀘스트 사건(3타)이 남았다. 화면 테스트가 쓰는 `comboStage`·`comboExpiresAt`·`nextAttackAt`·`attackStartedAt`·`attackLunge`·`counterUntil`은 장면의 getter/setter로 남겼다.
- GameScene: 5,715줄 → 5,649줄.
- 확인: 타입 검사, `npm test` 635개 통과(새 14개 포함), 전투 재생 지문 8개 그대로. 공격 관련 화면 테스트(공격·연타·콤보·일섬·반격·발도·돌진·껍질·전진·패링) 45개 모두 통과.

한 일 ④(2026-12-10):

- 순수 `scenes/game/hero/HeroGuard.ts`(새, Node 테스트 `tools/hero-guard.test.mjs` 10개): 막기 상태 18개(막는 중인지, 패링 창의 시작·끝·대기, 헛막기 연타와 미룬 헛막기, 이번 정밀 창, 정밀 패링 체인, 발도 반격 기한, 패링 직후 보호 유예·동시 다중 패링 유예와 이미 막은 적, 차지 충전 시작·완료·차지 패링 창, 리코일·튕겨내기 자세 기한)와 함께 바뀌던 묶음을 메서드로 모았다. 막기 누름(`startParry`: 패링 창이 끝나는 시각을 돌려준다), 대기 중 누르고 있던 막기의 충전(`beginCharge`), 충전(`holdCharge`: 이번에 다 찼으면 true), 떼기(`releaseCharge`: `'unbound'`·`'whiff'`·`'none'`), 매 프레임 정리(`settle`: 막는 중·충전 중을 정하고 헛막기를 기록하거나 미룬다), 막아 냄 공통(`land`), 정밀 패링(`perfect`: 체인 수를 돌려준다), 튕겨내기 자세(`deflect`), 불완전 막기(`imperfect`), 차지 패링 터짐(`unboundCounter`), 칼질 시작(`onSwing`), 막기 창 닫기(`breakBlock`), 자세·충전 풀기(`cancelStance`), 맞음(`hurt`), 쓰러짐(`down`: 막기 창과 자세 기한은 그대로 둔다, 원래 코드와 같게), 버튼 상태(`buttonEnabled`, `cooldownLeft`).
- 장면에는 판정(`strikeOutcome`)을 부르고 그 뒤의 모든 일(흡수, 공명 구슬, 내상 회복, 적 경직·밀어내기, 섬광·소리·화면 흔들림·줌·히트스톱, 결과 카드, 퀘스트 사건, 회피 대기 돌려받기), 차지 패링의 충격파 피해와 반사(`triggerUnboundCounter`), 칼 자세와 검광·충전 고리 그림(`drawShield`), 막기 버튼과 키 읽기가 남았다. 화면 테스트가 쓰는 `blocking`·`parryStartedAt`·`parryUntil`·`parryReadyAt`·`parryWhiff`·`parryChain`·`parryGraceUntil`·`parryMultiUntil`·`guardDeflectUntil`은 장면의 getter/setter로, `parryRiposteUntil`·`activePerfectWindowMs`·`unboundUntil`·`guardPoseUntil`은 getter로 남겼다.
- GameScene: 5,649줄 → 5,495줄.
- 확인: 타입 검사, `npm test` 645개 통과(새 10개 포함), 전투 재생 지문 8개 그대로. 막기 관련 화면 테스트(막기·패링·차지·헛막기·흡수·반사·공명·체인·연타·파훼·포효·장막·물기둥·내상·일섬·발도) 25개 모두 통과.

한 일 ⑤(2026-12-11):

- 순수 `scenes/game/hero/HeroHurt.ts`(새, Node 테스트 `tools/hero-hurt.test.mjs` 9개): 맞을 때 남는 상태 7개(불완전 막기의 내상과 그 회복 시작 시각·소수 누적, 둔화가 끝나는 시각과 배율, 잿빛 반점이 끝나는 시각, 약초 기운)와 그것을 바꾸던 묶음을 메서드로 모았다. 받는 피해(`taken`: 방어력 → 공명 → 축복으로 줄이고 잿빛 반점이면 늘린다; 반점을 넣지 않는 불완전 막기 쪽은 함수 `mitigatedTaken`), 불완전 막기의 내상(`guardInternal`: 줄어든 체력과 입은 양을 돌려준다), 칼·정밀 패링·차지 패링의 즉시 회복(`recover`), 대기 뒤 서서히 회복(`stepHeal`), 내상 상한(`capInternal`), 둔화 셋(`ashDust`: 나방 가루는 시간을 새로 잰다, `corrode`: 잿빛 반점은 더 강한 둔화를 남긴다, `slow`: 웅덩이·진흙·물기둥은 더 긴 시간을 남긴다; 셋 다 이번에 새로 걸렸는지를 돌려주어 장면이 알림을 띄운다), 둔화 풀기(`cure`), 약초 기운(`grantHerb`, `rescaleHerb`, `loseHerb`), 정통으로 맞음(`hit`), 치유소(`clinic`), 내상 지우기(`clearInternal`: 쉬기·쓰러짐).
- 장면에는 `hurtPlayer`(흡수 잃기와 팝업, 막기 풀기, 이동·콤보 끊기, 체력 깎기, 피해 기록, 최대 체력 되돌리기와 알림)와 체력 쓰기, 알림·피해 숫자·화면 흔들림이 남았다. 밀려남(`applyKnockback`)은 `walkArea`·안개 실·흙먼지를 쓰는 Phaser 쪽 일이라 장면에 두었다. 받는 피해 배율의 입력은 `takenScales()`가 모은다. 화면 테스트가 쓰는 `internalDamage`·`slowedUntil`·`herb`는 장면의 getter/setter로, `corrosionMarkUntil`은 getter로 남겼다.
- GameScene: 5,495줄 → 5,449줄.
- 확인: 타입 검사, `npm test` 654개 통과(새 9개 포함), 전투 재생 지문 8개 그대로. 맞음 관련 화면 테스트(맞음·내상·약초·치료·둔화·반점·나방·웅덩이·물기둥·장막·해독·불완전·막기·피해·쓰러짐) 49개 중 48개 통과; 남은 1개(쓰러짐 창의 잔광 확인)는 앞 테스트가 남긴 퀘스트 상태 탓이며 혼자 돌리면 통과한다.

1차 계획에서는 장면에 남기기로 했던 부분이다. 7단계의 전투 재생 지문이 생긴 뒤에야 옮긴다. 손맛이 걸려 있으므로 묶음을 가장 잘게 나누고, 묶음마다 전투 재생 지문이 그대로인지 확인한다.

- ① `HeroInput`(순수): 공격·막기·회피의 키 걸쇠, 버퍼(`attackBufferedUntil`, `parryBufferLeft`), 손을 뗐다 눌러야 하는 막기(`blockNeedsRelease`), 차지 누르기 시작(`chargeHoldStart`). 지금 `resetState()`에 있는 입력 필드 약 15개가 빠진다.
- ② `HeroDodge`: `startDodge`, `updateDodge`, 저스트 회피(`onJustDodge`, 반격 러시 열기), 회피 쿨다운(`dodgeCooldownMs`, 마을 쿨다운). 이동량은 지금처럼 적분된 진행 곡선(`entities/movement.ts`)을 쓴다.
- ③ `HeroAttack`: `startAttack`, `updateAttackLunge`, `updateAttackTrace`(칼날 쓸기 판정), `resolveEnemyHit`, `shellBlocked`, 연타 단계·콤보 만료. "보이는 칼날이 맞힌다"는 규칙과, 세 가지 시간(config, `POSE_STARTS`, 그림)이 맞아야 한다는 규칙은 그대로 둔다.
- ④ `HeroGuard`: `onEnemyStrike`(317줄)를 순수 판정과 연출로 쪼갠다. 순수 `combat/strikeOutcome.ts`(새)는 들어온 공격 하나와 주인공의 막기 상태를 받아 결과(`perfect-parry`, `parry`, `chain-parry`, `charge-parry`, `just-dodge`, `pass-through`, `reflect`, `hit`)와 바뀐 상태를 돌려준다. Node 테스트로 지금 화면 테스트가 보는 경우를 모두 옮겨 적는다. Phaser 쪽은 결과에 따라 흡수·공명·타격 정지·화면 확대·방패 그림(`drawShield`)만 한다. `triggerUnboundCounter`(차지 패링 충격파)도 여기로 온다.
- ⑤ `HeroHurt`: `hurtPlayer`, 내상 회복(`updateInternalHeal`), 밀려남(`applyKnockback`), 약초 기운 잃기, 축복·공명·반점에 따른 받는 피해.
- 장면에는 `heroCombat.update(now, dt, input)`과 적이 부르는 `heroCombat.onStrike(enemy, hit)`만 남긴다. 화면 테스트가 쓰는 이름(`attackTrace`, `parryUntil`, `comboStage` …)은 getter로 남긴다.

### 12단계: 장면 틀·UI 정리 (중간)

- `GameUi`(새): `buildUi`, `layout`, `buildPause`, `applySettings`, 버튼·조이스틱·HUD·미니맵·퀘스트 표시. `layout(width)`는 한 곳에서 부른다.
- `EconomyUi`(새): 상점·대장간·가방·캐릭터 창 열기와 그 결과 처리(`onItemAction`, `promoteGearSlot`, `showGearPromotion`, `giveRewards`의 팝업). 규칙은 이미 `EconomySystem`에 있다.
- `WorldGates`(새): 지름길 열기·사다리·뒷문(`openPhysicalPassage`, `usePassLadder`, `openFerrySwampShortcut`)과 그 저장.
- `init()`/`preload()`의 미리 읽기 분기는 맵 연출 등록부의 `preload` 훅으로 옮긴다(나루 사람, 미리보기 몬스터, 동쪽 강변 건너기).
- `resetState()`는 시스템을 새로 만드는 몇 줄과 장면 고유 상태만 남긴다.
- 끝나면 줄 수, 필드 수, `mapId` 비교 수를 다시 재고 5장 표를 고친다. 2,500줄에 닿지 않으면 남은 것과 이유를 적고, 거기서 멈출지 정한다.

사용자 요청(2026-12-11): 11단계처럼 묶음을 하나씩 한다. 순서는 ① `WorldGates`, ② `EconomyUi`, ③ `GameUi`, ④ 미리 읽기 훅과 `resetState()` 정리.

한 일 ①(2026-12-11):

- `scenes/game/systems/WorldGates.ts`(새, Phaser 없음, Node 테스트 `tools/world-gates.test.mjs` 7개, `init()`에서 새로 만든다): 열림 기록(`untitled-rpg.world-gates`)을 읽고(예전 지름길별 키를 옮기고 지운다, 저장소가 막혀도 registry에 남긴 것을 쓴다) 쓰고, 맵에 들어올 때 이미 연 지름길을 연 모양으로 고르고(`mapFor`), 손잡이를 당기면 연다(`lowerForestBridge`, `openFerrySwampShortcut`: 사라진 청동 전에는 창고 뒷문이 잠겨 있다는 알림, `usePassLadder`: 처음에는 위에서 내리고 그 뒤로는 오르내린다). 열림 여부는 `opened(key)`와 `ferryBackGateOpened(quests)`.
- 장면에는 좁은 `WorldGatesHost`(`gatesHost()`)만 남았다: 소품 그림 바꾸기(`swapProp`), 열린 맵 덮어쓰기와 장애물·길 찾기·월드맵 출구·미니맵 다시 만들기(`applyMap`), 손잡이 자리 빼고 넣기, 알림, 사다리를 오르내리는 화면 전환(`climbLadder`). 장면의 `worldGates` 필드와 `shortcutOpened`·`saveOpenedShortcut`·`loadWorldGates`·`saveWorldGates`·`lowerForestBridge`·`openPhysicalPassage`·`ferryBackGateOpened`·`openFerrySwampShortcut`·`usePassLadder`가 빠졌다.
- GameScene: 5,463줄(11단계 커밋과 원격 커밋을 합친 뒤) → 5,376줄.
- 확인: 타입 검사, `npm test` 662개 통과(새 7개 포함), 지름길 화면 테스트(나무 데크·창고 뒷문, 고갯길 사다리, 통나무 다리, 금 간 벽) 4개 통과, 전투 재생 지문 8개 그대로, 맵 연기 테스트 30개 스냅숏 그대로.

한 일 ②(2026-12-11):

- `scenes/game/systems/EconomyUi.ts`(새, Phaser 없음, Node 테스트 `tools/economy-ui.test.mjs` 9개, `init()`에서 `EconomySystem` 바로 뒤에 새로 만든다): 캐릭터 창의 보기(`characterView`), 캐릭터 창·대장간 열기와 닫기(`openCharacterPanel`, `closeCharacterPanel`: 일시정지에서 열었으면 메뉴로 돌아간다, `returnToPause`), 가방·물품 상점 열기(`openItemPanel`, `shopId`)와 페른의 수레 고르기(`openFernShop`), 창의 결과 처리(`onItemAction`, `allocateStat`, `changeGear`, `enhanceGearSlot`, `promoteGearSlot`, `tradeGear`: 상태 문구와 창 새로 그리기), 승급·물약 병 축하 카드(`showGearPromotion`, `applyFlaskReward`, `showFlaskUpgrade`), 퀘스트 보상·전리품·값 치르기의 머리 위 팝업(`giveRewards`, `collectDrop`, `payGold`). 규칙(골드·가방·장비 바꾸기와 저장)은 그대로 `EconomySystem`에 있다.
- 창(`CharacterPanel`, `ItemPanel`, `UpgradeCelebration`)은 타입으로만 들여오고 좁은 `EconomyUiHost`(`economyUiHost()`)로 빌린다: 시각·퀘스트·레벨·주인공·전투 수치, 느려짐, 창을 열 수 있는지와 열 때 버튼 숨기기, 고르기 창, 일시정지 메뉴·게임으로 돌아가기, `applyCharacterChange`, `refreshInventory`, 팝업, `useBagItem`.
- 장면에 남은 것: `recomputeStats`·`applyCharacterChange`(주인공 그림·HUD를 바꾼다), `drinkFlask`·`refillFlask`·`useBagItem`(주인공 체력·효과·퀘스트 이벤트), `grantStepRewards`(퀘스트 감독과 경험치를 잇는다), `refreshInventory`·`refreshFlaskButton`, 그리고 브라우저 테스트가 부르는 한 줄짜리 옛 이름(`allocateStat`, `enhanceGearSlot`, `promoteGearSlot`, `tradeGear`, `characterView`, `openCharacterPanel`, `openItemPanel`, `onItemAction`). 장면의 `returnToPause`·`shopId` 필드와 `payGold`·`applyFlaskReward`·`showFlaskUpgrade`·`collectDrop`·`giveRewards`·`changeGear`·`showGearPromotion`·`openFernShop`이 빠졌다.
- GameScene: 5,376줄 → 5,147줄.
- 확인: 타입 검사, `npm test` 671개 통과(새 9개 포함), 상점·대장간·가방·캐릭터 창·보상 관련 화면 테스트 19개 통과, 전투 재생 지문 8개 그대로.

한 일 ③(2026-12-11):

- `scenes/game/GameUi.ts`(새, Phaser를 쓰므로 Node 테스트는 없다, `init()`에서 `EconomyUi` 바로 뒤에 새로 만든다): 화면에 고정된 조작과 표시를 만들고 배치한다. `buildControls()`(조이스틱, 행동 아이콘, 공격·회피·막기 버튼, 소리 풀기와 대화 넘기기 터치, 공격·막기·대화·회피·방향 키, HUD), `buildPause()`(설정 읽기, 일시정지 버튼과 메뉴, Esc 키와 안드로이드 뒤로 버튼, 설정 적용, 미니맵·퀘스트 추적·퀘스트 창과 O 키), `buildQuickBar()`(물약 병 버튼과 Q 키, 기술 칸과 1–4 키), `buildMapControls()`(캐릭터 버튼과 C/I 키, 전체 지도, 출구 안내, 미니맵 누르기와 M 키), `applySettings()`(버튼·조이스틱 크기), `layout(width)`(HUD, 조이스틱 자리, 전투 버튼, 일시정지·캐릭터 버튼, 미니맵, 추적, 지도, 퀘스트 창, 출구 안내, 일시정지 메뉴), `destroy()`(뒤로 버튼 듣기 해제).
- 장면과는 좁은 `GameUiHost`(`gameUiHost()`)로 잇는다: 장면·저장소·맵·스트레스 단계·공명 버튼, 전투 버튼 누름을 버릴지, 조이스틱을 잡을 수 있는지, 소리 풀기, 대화 넘기기, 공격·막기 키, HUD 안내 문구와 다시 그리기, 설정 적용 뒤 처리(저스트 회피 창, 다시 배치), 돌아가기, 뒤로 버튼, 캐릭터 창·퀘스트 창·전체 지도 열기, 출구 안내 누르기.
- 장면에는 브라우저 테스트와 장면 코드가 쓰는 옛 이름의 getter(`joystick`, `attackButton`, `dodgeButton`, `blockButton`, `potionButton`, `skillButtons`, `pauseButton`, `characterButton`, `hud`, `pauseMenu`, `settings`, `minimap`, `questTracker`, `questJournal`, `worldMap`, `exitHint`와 키 묶음)가 남고, `buildUi()`는 세 줄, `layout()`은 카메라 범위와 `ui.layout()` 뒤에 창·연출만 배치한다. `onResume`·`openPause`·`onBackButton`·`setQuickButtonsVisible`·`menuOpen`·`drawHud`·`readInput`은 장면에 남는다. 장면의 `buildPause`와 UI 필드 선언·`resetState()`의 UI 줄이 빠졌다.
- 11단계 ⑤에서 빠졌던 장면의 `slowSpeedScale` getter(브라우저 테스트가 읽는다)를 다시 넣었다.
- GameScene: 5,147줄 → 5,004줄.
- 확인: 타입 검사, `npm test` 671개 통과, 화면 테스트 전체 180개 통과, 전투 재생 지문 8개 그대로, 맵 연기 테스트 30개 스냅숏 그대로.

한 일 ④(2026-12-11):

- 처음 화면에서 이어 할 때 어느 맵에서 시작할지(축제 대기 → 로웬 광장, 나루의 밤 → 여관 앞, 안개섬 → 섬 선착장, 다시 뜨는 배를 마쳤는데 동쪽 강변에 아직 가 보지 않았으면 → 강가에서 건너기 연출)를 순수 `scenes/game/startMap.ts`의 `titleResume(quests, festivalSaved, eastBankVisited)`로 옮겼다(Node 테스트 `tools/start-map.test.mjs` 6개). 뒤 규칙이 앞 규칙을 덮어쓰는 옛 순서 그대로이고, 새로 들르는 지역(`visits`)과 건너기 연출 표시(`eastBankCrossing`)를 함께 돌려준다. `init()`의 네 덩어리가 이것 하나로 바뀌었다.
- `preload()`의 맵별 미리 읽기를 맵 연출 등록부의 `preload` 훅으로 옮겼다.
  - 나루 사람과 안개섬·나루의 동작 그림(에반·모르간·조안): 새 `FERRY_PEOPLE_ART`(`world/stages/ferryVillage.ts`)를 나루, 나루 실내 아홉 곳, 갈대밭, 안개섬에 등록했다. 장면의 `islandActionNpcs`가 그쪽으로 옮겨 갔다.
  - 동쪽 강변 건너기 그림: `FERRY_ART.preload`가 다시 뜨는 배를 진행 중이거나 마친 뒤 읽는다. 예전에는 진행 중이거나 이어 하기 표시가 있을 때만 읽었다. 그림 한 장이고 Phaser가 장면을 다시 시작해도 들고 있으므로 이렇게 넓혔다.
  - 안개 버티기 그림(실, 분신, 안개 사람, 안개를 잣는 자): `ISLAND_STAGE.preload`가 버티기 중일 때 읽는다. 갈대밭의 안개를 잣는 자 미리보기는 개발용이라 장면에 남겼다.
  - 진흙 아가리 그림: 새 `SWAMP_MAW_ART`(`world/stages/reedSwamp.ts`)를 갈대밭에 등록했다. 사건(`encounters/`)은 Node 테스트가 읽으므로 Phaser를 쓰는 미리 읽기는 연출 쪽에 두었다.
  - 맵 연기 테스트의 `MOVED_STAGES`에 새 id 두 개(`ferry-people-art`, `swamp-maw-art`)를 옛 필드 없이(`null`) 더해 지문이 그대로다.
- 시간 느낌을 순수 `scenes/game/hero/TimeFeel.ts`(Node 테스트 `tools/time-feel.test.mjs` 5개, `resetState()`에서 새로 만든다)로 옮겼다. 다루는 것은 타격 정지와 패링 타격 정지 풀기, 저스트 회피 슬로 모션, 패링 연쇄·마지막 처치·차지 패링 뒤 서서히 풀리는 슬로(`slowOut`), 패링 화면 확대(`zoom`, `stepZoom`)다. `advance(step)`이 프레임마다 게임 시간 배율을 돌려준다. 장면 필드 열 개가 빠졌고, 화면 테스트가 읽는 `hitStopLeft`·`slowMotionLeft`·`parrySlowOutLeft`는 getter로 남았다.
- `resetState()`에서 `init()`이 바로 뒤에 다시 정하는 값(`defenderInjuries`, `visited`, `stats`, `derived`, `arrival`, 들고 온 체력·약초·공명, 오프닝·축제 재생 여부)을 뺐다. 무엇을 하는 메서드인지 설명을 달았다.
- GameScene: 5,004줄 → 4,901줄.
- 확인: 타입 검사, `npm test` 682개 통과(새 11개 포함), 전투 재생 지문 8개 그대로, 맵 연기 테스트 30개 스냅숏 그대로. 화면 테스트 전체는 180개 중 179개가 통과했다. 실패한 1개("연타와 흡수")는 추적자가 예비 동작 중 따라온 거리가 13.2로 기준(15 초과)에 못 미친 것이다. 바꾸기 전 코드(`bd8174d`)에서도 여섯 번 중 두 번 같은 13.2가 나온다. 무작위에 따라 결과가 갈리는 테스트이고, 이번 변경과는 상관이 없다.

12단계 정리(2026-12-11): GameScene은 4,901줄이다. 2,500줄 목표에는 닿지 않았다. 남은 것과 이유는 아래와 같다.

- 시스템에 빌려 주는 좁은 창구(`talkHost`, `encounterHost`, `bossFightHost`, `cutsceneHost`, `transitionHost`, `interactionHost`, `gameUiHost`, `economyUiHost`, `gatesHost`, `stageContext` …)가 약 600줄이다. 떼어 낸 시스템이 장면의 주인공·사람·효과·저장을 빌려 쓰는 값이라 장면에 있어야 한다.
- 화면 테스트와 장면 코드가 옛 이름으로 읽는 getter와 setter가 156개다. 대부분 한 줄이다. 테스트를 새 이름으로 고치면 빠지지만, 그러면 개편 전후를 같은 테스트로 비교하는 안전망이 약해진다.
- 주인공 전투의 연결부(`updatePlayer`, `updateAttackTrace`, `onEnemyStrike` 뒤의 흡수·공명·효과, `hurtPlayer`, `drawShield`, `triggerUnboundCounter`)가 약 1,000줄이다. 상태와 판정은 11단계에서 순수 모듈로 옮겼다. 남은 것은 칼날 그림·효과·소리·카메라와 얽힌 Phaser 쪽이고, 손맛이 걸려 있다.
- 장면 틀(`update`, `init`, `create`, `buildCharacters`, `refreshQuests`)이 약 600줄이다. 순서가 동작을 정하는 부분이라 나누면 위험(6장)이 크다.

제안: 개편은 여기서 멈추고 이야기 작업으로 돌아간다. 더 줄이려면 창구를 시스템별 파일로 옮기는 일(줄 수만 옮기고 얻는 것이 적다)이나 주인공 전투 연결부를 `HeroCombat`으로 옮기는 일(손맛 위험이 크다)이 남는데, 둘 다 들이는 품에 비해 얻는 것이 적다.

사용자 결정(2026-12-11): 개편은 12단계에서 멈춘다.

그 뒤(2026-12-23): 5·6장과 전투 개편을 거치며 장면이 6,998줄로 다시 커졌다. 사용자가 다시 나누기로 정해 9장(3차 개편, 13단계부터)에서 이어 간다.

### 8-3. 결정이 필요한 것

**사용자 결정(2026-12-10)**: ① 11단계는 안전한 방법으로(순수 판정 `strikeOutcome`만 떼어 낸다), ② 전투 재생 지문은 제안대로 8개 시나리오, ③ 이야기 작업보다 개편을 끝까지 먼저 한다. 아래는 결정 전에 적은 내용이다.

- **주인공 전투를 옮길지(11단계).** 이점은 가장 큰 덩어리(약 1,500줄)가 빠지고, 패링 판정이 Node 테스트로 지켜진다는 것이다. 위험은 손맛이 바뀌는 것이다. 7단계의 전투 재생 지문으로 위험을 줄이지만, 실제 휴대폰에서 손으로 해 보는 확인도 묶음마다 필요하다. 사용자가 원하지 않으면 11단계를 빼고 ④의 순수 판정(`strikeOutcome`)만 떼어 낸다.
- **전투 재생 지문의 범위(7단계).** 시나리오를 많이 넣을수록 안전하지만 테스트 시간이 는다. 8개 안팎(약 3분)을 제안한다. 난수는 테스트 쪽에서 `Math.random`을 바꿔 끼워 고정하므로 게임 코드는 그대로다.
- **이야기 작업과의 순서.** 4장이나 다음 서브 퀘스트를 넣는 동안에는 개편을 쉰다(6장 위험표). 8·9단계는 이야기 코드와 많이 겹치므로, 새 장을 시작하기 전에 끝내 두는 편이 충돌이 적다.

### 8-4. 단계마다 확인

- 구조만 옮기는 커밋: `npm run typecheck`, `npm test`, 관련 화면 테스트, 맵 연기 테스트(스냅숏 그대로), 7단계 뒤로는 전투 재생 지문(`npm run test:replay`, 약 1분, 그대로).
- 단계 끝: 화면 테스트 전체(지금 178개).
- 11단계(`strikeOutcome`)는 끝난 뒤 휴대폰(APK)으로 패링·저스트 회피·연타를 직접 해 보는 확인을 사용자에게 부탁한다.

## 9. 3차 개편 (13~18단계)

사용자 요청(2026-12-23): "객체지향과 SOLID, 유지보수성, 가독성 등의 관점을 중점으로 해서 어떻게 코드를 분리하거나 나눌지 생각해줘." 8장 보스를 넣기 전에 끝낸다. 원칙은 2장 그대로이고, 아래에 이번에 더한 것을 적는다.

### 9-1. 왜 다시 커졌나 (4,901줄 → 6,998줄)

맵·대화·보스 싸움은 커지지 않았다. 이들은 등록부 한 줄로 늘어난다. 커진 곳은 11단계가 일부러 남겨 둔 "주인공 전투의 연결부"였다. 새 손맛(일섬·발도, 스타일 랭크, 붕괴 마무리, 서리 창 패링, 바닥 공격)이 올 때마다 들어갈 객체가 없어서 장면의 긴 메서드 안에 쌓였다.

| 나눌 신호 | 바꾸기 전 |
|---|---|
| 한 메서드가 여러 일을 한다 | `updateAttackTrace` 301줄, `updatePlayer` 260줄, `drawShield` 162줄, `executePierceFlash` 146줄 |
| 같은 흐름이 여러 벌 있다 | 차지 패링 2벌(적·서리 창), 불완전 막기 2벌, "정통으로 맞았을 때" 뒤처리 8벌 |
| 종류마다 갈래가 는다 | 바닥 공격마다 `if (kind === …)` 덩어리 |
| 그림의 실제 형식을 묻는다 | `instanceof HeroSprite` 47곳 |
| 같은 순서가 세 곳에 적혀 있다 | 열린 창 확인, 창의 입력, 뒤로 가기 |

그래서 이번에는 줄 수가 아니라 **"다음 기능이 들어갈 자리를 만드는 것"**을 목표로 삼았다.

### 9-2. 나누는 기준

- **단일 책임**: "왜 바뀌는가"로 나눈다. 칼질의 판정(`combat/swingReach.ts`), 칼질의 진행(`HeroBlade`), 칼의 궤적 그림(`SwingTrail`)은 바뀌는 까닭이 다르다.
- **개방-폐쇄**: 갈래가 늘어날 자리는 표나 목록으로 만든다. 새 바닥 공격은 `HAZARD_RULES`에 한 줄, 새 창은 `OverlayStack` 목록에 한 줄, 새 휘두름 연출은 `EnemyCues`의 표에 한 줄이다.
- **리스코프 치환**: 창은 모두 `Overlay`, 바닥 공격은 모두 `HazardRule`이라는 같은 약속을 지킨다. 부르는 쪽은 종류를 묻지 않는다.
- **인터페이스 분리**: 객체마다 자기 `…Host`에 쓰는 것만 적는다. 예를 들어 `HeroAim`은 맵이나 저장을 볼 수 없다. 공통으로 쓰는 것은 `HeroCombat` 형식에서 `Pick`으로 고른다.
- **의존성 역전**: 객체는 `GameScene`도 서로도 직접 import하지 않는다. `HeroKit` 한 곳에서만 만들고 잇는다. 그래서 가짜 `Host`를 넣어 Node에서 시험할 수 있다(`tools/hero-combat-fixture.mjs`).
- **너무 잘게 나누지 않는다**: 한 곳에서만 쓰는 짧은 계산은 그 객체 안에 둔다. 상속은 쓰지 않는다.

### 9-3. 만든 것

주인공 전투(`src/scenes/game/hero/`):

| 객체 | 맡은 일 |
|---|---|
| `HeroKit` | 아래 객체들을 만들고 이어 준다. 규칙은 없다. 장면은 `heroKitHost()` 하나만 준다 |
| `HeroCombat` | 형식만: 객체들이 함께 쓰는 것(시각, 몸, 막기·회피·공격 상태, 연출 …) |
| `HeroAim` | 누구를 어느 쪽으로 칠지 |
| `HeroBlade` / `SwingTrail` | 칼질의 시작·전진·명중 / 칼의 궤적 |
| `FlashFinisher` | 일섬과 뇌광 발도, 뒤늦게 터지는 베임, 붕괴한 적 찾기 |
| `ShatterBlow`, `ResonanceBurst`, `ShellContact` | 파쇄 일격의 명중 / 공명이 터지는 충격 / 등딱지에 튕김 |
| `GuardStance` / `GuardPainter` | 막기 버튼에서 자세까지 / 막기 그림 |
| `HeroParry` | 정밀·불완전·차지 패링. 적의 공격과 사건의 투사체가 같은 흐름을 쓴다 |
| `EnemyStrikes` | 적의 공격이 누구에게 어떻게 닿았는지(`strikeOutcome`의 결과)를 나눠 준다 |
| `HeroDamage` | 맞았을 때의 뒤처리 하나(`land`)와 피해 하나(`take`) |
| `GroundHazards` | 막을 수 없는 바닥 공격의 표 |
| `JustDodge`, `HeroGains`, `StyleMeter`, `HeroWalk`, `CombatCamera` | 저스트 회피의 보상 / 공명·힘·내상 회수 / 스타일과 콤보 / 걸음 / 카메라 |

장면 전체에 걸친 것:

| 객체 | 맡은 일 |
|---|---|
| `scenes/game/CombatFeedback.ts` | 효과·소리·HUD·흔들림·멈칫·숫자를 한 이름으로 부르는 창구. 전투 객체는 그리는 도구를 하나하나 몰라도 된다 |
| `scenes/game/EnemyCues.ts` | 적이 예고하고 휘두르는 순간의 연출 |
| `scenes/game/OverlayStack.ts` | 게임을 멈추는 창들의 목록. 열린 창, 입력, 뒤로 가기가 이 하나를 따른다 |
| `scenes/game/systems/CombatGuide.ts` | 전투 가이드 카드, 버튼 반짝임, 수련의 준비 |
| `combat/BreakReticle.ts` | 붕괴한 적 위의 조준 표시 |
| `combat/flashDash.ts`, `combat/swingReach.ts`, `audio/swingCue.ts`, `core/random.ts` | 순수 규칙: 일섬의 길, 칼질이 닿는 범위, 휘두르는 소리의 때, 정수 뽑기 |

### 9-4. 단계

- **13단계: 안전망 넓히기 — 완료.** 전투 재생에 시나리오 다섯을 더해 13개로 만들었다(일섬·발도, 서리 창, 바닥 공격 …). `REPLAY_DETAIL=1`은 연출을 부른 순서와 값까지 적는다. 숫자를 1px 옮긴 것도 잡는다.
- **14단계: 주인공 전투를 객체로 — 완료.** 9-3의 첫 표.
- **15단계: 창과 가이드 — 완료.** `OverlayStack`, `CombatGuide`.
- **16단계: 단위 테스트 — 완료.** `tools/hero-damage.test.mjs`, `hero-parry.test.mjs`, `hero-swing.test.mjs`, `overlay-stack.test.mjs`(36개).
- **17단계: `combat/Enemy.ts`에서 보스를 떼어 내기 — 끝.** 아래 9-6.
- **18단계: 빌드 용량 — 조사 끝, 결정 대기.** 아래 9-7.

동작이 일부러 달라진 것은 하나다. 단축키(C/I, M, O)를 프레임마다 한 번 읽으므로, 다른 창이 열려 있을 때 누른 단축키가 그 창을 닫은 뒤에 뒤늦게 먹지 않는다.

### 9-5. 결과와 남긴 것

| 항목 | 전 | 뒤 |
|---|---|---|
| `GameScene.ts` | 6,998줄 | 4,710줄 |
| 60줄이 넘는 메서드 | 16개 | 9개(그중 5개는 창구와 `init`·`create`) |
| `instanceof HeroSprite` | 47곳 | 15곳 |
| 가장 긴 전투 메서드 | 301줄 | 115줄(`updatePlayer`, 순서를 정하는 일) |

장면에 남긴 것과 까닭:

- 창구(`talkHost`, `encounterHost`, `heroKitHost` …): 객체에게 장면을 빌려 주는 배선이다. 파일을 옮겨도 의존은 그대로라 얻는 것이 없다.
- `update`, `init`, `create`, `buildCharacters`, `refreshQuests`: 순서 자체가 동작이다.
- 갈대밭의 안개를 잣는 자 미리보기(`updateMistWeaver`, `startHoldout`): 개발용이다.
- 화면 테스트가 읽는 옛 이름의 getter: 개편 전후를 같은 테스트로 견주는 안전망이다.

### 9-6. `combat/Enemy.ts`에서 보스 떼어 내기 (17단계, 끝)

나누기 전 `Enemy.ts`는 3,903줄이고 `midBoss === …` 갈래가 32곳이었다. 여섯 보스의 기술이 필드, 상태 이름, `start/update/end/clear` 네 벌로 한 클래스에 들어 있어 새 보스를 넣으면 갈래마다 한 줄씩 늘었다. 지금은 2,544줄이고 `midBoss === …` 갈래는 없다. 게임의 동작은 그대로다.

**구조 (`src/combat/bosses/`)**

| 파일 | 맡은 일 |
| --- | --- |
| `BossSkills.ts` | 계약. `BossSkills`(고르기·진행·끊김·치우기), 필요한 보스만 채우는 `AttackTweaks`, 기술이 빌려 쓰는 몸 `BossBody`, 한 프레임의 세상 `SkillTurn`, 끊김에 버티는 방식 `SkillGrip` |
| `SkillCaster.ts` | 함께 쓰는 뼈대. 지금 쓰는 기술 하나, 다음 기술까지의 쉼, 안광 한 번, 물러나기 |
| `ExecutionerSkills` · `SwampMawSkills` · `UndyingGardenerSkills` · `BramDuelSkills` · `FrostManeSkills` · `LotusMotherSkills` · `RuanDuelSkills` | 보스 하나의 기술. 수치와 판정은 예전처럼 순수 모듈(`frostMane.ts` 등)에 있다 |
| `SwampMawPainter` · `FrostManePainter` · `LotusPainter` | 그 보스의 그림. Phaser를 쓰는 쪽은 여기뿐이다 |
| `registry.ts` | 어느 보스가 어떤 생김새와 기술 객체를 쓰는지. 보스 이름을 아는 곳은 여기 하나다 |

- **몸은 보스를 모른다.** `Enemy`는 `BossSkills`만 부르고, 기술 객체는 `Enemy`가 아니라 `BossBody`만 안다(의존성 역전). 그래서 기술 객체는 Phaser 없이 가짜 몸으로 검사한다(`tools/boss-skills.test.mjs`).
- **상태는 `'skill'` 하나.** `garden`, `lotus`, `duel`, `bear`, `volley`, `veil`과 진흙 아가리의 `dive`를 합쳤다. 패링, 기절, 밀림을 상태 이름 목록으로 가르던 곳은 기술의 `grip`(`steady`, `flinches`, `parryable`, `unbreakable`)에 묻는다. 눈더미 두더지의 `dive`는 보통 몬스터의 것이라 `Enemy`에 남는다.
- **보스만의 값은 `enemy.skillsOf('frost-mane')`로 읽는다.** 등록부의 `BossSkillBook`이 돌려줄 타입을 정한다.
- 날아가는 것의 그림(`EnemyShot`의 `animate`, `splash`)은 쏜 쪽이 정한다.

**새 보스를 넣는 법:** 순수 규칙 하나, `…Skills` 하나(필요하면 `…Painter`), `registry.ts` 한 줄, 사건(`encounters/`) 하나와 그 등록 한 줄. `Enemy.ts`는 고치지 않는다.

**확인한 방법:** 옮기기 전 코드로 보스 장면 10개를 더해 전투 재생을 23개로 넓히고, `REPLAY_DETAIL=1` 기록(효과 호출의 값과 5프레임마다 화면 그림의 해시 `~그림`)을 떠 두었다. 옮긴 뒤의 기록이 23개 모두 같다. 재생하는 동안 `Date.now`도 재생 시계를 따른다(트윈이 실제 시간을 따라 그림이 달라졌다).

**`Enemy.ts`에 남긴 것:** 연계(`bossMoves.ts`)와 그 궤적, 거리 재기, 포효와 2페이즈 물러남, 돌진. 여러 보스가 함께 쓰는 몸의 동작이라 보스 하나의 것이 아니다. 다음에 나눈다면 일반 몬스터의 특기(튀기, 웅크리기, 파고들기, 물대포)를 같은 방식으로 떼어 내는 것이 차례다.

**나눈 뒤에 고친 것:** 수련 어미가 2페이즈에서 거듭 피어나기 말고는 기술을 거의 쓰지 않던 버그. 기술 사이에 연계를 한 번 넣는 규칙이 1페이즈 연계(`strings`)만 세고 2페이즈 연계(`phaseTwoStrings`)를 세지 않았다. 나누기 전부터 있던 것이라 전투 재생이 같은 것을 확인한 뒤 따로 고쳤고, 수련 어미의 두 장면만 다시 적었다. 6장에 더해진 루안의 결투 자세 그림도 `RuanDuelSkills`로 옮겼다(제 기술은 없고 연계의 자세만 그린다).

### 9-7. 빌드 용량 (18단계, 조사 끝 · 결정 대기)

2026-12-23에 새로 빌드한 `dist`는 약 200MB이고, 그 가운데 195MB가 WebP다. 코드는 4.4MB뿐이라 그림을 다뤄야 줄어든다.

| 방법 | 지금 | 뒤 | 화질 |
|---|---|---|---|
| 바닥 그림을 원본 PNG에서 품질 80으로 다시 압축 | 69.3MB | 44.3MB | 원본에서 바로 압축하므로 두 번 깎이지 않는다. 남쪽 들판과 안개섬을 실제 크기로 견주어 차이가 보이지 않았다 |
| 작은 PNG를 무손실 WebP로 | 약 4.2MB | 약 2.8MB | 똑같다 |

- 나머지 WebP를 지금 파일에서 다시 압축하는 것은 권하지 않는다. 이미 손실 압축한 것을 한 번 더 깎게 되고, 인물·몬스터의 가장자리가 먼저 상한다.
- 빌드에 들어가지만 쓰이지 않는 그림이 있는지는 아직 모른다. 스모크에서 불러온 그림을 세어 보았으나 개발 서버의 모듈 요청이 섞여 가려내지 못했다.
- 그림이 바뀌는 일이므로 사용자가 정한 뒤에 한다. 품질은 `tools/build_map_art.py`에 있다.

### 9-8. 확인 (2026-12-23)

타입 검사, `npm test` 1,078개, 화면 테스트, 전투 재생 13개, 맵 연기 테스트 92개를 통과했다. 전투 재생은 바꾸기 전 코드에서 적어 둔 자세한 기록(`REPLAY_DETAIL=1`)과도 같았다. 맵 연기 테스트의 스냅숏은 고치지 않았다. 화면 테스트 둘은 옛 함수를 가로채고 있어서 새 객체를 가로채도록 고쳤다.

### 9-9. 멈칫하는 두 곳 (2026-12-26)

**창은 처음 열 때 만든다.** 맵에 들어갈 때마다 글자 약 520개를 만들었는데 보이는 것은 25개뿐이고 나머지는 닫힌 창의 것이었다. 여덟 창(일시정지, 월드맵, 퀘스트 창, 마물 수첩, 캐릭터 창, 가방·상점, 고르기, 쓰러짐)을 `scenes/game/GamePanels.ts`로 옮기고 `LazyPanel`로 감쌌다. 프레임마다 도는 검사는 이미 만든 창(`made`)만 본다. 대화창, 축하 카드, 전투 가이드, 범위 안내는 글자가 몇 개뿐이라 그대로 둔다.

**배경음악은 조금씩 만든다.** 한 곡을 한 번에 합성하던 것을 `audio/bgmSynth.ts`의 `BgmRender`로 나눠, 프레임 사이에 4ms씩 만든다. 결과는 옛 합성과 바이트까지 같다. 보스 음악은 맵에 들어올 때 미리 만든다.

| 같은 컴퓨터에서 잰 값 | 전 | 뒤 |
|---|---|---|
| 로웬 두 맵을 오갈 때 `create()` | 208~369ms | 40~55ms |
| 카르가스가 나타날 때 게임 계산의 긴 프레임 | 33ms, 56ms | 25ms 아래 |
| 창을 처음 열 때(그 맵에서 한 번) | 11~61ms | 21~120ms |
| 다시 열 때 | 5~14ms | 2~10ms |

만드는 시간이 창을 여는 순간으로 옮겨 갔다. 게임이 멈춰 있을 때라 조작에는 영향이 없고, 열지 않은 창의 몫은 들지 않는다.
