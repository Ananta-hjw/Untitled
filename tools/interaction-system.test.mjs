import assert from 'node:assert/strict';
import test from 'node:test';
import { InteractionSystem } from '../src/scenes/game/systems/InteractionSystem.ts';
import { doorLock } from '../src/world/interactionButton.ts';
import { FOREST_BRIDGE_LEVER } from '../src/world/rowenShortcut.ts';

const spot = (id, x = 0, extra = {}) => ({ id, x, y: 0, radius: 110, markerHeight: 100, ...extra });

function makeHost(over = {}) {
  const log = [];
  const host = {
    opening: false, quests: {}, mapId: 'village', ladderDown: false,
    hero: { x: 0, y: 0, alive: true, isAttacking: false },
    dodging: false, bound: false, combat: false,
    inCombat() { return this.combat; },
    interactables: [], combatSpot: undefined, people: [],
    press: false, talk: false,
    showButton: (v) => log.push(['button', v]),
    setPrimary: (a, l) => log.push(['primary', a, l]),
    hideMarker: () => log.push(['hide']),
    showMarker: (t, text, badge) => log.push(['marker', t.id, text, badge]),
    talkPressed() { const t = this.talk; this.talk = false; return t; },
    takePress() { const p = this.press; this.press = false; return p; },
    lowerBridge: () => log.push(['bridge']),
    openSwampShortcut: (t) => log.push(['swamp', t.id]),
    usePassLadder: (top) => log.push(['ladder', top]),
    openDialogue: (t) => log.push(['talk', t.id]),
    callout: (text) => log.push(['callout', text]),
    pick: (choices) => log.push(['pick', choices.map(c => c.label)]),
    showLocked: (lines) => log.push(['locked', lines.length]),
    travelTo: (to) => log.push(['travel', to]),
    ...over,
  };
  return { host, log, system: new InteractionSystem(host) };
}

const person = (id, name, x) => {
  const p = { spot: spot(id, x), def: { name }, focus: 'none', setTalkFocus(f) { p.focus = f; } };
  return p;
};

test('대상이 없으면 공격 버튼, 누른 대화 키는 버린다', () => {
  const { host, log, system } = makeHost({ talk: true });
  system.update();
  assert.deepEqual(log, [['button', true], ['primary', 'attack', '공격'], ['hide']]);
  assert.equal(host.talk, false);
});

test('오프닝 중에는 버튼을 숨긴다', () => {
  const { log, system } = makeHost({ opening: true, interactables: [spot('npc-ruan')] });
  system.update();
  assert.deepEqual(log, [['button', false], ['hide']]);
});

test('사람 앞: 대화 버튼과 표시, 누르면 대화', () => {
  const { host, log, system } = makeHost({ interactables: [spot('npc-ruan')] });
  system.update();
  assert.deepEqual(log.slice(1), [['primary', 'talk', '대화'], ['marker', 'npc-ruan', '···', 'talk']]);
  host.press = true;
  system.update();
  assert.deepEqual(log.at(-1), ['talk', 'npc-ruan']);
});

test('싸우는 중에는 닿지 않고, 싸우는 중에도 닿는 자리만 고른다', () => {
  const bell = spot('fog-shrine-bell');
  const { host, log, system } = makeHost({ combat: true, interactables: [spot('npc-ruan'), bell] });
  system.update();
  assert.deepEqual(log.at(-1), ['hide']);
  host.combatSpot = bell;
  host.talk = true;
  system.update();
  assert.deepEqual(log.slice(-3), [['primary', 'inspect', '종 울리기'], ['marker', 'fog-shrine-bell', '···', 'talk'], ['talk', 'fog-shrine-bell']]);
});

test('모여 있는 사람: 가리킨 사람만 밝히고, 누르면 누구와 이야기할지 고른다', () => {
  const a = person('npc-ruan', '루안', 0), b = person('npc-teon', '테온', 60);
  const { host, log, system } = makeHost({ interactables: [a.spot, b.spot], people: [a, b] });
  system.update();
  assert.equal(a.focus, 'target');
  assert.equal(b.focus, 'other');
  host.press = true;
  system.update();
  assert.deepEqual(log.at(-1), ['pick', ['루안', '테온']]);
  host.hero = { ...host.hero, x: 2000 };
  system.update();
  assert.equal(a.focus, 'none');
  assert.equal(b.focus, 'none');
});

test('지름길과 살펴보기 자리', () => {
  const { host, log, system } = makeHost({ interactables: [FOREST_BRIDGE_LEVER], hero: { x: FOREST_BRIDGE_LEVER.x, y: FOREST_BRIDGE_LEVER.y, alive: true, isAttacking: false } });
  host.press = true;
  system.update();
  assert.deepEqual(log.at(-1), ['bridge']);
  const crack = spot('crack', 0, { inspect: { label: '금 간 벽', text: '벽에 금이 가 있다' } });
  const other = makeHost({ interactables: [crack], talk: true });
  other.system.update();
  assert.deepEqual(other.log.at(-1), ['callout', '벽에 금이 가 있다']);
});

test('문: 열려 있으면 그 맵으로, 잠겼으면 까닭을 보인다', () => {
  const door = spot('door-inn', 0, { enter: { to: 'in-inn', at: { x: 1, y: 2 }, label: '여관' } });
  const { host, log, system } = makeHost({ interactables: [door], press: true });
  system.update();
  assert.deepEqual(log.at(-1), ['travel', 'in-inn']);
  assert.equal(system.doorTarget(), door);
  host.combat = true;
  assert.equal(system.doorTarget(), undefined);

  const night = { 'night-bell': { status: 'active', count: 0, step: 1 } };
  const ferry = makeHost({ mapId: 'ferry-village', quests: night });
  ferry.system.enterDoor(spot('door-ferry-inn', 0, { enter: { to: 'in-ferry-inn', at: { x: 0, y: 0 }, label: '여관' } }));
  assert.deepEqual(ferry.log.at(-1), ['callout', '한밤중이다. 강가의 종소리부터 확인하자']);
  assert.equal(doorLock(night, 'village', 'in-inn'), undefined);
  assert.equal(doorLock({}, 'ferry-village', 'in-ferry-inn'), undefined);
});
