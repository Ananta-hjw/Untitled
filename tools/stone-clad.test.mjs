// 13장 보스 「돌을 껴입는 자」의 규칙(src/combat/stoneClad.ts)과 기술 객체(bosses/StoneCladSkills.ts)
import assert from 'node:assert/strict';
import test from 'node:test';
import { StoneCladSkills } from '../src/combat/bosses/StoneCladSkills.ts';
import { SHATTER } from '../src/combat/shatter.ts';
import {
  CLAD_DECKS, PHRASES, STONE_CLAD as S, STONE_PARTS, StoneArmor, dashContactMs, drawCladSkill, grainSide, heldInArena, isBodyBlow, onSpikes, otherRows,
  scatterRocks, sideOf, spikeRows, spikeSpots, standBeside, stormDirections, stormsDue, underDive, underRock, windupOf,
} from '../src/combat/stoneClad.ts';
import { BLOCK, PLAYER_SPEED } from '../src/config.ts';

const ARENA = { x: 0, y: 0, rx: 728, ry: 403 };
const painter = () => new Proxy({}, { get: (_t, name) => (...args) => (name === 'partAt' ? { x: args[1].x, y: args[1].y } : undefined) });

function fight(over = {}) {
  const character = { x: 0, y: 0, hp: 1000, maxHp: 1000, alive: true, concealed: false, setMotion() {}, flash() {}, setConcealed(on) { this.concealed = on; } };
  const body = {
    character, kind: 'stone-clad', stats: { speed: 100, height: 260, damage: 10 }, phase: 1, aim: { x: 1, y: 0 }, facing: { x: 1, y: 0 },
    sprite: { showPose() {}, endPose() {}, setMovement() {} }, stunned: false, state: 'chase', owesString: false,
    dropAttack() {}, enterSkill() { this.state = 'skill'; }, recover() { this.state = 'recover'; }, chase() { this.state = 'chase'; },
    cueSwing() {}, ghost() {}, speedScale: () => 1, clearStrikeFx() {},
    shift(dx, dy) { character.x += dx; character.y += dy; return true; },
    stepToward(x, y, step) {
      const d = Math.hypot(x - character.x, y - character.y);
      if (d < 6) return false;
      character.x += ((x - character.x) / d) * step; character.y += ((y - character.y) / d) * step;
      return true;
    },
    ...over,
  };
  const skills = new StoneCladSkills(body, painter());
  skills.arena = ARENA;
  skills.start(0);
  const f = {
    body, skills, time: 0, events: [], glints: [], shards: 0, hero: { x: 150, y: 0, alive: true, isAttacking: false }, onStrike: () => false,
    /** ms 동안 한 프레임씩. 숨 고르기가 끝난 몸은 다시 쫓는다 */
    run(ms, each) {
      for (const until = f.time + ms; f.time < until;) {
        f.time += 16;
        const turn = {
          time: f.time, dt: 0.016, player: f.hero, opponent: f.hero, area: {}, struck() {},
          signal: kind => f.events.push(kind), blow: (kind, hit) => f.events.push(hit ? `${kind}!` : kind),
          strike: hit => { if (!hit.melee) f.shards++; else f.events.push(hit.chargeOnly ? 'red' : 'gold'); return f.onStrike(hit); }, glint: (_x, _y, kind, leadMs) => { f.events.push(`glint-${kind}`); f.glints.push({ kind, at: f.time, lands: f.time + leadMs }); },
        };
        skills.linger(turn);
        if (body.state === 'skill') skills.update(turn);
        else if (!skills.choose(turn)) skills.approach(turn);
        if (each?.(skills.casting)) return true;
      }
      return false;
    },
    until: (test, ms = 40000) => assert.ok(f.run(ms, test), '기다린 일이 일어난다'),
  };
  return f;
}

test('친 쪽: 앞은 앞발, 옆은 등, 뒤는 꼬리 (바닥 원근을 편다)', () => {
  const right = { x: 1, y: 0 };
  assert.equal(sideOf(right, 100, 0), 'paw');
  assert.equal(sideOf(right, 0, 60), 'back');
  assert.equal(sideOf(right, 0, -60), 'back');
  assert.equal(sideOf(right, -100, 10), 'tail');
  assert.equal(sideOf({ x: 0, y: 1 }, 0, -60), 'tail');
  assert.equal(sideOf(right, 0, 0), 'paw');
});

