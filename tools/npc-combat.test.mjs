import assert from 'node:assert/strict';
import test from 'node:test';
import { NPC_COMBAT } from '../src/config.ts';
import { NpcFighter, isFighterSkin } from '../src/entities/npcCombat.ts';

const position = { x: 0, y: 0 };
const target = { id: 1, x: 90, y: 0, alive: true, attacking: false };
const clear = () => true;

test('루안·테온·병사만 전투에 참여하고 공격은 타격 시점에 한 번만 발생한다', () => {
  assert.equal(isFighterSkin('eila'), false);
  for (const skin of ['ruan', 'teon', 'soldier']) {
    assert.equal(isFighterSkin(skin), true);
    const fighter = new NpcFighter(skin);
    assert.equal(fighter.step(0, position, [target], clear).pose, 'attack');
    assert.equal(fighter.step(200, position, [target], clear).strike, undefined);
    assert.equal(fighter.step(210, position, [target], clear).strike, 1);
    assert.equal(fighter.step(230, position, [target], clear).strike, undefined);
    assert.equal(fighter.step(600, position, [target], clear).pose, 'guard');
    assert.equal(fighter.step(NPC_COMBAT.attackCooldownMs, position, [target], clear).pose, 'attack');
  }
});

test('죽거나 사거리 밖으로 벗어나거나 벽 뒤로 간 대상에는 준비한 공격이 닿지 않는다', () => {
  for (const [next, visible] of [[{ ...target, alive: false }, true], [{ ...target, x: 300 }, true], [target, false]]) {
    const fighter = new NpcFighter('ruan');
    fighter.step(0, position, [target], clear);
    assert.equal(fighter.step(210, position, [next], () => visible).strike, undefined);
  }
  const fighter = new NpcFighter('teon');
  assert.equal(fighter.step(0, position, [{ ...target, x: 250 }], () => false).moveX, 0);
  assert.equal(fighter.step(1, position, [{ ...target, x: 250 }], clear).moveX, 1);
});

test('막기 창 안의 정면 공격만 막고 뒤쪽 공격은 피격 자세와 피해를 남긴다', () => {
  for (const behind of [false, true]) {
    const fighter = new NpcFighter('soldier');
    fighter.step(0, position, [{ ...target, attacking: true }], clear);
    const result = fighter.hit(200, position, { x: behind ? -90 : 90, y: 0 }, 20);
    assert.equal(result, behind ? 'hit' : 'blocked');
    assert.equal(fighter.hp, NPC_COMBAT.profiles.soldier.hp - (behind ? 20 : 0));
  }
});

test('피격은 준비한 공격을 취소하고 무적 시간 뒤 큰 피해를 받으면 부상 상태로 멈춘다', () => {
  const fighter = new NpcFighter('teon');
  fighter.step(0, position, [target], clear);
  assert.equal(fighter.hit(100, position, target, 20), 'hit');
  assert.equal(fighter.hit(110, position, target, 20), 'miss');
  assert.equal(fighter.step(220, position, [target], clear).strike, undefined);
  assert.equal(fighter.hit(800, position, target, 999), 'injured');
  assert.equal(fighter.hp, 0);
  const plan = fighter.step(5000, position, [target], clear);
  assert.deepEqual(plan, { pose: 'injured', moveX: 0, moveY: 0 });
});

test('게임 시계가 멈추면 공격 준비와 막기 지속 시간도 진행하지 않는다', () => {
  const fighter = new NpcFighter('ruan');
  fighter.step(0, position, [target], clear);
  for (let i = 0; i < 100; i++) assert.equal(fighter.step(100, position, [target], clear).strike, undefined);
  assert.equal(fighter.step(210, position, [target], clear).strike, 1);
});

// ---------------------------------------------------------------- 싸움 유형 (FIGHT_STYLES)

