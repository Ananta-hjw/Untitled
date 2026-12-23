import test from 'node:test';
import assert from 'node:assert/strict';
import { OverlayStack, overlay } from '../src/scenes/game/OverlayStack.ts';
import { CombatGuide } from '../src/scenes/game/systems/CombatGuide.ts';
import { GUIDE_SAVE_KEY, LESSONS } from '../src/story/tutorial.ts';

const INPUT = { step: 16, escape: true, map: false, quest: false, talk: () => false, confirm: () => false, enter: () => false };

test('창 목록: 앞의 열린 창 하나만 입력과 뒤로 가기를 받고, 아직 없는 창은 닫힌 것으로 본다', () => {
  const log = [];
  const panels = { map: undefined, bag: { isOpen: false } };
  const stack = new OverlayStack([
    overlay(() => panels.map, () => log.push('지도'), () => log.push('지도 뒤로')),
    overlay(() => panels.bag, (bag, input) => { log.push('가방'); if (input.escape) bag.isOpen = false; }, () => log.push('가방 뒤로')),
  ]);
  assert.equal(stack.isOpen, false);
  assert.equal(stack.update(INPUT), false);
  assert.equal(stack.back(), false);
  panels.bag.isOpen = true;
  panels.map = { isOpen: true };
  assert.equal(stack.back(), true);
  panels.map.isOpen = false;
  assert.equal(stack.update(INPUT), true);
  assert.equal(stack.isOpen, false, 'Esc로 닫혔다');
  assert.deepEqual(log, ['지도 뒤로', '가방']);
});

function guideHost(quests, o = {}) {
  const saved = new Map();
  const log = [];
  return {
    log, saved, quests, quiet: true, menuOpen: false, look: 'right', swinging: undefined, blocking: false, flaskEmpty: true,
    storage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    card: { open: guide => log.push(['card', guide.id]), highlight: at => log.push(['highlight', !!at]) },
    range: { open: hint => log.push(['range', hint.id]), practice: (shape, _x, _y, _f, strength) => log.push(['practice', shape, strength]) },
    hero: { x: 0, y: 0, hp: 100, maxHp: 100, alive: true },
    button: () => ({ visible: true, center: { x: 1, y: 1 }, size: 40 }),
    refillFlask: () => log.push(['refill']), refreshHud: () => {}, fillResonance: () => log.push(['resonance']),
    clearInput: () => log.push(['clear']), resume: () => {}, ...o,
  };
}
const at = id => {
  const { quest, step } = LESSONS.find(lesson => lesson.id === id);
  return { [quest]: { status: 'active', count: 0, step } };
};

test('전투 가이드: 안내는 한 번만 뜨고, 저장을 다시 읽어도 뜨지 않는다', () => {
  const host = guideHost(at('dodge'));
  const guide = new CombatGuide(host);
  assert.equal(guide.showIfNew(), true);
  assert.deepEqual(host.log, [['clear'], ['card', 'dodge']]);
  assert.equal(guide.showIfNew(), false);
  assert.equal(new CombatGuide(host).showIfNew(), false);
  host.saved.delete(GUIDE_SAVE_KEY);
  guide.reload();
  assert.equal(guide.showIfNew(), true);
});

test('다른 창이나 연출이 있으면 안내를 미루고 버튼도 반짝이지 않는다', () => {
  const host = guideHost(at('dodge'), { quiet: false });
  const guide = new CombatGuide(host);
  assert.equal(guide.showIfNew(), false);
  guide.highlight(0);
  assert.deepEqual(host.log[0], ['highlight', false]);
  host.quiet = true;
  guide.highlight(0);
  assert.deepEqual(host.log[2], ['highlight', true]);
});

test('물약 수련은 다친 몸과 채운 병으로, 한 번만 맞춰 시작한다', () => {
  const host = guideHost(at('potion'));
  const guide = new CombatGuide(host);
  guide.prepare();
  assert.equal(host.hero.hp, 70);
  host.hero.hp = 100;
  guide.prepare();
  assert.equal(host.hero.hp, 100);
  assert.equal(host.log.filter(([name]) => name === 'refill').length, 1);
});

test('특별한 싸움의 안내도 한 번만 뜬다', () => {
  const host = guideHost({});
  const guide = new CombatGuide(host);
  assert.equal(guide.showFight('mist-holdout'), true);
  assert.equal(guide.showFight('mist-holdout'), false);
  host.menuOpen = true;
  assert.equal(guide.showFight('hagel-trial'), false);
});
