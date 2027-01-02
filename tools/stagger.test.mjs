import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STAGGER,
  applyStaggerAmount,
  applyStaggerHit,
  canBreakExecute,
  consumeBreakExecute,
  createStagger,
  isStaggerRegenerating,
  isStaggerStunned,
  resetStagger,
  staggerDamageForTier,
  staggerDamageMultiplier,
  staggerStunRatio,
  stepStagger,
} from '../src/combat/stagger.ts';
import { staggerMaxOf } from '../src/combat/monsterTypes.ts';

test('노란색 게이지는 정예와 보스만 가지며 1장 보스 부식의 집행자는 15다', () => {
  assert.equal(staggerMaxOf('corrosion-executioner', true), 15);
  assert.equal(staggerMaxOf('corrosion-executioner', false), 15);
  assert.equal(staggerMaxOf('swamp-lurker', false), 10);
  assert.equal(staggerMaxOf('slime', false), undefined);
  assert.equal(staggerMaxOf('corrosion-tracker', false), undefined);
  assert.equal(staggerMaxOf('slime', true), STAGGER.bossMax);
  // 뒤로 갈수록 더 오래 버틴다: 정원지기·루안 15, 8·10장 18, 13·15장과 길드 보스 20
  assert.deepEqual(['undying-gardener', 'ruan-duelist', 'pillar-warden', 'kargas', 'stone-clad', 'wall-descender', 'step-mimic']
    .map(kind => staggerMaxOf(kind, true)), [15, 15, 18, 18, 20, 20, 20]);
});

test('정밀 패링 흡수 단수별 노란색 게이지 감소: 0단 0, 1~4단 1, 5~6단 2, 7단 3', () => {
  assert.equal(staggerDamageForTier(0), 0);
  assert.equal(staggerDamageForTier(1), 1);
  assert.equal(staggerDamageForTier(2), 1);
  assert.equal(staggerDamageForTier(3), 1);
  assert.equal(staggerDamageForTier(4), 1);
  assert.equal(staggerDamageForTier(5), 2);
  assert.equal(staggerDamageForTier(6), 2);
  assert.equal(staggerDamageForTier(7), 3);
  assert.equal(staggerDamageForTier(9), 3);

  const s = createStagger(15);
  assert.deepEqual(applyStaggerHit(s, 0), { lost: 0, broke: false });
  assert.equal(s.current, 15);
  assert.deepEqual(applyStaggerHit(s, 4), { lost: 1, broke: false });
  assert.equal(s.current, 14);
  assert.deepEqual(applyStaggerHit(s, 5), { lost: 2, broke: false });
  assert.equal(s.current, 12);
  assert.deepEqual(applyStaggerHit(s, 7), { lost: 3, broke: false });
  assert.equal(s.current, 9);
});

test('노란색 게이지가 0이 되면 2.5초 기절하고 받는 피해 1.2배가 되며, 기절이 끝나면 최대치로 회복된다', () => {
  const s = createStagger(15);
  assert.equal(staggerDamageMultiplier(s), 1);
  assert.equal(staggerDamageMultiplier(undefined), 1);

  for (let i = 0; i < 4; i++) {
    const r = applyStaggerHit(s, 7);
    assert.equal(r.broke, false);
  }
  assert.equal(s.current, 3);

  const broke = applyStaggerHit(s, 7);
  assert.deepEqual(broke, { lost: 3, broke: true });
  assert.equal(s.current, 0);
  assert.equal(isStaggerStunned(s), true);
  assert.equal(s.stunLeftMs, 2500);
  assert.equal(staggerStunRatio(s), 1);
  assert.equal(staggerDamageMultiplier(s), 1.2);

  // 기절 중 추가 피격은 무시된다
  assert.deepEqual(applyStaggerHit(s, 3), { lost: 0, broke: false });
  assert.equal(s.current, 0);

  // 1.25초 경과: 여전히 기절(비율 0.5)
  assert.deepEqual(stepStagger(s, 1250), { recoveredFromStun: false, regenerated: 0 });
  assert.equal(isStaggerStunned(s), true);
  assert.equal(staggerStunRatio(s), 0.5);
  assert.equal(staggerDamageMultiplier(s), 1.2);

  // 1.25초 추가 경과(총 2.5초): 기절 종료, 게이지 15·배율 1로 복구
  assert.deepEqual(stepStagger(s, 1250), { recoveredFromStun: true, regenerated: 0 });
  assert.equal(isStaggerStunned(s), false);
  assert.equal(s.current, 15);
  assert.equal(staggerDamageMultiplier(s), 1);
});

test('연속 패링 파훼는 노란색 게이지를 2만큼 추가로 깎고, 0이 되면 즉시 기절시킨다', () => {
  const s = createStagger(15);
  assert.equal(STAGGER.chainBreakDamage, 2);
  assert.deepEqual(applyStaggerAmount(s, STAGGER.chainBreakDamage), { lost: 2, broke: false });
  assert.equal(s.current, 13);

  s.current = 2;
  assert.deepEqual(applyStaggerAmount(s, STAGGER.chainBreakDamage), { lost: 2, broke: true });
  assert.equal(s.current, 0);
  assert.equal(isStaggerStunned(s), true);
  assert.equal(s.stunLeftMs, 2500);
});

