// 이야기 연출 (10단계 ③, docs/refactor-plan.md): 대본 연출(OpeningDirector)을 돌리는 틀과
// 오프닝, 1장 수확제(권속이 남문을 넘어오는 걸음과 주민 피난 포함), 2장의 종소리의 밤·물가에서 깨우기·둔한 종소리, 서브 9 연 날리기.
// 장면의 일(사람 목록, 대사, 소리, 이동, 쉬기, 아침 자막, 수확제가 끝난 뒤 광장을 습격 상태로 바꾸기)은 좁은 CutsceneHost로 빌린다.
// 대본의 시간은 장면의 게임 시계를 따른다(OpeningDirector). 장면이 init()에서 새로 만든다.
import Phaser from 'phaser';
import { Enemy } from '../../../combat/Enemy';
import { MonsterSprite } from '../../../combat/MonsterSprite';
import type { Character } from '../../../entities/Character';
import { HeroSprite } from '../../../entities/HeroSprite';
import { Npc } from '../../../entities/Npc';
import { SIA_UNLIT_LANTERN } from '../../../entities/npcStoryActions';
import type { SaveStorage } from '../../../entities/saveData';
import type { DialogueLine } from '../../../story/dialogues';
import { BONFIRE, FEAST_TABLES, FESTIVAL, FESTIVAL_RAIDERS, FESTIVAL_SAVE_KEY, FESTIVAL_WALK_SCALE, RAIDER_ENTRY_MS } from '../../../story/festival';
import { FERRY_NIGHT_START, FERRY_RIVERBANK, FERRY_SMITHY } from '../../../story/chapterTwo';
import { DULL_BELL, DULL_BELL_STEPS, INN_NIGHT, INN_SLEEPWALK_SPEED, NIGHT_BELL_INN, NIGHT_BELL_WALK_SCALE, RIVER_WAKE_STEPS } from '../../../story/nightBell';
import { OPENING, OPENING_HINT, OPENING_SAVE_KEY, OPENING_WALK_SCALE, type OpeningStep } from '../../../story/opening';
import type { RestPointId } from '../../../story/restPoints';
import { BRONZE_ART, placeBronzeProp } from '../../../world/bronzeArt';
import { KiteStage } from '../../../world/KiteStage';
import type { MiniGame } from '../../../world/MiniGame';
import type { GameMap, MapId, Point } from '../../../world/maps';
import { npcExitPath } from '../../../world/npcExitPath';
import { DEPTH_LIGHTING, VIEW_HEIGHT } from '../../../config';
import { FestivalStage } from '../../FestivalStage';
import { NightBellStage } from '../../NightBellStage';
import { OpeningDirector } from '../../OpeningDirector';
import type { MorningCaption } from './Transitions';
import { CartRide, type CartRideTools } from './CartRide';
import { ForgeBellows, type ForgeBellowsTools } from './ForgeBellows';
import { RiverCrossing, type RiverCrossingTools } from './RiverCrossing';
import { StageGame, type StageGameTools } from './StageGame';
import { FestivalGames, type FestivalGameTools } from './FestivalGames';
import { hideScreenUi, restoreScreenUi, type Hideable } from './screenUi';

/** 남문을 넘는 동안 연출로 움직이고, 끝나면 그대로 첫 전투에 참여하는 권속 */
export interface FestivalRaider {
  readonly enemy: Enemy;
  readonly path: readonly Point[];
  readonly startedAt: number;
}

export interface CutsceneHost {
  readonly scene: Phaser.Scene;
  /** 게임 시계(ms) */
  readonly now: number;
  readonly storage?: SaveStorage;
  readonly hero: Character;
  readonly npcs: readonly Npc[];
  npcById(id: string): Npc | undefined;
  /** 연출에만 나오는 사람을 세운다(말 걸기 자리는 없다) */
  addExtra(npc: Npc): void;
  readonly map: GameMap;
  walkable(x: number, y: number): boolean;
  /** 화면 고정 UI를 숨길 때 남겨 둘 밤 그늘 */
  readonly shade: Phaser.GameObjects.GameObject | undefined;
  /** 나루의 밤 연출(FERRY_NIGHT)이 물 위에 깔아 둔 안개 길 */
  readonly ferryFog: NightBellStage | undefined;
  /** 카메라가 시온을 따라갈 때 시온 발보다 위로 두는 거리 */
  readonly cameraOffsetY: number;

