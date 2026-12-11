import { BLOCK, PLAYER } from '../../../config.ts';

/**
 * 주인공 전투 입력의 걸쇠와 버퍼(11단계 ①, docs/refactor-plan.md). Phaser 없음.
 * 버튼·키를 읽는 일은 장면이 하고, 여기서는 눌림을 얼마 동안 기억할지만 정한다.
 * - 키보드 걸쇠: JustDown은 같은 프레임의 keyup에서 지워지므로 keydown 이벤트를 따로 기억한다.
 * - 공격 버퍼: 공격 대기 중에 누른 공격을 PLAYER.attackBufferMs 동안 기억한다.
 * - 막기 버퍼: 히트스톱 중에 누른 막기도 버리지 않게 BLOCK.parryBufferMs 동안 기억한다.
 * - 막기를 뗐다 눌러야 함(blockNeedsRelease): 패링 직후 누르고 있던 손이 차지 충전으로 이어지지 않게 한다.
 * - 공격을 뗐다 눌러야 함(suppressAttackUntilRelease): 대화를 넘긴 손이 공격으로 이어지지 않게 한다.
 * 장면이 init()에서 새로 만든다.
 */
export class HeroInput {
  keyboardAttackPressed = false;
  keyboardBlockPressed = false;
  attackBufferedUntil: number | undefined = undefined;
  parryBufferLeft = 0;
  blockNeedsRelease = false;
  suppressAttackUntilRelease = false;

  /** 공격 키 keydown. */
  attackKeyDown(): void {
    this.keyboardAttackPressed = true;
  }

  /** 막기 키 keydown. 누르고 있어 반복되는 이벤트는 새 눌림이 아니다. */
  blockKeyDown(repeat = false): void {
    if (repeat) return;
    this.keyboardBlockPressed = true;
  }

  /**
   * 게임 시계를 움직이기 전, 매 프레임(실시간 step ms). 막기를 받을 수 있을 때(allowed) 눌린 막기가 있으면
   * 버퍼를 새로 채우고 true를 돌려준다(장면은 이때 남은 패링 히트스톱을 풀 수 있다). 아니면 버퍼가 줄어든다.
   */
  bufferBlock(allowed: boolean, buttonPending: boolean, step: number): boolean {
    const queued = allowed && (buttonPending || this.keyboardBlockPressed);
    if (queued) this.parryBufferLeft = BLOCK.parryBufferMs;
    else if (this.parryBufferLeft > 0) this.parryBufferLeft = Math.max(0, this.parryBufferLeft - step);
    return queued;
  }

  /** 이번 프레임의 공격·막기 눌림(버튼에서 꺼낸 것과 키보드 걸쇠)을 꺼내고 걸쇠를 비운다. */
  takePresses(attackButton: boolean, blockButton: boolean, blockKeyJustDown: boolean): { attack: boolean; parry: boolean } {
    const attack = attackButton || this.keyboardAttackPressed;
    this.keyboardAttackPressed = false;
    const parry = blockButton || this.keyboardBlockPressed || blockKeyJustDown;
    this.keyboardBlockPressed = false;
    return { attack, parry };
  }

  /** 공격 버튼·키를 모두 떼었으면 다시 공격을 받는다. */
  releaseAttack(held: boolean): void {
    if (!held) this.suppressAttackUntilRelease = false;
  }

  /** 지금 누르고 있는 공격이 다음 공격으로 이어지지 않게 한다(떼었다 눌러야 한다). */
  suppressAttack(): void {
    this.suppressAttackUntilRelease = true;
  }

  /** 오프닝처럼 전투 입력을 받지 않는 동안: 기억해 둔 공격·막기를 버린다. */
  dropBuffers(): void {
    this.parryBufferLeft = 0;
    this.attackBufferedUntil = undefined;
  }

  /** 막기가 눌렸으면 버퍼를 새로 채운다. */
  bufferParry(): void {
    this.parryBufferLeft = BLOCK.parryBufferMs;
  }

  /** 막기를 시작했으니 버퍼를 비운다. */
  takeParry(): void {
    this.parryBufferLeft = 0;
  }

  /** 눌렸거나 버퍼에 남은 막기가 있는지. */
  wantsParry(pressed: boolean): boolean {
    return pressed || this.parryBufferLeft > 0;
  }

  /** 보스 포효처럼 막기 입력을 통째로 버릴 때. */
  dropBlock(): void {
    this.keyboardBlockPressed = false;
    this.parryBufferLeft = 0;
  }

  /**
   * 공격 버퍼를 갱신한다: 지난 버퍼는 버리고, 공격이 눌렸으면(pressed: 공격을 받을 수 있는 상태에서) 새로 담는다.
   * 연타 잔심 중에는 다음 공격을 칠 수 있는 시각(notBefore) 직후까지 버퍼를 늘린다.
   */
  bufferAttack(time: number, pressed: boolean, notBefore?: number): void {
    if (this.attackBufferedUntil !== undefined && time > this.attackBufferedUntil) this.attackBufferedUntil = undefined;
    if (!pressed || this.suppressAttackUntilRelease) return;
    this.attackBufferedUntil = time + PLAYER.attackBufferMs;
    if (notBefore !== undefined) this.attackBufferedUntil = Math.max(this.attackBufferedUntil, notBefore + 1);
  }

  /** 공격을 시작했으니 버퍼를 비운다. */
  takeAttack(): void {
    this.attackBufferedUntil = undefined;
  }

  /** 공격하려는지: 누르고 있거나(held) 버퍼에 남아 있다. 떼었다 눌러야 하는 동안은 아니다. */
  wantsAttack(time: number, held: boolean): boolean {
    return !this.suppressAttackUntilRelease
      && (held || (this.attackBufferedUntil !== undefined && time <= this.attackBufferedUntil));
  }

  /** 막기를 떼었으면 다시 차지 충전을 받는다. */
  noteBlockHeld(held: boolean): void {
    if (!held) this.blockReleased();
  }

  /** 막기를 다시 눌러야 한다는 표시를 지운다(새 패링을 열었거나 상태를 처음으로 돌릴 때). */
  blockReleased(): void {
    this.blockNeedsRelease = false;
  }

  /** 지금 누르고 있는 막기가 차지 충전으로 이어지지 않게 한다(떼었다 눌러야 한다). */
  requireBlockRelease(): void {
    this.blockNeedsRelease = true;
  }

  /** 기억해 둔 공격·막기 눌림과 버퍼를 모두 버린다(회피 시작, 대화 닫기, 메뉴). */
  clear(): void {
    this.attackBufferedUntil = undefined;
    this.keyboardAttackPressed = false;
    this.keyboardBlockPressed = false;
    this.parryBufferLeft = 0;
  }
}
