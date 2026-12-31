// 15장 보스 「벽을 내려온 자」의 규칙(src/combat/wallDescender.ts)과 기술 객체(bosses/WallDescenderSkills.ts)
import assert from 'node:assert/strict';
import test from 'node:test';
import { WallDescenderSkills } from '../src/combat/bosses/WallDescenderSkills.ts';
import {
  WALL_DECKS, WALL_DESCENDER as W, WALL_PHRASES, drawWallSkill, hazeOrder, hazeSpots, isPressed, lampsDue, plungeHeight, runToEdge, underPlunge, wallSpot,
} from '../src/combat/wallDescender.ts';
import { PLAYER_SPEED } from '../src/config.ts';

const ARENA = { x: 0, y: 0, rx: 728, ry: 403 }, LAMP = { x: 0, y: 150 };
const share = at => (at.x / ARENA.rx) ** 2 + (at.y / ARENA.ry) ** 2;

function fight(skill, phase = 1) {
  const character = { x: 0, y: 0, hp: 1000, maxHp: 1000, alive: true, setMotion() {}, flash() {}, placeAt(x, y) { this.x = x; this.y = y; } };
  const body = {
    character, kind: 'wall-descender', stats: { speed: 100, height: 260, damage: 10 }, phase, aim: { x: 1, y: 0 }, facing: { x: 1, y: 0 },
    sprite: { showPose() {}, endPose() {}, setMovement() {} }, stunned: false, state: 'chase', owesString: false,
    dropAttack() {}, enterSkill() { this.state = 'skill'; }, recover() { this.state = 'recover'; }, chase() { this.state = 'chase'; },
    cueSwing() {}, ghost() {}, speedScale: () => 1, clearStrikeFx() {},
    shift(dx, dy) { character.x += dx; character.y += dy; return true; },
    stepToward(x, y, step) { const d = Math.hypot(x - character.x, y - character.y); if (d < 6) return false; character.x += ((x - character.x) / d) * step; character.y += ((y - character.y) / d) * step; return true; },
  };
  const skills = new WallDescenderSkills(body, new Proxy({}, { get: () => () => undefined }));
  Object.assign(skills, { arena: ARENA, lamp: LAMP });
  skills.start(0);
  if (skill && skill !== 'lamp') Object.assign(skills, { deck: Array(40).fill(skill), deckPhase: phase });
  const f = {
    body, skills, time: 0, glints: [], strikes: [], hero: { x: 200, y: 60, alive: true, isAttacking: false }, onStrike: () => false, onBlow: () => {}, plunges: 0,
    run(ms, each) {
      for (const until = f.time + ms; f.time < until;) {
        f.time += 16;
        const turn = {
          time: f.time, dt: 0.016, player: f.hero, opponent: f.hero, area: { contains: () => true }, struck() {}, signal() {},
          blow: (_kind, hit) => { f.plunges += hit ? 1 : 0; f.onBlow(hit); }, strike: hit => { f.strikes.push(hit); return f.onStrike(hit); },
          glint: (_x, _y, kind, leadMs) => f.glints.push({ kind, at: f.time, lands: f.time + leadMs }),
        };
        skills.linger(turn);
        if (body.state === 'skill') skills.update(turn);
        else if (!skills.choose(turn)) skills.approach(turn);
        if (each?.(skills.casting)) return true;
      }
      return false;
    },
    until: (check, ms = 20000) => assert.ok(f.run(ms, check), '기다린 일이 일어난다'),
  };
  return f;
}
const opened = why => cast => cast?.step === 'open' && cast.why === why;

test('벽 자리는 결계 안쪽 위 테이고, 돌진은 결계 끝에서 멈추며, 아지랑이의 진짜는 첫째로 달려들지 않는다', () => {
  for (const x of [-2000, -300, 0, 300, 2000]) { const at = wallSpot(ARENA, x); assert.ok(at.y < 0 && share(at) < 1 && share(at) > 0.8); }
  const run = runToEdge(ARENA, { x: 0, y: -300 }, { x: 0, y: 1 });
  assert.ok(Math.abs(share({ x: 0, y: -300 + run }) - W.rush.edge ** 2) < 1e-6);
  assert.equal(runToEdge(ARENA, { x: 0, y: 402 }, { x: 0, y: 1 }), 0);
  const spots = hazeSpots(ARENA, 700);
  for (let i = 1; i < 3; i++) assert.ok(spots[i].x - spots[i - 1].x > W.rush.rx * 2);
  for (let i = 0; i < 60; i++) { const { order, real } = hazeOrder(Math.random); assert.notEqual(order[0], real); assert.deepEqual([...order].sort(), [0, 1, 2]); }
});

