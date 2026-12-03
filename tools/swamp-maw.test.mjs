import assert from 'node:assert/strict';
import test from 'node:test';
import { SWAMP_MAW, insideEmerge, mawPhase, midBossStats, travelDone, wantsDive } from '../src/combat/swampMaw.ts';
import { MONSTERS } from '../src/combat/monsterTypes.ts';
import { scaleMonster } from '../src/combat/monsterLevel.ts';

test('진흙 아가리는 같은 레벨 늪 숨은놈보다 크고 단단하다', () => {
  const base = scaleMonster(MONSTERS['swamp-lurker'], 13);
  const maw = midBossStats(base, 'swamp-maw');
  assert.equal(maw.name, '진흙 아가리');
  assert.ok(maw.hp > base.hp * 2 && maw.damage >= base.damage && maw.xp > base.xp);
  assert.ok(maw.height > MONSTERS['swamp-lurker'].height);
  assert.equal(maw.speed, base.speed);
});

test('파고들기는 멀리 있을 때만, 쉬는 시간이 지나야 한다', () => {
  assert.equal(wantsDive(SWAMP_MAW.dive.minDistance - 1, 10000, 0), false, '가까우면 물줄기');
  assert.equal(wantsDive(400, 1000, 2000), false, '쉬는 중');
  assert.equal(wantsDive(400, 2000, 2000), true);
  assert.equal(travelDone(100, SWAMP_MAW.dive.arriveDistance), true, '발밑에 닿았다');
  assert.equal(travelDone(SWAMP_MAW.dive.travelMs, 500), true, '헤엄칠 시간이 다 됐다');
  assert.equal(travelDone(100, 500), false);
});

test('튀어 오르는 범위는 바닥 타원이고, 예고 동안 구르기 한 번(약 200px)이면 벗어난다', () => {
  assert.ok(insideEmerge(0, 0, 0, 0));
  assert.ok(insideEmerge(0, 0, SWAMP_MAW.dive.rx - 1, 0));
  assert.ok(!insideEmerge(0, 0, 0, SWAMP_MAW.dive.ry + 1));
  assert.ok(SWAMP_MAW.dive.rx < 200 && SWAMP_MAW.dive.telegraphMs >= 600);
});

test('체력 절반 이하에서 2페이즈(진흙 웅덩이)', () => {
  assert.equal(mawPhase(100, 100), 1);
  assert.equal(mawPhase(51, 100), 1);
  assert.equal(mawPhase(50, 100), 2);
  assert.ok(SWAMP_MAW.mud.slowScale > 0 && SWAMP_MAW.mud.slowScale < 1);
});