  clearAttackInput(): void;
  /** 떠 있거나 기다리는 알림을 거둔다 */
  clearCallouts(): void;
  stopJoystick(): void;
  say(lines: readonly DialogueLine[], done: () => void, onLine?: (index: number) => void): void;
  closeDialogue(): void;
  setHint(text: string): void;
  /** 화면 버튼과 머리 위 표시를 숨긴다(연 날리기 실패 뒤 핀의 말) */
  hideButtons(): void;
  resume(): void;
  refreshQuests(): void;
  /** 연이 바람을 타면 퀘스트에 알린다 */
  kiteFlown(): void;
  startFestivalMusic(): (() => void) | undefined;
  playRaidAlarm(): void;
  screenFlash(color: number, alpha: number, ms: number): void;
  sendNpcAway(npc: Npc, path: Point[], speed: number, keepStoryAction: boolean): void;
  travel(to: MapId, at: Point): void;
  rest(id: RestPointId, options: { overnight?: boolean; interrupted?: boolean }, finish: () => void): void;
  morning(at: Point, map: MapId, caption: MorningCaption): void;
  drawShade(): void;
  /** 수확제가 끝났다: 광장 사람을 습격의 수비대로 바꾸고 권속을 첫 무리로 넘긴다 */
  festivalOver(raiders: readonly Enemy[]): void;
  /** 축제 전야의 놀이가 더 빌리는 일 */
  readonly gameTools: FestivalGameTools;
  /** 6장 손수레 밀기가 더 빌리는 일 */
  readonly cartTools: CartRideTools;
  readonly forgeTools: ForgeBellowsTools;
  readonly crossingTools: RiverCrossingTools;
  readonly stageGameTools: StageGameTools;
}

/** 짧은 연출에서 시온이 걷는 빠르기 (쓰지는 않지만 대본 실행기가 받는다) */
const SCRIPT_WALK_SCALE = 0.6;

export class Cutscenes {
  private readonly host: CutsceneHost;
  /** 지금 도는 대본 연출. 없으면 undefined */
  director?: OpeningDirector;
  /** 대본이 정한 시온의 걷는 방향(조이스틱 대신) */
  readonly input = new Phaser.Math.Vector2();
  /** 지금 연출의 걷는 빠르기 (오프닝·축제가 다르다) */
  walkScale = OPENING_WALK_SCALE;
  /** 연출 동안 숨겨 둔 화면 고정 UI (끝나면 다시 보인다) */
  private hidden: Hideable[] = [];
  festivalStage?: FestivalStage;
  festivalRaiders: FestivalRaider[] = [];
  /** 퀘스트 6 "밤의 종소리"의 종소리·안개 길 */
  nightBellStage?: NightBellStage;
  /** 서브 9 연 날리기 장면 (열려 있는 동안 게임은 멈추고 이 장면만 움직인다) */
  kiteStage?: KiteStage;
  private kiteHidden: Hideable[] = [];

  /** 1장 축제 전야의 놀이 */
  readonly festivalGames: FestivalGames;
  /** 6장 「바람 쐬는 날」의 손수레 밀기 */
  readonly cartRide: CartRide;
  /** 8장 「두 번째 벼림」의 풀무 밟기 */
  readonly forgeBellows: ForgeBellows;
  /** 9장 「강과 고개를 넘어」의 강 건너기 */
  readonly riverCrossing: RiverCrossing;
  /** 맵 연출이 직접 여는 놀이 (16장의 탁자 놀이와 물지게) */
  readonly stageGame: StageGame;

