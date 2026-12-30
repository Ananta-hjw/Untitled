import test from 'node:test';
import assert from 'node:assert/strict';
import { alongFlash, distanceToFlash, flashDistance, flashPath } from '../src/combat/flashDash.ts';
import { standingBody, swingTouches } from '../src/combat/swingReach.ts';
import { swingCueAt } from '../src/audio/swingCue.ts';
import { randomInt } from '../src/core/random.ts';
import { HeroAim } from '../src/scenes/game/hero/HeroAim.ts';
import { HeroWalk } from '../src/scenes/game/hero/HeroWalk.ts';
import { ShatterBlow } from '../src/scenes/game/hero/ShatterBlow.ts';
import { StyleMeter } from '../src/scenes/game/hero/StyleMeter.ts';
import { CombatCamera } from '../src/scenes/game/hero/CombatCamera.ts';
import { STYLE_COMBAT, VERTICAL_SPEED_RATIO } from '../src/config.ts';
import { strikePoseStart } from '../src/entities/heroFrames.ts';
import { fakeCharacter, fakeCombat, fakeEnemy, names, recorder } from './hero-combat-fixture.mjs';

const REACH = { min: 100, max: 400, past: 50, free: 200 };
const open = (x, y, dx, dy) => ({ x: x + dx, y: y + dy });

test('일섬이 나아가는 거리: 겨눈 적을 지나쳐 가되 아래·위 한계를 지킨다', () => {
  assert.equal(flashDistance(undefined, REACH), 200);
  assert.equal(flashDistance(10, REACH), 100);
  assert.equal(flashDistance(200, REACH), 250);
  assert.equal(flashDistance(900, REACH), 400);
});

test('일섬의 길: 벽 앞에서 멈추고, 세로는 바닥 평면으로 펴서 잰다', () => {
  assert.equal(Math.round(flashPath({ x: 0, y: 0 }, { x: 1, y: 0 }, 200, 10, open).to.x), 200);
  const walled = flashPath({ x: 0, y: 0 }, { x: 1, y: 0 }, 200, 10, (x, y, dx) => ({ x: Math.min(90, x + dx), y }));
  assert.equal(walled.to.x, 90);
  const path = { from: { x: 0, y: 0 }, to: { x: 100, y: 0 } };
  assert.equal(distanceToFlash(path, { x: 50, y: 10 * VERTICAL_SPEED_RATIO }), 10);
  assert.equal(distanceToFlash(path, { x: -30, y: 0 }), 30, '시작점보다 뒤는 시작점까지 잰다');
  assert.deepEqual(alongFlash(path, 0.25), { x: 25, y: 0 });
});

const still = { base: { x: 0, y: -70 }, tip: { x: 0, y: -70 } };
const swing = (o = {}) => ({ stage: 0, counter: false, facing: 'right', direction: { x: 1, y: 0 }, reach: 1, sweep: { previous: still, current: still }, ...o });
const body = (x, y = 0) => ({ x, y, centerX: x, centerY: y - 45, width: 80, height: 90 });

test('칼질: 앞은 닿고 뒤와 먼 곳은 닿지 않으며, 3타만 뒤쪽 가까이까지 돈다', () => {
  const hero = { x: 0, y: 0 };
  assert.equal(swingTouches(hero, swing(), body(120)), true);
  assert.equal(swingTouches(hero, swing(), body(-120)), false);
  assert.equal(swingTouches(hero, swing(), body(400)), false);
  assert.equal(swingTouches(hero, swing({ reach: 3 }), body(400)), true);
  assert.equal(swingTouches(hero, swing({ stage: 2 }), body(-70)), true);
  assert.equal(swingTouches(hero, swing({ stage: 2, counter: true }), body(-120)), false, '반격은 돌지 않는다');
});

test('납작해진 몸도 원래 키로 잰다', () => {
  const b = standingBody({ x: 0, y: 100 }, { centerX: 0, centerY: 90, width: 80, height: 20 }, 90);
  assert.equal(b.height, 90);
  assert.equal(b.centerY, 55);
});

test('휘두르는 소리는 치는 자세보다 늦지 않게 난다', () => {
  for (const stage of [0, 1, 2]) {
    const strikeAt = strikePoseStart(stage, 'right');
    const cue = swingCueAt(stage, strikeAt);
    assert.ok(cue >= 0 && cue <= strikeAt, `${stage}타: ${cue} / ${strikeAt}`);
  }
});

test('정수 뽑기는 양 끝을 포함한다', () => {
  const real = Math.random;
  try {
    Math.random = () => 0;
    assert.equal(randomInt(3, 7), 3);
    Math.random = () => 0.999999;
    assert.equal(randomInt(3, 7), 7);
  } finally { Math.random = real; }
});