const inside = at => (at.x / ARENA.rx) ** 2 + (at.y / ARENA.ry) ** 2 <= 1;
/** 기술 하나를 정해 놓고 시작한다 */
const only = (skill, phase = 1) => {
  const f = fight({ phase });
  f.skills.repertoire = [skill];
  f.skills.deck = [];
  f.skills.deckPhase = phase;
  return f;
};

test('껴입은 돌: 있는 쪽은 칼이 덜 들고, 치면 벗겨진다. 그쪽이 맨몸이면 남은 돌이 갈라진다', () => {
  const armor = new StoneArmor();
  assert.equal(armor.scale('paw'), S.damageTaken.stone);
  for (let i = 1; i < S.plate.hp; i++) assert.equal(armor.chip('paw', S.plate.blade), undefined);
  assert.equal(armor.chip('paw', S.plate.blade), 'paw');
  assert.equal(armor.scale('paw'), S.damageTaken.bare);
  assert.equal(armor.shatter('paw'), 'back', '앞에서만 쳐도 싸움이 막히지 않는다');
  assert.equal(armor.bare, false);
  assert.equal(armor.shatter('tail'), 'tail');
  assert.equal(armor.bare, true);
  assert.equal(armor.chip('tail', 1), undefined);
  armor.redress();
  assert.deepEqual(armor.missing, []);
});

test('큰 돌: 결이 드러난 쪽에서 파쇄로 치면 통째로 벗겨지고, 아니면 조금 갈라진다. 벗겨지면 맨몸이다', () => {
  const armor = new StoneArmor();
  armor.putMantle();
  assert.equal(armor.scale('tail'), S.damageTaken.mantle);
  armor.grain = 'tail';
  assert.equal(armor.shatter('paw'), undefined);
  assert.equal(armor.shatter('tail'), 'mantle');
  assert.equal(armor.grain, undefined);
  assert.equal(armor.bare, true);
  for (const side of STONE_PARTS) for (const roll of [0, 0.49, 0.99]) assert.notEqual(grainSide(side, roll), side);
});

test('기술은 섞은 패에서 하나씩: 한 벌을 도는 동안 모두 나오고, 같은 기술이 잇달아 나오지 않는다', () => {
  let seed = 7;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const pool of CLAD_DECKS) {
    const deck = [], drawn = [];
    for (let i = 0; i < pool.length * 30; i++) drawn.push(drawCladSkill(deck, pool, drawn.at(-1), roll));
    for (let i = 0; i < drawn.length; i += pool.length) assert.deepEqual([...drawn.slice(i, i + pool.length)].sort(), [...pool].sort());
    for (let i = 1; i < drawn.length; i++) assert.notEqual(drawn[i], drawn[i - 1]);
  }
  assert.deepEqual([1, 0.76, 0.75, 0.5, 0.2].map(stormsDue), [0, 0, 1, 2, 3]);
});

test('박자: 빠르지만 사람이 따라올 수 있다. 맨몸이 되면 더 빨라지되 바닥이 있다', () => {
  for (const tables of Object.values(PHRASES)) {
    for (const beats of tables.flat()) {
      for (const beat of beats) {
        const bare = windupOf(beat, true);
        if (isBodyBlow(beat.kind)) assert.ok(bare >= S.minWindupMs && beat.windupMs <= (beat.kind === 'tail' ? 1200 : 1000), `${beat.kind} ${bare}`);
        assert.ok(bare <= beat.windupMs);
        if (beat.kind === 'tail') assert.ok(bare > BLOCK.chargeHoldMs + 200, '차지 패링을 모을 시간');
      }
    }
  }
});

test('막을 수 없는 공격은 모두 걸어서 벗어난다', () => {
  const walk = ms => (PLAYER_SPEED * ms) / 1000;
  assert.ok(walk(S.rock.telegraphMs) > S.rock.rx);
  assert.ok(walk(S.dive.lockMs) > S.dive.ry && walk(S.dive.lockMs) >= S.dive.rx, '자리가 굳은 뒤에 벗어난다');
  assert.ok(S.dive.followSpeed < PLAYER_SPEED, '그림자는 걸음보다 느리다');
  for (const { kind, windupMs } of PHRASES.spikes.flat(2)) assert.ok(kind === 'spikes' && walk(windupMs) > S.spikes.bandX);
});

