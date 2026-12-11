import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroAttack, aimAttack, lungeDistanceFor } from '../src/scenes/game/hero/HeroAttack.ts';
import { ATTACK_FEEL, BLOCK, JUST_DODGE, PLAYER, VERTICAL_SPEED_RATIO } from '../src/config.ts';

const LAST = PLAYER.combo.length - 1;

test('콤보는 기한 안에 이어 치면 단계가 오르고, 기한이 지나면 처음부터다', () => {
  const attack = new HeroAttack();
  const first = attack.begin(1000, false);
  assert.deepEqual(first, { stage: 0, counter: false, riposte: false });
  assert.equal(attack.nextAttackAt, 1000 + PLAYER.combo[0].intervalMs);
  assert.equal(attack.comboExpiresAt, attack.nextAttackAt + PLAYER.comboWindowMs);
  assert.equal(attack.startedAt, 1000);
  assert.equal(attack.stageActive, 0);
  const second = attack.begin(attack.nextAttackAt, false);
  assert.equal(second.stage, 1);
  const late = attack.begin(attack.comboExpiresAt + 1, false);
  assert.equal(late.stage, 0, '기한이 지나면 처음 단계');
});

test('마지막 단계 뒤에는 처음 단계로 돌아간다', () => {
  const attack = new HeroAttack();
  let t = 1000;
  const stages = [];
  for (let i = 0; i < PLAYER.combo.length + 1; i++) {
    stages.push(attack.begin(t, false).stage);
    t = attack.nextAttackAt;
  }
  assert.deepEqual(stages, [...PLAYER.combo.map((_, i) => i), 0]);
});

test('저스트 회피가 연 일섬은 기한 안의 첫 칼질 한 번만 마지막 단계로 나가고 콤보를 처음으로 돌린다', () => {
  const attack = new HeroAttack();
  attack.begin(0, false);
  attack.openCounter(100);
  assert.equal(attack.counterUntil, 100 + JUST_DODGE.counterMs);
  const counter = attack.begin(150, true);
  assert.deepEqual(counter, { stage: LAST, counter: true, riposte: false }, '일섬은 발도 반격보다 먼저다');
  assert.equal(attack.counterUntil, 0);
  assert.equal(attack.comboStage, 0);
  attack.openCounter(1000);
  assert.equal(attack.begin(1000 + JUST_DODGE.counterMs + 1, false).counter, false, '기한이 지나면 일섬이 아니다');
});

test('정밀 패링 뒤 발도 반격은 언제나 1단이다', () => {
  const attack = new HeroAttack();
  attack.begin(0, false);
  const riposte = attack.begin(attack.nextAttackAt, true);
  assert.deepEqual(riposte, { stage: 0, counter: false, riposte: true });
  assert.equal(attack.comboStage, 1);
});

test('다음 칼질 시각은 늦추거나 앞당길 수 있고, 준비는 1e-6 여유로 잰다', () => {
  const attack = new HeroAttack();
  attack.begin(0, false);
  const next = attack.nextAttackAt;
  attack.holdUntil(next - 10);
  assert.equal(attack.nextAttackAt, next);
  attack.holdUntil(next + 50);
  assert.equal(attack.nextAttackAt, next + 50);
  attack.allowBy(next + 80);
  assert.equal(attack.nextAttackAt, next + 50);
  attack.allowBy(10);
  assert.equal(attack.nextAttackAt, 10);
  assert.equal(attack.ready(10 - 1e-7), true);
  assert.equal(attack.ready(9), false);
  attack.clearStage();
  assert.equal(attack.startedAt, -Infinity);
  assert.equal(attack.stageActive, 0);
  attack.resetCombo();
  assert.equal(attack.comboStage, 0);
  assert.equal(attack.comboExpiresAt, 0);
});

test('전진은 프레임 길이와 상관없이 같은 거리를 가고, 다 가면 끝난다', () => {
  for (const fps of [20, 30, 60, 120]) {
    const attack = new HeroAttack();
    const start = attack.begin(0, false);
    attack.startLunge(0, start, { x: 1, y: 0 }, 80);
    let x = 0, t = 0;
    while (attack.lunge) {
      t += 1000 / fps;
      x += attack.stepLunge(t).moveX;
    }
    assert.ok(Math.abs(x - 80) < 1e-6, `${fps}fps ${x}`);
  }
  const attack = new HeroAttack();
  assert.equal(attack.stepLunge(0), undefined);
});

