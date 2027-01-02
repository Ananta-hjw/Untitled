// 전투 재생 지문(구조 개편의 전투 안전망, docs/refactor-plan.md 7단계).
// 정해진 맵에서 정해진 적과, 정해진 규칙으로 버튼·조이스틱을 누르는 "손"이 싸운다. 시계는 16ms씩 직접 돌리고
// Math.random은 시드를 받는 난수로 바꿔 끼우므로(게임 코드는 그대로) 같은 코드는 언제나 같은 싸움을 한다.
// 싸움에서 일어난 일(소리 호출로 본 휘두르기·명중·패링·차지 패링, 적의 상태 순서와 체력, 주인공 체력,
// 흡수 단계, 공명 게이지)을 지문으로 떠서 tools/combat-replay.snapshot.json과 비교한다.
// 구조만 옮기는 커밋은 지문을 바꾸지 않는다. 일부러 전투를 바꿨다면 UPDATE_SNAPSHOT=1로 다시 떠서 차이를 함께 커밋한다.
//   CHROMIUM_PATH=/opt/pw-browsers/chromium node --test tools/combat-replay-browser.mjs
//   UPDATE_SNAPSHOT=1 CHROMIUM_PATH=... node --test tools/combat-replay-browser.mjs
// REPLAY_DETAIL=파일: 자세한 지문. 효과·HUD·소리·카메라 호출의 차례와 값까지 모두 적어 그 파일과 비교한다. 연출 코드를 옮길 때만
// 쓰고 커밋하지 않는다: 옮기기 전 코드에서 UPDATE_SNAPSHOT=1로 파일을 뜨고, 옮긴 뒤 같은 파일과 비교한다(docs/refactor-plan.md 9장).
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { BrowserHarness } from './browser-harness.mjs';
import { QUESTS, continueMainQuest, serializeQuests } from '../src/story/quests.ts';
import { serializeSave } from '../src/entities/saveData.ts';

const DETAIL = process.env.REPLAY_DETAIL;
const SNAPSHOT = DETAIL ? pathToFileURL(DETAIL) : new URL('./combat-replay.snapshot.json', import.meta.url);
const UPDATE = process.env.UPDATE_SNAPSHOT === '1';

// ---------------------------------------------------------------- 페이지보다 먼저 도는 스크립트

/** Math.random을 시드 난수(mulberry32)로 바꾸고, 소리를 끈다(소리 쪽 난수 호출이 비동기로 끼어들지 않게). */
// Phaser는 글자(Text)를 만들 때마다 UUID()로 텍스처 이름을 지으며 Math.random을 쓴다. 그 호출이 전투 난수와 같은
// 수열을 쓰면 화면 글자 하나만 늘어도 적의 배회 타이머·치명타가 밀려 싸움이 바뀐 것처럼 보이므로, UUID에는 따로 둔 수열을 준다.
const INIT_SCRIPT = `(() => {
  let state = 1, uuidState = 99;
  const next = (s) => {
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = () => {
    if (new Error().stack.includes('UUID')) return next(uuidState = (uuidState + 0x6D2B79F5) | 0);
    return next(state = (state + 0x6D2B79F5) | 0);
  };
  window.__seedRandom = (seed) => { state = seed | 0; };
  try { window.AudioContext = undefined; window.webkitAudioContext = undefined; } catch { /* 없음 */ }
})();`;

// ---------------------------------------------------------------- 퀘스트·저장

const doneEntry = q => ({ status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) });
function mainsThrough(id) {
  const state = {};
  for (const q of QUESTS) {
    if (q.main) state[q.id] = doneEntry(q);
    if (q.id === id) break;
  }
  return continueMainQuest(state);
}
function mainAt(id, step, count = 0) {
  const mains = QUESTS.filter(q => q.main);
  const i = mains.findIndex(q => q.id === id);
  const base = i > 0 ? mainsThrough(mains[i - 1].id) : {};
  return { ...base, [id]: { status: 'active', step, count } };
}
const guide = JSON.stringify(['attack-range', 'dodge', 'parry', 'parry-range', 'potion', 'resonance']);
const storage = (quests, level) => ({
  'untitled-rpg.guide': guide,
  'untitled-rpg.quests': serializeQuests(quests),
  'untitled-rpg.save': serializeSave({ level, xp: 0 }),
});
/** 전투 가이드를 다 마친 상태(가이드 퀘스트가 끼어들지 않는다) */
const trained = mainsThrough('vernel-resonance');

// ---------------------------------------------------------------- 페이지 안에서 도는 재생기

/**
 * 장면을 시드와 함께 다시 시작하고, setup으로 판을 차린 뒤 frames 프레임 동안 policy가 누르는 대로 싸운다.
 * policy는 버튼(attack·block·dodge·resonance)과 조이스틱만 쓴다. 그래서 주인공 전투 코드를 옮겨도 그대로 쓸 수 있다.
 */
