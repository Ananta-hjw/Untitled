// 길드 보스 「흉내 내는 자」의 규칙(src/combat/stepMimic.ts)과 기술 객체(bosses/StepMimicSkills.ts)
import assert from 'node:assert/strict';
import test from 'node:test';
import { StepMimicSkills } from '../src/combat/bosses/StepMimicSkills.ts';
import {
  MIMIC_STEPS, STEP_MIMIC as M, StepMemory, allSame, fillSteps, inLane, inSpin, recital, ringTimes, runInside,
} from '../src/combat/stepMimic.ts';
import { PLAYER_SPEED } from '../src/config.ts';

const ARENA = { x: 0, y: 0, rx: 560, ry: 320 };

function fight({ phase = 1, steps = [], hp = 1 } = {}) {
  const character = { x: 150, y: 0, hp: 1000 * hp, maxHp: 1000, alive: true, setMotion() {}, flash() {}, placeAt(x, y) { this.x = x; this.y = y; } };
  const body = {
    character, kind: 'step-mimic', stats: { speed: 150, height: 190, damage: 10 }, phase, aim: { x: -1, y: 0 }, facing: { x: -1, y: 0 },
    sprite: { showPose() {}, endPose() {}, setMovement() {} }, stunned: false, state: 'chase', owesString: false,
    dropAttack() {}, enterSkill() { this.state = 'skill'; }, recover() { this.state = 'recover'; }, chase() { this.state = 'chase'; },
    cueSwing() {}, ghost() {}, speedScale: () => 1, clearStrikeFx() {},
    shift(dx, dy) { character.x += dx; character.y += dy; return true; },
  };
  const skills = new StepMimicSkills(body, new Proxy({}, { get: () => () => undefined }));
  skills.arena = ARENA;
  skills.start(0);
  const f = {
    body, skills, time: 0, glints: [], strikes: [], blows: [], falls: [], teach: steps, said: 0,
    hero: { x: -60, y: 0, hp: 100, alive: true, isAttacking: false }, onStrike: () => false, onBlow: () => {},
    /** 시온이 듣는 동안 steps를 차례로 하고, each가 true를 돌려주면 멈춘다 */
    run(ms, each) {
      for (const until = f.time + ms; f.time < until;) {
        f.time += 16;
        const turn = {
          time: f.time, dt: 0.016, player: f.hero, opponent: f.hero, area: { contains: () => true }, struck() {}, signal() {},
          blow: (kind, hit) => { f.blows.push(kind); f.onBlow(hit); }, strike: hit => { f.strikes.push(hit); return f.onStrike(hit); },
          glint: (_x, _y, kind) => f.glints.push(kind),
        };
        const before = skills.casting?.step;
        if (body.state === 'skill') skills.update(turn);
        else if (!skills.choose(turn)) skills.approach(turn);
        const cast = skills.casting;
        if (cast?.step === 'listen') {
          if (before !== 'listen') f.said = 0;
          if (f.said < f.teach.length && f.time - cast.at > (f.said + 1) * 400) skills.hear(f.teach[f.said++], f.time);
        }
        if (cast?.step === 'open' && before !== 'open') f.falls.push(cast.why);
        if (each?.(cast)) return true;
      }
      return false;
    },
    until: (check, ms = 20000) => assert.ok(f.run(ms, check), '기다린 일이 일어난다'),
  };
  return f;
}
/** 정밀 패링만 하는 손 */
const parries = f => { f.onStrike = hit => { if (!hit.chargeOnly) f.skills.parried(f.time, true); return true; }; };

