import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { swingTrailArc, swingTrailEdge } from '../src/entities/attackMotion.ts';
import { attackBodyMotion } from '../src/entities/attackBodyMotion.ts';
import { PLAYER, VERTICAL_SPEED_RATIO } from '../src/config.ts';
import { attackFacingFor, attackVector, cardinalPoseFacing, heroFrame, insideAttackLane, insideFrontReach, insideMeleeArc, insideSpinCleave, strikePoseStart } from '../src/entities/heroFrames.ts';
import { weaponSmearStyle } from '../src/entities/weaponPose.ts';

const EIGHT_DIRS = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];
const correctionData = JSON.parse(readFileSync(new URL('../src/assets/hero/academy/combo-proto/attack-corrections_frames.json', import.meta.url)));
const corrected = (data) => ({ frames: data.frames.map(f => correctionData.frames.find(c => c.name === f.name) ?? f) });
const frontData = corrected(JSON.parse(readFileSync(new URL('../src/assets/hero/academy/combo-proto/attack-front_frames.json', import.meta.url))));
const downDiagData = corrected(JSON.parse(readFileSync(new URL('../src/assets/hero/academy/combo-proto/attack-down-diag_frames.json', import.meta.url))));
const perspData = JSON.parse(readFileSync(new URL('../src/assets/hero/weapons/perspective_atlas.json', import.meta.url)));
const backSix = (stage) => JSON.parse(readFileSync(new URL(`../src/assets/hero/academy/attack-six/attack${stage}-back_frames.json`, import.meta.url))).frames;
const frontSix = (stage) => JSON.parse(readFileSync(new URL(`../src/assets/hero/academy/attack-six/attack${stage}-front_frames.json`, import.meta.url))).frames;
const downDiagSix = (stage) => JSON.parse(readFileSync(new URL(`../src/assets/hero/academy/attack-six/attack${stage}-down-diag_frames.json`, import.meta.url))).frames;
const upDiagSix = (stage) => JSON.parse(readFileSync(new URL(`../src/assets/hero/academy/attack-six/attack${stage}-up-diag_frames.json`, import.meta.url))).frames;

test('공격 판정·벡터는 8방향을 유지하고 캐릭터 포즈는 고퀄리티 4방향 6자세로 통일한다', () => {
  for (const facing of EIGHT_DIRS) {
    assert.equal(attackFacingFor(facing, 1), facing);
    const dir = attackVector(facing);
    assert.ok(Math.abs(Math.hypot(dir.x, dir.y) - 1) < 1e-9, facing);
    const x = dir.x * 100, y = dir.y * 100 * VERTICAL_SPEED_RATIO;
    assert.equal(insideAttackLane(x, y, dir, PLAYER.attackLane, VERTICAL_SPEED_RATIO), true, facing);
    assert.equal(insideAttackLane(-x, -y, dir, PLAYER.attackLane, VERTICAL_SPEED_RATIO), false, facing);
  }
  assert.equal(cardinalPoseFacing('down'), 'down');
  assert.equal(cardinalPoseFacing('up'), 'up');
  for (const facing of ['right', 'down-right', 'up-right']) assert.equal(cardinalPoseFacing(facing), 'right');
  for (const facing of ['left', 'down-left', 'up-left']) assert.equal(cardinalPoseFacing(facing), 'left');
  for (let stage = 0; stage < 3; stage++) {
    const t = PLAYER.combo[stage].hitDelayMs + 20;
    const prefix = `attack${stage ? stage + 1 : ''}`;
    // 정면·뒷면은 3번, 좌/우와 대각선 1타는 전신 팔로우스루(4번)·2타 역횡베기/3타 회전 대베기는 3번
    assert.equal(heroFrame(`attack${stage + 1}`, 'down', t), `${prefix}-front6-3`);
    assert.equal(heroFrame(`attack${stage + 1}`, 'up', t), `${prefix}-back6-3`);
    const sideStrike = stage === 0 ? 4 : 3;
    for (const facing of ['right', 'left', 'down-right', 'down-left', 'up-right', 'up-left']) {
      assert.equal(heroFrame(`attack${stage + 1}`, facing, t), `${prefix}-side6-${sideStrike}`, `${stage} ${facing}`);
    }
  }
});

