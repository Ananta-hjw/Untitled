import assert from 'node:assert/strict';
import test from 'node:test';
import { shadeFor, storyProps, SHADE_FILL } from '../src/story/storyShade.ts';
import { QUESTS } from '../src/story/quests.ts';

// 퀘스트 목록에서 id 앞의 모든 퀘스트를 끝낸 상태
const doneBefore = (id) => {
  const state = {};
  for (const q of QUESTS) {
    if (q.id === id) break;
    state[q.id] = { status: 'done', count: 0 };
  }
  return state;
};
const at = (id, step, extra = {}) => ({ ...doneBefore(id), [id]: { status: 'active', count: 0, step }, ...extra });

test('처음에는 그늘이 없다', () => {
  assert.equal(shadeFor({}, 'village', false), undefined);
});

test('습격의 밤: 바깥은 깊은 그늘, 실내는 은은한 그늘', () => {
  const raid = at('village-raid', 0);
  assert.equal(shadeFor(raid, 'village', false), 'raid');
  assert.equal(shadeFor(raid, 'in-inn', true), 'raid-indoor');
  assert.ok(SHADE_FILL.raid.alpha > SHADE_FILL['raid-indoor'].alpha);
});

test('나루의 밤: 나루와 여관 안만 어둡고, 다른 맵은 그대로', () => {
  const night = at('night-bell', 1);
  assert.equal(shadeFor(night, 'ferry-village', false), 'ferry-night');
  assert.equal(shadeFor(night, 'in-ferry-inn', true), 'ferry-night-indoor');
  assert.equal(shadeFor(night, 'in-ferry-marta-smithy', true), undefined);
  assert.equal(shadeFor(at('night-bell', 0), 'ferry-village', false), undefined);
});

test('해 질 녘: 두 개의 종소리 동안 나루 바깥만, 실내는 아니다', () => {
  const dusk = at('two-bells', 1);
  assert.equal(shadeFor(dusk, 'ferry-village', false), 'dusk');
  assert.equal(shadeFor(dusk, 'in-ferry-inn', true), undefined);
  assert.equal(shadeFor(dusk, 'east-pass', false), undefined);
});

test('이야기 소품: 창고의 종은 천을 덮었다가 걷히고, 밀랍 자루는 단계 3까지만', () => {
  const arts = (state, map) => storyProps(state, map).map(p => p.art);
  assert.deepEqual(arts(at('missing-bronze', 1), 'in-ferry-morgan-warehouse'), ['bell-covered', 'wax', 'ledger']);
  assert.deepEqual(arts(at('missing-bronze', 3), 'in-ferry-morgan-warehouse'), ['bell-bare', 'wax', 'ledger']);
  assert.deepEqual(arts(at('missing-bronze', 4), 'in-ferry-morgan-warehouse'), ['bell-bare', 'ledger']);
  assert.deepEqual(arts(at('missing-bronze', 1), 'ferry-village'), []);
  assert.deepEqual(arts(at('bell-tongue', 4), 'reed-swamp'), ['clapper-mud']);
  assert.deepEqual(arts(at('bell-tongue', 3), 'reed-swamp'), []);
  assert.deepEqual(arts(at('rising-boat', 1), 'ferry-village'), ['fisher-reunion']);
  const ledger = storyProps(at('missing-bronze', 1), 'in-ferry-morgan-warehouse').find(p => p.art === 'ledger');
  assert.equal(ledger.depth, ledger.y + 8 + 40);
});