test('싸움 유형: 프로필에 없으면 근접, 조안은 긴 무기이고 사거리는 프로필 → 유형 → 공통 값 순서로 고른다', async () => {
  const { FIGHT_STYLES } = await import('../src/config.ts');
  const { fighterStyle, fighterReach } = await import('../src/entities/npcCombat.ts');
  assert.equal(fighterStyle('ruan'), 'melee');
  assert.equal(fighterStyle('joan'), 'polearm');
  assert.equal(fighterReach('joan').attackRange, NPC_COMBAT.profiles.joan.attackRange);
  assert.equal(fighterReach('ruan').attackRange, NPC_COMBAT.attackRange);
  assert.equal(fighterReach('ruan', 'ranged').attackRange, FIGHT_STYLES.ranged.attackRange);
  assert.equal(fighterReach('ruan', 'ranged').engageRadius, FIGHT_STYLES.ranged.engageRadius);
  assert.equal(fighterReach('ruan').engageRadius, NPC_COMBAT.engageRadius);
  for (const style of Object.keys(FIGHT_STYLES)) {
    const r = fighterReach('teon', style);
    assert.ok(r.hitRange >= r.attackRange, `${style}: 닿는 거리가 공격을 시작하는 거리보다 짧다`);
    assert.ok(r.engageRadius >= r.attackRange, `${style}: 노리는 거리 안에서 공격할 수 있어야 한다`);
    assert.ok(r.attackMs >= r.attackWindupMs && r.attackCooldownMs >= r.attackMs, style);
  }
});

test('긴 무기: 공격할 수 있어도 너무 붙으면 적을 본 채 물러서다가, backstepMs가 지나도 붙어 있으면 친다', async () => {
  const { FIGHT_STYLES } = await import('../src/config.ts');
  const fighter = new NpcFighter('joan');
  const close = { ...target, x: 60 };
  const back = fighter.step(0, position, [close], clear);
  assert.equal(back.pose, 'guard');
  assert.equal(back.backstep, true);
  assert.ok(back.moveX < 0 && back.moveScale === FIGHT_STYLES.polearm.backstepScale);
  assert.ok(fighter.facingX > 0, '물러서도 적 쪽을 본다');
  assert.equal(fighter.step(FIGHT_STYLES.polearm.backstepMs, position, [close], clear).pose, 'attack');
  // 사거리 끝(keepAway 밖, attackRange 안)이면 바로 친다.
  assert.equal(new NpcFighter('joan').step(0, position, [{ ...target, x: 130 }], clear).pose, 'attack');
});

test('원거리: 멀리서 쏘고 화살은 거리만큼 늦게 닿으며, 쏠 수 없을 때 붙으면 뒷걸음질하고 막지 않는다', async () => {
  const { FIGHT_STYLES } = await import('../src/config.ts');
  const { shotTravelMs } = await import('../src/entities/npcCombat.ts');
  const style = FIGHT_STYLES.ranged;
  const far = { ...target, x: 300 };
  const fighter = new NpcFighter('teon', 'ranged');
  assert.equal(fighter.step(0, position, [far], clear).pose, 'attack');
  const fired = fighter.step(style.attackWindupMs, position, [far], clear);
  assert.equal(fired.strike, undefined);
  assert.deepEqual(fired.shot, { id: 1, travelMs: shotTravelMs(300, style.shotSpeed) });
  assert.equal(shotTravelMs(style.shotSpeed, style.shotSpeed), 1000);
  // 쿨타임 동안 적이 붙으면 물러선다.
  const close = { ...target, x: 100, attacking: true };
  const back = fighter.step(style.attackMs, position, [close], clear);
  assert.equal(back.backstep, true);
  assert.ok(back.moveX < 0);
  // 막기가 없으니 정면 공격도 그대로 맞는다.
  assert.equal(fighter.hit(style.attackMs + 10, position, close, 10), 'hit');
  // 노리는 거리는 근접보다 넓다.
  assert.equal(new NpcFighter('teon').step(0, position, [{ ...target, x: 400 }], clear).moveX, 0);
  assert.equal(new NpcFighter('teon', 'ranged').step(0, position, [{ ...target, x: 400 }], clear).moveX, 1);
});