test('신규 정면·앞대각선 시트는 모든 프레임에서 검이 주먹에 밀착되고 1·2·3타 궤적을 따른다', () => {
  for (const [label, sheet] of [['front', frontData], ['down-diag', downDiagData]]) {
    assert.equal(sheet.frames.length, 12, label);
    for (const f of sheet.frames) {
      assert.ok(f.grip && f.blade, f.name);
      // 검 시작점(가드)이 실제 주먹 좌표에서 15px 이내로 밀착되어야 공중에 뜨지 않는다.
      assert.ok(Math.hypot(f.blade.base.x - f.grip.x, f.blade.base.y - f.grip.y) <= 15, `${f.name} 주먹 밀착`);
      assert.ok(Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y) >= 110, `${f.name} 칼날 길이`);
    }
    // 1타: 오른쪽 위(col 0) → 아래(col 2)
    assert.ok(sheet.frames[0].blade.tip.y < sheet.frames[0].grip.y, `${label} 1타 시작은 위쪽`);
    assert.ok(sheet.frames[0].blade.tip.x > sheet.frames[0].grip.x, `${label} 1타 시작은 오른쪽`);
    assert.ok(sheet.frames[2].blade.tip.y > sheet.frames[2].grip.y + 40, `${label} 1타 끝은 아래쪽`);
    // Rising slashes must reach ahead on the ground instead of ending across the chest.
    assert.ok(sheet.frames[6].blade.tip.y > sheet.frames[6].grip.y + 70, `${label} 2타 전방 도달`);
  }
  // 정면 1타 끝은 왼쪽 아래, 3타 찌르기는 전방 원근 검 사용 (구 proto 자산 검사)
  assert.ok(frontData.frames[2].blade.tip.x < frontData.frames[2].grip.x, '정면 1타 끝은 왼쪽 아래');
  assert.equal(frontData.frames[10].weaponPerspective, 'down');
  for (const index of [6, 10]) {
    const { base, tip } = downDiagData.frames[index].blade;
    assert.ok(tip.x > base.x + 100);
    assert.ok((tip.y - base.y) / (tip.x - base.x) > .65, '대각선 칼끝이 전방 바닥을 향한다');
  }
  // 위쪽(뒷모습)은 6자세 무기 일체형 원화(attack-back6 등)의 타격 자세(3번). 1타는 위로 베고 2·3타는 역횡베기·회전 대베기로 가로·대각선으로 크게 가른다.
  for (const stage of [0, 1, 2]) {
    const name = `attack${stage ? stage + 1 : ''}-back6-3`;
    assert.equal(heroFrame(`attack${stage + 1}`, 'up', PLAYER.combo[stage].hitDelayMs + 10), name);
    const f = backSix(stage + 1).find(frame => frame.name === name);
    assert.equal(f.bakedWeapon, true, `${name} 무기 일체형`);
    const len = Math.hypot(f.blade.tip.x - f.blade.base.x, f.blade.tip.y - f.blade.base.y);
    assert.ok(len >= 70, `${name} 유효 칼날 길이`);
    assert.ok(f.blade.tip.y < f.blade.base.y, `${name} 칼끝이 전방 위쪽을 향한다`);
  }
  assert.ok(backSix(3).every(f => f.bakedWeapon && f.blade), '위쪽 3타 회전 대베기는 무기 일체형');
});

test('정면 콤보(1타 내려베기 → 2타 백핸드 역횡베기 → 3타 회전 대베기)는 모든 프레임이 무기 일체형이고 칼 궤적이 자연스럽게 이어진다', () => {
  const firstEnd = frontSix(1).at(-1);
  const secondStart = frontSix(2)[0];
  assert.equal(firstEnd.bakedWeapon, true);
  assert.equal(secondStart.bakedWeapon, true);
  assert.ok(firstEnd.blade.tip.x > firstEnd.blade.base.x && firstEnd.blade.tip.y > firstEnd.blade.base.y);
  assert.ok(secondStart.blade.tip.x > secondStart.blade.base.x && secondStart.blade.tip.y > secondStart.blade.base.y);
  // 2타 백핸드 역횡베기(3·4번)는 왼쪽(화면 왼쪽)으로 넓게 횡베기
  const hit2 = frontSix(2)[3], follow2 = frontSix(2)[4];
  assert.ok(hit2.blade.tip.x < hit2.blade.base.x - 80, '정면 2타는 왼쪽으로 역횡베기');
  assert.ok(follow2.blade.tip.x < follow2.blade.base.x - 80, '정면 2타 잔심도 왼쪽으로 넓게 뻗는다');
  // 3타 회전 대베기(3·4번)는 오른쪽으로 크게 감아 돌며 마무리
  const hit3 = frontSix(3)[3], follow3 = frontSix(3)[4];
  assert.ok(hit3.blade.tip.x > hit3.blade.base.x + 80, '정면 3타 회전 피크는 넓게 휘두른다');
  assert.ok(follow3.blade.tip.x > follow3.blade.base.x + 80, '정면 3타 회전 잔심');
});

