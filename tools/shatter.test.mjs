import assert from 'node:assert/strict';
import test from 'node:test';
import { SHATTER, ShatterSwing, insideShatter, reachesBreakable, shatterCenter, shatterDamage } from '../src/combat/shatter.ts';
import { SKILLS } from '../src/entities/skills.ts';
import { QUESTS, recordEvent } from '../src/story/quests.ts';
import { chapterFourSpots, rockfallStands } from '../src/story/chapterFour.ts';
import { inspectScenes } from '../src/story/talkScenes.ts';
import { interactionButton, NEEDS_SHATTER_HINT } from '../src/world/interactionButton.ts';
import { PRACTICE_BARRICADE, REFUGEE_CAMP, ROCKFALL_FOOTPRINT, ROCKFALL_ROCKS } from '../src/world/refugeeCamp.ts';

test('파쇄 일격은 모았다가 한 번 내려치고, 대기 시간은 내려친 순간부터 센다', () => {
  const swing = new ShatterSwing();
  assert.equal(swing.start(1000, { x: 3, y: 0 }), true);
  assert.deepEqual(swing.dir, { x: 1, y: 0 }, '방향은 길이 1로 맞춘다');
  assert.equal(swing.start(1001, { x: 1, y: 0 }), false, '쓰는 중에는 다시 시작하지 않는다');
  assert.equal(swing.charging, true);
  assert.equal(swing.step(1000 + SHATTER.chargeMs - 1), undefined);
  assert.equal(swing.step(1000 + SHATTER.chargeMs), 'strike');
  assert.equal(swing.step(1000 + SHATTER.chargeMs + 5), undefined, '내려치기는 한 번뿐');
  assert.equal(swing.charging, false);
  assert.equal(swing.step(1000 + SHATTER.chargeMs + SHATTER.recoverMs), 'end');
  assert.equal(swing.active, false);
  const readyAt = 1000 + SHATTER.chargeMs + SHATTER.cooldownMs;
  assert.equal(swing.ready(readyAt - 1), false);
  assert.equal(swing.cooldownLeft(readyAt - 1000), 1000);
  assert.equal(swing.ready(readyAt), true);
});

test('모으다 맞아 끊기면 대기 없이 바로 다시 쓸 수 있다', () => {
  const swing = new ShatterSwing();
  swing.start(0, { x: 0, y: 1 });
  swing.step(200);
  swing.cancel();
  assert.equal(swing.active, false);
  assert.equal(swing.ready(201), true);
  assert.equal(swing.step(SHATTER.chargeMs + 10), undefined, '끊긴 기술은 내려치지 않는다');
});

test('내려치는 자리는 바라보는 쪽 앞의 바닥 타원이다', () => {
  const hero = { x: 1000, y: 1000 };
  const right = shatterCenter(hero, { x: 1, y: 0 });
  assert.deepEqual(right, { x: 1000 + SHATTER.forward, y: 1000 });
  assert.ok(insideShatter(right, right.x + SHATTER.rx - 1, right.y));
  assert.ok(!insideShatter(right, right.x, right.y + SHATTER.ry + 1));
  assert.ok(!insideShatter(right, hero.x - 80, hero.y), '등 뒤는 치지 않는다');
  const down = shatterCenter(hero, { x: 0, y: 1 });
  assert.ok(down.y > hero.y && down.y - hero.y < SHATTER.forward, '아래쪽은 바닥 원근만큼 줄인다');
});

test('피해는 주인공 최대 피해 × max(최소 3.0배, 흡수 단수×2.0배)이고 기절 게이지 -1, 깰 자리는 닿는 거리 안에서만 깬다', () => {
  assert.equal(SHATTER.damageScale, 3.6);
  assert.equal(SHATTER.tierMult, 2.4);
  assert.equal(SHATTER.staggerDamage, 1);
  assert.equal(shatterDamage(50), Math.round(50 * SHATTER.damageScale));
  assert.equal(shatterDamage(50, 1.2), Math.round(50 * SHATTER.damageScale * 1.2));
  assert.equal(shatterDamage(50, 1, 2.5), Math.round(50 * 2.5 * SHATTER.tierMult));
  assert.equal(shatterDamage(50, 1, 0.5), Math.round(50 * SHATTER.damageScale), '저단에서도 최소 배율 3.6을 보장한다');
  assert.equal(shatterDamage(0), 1);
  const center = { x: 0, y: 0 };
  assert.ok(reachesBreakable(center, { x: 100 + SHATTER.breakReach, y: 0, radius: 100 }));
  assert.ok(!reachesBreakable(center, { x: 101 + SHATTER.breakReach, y: 0, radius: 100 }));
});