test('보조: 싸움 중에만 축복을 걸고(주인공 먼저, 이미 받은 사람은 건너뜀), 쿨타임 동안은 원거리처럼 쏜다', async () => {
  const { FIGHT_STYLES } = await import('../src/config.ts');
  const bless = FIGHT_STYLES.support.bless;
  const allies = [
    { id: 1, x: 60, y: 0, alive: true, blessed: false },
    { id: 0, x: 200, y: 0, alive: true, blessed: false },
    { id: 2, x: 900, y: 0, alive: true, blessed: false },
  ];
  const far = { ...target, x: 280 };
  // 노릴 적이 없으면 기도하지 않는다.
  assert.equal(new NpcFighter('teon', 'support').step(0, position, [], clear, allies).pose, 'guard');
  const fighter = new NpcFighter('teon', 'support');
  assert.equal(fighter.step(0, position, [far], clear, allies).pose, 'attack');
  assert.equal(fighter.step(bless.windupMs - 1, position, [far], clear, allies).bless, undefined);
  assert.equal(fighter.step(bless.windupMs, position, [far], clear, allies).bless, 0, '가까운 사람보다 주인공을 먼저');
  const afterPray = Math.max(bless.windupMs, FIGHT_STYLES.support.attackMs);
  // 축복 쿨타임 동안은 화살을 쏜다.
  assert.equal(fighter.step(afterPray, position, [far], clear, allies).pose, 'attack');
  assert.ok(fighter.step(afterPray + FIGHT_STYLES.support.attackWindupMs, position, [far], clear, allies).shot);
  // 주인공이 이미 축복을 받고 있으면 다음 사람에게, 모두 받고 있으면 기도하지 않는다.
  const next = new NpcFighter('teon', 'support');
  next.step(0, position, [far], clear, allies.map(a => ({ ...a, blessed: a.id === 0 })));
  assert.equal(next.step(bless.windupMs, position, [far], clear, allies).bless, 1);
  const none = new NpcFighter('teon', 'support');
  assert.notEqual(none.step(0, position, [far], clear, allies.map(a => ({ ...a, blessed: true }))).bless, 0);
  assert.equal(none.step(bless.windupMs, position, [far], clear, allies).bless, undefined);
});

test('축복: 정해진 시간 동안 주는 피해 +10%, 받는 피해 -10%이고 체력은 채우지 않으며, 기도 중에 맞으면 취소된다', async () => {
  const { FIGHT_STYLES } = await import('../src/config.ts');
  const { blessDamageScale, blessedTaken, BLESS_DURATION_MS } = await import('../src/entities/npcCombat.ts');
  const bless = FIGHT_STYLES.support.bless;
  assert.equal(bless.damageScale, 1.1);
  assert.equal(bless.takenScale, 0.9);
  assert.ok(!('heal' in FIGHT_STYLES.support), '보조는 체력을 채우지 않는다');
  assert.equal(blessDamageScale(true), 1.1);
  assert.equal(blessDamageScale(false), 1);
  assert.equal(blessedTaken(20, true), 18);
  assert.equal(blessedTaken(20, false), 20);
  assert.equal(blessedTaken(1, true), 1);

  const soldier = new NpcFighter('soldier');
  soldier.receiveBlessing(1000);
  assert.equal(soldier.blessed(1000 + BLESS_DURATION_MS - 1), true);
  assert.equal(soldier.blessed(1000 + BLESS_DURATION_MS), false);
  soldier.hit(1100, position, { x: -90, y: 0 }, 20);
  assert.equal(soldier.hp, NPC_COMBAT.profiles.soldier.hp - 18);

  const praying = new NpcFighter('soldier', 'support');
  const ally = [{ id: 0, x: 50, y: 0, alive: true, blessed: false }];
  praying.step(0, position, [{ ...target, x: 280 }], clear, ally);
  praying.hit(100, position, target, 5);
  assert.equal(praying.step(5000, position, [{ ...target, x: 280 }], clear, ally).bless, undefined);
});