test('위쪽 콤보는 다음 공격 입력 전에 복귀 자세(5번)에 도달하고 타격 시각을 옆과 공유한다', () => {
  for (const [stage, combo] of PLAYER.combo.entries()) {
    const action = `attack${stage + 1}`;
    const lastFrame = heroFrame(action, 'up', combo.intervalMs - 1000 / 60);
    assert.ok(lastFrame.endsWith('-5') || lastFrame === 'attack-back6-0', `${action} -> ${lastFrame}`);
    assert.equal(strikePoseStart(stage, 'up'), strikePoseStart(stage, 'right'));
  }
});

test('원근 검은 장착 무기마다 칼날과 손잡이의 기준점이 같다', () => {
  for (const id of ['wooden-sword', 'iron-sword', 'short-sword', 'long-sword']) {
    for (const angle of ['down', 'up']) {
      const name = `${id}-${angle}`;
      const blade = perspData.frames.find(f => f.name === name);
      const grip = perspData.frames.find(f => f.name === `${name}-grip`);
      assert.ok(blade && grip, name);
      for (const key of ['w', 'h', 'originX', 'originY', 'bladeLength']) assert.equal(grip[key], blade[key]);
      assert.ok(Math.abs(grip.y - blade.y) >= blade.h);
    }
  }
});

test('베기 궤적은 움직이는 손과 검의 각도를 보간하고 양 끝이 실물 칼끝에 닿는다', () => {
  const from = { base: { x: 12, y: 80 }, tip: { x: 12, y: 0 } };
  const to = { base: { x: 20, y: 90 }, tip: { x: 140, y: 90 } };
  const arc = swingTrailArc(from, to);
  assert.deepEqual(arc[0], from);
  assert.deepEqual(arc.at(-1), to);
  const middle = arc[Math.floor(arc.length / 2)];
  assert.deepEqual(middle.base, { x: 16, y: 85 });
  assert.ok(Math.abs(middle.tip.x - (16 + Math.SQRT1_2 * 100)) < 1e-9);
  assert.ok(Math.abs(middle.tip.y - (85 - Math.SQRT1_2 * 100)) < 1e-9);
  const mirror = b => ({ base: { x: -b.base.x, y: b.base.y }, tip: { x: -b.tip.x, y: b.tip.y } });
  const left = swingTrailArc(mirror(from), mirror(to));
  for (const [i, blade] of arc.entries()) {
    assert.deepEqual(left[i].base, mirror(blade).base);
    assert.ok(Math.abs(left[i].tip.x + blade.tip.x) < 1e-9);
    assert.ok(Math.abs(left[i].tip.y - blade.tip.y) < 1e-9);
  }
});

test('칼이 검기 진행 방향과 나란하거나 반대로 돌아도 베기 띠가 접히지 않는다', () => {
  const edge = swingTrailEdge([
    { base: { x: 0, y: 20 }, tip: { x: 0, y: 0 } },
    { base: { x: -10, y: 0 }, tip: { x: 10, y: 0 } },
    { base: { x: 20, y: -20 }, tip: { x: 20, y: 0 } },
    { base: { x: 30, y: 20 }, tip: { x: 30, y: 0 } },
  ]);
  assert.equal(edge.length, 4);
  for (const { offset } of edge.slice(1)) {
    assert.equal(Math.abs(offset.x), 0);
    assert.ok(offset.y > 0);
  }
  assert.deepEqual(edge.at(-1).tip, { x: 30, y: 0 });
});

