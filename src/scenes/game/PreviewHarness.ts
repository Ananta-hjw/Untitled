// 개발용 미리보기(?monsters=..., ?npcs=..., ?sleepwalk=1, ?action=..., ?actor=..., ?clones=1) 전용 도우미.
// 배포판(import.meta.env.DEV === false)에서는 아무것도 하지 않는다.
import { MONSTERS, type EnemyKey } from '../../combat/monsterTypes';
import { isCastPreviewGroup, previewCastNpcs, type CastPreviewGroup } from '../../world/chapterTwoNpcs';
import { mapPoint } from '../../world/mapScale';
import type { GameMap, MapId, Point } from '../../world/maps';
import type { Npc } from '../../entities/Npc';

export interface PreviewSpawn {
  readonly key: EnemyKey;
  readonly x: number;
  readonly y: number;
}

export class PreviewHarness {
  private readonly enabled: boolean;

  constructor(enabled = Boolean(import.meta.env?.DEV)) {
    this.enabled = enabled;
  }

  private params(): URLSearchParams | undefined {
    if (!this.enabled || typeof location === 'undefined') return undefined;
    return new URLSearchParams(location.search);
  }

  get monsterKey(): string | null {
    return this.params()?.get('monsters') ?? null;
  }

  isMistWeaver(mapId: MapId): boolean {
    return mapId === 'reed-swamp' && this.monsterKey === 'mist-weaver';
  }

  npcGroup(mapId: MapId): CastPreviewGroup | undefined {
    if (!this.enabled || mapId !== 'east-stream') return undefined;
    const group = this.params()?.get('npcs') ?? null;
    return isCastPreviewGroup(group) ? group : undefined;
  }

  shouldSpawnClones(): boolean {
    return this.params()?.get('clones') === '1';
  }

  applyMap(mapId: MapId, base: GameMap): GameMap {
    if (!this.enabled) return base;
    const previewGroup = this.npcGroup(mapId);
    if (previewGroup) {
      // 본편의 1장 배치나 진행 조건을 바꾸지 않고 같은 NPC·대화 시스템으로 새 원화를 확인한다.
      const at = mapPoint({ x: 1400, y: 1250 });
      const aftermath = previewGroup === 'rescue-aftermath';
      return {
        ...base,
        name: aftermath ? '나루 구출 후 확인' : '2장 인물 확인',
        hint: aftermath ? '배 오른쪽은 조안과 에반 · 왼쪽은 회복 중인 어부' : '2장 인물 확인 · 원화와 동작을 확인하세요',
        spawn: { x: at.x, y: at.y + 170 },
        npcs: previewCastNpcs(previewGroup, at),
        enemies: [],
        exits: [],
        props: [],
        buildings: [],
        interactables: [],
        obstacles: [],
      };
    }
    if (this.isMistWeaver(mapId)) {
      const spawn = base.spawn;
      return {
        ...base,
        name: '안개를 잣는 자 연습',
        hint: '안개 전투 연습 · 북서쪽 시아의 환영 / 북동쪽 청동 종',
        spawn: { x: spawn.x + 205, y: spawn.y },
        enemies: [],
      };
    }
    if (mapId === 'reed-swamp') {
      const preview = this.monsterKey;
      if (preview === 'river-fish-hunter') {
        return {
          ...base,
          name: '나루 물 마물 연습',
          hint: '물 마물이 솟아오를 때 공격하세요',
          spawn: { x: 1020, y: 490 },
          enemies: [],
        };
      }
      if (preview === 'foundry-waterdrop-mushroom') {
        return {
          ...base,
          name: '주물터 버섯 연습',
          hint: '보랏빛 물방울 버섯의 공격을 확인하세요',
          spawn: { x: 600, y: 915 },
          enemies: [],
        };
      }
    }
    return base;
  }

  /**
   * 개발용: ?monsters=종류 로 2장 몬스터의 원화와 동작을 확인한다.
   * 배포판에는 적용하지 않는다.
   */
  monsters(mapId: MapId, spawn: Point): PreviewSpawn[] {
    const key = this.monsterKey;
    if (key === 'river-fish-hunter') return mapId === 'reed-swamp' ? [{ key, x: 935, y: 405 }] : [];
    if (key === 'foundry-waterdrop-mushroom' && mapId === 'reed-swamp') return [{ key, x: spawn.x, y: spawn.y - 145 }];
    if (mapId === 'reed-swamp' && (key === 'mist-phantom' || key === 'mist-weaver')) {
      return [{ key, x: spawn.x + 245, y: spawn.y }];
    }
    // 아무 몬스터나 셋을 시작 자리 둘레에 둔다(연타·흡수 확인용). 안개를 잣는 자와 슬라임은 빼고.
    if (!key || !(key in MONSTERS) || key === 'mist-weaver' || key === 'slime') return [];
    return [-260, 0, 260].map(dx => ({ key: key as EnemyKey, x: spawn.x + dx, y: spawn.y - 260 }));
  }

  applyNpcs(mapId: MapId, npcs: readonly Npc[]): void {
    const group = this.npcGroup(mapId);
    const params = group ? this.params() : undefined;
    if (!group || !params) return;
    if (group === 'innkeeper' && params.get('sleepwalk') === '1') {
      const innkeeper = npcs[0];
      if (innkeeper) innkeeper.startSleepwalk([{ x: innkeeper.x + 260, y: innkeeper.y + 65 }]);
    }
    const action = params.get('action');
    if (group === 'support' || group === 'all') {
      for (const npc of npcs) {
        if (npc.def.id === 'toby') {
          npc.setStoryAction(action === 'cocoon' || action === 'sleepwalk' ? action : action === 'idle' ? undefined : 'bellows');
        }
        if (npc.def.id === 'bell-ringer' && action !== 'idle') npc.setStoryAction('ring');
      }
    }
    if (action) {
      const id = params.get('actor');
      const npc = npcs.find(n => n.def.id === id);
      if (npc?.def.id === 'toby' && action === 'sleepwalk') {
        npc.startSleepwalk([{ x: npc.x + 160, y: npc.y + 50 }]);
      } else if (npc && action === 'walk') {
        npc.setStoryAction();
        npc.walkTo([{ x: npc.x + 96, y: npc.y }]);
      } else {
        npc?.setStoryAction(action);
      }
    }
    if (action === 'joan-cocoon' || action === 'joan-awaken') {
      npcs.find(npc => npc.def.id === 'joan')?.setStoryAction(action === 'joan-cocoon' ? 'cocoon' : 'awaken');
    }
  }
}
