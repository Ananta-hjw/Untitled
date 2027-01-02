import type { Point } from './maps.ts';

/** 낮의 길드 마당 무대(world/stages/guildTown.ts)가 허수아비 재기(encounters/DummyDrill.ts)에 내주는 약속. 타입만 담는다. */
export interface GuildYardPainter {
  /** 허수아비를 재어 보자고 눌렀으면 그 자리 (한 번만 내준다) */
  takeDrill(): Point | undefined;
  /** 재는 동안에는 말 걸 자리와 시설 자리를 내지 않는다 */
  drilling: boolean;
}
