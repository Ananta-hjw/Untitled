import { VERTICAL_SPEED_RATIO } from '../../../config.ts';
import { movementFacing } from '../../../entities/heroFrames.ts';
import { CombatCamera } from './CombatCamera.ts';
import { EnemyStrikes, type EnemyStrikesHost } from './EnemyStrikes.ts';
import { FlashFinisher, type FlashFinisherHost } from './FlashFinisher.ts';
import { GroundHazards, type GroundHazardsHost } from './GroundHazards.ts';
import { GuardPainter, type GuardPainterHost } from './GuardPainter.ts';
import { GuardStance, type GuardStanceHost } from './GuardStance.ts';
import { HeroAim, type HeroAimHost } from './HeroAim.ts';
import { HeroBlade, type HeroBladeHost } from './HeroBlade.ts';
import { HeroDamage, type HeroDamageHost } from './HeroDamage.ts';
import { HeroGains, type HeroGainsHost } from './HeroGains.ts';
import { HeroParry, type HeroParryHost } from './HeroParry.ts';
import { HeroWalk, type HeroWalkHost } from './HeroWalk.ts';
import { JustDodge, type JustDodgeHost } from './JustDodge.ts';
import { ResonanceBurst, type ResonanceBurstHost } from './ResonanceBurst.ts';
import { ShatterBlow, type ShatterBlowHost } from './ShatterBlow.ts';
import { ShellContact } from './ShellContact.ts';
import { StyleMeter } from './StyleMeter.ts';

/** 전투 객체들이 필요로 하는 것을 모두 모은 것 */
type Needs = HeroAimHost & HeroBladeHost & HeroDamageHost & HeroGainsHost & HeroParryHost & HeroWalkHost
  & FlashFinisherHost & EnemyStrikesHost & GroundHazardsHost & GuardPainterHost & GuardStanceHost & JustDodgeHost & ResonanceBurstHost & ShatterBlowHost;

/** 그 가운데 여기서 만든 객체들이 서로에게 주는 것 */
type Provided = 'style' | 'camera' | 'aim' | 'gains' | 'blade' | 'damage' | 'parry' | 'shellBlocked' | 'stopMoving' | 'justDodge' | 'warded' | 'walkSpeed' | 'trimGraceInvulnerability' | 'aimGuardThreat';

/** 나머지는 장면이 준다 */
export type HeroKitHost = Omit<Needs, Provided>;

/**
 * 주인공의 전투를 이루는 객체들을 한곳에서 만들고 서로 이어 준다. 규칙은 갖지 않는다.
 * 각 객체는 자기 Host 형식에 적힌 것만 받으므로, 여기와 장면을 빼면 서로를 직접 만들거나 찾지 않는다.
 */
export class HeroKit {
  readonly style: StyleMeter;
  readonly camera = new CombatCamera();
  readonly aim: HeroAim;
  readonly gains: HeroGains;
  readonly walk: HeroWalk;
  readonly stance: GuardStance;
  readonly painter: GuardPainter;
  readonly blade: HeroBlade;
  readonly flash: FlashFinisher;
  readonly damage: HeroDamage;
  readonly parry: HeroParry;
  readonly strikes: EnemyStrikes;
  readonly hazards: GroundHazards;
  readonly burst: ResonanceBurst;
  readonly shell: ShellContact;
  readonly shatter: ShatterBlow;
  readonly dodgeReward: JustDodge;

  constructor(host: HeroKitHost) {
    const context = this.context(host);
    this.style = new StyleMeter(() => host.feedback.hud);
    this.aim = new HeroAim(context);
    this.gains = new HeroGains(context);
    this.walk = new HeroWalk(context);
    this.stance = new GuardStance(context);
    this.painter = new GuardPainter(context);
    this.shell = new ShellContact(context);
    this.blade = new HeroBlade(context);
    this.flash = new FlashFinisher(context);
    this.damage = new HeroDamage(context);
    this.parry = new HeroParry(context);
    this.dodgeReward = new JustDodge(context);
    this.strikes = new EnemyStrikes(context);
    this.hazards = new GroundHazards(context);
    this.burst = new ResonanceBurst(context);
    this.shatter = new ShatterBlow(context);
  }

  /** 장면이 준 것 위에 이 묶음의 객체들을 얹는다. 객체들은 서로를 가리키므로 쓸 때 꺼내 가게 한다. */
  private context(host: HeroKitHost): Needs {
    const kit = this;
    const own: Pick<Needs, Provided> = {
      get style() { return kit.style; },
      get camera() { return kit.camera; },
      get aim() { return kit.aim; },
      get gains() { return kit.gains; },
      get blade() { return kit.blade; },
      get damage() { return kit.damage; },
      get parry() { return kit.parry; },
      get walkSpeed() { return kit.walk.pace; },
      stopMoving: () => kit.walk.halt(),
      shellBlocked: (enemy, piercing, x, y) => kit.shell.blocked(enemy, piercing, x, y),
      justDodge: enemy => kit.dodgeReward.reward(enemy),
      warded: source => kit.strikes.warded(source),
      trimGraceInvulnerability: time => {
        if (time >= kit.damage.blinkUntil) host.player.invulnerableUntil = Math.min(host.player.invulnerableUntil, time);
      },
      aimGuardThreat: fromAttack => {
        const { player, rig, enemies } = host;
        if (!rig) return;
        let threatDist = 480;
        let threat: { dx: number; dy: number } | undefined;
        let nearDist = fromAttack ? 260 : 0;
        let near: { dx: number; dy: number } | undefined;
        for (const enemy of enemies) {
          const c = enemy.character;
          if (!c.alive || enemy.untouchable) continue;
          const dx = c.x - player.x, dy = c.y - player.y;
          const dist = Math.hypot(dx, dy / VERTICAL_SPEED_RATIO);
          if (enemy.midAttack || enemy.state === 'skill' || enemy.state === 'dive') {
            if (dist < threatDist) { threatDist = dist; threat = { dx, dy }; }
          } else if (dist < nearDist) {
            nearDist = dist;
            near = { dx, dy };
          }
        }
        const pick = threat ?? near;
        if (!pick) return;
        rig.setAttackFacing(movementFacing(pick.dx, pick.dy, rig.lookDirection, false));
        if (Math.abs(pick.dx) > 6) player.face(pick.dx);
      },
    };
    return Object.create(host, Object.getOwnPropertyDescriptors(own)) as Needs;
  }

  /** 쓰러짐: 진행 중이던 것과 쌓아 둔 것을 모두 거둔다 */
  down(time: number): void {
    this.damage.clear();
    this.flash.cancel(time);
    this.flash.dropSevers();
    this.walk.halt();
    this.aim.forget();
    this.style.clear();
    this.camera.reset();
  }
}