test('돌창: 첫 띠는 시온의 발밑이고 두 번째는 비었던 띠다. 그림도 같은 띠 안, 결계 안에 선다', () => {
  for (const at of [{ x: 0, y: 0 }, { x: -311, y: 77 }]) {
    for (const axis of ['x', 'y']) {
      const rows = spikeRows(at, axis), swapped = otherRows(rows), width = axis === 'x' ? S.spikes.bandX : S.spikes.bandY;
      assert.ok(onSpikes(rows, at));
      assert.ok(!onSpikes(swapped, at));
      const beside = { ...at, [axis]: at[axis] + width };
      assert.ok(!onSpikes(rows, beside) && onSpikes(swapped, beside));
      const spots = spikeSpots(rows, ARENA);
      assert.ok(spots.length > 12 && spots.length < 90, `${spots.length}`);
      for (const spot of spots) assert.ok(onSpikes(rows, spot) && inside(spot));
    }
  }
});

test('설 자리와 흩뿌리는 돌은 결계 안이다', () => {
  for (const foe of [{ x: 0, y: 0 }, { x: 640, y: 60 }, { x: -650, y: -40 }, { x: 0, y: 380 }]) {
    for (const roll of [0.1, 0.9]) assert.ok(inside(standBeside(foe, S.dash.stand, ARENA, roll)));
    const rocks = scatterRocks(foe, 2, ARENA, () => 0.4);
    assert.ok(rocks.every(inside) && underRock(rocks[0], foe));
  }
  assert.ok(standBeside({ x: 640, y: 0 }, S.dash.stand, ARENA, 0.9).x < 640, '밖으로 나가는 쪽 대신 넓은 쪽');
  assert.deepEqual(heldInArena(ARENA, { x: 10, y: 5 }), { x: 10, y: 5 });
  assert.ok(underDive({ x: 0, y: 0 }, { x: S.dive.rx - 1, y: 0 }) && !underDive({ x: 0, y: 0 }, { x: 0, y: S.dive.ry + 1 }));
});

test('돌꽃: 짝수 고리는 시온에게 하나가 곧장, 홀수 고리는 시온이 틈에 선다', () => {
  for (const phase of [1, 2]) {
    const near = wave => Math.min(...stormDirections(phase, wave, 200, 0).map(d => Math.abs(Math.atan2(d.y / 0.6, d.x))));
    assert.ok(near(0) < 1e-9);
    assert.ok(Math.abs(near(1) - Math.PI / S.storm.shards[phase - 1]) < 1e-9);
  }
});

test('싸움은 스쳐 베기로 시작한다: 땅으로 파고들어 옆에서 솟고, 금빛 안광 뒤에 두 번 친다', () => {
  const f = fight();
  f.hero.x = 640;
  f.until(c => c?.step === 'run');
  assert.ok(f.skills.untouchable && f.body.character.concealed, '땅속에서는 칼이 닿지 않는다');
  f.until(c => c?.step === 'windup');
  assert.ok(!f.skills.untouchable && !f.body.character.concealed);
  assert.ok(Math.abs(Math.abs(f.body.character.x - f.hero.x) - S.dash.stand) < 40);
  f.until(c => c?.step === 'recover');
  assert.deepEqual(f.events.filter(e => e.startsWith('glint')), ['glint-parry', 'glint-parry']);
  assert.ok(f.events.includes('gold') && f.skills.rocks.length > 0, '올려 찢기가 돌을 흩뿌린다');
  f.run(1500);
  assert.ok(f.events.some(e => e.startsWith('rock-rain')));
});

test('안광은 닿기 전에 알맞은 때 뜬다', () => {
  for (const [skill, phase] of [['slash', 1], ['slash', 2], ['dive', 2], ['spikes', 2], ['chase', 2]]) {
    const f = only(skill, phase);
    let last = 0;
    f.until(c => {
      const glints = f.events.filter(e => e.startsWith('glint')).length;
      if (glints > last) { last = glints; assert.ok(f.time - f.skills.casting.at <= f.skills.casting.windupMs); }
      return c?.step === 'recover';
    });
    assert.ok(last > 0, skill);
  }
});

