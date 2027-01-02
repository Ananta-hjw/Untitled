// 전투 사건의 약속 (docs/refactor-plan.md 8단계). 타입만 담는다.
//
// 보스, 중간 보스, 버티기, 습격 무리처럼 퀘스트가 부르는 싸움은 GameScene에 `if (this.mapId === …)`로 넣지 않고
// EncounterDefinition을 만들어 encounters/registry.ts의 그 맵 목록에 등록한다. 장면은 EncounterRunner를 거쳐
// 등록된 사건을 차례로 부르기만 한다. 흐름(대기 → 경고 → 싸움 → 끝)의 순수 규칙은 combat/encounterFlow.ts.
//
// 생명주기 (장면이 맵에 들어올 때마다 새로 만든다)
//   active?  → 이 맵·퀘스트 상태에서 쓸지 (preload 전에 한 번 정한다)
//   preloadSpawns? → 미리 그림을 읽어 둘 적
//   create   → 사건 객체 만들기 (장면의 create 중)
//   built?   → 주인공과 사람을 다 세운 뒤 한 번 (buildCharacters)
//   questsChanged? → 퀘스트가 바뀔 때마다 (refreshQuests)
//   update?  → 매 프레임 게임 시계로 (dt는 초). 보스 차례(updateBoss) 안에서 주인공이 움직이기 전에 부른다
//   afterHero? → 매 프레임, 주인공이 움직인 뒤 (보스 포효·이동·메뉴 중에는 부르지 않는다)
//   owns?    → 이 사건이 부른 적인지
//   quietMap? → 이 사건이 도는 동안 맵의 사냥터 몬스터를 내지 않는지 (buildCharacters)
//   quarry?  → 이 적이 주인공 대신 노릴 자리 (없으면 보통처럼 주인공이나 동료를 노린다)
//   hazard?  → 보스 기술이 터질 때. 다 맡았으면 true (주인공 피해와 차지 패링은 장면이 맡는다)
//   defeated? → 보스나 중간 보스가 쓰러졌을 때
//   heroDown? → 주인공이 쓰러졌을 때 (버티기를 거둔다)
//   exitBlock? → 맵 출구를 막는 말 (보스 결계 다음에 묻는다)
//   walkScale? → 주인공의 걸음에 곱할 배율 (무거운 짐, 깊은 진흙)
//   snares?  → 이 사건이 바닥에 놓아 두는 덫 자리 (다시 놓이는 덫: AllySystem.syncFixedTraps)
//   crewPosts? → 길드 단원이 적이 없는 동안 서서 지킬 자리 (없으면 주인공을 따라다닌다)
//   busy?    → 쫓아오는 적이 없어도 싸움이 한창인지 (그동안 공격 단추가 문이나 대화로 바뀌지 않는다)
//   event?   → 퀘스트가 세는 사건(처치, 패링, 마무리 …)이 일어났을 때. true면 퀘스트에 적지 않는다
//   destroy? → 장면이 끝날 때 (scene.restart 포함)
import type { BossTitle } from '../../../combat/bossTitles.ts';
import type { Arena } from '../../../combat/bossArena';
import type { GardenSkills } from '../../../combat/GardenSkills';
import type { HazardKind } from '../../../combat/Enemy';
import type { EnemyKey } from '../../../combat/monsterTypes';
import type { ArenaPost } from '../../../entities/companion';
import type { DialogueLine } from '../../../story/dialogues';
import type { RaidSpawn } from '../../../story/chapterOne';
import type { QuestEvent, QuestState } from '../../../story/quests';
import type { HoldoutFailure } from '../../../combat/holdout';
import type { MapId, Point } from '../../../world/maps';
import type { BossSpawn, BossWarnOptions } from './BossFight';
import type { HoldoutRun } from './MistHoldoutFight';
import type { GearId } from '../../../items/equipment';
import type { OpeningStep } from '../../../story/opening';
import type { MindTrialDef, TrialScore } from '../../../story/mindTraining';
import type { FightGuideId } from '../../../story/tutorial';
import type { BlizzardPainter } from '../../../world/blizzardPainter';
import type { SanctumPainter } from '../../../world/sanctumPainter';
import type { SwampPainter } from '../../../world/swampPainter';
import type { HillPainter } from '../../../world/hillPainter';
import type { MinePainter } from '../../../world/minePainter';
import type { ShutterPainter } from '../../../world/shutterPainter';
import type { RescuePainter } from '../../../world/rescuePainter';
import type { ShieldPainter } from '../../../world/shieldPainter';
import type { WardPainter } from '../../../world/wardPainter';
import type { MorningCaption } from '../cutscenes/Transitions';
import type { MimicStep } from '../../../combat/stepMimic';
import type { HuntResult } from '../../../combat/guildHunt';
import type { GuildYardPainter } from '../../../world/guildYardPainter';
import type { DrillScore } from '../../../story/guild';
import type { GuildHuntPainter } from '../../../world/guildHuntPainter';
import type { WagonPainter } from '../../../world/wagonPainter';

