import Phaser from 'phaser';
import { npcStoryAction, preloadNpcStoryActions, registerNpcStoryActions, type StoryAction } from './npcStoryActions';
import innSleepUrl from '../assets/characters/fog-innkeeper/sleepwalk.webp?url';
import innSleepFrames from '../assets/characters/fog-innkeeper/sleepwalk-frames.json';
import { NPC_COMBAT } from '../config';
import { blessDamageScale, fighterSkills, isFighterSkin, NpcFighter, type NpcCombatAlly, type NpcCombatPose, type NpcCombatTarget } from './npcCombat';

import type { Interactable } from '../world/interactables';
import type { QuestMarker } from '../story/quests';
import type { WalkArea } from '../world/walkArea';
import type { FollowPlan } from './companion';
import {
  NPC_TALK_PAUSE_MS, NPC_WALK_SPEED, capWalkStep, dutyPauseMs, npcSkin, direction8, direction8Smooth, pickRoamTarget, pickWanderTarget, roamsFreely, walkPose, wanderPauseMs,
  type Direction8, type DutyPoint, type NpcDef, type NpcSkin,
} from '../world/npcs';

import fishingElderIdleUrl from '../assets/chapter2/fishing-elder/sd_idle.webp?url';
import fishingElderIdleData from '../assets/chapter2/fishing-elder/sd_idle.json';
import fallenUrl from '../assets/characters/soldier/fallen.webp?url';
import fallenData from '../assets/characters/soldier/fallen-frames.json';
import teonInterceptUrl from '../assets/characters/teon/intercept.webp?url';
import teonInterceptData from '../assets/characters/teon/intercept-frames.json';

/** 싸움 한 틱에서 장면이 처리할 일: 근접 일격, 원거리 화살, 회복 */
export interface NpcCombatActs {
  strike: (id: number, damage: number) => void;
  /** delayMs: 연사의 뒤 화살은 그만큼 늦게 시위를 떠난다. */
  shoot?: (id: number, damage: number, travelMs: number, delayMs?: number) => void;
  bless?: (allyId: number) => void;
  /** 덫을 놓았다(카야). */
  trap?: (x: number, y: number) => void;
  /** 어깨로 밀쳐 냈다(브람): damage는 밀치기 피해, push는 밀어내는 힘 */
  shove?: (id: number, damage: number, push: number) => void;
  /** 호통으로 그 적의 시선을 durationMs 동안 끌었다(브람). */
  taunt?: (id: number, durationMs: number) => void;
  /** 앞질러 베기: from에서 달려와 벴다 (자국을 그린다) */
  dash?: (id: number, from: { x: number; y: number }) => void;
  /** 밧줄 갈고리: 그 적을 제 앞으로 당긴다 */
  hook?: (id: number, damage: number, pull: number) => void;
  /** 흰 꽃 정화로 그 아군의 둔화·잿빛 반점을 지웠다(미렐). */
  cleanse?: (allyId: number) => void;
  /** 생명의 장막을 그 아군에게 lastMs 동안 걸었다(미렐). */
  ward?: (allyId: number, lastMs: number) => void;
}

const FALLEN_SOLDIER = 'npc-soldier-fallen';
const TEON_INTERCEPT = 'npc-teon-intercept';
const INTERCEPT_STEP_MS = 120;
const INTERCEPT_POSE_MS = 460;

interface WalkFrame {
  name: string; sheet: string; direction: string; pose: number;
  x: number; y: number; w: number; h: number; originX: number; originY: number; scale: number;
}
interface WalkData { fps: number; idlePose: number; walkPoses: number[]; referenceHeight: number; frames: WalkFrame[] }
interface IdleData { width: number; height: number; originX: number; originY: number }

// 인물마다 walk_cardinal-60.webp, walk_diagonal-60.webp(줄인 시트)와 walk_frames.json(원본 시트 좌표)이 있다.
function npcArtRoot(skin: NpcSkin): string {
  if (skin === 'lumiera') return '../assets/commanders/lumiera';
  if (skin === 'gord' || skin === 'toma') return `../assets/chapter4/main2/characters/${skin}`;
  if (skin === 'tavern-keeper') return '../assets/chapter4/main2/characters/tavernkeeper';
  if (skin.startsWith('deserter-')) return `../assets/chapter4/caravan/deserters/${skin.at(-1)}`;
  return `../assets/characters/${skin}`;
}
const FRONT_IDLE = new Set<NpcSkin>(['jorn', 'graben-mason', 'iris', 'kaya', 'ren', 'toma', 'gord', 'magda', 'pio', 'hanna', 'orsa']);
const SHEET_URLS = import.meta.glob<string>('../assets/{characters,commanders,chapter4/main2/characters}/*/walk_*-60.webp', { eager: true, query: '?url', import: 'default' });
const FRAME_DATA = import.meta.glob<WalkData>('../assets/{characters,commanders,chapter4/main2/characters}/*/walk_frames.json', { eager: true, import: 'default' });
const IDLE_URLS = import.meta.glob<string>('../assets/{characters,chapter4/main2/characters,chapter4/caravan/deserters}/*/sd_idle-256.webp', { eager: true, query: '?url', import: 'default' });
const IDLE_DATA = import.meta.glob<IdleData>('../assets/{characters,chapter4/main2/characters,chapter4/caravan/deserters}/*/sd_idle.json', { eager: true, import: 'default' });
const idleUrl = (id: NpcSkin) => id === 'fishing-elder' ? fishingElderIdleUrl : IDLE_URLS[`${npcArtRoot(id)}/sd_idle-256.webp`];
const idleData = (id: NpcSkin) => id === 'fishing-elder' ? fishingElderIdleData : IDLE_DATA[`${npcArtRoot(id)}/sd_idle.json`];
const COMBAT_URLS = import.meta.glob<string>('../assets/characters/*/combat.webp', { eager: true, query: '?url', import: 'default' });
interface CombatFrame { name: string; x: number; y: number; w: number; h: number; originX: number; originY: number }
const COMBAT_DATA = import.meta.glob<{ frames: CombatFrame[] }>('../assets/characters/*/combat-frames.json', { eager: true, import: 'default' });

/** walk_*-60.webp는 원본 시트를 이 배율로 줄인 것이다 (tools/build_rowen_assets.py). */
const WALK_SHEET_SCALE = 0.6;
const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

