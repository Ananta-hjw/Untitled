import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroInput } from '../src/scenes/game/hero/HeroInput.ts';
import { BLOCK, PLAYER } from '../src/config.ts';

test('키보드 공격·막기 눌림은 한 번 꺼내면 사라진다', () => {
  const input = new HeroInput();
  input.attackKeyDown();
  input.blockKeyDown();
  assert.deepEqual(input.takePresses(false, false, false), { attack: true, parry: true });
  assert.deepEqual(input.takePresses(false, false, false), { attack: false, parry: false });
  assert.deepEqual(input.takePresses(true, false, true), { attack: true, parry: true });
});

test('막기 키를 누르고 있어 반복되는 입력은 걸쇠를 걸지 않는다', () => {
  const input = new HeroInput();
  input.blockKeyDown(true);
  assert.equal(input.keyboardBlockPressed, false);
  input.blockKeyDown(false);
  assert.equal(input.keyboardBlockPressed, true);
});

test('막기 버퍼는 눌린 프레임에 가득 차고 걸음마다 줄어든다', () => {
  const input = new HeroInput();
  assert.equal(input.bufferBlock(true, true, 16), true);
  assert.equal(input.parryBufferLeft, BLOCK.parryBufferMs);
  assert.equal(input.bufferBlock(true, false, 50), false);
  assert.equal(input.parryBufferLeft, BLOCK.parryBufferMs - 50);
  assert.equal(input.wantsParry(false), true);
  input.bufferBlock(true, false, 10_000);
  assert.equal(input.parryBufferLeft, 0);
  assert.equal(input.wantsParry(false), false);
  // 메뉴·이동 중처럼 받을 수 없을 때는 눌림이 있어도 버퍼를 채우지 않는다.
  input.keyboardBlockPressed = true;
  assert.equal(input.bufferBlock(false, true, 16), false);
  assert.equal(input.parryBufferLeft, 0);
});

test('패링을 꺼내거나 막기를 비우면 버퍼와 걸쇠가 지워진다', () => {
  const input = new HeroInput();
  input.bufferParry();
  assert.equal(input.wantsParry(false), true);
  input.takeParry();
  assert.equal(input.wantsParry(false), false);
  input.blockKeyDown();
  input.bufferParry();
  input.dropBlock();
  assert.equal(input.keyboardBlockPressed, false);
  assert.equal(input.parryBufferLeft, 0);
});

test('공격 버퍼는 attackBufferMs 동안 남고 지나면 사라진다', () => {
  const input = new HeroInput();
  input.bufferAttack(1000, true);
  assert.equal(input.attackBufferedUntil, 1000 + PLAYER.attackBufferMs);
  assert.equal(input.wantsAttack(1000 + PLAYER.attackBufferMs, false), true);
  assert.equal(input.wantsAttack(1001 + PLAYER.attackBufferMs, false), false);
  input.bufferAttack(1001 + PLAYER.attackBufferMs, false);
  assert.equal(input.attackBufferedUntil, undefined);
  // 누르고 있으면 버퍼가 없어도 공격하고 싶다.
  assert.equal(input.wantsAttack(5000, true), true);
});

test('다음 공격까지 쉬는 동안 누른 공격은 그 뒤까지 남는다', () => {
  const input = new HeroInput();
  input.bufferAttack(1000, true, 2000);
  assert.equal(input.attackBufferedUntil, 2001);
  input.bufferAttack(1000, true, 500);
  assert.equal(input.attackBufferedUntil, 1000 + PLAYER.attackBufferMs);
  input.takeAttack();
  assert.equal(input.attackBufferedUntil, undefined);
});

test('공격 막음은 버튼을 뗄 때까지 새 공격을 받지 않는다', () => {
  const input = new HeroInput();
  input.suppressAttack();
  input.bufferAttack(0, true);
  assert.equal(input.attackBufferedUntil, undefined);
  assert.equal(input.wantsAttack(0, true), false);
  input.releaseAttack(true);
  assert.equal(input.wantsAttack(0, true), false);
  input.releaseAttack(false);
  assert.equal(input.wantsAttack(0, true), true);
});

test('막기를 떼야 다시 누르고 있는 막기로 이어진다', () => {
  const input = new HeroInput();
  input.requireBlockRelease();
  input.noteBlockHeld(true);
  assert.equal(input.blockNeedsRelease, true);
  input.noteBlockHeld(false);
  assert.equal(input.blockNeedsRelease, false);
  input.requireBlockRelease();
  input.blockReleased();
  assert.equal(input.blockNeedsRelease, false);
});

test('dropBuffers는 두 버퍼만, clear는 버퍼와 걸쇠를 모두 비운다', () => {
  const input = new HeroInput();
  input.attackKeyDown();
  input.blockKeyDown();
  input.bufferAttack(0, true);
  input.bufferParry();
  input.dropBuffers();
  assert.equal(input.attackBufferedUntil, undefined);
  assert.equal(input.parryBufferLeft, 0);
  assert.equal(input.keyboardAttackPressed, true);
  input.bufferAttack(0, true);
  input.clear();
  assert.equal(input.attackBufferedUntil, undefined);
  assert.equal(input.keyboardAttackPressed, false);
  assert.equal(input.keyboardBlockPressed, false);
  input.suppressAttack();
  input.clear();
  assert.equal(input.suppressAttackUntilRelease, true, 'clear는 공격 막음을 풀지 않는다');
});
