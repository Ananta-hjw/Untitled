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

### 3단계: 이야기가 무거운 맵 옮기기 (큼) — 진행 중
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

### 4단계: 장면 전체 기능 떼어 내기 (큼)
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

| 항목 | 계획 때 | 목표 | 0~6단계 뒤 |
|---|---|---|---|
| `GameScene.ts` | 7,633줄 | 2,500줄 이하 | 6,567줄 |
| GameScene 필드 | 145개 | 60개 이하 | 줄었다(같은 방식으로 센 필드 선언 208 → 176) |
| GameScene의 `mapId` 비교 | 79곳 | 5곳 이하 | 32곳 |
| 새 맵을 넣을 때 GameScene 수정 | 여러 곳 | 등록 한 줄 (또는 없음) | 맵 연출은 등록부 한 줄. 이야기 분기가 있는 맵은 아직 장면도 고친다 |
| 진행 저장 | 키 19개, 버전 2곳 | 저장 1개 + 백업, 버전 1곳 | 달성(`untitled-rpg.game` + `.bak`, 칸별 버전은 칸 안에 그대로) |

줄 수·필드·`mapId` 비교는 목표에 못 미쳤다. 큰 덩어리가 아직 장면에 남아 있기 때문이다.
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