  constructor(host: CutsceneHost) {
    this.host = host;
    this.festivalGames = new FestivalGames(host, host.gameTools);
    this.cartRide = new CartRide(host, host.cartTools);
    this.forgeBellows = new ForgeBellows(host, host.forgeTools);
    this.riverCrossing = new RiverCrossing(host, host.crossingTools);
    this.stageGame = new StageGame(host, host.stageGameTools);
  }

  /** 지금 게임을 멈추고 하는 놀이 (연 날리기, 축제 놀이, 손수레 밀기) */
  get miniGame(): MiniGame | undefined { return this.kiteStage ?? this.festivalGames.stage ?? this.cartRide.stage ?? this.forgeBellows.stage ?? this.riverCrossing.stage ?? this.stageGame.stage; }

  /** 게임 시계로 대본과 연출 그림을 한 걸음 돌린다. */
  update(time: number): void {
    this.director?.update(time);
    this.festivalStage?.update(time);
    this.nightBellStage?.update(time);
  }

  layout(width: number): void {
    this.festivalStage?.layout(width);
    this.nightBellStage?.layout(width);
  }

  /** 대본이 끝나 시온의 걸음을 돌려준다. */
  private stop(): void {
    this.director = undefined;
    this.input.set(0, 0);
    this.host.clearAttackInput();
  }

  private restoreScreenUi(): void {
    restoreScreenUi(this.hidden);
    this.hidden = [];
  }

  /** 화면 고정 UI를 숨기고 연출 대본을 실행한다(오프닝·수확제·밤의 종 공통). 밤 그늘은 그대로 둔다. */
  start(steps: OpeningStep[], walkScale: number, finish: (skipped: boolean) => void, cue?: (name: string) => void): void {
    const host = this.host, scene = host.scene;
    host.clearAttackInput();
    host.stopJoystick();
    this.walkScale = walkScale;
    // 연출 동안에는 머리 위 퀘스트 표시를 숨긴다(끝나면 refreshQuests가 되살린다).
    for (const npc of host.npcs) npc.setQuestMarker(undefined);
    // 화면에 고정된 UI(체력 막대·버튼·미니맵 등)를 잠시 숨긴다. 대화창은 열릴 때 스스로 나타난다.
    this.hidden = hideScreenUi(scene, host.shade);
    this.director = new OpeningDirector({
      scene,
      hero: () => ({ x: host.hero.x, y: host.hero.y }),
      setHeroInput: (x, y) => this.input.set(x, y),
      placeHero: (x, y) => host.hero.placeAt(x, y),
      npc: (id) => host.npcById(id),
      say: (lines, done) => {
        host.clearAttackInput();
        host.say(lines, () => { done(); host.clearAttackInput(); });
      },
      closeDialogue: () => host.closeDialogue(),
      heroCamera: () => ({ x: host.hero.x, y: host.hero.y - host.cameraOffsetY }),
      followHero: () => scene.cameras.main.startFollow(host.hero, false, 0.12, 0.12, 0, host.cameraOffsetY),
      cue,
      finish,
    }, steps);
  }

  // ---------------------------------------------------------------- 오프닝

  /** 새 게임 첫 시작: 화면 고정 UI를 숨기고 오프닝 연출을 시작한다. */
  opening(): void {
    this.start(OPENING, OPENING_WALK_SCALE, (skipped) => this.finishOpening(skipped));
  }

  /** 오프닝이 끝나거나 건너뛰었을 때: UI를 되돌리고, 마을 사람을 풀어 주고, 다시 보지 않게 저장한다. */
  private finishOpening(skipped: boolean): void {
    const host = this.host;
    this.director = undefined;
    this.input.set(0, 0);
    this.restoreScreenUi();
    for (const npc of host.npcs) npc.release();
    try {
      host.storage?.setItem(OPENING_SAVE_KEY, 'seen');
    } catch {
      // 저장소가 막혀 있으면 다음에 다시 볼 수 있다.
    }
    host.clearAttackInput();
    host.scene.cameras.main.fadeIn(skipped ? 400 : 900, 0, 0, 0);
    host.setHint(OPENING_HINT);
  }

