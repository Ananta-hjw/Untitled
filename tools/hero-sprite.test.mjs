import { paintScabbard } from '../src/entities/temperedScabbard.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACTION_DURATION, attackVector, dodgeFacingFor, guardFrame, heroFrame, insideAttackLane, movementFacing, parryDeflectFrame, runFrame } from '../src/entities/heroFrames.ts';
import { PLAYER } from '../src/config.ts';
import { heroArmorPalette, paintArmorMaterials, paintBakedWeapon } from '../src/entities/armorMaterials.ts';
import { paintArmorFrame } from '../src/entities/armorPaint.ts';
import { attackPoseTime, isAttackFollowPause } from '../src/entities/attackTiming.ts';

const root = new URL('../src/assets/hero/academy/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('frames.json', root)));
const attackFrontData = JSON.parse(readFileSync(new URL('combo-proto/attack-front_frames.json', root)));
const attackDownDiagData = JSON.parse(readFileSync(new URL('combo-proto/attack-down-diag_frames.json', root)));
const correctionData = JSON.parse(readFileSync(new URL('combo-proto/attack-corrections_frames.json', root)));
const dodgeData = JSON.parse(readFileSync(new URL('dodge/frames.json', root)));
const sideSixData = JSON.parse(readFileSync(new URL('../src/assets/hero/academy/attack-six/attack-side_frames.json', import.meta.url)));
const sideSix2Data = JSON.parse(readFileSync(new URL('../src/assets/hero/academy/attack-six/attack2-side_frames.json', import.meta.url)));
const sideSix3Data = JSON.parse(readFileSync(new URL('../src/assets/hero/academy/attack-six/attack3-side_frames.json', import.meta.url)));
const frontSix = [1, 2, 3].map(n => JSON.parse(readFileSync(new URL(`../src/assets/hero/academy/attack-six/attack${n}-front_frames.json`, import.meta.url))));
const downDiagSix = [1, 2, 3].map(n => JSON.parse(readFileSync(new URL(`attack-six/attack${n}-down-diag_frames.json`, root))));
const upDiagSix = [1, 2, 3].map(n => JSON.parse(readFileSync(new URL(`attack-six/attack${n}-up-diag_frames.json`, root))));
const allFrames = [...new Map([...data.frames, ...attackFrontData.frames, ...attackDownDiagData.frames, ...correctionData.frames, ...dodgeData.frames, ...sideSixData.frames, ...sideSix2Data.frames, ...sideSix3Data.frames, ...frontSix.flatMap(d => d.frames), ...downDiagSix.flatMap(d => d.frames), ...upDiagSix.flatMap(d => d.frames)].map(f => [f.name, f])).values()];

test('상하 회피는 정면·뒷면 전용 네 자세를 쓰고 놓은 입력과 작은 좌우 흔들림에도 방향을 유지한다', () => {
  for (const facing of ['up','down','left','right','up-left','up-right','down-left','down-right']) {
    assert.equal(dodgeFacingFor(0,0,facing), facing);
    const v=attackVector(facing);assert.equal(dodgeFacingFor(v.x,v.y,'right'),facing);
  }
  assert.equal(dodgeFacingFor(.15,-1,'right'),'up');
  assert.equal(dodgeFacingFor(-.15,1,'left'),'down');
  assert.equal(dodgeFacingFor(.1,.1,'up'),'up');
  for(const facing of ['up','down'])for(const [col,elapsed] of [0,60,130,240].entries()) {
    const name=heroFrame('dodge',facing,elapsed),f=dodgeData.frames.find(f=>f.name===name);
    assert.equal(name,`dodge-${facing}-${col}`);assert.ok(f);assert.equal(f.blade,null);
    assert.ok(f.sheathedBlade);assert.ok(f.originX>0&&f.originX<1);assert.equal(f.originY,1);
    assert.ok(f.x+f.w<=1280&&f.y+f.h<=640);
  }
});

test('원본 4방향 시트는 Unity 아래쪽 좌표를 Phaser 위쪽 좌표로 변환한다', () => {
  const original = JSON.parse(readFileSync(new URL('player_walk_atlas.json', root)));
  for (let i = 0; i < 16; i++) {
    const source = original.frames[i], frame = data.frames[i];
    // 영역은 실제로 그리는 unarmed 시트의 그림 전체로 넓혔고, 발은 그 그림의 위치(최대 2px 위)로 옮겼다.
    const foot = frame.y + frame.originY * frame.h;
    const bottom = original.height - source.y;
    assert.ok(foot <= bottom && foot >= bottom - 2, frame.name);
    assert.ok(frame.h >= source.height);
    assert.equal(frame.scale, 1);
  }
});

test('72개 프레임의 영역과 발·검 기준점은 원본 시트 안에 있다', () => {
  assert.equal(data.frames.length, 72);
  assert.equal(new Set(data.frames.map((f) => f.name)).size, 72);
  const pngs = new Map(['walk', 'combat', 'diagonal', 'attack-down', 'attack-up'].map((name) => {
    const file = name === 'diagonal' ? 'player_walk_diagonal.png' : `player_${name.replace('-', '_')}.png`;
    const png = readFileSync(new URL(file, root));
    return [`hero-academy-${name}`, { w: png.readUInt32BE(16), h: png.readUInt32BE(20) }];
  }));
  for (const frame of data.frames) {
    const size = pngs.get(frame.texture);
    assert.ok(frame.x >= 0 && frame.y >= 0 && frame.x + frame.w <= size.w && frame.y + frame.h <= size.h);
    assert.ok(frame.originX >= 0 && frame.originX <= 1);
    assert.ok(frame.originY > 0 && frame.originY <= 1.01);
    if (frame.blade) {
      for (const point of [frame.blade.base, frame.blade.tip]) {
        assert.ok(point.x >= -2 && point.x <= frame.w + 2, frame.name);
        assert.ok(point.y >= -2 && point.y <= frame.h + 2, frame.name);
      }
    }
  }
});

test('걷기는 방향별 실제 그림과 8fps의 1→2→3→2 순서를 사용한다', () => {
  for (const [row, facing] of ['down', 'left', 'right', 'up'].entries()) {
    assert.equal(heroFrame('idle', facing, 900), `walk-${row * 4}`);
    assert.deepEqual([0, 125, 250, 375, 500].map((t) => heroFrame('walk', facing, t)),
      [1, 2, 3, 2, 1].map((col) => `walk-${row * 4 + col}`));
  }
  for (const [row, facing] of ['down-left', 'down-right', 'up-left', 'up-right'].entries()) {
    assert.equal(heroFrame('idle', facing, 900), `diagonal-${row * 4}`);
    assert.deepEqual([0, 125, 250, 375, 500].map((t) => heroFrame('walk', facing, t)),
      [1, 2, 3, 2, 1].map((col) => `diagonal-${row * 4 + col}`));
  }
  assert.equal(movementFacing(0, 0, 'up', true), 'up');
  assert.equal(movementFacing(0, -2, 'down', false), 'up');
  assert.equal(movementFacing(0, 2, 'up', false), 'down');
  assert.equal(movementFacing(-2, 0, 'down', false), 'left');
  assert.equal(movementFacing(2, 0, 'down', false), 'right');
  assert.equal(movementFacing(-1, 1, 'down', false), 'down-left');
  assert.equal(movementFacing(1, 1, 'down', false), 'down-right');
  assert.equal(movementFacing(-1, -1, 'up', false), 'up-left');
  assert.equal(movementFacing(1, -1, 'up', false), 'up-right');
  assert.equal(movementFacing(0, 0, 'up-left', true), 'up-left');
  assert.equal(movementFacing(1, .5, 'right', true), 'right');
  assert.equal(movementFacing(1, .7, 'right', true), 'down-right');
  assert.equal(movementFacing(1, .3, 'down-right', true), 'down-right');
  assert.equal(movementFacing(1, .2, 'down-right', true), 'right');
  assert.equal(movementFacing(-1, -.1, 'left', true), 'left');
});

test('각 콤보의 실제 타격 그림은 명중 구간 안에 표시되고 3타는 다음 콤보 전에 끝난다', () => {
  for (let stage = 0; stage < 3; stage++) {
    const action = `attack${stage + 1}`;
    const frame = heroFrame(action, 'right', PLAYER.combo[stage].hitDelayMs + 30);
    // 옆 1타는 전신 팔로우스루(4번), 2타 백핸드 역횡베기·3타 회전 대베기는 3번
    const expectedPose = stage === 0 ? 4 : 3;
    assert.equal(frame, `attack${stage ? stage + 1 : ''}-side6-${expectedPose}`);
    assert.ok(allFrames.find((f) => f.name === frame).blade);
    assert.ok(ACTION_DURATION[action] >= PLAYER.combo[stage].intervalMs);
  }
  assert.equal(ACTION_DURATION.attack3, PLAYER.combo[2].intervalMs);
});

test('대각선 4방향 공격은 고퀄리티 옆 6자세 타격 그림을 좌우 반전해 사용한다', () => {
  for (const facing of ['down-left', 'down-right', 'up-left', 'up-right']) {
    for (let stage = 0; stage < 3; stage++) {
      const frame = heroFrame(`attack${stage + 1}`, facing, PLAYER.combo[stage].hitDelayMs + 20);
      const expected = `attack${stage ? stage + 1 : ''}-side6-${stage === 0 ? 4 : 3}`;
      assert.equal(frame, expected);
      assert.ok(allFrames.find((f) => f.name === frame).blade);
    }
  }
});

test('회전한 타격 레인은 앞쪽만 허용하고 뒤쪽·옆 레인은 제외한다', () => {
  for (const facing of ['left', 'right', 'down-left', 'down-right', 'up-left', 'up-right']) {
    const direction = attackVector(facing);
    assert.ok(Math.abs(Math.hypot(direction.x, direction.y) - 1) < 1e-9);
    const x = direction.x * 100, y = direction.y * 100 * .7;
    assert.equal(insideAttackLane(x, y, direction, 52, .7), true, facing);
    assert.equal(insideAttackLane(-x, -y, direction, 52, .7), false, facing);
    const length = Math.hypot(x, y);
    assert.equal(insideAttackLane(x - y / length * 53, y + x / length * 53, direction, 52, .7), false, facing);
  }
  assert.equal(insideAttackLane(100, 52, { x: 1, y: 0 }, 52, .7), true);
});

test('각 타격 뒤 여섯 방향의 자세를 잠깐 유지하고 명중 구간 이후에만 쉬며 회복 동작을 이어간다', () => {
  for (const [stage, combo] of PLAYER.combo.entries()) {
    const action = `attack${stage + 1}`, start = combo.followPauseAtMs, end = start + combo.followPauseMs;
    assert.ok(start > combo.hitDelayMs + PLAYER.hitWindowMs);
    assert.ok(start > combo.lungeEndMs);
    assert.ok(combo.intervalMs >= end);
    assert.equal(ACTION_DURATION[action], [286, 272, 412][stage] + combo.followPauseMs);
    for (const facing of ['left', 'right', 'up-left', 'up-right', 'down-left', 'down-right']) {
      const held = heroFrame(action, facing, start);
      for (let elapsed = start; elapsed < end; elapsed += 5) {
        assert.equal(isAttackFollowPause(stage, elapsed), true);
        assert.equal(heroFrame(action, facing, elapsed), held);
      }
    }
    assert.equal(isAttackFollowPause(stage, start - 1), false);
    assert.equal(isAttackFollowPause(stage, end), false);
    assert.equal(attackPoseTime(stage, end + 20), start + 20);
  }
});

test('나인솔즈식 한손 검 막기와 1·2·3단 정밀 패링은 모든 방향에 주먹 기준점과 상향 방어 검날을 갖춘다', () => {
  const guard = JSON.parse(readFileSync(new URL('guard/frames.json', root)));
  assert.equal(guard.frames.length, 3);
  assert.equal(guardFrame('down'), 'guard-front');
  assert.equal(guardFrame('up'), 'guard-back');
  assert.equal(guardFrame('left'), 'guard-side');
  assert.equal(guardFrame('right'), 'guard-side');
  assert.equal(guardFrame('down-left'), 'guard-side');
  assert.equal(guardFrame('down-right'), 'guard-side');
  assert.equal(guardFrame('up-left'), 'guard-side');
  assert.equal(guardFrame('up-right'), 'guard-side');
  for (const tier of [1, 2, 3]) {
    assert.equal(parryDeflectFrame('down', tier), `parry-deflect-front-${tier}`);
    assert.equal(parryDeflectFrame('up', tier), `parry-deflect-back-${tier}`);
    for (const facing of ['left', 'right', 'down-left', 'down-right', 'up-left', 'up-right']) {
      assert.equal(parryDeflectFrame(facing, tier), `parry-deflect-side-${tier}`);
    }
  }
  const deflect = JSON.parse(readFileSync(new URL('parry/frames.json', root)));
  assert.equal(deflect.frames.length, 9);
  for (const f of deflect.frames) {
    assert.equal(f.originY, 1);
    assert.ok(f.grip && f.blade && f.blade.tip.y < f.blade.base.y, f.name);
    assert.ok(Math.abs(Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y) - 150) < 0.2, f.name);
  }
  for (const facing of ['left','right','down','up','down-left','down-right','up-left','up-right']) {
    assert.ok(guard.frames.some(f => f.name === guardFrame(facing)));
  }
  for (const f of guard.frames) {
    assert.equal(f.originY, 1);
    const { base, tip } = f.blade;
    assert.ok(f.grip && tip.y < base.y, `${f.name} 방어 검날이 위를 향한다`);
    const rear = f.name === 'guard-back';
    assert.equal(!!f.weaponBehind, rear, '뒷면 막기는 검을 몸 뒤에 둔다');
    assert.equal(!!f.gripCover, !rear, '앞·옆면 막기는 주먹 덮개로 손잡이를 자연스럽게 감싼다');
    assert.ok(Math.abs(Math.hypot(tip.x - base.x, tip.y - base.y) - 150) < 0.2);
    assert.ok(Math.abs(Math.hypot(base.x - f.grip.x, base.y - f.grip.y) - 12) < 0.2);
  }
});