test('시온의 동작 셋을 차례로 외우고, 잇달아 들린 같은 동작은 하나로 친다', () => {
  const memory = new StepMemory();
  assert.equal(memory.hear('cut', 0), true);
  assert.equal(memory.hear('cut', 200), false, '곧바로 이어진 같은 동작');
  assert.equal(memory.hear('heavy', 260), true, '3타는 이어져도 따로 듣는다');
  assert.equal(memory.hear('roll', 900), true);
  assert.equal(memory.full, true);
  assert.equal(memory.hear('guard', 2000), false);
  assert.deepEqual(memory.steps, ['cut', 'heavy', 'roll']);
  assert.deepEqual(memory.gaps, [260, 640]);
  assert.deepEqual(fillSteps(['roll'], ['cut', 'guard', 'heavy'], () => 0), ['roll', 'guard', 'heavy'], '모자라면 지난번 것으로 채운다');
  assert.ok(fillSteps([], [], Math.random).every(step => MIMIC_STEPS.includes(step)));
});

test('1페이즈는 들은 차례대로, 2페이즈는 거꾸로 치고 마지막을 한 번 더 친다. 같은 것 셋은 가운데를 바꾼다', () => {
  assert.deepEqual(recital(['cut', 'roll', 'guard'], 1, Math.random), ['cut', 'roll', 'guard']);
  assert.deepEqual(recital(['cut', 'roll', 'guard'], 2, Math.random), ['guard', 'roll', 'cut', 'cut']);
  for (let i = 0; i < 40; i++) {
    assert.equal(allSame(recital(['cut', 'cut', 'cut'], 1, Math.random)), false);
    const [first, middle, last] = recital(['guard', 'guard', 'cut'], 1, Math.random, true);
    assert.ok(first === 'guard' && middle !== 'guard' && last === 'cut', '이미 맞받힌 차례는 가운데가 바뀐다');
  }
});

test('소리 고리의 박자는 시온의 박자를 따르되 읽을 수 있는 만큼만이다', () => {
  const { min, max } = M.echo.gap;
  assert.deepEqual(ringTimes([700, 900]), [0, 700, 1600]);
  assert.deepEqual(ringTimes([100, 9000]), [0, min, min + max]);
  assert.equal(ringTimes([]).length, M.echo.rings);
});

test('모든 공격은 읽고 벗어날 수 있다: 굳은 길은 걸어서 나오고, 붉은 회전은 걸어서 벗어난다', () => {
  assert.ok((M.roll.lockMs - 120) / 1000 * PLAYER_SPEED > M.roll.halfWidth, '굳은 것을 보고 걸어서 옆으로 비켜설 수 있다');
  for (const step of MIMIC_STEPS) for (const ms of M[step].windupMs) assert.ok(ms >= 400, `${step} ${ms}`);
  const from = { x: 0, y: 0 }, aim = { x: 1, y: 0 };
  assert.equal(inLane(from, aim, 600, { x: 300, y: M.roll.halfWidth - 2 }), true);
  assert.equal(inLane(from, aim, 600, { x: 300, y: M.roll.halfWidth + 2 }), false);
  assert.equal(inLane(from, aim, 600, { x: 700, y: 0 }), false);
  assert.equal(inSpin(from, { x: 200, y: 0 }), true);
  assert.equal(inSpin(from, { x: 0, y: M.heavy.ry + 4 }), false);
  assert.ok(runInside(ARENA, { x: 400, y: 0 }, aim, 640) < 200, '결계 밖으로 나가지 않는다');
});

test('베기 셋을 가르치면 한 번은 제 발에 걸려 넘어지고, 다음부터는 되돌려 친다', () => {
  const f = fight({ steps: ['cut', 'cut', 'cut'] });
  f.until(() => f.falls.length === 1);
  assert.deepEqual(f.falls, ['tripped']);
  assert.ok(f.skills.damageTakenScale > 1, '무너진 동안은 더 아프다');
  f.until(cast => cast?.skill === 'recite');
  assert.equal(allSame(f.skills.casting.beats), false);
  f.until(cast => cast?.step === 'listen');
  assert.equal(f.falls.length, 1);
});

