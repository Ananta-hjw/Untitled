import assert from 'node:assert/strict';
import test from 'node:test';
import { LazyPanel } from '../src/scenes/game/LazyPanel.ts';

test('처음 여는 창: 열기 전에는 만들지 않고, 만들 때 지금 화면 너비로 자리를 잡으며, 한 번만 만든다', () => {
  const made = [];
  const handle = new LazyPanel(() => {
    const panel = { widths: [], layout(width) { this.widths.push(width); } };
    made.push(panel);
    return panel;
  });
  handle.layout(1280);
  handle.layout(1500);
  assert.equal(handle.made, undefined);
  assert.equal(made.length, 0, '자리를 잡는 것만으로는 만들지 않는다');
  const panel = handle.get();
  assert.deepEqual(panel.widths, [1500]);
  assert.equal(handle.get(), panel);
  assert.equal(handle.made, panel);
  handle.layout(1100);
  assert.deepEqual(panel.widths, [1500, 1100]);
  assert.equal(made.length, 1);
});

test('처음 여는 창: 너비를 아직 모르면 자리는 나중에 잡는다', () => {
  const widths = [];
  const handle = new LazyPanel(() => ({ layout: width => widths.push(width) }));
  handle.get();
  assert.deepEqual(widths, []);
  handle.layout(1280);
  assert.deepEqual(widths, [1280]);
});
