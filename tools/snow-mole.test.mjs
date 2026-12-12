import assert from 'node:assert/strict';
import test from 'node:test';
import { SNOW_MOLE, burrowArrived, insidePop, wantsBurrow } from '../src/combat/snowMole.ts';
import { MONSTERS, hasShell, ownArt, shellBlocks } from '../src/combat/monsterTypes.ts';

test('눈더미 두더지는 쉴 차례가 끝났고 알맞게 떨어져 있을 때만 파고든다', () => {
  assert.equal(wantsBurrow(SNOW_MOLE.minDistance, 1000, 1000), true);
  assert.equal(wantsBurrow(SNOW_MOLE.minDistance - 1, 1000, 0), false, '가까우면 할퀸다');
  assert.equal(wantsBurrow(SNOW_MOLE.maxDistance + 1, 1000, 0), false, '너무 멀면 다가온다');
  assert.equal(wantsBurrow(400, 999, 1000), false, '쉴 차례에는 파고들지 않는다');
});

test('기어 오기는 발밑에 닿거나 시간이 다 되면 끝난다', () => {
  assert.equal(burrowArrived(0, SNOW_MOLE.arriveDistance), true);
  assert.equal(burrowArrived(SNOW_MOLE.travelMs, 500), true);
  assert.equal(burrowArrived(SNOW_MOLE.travelMs - 1, SNOW_MOLE.arriveDistance + 1), false);
});

test('튀어나오는 범위는 땅 위의 타원이고, 피할 시간이 있다', () => {
  assert.equal(insidePop(0, 0, SNOW_MOLE.rx, 0), true);
  assert.equal(insidePop(0, 0, 0, SNOW_MOLE.ry), true);
  assert.equal(insidePop(0, 0, SNOW_MOLE.rx * .8, SNOW_MOLE.ry * .8), false, '타원 밖의 모서리');
  assert.ok(SNOW_MOLE.telegraphMs >= 500, '부풀어 오르는 예고를 보고 구를 수 있다');
  assert.ok(SNOW_MOLE.cooldownMs > SNOW_MOLE.sinkMs + SNOW_MOLE.travelMs + SNOW_MOLE.telegraphMs + SNOW_MOLE.riseMs, '쉬지 않고 파고들지는 않는다');
});

test('바위 등딱지는 서리 딱정벌레처럼 앞쪽 껍데기가 칼을 튕기고, 두더지는 껍데기가 없다', () => {
  assert.equal(hasShell('rock-shell'), true);
  assert.equal(hasShell('frost-beetle'), true);
  assert.equal(hasShell('snow-mole'), false);
  // 정면(바라보는 쪽)에서 치면 튕기고, 뒤에서 치면 들어간다
  assert.equal(shellBlocks('rock-shell', { x: 1, y: 0 }, 1, 0), true);
  assert.equal(shellBlocks('rock-shell', { x: 1, y: 0 }, -1, 0), false);
  assert.equal(shellBlocks('rock-shell', { x: 1, y: 0 }, 1, 0, true), false, '패링·저스트 회피 뒤의 반격은 들어간다');
  assert.equal(shellBlocks('snow-mole', { x: 1, y: 0 }, 1, 0), false);
  assert.ok(MONSTERS['rock-shell'].defense > 1, '등딱지는 단단하다');
  assert.ok(MONSTERS['snow-mole'].hp < MONSTERS['rock-shell'].hp);
  assert.equal(ownArt('rock-shell'), 'frost-beetle', '그림이 생기기 전까지 딱정벌레 그림을 빌린다');
  assert.equal(ownArt('snow-mole'), 'iron-scale-lizard');
});
