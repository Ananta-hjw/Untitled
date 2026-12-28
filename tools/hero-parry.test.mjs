import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroParry } from '../src/scenes/game/hero/HeroParry.ts';
import { HeroGains } from '../src/scenes/game/hero/HeroGains.ts';
import { GuardStance } from '../src/scenes/game/hero/GuardStance.ts';
import { RESONANCE, BLOCK } from '../src/config.ts';
import { ABSORB } from '../src/combat/absorb.ts';
import { fakeCharacter, fakeCombat, fakeEnemy, names } from './hero-combat-fixture.mjs';

const GUARD = { awayX: -1, awayY: 0, fromX: 1, fromY: 0, enemyPushX: 1, enemyPushY: 0, ranged: false, parryKind: 'melee', pass: undefined };
const find = (log, name) => log.find(([n]) => n === name);

test('정밀 패링: 힘 한 단, 공명, 바로 반격할 기회와 회피 대기 단축을 얻고 체력은 줄지 않는다', () => {
  const host = fakeCombat();
  host.attack.holdUntil(9999);
  new HeroParry(host).perfect(fakeEnemy(), GUARD, 'melee');
  assert.equal(host.player.hp, 100);
  assert.equal(host.attack.ready(host.now), true);
  assert.deepEqual(find(host.log, 'gains.power'), ['gains.power', 'slime', 1]);
  assert.equal(find(host.log, 'gains.resonanceOnParry')[2], 0);
  assert.deepEqual(find(host.log, 'questEvent'), ['questEvent', { type: 'parry' }]);
  assert.ok(host.player.knockback.x < 0, '친 쪽 반대로 물러난다');
  assert.equal(find(host.log, 'hud.showParryFeedback'), undefined, '단발 패링은 카드를 띄우지 않는다');
});

test('연타를 끝까지 받아 내면 힘을 한 단 더, 공명을 더 얻고 결과 카드가 뜬다', () => {
  const host = fakeCombat();
  new HeroParry(host).perfect(fakeEnemy({ onParried: () => ({ outcome: 'chainBreak', step: 3, total: 3 }) }), GUARD, 'melee');
  assert.equal(find(host.log, 'gains.power')[2], 2);
  assert.equal(find(host.log, 'gains.resonanceOnParry')[2], BLOCK.chainBreakResonanceBonus);
  assert.equal(find(host.log, 'hud.showParryFeedback')[1].title, '연타 파훼');
});

test('원거리 공격을 정밀 패링하면 되돌려 보낸다', () => {
  const host = fakeCombat();
  new HeroParry(host).perfect(fakeEnemy(), { ...GUARD, ranged: true }, 'reflect', { dx: -1, dy: 0, damageScale: 0.5 });
  const [, , , , , , unbound, scale] = find(host.log, 'absorb.reflect');
  assert.equal(unbound, false);
  assert.equal(scale, 0.5);
});

test('보스가 자리를 정한 투사체는 온 길이 아니라 그 자리로 되날아간다', () => {
  for (const [back, want] of [[undefined, [1, 0]], [{ x: 0, y: 500 }, [0, 1]]]) {
    const host = fakeCombat({ player: fakeCharacter({ x: 0, y: 0 }) });
    new HeroParry(host).perfect(fakeEnemy({ shotParried: () => back }), { ...GUARD, ranged: true }, 'reflect', { dx: -1, dy: 0 });
    const [, , , , dx, dy] = find(host.log, 'absorb.reflect');
    assert.ok(Math.hypot(dx - want[0], dy - want[1]) < 0.01, `${dx}, ${dy}`);
  }
});

test('불완전 막기: 담은 힘이 흩어지고 내상만 입으며, 바닥 체력 아래로는 줄지 않는다', () => {
  const host = fakeCombat({ player: fakeCharacter({ hp: 21, hpFloor: 20 }) });
  host.absorb.held = true;
  new HeroParry(host).imperfect(fakeEnemy(), GUARD, 5);
  assert.ok(host.player.hp >= 20);
  assert.equal(host.absorb.held, false);
  assert.ok(find(host.log, 'hud.showParryFeedback')[1].chips.some(chip => chip.label === '기운 흩어짐'));
});

test('차지 패링: 힘 여러 단과 구슬 한 칸을 얻고, 충격으로 쓰러뜨리면 뒤처리를 부른다', () => {
  const host = fakeCombat();
  new HeroParry(host).charge(fakeEnemy({ character: fakeCharacter({ hp: 1 }) }), GUARD);
  assert.equal(find(host.log, 'gains.power')[2], ABSORB.chargeParryTiers);
  assert.equal(find(host.log, 'gains.resonance')[2], BLOCK.unboundResonanceParts);
  assert.equal(find(host.log, 'resolveHit')[2], true);
  assert.deepEqual(find(host.log, 'questEvent')[1], { type: 'parry', charge: true });
});

