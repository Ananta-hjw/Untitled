import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TextureKeeper } from '../src/core/textureKeeper.ts';

const visit = (keeper, map, ...keys) => {
  keeper.enter(map);
  for (const key of keys) keeper.need(key);
};

test('그림 정리: 지금 맵과 바로 앞 맵의 그림만 남긴다', () => {
  const keeper = new TextureKeeper();
  const loaded = ['hero', 'a', 'b', 'c'];
  visit(keeper, 'village', 'hero', 'a');
  visit(keeper, 'field', 'hero', 'b');
  assert.deepEqual(keeper.stale(loaded), ['c'], '바로 앞 맵의 그림은 남긴다');
  visit(keeper, 'forest', 'hero', 'c');
  assert.deepEqual(keeper.stale(loaded), ['a'], '두 맵 전의 그림은 지운다');
});

test('그림 정리: 같은 맵을 다시 열어도 앞 맵의 그림을 잃지 않는다', () => {
  const keeper = new TextureKeeper();
  visit(keeper, 'village', 'a');
  visit(keeper, 'home', 'b');
  visit(keeper, 'home', 'c');
  assert.deepEqual(keeper.stale(['a', 'b', 'c', 'd']), ['d']);
});

test('그림 정리: 첫 맵에서는 처음 화면처럼 맵이 쓰지 않는 그림을 지운다', () => {
  const keeper = new TextureKeeper();
  visit(keeper, 'village', 'hero');
  assert.deepEqual(keeper.stale(['title-background', 'hero']), ['title-background']);
});