test('세로 전진은 VERTICAL_SPEED_RATIO만큼 줄어든다', () => {
  const attack = new HeroAttack();
  const start = attack.begin(0, false);
  attack.startLunge(0, start, { x: 0, y: 1 }, 100);
  let y = 0;
  for (let t = 16; attack.lunge; t += 16) y += attack.stepLunge(t).moveY;
  assert.ok(Math.abs(y - 100 * VERTICAL_SPEED_RATIO) < 1e-6);
});

test('잔상은 반격 일섬과 3타 전진에만, 정해진 간격으로 남는다', () => {
  const collect = (start) => {
    const attack = new HeroAttack();
    attack.startLunge(0, start, { x: 1, y: 0 }, 120);
    const ghosts = [];
    for (let t = 4; attack.lunge; t += 4) {
      const step = attack.stepLunge(t);
      if (step.ghost) ghosts.push([t, step.ghost]);
    }
    return ghosts;
  };
  assert.deepEqual(collect({ stage: 0, counter: false, riposte: false }), []);
  const finisher = collect({ stage: LAST, counter: false, riposte: false });
  assert.ok(finisher.length > 0 && finisher.every(([, g]) => g === 'finisher'));
  for (let i = 1; i < finisher.length; i++) assert.ok(finisher[i][0] - finisher[i - 1][0] >= 44);
  const counter = collect({ stage: LAST, counter: true, riposte: false });
  assert.ok(counter.length > 0 && counter.every(([, g]) => g === 'counter'));
  assert.ok(counter[0][0] >= 24, '잔상은 24ms 뒤부터');
});

test('전진 거리: 보통 칼질은 콤보 거리, 발도 반격은 조금 더, 일섬은 목표 앞까지', () => {
  assert.equal(lungeDistanceFor({ stage: 1, counter: false, riposte: false }, 300), PLAYER.combo[1].lungeDistance);
  assert.equal(lungeDistanceFor({ stage: 0, counter: false, riposte: true }, undefined), PLAYER.combo[0].lungeDistance + BLOCK.riposteLungeBonus);
  assert.equal(lungeDistanceFor({ stage: LAST, counter: true, riposte: false }, undefined), ATTACK_FEEL.counterRushDefaultLunge);
});

const base = { hero: { x: 0, y: 0 }, look: 'right', side: 1, input: { x: 0, y: 0 }, counter: false, aimable: [], rushable: [] };

test('조이스틱 입력이 있으면 그쪽으로 벤다', () => {
  const aim = aimAttack({ ...base, input: { x: 0, y: -1 }, aimable: [{ x: 50, y: 0 }] });
  assert.equal(aim.facing, 'up');
  assert.deepEqual(aim.direction, { x: 0, y: -1 });
});

test('입력이 없으면 가까운 적 쪽으로, 없으면 바라보던 쪽으로 벤다', () => {
  assert.equal(aimAttack(base).facing, 'right');
  assert.equal(aimAttack({ ...base, aimable: [{ x: -60, y: 0 }] }).facing, 'left');
  const far = PLAYER.autoFaceRange + 10;
  assert.equal(aimAttack({ ...base, aimable: [{ x: -far, y: 0 }] }).facing, 'right', '멀면 돌지 않는다');
  assert.equal(aimAttack({ ...base, aimable: [{ x: -80, y: 0 }, { x: 0, y: 40 }] }).facing, 'down', '더 가까운 적');
});

test('안개 실에 붙잡힌 대상이 더 가까우면 그쪽을 본다', () => {
  const aim = aimAttack({ ...base, held: { x: 0, y: -30 }, aimable: [{ x: 80, y: 0 }] });
  assert.equal(aim.facing, 'up');
});

test('일섬은 방금 패링·회피한 적을 먼저 노리고 그 거리까지 돌진한다', () => {
  const aim = aimAttack({ ...base, counter: true, counterTarget: { x: -100, y: 0 }, aimable: [{ x: 30, y: 0 }] });
  assert.equal(aim.facing, 'left');
  assert.equal(aim.targetDist, 100);
  const tooFar = aimAttack({ ...base, counter: true, counterTarget: { x: -(ATTACK_FEEL.counterRushRange + 5), y: 0 } });
  assert.equal(tooFar.targetDist, undefined);
});

test('입력으로 방향을 정한 일섬은 그 앞쪽의 가장 가까운 적까지 돌진한다', () => {
  const aim = aimAttack({ ...base, counter: true, input: { x: 1, y: 0 }, rushable: [{ x: -50, y: 0 }, { x: 120, y: 0 }, { x: 90, y: 0 }] });
  assert.equal(aim.facing, 'right');
  assert.equal(aim.targetDist, 90);
});
