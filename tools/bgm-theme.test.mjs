import assert from 'node:assert/strict';
import test from 'node:test';
import { bgmThemeFor } from '../src/audio/bgmTheme.ts';

test('지역과 전투 상태에 따라 알맞은 배경음 테마를 고른다', () => {
  assert.equal(bgmThemeFor('village'), 'rowen');
  assert.equal(bgmThemeFor('village-north'), 'rowen');
  assert.equal(bgmThemeFor('in-home'), 'rowen');
  assert.equal(bgmThemeFor('south-field'), 'field');
  assert.equal(bgmThemeFor('willow-village'), 'field');
  assert.equal(bgmThemeFor('reed-swamp'), 'danger');
  assert.equal(bgmThemeFor('mist-island'), 'danger');
  assert.equal(bgmThemeFor('frost-ridge-road'), 'snow');
  assert.equal(bgmThemeFor('jaeneomi-station'), 'snow');
  assert.equal(bgmThemeFor('in-jaeneomi-tavern'), 'snow');
  assert.equal(bgmThemeFor('in-jaeneomi-station'), 'snow', '역참 사무실도 재너미 음악');
  assert.equal(bgmThemeFor('white-spring-town'), 'white-spring');
  assert.equal(bgmThemeFor('white-spring-hospice'), 'white-spring');
  assert.equal(bgmThemeFor('spring-source'), 'white-spring');
  assert.equal(bgmThemeFor('village', { raid: true }), 'danger');
  assert.equal(bgmThemeFor('ferry-village', { ferryNight: true }), 'danger');
  assert.equal(bgmThemeFor('spring-source', { bossActive: true }), 'boss');
});
