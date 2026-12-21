import assert from 'node:assert/strict';
import test from 'node:test';
import { DODGE, PLAYER, STYLE_COMBAT } from '../src/config.ts';
import {
  attackTrailStyle,
  combatCameraOffset,
  hitPitchRatio,
  isDashStrikeWindow,
  smoothCameraOffset,
} from '../src/combat/attackFeel.ts';
import {
  STYLE_DECAY_DELAY_MS,
  STYLE_MAX_SCORE,
  STYLE_RANKS,
  addStyleAction,
  createStyleRank,
  hurtStyleRank,
  stepStyleRank,
  styleDamageScale,
  stylePitchSteps,
  styleRankOf,
  styleRankProgress,
  styleResonanceBonusParts,
  styleSnapshot,
} from '../src/combat/styleRank.ts';
import { HeroAttack, lungeDistanceFor } from '../src/scenes/game/hero/HeroAttack.ts';
import { HeroDodge } from '../src/scenes/game/hero/HeroDodge.ts';

test('스타일 랭크는 다양한 기술 조합 시 D → C → B → A → S로 상승하고, 방치·피격 시 하락한다', () => {
  let state = createStyleRank();
  assert.equal(styleRankOf(state.score), undefined);
  assert.equal(styleSnapshot(state), undefined);

  // 일반 평타 반복보다 다른 기술 조합이 다양성 보너스(+35%)로 더 빠르게 오른다.
  const firstHit = addStyleAction(state, 'hit', 1000);
  const repeatHit = addStyleAction(firstHit.state, 'hit', 1200);
  const mixedDash = addStyleAction(firstHit.state, 'dashStrike', 1200);
  assert.ok(repeatHit.state.score - firstHit.state.score < firstHit.state.score, '같은 평타 연속 시 점수가 둔화된다');
  assert.ok(mixedDash.state.score - firstHit.state.score > 22, '다른 기술을 섞으면 다양성 보너스가 붙는다');

  // 다양한 스타일리시 행동으로 S 랭크까지 도달
  const seq = ['dashStrike', 'parry', 'finisher', 'justDodge', 'counter', 'unbound', 'breakFinisher', 'resonance', 'kill'];
  let t = 1000;
  let reachedRankUps = 0;
  for (const action of seq) {
    const res = addStyleAction(state, action, t);
    state = res.state;
    if (res.rankedUp) reachedRankUps++;
    t += 300;
  }
  assert.equal(styleRankOf(state.score), 'S');
  assert.ok(reachedRankUps >= 4, 'D~S까지 단계적 랭크업이 감지된다');
  assert.ok(state.score <= STYLE_MAX_SCORE);
  assert.ok(styleRankProgress(state.score) >= 0 && styleRankProgress(state.score) <= 1);

  // A·S 랭크 실질 보상(피해 배율, 추가 공명 조각, 피치 단계)
  assert.equal(styleDamageScale(undefined), 1);
  assert.equal(styleDamageScale('B'), 1);
  assert.ok(styleDamageScale('A') > 1 && styleDamageScale('S') > styleDamageScale('A'));
  assert.equal(styleResonanceBonusParts('B'), 0);
  assert.equal(styleResonanceBonusParts('A'), 1);
  assert.equal(styleResonanceBonusParts('S'), 1);
  assert.ok(stylePitchSteps('S') > stylePitchSteps('A') && stylePitchSteps('A') > stylePitchSteps('D'));

  // 대기 시간(STYLE_DECAY_DELAY_MS) 안에는 줄지 않고, 지나면 부드럽게 감소한다.
  const beforeDecay = state.score;
  state = stepStyleRank(state, t - 300 + STYLE_DECAY_DELAY_MS - 100, 0.5);
  assert.equal(state.score, beforeDecay);
  state = stepStyleRank(state, t - 300 + STYLE_DECAY_DELAY_MS + 500, 1.0);
  assert.ok(state.score < beforeDecay, '유지 시간 경과 후 자연 감소한다');

  // 막지 못하고 피격당하면 크게 깎이고, 강피격이 일반 피격보다 더 많이 깎인다.
  const afterLight = hurtStyleRank(state, false);
  const afterHeavy = hurtStyleRank(state, true);
  assert.ok(afterLight.score < state.score);
  assert.ok(afterHeavy.score <= afterLight.score);
  assert.ok(STYLE_RANKS.every((r, i) => i === 0 || r.threshold > STYLE_RANKS[i - 1].threshold));
});

