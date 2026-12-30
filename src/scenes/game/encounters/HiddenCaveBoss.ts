// 4대 탐색 능력으로 연 숨은 보스 방 5곳의 수호자 전투 (world/hiddenCaves.ts).
// 안쪽으로 발을 들이면 숨은 보스가 깨어나 결계를 열고, 한 번 쓰러뜨리면 저장되어 다시 나오지 않으며 안쪽 상자의 봉인이 풀린다.
import { FROST_MANE } from '../../../combat/frostMane.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import {
  CAVE_BOSS_ARENA, CAVE_BOSS_SPAWN, HIDDEN_BOSSES_SAVE_KEY,
  hiddenCaveOn, isHiddenBossDefeated, parseDefeatedHiddenBosses, serializeDefeatedHiddenBosses,
  type HiddenCaveBossDef,
} from '../../../world/hiddenCaves.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 굴 입구(y=850)에서 안쪽으로 조금 걸어 들어가면 수호자가 깨어난다 */
const WAKE_Y = 760;

export class HiddenCaveBoss implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private readonly def: HiddenCaveBossDef | undefined;
  private boss?: Enemy;
  private woken = false;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    this.def = hiddenCaveOn(host.mapId)?.boss;
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.boss;
  }

  update(): void {
    const { host, def } = this;
    if (!def || this.boss || this.woken) return;
    if (isHiddenBossDefeated(host.readSave(HIDDEN_BOSSES_SAVE_KEY), def.id)) return;
    const hero = host.hero();
    if (!hero || !host.heroAlive() || host.bossWarning() || host.bossPresent() || host.cutscene() || host.talking()) return;
    if (hero.y > WAKE_Y) return;
    this.woken = true;
    host.warnBoss(
      [{ key: def.key, ...CAVE_BOSS_SPAWN, level: def.level, boss: true, story: true }],
      def.name,
      {
        arena: CAVE_BOSS_ARENA,
        rise: true,
        barName: def.name,
        title: { epithet: def.epithet, distinction: 'elite' },
        entrance: () => def.entrance,
        spawned: enemy => {
          this.boss = enemy;
          enemy.applyBoost(def.hpScale ?? 1, def.damageScale ?? 1, def.tint, 1.16);
          if (def.key === 'frost-mane') {
            enemy.skillsOf('frost-mane')?.start(host.now());
          } else if (def.key === 'ash-roller') {
            enemy.skillsOf('ash-roller')?.start(host.now());
          }
        },
      },
    );
  }

  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy !== this.boss) return false;
    if (kind === 'slam') {
      const center = enemy.skillsOf('frost-mane')?.casting?.center;
      this.host.shake(260, 0.011);
      this.host.sound?.('heavy');
      if (center) this.host.dust(center.x, center.y, 14, now, FROST_MANE.slam.rx * 0.7);
    }
    return false;
  }

  defeated(enemy: Enemy): void {
    const { host, def } = this;
    if (!def || enemy !== this.boss) return;
    this.boss = undefined;
    const defeated = parseDefeatedHiddenBosses(host.readSave(HIDDEN_BOSSES_SAVE_KEY));
    host.writeSave(HIDDEN_BOSSES_SAVE_KEY, serializeDefeatedHiddenBosses(new Set([...defeated, def.id])));
    host.callout('수호자가 쓰러졌다 · 안쪽 상자의 봉인이 풀렸다!');
  }

  heroDown(): void {
    this.woken = false;
    this.boss = undefined;
  }

  destroy(): void {
    this.boss = undefined;
  }
}

export const HIDDEN_CAVE_BOSS_ENCOUNTER: EncounterDefinition<Enemy, HiddenCaveBoss> = {
  id: 'hidden-cave-boss',
  active: (_quests, map) => !!hiddenCaveOn(map)?.boss,
  preloadSpawns: (_quests, map, readSave) => {
    const boss = hiddenCaveOn(map)?.boss;
    return boss && !isHiddenBossDefeated(readSave(HIDDEN_BOSSES_SAVE_KEY), boss.id) ? [{ key: boss.key }] : [];
  },
  nextArena: (_quests, map) => hiddenCaveOn(map)?.boss ? CAVE_BOSS_ARENA : undefined,
  create: host => new HiddenCaveBoss(host),
};
