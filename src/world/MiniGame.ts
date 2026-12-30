/** 놀이 한 걸음에 들어온 손: 방향(조이스틱·방향 키), 공격 키를 누르고 있는지, 이번에 새로 눌렀는지 */
export interface MiniGameInput {
  readonly move: { readonly x: number; readonly y: number };
  readonly held: boolean;
  readonly pressed: boolean;
}

/**
 * 게임을 멈춰 두고 그 자리에서 하는 짧은 놀이(연 날리기, 축제 놀이).
 * 장면은 놀이가 떠 있는 동안 게임 시계 대신 이것만 돌린다(GameScene.update). 시계는 놀이가 받은 걸음(ms)으로 간다.
 */
export interface MiniGame {
  /** 시온이 걸어 다니는 놀이라 조이스틱을 쓴다 */
  readonly walks?: boolean;
  update(stepMs: number, input: MiniGameInput): void;
  /** 놀이 화면을 띄워 둔 채 대화하는 동안 */
  dialogueUpdate?(stepMs: number): void;
  layout(width: number): void;
  /** 일시정지가 열릴 때 누르고 있던 손을 비운다 */
  clearPull(): void;
  /** 장면이 닫힐 때 놀이의 입력·그래픽을 정리한다 */
  destroy(): void;
}