test('정밀 패링 공격을 15초 동안 맞지 않으면 그 이후부터 2초마다 1씩 회복된다', () => {
  const s = createStagger(15);
  applyStaggerHit(s, 7); // 12
  applyStaggerHit(s, 7); // 9

  // 14.999초: 아직 회복 시작 안 함
  assert.deepEqual(stepStagger(s, 14999), { recoveredFromStun: false, regenerated: 0 });
  assert.equal(isStaggerRegenerating(s), false);
  assert.equal(s.current, 9);

  // 0단(정밀 패링 없음) 공격은 15초 타이머를 초기화하지 않는다
  assert.deepEqual(applyStaggerHit(s, 0), { lost: 0, broke: false });

  // 1ms 추가(딱 15초): 회복 구간 진입, 아직 +1은 2초 뒤
  assert.deepEqual(stepStagger(s, 1), { recoveredFromStun: false, regenerated: 0 });
  assert.equal(isStaggerRegenerating(s), true);
  assert.equal(s.current, 9);

  // 1.999초 추가(16.999초): 아직 9
  assert.deepEqual(stepStagger(s, 1999), { recoveredFromStun: false, regenerated: 0 });
  assert.equal(s.current, 9);

  // 1ms 추가(17초): 첫 +1 회복 -> 10
  assert.deepEqual(stepStagger(s, 1), { recoveredFromStun: false, regenerated: 1 });
  assert.equal(s.current, 10);

  // 4초 추가(21초): +2 회복 -> 12
  assert.deepEqual(stepStagger(s, 4000), { recoveredFromStun: false, regenerated: 2 });
  assert.equal(s.current, 12);

  // 회복 도중 1단 정밀 패링 공격에 맞으면 회복 중단·15초 타이머 초기화
  assert.deepEqual(applyStaggerHit(s, 1), { lost: 1, broke: false });
  assert.equal(s.current, 11);
  assert.equal(isStaggerRegenerating(s), false);
  assert.deepEqual(stepStagger(s, 10000), { recoveredFromStun: false, regenerated: 0 });
  assert.equal(s.current, 11);

  // 남은 5초 + 10초(5틱) -> 최대치 15에서 멈춘다(초과 금지)
  assert.deepEqual(stepStagger(s, 15000), { recoveredFromStun: false, regenerated: 4 });
  assert.equal(s.current, 15);
  assert.equal(isStaggerRegenerating(s), false);
});

test('일시정지(보스 포효 등) 동안은 회복 타이머가 흐르지 않고, preventBreak는 1을 남긴다', () => {
  const s = createStagger(15);
  applyStaggerHit(s, 7); // 12
  stepStagger(s, 20000, true);
  assert.equal(s.current, 12);
  assert.equal(s.idleMs, 0);

  applyStaggerHit(s, 7); // 9
  applyStaggerHit(s, 7); // 6
  applyStaggerHit(s, 7); // 3
  const guarded = applyStaggerHit(s, 7, { preventBreak: true });
  assert.deepEqual(guarded, { lost: 2, broke: false });
  assert.equal(s.current, 1);
  assert.equal(isStaggerStunned(s), false);

  resetStagger(s);
  assert.equal(s.current, 15);
});

test('브레이크 일섬을 써도 기절 중에는 태세 게이지가 즉시 차지 않고, 기절에서 깨어난 뒤에야 다시 채워져 깎을 수 있다', () => {
  const s = createStagger(15);
  assert.equal(canBreakExecute(s), false);

  applyStaggerAmount(s, 15);
  assert.equal(isStaggerStunned(s), true);
  assert.equal(canBreakExecute(s), true);

  // 첫 브레이크 일섬 소모: 처형 기회는 1회만 허용되고, 기절과 빈 게이지(0)는 그대로 유지된다.
  assert.equal(consumeBreakExecute(s), true);
  assert.equal(consumeBreakExecute(s), false, '같은 기절에서 브레이크 일섬은 두 번 발동하지 않는다');
  assert.equal(canBreakExecute(s), false);
  assert.equal(isStaggerStunned(s), true);
  assert.equal(s.current, 0, '기절이 끝나기 전에는 태세 게이지가 다시 채워지지 않는다');

  // 기절 중 계속 때려도 태세 게이지가 깎이거나 재기절하지 않는다.
  assert.deepEqual(applyStaggerHit(s, 3), { lost: 0, broke: false });
  assert.equal(s.current, 0);

  // 기절 종료 전(1.5초 경과): 여전히 기절·게이지 0
  stepStagger(s, 1500);
  assert.equal(isStaggerStunned(s), true);
  assert.equal(s.current, 0);

  // 기절에서 깨어남(남은 1.0초 경과): 이제야 태세 게이지가 최대치(15)로 채워지고 다시 깎을 수 있다.
  assert.deepEqual(stepStagger(s, 1000), { recoveredFromStun: true, regenerated: 0 });
  assert.equal(isStaggerStunned(s), false);
  assert.equal(s.current, 15);
  assert.deepEqual(applyStaggerHit(s, 7), { lost: 3, broke: false });
  assert.equal(s.current, 12);
});
