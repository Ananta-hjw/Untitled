import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPANION, COMPANIONS, canEngage, companionDamage, companionNpcDef, followPlan, followScale, followSpot, parseCompanion } from '../src/entities/companion.ts';
import { isFighterSkin } from '../src/entities/npcCombat.ts';
import { npcSkin } from '../src/world/npcs.ts';

test('동료는 가까우면 서 있고, 멀면 걷거나 뛰어 다가오며, 너무 멀면 주인공 곁으로 옮겨 온다', () => {
  const hero = { x: 1000, y: 1000 };
  assert.deepEqual(followPlan({ x: 1000 + COMPANION.followDistance - 1, y: 1000 }, hero), { kind: 'stay' });
  const walk = followPlan({ x: 1000 + COMPANION.followDistance + 50, y: 1000 }, hero);
  assert.equal(walk.kind, 'move');
  assert.ok(walk.scale > COMPANION.walkScale && walk.scale < COMPANION.runScale, '가까운 동안은 걷기와 뛰기 사이');
  assert.ok(Math.abs(walk.x + 1) < 1e-9 && Math.abs(walk.y) < 1e-9, '주인공 쪽으로');
  assert.equal(followPlan({ x: 1000 + COMPANION.runDistance, y: 1000 }, hero).scale, COMPANION.runScale);
  assert.deepEqual(followPlan({ x: 1000 + COMPANION.warpDistance, y: 1000 }, hero), { kind: 'warp' });
  assert.ok(COMPANION.runScale > 1 && COMPANION.walkScale < 1, '멀면 주인공보다 빨라 따라잡고, 가까우면 조금 느리다');
});

test('동료의 빠르기는 거리에 따라 끊김 없이 오르고, 달리는 주인공 뒤에 처지지 않고 붙는다', () => {
  assert.equal(followScale(COMPANION.followDistance), COMPANION.walkScale);
  assert.equal(followScale(COMPANION.runDistance), COMPANION.runScale);
  let prev = followScale(0);
  for (let d = 0; d <= COMPANION.warpDistance; d += 5) {
    const s = followScale(d);
    assert.ok(s >= prev && s - prev < 0.05, `거리 ${d}에서 빠르기가 튀지 않는다`);
    prev = s;
  }
  // 주인공이 한 방향으로 계속 달릴 때(보통, 공명 1.2배) 동료가 runDistance 안쪽에서 일정한 거리로 따라온다
  for (const heroScale of [1, 1.2]) {
    let hero = 0, self = -COMPANION.followDistance;
    const gaps = [];
    for (let i = 0; i < 60 * 12; i++) {
      const dt = [8, 16, 25][i % 3] / 1000;
      hero += 300 * heroScale * dt;
      const plan = followPlan({ x: self, y: 0 }, { x: hero, y: 0 });
      if (plan.kind === 'move') self += 300 * plan.scale * plan.x * dt;
      if (i >= 60 * 8) gaps.push(hero - self);
    }
    assert.ok(Math.max(...gaps) < COMPANION.runDistance * 0.75, `주인공 ${heroScale}배: 거리 ${Math.round(Math.max(...gaps))}px`);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 10, '거리가 출렁이지 않는다');
  }
});

test('동료가 서는 자리는 주인공이 바라보는 반대쪽 뒤이고, 세로로는 바닥 원근만큼 짧다', () => {
  const back = followSpot({ x: 500, y: 500 }, { x: 1, y: 0 });
  assert.deepEqual(back, { x: 500 - COMPANION.followDistance, y: 500 });
  const below = followSpot({ x: 500, y: 500 }, { x: 0, y: -1 });
  assert.equal(below.x, 500);
  assert.equal(below.y, 500 + COMPANION.followDistance * 0.6);
});