async function replay(spec, setup, policy) {
  const g = window.__game, s = g.scene.getScene('game');
  // 프레임 길이는 8~25ms 사이를 정해진 수열로 오간다(120Hz 휴대폰과 프레임이 떨어진 휴대폰이 섞인 것처럼).
  // 16ms로 고정하거나 짧은 차례를 되풀이하면 누른 때와 맞은 때의 차이가 몇몇 값에만 몰려서, 막기 창이 1ms 바뀌어도
  // 알아채지 못한다. 수열은 게임의 난수(Math.random)를 쓰지 않는다.
  let t = 100000, lcg = 12345, lastDt = 16;
  // 트윈(Phaser의 TweenManager)은 실제 시각(Date.now)으로 흐르므로, 재생하는 동안에는 재생의 시계를 돌려준다.
  const realNow = Date.now;
  Date.now = () => t;
  const step = () => {
    lcg = (Math.imul(lcg, 1103515245) + 12345) & 0x7fffffff;
    lastDt = 8 + ((lcg >>> 16) % 18);
    g.headlessStep(t += lastDt, lastDt);
  };
  // 시드를 고정하고 장면을 처음부터 다시 연다. 그림이 이미 읽혀 있으므로 몇 프레임 안에 다시 선다.
  window.__seedRandom(spec.seed);
  const oldPlayer = s.player;
  s.scene.restart();
  for (let i = 0; i < 400; i++) {
    step();
    if (s.player && s.player !== oldPlayer && s.sys.settings.status === 5) break;
    await new Promise(r => setTimeout(r, 0));
  }
  if (!s.player || s.player === oldPlayer) throw new Error('장면이 다시 서지 않았다');
  window.__seedRandom(spec.seed + 1);

  const p = s.player;
  const log = [];
  let frame = 0;
  const say = (line) => log.push(frame + ' ' + line);

  // 소리 호출로 전투에서 일어난 일을 본다(소리는 꺼져 있어도 호출은 된다).
  const audio = s.combatAudio;
  const counts = {};
  // 안광은 그림이 먼저(닿기까지 남은 시간과 함께), 소리가 바로 뒤에 나온다.
  let glint, lead;
  const flash = s.impacts.glint.bind(s.impacts);
  s.impacts.glint = (...args) => { lead = args[4]; return flash(...args); };
  for (const name of ['playParry', 'playSwing', 'playHit', 'playShellBlock', 'playChainBreak', 'playChargeReady',
    'playUnboundRelease', 'playUnboundCounter', 'playOrbAbsorb', 'playGlint', 'playEnemySwing']) {
    const original = audio[name].bind(audio);
    audio[name] = (...args) => {
      const short = name.slice(4);
      if (name === 'playGlint') glint = { kind: args[0], at: s.now, lands: s.now + (lead ?? (args[0] === 'parry' ? 360 : 740)) };
      counts[short] = (counts[short] ?? 0) + 1;
      say(short + (args.length ? ' ' + args.map(a => typeof a === 'number' ? Math.round(a * 100) / 100 : String(a)).join(',') : ''));
      return original(...args);
    };
  }

  if (spec.detail) {
    // 연출까지 비교한다: 보이고 들리는 것을 맡은 객체의 메서드 호출을 차례대로 적는다(그 객체 안에서 부르는 것 포함).
    const brief = (a) => typeof a === 'number' ? Math.round(a * 100) / 100
      : a === null || typeof a !== 'object' ? (typeof a === 'function' ? 'fn' : String(a))
      : Array.isArray(a) ? '[' + a.map(brief).join(' ') + ']'
      : Object.getPrototypeOf(a) === Object.prototype ? '{' + Object.entries(a).map(([k, v]) => k + ':' + brief(v)).join(' ') + '}'
      : a.constructor?.name ?? 'obj';
    // HUD가 실제 시간 타이머로 미루는 그리기(queue·render·playCallout …)와 프레임마다 도는 내부 계산은 뺀다.
    const skip = /^(constructor|update|layout|destroy|get|is|has|draw|queue|render|position|place|ensure|ready|sync|step|advance|playCallout|slowMotionScale|setSlowMotion|dismissHint|\w+Of$)/;
    const watch = (label, object, only) => {
      if (!object) return;
      const names = new Set(only);
      if (!only) for (let o = object; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
        for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(o))) if (typeof d.value === 'function' && !skip.test(k)) names.add(k);
      }
      for (const name of names) {
        const original = object[name];
        object[name] = function (...args) { say('~' + label + '.' + name + ' ' + args.map(brief).join(',')); return original.apply(this, args); };
      }
    };
    watch('impacts', s.impacts); watch('effects', s.effects); watch('hud', s.hud); watch('popup', s.progressEffects);
    watch('damage', s.damageNumbers); watch('audio', audio); watch('time', s.timeFeel); watch('camera', s.cameras.main, ['shake', 'flash']);
    watch('flash', s.flashButton, ['setLabel', 'setHighlight', 'setEnabled']);
    for (const name of ['clear', 'arc', 'lineBetween', 'strokeCircle', 'fillCircle', 'lineStyle', 'setDepth', 'setVisible']) watch('shield', s.shield, [name]);
  }

  /**
   * 세상에 그려진 것의 지문: 보이는 그림·도형마다 자리, 크기, 투명도, 그림 칸, 그리기 명령을 모아 한 수로 줄인다.
   * 만든 차례는 보지 않는다(그리는 일을 다른 객체로 옮기면 만드는 차례는 바뀔 수 있다).
   */
  const drawn = () => {
    const round = (v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v;
    const items = [];
    const visit = (o, path, alpha) => {
      if (!o.visible || o.type === 'Text' || (o.scrollFactorX === 0 && !path)) return;
      const a = alpha * (o.alpha ?? 1);
      const at = [path + o.type, o.x, o.y, o.scaleX, o.scaleY, o.rotation, a, o.depth, o.frame?.texture?.key?.length === 36 ? '' : o.texture?.key, o.frame?.name, o.tintTopLeft].map(round).join(',');
      if (o.type === 'Graphics') { if (o.commandBuffer.length) items.push(at + ':' + o.commandBuffer.map(round).join(' ')); }
      else if (o.list) o.list.forEach(child => visit(child, path + round(o.x) + '/' + round(o.y) + '>', a));
      else items.push(at);
    };
    s.children.list.forEach(o => visit(o, '', 1));
    let hash = 5381;
    for (const text of items.sort()) for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 33) ^ text.charCodeAt(i)) | 0;
    return items.length + ' ' + (hash >>> 0).toString(16);
  };

  const ids = new Map();
  const seen = new Map();
  const idOf = (e) => {
    if (!ids.has(e)) ids.set(e, 'E' + (ids.size + 1) + ':' + e.kind + (e.boss ? '!' : '') + (e.midBoss ? '!' + e.midBoss : ''));
    return ids.get(e);
  };
  const alive = () => s.enemies.filter(e => e.character.alive);
  const dist = (e) => Math.hypot(e.character.x - p.x, e.character.y - p.y);
  const nearest = () => alive().sort((a, b) => dist(a) - dist(b))[0];
  const stick = (x, y) => {
    const l = Math.hypot(x, y);
    s.joystick.vector.set(l ? x / l : 0, l ? y / l : 0);
  };
  const toward = (e, scale = 1) => stick((e.character.x - p.x) * scale, (e.character.y - p.y) * scale);
  /** 버튼을 한 번 누른다. 누른 것도 기록에 남긴다(지문이 갈라지면 입력이 먼저 바뀌었는지 결과가 먼저 바뀌었는지 보인다). */
  const press = (name) => {
    const b = s[name + 'Button'];
    if (!b) return;
    b.pressed = true;
    const v = s.joystick.vector;
    say('in ' + name + (v.lengthSq() ? ' ' + Math.round(Math.atan2(v.y, v.x) * 180 / Math.PI) : ''));
  };
  /**
   * 적의 공격이 닿기까지 남은 ms(준비 동작 중이 아니면 Infinity).
   * 돌진은 준비 동작(windup) 안에서 달리므로, 달리는 동안에는 줄어드는 거리로 닿을 때를 어림한다.
   */
  const closing = new Map();
  /** 프레임마다 한 번: 달려오는 적과의 거리를 앞 프레임 것과 함께 적어 둔다 */
  const track = () => {
    for (const e of s.enemies) {
      const charging = e.character.alive && e.chargingNow?.(s.now);
      closing.set(e, charging ? { d: dist(e), was: closing.get(e)?.d, dt: lastDt } : undefined);
    }
  };
  const strikeIn = (e) => {
    if (e.state !== 'windup' || e.attackStartedAt === undefined) return Infinity;
    const run = closing.get(e);
    if (run) {
      // 달리기 시작한 첫 프레임은 빠르기를 아직 모르므로 어림값(1.6 px/ms)을 쓴다.
      const speed = run.was !== undefined ? (run.was - run.d) / run.dt : 1.6;
      return speed > 0 ? Math.max(0, run.d - 80) / speed : Infinity;
    }
    const windupLeft = e.attackStartedAt + e.windupMs - s.now;
    return windupLeft + (e.charging ? Math.max(0, dist(e) - 80) / 1.6 : e.strikeMs ?? e.stats.strikeMs);
  };
  /** 날아오는 물방울이 주인공에게 닿기까지 남은 거리(없거나 멀어지면 Infinity) */
  const shotIn = (e) => {
    const shot = e.projectile;
    if (!shot) return Infinity;
    const dx = p.x - shot.x, dy = (p.y - 60) - shot.y;
    return dx * shot.dx + dy * shot.dy > 0 ? Math.hypot(dx, dy) : Infinity;
  };
  const memo = {};
  const api = { s, p, say, alive, dist, nearest, stick, toward, press, strikeIn, shotIn, memo, get frame() { return frame; }, get glint() { return glint; } };

  setup(api);
  for (const e of s.enemies) idOf(e);

  let lastHp = p.hp, lastTier = '', lastCharge = -1, lastSlow = false;
  const observe = () => {
    if (p.hp !== lastHp) { say('H hp ' + Math.round(p.hp)); lastHp = p.hp; }
    const absorb = s.absorb;
    const tier = absorb ? absorb.tier + (absorb.element ? '/' + absorb.element : '') + (absorb.charged ? '*' : '') : '';
    if (tier !== lastTier) { say('H absorb ' + tier); lastTier = tier; }
    const charge = s.resonanceCharge ?? 0;
    if (charge !== lastCharge) { say('H resonance ' + charge); lastCharge = charge; }
    const slow = (s.slowMotionLeft ?? 0) > 0;
    if (slow !== lastSlow) { say('H slowmo ' + slow); lastSlow = slow; }
    for (const e of s.enemies) {
      const id = idOf(e);
      const was = seen.get(e) ?? { state: '', hp: e.character.maxHp };
      const state = e.state;
      const hp = Math.round(e.character.hp);
      if (state !== was.state) say(id + ' ' + state);
      if (hp !== was.hp) say(id + ' hp ' + hp);
      seen.set(e, { state, hp });
    }
    if (spec.detail && frame % 5 === 0) {
      const cam = s.cameras.main, r = (v) => Math.round(v * 1000) / 1000;
      say('~그림 ' + drawn());
      say('~at ' + [p.x, p.y, p.knockback.x, p.knockback.y, p.invulnerableUntil, cam.zoom, cam.followOffset.x, cam.followOffset.y].map(r).join(','));
    }
  };
  observe();
  for (frame = 1; frame <= spec.frames; frame++) {
    stick(0, 0);
    track();
    policy(api);
    step();
    observe();
  }
  Date.now = realNow;
  return {
    log,
    summary: {
      now: Math.round(s.now),
      hero: { hp: Math.round(p.hp), alive: p.alive, x: Math.round(p.x), y: Math.round(p.y) },
      enemies: [...ids].map(([e, id]) => id + ' ' + (e.character.alive ? Math.round(e.character.hp) + '/' + Math.round(e.character.maxHp) : 'dead')),
      counts: Object.fromEntries(Object.entries(counts).sort()),
      absorb: lastTier,
      resonance: lastCharge,
    },
  };
}