test('겨눔: 달려드는 칼질은 먼저 겨눌 적을 향하고, 건드릴 수 없는 적은 겨누지 않는다', () => {
  const near = fakeEnemy({ character: fakeCharacter({ x: 80 }) });
  const dodged = fakeEnemy({ character: fakeCharacter({ x: -150 }) });
  const host = fakeCombat({ rig: { lookDirection: 'right' }, enemies: [near, dodged], untargetable: () => false, heldAlly: () => undefined });
  const aim = new HeroAim(host);
  const none = { x: 0, y: 0 };
  assert.ok(aim.choose({ input: none, rush: true, prefer: dodged }).direction.x < 0);
  assert.ok(aim.choose({ input: none, rush: false, prefer: dodged }).direction.x > 0, '보통 칼질은 가까운 적');
  dodged.untouchable = true;
  assert.ok(aim.choose({ input: none, rush: true, prefer: dodged }).direction.x > 0);
  host.enemies = [];
  assert.equal(aim.choose({ input: none, rush: false }).targetDist, undefined);
});

test('걸음: 20·30·60·120프레임에서 거의 같은 거리를 가고, 묶이면 멈춘다', () => {
  const walk = fps => {
    const host = fakeCombat({ player: fakeCharacter({ placeAt(x, y) { this.x = x; this.y = y; }, setMotion() {}, face() {} }) });
    const hero = new HeroWalk(host);
    const order = { move: { x: 1, y: 0 }, bound: false, charging: false, indoors: false, maxSpeed: 300 };
    for (let i = 1; i <= fps; i++) hero.update(1000 + i * 1000 / fps, 1 / fps, order);
    return { x: host.player.x, hero, order };
  };
  const [slow, , , fast] = [20, 30, 60, 120].map(walk);
  assert.ok(Math.abs(slow.x - fast.x) < fast.x * 0.05, `${slow.x} / ${fast.x}`);
  fast.hero.update(2100, 1 / 60, { ...fast.order, bound: true });
  assert.equal(fast.hero.pace, 0);
});

test('파쇄 일격: 보통 적은 끊기고 밀려나고, 보스는 뒤처리에 맡긴다', () => {
  const make = enemy => {
    const host = fakeCombat({ enemies: [enemy], hasFinale: () => false, shellBlocked: () => false, flinch: () => host.log.push(['flinch']) });
    host.style = Object.assign({ damageScale: 1, pitch: () => 1 }, { hit: () => {}, record: () => {} });
    new ShatterBlow(host).strike(enemy, 30, 1, 0);
    return names(host.log);
  };
  const plain = fakeEnemy({ breakShell() {} });
  assert.ok(make(plain).includes('flinch'));
  assert.equal(plain.interrupted, 1);
  assert.equal(plain.character.hp, 70);
  const elite = fakeEnemy({ breakShell() {}, elite: true });
  assert.ok(make(elite).includes('resolveHit'));
  assert.equal(elite.interrupted, 0);
});

test('스타일: 명중은 콤보를, 멋진 행동은 랭크를 올리고, 맞으면 콤보가 끊긴다', () => {
  const log = [];
  const style = new StyleMeter(() => recorder('hud', log));
  assert.equal(style.damageScale, 1);
  style.hit(0, 2);
  assert.equal(style.comboCount, 2);
  for (let i = 0; i < 12; i++) style.record(i, 'chainBreak');
  assert.ok(style.damageScale > 1);
  assert.ok(style.pitch(0) >= 1);
  const score = style.score;
  style.hurt(true);
  assert.equal(style.comboCount, 0);
  assert.ok(style.score < score);
  style.hit(100);
  style.update(60000, 0.016);
  assert.equal(style.comboCount, 0, '오래 잇지 못하면 끊긴다');
  style.clear();
  assert.equal(style.score, 0);
});

test('싸움 카메라: 높은 데 붙은 보스는 화면에 들어올 만큼만 올려다본다', () => {
  const look = (y) => { const camera = new CombatCamera(); let offset; for (let t = 0; t < 4000; t += 16) offset = camera.follow(t, 0.016, { x: 0, y: 0 }, undefined, { x: 0, y }); return offset.y; };
  assert.ok(Math.abs(look(-300)) < 0.5, '이미 보이면 움직이지 않는다');
  assert.ok(Math.abs(look(-STYLE_COMBAT.cameraWatchAbove - 60) + 60) < 0.5);
  assert.ok(Math.abs(look(-2000) + STYLE_COMBAT.cameraWatchMaxY) < 0.5, '상한까지만');
});

test('싸움 카메라: 친 쪽으로 앞서 갔다가 돌아온다', () => {
  const camera = new CombatCamera();
  const hero = { x: 0, y: 0 };
  camera.lead({ x: 1, y: 0 }, 0);
  let offset;
  for (let t = 0; t < 100; t += 16) offset = camera.follow(t, 0.016, hero, undefined);
  assert.ok(offset.x > 0);
  for (let t = STYLE_COMBAT.cameraLeadDecayMs; t < 5000; t += 16) offset = camera.follow(t, 0.016, hero, undefined);
  assert.ok(Math.abs(offset.x) < 0.5);
  camera.lead({ x: 1, y: 0 }, 5000);
  camera.follow(5016, 0.1, hero, undefined);
  camera.reset();
  assert.deepEqual({ ...camera.settle(0.016) }, { x: 0, y: 0 });
});