test('같은 기술이 곧바로 이어지지 않고, 불빛은 체력이 반과 사분의 일로 내려갈 때 한 번씩이다', () => {
  let last;
  const deck = [];
  for (let i = 0; i < 200; i++) { const next = drawWallSkill(deck, WALL_DECKS[1], last, Math.random); assert.notEqual(next, last); last = next; }
  assert.deepEqual([1, 0.51, 0.5, 0.26, 0.25, 0.01].map(lampsDue), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(['parried', 'returned', 'stopped', 'buried', 'dazzled'].filter(isPressed), ['returned', 'stopped', 'buried']);
});

test('모든 공격은 미리 읽을 수 있다: 내리꽂기의 그림자는 시온보다 느리고, 굳은 뒤에 걸어서도 가장자리를 벗어난다', () => {
  assert.ok(W.plunge.followSpeed < PLAYER_SPEED);
  assert.ok(W.plunge.lockMs / 1000 * PLAYER_SPEED > W.plunge.ry, '굳은 뒤 짧은 쪽으로 걸어 나올 수 있다');
  assert.ok(underPlunge({ x: 0, y: 0 }, { x: 100, y: 0 }) && !underPlunge({ x: 0, y: 0 }, { x: 0, y: 90 }));
  assert.equal(plungeHeight(90, 0, 1000), 90);
  assert.equal(plungeHeight(90, 1000, 1000), 0);
  for (const phrases of Object.values(WALL_PHRASES)) for (const phase of phrases) for (const beats of phase) assert.ok(beats.every(b => b.windupMs >= 440), '타마다 읽을 틈이 있다');
});

test('앞발은 금빛이고, 모두 정밀 패링하면 휘청이며, 하나라도 놓치면 휘청이지 않는다', () => {
  const f = fight('claws');
  f.onStrike = hit => { if (hit.melee && !hit.chargeOnly) f.skills.parried(f.time, true); return true; };
  f.until(opened('parried'));
  assert.deepEqual(new Set(f.glints.map(g => g.kind)), new Set(['parry']));
  assert.equal(f.skills.presses, W.presses, '앞발을 받은 틈은 카이렌이 누르지 않는다');
  const g = fight('claws');
  let n = 0;
  g.onStrike = () => { g.skills.parried(g.time, ++n !== 2); return true; };
  g.run(6000, () => n > 3);
  assert.ok(n >= 3);
  assert.notEqual(g.skills.casting?.step, 'open');
});

test('안광이 뜬 뒤 알린 때에 맞춰 앞발이 닿는다', () => {
  const f = fight('claws'), hits = [];
  f.onStrike = () => { hits.push(f.time); return true; };
  f.run(9000);
  assert.ok(hits.length >= 3);
  for (const t of hits) assert.ok(f.glints.some(g => Math.abs(g.lands - t) <= 34), `${t}`);
});

test('벽을 박찬 돌진은 붉은빛이고, 차지 패링으로만 세우며, 세우면 카이렌이 누른다', () => {
  const f = fight('rush');
  f.onStrike = hit => { assert.equal(hit.chargeOnly, true); return f.skills.unbound(f.time); };
  f.until(opened('stopped'));
  assert.equal(f.glints[0].kind, 'charge');
  assert.equal(f.skills.presses, W.presses - 1);
  assert.ok(f.skills.casting.pressed && f.skills.casting.openMs === W.openMs.stopped + W.pressMs);
  assert.ok(share(f.body.character) <= 1.02);
});

test('벽에 붙은 동안에는 칼이 닿지 않고, 되돌린 돌 두 개에 맞으면 떨어진다', () => {
  const f = fight('gravel');
  f.until(cast => cast?.step === 'windup');
  assert.ok(f.skills.untouchable && f.skills.up > 60 && f.skills.perch);
  f.onStrike = () => { f.skills.shotParried(f.time); assert.ok(!f.skills.untouchable, '되돌린 돌은 벽까지 닿는다'); f.skills.reflected(f.time); return true; };
  f.until(opened('returned'));
  f.run(400);
  assert.ok(!f.skills.untouchable && f.skills.opened && f.skills.damageTakenScale === W.damageTaken.open);
});

test('내리꽂기: 가만히 있으면 맞고, 아슬아슬하게 굴러 비키면 처박히고, 미리 멀리 달아나면 틈이 없다', () => {
  const still = fight('plunge');
  still.until(() => still.plunges > 0);
  const roll = fight('plunge');
  roll.onBlow = () => roll.skills.evaded(roll.time);
  roll.until(opened('buried'));
  assert.equal(roll.glints[0].kind, 'dodge');
  const far = fight('plunge');
  far.onBlow = () => far.skills.evaded(far.time);
  assert.equal(far.run(9000, cast => { if (cast?.step === 'windup' && cast.glinted) far.hero.x = far.body.character.x > 0 ? -500 : 500; return opened('buried')(cast); }), false);
});

test('아지랑이: 진짜만 맞고, 진짜를 세우면 떨어진다', () => {
  const f = fight('haze', 2);
  f.onStrike = () => { const { casting: c } = f.skills; assert.equal(c.order[c.round], c.real); return f.skills.unbound(f.time); };
  f.until(opened('stopped'));
});

test('불빛: 체력이 반으로 내려가면 절벽 위로 달아나고, 불이 켜지면 불빛 자리로 떨어져 눈이 먼다', () => {
  const f = fight();
  f.hero.x = 600;
  f.body.character.hp = 499;
  f.until(cast => cast?.skill === 'lamp' && cast.step === 'windup');
  assert.ok(!f.skills.lampLit, '달아난 뒤에야 불이 켜진다');
  f.until(cast => cast?.skill === 'lamp' && f.skills.lampLit);
  f.until(opened('dazzled'));
  assert.ok(Math.hypot(f.body.character.x - LAMP.x, f.body.character.y - LAMP.y) < 5);
  assert.equal(f.skills.presses, W.presses, '눈이 먼 틈은 카이렌의 몫을 쓰지 않는다');
  f.until(cast => cast?.step === 'windup' && cast.skill !== 'lamp');
});

test('카이렌은 여섯 번만 누르고, 다 쓴 뒤에는 틈이 짧아질 뿐 여전히 무너진다', () => {
  const f = fight('rush');
  f.onStrike = () => f.skills.unbound(f.time);
  const opens = [];
  let seen;
  f.run(120000, cast => { if (cast?.step === 'open' && cast !== seen) { seen = cast; opens.push(cast.openMs); } return opens.length >= 8; });
  assert.deepEqual(opens.map(ms => ms > W.openMs.stopped), [true, true, true, true, true, true, false, false]);
});

test('끊기거나 쓰러지면 돌과 뜬 몸을 치운다', () => {
  const f = fight('gravel');
  f.until(() => f.skills.stones.length > 0);
  f.skills.cancel(f.time);
  assert.deepEqual([f.skills.stones.length, f.skills.up], [0, 0]);
  f.skills.clear();
  assert.equal(f.skills.casting, undefined);
});

test('자세 관리: 등장·기술 종료 뒤 endPose로 걷기가 풀리고, 무너지면 descender-fallen을 쓴다', () => {
  const poses = [];
  let ended = 0;
  const f = fight('claws');
  f.body.sprite = {
    showPose(name, index) { poses.push(`${name}:${index}`); },
    endPose() { ended++; },
    setMovement() {},
  };
  // 등장 420ms 이후 걷기 복귀
  f.skills.start(0);
  f.skills.draw(500);
  assert.ok(ended >= 1, '등장 포즈가 풀린다');
  // 기술이 끝나 recover→종료(dropped)로 가면 endPose 호출
  const beforeEnd = ended;
  f.until(cast => cast?.step === 'recover');
  f.skills.draw(f.time + 200);
  assert.ok(ended > beforeEnd, 'recover 뒤에 포즈가 풀린다');
  // 무너지면 descender-recoil 대신 descender-fallen을 사용한다
  const g = fight('rush');
  const gPoses = [];
  g.body.sprite = { showPose(name, index) { gPoses.push(`${name}:${index}`); }, endPose() {}, setMovement() {} };
  g.onStrike = () => g.skills.unbound(g.time);
  g.until(opened('stopped'));
  assert.equal(g.skills.up, 0, '돌진을 차지 패링으로 세우면 즉시 착지해 반사 피해를 받는다');
  assert.equal(g.skills.untouchable, false);
  g.skills.draw(g.time);
  assert.equal(gPoses.at(-1), 'descender-fallen:0');
});