/** 머리 위 퀘스트 표시: 새 퀘스트 !, 완료 ? (메인 노란색, 서브 초록색), 진행 중 회색 ?, 말 걸 대상 하늘색 ! */
export const MARKER_STYLE: Record<QuestMarker, { text: string; color: string }> = {
  new: { text: '!', color: '#ffd23f' },
  ready: { text: '?', color: '#ffd23f' },
  'sub-new': { text: '!', color: '#6ee06a' },
  'sub-ready': { text: '?', color: '#6ee06a' },
  progress: { text: '?', color: '#b9b2a4' },
  target: { text: '!', color: '#8fd6ff' },
};

const sheetKey = (id: NpcSkin, sheet: string) => `npc-${id}-${sheet.startsWith('walk_cardinal') ? 'cardinal' : 'diagonal'}`;
const sheetUrl = (id: NpcSkin, sheet: string) => SHEET_URLS[`${npcArtRoot(id)}/${sheet}-60.webp`];
const walkData = (id: NpcSkin) => FRAME_DATA[`${npcArtRoot(id)}/walk_frames.json`];
const combatData = (id: NpcSkin) => COMBAT_DATA[`../assets/characters/${id}/combat-frames.json`];

export function preloadNpcs(scene: Phaser.Scene, npcs: readonly NpcDef[], preview = false): void {
  const bySkin = new Map<NpcSkin, Set<string>>();
  for (const npc of npcs) {
    const skin = npcSkin(npc);
    if (!bySkin.has(skin)) bySkin.set(skin, new Set());
    if (npc.storyAction) bySkin.get(skin)!.add(npc.storyAction);
  }
  for (const [id, requested] of bySkin) {
    preloadNpcStoryActions(scene, id, preview, requested);
    if (id === 'soldier' && !scene.textures.exists(FALLEN_SOLDIER)) scene.load.image(FALLEN_SOLDIER, fallenUrl);
    if (id === 'teon' && !scene.textures.exists(TEON_INTERCEPT)) scene.load.image(TEON_INTERCEPT, teonInterceptUrl);
    if (id === 'fog-innkeeper' && !scene.textures.exists('npc-fog-innkeeper-sleepwalk')) {
      scene.load.image('npc-fog-innkeeper-sleepwalk', innSleepUrl);
    }
    if (combatData(id) && !scene.textures.exists(`npc-${id}-combat`)) {
      scene.load.image(`npc-${id}-combat`, COMBAT_URLS[`../assets/characters/${id}/combat.webp`]);
    }
    if (FRONT_IDLE.has(id) || !walkData(id)) {
      const key = `npc-${id}-idle`;
      if (!scene.textures.exists(key)) scene.load.image(key, idleUrl(id));
      if (!walkData(id)) continue;
    }
    for (const sheet of ['walk_cardinal', 'walk_diagonal']) {
      const key = sheetKey(id, sheet);
      if (!scene.textures.exists(key)) scene.load.image(key, sheetUrl(id, sheet));
    }
  }
}

/** 걷는 시트의 프레임을 텍스처에 등록한다. 원본 좌표를 줄인 시트 배율에 맞춘다. */
function registerWalkFrames(scene: Phaser.Scene, id: NpcSkin, data: WalkData): void {
  const s = WALK_SHEET_SCALE;
  for (const f of data.frames) {
    const texture = scene.textures.get(sheetKey(id, f.sheet));
    if (!texture.has(f.name)) texture.add(f.name, 0, Math.round(f.x * s), Math.round(f.y * s), Math.round(f.w * s), Math.round(f.h * s));
  }
}

/**
 * 마을 사람. 위치는 발이고 깊이는 y다(Character와 같은 규칙).
 * 모두 8방향 걷기 시트로 그린다. 플레이어가 가까이 와도 하던 대로 걷고, 말을 걸 때만(talkedTo) 멈춰서 돌아본다.
 * 마을 사람은 맵 안을 넓게 돌아다니고(roamsFreely), 순찰 병사는 자기 자리 주변(wander)만, 장사하는 사람은 제자리에 서 있다.
 * 시간은 씬의 게임 시계(now)를 따른다.
 */
export class Npc extends Phaser.GameObjects.Container {
  readonly def: NpcDef;
  /** 대화 대상. 걷는 동안 위치를 따라 옮긴다. */
  readonly spot: Interactable;
  private readonly skin: NpcSkin;
  private readonly idle?: IdleData;
  private readonly figure: Phaser.GameObjects.Image;
  private readonly walk: WalkData;
  private readonly frames: Map<string, WalkFrame>;
  private readonly scale0: number;
  private direction: Direction8 = 'down';
  private target?: { x: number; y: number };
  private restUntil = 0;
  private walkStartedAt = 0;
  /** 이번에 걷기 시작한 뒤 실제로 걸은 거리. 걸음 그림을 이 거리에 맞춰 넘긴다. */
  private walked = 0;
  private readonly rand: () => number;
  private readonly step = new Phaser.Math.Vector2();
  private readonly marker: Phaser.GameObjects.Text;
  private readonly nameLabel: Phaser.GameObjects.Text;
  /** 맡은 일(def.duty) 자리에 멈춰 있을 때 머리 위에 띄우는 하는 일 */
  private readonly activity: Phaser.GameObjects.Text;
  private dutyIndex = 0;
  /** 맡은 일 자리에 와 있는지(가는 길이 아니라) */
  private atDuty = true;
  /** 지금 띄운 퀘스트 표시 (미니맵도 이 값을 쓴다) */
  questMarker?: QuestMarker;
  /** 말을 건 뒤 이 시각(게임 시계)까지는 서서 플레이어 쪽을 본다. */
  private talkUntil = 0;
  /** 연출(오프닝) 중: 정해진 경로만 걷고, 돌아다니거나 플레이어를 돌아보지 않는다. */
  private scripted = false;
  /** 연출에서 걷는 빠르기 배율 (뛰기 등) */
  private scriptSpeed = 1;
  private scriptPath: { x: number; y: number }[] = [];
  private fighter?: NpcFighter;
  private battle = false;
  private storyInjured = false;
  private recovering = false;
  private sleeping = false;
  private sleepElapsed = 0;
  private storyAction?: StoryAction;
  private storyActionName?: string;
  private storyElapsed = 0;
  private previousKayaAttack = false;
  private snarePlacedAt?: number;
  private volley?: { at: number; count: number; gap: number };