test('옆 1타 6자세: 칼이 가슴 높이의 연결 자세를 거쳐 내려오고 명중 구간에는 타격 자세를 쓴다', () => {
  const combo = PLAYER.combo[0];
  for (const facing of ['right', 'left']) {
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame('attack1', facing, t), 'attack-side6-4', `${facing} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION.attack1; t += 5) seen.add(heroFrame('attack1', facing, t));
    assert.deepEqual([...seen], [2, 3, 4, 5].map(i => `attack-side6-${i}`));
  }
  for (const f of sideSixData.frames) {
    assert.equal(f.bakedWeapon, true, `${f.name} 무기 일체형`);
    const length = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(length > 110 && length < 200, `${f.name} ${length}`);
  }
  const [raised, middle, strike] = sideSixData.frames.slice(2, 5);
  const angle = ({ blade: { base, tip } }) => Math.atan2(tip.y - base.y, tip.x - base.x);
  const gripX = ({ blade, originX, w }) => blade.base.x - originX * w;
  const gripY = ({ blade, originY, h }) => blade.base.y - originY * h;
  assert.ok(angle(raised) < angle(middle) && angle(middle) < angle(strike));
  assert.ok(Math.abs(angle(middle)) < Math.PI / 12, '중간에 검이 거의 수평으로 지나간다');
  assert.ok(gripX(raised) < gripX(middle) && gripX(middle) < gripX(strike));
  assert.ok(gripY(raised) < gripY(middle) && gripY(middle) < gripY(strike));
});

test('옆 2타 6자세: 무기 일체형 백핸드 역횡베기가 코일(2)→횡베기(3)→팔로우스루(4)→복귀(5)로 명중 구간을 덮는다', () => {
  const combo = PLAYER.combo[1];
  for (const facing of ['right', 'left']) {
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame('attack2', facing, t), 'attack2-side6-3', `${facing} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION.attack2; t += 5) seen.add(heroFrame('attack2', facing, t));
    assert.deepEqual([...seen], [2, 3, 4, 5].map(i => `attack2-side6-${i}`));
  }
  const angle = f => Math.atan2(f.blade.tip.y - f.blade.base.y, f.blade.tip.x - f.blade.base.x) * 180 / Math.PI;
  const [start, , load, strike, follow] = sideSix2Data.frames;
  assert.ok(Math.abs(angle(start) - angle(sideSixData.frames[5])) < 15);
  assert.ok(Math.abs(angle(load)) > 120, '낮은 교차 코일은 뒤쪽을 향한다');
  assert.ok(Math.abs(angle(strike)) < 25, '역횡베기 타격은 수평 전방으로 넓게 가른다');
  assert.ok(angle(follow) < 0 && angle(follow) > -45, '백핸드 마무리는 앞-약상향으로 뻗어 넘긴다');
  for (const f of sideSix2Data.frames) {
    assert.equal(f.bakedWeapon, true, `${f.name} 무기 일체형`);
    const length = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(length > 110 && length < 200, `${f.name} ${length}`);
  }
});