// ---------------------------------------------------------------- 손(누르는 규칙)

/** 적의 공격이 닿기 직전에 그쪽을 보고 막기를 한 번 누르고, 그 밖에는 다가가 벤다 */
function fighter(api, options = {}) {
  const { s, p, nearest, dist, toward, press, strikeIn, shotIn, memo, alive } = api;
  // leads가 있으면 공격마다 차례로 그만큼 앞서 누른다(막기 창의 가장자리를 훑는다).
  const leads = options.leads;
  const parryAt = leads ? leads[(memo.lead ?? 0) % leads.length] : options.parryAt ?? 70;
  // 막기·회피: 준비 동작마다, 날아오는 물방울마다 한 번만
  const answered = memo.answered ??= new Map();
  for (const e of alive()) {
    const left = strikeIn(e);
    if (!options.shotsOnly && left < parryAt && answered.get(e) !== e.attackStartedAt) {
      answered.set(e, e.attackStartedAt);
      api.say('lead ' + Math.round(left * 10) / 10);
      memo.lead = (memo.lead ?? 0) + 1;
      if (options.dodge?.(e)) { api.stick(-(e.character.y - p.y), e.character.x - p.x); press('dodge'); }
      else { toward(e); press('block'); }
      return;
    }
    if (shotIn(e) < 90 && answered.get(e) !== e.projectile) {
      answered.set(e, e.projectile);
      api.stick(e.projectile.x - p.x, e.projectile.y - (p.y - 60));
      press('block');
      return;
    }
  }
  if (options.resonance && !memo.resonated && (s.resonanceCharge ?? 0) >= 15) { memo.resonated = true; press('resonance'); }
  const e = nearest();
  if (!e) return;
  // 적이 곧 칠 참이면 베지 않고 기다린다(돌진이 지나간 뒤나 회복 중에는 다가가 벤다).
  const busy = !options.aggressive && alive().some(x => strikeIn(x) < 300);
  if (dist(e) > (options.reach ?? 115)) { if (!options.stand) toward(e); }
  // 공명을 볼 때는 구슬이 다 찰 때까지 막기만 하다가, 공명을 켠 뒤에 벤다.
  else if (!busy && !options.noAttack && api.frame % 6 === 0 && !(options.resonance && !memo.resonated)) press('attack');
}