test('동료는 주인공 가까이의 살아 있는 일반 적만 노리고, 보스와 멀리 떨어진 적은 노리지 않는다', () => {
  const hero = { x: 0, y: 0 };
  assert.equal(canEngage({ x: 100, y: 0, alive: true, boss: false }, hero), true);
  assert.equal(canEngage({ x: 100, y: 0, alive: false, boss: false }, hero), false);
  assert.equal(canEngage({ x: 100, y: 0, alive: true, boss: true }, hero), false, '보스는 주인공이 직접');
  assert.equal(canEngage({ x: COMPANION.leash + 1, y: 0, alive: true, boss: false }, hero), false, '혼자 멀리 쫓아가지 않는다');
});

test('동료의 피해는 주인공보다 작고, 패링·저스트 회피로 휘청이는 적에게는 더 크다', () => {
  const normal = companionDamage(10, 14, false);
  const staggered = companionDamage(10, 14, true);
  assert.ok(normal < 10, `${normal}`);
  assert.ok(staggered > normal);
  assert.equal(companionDamage(0, 0, false), 1, '최소 1');
});

test('동료 저장은 아는 동료만 읽고, 동료의 NPC 정의는 전투 그림이 있는 그림을 쓴다', () => {
  assert.equal(parseCompanion('joan'), 'joan');
  assert.equal(parseCompanion('nope'), undefined);
  assert.equal(parseCompanion(null), undefined);
  // 카야는 연못골에서만 함께 싸우는 손님이라 저장해 두지 않는다(저장소에 있어도 읽지 않는다).
  assert.equal(COMPANIONS.kaya.guest, true);
  assert.equal(parseCompanion('kaya'), undefined);
  assert.notEqual(COMPANIONS.joan.guest, true);
  for (const def of Object.values(COMPANIONS)) {
    assert.ok(isFighterSkin(def.skin), `${def.id}: 수비대 전투 그림이 있어야 싸울 수 있다`);
    const npc = companionNpcDef(def.id, { x: 10, y: 20 });
    assert.equal(npc.id, `companion-${def.id}`);
    assert.equal(npc.name, def.name);
    assert.equal(npc.skin, def.skin, '싸움은 그 사람의 프로필로');
    assert.equal(npcSkin(npc), def.visualSkin ?? def.skin);
    assert.equal(npc.dialogue, `npc-${def.id}`);
    assert.deepEqual([npc.x, npc.y, npc.wander, npc.shop], [10, 20, undefined, undefined]);
  }
});

test('조안은 자기 전투 프로필(긴 노)로 싸운다: 테온보다 멀리서 닿지만 준비가 길고 뜸하다', async () => {
  const { fighterReach, NpcFighter } = await import('../src/entities/npcCombat.ts');
  const { NPC_COMBAT } = await import('../src/config.ts');
  assert.equal(COMPANIONS.joan.skin, 'joan', '테온 프로필을 빌리지 않는다');
  const joan = fighterReach('joan'), teon = fighterReach('teon');
  assert.equal(teon.attackRange, NPC_COMBAT.attackRange, '적지 않은 값은 공통 값');
  assert.ok(joan.attackRange > teon.attackRange && joan.hitRange > teon.hitRange, '더 멀리서 찌른다');
  assert.ok(joan.hitRange > joan.attackRange, '다가선 거리에서 친 공격은 닿는다');
  assert.ok(joan.attackWindupMs > teon.attackWindupMs && joan.attackCooldownMs > teon.attackCooldownMs, '대신 느리고 뜸하다');
  // 테온이라면 닿지 않을 거리의 적에게도 조안은 그 자리에서 공격을 시작한다.
  const fighter = new NpcFighter('joan');
  const target = { id: 1, x: teon.attackRange + 20, y: 0, alive: true, attacking: false };
  const plan = fighter.step(1000, { x: 0, y: 0 }, [target], () => true);
  assert.equal(plan.pose, 'attack');
  assert.equal(fighter.step(1000 + joan.attackWindupMs, { x: 0, y: 0 }, [target], () => true).strike, 1);
});