test('검기 시작 시각에 해당 방향의 타격 자세가 처음 표시된다', () => {
  for (const facing of EIGHT_DIRS) for (const stage of [0, 1, 2]) {
    const action = `attack${stage + 1}`, at = strikePoseStart(stage, facing);
    const index = frame => Number(frame.slice(frame.lastIndexOf('-') + 1));
    const isSideHit1 = stage === 0 && facing !== 'down' && facing !== 'up';
    assert.equal(index(heroFrame(action, facing, at - .001)), 2, `${facing} ${stage} 예비 코일`);
    assert.equal(index(heroFrame(action, facing, at)), isSideHit1 ? 4 : 3, `${facing} ${stage} 타격 스냅`);
  }
});

test('앞대각선 6자세 시트 자산 자체도 검 방향·길이와 주먹 덮개를 유지한다', () => {
  const poses = [
    { hours: [4.5, 12, 10.5, 4, 4.5, 4.5] },
    { hours: [4, 7.5, 4.5, 2, 12.5, 2.5] },
    { hours: [2.5, 4, 4, 4, 4, 4] },
  ];
  for (const [stage, { hours }] of poses.entries()) {
    const frames = downDiagSix(stage + 1);
    assert.equal(frames.length, hours.length);
    for (const [i, frame] of frames.entries()) {
      const { base, tip } = frame.blade;
      const dx = tip.x - base.x, dy = tip.y - base.y;
      assert.ok(Math.abs(Math.hypot(dx, dy) - 135 * 304 / 310) < 0.02, frame.name);
      const direction = (hours[i] - 3) * Math.PI / 6;
      assert.ok((dx * Math.cos(direction) + dy * Math.sin(direction)) / Math.hypot(dx, dy) >= Math.cos(Math.PI / 12), frame.name);
      assert.ok(frame.gripCover, `${frame.name} 주먹이 손잡이를 가린다`);
    }
  }
});

test('위대각선 6자세 시트 자산 자체도 검 방향·길이와 주먹 덮개를 유지한다', () => {
  const poses = [
    { hours: [1.5, 12, 7.5, 1.75, 3.5, 4] },
    { hours: [4, 7.5, 5, 2, 12.5, 2.5] },
    { hours: [2.5, 1.5, 1.5, 1.5, 1.5, 1.5] },
  ];
  for (const [stage, { hours }] of poses.entries()) {
    const frames = upDiagSix(stage + 1);
    assert.equal(frames.length, hours.length);
    for (const [i, frame] of frames.entries()) {
      const { base, tip } = frame.blade;
      const dx = tip.x - base.x, dy = tip.y - base.y;
      assert.ok(Math.abs(Math.hypot(dx, dy) - 135 * 304 / 310) < 0.02, frame.name);
      const direction = (hours[i] - 3) * Math.PI / 6;
      assert.ok((dx * Math.cos(direction) + dy * Math.sin(direction)) / Math.hypot(dx, dy) >= Math.cos(Math.PI / 12), frame.name);
      assert.ok(frame.gripCover, `${frame.name} 주먹이 손잡이를 가린다`);
    }
  }
});

test('위대각선 콤보는 앞 공격의 끝과 다음 공격의 시작이 같은 검 위치를 쓴다', () => {
  const relative = (frame) => [frame.blade.base, frame.blade.tip]
    .flatMap(p => [Math.round(p.x - frame.originX * frame.w), Math.round(p.y - frame.originY * frame.h)]);
  for (const [from, to] of [[1, 2], [2, 3], [3, 1]]) {
    const end = upDiagSix(from).at(-1), start = upDiagSix(to)[0];
    relative(end).forEach((v, i) => assert.ok(Math.abs(v - relative(start)[i]) <= 3, `${from}타 끝 → ${to}타 시작 ${i}: ${v} vs ${relative(start)[i]}`));
  }
});