/**
 * 큰 적 곁에 붙어 맞아 가며 싸우는 손: 번갈아 막고, 회피하고, 그냥 맞는다. 쓰러지지 않게 체력을 채운다.
 * roam이면 차례 하나를 더 두어, 그동안 가운데(roam)를 사이에 두고 물러나 멀리서 쓰는 기술을 부른다.
 * cut이면 보스가 제 기술을 쓰는 도중에 기절·차지 패링·정밀 패링·끊기를 번갈아 건다(기술을 거두는 길까지 본다).
 */
function sturdy(api, midBoss, roam, cut) {
  const { s, p, memo } = api, boss = midBoss ? s.enemies.find(e => e.midBoss === midBoss || e.kind === midBoss) : s.boss;
  if (p.hp < p.maxHp * 0.6) { p.hp = p.maxHp; api.say('setup heal'); }
  if (!boss) return;
  // 처음 1000프레임 뒤에는 체력을 절반 아래로 낮춰 2페이즈 기술까지 보게 한다.
  memo.from ??= api.frame;
  if (!memo.half && api.frame - memo.from > 1000) { memo.half = true; boss.character.hp = Math.min(boss.character.hp, Math.ceil(boss.character.maxHp * 0.45)); }
  if (cut) interruptSkill(api, boss);
  if (answerGlint(api, boss)) return;
  const mode = Math.floor((api.frame - memo.from) / 200) % (roam ? 4 : 3);
  if (mode === 3) {
    const c = boss.character, side = c.x > roam.x ? -1 : 1;
    const x = roam.x + side * roam.reach - p.x, y = roam.y - p.y;
    if (Math.hypot(x, y) > 30) api.stick(x, y);
    return;
  }
  fighter(api, { aggressive: true, parryAt: mode === 2 ? -1 : 80, dodge: () => mode === 1 });
}

/**
 * 제 기술로 싸우는 보스의 안광에 답한다: 금빛이면 닿기 직전에 막고, 보랏빛이면 구른다. 네 번에 한 번은 그냥 맞는다.
 * 금빛에 앞서 누르는 때를 조금씩 바꿔 정밀 패링과 늦은 막기를 모두 본다. 이번 프레임에 눌렀으면 true
 */
function answerGlint(api, boss) {
  const { s, memo } = api, glint = api.glint;
  if (boss.state !== 'skill') { memo.answerAt = undefined; memo.seen = glint; return false; }
  if (glint && glint !== memo.seen) {
    memo.seen = glint;
    const turn = memo.glints = (memo.glints ?? 0) + 1;
    memo.answerAt = turn % 4 === 0 ? undefined : glint.lands - (glint.kind === 'parry' ? [70, 130, 240][turn % 3] : 110);
    memo.answer = glint.kind === 'parry' ? 'block' : 'dodge';
  }
  if (memo.answerAt === undefined || s.now < memo.answerAt) return false;
  memo.answerAt = undefined;
  api.toward(boss, memo.answer === 'dodge' ? -1 : 1);
  api.press(memo.answer);
  return true;
}

/** 늪에서 달아나는 손: 길목(path)을 차례로 지난다. 풀더미에서는 잠깐 쉬고, 물결 위에 있으면 구른다. */
function runner(api, path) {
  const { s, p, memo } = api, run = s.encounters.encounters[0].run;
  const goal = path[memo.leg ??= 0];
  if (!goal) return;
  if (Math.hypot(goal[0] - p.x, goal[1] - p.y) < 36) { memo.leg++; return; }
  api.stick(goal[0] - p.x, goal[1] - p.y);
  if (run && run.phase !== memo.phase) { memo.phase = run.phase; api.say('maw ' + run.phase + ' ' + Math.round(run.maw.x) + ',' + Math.round(run.maw.y) + ' caught ' + run.caught); }
  // 물결이 번질 때마다 번갈아 구르고, 그냥 걷는다.
  if (run?.phase === 'mark' && memo.rolled !== run.maw.x) {
    if (run.progress(s.now) < 0.8) return;
    memo.rolled = run.maw.x;
    memo.rolls = (memo.rolls ?? 0) + 1;
    if (memo.rolls % 2 === 1) api.press('dodge');
  }
}

