// 4장 메인 3 「서리 수레」 단계 1의 눈사태 길 (docs/story-chapter4.md): 행렬의 앞 수레를 바위 그늘로 세 번 이끈다.
// 규칙은 순수 story/avalancheRoad.ts, 그림은 눈보라 고개 연출(world/stages/blizzardPass.ts)이 그린다.
// 이 사건이 맡는 것: 한 걸음씩 돌리기, 알림·흔들림·눈더미에 맞는 피해, 세 자리를 다 넘으면 조사 사건 기록.
// 손님 동료 브람이 함께 걷는다(story/frostCart.ts bramWalksAlong).
import { AVALANCHE, AvalancheRun } from '../../../story/avalancheRoad.ts';
import { avalancheActive } from '../../../story/frostCart.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class AvalancheRoad implements Encounter<Enemy> {
  run?: AvalancheRun;
  private told = false;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  /** 수레를 이끄는 동안에는 고개의 늑대가 나오지 않는다 */
  quietMap(): boolean {
    return avalancheActive(this.host.quests(), this.host.mapId);
  }

  afterHero(now: number, dt: number): void {
    const host = this.host;
    const painter = host.stage('blizzard');
    if (!avalancheActive(host.quests(), host.mapId)) {
      if (this.run) {
        this.run = undefined;
        painter?.avalanche(undefined);
      }
      return;
    }
    const hero = host.hero();
    if (!hero || !host.heroAlive() || host.cutscene() || host.talking() || host.traveling()) return;
    const run = this.run ??= new AvalancheRun();
    if (!this.told) {
      this.told = true;
      host.callout('브람: 수레를 따라오게 해라. 비탈이 울리면 바위 그늘로 들여라.');
    }
    for (const event of run.step(now, dt, hero, host.heroDodging(), (x, y) => host.walkable(x, y))) {
      switch (event.kind) {
        case 'warn':
          host.shake(AVALANCHE.warningMs * .25, .002);
          host.sound?.('warn');
          host.callout(event.zone === 0 ? '비탈의 눈이 일어난다! 수레를 바위 그늘로!' : '또 비탈이 운다! 바위 그늘로!');
          break;
        case 'fall':
          host.shake(420, .009);
          host.sound?.('heavy');
          break;
        case 'land': {
          const zone = run.zones[event.zone]!;
          host.dust(zone.fall.x, zone.fall.y, 18, now, 160);
          if (event.heroHit) {
            host.groundHit({
              name: '눈사태', level: -1, damage: AVALANCHE.damage, what: '눈더미', from: { x: zone.fall.x, y: zone.fall.y - 300 },
              push: AVALANCHE.push, slow: { scale: AVALANCHE.slowScale, ms: AVALANCHE.slowMs, callout: '눈더미에 발이 파묻혔다' }, color: '#dff1ff',
            });
          }
          host.callout(event.cartSafe ? `수레가 바위 그늘에 숨었다 (${event.zone + 1}/${run.zones.length})` : '수레가 눈에 묻혔다… 사람들이 파낸다');
          break;
        }
        case 'dug':
          host.callout('수레를 다시 세웠다. 바위 그늘을 보며 가자');
          break;
        case 'done':
          host.record({ type: 'inspect', spot: 'avalanche-road', map: 'blizzard-pass' });
          break;
      }
    }
    painter?.avalanche({
      now, cart: run.cart, buried: run.buried, zone: run.zone, warning: run.warning(now), falling: run.falling(now),
      piles: run.piles.map(p => ({ zone: p.zone, age: now - p.at })),
    });
  }

  destroy(): void {
    this.host.stage('blizzard')?.avalanche(undefined);
  }
}

export const AVALANCHE_ROAD_ENCOUNTER: EncounterDefinition<Enemy, AvalancheRoad> = {
  id: 'avalanche-road',
  create: host => new AvalancheRoad(host),
};