test('공격 신체 탄성과 고속 스윙 스미어 블렌드: 예비 압축 → 타격 스냅 신장 + 1·2타 검 투명화 → 잔심 안착', () => {
  for (const stage of [0, 1, 2]) {
    const strikeAt = strikePoseStart(stage, 'right');
    const windup = attackBodyMotion(stage, strikeAt * 0.6, 'right');
    const windupLeft = attackBodyMotion(stage, strikeAt * 0.6, 'left');
    assert.equal(windupLeft.bodyAngle, -windup.bodyAngle, `stage ${stage} 좌우 대칭`);
    assert.equal(windupLeft.offsetX, -windup.offsetX, `stage ${stage} 체중 이동 좌우 대칭`);
    assert.ok(windup.bodyAngle < 0 && windup.offsetX < 0, `stage ${stage} 예비 동작은 뒤로 당겨 젖힌다`);
    assert.equal(windup.weaponAlpha, 1, `stage ${stage} 예비 구간은 실물 검 유지`);

    const snap = attackBodyMotion(stage, strikeAt + 22, 'right');
    assert.ok(snap.scaleX > 1.02 && snap.scaleY < 0.99, `stage ${stage} 옆 타격 스냅은 앞으로 자연스럽게 신장`);
    assert.ok(snap.bodyAngle > 0.02 && snap.offsetX > 3, `stage ${stage} 타격 스냅은 상체와 체중을 앞으로 싣는다`);
    if (stage < 2) {
      assert.ok(snap.weaponAlpha < 0.45, `stage ${stage} 고속 베기 피크에서 분리 일자 검을 스미어와 블렌드`);
      assert.ok(Math.abs(snap.swordAngleOffset) > 0.04, `stage ${stage} 검 끝 원심력 회전 오프셋`);
    } else {
      assert.equal(snap.weaponAlpha, 1, '3타 찌르기는 실물 칼날을 또렷하게 유지');
      assert.ok(windup.offsetY > 1 && windup.scaleY < 0.97, '3타 예비는 깊게 웅크린다');
    }

    const settled = attackBodyMotion(stage, strikeAt + 420, 'right');
    assert.equal(settled.scaleX, 1);
    assert.equal(settled.scaleY, 1);
    assert.equal(settled.offsetX, 0);
    assert.equal(settled.swordAngleOffset, 0);
    assert.equal(settled.weaponAlpha, 1);
  }
  const s1 = attackBodyMotion(0, strikePoseStart(0, 'right') + 22, 'right');
  const s2 = attackBodyMotion(1, strikePoseStart(1, 'right') + 22, 'right');
  assert.ok(s1.swordAngleOffset * s2.swordAngleOffset < 0, '1타와 2타는 교차 스윙 회전 방향이 반대다');
  const frontSnap = attackBodyMotion(0, strikePoseStart(0, 'down') + 22, 'down');
  assert.equal(frontSnap.bodyAngle, 0);
  assert.ok(frontSnap.scaleY > 1.02, '정면 타격 스냅은 세로로 신장');
});

test('4종 무기는 각기 구분되는 스미어 팔레트와 폭 배율을 가진다', () => {
  const weapons = ['wooden-sword', 'short-sword', 'long-sword', 'iron-sword'];
  const outers = new Set(weapons.map(id => weaponSmearStyle(id).outer));
  assert.equal(outers.size, 4, '4종 무기 스미어 외곽색이 모두 구분된다');
  assert.ok(weaponSmearStyle('long-sword').widthScale > weaponSmearStyle('short-sword').widthScale);
  assert.deepEqual(weaponSmearStyle(null), weaponSmearStyle('wooden-sword'));
});

test('앞대각선 콤보는 앞 공격의 끝과 다음 공격의 시작이 같은 검 위치를 쓴다', () => {
  const relative = (frame) => [frame.blade.base, frame.blade.tip]
    .flatMap(p => [Math.round(p.x - frame.originX * frame.w), Math.round(p.y - frame.originY * frame.h)]);
  for (const [from, to] of [[1, 2], [2, 3], [3, 1]]) {
    const end = downDiagSix(from).at(-1), start = downDiagSix(to)[0];
    relative(end).forEach((v, i) => assert.ok(Math.abs(v - relative(start)[i]) <= 3, `${from}타 끝 → ${to}타 시작 ${i}: ${v} vs ${relative(start)[i]}`));
  }
});

test('정면 사거리: 앞(아래)으로 지면 거리 reach 안만 맞고, 뒤(위)나 더 먼 적은 맞지 않는다', () => {
  const [near, , thrust] = PLAYER.frontReach;
  // 화면 세로는 지면 거리 × VERTICAL_SPEED_RATIO로 줄어 보인다
  assert.equal(insideFrontReach(110 * VERTICAL_SPEED_RATIO, near, VERTICAL_SPEED_RATIO), true);
  assert.equal(insideFrontReach(150 * VERTICAL_SPEED_RATIO, near, VERTICAL_SPEED_RATIO), false);
  assert.equal(insideFrontReach(150 * VERTICAL_SPEED_RATIO, thrust, VERTICAL_SPEED_RATIO), true);
  assert.equal(insideFrontReach(-20, near, VERTICAL_SPEED_RATIO), false);
});