  constructor(scene: Phaser.Scene, def: NpcDef, rand: () => number = Math.random) {
    super(scene, def.x, def.y);
    this.def = def;
    this.rand = rand;
    const shadow = scene.add.image(0, 0, 'shadow').setAlpha(0.4).setDisplaySize(def.height * 0.5, def.height * 0.15);
    this.add(shadow.setVisible(def.shadow !== false));

    this.skin = npcSkin(def);
    registerNpcStoryActions(scene, this.skin);
    const combatSkin = def.skin ?? this.skin;
    if (isFighterSkin(combatSkin)) this.fighter = new NpcFighter(combatSkin);
    const combat = combatData(this.skin);
    if (combat) {
      const texture = scene.textures.get(`npc-${this.skin}-combat`);
      for (const f of combat.frames) {
        if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
      }
    }
    if (this.skin === 'fog-innkeeper') {
      const texture = scene.textures.get('npc-fog-innkeeper-sleepwalk');
      for (const f of innSleepFrames.frames) if (!texture.has(f.name)) texture.add(f.name, 0, f.x, f.y, f.w, f.h);
    }
    this.direction = def.facing ?? 'down';
    this.idle = walkData(this.skin) ? undefined : idleData(this.skin);
    this.walk = walkData(this.skin) ?? {
      fps: 0, idlePose: 0, walkPoses: [0], referenceHeight: this.idle!.height, frames: [],
    };
    if (walkData(this.skin)) registerWalkFrames(scene, this.skin, this.walk);
    this.frames = new Map(this.walk.frames.map((f) => [f.name, f]));
    this.scale0 = def.height / (this.walk.referenceHeight * (this.idle ? 1 : WALK_SHEET_SCALE));
    this.figure = this.idle
      ? scene.add.image(0, 0, `npc-${this.skin}-idle`)
      : scene.add.image(0, 0, sheetKey(this.skin, 'walk_cardinal'), 'down-0');
    this.showFrame(this.walk.idlePose);
    this.restUntil = def.duty?.[0].durationMs ?? rand() * 2000;
    this.add(this.figure);

    const labelHeight = def.labelOffset ?? def.height;
    const label = this.nameLabel = scene.add.text(0, -labelHeight - 10, def.name, {
      fontFamily: FONT, fontSize: '20px', fontStyle: 'bold',
      color: def.shop ? '#ffe09a' : '#f5ead2', stroke: '#1a1008', strokeThickness: 5, resolution: 2,
    }).setOrigin(0.5, 1);
    this.add(label);
    this.marker = scene.add.text(0, -labelHeight - 36, '', {
      fontFamily: FONT, fontSize: '38px', fontStyle: 'bold', color: '#ffd23f', stroke: '#1a1008', strokeThickness: 7, resolution: 2,
    }).setOrigin(0.5, 1).setVisible(false);
    this.add(this.marker);
    this.activity = scene.add.text(0, -labelHeight - 38, def.duty?.[0].label ?? '', {
      fontFamily: FONT, fontSize: '17px', color: '#d9f0c8', stroke: '#1a1008', strokeThickness: 4, resolution: 2,
    }).setOrigin(0.5, 1).setVisible(!!def.duty);
    this.add(this.activity);

    // 카운터 뒤의 사람은 카운터 앞에서 말을 건다. 말풍선은 그래도 그 사람 머리 위에 뜬다.
    const offset = def.talkOffset ?? 0;
    const offsetX = def.talkOffsetX ?? 0;
    this.spot = {
      id: `npc-${def.id}`, x: def.x + offsetX, y: def.y + offset, radius: 110,
      markerHeight: labelHeight + 44 + offset, ...(offsetX ? { markerOffsetX: -offsetX } : {}), dialogue: def.dialogue,
    };
    const initialAction = def.storyAction ?? def.duty?.[0].action;
    if (initialAction) this.setStoryAction(initialAction);
    scene.add.existing(this);
    this.setDepth(def.y + (this.def.depthOffset ?? 0));
  }

  /**
   * 여러 사람이 한자리에 모여 시온의 손이 닿을 때 이름표를 정리한다.
   * 'target'은 대화 버튼이 가리키는 사람(이름을 밝게), 'other'는 함께 모인 사람(흐리게),
   * 둘 다 하는 일 표시는 잠깐 숨겨 이름표가 겹쳐 쌓이지 않게 한다. 'none'은 평소대로.
   */
  setTalkFocus(focus: 'none' | 'target' | 'other'): void {
    if (this.talkFocus === focus) return;
    this.talkFocus = focus;
    this.nameLabel.setColor(focus === 'target' ? '#ffe46b' : this.def.shop ? '#ffe09a' : '#f5ead2')
      .setAlpha(focus === 'other' ? 0.5 : 1);
    this.activity.setAlpha(focus === 'none' ? 1 : 0);
  }
  private talkFocus: 'none' | 'target' | 'other' = 'none';

  setQuestMarker(marker: QuestMarker | undefined): void {
    this.questMarker = marker;
    if (!marker) {
      this.marker.setVisible(false);
      this.activity.setVisible(!!this.storyAction?.activity || this.recovering || (!!this.def.duty && this.atDuty));
      return;
    }
    const style = MARKER_STYLE[marker];
    this.marker.setText(style.text).setColor(style.color).setVisible(true);
    this.activity.setVisible(false);
  }

  /** 연출: 그 자리로 옮겨 세운다. */
  placeAt(x: number, y: number): void {
    this.scripted = true;
    this.scriptPath = [];
    this.target = undefined;
    this.setPosition(x, y).setDepth(y + (this.def.depthOffset ?? 0));
    this.spot.x = x + (this.def.talkOffsetX ?? 0);
    this.spot.y = y + (this.def.talkOffset ?? 0);
    this.showFrame(this.walk.idlePose);
  }

  /** 연출: 경로를 따라 걷는다. 다 걸으면 그 자리에 선다(release 전까지). */
  walkTo(path: { x: number; y: number }[], speed = 1): void {
    this.scripted = true;
    this.scriptSpeed = speed;
    this.scriptPath = path.map((p) => ({ ...p }));
    this.target = undefined;
    this.walked = 0;
  }

  /** Prepared character-specific event poses. Unsupported actions leave the current pose intact. */
  setStoryAction(name?: string): boolean {
    const action = name === undefined ? undefined : npcStoryAction(this.skin, name);
    if (name !== undefined && (!action || !this.scene.textures.exists(action.key))) return false;
    this.storyAction = action;
    this.storyActionName = name;
    this.storyElapsed = 0;
    this.target = undefined;
    this.scriptPath = [];
    this.spot.dialogue = action?.dialogue ?? this.def.dialogue;
    const height = this.labelHeight;
    this.nameLabel.setY(-height - 10);
    this.marker.setY(-height - 36);
    this.activity.setY(-height - 38);
    this.spot.markerHeight = height + 44 + (this.def.talkOffset ?? 0);
    if (action?.activity) this.activity.setText(action.activity).setVisible(!this.questMarker);
    else if (!this.def.duty && !this.recovering) this.activity.setVisible(false);
    this.showFrame(this.walk.idlePose);
    return true;
  }