test('옆 3타 6자세: 돌진 회전 대베기가 압축 코일(2)→회전 피크(3)→착지 잔심(4)→복귀(5)로 명중 구간을 덮는다', () => {
  const combo = PLAYER.combo[2];
  for (const facing of ['right', 'left']) {
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame('attack3', facing, t), 'attack3-side6-3', `${facing} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION.attack3; t += 5) seen.add(heroFrame('attack3', facing, t));
    assert.deepEqual([...seen], [2, 3, 4, 5].map(i => `attack3-side6-${i}`));
  }
  const angle = f => Math.atan2(f.blade.tip.y - f.blade.base.y, f.blade.tip.x - f.blade.base.x) * 180 / Math.PI;
  const frames = sideSix3Data.frames;
  assert.ok(Math.abs(angle(frames[0]) - angle(sideSix2Data.frames[5])) < 15);
  assert.ok(Math.abs(angle(frames[5]) - angle(sideSixData.frames[0])) < 15);
  for (const f of frames) {
    assert.equal(f.bakedWeapon, true, `${f.name} 무기 일체형`);
    const length = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(length > 110 && length < 200, `${f.name} ${length}`);
  }
  // 회전 피크(3번)와 착지 잔심(4번)은 모두 전방(오른쪽)으로 크게 베어 넘긴다
  assert.ok(frames[3].blade.tip.x > frames[3].blade.base.x + 80);
  assert.ok(frames[4].blade.tip.x > frames[4].blade.base.x + 80);
});

test('정면 1·2·3타 6자세: 타격 자세가 명중 구간을 덮고, 2타 역횡베기·3타 회전 대베기가 무기 일체형으로 동작한다', () => {
  const names = ['attack-front6', 'attack2-front6', 'attack3-front6'];
  for (let stage = 0; stage < 3; stage++) {
    const combo = PLAYER.combo[stage], action = `attack${stage + 1}`;
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame(action, 'down', t), `${names[stage]}-3`, `${action} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION[action]; t += 5) seen.add(heroFrame(action, 'down', t));
    assert.deepEqual([...seen], [2, 3, 4, 5].map(i => `${names[stage]}-${i}`));
    for (const f of frontSix[stage].frames) assert.equal(f.bakedWeapon, true, f.name);
  }
});

