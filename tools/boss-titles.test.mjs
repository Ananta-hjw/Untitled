import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_CARD, BOSS_FINALE, BOSS_TITLES, HOLDOUT_TITLES, BREAK_CUT_IN, BOSS_RANK_LABELS, bossRankLabel, bossTitle, cardAlpha, letterboxAmount,
} from '../src/combat/bossTitles.ts';

test('보스 칭호는 중간 보스면 싸움 이름으로, 습격 보스면 몬스터 종류로 찾는다', () => {
  assert.equal(bossTitle('corrosion-executioner')?.epithet, '등불을 끄러 온 습격의 선두');
  // 진흙 아가리는 늪 잠복자 몸을 빌려 쓰므로 싸움 이름(midBoss)이 먼저다.
  assert.equal(bossTitle('swamp-lurker', 'swamp-maw')?.epithet, '종의 혀를 삼킨 늪');
  assert.equal(bossTitle('swamp-lurker'), undefined);
  assert.equal(bossTitle(undefined), undefined);
  assert.equal(bossTitle('slime'), undefined);
});

test('버티기 싸움의 칭호는 이름 카드에만 쓰고 보스 종류로는 찾지 않는다', () => {
  assert.equal(HOLDOUT_TITLES['mist-holdout'].epithet, '그리움을 실로 잣는 안개');
  assert.equal(HOLDOUT_TITLES['hagel-trial'].epithet, '눈보라를 거느린 무너지지 않는 성벽');
  assert.equal(bossTitle('mist-weaver'), undefined);
  assert.equal(bossTitle('hagel'), undefined);
});

test('이름 카드 등급과 개체 구분은 이야기 설정을 따른다', () => {
  assert.deepEqual(Object.values(BOSS_RANK_LABELS), ['하급', '중급', '상급', '최상급', '사령관']);
  assert.deepEqual(Object.values(BOSS_TITLES).map(bossRankLabel), [
    '중급 · 정예', '하급 · 정예', '중급 · 네임드', '중급 · 네임드', '', '정예',
  ]);
  assert.equal(bossRankLabel(HOLDOUT_TITLES['mist-holdout']), '상급 · 네임드');
  assert.equal(bossRankLabel(HOLDOUT_TITLES['hagel-trial']), '사령관');
});

test('칭호에는 아직 밝히지 않은 말이 없다', () => {
  const words = ['이오르하', '균열', '공허', '태초', '바르덴', '수호'];
  for (const [id, title] of [...Object.entries(BOSS_TITLES), ...Object.entries(HOLDOUT_TITLES)]) {
    for (const word of words) assert.ok(!title.epithet.includes(word), `${id}: ${word}`);
  }
});

test('카드는 나타나고 머물다 사라지며, 시간 밖에서는 보이지 않는다', () => {
  const { titleMs, fadeInMs, fadeOutMs } = BOSS_CARD;
  assert.equal(cardAlpha(-1, titleMs, fadeInMs, fadeOutMs), 0);
  assert.equal(cardAlpha(0, titleMs, fadeInMs, fadeOutMs), 0);
  assert.ok(Math.abs(cardAlpha(fadeInMs / 2, titleMs, fadeInMs, fadeOutMs) - 0.5) < 1e-9);
  assert.equal(cardAlpha(titleMs / 2, titleMs, fadeInMs, fadeOutMs), 1);
  assert.ok(cardAlpha(titleMs - fadeOutMs / 2, titleMs, fadeInMs, fadeOutMs) < 0.51);
  assert.equal(cardAlpha(titleMs, titleMs, fadeInMs, fadeOutMs), 0);
});

test('위아래 띠는 부드럽게 들어왔다 나가고, 컷인은 마무리보다 짧고 얇다', () => {
  const { ms, slideMs } = BREAK_CUT_IN;
  assert.equal(letterboxAmount(0, ms, slideMs), 0);
  assert.equal(letterboxAmount(ms / 2, ms, slideMs), 1);
  assert.equal(letterboxAmount(ms, ms, slideMs), 0);
  let last = 0;
  for (let t = 0; t <= slideMs; t += 10) {
    const v = letterboxAmount(t, ms, slideMs);
    assert.ok(v >= last, '들어오는 동안 줄지 않는다');
    last = v;
  }
  assert.ok(BREAK_CUT_IN.ms < BOSS_FINALE.ms);
  assert.ok(BREAK_CUT_IN.barRatio < BOSS_FINALE.barRatio);
  assert.ok(BOSS_FINALE.slowScale > 0 && BOSS_FINALE.slowScale < 1);
});