/** 사건이 장면에 요청하는 전투 효과음 */
export type EncounterSound = 'heavy' | 'frost-crack' | 'roar' | 'warn';

/** 사건이 장면에서 빌려 쓰는 것. E는 장면의 적(Enemy). 묶음마다 필요한 만큼만 늘린다. */
export interface EncounterHost<E> {
  readonly mapId: MapId;
  quests(): QuestState;
  /** 주인공 (장면을 만드는 중이라 아직 없으면 undefined) */
  hero(): Point | undefined;
  heroAlive(): boolean;
  /** 패배·재진입·재접속처럼 밖에서 이 맵에 들어와 장면을 만들었는지 */
  arrived(): boolean;
  /** 축제 연출처럼 싸울 적을 내면 안 되는 연출이 도는 중인지 */
  holdSpawns(): boolean;
  /** 보스 경고가 도는 중인지 */
  bossWarning(): boolean;
  /** 보스가 나와 있는지 */
  bossPresent(): boolean;
  /** 적 하나를 불러 장면의 적 목록에 넣는다 */
  spawn(at: RaidSpawn): E;
  /** 다시 나오지 않는 이야기 속 적 하나를 불러 장면의 적 목록에 넣는다 (StoryFoes). hpScale로 보스 소환 몹 체력 등을 보정할 수 있다. */
  spawnStory(key: EnemyKey, x: number, y: number, level: number, hpScale?: number): E;
  /** 아직 싸우는 적인지 */
  fighting(enemy: E): boolean;
  /** 보스 경고를 띄운다: 경고가 끝나면 spawns를 부른다 (scenes/game/encounters/BossFight.ts) */
  warnBoss(spawns: readonly BossSpawn[], name: string, options: BossWarnOptions<E>): void;
  /** 이야기 속이 아닌 살아 있는 적을 모두 없앤다 (중간 보스와 단둘이 싸울 때) */
  clearMapFoes(): void;
  /** 이야기 속 중간 보스가 살아 있는지 */
  midBossAlive(): boolean;
  /** 오프닝·연출이 도는 중인지 */
  cutscene(): boolean;
  /** 대화 창이 열려 있는지 */
  talking(): boolean;
  /** 지금 결계 (없으면 undefined) */
  arena(): Arena | undefined;
  /** 걸을 수 있는 땅인지 */
  walkable(x: number, y: number): boolean;
  /** 젖은 땅(물웅덩이)을 하나 남긴다 (물웅덩이가 있는 맵에서만) */
  puddle(x: number, y: number, now: number, scale: number, lifeMs: number): void;
  gapBreach?(lane: 'west' | 'east', now: number): void;
  dust(x: number, y: number, count: number, now: number, spread: number): void;
  shake(ms: number, intensity: number): void;
  /** 함께 다니는 동료의 사람 id (없으면 undefined) */
  companionId(): string | undefined;
  /** 연못골 연출이 그리는 정원지기의 기술 (pond-village가 아니면 undefined) */
  gardenSkills(): GardenSkills | undefined;
  callout(text: string): void;
  /** 게임을 멈추고 대사를 보여 준다. 닫히면 done */
  speak(lines: readonly DialogueLine[], done?: () => void): void;