test('사건의 투사체: 보는 쪽에서 막기 창 안에 왔을 때만 막고, 강한 돌진은 차지 패링만 막는다', () => {
  const shot = { dir: { x: -1, y: 0 }, damage: 10, chargeOnly: false };
  const host = fakeCombat();
  const parry = new HeroParry(host);
  assert.equal(parry.projectile(shot), 'none', '막고 있지 않다');
  host.guard.startParry(host.now);
  host.guard.settle(host.now, true, false);
  assert.equal(parry.projectile({ ...shot, dir: { x: 1, y: 0 } }), 'none', '등 뒤에서 왔다');
  assert.equal(parry.projectile({ ...shot, chargeOnly: true }), 'none');
  assert.equal(parry.projectile(shot), 'perfect');
  host.talking = true;
  assert.equal(parry.projectile(shot), 'none');
});

test('공명 조각: 금이 가 있으면 차지 않고, 가득이면 구슬 조각을 띄우지 않는다', () => {
  let charge = 0;
  const shown = [];
  const host = fakeCombat({
    cracked: true, resonancePower: RESONANCE, absorbCap: () => 1,
    resonanceCharge: () => charge, setResonanceCharge: value => { charge = value; }, showOrb: (_at, value) => shown.push(value),
  });
  const gains = new HeroGains(host);
  gains.resonance({ x: 0, y: 0 }, 2);
  assert.equal(charge, 0);
  host.cracked = false;
  gains.resonanceOnParry({ x: 0, y: 0 }, 1);
  assert.equal(charge, RESONANCE.perParry + 1);
  gains.resonance({ x: 0, y: 0 }, 999);
  assert.equal(charge, RESONANCE.orbs * RESONANCE.parts);
  gains.resonance({ x: 0, y: 0 }, 1);
  assert.equal(shown.length, 2);
  gains.power('slime', 3);
  assert.deepEqual(find(host.log, 'absorb.gain'), ['absorb.gain', 'slime', 3, 1]);
});

test('막기 버튼: 누르면 칼질을 거두고 창을 열며, 길게 모았다 떼면 차지 패링이 나간다', () => {
  const host = fakeCombat({ blade: { drop: () => host.log.push(['blade.drop']) } });
  const stance = new GuardStance(host);
  const press = { pressed: false, held: true, move: { x: 0, y: 0 }, canCharge: true };
  host.input.bufferParry();
  stance.update(1000, { ...press, pressed: true });
  assert.equal(host.guard.blocking, true);
  assert.ok(names(host.log).includes('blade.drop'));
  for (let t = 1016; t <= 1000 + BLOCK.chargeHoldMs + 50; t += 16) stance.update(t, press);
  assert.ok(names(host.log).includes('audio.playChargeReady'));
  stance.update(1500, { ...press, held: false });
  assert.ok(host.guard.unboundUntil > 1500);
  assert.ok(names(host.log).includes('audio.playUnboundRelease'));
});

test('차지 패링을 배우기 전에는 길게 눌러도 모으지 않는다', () => {
  const host = fakeCombat({ blade: { drop: () => {} } });
  const stance = new GuardStance(host);
  const press = { pressed: false, held: true, move: { x: 0, y: 0 }, canCharge: false };
  host.input.bufferParry();
  stance.update(1000, { ...press, pressed: true });
  for (let t = 1016; t <= 2000; t += 16) assert.equal(stance.update(t, press), false);
  stance.update(2016, { ...press, held: false });
  assert.ok(!names(host.log).includes('audio.playUnboundRelease'));
});

test('공격 캔슬 패링: 방향키가 없으면 위협 적 정렬과 궤적 정리(time)를 호출하고, 방향키가 있으면 입력 방향을 따른다', () => {
  const dropTimes = [];
  const aimed = [];
  const host = fakeCombat({
    blade: { drop: t => dropTimes.push(t) },
    aimGuardThreat: fromAttack => aimed.push(fromAttack),
  });
  host.player.isAttacking = true;
  const stance = new GuardStance(host);
  stance.update(1000, { pressed: true, held: true, move: { x: 0, y: 0 }, canCharge: true });
  assert.deepEqual(dropTimes, [1000]);
  assert.deepEqual(aimed, [true]);

  // 방향키 입력이 있으면 수동 방향이 우선하므로 자동 위협 정렬을 부르지 않는다
  stance.update(1600, { pressed: true, held: true, move: { x: -1, y: 0 }, canCharge: true });
  assert.deepEqual(dropTimes, [1000, 1600]);
  assert.deepEqual(aimed, [true]);
});
