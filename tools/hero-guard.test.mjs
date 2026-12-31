import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroGuard } from '../src/scenes/game/hero/HeroGuard.ts';
import { BLOCK } from '../src/config.ts';

const [WIDE, MID] = BLOCK.whiffPerfectWindowsMs;

test('막기를 누르면 2단 패링 창이 열리고 대기가 걸리며, 충전도 그때부터 잰다', () => {
  const g = new HeroGuard();
  assert.equal(g.ready(0), true);
  const until = g.startParry(1000);
  assert.equal(until, 1000 + BLOCK.windowMs);
  assert.equal(g.parryStartedAt, 1000);
  assert.equal(g.activePerfectWindowMs, WIDE);
  assert.equal(g.ready(1000 + BLOCK.cooldownMs - 1), false);
  assert.equal(g.ready(1000 + BLOCK.cooldownMs), true);
  assert.equal(g.chargeHoldStart, 1000);
  assert.equal(g.charging, true);
  assert.equal(g.buttonEnabled(1001), true, '충전 중이면 대기 중이어도 버튼을 쓴다');
  assert.equal(g.cooldownLeft(1001), 0);
  assert.equal(g.settle(1100, true, false), false, '패링 창 안에서는 충전 중이 아니다');
  assert.equal(g.blocking, true);
  assert.equal(g.settle(1100, true, true), false);
  assert.equal(g.blocking, false, '칼질 중에는 막지 않는다');
});

test('아무것도 막지 못한 막기 창은 헛막기로 기록되고, 이어진 헛막기는 정밀 창을 줄인다', () => {
  const g = new HeroGuard();
  g.startParry(0);
  g.releaseCharge(10, false);
  g.settle(BLOCK.windowMs, false, false);
  assert.equal(g.parryWhiff.count, 1);
  assert.equal(g.blocking, false);
  g.startParry(BLOCK.windowMs + 200);
  assert.equal(g.activePerfectWindowMs, MID);
});

test('막기 창이 끝날 때 아직 충전 중이면 헛막기는 뗄 때까지 미뤄지고, 다 차기 전에 떼면 기록된다', () => {
  const g = new HeroGuard();
  g.startParry(0);
  assert.equal(g.settle(BLOCK.windowMs, true, false), true, '창이 끝난 뒤 계속 누르면 충전 중');
  assert.equal(g.parryWhiffDeferred, true);
  assert.equal(g.parryWhiff.count, 0);
  assert.equal(g.releaseCharge(BLOCK.windowMs + 20, false), 'whiff');
  assert.equal(g.parryWhiff.count, 1);
  assert.equal(g.charging, false);
});

test('다 찬 충전을 떼면 차지 패링 창이 열리고 헛막기는 남지 않는다', () => {
  const g = new HeroGuard();
  g.startParry(0);
  g.settle(BLOCK.windowMs, true, false);
  assert.equal(g.holdCharge(BLOCK.chargeHoldMs - 1), false);
  assert.equal(g.holdCharge(BLOCK.chargeHoldMs), true);
  assert.equal(g.holdCharge(BLOCK.chargeHoldMs + 5), false, '다 찬 알림은 한 번만');
  assert.equal(g.parryWhiffDeferred, false);
  const t = BLOCK.chargeHoldMs + 10;
  assert.equal(g.releaseCharge(t, false), 'unbound');
  assert.equal(g.unboundUntil, t + BLOCK.unboundWindowMs);
  assert.equal(g.guardPoseUntil, t + BLOCK.unboundWindowMs);
  assert.equal(g.parryReadyAt, t + BLOCK.cooldownMs);
  assert.equal(g.parryUntil, 0);
  assert.equal(g.parryWhiff.count, 0);
  assert.equal(g.charging, false);
});

test('칼질 중에 떼면 차지 패링이 나가지 않는다', () => {
  const g = new HeroGuard();
  g.beginCharge(0);
  g.holdCharge(BLOCK.chargeHoldMs);
  assert.equal(g.releaseCharge(BLOCK.chargeHoldMs + 5, true), 'none');
  assert.equal(g.unboundUntil, 0);
});

test('정밀 패링: 체인이 오르고 발도 반격·동시 패링 유예가 열리며 곧바로 다시 막을 수 있다', () => {
  const g = new HeroGuard();
  const foe = { id: 1 };
  g.startParry(0);
  g.land(50);
  assert.equal(g.parryGraceUntil, 50 + BLOCK.parryGraceMs);
  assert.equal(g.parryPendingWhiff, false);
  assert.equal(g.perfect(50, foe), 1);
  assert.equal(g.parryMultiHitEnemies.has(foe), true);
  assert.equal(g.parryMultiUntil, 50 + BLOCK.multiParryGraceMs);
  assert.equal(g.parryRiposteUntil, 50 + BLOCK.riposteWindowMs);
  assert.equal(g.parryReadyAt, 50);
  assert.equal(g.parryUntil, 0);
  assert.equal(g.charging, false);
  g.startParry(100);
  assert.equal(g.parryMultiHitEnemies.size, 0, '새 막기는 막은 적 목록을 비운다');
  assert.equal(g.perfect(120), 2, '원거리는 적을 기억하지 않고 체인만 오른다');
  g.deflect(120, 190);
  assert.equal(g.guardDeflectUntil, 310);
});