  // ---- 버티기가 쓰는 것 (8단계 ④)
  /** 맵을 옮기는 중인지 */
  traveling(): boolean;
  /** 주인공이 구르는 중이거나 막 구른 뒤인지 */
  heroDodging(): boolean;
  /** 주인공을 그 자리에 세운다 (안개 실에 붙잡혔을 때) */
  stopHero(): void;
  /** 그 종류만 남기고 살아 있는 적을 모두 없앤다 (이야기 속 적 포함) */
  clearFoesExcept(kind: EnemyKey): void;
  /** 적을 쓰러뜨리고 숨긴다 */
  vanish(enemy: E): void;
  /** 결계: 정해 둔 자리에 열고(clearPeople이면 고리 안의 주민도 물러난다), 닫아 가두고, 걷는다 */
  openArena(fixed?: Arena, clearPeople?: boolean): void;
  closeArena(): void;
  liftArena(): void;
  /** 보스 HUD: 경고(아래 작은 글), 막대 숨기기, 버티기 진행 막대 */
  showWarning(name: string, now: number, subtitle?: string, title?: BossTitle): void;
  updateWarning(now: number): void;
  hideWarning(): void;
  hideBossBar(): void;
  /** 보스 이름 카드 (칭호 위에 큰 이름): 버티기 싸움이 시작될 때 */
  titleCard(name: string, title: BossTitle, now: number): void;
  holdoutBar(progress: number, label: string, detail: string, markers?: readonly number[]): void;
  /** 처음 맞붙는 싸움의 안내 창을 한 번 띄운다 (본 적이 있으면 띄우지 않는다). 띄웠으면 true */
  fightGuide(id: FightGuideId): boolean;
  flash(color: number, alpha: number, ms: number): void;
  /** 퀘스트 사건을 기록한다 (버티기를 끝낸 처치) */
  record(event: QuestEvent): void;
  /** 같은 맵을 다시 연다 (at이 없으면 주인공 자리에서) */
  reopenMap(at?: Point): void;
  /** 퀘스트 14: 안개를 잣는 자를 일으키고 종 버티기를 시작한다 (에반·모르간·섬 연출이 없으면 undefined) */
  startMistHoldout(now: number, events: { fail(failure: HoldoutFailure): void; succeed(): void }): { run: HoldoutRun; caster: E } | undefined;
  /** 시온이 쓰러지지 않은 버티기 실패: 그 장면의 대사 뒤 버티기 처음으로 */
  failMistHoldout(failure: HoldoutFailure): void;
  /** 안개섬 고치가 풀린다 */
  releaseCocoons(): void;

  // ---- 4장 오해의 결투 (encounters/BramDuel.ts)
  /** 주인공의 체력 */
  heroHealth(): { hp: number; maxHp: number };
  /** 주인공이 더 떨어지지 않을 체력 (0이면 보통처럼 쓰러질 수 있다) */
  setHeroFloor(hp: number): void;
  /** 보스를 쓰러뜨리지 않고 보스전을 끝낸다: 체력 막대를 숨기고 결계를 걷는다 */
  endBoss(): void;
  /** 쓰러뜨리지 않고 끝나는 싸움의 승부가 났다. 끝 연출보다 먼저 알린다(기억 속의 대련은 여기서 끝나 뒷이야기가 없다) */
  fightOver(won: boolean): void;
  /** 진행 저장의 한 조각 (save/SaveStore.ts) */
  readSave(key: string): string | null;
  writeSave(key: string, value: string): void;
  /** 장신구를 건넨다 (머리 위에 띄운다) */
  giveGear(ids: readonly GearId[]): void;
  /** 그 사람을 숨기거나(at 없음) 그 자리에 다시 세운다 */
  standNpc(id: string, at: Point | undefined): void;
  /** 현재 자리에서 이벤트 자세를 보인다. */
  poseNpc?(id: string, action?: string): void;
  /** 화면 UI를 숨기고 짧은 연출 대본을 한다. 끝나면(건너뛰어도) finish */
  playScript(steps: OpeningStep[], finish: () => void): void;

  // ---- 4장 서리갈기 곰 (encounters/FrostMane.ts)
  /** 범위(inside) 안의 싸우는 동료가 source 쪽에서 damage만큼 맞는다. 맞은 동료가 있으면 true */
  hurtCompanionIn(inside: (x: number, y: number) => boolean, source: Point, damage: number): boolean;

