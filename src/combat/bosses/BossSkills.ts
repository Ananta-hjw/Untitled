// 보스가 연계 말고 쓰는 제 기술의 계약 (docs/refactor-plan.md 9-6).
// 적의 몸(combat/Enemy.ts)은 이 인터페이스만 알고, 어느 보스인지는 등록부(registry.ts)만 안다.
// 새 보스는 이 인터페이스를 채운 객체 하나와 등록부 한 줄로 들어온다. Enemy에 `midBoss === …` 갈래를 늘리지 않는다.
import type { Character } from '../../entities/Character';
import type { WalkArea } from '../../world/walkArea';
import type { BossHazards } from '../BossHazards';
import type { BossStrikeFx } from '../BossStrikeFx';
import type { BossStrike, StrikePose } from '../bossMoves';
import type { BossPhase } from '../bossPattern';
import type { HazardKind } from '../Enemy';
import type { GlintKind } from '../ImpactEffects';
import type { MonsterSprite } from '../MonsterSprite';
import type { EnemyHit, MonsterKind, MonsterStats } from '../monsterTypes';

export interface Vec { x: number; y: number }
/** 노리는 상대: 주인공이거나 곁에서 싸우는 동료 */
export interface Foe extends Vec { alive: boolean }

/** 한 프레임 동안 기술이 보는 세상과, 장면에 알리는 길 */
export interface SkillTurn {
  readonly time: number;
  /** 초 */
  readonly dt: number;
  readonly player: Character;
  readonly opponent: Foe;
  readonly area: WalkArea;
  /** 기술의 결과를 장면에 알린다. hit은 범위 안이었는지, (dirX, dirY)는 미는 방향 */
  signal(kind: HazardKind, hit?: boolean, dirX?: number, dirY?: number): void;
  /** 치는 때를 적는다 (저스트 회피가 본다) */
  struck(): void;
  /** 바닥 공격이 터졌다: 치는 때를 적고 알린다 */
  blow(kind: HazardKind, hit: boolean, dirX: number, dirY: number): void;
  /** 몸으로 치는 공격. 맞거나 막혔으면 true */
  strike(hit: EnemyHit): boolean;
  /** 예고 안광. leadMs는 실제 타격까지 남은 시간 */
  glint(x: number, y: number, kind: GlintKind, leadMs: number): void;
}

/** 지금 휘두르는 보통 공격의 시계 (예비 동작부터 되돌림까지) */
export interface Swing {
  readonly startedAt: number;
  readonly windupMs: number;
  readonly strikeMs: number;
  readonly returnMs: number;
  /** 연타의 몇 번째 타인지 (0부터) */
  readonly index: number;
}

/** 기술이 빌려 쓰는 보스의 몸 (Enemy가 채운다). 값은 늘 지금 것이다. */
export interface BossBody {
  readonly character: Character;
  readonly sprite: MonsterSprite | undefined;
  readonly stats: MonsterStats;
  readonly kind: MonsterKind | undefined;
  readonly phase: BossPhase;
  /** 겨눈 방향 (단위 벡터, 기술이 직접 고친다) */
  readonly aim: Vec;
  /** 몸이 그려진 방향 */
  readonly facing: Vec;
  readonly hazards: BossHazards | undefined;
  /** 보통 공격 중이면 그 시계와, 연계의 타면 그 타 */
  readonly swing: Swing | undefined;
  readonly strike: BossStrike | undefined;
  /** 기절해 늘어져 있는지 */
  readonly stunned: boolean;
  /** 지난 기술 뒤로 연계를 아직 한 번도 치지 않았는지 */
  readonly owesString: boolean;
  /** 하던 보통 공격과 남은 연타를 접는다 */
  dropAttack(): void;
  /** 기술을 쓰는 상태로 들어간다 */
  enterSkill(): void;
  /** 기술을 마치고 숨을 고른다 */
  recover(time: number, ms: number): void;
  /** 쓰던 기술이 없다: 다시 쫓는다 */
  chase(): void;
  /** 패링할 수 있는 보통 공격으로 친다 (windups는 타마다의 예비 동작) */
  attack(time: number, windups: readonly number[], dx: number, dy: number): void;
  /** 치는 순간을 알린다 (장면이 빛줄기와 소리를 낸다) */
  cueSwing(): void;
  ghost(time: number): void;
  /** 서리에 언 동안의 이동 속도 배율 */
  speedScale(time: number): number;
  /** 몸을 (dx, dy)만큼 옮긴다 (벽·결계에 막히면 갈 수 있는 만큼). 조금이라도 옮겼으면 true */
  shift(dx: number, dy: number, area: WalkArea): boolean;
  /** 목표로 한 걸음 걷는다. 도착했거나 막혔으면 false. keepClear는 몸이 겹치지 않게 간격을 둘 상대 */
  stepToward(x: number, y: number, step: number, area: WalkArea, keepClear?: Vec): boolean;
  clearStrikeFx(): void;
  /** 체력을 되찾는다 (최대 체력까지) */
  regain(amount: number): void;
}

/** 쓰던 기술이 칼·패링·기절에 어떻게 버티는지 */
export interface SkillGrip {
  /** 칼에 맞아도 밀리지 않는다 */
  readonly steady: boolean;
  /** 맞으면 몸이 움찔한다 (기술은 이어진다) */
  readonly flinches: boolean;
  /** 보통 공격처럼 패링·저스트 회피로 끊긴다 */
  readonly parryable: boolean;
  /** 기절과 차지 패링으로도 끊기지 않는다 */
  readonly unbreakable: boolean;
}

