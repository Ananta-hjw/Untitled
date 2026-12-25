// 이야기 단계에 맞춰 맵의 사람을 바꾼다(맵을 다시 열지 않는다). 5장 하얀 샘과 10장 협곡의 무대가 함께 쓴다.
import type { StageContext } from '../../scenes/game/GameContext';
import type { NpcDef } from '../npcs';

/** `owned`인 사람 가운데 자리나 자세가 바뀐 사람은 다시 세우고, 없어진 사람은 치우고, 새로 온 사람은 더한다. */
export function syncPeople(ctx: StageContext, defs: readonly NpcDef[], owned: (id: string) => boolean): void {
  if (ctx.previewing) return;
  for (const npc of [...ctx.npcs]) {
    if (!owned(npc.def.id) || ctx.isLeaving(npc)) continue;
    const def = defs.find(d => d.id === npc.def.id);
    if (def && def.x === npc.def.x && def.y === npc.def.y && def.storyAction === npc.def.storyAction) continue;
    ctx.removeNpc(npc);
  }
  for (const def of defs) if (!ctx.npcById(def.id)) ctx.addNpc(def);
}
