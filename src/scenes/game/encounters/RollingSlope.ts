import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { underStone } from '../../../combat/plateauFoes.ts';
import type { EnemyKey } from '../../../combat/monsterTypes';
import { gullyStep } from '../../../story/chapterSixteenSteps.ts';
import type { Point } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

const WAVES = [
  ['ash-roller', 'cliff-hawk'],
  ['ash-roller', 'cliff-hawk', 'ash-roller'],
  ['ash-roller', 'cliff-hawk', 'ash-roller', 'cliff-hawk'],
] as const satisfies ReadonlyArray<readonly EnemyKey[]>;
const SPAWNS: readonly Point[] = [{ x: 555, y: 425 }, { x: 652, y: 455 }, { x: 613, y: 482 }, { x: 496, y: 475 }];
const RETRY_AT = { x: 508, y: 620 };

class RollingSlope implements Encounter<Enemy> {
  private foes: Enemy[] = [];
  private wave = 0;
  private nextAt = 0;
  private running = false;

  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  owns(foe: Enemy): boolean { return this.foes.includes(foe); }
  busy(): boolean { return this.running; }
  exitBlock(): string | undefined { return this.running ? '비탈의 마물이 아직 남았다' : undefined; }

  update(now: number): void {
    const { host } = this;
    const at = host.hero();
    if (gullyStep(host.quests()) !== 3 || !at || !host.heroAlive() || host.talking() || host.traveling() || host.cutscene()) return;
    if (!this.running) {
      if (at.y > 670) return;
      this.running = true;
      this.nextAt = now;
    }
    if (this.foes.some(foe => host.fighting(foe))) {
      if (host.heroHealth().hp <= 1) {
        this.resetWave(now);
        return;
      }
      return;
    }
    if (this.foes.length) {
      this.foes = [];
      this.wave++;
      this.nextAt = now + 850;
    }
    if (this.wave === WAVES.length) {
      host.setHeroFloor(0);
      this.running = false;
      host.record({ type: 'kill', map: host.mapId, encounter: 'rolling-slope' });
      host.callout('구르는 비탈 · 길이 열렸다');
      return;
    }
    if (now < this.nextAt) return;
    host.setHeroFloor(1);
    this.foes = WAVES[this.wave]!.map((key, i) => {
      const from = SPAWNS[i]!;
      const foe = host.spawnStory(key, from.x, from.y, 33 + Number(this.wave === 2));
      foe.wake(now);
      host.dust(from.x, from.y, 7, now, 55);
      return foe;
    });
    host.callout('구르는 비탈 · ' + (this.wave + 1) + ' / ' + WAVES.length);
  }

  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (kind !== 'stone-drop' || !this.owns(enemy)) return false;
    const impact = enemy.skillsOf('cliff-hawk')?.stoneImpact;
    if (!impact) return false;
    for (const foe of this.foes) {
      if (this.host.fighting(foe) && underStone(impact, foe.character.x, foe.character.y)) {
        foe.skillsOf('ash-roller')?.parried(now, true);
      }
    }
    return false;
  }

  private resetWave(now: number): void {
    for (const foe of this.foes) this.host.vanish(foe);
    this.foes = [];
    this.host.placeHero(RETRY_AT);
    this.host.setHeroFloor(1);
    this.nextAt = now + 1400;
    this.host.callout('이리스: 다시 가자. 같은 떼부터야.');
  }

  destroy(): void { if (this.running) this.host.setHeroFloor(0); }
}

export const ROLLING_SLOPE: EncounterDefinition<Enemy> = {
  id: 'rolling-slope',
  preloadSpawns: () => [{ key: 'ash-roller' }, { key: 'cliff-hawk' }],
  create: host => new RollingSlope(host),
};