test('Phase 3 8방향 달리기 시트는 5방향 6프레임(좌측 3방향은 반전)과 칼집 손잡이 기준점을 갖춘다', () => {
  const runData = JSON.parse(readFileSync(new URL('run/frames.json', root)));
  assert.equal(runData.frames.length, 30);
  const byName = new Map(runData.frames.map((f) => [f.name, f]));
  const expectedPrefix = {
    right: 'run-right',
    left: 'run-right',
    down: 'run-down',
    up: 'run-up',
    'down-right': 'run-down-right',
    'down-left': 'run-down-right',
    'up-right': 'run-up-right',
    'up-left': 'run-up-right',
  };
  for (const [facing, prefix] of Object.entries(expectedPrefix)) {
    const seen = new Set();
    for (let t = 0; t < 700; t += 25) {
      const name = runFrame(facing, t);
      assert.ok(name.startsWith(`${prefix}-`), `${facing} -> ${name}`);
      assert.ok(byName.has(name), `missing frame ${name}`);
      seen.add(name);
    }
    assert.equal(seen.size, 6, `${facing} must cycle through all 6 run frames`);
  }
  for (const f of runData.frames) {
    assert.equal(f.texture, 'hero-academy-run');
    assert.equal(f.blade, null);
    assert.equal(f.originY, 1);
    assert.ok(f.originX > 0.2 && f.originX < 0.8, f.name);
    assert.ok(f.scale >= 0.85 && f.scale <= 1.05, f.name);
    assert.ok(f.sheathedBlade?.base && f.sheathedBlade?.tip, f.name);
  }
});


