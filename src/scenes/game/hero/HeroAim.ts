import type { Enemy } from '../../../combat/Enemy';
import { aimAttack, type Aim } from './HeroAttack.ts';
import type { HeroCombat, Spot } from './HeroCombat';

export interface HeroAimHost extends Pick<HeroCombat, 'player' | 'rig' | 'enemies' | 'untargetable'> {
  /** 안개 실에 붙잡힌, 주인공이 아닌 사람 */
  heldAlly(): Spot | undefined;
}

export interface AimRequest {
  readonly input: Spot;
  /** 적에게 달려드는 칼질인지 (반격 일섬, 전용 버튼의 일섬·발도) */
  readonly rush: boolean;
  /** 가장 먼저 겨눌 적 */
  readonly prefer?: Enemy;
}

/** 칼질이 향할 쪽을 고른다. 규칙은 순수한 aimAttack에 있고, 여기서는 지금 겨눌 수 있는 적을 모아 넘긴다. */
export class HeroAim {
  /** 방금 저스트 회피로 피한 적: 다음 반격 일섬이 먼저 겨눈다 */
  counterTarget?: Enemy;
  private readonly host: HeroAimHost;

  constructor(host: HeroAimHost) {
    this.host = host;
  }

  choose({ input, rush, prefer }: AimRequest): Aim {
    const { player, rig, enemies } = this.host;
    const touchable = enemies.filter(e => e.character.alive && !e.untouchable);
    return aimAttack({
      hero: player,
      look: rig!.lookDirection,
      side: player.facing,
      input,
      counter: rush,
      counterTarget: rush && prefer && prefer.character.alive && !prefer.untouchable ? prefer.character : undefined,
      held: this.host.heldAlly(),
      aimable: touchable.filter(e => !this.host.untargetable(e)).map(e => e.character),
      rushable: touchable.map(e => e.character),
    });
  }

  forget(): void {
    this.counterTarget = undefined;
  }
}