test('대시 공격 창과 회피 끝자락 캔슬, 브레이크 일섬 우선순위가 정확히 동작한다', () => {
  assert.equal(isDashStrikeWindow(1000, 1000), true);
  assert.equal(isDashStrikeWindow(1000 + STYLE_COMBAT.dashStrikeWindowMs, 1000), true);
  assert.equal(isDashStrikeWindow(1000 + STYLE_COMBAT.dashStrikeWindowMs + 1, 1000), false);
  assert.equal(isDashStrikeWindow(999, 1000), false);

  const dodge = new HeroDodge();
  dodge.start(1000, { x: 0, y: 0 }, { x: 1, y: 0 }, 2000);
  assert.equal(dodge.lastEndedAt, 1000 + DODGE.durationMs);
  dodge.step(1000 + DODGE.durationMs * 0.4);
  assert.equal(dodge.canCancelToStrike(), false);
  dodge.step(1000 + DODGE.durationMs * 0.88);
  assert.equal(dodge.canCancelToStrike(), true);
  dodge.finishForStrike(1264);
  assert.equal(dodge.active, false);
  assert.equal(isDashStrikeWindow(1264, dodge.lastEndedAt), true);
  dodge.consumeDashStrike();
  assert.equal(isDashStrikeWindow(1264, dodge.lastEndedAt), false);

  // 공격 우선순위: breakFinisher > counter > riposte > dash > normal
  const attack = new HeroAttack();
  const dashStart = attack.begin(2000, false, { dash: true });
  assert.equal(dashStart.dash, true);
  assert.equal(dashStart.stage, 0);
  assert.equal(attack.comboStage, 1, '대시 공격 뒤 바로 2타로 이어진다');
  assert.equal(
    lungeDistanceFor(dashStart, undefined),
    PLAYER.combo[0].lungeDistance + STYLE_COMBAT.dashStrikeLungeBonus,
  );
  assert.equal(attackTrailStyle(0, false, false, false, true, false), 'dash');

  // 저스트 회피 반격 창이 열려 있어도 기절 처형(브레이크 일섬)이 최우선 발동하고 반격 창도 함께 비운다.
  attack.openCounter(2400);
  const breakStart = attack.begin(2500, true, { dash: true, breakFinisher: true });
  assert.equal(breakStart.breakFinisher, true);
  assert.equal(breakStart.counter, false);
  assert.equal(attack.counterUntil, 0);
  assert.equal(breakStart.riposte, false);
  assert.equal(breakStart.stage, PLAYER.combo.length - 1);
  assert.equal(attack.comboStage, 0);
  assert.equal(attackTrailStyle(2, false, true, false, false, true), 'breakFinisher');
  assert.ok(lungeDistanceFor(breakStart, 180) > PLAYER.combo[2].lungeDistance);

  // 전진 중 잔상 종류가 대시/브레이크 일섬에 맞게 선택된다.
  attack.startLunge(2500, breakStart, { x: 1, y: 0 }, 100);
  const breakStep = attack.stepLunge(2500 + PLAYER.combo[2].lungeStartMs + 30, true);
  assert.equal(breakStep?.ghost, 'breakFinisher');
});

test('타격 음정 상승(피치 에스컬레이션)은 콤보·연타·스타일 랭크에 따라 부드럽게 오르고 상한을 넘지 않는다', () => {
  const base = hitPitchRatio(0, 1, 0);
  const stage2 = hitPitchRatio(1, 2, 0);
  const stage3 = hitPitchRatio(2, 4, 2);
  const peak = hitPitchRatio(2, 20, 4);
  assert.equal(base, 1);
  assert.ok(stage2 > base);
  assert.ok(stage3 > stage2);
  assert.ok(peak >= stage3 && peak <= 1.25);
});

test('동적 전투 카메라는 공격 선행과 보스 2인 대치 프레이밍을 상한 안에 유지하며 부드럽게 수렴한다', () => {
  const idle = combatCameraOffset({ x: 500, y: 500 }, undefined, 0, undefined);
  assert.deepEqual(idle, { x: 0, y: 0 });

  const lead = combatCameraOffset({ x: 500, y: 500 }, { x: 1, y: 0 }, 1, undefined);
  assert.equal(lead.x, STYLE_COMBAT.cameraLeadX);
  assert.equal(lead.y, 0);

  const bossFrame = combatCameraOffset({ x: 500, y: 500 }, undefined, 0, { x: 900, y: 500 });
  assert.ok(bossFrame.x > 0 && bossFrame.x <= STYLE_COMBAT.cameraBossMaxX);

  const tooFarBoss = combatCameraOffset({ x: 500, y: 500 }, undefined, 0, { x: 1500, y: 500 });
  assert.deepEqual(tooFarBoss, { x: 0, y: 0 }, '사거리 밖의 보스에게는 카메라가 끌리지 않는다');

  let cur = { x: 0, y: 0 };
  for (let i = 0; i < 40; i++) cur = smoothCameraOffset(cur, bossFrame, 1 / 60, 6.5);
  assert.ok(Math.abs(cur.x - bossFrame.x) < 2, '지정 목표 오프셋으로 부드럽게 수렴한다');
});