test('카야(원거리)는 쉴 차례마다 덫을 적의 발치에 놓고, 연사는 쉴 차례가 끝난 화살에만 붙는다', async () => {
  const { fighterSkills, insideTrap } = await import('../src/entities/npcCombat.ts');
  const { volley, trap } = fighterSkills('kaya');
  assert.ok(volley && trap, '카야만의 기술 둘');
  assert.deepEqual(fighterSkills('joan'), { volley: undefined, trap: undefined, shove: undefined, taunt: undefined, intercept: undefined, cleanse: undefined, ward: undefined, dash: undefined, hook: undefined }, '조안은 고유 기술이 없다');
  const kaya = new NpcFighter('kaya');
  const foe = { id: 7, x: 240, y: 0, alive: true, attacking: false };
  const traps = [], volleys = [], shots = [];
  for (let now = 0; now <= 30000; now += 50) {
    const plan = kaya.step(now, position, [foe], clear);
    if (plan.trap) traps.push({ now, ...plan.trap });
    if (plan.shot) { shots.push(now); if (plan.shot.volley) volleys.push({ now, ...plan.shot.volley }); }
  }
  assert.ok(traps.length >= 3, `덫 ${traps.length}`);
  for (const t of traps) assert.deepEqual({ x: t.x, y: t.y }, { x: foe.x, y: foe.y }, '덫은 노린 적의 발치');
  for (let i = 1; i < traps.length; i++) assert.ok(traps[i].now - traps[i - 1].now >= trap.cooldownMs, '덫은 쉴 차례를 지킨다');
  assert.ok(volleys.length >= 3 && shots.length > volleys.length, '연사가 아닌 보통 화살도 쏜다');
  for (const v of volleys) assert.deepEqual({ shots: v.shots, gapMs: v.gapMs }, { shots: volley.shots, gapMs: volley.gapMs });
  for (let i = 1; i < volleys.length; i++) assert.ok(volleys[i].now - volleys[i - 1].now >= volley.cooldownMs, '연사는 쉴 차례를 지킨다');

  // 덫 거리 밖의 적에게는 덫을 놓지 않고 화살만 쏜다.
  const far = new NpcFighter('kaya');
  const distant = { ...foe, x: trap.range + 60 };
  let farTraps = 0, farShots = 0;
  for (let now = 0; now <= 12000; now += 50) {
    const plan = far.step(now, position, [distant], clear);
    if (plan.trap) farTraps++;
    if (plan.shot) farShots++;
  }
  assert.equal(farTraps, 0);
  assert.ok(farShots > 0, '멀리서도 쏜다');

  assert.equal(insideTrap({ x: 0, y: 0 }, trap, trap.radiusX - 1, 0), true);
  assert.equal(insideTrap({ x: 0, y: 0 }, trap, 0, trap.radiusY + 1), false, '덫은 바닥 타원');
});

test('미렐은 치지도 쏘지도 않고, 붙으면 물러서기만 한다', async () => {
  const { isPacifist, fighterSkills } = await import('../src/entities/npcCombat.ts');
  assert.equal(isPacifist('mirel'), true);
  assert.equal(isPacifist('joan'), false);
  const { cleanse, ward } = fighterSkills('mirel');
  assert.ok(cleanse && ward, '미렐만의 기술 둘');
  const mirel = new NpcFighter('mirel');
  const foe = { id: 3, x: 120, y: 0, alive: true, attacking: false };
  let backstep = false;
  for (let now = 0; now <= 20000; now += 50) {
    const plan = mirel.step(now, position, [foe], clear, []);
    assert.equal(plan.strike, undefined);
    assert.equal(plan.shot, undefined);
    assert.equal(plan.shove, undefined);
    assert.ok(plan.moveX <= 0, '적에게 다가가지 않는다');
    if (plan.backstep) backstep = true;
  }
  assert.ok(backstep, '가까운 적에게서 물러선다');
});

test('흰 꽃 정화: 적이 없어도 둔화·반점이 걸린 동료를 기도 끝에 씻고, 쉴 차례를 지킨다', async () => {
  const { fighterSkills } = await import('../src/entities/npcCombat.ts');
  const { cleanse } = fighterSkills('mirel');
  const mirel = new NpcFighter('mirel');
  const hero = { id: 0, x: 200, y: 0, alive: true, blessed: false, afflicted: true, warded: true };
  const cleansed = [];
  for (let now = 0; now <= cleanse.cooldownMs * 2 + 1000; now += 20) {
    const plan = mirel.step(now, position, [], clear, [hero]);
    if (plan.cleanse !== undefined) cleansed.push({ now, id: plan.cleanse });
  }
  assert.ok(cleansed.length >= 2, `정화 ${cleansed.length}`);
  assert.equal(cleansed[0].id, 0);
  assert.ok(cleansed[0].now >= cleanse.windupMs, '기도가 끝나야 씻긴다');
  for (let i = 1; i < cleansed.length; i++) assert.ok(cleansed[i].now - cleansed[i - 1].now >= cleanse.cooldownMs);
  // 아무것도 걸리지 않았으면 정화하지 않는다
  const idle = new NpcFighter('mirel');
  for (let now = 0; now <= 5000; now += 20) assert.equal(idle.step(now, position, [], clear, [{ ...hero, afflicted: false }]).cleanse, undefined);
});