  get currentStoryAction(): string | undefined { return this.storyActionName; }

  get isRecovering(): boolean { return this.recovering; }

  /** Recovery overrides work routes, while retaining dialogue and quest interaction. */
  setRecovery(action?: string): void {
    this.recovering = action !== undefined;
    this.setStoryAction(action);
    if (action) this.activity.setText(action === 'sentry' ? '부상 회복 · 남문 경계 중' : '부상 회복 중').setVisible(!this.questMarker);
    if (!action) {
      this.dutyIndex = 0;
      this.atDuty = false;
      this.restUntil = 0;
    }
  }

  private get labelHeight(): number { return this.storyAction?.labelOffset ?? this.def.labelOffset ?? this.def.height; }

  /** Story-ready sleepwalking along a collision-checked path; no wall or water bypass. */
  startSleepwalk(path: { x: number; y: number }[], speed = 0.45): void {
    if (this.skin !== 'fog-innkeeper' && this.skin !== 'toby') return;
    this.setStoryAction();
    this.sleeping = true;
    this.sleepElapsed = 0;
    this.walkTo(path, speed);
    this.showFrame(0);
  }

  wake(): void {
    if (!this.sleeping) return;
    this.sleeping = false;
    this.scripted = false;
    this.scriptPath = [];
    this.showFrame(0);
  }

  get sleepwalking(): boolean { return this.sleeping; }

  /** 연출: (x, y) 쪽을 본다. */
  faceTowards(x: number, y: number, showStoryAction = true): void {
    this.direction = direction8(x - this.x, y - this.y, this.direction);
    if (this.fighter && this.combatControlled && this.fighter.pose !== 'injured' && Math.abs(x - this.x) > 4) {
      this.fighter.facingX = x < this.x ? -1 : 1;
    }
    this.showFrame(this.walk.idlePose, false, showStoryAction);
  }

  /** 숨어들기의 걷는 사람(world/StealthStage.ts): 정해 준 자리로 한 걸음 옮기며 걷는 그림을 보인다. */
  strideTo(x: number, y: number): void {
    const dx = x - this.x, dy = y - this.y;
    this.direction = direction8Smooth(dx, dy, this.direction);
    this.walked += Math.hypot(dx, dy);
    this.setPosition(x, y).setDepth(y + (this.def.depthOffset ?? 0));
    this.showFrame(walkPose(this.walked, this.def.height, this.walk.walkPoses));
  }

  /** 플레이어가 말을 걸었다: 걷던 것을 멈추고 플레이어 쪽을 본다. 대화가 끝나도 잠깐 그대로 있다가 다시 걷는다. */
  talkedTo(now: number, player: { x: number; y: number }): void {
    this.wake();
    if (this.storyAction?.onTalk === 'stop') this.setStoryAction();
    if (this.scripted) return;
    // 일하러 가던 길이면 대화 뒤에 같은 자리로 다시 간다.
    const points = this.def.duty;
    if (points && this.target && !this.atDuty) this.dutyIndex = (this.dutyIndex - 1 + points.length) % points.length;
    this.target = undefined;
    this.talkUntil = now + NPC_TALK_PAUSE_MS;
    this.restUntil = Math.max(this.restUntil, this.talkUntil);
    this.faceTowards(player.x, player.y, this.storyAction?.onTalk !== 'face');
  }

  /** 연출에서 정한 경로를 아직 걷는 중인지 */
  get walking(): boolean {
    return this.scriptPath.length > 0;
  }

  /** 전투 동작이 있는 사람(병사·테온·루안): 보스전 결계 동안 물러난다 */
  get isFighter(): boolean { return !!this.fighter; }
  get combatPose(): NpcCombatPose | undefined { return this.combatControlled ? this.fighter?.pose : undefined; }
  get combatControlled(): boolean { return !!this.fighter && (this.battle || this.storyInjured); }
  get canFight(): boolean { return this.battle && !!this.fighter && this.fighter.hp > 0; }

  setBattle(enabled: boolean, injured = false): void {
    if (!this.fighter) return;
    if (enabled && !this.battle) {
      this.fighter = new NpcFighter(this.fighter.skin, this.fighter.style);
      if (this.direction.includes('left')) this.fighter.facingX = -1;
    }
    const changed = enabled !== this.battle || injured !== this.storyInjured;
    this.battle = enabled;
    this.storyInjured = injured;
    if (injured) this.fighter.injure();
    if (changed) {
      this.target = undefined;
      this.scriptPath = [];
      this.showFrame(this.walk.idlePose);
    }
  }

  /** 수확제 연출 끝(cue: 'ready')에서 시온과 함께 검을 들고 경계 태세를 취한다. */
  setCutsceneReady(targetX: number): void {
    if (!this.fighter) return;
    this.fighter.facingX = targetX < this.x ? -1 : 1;
    this.showCombat('guard');
  }

