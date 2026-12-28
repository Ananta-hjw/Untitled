// 12장 현상금 게시판의 정예 마물 6종 (story/bounties.ts).
// 벽 밑 길(plateau-foot), 순례 협곡(pilgrim-gorge), 성벽 밖 야영지(graben-camp)에 수주 중인 정예를 세운다.
// 특수 조건(돌 피격 0, 정밀 패링, 90초 제한, 차지 패링, 물약 미사용)을 만족한 채 쓰러뜨리면 'ready'로 저장한다.
// 1번(wall-roller)은 메인 1 첫 현상금 단계 완료도 함께 기록한다.
import type { MonsterSprite } from '../../../combat/MonsterSprite';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import {
  BOUNTY_SAVE_KEY, activeBountiesOnMap, bountyConditionMet, markBountyReady,
  parseBountySave, serializeBountySave, type BountyDef, type BountyId,
} from '../../../story/bounties.ts';
import { firstBountyActive } from '../../../story/chapterTwelveSteps.ts';
import type { QuestEvent } from '../../../story/quests.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

interface LiveBounty {
  readonly def: BountyDef;
  readonly enemy: Enemy;
  startedAt: number | undefined;
  /** 이 마물이 마지막으로 때린 때: 패링이 이 마물의 공격을 받아 낸 것인지 가린다 */
  seenStrikeAt: number | undefined;
  stoneHits: number;
  perfectParries: number;
  chargeParries: number;
  flasksUsed: number;
}

const ENGAGE_RADIUS = 540;

export class BountyHunt implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private readonly active = new Map<BountyId, LiveBounty>();
  /** 이번 방문에서 이미 쓰러뜨린 의뢰: 조건을 못 채웠으면 맵에 다시 와야 나온다 */
  private readonly fallen = new Set<BountyId>();

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  owns(enemy: Enemy): boolean {
    for (const entry of this.active.values()) if (entry.enemy === enemy) return true;
    return false;
  }

  built(): void { this.syncSpawns(); }
  questsChanged(): void { this.syncSpawns(); }

  event(ev: QuestEvent): boolean {
    if (ev.type === 'parry') {
      for (const entry of this.active.values()) {
        if (entry.enemy.lastStrikeAt === undefined || entry.enemy.lastStrikeAt === entry.seenStrikeAt) continue;
        // 540px 진입 직후 같은 프레임의 첫 패링도 놓치지 않도록 즉시 교전 시작으로 기록한다.
        if (entry.startedAt === undefined) {
          entry.startedAt = this.host.now();
          this.host.callout(`현상금 대상: ${entry.def.targetName} · ${entry.def.conditionText}`);
        }
        entry.seenStrikeAt = entry.enemy.lastStrikeAt;
        entry.perfectParries += 1;
        if (ev.charge) entry.chargeParries += 1;
      }
    } else if (ev.type === 'item') {
      const hero = this.host.hero();
      for (const entry of this.active.values()) {
        if (entry.startedAt === undefined) continue;
        const c = entry.enemy.character;
        const engaged = entry.enemy.state !== 'wander' || c.hp < c.maxHp
          || (hero !== undefined && Math.hypot(hero.x - c.x, hero.y - c.y) <= ENGAGE_RADIUS);
        if (engaged) entry.flasksUsed += 1;
      }
    }
    return false;
  }

  hazard(enemy: Enemy, kind: HazardKind, hit: boolean): boolean {
    if (hit && kind === 'stone-drop') {
      for (const entry of this.active.values()) {
        if (entry.enemy === enemy) entry.stoneHits += 1;
      }
    }
    return false;
  }

  update(now: number): void {
    const hero = this.host.hero();
    if (!hero || !this.host.heroAlive()) return;
    for (const [id, entry] of this.active.entries()) {
      const { def, enemy } = entry;
      if (!this.host.fighting(enemy)) {
        this.active.delete(id);
        this.fallen.add(id);
        this.resolveDefeat(entry, now);
        continue;
      }
      entry.seenStrikeAt = enemy.lastStrikeAt;
      if (entry.startedAt === undefined) {
        const c = enemy.character;
        if (c.hp < c.maxHp || enemy.state !== 'wander' || Math.hypot(hero.x - c.x, hero.y - c.y) <= ENGAGE_RADIUS) {
          entry.startedAt = now;
          this.host.callout(`현상금 대상: ${def.targetName} · ${def.conditionText}`);
        }
      }
    }
  }

  destroy(): void {
    this.active.clear();
  }

  private syncSpawns(): void {
    const { host } = this;
    const save = parseBountySave(host.readSave(BOUNTY_SAVE_KEY));
    const list = activeBountiesOnMap(save, host.quests(), host.mapId);
    for (const def of list) {
      if (this.active.has(def.id) || this.fallen.has(def.id)) continue;
      const enemy = host.spawnStory(def.key, def.at.x, def.at.y, def.level, 1.55);
      enemy.character.setScale(1.16);
      (enemy.character.sprite as MonsterSprite).useBountyArt(def.id, def.tint);
      this.active.set(def.id, {
        def, enemy, startedAt: undefined, seenStrikeAt: undefined,
        stoneHits: 0, perfectParries: 0, chargeParries: 0, flasksUsed: 0,
      });
    }
  }

  private resolveDefeat(entry: LiveBounty, now: number): void {
    const { host } = this;
    const { def } = entry;
    const elapsedMs = entry.startedAt !== undefined ? Math.max(0, now - entry.startedAt) : 0;
    const met = bountyConditionMet(def, {
      stoneHits: entry.stoneHits,
      perfectParries: entry.perfectParries,
      chargeParries: entry.chargeParries,
      flasksUsed: entry.flasksUsed,
      elapsedMs,
    });
    if (!met) {
      host.callout(`조건 미달(${def.conditionText}) · 맵에 다시 오면 재도전할 수 있습니다`);
      return;
    }
    const latest = parseBountySave(host.readSave(BOUNTY_SAVE_KEY));
    host.writeSave(BOUNTY_SAVE_KEY, serializeBountySave(markBountyReady(latest, def.id)));
    if (def.id === 'wall-roller' && firstBountyActive(host.quests())) {
      host.record({ type: 'kill', map: host.mapId, encounter: 'bounty-hunt' });
    }
    host.callout(`현상금 달성: ${def.targetName} · 종탑 거리 게시판에 보고하세요`);
  }
}

export const BOUNTY_HUNT_ENCOUNTER: EncounterDefinition<Enemy, BountyHunt> = {
  id: 'bounty-hunt',
  preloadSpawns: (quests, map, readSave) => {
    const keys = new Set(activeBountiesOnMap(parseBountySave(readSave(BOUNTY_SAVE_KEY)), quests, map).map(b => b.key));
    return [...keys].map(key => ({ key }));
  },
  create: host => new BountyHunt(host),
};
