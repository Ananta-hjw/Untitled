import assert from 'node:assert/strict';
import test from 'node:test';
import { BgmPlayer } from '../src/audio/bgm.ts';
import { BgmRender, RECIPES } from '../src/audio/bgmSynth.ts';

const RATE = 8000;

test('배경음 합성: 얼마씩 끊어 만들든 한 번에 만든 것과 같다', () => {
  for (const theme of Object.keys(RECIPES)) {
    const whole = new BgmRender(theme, RATE), parts = new BgmRender(theme, RATE);
    assert.equal(whole.step(Infinity), true);
    let steps = 0;
    while (!parts.step(777)) steps++;
    assert.ok(steps > 10, `${theme}: 여러 번에 나눠 만든다`);
    assert.deepEqual(parts.data, whole.data, theme);
    assert.ok(whole.data.some(v => Math.abs(v) > 0.05), `${theme}: 소리가 있다`);
    assert.ok(whole.data.every(v => Math.abs(v) < 1), `${theme}: 찢어지지 않는다`);
  }
});

/** 켠 곡을 적어 두는 가짜 오디오 */
class FakeAudio {
  static started = [];
  state = 'running';
  currentTime = 0;
  sampleRate = RATE;
  destination = {};
  createGain() {
    const param = { value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} };
    const node = { gain: param, connect: target => target };
    return node;
  }
  createBuffer(_channels, length) { return { length, copyToChannel() {} }; }
  createBufferSource() {
    const source = { buffer: undefined, loop: false, connect: target => target, stop() {}, start() { FakeAudio.started.push(source.buffer.length); } };
    return source;
  }
}
const lengthOf = theme => new BgmRender(theme, RATE).data.length;

/** 미뤄 둔 일을 손으로 돌리는 재생기 */
function player() {
  FakeAudio.started = [];
  const queue = [];
  const bgm = new BgmPlayer(work => queue.push(work));
  return { bgm, queue, runAll() { let n = 0; while (queue.length) { queue.shift()(); assert.ok(++n < 10000); } return n; } };
}

test('배경음 재생기: 곡을 켜는 순간에 만들지 않고, 다 되면 켠다', (t) => {
  globalThis.AudioContext = FakeAudio;
  t.after(() => { delete globalThis.AudioContext; });

  const a = player();
  a.bgm.play('rowen');
  assert.deepEqual(FakeAudio.started, [], '아직 만들지 않았다');
  a.bgm.prepare('boss');
  for (let i = 0; i < 3; i++) a.bgm.play('rowen');
  assert.equal(a.queue.length, 1, '매 프레임 켜도 일은 하나만 미뤄 둔다');
  a.runAll();
  assert.deepEqual(FakeAudio.started, [lengthOf('rowen')], '기다리던 곡만 켜고 보스 곡은 만들어만 둔다');
  a.bgm.play('boss');
  assert.deepEqual(FakeAudio.started, [lengthOf('rowen'), lengthOf('boss')], '만들어 둔 보스 곡은 바로 켠다');

  const b = player();
  b.bgm.play('field');
  b.bgm.stop();
  b.runAll();
  assert.deepEqual(FakeAudio.started, [], '기다리는 사이 끄면 켜지 않는다');

  const c = player();
  c.bgm.play('field');
  c.bgm.play('snow');
  c.runAll();
  assert.deepEqual(FakeAudio.started, [lengthOf('snow')], '기다리는 사이 바뀌면 마지막에 고른 곡만 켠다');

  const d = player();
  d.bgm.setVolume(0);
  d.bgm.prepare('boss');
  d.bgm.play('rowen');
  assert.equal(d.queue.length, 0, '소리를 껐으면 만들지 않는다');
  d.bgm.setVolume(1);
  d.runAll();
  assert.deepEqual(FakeAudio.started, [lengthOf('rowen')], '다시 켜면 그때 만든다');
});

test('배경음 재생기: 오디오가 없는 환경에서는 아무것도 하지 않는다', () => {
  const { bgm, queue } = player();
  bgm.play('rowen');
  bgm.prepare('boss');
  bgm.stop();
  assert.equal(queue.length, 0);
});