  /**
   * 싸움 한 틱. acts.strike는 근접 일격, acts.shoot은 원거리 유형의 화살(없으면 바로 strike로 맞는다),
   * acts.bless는 보조 유형의 축복. allies는 보조 유형이 축복할 아군(주인공 포함). 축복받은 사람의 일격·화살은 더 세다.
   */
  updateCombat(now: number, dt: number, targets: readonly NpcCombatTarget[], area: WalkArea,
    canStand: (x: number, y: number) => boolean, acts: NpcCombatActs, allies: readonly NpcCombatAlly[] = []): void {
    if (!this.combatControlled || !this.fighter) return;
    const plan = this.fighter.step(now, this, targets, target => area.hasClearPath(this.x, this.y, target.x, target.y), allies);
    if (plan.moveX || plan.moveY) {
      this.previousKayaAttack = false;
      const distance = NPC_COMBAT.speed * (plan.moveScale ?? 1) * dt;
      const next = area.move(this.x, this.y, plan.moveX * distance, plan.moveY * distance, this.step);
      const moved = Math.hypot(next.x-this.x, next.y-this.y);
      if (canStand(next.x, next.y)) {
        this.setPosition(next.x, next.y).setDepth(next.y + (this.def.depthOffset ?? 0));
        this.walked += capWalkStep(moved, dt, this.def.height, this.walk.walkPoses.length);
      }
      // 뒷걸음질은 적 쪽을 본 채로 물러선다.
      this.direction = plan.backstep
        ? direction8Smooth(-plan.moveX, -plan.moveY, this.direction)
        : direction8Smooth(plan.moveX, plan.moveY, this.direction);
      this.showFrame(walkPose(this.walked, this.def.height, this.walk.walkPoses), true);
      this.spot.x = this.x + (this.def.talkOffsetX ?? 0); this.spot.y = this.y + (this.def.talkOffset ?? 0);
    } else if (this.fighter.skin !== 'kaya' || !this.showKayaCombat(now, plan)) this.showCombat(plan.pose, now);
    const damage = NPC_COMBAT.profiles[this.fighter.skin].damage * blessDamageScale(this.fighter.blessed(now));
    if (plan.strike !== undefined) acts.strike(plan.strike, damage);
    if (plan.shot) {
      // 짧은 연사(카야): 화살을 gapMs 간격으로 이어 쏜다. 화살마다 따로 날아가 맞는다.
      const shots = plan.shot.volley?.shots ?? 1, gap = plan.shot.volley?.gapMs ?? 0;
      for (let i = 0; i < shots; i++) {
        if (acts.shoot) acts.shoot(plan.shot.id, damage, plan.shot.travelMs, i * gap);
        else acts.strike(plan.shot.id, damage);
      }
    }
    if (plan.trap) acts.trap?.(plan.trap.x, plan.trap.y);
    if (plan.bless !== undefined) acts.bless?.(plan.bless);
    const skills = fighterSkills(this.fighter.skin);
    if (plan.shove !== undefined && skills.shove) {
      if (acts.shove) acts.shove(plan.shove, damage * skills.shove.damageScale, skills.shove.push);
      else acts.strike(plan.shove, damage * skills.shove.damageScale);
    }
    if (plan.dash && skills.dash) {
      const from = { x: this.x, y: this.y };
      if (area.contains(plan.dash.to.x, plan.dash.to.y)) this.placeAt(plan.dash.to.x, plan.dash.to.y);
      acts.dash?.(plan.dash.id, from);
      acts.strike(plan.dash.id, damage * skills.dash.damageScale);
    }
    if (plan.hook !== undefined && skills.hook) acts.hook?.(plan.hook, damage * skills.hook.damageScale, skills.hook.pull);
    if (plan.taunt !== undefined && skills.taunt) acts.taunt?.(plan.taunt, skills.taunt.durationMs);
    if (plan.cleanse !== undefined) acts.cleanse?.(plan.cleanse);
    if (plan.ward !== undefined && skills.ward) acts.ward?.(plan.ward, skills.ward.lastMs);
  }

  private interceptPose?: { started: number; view: 'side' | 'front' | 'back'; flip: boolean };

  /** 막아서기: 주인공 대신 일격을 받고 공격을 향해 돌아선다. */
  intercept(now: number, hero: { x: number; y: number }, source: { x: number; y: number }, fromBehind = false): boolean {
    if (!this.fighter || !this.canFight || !this.fighter.intercept(now, this, hero, fromBehind)) return false;
    const dx = source.x - this.x, dy = source.y - this.y, distance = Math.hypot(dx, dy) || 1;
    this.fighter.facingX = dx / distance;
    this.fighter.facingY = dy / distance;
    if (this.skin === 'teon') {
      const aimX = source.x - hero.x, aimY = source.y - hero.y;
      const view = Math.abs(aimX) >= Math.abs(aimY) ? 'side' : aimY < 0 ? 'back' : 'front';
      this.interceptPose = { started: now, view, flip: view === 'side' && aimX < 0 };
    }
    this.showCombat('guard');
    return true;
  }

  /** 이미 판정된 막아서기를 짧게 보여 주고, 끝나면 평소 이동과 전투 자세로 돌아간다. */
  showInterceptPose(now: number): boolean {
    const pose = this.interceptPose;
    if (!pose) return false;
    const elapsed = now - pose.started;
    if (elapsed >= INTERCEPT_POSE_MS || this.fighter?.pose !== 'guard' || !this.scene.textures.exists(TEON_INTERCEPT)) {
      this.interceptPose = undefined;
      return false;
    }
    const frame = teonInterceptData[pose.view][elapsed < INTERCEPT_STEP_MS ? 0 : 1]!;
    const texture = this.scene.textures.get(TEON_INTERCEPT);
    if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
    this.setFigureTexture(TEON_INTERCEPT, frame.name).setAlpha(1).setY(0).setAngle(0)
      .setFlipX(pose.flip).setOrigin(pose.flip ? 1 - frame.originX : frame.originX, frame.originY)
      .setScale(this.def.height / frame.bodyHeight);
    return true;
  }

  private showKayaCombat(now: number, plan: ReturnType<NpcFighter['step']>): boolean {
    const fighter = this.fighter!;
    const starting = plan.pose === 'attack' && !this.previousKayaAttack;
    this.previousKayaAttack = plan.pose === 'attack';
    if (starting || plan.pose === 'hit' || plan.pose === 'injured') {
      this.snarePlacedAt = undefined;
      this.volley = undefined;
    }
    if (plan.pose === 'hit' || plan.pose === 'injured') return false;
    if (plan.trap) this.snarePlacedAt = now;
    if (plan.shot) this.volley = { at: now, count: plan.shot.volley?.shots ?? 1, gap: plan.shot.volley?.gapMs ?? 0 };
    let name: string;
    if (fighter.trapPlacementAt !== undefined) {
      name = fighter.trapPlacementAt - now > 140 ? 'snare-ready' : 'snare-kneel';
    } else if (this.snarePlacedAt !== undefined && now - this.snarePlacedAt < 280) {
      name = now - this.snarePlacedAt < 135 ? 'snare-place' : 'snare-recover';
    } else if (this.volley && now - this.volley.at < (this.volley.count - 1) * this.volley.gap + 160) {
      const elapsed = now - this.volley.at;
      const sinceLast = elapsed - Math.min(this.volley.count - 1, Math.floor(elapsed / (this.volley.gap || 1))) * this.volley.gap;
      name = sinceLast < 70 ? 'bow-release' : sinceLast < 115 ? 'bow-reload' : 'bow-draw';
    } else if (plan.pose === 'attack' && this.snarePlacedAt === undefined && !this.volley) {
      name = starting ? 'bow-nock' : 'bow-draw';
    } else return false;
    const action = npcStoryAction('kaya', name);
    if (!action || !this.scene.textures.exists(action.key)) return false;
    this.showActionFrame(action, 0, fighter.facingX > 0);
    return true;
  }

  /** 보조 유형의 축복을 받는다. */
  receiveBlessing(now: number): void { this.fighter?.receiveBlessing(now); }

  /** 축복을 받고 있는지 */
  blessed(now: number): boolean { return !!this.fighter?.blessed(now); }

  /** 동료(entities/companion.ts): 체력이 다해 무릎을 꿇고 있는지 */
  get downed(): boolean { return !!this.fighter && this.battle && this.fighter.hp <= 0; }

