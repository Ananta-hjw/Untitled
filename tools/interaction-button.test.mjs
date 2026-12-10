import assert from 'node:assert/strict';
import test from 'node:test';
import { interactionButton } from '../src/world/interactionButton.ts';
import { FOREST_BRIDGE_LEVER } from '../src/world/rowenShortcut.ts';
import { PASS_LADDER_BOTTOM, PASS_LADDER_TOP } from '../src/world/eastPass.ts';
import { FERRY_GATE_LATCH, SWAMP_DECK_WINCH } from '../src/world/ferrySwampShortcuts.ts';
import { SHRINE_BELL_ID, SIA_APPARITION_ID } from '../src/story/talkPlan.ts';
import { HOME_BED_SPOT, CLINIC_BED_SPOT } from '../src/story/restPoints.ts';

const spot = (id, extra = {}) => ({ id, x: 0, y: 0, radius: 100, markerHeight: 100, ...extra });
const ctx = { quests: {}, ladderDown: false };
const pick = b => [b.action, b.label, b.marker, b.badge, b.use];

test('사람에게는 대화, 침대에는 쉬기·치료받기', () => {
  assert.deepEqual(pick(interactionButton(spot('npc-ruan'), ctx)), ['talk', '대화', '···', 'talk', 'talk']);
  assert.deepEqual(pick(interactionButton(HOME_BED_SPOT, ctx)), ['rest', '쉬기', '···', 'talk', 'talk']);
  assert.deepEqual(pick(interactionButton(CLINIC_BED_SPOT, ctx)), ['heal', '치료받기', '···', 'talk', 'talk']);
});

test('문: 건물로는 들어가기, 바깥으로는 나가기, 배는 배 타기', () => {
  const door = spot('door-inn', { enter: { to: 'in-inn', at: { x: 0, y: 0 }, label: '여관' } });
  assert.deepEqual(pick(interactionButton(door, ctx)), ['enter', '들어가기', '▲ 여관', 'enter', 'door']);
  const out = spot('exit-inn', { enter: { to: 'village', at: { x: 0, y: 0 }, label: '광장' } });
  assert.deepEqual(pick(interactionButton(out, ctx)), ['exit', '나가기', '▼ 나가기', 'exit', 'door']);
  const boat = spot('boat', { enter: { to: 'mist-island', at: { x: 0, y: 0 }, label: '안개섬', boat: true } });
  assert.deepEqual(pick(interactionButton(boat, ctx)), ['enter', '배 타기', '▲ 안개섬', 'enter', 'door']);
});

test('살펴보기: 조사 지점, 금 간 벽 같은 살펴볼 자리, 안개섬 종과 환영', () => {
  assert.deepEqual(pick(interactionButton(spot('story-moth-nest'), ctx)), ['inspect', '살펴보기', '···', 'talk', 'talk']);
  const wall = spot('cracked', { inspect: { label: '금 간 벽', text: '...' } });
  assert.deepEqual(pick(interactionButton(wall, ctx)), ['inspect', '살펴보기', '금 간 벽', 'talk', 'inspect']);
  assert.equal(interactionButton(spot(SHRINE_BELL_ID), ctx).label, '종 울리기');
  assert.equal(interactionButton(spot(SIA_APPARITION_ID), ctx).action, 'inspect');
});

test('지름길: 다리·사다리·창고 뒷문·데크', () => {
  assert.deepEqual(pick(interactionButton(FOREST_BRIDGE_LEVER, ctx)), ['inspect', '다리 내리기', '통나무 다리', 'talk', 'bridge']);
  assert.equal(interactionButton(PASS_LADDER_TOP, ctx).label, '사다리 내리기');
  assert.deepEqual(pick(interactionButton(PASS_LADDER_TOP, { ...ctx, ladderDown: true })), ['inspect', '내려가기', '쉼터 사다리', 'talk', 'ladder-top']);
  assert.deepEqual(pick(interactionButton(PASS_LADDER_BOTTOM, { ...ctx, ladderDown: true })), ['inspect', '올라가기', '쉼터 사다리', 'talk', 'ladder-bottom']);
  assert.deepEqual(pick(interactionButton(FERRY_GATE_LATCH, ctx)), ['inspect', '살펴보기', '창고 뒷문', 'talk', 'swamp-shortcut']);
  assert.deepEqual(pick(interactionButton(SWAMP_DECK_WINCH, ctx)), ['inspect', '데크 내리기', '나무 데크', 'talk', 'swamp-shortcut']);
});