test('경갑 코트는 가드·대기 원화의 색 차이를 맞추고 주름의 명암을 유지한다', () => {
  const base = (coat, palette) => {
    const pixels = new Uint8ClampedArray(20 * 20 * 4);
    const put = (x, y, color) => pixels.set(color, (y * 20 + x) * 4);
    for (let y = 6; y < 20; y++) {
      for (let x = 0; x < 20; x++) put(x, y, [...coat, 255]);
    }
    put(10, 12, coat.map(channel => channel - 18).concat(255));
    put(10, 13, coat.map(channel => channel + 30).concat(255));
    put(10, 2, [248, 209, 180, 254]);
    put(7, 10, [177, 148, 125, 255]); // Raised arms can place a shaded cheek between two sleeves.
    paintArmorMaterials(pixels, 20, 20, palette);
    const read = (x, y) => [...pixels.subarray((y * 20 + x) * 4, (y * 20 + x + 1) * 4)];
    return { coat: read(10, 10), shadow: read(10, 12), highlight: read(10, 13),
      skin: read(10, 2), cheek: read(7, 10), clear: read(0, 0) };
  };

  const idle = base([143, 57, 57], 'bronze');
  const guard = base([114, 60, 53], 'bronze');
  assert.deepEqual(guard.coat, idle.coat);
  const basicGuard = base([114, 60, 53], 'base-match');
  assert.deepEqual(basicGuard.coat, base([143, 57, 57], 'base-match').coat);
  assert.ok(guard.coat[2] - basicGuard.coat[2] >= 12);
  assert.ok(idle.coat[0] < idle.coat[1] && idle.coat[1] < idle.coat[2]);
  assert.ok(idle.highlight[0] > idle.coat[0] && idle.highlight[2] > idle.coat[2]);
  assert.ok(idle.highlight[2] - idle.highlight[0] < idle.coat[2] - idle.coat[0]);
  assert.ok(guard.shadow[0] < guard.coat[0]);
  assert.deepEqual(guard.skin, [248, 209, 180, 254]);
  assert.deepEqual(guard.clear, [0, 0, 0, 0]);
  const scaleSteel = base([143, 57, 57], 'scale-steel');
  assert.deepEqual(base([114, 60, 53], 'scale-steel').coat, scaleSteel.coat);
  assert.ok(scaleSteel.coat[1] > scaleSteel.coat[2] && scaleSteel.coat[1] - scaleSteel.coat[0] >= 30);
  assert.deepEqual(scaleSteel.skin, idle.skin);
  assert.deepEqual(scaleSteel.clear, idle.clear);
  const radiant = base([143, 57, 57], 'radiant-plate');
  assert.ok(radiant.coat[0] >= 170 && radiant.coat[2] >= 195, '성광의 갑주는 은백색');
  assert.ok(radiant.highlight[0] > radiant.coat[0] && radiant.shadow[0] < radiant.coat[0]);
  assert.deepEqual(radiant.skin, idle.skin);
  assert.deepEqual(radiant.cheek, [177, 148, 125, 255]);
  assert.deepEqual(radiant.clear, idle.clear);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(heroArmorPalette), [undefined, 'bronze', 'bronze', 'scale-steel', 'scale-steel', 'radiant-plate']);
});