  /** 동료: 다시 일어난다(체력이 가득 찬 새 전투 상태). */
  revive(): void {
    if (!this.fighter) return;
    this.fighter = new NpcFighter(this.fighter.skin, this.fighter.style);
    this.showFrame(this.walk.idlePose, true);
  }

  /** 길드 단원 성장·시설 배율을 체력에 반영한다. */
  scaleCombatHp(scale: number): void {
    this.fighter?.scaleMaxHp(scale);
  }

  /** 동료: 지금 싸울 상대가 있는지(싸우는 동작 중이거나 노릴 적이 가까이 있다) */
  get fighting(): boolean { return !!this.fighter && this.fighter.pose !== 'guard'; }

  /** 고갈 중인가 (미렐: 생명의 장막을 건 뒤 무릎을 꿇고 숨을 고른다. 그동안 따라오지도 않는다) */
  exhausted(now: number): boolean { return !!this.fighter?.exhausted(now); }

  /**
   * 동료: 주인공을 따라온다. 가까우면 서서 주인공 쪽을 보고, 멀면 걷거나 뛰고, 너무 멀면 주인공 뒤로 옮겨 온다.
   * speed는 주인공의 걷는 빠르기. warpTo는 옮겨 올 자리(걸을 수 있는 곳이어야 한다).
   */
  followHero(hero: { x: number; y: number }, dt: number, speed: number, area: WalkArea,
    plan: FollowPlan, warpTo: { x: number; y: number }): void {
    if (plan.kind === 'warp') {
      this.setPosition(warpTo.x, warpTo.y).setDepth(warpTo.y + (this.def.depthOffset ?? 0));
    } else if (plan.kind === 'move') {
      const distance = speed * plan.scale * dt;
      const next = area.move(this.x, this.y, plan.x * distance, plan.y * distance, this.step);
      const moved = Math.hypot(next.x - this.x, next.y - this.y);
      this.walked += capWalkStep(moved, dt, this.def.height, this.walk.walkPoses.length);
      this.setPosition(next.x, next.y).setDepth(next.y + (this.def.depthOffset ?? 0));
      this.direction = direction8Smooth(plan.x, plan.y, this.direction);
      this.showFrame(walkPose(this.walked, this.def.height, this.walk.walkPoses), true);
    }
    if (plan.kind !== 'move') {
      this.direction = direction8(hero.x - this.x, hero.y - this.y, this.direction);
      this.showFrame(this.walk.idlePose, true);
    }
    this.spot.x = this.x + (this.def.talkOffsetX ?? 0);
    this.spot.y = this.y + (this.def.talkOffset ?? 0);
  }

  receiveCombatHit(now: number, source: { x: number; y: number }, damage: number): 'miss' | 'blocked' | 'hit' | 'injured' {
    if (!this.canFight || !this.fighter) return 'miss';
    const result = this.fighter.hit(now, this, source, damage);
    this.showCombat(this.fighter.pose);
    return result;
  }

  private readonly combatStatusOut: {
    hp: number;
    maxHp: number;
    skill?: { readonly label: string; readonly ready: boolean; readonly cooldownSec: number };
  } = { hp: 0, maxHp: 0 };

  /** 동료 미니 HUD에 보여 줄 현재 체력·대표 기술 상태. 전투 프로필이 없으면 undefined. */
  combatStatus(now: number): {
    readonly hp: number;
    readonly maxHp: number;
    readonly skill?: { readonly label: string; readonly ready: boolean; readonly cooldownSec: number };
  } | undefined {
    const f = this.fighter;
    if (!f) return undefined;
    const out = this.combatStatusOut;
    out.hp = Math.max(0, Math.round(f.hp));
    out.maxHp = f.maxHp;
    out.skill = f.signatureStatus(now);
    return out;
  }

  /** 연출을 마치고 평소처럼 돌아다니게 한다. */
  release(): void {
    this.scripted = false;
    this.scriptPath = [];
    this.target = undefined;
  }

  /** canStand: 목적지로 고를 수 있는 곳인지(맵 출구 같은 곳은 씬이 뺀다) */
  update(now: number, dt: number, player: { x: number; y: number }, area: WalkArea,
    canStand: (x: number, y: number) => boolean = () => true): void {
    if (this.sleeping && this.walking) this.sleepElapsed += dt * 1000;
    // 퀘스트 표시는 위아래로 천천히 흔들려 눈에 띈다.
    if (this.questMarker) this.marker.setY(-this.labelHeight - 36 - Math.abs(Math.sin(now / 320)) * 8);
    if (this.combatControlled) return;
    const walkingWithStoryAction = this.walking && (this.storyAction?.scriptedWalkFrame !== undefined || !!this.storyAction?.scriptedWalkCycle || !!this.storyAction?.directionalWalk);
    if (this.storyAction && (!this.def.duty || this.recovering) && !walkingWithStoryAction) {
      if (this.storyAction.onTalk === 'face' && now < this.talkUntil) return;
      if (!(this.storyAction.onTalk === 'pause' && now < this.talkUntil)) this.storyElapsed += dt * 1000;
      this.showFrame(0);
      return;
    }
    const idle = this.walk.idlePose;
    if (this.scripted) {
      const next = this.scriptPath[0];
      if (!next) return;
      const dx = next.x - this.x, dy = next.y - this.y;
      const distance = Math.hypot(dx, dy);
      const travel = NPC_WALK_SPEED * this.scriptSpeed * dt;
      if (distance <= travel) {
        this.setPosition(next.x, next.y).setDepth(next.y + (this.def.depthOffset ?? 0));
        this.scriptPath.shift();
        if (this.scriptPath.length === 0) this.showFrame(idle);
      } else {
        area.move(this.x, this.y, (dx / distance) * travel, (dy / distance) * travel, this.step);
        // 벽에 막혀 거의 못 움직이면 그 지점을 건너뛴다(연출이 멈추지 않게).
        if (Math.hypot(this.step.x - this.x, this.step.y - this.y) < travel * 0.2) this.scriptPath.shift();
        this.direction = direction8(dx, dy, this.direction);
        this.walked += Math.hypot(this.step.x - this.x, this.step.y - this.y);
        this.setPosition(this.step.x, this.step.y).setDepth(this.step.y + (this.def.depthOffset ?? 0));
        this.showFrame(walkPose(this.walked, this.def.height, this.walk.walkPoses));
      }
      this.spot.x = this.x + (this.def.talkOffsetX ?? 0);
      this.spot.y = this.y + (this.def.talkOffset ?? 0);
      return;
    }
    if (now < this.talkUntil) {
      // 방금 말을 걸었다: 서서 플레이어 쪽을 본다.
      this.direction = direction8(player.x - this.x, player.y - this.y, this.direction);
      this.showFrame(idle);
      return;
    }
    if (this.def.duty) {
      if (this.storyAction) this.storyElapsed += dt * 1000;
      this.updateDuty(now, dt, area, this.def.duty);
      return;
    }
    if (this.def.wander === undefined) {
      // 장사하는 사람은 손님이 떠나면 다시 앞을 본다.
      this.direction = this.def.facing ?? 'down';
      this.showFrame(idle);
      return;
    }
    if (!this.target) {
      if (now < this.restUntil) {
        this.showFrame(idle);
        return;
      }
      const canGo = (x: number, y: number) => area.contains(x, y) && canStand(x, y) && area.hasClearPath(this.x, this.y, x, y);
      this.target = roamsFreely(this.def)
        ? pickRoamTarget(this, this.rand, canGo)
        : pickWanderTarget(this.def, this.def.wander, this.rand, canGo);
      if (!this.target) {
        this.restUntil = now + wanderPauseMs(this.rand);
        this.showFrame(idle);
        return;
      }
      this.walkStartedAt = now;
      this.walked = 0;
    }

    const dx = this.target.x - this.x, dy = this.target.y - this.y;
    const distance = Math.hypot(dx, dy);
    const travel = NPC_WALK_SPEED * dt;
    // 멀리 가는 길이라 넉넉히 기다리되, 무언가에 막혀 오래 걸리면 포기하고 쉰다.
    if (distance <= travel || now - this.walkStartedAt > 14000) {
      this.target = undefined;
      this.restUntil = now + wanderPauseMs(this.rand);
      this.showFrame(idle);
      return;
    }
    area.move(this.x, this.y, (dx / distance) * travel, (dy / distance) * travel, this.step);
    this.direction = direction8Smooth(dx, dy, this.direction);
    this.walked += Math.hypot(this.step.x - this.x, this.step.y - this.y);
    this.setPosition(this.step.x, this.step.y).setDepth(this.step.y + (this.def.depthOffset ?? 0));
    this.spot.x = this.x + (this.def.talkOffsetX ?? 0);
    this.spot.y = this.y + (this.def.talkOffset ?? 0);
    this.showFrame(walkPose(this.walked, this.def.height, this.walk.walkPoses));
  }

