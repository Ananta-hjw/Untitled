import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIFTING_WEIGHT, FRESH_HIT_COUNTER, FROST_BAT, FROST_WOLF, MOLE_ESCAPE, MOSS_STATUE, ROCK_SHELL,
  SHOAL_GLIDER, SHOAL_TOAD, SNAIL_SHELL, SNAIL_TRAIL, WATER_MAGPIE,
  airDropOf, featherFanDirections, flankChaseGoal, insideMobEllipse, isMidLateMob,
  mobStrikeTheme, recordCounterHit, statueWakes, wantsToadHop, wantsAirDrop, wantsWolfPounce,
} from '../src/combat/mobPatterns.ts';
import { BORROWED_ART, BORROWED_TINT, MONSTERS, WATER_SHOT, shellBlocks } from '../src/combat/monsterTypes.ts';

test('3·4장 일반 몬스터만 중후반 포위·경량 궤적 대상이고 1·2장 몹은 건드리지 않는다', () => {
  for (const kind of ['shoal-toad', 'shoal-glider', 'water-magpie', 'spring-snail', 'drifting-weight', 'frost-wolf', 'rock-shell', 'snow-mole']) {
    assert.equal(isMidLateMob(kind), true, `${kind}은 3·4장 대상`);
    assert.ok(mobStrikeTheme(kind), `${kind}은 궤적 테마를 가진다`);
  }
  for (const early of ['slime', 'waterdrop-mushroom', 'frost-beetle', 'iron-scale-lizard', 'corrosion-tracker']) {
    assert.equal(isMidLateMob(early), false, `${early}은 1·2장 규칙 유지`);
    assert.equal(mobStrikeTheme(early), undefined);
  }
});

test('3장 5종: 두꺼비 고속 물줄기·점프, 미끄럼이 2연 슬라이드, 까치 3깃 부채꼴, 달팽이 물길·껍질, 떠돌이 추 중력장', () => {
  // 여울 두꺼비: 물방울 버섯보다 빠르고, 코앞에 붙으면 뒤로 깡충 뛴다.
  assert.ok(SHOAL_TOAD.shot.speed > WATER_SHOT.speed);
  assert.equal(wantsToadHop(SHOAL_TOAD.hop.crowdRadius, 4000, 0), true);
  assert.equal(wantsToadHop(SHOAL_TOAD.hop.crowdRadius + 1, 4000, 0), false);
  assert.equal(wantsToadHop(50, 3000, 3500), false);

  // 여울 미끄럼이: 중거리에서 2연속 장거리 슬라이드.
  assert.ok(SHOAL_GLIDER.startRange >= 240);
  assert.ok(SHOAL_GLIDER.lunges[0] > 150 && SHOAL_GLIDER.lunges[1] > 120);

  // 물빛 까치: 3발 부채꼴 깃털 방향이 단위 벡터이고 가운데가 정면이다.
  const dirs = featherFanDirections(1, 0);
  assert.equal(dirs.length, WATER_MAGPIE.feathers.count);
  assert.ok(Math.abs(dirs[1].x - 1) < 1e-6 && Math.abs(dirs[1].y) < 1e-6);
  assert.ok(dirs[0].y < 0 && dirs[2].y > 0);

  // 샘물 달팽이: 물길 위에서 회피 거리가 짧아지고, 껍질 움츠림 중 피해가 줄어든다.
  assert.ok(SNAIL_TRAIL.dodgeScale > 0.5 && SNAIL_TRAIL.dodgeScale < 1);
  assert.ok(SNAIL_SHELL.damageTakenScale < 0.6);

  // 떠돌이 추: 사거리 안이면 공중 낙하를 시작하고, 타원 안만 맞히며 중력장이 걸음을 늦춘다.
  assert.equal(wantsAirDrop(DRIFTING_WEIGHT, DRIFTING_WEIGHT.triggerRange, 4000, 0), true);
  assert.equal(wantsAirDrop(DRIFTING_WEIGHT, DRIFTING_WEIGHT.triggerRange + 1, 4000, 0), false);
  assert.equal(insideMobEllipse(100, 100, DRIFTING_WEIGHT.rx, DRIFTING_WEIGHT.ry, 180, 100), true);
  assert.equal(insideMobEllipse(100, 100, DRIFTING_WEIGHT.rx, DRIFTING_WEIGHT.ry, 100, 180), false);
  assert.ok(DRIFTING_WEIGHT.gravity.speedScale < 0.7);
});