/** 기술 대부분: 기절이나 차지 패링으로만 끊긴다 */
export const CAST_GRIP: SkillGrip = { steady: true, flinches: false, parryable: false, unbreakable: false };
/** 무너져 있는 틈: 맞으면 움찔한다 */
export const OPEN_GRIP: SkillGrip = { ...CAST_GRIP, flinches: true };
/** 끝까지 하는 기술 (정원지기의 회복 시도) */
export const CHANNEL_GRIP: SkillGrip = { ...CAST_GRIP, unbreakable: true };

/** 보스의 제 기술이 보통 공격과 연계에 끼어드는 자리. 필요한 보스만 채운다. */
export interface AttackTweaks {
  /** 칼에 받는 피해의 배율 */
  readonly damageTakenScale: number;
  /** 기술도 연계도 없을 때 보통 공격과 걸음을 대신했으면 true */
  approach(turn: SkillTurn): boolean;
  /** 코앞에서 다른 연계보다 먼저 치는 연계 */
  closeString(time: number, distance: number): readonly BossStrike[] | undefined;
  /** 돌진 묶음이 끝난 자리에서 바로 기술로 이었으면 true */
  afterCharge(turn: SkillTurn): boolean;
  /** 하던 보통 공격이 접혔다 */
  attackDropped(): void;
  /** 예비 동작 동안의 발놀림을 대신했으면 true */
  windupStep(turn: SkillTurn): boolean;
  /** 기술로 뻗은 일격이 받아쳐졌다. 제 방식으로 무너졌으면 true */
  parried(time: number, perfect: boolean): boolean;
  /** 차지 패링에 막혔다. 끊기는 대신 제 방식으로 무너졌으면 true */
  unbound(time: number): boolean;
  /** 제 투사체가 받아쳐졌다. 되날아갈 자리를 돌려주면 그리로, 없으면 온 길로 곧게 되돌아간다 */
  shotParried(time: number): Vec | undefined;
  /** 되돌아온 제 투사체를 맞지 않고 다시 쳐 냈으면 true (피해가 없다) */
  swatShot(time: number): boolean;
  /** 되돌아온 제 투사체에 맞았다. 제 방식으로 무너졌으면 true */
  reflected(time: number): boolean;
  /** 기술이 남긴 것(날아가는 바위, 바닥의 불)과 늘 도는 규칙: 기술을 쓰지 않는 동안에도 매 프레임 */
  linger(turn: SkillTurn): void;
  /** 기술로 뻗는 일격의 자세 (휘두르는 소리와 맞은 자리의 연출이 고른다) */
  readonly strikePose: StrikePose | undefined;
  /** 뿌리를 내려 걷지도 밀리지도 않는지 */
  readonly rooted: boolean;
  /** 이번 보통 공격이 몸으로 달려드는 거리 */
  readonly chargeDistance: number | undefined;
  /** 이번 보통 공격의 피해 배율 */
  readonly attackScale: number;
  /** 근접 연타의 예비 동작에 주인공 옆에서 설 거리 */
  readonly standOff: number;
  /** 막 땅에 떨어져 길을 막을 돌 (한 번만 내준다) */
  takeStone(): Vec | undefined;
  /** 방금 돌이 떨어진 자리 (먼지·충격 연출이 본다) */
  readonly stoneImpact: Vec | undefined;
  /** 칼이 닿지 않는 때인지 */
  readonly untouchable: boolean;
  /** 벽처럼 높은 데 붙어 있으면, 카메라가 올려다볼 자리 */
  readonly perch: Vec | undefined;
  /** 흘리면 크게 미끄러지는 큰 돌진 중인지 */
  readonly heavyRush: boolean;
  /** 주인공의 칼이 닿았다. 막았으면 true */
  bladeContact(time: number, heroX: number, heroY: number, piercing: boolean): boolean;
  /** 파쇄 일격(combat/shatter.ts)에 맞았다. 피해를 셈하기 전에 부른다 */
  shattered(time: number): void;
  /** 연계 타의 자세를 제 그림으로 그렸으면 true */
  showStrikePose(strike: BossStrike, elapsed: number, windupMs: number, strikeMs: number, returnMs: number): boolean;
  /** 연계의 궤적 그림으로 기술을 그렸으면 true */
  paintCast(fx: BossStrikeFx, time: number): boolean;
}

/** 보스의 제 기술: 한 번에 하나만 쓴다 */
export interface BossSkills extends Partial<AttackTweaks> {
  /** 지금 쓰는 기술이 버티는 방식 */
  readonly grip: SkillGrip;
  /** 연계를 먼저 고르고, 칠 연계가 없을 때만 기술을 고르는지 */
  readonly stringsFirst?: boolean;
  /** 막 나타났다: 첫 기술까지 쉰다. home은 물러날 자리 */
  start(time: number, home?: Vec): void;
  /** 쫓는 동안: 기술을 시작했으면 true (이번 프레임은 여기서 끝난다) */
  choose(turn: SkillTurn): boolean;
  /** 기술 차례가 됐는지 (거리를 재다가 쫓기로 넘긴다) */
  due(time: number): boolean;
  /** 기술을 쓰는 동안 */
  update(turn: SkillTurn): void;
  /** 매 프레임 그린다 (기술을 쓰지 않을 때도) */
  draw?(time: number): void;
  /** 기절이나 차지 패링으로 끊겼다. 상태는 부른 쪽이 정한다. */
  cancel(time: number): void;
  /** 쓰러졌다: 남은 그림까지 지운다 */
  clear(): void;
  /** 적이 완전히 사라질 때(vanish 등) 소유한 그래픽·이미지를 정리한다 */
  destroy?(): void;
}
