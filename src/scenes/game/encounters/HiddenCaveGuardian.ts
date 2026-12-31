// 숨은 굴의 상자를 지키는 정예 수호자 (world/hiddenCaves.ts의 guardian).
// 보스전이 아니다: 경고도 결계도 보스 막대도 없이, 안쪽으로 들어서면 깨어나 싸운다(보스는 상급 이상만 쓴다).
// 한 번 쓰러뜨리면 저장되어 다시 나오지 않고 안쪽 상자의 봉인이 풀린다.
import { FROST_MANE } from '../../../combat/frostMane.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import {
  CAVE_GUARDIANS_SAVE_KEY, CAVE_GUARDIAN_AT, guardianFallen, hiddenCaveOn, parseFallenGuardians, serializeFallenGuardians,
  type CaveGuardian,
} from '../../../world/hiddenCaves.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 굴 입구(y=850)에서 안쪽으로 조금 걸어 들어가면 수호자가 깨어난다 */
const WAKE_Y = 760;
const GUARDIAN_SCALE = 1.16;
const FROST_RISE_MS = 420;

export class HiddenCaveGuardian implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private readonly def: CaveGuardian | undefined;
  private guardian?: Enemy;
  private over: boolean;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    this.def = hiddenCaveOn(host.mapId)?.guardian;
    this.over = !this.def || guardianFallen(host.readSave(CAVE_GUARDIANS_SAVE_KEY), this.def.id);
  }

  owns(enemy: Enemy): boolean { return enemy === this.guardian; }

  update(now: number): void {
    const { host, def, guardian } = this;
    if (this.over || !def) return;
    if (guardian) {
      if (!host.fighting(guardian)) this.fallen(def);
      return;
    }
    const hero = host.hero();
    if (!hero || hero.y > WAKE_Y || !host.heroAlive() || host.cutscene() || host.talking()) return;
    this.guardian = this.rise(def, now);
  }

  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (!this.owns(enemy) || kind !== 'slam') return false;
    const center = enemy.skillsOf('frost-mane')?.casting?.center;
    this.host.shake(260, 0.011);
    this.host.sound?.('heavy');
    if (center) this.host.dust(center.x, center.y, 14, now, FROST_MANE.slam.rx * 0.7);
    return false;
  }

  destroy(): void { this.guardian = undefined; }

  private rise(def: CaveGuardian, now: number): Enemy {
    const { host } = this, { x, y } = CAVE_GUARDIAN_AT;
    const guardian = host.spawnStory(def.key, x, y, def.level);
    const sprite = guardian.character.sprite;
    if (def.id === 'hidden-frost-behemoth' && 'useFrostBehemothIdle' in sprite) {
      guardian.interrupt(now, FROST_RISE_MS);
      sprite.useFrostBehemothIdle();
    }
    guardian.promote(def.hpScale, def.damageScale, def.tint, GUARDIAN_SCALE);
    guardian.skillsOf('frost-mane')?.start(now);
    guardian.skillsOf('ash-roller')?.start(now);
    guardian.wake(now);
    host.dust(x, y, 12, now, 90);
    host.sound?.('roar');
    host.callout(def.entrance);
    return guardian;
  }

  private fallen(def: CaveGuardian): void {
    const { host } = this;
    this.over = true;
    const before = parseFallenGuardians(host.readSave(CAVE_GUARDIANS_SAVE_KEY));
    host.writeSave(CAVE_GUARDIANS_SAVE_KEY, serializeFallenGuardians(new Set([...before, def.id])));
    host.callout(`${def.name} 처치 · 안쪽 상자의 봉인이 풀렸다!`);
  }
}

export const HIDDEN_CAVE_GUARDIAN: EncounterDefinition<Enemy, HiddenCaveGuardian> = {
  id: 'hidden-cave-guardian',
  active: (_quests, map) => !!hiddenCaveOn(map)?.guardian,
  preloadSpawns: (_quests, map, readSave) => {
    const guardian = hiddenCaveOn(map)?.guardian;
    return guardian && !guardianFallen(readSave(CAVE_GUARDIANS_SAVE_KEY), guardian.id) ? [{ key: guardian.key }] : [];
  },
  create: host => new HiddenCaveGuardian(host),
};