test('아무것도 하지 않으면 제 기억으로 채울 뿐, 걸려 넘어지지는 않는다', () => {
  const f = fight();
  f.run(30000);
  assert.equal(f.falls.includes('tripped'), false);
  assert.ok(f.strikes.length + f.blows.length > 0);
});

test('되돌아온 셋을 모두 맞받으면 크게 무너진다: 베기는 정밀 패링, 회피는 비켜서기, 막기는 내버려 두기', () => {
  const f = fight({ steps: ['cut', 'roll', 'guard'] });
  parries(f);
  f.until(cast => {
    // 보랏빛 길이 굳으면 옆으로 비켜선다.
    if (cast?.step === 'strike' && cast.beats[cast.round] === 'roll' && cast.done === 0 && !cast.threatened) f.hero.y = f.body.character.y + 90;
    return f.falls.length > 0;
  });
  assert.deepEqual(f.falls, ['answered']);
  assert.deepEqual(new Set(f.glints), new Set(['parry', 'dodge']));
});

test('하나라도 맞으면 무너지지 않고, 보통 막기도 맞받은 것이 아니다', () => {
  const f = fight({ steps: ['cut', 'guard', 'cut'] });
  f.onStrike = () => { f.skills.parried(f.time, false); return true; };
  f.until(cast => cast?.step === 'breath');
  assert.deepEqual(f.falls, []);
  const g = fight({ steps: ['roll', 'guard', 'cut'] });
  parries(g);
  g.onBlow = hit => { if (hit) g.hero.hp -= 10; };
  g.until(cast => cast?.step === 'breath');
  assert.equal(g.skills.casting.answers, 2, '굴러 온 몸에 맞았다');
});

test('막는 몸을 건드리면 칼이 튕기고 곧바로 되받아 치며, 꿰뚫는 칼은 튕기지 않는다', () => {
  const f = fight({ steps: ['guard', 'cut', 'roll'] });
  f.until(cast => cast?.step === 'windup' && f.time - cast.at > M.guard.settleMs + 40);
  assert.equal(f.skills.bladeContact(f.time, 0, 0, true), false);
  assert.equal(f.skills.bladeContact(f.time, 0, 0, false), true);
  assert.equal(f.skills.casting.step, 'riposte');
  parries(f);
  f.until(cast => cast?.step === 'gap');
  assert.equal(f.strikes.length, 1);
  assert.equal(f.glints.at(-1), 'parry', '되받은 칼도 안광을 보고 막을 수 있다');
  assert.equal(f.skills.casting.answers, 0, '건드렸으면 맞받은 것이 아니다');
});

test('붉은 회전은 차지 패링으로 그 자리에서 세운다', () => {
  const f = fight({ steps: ['heavy', 'guard', 'guard'] });
  f.onStrike = hit => { assert.equal(hit.chargeOnly, true); f.skills.unbound(f.time); return true; };
  f.until(() => f.falls.length > 0);
  assert.deepEqual(f.falls, ['answered']);
  assert.ok(f.glints.includes('charge'));
});

test('체력이 바닥나기 전 한 번, 결계 한가운데에서 소리 고리 셋을 울린다. 모두 정밀 패링하면 길게 열린다', () => {
  const f = fight({ phase: 2, hp: 0.2 });
  parries(f);
  f.until(cast => cast?.skill === 'echo' && cast.step === 'strike');
  assert.ok(Math.hypot(f.body.character.x, f.body.character.y) < 1);
  f.until(() => f.falls.length > 0);
  assert.deepEqual(f.falls, ['silenced']);
  assert.equal(f.strikes.length, M.echo.rings);
  assert.ok(f.strikes.every(hit => hit.remoteParry && !hit.chargeOnly));
  const g = fight({ phase: 2, hp: 0.2 });
  g.until(cast => cast?.skill === 'echo');
  g.run(60000, cast => cast?.skill !== 'echo' && cast !== undefined);
  g.run(20000, cast => { assert.notEqual(cast?.skill, 'echo', '한 번뿐이다'); return false; });
});