test('파쇄 일격은 탐색 능력 shatter가 딸린 기술이고, 13장 「받침돌 하나」에서 브람에게 배운다', () => {
  assert.equal(SKILLS.shatter.name, '파쇄 일격');
  assert.equal(SKILLS.shatter.ability, 'shatter');
  assert.deepEqual(QUESTS.flatMap(q => (q.steps ?? []).filter(s => s.rewardSkill === 'shatter').map(s => `${q.id} ${s.npc}`)), ['keystone bram']);
});

test('바리케이드와 바위 더미는 평범한 살펴보기 자리이고, 바위 더미를 깨면 길이 열린 야영지로 다시 들어간다', () => {
  let state = { 'undying-garden': { status: 'done', count: 0 }, 'refugee-column': { status: 'active', count: 0, step: 12 } };
  const [barricade] = chapterFourSpots(state, 'refugee-camp');
  assert.equal(barricade.id, 'story-practice-barricade');
  assert.equal(barricade.needs, undefined);
  assert.notEqual(interactionButton(barricade, { quests: state, ladderDown: false }).use, 'needs-shatter', '살펴보기 버튼으로 바로 연다');
  assert.equal(rockfallStands(state), true);
  state = recordEvent(state, { type: 'inspect', spot: 'practice-barricade', map: 'refugee-camp' }).state;
  const [rockfall] = chapterFourSpots(state, 'refugee-camp');
  assert.equal(rockfall.id, 'story-camp-rockfall');
  assert.equal(rockfall.needs, undefined);
  assert.deepEqual(inspectScenes('camp-rockfall', undefined, state), [], '깨기 전에는 맵을 다시 열지 않는다');
  state = recordEvent(state, { type: 'inspect', spot: 'camp-rockfall', map: 'refugee-camp' }).state;
  assert.equal(rockfallStands(state), false, '깨고 나면 바위 더미가 길을 막지 않는다');
  assert.deepEqual(inspectScenes('camp-rockfall', undefined, state), [{ kind: 'reenter' }], '길이 열린 야영지로 다시 들어간다');
});

test('파쇄 일격으로 쳐야 하는 자리(needs)에서 살펴보기 버튼은 방법만 알린다 (나중에 배울 때를 위한 틀)', () => {
  const spot = { id: 'story-test-wall', x: PRACTICE_BARRICADE.x, y: PRACTICE_BARRICADE.y, radius: 120, markerHeight: 150, needs: 'shatter' };
  const button = interactionButton(spot, { quests: {}, ladderDown: false });
  assert.equal(button.use, 'needs-shatter');
  assert.equal(button.marker, '파쇄 일격으로');
  assert.ok(NEEDS_SHATTER_HINT.includes('파쇄'));
  const hero = { x: PRACTICE_BARRICADE.x - 150, y: PRACTICE_BARRICADE.y };
  assert.ok(reachesBreakable(shatterCenter(hero, { x: 1, y: 0 }), spot));
});

test('바위 더미는 맵 소품이 아니라 연출이 그리고 막는다 (깨면 사라진다)', () => {
  const frames = new Set(REFUGEE_CAMP.props.map(p => `${p.frame}@${p.x},${p.y}`));
  for (const rock of ROCKFALL_ROCKS) assert.ok(!frames.has(`${rock.frame}@${rock.x},${rock.y}`));
  assert.ok(!REFUGEE_CAMP.obstacles.some(o => o.x === ROCKFALL_FOOTPRINT.x && o.y === ROCKFALL_FOOTPRINT.y));
});

test('패링 직후 캔슬 파쇄(quickCancel)는 차지 시간을 40% 단축해 빠르게 내려친다', async () => {
  const { ShatterSwing } = await import('../src/combat/shatter.ts');
  const swing = new ShatterSwing();
  const expectedMs = Math.round(SHATTER.chargeMs * SHATTER.cancelChargeScale);
  assert.equal(swing.start(1000, { x: 1, y: 0 }, true), true);
  assert.equal(swing.isQuickCancel, true);
  assert.equal(swing.activeChargeMs, expectedMs);
  assert.equal(swing.step(1000 + expectedMs - 1), undefined);
  assert.equal(swing.step(1000 + expectedMs), 'strike');
  assert.equal(swing.canCancel(1000 + expectedMs + SHATTER.recoverMs * 0.5), true);
  assert.equal(swing.step(1000 + expectedMs + SHATTER.recoverMs), 'end');
});
