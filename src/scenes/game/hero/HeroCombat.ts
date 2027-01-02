import type { AbsorbSystem } from '../systems/AbsorbSystem';
import type { CombatFeedback } from '../CombatFeedback';
import type { Enemy } from '../../../combat/Enemy';
import type { Character } from '../../../entities/Character';
import type { HeroSprite } from '../../../entities/HeroSprite';
import type { DerivedStats } from '../../../entities/attributes';
import type { LevelStats } from '../../../entities/progression';
import type { AggregatedPassives } from '../../../items/equipment';
import type { QuestEvent } from '../../../story/quests';
import type { CombatCamera } from './CombatCamera';
import type { HeroAim } from './HeroAim';
import type { HeroAttack } from './HeroAttack';
import type { HeroBlade } from './HeroBlade';
import type { HeroDodge } from './HeroDodge';
import type { HeroGains } from './HeroGains';
import type { HeroGuard } from './HeroGuard';
import type { HeroHurt } from './HeroHurt';
import type { HeroInput } from './HeroInput';
import type { StyleMeter } from './StyleMeter';

export interface Spot {
  x: number;
  y: number;
}

/** 걸을 수 있는 땅 (world의 WalkArea) */
export interface Ground {
  /** 벽을 보며 옮긴 자리. 돌려준 객체는 다음 호출에 다시 쓰이므로 값만 읽는다. */
  move(x: number, y: number, dx: number, dy: number): Readonly<Spot>;
  hasClearPath(x1: number, y1: number, x2: number, y2: number, step?: number): boolean;
}

/**
 * 주인공 전투를 맡은 객체들이 함께 보는 것. 장면이 하나 만들어 주고, 각 객체는 자기가 쓰는 것만 Pick으로 골라 받는다
 * (그래서 무엇에 기대는지 생성자에서 바로 보이고, Node 테스트에서는 그것만 흉내 내면 된다).
 * 장면이 다시 시작되면 안의 것이 바뀌므로 값을 들고 있지 말고 쓸 때마다 읽는다.
 */
export interface HeroCombat {
  /** 게임 시계 (ms) */
  readonly now: number;
  readonly player: Character;
  /** 주인공의 그림 (자세와 칼날) */
  readonly rig: HeroSprite | undefined;
  readonly enemies: readonly Enemy[];
  readonly ground: Ground;
  /** 대화가 열려 있는 동안에는 맞지도 막지도 않는다 */
  readonly talking: boolean;

  // ---- 상태를 가진 부품
  readonly feedback: CombatFeedback;
  readonly input: HeroInput;
  readonly dodge: HeroDodge;
  readonly attack: HeroAttack;
  readonly guard: HeroGuard<Enemy>;
  readonly hurt: HeroHurt;
  readonly absorb: AbsorbSystem;
  readonly style: StyleMeter;
  readonly camera: CombatCamera;
  readonly aim: HeroAim;
  readonly blade: HeroBlade;
  readonly gains: HeroGains;

  // ---- 능력치
  readonly stats: LevelStats;
  readonly derived: DerivedStats;
  /** 착용 중인 장신구 2칸의 합산 패시브 (생략 시 없음) */
  readonly passives?: AggregatedPassives;
  readonly resonating: boolean;
  readonly weaponRank: number;
  /** 공명과 축복이 주는 피해에 곱하는 배율 */
  damageScale(): number;
  /** 방어력·공명·축복으로 줄인 피해 */
  mitigated(raw: number): number;

  // ---- 장면이 해 주는 일
  /** 걷던 속도와 발먼지를 멈춘다 */
  stopMoving(): void;
  dismissHint(): void;
  refreshHud(): void;
  questEvent(event: QuestEvent): void;
  /** 주인공이 정밀·차지 패링이나 저스트 회피로 틈을 만든 적 (동료가 먼저 노린다) */
  focusCompanion(enemy: Enemy, by: 'parry' | 'dodge'): void;
  /** 정면의 껍질·방패가 칼을 막았으면 true (반격·7단처럼 뚫는 공격은 piercing, 파쇄 일격은 breaksShell) */
  shellBlocked(enemy: Enemy, piercing: boolean, x: number, y: number, breaksShell?: boolean): boolean;
  /** 맞은 적의 뒤처리: 쓰러졌으면 보상, 아니면 밀려나고 움찔한다 */
  resolveHit(enemy: Enemy, died: boolean, dirX: number, dirY: number, push: number): void;
  bossRoar(enemy: Enemy): void;
  /** 이름 있는 보스 싸움의 그 보스인지 */
  isBoss(enemy: Enemy): boolean;
  /** 이름 있는 보스를 쓰러뜨린 마무리 연출이 떠 있는지 (그 흔들림과 느린 화면을 덮지 않는다) */
  readonly finaleShowing: boolean;
  /** 칼로 벨 수도 겨눌 수도 없는 적 (안개를 잣는 자의 본체) */
  untargetable(enemy: Enemy): boolean;
}