test('4장 3종: 늑대 중거리 도약, 바위 등딱지 2회 가드 반격, 눈더미 두더지 근접 재잠복', () => {
  // 서리 늑대 중거리 도약
  assert.equal(wantsWolfPounce(220, 4000, 0), true);
  assert.equal(wantsWolfPounce(100, 4000, 0), false, '너무 가까우면 일반 연타');
  assert.equal(wantsWolfPounce(350, 4000, 0), false, '너무 멀면 더 다가간다');

  // 바위 등딱지 정면 가드 2회 누적 → 반격 발동 + 쿨타임
  let st = FRESH_HIT_COUNTER;
  let r = recordCounterHit(st, 1000, ROCK_SHELL.windowMs, ROCK_SHELL.hitsToCounter, ROCK_SHELL.cooldownMs);
  assert.equal(r.triggered, false);
  st = r.state;
  r = recordCounterHit(st, 1800, ROCK_SHELL.windowMs, ROCK_SHELL.hitsToCounter, ROCK_SHELL.cooldownMs);
  assert.equal(r.triggered, true);
  st = r.state;
  r = recordCounterHit(st, 2200, ROCK_SHELL.windowMs, ROCK_SHELL.hitsToCounter, ROCK_SHELL.cooldownMs);
  assert.equal(r.triggered, false, '쿨타임 중에는 재발동하지 않는다');

  // 눈더미 두더지 근접 연타 누적 → 재잠복 발동
  let m = FRESH_HIT_COUNTER;
  m = recordCounterHit(m, 5000, MOLE_ESCAPE.windowMs, MOLE_ESCAPE.hits, MOLE_ESCAPE.cooldownMs).state;
  const esc = recordCounterHit(m, 5600, MOLE_ESCAPE.windowMs, MOLE_ESCAPE.hits, MOLE_ESCAPE.cooldownMs);
  assert.equal(esc.triggered, true);
});

test('다수 교전 측면 포위(flankChaseGoal): 선봉은 정면 옆자리, 후속·대기 몹은 측면으로 각을 벌린다', () => {
  const self = { x: 200, y: 100 };
  const hero = { x: 0, y: 100 };
  const front = flankChaseGoal(self, hero, 90, 0, false);
  assert.equal(front.x, 90);
  assert.equal(front.y, 100);

  const flank1 = flankChaseGoal(self, hero, 90, 1, false);
  const flank2 = flankChaseGoal(self, hero, 90, 2, false);
  assert.ok(Math.abs(flank1.y - hero.y) > 30, '측면으로 위아래 각을 벌린다');
  assert.ok((flank1.y - hero.y) * (flank2.y - hero.y) < 0, '서로 반대쪽 측면으로 포위한다');

  const waitFlank = flankChaseGoal(self, hero, 90, 0, true);
  assert.ok(Math.hypot(waitFlank.x - hero.x, waitFlank.y - hero.y) > 85, '동료가 공격 중이면 겹치지 않고 각을 벌린다');
});

test('7장 북쪽 유적 셋: 석상은 다가가야 깨어나 긴 창으로 찌르고, 박쥐는 내리꽂힌 뒤 빈틈이 길고, 결계 딱정벌레는 정면을 막는 정예다', () => {
  for (const kind of ['moss-statue', 'frost-bat', 'ward-beetle']) {
    assert.ok(MONSTERS[kind], `${kind}의 수치`);
    assert.equal(isMidLateMob(kind), true);
    assert.ok(mobStrikeTheme(kind), `${kind}의 궤적 테마`);
    assert.equal(BORROWED_ART[kind], undefined, '유적 마물은 각자의 시트를 쓴다');
    assert.equal(BORROWED_TINT[kind], undefined, '빌린 그림에 쓰던 색을 덧입히지 않는다');
  }
  // 바닥 거리 안에 들어와야 깨어나고, 창은 깨어나는 거리보다 짧다.
  assert.equal(statueWakes(MOSS_STATUE.wakeRadius - 1, 0), true);
  assert.equal(statueWakes(MOSS_STATUE.wakeRadius, 40), false);
  assert.ok(MOSS_STATUE.attackRange < MOSS_STATUE.wakeRadius);
  // 떠올라 내리꽂히는 규칙은 떠돌이 추와 함께 쓰고 수치만 다르다.
  assert.equal(airDropOf('frost-bat'), FROST_BAT);
  assert.equal(airDropOf('drifting-weight'), DRIFTING_WEIGHT);
  assert.equal(airDropOf('ward-beetle'), undefined);
  assert.equal(wantsAirDrop(FROST_BAT, FROST_BAT.triggerRange, 1000, 1000), true);
  assert.equal(wantsAirDrop(FROST_BAT, FROST_BAT.triggerRange + 1, 1000, 1000), false);
  assert.equal(wantsAirDrop(FROST_BAT, 0, 999, 1000), false, '다시 떠오르기 전의 쉬는 시간');
  assert.ok(FROST_BAT.telegraphMs >= 400 && FROST_BAT.recoverMs > FROST_BAT.telegraphMs, '보고 피할 시간이 있고 내려앉은 뒤가 더 길다');
  assert.notEqual(FROST_BAT.hazard, DRIFTING_WEIGHT.hazard);
  assert.equal(MONSTERS['ward-beetle'].rank, 'elite');
  assert.equal(shellBlocks('ward-beetle', { x: 1, y: 0 }, 60, 0), true, '정면의 칼은 튕긴다');
  assert.equal(shellBlocks('ward-beetle', { x: 1, y: 0 }, -60, 0), false, '등 뒤의 칼은 들어간다');
});