test('불완전 막기는 체인과 발도 반격을 끊고 조금 늦게 다시 막게 한다', () => {
  const g = new HeroGuard();
  g.perfect(0);
  g.imperfect(100);
  assert.equal(g.parryChain.count, 0);
  assert.equal(g.parryRiposteUntil, 0);
  assert.equal(g.guardPoseUntil, 230);
  assert.equal(g.guardDeflectUntil, 0);
  assert.equal(g.parryReadyAt, 100 + BLOCK.imperfectCooldownMs);
});

test('차지 패링이 터지면 창이 닫히고 체인이 오르며 큰 튕겨내기 자세를 잡는다', () => {
  const g = new HeroGuard();
  g.unboundUntil = 500;
  g.parryWhiff = { count: 2, lastWhiffAt: 0 };
  g.unboundCounter(300);
  assert.equal(g.unboundUntil, 0);
  assert.equal(g.parryWhiff.count, 0);
  assert.equal(g.parryChain.count, 1);
  assert.equal(g.guardDeflectUntil, 525);
  assert.equal(g.parryReadyAt, 300);
});

test('칼질·회피·맞음·쓰러짐은 각자 정해진 것만 푼다', () => {
  const fresh = () => {
    const g = new HeroGuard();
    g.startParry(0);
    g.perfect(10, 'foe');
    g.land(10);
    g.deflect(10, 200);
    g.unboundUntil = 400;
    g.blocking = true;
    g.parryUntil = 300;
    g.beginCharge(20);
    return g;
  };
  const swing = fresh();
  swing.onSwing();
  assert.equal(swing.parryRiposteUntil, 0);
  assert.equal(swing.parryGraceUntil, 0);
  assert.equal(swing.parryMultiHitEnemies.size, 0);
  assert.equal(swing.parryChain.count, 1, '칼질은 체인을 끊지 않는다');

  const dodge = fresh();
  dodge.breakBlock();
  assert.equal(dodge.blocking, false);
  assert.equal(dodge.parryUntil, 0);
  assert.equal(dodge.parryRiposteUntil > 0, true, '막기 창만 닫는다');
  dodge.cancelStance();
  assert.equal(dodge.guardPoseUntil, 0);
  assert.equal(dodge.unboundUntil, 0);
  assert.equal(dodge.charging, false);

  const hurt = fresh();
  hurt.hurt();
  assert.equal(hurt.parryChain.count, 0);
  assert.equal(hurt.parryRiposteUntil, 0);
  assert.equal(hurt.blocking, false);
  assert.equal(hurt.guardDeflectUntil, 0);
  assert.equal(hurt.unboundUntil, 0);

  const down = fresh();
  down.down();
  assert.equal(down.parryChain.count, 0);
  assert.equal(down.unboundUntil, 0);
  assert.equal(down.charging, false);
  assert.equal(down.parryUntil, 300, '쓰러짐은 막기 창 기한을 그대로 둔다');
  assert.equal(down.guardDeflectUntil, 210);
});

test('빈 체인·헛막기 상태는 매번 새 객체다', () => {
  const a = new HeroGuard();
  const b = new HeroGuard();
  assert.notEqual(a.parryChain, b.parryChain);
  assert.notEqual(a.parryWhiff, b.parryWhiff);
});

test('차지 패링을 아직 배우지 않았으면(canCharge false) 막기를 길게 눌러도 모으지 않고, 짧은 패링 창만 연다', () => {
  const g = new HeroGuard();
  assert.equal(g.startParry(0, false), BLOCK.windowMs);
  assert.equal(g.charging, false);
  assert.equal(g.holdCharge(BLOCK.chargeHoldMs + 10), false);
  assert.equal(g.releaseCharge(BLOCK.chargeHoldMs + 20, false), 'none');
  assert.equal(g.unboundUntil, 0);
});

test('정밀 패링 접근성 배율(parryTimingScale)이 정밀 창과 전체 막기 창 길이에 반영된다', () => {
  const strict = new HeroGuard();
  strict.parryTimingScale = 0.8;
  strict.startParry(100, false);
  assert.equal(strict.activePerfectWindowMs, Math.round(BLOCK.whiffPerfectWindowsMs[0] * 0.8));

  const lenient = new HeroGuard();
  lenient.parryTimingScale = 1.35;
  lenient.startParry(100, false);
  assert.equal(lenient.activePerfectWindowMs, Math.round(BLOCK.whiffPerfectWindowsMs[0] * 1.35));
  assert.ok(lenient.parryUntil >= 100 + lenient.activePerfectWindowMs + 80, '여유 모드에서도 전체 가드 창이 정밀 창보다 길다');
});