  /** 맡은 일: 자리들을 차례로 오가고, 자리에 멈춘 동안 하는 일을 띄운다. 막혀 오래 걸리면 그 자리를 건너뛴다. */
  private updateDuty(now: number, dt: number, area: WalkArea, points: readonly DutyPoint[]): void {
    const idle = this.walk.idlePose;
    if (!this.target) {
      if (now < this.restUntil) {
        this.activity.setVisible(this.atDuty && !this.questMarker);
        this.showFrame(idle);
        return;
      }
      this.dutyIndex = (this.dutyIndex + 1) % points.length;
      if (this.storyAction) this.setStoryAction();
      this.target = points[this.dutyIndex];
      this.walkStartedAt = now;
      this.walked = 0;
      this.atDuty = false;
      this.activity.setVisible(false);
    }
    const dx = this.target.x - this.x, dy = this.target.y - this.y;
    const distance = Math.hypot(dx, dy);
    const travel = NPC_WALK_SPEED * dt;
    if (distance <= travel || now - this.walkStartedAt > 14000) {
      const point = points[this.dutyIndex];
      if (distance <= travel) {
        const next = area.move(this.x, this.y, dx, dy, this.step);
        this.setPosition(next.x, next.y).setDepth(next.y + (this.def.depthOffset ?? 0));
        this.spot.x = this.x + (this.def.talkOffsetX ?? 0);
        this.spot.y = this.y + (this.def.talkOffset ?? 0);
      }
      // durationMs === 0은 모서리를 돌아가는 순수 경유지이므로 멈칫거리지 않고 곧바로 다음 지점으로 이어 걷는다.
      if (point.durationMs === 0 && points.length > 1) {
        this.dutyIndex = (this.dutyIndex + 1) % points.length;
        this.target = points[this.dutyIndex];
        this.walkStartedAt = now;
        this.atDuty = false;
        return;
      }
      this.target = undefined;
      this.restUntil = now + (point.durationMs ?? dutyPauseMs(this.rand));
      this.atDuty = true;
      if (point.facing) this.direction = point.facing;
      if (point.action !== this.storyActionName) this.setStoryAction(point.action);
      this.activity.setText(point.label);
      this.showFrame(idle);
      return;
    }
    area.move(this.x, this.y, (dx / distance) * travel, (dy / distance) * travel, this.step);
    this.direction = direction8Smooth(dx, dy, this.direction);
    this.walked += Math.hypot(this.step.x - this.x, this.step.y - this.y);
    this.setPosition(this.step.x, this.step.y).setDepth(this.step.y + (this.def.depthOffset ?? 0));
    this.spot.x = this.x + (this.def.talkOffsetX ?? 0);
    this.spot.y = this.y + (this.def.talkOffset ?? 0);
    this.showFrame(walkPose(this.walked, this.def.height, this.walk.walkPoses));
  }

  private setFigureTexture(key: string, frame?: string): Phaser.GameObjects.Image {
    if (this.figure.texture.key !== key || (frame !== undefined && this.figure.frame.name !== frame)) {
      this.figure.setTexture(key, frame);
    }
    return this.figure;
  }

  /** 단원 고유기에서만 기존 전투 자세 위에 잠깐 보여 주는 원화. 전투 상태는 건드리지 않는다. */
  showBattleArt(name: string, index = 0): void {
    const action = npcStoryAction(this.skin, name);
    if (action && this.visible && this.canFight && this.scene.textures.exists(action.key)) {
      const flip = this.skin === 'kaya' ? (this.fighter?.facingX ?? 0) > 0 : this.direction.includes('left');
      this.showActionFrame(action, index, flip);
    }
  }

  private showActionFrame(action: StoryAction, index: number, flip: boolean): void {
    const f = action.frames[index]!;
    this.setFigureTexture(action.key, f.name).setAlpha(1).setY(0).setFlipX(flip).setOrigin(flip ? 1 - f.originX : f.originX, f.originY)
      .setAngle(action.angle ?? 0).setScale((action.referenceHeight ?? this.def.height) / action.bodyHeight);
  }

