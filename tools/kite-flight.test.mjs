import assert from 'node:assert/strict';
import test from 'node:test';
import { KITE, WIND_CYCLE, gustComing, startKite, stepKite, windAt } from '../src/story/kiteFlight.ts';

function play(policy, fps = 60) {
  let s = startKite();
  const dt = 1000 / fps;
  while (!s.result) s = stepKite(s, dt, policy(s));
  return s;
}

/** 바람을 읽는 사람: 바람이 불 때 당기고, 줄이 팽팽해지면 잠깐 푼다 */
const reader = () => {
  let resting = false;
  return (s) => {
    const w = windAt(s.t).wind;
    if (s.tension > 0.85) resting = true;
    if (s.tension < 0.35) resting = false;
    return w !== 'calm' && !resting;
  };
};

test('연 날리기: 바람을 읽어 당기고 풀면 제한 시간 안에 오른다', () => {
  for (const fps of [30, 60, 120]) {
    const s = play(reader(), fps);
    assert.equal(s.result, 'success', `${fps}fps`);
    assert.ok(s.t < KITE.durationMs * 0.7, `${fps}fps ${s.t}`);
  }
});

test('연 날리기: 줄을 계속 당기기만 하거나 아예 당기지 않으면 오르지 못한다', () => {
  const always = play(() => true);
  assert.equal(always.result, 'timeout');
  assert.ok(always.dips >= 5, '줄이 팽팽해져 자꾸 떨어진다');
  assert.equal(play(() => false).result, 'timeout');
});

test('연 날리기: 줄이 끝까지 팽팽해지면 떨어지고, 높이는 0..1을 벗어나지 않는다', () => {
  let s = startKite();
  for (let i = 0; i < 400; i++) {
    s = stepKite(s, 16, true);
    assert.ok(s.height >= 0 && s.height <= 1 && s.tension >= 0 && s.tension <= 1);
  }
  assert.ok(s.dips > 0);
});

test('연 날리기: 바람은 정해진 차례로 되풀이되고, 돌풍 앞에는 미리 바람결이 보인다', () => {
  const cycle = WIND_CYCLE.reduce((a, w) => a + w.ms, 0);
  for (const t of [0, 1700, 4000, 5000, 9000]) assert.equal(windAt(t).wind, windAt(t + cycle).wind);
  assert.ok(WIND_CYCLE.some(w => w.wind === 'gust'));
  let warned = 0;
  for (let t = 0; t < cycle; t += 50) if (gustComing(t)) warned++;
  assert.ok(warned > 0);
  for (let t = 0; t < cycle; t += 50) if (gustComing(t)) assert.notEqual(windAt(t).wind, 'gust');
});