test('무기 일체형 시트의 칼날 재채색은 강철 칼날만 나무검·장검 색으로 바꾸고 피부·코트는 보존한다', () => {
  const make = (weapon) => {
    const px = new Uint8ClampedArray(30 * 30 * 4);
    const put = (x, y, c) => px.set(c, (y * 30 + x) * 4);
    // 칼날 영역 (15, 5..25)에 밝은 은회색 강철 픽셀
    put(15, 15, [195, 200, 208, 255]);
    // 근처 살색 피부와 진홍 코트 픽셀
    put(10, 15, [242, 204, 178, 255]);
    put(20, 15, [152, 54, 52, 255]);
    paintBakedWeapon(px, 30, 30, weapon, { base: { x: 15, y: 5 }, tip: { x: 15, y: 25 } });
    const read = (x, y) => [...px.subarray((y * 30 + x) * 4, (y * 30 + x + 1) * 4)];
    return { blade: read(15, 15), skin: read(10, 15), coat: read(20, 15) };
  };
  const wood = make('wooden-sword');
  assert.ok(wood.blade[0] > wood.blade[1] + 40 && wood.blade[1] > wood.blade[2] + 40, '나무검은 따뜻한 갈색 톤');
  assert.deepEqual(wood.skin, [242, 204, 178, 255], '피부색 보존');
  assert.deepEqual(wood.coat, [152, 54, 52, 255], '코트색 보존');
  const iron = make('iron-sword');
  assert.deepEqual(iron.blade, [195, 200, 208, 255], '철검은 원본 유지');
  const longS = make('long-sword');
  assert.ok(longS.blade[2] > longS.blade[0] + 15, '장검은 청은빛 광택 강조');
  const tempered = make('tempered-sword');
  assert.ok(tempered.blade[2] - tempered.blade[0] >= 24, '벼린 강철검의 푸른 홈');
  assert.deepEqual(tempered.skin, iron.skin);
  assert.deepEqual(tempered.coat, iron.coat);
  const radiant = make('radiant-sword');
  assert.ok(radiant.blade[0] > tempered.blade[0] + 30 && radiant.blade[0] > radiant.blade[2], '성광의 검에는 금빛 홈이 비친다');
  assert.deepEqual(radiant.skin, iron.skin);
  assert.deepEqual(radiant.coat, iron.coat);
});