/** 보스가 기술(연계가 아닌 제 상태)을 시작하고 조금 지나면 네 가지 방법으로 차례차례 끊는다. 세 번에 한 번은 끝까지 두고 본다. */
function interruptSkill(api, boss) {
  const { s, memo } = api, casting = boss.state === 'skill';
  if (!casting) { memo.castFrom = undefined; return; }
  if (memo.castFrom === undefined) { memo.castFrom = api.frame; memo.casts = (memo.casts ?? 0) + 1; }
  if (memo.casts % 3 === 0 || api.frame !== memo.castFrom + 12 + (memo.casts % 5) * 14) return;
  const way = memo.cuts = (memo.cuts ?? 0) + 1;
  api.say('setup cut ' + way % 4);
  if (way % 4 === 0) boss.applyStaggerAmount(s.now, 99);
  else if (way % 4 === 1) boss.onUnboundParried(s.now, 0, 1, 0, 300);
  else if (way % 4 === 2) boss.onParried(s.now, 0, 1, 0, 300);
  else boss.interrupt(s.now);
}

/** 겨루기는 어느 한쪽이 20%가 되면 끝나므로, 기술을 다 보도록 상대의 체력을 한 번 크게 늘린다. */
function tough(api, midBoss) {
  const boss = api.s.enemies.find(e => e.midBoss === midBoss || e.kind === midBoss);
  if (!boss || api.memo.tough) return;
  api.memo.tough = true;
  boss.character.setMaxHp(boss.character.maxHp * 10, true);
}

// ---------------------------------------------------------------- 판 차리기

/**
 * 맵의 적을 모두 치우고, 고른 적만 주인공 둘레 offsets 자리에 세운다.
 * 싸움터는 시작 자리에서 아래로 내려가며 반지름 450 안이 모두 걸을 수 있고 출구가 없는 첫 자리다
 * (돌진·회피에 밀려 맵을 나가지 않게).
 */
function keepOnly(api, kind, offsets) {
  const { s, p } = api;
  const open = (x, y) => {
    for (let a = 0; a < 16; a++) {
      for (const r of [0, 225, 450]) {
        const px = x + Math.cos(a * Math.PI / 8) * r, py = y + Math.sin(a * Math.PI / 8) * r * 0.6;
        if (!s.walkArea.contains(px, py) || (s.map.exits ?? []).some(e => px >= e.zone.left && px <= e.zone.right && py >= e.zone.top && py <= e.zone.bottom)) return false;
      }
    }
    return true;
  };
  let spawn = s.map.spawn;
  for (let dy = 0; dy <= 1600; dy += 50) {
    const at = [0, 300, -300, 600, -600].map(dx => ({ x: s.map.spawn.x + dx, y: s.map.spawn.y + dy })).find(c => open(c.x, c.y));
    if (at) { spawn = at; break; }
  }
  api.say('setup arena ' + Math.round(spawn.x) + ',' + Math.round(spawn.y));
  p.placeAt(spawn.x, spawn.y);
  p.hp = p.maxHp;
  const mine = s.enemies.filter(e => e.kind === kind).slice(0, offsets.length);
  for (const e of s.enemies) if (!mine.includes(e)) e.character.placeAt(e.character.x, e.character.y + 4000);
  s.enemies = mine;
  mine.forEach((e, i) => { e.character.placeAt(spawn.x + offsets[i][0], spawn.y + offsets[i][1]); e.state = 'wander'; });
}

// ---------------------------------------------------------------- 시나리오