test('안광이 알린 때에 공격이 닿는다: 스쳐 베기는 거리만큼, 돌조각은 날아와 닿기 직전에 알린다', () => {
  for (const [skill, near] of [['slash', 0], ['shards', S.shard.rx]]) {
    const f = only(skill), landed = [];
    f.onStrike = hit => {
      const { x, y } = f.hero, dx = hit.toX - hit.fromX, dy = hit.toY - hit.fromY, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - hit.fromX) * dx + (y - hit.fromY) * dy) / l2));
      const hits = ((x - hit.fromX - dx * t) / hit.radiusX) ** 2 + ((y - hit.fromY - dy * t) / hit.radiusY) ** 2 <= 1;
      if (hits) landed.push(f.time);
      return hits;
    };
    f.until(c => c?.step === 'recover');
    f.run(700);
    const warned = f.glints.filter(g => g.kind === 'parry');
    assert.equal(landed.length, near ? 3 : 2, skill);
    warned.forEach((g, i) => {
      assert.ok(Math.abs(g.lands - landed[i]) <= 40, `${skill} ${i}: ${g.lands - landed[i]}ms`);
      assert.ok(landed[i] - g.at >= BLOCK.bossGlintLeadMs - 50, `${skill} ${i}: ${landed[i] - g.at}ms 전`);
    });
  }
  assert.equal(dashContactMs(0), 0);
  assert.ok(dashContactMs(S.dash.stand) > 0 && dashContactMs(S.dash.stand) < S.dash.strikeMs);
});

test('칼타를 모두 정밀 패링하면 휘청이고, 하나라도 놓치면 그대로 끝난다', () => {
  for (const all of [true, false]) {
    const f = only('slash');
    let blows = 0;
    f.onStrike = hit => { if (hit.melee && (all || blows++ > 0)) f.skills.parried(f.time, true); return true; };
    f.until(c => c?.step === (all ? 'open' : 'recover'));
    if (all) assert.equal(f.skills.casting.why, 'parried');
    assert.ok(f.skills.armor.left('paw') < 1);
  }
});

test('빨간 꼬리는 차지 패링으로 세운다: 꼬리의 돌이 부서지며 크게 휘청인다', () => {
  const f = only('slash', 2);
  f.onStrike = hit => !!hit.chargeOnly && f.skills.unbound(f.time);
  f.until(() => f.skills.casting?.why === 'tail', 120000);
  const red = f.glints.find(g => g.kind === 'charge');
  assert.ok(red.lands - red.at >= BLOCK.chargeHoldMs + 300, '보고 나서 차지 패링을 모을 틈이 있다');
  assert.equal(f.skills.armor.has('tail'), false);
});

test('돌조각: 셋을 박자대로 던지고, 받아친 둘이 맞으면 휘청인다. 돌조각을 쳐 내도 몸은 멈추지 않는다', () => {
  const f = only('shards');
  let thrown = 0, held = 0;
  f.until(c => {
    if (f.skills.shards.length > held) thrown++;
    held = f.skills.shards.length;
    return c?.step === 'recover';
  });
  assert.equal(thrown, 3);
  assert.ok(f.shards > 0, '시온 곁에서는 닿는지 묻는다');
  const g = only('shards');
  g.until(c => c?.step === 'strike');
  assert.equal(g.skills.reflected(g.time), false);
  assert.equal(g.skills.reflected(g.time), true);
  assert.equal(g.skills.casting.why, 'returned');
});

test('내리꽂기: 떠 있는 동안 칼이 닿지 않고, 자리가 굳으면 쫓지 않는다', () => {
  const f = only('dive');
  f.until(c => c?.step === 'windup' && f.skills.untouchable);
  f.until(c => c?.step === 'windup' && c.windupMs - (f.time - c.at) <= S.dive.lockMs);
  const at = { x: f.body.character.x, y: f.body.character.y };
  f.hero.x += 400;
  f.until(c => c?.step === 'strike');
  assert.deepEqual({ x: f.body.character.x, y: f.body.character.y }, at);
  assert.ok(f.events.includes('rock-crash') && !f.events.includes('rock-crash!'));
  assert.equal(f.skills.untouchable, false);
});

