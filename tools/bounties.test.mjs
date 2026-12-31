// 12장 현상금 게시판 6종 규칙 (story/bounties.ts).
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOUNTIES, BOUNTY_ALL_REWARD, BOUNTY_BY_ID, EMPTY_BOUNTY_SAVE,
  acceptBounty, activeBountiesOnMap, availableBounties, bountyConditionMet,
  claimReadyBounties, claimedBountyCount, markBountyReady, parseBountySave, postedBounties, serializeBountySave,
} from '../src/story/bounties.ts';
import { ROSTER_QUEST, TOKEN_QUEST } from '../src/story/chapterTwelveSteps.ts';
import { MAPS, walkable } from '../src/world/maps.ts';

test('현상금 6종은 단계별로 열리고, 모든 스폰 좌표가 걸을 수 있는 땅에 있다', () => {
  assert.equal(BOUNTIES.length, 6);
  for (const b of BOUNTIES) {
    assert.ok(walkable(MAPS[b.map], b.at.x, b.at.y), `${b.id} @ ${b.map}`);
  }
  // 메인 1 단계 3(첫 현상금)에는 1번만 열리고 벽 밑 길에 자동 배치된다
  const firstStep = { [TOKEN_QUEST]: { status: 'active', count: 0, step: 3 } };
  assert.deepEqual(availableBounties(firstStep).map(b => b.id), ['wall-roller']);
  assert.deepEqual(activeBountiesOnMap(EMPTY_BOUNTY_SAVE, firstStep, 'plateau-foot').map(b => b.id), ['wall-roller']);

  // 메인 1 완료 뒤 1~4번 열림
  const afterMain1 = { [TOKEN_QUEST]: { status: 'done', count: 1, step: 4 } };
  assert.equal(availableBounties(afterMain1).length, 4);

  // 메인 2 완료 뒤 6종 전부 열림
  const afterMain2 = { ...afterMain1, [ROSTER_QUEST]: { status: 'done', count: 1, step: 5 } };
  assert.equal(availableBounties(afterMain2).length, 6);
});

test('현상금 6종의 특수 조건 판정이 정확하다', () => {
  const base = { stoneHits: 0, perfectParries: 0, chargeParries: 0, flasksUsed: 0, elapsedMs: 30_000 };
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['wall-roller'], base), true);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['cliff-plume'], base), true);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['cliff-plume'], { ...base, stoneHits: 1 }), false);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['ash-pack-alpha'], base), false);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['ash-pack-alpha'], { ...base, perfectParries: 1 }), true);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['gorge-ember-hound'], { ...base, elapsedMs: 90_000 }), true);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['gorge-ember-hound'], { ...base, elapsedMs: 90_001 }), false);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['camp-shell-brute'], base), false);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['camp-shell-brute'], { ...base, chargeParries: 1 }), true);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['camp-frost-stalker'], base), true);
  assert.equal(bountyConditionMet(BOUNTY_BY_ID['camp-frost-stalker'], { ...base, flasksUsed: 1 }), false);
});

test('여러 건을 동시에 수주하고 한 번에 보고할 수 있으며, 6건 모두 마치면 휘장을 준다', () => {
  let save = EMPTY_BOUNTY_SAVE;
  for (const b of BOUNTIES) save = acceptBounty(save, b.id);
  const afterMain2 = {
    [TOKEN_QUEST]: { status: 'done', count: 1, step: 4 },
    [ROSTER_QUEST]: { status: 'done', count: 1, step: 5 },
  };
  assert.equal(activeBountiesOnMap(save, afterMain2, 'plateau-foot').length, 3);
  assert.deepEqual([0, 1, 2].map(step => activeBountiesOnMap(save, { ...afterMain2, 'blocked-gully': { status: 'active', count: 0, step } }, 'plateau-foot').length), [0, 0, 3],
    '16장의 밤 순찰조가 모닥불에 모인 동안에는 현상금 마물이 끼어들지 않는다');
  assert.equal(activeBountiesOnMap(save, afterMain2, 'pilgrim-gorge').length, 1);
  assert.equal(activeBountiesOnMap(save, afterMain2, 'graben-camp').length, 2);

  // 먼저 2건만 완료 보고 → 휘장은 아직 안 줌
  save = markBountyReady(markBountyReady(save, 'wall-roller'), 'cliff-plume');
  const firstClaim = claimReadyBounties(save);
  assert.equal(firstClaim.claimed.length, 2);
  assert.equal(firstClaim.badge, undefined);
  assert.equal(claimedBountyCount(firstClaim.save), 2);
  save = firstClaim.save;

  // 나머지 4건 완료 보고 → 6/6 달성, 장신구 「그라벤 현상금 휘장」 지급 (한 번만)
  for (const id of ['ash-pack-alpha', 'gorge-ember-hound', 'camp-shell-brute', 'camp-frost-stalker']) {
    save = markBountyReady(save, id);
  }
  const secondClaim = claimReadyBounties(save);
  assert.equal(secondClaim.claimed.length, 4);
  assert.equal(secondClaim.badge, BOUNTY_ALL_REWARD);
  assert.equal(claimedBountyCount(secondClaim.save), 6);

  // 직렬화·복원 왕복
  const round = parseBountySave(serializeBountySave(secondClaim.save));
  assert.deepEqual(round, secondClaim.save);
});

test('게시판에는 끝나지 않은 의뢰만 걸려, 보고 줄까지 더해도 고르기 창 여섯 줄에 들어간다', () => {
  const open = {
    [TOKEN_QUEST]: { status: 'done', count: 1, step: 4 },
    [ROSTER_QUEST]: { status: 'done', count: 1, step: 5 },
  };
  let save = EMPTY_BOUNTY_SAVE;
  assert.equal(postedBounties(save, open).length, 6);
  for (const b of BOUNTIES) {
    save = markBountyReady(save, b.id);
    const rows = postedBounties(save, open);
    assert.ok(!rows.includes(b), b.id);
    assert.ok(rows.length + 1 <= 6, `${b.id}: ${rows.length}`);
  }
  assert.deepEqual(postedBounties(claimReadyBounties(save).save, open), []);
});