/** [이름, 맵, 덧붙일 주소, 저장, 프레임 수, 판 차리기, 누르는 규칙] */
const SCENARIOS = [
  ['슬라임 3연타', 'south-field', '', storage(trained, 6), 900,
    api => keepOnly(api, 'slime', [[160, 0], [-200, 60]]),
    api => fighter(api, { parryAt: -1 })],
  ['추적자 연타: 막기 창 가장자리', 'south-field', '&monsters=corrosion-tracker', storage(trained, 18), 3200,
    api => keepOnly(api, 'corrosion-tracker', [[220, 0]]),
    // 베지 않고 막기만 한다. 앞서 누르는 시간을 정밀 패링 창(170ms)·막기 창(300ms) 둘레로 바꿔 가며 받는다.
    api => fighter(api, { noAttack: true, leads: [60, 184, 183, 185, 182, 186, 184, 181, 187, 185, 183, 188, 290] })],
  ['집행자 돌진: 저스트 회피와 통과 패링', 'south-field', '&monsters=corrosion-executioner', storage(trained, 12), 1100,
    api => keepOnly(api, 'corrosion-executioner', [[320, 0]]),
    api => fighter(api, { parryAt: 90, dodge: e => { api.memo.charges = (api.memo.charges ?? 0) + 1; return api.memo.charges % 2 === 1; } })],
  ['물방울 반사', 'south-field', '&monsters=waterdrop-mushroom', storage(trained, 10), 900,
    api => keepOnly(api, 'waterdrop-mushroom', [[360, 0], [-300, -80]]),
    // 제자리에서 날아오는 물방울만 막아 되돌려 보낸다(베러 다가가지 않는다).
    api => fighter(api, { stand: true, noAttack: true, shotsOnly: true })],
  ['서리 딱정벌레 껍질', 'east-pass', '&monsters=frost-beetle', storage(mainsThrough('farewell'), 12), 900,
    api => keepOnly(api, 'frost-beetle', [[150, 0]]),
    api => {
      // 처음 4초는 정면에서 베어 껍질에 막히고, 그 뒤로는 등 뒤로 돌아가 벤다.
      if (api.frame === 250) {
        const e = api.nearest();
        if (e) { const f = e.character.sprite.facingVector(); api.p.placeAt(e.character.x - f.x * 110, e.character.y - f.y * 60); }
      }
      fighter(api);
    }],
  ['보스 집행자 1·2페이즈', 'village-north', '', storage(mainAt('village-raid', 4, 6), 16), 1500,
    api => { api.p.hp = api.p.maxHp; },
    api => {
      const boss = api.s.boss;
      if (boss && !api.memo.boss) {
        // 절반 조금 위에서 시작해 포효와 2페이즈까지 보게 한다.
        api.memo.boss = true;
        boss.character.hp = Math.ceil(boss.character.maxHp * 0.5) + 20;
        api.say('setup boss hp ' + boss.character.hp);
      }
      fighter(api, { parryAt: 80, aggressive: true });
    }],
  ['카야와 함께 싸우기', 'pond-village', '', storage(mainAt('undying-garden', 2), 16), 1200,
    api => {
      const e = api.nearest();
      api.p.hp = api.p.maxHp;
      if (e) api.p.placeAt(e.character.x - 260, e.character.y);
    },
    api => fighter(api)],
  ['흡수 3단계·원소와 공명', 'south-field', '&monsters=corrosion-tracker', storage(trained, 14), 2400,
    api => keepOnly(api, 'corrosion-tracker', [[220, 0], [-240, 40], [0, 200]]),
    api => fighter(api, { resonance: true })],
  ['관통 일섬: 자유 해방, 껍질, 기절 처형', 'east-pass', '&monsters=frost-beetle', storage(mainsThrough('farewell'), 14), 900,
    api => keepOnly(api, 'frost-beetle', [[190, 0], [260, 30], [-300, 0]]),
    api => {
      // 담은 단수를 바꿔 가며 전용 버튼을 누른다. 마지막은 적을 기절시켜 놓고 친다.
      const at = { 20: 2, 200: 4, 400: 6, 600: 5 }[api.frame];
      const e = api.nearest();
      if (at && e) {
        api.s.absorb = { tier: at, element: 'force', charged: false };
        api.toward(e);
        api.press('flash');
      } else fighter(api, { noAttack: true, parryAt: 80 });
    }],
  ['뇌광 발도: 처형, 자유 해방, 맞아서 끊김', 'village-north', '', storage(mainAt('village-raid', 4, 6), 16), 1500,
    api => { api.p.hp = api.p.maxHp; },
    api => {
      const { s, p, memo, press, toward, dist } = api, boss = s.boss;
      if (!boss) return;
      // 발도 한 번에 쓰러지지 않게 체력을 크게 늘린다.
      if (memo.from === undefined) { memo.from = api.frame; boss.character.setMaxHp(boss.character.maxHp * 12, true); }
      if (p.hp < p.maxHp * 0.5) p.hp = p.maxHp;
      const at = api.frame - memo.from;
      const ready = !memo.busy || at > memo.busy + 150;
      // 기절시킨 보스에게 발도, 기절시키지 않은 보스에게 발도, 기절시킨 보스에게 일섬을 차례로 친다.
      if (at > 60 && ready && dist(boss) < 260 && (memo.uses ?? 0) < 6) {
        memo.uses = (memo.uses ?? 0) + 1;
        memo.busy = at;
        const use = memo.uses % 3;
        if (use !== 2) boss.applyStaggerAmount(s.now, 99);
        s.absorb = use === 0 ? { tier: 3, element: 'corrosion', charged: false } : { tier: 7, element: use === 1 ? 'frost' : 'mist', charged: true };
        toward(boss);
        press('flash');
      } else if (dist(boss) > 160) toward(boss);
    }],
  ['하겔의 서리 창 막기', 'blizzard-pass', '', { ...storage(mainAt('frost-cart', 7), 26), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'hagel-trial', 'charge-parry']) }, 2600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2700, 1390); },
    api => {
      const { s, p, memo } = api, hagel = s.enemies.find(e => e.kind === 'hagel');
      if (p.hp < p.maxHp * 0.5) p.hp = p.maxHp;
      if (!hagel || s.dialogue.isOpen) return;
      // 하겔과 수레 사이에 서서, 예고 안광을 보고 막는다: 금빛은 짧게(누르는 때를 조금씩 바꾼다), 진홍은 길게 눌렀다 뗀다.
      const c = hagel.character, gap = Math.hypot(c.x - p.x, c.y - p.y);
      if (api.glint && api.glint !== memo.glint) {
        memo.glint = api.glint;
        memo.turn = (memo.turn ?? 0) + 1;
        const arrive = api.glint.at + (api.glint.kind === 'charge' ? 1250 + Math.max(0, gap - 90) : 440 + gap / 0.9);
        memo.pressAt = api.glint.kind === 'parry' ? arrive - [60, 250, 150, 300][memo.turn % 4] : undefined;
        memo.releaseAt = api.glint.kind === 'charge' ? arrive - 190 : undefined;
        if (memo.releaseAt) { api.toward(hagel); api.press('block'); s.blockButton.isDown = true; }
      }
      if (memo.releaseAt && s.now >= memo.releaseAt) { memo.releaseAt = undefined; s.blockButton.isDown = false; }
      if (memo.pressAt && s.now >= memo.pressAt) { memo.pressAt = undefined; api.toward(hagel); api.press('block'); return; }
      const spot = { x: c.x + (3020 - c.x) * 0.45, y: c.y + (1330 - c.y) * 0.45 };
      if (!memo.releaseAt && Math.hypot(spot.x - p.x, spot.y - p.y) > 24) api.stick(spot.x - p.x, spot.y - p.y);
      else api.toward(hagel);
    }],
  ['정원지기의 숨기와 채찍', 'pond-village', '', storage(mainAt('undying-garden', 11), 24), 3000,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1700, 1280); },
    api => sturdy(api, 'undying-gardener')],
  ['서리갈기 곰과 브람', 'frost-ridge-road', '', storage(mainAt('refugee-column', 6), 26), 2600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2500, 1420); },
    api => sturdy(api, 'frost-mane')],
  ['진흙 아가리에게서 달아나기', 'reed-swamp', '', storage(mainAt('bell-tongue', 4), 18), 1500,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1830, 880); },
    // 동쪽 깊은 진흙은 아래로, 서쪽 것은 위로 돌아 풀더미를 딛고 마른 땅까지
    api => runner(api, [[1690, 1090], [1480, 1190], [1300, 1010], [1190, 640], [860, 640], [540, 860]])],
  ['수련 어미와 봉오리', 'spring-source', '', storage(mainAt('clouded-spring', 7), 28), 3400,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1716, 1500); },
    api => sturdy(api, 'lotus-mother', { x: 1716, y: 1300, reach: 420 })],
  ['브람과의 결투', 'frost-ridge-road', '', storage(mainAt('refugee-column', 4), 20), 3000,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1400, 1210); },
    api => { tough(api, 'bram-duel'); sturdy(api, 'bram-duel', { x: 1500, y: 1210, reach: 380 }); }],
  ['루안과의 친선 대련', 'village', '', storage({ ...mainsThrough('return-square'), 'returned-sword': { status: 'active', step: 1, count: 0 } }, 22), 2600,
    // 실제로는 루안에게 말을 걸어 시작하므로 그 앞에 서서 겨룬다.
    api => {
      const ruan = api.s.npcs.find(npc => npc.def.id === 'ruan');
      api.p.hp = api.p.maxHp; api.p.placeAt(ruan.x, ruan.y + 90); api.s.talkHost().startRuanDuel();
    },
    api => { tough(api, 'ruan-duel'); sturdy(api, 'ruan-duel'); }],
  ['보스 집행자의 장막과 3연발', 'village-north', '', storage(mainAt('village-raid', 4, 6), 16), 4500,
    api => { api.p.hp = api.p.maxHp; },
    api => {
      const boss = api.s.boss, arena = api.s.arena;
      if (boss && !api.memo.tough) { api.memo.tough = true; boss.character.setMaxHp(boss.character.maxHp * 12, true); }
      // 2페이즈에 들어간 뒤 체력을 장막 문턱 아래로 낮춘다.
      if (boss?.phase === 2 && !api.memo.low && api.frame > 2800) { api.memo.low = true; boss.character.hp = Math.ceil(boss.character.maxHp * 0.2); }
      sturdy(api, undefined, arena && { x: arena.x, y: arena.y, reach: 420 });
    }],
  ['석주 파수꾼과 돌기둥', 'north-ruins-sanctum', '', storage(mainAt('thousand-years', 1), 30), 6600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1716, 900); },
    api => {
      tough(api, 'pillar-warden');
      // 2페이즈의 기술을 본 뒤 체력을 낮춰 마지막 버티기까지 본다.
      const boss = api.s.boss;
      if (boss?.phase === 2 && !api.memo.low && api.frame > 5000) { api.memo.low = true; boss.character.hp = Math.ceil(boss.character.maxHp * 0.2); }
      sturdy(api, 'pillar-warden', { x: 1716, y: 690, reach: 420 });
    }],
  // 아래 넷은 보스의 기술을 도중에 끊는다. 체력을 늘려 두어 2페이즈의 기술까지 오래 본다.
  ['정원지기의 기술 끊기', 'pond-village', '', storage(mainAt('undying-garden', 11), 24), 4500,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1700, 1280); },
    api => { tough(api, 'undying-gardener'); sturdy(api, 'undying-gardener', { x: 1700, y: 1300, reach: 420 }, true); }],
  ['서리갈기 곰의 기술 끊기', 'frost-ridge-road', '', storage(mainAt('refugee-column', 6), 26), 4500,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2500, 1420); },
    api => { tough(api, 'frost-mane'); sturdy(api, 'frost-mane', { x: 2500, y: 1420, reach: 420 }, true); }],
  ['수련 어미의 기술 끊기', 'spring-source', '', storage(mainAt('clouded-spring', 7), 28), 7000,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1716, 1500); },
    api => { tough(api, 'lotus-mother'); sturdy(api, 'lotus-mother', { x: 1716, y: 1300, reach: 420 }, true); }],
  ['카르가스의 불고리와 돌진', 'pilgrim-gorge', '', { ...storage(mainAt('gorge-embers', 5), 32), 'untitled-rpg.kargas-met': 'met' }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1250, 820); },
    api => { tough(api, 'kargas'); sturdy(api, 'kargas', { x: 960, y: 820, reach: 420 }); }],
  ['카르가스의 기술 끊기', 'pilgrim-gorge', '', { ...storage(mainAt('gorge-embers', 5), 32), 'untitled-rpg.kargas-met': 'met' }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1250, 820); },
    api => { tough(api, 'kargas'); sturdy(api, 'kargas', { x: 960, y: 820, reach: 420 }, true); }],
  ['돌을 껴입는 자의 박자와 돌꽃', 'stone-gorge', '', { ...storage(mainAt('stone-wearer', 3), 34), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'stone-clad']) }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2200, 1640); },
    api => { tough(api, 'stone-clad'); sturdy(api, 'stone-clad', { x: 2380, y: 1560, reach: 420 }); }],
  ['돌을 껴입는 자의 기술 끊기', 'stone-gorge', '', { ...storage(mainAt('stone-wearer', 3), 34), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'stone-clad']) }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2200, 1640); },
    api => { tough(api, 'stone-clad'); sturdy(api, 'stone-clad', { x: 2380, y: 1560, reach: 420 }, true); }],
  // 14장: 덧문이 열리면 등불로 달려들고 닫히면 더듬는 벽타기. 시온이 등불 곁에서 막고 벤다.
  ['덧문이 열리는 동안', 'sunlit-village', '', { ...storage(mainAt('sun-village', 4), 34), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'shutter-watch']) }, 2600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2560, 1200); },
    api => {
      if (api.p.hp < api.p.maxHp * 0.5) { api.p.hp = api.p.maxHp; api.say('setup heal'); }
      fighter(api, { aggressive: true, parryAt: Math.floor(api.frame / 300) % 3 === 2 ? -1 : 80, dodge: () => Math.floor(api.frame / 300) % 3 === 1 });
    }],
  // 15장: 카이렌이 짚은 자리로 벽타기를 몰아가 묶고 벤다.
  ['지붕 위의 떼', 'sunlit-village', '', { ...storage(mainAt('dark-beacon', 2), 34), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'roof-swarm']) }, 3000,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1500, 1460); },
    api => {
      if (api.p.hp < api.p.maxHp * 0.5) { api.p.hp = api.p.maxHp; api.say('setup heal'); }
      const fight = [...api.s.encounters.byDefinition].find(([d]) => d.id === 'roof-swarm')?.[1], run = fight?.run;
      const pinned = fight?.foes?.some(foe => foe.pinnedUntil > api.s.now);
      const x = run?.mark ? run.mark.x - api.p.x : 0, y = run?.mark ? run.mark.y - api.p.y : 0;
      // 묶이기 전에는 자리에서 막기만 하고(가끔 묶이지 않은 놈도 쳐 본다), 묶이면 벤다.
      if (!pinned && Math.hypot(x, y) > 60) { api.stick(x, y); return; }
      fighter(api, { aggressive: true, parryAt: 80, noAttack: !pinned && api.frame % 900 > 60 });
    }],
  // 16장: 구르는 놈이 다가오면 받아치고, 뒤집히면 벤다. 매는 틈마다 벤다.
  ['구르는 비탈', 'dry-gully', '', { ...storage(mainAt('blocked-gully', 4), 36), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'rolling-slope']) }, 3000,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1300, 1040); },
    api => {
      if (api.p.hp < api.p.maxHp * 0.5) { api.p.hp = api.p.maxHp; api.say('setup heal'); }
      const open = api.s.enemies.some(e => e.skillsOf('ash-roller')?.casting?.step === 'belly') || api.s.enemies.some(e => e.kind === 'cliff-hawk' && e.character.alive);
      fighter(api, { aggressive: true, parryAt: 80, noAttack: !open && api.frame % 900 > 90 });
    }],
  ['벽을 내려온 자의 벽 기술', 'sunlit-village', '', { ...storage(mainAt('three-days', 0), 36), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'wall-descender']) }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2620, 1000); },
    api => { tough(api, 'wall-descender'); sturdy(api, 'wall-descender', { x: 2620, y: 900, reach: 420 }); }],
  ['벽을 내려온 자의 기술 끊기', 'sunlit-village', '', { ...storage(mainAt('three-days', 0), 36), 'untitled-rpg.guide': JSON.stringify([...JSON.parse(guide), 'wall-descender']) }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(2620, 1000); },
    api => { tough(api, 'wall-descender'); sturdy(api, 'wall-descender', { x: 2620, y: 900, reach: 420 }, true); }],
  // 길드 5등급의 토벌: 시온의 동작을 외워 되돌려 치고, 체력이 낮아지면 소리 고리를 울린다.
  ['흉내 내는 자의 되돌려 치기', 'guild-hunt', '', { ...storage(mainAt('three-sparrows', 0), 36), 'untitled-rpg.guild': JSON.stringify({ version: 1, greeted: true, tales: ['raid', 'mimic'], guildXp: 99999, activeHunt: 'h7-step-mimic' }) }, 4600,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(620, 512); },
    api => {
      tough(api, 'step-mimic');
      const boss = api.s.boss;
      if (boss?.phase === 2 && !api.memo.low && api.frame > 3200) { api.memo.low = true; boss.character.hp = Math.ceil(boss.character.maxHp * 0.2); }
      sturdy(api, 'step-mimic', { x: 768, y: 512, reach: 420 });
    }],
  ['브람의 기술 끊기', 'frost-ridge-road', '', storage(mainAt('refugee-column', 4), 20), 3400,
    api => { api.p.hp = api.p.maxHp; api.p.placeAt(1400, 1210); },
    api => { tough(api, 'bram-duel'); sturdy(api, 'bram-duel', { x: 1500, y: 1210, reach: 380 }, true); }],
];

