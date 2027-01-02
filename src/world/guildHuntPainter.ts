/** 길드 토벌 터의 무대(world/stages/guildHunt.ts)가 싸움(encounters/GuildHunt.ts)에 내주는 그림의 약속. 타입만 담는다. */
export interface GuildHuntPainter {
  /** 습격의 밤: 등불마다의 밝기 (1 환함 … 0 꺼짐, 음수는 다시 켜는 중) */
  lamps?(glow: readonly number[], now: number): void;
  /** 습격의 밤: 다음 무리가 들어올 자리를 ms 동안 가리킨다 */
  omen?(spots: readonly RaidApproach[], now: number, ms: number): void;
  clearOmen?(now: number): void;
  climberRecoil?(at: { readonly x: number; readonly y: number }, now: number): void;
  /** 지키기: 짐수레의 남은 튼튼함(0~1). bitten이면 방금 물어뜯겼다 */
  cart?(health: number, bitten: boolean, now: number): void;
  /** 자리 버티기: 봉인이 차오른 몫(0~1)과 시온이 문양 안에 있는지 */
  seal?(share: number, inside: boolean): void;
}

export type RaidSide = 'east' | 'west' | 'north' | 'south';
export interface RaidApproach {
  readonly x: number;
  readonly y: number;
  readonly side: RaidSide;
  readonly climber: boolean;
}