  // ---------------------------------------------------------------- 1장 수확제

  /** 1장 수확제 연출: 마을 사람을 잔치 자리에 세우고, 모닥불·등불을 그리고 대본을 시작한다. */
  festival(): void {
    const host = this.host, scene = host.scene;
    for (const npc of host.npcs) if (!npc.def.id.startsWith('guard-')) npc.placeAt(npc.x, npc.y);
    let stopMusic = host.startFestivalMusic();
    const startMusic = () => { stopMusic ??= host.startFestivalMusic(); };
    const silence = () => {
      scene.input.off('pointerdown', startMusic);
      scene.input.keyboard?.off('keydown', startMusic);
      stopMusic?.();
      stopMusic = undefined;
    };
    scene.input.on('pointerdown', startMusic);
    scene.input.keyboard?.on('keydown', startMusic);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, silence);
    this.start(FESTIVAL, FESTIVAL_WALK_SCALE, (skipped) => {
      silence();
      this.finishFestival(skipped);
    }, (name) => {
      if (name === 'alarm') {
        silence();
        host.playRaidAlarm();
        scene.cameras.main.shake(220, .004);
        this.festivalStage?.cue(name);
      } else if (name === 'raiders') {
        this.festivalStage?.cue(name);
        this.spawnFestivalRaiders();
        this.evacuateFestivalResidents();
      } else if (name === 'sia-lantern') {
        host.npcById('sia')?.setStoryAction(SIA_UNLIT_LANTERN);
      } else if (name === 'ready') {
        const raiderX = FESTIVAL_RAIDERS[0]?.path.at(-1)?.x ?? BONFIRE.x;
        for (const id of ['ruan', 'teon', 'guard-south-west', 'guard-south-east']) host.npcById(id)?.setCutsceneReady(raiderX);
        if (host.hero.sprite instanceof HeroSprite) host.hero.sprite.triggerGuardRecoil();
      } else this.festivalStage?.cue(name);
    });
    this.festivalStage = new FestivalStage(scene);
  }

  /** 경보가 울리면 세레나·로제타는 여관으로, 나머지는 북쪽 길로 피한다(잔치 자리·모닥불·권속을 돌아서). */
  private evacuateFestivalResidents(): void {
    const host = this.host, map = host.map;
    const north = map.exits.find(exit => exit.to === 'village-north');
    const inn = map.interactables.find(spot => spot.enter?.to === 'in-inn');
    if (!north || !inn) return;
    const northX = (north.zone.left + north.zone.right) / 2;
    const fleeing = ['sia', 'linea', 'herman', 'vernel', 'merina', 'eila', 'doran', 'rosetta', 'serena'];
    for (const [i, id] of fleeing.entries()) {
      const npc = host.npcById(id);
      if (!npc) continue;
      const toInn = id === 'rosetta' || id === 'serena';
      const to = toInn
        ? { x: inn.x + (id === 'serena' ? 36 : -24), y: inn.y }
        : { x: northX + (i - 3) * 16, y: north.zone.bottom - 20 };
      const path = npcExitPath(npc, to, map.bounds, (x, y) => host.walkable(x, y)
        && !FEAST_TABLES.some(table => Math.abs(x - table.x) < table.w / 2 - 12 && y >= table.y - table.d && y <= table.y)
        && Math.hypot((x - BONFIRE.x) / 68, (y - BONFIRE.y) / 42) >= 1
        && (!toInn || FESTIVAL_RAIDERS.every(raider => {
          const end = raider.path[raider.path.length - 1];
          return Math.hypot(x - end.x, y - end.y) >= 165;
        })));
      if (path.length) host.sendNpcAway(npc, path, id === 'serena' ? 3.5 : 3 + i % 3 * .3, id === 'sia');
    }
  }

  private spawnFestivalRaiders(): void {
    for (const raider of FESTIVAL_RAIDERS) {
      const start = raider.path[0];
      const enemy = new Enemy(this.host.scene, raider.key, start.x, start.y, raider.level);
      enemy.character.setConcealed(true);
      enemy.character.sprite.setTint(0x373749);
      enemy.character.setVisible(false);
      this.festivalRaiders.push({ enemy, path: raider.path, startedAt: this.host.now + raider.delay });
    }
  }

  /** 권속이 어두운 문 밖에서 차례로 모습을 드러내고 광장 쪽으로 달려든다(싸우지 않는 Enemy, 게임 시계). */
  updateFestivalRaiders(time: number, delta: number): void {
    for (const raider of this.festivalRaiders) {
      if (time < raider.startedAt) continue;
      const t = Math.min(1, (time - raider.startedAt) / RAIDER_ENTRY_MS);
      const p = raider.path;
      const lengths = p.slice(1).map((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y));
      let left = t * lengths.reduce((a, b) => a + b, 0);
      let i = 0;
      while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
      const f = lengths[i] > 0 ? Math.min(1, left / lengths[i]) : 1;
      const c = raider.enemy.character;
      c.setVisible(true);
      c.placeAt(p[i].x + (p[i + 1].x - p[i].x) * f, p[i].y + (p[i + 1].y - p[i].y) * f);
      if (c.y < p[1].y) c.sprite.clearTint();
      const dx = p[i + 1].x - p[i].x;
      if (c.sprite instanceof MonsterSprite) {
        c.sprite.setMovement(dx, p[i + 1].y - p[i].y);
        c.sprite.advance(delta);
      }
      c.setMotion(t < 1, dx, 1.5);
    }
  }

  /** 수확제가 끝나면 광장을 그대로 습격 상태로, 건너뛰면 광장을 다시 열어 습격의 처음으로. */
  private finishFestival(skipped: boolean): void {
    const host = this.host;
    try {
      host.storage?.setItem(FESTIVAL_SAVE_KEY, 'seen');
    } catch {
      // 저장소가 막혀 있으면 다음에 광장에 들어올 때 다시 볼 수 있다.
    }
    this.stop();
    if (skipped) {
      host.travel('village', { x: host.hero.x, y: host.hero.y });
      return;
    }
    this.restoreScreenUi();
    const raiders = this.festivalRaiders.map(({ enemy, path }) => {
      const at = path[path.length - 1];
      const c = enemy.character;
      c.placeAt(at.x, at.y);
      c.sprite.clearTint();
      c.setVisible(true).setConcealed(false);
      return enemy;
    });
    this.festivalRaiders = [];
    host.festivalOver(raiders);
  }

  // ---------------------------------------------------------------- 2장 퀘스트 6 "밤의 종소리"

  /** 평소처럼 잠들었다가 아침 대신 종소리가 찾아온다. */
  nightBell(): void {
    const host = this.host;
    host.rest('ferry-inn', { interrupted: true }, () => {
      host.npcById('innkeeper-wife')?.setVisible(false);
      host.drawShade();
      const finn = () => host.npcById('finn'), innkeeper = () => host.npcById('fog-innkeeper');
      this.start(NIGHT_BELL_INN, NIGHT_BELL_WALK_SCALE, () => {
        this.stop();
        // 여관 문 앞(바깥)으로 나간다. 잠든 여관 주인은 문 앞에서 물가로 걷기 시작한다.
        host.travel('ferry-village', { ...FERRY_NIGHT_START });
      }, (name) => {
        if (name === 'finn-watch') finn()?.setStoryAction('watch-awake');
        else if (name === 'finn-up') finn()?.setStoryAction();
        else if (name === 'finn-wake') finn()?.setStoryAction('wake-sion');
        else if (name === 'finn-warn') finn()?.setStoryAction('warn-father-left');
        else if (name === 'bell') this.nightBellStage?.bell();
        else if (name === 'sleepwalk') innkeeper()?.startSleepwalk([...INN_NIGHT.sleepwalk], INN_SLEEPWALK_SPEED);
        else if (name === 'innkeeper-out') innkeeper()?.setVisible(false);
      });
      // Keep the bell haze above the world and below the cutscene dialogue.
      this.nightBellStage = new NightBellStage(host.scene);
      this.nightBellStage.layout(host.scene.scale.gameSize.width);
    });
  }

  /** 물가에서 여관 주인을 깨우면: 안개 길이 물로 풀리고, 핀이 달려와 아버지를 끌어안는다. */
  riverWake(): void {
    const host = this.host;
    const finn = () => host.npcById('finn'), innkeeper = () => host.npcById('fog-innkeeper');
    // 물가의 안개 길은 나루 연출(FERRY_NIGHT)이 깔아 둔 것을 쓴다.
    const fog = host.ferryFog ?? (this.nightBellStage ??= new NightBellStage(host.scene, { fogPath: true }));
    // 아직 물가로 걸어가던 중에 깨웠어도 장면은 강둑 끝에서 시작한다.
    const sleeper = innkeeper();
    if (sleeper && Math.hypot(sleeper.x - FERRY_RIVERBANK.x, sleeper.y - FERRY_RIVERBANK.y) > 4) sleeper.placeAt(FERRY_RIVERBANK.x, FERRY_RIVERBANK.y);
    this.start(RIVER_WAKE_STEPS, NIGHT_BELL_WALK_SCALE, () => {
      this.stop();
      // 그 자리에서 다시 연다: 핀이 물가에서 아버지를 끌어안고 있다(한 그림).
      host.travel('ferry-village', { x: host.hero.x, y: host.hero.y });
    }, (name) => {
      const inn = innkeeper();
      if (name === 'fog-dissolve') {
        fog.dissolve();
        inn?.wake();
        inn?.setStoryAction('river-slip');
      } else if (name === 'inn-step-back') inn?.setStoryAction('river-step-back');
      else if (name === 'inn-steady') inn?.setStoryAction('river-steady');
      else if (name === 'finn-run') finn()?.setStoryAction();
      else if (name === 'hug') {
        inn?.setVisible(false);
        finn()?.placeAt(FERRY_RIVERBANK.x, FERRY_RIVERBANK.y);
        finn()?.setStoryAction('hug-father');
      }
    });
  }

  /** 퀘스트 12의 둔한 종소리: 이튿날 밤 대장간에서 방앗간 젊은이가 종을 쳐 버린다(싸움 없음). */
  dullBell(): void {
    const host = this.host, scene = host.scene;
    const apprentice = new Npc(scene, { id: 'mill-apprentice', name: '방앗간 젊은이', role: '방앗간 일꾼', ...DULL_BELL.apprenticeDoor,
      height: 142, dialogue: 'npc-mill-apprentice', facing: 'up' });
    host.addExtra(apprentice);
    const marta = () => host.npcById('marta');
    // 대장간 가운데에 내려놓은 사당 종: 천을 걷은 추 없는 종 → 마르타가 추를 달면 추를 단 종
    let bell = placeBronzeProp(scene, BRONZE_ART.bellBare, DULL_BELL.bell.x, DULL_BELL.bell.y, 150);
    // 밤 그늘은 연출이 시작된 뒤에 만든다: 연출은 시작할 때 화면에 고정된 것을 모두 숨기기 때문이다.
    let night: Phaser.GameObjects.Graphics | undefined;
    this.start(DULL_BELL_STEPS, NIGHT_BELL_WALK_SCALE, () => {
      bell.destroy();
      night?.destroy();
      this.stop();
      host.morning({ ...DULL_BELL.hero }, FERRY_SMITHY, { title: '이튿날 아침', sub: '마르타의 대장간' });
    }, (name) => {
      if (name === 'marta-repair') marta()?.setStoryAction('bell-repair');
      else if (name === 'marta-stop') {
        marta()?.setStoryAction();
        bell.destroy();
        bell = placeBronzeProp(scene, BRONZE_ART.bellWhole, DULL_BELL.bell.x, DULL_BELL.bell.y, 164);
      } else if (name === 'door') {
        scene.cameras.main.shake(150, 0.003);
        host.screenFlash(0xdce6ef, 0.1, 140);
      } else if (name === 'strike') apprentice.setStoryAction('bell-strike');
      else if (name === 'dull') {
        this.nightBellStage?.bell();
        scene.cameras.main.shake(500, 0.004);
        host.screenFlash(0x9aa5b0, 0.18, 600);
      } else if (name === 'apprentice-down') {
        apprentice.setStoryAction('head-bowed');
      }
    });
    // Phaser 4에서 반투명 Rectangle은 알파보다 훨씬 옅게 그려지므로 Graphics로 칠한다(밤 그늘과 같다).
    night = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING)
      .fillStyle(0x0a1020, 0.45).fillRect(0, 0, scene.scale.gameSize.width, VIEW_HEIGHT);
    this.nightBellStage = new NightBellStage(scene);
    this.nightBellStage.layout(scene.scale.gameSize.width);
  }

  // ---------------------------------------------------------------- 서브 9 다시 나는 연

  /** 화면 UI를 숨기고 연 날리기를 시작한다. 성공하면 퀘스트 단계가 넘어가고, 실패하면 다시 말을 걸어 해 본다. */
  kite(): void {
    const host = this.host;
    const finn = host.npcById('finn');
    if (!finn || this.kiteStage) return;
    host.clearAttackInput();
    host.stopJoystick();
    finn.setQuestMarker(undefined);
    this.kiteHidden = hideScreenUi(host.scene, host.shade);
    this.kiteStage = new KiteStage(host.scene, finn, (result) => {
      this.kiteStage?.destroy();
      this.kiteStage = undefined;
      restoreScreenUi(this.kiteHidden);
      this.kiteHidden = [];
      host.scene.cameras.main.startFollow(host.hero, false, 0.12, 0.12, 0, host.cameraOffsetY);
      host.clearAttackInput();
      if (result === 'success') {
        finn.setStoryAction('kite-hold');
        host.resume();
        host.kiteFlown();
      } else {
        finn.setStoryAction('kite-ready');
        if (result === 'cancel') { host.resume(); host.refreshQuests(); return; }
        host.hideButtons();
        host.say([{ speaker: '핀', portrait: 'finn', text: '아깝다! 바람은 늘 같은 차례로 불어. 돌풍 오기 전에 강 위에 바람결이 보이거든. 한 번 더 하자!' }], () => host.resume());
      }
    });
  }

  // ---------------------------------------------------------------- 맵을 다시 열지 않는 짧은 연출

  /**
   * 그 자리에서 짧은 대본을 하고 그대로 이어서 논다(4장 오해의 결투 끝). 끝나거나 건너뛰면 화면 UI와 사람을 돌려주고
   * 머리 위 표시를 다시 맞춘 뒤 finish.
   */
  script(steps: OpeningStep[], finish: () => void): void {
    const host = this.host;
    this.start(steps, SCRIPT_WALK_SCALE, () => {
      this.stop();
      this.restoreScreenUi();
      for (const npc of host.npcs) npc.release();
      host.scene.cameras.main.startFollow(host.hero, false, 0.12, 0.12, 0, host.cameraOffsetY);
      finish();
      host.resume();
      host.refreshQuests();
    });
  }

  /** 연출 하나를 한다(고르는 것은 story/talkScenes.ts의 cutscene). */
  play(id: 'night-bell' | 'river-wake' | 'dull-bell'): void {
    if (id === 'night-bell') this.nightBell();
    else if (id === 'river-wake') this.riverWake();
    else this.dullBell();
  }
}