// ---------------------------------------------------------------- 실행

const harness = new BrowserHarness();
const results = {};
let expected = {};

before(async () => {
  await harness.start();
  await harness.addInitScript(INIT_SCRIPT);
  if (!UPDATE) expected = JSON.parse(await readFile(SNAPSHOT, 'utf8'));
}, { timeout: 70000 });

after(async () => {
  // 이름으로 몇 개만 돌려 다시 떴을 때 나머지 시나리오의 기준이 지워지지 않게 합친다.
  if (UPDATE) {
    const old = await readFile(SNAPSHOT, 'utf8').then(JSON.parse, () => ({}));
    await writeFile(SNAPSHOT, JSON.stringify({ ...old, ...results }, null, 1) + '\n');
  }
  await harness.stop();
});

/** 두 기록이 처음 갈라지는 곳을 보여 준다 */
function firstDifference(got, want) {
  for (let i = 0; i < Math.max(got.length, want.length); i++) {
    if (got[i] !== want[i]) return `${i}번째 줄: 지금 ${JSON.stringify(got[i])} / 기준 ${JSON.stringify(want[i])}`;
  }
  return '없음';
}

for (const [name, map, query, save, frames, setup, policy] of SCENARIOS) {
  test(`전투 재생: ${name}`, { timeout: 300000 }, async () => {
    await harness.open(map, save, query);
    const expression = `(${replay})(${JSON.stringify({ seed: 7, frames, detail: !!DETAIL })}, ${setup}, (api) => (${policy})(api))`;
    const got = await harness.evaluate(`(() => { const fighter = ${fighter}; const sturdy = ${sturdy}; const tough = ${tough}; const interruptSkill = ${interruptSkill}; const answerGlint = ${answerGlint}; const runner = ${runner}; const keepOnly = ${keepOnly}; return ${expression}; })()`, 240000);
    const errors = harness.takePageErrors();
    results[name] = { ...got, errors };
    assert.deepEqual(errors, [], `${name}: 페이지 오류`);
    if (UPDATE) return;
    const want = expected[name];
    assert.ok(want, `${name}: 기준 지문이 없다. UPDATE_SNAPSHOT=1로 떠 두어야 한다`);
    assert.deepEqual(got.log, want.log, `${name}: 전투 기록이 바뀌었다 — ${firstDifference(got.log, want.log)}`);
    assert.deepEqual(got.summary, want.summary, `${name}: 요약이 바뀌었다`);
  });
}
