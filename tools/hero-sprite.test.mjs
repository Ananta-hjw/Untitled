import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ACTION_DURATION, attackVector, dodgeFacingFor, guardFrame, heroFrame, insideAttackLane, movementFacing, parryDeflectFrame, runFrame } from '../src/entities/heroFrames.ts';
import { PLAYER } from '../src/config.ts';
import { paintArmorMaterials, paintBakedWeapon } from '../src/entities/armorMaterials.ts';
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
    // 옆 1·2타는 스냅 팔로우스루(4번), 3타는 강습 찌르기(3번)
    const expectedPose = stage < 2 ? 4 : 3;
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
      const expected = `attack${stage ? stage + 1 : ''}-side6-${stage < 2 ? 4 : 3}`;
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
    assert.equal(ACTION_DURATION[action], [345, 325, 412][stage] + combo.followPauseMs);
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

test('옆 1타 6자세: 무기 일체형 원화가 코일(2)→전신 팔로우스루(4)→복귀(5)로 명중 구간을 덮고 내려베기 궤적을 따른다', () => {
  const combo = PLAYER.combo[0];
  for (const facing of ['right', 'left']) {
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame('attack1', facing, t), 'attack-side6-4', `${facing} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION.attack1; t += 5) seen.add(heroFrame('attack1', facing, t));
    assert.deepEqual([...seen], [2, 4, 5].map(i => `attack-side6-${i}`));
  }
  for (const f of sideSixData.frames) {
    assert.equal(f.bakedWeapon, true, `${f.name} 무기 일체형`);
    const length = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(length > 110 && length < 200, `${f.name} ${length}`);
  }
  const strike = sideSixData.frames[3].blade;
  assert.ok(strike.tip.x > strike.base.x + 80 && strike.tip.y > strike.base.y);
});

test('옆 2타 6자세: 무기 일체형 올려베기가 코일(2)→상단 팔로우스루(4)→복귀(5)로 명중 구간을 덮는다', () => {
  const combo = PLAYER.combo[1];
  for (const facing of ['right', 'left']) {
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame('attack2', facing, t), 'attack2-side6-4', `${facing} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION.attack2; t += 5) seen.add(heroFrame('attack2', facing, t));
    assert.deepEqual([...seen], [2, 4, 5].map(i => `attack2-side6-${i}`));
  }
  const angle = f => Math.atan2(f.blade.tip.y - f.blade.base.y, f.blade.tip.x - f.blade.base.x) * 180 / Math.PI;
  const [start, load, , strike, follow] = sideSix2Data.frames;
  assert.ok(Math.abs(angle(start) - angle(sideSixData.frames[5])) < 15);
  assert.ok(angle(load) > 120, '낮게 뒤로 당긴 칼은 뒤 아래(8시)');
  assert.ok(angle(strike) < -20 && angle(strike) > -70, '타격은 앞 위(1~2시)로 올려 벤다');
  assert.ok(angle(follow) < -25, '마무리는 위쪽 대각선으로 올려 넘긴다');
  for (const f of sideSix2Data.frames) {
    assert.equal(f.bakedWeapon, true, `${f.name} 무기 일체형`);
    const length = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(length > 110 && length < 200, `${f.name} ${length}`);
  }
});

test('옆 3타 6자세: 찌르기 자세가 명중 구간 전체를 덮고, 2타의 끝에서 시작해 1타의 시작으로 돌아온다', () => {
  const combo = PLAYER.combo[2];
  for (const facing of ['right', 'left']) {
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame('attack3', facing, t), 'attack3-side6-3', `${facing} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION.attack3; t += 5) seen.add(heroFrame('attack3', facing, t));
    assert.deepEqual([...seen], [1, 2, 3, 4, 5].map(i => `attack3-side6-${i}`));
  }
  const angle = f => Math.atan2(f.blade.tip.y - f.blade.base.y, f.blade.tip.x - f.blade.base.x) * 180 / Math.PI;
  const frames = sideSix3Data.frames;
  // 2타의 끝(칼 2시)에서 시작하고, 1타의 시작(칼 4시)으로 끝나 콤보가 다시 돈다
  assert.ok(Math.abs(angle(frames[0]) - angle(sideSix2Data.frames[5])) < 15);
  assert.ok(Math.abs(angle(frames[5]) - angle(sideSixData.frames[0])) < 15);
  // 당김·웅크림·찌르기·유지는 칼이 수평으로 앞(3시)을 향한다
  for (const f of frames.slice(1, 5)) assert.ok(Math.abs(angle(f)) < 8, f.name);
  // 찌르기 자세에서 코등이가 당긴 자세보다 훨씬 앞에 있다 (발 기준점에서 잰 거리)
  const reach = f => f.blade.base.x - f.originX * f.w;
  assert.ok(reach(frames[3]) - reach(frames[1]) > 60);
});

test('정면 1·2·3타 6자세: 타격 자세가 명중 구간을 덮고, 콤보의 끝과 시작이 이어지며, 3타 칼끝은 발 아래까지 닿는다', () => {
  const names = ['attack-front6', 'attack2-front6', 'attack3-front6'];
  for (let stage = 0; stage < 3; stage++) {
    const combo = PLAYER.combo[stage], action = `attack${stage + 1}`;
    for (let t = combo.hitDelayMs; t <= combo.hitDelayMs + PLAYER.hitWindowMs; t += 5) {
      assert.equal(heroFrame(action, 'down', t), `${names[stage]}-3`, `${action} ${t}`);
    }
    const seen = new Set();
    for (let t = 0; t < ACTION_DURATION[action]; t += 5) seen.add(heroFrame(action, 'down', t));
    const expectedPoses = stage === 2 ? [1, 2, 3, 4, 5] : [2, 3, 4, 5];
    assert.deepEqual([...seen], expectedPoses.map(i => `${names[stage]}-${i}`));
  }
  const angle = f => Math.atan2(f.blade.tip.y - f.blade.base.y, f.blade.tip.x - f.blade.base.x) * 180 / Math.PI;
  // 각 공격의 마지막 자세와 다음 공격의 첫 자세는 칼 방향이 같다 (3타 → 1타로 다시 돈다)
  for (let stage = 0; stage < 3; stage++) {
    const end = frontSix[stage].frames[5], next = frontSix[(stage + 1) % 3].frames[0];
    assert.ok(Math.abs(angle(end) - angle(next)) < 5, `${end.name} → ${next.name}`);
  }
  // 3타 찌르기(3·4번)는 무기 일체형 원화로 화면 쪽(아래)을 향하고, 칼끝이 발 부근 아래까지 뻗는다
  for (const f of frontSix[2].frames.slice(3, 5)) {
    assert.equal(f.bakedWeapon, true);
    assert.ok(Math.abs(angle(f) - 90) < 5, f.name);
    assert.ok(f.blade.tip.y > f.blade.base.y + 45, `${f.name} 아래로 찌른다`);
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
    paintArmorMaterials(pixels, 20, 20, palette);
    const read = (x, y) => [...pixels.subarray((y * 20 + x) * 4, (y * 20 + x + 1) * 4)];
    return { coat: read(10, 10), shadow: read(10, 12), highlight: read(10, 13), skin: read(10, 2), clear: read(0, 0) };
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
});