test('생명의 장막: 싸움 중에 주인공에게만 걸고, 건 뒤에는 고갈로 exhaustMs 동안 아무것도 못 한다', async () => {
  const { fighterSkills } = await import('../src/entities/npcCombat.ts');
  const { ward } = fighterSkills('mirel');
  const foe = { id: 3, x: 500, y: 0, alive: true, attacking: false };
  // 적이 없으면 걸지 않는다
  const calm = new NpcFighter('mirel');
  for (let now = 0; now <= 3000; now += 20) assert.equal(calm.step(now, position, [], clear, [{ id: 0, x: 100, y: 0, alive: true, blessed: false }]).ward, undefined);
  // 주인공이 아닌 동료에게는 걸지 않는다
  const other = new NpcFighter('mirel');
  for (let now = 0; now <= 3000; now += 20) assert.equal(other.step(now, position, [foe], clear, [{ id: 1, x: 100, y: 0, alive: true, blessed: false }]).ward, undefined);
  const mirel = new NpcFighter('mirel');
  const hero = { id: 0, x: 100, y: 0, alive: true, blessed: false };
  let wardAt;
  for (let now = 0; now <= 3000 && wardAt === undefined; now += 20) {
    if (mirel.step(now, position, [foe], clear, [hero]).ward === 0) wardAt = now;
  }
  assert.ok(wardAt !== undefined && wardAt >= ward.windupMs, `장막 ${wardAt}`);
  assert.equal(mirel.exhausted(wardAt + ward.exhaustMs - 1), true);
  assert.equal(mirel.exhausted(wardAt + ward.exhaustMs), false);
  const tired = mirel.step(wardAt + 100, position, [{ ...foe, x: 60 }], clear, [{ ...hero, afflicted: true }]);
  assert.equal(tired.cleanse, undefined);
  assert.equal(tired.moveX, 0, '고갈 중에는 물러서지도 못한다');
  // 이미 장막이 있으면 다시 걸지 않는다
  const again = new NpcFighter('mirel');
  for (let now = 0; now <= 3000; now += 20) assert.equal(again.step(now, position, [foe], clear, [{ ...hero, warded: true }]).ward, undefined);
});

test('미렐의 기도는 맞으면 끊기고, 끊긴 장막은 고갈을 남기지 않는다', () => {
  const mirel = new NpcFighter('mirel');
  const foe = { id: 3, x: 500, y: 0, alive: true, attacking: false };
  const hero = { id: 0, x: 100, y: 0, alive: true, blessed: false };
  mirel.step(0, position, [foe], clear, [hero]);
  mirel.hit(100, position, foe, 5);
  for (let now = 120; now <= 1500; now += 20) assert.equal(mirel.step(now, position, [foe], clear, [hero]).ward, undefined);
  assert.equal(mirel.exhausted(1500), false);
});

test('이리스의 자세: 갈고리는 준비, 던지기, 당기기로 이어지고, 가까운 적에게는 찌르기로 돌아간다', () => {
  const { hook } = NPC_COMBAT.profiles.iris;
  const iris = new NpcFighter('iris'), start = 100, land = start + hook.windupMs;
  const at = (now, x) => { iris.step(now, { x: 0, y: 0 }, [{ id: 1, alive: true, attacking: false, x, y: 0 }], () => true); return iris.attackMoment(now); };
  assert.deepEqual(at(start, 300), { skill: 'hook', phase: 'ready' });
  assert.deepEqual(at(land - 100, 300), { skill: 'hook', phase: 'cast' });
  assert.deepEqual(at(land, 300), { skill: 'hook', phase: 'done' });
  assert.deepEqual(at(land + 2000, 60), { skill: 'strike', phase: 'ready' });
});