test('벼린 강철검의 칼집은 뒷모습 원화의 드러난 가죽만 청록빛으로 칠한다', () => {
  const width = 180, height = 170, pixels = new Uint8ClampedArray(width * height * 4);
  const put = (x, y, color) => pixels.set(color, (y * width + x) * 4);
  const read = (x, y) => [...pixels.subarray((y * width + x) * 4, (y * width + x + 1) * 4)];
  put(75, 102, [73, 60, 54, 240]);
  put(75, 103, [163, 50, 42, 255]);
  put(60, 75, [73, 60, 54, 240]);
  const original = pixels.slice();
  paintScabbard(pixels, width, height, 'guard-baked-back', 'tempered-sword');
  const [r, g, , alpha] = read(75, 102);
  assert.ok(g - r > 20);
  assert.equal(alpha, 240);
  assert.deepEqual(read(75, 103), [163, 50, 42, 255]);
  assert.deepEqual(read(60, 75), [73, 60, 54, 240]);
  pixels.set(original);
  paintScabbard(pixels, width, height, 'guard-baked-back', 'radiant-sword');
  const [sheathRed, sheathGreen, sheathBlue, sheathAlpha] = read(75, 102);
  assert.ok(sheathBlue > sheathGreen && sheathGreen > sheathRed, '성광의 칼집은 남청색');
  assert.equal(sheathAlpha, 240);
  assert.deepEqual(read(75, 103), [163, 50, 42, 255]);
});

test('7단 뇌광 발도 전용 6컷 시트(측면·정면·뒷면 각 웅크림·잔심)는 무기 일체형 기준점과 검선을 갖춘다', () => {
  const iaido = JSON.parse(readFileSync(new URL('iaido/frames.json', root), 'utf8'));
  const expected = [
    'iaido-side-crouch', 'iaido-front-crouch', 'iaido-back-crouch',
    'iaido-side-follow', 'iaido-front-follow', 'iaido-back-follow',
  ];
  assert.deepEqual(iaido.frames.map((f) => f.name), expected);
  for (const f of iaido.frames) {
    assert.equal(f.texture, 'hero-academy-iaido');
    assert.equal(f.bakedWeapon, true);
    assert.ok(f.w > 180 && f.h > 240, f.name);
    assert.ok(f.originX > 0.25 && f.originX < 0.78, f.name);
    assert.ok(f.originY > 0.95 && f.originY <= 1.0, f.name);
    if (f.name !== 'iaido-back-crouch') {
      assert.ok(f.blade && f.blade.base && f.blade.tip, `${f.name} 칼날 기준점 필요`);
      const len = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
      assert.ok(len >= 85 && len <= 160, `${f.name} 칼날 길이=${len.toFixed(1)}`);
    }
  }
});

