import type { ChapterElevenNpcId, NpcDef } from '../world/npcs.ts';

type ChapterElevenCast = Pick<NpcDef, 'name' | 'role' | 'height' | 'dialogue'> & { id: ChapterElevenNpcId };

export const CHAPTER_ELEVEN_CAST = {
  iris: { id: 'iris', name: '이리스', role: '그라벤의 정찰병', height: 145, dialogue: 'npc-iris' },
  lumiera: { id: 'lumiera', name: '루미에라', role: '병실의 손님', height: 148, dialogue: 'npc-lumiera' },
} as const satisfies Record<ChapterElevenNpcId, ChapterElevenCast>;
