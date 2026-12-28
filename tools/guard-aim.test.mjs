import test from 'node:test';
import assert from 'node:assert/strict';
import { GUARD_AIM, pickGuardAim } from '../src/combat/guardAim.ts';

const foe = (dx, dy, attacking = true) => ({ dx, dy, attacking });

test('막기 자동 조준: 앞과 옆에서 공격하는 가장 가까운 적을 고른다', () => {
  const front = foe(120, 10), side = foe(10, -90), far = foe(300, 0);
  assert.equal(pickGuardAim('right', [far, front], false), front);
  assert.equal(pickGuardAim('right', [side], false), side);
  assert.equal(pickGuardAim('right', [foe(GUARD_AIM.threatRange + 1, 0)], false), undefined);
});

test('막기 자동 조준: 등 뒤의 적 쪽으로는 돌아서지 않는다', () => {
  const behind = foe(-80, 0), front = foe(200, 0);
  assert.equal(pickGuardAim('right', [behind], false), undefined);
  assert.equal(pickGuardAim('right', [behind], true), undefined);
  assert.equal(pickGuardAim('right', [behind, front], false), front, '뒤의 적이 더 가까워도 앞의 적을 본다');
  assert.equal(pickGuardAim('left', [behind], false), behind);
  assert.equal(pickGuardAim('up', [foe(0, 90)], false), undefined);
});

test('막기 자동 조준: 아직 공격하지 않는 적은 칼질을 거두며 막을 때만 고른다', () => {
  const idle = foe(90, 0, false);
  assert.equal(pickGuardAim('right', [idle], false), undefined);
  assert.equal(pickGuardAim('right', [idle], true), idle);
  const attacking = foe(300, 0);
  assert.equal(pickGuardAim('right', [idle, attacking], true), attacking, '공격 중인 적이 먼저다');
});