test('쫓는 돌기둥: 땅속에서 시온의 발밑마다 솟고, 마지막에 튀어나와 찢는다', () => {
  const f = only('chase', 2);
  f.until(c => c?.beats[c.round]?.kind === 'pillar' && c.step === 'windup');
  assert.ok(f.skills.untouchable);
  f.until(c => c?.step === 'recover', 60000);
  assert.ok(f.events.filter(e => e.startsWith('stone-spikes')).length >= 5);
  assert.ok(f.events.includes('gold'));
});

test('돌꽃: 체력이 문턱을 넘으면 한가운데서 핀다. 결에 파쇄를 넣으면 끊기고, 버티면 돌을 새로 입고 지친다', () => {
  for (const breaks of [true, false]) {
    const f = fight();
    f.body.character.hp = 740;
    f.until(c => c?.skill === 'storm' && c.step === 'windup');
    assert.ok(Math.hypot(f.body.character.x, f.body.character.y) < 130, '결계 한가운데');
    assert.ok(f.skills.armor.mantled);
    const total = f.skills.casting.beats.reduce((sum, beat) => sum + beat.windupMs, 0);
    assert.ok(total > SHATTER.chargeMs + 2500, '돌아가서 모을 시간이 있다');
    if (breaks) {
      f.until(() => f.skills.shards.length > 0);
      const { aim, character: c } = f.body, side = f.skills.armor.grain;
      const [ax, ay] = side === 'tail' ? [-aim.x, -aim.y] : side === 'paw' ? [aim.x, aim.y] : [-aim.y, aim.x * 0.6];
      Object.assign(f.hero, { x: c.x + ax * 120, y: c.y + ay * 120 });
      f.run(16);
      f.skills.shattered(f.time);
      assert.equal(f.skills.casting.why, 'shatter');
      assert.equal(f.skills.shards.length, 0, '남은 돌조각도 사라진다');
      assert.ok(f.skills.armor.bare);
      f.run(32);
      assert.ok(f.events.includes('mantle-off'));
    } else {
      f.until(c => c?.why === 'spent');
      assert.deepEqual(f.skills.armor.missing, []);
      f.run(32);
      assert.ok(f.events.includes('plates-on'));
    }
    // 같은 문턱에서는 다시 피우지 않는다.
    assert.equal(f.run(20000, c => c?.skill === 'storm'), false);
  }
});

test('기절로 끊겨도 몸은 땅 위로 돌아오고, 큰 돌은 흘러내린다', () => {
  const f = only('dive');
  f.until(() => f.skills.untouchable);
  f.skills.cancel(f.time);
  assert.ok(!f.skills.untouchable && !f.body.character.concealed);
  const g = fight();
  const poses = [];
  g.body.sprite = { showPose(name, idx) { poses.push(`${name}:${idx}`); }, endPose() {}, setMovement() {} };
  g.body.character.hp = 740;
  g.until(() => g.skills.armor.mantled);
  g.skills.cancel(g.time);
  assert.equal(g.skills.armor.mantled, false);
  assert.equal(g.skills.shards.length, 0);
  g.body.stunned = true;
  g.skills.draw(g.time);
  assert.equal(poses.at(-1), 'clad-exhausted:0', '태세 붕괴 기절 시에도 쓰러진 자세를 쓴다');
});

test('오래 싸워도 결계 밖으로 나가지 않고 기술이 끊이지 않는다', () => {
  for (const phase of [1, 2]) {
    const f = fight({ phase }), seen = new Set();
    f.body.shift = (dx, dy) => {
      const c = f.body.character, to = { x: c.x + dx, y: c.y + dy };
      if (!inside(to)) return false;
      Object.assign(c, to);
      return true;
    };
    let idle = 0;
    f.run(90000, c => {
      f.hero.x = 420 * Math.sin(f.time / 1900);
      f.hero.y = 220 * Math.cos(f.time / 1300);
      if (c) { seen.add(c.skill); idle = 0; } else idle += 16;
      if (f.body.state === 'recover') f.body.state = 'chase';
      assert.ok(idle < 1500, '멍하니 서 있지 않는다');
      return false;
    });
    for (const skill of CLAD_DECKS[phase - 1]) assert.ok(seen.has(skill), `${phase} ${skill}`);
  }
});