  private showFrame(pose: number, combatWalk = false, showStoryAction = true): void {
    if (this.storyAction && showStoryAction) {
      const a = this.storyAction;
      if (a.directionalWalk) {
        const facing = this.direction.includes('left') ? 1 : this.direction.includes('right') ? 2 : this.direction === 'up' ? 3 : 0;
        const poses = a.directionalWalk[facing]!;
        this.showActionFrame(a, this.walking ? walkPose(this.walked, this.def.height, poses) : poses[0]!, false);
        return;
      }
      const elapsedFrames = Math.floor(this.storyElapsed * a.fps / 1000);
      const frameIndex = a.loop === false ? Math.min(elapsedFrames, a.frames.length - 1) : elapsedFrames % a.frames.length;
      const walkFrame = this.walking
        ? (a.scriptedWalkCycle ? walkPose(this.walked, this.def.height, a.scriptedWalkCycle) : a.scriptedWalkFrame)
        : undefined;
      const flip = walkFrame === undefined ? (a.flipX ?? false) : this.direction.includes('left');
      this.showActionFrame(a, walkFrame ?? frameIndex, flip);
      return;
    }
    if (this.sleeping) {
      const action = npcStoryAction(this.skin, 'sleepwalk');
      if (action) {
        const frame = action.frames[Math.floor(this.sleepElapsed * action.fps / 1000) % action.frames.length];
        this.figure.setTexture(action.key, frame.name).setFlipX(false)
          .setOrigin(frame.originX, frame.originY).setScale((action.referenceHeight ?? this.def.height) / action.bodyHeight);
        return;
      }
      const f = innSleepFrames.frames[Math.floor(this.sleepElapsed * innSleepFrames.fps / 1000) % innSleepFrames.frames.length];
      this.figure.setTexture('npc-fog-innkeeper-sleepwalk', f.name).setFlipX(false)
        .setOrigin(f.originX, f.originY).setScale(this.def.height / (f.h - 24));
      return;
    }
    // 방향·전투 시트가 아직 없는 인물은 정면 SD를 유지한다. 다른 인물의 그림으로 바뀌지 않는다.
    if (this.idle) {
      this.setFigureTexture(`npc-${this.skin}-idle`).setFlipX(false)
        .setOrigin(this.idle.originX, this.idle.originY).setScale(this.scale0);
      return;
    }
    if (FRONT_IDLE.has(this.skin) && this.direction === 'down' && pose === this.walk.idlePose) {
      const idle = idleData(this.skin);
      this.setFigureTexture(`npc-${this.skin}-idle`).setFlipX(false)
        .setOrigin(idle.originX, idle.originY).setScale(this.def.height / idle.height);
      return;
    }
    if (this.combatControlled && !combatWalk) { this.showCombat(this.fighter!.pose); return; }
    const frame = this.frames.get(`${this.direction}-${pose}`)!;
    this.setFigureTexture(sheetKey(this.skin, frame.sheet), frame.name)
      .setAlpha(1).setY(0)
      .setFlipX(false)
      .setOrigin(frame.originX, frame.originY)
      .setScale(this.scale0 * frame.scale);
  }

  private showCombat(pose: NpcCombatPose, now = this.scene.time.now): void {
    this.figure.setAlpha(1).setY(0);
    if (this.skin === 'soldier' && pose === 'injured') {
      const variant = Math.abs(Math.round(this.def.x + this.def.y)) % fallenData.frames.length;
      const frame = fallenData.frames[variant];
      const texture = this.scene.textures.get(FALLEN_SOLDIER);
      if (!texture.has(frame.name)) texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
      this.figure.setTexture(FALLEN_SOLDIER, frame.name).setFlipX(false)
        .setOrigin(frame.originX, frame.originY).setScale(fallenData.displayWidth / frame.w);
      return;
    }
    if (this.skin === 'bram' && pose !== 'injured') {
      const fighter = this.fighter!;
      const x = fighter.facingX, y = fighter.facingY;
      const direction = Math.abs(x) >= Math.abs(y) ? x < 0 ? 'left' : 'right' : y < 0 ? 'up' : 'down';
      const timing = fighter.bramMotion(now);
      const name = pose === 'attack' ? timing.skill === 'slash'
        ? `attack-${direction}-${timing.frame}`
        : `bram-${timing.skill}-down-left-${timing.frame}`
        : `bram-defense-down-left-${pose === 'hit' ? 1 : 0}`;
      const action = npcStoryAction('bram', name);
      if (action && this.scene.textures.exists(action.key)) {
        this.showActionFrame(action, 0, !name.startsWith('attack-') && x > 0);
        return;
      }
    }
    if (this.skin === 'iris' && (pose === 'attack' || pose === 'guard')) {
      const fighter = this.fighter!;
      const { skill, phase } = fighter.attackMoment(now);
      const name = pose === 'guard' ? 'back-to-back'
        : skill === 'hook' ? ({ ready: 'hook-ready', cast: 'hook-cast', done: 'hook-pull' } as const)[phase]
        : phase === 'ready' ? 'preempt-ready' : 'preempt-strike';
      const action = npcStoryAction(this.skin, name);
      if (action && this.scene.textures.exists(action.key)) {
        this.showActionFrame(action, 0, fighter.facingX < 0);
        return;
      }
    }
    // 고갈(미렐): 생명의 장막을 건 직후부터 무릎을 꿇고 숨을 고른다.
    const exhaustedAge = this.fighter?.exhaustionAge(now);
    if (pose !== 'injured' && exhaustedAge !== undefined) {
      const action = npcStoryAction(this.skin, 'combat-exhaustion');
      if (action && this.scene.textures.exists(action.key)) {
        const index = Math.min(action.frames.length - 1, Math.floor(Math.max(0, exhaustedAge) * action.fps / 1000));
        this.showActionFrame(action, index, (this.fighter!.facingX ?? 0) < 0);
        return;
      }
    }
    const frame = combatData(this.skin)?.frames.find(f => f.name === pose);
    if (!frame) {
      // 전투 그림이 없는 사람(빌린 걷기 그림, 카야, 브람의 쓰러짐)은 서 있는 그림으로 싸우되 노리는 쪽을 본다.
      // 쓰러졌을 때는 한쪽 무릎을 꿇은 듯 낮추고 흐리게 표시해 전투 불능 상태를 알아볼 수 있게 한다.
      const f = this.fighter;
      if (f && (f.facingX || f.facingY)) this.direction = direction8(f.facingX, f.facingY, this.direction);
      this.showFrame(this.walk.idlePose, true);
      if (pose === 'injured') {
        this.figure.setAlpha(0.55).setY(16).setScale(this.figure.scaleX, this.figure.scaleY * 0.82);
      }
      return;
    }
    this.figure.setTexture(`npc-${this.skin}-combat`, pose).setFlipX(this.fighter!.facingX < 0)
      .setOrigin(frame.originX, frame.originY).setScale(this.def.height / NPC_COMBAT.artHeight);
  }
}