test('1~5장 모든 아이템·장비는 임시 글자 아이콘 없이 실제 원화 아이콘을 가진다', async () => {
  const { existsSync, readdirSync } = await import('node:fs');
  const { ITEM_IDS } = await import('../src/items/inventory.ts');
  const { GEAR_IDS } = await import('../src/items/equipment.ts');
  const atlas = JSON.parse(readFileSync(new URL('../src/assets/items/icons.json', import.meta.url), 'utf8'));
  const inAtlas = new Set(atlas.frames.map((f) => f.name));
  const dirIcons = new Set(
    readdirSync(new URL('../src/assets/icons/items/', import.meta.url))
      .map((f) => f.replace(/\.(png|webp)$/, '')),
  );
  const chapterArt = new Map([
    ['mercenary-crest', '../src/assets/chapter4/caravan/mercenary-crest.webp'],
    ['razen-note', '../src/assets/chapter4/main2/items/razen-note.webp'],
    ['tanned-leather', '../src/assets/chapter4/frost-cart/tanned-leather.webp'],
    ['linea-letter-willow', '../src/assets/maps/willow-village/quest-art/linea-letter-willow.webp'],
    ['ren-road-map', '../src/assets/maps/willow-village/quest-art/ren-road-map-rolled.webp'],
  ]);
  for (const [id, rel] of chapterArt) {
    assert.ok(existsSync(new URL(rel, import.meta.url)), `챕터 전용 아이템 원화 파일 누락: ${id}`);
  }
  const missing = [...ITEM_IDS, ...GEAR_IDS].filter((id) => !inAtlas.has(id) && !dirIcons.has(id) && !chapterArt.has(id));
  assert.deepEqual(missing, [], `아이콘 원화 누락: ${missing.join(', ')}`);
});

test('양손 막기·차지 가드 전용 6컷 시트(무기 일체형)는 3방향 막기·차지 포즈와 검선 기준점을 갖춘다', () => {
  const guardBaked = JSON.parse(readFileSync(new URL('guard/guard-baked-frames.json', root), 'utf8'));
  const expected = [
    'guard-baked-side', 'guard-baked-front', 'guard-baked-back',
    'guard-charge-side', 'guard-charge-front', 'guard-charge-back',
  ];
  assert.deepEqual(guardBaked.frames.map((f) => f.name), expected);
  for (const f of guardBaked.frames) {
    assert.equal(f.texture, 'hero-academy-guard-baked');
    assert.equal(f.bakedWeapon, true);
    assert.equal(!!f.weaponBehind, f.name.endsWith('-back'));
    assert.ok(f.w > 180 && f.h > 260, f.name);
    assert.ok(f.originX > 0.35 && f.originX < 0.65, f.name);
    assert.ok(f.originY > 0.95 && f.originY <= 1.0, f.name);
    assert.ok(f.blade && f.blade.base && f.blade.tip, `${f.name} 칼날 기준점 필요`);
    const len = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(len >= 55 && len <= 170, `${f.name} 칼날 길이=${len.toFixed(1)}`);
  }
});

test('갑옷 칠하기: 자세마다 제 자리만 읽고 쓰며, 몸 그림 안에 든 손 덮개는 두 번 칠하지 않는다', () => {
  const touched = [];
  const pen = {
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (pixels, x, y) => touched.push([x, y, pixels.width, pixels.height]),
  };
  const frames = [
    { name: 'body', x: 10, y: 20, w: 30, h: 40 },
    { name: 'inside', x: 12, y: 22, w: 5, h: 5, detail: true },
    { name: 'apart', x: 60, y: 0, w: 5, h: 5, detail: true },
  ];
  for (let i = 0; i < frames.length; i++) paintArmorFrame(pen, { frames, palette: 'bronze', grounded: true }, i);
  assert.deepEqual(touched, [[10, 20, 30, 40], [60, 0, 5, 5]]);
});
