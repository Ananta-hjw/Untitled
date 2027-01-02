import type { Enemy } from '../../../combat/Enemy';
import type { QuestEvent } from '../../../story/quests.ts';
import {
  GUILD_SAVE_KEY,
  findHunt,
  parseGuild,
  type GuildHuntDef,
} from '../../../story/guild.ts';
import { GUILD_HUNT_CENTER } from '../../../world/guildTown.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter.ts';

const RETURN_DELAY_MS = 2200;
const HERO_FLOOR = 1;

/**
 * 「길드 토벌 터」 실시간 동행 토벌 사건.
 * - 편성한 길드원(최대 2명)이 GuildSystem을 통해 함께 싸운다.
 * - 쓰러지더라도 본편 피해·잔광 손실 없이(HERO_FLOOR = 1) 별채 길드 터로 복귀한다.
 */
export class GuildHuntEncounter implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private readonly hunt?: GuildHuntDef;
  private readonly spawned = new Set<Enemy>();
  private waveIndex = 0;
  private started = false;
  private finished = false;
  private returnAt?: number;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    this.hunt = findHunt(parseGuild(host.readSave(GUILD_SAVE_KEY)).activeHunt);
  }

  built(): void {
    this.host.setHeroFloor(HERO_FLOOR);
    if (!this.hunt) {
      this.host.callout('진행 중인 토벌 의뢰가 없습니다.');
      this.returnAt = this.host.now() + 900;
      this.finished = true;
      return;
    }
    this.host.callout(`${this.hunt.name} 시작 · 1/${this.hunt.waves.length}무리`);
    this.spawnWave(0);
    this.started = true;
  }

  quietMap(): boolean {
    return true;
  }

  owns(enemy: Enemy): boolean {
    return this.spawned.has(enemy);
  }

  busy(): boolean {
    return !this.finished;
  }

  /** 동행 토벌 적 처치는 본편 퀘스트 카운터에 적지 않는다. */
  event(ev: QuestEvent): boolean {
    return ev.type === 'kill';
  }

  update(now: number): void {
    if (this.returnAt !== undefined) {
      if (now >= this.returnAt) {
        this.returnAt = undefined;
        this.host.returnToGuildTown?.();
      }
      return;
    }
    if (!this.started || !this.hunt || this.finished) return;

    // 무손실 패배 체크 (HERO_FLOOR = 1)
    if (this.host.heroHealth().hp <= HERO_FLOOR) {
      this.finished = true;
      this.clearSpawned();
      const msg = this.host.finishGuildHunt?.(false) ?? '토벌 실패 · 길드 터로 돌아갑니다';
      this.host.callout(msg);
      this.returnAt = now + RETURN_DELAY_MS;
      return;
    }

    let alive = false;
    for (const e of this.spawned) {
      if (this.host.fighting(e)) { alive = true; break; }
    }
    if (alive) return;

    const nextWave = this.waveIndex + 1;
    if (nextWave < this.hunt.waves.length) {
      this.waveIndex = nextWave;
      this.spawnWave(nextWave);
      this.host.callout(`${nextWave + 1}/${this.hunt.waves.length}무리 등장!`);
      return;
    }

    this.finished = true;
    this.clearSpawned();
    const msg = this.host.finishGuildHunt?.(true) ?? `${this.hunt.name} 완료`;
    this.host.callout(msg);
    this.returnAt = now + RETURN_DELAY_MS;
  }

  destroy(): void {
    this.host.setHeroFloor(0);
    this.spawned.clear();
  }

  private clearSpawned(): void {
    for (const enemy of this.spawned) {
      if (this.host.fighting(enemy)) this.host.vanish(enemy);
    }
    this.spawned.clear();
  }

  private spawnWave(index: number): void {
    if (!this.hunt) return;
    const wave = this.hunt.waves[index];
    if (!wave) return;
    for (const s of wave) {
      const enemy = this.host.spawnStory(
        s.key,
        GUILD_HUNT_CENTER.x + s.dx,
        GUILD_HUNT_CENTER.y + s.dy,
        s.level,
        s.hpScale,
      );
      // 본편 경험치·드랍·마물 수첩 기록과 완전히 분리한다.
      enemy.rewardless = true;
      this.spawned.add(enemy);
    }
  }
}

export const GUILD_HUNT_ENCOUNTER: EncounterDefinition<Enemy> = {
  id: 'guild-hunt',
  preloadSpawns(_quests, _map, readSave) {
    const hunt = findHunt(parseGuild(readSave(GUILD_SAVE_KEY)).activeHunt);
    if (!hunt) return [];
    const seen = new Set<string>();
    const list: { key: (typeof hunt.waves)[number][number]['key'] }[] = [];
    for (const wave of hunt.waves) {
      for (const s of wave) {
        if (!seen.has(s.key)) {
          seen.add(s.key);
          list.push({ key: s.key });
        }
      }
    }
    return list;
  },
  create(host) {
    return new GuildHuntEncounter(host);
  },
};