test('위쪽(뒷모습) 콤보는 앞 공격의 끝과 다음 공격의 시작이 같은 칼 각도로 자연스럽게 이어진다', () => {
  const angle = f => Math.atan2(f.blade.tip.y - f.blade.base.y, f.blade.tip.x - f.blade.base.x) * 180 / Math.PI;
  for (const [from, to] of [[1, 2], [2, 3], [3, 1]]) {
    const end = backSix(from).at(-1), start = backSix(to)[0];
    const diff = Math.abs(((angle(end) - angle(start) + 540) % 360) - 180);
    assert.ok(diff <= 15, `${from}타 끝(${Math.round(angle(end))}°) → ${to}타 시작(${Math.round(angle(start))}°)`);
  }
});

test('아래 대각선 사거리: 지면 거리 reach 안의 앞쪽 아래 적만 맞고, 위쪽이나 더 먼 적은 맞지 않는다', async () => {
  const { insideDiagonalReach } = await import('../src/entities/heroFrames.ts');
  const r = VERTICAL_SPEED_RATIO, d = Math.SQRT1_2;
  assert.equal(insideDiagonalReach(80 * d, 80 * d * r, 120, r), true);
  assert.equal(insideDiagonalReach(110 * d, 110 * d * r, 120, r), true);
  assert.equal(insideDiagonalReach(130 * d, 130 * d * r, 120, r), false);
  assert.equal(insideDiagonalReach(110 * d, 110 * d * r, PLAYER.frontReach[2], r), true);
  assert.equal(insideDiagonalReach(80 * d, -80 * d * r, 120, r), false);
});

test('8방향 통합 근접 판정(insideMeleeArc)은 사거리 안·초근접 밀착·큰 적 몸통을 누락 없이 맞히고 등 뒤·사거리 밖은 제외한다', () => {
  const r = VERTICAL_SPEED_RATIO;
  // 우측 일반 베기: 사거리 안의 정면·약간 위아래·초근접 겹침(-10px) 모두 적중
  assert.equal(insideMeleeArc(130, 0, { x: 1, y: 0 }, 148, 66, 24, r), true);
  assert.equal(insideMeleeArc(95, 42, { x: 1, y: 0 }, 148, 66, 24, r), true);
  assert.equal(insideMeleeArc(-12, 0, { x: 1, y: 0 }, 148, 66, 30, r), true, '초근접 밀착 겹침 보정');
  // 등 뒤 멀리 있거나 사거리 밖이면 적중하지 않는다
  assert.equal(insideMeleeArc(-55, 0, { x: 1, y: 0 }, 148, 66, 24, r), false);
  assert.equal(insideMeleeArc(210, 0, { x: 1, y: 0 }, 148, 66, 24, r), false);
  // 대각선·상하 공격도 지면 거리 기준으로 일관되게 맞는다
  const d = Math.SQRT1_2;
  assert.equal(insideMeleeArc(100 * d, -100 * d * r, { x: d, y: -d }, 134, 66, 24, r), true);
  assert.equal(insideMeleeArc(0, 115 * r, { x: 0, y: 1 }, 134, 66, 24, r), true);
});

test('3타 돌진 회전 대베기 판정(insideSpinCleave)은 전방·양옆·초근접을 넓게 휩쓸고 먼 정후방만 제외한다', () => {
  const r = VERTICAL_SPEED_RATIO;
  // 전방, 좌우 측면, 근접 후방 모두 적중
  assert.equal(insideSpinCleave(145, 0, { x: 1, y: 0 }, 162, 24, r), true, '전방');
  assert.equal(insideSpinCleave(0, 130 * r, { x: 1, y: 0 }, 162, 24, r), true, '아래 측면');
  assert.equal(insideSpinCleave(0, -130 * r, { x: 1, y: 0 }, 162, 24, r), true, '위 측면');
  assert.equal(insideSpinCleave(-60, 0, { x: 1, y: 0 }, 162, 24, r), true, '초근접 후방');
  // 먼 정후방 사각지대 및 사거리 밖은 제외
  assert.equal(insideSpinCleave(-140, 0, { x: 1, y: 0 }, 162, 24, r), false, '먼 정후방 사각지대');
  assert.equal(insideSpinCleave(220, 0, { x: 1, y: 0 }, 162, 24, r), false, '사거리 밖');
});