  // ---- 4장 메인 3 눈사태 길·하겔의 시험 (encounters/AvalancheRoad.ts, HagelTrial.ts)
  /** 게임 시계 (ms) */
  now(): number;
  /** 눈보라 고개 연출이 그리는 눈사태·하겔의 기술 (blizzard-pass가 아니면 undefined) */
  blizzard(): BlizzardPainter | undefined;
  /** 갈대밭 늪 연출이 그리는 도망치는 장면 (reed-swamp가 아니면 undefined) */
  swamp(): SwampPainter | undefined;
  /** 안쪽 성소 연출이 보여 주는 싸움 앞뒤의 파수꾼 (north-ruins-sanctum이 아니면 undefined) */
  sanctum(): SanctumPainter | undefined;
  /** 순례 협곡 연출이 굴리는 하얀 수레 (pilgrim-gorge가 아니면 undefined) */
  wagon(): WagonPainter | undefined;
  // ---- 11장 병실의 손님·방패선 (encounters/WardVisitor.ts, ShieldLine.ts)
  /** 치유원 병실 연출이 그리는 꽃잎 벽 (그 연출이 없으면 undefined) */
  ward(): WardPainter | undefined;
  /** 벽 밑 길 연출이 그리는 방패선 (plateau-foot이 아니면 undefined) */
  shields(): ShieldPainter | undefined;
  // ---- 13장 바위 협곡 (encounters/HillStirs.ts, StoneClad.ts, CeilingHold.ts)
  /** 바위 협곡 연출이 놓는 돌 언덕 (stone-gorge가 아니면 undefined) */
  hill(): HillPainter | undefined;
  /** 옛 갱도 연출이 그리는 더미와 천장 (old-mine이 아니면 undefined) */
  mine(): MinePainter | undefined;
  /** 해받이 마을 연출이 여닫는 신호대의 덧문 (sunlit-village가 아니면 undefined) */
  shutter(): ShutterPainter | undefined;
  /** 해받이 마을을 구하는 날의 무대가 그리는, 카이렌이 짚은 자리 (그 날이 아니면 undefined) */
  rescue(): RescuePainter | undefined;
  /** 주인공이 칼을 휘두르는 중인지 */
  heroSwinging(): boolean;
  /** 서 있는 사람이 적을 한 번 벤다. scale은 주인공의 한 칼에 견준 배율, name은 머리 위에 띄울 기술 이름 */
  allyBlow(id: string, enemy: E, scale: number, name: string): void;
  /** 자막 뒤 그 맵의 그 자리에서 다음 시간을 연다 */
  turnTo(at: Point, map: MapId, caption: MorningCaption): void;
  /** 적이 아닌 것(눈사태, 하겔의 기술, 진흙 아가리)이 주인공을 친다. 무적·대화 중이면 맞지 않는다. 맞았으면 true */
  groundHit(hit: GroundHit): boolean;
  /** 주인공을 다른 자리로 옮긴다 (다시 시작할 때). 하던 회피는 멈춘다 */
  placeHero(at: Point): void;
  /** 기둥·불벽·솟은 땅이 주인공을 그 앞으로 밀어낸다. 하던 회피와 그 무적은 그대로 이어진다 */
  nudgeHero(at: Point): void;

  // ---- 1장 마음속 수련 (encounters/MindTrial.ts)
  /** 지금 하는 도전 (마음속 수련 중이 아니면 undefined) */
  mindTrial(): MindTrialDef | undefined;
  /** 한 판이 끝났다: 점수를 적고 결과 창을 연다 */
  finishMindTrial(score: TrialScore): void;
  /** 연속 베기의 마지막 일격(또는 저스트 회피 반격)을 휘두르는 중인지 */
  heroFinishing(): boolean;
  /** 사건 효과음 (눈사태·서리 균열·포효 등) */
  sound?(cue: EncounterSound): void;
  /** 사건의 패링 가능한 투사체·강돌진(하겔의 서리 창·방패 파동·방패 밀치기 등)을 막기·정밀 패링·차지 패링으로 판정한다 */
  parryProjectile?(from: Point, dir: Point, damage: number, source?: E, chargeOnly?: boolean, label?: string): 'perfect' | 'unbound' | 'imperfect' | 'none';
  /** 사건의 보스 예고 안광(parry=황금 패링, charge=진홍 차지 패링, dodge=보라 회피 전용) */
  glint?(x: number, y: number, kind: 'parry' | 'charge' | 'dodge', leadMs?: number): void;
  /** 지금 하고 있는 동작과, 이어진 동작을 가르는 시작 시각 (3타·반격·일섬·파쇄 일격은 heavy) */
  heroAct?(): { readonly step: MimicStep; readonly at: number } | undefined;
  /** 주인공의 막기·정밀 패링 구간 여부 (피오와의 겨루기 등) */
  heroGuard?(): { readonly blocking: boolean; readonly perfect: boolean };
  /** 무손실 재시작 시 주인공 체력을 되돌린다 */
  healHero?(): void;
  /** 별채 길드 터 동행 토벌 결과 처리 (승리 시 보상 지급, 패배 시 무손실) 및 복귀 */
  finishGuildHunt?(result: HuntResult): string;
  /** 시온의 레벨 (토벌 적이 따라 오른다) */
  heroLevel?(): number;
  /** 덫에 걸려 있는 적인지 */
  snared?(enemy: E): boolean;
  /** 길드 마당의 불 항아리처럼 사람이 아닌 것이 적을 친다. scale은 주인공의 한 칼에 견준 배율 */
  blowFrom?(from: Point, enemy: E, scale: number): void;
  /** 토벌 터와 밤의 마당 무대가 그리는 짐수레·문양·등불 (길드 토벌이 아니면 undefined) */
  hunt?(): GuildHuntPainter | undefined;
  returnToGuildTown?(): void;
  /** 낮의 길드 마당 무대 (guild-town이 아니면 undefined) */
  yard?(): GuildYardPainter | undefined;
  /** 허수아비를 벤 기록을 적고, 화면에 띄울 글을 돌려준다 */
  finishDrill?(score: DrillScore): string;
}

