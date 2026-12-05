import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACK_REACH, attackLanePolygon, attackReach, guardFanPolygon, reachKind } from '../src/combat/attackRange.ts';
import { isAttackInGuardDirection } from '../src/combat/parry.ts';
import { insideAttackLane } from '../src/entities/heroFrames.ts';
import { BLOCK, PLAYER, VERTICAL_SPEED_RATIO } from '../src/config.ts';

const FACINGS = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];

test('여덟 방향은 다섯 가지 사거리로 묶이고, 3타(마무리)는 1·2타보다 멀리 닿는다', () => {
  assert.equal(reachKind('left'), 'side');
  assert.equal(reachKind('down-left'), 'down-diagonal');
  assert.equal(reachKind('up-right'), 'up-diagonal');
  for (const r of Object.values(ATTACK_REACH)) assert.ok(r.finisher > r.combo && r.combo >= 100);
  assert.deepEqual(attackReach('left'), attackReach('right'));
});

test('그려 보이는 공격 띠는 실제 판정 띠(insideAttackLane) 안쪽에 있고, 앞쪽으로 사거리만큼 뻗는다', () => {
  for (const facing of FACINGS) {
    const reach = attackReach(facing);
    const lane = attackLanePolygon(facing, 0, reach.finisher);
    const v = { x: Math.sign(facing.includes('left') ? -1 : facing.includes('right') ? 1 : 0), y: facing.startsWith('up') ? -1 : facing.startsWith('down') ? 1 : 0 };
    // 발 쪽 모서리는 판정 띠의 시작선 위에 있으므로 반올림 오차만큼 앞으로 밀어 잰다.
    for (const p of lane) {
      assert.ok(insideAttackLane(p.x + v.x * 0.01, p.y + v.y * 0.01, v, PLAYER.attackLane + 1, VERTICAL_SPEED_RATIO), `${facing} ${JSON.stringify(p)}`);
    }
    // 띠 끝(공격 방향 정면의 가장 먼 점)의 지면 거리 = 3타 사거리
    const tip = lane[2 + 4];
    assert.ok(Math.abs(Math.hypot(tip.x, tip.y / VERTICAL_SPEED_RATIO) - reach.finisher) < 1e-6, facing);
  }
});

test('그려 보이는 막기 부채꼴은 실제 막기 판정(isAttackInGuardDirection)과 같은 방향을 덮는다', () => {
  for (const facing of FACINGS) {
    const fan = guardFanPolygon(facing, 230);
    for (const p of fan.slice(1)) assert.ok(isAttackInGuardDirection(facing, p.x, p.y), `${facing} ${JSON.stringify(p)}`);
    // 부채꼴 바로 바깥은 막지 못한다.
    const outside = guardFanPolygon(facing, 230, BLOCK.guardAngleDeg + 6);
    assert.equal(isAttackInGuardDirection(facing, outside[1].x, outside[1].y), false, facing);
    assert.equal(isAttackInGuardDirection(facing, outside.at(-1).x, outside.at(-1).y), false, facing);
  }
});
