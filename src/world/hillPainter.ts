/** 바위 협곡의 무대(world/stages/stoneGorge.ts)가 두 싸움(encounters/HillStirs.ts, StoneClad.ts)에 내주는 것. 타입만 담는다. */
export interface HillPainter {
  hillWakes(): void;
  /** 웅크린 돌 언덕을 치우고(몸을 일으켰다) 다시 놓는다(다시 웅크렸다) */
  hillRises(up: boolean): void;
}