/** 적이 아닌 것이 주인공을 칠 때 */
export interface GroundHit {
  /** 쓰러졌을 때의 창에 보일 이름과 레벨 (-1이면 레벨을 쓰지 않는다)과 기술 */
  readonly name: string;
  readonly level: number;
  readonly what: string;
  readonly damage: number;
  /** 친 쪽 (이 반대로 밀려난다)과 밀려나는 세기 (적의 밀치기 배율) */
  readonly from: Point;
  readonly push: number;
  readonly slow?: { readonly scale: number; readonly ms: number; readonly callout: string };
  /** 피해 숫자의 색 */
  readonly color?: string;
}

/** 사건이 바닥에 놓아 두는 덫: 자리와 묶는 시간, 다시 놓이기까지의 시간, 크기 */
export interface SnareLayout {
  readonly spots: readonly Point[];
  readonly bindMs: number;
  readonly rearmMs: number;
  readonly radiusX: number;
  readonly radiusY: number;
}

/** 적이 주인공 대신 다가가는 자리 */
export interface Quarry extends Point { readonly alive: boolean }

export interface Encounter<E> {
  built?(): void;
  questsChanged?(): void;
  update?(now: number, dt: number): void;
  afterHero?(now: number, dt: number): void;
  owns?(enemy: E): boolean;
  quietMap?(): boolean;
  quarry?(enemy: E): Quarry | undefined;
  /** 이 싸움 동안 손님 동료가 지킬 자리 (보스전이 아닌 버티기에서도 동료를 배치한다) */
  companionPost?(): ArenaPost | undefined;
  hazard?(enemy: E, kind: HazardKind, hit: boolean, now: number): boolean;
  defeated?(enemy: E, now: number): void;
  heroDown?(): void;
  exitBlock?(): string | undefined;
  walkScale?(): number;
  /** 놓아 둘 덫 자리 (없으면 undefined) */
  snares?(): SnareLayout | undefined;
  crewPosts?(): readonly Point[] | undefined;
  busy?(): boolean;
  event?(event: QuestEvent): boolean;
  destroy?(): void;
}

export interface EncounterDefinition<E, T extends Encounter<E> = Encounter<E>> {
  readonly id: string;
  active?(quests: QuestState, map: MapId): boolean;
  /** 그림을 미리 읽어 둘 적 (어느 단계에서든 나올 수 있는 것) */
  preloadSpawns?(quests: QuestState, map: MapId, readSave: (key: string) => string | null): readonly { readonly key: EnemyKey }[];
  /** 지금 다가가면 설 정해진 결계 (고리 그림을 미리 구워 둔다). 싸울 단계가 아니면 undefined */
  nextArena?(quests: QuestState, map: MapId, readSave: (key: string) => string | null): Arena | undefined;
  create(host: EncounterHost<E>): T;
}

export type EncounterRegistry<E> = Partial<Record<MapId, readonly EncounterDefinition<E, Encounter<E>>[]>>;
