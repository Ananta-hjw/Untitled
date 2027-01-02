import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { RELEASE_GRAPHICS } from './browser-harness.mjs';
// 맵 크기·좌표는 게임 코드에서 그대로 가져온다(맵을 넓히거나 줄여도 기대값이 따라간다).
import { ENEMY, PLAYER, WORLD_HEIGHT, WORLD_WIDTH } from '../src/config.ts';
import { heroFrame, strikePoseStart } from '../src/entities/heroFrames.ts';
import { DEFAULT_SETTINGS } from '../src/ui/settingsData.ts';
import { BOSS } from '../src/combat/bossPattern.ts';
import { HOUND_BREATH } from '../src/combat/monsterTypes.ts';
import { mapLength } from '../src/world/mapScale.ts';
import { PLAYER_SPAWN } from '../src/world/villageLayout.ts';
import { QUESTS, serializeQuests } from '../src/story/quests.ts';
import { bossPractice, practiceQuests } from '../src/story/bossPractice.ts';
import { ARENA_POSTS } from '../src/story/arenaPosts.ts';
import { BEAR_RISE, DUEL_ARENA } from '../src/world/frostRidgeRoad.ts';
import { CHAPTER_CARD_IDS } from '../src/story/chapterCards.ts';
import { FIGHT_GUIDES, LESSONS, RANGE_HINTS } from '../src/story/tutorial.ts';
import { VILLAGE_EDGE, VILLAGE_GATES, WALL_HALF_WIDTH, WALL_INNER_LEFT, WALL_INNER_RIGHT } from '../src/world/villagePerimeter.ts';

let vite;
let chrome;
let profile;
let socket;
let appUrl;
let requestId = 0;
let navigation = 0;
const requests = new Map();

async function port() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const value = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return value;
}

async function until(check) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    try { const value = await check(); if (value) return value; } catch { /* 브라우저 준비 중 */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('개발 서버 또는 Chromium 준비 시간 초과');
}

function send(method, params = {}, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    const timeout = setTimeout(() => { requests.delete(id); reject(new Error(method + ' 시간 초과')); }, timeoutMs);
    requests.set(id, (message) => {
      clearTimeout(timeout);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression, timeoutMs = 30000) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

/** 전투 테스트는 몬스터가 있는 남쪽 들판에서, 마을 지형 테스트는 마을에서 시작한다. */
/** guide: 초반 전투 가이드 창을 그대로 둔다. 기본은 모두 본 것으로 적어 다른 테스트를 막지 않게 한다. */
/** 모든 안내(전투 가이드 카드·범위 보기·보스전 전투 가이드)의 id. 새 안내가 생겨도 여기서 저절로 따라온다. */
const ALL_GUIDES = [...LESSONS.map((l) => l.id), ...RANGE_HINTS.map((h) => h.id), ...Object.keys(FIGHT_GUIDES)];
/**
 * 시온 몸 그림은 갑옷 단계(…-base-match, …-bronze)와, 검이 함께 그려진 자세에서는 든 검(…-base-wooden-sword)에 따라
 * 원래 시트를 다시 칠한 복사본으로 그려진다. 어느 시트인지만 볼 때 쓴다.
 */
const PAINTED_SUFFIX = /(?:-(?:base-match|base|bronze))?(?:-(?:wooden|iron|short|long)-sword)?$/;
const baseSheet = (key) => key.replace(PAINTED_SUFFIX, '');
/**
 * 페이지 안에서 다른 맵으로 다시 시작하고 다 열릴 때까지 기다린다(그 맵의 그림을 더 불러오느라 한 프레임으로는 모자란다).
 * evaluate에 넘기는 코드 안에 끼워 쓴다: const s = await restartAt('village-north');
 */
const RESTART_AT = `const restartAt = async (map) => {
  const g = window.__game; let t = performance.now();
  g.scene.getScene('game').scene.restart({ map });
  for (let i = 0; i < 1000; i++) {
    g.step(t += 16, 16);
    const s = g.scene.getScene('game');
    if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return s;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw Error('맵 입장 시간 초과: ' + map);
};`;

/** 지금 페이지의 그림 메모리를 놓고 다음 페이지로 간다 */
async function leaveTo(search) {
  await evaluate(RELEASE_GRAPHICS).catch(() => undefined);
  await send('Page.navigate', { url: appUrl + search });
}

async function load(map = 'south-field', { guide = false } = {}) {
  // 긴 전체 실행의 끝무렵에는 헤드리스 Chromium에서 새 페이지가 가끔 아주 느리게(1초에 1프레임 남짓) 돌아
  // 준비 시간을 넘긴다(브라우저 디버깅 기능을 켜면 사라져 원인은 못 찾았다). 그럴 때 한 번 다시 불러온다.
  // 앞 테스트가 남긴 잔광(쓰러짐 페널티)이 공명·흡수를 막지 않게 지운다.
  await evaluate(`(() => { try { __saves.removeItem('untitled-rpg.afterglow'); } catch {} return true; })()`).catch(() => undefined);
  for (let attempt = 0; ; attempt++) {
    const search = '?test=' + ++navigation + '&map=' + map;
    await leaveTo(search);
    try {
      await until(() => evaluate(`location.search === ${JSON.stringify(search)} && !!window.__game?.scene.getScene('game')?.damageNumbers`));
      break;
    } catch (error) {
      if (attempt >= 1) throw error;
    }
  }
  await evaluate('window.__game.loop.sleep()');
  if (!guide) await evaluate(`(() => { const all = ${JSON.stringify(ALL_GUIDES)};
    __saves.setItem('untitled-rpg.guide', JSON.stringify(all)); window.__game.scene.getScene('game').combatGuide.reload(); return true; })()`);
  // 장 카드도 모두 본 것으로 적는다: 테스트 안에서 장을 마쳐도 카드가 게임을 멈추지 않게.
  await evaluate(`(() => { __saves.setItem('untitled-rpg.chapter-cards', JSON.stringify({ seen: ${JSON.stringify(CHAPTER_CARD_IDS)} }));
    window.__game.scene.getScene('game').transitions.reloadChapterCards(); return true; })()`);
}

before(async () => {
  const appPort = await port();
  const debugPort = await port();
  appUrl = `http://127.0.0.1:${appPort}/`;
  profile = await mkdtemp(join(tmpdir(), 'untitled-gameplay-'));
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(appPort), '--strictPort'], { stdio: 'ignore' });
  await until(async () => (await fetch(appUrl)).ok);
  chrome = spawn(process.env.CHROMIUM_PATH || 'chromium', ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  chrome.on('error', () => {});
  const tabs = await until(async () => {
    const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
    return tabs.length ? tabs : undefined;
  });
  socket = new WebSocket(tabs[0].webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { requests.get(message.id)?.(message); requests.delete(message.id); }
  };
}, { timeout: 70000 });

after(async () => {
  socket?.close();
  const stop = async (child) => {
    if (!child || child.exitCode !== null || !child.pid) return;
    await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
  };
  await Promise.all([stop(chrome), stop(vite)]);
  // 크롬 본 프로세스가 끝난 뒤에도 보조 프로세스가 잠깐 프로필에 파일을 쓸 수 있어, 비우는 동안 ENOTEMPTY가 나면 다시 시도한다.
  if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

test('2장 여섯 인물은 각자의 스프라이트와 대화 초상화를 쓰고 대화 뒤에도 같은 외형을 유지한다', async () => {
  await load('east-stream&npcs=chapter2&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    return s.npcs.map(n => {
      const before = n.figure.texture.key;
      s.openDialogue(n.spot);
      const portrait = s.dialogue.portrait.texture.key, name = s.dialogue.nameText.text;
      while (s.dialogue.isOpen) s.dialogue.advance();
      n.faceTowards(n.x - 100, n.y - 100);
      return { id: n.def.id, before, after: n.figure.texture.key, portrait, name,
        expectedName: n.def.name, height: n.figure.displayHeight, expectedHeight: n.def.height,
        footOrigin: n.figure.originY, walkable: s.walkArea.contains(n.x, n.y) };
    });
  })()`);
  assert.deepEqual(result.map(n => n.id).sort(), ['dor', 'evan', 'finn', 'joan', 'marta', 'morgan']);
  for (const n of result) {
    assert.equal(n.before, `npc-${n.id}-cardinal`);
    assert.equal(n.after, `npc-${n.id}-diagonal`);
    assert.equal(n.portrait, `portrait-${n.id}`);
    assert.equal(n.name, n.expectedName);
    assert.ok(Math.abs(n.height - n.expectedHeight) < 4);
    assert.ok(n.footOrigin > .98 && n.footOrigin <= 1);
    assert.equal(n.walkable, true);
  }
});

test('동료 조안은 따라오기·공격·피격·회복에 자신의 시트를 쓴다', async () => {
  await load('east-stream&npcs=chapter2&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    s.setCompanion('joan');
    const c = s.companion;
    const pose = () => [c.figure.texture.key, c.figure.frame.name];
    const guard = pose(), profile = c.fighter.skin;
    c.placeAt(s.player.x - 280, s.player.y);
    const before = c.x;
    for (let i = 0; i < 15; i++) s.updateCompanion(s.now + i * 20, .02);
    const walking = pose();
    // 조안은 긴 무기(polearm)라 keepAway보다 붙은 적에게선 먼저 물러선다. 노 끝이 닿는 거리에 적을 둔다.
    const targets = [{ id: 0, x: c.x + 120, y: c.y, alive: true, attacking: false }];
    c.updateCombat(s.now + 900, .02, targets, s.walkArea, () => true, () => {});
    const attack = pose();
    c.receiveCombatHit(s.now + 1000, {x:c.x, y:c.y-100}, 1);
    const hit = pose();
    c.receiveCombatHit(s.now + 3000, {x:c.x, y:c.y-100}, 10000);
    const injured = pose();
    const downed = c.downed;
    c.revive();
    const recovered = pose();
    s.setCompanion(undefined);
    return { guard, profile, walking, attack, hit, injured, recovered, moved: c.x > before, downed };
  })()`);
  assert.equal(result.profile, 'joan', '조안 자신의 창술사 전투 프로필');
  assert.deepEqual(result.guard, ['npc-joan-combat', 'guard']);
  assert.equal(result.walking[0], 'npc-joan-cardinal');
  assert.match(result.walking[1], /^right-[1-3]$/);
  assert.deepEqual(result.attack, ['npc-joan-combat', 'attack']);
  assert.deepEqual(result.hit, ['npc-joan-combat', 'hit']);
  assert.deepEqual(result.injured, ['npc-joan-combat', 'injured']);
  assert.deepEqual(result.recovered, ['npc-joan-cardinal', 'right-0']);
  assert.equal(result.moved, true);
  assert.equal(result.downed, true);
});

test('조안의 고치는 잠든 자세를 유지하고 깨어나는 동작을 한 번 재생한다', async () => {
  await load('east-stream&npcs=chapter2&companion=none&action=joan-cocoon');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), j = s.npcs.find(n => n.def.id === 'joan');
    const advance = dt => j.update(s.now, dt, s.player, s.walkArea);
    const start = [j.x, j.y], texture = j.figure.texture.key;
    advance(3);
    const sleeping = j.figure.frame.name;
    j.setStoryAction('awaken');
    const frames = [j.figure.frame.name];
    for (let i = 0; i < 7; i++) {
      advance(.334);
      frames.push(j.figure.frame.name);
    }
    advance(4);
    return { texture, sleeping, frames, end: j.figure.frame.name, still: j.x === start[0] && j.y === start[1] };
  })()`);
  assert.equal(result.texture, 'npc-joan-cocoon-awaken');
  assert.equal(result.sleeping, result.frames[0]);
  assert.equal(new Set(result.frames).size, 8);
  assert.equal(result.end, result.frames[7]);
  assert.equal(result.still, true);
});

test('순찰 조사 전 테온과 대화하면 테온의 이름과 일러스트가 표시된다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    s.quests = { 'evening-patrol': { status: 'active', count: 0 }, 'teon-lunch': { status: 'done', count: 1 } };
    s.openDialogue(s.interactables.find(i => i.id === 'npc-teon'));
    return { name: s.dialogue.nameText.text, portrait: s.dialogue.portrait.texture.key,
      lines: s.dialogue.lines, progress: s.quests['evening-patrol'] };
  })()`);
  assert.equal(result.name, '테온');
  assert.equal(result.portrait, 'portrait-teon');
  assert.ok(result.lines.every(l => l.speaker === '테온'));
  assert.deepEqual(result.progress, { status: 'active', count: 0 });
});

test('들판 나무와 바위 객체는 같은 위치에 충돌이 있고 앞뒤 표시 순서가 바뀐다', async () => {
  await load('south-field');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    // 지름길 덤불처럼 자기 그림(texture)을 쓰는 소품은 따로 시험한다.
    const props = s.map.props.filter(p => p.frame !== 'sign' && !p.texture);
    const objects = props.map(p => {
      const sprite = s.children.list.find(o => o.texture?.key === 'village-props' && o.frame.name === p.frame && o.x === p.x && o.y === p.y);
      const obstacle = s.walkArea.obstacles.find(o => o.x === p.x && Math.abs(o.y - (p.y - p.footprint.ry * .45)) < .001);
      return !!sprite && sprite.depth === p.y && !!obstacle && !s.walkArea.contains(obstacle.x, obstacle.y);
    });
    const tree = props.find(p => p.frame === 'oak' && p.x > 1500 && p.y > 2000);
    s.player.placeAt(tree.x, tree.y - 120);
    const behind = s.player.depth < tree.y;
    s.player.placeAt(tree.x, tree.y + 120);
    const inFront = s.player.depth > tree.y;
    const rock = props.find(p => p.frame === 'boulders' && p.y > 1000 && p.y < 1300);
    const o = s.walkArea.obstacles.find(o => o.x === rock.x);
    const from = { x: o.x - o.rx - 30, y: o.y };
    const point = { set(x, y) { this.x = x; this.y = y; return this; } };
    s.walkArea.move(from.x, from.y, o.rx * 2 + 60, 0, point);
    return { objects, behind, inFront, rockStops: point.x < o.x && s.walkArea.contains(point.x, point.y),
      noBakedForeground: !s.children.list.some(o => o.name === 'map-art-foreground') };
  })()`);
  assert.ok(result.objects.length >= 25 && result.objects.every(Boolean));
  assert.equal(result.behind, true);
  assert.equal(result.inFront, true);
  assert.equal(result.rockStops, true);
  assert.equal(result.noBakedForeground, true);
});

test('장면을 다섯 번 재시작해도 적·포인터·텍스처 수와 초기 상태가 유지된다', async () => {
  await load();
  const result = await evaluate(`(async () => {
    const g = window.__game, s = g.scene.getScene('game');
    const counts = () => [s.enemies.length, s.input.manager.pointers.length, Object.keys(s.textures.list).length,
      s.events.listenerCount('update'), g.events.listenerCount('blur'), s.attackKeys.reduce((n, key) => n + key.listenerCount('down'), 0)];
    // 시온의 그림은 배경 일꾼이 칠해 보낸다(entities/armorAppearance.ts). 답이 올 틈을 주며 돌리고, 텍스처 수가 멈춘 뒤에 센다.
    for (let i = 0, still = 0, last = -1, t = performance.now(); still < 90 && i < 1500; i++) {
      g.headlessStep(t += 16, 16);
      await new Promise(resolve => setTimeout(resolve, 10));
      const n = Object.keys(s.textures.list).length;
      still = n === last ? still + 1 : 0; last = n;
    }
    const initial = counts(), restarts = [];
    for (let i = 0; i < 5; i++) {
      s.now = 8000; s.nextAttackAt = 9999; s.dodgeReadyAt = 9999;
      s.startAttack(s.now, 1); s.player.hurt(s.player.maxHp); s.onPlayerDeath();
      s.attackBufferedUntil = 9999; s.keyboardAttackPressed = true;
      s.playerRespawnAt = 9999; s.enemyRespawns.push({ at: 9999, enemy: s.enemies[0] });
      s.scene.restart(); g.step(performance.now(), 16); g.step(performance.now() + 16, 16);
      restarts.push({ counts: counts(), now: s.now, attack: s.nextAttackAt, dodge: s.dodgeReadyAt,
        pending: s.enemyRespawns.length, playerPending: s.playerRespawnAt !== undefined,
        trace: !!s.attackTrace, lunge: !!s.attackLunge, alive: s.player.alive,
        buffered: s.attackBufferedUntil !== undefined || s.keyboardAttackPressed });
    }
    return { initial, restarts };
  })()`);
  for (const run of result.restarts) {
    assert.deepEqual(run.counts, result.initial);
    assert.ok(run.now < 100);
    assert.equal(run.attack, 0);
    assert.equal(run.dodge, 0);
    assert.equal(run.pending, 0);
    assert.equal(run.playerPending, false);
    assert.equal(run.trace, false);
    assert.equal(run.lunge, false);
    assert.equal(run.buffered, false);
    assert.equal(run.alive, true);
  }
});

test('공격을 중단당하거나 죽은 적은 이전 명중 예약을 실행하지 않는다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, e = s.enemies[0];
    p.placeAt(2000, 650); let hits = 0;
    e.beginWindup(0, 1); e.interrupt(100);
    e.update(590, 0.05, p, s.walkArea, s.nav, () => hits++);
    const interrupted = hits;
    e.beginWindup(1000, 1); e.character.hurt(e.character.maxHp); e.kill();
    e.update(1590, 0.05, p, s.walkArea, s.nav, () => hits++);
    return { interrupted, hits, state: e.state };
  })()`);
  assert.equal(result.interrupted, 0);
  assert.equal(result.hits, 0);
  assert.equal(result.state, 'dead');
});

test('적 명중은 저프레임에서도 준비 동작+타격 시간이 지난 뒤 한 번만 발생한다', async () => {
  await load();
  const results = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, e = s.enemies[0];
    s.enemies = [e]; s.wantsAttack = () => false;
    const getDelta = s.tweens.getDelta, strike = s.onEnemyStrike, results = [];
    for (const delta of [1000 / 60, 100]) {
      p.revive(1000, 650); p.invulnerableUntil = 0; e.character.revive(1100, 650);
      s.now = 0; e.beginWindup(0, -1); const hits = [];
      // 명중 시각은 준비 동작 + 타격 시간 (예고 길이를 바꾸면 함께 따라온다)
      const strikeAt = e.windupMs + e.strikeMs;
      s.onEnemyStrike = (enemy) => { hits.push(s.now); strike(enemy); };
      s.tweens.getDelta = () => delta;
      while (s.now < 1000) { s.update(0, delta); s.tweens.update(); }
      results.push({ delta, hits, strikeAt, hp: p.hp, maxHp: p.maxHp, state: e.state });
    }
    s.tweens.getDelta = getDelta; s.onEnemyStrike = strike;
    return results;
  })()`);
  for (const run of results) {
    assert.equal(run.hits.length, 1);
    assert.ok(run.hits[0] >= run.strikeAt - 1e-6 && run.hits[0] < run.strikeAt + Math.min(run.delta, 50) + 1e-6, JSON.stringify(run));
    assert.equal(run.hp, run.maxHp - 8);
    assert.equal(run.state, 'recover');
  }
});

test('쓰러진 뒤의 창과 적의 부활은 시각 효과의 완료와 무관하게 공통 게임 시계의 기한에 실행된다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, e = s.enemies[0];
    p.sprite.setAttackFacing('up-left'); p.sprite.setGuarding(true);
    p.hurt(p.maxHp); s.onPlayerDeath(); const playerAt = s.playerRespawnAt;
    const poses = new Set([p.sprite.image.frame.name]);
    for (let t = 50; t <= 600; t += 50) {
      p.sprite.advance(50); poses.add(p.sprite.image.frame.name);
    }
    const collapse = { poses: [...poses], left: p.sprite.image.scaleX < 0,
      weaponVisible: p.sprite.weaponBack.visible || p.sprite.weaponFront.visible || p.sprite.supportHand.visible };
    const getDelta = s.tweens.getDelta; s.tweens.getDelta = () => 10000; s.tweens.update(); s.tweens.getDelta = getDelta;
    const cosmeticOnly = p.alive; s.updateRespawns(playerAt - 1); const before = p.alive;
    s.now = playerAt; s.updateRespawns(playerAt); const after = s.deathPanel.isOpen && !p.alive;
    p.setMotion(false); p.sprite.advance(50);
    const held = { frame: p.sprite.image.frame.name, alpha: p.sprite.alpha,
      nameVisible: p.nameText.visible, levelVisible: p.levelText.visible };
    p.revive(1000, 650); e.character.revive(1110, 650); e.character.hp = 1;
    const revived = { idle: !p.sprite.image.frame.name.startsWith('death-'),
      nameVisible: p.nameText.visible, levelVisible: p.levelText.visible };
    s.enemies = [e]; s.now = 0; s.comboStage = 2; s.comboExpiresAt = 10000; s.startAttack(0, 1);
    for (let t = 50; t <= 250; t += 50) {
      p.sprite.advance(50); s.now = t; s.updateAttackLunge(t); s.updateAttackTrace(t);
    }
    const pending = s.enemyRespawns[0]; if (!pending) throw new Error('적 사망 후 부활 예약 누락');
    s.updateRespawns(pending.at - 1); const enemyBefore = e.character.alive;
    s.now = pending.at; s.updateRespawns(pending.at);
    return { collapse, held, revived, cosmeticOnly, before, after, enemyBefore, enemyAfter: e.character.alive, pending: s.enemyRespawns.length };
  })()`);
  assert.deepEqual(result.collapse, { poses: Array.from({ length: 6 }, (_, i) => 'death-' + i), left: true, weaponVisible: false });
  assert.deepEqual(result.held, { frame: 'death-5', alpha: 1, nameVisible: false, levelVisible: false });
  assert.deepEqual(result.revived, { idle: true, nameVisible: true, levelVisible: true });
  assert.equal(result.cosmeticOnly, false);
  assert.equal(result.before, false, '기한 전에는 창이 뜨지 않는다');
  assert.equal(result.after, true, '기한에 창이 뜨고, 시온은 확인을 누를 때까지 쓰러져 있다');
  assert.equal(result.enemyBefore, false);
  assert.equal(result.enemyAfter, true);
  assert.equal(result.pending, 0);
});

test('회피는 가변 프레임과 좌우·세로·대각선 이동에서 같은 누적 거리를 적용한다', async () => {
  await load();
  const results = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, results = [];
    s.enemies = []; s.joystick.vector.set(0, 0);
    for (const deltas of [[50], [1000 / 30], [1000 / 60], [1000 / 120], [100], [7, 41, 19, 50, 33, 11]]) {
      for (const [x, y] of [[1, 0], [-1, 0], [0, -1], [Math.SQRT1_2, -Math.SQRT1_2]]) {
        p.revive(1400, 1000); s.now = 1000; s.dodgeReadyAt = 0;
        s.startDodge(s.now, new p.knockback.constructor(x, y));
        let i = 0;
        while (s.now < 1350) s.update(0, deltas[i++ % deltas.length]);
        results.push({ x, y, dx: p.x - 1400, dy: p.y - 1000, progress: s.dodgeProgress, dodging: p.dodging });
      }
    }
    return results;
  })()`);
  assert.equal(results.length, 24);
  for (const result of results) {
    assert.ok(Math.abs(result.dx - result.x * 250) < 1e-6);
    assert.ok(Math.abs(result.dy - result.y * 250 * 0.7) < 1e-6);
    assert.equal(result.progress, 1);
    assert.equal(result.dodging, false);
  }
});

test('터치·키보드의 짧은 공격과 콤보 예약을 처리하고 누르고 있을 때만 자동 반복한다', async () => {
  await load();
  const results = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, results = [];
    s.enemies = []; s.joystick.vector.set(0, 0);
    let attacks = 0; const blade = s.hero.blade, start = blade.start;
    blade.start = (...args) => { attacks++; start.apply(blade, args); };
    const pointer = { id: 77, x: s.attackButton.image.x, y: s.attackButton.image.y };
    for (const source of ['touch', 'keyboard']) {
      const key = s.attackKeys[0];
      const down = () => source === 'touch' ? s.input.emit('pointerdown', pointer)
        : key.onDown(new KeyboardEvent('keydown', { code: 'Space', keyCode: 32 }));
      const up = () => source === 'touch' ? s.input.emit('pointerup', pointer)
        : key.onUp(new KeyboardEvent('keyup', { code: 'Space', keyCode: 32 }));
      const tap = () => { down(); up(); };
      const reset = () => {
        up(); s.clearAttackInput(); p.revive(1000, 650); s.now = 1000;
        s.nextAttackAt = 0; s.comboStage = 0; s.comboExpiresAt = 0; s.playerRespawnAt = undefined;
        s.dodgeProgress = 1; s.dodgeUntil = 0; s.dodgeReadyAt = 0; attacks = 0;
      };
      const tick = () => { s.update(0, 50); };
      reset(); tap(); tick(); const quickTap = attacks;
      while (s.now < 1700) tick(); const noExtraAfterTap = attacks;
      reset(); tap(); tick(); const ready = s.nextAttackAt;
      while (s.now < ready - 100) tick();
      tap(); tick(); while (s.now < ready + 50) tick(); const bufferedCombo = attacks;
      while (s.now < 1900) tick(); const consumedOnce = attacks;
      reset(); tap(); tick(); tap(); tick();
      while (s.now < 1700) tick(); const expired = attacks;
      reset(); down(); while (s.now < 2000) tick();
      const held = attacks; up(); while (s.now < 2600) tick(); const released = attacks;
      results.push({ source, quickTap, noExtraAfterTap, bufferedCombo, consumedOnce, expired, held, released });
    }
    return results;
  })()`);
  for (const result of results) {
    assert.equal(result.quickTap, 1, result.source);
    assert.equal(result.noExtraAfterTap, 1, result.source);
    assert.equal(result.bufferedCombo, 2, result.source);
    assert.equal(result.consumedOnce, 2, result.source);
    assert.equal(result.expired, 1, result.source);
    assert.ok(result.held >= 3, result.source);
    assert.equal(result.released, result.held, result.source);
  }
});

test('창고 뒷문은 퀘스트 11 사라진 청동 전에는 안에서 잠겨 열리지 않고, 마친 뒤에는 나루 쪽에서 연다', async () => {
  await load('reed-swamp');
  const before = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    s.enemies = [];
    const gate = s.children.getByName('village-prop-ferry-back-gate');
    const gateLever = s.interactables.find(a => a.id === 'swamp-gate-latch');
    const callouts = [];
    s.hud.showCallout = text => callouts.push(text);
    const interact = spot => {
      s.player.placeAt(spot.x, spot.y);
      s.updateInteraction(s.now);
      const label = s.attackButton.text.text;
      s.attackButton.pressed = true;
      s.updateInteraction(s.now);
      return label;
    };
    const closed = [gate.texture.key, s.map.exits.some(e => e.shortcut)];
    const gateAction = interact(gateLever);
    return { closed, gateAction, gate: gate.texture.key, exits: s.map.exits.some(e => e.shortcut),
      latch: s.interactables.includes(gateLever), callouts,
      saved: (JSON.parse(__saves.getItem('untitled-rpg.world-gates') ?? '{"opened":[]}').opened).includes('ferry-back-gate') };
  })()`);
  assert.deepEqual(before.closed, ['ferry-back-gate-closed', false]);
  assert.equal(before.gateAction, '살펴보기');
  assert.equal(before.gate, 'ferry-back-gate-closed');
  assert.equal(before.exits, false);
  assert.equal(before.latch, true, '잠긴 뒷문은 다시 살펴볼 수 있다');
  assert.ok(before.callouts.includes('안쪽에서 빗장이 질려 있다 · 열리지 않는다'), JSON.stringify(before.callouts));
  assert.equal(before.saved, false, '잠긴 뒷문은 열린 것으로 저장하지 않는다');

  // 예전에 열어 둔 저장이 남아 있어도 퀘스트 11 전에는 닫힌 것으로 본다.
  await evaluate(`__saves.setItem('untitled-rpg.ferry-back-gate', 'open')`);
  for (const map of ['reed-swamp', 'ferry-village']) {
    await load(map);
    assert.deepEqual(await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const gate = s.children.getByName('village-prop-ferry-back-gate');
      return { gate: gate.texture.key, exit: s.map.exits.some(e => e.shortcut) };
    })()`), { gate: 'ferry-back-gate-closed', exit: false }, map);
  }
  // 예전 키는 탐색 기록(untitled-rpg.world-gates) 하나로 옮겨지고 지워진다.
  assert.deepEqual(await evaluate(`(() => ({ legacy: __saves.getItem('untitled-rpg.ferry-back-gate'),
    opened: JSON.parse(__saves.getItem('untitled-rpg.world-gates')).opened }))()`),
    { legacy: null, opened: ['ferry-back-gate'] });
  // 나루 쪽 창고 뒷문도 퀘스트 11 전에는 잠겨 살펴보기만 되고, 퀘스트 11 완료 후에는 안쪽(나루)에서 직접 열 수 있다.
  const ferryGateCheck = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const latch = s.interactables.find(a => a.id === 'ferry-gate-latch');
    const callouts = [];
    s.hud.showCallout = text => callouts.push(text);
    const interact = () => {
      s.player.placeAt(latch.x, latch.y);
      s.updateInteraction(s.now);
      const label = s.attackButton.text.text;
      s.attackButton.pressed = true;
      s.updateInteraction(s.now);
      return label;
    };
    const lockedLabel = interact();
    s.quests['missing-bronze'] = { status: 'done', count: 1 };
    const openLabel = interact();
    const gate = s.children.getByName('village-prop-ferry-back-gate');
    return { lockedLabel, openLabel, texture: gate.texture.key, hasExit: s.map.exits.some(e => e.shortcut), callouts };
  })()`);
  assert.equal(ferryGateCheck.lockedLabel, '살펴보기');
  assert.equal(ferryGateCheck.openLabel, '문 빗장 열기');
  assert.equal(ferryGateCheck.texture, 'ferry-back-gate-open');
  assert.equal(ferryGateCheck.hasExit, true);
  assert.ok(ferryGateCheck.callouts.some(c => c.includes('잠겨 있다')));
  assert.ok(ferryGateCheck.callouts.some(c => c.includes('갈대밭 늪 지름길 개통')));
  await evaluate(`(() => {
    __saves.removeItem('untitled-rpg.world-gates');
  })()`);
});

test('금 간 벽은 접근해서 살펴볼 수 있고 통과하거나 이동할 수 없다', async () => {
  for (const [map, id] of [
    ['west-forest', 'forest-cracked-wall'], ['east-pass', 'east-pass-cracked-wall'], ['abandoned-foundry', 'foundry-cracked-wall'],
  ]) {
    await load(map);
    const result = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game'), id = ${JSON.stringify(id)};
      s.enemies = [];
      const wall = s.children.getByName('village-prop-' + id);
      const spot = s.interactables.find(a => a.id === id);
      const callouts = [];
      s.hud.showCallout = text => callouts.push(text);
      s.player.placeAt(spot.x, spot.y);
      s.updateInteraction(s.now);
      const action = s.primaryAction, label = s.attackButton.text.text;
      s.attackButton.pressed = true;
      s.updateInteraction(s.now);
      return { texture: wall.texture.key, walkable: s.walkArea.contains(spot.x, spot.y),
        blocked: !s.walkArea.hasClearPath(spot.x, spot.y, wall.x, wall.y - 40),
        exit: s.checkExit(), action, label, callouts, clue: spot.inspect.text };
    })()`);
    assert.equal(result.texture, `${id}-closed`);
    assert.equal(result.walkable, true);
    assert.equal(result.blocked, true);
    assert.equal(result.exit, false);
    assert.equal(result.action, 'inspect');
    assert.equal(result.label, '살펴보기');
    assert.deepEqual(result.callouts, [result.clue]);
  }
});

test('순례 협곡의 밧줄 사다리는 위에서 내려 양쪽으로 쓰며 같은 맵의 전투 상태와 개통 기록을 유지한다', async () => {
  await load('pilgrim-gorge');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    const ladder = s.children.getByName('village-prop-gorge-rope-ladder');
    const top = s.interactables.find(a => a.id === 'gorge-ladder-top');
    const closed = ladder.texture.key;
    p.placeAt(top.x, 1552);
    s.updateInteraction(s.now);
    const bottomLocked = s.primaryAction === 'inspect' && s.attackButton.text.text === '살펴보기' && !s.map.localShortcut;
    p.placeAt(top.x, top.y);
    s.updateInteraction(s.now);
    const unlockLabel = s.attackButton.text.text;
    s.attackButton.pressed = true;
    s.updateInteraction(s.now);
    const bottom = s.interactables.find(a => a.id === 'gorge-ladder-bottom');
    const open = ladder.texture.key;
    const route = s.map.localShortcut?.from === top && s.map.localShortcut?.to === bottom;
    // 미니맵의 땅도 새로 구워 지름길 줄이 보인다.
    const land = s.minimap.ground.texture, b = s.minimap.preview.bounds, image = land.getSourceImage();
    const pixel = image.getContext('2d').getImageData((top.x - b.left) / (b.right - b.left) * image.width, ((top.y + bottom.y) / 2 - b.top) / (b.bottom - b.top) * image.height, 1, 1).data;
    const minimapLine = land === g.textures.get('minimap-ground') && Math.abs(pixel[0] - 0xc6) + Math.abs(pixel[1] - 0xdb) + Math.abs(pixel[2] - 0xa2) < 60;
    const wallSolid = !s.walkArea.hasClearPath(top.x, top.y, bottom.x, bottom.y);
    const enemies = s.enemies.slice();
    const hp = p.hp;
    const camera = s.cameras.main;
    const travel = () => {
      s.updateInteraction(s.now);
      const label = s.attackButton.text.text;
      s.attackButton.pressed = true;
      s.updateInteraction(s.now);
      const started = s.traveling;
      // Camera effects use their own clock, independent of the paused combat loop.
      for (let i = 0; s.traveling && i < 35; i++) camera.fadeEffect.update(i * 16, 16);
      return { label, started, arrived: [p.x, p.y], ended: !s.traveling };
    };
    const down = travel();
    const up = travel();
    return { closed, bottomLocked, unlockLabel, open, route, minimapLine, wallSolid, down, up,
      sameMap: s.mapId === 'pilgrim-gorge', sameEnemies: enemies.every((enemy, i) => enemy === s.enemies[i]), sameHp: p.hp === hp };
  })()`);
  assert.deepEqual(result, {
    closed: 'east-pass-rope-ladder-closed', bottomLocked: true, unlockLabel: '사다리 내리기', open: 'east-pass-rope-ladder-open',
    route: true, minimapLine: true, wallSolid: true,
    down: { label: '내려가기', started: true, arrived: [420, 1552], ended: true },
    up: { label: '올라가기', started: true, arrived: [420, 1220], ended: true },
    sameMap: true, sameEnemies: true, sameHp: true,
  });
  await load('pilgrim-gorge');
  assert.equal(await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    return Boolean(s.map.localShortcut) && s.interactables.some(a => a.id === 'gorge-ladder-bottom');
  })()`), true);
  await evaluate(`__saves.removeItem('untitled-rpg.world-gates')`);
});

test('공격 중에는 조이스틱으로 움직이지 않고 공격 자체의 전진만 하며, 공격이 끝나면 다시 걷는다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    s.enemies = []; s.joystick.vector.set(0, 0);
    p.revive(1000, 650); s.now = 1000; s.nextAttackAt = 0; s.comboStage = 0; s.comboExpiresAt = 0;
    s.dodgeProgress = 1; s.dodgeUntil = 0; s.dodgeReadyAt = 0;
    const tick = () => s.update(0, 16);
    // 오른쪽을 보고 서서 공격한 뒤, 공격 중에 조이스틱을 아래로 민다.
    s.joystick.vector.set(1, 0); tick(); s.joystick.vector.set(0, 0); tick();
    const start = { x: p.x, y: p.y };
    s.attackButton.pressed = true; tick();
    const attacking = p.isAttacking;
    s.joystick.vector.set(0, 1);
    let maxDrift = 0;
    while (p.isAttacking && s.now < 3000) { tick(); if (p.isAttacking) maxDrift = Math.max(maxDrift, Math.abs(p.y - start.y)); }
    const lunged = p.x - start.x;
    const before = p.y;
    for (let i = 0; i < 20; i++) tick();
    s.joystick.vector.set(0, 0);
    return { attacking, maxDrift, lunged, walksAfter: p.y - before };
  })()`);
  assert.equal(result.attacking, true);
  assert.ok(result.maxDrift < 0.5, `공격 중 아래로 ${result.maxDrift}px 움직임`);
  assert.ok(result.lunged > 5, `공격 전진 ${result.lunged}px`);
  assert.ok(result.walksAfter > 20, `공격 뒤 걷기 ${result.walksAfter}px`);
});

test('조이스틱은 왼쪽 아래 영역 어디를 눌러도 그 자리에서 시작하고, 손을 떼면 쉬는 자리로 돌아가며, 버튼·메뉴 위에서는 잡히지 않는다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), j = s.joystick, H = 720, W = s.scale.gameSize.width;
    const rest = { x: j.centerX, y: j.centerY };
    const ptr = (id, x, y) => ({ id, x, y });
    // 예전 패드에서 먼 곳(쉬는 자리에서 300px 오른쪽 위)을 누른다.
    s.input.emit('pointerdown', ptr(41, rest.x + 300, rest.y - 200));
    const grabbed = j.isActive, center = { x: j.centerX, y: j.centerY };
    s.input.emit('pointermove', ptr(41, rest.x + 300 + j.size, rest.y - 200));
    const right = j.vector.x;
    s.input.emit('pointerup', ptr(41, rest.x + 300 + j.size, rest.y - 200));
    const released = !j.isActive && j.vector.length() === 0 && j.centerX === rest.x && j.centerY === rest.y;
    // 화면 모서리를 누르면 패드가 화면 안으로 당겨진다.
    s.input.emit('pointerdown', ptr(42, 3, H - 2));
    const corner = { x: j.centerX, y: j.centerY, r: j.size };
    s.input.emit('pointerup', ptr(42, 3, H - 2));
    // 공격 버튼, 화면 위쪽(체력 표시)은 잡지 않는다.
    s.input.emit('pointerdown', ptr(43, s.attackButton.image.x, s.attackButton.image.y));
    const onAttack = j.isActive; s.input.emit('pointerup', ptr(43, s.attackButton.image.x, s.attackButton.image.y));
    s.input.emit('pointerdown', ptr(44, 200, 100));
    const onHud = j.isActive; s.input.emit('pointerup', ptr(44, 200, 100));
    // 메뉴가 열려 있으면 잡지 않는다.
    s.openPause();
    s.input.emit('pointerdown', ptr(45, rest.x, rest.y));
    const onMenu = j.isActive; s.input.emit('pointerup', ptr(45, rest.x, rest.y));
    s.pauseMenu.close();
    return { grabbed, center: center.x === rest.x + 300 && center.y === rest.y - 200, right: right > 0.9, released,
      corner: corner.x === corner.r && corner.y === H - corner.r, onAttack, onHud, onMenu };
  })()`);
  assert.deepEqual(result, { grabbed: true, center: true, right: true, released: true, corner: true, onAttack: false, onHud: false, onMenu: false });
});

test('몬스터가 쓰러지면 머리 위 레벨 글씨도 몸과 함께 사라지고, 다시 나타나면 보인다', async () => {
  await load();
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.length > 0; })()`));
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), e = s.enemies[0], c = e.character;
    const tag = c.list.find(o => o.texture?.key.startsWith('level-badge-Lv. '));
    const shown = tag.alpha;
    c.hurt(c.hp); e.kill();
    // 쓰러지는 연출은 실제 시간으로 흐르므로, 레벨 글씨가 몸과 같은 '사라지기' 연출에 들어 있는지 본다.
    const fade = s.tweens.getTweensOf(tag)[0];
    const together = !!fade && fade.targets.includes(c.sprite) && fade.targets.includes(tag);
    // 다 사라진 상태에서 다시 나타나면 레벨 글씨도 다시 보인다.
    tag.setAlpha(0);
    e.respawn(c.x, c.y);
    return { shown, together, revived: tag.alpha };
  })()`);
  assert.equal(result.shown, 1);
  assert.equal(result.together, true, '레벨 글씨도 몸과 함께 사라진다');
  assert.equal(result.revived, 1);
});

test('회피·포커스 이탈·사망은 이전 공격 예약을 취소하고 부활 직전의 죽은 상태 입력도 버린다', async () => {
  await load();
  const results = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, results = [];
    s.enemies = []; s.joystick.vector.set(0, 0);
    const pointer = { id: 77, x: s.attackButton.image.x, y: s.attackButton.image.y };
    const tap = () => { s.input.emit('pointerdown', pointer); s.input.emit('pointerup', pointer); };
    for (const cancel of ['dodge', 'blur', 'death']) {
      p.revive(1000, 650); s.clearAttackInput(); s.now = 1000;
      s.nextAttackAt = 1100; s.dodgeProgress = 1; s.dodgeUntil = 0; s.dodgeReadyAt = 0; s.comboStage = 0;
      tap(); s.updatePlayer(s.now, 0.05);
      if (cancel === 'dodge') s.startDodge(s.now, new p.knockback.constructor(1, 0));
      if (cancel === 'blur') s.game.events.emit('blur');
      if (cancel === 'death') { p.hurt(p.maxHp); s.onPlayerDeath(); }
      const cleared = s.attackBufferedUntil === undefined && !s.keyboardAttackPressed;
      if (cancel === 'death') {
        // 마지막 사망 프레임의 짧은 입력도 부활 시 이어받지 않는다.
        s.now = s.playerRespawnAt; tap(); s.updateRespawns(s.now); s.updatePlayer(s.now, 0.05);
      } else {
        for (let i = 0; i < 10; i++) { s.update(0, 50); }
      }
      results.push({ cancel, cleared, stage: s.comboStage, attacking: p.isAttacking });
    }
    return results;
  })()`);
  for (const result of results) {
    assert.equal(result.cleared, true, result.cancel);
    assert.equal(result.stage, 0, result.cancel);
    assert.equal(result.attacking, false, result.cancel);
  }
});

test('프레임이 타격 시간 경계를 넘을 때 유효 구간 밖 접촉은 빗나가고 안쪽 접촉만 한 번 맞는다', async () => {
  await load();
  const results = await evaluate(`(async () => {
    const { strikePoseStart } = await import('/src/entities/heroFrames.ts');
    const { PLAYER } = await import('/src/config.ts');
    const s = window.__game.scene.getScene('game'), p = s.player, rig = p.sprite, e = s.enemies[0];
    s.enemies = [e]; e.interrupt = () => {};
    const line = (y) => ({ base: { x: 1060, y }, tip: { x: 1150, y } });
    const blade = rig.getBlade, results = [];
    // 3타의 판정 구간: 타격 자세가 나타날 때부터 hitDelayMs + hitWindowMs까지 (공격 선딜을 바꾸면 함께 따라온다)
    const open = strikePoseStart(2, 'right'), close = PLAYER.combo[2].hitDelayMs + PLAYER.hitWindowMs;
    for (const [name, from, to, y0, y1] of [
      // 칼날이 적(y 650)을 지나는 순간이 구간 앞·구간 뒤·구간 안·구간을 걸쳐 있는 경우
      ['before', open - 40, open - 5, 605, 800], ['after', close + 5, close + 30, 700, 605],
      ['inside', open + 5, close - 5, 700, 560], ['both', open - 50, close + 80, 700, 500]
    ]) {
      p.revive(1000, 650); e.character.revive(1100, 650); s.comboStage = 2; s.comboExpiresAt = 10000;
      s.startAttack(0, 1); s.attackTrace.elapsed = from; s.attackTrace.previous = line(y0);
      rig.getBlade = () => line(y1); let hits = 0;
      e.character.hurt = () => { hits++; return false; };
      s.now = to; s.updateAttackTrace(to); s.updateAttackTrace(to + 1);
      results.push({ name, hits });
    }
    rig.getBlade = blade; return results;
  })()`);
  assert.deepEqual(results.map((r) => r.hits), [0, 0, 1, 1]);
});

test('공격 효과는 프레임 속도와 무관하게 한 객체와 일정한 수의 궤적 표본을 사용한다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, results = [];
    s.enemies = []; s.joystick.vector.set(0, 0);
    let created = 0, begun = 0;
    const graphics = s.add.graphics, begin = s.effects.beginAttack;
    s.add.graphics = (...args) => { created++; return graphics.apply(s.add, args); };
    s.effects.beginAttack = (...args) => { begun++; return begin.apply(s.effects, args); };
    for (const fps of [20, 30, 60, 120]) {
      for (const stage of [0, 1, 2]) {
        s.effects.update(1e9); p.revive(1000, 650); s.now = 1000;
        s.comboStage = stage; s.comboExpiresAt = 10000; s.startAttack(1000, 1);
        const before = begun;
        // 3타의 궤적은 타격이 끝난 뒤 230ms에 걸쳐 옅어지므로 다 사라질 때까지 돌린다.
        while (s.now < 1600) { s.update(0, 1000 / fps); }
        const effect = s.effects.attackPool[0];
        results.push({ fps, stage, begun: begun - before, samples: effect.samples.length,
          active: effect.graphic.active, visible: effect.graphic.visible, pool: s.effects.attackPool.length });
      }
    }
    s.add.graphics = graphics; s.effects.beginAttack = begin;
    return { results, created };
  })()`);
  // 풀에 든 공격 효과 하나가 먹선(inkGraphic)과 빛 궤적(graphic) 두 장을 처음 한 번만 만든다.
  assert.equal(result.created, 2);
  assert.equal(result.results.length, 12);
  for (const run of result.results) {
    assert.equal(run.begun, 1, JSON.stringify(run));
    assert.equal(run.samples, result.results.find(r => r.stage === run.stage).samples, JSON.stringify(run));
    assert.ok(run.samples >= 6, JSON.stringify(run));
    assert.equal(run.pool, 1);
    assert.equal(run.active, false);
    assert.equal(run.visible, false);
  }
});

test('회피 잔상은 프레임 이미지를 재사용하고 장면 재시작 때 효과 풀을 비운다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    s.enemies = []; s.joystick.vector.set(0, 0);
    let images = 0; const image = s.add.image;
    s.add.image = (...args) => { images++; return image.apply(s.add, args); };
    const counts = [];
    for (let repeat = 0; repeat < 3; repeat++) {
      p.revive(1000, 650); s.now = 1000 + repeat * 1000;
      const end = s.now + 600; s.startDodge(s.now, new p.knockback.constructor(1, 0));
      while (s.now < end) { s.update(0, 16); }
      counts.push({ images, pool: s.effects.ghostPool.length,
        hidden: s.effects.ghostPool.every((e) => !e.object.active && !e.object.visible),
        children: s.effects.ghostPool.map((e) => e.object.list.length) });
    }
    s.add.image = image;
    const old = s.effects;
    s.startAttack(s.now, 1); s.now += 250; p.sprite.advance(50); s.updateAttackTrace(s.now);
    s.scene.restart(); g.step(performance.now(), 16); g.step(performance.now() + 16, 16);
    return { counts, oldAttackPool: old.attackPool.length, oldGhostPool: old.ghostPool.length,
      newAttackPool: s.effects.attackPool.length, newGhostPool: s.effects.ghostPool.length, enemies: s.enemies.length };
  })()`);
  assert.ok(result.counts[0].images > 0);
  for (const run of result.counts) {
    assert.equal(run.images, result.counts[0].images);
    assert.equal(run.pool, result.counts[0].pool);
    assert.ok(run.pool <= 6);
    assert.equal(run.hidden, true);
    assert.ok(run.children.every((n) => n === 4));
  }
  assert.equal(result.oldAttackPool, 0);
  assert.equal(result.oldGhostPool, 0);
  assert.equal(result.newAttackPool, 0);
  assert.equal(result.newGhostPool, 0);
  assert.equal(result.enemies, 6);
});

test('실제 이동 방향에 맞는 원본 프레임을 표시하고 정지·잔상에서 발 위치와 그림을 유지한다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite, runs = [];
    s.enemies = []; s.now = 1000;
    for (const [name, x, y] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0],
      ['down-left', -.707, .707], ['down-right', .707, .707], ['up-left', -.707, -.707], ['up-right', .707, -.707]]) {
      // 걷기 시트를 본다: 야외에서 끝까지 밀면 달리기 시트를 쓰므로(locomotion.ts runInputThreshold) 약하게 민다.
      p.revive(1000, 640); s.joystick.vector.set(x * .4, y * .4);
      for (let i = 0; i < 3; i++) { hero.advance(50); s.updatePlayer(s.now += 50, .05); }
      const moving = hero.image.frame.name;
      const foot = hero.image.getWorldTransformMatrix().transformPoint(0, 0);
      const mirrored = hero.image.scaleX < 0;
      s.joystick.vector.set(0, 0); s.updatePlayer(s.now += 50, .05);
      runs.push({ name, moving, idle: hero.image.frame.name, mirrored, error: Math.hypot(foot.x - p.x, foot.y - p.y) });
    }
    hero.play('dodge'); hero.advance(150);
    const ghost = hero.spawnGhost(p.x, p.y, p.y - 1, 0x9fc4ff, .35);
    hero.play('walk'); hero.setMovement(-1, -1);
    hero.spawnGhost(p.x, p.y, p.y - 1, 0x9fc4ff, .35, ghost);
    const copy = ghost.getAt(1);
    const reused = copy.texture.key === hero.image.texture.key && copy.frame.name === hero.image.frame.name;
    ghost.destroy();
    return { runs, reused };
  })()`);
  for (const [row, name] of ['down', 'left', 'right', 'up'].entries()) {
    const run = result.runs.find((r) => r.name === name);
    assert.equal(Math.floor(Number(run.moving.slice(5)) / 4), row);
    assert.equal(run.idle, `walk-${row * 4}`);
    assert.equal(run.mirrored, false);
    // 걸음마다 몸이 살짝 출렁이고 눌린다(locomotion.ts의 절차적 탄성): 발 자리는 1px 안에서만 흔들린다.
    assert.ok(run.error < 1, JSON.stringify(run));
  }
  for (const [row, name] of ['down-left', 'down-right', 'up-left', 'up-right'].entries()) {
    const run = result.runs.find((r) => r.name === name);
    assert.equal(Math.floor(Number(run.moving.slice(9)) / 4), row);
    assert.equal(run.idle, `diagonal-${row * 4}`);
    assert.equal(run.mirrored, false);
    assert.ok(run.error < 1, JSON.stringify(run));
  }
  assert.equal(result.reused, true);
});

test('1·2·3타 휘두르기 음원은 빗나가도 한 번 재생되고 명중음은 별도로 난다', async () => {
  await load();
  await send('Runtime.evaluate', {
    expression: "(() => { const a = window.__game.scene.getScene('game').combatAudio; a.unlock(); return a.ctx?.resume?.(); })()",
    userGesture: true,
    awaitPromise: true,
  });
  await until(() => evaluate("window.__game.scene.getScene('game').combatAudio.swingBuffers?.length === 3"));
  const runs = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), audio = s.combatAudio, ctx = audio.ctx;
    const p = s.player, hero = p.sprite, enemy = s.enemies[0], runs = [];
    let cues;
    const createBufferSource = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      source.start = (...args) => {
        const stage = audio.swingBuffers.indexOf(source.buffer);
        if (stage !== -1) cues.push({ stage, ms: Math.round(source.buffer.duration * 1000) });
        start(...args);
      };
      return source;
    };
    const playHit = audio.playHit.bind(audio);
    audio.playHit = (...args) => { cues.push('hit'); playHit(...args); };
    enemy.character.hurt = () => false;
    enemy.interrupt = () => {};
    for (const mode of ['miss', 'hit', 'cancel']) for (const stage of [0, 1, 2]) {
      cues = [];
      s.enemies = mode === 'hit' ? [enemy] : [];
      p.revive(1000, 650); enemy.character.revive(1110, 650);
      s.comboStage = stage; s.comboExpiresAt = 10000; s.now = 1000;
      s.startAttack(s.now, 1);
      const windupSilent = cues.length === 0;
      if (mode === 'cancel') p.endAttack();
      for (let i = 1; i <= 20; i++) {
        hero.advance(16); s.now = 1000 + i * 16;
        s.updateAttackLunge(s.now); s.updateAttackTrace(s.now);
      }
      runs.push({ mode, stage, windupSilent, cues });
    }
    return runs;
  })()`);
  assert.equal(runs.length, 9);
  for (const { mode, stage, windupSilent, cues } of runs) {
    assert.equal(windupSilent, true);
    const swing = { stage, ms: [200, 230, 150][stage] };
    assert.deepEqual(cues, mode === 'cancel' ? [] : mode === 'hit' ? [swing, 'hit'] : [swing]);
  }
});

test('1·2·3타 명중음과 정밀 패링 음원은 인라인 MP3가 합성음 대신 트림된 길이로 재생되고, 패링은 몇 번 이어도 같은 강철 음원을 쓴다', async () => {
  await load();
  await send('Runtime.evaluate', {
    expression: "(() => { const a = window.__game.scene.getScene('game').combatAudio; a.unlock(); return a.ctx?.resume?.(); })()",
    userGesture: true,
    awaitPromise: true,
  });
  await until(() => evaluate("window.__game.scene.getScene('game').combatAudio.buffers.size === 6"));
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), audio = s.combatAudio, ctx = audio.ctx;
    const durations = Object.fromEntries([...audio.buffers.entries()].map(([k, b]) => [k, Math.round(b.duration * 1000)]));
    const played = [];
    let synthOscillators = 0;
    const createBufferSource = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      source.start = (...args) => {
        for (const [k, b] of audio.buffers.entries()) {
          if (source.buffer === b) played.push(k);
        }
        start(...args);
      };
      return source;
    };
    const createOscillator = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => { synthOscillators++; return createOscillator(); };

    audio.playHit('normal', false, false, 0);
    audio.playHit('normal', false, false, 1);
    audio.playHit('finisher', false, false, 2);
    audio.playParry('perfect', 1);
    audio.playParry('perfect', 2);
    audio.playParry('perfect', 3);
    audio.playParry('perfect', 4);
    return { durations, played, synthOscillators };
  })()`);
  assert.deepEqual(result.durations, {
    'hit-1': 300,
    'hit-2': 320,
    'hit-3': 420,
    'parry-1': 480,
    'parry-2': 580,
    'parry-3': 760,
  });
  assert.deepEqual(result.played, ['hit-1', 'hit-2', 'hit-3', 'parry-2', 'parry-2', 'parry-2', 'parry-2']);
  // 음원이 재생되므로 합성음으로 폴백하지 않는다. 패링만 음원 아래에 짧은 저음을 하나씩 깐다(네 번 = 4).
  assert.equal(result.synthOscillators, 4, '커스텀 음원이 재생되므로 합성 오실레이터로 폴백하지 않는다');
});

test('새 공격 그림의 실제 검날은 20·30·60·120fps와 좌우 모든 콤보에서 적을 한 번 맞힌다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite, e = s.enemies[0], runs = [];
    s.enemies = [e]; s.joystick.vector.set(0, 0);
    for (const fps of [20, 30, 60, 120]) for (const facing of [-1, 1]) for (const stage of [0, 1, 2]) {
      p.revive(1000, 650); e.character.revive(1000 + facing * 110, 650);
      s.comboStage = stage; s.comboExpiresAt = 10000; s.now = 1000;
      s.startAttack(1000, facing);
      let hits = 0;
      e.character.hurt = () => { hits++; return false; }; e.interrupt = () => {};
      for (let i = 1; i <= Math.ceil(fps * .32); i++) {
        hero.advance(1000 / fps); s.now = 1000 + i * 1000 / fps;
        s.updateAttackLunge(s.now); s.updateAttackTrace(s.now);
      }
      runs.push({ fps, facing, stage, hits });
    }
    return runs;
  })()`);
  assert.equal(result.length, 24);
  for (const run of result) assert.equal(run.hits, 1, JSON.stringify(run));
});

test('8방향의 모든 콤보는 20·30·60·120fps에서 가까운 앞쪽(3타와 위아래 2타는 옆까지)만 명중하고 같은 방향으로 전진·넉백한다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite, enemies = s.enemies.slice(0, 4), runs = [];
    s.joystick.vector.set(0, 0);
    const directions = [['right', 1, 0], ['down-right', 1, 1], ['down', 0, 1], ['down-left', -1, 1],
      ['left', -1, 0], ['up-left', -1, -1], ['up', 0, -1], ['up-right', 1, -1]];
    const drawAttack = s.effects.drawAttack.bind(s.effects);
    let fx, samples, shortestPath, followThrough;
    s.effects.drawAttack = (effect, sweep, time, displayed, origin) => {
      const graphic = effect.graphic, moveTo = graphic.moveTo, lineTo = graphic.lineTo;
      const path = [];
      graphic.moveTo = (x,y) => { path.push({ x, y }); return moveTo.call(graphic, x, y); };
      graphic.lineTo = (x,y) => { path.push({ x, y }); return lineTo.call(graphic, x, y); };
      try { drawAttack(effect, sweep, time, displayed, origin); }
      finally { graphic.moveTo = moveTo; graphic.lineTo = lineTo; }
      const frame = hero.image.frame.name;
      fx ??= { frame, pathSize: path.length };
      shortestPath = Math.min(shortestPath, path.length);
      if (frame !== fx.frame) followThrough = true;
      samples++;
    };
    for (const fps of [20, 30, 60, 120]) for (const [facing, signX, signY] of directions) for (const stage of [0, 1, 2]) for (const distance of [80, 110]) {
      const magnitude = Math.hypot(signX, signY), x = signX / magnitude, y = signY / magnitude;
      const worldX = x * distance, worldY = y * distance * .7, length = Math.hypot(worldX, worldY);
      const offsets = [[worldX, worldY], [-worldX, -worldY],
        [worldX - worldY / length * 100, worldY + worldX / length * 100], [worldX * 4, worldY * 4]];
      p.revive(1000, 640); s.enemies = enemies;
      const hits = [0, 0, 0, 0];
      enemies.forEach((enemy, i) => {
        enemy.character.revive(1000 + offsets[i][0], 640 + offsets[i][1]);
        enemy.character.hurt = () => { hits[i]++; return false; }; enemy.interrupt = () => {};
        // 같은 적을 수백 번 이어 치므로, 버티기(poise)·공격 중 판정 없이 매번 움찔·넉백하게 둔다.
        enemy.takeHitStagger = () => true; enemy.state = 'wander';
      });
      s.comboStage = stage; s.comboExpiresAt = 10000; s.now = 1000;
      fx = undefined; samples = 0; shortestPath = Infinity; followThrough = false;
      s.startAttack(1000, x, y);
      const mirrored = hero.image.scaleX < 0;
      for (let i = 1; i <= Math.ceil(fps * .32); i++) {
        hero.advance(1000 / fps); s.now = 1000 + i * 1000 / fps;
        s.updateAttackLunge(s.now); s.updateAttackTrace(s.now);
      }
      const knockback = enemies[0].character.knockback;
      runs.push({ fps, facing, stage, distance, hits, mirrored, fx, samples, shortestPath, followThrough, signX, signY,
        dx: p.x - 1000, dy: p.y - 640, kx: knockback.x, ky: knockback.y });
    }
    return runs;
  })()`);
  assert.equal(result.length, 192);
  for (const run of result) {
    // 1·2타는 앞만, 3타(회전 베기)는 앞과 옆을 벤다. 위아래로 휘두르는 2타는 넓은 초승달 궤적만큼 옆도 벤다.
    // 전진하며 휘두르므로 80px 뒤의 적과 사거리 밖은 어느 타에도 맞지 않는다.
    const wide = run.stage === 2 || (run.stage === 1 && run.signX === 0);
    assert.deepEqual(run.hits, wide ? [1, 0, 1, 0] : [1, 0, 0, 0], JSON.stringify(run));
    // 공격 자세는 4방향(옆·정면·뒷면) 6자세 원화로 통일되어 대각선은 옆모습을 쓴다(heroFrames.cardinalPoseFacing)
    const action = `attack${run.stage + 1}`, strikeAt = strikePoseStart(run.stage, run.facing);
    const strikeFrame = heroFrame(action, run.facing, strikeAt);
    assert.ok(run.fx, JSON.stringify(run));
    assert.equal(run.fx.frame, strikeFrame, '검기는 방향별 타격 자세부터 나온다: ' + JSON.stringify(run));
    assert.ok(run.samples >= 2, JSON.stringify(run));
    assert.ok(run.shortestPath >= 60, '검기를 처음부터 끝까지 충분히 그린다: ' + JSON.stringify(run));
    // 판정이 끝나기 전에 다음 자세로 넘어가는 타(옆 1타는 타격 자세가 곧 마무리 자세다)
    if (run.fps >= 30 && !strikeFrame.endsWith('side6-4')) assert.equal(run.followThrough, true, '마무리 자세까지 검기를 갱신한다: ' + JSON.stringify(run));
    assert.equal(run.mirrored, run.facing.includes('left'));
    assert.ok(Math.sign(run.dx) === run.signX);
    assert.ok(Math.sign(run.dy) === run.signY);
    assert.ok(Math.sign(run.kx) === run.signX);
    assert.ok(Math.sign(run.ky) === run.signY);
    if (run.signX && run.signY) {
      assert.ok(Math.abs(Math.abs(run.dy / run.dx) - .7) < 0.001);
      assert.ok(Math.abs(Math.abs(run.ky / run.kx) - .7) < 0.001);
    }
  }
});

test('근거리 회전 베기와 좌우 2타는 프레임 경계·변동·느린 시간에서도 닿는 적만 한 번 맞힌다', async () => {
  await load('south-field&companion=none');
  const runs = await evaluate(`(async () => {
    const { strikePoseStart } = await import('/src/entities/heroFrames.ts');
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite;
    const enemies = [s.enemies.find(e => e.kind === 'slime'), s.enemies.find(e => e.kind === 'waterdrop-mushroom')];
    s.joystick.vector.set(0, 0);
    // Keep the actual attack/lunge/lane/body collision path; omit visual allocation and knockback between samples.
    s.feedback.damage = () => {}; s.impacts.impact = () => {}; s.resolveEnemyHit = () => {};
    s.effects.beginAttack = () => ({}); s.effects.drawAttack = () => {};
    const patterns = [
      ...[20, 30, 50, 1000 / 17.5, 60, 1000 / 15, 75, 100, 120, 200, 240, 1000]
        .map(fps => ({ name: fps + 'fps', steps: [1000 / fps] })),
      { name: 'variable', steps: [13, 21, 17, 19, 14, 16] },
      { name: 'slow-variable', steps: [3, 6, 4, 5] },
    ];
    const attacks = [
      ['up-right', Math.SQRT1_2, -Math.SQRT1_2, 2, 70],
      ['up-left', -Math.SQRT1_2, -Math.SQRT1_2, 2, 70],
      ['right', 1, 0, 1, 110], ['left', -1, 0, 1, 110],
      ['right', 1, 0, 1, 120], ['left', -1, 0, 1, 120],
    ];
    const runs = [];
    for (const e of enemies) for (const pattern of patterns) for (const [facing, dx, dy, stage, distance] of attacks) {
      const x = dx * distance, y = dy * distance * .7, length = Math.hypot(x, y);
      const positions = [[x, y], [-x, -y], [x - y / length * 100, y + x / length * 100], [dx * 440, dy * 440 * .7]];
      const hits = [], firstHit = [];
      for (const [tx, ty] of positions) {
        p.revive(1000, 850); e.character.revive(1000 + tx, 850 + ty);
        e.character.sprite.setMovement(0, 1); e.character.sprite.advance(0);
        s.enemies = [e]; s.comboStage = stage; s.comboExpiresAt = 10000; s.now = 1000;
        let count = 0, hitAt;
        e.character.hurt = () => { count++; hitAt ??= s.now - 1000; return false; };
        e.interrupt = () => {};
        s.startAttack(1000, dx, dy);
        let elapsed = 0, index = 0;
        while (elapsed < 330) {
          const delta = pattern.steps[index++ % pattern.steps.length]; elapsed += delta;
          hero.advance(delta); s.now = 1000 + elapsed;
          s.updateAttackLunge(s.now); s.updateAttackTrace(s.now); s.updateAttackTrace(s.now);
        }
        hits.push(count); firstHit.push(hitAt);
      }
      // 타격 자세가 나타나는 시각(판정 구간의 시작). 공격 선딜을 바꾸면 이 값도 함께 바뀐다.
      runs.push({ kind: e.kind, pattern: pattern.name, facing, stage, distance, hits, firstHit, strikeAt: strikePoseStart(stage, facing) });
    }
    return runs;
  })()`);
  assert.equal(runs.length, 168);
  for (const run of runs) {
    // 3타(회전 베기)는 옆의 적도 벤다.
    assert.deepEqual(run.hits, run.stage === 2 ? [1, 0, 1, 0] : [1, 0, 0, 0], JSON.stringify(run));
    assert.ok(run.firstHit[0] + 1e-6 >= run.strikeAt, '준비 자세에서는 맞히지 않는다: ' + JSON.stringify(run));
  }
});

test('실제 느린 화면과 정상 속도의 장면 갱신에서도 70px 위 찌르기와 110px 좌우 2타가 맞는다', async () => {
  await load('south-field&companion=none');
  const runs = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, e = s.enemies.find(e => e.kind === 'slime'), runs = [];
    s.enemies = [e]; s.joystick.vector.set(0, 0); e.update = () => {}; e.interrupt = () => {};
    s.feedback.damage = () => {}; s.impacts.impact = () => {}; s.resolveEnemyHit = () => {};
    for (const slow of [false, true]) for (const [facing, dx, dy, stage, distance] of [
      ['up-right', Math.SQRT1_2, -Math.SQRT1_2, 2, 70],
      ['up-left', -Math.SQRT1_2, -Math.SQRT1_2, 2, 70],
      ['right', 1, 0, 1, 110], ['left', -1, 0, 1, 110],
    ]) {
      p.revive(1000, 850); e.character.revive(1000 + dx * distance, 850 + dy * distance * .7);
      s.comboStage = stage; s.comboExpiresAt = 10000; s.now = 1000;
      s.hitStopLeft = 0; s.slowMotionLeft = slow ? 10000 : 0; s.counterUntil = 0;
      let hits = 0; e.character.hurt = () => { hits++; return false; };
      s.startAttack(1000, dx, dy);
      for (let i = 0; i < 400 && s.now < 1330; i++) s.update(0, 1000 / 60);
      runs.push({ slow, facing, hits, elapsed: s.now - 1000 });
    }
    return runs;
  })()`);
  assert.equal(runs.length, 8);
  for (const run of runs) {
    assert.ok(run.elapsed >= 330, JSON.stringify(run));
    assert.equal(run.hits, 1, JSON.stringify(run));
  }
});

test('마지막 대각선과 자동 조준을 사용하고 공격 도중 반대 입력이 들어와도 검과 판정 방향은 고정된다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite, enemy = s.enemies[0];
    s.enemies = []; p.revive(1000, 640);
    hero.setMovement(-1, -1); hero.setMovement(0, 0);
    s.startAttack(1000, 0, 0);
    hero.advance(50);
    const before = { frame: hero.image.frame.name, scale: hero.image.scaleX, blade: hero.getBlade(), direction: {...s.attackTrace.direction} };
    hero.setMovement(1, 1); p.face(1);
    const after = { frame: hero.image.frame.name, scale: hero.image.scaleX, blade: hero.getBlade(), direction: {...s.attackTrace.direction} };
    p.endAttack(); p.revive(1000, 640); s.comboExpiresAt = 0;
    enemy.character.revive(1080, 695); s.enemies = [enemy];
    s.startAttack(2000, 0, 0);
    return { before, after, aimed: hero.image.texture.key, direction: s.attackTrace.direction };
  })()`);
  assert.ok(result.before.frame.startsWith('attack-side6-'));
  assert.ok(result.before.scale < 0);
  assert.deepEqual(result.after, result.before);
  assert.equal(baseSheet(result.aimed), 'hero-academy-attack-side6');
  assert.ok(result.direction.x > 0 && result.direction.y > 0);
});

test('좌우와 위쪽 1타의 몸 크기는 걷기와 자연스럽게 이어지고 검은 몸과 같은 배율로 그려진다', async () => {
  await load();
  const poses = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite;
    s.enemies = [];
    const height = () => hero.image.height * hero.image.originY * hero.image.scaleY - hero.image.y;
    return [[-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => {
      p.revive(1000, 640); s.comboExpiresAt = 0;
      hero.setWeapon('iron-sword');
      hero.locomotionTime = 0; // 걸음의 출렁임이 아니라 몸 크기를 잰다
      hero.setLocomotion('walk', 1); hero.setMovement(dx, dy); hero.play('hero-walk');
      const walk = height();
      s.startAttack(1000, dx, dy);
      const { base, tip } = hero.getBlade();
      const bladeLength = Math.hypot(tip.x - base.x, tip.y - base.y);
      const authored = hero.frame.blade;
      // 검이 몸과 함께 그려진 자세라 칼도 몸의 늘어남(attackBodyMotion)을 그대로 따른다.
      const expectedLength = Math.hypot((authored.tip.x - authored.base.x) * hero.image.scaleX, (authored.tip.y - authored.base.y) * hero.image.scaleY) * hero.scaleX;
      return { dx, dy, walk, attack: height(), frame: hero.image.frame.name, foot: hero.image.y, mirrored: hero.image.scaleX < 0,
        bladeLength, expectedLength };
    });
  })()`);
  for (const pose of poses) {
    assert.equal(pose.frame, heroFrame('attack1', pose.dy ? 'up' : 'right', 0));
    assert.ok(Math.abs(pose.attack / pose.walk - 1) < .03, JSON.stringify(pose));
    assert.equal(pose.foot, 0);
    assert.equal(pose.mirrored, pose.dx < 0);
    assert.ok(Math.abs(pose.bladeLength - pose.expectedLength) < .001, JSON.stringify(pose));
  }
});

test('집 앞 마을에서 시작하고 새 지형과 세로 카메라 경계가 적용된다', async () => {
  await load('village-north');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player, camera = s.cameras.main;
    const ground = s.children.list.find(o => o.texture?.key === 'village-ground');
    const home = s.children.list.find(o => o.texture?.key === 'village-buildings' && o.frame.name === 'family-house');
    const initial = { x: p.x, y: p.y, walkable: s.walkArea.contains(p.x, p.y),
      safe: s.enemies.every(e => Math.hypot(e.character.x - p.x, e.character.y - p.y) > 600) };
    s.enemies = []; p.placeAt(${mapLength(1180)}, ${mapLength(1500)}); camera.centerOn(p.x, p.y - 170);
    g.step(performance.now(), 0);
    const south = { scroll: camera.scrollY, bottom: camera.scrollY + camera.height / camera.zoom };
    p.placeAt(${mapLength(1180)}, s.walkArea.bounds.top); camera.centerOn(p.x, p.y - 170);
    g.step(performance.now(), 0);
    const nameTop = p.list.find(o => o.text === '시온').getBounds().top;
    return { initial, home: !!home, ground: { width: ground.displayWidth, height: ground.displayHeight },
      nativeGround: ground.width === ground.displayWidth && ground.height === ground.displayHeight,
      oldRoom: s.children.list.some(o => o.texture?.key === 'room'),
      ui: { width: s.scale.gameSize.width, attack: s.attackButton.image.x, dodge: s.dodgeButton.image.x, hp: s.hud.hpText.text,
        block: s.blockButton.image.x, gap: Math.hypot(s.blockButton.image.x - s.dodgeButton.image.x, s.blockButton.image.y - s.dodgeButton.image.y)
          - (s.blockButton.size + s.dodgeButton.size) * 1.2 },
      scroll: south.scroll, bottom: south.bottom, nameTop,
      skills: (() => { s.skillButtons[0].pressed = true; s.update(0, 16);
        return { count: s.skillButtons.length, empty: s.skillSlots.every(x => x === null),
          labels: s.skillButtons.every(b => b.text.text === ''), idle: !s.attackTrace, hidden: s.skillButtons.every(b => !b.isShown) }; })(),
      boundsHeight: camera.getBounds().height };
  })()`);
  assert.deepEqual(result.initial, { x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, walkable: true, safe: true });
  assert.equal(result.home, true);
  assert.deepEqual(result.ground, { width: WORLD_WIDTH, height: WORLD_HEIGHT });
  assert.equal(result.nativeGround, true);
  assert.equal(result.oldRoom, false);
  assert.equal(result.ui.attack, result.ui.width - 170);
  // 막기는 공격 버튼 왼쪽 아래, 회피는 오른쪽 아래 모서리이며 터치 범위가 겹치지 않는다.
  assert.equal(result.ui.block, result.ui.width - 308);
  assert.ok(result.ui.dodge > result.ui.attack && result.ui.gap > 0, JSON.stringify(result.ui));
  // 기술 칸 넷은 비어 있어 화면에 보이지 않고, 눌러도 아무 기술도 나가지 않는다.
  assert.deepEqual(result.skills, { count: 4, empty: true, labels: true, idle: true, hidden: true });
  assert.equal(result.ui.hp, 'HP 100 / 100');
  assert.equal(result.boundsHeight, WORLD_HEIGHT);
  assert.ok(result.scroll > 400 && result.bottom <= WORLD_HEIGHT);
  assert.ok(result.nameTop >= 0);
});

test('이동·긴 회피 거리는 집과 바위를 통과하지 않고 나무 앞뒤는 발 위치로 정렬한다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, home = s.walkArea.obstacles.find(o => o.shape === 'rect');
    s.enemies = []; p.revive(home.x, home.y + home.ry + 80); s.joystick.vector.set(0, -1);
    for (let i = 0; i < 60; i++) { p.sprite.advance(50); s.updatePlayer(s.now += 50, .05); }
    const stopped = { y: p.y, edge: home.y + home.ry, walkable: s.walkArea.contains(p.x, p.y), frame: p.sprite.image.frame.name };
    const out = new p.knockback.constructor();
    s.walkArea.move(home.x, home.y + home.ry + 80, 0, -500, out);
    const houseJump = { y: out.y, inside: !s.walkArea.contains(out.x, out.y) };
    const rockImage = s.children.list.find(o => o.frame?.name === 'rock');
    const rock = s.walkArea.obstacles.find(o => o.x === rockImage.x);
    s.walkArea.move(rock.x - rock.rx - 60, rock.y, rock.rx * 2 + 120, 0, out);
    const rockJump = { x: out.x, edge: rock.x - rock.rx, inside: !s.walkArea.contains(out.x, out.y) };
    const tree = s.children.list.find(o => o.frame?.name === 'oak');
    p.placeAt(tree.x + 90, tree.y - 40); s.children.depthSort();
    const behind = s.children.list.indexOf(p) < s.children.list.indexOf(tree);
    p.placeAt(tree.x + 90, tree.y + 40); s.children.depthSort();
    const front = s.children.list.indexOf(p) > s.children.list.indexOf(tree);
    return { stopped, houseJump, rockJump, behind, front };
  })()`);
  assert.equal(result.stopped.walkable, true);
  assert.ok(result.stopped.y >= result.stopped.edge && result.stopped.y < result.stopped.edge + 1);
  assert.equal(result.stopped.frame, 'walk-12');
  assert.ok(result.houseJump.y >= result.stopped.edge);
  assert.equal(result.houseJump.inside, false);
  assert.ok(result.rockJump.x <= result.rockJump.edge);
  assert.equal(result.rockJump.inside, false);
  assert.equal(result.behind, true);
  assert.equal(result.front, true);
});

test('옛 저장 키로 시작해도 묶은 저장 하나로 옮겨 이어지고, 설정은 따로 남는다', async () => {
  await load('village');
  // 묶기 전 앱이 남긴 낱개 키만 있는 저장소를 흉내 낸다.
  await evaluate(`(() => {
    localStorage.clear();
    localStorage.setItem('untitled-rpg.save', JSON.stringify({ version: 1, level: 5, xp: 3 }));
    localStorage.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: { 'ruan-training': { status: 'done', count: 3 } } }));
    localStorage.setItem('untitled-rpg.rest', JSON.stringify({ version: 1, point: 'inn' }));
    localStorage.setItem('untitled-rpg.settings', JSON.stringify({ buttonScale: 1.2 }));
    return true;
  })()`);
  await load('village');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const keys = Object.keys(localStorage).filter((key) => key.startsWith('untitled-rpg.')).sort();
    const file = JSON.parse(localStorage.getItem('untitled-rpg.game'));
    return { level: s.progress.level, training: s.quests['ruan-training']?.status, keys, version: file.v,
      slices: Object.keys(file.slices).sort(), rest: __saves.getItem('untitled-rpg.rest'),
      settings: localStorage.getItem('untitled-rpg.settings') };
  })()`);
  assert.equal(result.level, 5);
  assert.equal(result.training, 'done');
  assert.equal(result.version, 1);
  assert.ok(result.keys.every((key) => ['untitled-rpg.game', 'untitled-rpg.game.bak', 'untitled-rpg.settings'].includes(key)), result.keys.join());
  for (const key of ['untitled-rpg.save', 'untitled-rpg.quests', 'untitled-rpg.rest']) assert.ok(result.slices.includes(key), key);
  assert.equal(result.rest, JSON.stringify({ version: 1, point: 'inn' }));
  assert.equal(result.settings, JSON.stringify({ buttonScale: 1.2 }), '설정은 낱개 키로 그대로 남는다');
  // 깨진 묶은 저장은 직전 저장(백업)으로 읽는다.
  const restored = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), g = window.__game;
    s.gainXp(1, s.player.x, s.player.y);
    localStorage.setItem('untitled-rpg.game', '{broken');
    s.scene.restart(); g.step(performance.now(), 16); g.step(performance.now() + 16, 16);
    return { level: s.progress.level, training: s.quests['ruan-training']?.status };
  })()`);
  assert.deepEqual(restored, { level: 5, training: 'done' });
  await evaluate('localStorage.clear(); true');
});

test('적을 쓰러뜨리면 경험치가 쌓이고 레벨이 오르면 체력·공격력이 오르며 재시작해도 저장된 레벨로 이어진다', async () => {
  await load();
  await evaluate(`__saves.removeItem('untitled-rpg.save'); window.__game.scene.getScene('game').scene.restart(); window.__game.step(performance.now(), 16); window.__game.step(performance.now() + 16, 16); true`);
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    const before = { level: s.progress.level, xp: s.progress.xp, maxHp: p.maxHp, damageMax: s.stats.damageMax };
    p.hurt(30);
    const hurtHp = p.hp;
    // 실제 처치 경로와 같은 함수로 경험치를 준다. 레벨 2까지 100이 필요하다(10 + 10 + 80).
    s.gainXp(10, p.x, p.y); s.gainXp(10, p.x, p.y);
    const twoKills = { level: s.progress.level, xp: s.progress.xp, hp: p.hp };
    s.gainXp(80, p.x, p.y);
    const levelUp = { level: s.progress.level, xp: s.progress.xp, hp: p.hp, maxHp: p.maxHp,
      damageMax: s.stats.damageMax, label: p.list.find((o) => o.text?.startsWith?.('Lv.'))?.text };
    s.scene.restart(); g.step(performance.now(), 16); g.step(performance.now() + 16, 16);
    const s2 = g.scene.getScene('game');
    s2.gainXp(7, s2.player.x, s2.player.y);
    const restarted = { level: s2.progress.level, xp: s2.progress.xp, maxHp: s2.player.maxHp, hp: s2.player.hp,
      label: s2.player.list.find((o) => o.text?.startsWith?.('Lv.'))?.text };
    return { before, hurtHp, twoKills, levelUp, restarted, saved: JSON.parse(__saves.getItem('untitled-rpg.save')) };
  })()`);
  // 레벨 1: 기본 체력, 공격력은 처음 끼고 있는 나무검(STR +1)만큼 높다.
  assert.deepEqual(result.before, { level: 1, xp: 0, maxHp: 100, damageMax: 14 });
  assert.deepEqual(result.twoKills, { level: 1, xp: 20, hp: result.hurtHp });
  assert.equal(result.levelUp.level, 2);
  assert.equal(result.levelUp.xp, 0);
  // 레벨만으로는 체력이 조금 오르고(나머지는 능력치 포인트로 올린다), 레벨이 오르면 가득 찬다.
  assert.equal(result.levelUp.maxHp, 104);
  assert.equal(result.levelUp.hp, 104);
  assert.ok(result.levelUp.damageMax > result.before.damageMax);
  assert.equal(result.levelUp.label, 'Lv. 2');
  assert.deepEqual(result.restarted, { level: 2, xp: 7, maxHp: 104, hp: 104, label: 'Lv. 2' });
  assert.deepEqual(result.saved, { version: 1, level: 2, xp: 7 });

  // 페이지를 새로 열어도(앱을 껐다 켠 것과 같음) 이어서 시작하고, 깨진 저장은 무시한다.
  await load();
  const reopened = await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    return { level: s.progress.level, xp: s.progress.xp, maxHp: s.player.maxHp }; })()`);
  assert.deepEqual(reopened, { level: 2, xp: 7, maxHp: 104 });
  await evaluate(`__saves.setItem('untitled-rpg.save', '{broken'); true`);
  await load();
  const corrupted = await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    const r = { level: s.progress.level, xp: s.progress.xp }; __saves.removeItem('untitled-rpg.save'); return r; })()`);
  assert.deepEqual(corrupted, { level: 1, xp: 0 });
});

test('대화 대상 근처에서만 대화가 열리고, 대화 중에는 게임 시계가 멈추며, 넘기기 입력이 공격으로 이어지지 않는다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(performance.now(), 16); };
    for (const e of s.enemies) { e.character.placeAt(${mapLength(300)}, ${mapLength(1500)}); e.state = 'wander'; e.timer = 1e12; }
    const sign = s.map.interactables[0];
    step();
    const atSpawn = s.primaryAction !== 'attack';
    p.placeAt(sign.x - 60, sign.y + 20); step();
    const nearSign = s.attackButton.shown && s.talkMarker.visible;
    // 대화 버튼을 누른 것과 같은 효과
    s.attackButton.pressed = true; step();
    const opened = s.dialogue.isOpen;
    const frozenAt = s.now; step(30);
    const frozen = s.now === frozenAt;
    // 탭으로 끝까지 넘긴다 (줄마다: 글자 모두 보이기 → 다음 줄)
    let taps = 0;
    while (s.dialogue.isOpen && taps < 20) { s.onDialoguePointer(); taps++; step(); }
    // 다시 열고, 넘기는 동안 Space를 누른 것처럼 공격 입력을 남긴 채 닫는다.
    // 닫힐 때 공격 입력이 지워져 공격으로 이어지지 않아야 한다.
    s.attackButton.pressed = true; step();
    const reopened = s.dialogue.isOpen;
    while (s.dialogue.isOpen) { s.keyboardAttackPressed = true; s.attackBufferedUntil = s.now + 999; s.onDialoguePointer(); }
    step(3);
    const attackedAfterClose = p.isAttacking || !reopened;
    // 전투 중에는 대화 버튼이 사라진다
    // 쫓아오는 적은 플레이어 가까이에 둔다(맵이 넓어져 예전 고정 좌표는 추격 거리 밖이었다).
    s.enemies[0].state = 'chase'; s.enemies[0].character.placeAt(p.x + 250, p.y); step();
    const inCombat = s.primaryAction !== 'attack';
    return { atSpawn, nearSign, opened, frozen, closed: !s.dialogue.isOpen, taps, attackedAfterClose, inCombat };
  })()`);
  assert.equal(result.atSpawn, false);
  assert.equal(result.nearSign, true);
  assert.equal(result.opened, true);
  assert.equal(result.frozen, true);
  assert.equal(result.closed, true);
  assert.equal(result.taps, 4);
  assert.equal(result.attackedAfterClose, false);
  assert.equal(result.inCombat, false);
});

test('공격이 닿기 직전의 회피만 저스트 회피가 되어 느린 화면·반격·회피 초기화가 일어나고, 일찍 피하면 일반 회피다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(performance.now(), 16); };
    // 적 하나를 플레이어 바로 왼쪽에 두고 오른쪽(플레이어 쪽)을 보며 공격을 시작하게 한다.
    const run = (leadMs) => {
      s.scene.restart(); step(2);
      const s2 = g.scene.getScene('game'), p2 = s2.player, e = s2.enemies[0];
      for (const other of s2.enemies.slice(1)) { other.character.placeAt(300, 1500); other.state = 'wander'; other.timer = 1e12; }
      p2.placeAt(1600, 1200); e.character.placeAt(1520, 1200); e.character.face(1);
      s2.dodgeReadyAt = 0; p2.invulnerableUntil = 0;
      const hp = p2.hp;
      e.beginWindup(s2.now, 1);
      const strikeAt = s2.now + e.windupMs + e.strikeMs; // 이 적의 지금 예비 동작 + 공격 시간 (조정되어도 따라간다)
      // 공격이 닿기 leadMs 전까지 기다렸다가 오른쪽으로 회피한다.
      while (s2.now < strikeAt - leadMs) step();
      s2.startDodge(s2.now, s2.input2.set(1, 0));
      const nowAtDodge = s2.now;
      step(8);
      const outcome = { slow: s2.slowMotionLeft > 0 || s2.now - nowAtDodge < 8 * 16 * 0.9, justDodged: s2.justDodged,
        counterReady: s2.counterUntil > s2.now, dodgeLeft: s2.dodgeReadyAt - s2.now, hpLost: hp - p2.hp,
        enemyState: e.state };
      // 반격: 창 안에서 시작한 공격은 반격으로 표시된다.
      p2.placeAt(e.character.x + 80, e.character.y); p2.endAttack(); s2.nextAttackAt = 0; s2.dodgeProgress = 1;
      s2.startAttack(s2.now, -1, 0);
      outcome.counterAttack = !!s2.attackTrace?.counter;
      return outcome;
    };
    return { just: run(100), early: run(450) };
  })()`);
  assert.equal(result.just.justDodged, true);
  assert.equal(result.just.slow, true);
  assert.equal(result.just.counterReady, true);
  assert.ok(result.just.dodgeLeft > 1800 && result.just.dodgeLeft < 2190, `저스트 회피 시 쿨다운 30% 단축(3초 중 ~2초 남음): ${result.just.dodgeLeft}`);
  assert.ok(result.early.dodgeLeft > 2700, `일반 회피는 쿨다운 단축 없음: ${result.early.dodgeLeft}`);
  assert.equal(result.just.hpLost, 0);
  assert.equal(result.just.enemyState, 'recover');
  assert.equal(result.just.counterAttack, true);

  assert.equal(result.early.justDodged, false);
  assert.equal(result.early.counterReady, false);
  assert.equal(result.early.counterAttack, false);
});

test('일시정지는 게임 시계를 멈추고, 뒤로가기·앱 전환으로도 열리며, 설정은 바로 적용되고 다시 열어도 유지된다', async () => {
  await load();
  await evaluate(`__saves.removeItem('untitled-rpg.settings'); true`);
  await load();
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(performance.now(), 16); };
    step();
    const before = { attack: s.attackButton.size, joystick: s.joystick.size, window: s.justDodgeWindow };
    s.pauseButton.pressed = true; step();
    const opened = s.pauseMenu.isOpen;
    const frozenAt = s.now; step(20);
    const frozen = s.now === frozenAt;
    // 설정 변경: 버튼 크게, 조이스틱 작게, 판정 여유
    s.pauseMenu.settingsButton.emit('pointerup');
    s.pauseMenu.rows[0].choices[2].button.emit('pointerup');
    s.pauseMenu.rows[1].choices[0].button.emit('pointerup');
    s.pauseMenu.rows[2].choices[2].button.emit('pointerup');
    const changed = { attack: s.attackButton.size, joystick: s.joystick.size, window: s.justDodgeWindow,
      saved: JSON.parse(__saves.getItem('untitled-rpg.settings')) };
    // 메뉴를 누르던 공격 입력이 남아 있어도 닫은 뒤 공격하지 않는다.
    s.keyboardAttackPressed = true; s.attackBufferedUntil = s.now + 999;
    s.pauseMenu.close(); step(3);
    const attackedAfterResume = s.player.isAttacking;
    // 앱을 내리면 일시정지, 뒤로가기는 메뉴에서 게임으로, 게임에서 메뉴로
    g.events.emit('hidden'); const hidden = s.pauseMenu.isOpen;
    s.onBackButton(); const backClosed = !s.pauseMenu.isOpen;
    s.onBackButton(); const backOpened = s.pauseMenu.isOpen;
    s.pauseMenu.close();
    return { before, opened, frozen, changed, attackedAfterResume, hidden, backClosed, backOpened };
  })()`);
  assert.equal(result.opened, true);
  assert.equal(result.frozen, true);
  assert.ok(result.changed.attack > result.before.attack);
  assert.ok(result.changed.joystick < result.before.joystick);
  assert.ok(result.changed.window > result.before.window);
  assert.deepEqual(result.changed.saved, { ...DEFAULT_SETTINGS, buttonSize: 'large', joystickSize: 'small', justDodgeTiming: 'lenient' });
  assert.equal(result.attackedAfterResume, false);
  assert.equal(result.hidden, true);
  assert.equal(result.backClosed, true);
  assert.equal(result.backOpened, true);

  await load();
  const reopened = await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    const r = { settings: s.settings, window: s.justDodgeWindow }; __saves.removeItem('untitled-rpg.settings'); return r; })()`);
  assert.deepEqual(reopened.settings, { ...DEFAULT_SETTINGS, buttonSize: 'large', joystickSize: 'small', justDodgeTiming: 'lenient' });
  assert.equal(reopened.window, result.changed.window);
});

test('느린 화면 중의 공격도 맞고, 1타도 3타 마무리도 게임 시간을 멈추지 않으며 맞은 슬라임은 납작해졌다가 돌아온다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const g = window.__game;
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(performance.now(), 16); };
    const setup = () => {
      g.scene.getScene('game').scene.restart(); step(2);
      const s = g.scene.getScene('game'), p = s.player, e = s.enemies[0];
      for (const o of s.enemies.slice(1)) { o.character.placeAt(300, 1500); o.state = 'wander'; o.timer = 1e12; }
      // 공격 중인 적은 맞아도 움찔하지 않으므로, 이 슬라임은 쉬는 중(공격하지 않음)으로 둔다.
      p.placeAt(1600, 1200); e.character.placeAt(1680, 1200); e.state = 'recover'; e.timer = 1e12; e.character.hp = 999;
      return { s, p, e };
    };
    // 느린 화면 중 공격 (예전에는 그림이 먼저 끝나 빗나갔다)
    let { s, e } = setup();
    s.slowMotionLeft = 650; s.startAttack(s.now, 1, 0); step(80);
    const slowDamage = 999 - e.character.hp;
    // 히트스톱과 찌그러짐: 칼이 처음 닿는 프레임을 찾는다. 1타도 3타 마무리도 화면을 얼리지 않는다
    const strike = (stage) => {
      ({ s, e } = setup());
      s.comboStage = stage; s.comboExpiresAt = s.now + 1000;
      s.startAttack(s.now, 1, 0);
      for (let frames = 0; e.character.hp === 999 && frames < 200; frames++) step();
      return s.hitStopLeft;
    };
    const lightStop = strike(0);
    strike(2);
    const hitAtNow = s.now, stop = s.hitStopLeft, squash = e.character.sprite.scaleX;
    step(1);
    const frozenAfterHit = s.now === hitAtNow;
    step(30);
    const resumed = s.now > hitAtNow;
    const settled = Math.abs(e.character.sprite.scaleX - 1) < 1e-6 && Math.abs(e.character.sprite.scaleY - 1) < 1e-6;
    return { slowDamage, hit: e.character.hp < 999, lightStop, stop, frozenAfterHit, resumed, squash, settled };
  })()`);
  assert.ok(result.slowDamage > 0, '느린 화면 중 공격이 맞아야 한다');
  assert.equal(result.hit, true);
  assert.equal(result.lightStop, 0);
  assert.equal(result.stop, 0);
  assert.equal(result.frozenAfterHit, false);
  assert.equal(result.resumed, true);
  assert.ok(result.squash > 1.1);
  assert.equal(result.settled, true);
});

test('로웬 마을 사람들은 이름표를 달고, 장사하는 사람은 제자리에 있고, 나머지는 맵 안을 넓게 걸어 다니며, 다가가도 계속 걷다가 말을 걸 때만 돌아본다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    ${RESTART_AT}
    const g = window.__game;
    let s = g.scene.getScene('game');
    let t = performance.now();
    s.player.placeAt(s.map.spawn.x, s.map.spawn.y);
    const start = Object.fromEntries(s.npcs.map(n => [n.def.id, { x: n.x, y: n.y }]));
    const names = Object.fromEntries(s.npcs.filter(n=>!n.def.id.startsWith('guard-')).map(n => [n.def.id, n.list.find(o => o.text !== undefined)?.text]));
    const visible = s.npcs.every(n => n.list.some(o => o.texture && o.texture.key !== 'shadow' && o.texture.key !== '__MISSING' && o.displayHeight > 100));
    // 돌아다니다 제자리 근처로 돌아올 수도 있으니, 처음 자리에서 가장 멀리 간 거리를 잰다.
    const moved = Object.fromEntries(s.npcs.map(n => [n.def.id, 0]));
    // 화면을 900번 그리면 헤드리스 브라우저의 그리기 작업이 밀리므로, 게임 갱신(update)만 돌린다.
    for (let i = 0; i < 900; i++) {
      s.update(t += 16, 16);
      for (const n of s.npcs) moved[n.def.id] = Math.max(moved[n.def.id], Math.round(Math.hypot(n.x - start[n.def.id].x, n.y - start[n.def.id].y)));
    }
    let onGround = s.npcs.every(n => s.walkArea.contains(n.x, n.y));
    const count = s.npcs.filter(n=>!n.def.id.startsWith('guard-')).length;
    // 마을 북쪽(집들)의 네 사람도 이름표를 달고 돌아다닌다.
    s = await restartAt('village-north');
    s.player.placeAt(1180, 1440);
    const northStart = Object.fromEntries(s.npcs.map(n => [n.def.id, { x: n.x, y: n.y }]));
    Object.assign(names, Object.fromEntries(s.npcs.filter(n=>!n.def.id.startsWith('guard-')).map(n => [n.def.id, n.list.find(o => o.text !== undefined)?.text])));
    for (const n of s.npcs) moved[n.def.id] = 0;
    for (let i = 0; i < 900; i++) {
      s.update(t += 16, 16);
      for (const n of s.npcs) moved[n.def.id] = Math.max(moved[n.def.id], Math.round(Math.hypot(n.x - northStart[n.def.id].x, n.y - northStart[n.def.id].y)));
    }
    onGround &&= s.npcs.every(n => s.walkArea.contains(n.x, n.y));
    const northCount = s.npcs.filter(n=>!n.def.id.startsWith('guard-')).length;
    s = await restartAt('village');
    // 걷고 있는 루안 옆에 서도 루안은 멈추지 않고 계속 걷는다.
    const ruan = s.npcs.find(n => n.def.id === 'ruan');
    const goal = [{ x: ruan.x - 200, y: ruan.y }, { x: ruan.x + 200, y: ruan.y }].find(p => s.walkArea.contains(p.x, p.y) && s.walkArea.hasClearPath(ruan.x, ruan.y, p.x, p.y));
    ruan.restUntil = 0; ruan.target = goal; ruan.walkStartedAt = s.now;
    s.player.placeAt(ruan.x + 50, ruan.y + 10);
    const before = { x: ruan.x, y: ruan.y };
    for (let i = 0; i < 30; i++) s.update(t += 16, 16);
    const keptWalking = Math.hypot(ruan.x - before.x, ruan.y - before.y) > 20;
    const spotFollows = ruan.spot.x === ruan.x && ruan.spot.y === ruan.y;
    // 말을 걸면 그때 멈춰서 이쪽을 보고, 대화가 끝나도 잠깐 서 있다가 다시 걷는다.
    s.player.placeAt(ruan.x + 60, ruan.y + 10);
    s.openDialogue(ruan.spot);
    g.step(t += 16, 16);
    const dialogue = { open: s.dialogue.isOpen, name: s.dialogue.nameText.text, portrait: s.dialogue.portrait.texture.key };
    const faces = ruan.direction === 'right' || ruan.direction === 'down-right' || ruan.direction === 'up-right';
    s.dialogue.close();
    const stoppedAt = { x: ruan.x, y: ruan.y };
    for (let i = 0; i < 60; i++) s.update(t += 16, 16);
    const stayed = ruan.x === stoppedAt.x && ruan.y === stoppedAt.y;
    for (let i = 0; i < 600; i++) s.update(t += 16, 16);
    const resumed = Math.hypot(ruan.x - stoppedAt.x, ruan.y - stoppedAt.y) > 20;
    return { count, northCount, names, visible, moved, onGround, keptWalking, faces, stayed, resumed, spotFollows, dialogue,
      talkable: s.interactables.filter(i => i.id.startsWith('npc-')&&!i.id.startsWith('npc-guard-')).length };
  })()`);
  // 장사하는 세 사람(메리나·도란·로제타)은 가게 안, 에일라는 치유소 안, 시온의 가족·이웃 넷은 마을 북쪽, 셋은 광장에 있다.
  assert.equal(result.count, 3);
  assert.equal(result.northCount, 4);
  assert.equal(result.talkable, 3);
  assert.equal(result.visible, true);
  assert.deepEqual(result.names, {
    serena: '세레나', sia: '시아', linea: '리네아', ruan: '루안', herman: '헤르만',
    vernel: '베르넬', teon: '테온',
  });
  for (const id of ['serena', 'sia', 'linea', 'ruan', 'herman', 'vernel', 'teon']) {
    assert.ok(result.moved[id] > 15, `${id} moved ${result.moved[id]}`);
  }
  // 처음 자리에 묶이지 않고 멀리(예전 돌아다니던 반경 70~150px의 두 배 넘게) 간 사람이 여럿이다.
  assert.ok(Object.entries(result.moved).filter(([id, d]) => !id.startsWith('guard-') && d > 300).length >= 3, JSON.stringify(result.moved));
  assert.equal(result.onGround, true);
  assert.equal(result.keptWalking, true, '다가가도 멈추지 않는다');
  assert.equal(result.faces, true, '말을 걸면 이쪽(오른쪽)을 본다');
  assert.equal(result.stayed, true, '대화 뒤 잠깐 서 있다');
  assert.equal(result.resumed, true, '그 뒤 다시 걷는다');
  assert.equal(result.spotFollows, true);
  assert.deepEqual(result.dialogue, { open: true, name: '루안', portrait: 'portrait-ruan' });

  // 치유사 에일라는 치유소 안에서 조금씩 오간다. 시온은 멀리(침대 옆)에 세운다.
  await load('in-clinic');
  const clinic = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    let t = performance.now();
    const bed = s.interactables.find(i => i.id === 'heal-clinic');
    s.player.placeAt(bed.x, bed.y + 30);
    const eila = s.npcs.find(n => n.def.id === 'eila');
    const start = { x: eila.x, y: eila.y };
    let moved = 0;
    for (let i = 0; i < 900; i++) {
      s.update(t += 16, 16);
      moved = Math.max(moved, Math.hypot(eila.x - start.x, eila.y - start.y));
    }
    return { name: eila.list.find(o => o.text !== undefined)?.text, moved: moved > 15, onGround: s.walkArea.contains(eila.x, eila.y) };
  })()`);
  assert.deepEqual(clinic, { name: '에일라', moved: true, onGround: true });
});
test('성능 테스트 모드는 마을에 사람을 더 세우고 FPS·메모리를 보여 주며, 끄면 원래대로 돌아간다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const label = () => s.pauseMenu.stressButton.text;
    const before = { npcs: s.npcs.length, perf: !!s.perf, label: label() };
    s.scene.restart({ map: 'village', stress: 100 });
    g.step(t += 16, 16);
    for (let i = 0; i < 120; i++) s.update(t += 16, 16);
    s.perf.update(600);
    const on = { npcs: s.npcs.length, perf: s.perf.text.text, label: label(),
      onGround: s.npcs.every(n => s.walkArea.contains(n.x, n.y)) };
    s.scene.restart();
    g.step(t += 16, 16);
    const kept = s.npcs.length;
    s.pauseMenu.options.onStress(); // 100 → 200
    g.step(t += 16, 16);
    const next = s.npcs.length;
    s.scene.restart({ map: 'village', stress: 0 });
    g.step(t += 16, 16);
    return { before, on, kept, next, off: { npcs: s.npcs.length, perf: !!s.perf, label: label() } };
  })()`);
  assert.deepEqual(result.before, { npcs: 11, perf: false, label: '성능 테스트: 끔' });
  assert.equal(result.on.npcs, 111);
  assert.equal(result.on.label, '성능 테스트: 100명');
  assert.equal(result.on.onGround, true);
  assert.match(result.on.perf, /FPS \d+/);
  assert.match(result.on.perf, /인물 111 · 그림 메모리 \d+MB/);
  assert.equal(result.kept, 111);
  assert.equal(result.next, 211);
  assert.deepEqual(result.off, { npcs: 11, perf: false, label: '성능 테스트: 끔' });
});
test('퀘스트: 머리 위 표시, 대화로 받고 완료, 목록 표시, 저장 후 재시작에도 유지되고 미니맵에 그려진다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const g = window.__game;
    let s = g.scene.getScene('game');
    let t = performance.now();
    __saves.removeItem('untitled-rpg.quests');
    s.scene.restart({ map: 'village' }); g.step(t += 16, 16);
    const marker = (id) => s.npcs.find(n => n.def.id === id).questMarker;
    const talk = (id) => { const n = s.npcs.find(n => n.def.id === id); s.openDialogue(n.spot); const name = s.dialogue.nameText.text;
      while (s.dialogue.isOpen) s.dialogue.advance(); return name; };
    const start = { ruan: marker('ruan'), doran: s.doorMarkers.find(d => d.spot.id === 'door-smithy').marker, smithyDoor: s.doorMarkers.find(d => d.spot.id === 'door-smithy').text.visible, teon: marker('teon'), vernel: marker('vernel') ?? null, tracker: s.questTracker.text.text };
    const speaker = talk('ruan');
    const accepted = { ruan: marker('ruan'), tracker: s.questTracker.text.text };
    // 3단 콤보의 마지막 일격을 세 번 시작하면 목표를 채운다.
    for (let i = 0; i < 3; i++) { s.comboStage = 2; s.comboExpiresAt = s.now + 999; s.startAttack(s.now, 0); s.now += 2000; }
    const ready = { ruan: marker('ruan'), tracker: s.questTracker.text.text };
    const xpBefore = s.progress.xp + s.progress.level * 1000;
    talk('ruan');
    const xpAfter = s.progress.xp + s.progress.level * 1000;
    const afterDone = { ruan: marker('ruan') };
    talk('ruan');
    s.player.placeAt(1600, 1150);
    for (let i = 0; i < 10; i++) g.step(t += 16, 16);
    s.minimap.elapsed = 999; s.update(t, 16);
    const rim = s.minimap.image.frame, ctx = rim.source.image.getContext('2d'), at = (x, y) => ctx.getImageData(rim.cutX + x, rim.cutY + y, 1, 1).data;
    const px = at(150, 150), edge = at(150, 6), shown = s.minimap.marks.filter(m => m.visible);
    const ruanAt = s.npcs.find(n => n.def.id === 'ruan'), dot = shown.find(m => m.frame.name === 'marker-progress');
    const minimap = { center: [px[0], px[1], px[2]], edgeAlpha: edge[3], visible: s.minimap.image.visible, title: s.minimap.title.text,
      marker: dot && Math.sign(Math.round(dot.x)) === Math.sign(Math.round((ruanAt.x - s.player.x) / 9.6)), inside: shown.every(m => Math.hypot(m.x, m.y) < 75) };
    s.scene.restart(); g.step(t += 16, 16);
    return { start, speaker, accepted, ready, xpGained: xpAfter > xpBefore, afterDone, minimap,
      reloaded: { quests: s.quests, ruan: marker('ruan'), tracker: s.questTracker.text.text } };
  })()`);
  // 도란은 대장간 안에 있어서, 마을에서는 대장간 문 위에 표시가 뜬다.
  assert.deepEqual(result.start, { ruan: 'new', doran: 'sub-new', smithyDoor: true, teon: 'sub-new', vernel: null, tracker: '퀘스트 ▸' });
  assert.equal(result.speaker, '루안');
  assert.equal(result.accepted.ruan, 'progress');
  assert.match(result.accepted.tracker, /마지막 수련 · 3단 콤보 마무리 0\/3/);
  assert.equal(result.ready.ruan, 'ready');
  assert.match(result.ready.tracker, /마지막 수련 · 루안에게 보고/);
  assert.equal(result.xpGained, true);
  assert.equal(result.afterDone.ruan, 'progress');
  assert.deepEqual(result.minimap.center, [94, 200, 255], '가운데는 플레이어(하늘색 점)');
  assert.ok(result.minimap.edgeAlpha > 200, '테두리가 그려진다');
  assert.equal(result.minimap.marker, true, '루안 쪽에 퀘스트 표시가 붙는다');
  assert.equal(result.minimap.inside, true, '표시는 모두 미니맵 안에 있다');
  assert.equal(result.minimap.title, '로웬 마을');
  assert.deepEqual(result.reloaded.quests, { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'active', count: 0 } });
  assert.equal(result.reloaded.ruan, 'progress');
  assert.match(result.reloaded.tracker, /몸을 빼는 법 · 회피 3번 0\/3/);
});
test('골드와 아이템: 슬라임이 골드를 떨어뜨리고, 물약 병 버튼으로 회복하고, 잡화점에서 사고팔며, 재시작해도 남는다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const g = window.__game;
    let s = g.scene.getScene('game');
    let t = performance.now();
    // 이 테스트에서 오른 레벨과 가방은 끝날 때 되돌려, 다음 테스트에 영향을 주지 않는다.
    const savedProgress = __saves.getItem('untitled-rpg.save');
    __saves.removeItem('untitled-rpg.inventory');
    __saves.removeItem('untitled-rpg.flask');
    s.scene.restart({ map: 'south-field' }); g.step(t += 16, 16);
    const start = { gold: s.inventory.gold, hud: s.hud.goldText.text, label: s.potionButton.text.text };
    // 슬라임을 한 번에 쓰러뜨린다.
    const e = s.enemies[0], c = e.character, p = s.player;
    s.enemies = [e]; c.hp = 1; c.setPosition(p.x + 60, p.y); p.face(1);
    s.startAttack(s.now, 1, 0);
    for (let i = 0; i < 40 && c.alive; i++) g.step(t += 16, 16);
    // 골드 글자는 쓰러뜨린 프레임을 가볍게 하려고 몇 프레임 안에 차례로 그린다 (core/paintTurns.ts).
    const killed = { alive: c.alive, gold: s.inventory.gold };
    for (let i = 0; i < 12; i++) g.step(t += 16, 16);
    const afterKill = { ...killed, hud: s.hud.goldText.text };
    // 물약 병: 체력이 가득하면 못 마시고, 다치면 버튼으로 한 모금 마신다.
    s.inventory = { gold: 100, items: {} }; s.refreshInventory();
    // 쓰러뜨린 순간의 히트스톱이 끝날 때까지 기다린다 (멈춘 동안 누른 버튼은 끝난 뒤 처리된다).
    for (let i = 0; i < 20; i++) g.step(t += 16, 16);
    s.potionButton.pressed = true; for (let i = 0; i < 3; i++) g.step(t += 16, 16);
    const fullHp = s.flask.left;
    p.hp = 30; s.drawHud(); s.potionButton.pressed = true; for (let i = 0; i < 3; i++) g.step(t += 16, 16);
    const healed = { hp: p.hp, left: s.flask.left, label: s.potionButton.text.text };
    // 잡화점
    s.openItemPanel('shop');
    const frozen = s.now; g.step(t += 16, 16); const paused = s.now === frozen;
    s.onItemAction({ type: 'buy', id: 'antidote-herb' });
    s.inventory = { ...s.inventory, items: { ...s.inventory.items, 'slime-gel': 2 } };
    s.onItemAction({ type: 'sell', id: 'slime-gel' });
    const shop = { gold: s.inventory.gold, herb: s.inventory.items['antidote-herb'], gel: s.inventory.items['slime-gel'] ?? 0 };
    s.itemPanel.close();
    s.scene.restart(); g.step(t += 16, 16);
    const reloaded = { ...s.inventory, flask: s.flask.left };
    if (savedProgress === null) __saves.removeItem('untitled-rpg.save'); else __saves.setItem('untitled-rpg.save', savedProgress);
    __saves.removeItem('untitled-rpg.inventory');
    __saves.removeItem('untitled-rpg.flask');
    s.scene.restart(); g.step(t += 16, 16);
    return { start, afterKill, fullHp, healed, paused, shop, reloaded };
  })()`);
  assert.deepEqual(result.start, { gold: 0, hud: '● 0 G', label: '물약 2/2' });
  assert.equal(result.afterKill.alive, false);
  assert.ok(result.afterKill.gold >= 3 && result.afterKill.gold <= 6, String(result.afterKill.gold));
  assert.equal(result.afterKill.hud, `● ${result.afterKill.gold} G`);
  assert.equal(result.fullHp, 2, '체력이 가득하면 물약 병을 마시지 않는다');
  assert.deepEqual(result.healed, { hp: 80, left: 1, label: '물약 1/2' });
  assert.equal(result.paused, true, '잡화점이 열려 있으면 게임이 멈춘다');
  assert.deepEqual(result.shop, { gold: 100 - 15 + 4, herb: 1, gel: 1 });
  assert.deepEqual(result.reloaded, { gold: 89, items: { 'antidote-herb': 1, 'slime-gel': 1 }, flask: 1 }, '물약 병의 남은 횟수도 저장된다');
});
test('건물 문 앞에서 들어가기를 누르면 실내로 들어가고, 아래쪽 문으로 나오면 그 건물 문 앞에 선다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const waitMap = async target => {
      for (let i = 0; i < 300; i++) {
        step();
        if (s.mapId === target && s.sys.isActive() && s.minimap) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('맵 입장 시간 초과: ' + target);
    };
    s.scene.restart({ map: 'village' }); step();
    const door = s.interactables.find(i => i.id === 'door-inn');
    s.player.placeAt(door.x, door.y + 10); step(2);
    const atDoor = { button: s.attackButton.text.text, visible: s.attackButton.image.visible, marker: s.talkMarker.text };
    s.attackButton.pressed = true; step();
    const started = s.traveling;
    await waitMap('in-inn');
    step(2);
    const inside = { map: s.mapId, x: s.player.x, y: s.player.y, walkable: s.walkArea.contains(s.player.x, s.player.y),
      npcs: s.npcs.length, enemies: s.enemies.length, minimap: s.minimap.title.text,
      bounds: s.cameras.main.getBounds().width >= s.scale.gameSize.width };
    // 가구는 막힌다: 바(카운터) 한가운데는 걸을 수 없다.
    const counter = s.map.interior.furniture.find(f => f.kind === 'counter');
    const room = s.map.bounds;
    const blocked = !s.walkArea.contains(room.left + counter.x, room.top + counter.y - counter.d / 2);
    // 문 근처를 지나가기만 해서는 나가지 않는다.
    const exitSpot = s.interactables.find(i => i.id === 'exit-inn');
    s.player.placeAt(exitSpot.x, exitSpot.y - 10); step(3);
    const nearDoor = { map: s.mapId, button: s.attackButton.text.text, visible: s.attackButton.image.visible, marker: s.talkMarker.text };
    // 나가기 버튼을 누르면 나간다.
    s.attackButton.pressed = true; step();
    await waitMap('village');
    step(2);
    return { atDoor, started, inside, blocked, nearDoor, back: { map: s.mapId, x: s.player.x, y: s.player.y, door: { x: door.x, y: door.y } } };
  })()`);
  assert.equal(result.atDoor.visible, true);
  assert.equal(result.atDoor.button, '들어가기');
  assert.equal(result.atDoor.marker, '▲ 여관');
  assert.equal(result.started, true);
  assert.equal(result.inside.map, 'in-inn');
  assert.equal(result.inside.walkable, true);
  assert.deepEqual([result.inside.npcs, result.inside.enemies, result.inside.minimap], [1, 0, '여관'], '여관 안에는 로제타가 있다');
  assert.equal(result.inside.bounds, true);
  assert.equal(result.blocked, true);
  assert.deepEqual(result.nearDoor, { map: 'in-inn', button: '나가기', visible: true, marker: '▼ 나가기' });
  assert.equal(result.back.map, 'village');
  // 문 앞에 서되, 들어가기 지점보다 조금 앞이라 나오자마자 다시 들어가기가 뜨지 않는다.
  const fromDoor = Math.hypot(result.back.x - result.back.door.x, result.back.y - result.back.door.y);
  assert.ok(fromDoor > 70 && fromDoor < 100, String(fromDoor));
});
test('실내 전경(계산대 앞면·문턱)은 원화 전체에서 잘라 그려져, 계산대 뒤의 사람을 가린다', async () => {
  for (const [map, id] of [['in-store', 'merina'], ['in-inn', 'rosetta']]) {
    await load(map);
    const r = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const fg = s.children.list.filter(o => o.name === 'map-art-foreground');
      const npc = s.npcs.find(n => n.def.id === '${id}');
      const counters = fg.filter(o => o.texture.key.includes('-foreground-') && o.depth > npc.depth && o.depth < npc.depth + 200);
      const walls = fg.filter(o => !o.texture.key.includes('-foreground-'));
      return { all: walls.length === 2 && walls.every(o => o._crop.width > 0 && o._crop.height > 0),
        counter: counters.filter(o => o.width > 0 && o.height > 0).length };
    })()`);
    assert.equal(r.all, true, map + ': 잘린 전경이 비어 있지 않다');
    assert.ok(r.counter >= 1, map + ': 계산대 앞면이 ' + id + '보다 앞에 그려진다');
  }
});

test('시온 집의 상자와 바구니 윤곽만 가리며 옆 통로의 바닥은 시온을 덮지 않는다', async () => {
  await load('in-home');
  const result = await evaluate(`(async () => {
    const { interiorArtRect } = await import('/src/world/interiors.ts');
    const s = window.__game.scene.getScene('game');
    const rect = interiorArtRect(s.map.interior);
    const width = rect.right - rect.left, height = rect.bottom - rect.top;
    const point = (x, y) => ({ x: rect.left + x * width / 768, y: rect.top + y * height / 512 });
    const alphaAt = (object, point) => {
      const x = Math.floor(point.x - object.x), y = Math.floor(point.y - object.y);
      if (x < 0 || y < 0 || x >= object.width || y >= object.height) return 0;
      return object.texture.context.getImageData(x, y, 1, 1).data[3];
    };
    const foot = point(560, 342);
    s.player.placeAt(foot.x, foot.y);
    const overlays = s.children.list.filter(o => o.name === 'interior-occluder' && o.depth > s.player.depth);
    const basket = overlays.find(o => o.getData('furnitureId') === 'home-barrel-10');
    const chest = s.children.list.find(o => o.name === 'interior-occluder' && o.getData('furnitureId') === 'home-crate-9');
    return {
      walkable: s.walkArea.contains(foot.x, foot.y),
      floor: overlays.every(o => alphaAt(o, point(566, 334)) === 0),
      basketGap: basket && alphaAt(basket, point(568, 353)) === 0,
      solidBasket: basket && alphaAt(basket, point(587, 379)) === 255,
      solidChest: chest && alphaAt(chest, point(657, 354)) === 255,
    };
  })()`);
  assert.deepEqual(result, { walkable: true, floor: true, basketGap: true, solidBasket: true, solidChest: true });
});

test('잡화점 안의 메리나에게 카운터 앞에서 말을 걸면 대화 뒤 잡화점이 열린다', async () => {
  await load('in-store');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const merina = s.npcs.find(n => n.def.id === 'merina');
    const counter = s.map.interior.furniture.find(f => f.kind === 'counter');
    const counterFront = s.map.bounds.top + counter.y;
    s.player.placeAt(merina.spot.x, merina.spot.y + 20);
    for (let i = 0; i < 3; i++) g.step(t += 16, 16);
    const ready = { button: s.attackButton.image.visible, label: s.attackButton.text.text, behind: merina.y > counterFront - counter.d && merina.y < counterFront && s.children.list.some(o => o.name === 'map-art-foreground' && o.depth > merina.depth), standing: s.player.y > counterFront };
    s.openDialogue(merina.spot);
    const name = s.dialogue.nameText.text;
    while (s.dialogue.isOpen) s.dialogue.advance();
    const shop = s.itemPanel.isOpen;
    s.itemPanel.close();
    return { npcs: s.npcs.map(n => n.def.id), ready, name, shop };
  })()`);
  assert.deepEqual(result.npcs, ['merina']);
  assert.deepEqual(result.ready, { button: true, label: '대화', behind: true, standing: true });
  assert.equal(result.name, '메리나');
  assert.equal(result.shop, true);
});
test('북쪽 건물 뒤의 틈으로는 들어갈 수 없고, 다른 건물 뒤에 서도 실내로 들어가지 않는다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    ${RESTART_AT}
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const hall = s.map.buildings.find(b => b.frame === 'training-hall').footprint[0];
    s.player.placeAt(hall.x, hall.y - hall.ry - 25);
    for (let i = 0; i < 3; i++) g.step(t += 16, 16);
    const map = s.mapId;
    const n = await restartAt('village-north');
    const chief = n.map.buildings.find(b => b.frame === 'chief-house').footprint[0];
    return { map, north: n.mapId, gap: n.walkArea.contains(chief.x, n.map.bounds.top + 4) };
  })()`);
  assert.equal(result.map, 'village');
  assert.equal(result.north, 'village-north');
  assert.equal(result.gap, false);
});
test('미니맵을 누르면 현재 맵 원화와 실제 내 위치가 보이고, 열린 동안 멈추며 반복·회전에도 객체를 재사용한다', async () => {
  for(const map of ['village','village-north','south-field','west-forest','east-stream','in-home','in-store']) {
    await load(map);
    const result=await evaluate(`(() => {
      const g=window.__game,s=g.scene.getScene('game');
      s.minimap.image.emit('pointerup');const m=s.worldMap;
      const r=m.mapRect,b=m.preview.bounds;
      const expected={x:r.x+(s.player.x-b.left)/(b.right-b.left)*r.w,y:r.y+(s.player.y-b.top)/(b.bottom-b.top)*r.h};
      const first={open:m.isOpen,title:m.title.text,expected:s.map.name,key:m.image.texture.key,
        aligned:Math.hypot(m.here.x-expected.x,m.here.y-expected.y)<.01,
        npcs:m.dots.npcs.length,enemies:m.dots.enemies.length,labels:m.labels.map(l=>l.text.text),
        inside:m.here.x>=r.x&&m.here.x<=r.x+r.w&&m.here.y>=r.y&&m.here.y<=r.y+r.h};
      const now=s.now;s.update(0,50);const frozen=s.now===now;
      m.image.emit('pointerup');const inspecting=m.isOpen;
      const count=s.children.length,keys=Object.keys(s.textures.list).length;
      for(let i=0;i<5;i++){m.close();s.openWorldMap();m.layout(i%2?960:1558);}
      const stable=s.children.length===count&&Object.keys(s.textures.list).length===keys;
      const labelsInside=m.labels.filter(l=>l.direction).every(l=>{const b=l.text.getBounds(),r=m.mapRect;return b.left>=r.x&&b.right<=r.x+r.w+1&&b.top>=r.y&&b.bottom<=r.y+r.h+1;});
      m.closeButton.emit('pointerup');const closed=!m.isOpen;
      s.openWorldMap();m.shade.emit('pointerup');
      return {first,frozen,inspecting,stable,labelsInside,closed,outsideClosed:!m.isOpen};
    })()`);
    assert.equal(result.first.open,true,map);assert.equal(result.first.title,result.first.expected,map);
    assert.equal(result.first.key,'current-area-preview');assert.equal(result.first.aligned,true,map);
    assert.equal(result.first.inside,true,map);assert.ok(result.first.labels.length>0,map);
    for(const name of ['frozen','inspecting','stable','labelsInside','closed','outsideClosed']) assert.equal(result[name],true,map+': '+name);
  }
});

test('퀘스트 창: 추적 목록을 누르면 큰 단락 목록이 열리고, 큰 단락 → 작은 단락 → 상세(지금 할 일과 지난 이야기)로 들어가며, 그동안 게임이 멈춘다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    s.quests = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 },
      'ruan-parry': { status: 'active', count: 1 }, 'doran-gel': { status: 'active', count: 2 } };
    s.refreshQuests();
    s.questTracker.text.emit('pointerup');
    const j = s.questJournal;
    const rows = () => j.rows.filter(r => r.bg.visible).map(r => [r.badge.text, r.title.text, r.state.text]);
    const before = s.now;
    s.update(0, 16); s.update(16, 16);
    const list = { open: j.isOpen, frozen: s.now === before, tab: j.activeTab.text, done: j.doneTab.text, rows: rows(),
      summary: j.rows[0].summary.text, attackHidden: !s.attackButton.visible };
    j.rows[0].bg.emit('pointerup');
    const block = { inBlock: j.inBlock, heading: j.heading.text, sub: j.subHeading.text, rows: rows(), tabsHidden: !j.activeTab.visible };
    j.rows[2].bg.emit('pointerup');
    const detail = { inDetail: j.inDetail, title: j.detailTitle.text, people: j.detailPeople.text, objective: j.objectiveLabel.text, now: j.detailNow.text, log: j.detailLog.text,
      tabsHidden: !j.activeTab.visible && !j.rows[0].bg.visible };
    j.back();
    const backToBlock = { inDetail: j.inDetail, inBlock: j.inBlock };
    j.rows[1].bg.emit('pointerup');
    const doneLog = j.detailLog.text;
    j.back(); j.back();
    const backToList = { inDetail: j.inDetail, inBlock: j.inBlock, open: j.isOpen };
    // 서브는 단락이 하나뿐이라 누르면 바로 상세
    j.rows[1].bg.emit('pointerup');
    const sub = { inDetail: j.inDetail, title: j.detailTitle.text };
    j.back();
    const subBack = { inDetail: j.inDetail, inBlock: j.inBlock, open: j.isOpen };
    j.doneTab.emit('pointerup');
    const doneRows = rows();
    j.back();
    return { list, block, detail, backToBlock, backToList, sub, subBack, doneRows, doneLog, closed: !j.isOpen, attackBack: s.attackButton.visible };
  })()`);
  assert.deepEqual(result.list, { open: true, frozen: true, tab: '진행 중 2', done: '완료 0',
    rows: [['메인', '마지막 수련', '진행 중 2/7'], ['서브', '담금질 재료', '진행 중 2/5']],
    summary: '적의 공격을 막기로 받아내기 (남쪽 들판의 슬라임)', attackHidden: true });
  assert.deepEqual(result.block, { inBlock: true, heading: '마지막 수련', sub: '1장 · 메인  ·  끝낸 단락 2 / 7',
    rows: [['1', '마지막 수련', '완료'], ['2', '몸을 빼는 법', '완료'], ['3', '칼로 받아내기', '진행 중 1/2']], tabsHidden: true });
  assert.equal(result.detail.inDetail, true);
  assert.equal(result.detail.title, '칼로 받아내기');
  assert.equal(result.detail.people, '의뢰 · 루안');
  assert.equal(result.detail.objective, '지금 할 일');
  assert.match(result.detail.now, /적의 공격을 막기로 받아내기 \(남쪽 들판의 슬라임\)  1\/2/);
  assert.match(result.detail.log, /남쪽 들판의 슬라임으로 두 번 받아내 보라고/);
  assert.doesNotMatch(result.detail.log, /칼을 세워 두 번 받아냈다/, '아직 하지 않은 일은 보이지 않는다');
  assert.equal(result.detail.tabsHidden, true);
  assert.deepEqual(result.backToBlock, { inDetail: false, inBlock: true });
  assert.deepEqual(result.backToList, { inDetail: false, inBlock: false, open: true });
  assert.deepEqual(result.sub, { inDetail: true, title: '담금질 재료' });
  assert.deepEqual(result.subBack, { inDetail: false, inBlock: false, open: true }, '서브 상세에서 뒤로 가면 목록');
  assert.deepEqual(result.doneRows, [], '큰 단락을 다 끝내야 완료 탭에 나온다');
  assert.match(result.doneLog, /세 번 몸을 뺐다[\s\S]*매번 피할 수는 없다/);
  assert.equal(result.closed, true);
  assert.equal(result.attackBack, true);
});

test('퀘스트 창: 페이지 이동과 보고 대상 안내가 작은 화면에서도 동작한다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const j = s.questJournal;
    j.layout(960);
    j.show({
      'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 },
      'ruan-parry': { status: 'done', count: 2 }, 'ruan-field': { status: 'done', count: 5 },
      'eila-potion': { status: 'ready', count: 1, step: 1 },
      'village-raid': { status: 'done', count: 1, step: 6 }, 'missing-sia': { status: 'active', count: 0 },
      'doran-gel': { status: 'active', count: 0 }, 'teon-lunch': { status: 'active', count: 0 },
      'linea-flowers': { status: 'active', count: 0 }, 'sia-pebble': { status: 'active', count: 0 },
      'vernel-tablet': { status: 'active', count: 0 },
    });
    const titles = () => j.rows.filter(r => r.bg.visible).map(r => r.title.text);
    const first = { page: j.pageLabel.text, prev: j.prevButton.input.enabled, titles: titles(), state: j.rows[0].state.text };
    const pointer = { id: 1, x: 600, y: 200 };
    s.input.emit('pointerdown', pointer);
    const end = { ...pointer, x: 400 };
    j.rows[0].bg.emit('pointerup', end);
    s.input.emit('pointerup', end);
    const second = { page: j.pageLabel.text, titles: titles(), block: j.inBlock, detail: j.inDetail, next: j.nextButton.input.enabled };
    j.prevButton.emit('pointerup');
    const afterPrevious = j.pageLabel.text;
    j.rows[0].bg.emit('pointerup');
    const block = { page: j.pageLabel.text, state: j.rows[0].state.text, summary: j.rows[0].summary.text, title: j.rows[0].title.text, badge: j.rows[0].badge.text };
    j.rows[0].bg.emit('pointerup');
    const report = { label: j.objectiveLabel.text, now: j.detailNow.text };
    j.back();
    const fromDetail = j.pageLabel.text;
    j.back();
    j.rows[1].bg.emit('pointerup');
    j.rows[0].bg.emit('pointerup');
    const fit = j.detailLog.y + j.detailLog.height < j.detailReward.y;
    const raidTitle = j.detailTitle.text;
    j.close();
    return { first, second, afterPrevious, block, report, fromDetail, fit, raidTitle };
  })()`);
  assert.deepEqual(result.first, { page: '1 / 2', prev: false, titles: ['마지막 수련', '꺼져 가는 등불', '담금질 재료', '초소 도시락'], state: '보고 가능' });
  assert.deepEqual(result.second, { page: '2 / 2', titles: ['축제 장식용 들꽃', '리네아 언니 생일 선물', '이상한 돌조각'], block: false, detail: false, next: false });
  assert.equal(result.afterPrevious, '1 / 2');
  assert.deepEqual(result.block, { page: '2 / 2', state: '보고 가능', summary: '에일라에게 보고하기', title: '약은 아끼지 말고', badge: '5' },
    '큰 단락은 지금 하는 작은 단락이 있는 쪽부터 연다');
  assert.deepEqual(result.report, { label: '보고할 차례', now: '에일라에게 보고하기' });
  assert.equal(result.fromDetail, '2 / 2');
  assert.equal(result.raidTitle, '꺼져 가는 등불');
  assert.equal(result.fit, true);
});

test('목적지 안내는 실제 출구 근처에만 나타나고 지도·일시정지 중에는 숨으며 습격 때 이동 제한을 알린다',async()=>{
  await load('village');
  const r=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game');
    const at=(x,y)=>{s.player.placeAt(x,y);s.update(0,16);return {visible:s.exitHint.title.visible,text:s.exitHint.title.text,detail:s.exitHint.detail.text};};
    const far=at(1200,750),near=at(250,1050);
    s.openWorldMap();const mapHidden=!s.exitHint.title.visible;s.worldMap.close();
    at(250,1050);s.openPause();s.update(0,16);const pauseHidden=!s.exitHint.title.visible;s.pauseMenu.back();
    s.quests={'festival-eve':{status:'done',count:1},'village-raid':{status:'active',count:0}};
    const blocked=at(250,1050);s.player.placeAt(80,1050);s.update(0,16);
    return {far,near,mapHidden,pauseHidden,blocked,stayed:s.mapId==='village'&&!s.traveling};
  })()`);
  assert.equal(r.far.visible,false);assert.equal(r.near.visible,true);
  assert.ok(r.near.text.includes('서쪽')&&r.near.text.includes('서쪽 숲길'));
  assert.equal(r.mapHidden,true);assert.equal(r.pauseHidden,true);
  assert.ok(r.blocked.detail.includes('습격'));assert.equal(r.stayed,true);
});
test('마을 출구로 사냥터에 갔다가 돌아오고, 체력·레벨은 이어지며 마을에는 몬스터가 없다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const { exitPoint } = await import('/src/world/mapNavigation.ts');
    const { MAPS } = await import('/src/world/maps.ts');
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    // 사냥터의 몬스터 수는 맵 정의(world/maps.ts)를 따른다(수를 조정해도 테스트가 따라온다).
    const spawns = { south: MAPS['south-field'].enemies.length, east: MAPS['east-stream'].enemies.length };
    const travel = async (x, y) => {
      // 장면이 다시 시작되면 플레이어도 새로 만들어지므로 매번 s.player를 쓴다.
      const from = s.mapId; s.player.placeAt(x, y); step();
      const started = s.traveling, frozenAt = s.now; step(3);
      const frozen = s.now === frozenAt;
      for (let i = 0; i < 300; i++) {
        step();
        if (s.mapId !== from && s.sys.isActive() && s.minimap) break;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      step(2);
      return { started, frozen, map: s.mapId, x: s.player.x, y: s.player.y, hp: s.player.hp,
        enemies: s.enemies.length, traveling: s.traveling, hint: s.map.hint };
    };
    const travelTo = id => { const at = exitPoint(s.map, s.map.exits.find(e => e.to === id)); return travel(at.x, at.y); };
    const village = { enemies: s.enemies.length, map: s.mapId };
    s.player.hurt(25);
    const south = await travelTo('south-field');
    const backFromSouth = await travelTo('village');
    const west = await travelTo('west-forest');
    const backFromWest = await travelTo('village');
    const east = await travelTo('east-stream');
    const backFromEast = await travelTo('village');
    const north = await travelTo('village-north');
    const backFromNorth = await travelTo('village');
    await travelTo('east-stream');
    const restartedHere = (() => { s.scene.restart(); step(2); return { map: s.mapId, hp: s.player.hp, maxHp: s.player.maxHp }; })();
    return { village, south, backFromSouth, west, backFromWest, east, backFromEast, north, backFromNorth, restartedHere, spawns };
  })()`);
  assert.deepEqual(result.village, { enemies: 0, map: 'village' });
  assert.equal(result.south.started, true);
  assert.equal(result.south.frozen, true);
  assert.equal(result.south.map, 'south-field');
  assert.deepEqual([result.south.x, result.south.y], [1520, 475]);
  assert.equal(result.south.hp, 75);
  assert.equal(result.south.enemies, result.spawns.south);
  assert.equal(result.south.traveling, false);
  assert.equal(result.backFromSouth.map, 'village');
  // 남문 아치 그림 뒤가 아니라 아치 안쪽 광장에 선다.
  assert.deepEqual([result.backFromSouth.x, result.backFromSouth.y], [mapLength(1180), VILLAGE_GATES.south.y - mapLength(280)]);
  assert.equal(result.backFromSouth.enemies, 0);
  assert.equal(result.backFromSouth.hp, 75);
  assert.equal(result.west.map, 'west-forest');
  assert.equal(result.backFromWest.map, 'village');
  // 서문 기둥과 문지기 사이가 아니라 문 안쪽으로 조금 들어온 곳에 선다.
  assert.deepEqual([result.backFromWest.x, result.backFromWest.y], [mapLength(400), mapLength(1050)]);
  assert.equal(result.east.map, 'east-stream');
  assert.equal(result.east.enemies, result.spawns.east);
  assert.equal(result.backFromEast.map, 'village');
  assert.equal(result.north.map, 'village-north');
  assert.equal(result.backFromNorth.map, 'village');
  // 같은 맵에서 다시 시작하면 그 맵에 남고, 체력은 다시 이어 받지 않는다.
  assert.equal(result.restartedHere.map, 'east-stream');
  assert.equal(result.restartedHere.hp, result.restartedHere.maxHp);
});

test('세레나는 여관 안에서 안전 확인 대화 뒤 여관 문으로 걸어 나가고, 다시 들어와도 여관·광장에 남지 않고 치유소에 있다', async () => {
  await load('village');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'festival-eve') break;
    }
    seed['village-raid'] = { status: 'active', step: 3, count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.festival', 'seen');
  })()`);
  await load('in-inn');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), n = s.npcs.find(n => n.def.id === 'serena');
    const at = { x: n.x, y: n.y }; s.player.placeAt(n.spot.x, n.spot.y);
    s.attackButton.pressed = true; s.updateInteraction(s.now);
    while (s.dialogue.isOpen) s.dialogue.advance();
    const started = n.walking && n.visible, interactive = s.interactables.includes(n.spot);
    const step = s.quests['village-raid'].step;
    let blocked = false, moved = false, last = { x: n.x, y: n.y };
    for (let i = 0; i < 1200 && s.npcs.includes(n); i++) {
      s.update(0, 50); blocked ||= !s.walkArea.contains(n.x, n.y);
      moved ||= Math.hypot(n.x - at.x, n.y - at.y) > 20;
      last = { x: n.x, y: n.y };
    }
    const door = s.map.interactables.find(spot => spot.enter?.to === 'village');
    return { started, interactive, step, blocked, moved, left: !s.npcs.includes(n),
      atDoor: Math.hypot(last.x - door.x, last.y - door.y) <= 160 };
  })()`);
  assert.deepEqual(result, { started: true, interactive: false, step: 4, blocked: false, moved: true, left: true, atDoor: true });
  for (const map of ['in-inn', 'village']) {
    await load(map);
    assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.some(n => n.def.id === 'serena')`), false, map);
  }
  await load('in-clinic');
  assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.find(n => n.def.id === 'serena').currentStoryAction`), 'wring-cloth');
});

test('세레나는 치유소와 자택에서 간호·물수건 준비를 반복하며 대화 뒤에도 간호를 이어 간다', async () => {
  await load('village');
  for (const [through, map, nursing] of [['village-raid', 'in-clinic', 'nurse-left'], ['first-sword', 'in-linea', 'nurse-right']]) {
    await evaluate(`(async () => {
      const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
      for (const q of QUESTS.filter(q => q.main)) {
        seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
        if (q.id === ${JSON.stringify(through)}) break;
      }
      __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
      __saves.setItem('untitled-rpg.festival', 'seen');
    })()`);
    await load(map);
    const result = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game'), n = s.npcs.find(n => n.def.id === 'serena');
      const frames = new Set(); let blocked = false, walked = false;
      const step = () => {
        const at = { x: n.x, y: n.y }; s.update(0, 50);
        blocked ||= !s.walkArea.contains(n.x, n.y);
        walked ||= !n.currentStoryAction && Math.hypot(n.x - at.x, n.y - at.y) > .01;
      };
      const until = check => { for (let i = 0; i < 1400 && !check(); i++) step(); return check(); };
      const talk = () => {
        s.player.placeAt(n.spot.x, n.spot.y); s.attackButton.pressed = true; s.updateInteraction(s.now); if (s.storyChoice.isOpen) s.storyChoice.choose(0);
        const opened = s.dialogue.isOpen, ownPortrait = s.dialogue.lines.some(l => l.portrait === 'serena');
        const before = n.currentStoryAction;
        while (s.dialogue.isOpen) s.dialogue.advance();
        const frame = n.figure.frame.name;
        for (let i = 0; i < 5; i++) step();
        const paused = frame === n.figure.frame.name;
        s.player.placeAt(s.map.spawn.x, s.map.spawn.y);
        return { opened, ownPortrait, before, after: n.currentStoryAction, paused };
      };
      const start = n.currentStoryAction, kneelingLabel = n.nameLabel.y;
      for (let i = 0; i < 40; i++) { frames.add(n.figure.frame.name); step(); }
      const nursingTalk = talk();
      const beganWalking = until(() => n.currentStoryAction === undefined), walkingLabel = n.nameLabel.y;
      const reachedWater = until(() => n.currentStoryAction === 'wring-cloth');
      const water = { x: n.x, y: n.y, frame: n.figure.frame.name };
      for (let i = 0; i < 12; i++) step();
      const waterAnimates = water.frame !== n.figure.frame.name, waterTalk = talk();
      const returned = until(() => n.currentStoryAction === start);
      return { start, frames: [...frames], kneelingLabel, walkingLabel, nursingTalk, waterTalk, beganWalking, reachedWater,
        waterAnimates, returned, blocked, walked, flipX: n.figure.flipX,
        atBed: Math.hypot(n.x - n.def.duty[0].x, n.y - n.def.duty[0].y) };
    })()`);
    assert.equal(result.start, nursing); assert.equal(result.frames.length, 4);
    assert.equal(result.kneelingLabel, -135); assert.equal(result.walkingLabel, -158);
    for (const key of ['beganWalking', 'reachedWater', 'waterAnimates', 'returned', 'walked']) assert.equal(result[key], true, key);
    assert.equal(result.blocked, false); assert.ok(result.atBed < .01); assert.equal(result.flipX, nursing === 'nurse-right');
    for (const talk of [result.nursingTalk, result.waterTalk]) {
      assert.equal(talk.opened, true); assert.equal(talk.ownPortrait, true); assert.equal(talk.before, talk.after); assert.equal(talk.paused, true);
    }
    await load(map);
    assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.find(n => n.def.id === 'serena').currentStoryAction`), nursing);
  }
});

test('여러 사람이 모여 손이 닿으면 이름표를 정리하고 대화 버튼으로 이야기할 사람을 고른다', async () => {
  await load('village');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'first-sword') break;
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.festival', 'seen');
  })()`);
  await load('in-linea');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const linea = s.npcs.find(n => n.def.id === 'linea'), serena = s.npcs.find(n => n.def.id === 'serena');
    const eila = s.npcs.find(n => n.def.id === 'eila');
    // 에일라가 치료하러 와서 리네아와 대화하는 자리 곁에 선 순간: 시온은 리네아 쪽에 조금 더 가깝게 선다.
    eila.placeAt(linea.spot.x + 90, linea.spot.y);
    s.player.placeAt(linea.spot.x + 30, linea.spot.y); s.updateInteraction(s.now);
    const labels = { target: linea.nameLabel.style.color, other: eila.nameLabel.alpha, activity: eila.activity.alpha };
    s.attackButton.pressed = true; s.updateInteraction(s.now);
    const picking = s.storyChoice.isOpen && s.menuOpen();
    const names = s.storyChoice.options.filter(b => b.visible).map(b => b.text);
    s.storyChoice.choose(1);
    const portrait = s.dialogue.isOpen && s.dialogue.lines[0].portrait;
    while (s.dialogue.isOpen) s.dialogue.advance();
    if (s.storyChoice.isOpen) s.storyChoice.cancel();
    // 한 사람만 닿는 자리에서는 고르지 않고 바로 대화하며, 이름표도 평소대로 돌아온다.
    s.player.placeAt(s.map.spawn.x, s.map.spawn.y); s.updateInteraction(s.now);
    const restored = eila.nameLabel.alpha === 1 && eila.activity.alpha === 1;
    s.player.placeAt(serena.spot.x, serena.spot.y); s.attackButton.pressed = true; s.updateInteraction(s.now);
    const direct = !s.storyChoice.isOpen && s.dialogue.isOpen;
    while (s.dialogue.isOpen) s.dialogue.advance();
    return { labels, picking, names, portrait, restored, direct };
  })()`);
  assert.deepEqual(result.labels, { target: '#ffe46b', other: .5, activity: 0 });
  assert.equal(result.picking, true);
  assert.deepEqual(result.names, ['리네아', '에일라']);
  assert.equal(result.portrait, 'eila');
  assert.equal(result.restored, true);
  assert.equal(result.direct, true);
});

test('에일라는 약품 준비와 짧은 병상 치료를 반복하고, 대화·이동·재접속 뒤에도 올바른 동작을 유지한다', async () => {
  await load('village');
  for (const [through, map, treatment] of [['village-raid', 'in-clinic', 'treat-left'], ['first-sword', 'in-linea', 'treat-right']]) {
    await evaluate(`(async () => {
      const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
      for (const q of QUESTS.filter(q => q.main)) {
        seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
        if (q.id === ${JSON.stringify(through)}) break;
      }
      __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
      __saves.setItem('untitled-rpg.festival', 'seen');
    })()`);
    await load(map);
    const result = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game'), e = s.npcs.find(n => n.def.id === 'eila'), patient = s.npcs.find(n => n.def.id === 'linea');
      const frames = new Set(), walking = new Set(); let blocked = false;
      const step = () => {
        const x = e.x, y = e.y;
        s.update(0, 50); blocked ||= !s.walkArea.contains(e.x, e.y);
        if (Math.hypot(e.x - x, e.y - y) > .001 && !e.currentStoryAction) walking.add(e.figure.texture.key);
      };
      const until = check => { for (let i = 0; i < 900 && !check(); i++) step(); return check(); };
      const talk = () => {
        s.player.placeAt(e.spot.x, e.spot.y); s.attackButton.pressed = true; s.updateInteraction(s.now); if (s.storyChoice.isOpen) s.storyChoice.choose(0);
        const opened = s.dialogue.isOpen, ownPortrait = s.dialogue.lines.some(l => l.portrait === 'eila');
        const before = e.currentStoryAction;
        while (s.dialogue.isOpen) s.dialogue.advance();
        if (s.storyChoice.isOpen) s.storyChoice.cancel();
        const frame = e.figure.frame.name;
        for (let i = 0; i < 5; i++) step();
        const paused = frame === e.figure.frame.name;
        s.player.placeAt(s.map.spawn.x, s.map.spawn.y);
        return { opened, ownPortrait, before, after: e.currentStoryAction, paused };
      };
      // 약을 준비하다(duty[0]) 병상으로 가서 짧게 치료하고(duty[1]) 다시 준비 자리로 돌아온다.
      const start = e.currentStoryAction;
      const medicine = { x: e.x, y: e.y, frame: e.figure.frame.name };
      for (let i = 0; i < 12; i++) step();
      const medicineAnimates = medicine.frame !== e.figure.frame.name;
      const medicineTalk = talk();
      const startedWalking = until(() => e.currentStoryAction === undefined);
      const walkingTalk = talk();
      const reachedBed = until(() => e.currentStoryAction === ${JSON.stringify(treatment)});
      const bed = { x: e.x, y: e.y };
      for (let i = 0; i < 40; i++) { frames.add(e.figure.frame.name); step(); }
      const treatingTalk = talk(), flipX = e.figure.flipX;
      const returned = until(() => e.currentStoryAction === start);
      return { start, frames: [...frames], treatingTalk, walkingTalk, startedWalking, medicineTalk, reachedBed, medicineAnimates,
        returned, blocked, walking: [...walking], atBed: Math.hypot(bed.x - e.def.duty[1].x, bed.y - e.def.duty[1].y),
        patientAction: patient.currentStoryAction, flipX,
        atMedicine: Math.hypot(medicine.x - e.def.duty[0].x, medicine.y - e.def.duty[0].y) };
    })()`);
    assert.equal(result.start, 'mix-herbs'); assert.equal(result.frames.length, 4);
    assert.equal(result.startedWalking, true); assert.equal(result.reachedBed, true); assert.equal(result.medicineAnimates, true); assert.equal(result.returned, true);
    assert.equal(result.blocked, false); assert.ok(result.walking.length > 0); assert.ok(result.atBed < .01); assert.ok(result.atMedicine < .01);
    assert.equal(result.flipX, treatment === 'treat-right');
    for (const talk of [result.treatingTalk, result.walkingTalk, result.medicineTalk]) {
      assert.equal(talk.opened, true); assert.equal(talk.ownPortrait, true); assert.equal(talk.before, talk.after); assert.equal(talk.paused, true);
    }
    assert.equal(result.patientAction, map === 'in-clinic' ? 'unconscious' : 'journal');
    await load(map);
    assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.find(n => n.def.id === 'eila').currentStoryAction`), 'mix-herbs');
  }
});

test('리네아는 구조 후 병상에서 의식을 되찾고 출발 전 집에서 요양하며 대화해도 일어서지 않는다', async () => {
  await load('village');
  for (const [through, map, action, raidStep] of [
    ['festival-eve', 'in-clinic', 'unconscious', 5],
    ['village-raid', 'in-clinic', 'unconscious', undefined],
    ['missing-sia', 'in-clinic', 'awake', undefined],
    ['first-sword', 'in-linea', 'journal', undefined],
  ]) {
    await evaluate(`(async () => {
      const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
      for (const q of QUESTS.filter(q => q.main)) {
        seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
        if (q.id === ${JSON.stringify(through)}) break;
      }
      if (${JSON.stringify(raidStep ?? null)} !== null) seed['village-raid'] = { status: 'active', step: 5, count: 0 };
      __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
      __saves.setItem('untitled-rpg.festival', 'seen');
    })()`);
    await load(map);
    const result = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game'), n = s.npcs.find(n => n.def.id === 'linea');
      const before = JSON.stringify(s.quests), frame = n.figure.frame.name, at = { x: n.x, y: n.y };
      s.player.placeAt(n.spot.x, n.spot.y);
      const reachable = s.walkArea.contains(n.spot.x, n.spot.y);
      s.attackButton.pressed = true; s.updateInteraction(s.now);
      const picked = s.storyChoice.isOpen; if (picked) s.storyChoice.choose(0);
      const opened = s.dialogue.isOpen;
      const lines = s.dialogue.lines.map(l => ({ speaker: l.speaker, portrait: l.portrait }));
      while (s.dialogue.isOpen) s.dialogue.advance();
      for (let i = 0; i < 100; i++) n.update(s.now + i * 50, .05, s.player, s.walkArea);
      const bed = s.children.list.find(o => o.name?.startsWith('interior-furniture-') && o.getData('kind') === 'bed');
      return { frame, afterFrame: n.figure.frame.name, action: n.currentStoryAction, at, after: { x: n.x, y: n.y },
        reachable, opened, lines, unchanged: JSON.stringify(s.quests) === before, aboveBed: n.depth > bed.depth,
        marker: n.questMarker, carers: s.npcs.filter(n => ['eila', 'serena'].includes(n.def.id)).map(n => n.def.id).sort() };
    })()`);
    assert.equal(result.action, action); assert.equal(result.frame, action); assert.equal(result.afterFrame, action);
    assert.deepEqual(result.after, result.at); assert.equal(result.reachable, true); assert.equal(result.opened, true); assert.equal(result.aboveBed, true);
    assert.deepEqual(result.carers, ['eila', 'serena']);
    if (action === 'unconscious') {
      assert.ok(result.lines.every(l => l.speaker !== '리네아')); assert.equal(result.unchanged, true); assert.equal(result.marker, undefined);
    } else assert.ok(result.lines.some(l => l.portrait === 'linea'));
  }
});

test('후속 메인: 전달·매듭·순찰·축제 선택·습격 전투·수색·서신이 재시작 후에도 이어진다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const { QUESTS, currentObjective } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    // 루안의 숲 퀘스트(초반 수련 포함)까지 끝낸 저장에서 시작한다.
    const mains = QUESTS.filter(q => q.main);
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'ruan-forest') + 1)) seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap) return;
        await new Promise(resolve => setTimeout(resolve, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const settle = () => { for (let i = 0; i < 30; i++) g.step(t += 16, 16); s = g.scene.getScene('game'); };
    // 장면이 다른 맵으로 다시 시작할 때(습격 권속 그림을 읽는 동안) 준비될 때까지 기다린다.
    const ready = async map => {
      for (let i = 0; i < 300; i++) {
        g.step(t += 16, 16); s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('준비 시간 초과: ' + map);
    };
    const talk = id => { const n = s.npcs.find(n => n.def.id === id); if (!n) throw Error('NPC 없음: ' + id); s.openDialogue(n.spot); flush(); };
    const inspect = id => { const spot = s.interactables.find(p => p.id === id); if (!spot) throw Error('조사 지점 없음: ' + id); s.openDialogue(spot); flush(); };
    await restart('village');
    const migrated = s.quests['watch-report']?.status;
    talk('teon');
    await restart('in-inn'); talk('rosetta');
    await restart('village-north'); talk('linea'); talk('sia'); talk('linea');
    // 셋이서 만드는 등불: 개울 입구의 시아 → 버들가지 → 요정 셋 → 떨어진 가지 → 시아 → 리네아의 집 앞
    await restart('east-stream'); talk('sia'); inspect('story-lantern-twigs'); inspect('story-lantern-bundle');
    for (let i = 0; i < 3; i++) s.questEvent({ type: 'kill', map: 'east-stream', monster: 'blink-fairy' });
    inspect('story-lantern-dropped'); talk('sia');
    await restart('village-north'); talk('linea');
    // 수확제 일손: 헤르만 → 도란(걸쇠) → 메리나(초) → 헤르만
    talk('herman');
    await restart('in-smithy'); talk('doran'); s.characterPanel.close();
    await restart('in-store'); talk('merina');
    await restart('village-north'); talk('herman');
    const harvest = s.quests['harvest-help']?.status;
    await restart('village');
    const patrolMarker = s.storyMarkers.length;
    inspect('story-south-watch'); talk('teon');
    // 잿빛 날갯가루: 들판의 나방 4마리 → 풀숲 살피기 → 테온
    await restart('south-field');
    const moths = s.enemies.filter(e => e.kind === 'ashen-moth').length;
    for (let i = 0; i < 4; i++) s.questEvent({ type: 'kill', map: 'south-field', monster: 'ashen-moth' });
    inspect('story-moth-nest');
    await restart('village'); talk('teon');
    // 축제 놀이: 시아와 반딧불이 잡기를 마쳐야 로제타가 잔치를 연다 (놀이 자체는 '축제 놀이' 테스트)
    talk('sia'); s.storyChoice.cancel();
    s.questEvent({ type: 'inspect', spot: 'festival-fireflies', map: 'village' });
    await restart('in-inn');
    s.openDialogue(s.npcs.find(n => n.def.id === 'rosetta').spot);
    const choice = s.storyChoice.isOpen;
    const frozenAt = s.now; s.update(0, 100); const frozen = s.now === frozenAt;
    s.storyChoice.cancel();
    const cancelled = s.quests['festival-eve'].status === 'active' && !s.quests['village-raid'];
    s.openDialogue(s.npcs.find(n => n.def.id === 'rosetta').spot);
    s.storyChoice.accept(); flush(); await ready('village');
    // 잔치를 시작하면 광장에서 수확제 연출이 나온다. 건너뛰면 광장이 습격 상태로 다시 열린다.
    const festival = { playing: !!s.opening && s.playFestival, sia: s.npcs.some(n => n.def.id === 'sia'), enemies: s.enemies.length };
    s.opening.skip(); await ready('village');
    const raid = { map: s.mapId, enemies: s.enemies.length, sia: s.npcs.some(n => n.def.id === 'sia'), shade: !!s.chapterShade,
      festival: __saves.getItem('untitled-rpg.festival') };
    s.player.placeAt(1180, 1130); s.player.invulnerableUntil = Infinity;
    s.stats.damageMin = 1000; s.stats.damageMax = 1000;
    for (const e of s.enemies) { e.character.placeAt(1250, 1130); e.character.hp = 1; }
    s.comboStage = 2; s.comboExpiresAt = s.now + 9999; s.nextAttackAt = 0;
    s.startAttack(s.now, 1);
    for (let i = 0; i < 16; i++) { s.player.sprite.advance(50); s.now += 50; s.updateAttackLunge(s.now); s.updateAttackTrace(s.now); }
    const battle = { alive: s.enemies.filter(e => e.character.alive).length, pending: s.enemyRespawns.length, step: s.quests['village-raid'].step };
    await restart('village');
    const noRespawn = s.enemies.length === 0;
    // 테온을 살피면 여관 앞 골목에 다음 무리가 나타난다.
    const clear = () => { for (const e of [...s.raidEnemies].filter(e => e.character.alive)) { e.character.hp = 0; s.resolveEnemyHit(e, true, 1, 0, 0); } };
    talk('teon');
    const wave2 = s.enemies.filter(e => e.character.alive).length;
    clear();
    const plazaSafe = !s.npcs.some(n => n.def.id === 'serena' || n.def.id === 'eila');
    const innMarked = s.doorMarkers.some(door => door.spot.id === 'door-inn' && door.marker);
    await restart('in-inn');
    talk('serena');
    const serenaLeaving = !s.interactables.some(spot => spot.id === 'npc-serena')
      && s.leavingNpcs.has(s.npcs.find(n => n.def.id === 'serena'));
    // 북쪽 길: 추적자 넷·나방 넷을 막으면 경고 뒤에 보스 집행자
    await restart('village-north');
    const wave3 = s.enemies.map(e => e.kind);
    clear();
    const warned = s.bossHud.warning && !s.boss;
    for (let i = 0; i < 400 && !s.boss; i++) g.step(t += 16, 16);
    const boss = s.boss?.kind;
    clear();
    const alleyProps = () => ['alley-broken-lantern', 'alley-sia-ribbon'].filter(key =>
      s.children.getByName(key)?.texture.key === key).length;
    const cluesBefore = alleyProps();
    inspect('story-north-alley');
    const cluesAfter = alleyProps();
    // 북쪽 길을 막은 뒤 에일라는 다친 사람들과 치유소에 있다.
    await restart('in-clinic'); talk('eila');
    await restart('village'); talk('ruan'); settle();
    await restart('village-north');
    const aftermath = { sia: s.npcs.some(n => n.def.id === 'sia'), linea: s.npcs.some(n => n.def.id === 'linea'), shade: !!s.chapterShade };
    await restart('in-clinic'); talk('serena');
    await restart('village-north');
    const searchMarker = s.storyMarkers.length;
    await restart('village-north');
    const searchRestored = s.interactables.some(p => p.id === 'story-home-search');
    inspect('story-home-search'); await restart('in-clinic'); talk('eila'); talk('linea');
    // 숲에서 들린 소리: 테온 → 들판의 창 → 추적자 셋 → 숲의 자국 → 참나무 → 권속 여섯 → 릭 → 테온 → 세레나
    const voice = {};
    await restart('village'); talk('teon');
    await restart('south-field'); inspect('story-broken-spear');
    voice.field = s.enemies.filter(e => e.character.alive && e.kind === 'corrosion-tracker').length;
    const fell = kinds => { for (const e of s.enemies.filter(e => e.character.alive && kinds.includes(e.kind))) { e.character.hp = 0; s.resolveEnemyHit(e, true, 1, 0, 0); } };
    fell(['corrosion-tracker']);
    await restart('west-forest'); inspect('story-drag-marks');
    voice.hidden = !s.npcs.some(n => n.def.id === 'rick');
    inspect('story-forest-voice');
    voice.oak = s.enemies.filter(e => e.character.alive && ['corrosion-tracker', 'ashen-moth'].includes(e.kind)).length;
    fell(['corrosion-tracker', 'ashen-moth']);
    voice.found = s.npcs.some(n => n.def.id === 'rick');
    talk('rick'); await ready('village');
    voice.beside = Math.hypot(s.player.x - 1735, s.player.y - 1890) < 40;
    talk('teon'); voice.stays = s.npcs.filter(n => n.def.id === 'rick').length;
    await restart('in-clinic'); talk('serena');
    await restart('village-north'); talk('herman');
    await restart('village'); talk('vernel');
    // 도란의 검: 도란이 무기 칸을 1단계 진화(도란의 검)로 승급해 준다.
    await restart('in-smithy'); talk('doran'); s.characterPanel.close();
    const sword = s.character.gear.rank.weapon;
    await restart('village');
    // 1장의 메인 퀘스트는 모두 끝나고, 2장의 첫 퀘스트(남문의 수레)가 이어진다.
    const complete = mains.slice(0, mains.findIndex(q => q.id === 'first-sword') + 1).every(q => s.quests[q.id]?.status === 'done');
    const tracker = s.questTracker.text.text;
    __saves.removeItem('untitled-rpg.quests');
    await restart('village');
    __saves.removeItem('untitled-rpg.festival');
    return { voice, sword, migrated, harvest, moths, patrolMarker, choice, frozen, cancelled, festival, raid, battle, noRespawn, wave2, wave3, warned, boss, cluesBefore, cluesAfter, plazaSafe, innMarked, serenaLeaving, aftermath, searchMarker, searchRestored, complete, tracker };
  })()`, 90000); // 여러 맵을 연속 재시작하며 원화를 읽는 긴 시나리오다.
  assert.equal(result.migrated, 'active');
  assert.equal(result.harvest, 'done');
  assert.equal(result.moths, 4);
  assert.equal(result.patrolMarker, 1);
  assert.equal(result.choice, true);
  assert.equal(result.frozen, true);
  assert.equal(result.cancelled, true);
  assert.deepEqual(result.festival, { playing: true, sia: true, enemies: 0 });
  assert.deepEqual(result.raid, { map: 'village', enemies: 7, sia: false, shade: true, festival: 'seen' });
  assert.deepEqual(result.battle, { alive: 0, pending: 0, step: 1 });
  assert.equal(result.noRespawn, true);
  assert.equal(result.wave2, 3);
  assert.deepEqual([...result.wave3].sort(), [...Array(3).fill('ashen-moth'), ...Array(3).fill('corrosion-tracker')]);
  assert.equal(result.warned, true, '첫 떼를 다 잡으면 보스 등장 경고');
  assert.equal(result.boss, 'corrosion-executioner');
  assert.deepEqual([result.plazaSafe, result.innMarked, result.serenaLeaving], [true, true, true]);
  assert.deepEqual([result.cluesBefore, result.cluesAfter], [2, 0]);
  assert.deepEqual(result.aftermath, { sia: false, linea: false, shade: false });
  assert.equal(result.searchMarker, 1);
  assert.equal(result.searchRestored, true);
  assert.deepEqual(result.voice, { field: 3, hidden: true, oak: 6, found: true, beside: true, stays: 1 });
  assert.equal(result.complete, true);
  assert.equal(result.sword, 1);
  assert.match(result.tracker, /남문의 수레/);
});

test('원화가 있는 실내 여덟 곳과 단일 배경 사냥터는 해당 그림만 읽고, 전경·충돌·출입을 유지한다', async () => {
  for (const id of ['home', 'linea', 'chief', 'clinic', 'hall', 'store', 'smithy', 'inn', 'south-field', 'reed-swamp']) {
    const map = ['south-field', 'reed-swamp'].includes(id) ? id : 'in-' + id;
    await load(map);
    const art = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const background = s.children.getByName('map-art-background');
      const foreground = s.children.list.filter(c => c.name === 'map-art-foreground');
      return { key: background.texture.key, width: background.displayWidth, height: background.displayHeight,
        native: s.children.list.filter(c => c.name.startsWith('map-art-') || c.name.startsWith('interior-furniture-')).every(c => c.displayWidth === c.width && c.displayHeight === c.height),
        textures: Object.keys(s.textures.list).filter(k => k.startsWith('map-art-')),
        foreground: foreground.map(c => ({ width: c.displayWidth, depth: c.depth })),
        walkable: s.walkArea.contains(s.player.x, s.player.y),
        blocked: s.map.interior ? s.map.interior.furniture.every(f => !s.walkArea.contains(s.map.bounds.left + f.x, s.map.bounds.top + f.y - f.d / 2)) : !s.walkArea.contains(...(s.map.id === 'south-field' ? [1865.703125, 2095.84375] : [725, 795])) };
    })()`);
    assert.equal(art.key, 'map-art-' + id);
    assert.ok(art.textures.every(k => k === art.key || k.startsWith(art.key + '-foreground-')), id + ': 다른 맵 원화를 미리 읽지 않는다');
    assert.equal(art.walkable, true, id);
    assert.equal(art.blocked, true, id);
    assert.ok(art.width > 0 && art.height > 0, id);
    assert.equal(art.native, true, id);
    if (id === 'south-field' || id === 'reed-swamp') assert.equal(art.foreground.length, 0, '나무·바위는 배경 복사 대신 독립 소품으로 그린다');
    else {
      assert.ok(art.foreground.length >= 2, id);
      const back = await evaluate(`(async () => {
        const g = window.__game, s = g.scene.getScene('game'), spot = s.interactables.find(i => i.enter), exit = spot.enter;
        let t = performance.now();
        s.player.placeAt(spot.x, spot.y - 10);
        for (let i = 0; i < 3; i++) g.step(t += 16, 16);
        s.attackButton.pressed = true;
        for (let i = 0; i < 300; i++) {
          g.step(t += 16, 16);
          if (s.mapId === exit.to && s.sys.isActive() && s.minimap) return { map: s.mapId, expected: exit.to, walkable: s.walkArea.contains(s.player.x, s.player.y) };
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw Error('실내 출구 이동 실패');
      })()`);
      assert.equal(back.map, back.expected, id);
      assert.equal(back.walkable, true, id);
    }
  }
});

test('맵을 지정하지 않으면 처음 화면에서 시작하고, 시작하기를 누르면 화면이 스르르 바뀌어 시온의 집 앞에서 시작한다', async () => {
  // 앞 테스트가 남긴 진행 저장이 있으면 버튼이 이어하기로 바뀌므로, 저장을 비워 새 게임으로 연다.
  await evaluate('localStorage.clear()').catch(() => undefined);
  const search = '?test=' + ++navigation;
  await leaveTo(search);
  await until(() => evaluate(`location.search === ${JSON.stringify(search)} && !!window.__game?.scene.isActive('title')`));
  const before = await evaluate(`(() => {
    const g = window.__game, t = g.scene.getScene('title');
    return { game: g.scene.isActive('game'), start: t.startButton.text, settings: t.settingsButton.text };
  })()`);
  assert.deepEqual(before, { game: false, start: '시작하기', settings: '설정' });
  // 설정은 일시정지 메뉴의 설정 화면을 열고, 돌아가기로 닫힌다.
  const settings = await evaluate(`(() => {
    const t = window.__game.scene.getScene('title');
    t.menu.openSettings();
    const open = t.menu.isOpen, genre = t.menu.genre.visible && t.menu.genre.text;
    t.menu.back();
    return { open, genre, closed: !t.menu.isOpen && !t.menu.genre.visible };
  })()`);
  assert.deepEqual(settings, { open: true, genre: '장르 · 메트로배니아', closed: true });
  // 시작하기: 바로 넘어가지 않고 어두워진 뒤 게임이 시작된다.
  const fading = await evaluate(`(() => {
    const g = window.__game, t = g.scene.getScene('title');
    // 이 검사는 세계관 프롤로그를 이미 본 플레이어의 타이틀 → 게임 전환을 확인한다.
    __saves.setItem('untitled-rpg.prologue', 'seen');
    t.start(); t.start();
    return { fading: t.cameras.main.fadeEffect.isRunning, game: g.scene.isActive('game') };
  })()`);
  assert.deepEqual(fading, { fading: true, game: false });
  await until(() => evaluate(`!!window.__game.scene.getScene('game')?.damageNumbers && window.__game.scene.isActive('game')`));
  const after = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    __saves.removeItem('untitled-rpg.prologue');
    return { title: g.scene.isActive('title'), map: s.mapId, fadeIn: s.cameras.main.fadeEffect.isRunning || s.cameras.main.fadeEffect.progress > 0 };
  })()`);
  assert.equal(after.title, false);
  assert.equal(after.map, 'village-north');
  assert.equal(after.fadeIn, true);
  await evaluate('window.__game.loop.sleep()');
});

test('조작 설정은 선택 표시·미리보기·저장을 갱신하고, 화면 크기 변경·재진입·기본값 복원에도 일관된다', async () => {
  await load('village-north');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'), m=s.pauseMenu;
    m.openSettings();
    const count=s.children.list.length;
    const expected={buttonSize:'small',joystickSize:'large',justDodgeTiming:'strict',parryTiming:'lenient',bgmVolume:'low',sfxVolume:'off'};
    for(const row of m.rows) row.choices.find(c=>c.value===expected[row.key]).button.emit('pointerup');
    const selected=m.rows.every(r=>r.choices.filter(c=>c.button.text.startsWith('✓')).length===1 &&
      r.choices.find(c=>c.value===expected[r.key]).button.text.startsWith('✓'));
    const saved=JSON.parse(__saves.getItem('untitled-rpg.settings'));
    const preview=m.previewLabel.text;
    const bounds=[];
    for(const width of [960,1280,1728]) {
      m.layout(width);
      const genre = m.genre.getBounds();
      const genreFits = m.genre.visible && genre.left > m.resetButton.getBounds().right && genre.right < m.backButton.getBounds().left;
      bounds.push(genreFits && m.rows.every(r=>{
        const d=r.description.getBounds(), choices=r.choices.map(c=>c.button.getBounds());
        return d.right<choices[0].left && choices.every(b=>b.left>=0&&b.right<=width&&b.top>=0&&b.bottom<=720);
      }));
    }
    m.layout(s.scale.gameSize.width);
    for(let i=0;i<4;i++){m.back();m.openSettings();}
    const reused=s.children.list.length===count;
    const retained=m.rows.every(r=>r.choices.find(c=>c.value===expected[r.key]).button.text.startsWith('✓'));
    m.resetButton.emit('pointerup');
    const reset={...s.settings}, resetSaved=JSON.parse(__saves.getItem('untitled-rpg.settings'));
    const defaultSelected=m.rows.every(r=>r.choices.find(c=>c.value===reset[r.key]).button.text.startsWith('✓'));
    m.backButton.emit('pointerup');
    const closed=!m.isOpen;
    __saves.removeItem('untitled-rpg.settings');
    return {selected,saved,preview,bounds,reused,retained,reset,resetSaved,defaultSelected,closed};
  })()`);
  assert.equal(result.selected,true);
  assert.deepEqual(result.saved,{buttonSize:'small',joystickSize:'large',justDodgeTiming:'strict',parryTiming:'lenient',bgmVolume:'low',sfxVolume:'off'});
  assert.match(result.preview,/85%.*118%/);
  assert.match(result.preview,/회피 140ms · 패링 230ms/);
  assert.ok(result.bounds.every(Boolean));
  assert.equal(result.reused,true);
  assert.equal(result.retained,true);
  assert.deepEqual(result.reset,DEFAULT_SETTINGS);
  assert.deepEqual(result.resetSaved,result.reset);
  assert.equal(result.defaultSelected,true);
  assert.equal(result.closed,true);
});

test('몬스터 원화는 8방향 이동과 공격 단계를 표시하며 맵별로 필요한 시트만 읽는다', async () => {
  await load();
  const field = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), e = s.enemies[0], art = e.character.sprite;
    const directions = [[0,1],[-1,0],[1,0],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
    const frames = directions.map(([x,y]) => { art.play('slime-green-walk'); art.setMovement(x,y); art.advance(140); return art.list[0].frame.name; });
    art.showAttack(100,480,110,220); const ready=art.list[0].frame.name;
    art.showAttack(300,480,110,220); const windup=art.list[0].frame.name;
    art.showAttack(500,480,110,220); const strike=art.list[0].frame.name;
    art.showAttack(620,480,110,220); const recover=art.list[0].frame.name;
    return { kinds:s.enemies.map(e=>e.kind), frames, ready,windup,strike,recover,
      textures:Object.keys(s.textures.list).filter(k=>k.startsWith('monster-')) };
  })()`);
  assert.deepEqual(new Set(field.kinds), new Set(['slime', 'waterdrop-mushroom']));
  assert.equal(new Set(field.frames).size, 8);
  assert.ok(field.ready.endsWith('-0') && field.windup.endsWith('-1') && field.strike.endsWith('-2') && field.recover.endsWith('-3'));
  assert.equal(field.textures.some(k => k.includes('iron-scale-lizard')), false);
  await load('west-forest');
  const kinds = await evaluate(`window.__game.scene.getScene('game').enemies.map(e=>e.kind)`);
  assert.deepEqual(new Set(kinds), new Set(['waterdrop-mushroom', 'iron-scale-lizard']));
});

test('버섯 물방울은 준비 뒤 발사하고 경로에서 한 번만 맞으며 중단·사망·벽으로 취소된다', async () => {
  await load('west-forest');
  const r = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'), p=s.player, e=s.enemies.find(e=>e.kind==='waterdrop-mushroom');
    e.character.placeAt(900,700); p.revive(1150,700); p.invulnerableUntil=0;
    e.beginWindup(0,250,0);
    e.update(759,.016,p,s.walkArea,s.nav,s.onEnemyStrike); const before=e.projectiles.length>0;
    s.now=760; e.update(760,.001,p,s.walkArea,s.nav,s.onEnemyStrike); const launched=e.projectiles.length>0;
    const hp=p.hp;
    for(let time=810;time<=1500;time+=50){s.now=time;e.update(time,.05,p,s.walkArea,s.nav,s.onEnemyStrike);}
    const damage=hp-p.hp, consumed=!e.projectiles.length;
    e.beginWindup(2000,250,0);e.interrupt(2100);e.update(2800,.05,p,s.walkArea,s.nav,s.onEnemyStrike);const interrupted=!e.projectiles.length;
    e.fireProjectile(3000);e.kill();const dead=!e.projectiles.length;
    // 벽(돌) 너머의 플레이어를 향해 쏜다. 맵이 넓어져도 같은 돌을 사이에 두도록 좌표를 맵 배율로 옮긴다.
    e.respawn(${mapLength(1100)},${mapLength(1020)});e.aim={x:1,y:0};e.fireProjectile(4000);p.revive(${mapLength(1450)},${mapLength(1020)});
    const hpWall=p.hp;for(let time=4050;time<=4800;time+=50){s.now=time;e.updateProjectile(time,.05,p,s.walkArea,s.onEnemyStrike);}
    // 맞은 피해는 몬스터 레벨에 맞춘 공격력에 방어력을 적용한 값이다.
    const expected=Math.max(1,Math.round(e.stats.damage*s.derived.damageTaken));
    return {before,launched,damage:damage===expected,consumed,interrupted,dead,wall:!e.projectiles.length&&p.hp===hpWall};
  })()`);
  assert.deepEqual(r, { before:false, launched:true, damage:true, consumed:true, interrupted:true, dead:true, wall:true });
});

test('도마뱀은 준비 중 멈추고 잠근 방향으로 돌진하며 한 번만 명중하고 옆으로 피하면 빗나간다', async () => {
  await load('west-forest');
  const r = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),p=s.player,e=s.enemies.find(e=>e.kind==='iron-scale-lizard');
    const run=(evade)=>{
      e.respawn(900,700);p.revive(1100,700);p.invulnerableUntil=0;e.beginWindup(0,200,0);const w=e.windupMs;
      e.update(w-1,.05,p,s.walkArea,s.nav,s.onEnemyStrike);const still=e.character.x===900;
      if(evade)p.placeAt(1100,850);const hp=p.hp;
      for(let t=w;t<=w+600;t+=40){s.now=t;e.update(t,.04,p,s.walkArea,s.nav,s.onEnemyStrike);}
      return {still,moved:e.character.x>1100,damage:hp-p.hp,y:e.character.y,expected:Math.max(1,Math.round(e.stats.damage*s.derived.damageTaken))};
    };
    const hit=run(false),miss=run(true);
    e.respawn(900,700);e.beginWindup(0,200,0);e.interrupt(700);e.update(1000,.05,p,s.walkArea,s.nav,s.onEnemyStrike);
    return {hit,miss,interrupted:e.character.x===900};
  })()`);
  assert.equal(r.hit.still,true);assert.equal(r.hit.moved,true);assert.equal(r.hit.damage,r.hit.expected); // 레벨에 맞춘 공격력에서 낡은 수련복(DEF +1)만큼 줄어든다
  assert.equal(r.miss.damage,0);assert.equal(r.miss.y,700);assert.equal(r.interrupted,true);
});

test('일시정지에서 정보와 가방을 터치로 열고, 다음 가방 페이지를 확인한 뒤 일시정지로 돌아간다', async () => {
  await load('village-north');
  const before = await evaluate(`(async () => {
    const { GEAR_IDS } = await import('/src/items/equipment.ts');
    const { ITEM_IDS } = await import('/src/items/inventory.ts');
    const s = window.__game.scene.getScene('game');
    s.inventory.items = Object.fromEntries(ITEM_IDS.map(id => [id, 1]));
    s.character.gear.bag = Object.fromEntries(GEAR_IDS.map(id => [id, 1]));
    s.openPause();
    return s.now;
  })()`);
  const tap = async selector => {
    const at = await evaluate(`(() => {
      const g = window.__game, s = g.scene.getScene('game'), box = s.${selector}.getBounds();
      const canvas = g.canvas.getBoundingClientRect(), size = g.scale.gameSize;
      return { x: canvas.left + (box.left + 8) * canvas.width / size.width,
        y: canvas.top + box.centerY * canvas.height / size.height };
    })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
      await evaluate('window.__game.step(performance.now(), 16)');
    }
  };
  await tap('pauseMenu.characterButton');
  assert.equal(await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    return s.characterPanel.currentTab === 'status' && s.characterPanel.isOpen && !s.pauseMenu.isOpen;
  })()`), true);
  await tap('characterPanel.tabs.equip');
  await tap('characterPanel.slots[3].hit');
  assert.equal(await evaluate(`window.__game.scene.getScene('game').characterPanel.selectedSlot`), 'hands');
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key: 'i', code: 'KeyI', windowsVirtualKeyCode: 73 });
    await evaluate('window.__game.step(performance.now(), 16)');
  }
  assert.equal(await evaluate(`window.__game.scene.getScene('game').characterPanel.currentTab`), 'items');
  await tap('characterPanel.closeButton');
  await tap('pauseMenu.bagButton');
  await tap('characterPanel.next');
  const page = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), panel = s.characterPanel;
    // 둘째 쪽에는 첫 쪽에 다 못 넣은 나머지(아이템·장비 전체 - 한 쪽 칸 수)가 나온다
    const total = Object.keys(s.inventory.items).length + Object.keys(s.character.gear.bag).length;
    const per = panel.cells.length;
    return { page: panel.pageLabel.text, entries: panel.cells.filter(c => c.shown).length, rest: Math.min(per, total - per),
      pages: Math.ceil(total / per), frozen: s.now === ${before} };
  })()`);
  assert.equal(page.page, `2 / ${page.pages}`);
  assert.equal(page.frozen, true);
  assert.ok(page.entries > 0 && page.entries === page.rest, JSON.stringify(page));
  await tap('characterPanel.cellNames[0]');
  assert.ok(await evaluate(`window.__game.scene.getScene('game').characterPanel.selectedEntry`));
  await evaluate(`window.__game.scene.getScene('game').onBackButton()`);
  assert.equal(await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    return s.pauseMenu.isOpen && !s.characterPanel.isOpen;
  })()`), true);
  await tap('pauseMenu.resumeButton');
  assert.equal(await evaluate(`window.__game.scene.getScene('game').pauseMenu.isOpen`), false);
});

test('새 몬스터도 실제 검날에 맞아 쓰러지고 종류별 경험치를 주며 버섯 물방울은 일시정지 중 멈춘다', async () => {
  await load('south-field');
  const kills=[];
  for(const [map,kind] of [['south-field','slime'],['west-forest','waterdrop-mushroom'],['west-forest','iron-scale-lizard'],['east-pass','fog-crow']]) {
    // 레벨 1로 시작해야 경험치가 줄지 않는다(앞선 테스트가 남긴 레벨을 지운다).
    await evaluate(`__saves.removeItem('untitled-rpg.save'); true`);
    await load(map);
    kills.push(await evaluate(`(() => {
      const s=window.__game.scene.getScene('game'),p=s.player,e=s.enemies.find(e=>e.kind==='${kind}');
      for(const other of s.enemies) { other.character.placeAt(200,1400);other.state='recover';other.timer=1e12; }
      const y=e.kind==='fog-crow'?1200:700;p.revive(1000,y);e.character.revive(1110,y);e.character.hp=1;
      s.wantsAttack=()=>false;s.now=0;s.nextAttackAt=0;s.comboStage=0;
      let xp=0;s.gainXp=(amount)=>{xp+=amount;};
      s.startAttack(0,1,0);
      for(let i=0;i<50;i++)s.update(0,16);
      return {kind:e.kind,dead:e.state==='dead',xp:xp===e.stats.xp&&xp>0,level:e.level>=1};
    })()`));
  }
  // 레벨 1 주인공은 경험치 감소 없이 몬스터 레벨에 맞춘 경험치를 다 받는다.
  assert.deepEqual(kills,[{kind:'slime',dead:true,xp:true,level:true},{kind:'waterdrop-mushroom',dead:true,xp:true,level:true},{kind:'iron-scale-lizard',dead:true,xp:true,level:true},{kind:'fog-crow',dead:true,xp:true,level:true}]);
  await load('west-forest');
  const paused=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),e=s.enemies.find(e=>e.kind==='waterdrop-mushroom');
    e.character.placeAt(900,700);s.player.placeAt(1200,700);e.fireProjectile(s.now);
    const x=e.projectiles[0].x,now=s.now;s.openPause();
    for(let i=0;i<20;i++)s.update(0,50);
    return s.now===now&&e.projectiles[0].x===x;
  })()`);
  assert.equal(paused,true);
});

test('캐릭터 창: 포인트로 능력치를 올리고, 도란에게 장비를 사서 끼면 전투 수치가 바뀌며, 다시 켜도 남는다', async () => {
  await load('village');
  await evaluate(`__saves.setItem('untitled-rpg.save', JSON.stringify({ version: 1, level: 3, xp: 0 }));
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 500, items: {} }));
    __saves.removeItem('untitled-rpg.character'); __saves.removeItem('untitled-rpg.quests');`);
  await load('in-smithy');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const before = { damage: s.stats.damageMax, maxHp: s.player.maxHp, points: s.characterView().pointsLeft, critChance: s.derived.critChance, critDamage: s.derived.critDamage };
    // 정보 버튼으로 상태 탭을 열면 게임이 멈춘다.
    s.characterButton.pressed = true;
    g.step(t += 16, 16);
    const opened = s.characterPanel.isOpen && s.characterPanel.currentTab === 'status';
    const panelCounts = { stats: s.characterPanel.statRows.length, metrics: s.characterPanel.metrics.length };
    const clock = s.now; g.step(t += 16, 16);
    const frozen = s.now === clock;
    s.allocateStat('vit'); s.allocateStat('vit');
    const vit = { maxHp: s.player.maxHp, points: s.characterView().pointsLeft };
    s.characterPanel.close();
    // 도란과 평소 대화를 마치면 대장간이 열린다.
    const doran = s.npcs.find(n => n.def.id === 'doran');
    // 처음에는 도란이 서브 퀘스트를 권한다. '나중에'를 고르면 평소 대화처럼 대장간이 열린다.
    s.openDialogue(doran.spot);
    while (s.dialogue.isOpen) s.dialogue.advance();
    if (s.storyChoice.isOpen) s.storyChoice.cancel();
    const smithy = s.characterPanel.isOpen && s.characterPanel.mode === 'smithy' && s.characterPanel.currentShopTab === 'enhance';
    // 도란의 대장간에서 장갑 칸을 강화(+1)하고, 장신구 탭에서 네잎 부적을 사서 장신구 칸에 낀다.
    s.enhanceGearSlot('hands');
    s.characterPanel.switchShopTab('buy');
    s.tradeGear('clover-charm', 'buy');
    const gold = s.inventory.gold;
    s.characterPanel.close();
    s.openCharacterPanel('equip');
    s.characterPanel.selectSlot('accessory1');
    s.characterPanel.selectCell(0);
    s.characterPanel.primary();
    const hands = s.character.gear.enhance.hands;
    const equipped = s.character.gear.equipped.accessory1;
    s.characterPanel.close();
    return { before, opened, panelCounts, frozen, vit, smithy, gold, hands, equipped, damage: s.stats.damageMax, critChance: s.derived.critChance, critDamage: s.derived.critDamage };
  })()`);
  assert.equal(result.opened, true);
  // 민첩 확률 회피를 없애며 '회피 확률' 줄도 뺐다(9645ade): 공격력·체력·받는 피해·회피 재사용 대기·치명타 확률·치명타 피해 (마나 줄도 뺐다)
  assert.deepEqual(result.panelCounts, { stats: 4, metrics: 6 });
  assert.equal(result.frozen, true);
  assert.equal(result.before.points, 4);
  assert.deepEqual(result.vit, { maxHp: result.before.maxHp + 6, points: 2 });
  assert.equal(result.smithy, true, JSON.stringify(result));
  assert.equal(result.gold, 310);
  assert.equal(result.hands, 1);
  assert.equal(result.equipped, 'clover-charm');
  // 힘 1포인트는 공격력 +0.6이라 장갑 +1(힘 +1)만으로는 반올림한 공격력이 그대로일 수 있다.
  assert.ok(result.damage >= result.before.damage, JSON.stringify(result));
  assert.ok(result.critChance > result.before.critChance && result.critDamage > result.before.critDamage, JSON.stringify(result));
  // 다시 불러와도 분배·강화·장신구가 남는다.
  await load('in-smithy');
  const reloaded = await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    const r = { hands: s.character.gear.enhance.hands, accessory1: s.character.gear.equipped.accessory1, vit: s.character.alloc.vit };
    __saves.removeItem('untitled-rpg.character'); __saves.removeItem('untitled-rpg.save'); __saves.removeItem('untitled-rpg.inventory'); __saves.removeItem('untitled-rpg.quests');
    return r; })()`);
  assert.deepEqual(reloaded, { hands: 1, accessory1: 'clover-charm', vit: 2 });
});

test('막기는 누른 순간 잠깐만 막는 패링이다: 앞에서 온 공격은 피해가 없고 적이 휘청이며 반격이 열리고, 늦거나 뒤에서 오면 그대로 맞으며, 민첩이 높으면 피하기도 한다', async () => {
  await load('south-field');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.length > 0; })()`));
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player, e = s.enemies[0];
    let t = performance.now();
    const settle = () => { for (let i = 0; i < 60; i++) g.step(t += 16, 16); };
    const strike = (side) => {
      // 막기 판정은 주인공이 보는 쪽(위·아래 포함)으로 정한다. 이 검사는 옆을 보고 막는다.
      p.sprite.setAttackFacing(p.facing > 0 ? 'right' : 'left');
      e.character.placeAt(p.x + 80 * side * p.facing, p.y);
      e.character.facing = -side * p.facing;
      p.invulnerableUntil = 0; p.hp = p.maxHp;
      s.onEnemyStrike(e);
      return p.maxHp - p.hp;
    };
    const parry = () => { s.parryReadyAt = 0; s.blockButton.pressed = true; g.step(t += 16, 16); };
    parry();
    const blocking = s.blocking, shield = s.shield.visible;
    // 회피 대기 시간이 3초 남은 상태에서 정밀 패링하면 1초 줄어든다.
    s.dodgeReadyAt = s.now + 3000;
    const front = strike(1);
    const stunned = e.parryStunUntil > s.now, counter = s.counterUntil > s.now, again = s.now >= s.parryReadyAt;
    const dodgeLeft = s.dodgeReadyAt - s.now;
    settle(); parry();
    s.dodgeReadyAt = s.now + 400;
    const floorDamage = strike(1);
    const dodgeFloor = floorDamage === 0 ? s.dodgeReadyAt - s.now : NaN;
    s.dodgeReadyAt = 0;
    settle();
    const open = strike(1);
    settle(); parry();
    const back = strike(-1);
    settle(); parry(); settle();
    const late = strike(1);
    return { blocking, shield, front, stunned, counter, again, open, back, late, dodgeLeft, dodgeFloor };
  })()`);
  assert.equal(result.blocking, true);
  assert.equal(result.shield, true);
  assert.equal(result.front, 0, '패링하면 피해가 없다');
  assert.ok(result.open > 0, JSON.stringify(result));
  assert.equal(result.stunned, false, '일반 정밀 패링은 기절을 주지 않는다');
  assert.equal(result.counter, false, '일섬(counter)은 저스트 회피 전용이며 패링에서는 열리지 않는다');
  assert.equal(result.again, true, '패링에 성공하면 바로 다시 막을 수 있다');
  assert.ok(Math.abs(result.dodgeLeft - 2000) < 1, `패링하면 회피 대기 시간 1초 감소: ${result.dodgeLeft}`);
  assert.ok(result.dodgeFloor <= 0 && result.dodgeFloor > -1, `남은 시간이 1초보다 적으면 바로 회피할 수 있다: ${result.dodgeFloor}`);
  assert.equal(result.back, result.open, '뒤에서 온 공격은 막지 못한다');
  assert.equal(result.late, result.open, '판정 시간이 지나면 막지 못한다');
});

test('연타와 흡수: 추적자는 예비 동작 중 따라오며 2연타를 하고, 둘 다 정밀 패링하면 연타가 이어지다 파훼되며, 3단은 시간으로 사라지지 않고 속성(7단 전용)을 쓰지 않으며 불완전 막기에 깨진다', async () => {
  await load('south-field&monsters=corrosion-tracker');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.some(e => e.kind === 'corrosion-tracker'); })()`));
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const e = s.enemies.find(x => x.kind === 'corrosion-tracker');
    for (const other of s.enemies) if (other !== e) other.character.placeAt(other.character.x, other.character.y + 2000);
    s.enemies = [e];
    p.hp = p.maxHp;
    e.character.placeAt(p.x + 90, p.y);
    p.face(1);
    p.sprite.setAttackFacing('right');
    for (let i = 0; i < 300 && e.state !== 'windup'; i++) step();
    // 이번 묶음을 2연타로 정해 둔다.
    e.comboWindups = [320, 230]; e.chainTotal = 2; e.chainLeft = 1; e.comboIndex = 0; e.windupMs = 320;
    // 예비 동작 중 주인공이 물러서면 따라온다.
    const startX = e.character.x;
    p.placeAt(p.x - 60, p.y);
    step(8);
    const tracked = startX - e.character.x;
    const log = [];
    for (let i = 0; i < 400 && log.length < 2; i++) {
      if (e.state === 'windup' && e.attackStartedAt !== undefined) {
        const left = e.attackStartedAt + e.windupMs + e.stats.strikeMs - s.now;
        if (left < 70 && s.now >= s.parryReadyAt && !s.blocking) s.blockButton.pressed = true;
      }
      const dir = Math.sign(e.character.x - p.x) || 1;
      p.face(dir);
      p.sprite.setAttackFacing(dir > 0 ? 'right' : 'left');
      const before = s.parryChain.count;
      step();
      if (s.parryChain.count !== before) log.push({ state: e.state, pending: e.chainPending, tier: s.absorb.tier, element: s.absorb.element });
    }
    const stunLeft = e.parryStunUntil - s.now;
    const hpAfterParries = p.hp;
    const tierBefore = s.absorb.tier;
    // 파훼로 멀리 밀려난 적 앞으로 다가가 벤다.
    e.character.knockback.set(0, 0);
    e.character.placeAt(p.x + 80, p.y);
    const enemyHp = e.character.hp;
    p.face(1);
    s.attackBufferedUntil = s.now + 300; s.keyboardAttackPressed = true;
    let pools = 0;
    for (let i = 0; i < 40; i++) { step(); pools = Math.max(pools, s.allyPools.length); }
    const tierAfterHit = s.absorb.tier;
    const charged = s.absorb.charged;
    // 10초가 지나도 맞거나 불완전 막기를 하기 전까지는 단수가 그대로 유지된다.
    s.now += 10000;
    step(10);
    const tierAfterWait = s.absorb.tier;
    // 불완전 막기(일반 막기) 시 담아 둔 기운이 깨진다.
    e.character.placeAt(p.x + 80, p.y);
    p.face(1); p.sprite.setAttackFacing('right');
    s.parryReadyAt = 0; s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.now += 200;
    s.onEnemyStrike(e, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    const tierAfterImperfect = s.absorb.tier;
    return { tracked, log, stunLeft, hpAfterParries, maxHp: p.maxHp, tierBefore, tierAfterHit, tierAfterWait, tierAfterImperfect, charged, pools, damage: enemyHp - e.character.hp };
  })()`);
  // 예비 동작 중 따라붙기는 조준이 굳는 때(trackLockMs, 이 2연타에서는 약 96ms)까지만 한다. 예비 동작이 프레임의 어디서
  // 시작했는지에 따라 그 안에 드는 걸음이 5~6걸음(13.2~15.8px)으로 갈리므로, 따라오지 않을 때(0)와만 확실히 가른다.
  assert.ok(result.tracked > 10, `예비 동작 중 물러선 주인공을 따라온다: ${JSON.stringify(result)}`);
  assert.equal(result.log.length, 2, JSON.stringify(result));
  assert.equal(result.log[0].pending, true, '첫 타를 패링해도 연타가 이어진다');
  assert.equal(result.log[0].tier, 1);
  assert.equal(result.log[0].element, 'corrosion');
  assert.equal(result.log[1].tier, 3, '마지막 타까지 정밀 패링하면 파훼로 두 단 더');
  assert.ok(result.stunLeft > 1200, `파훼 경직: ${result.stunLeft}`);
  assert.equal(result.hpAfterParries, result.maxHp);
  assert.equal(result.tierBefore, 3);
  assert.equal(result.tierAfterHit, 3, '단수는 공격 후에도 유지된다');
  assert.equal(result.tierAfterWait, 3, '시간이 오래 지나도 피격 전까지 유지된다');
  assert.equal(result.tierAfterImperfect, 0, '불완전 막기를 하면 담아 둔 기운이 깨진다');
  // 속성(부식 웅덩이)은 7단에서만 칼에 실린다. 3단 칼질은 속성을 쓰지 않고 그대로 담아 둔다.
  assert.equal(result.charged, true, `3단에서는 속성을 쓰지 않는다: ${JSON.stringify(result)}`);
  assert.equal(result.pools, 0, '3단 칼질은 부식 웅덩이를 남기지 않는다');
  assert.ok(result.damage > 0);
});

test('원거리 공격 패링은 온 방향으로 그대로 되돌려 보내 사수를 맞히고, 근접 패링 시 조이스틱을 기울여도 흘리기가 발동하지 않는다', async () => {
  await load('south-field&monsters=waterdrop-mushroom');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.some(e => e.kind === 'waterdrop-mushroom'); })()`));
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const [shooter, bystander] = s.enemies.filter(x => x.kind === 'waterdrop-mushroom');
    s.enemies = bystander ? [shooter, bystander] : [shooter];
    // 곁의 버섯은 흘린 공격이 튀는지만 본다. 스스로 물방울을 쏘면 패링 순간에 옆에서 맞을 수 있어 움직이지 않게 한다.
    if (bystander) bystander.update = () => {};
    p.revive(1000, 650); p.invulnerableUntil = 0;
    shooter.character.revive(1260, 650); shooter.state = 'wander';
    if (bystander) { bystander.character.revive(1020, 730); bystander.state = 'wander'; }
    p.face(1); p.sprite.setAttackFacing('right');
    s.parryReadyAt = 0; s.blockButton.pressed = true; step();
    s.onEnemyStrike(shooter, { fromX: p.x + 40, fromY: p.y, toX: p.x, toY: p.y, radiusX: 30, radiusY: 30, dx: -1, dy: 0, melee: false });
    const launched = s.reflectedShots.length;
    const shotDx = s.reflectedShots[0]?.dx ?? 0;
    const beforeHp = shooter.character.hp;
    step(45);
    const damage = beforeHp - shooter.character.hp;
    // 근접 패링 시 조이스틱을 아래로 기울여도 흘리기(주변 적 타격)가 발동하지 않는다.
    const bystanderBefore = bystander ? bystander.character.hp : 0;
    if (bystander) {
      s.blockButton.isDown = false; step(10);
      p.invulnerableUntil = 0;
      shooter.character.revive(p.x + 80, p.y); shooter.state = 'wander';
      bystander.character.revive(p.x + 20, p.y + 80); bystander.state = 'wander';
      p.face(1); p.sprite.setAttackFacing('right');
      s.parryReadyAt = 0; s.blockButton.pressed = true; step();
      s.joystick.vector.set(0, 1);
      s.onEnemyStrike(shooter, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
      s.joystick.vector.set(0, 0);
    }
    const bystanderDamage = bystander ? bystanderBefore - bystander.character.hp : 0;
    return { launched, shotDx, damage, bystanderDamage, heroLoss: p.maxHp - p.hp };
  })()`);
  assert.equal(result.heroLoss, 0);
  assert.equal(result.launched, 1, '원거리 패링 시 반사탄이 생성된다');
  assert.ok(result.shotDx > 0.9, '공격이 온 방향(+x)으로 곧장 반사된다');
  assert.ok(result.damage > 0, `반사탄이 원래 사수를 맞힌다: ${JSON.stringify(result)}`);
  assert.equal(result.bystanderDamage, 0, '흘리기 제거로 조이스틱을 기울여도 주변 적에게 튀지 않는다');
});

test('정예의 돌진은 정밀 패링해도 멈추지 않고 원래 가려던 자리까지 지나가고(일반 패링 기절 없음), 보통 돌진(도마뱀)은 앞에서 멈춘다', async () => {
  const charge = async (kind) => {
    await load('south-field&monsters=' + kind);
    await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.some(e => e.kind === ${JSON.stringify(kind)}); })()`));
    return evaluate(`(() => {
      const g = window.__game, s = g.scene.getScene('game'), p = s.player;
      let t = performance.now();
      const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
      const e = s.enemies.find(x => x.kind === ${JSON.stringify(kind)});
      for (const other of s.enemies) if (other !== e) other.character.placeAt(other.character.x, other.character.y + 2000);
      s.enemies = [e];
      p.hp = p.maxHp;
      e.character.placeAt(p.x + 200, p.y);
      p.face(1); p.sprite.setAttackFacing('right');
      for (let i = 0; i < 300 && e.state !== 'windup'; i++) step();
      e.comboWindups = [e.windupMs]; e.chainTotal = 1; e.chainLeft = 0; e.comboIndex = 0;
      const startX = e.character.x;
      let parried = false;
      for (let i = 0; i < 200 && e.state === 'windup'; i++) {
        // 돌진은 몸이 주인공에게 닿기 조금 전에 막는다.
        if (!parried && e.chargingNow(s.now) && e.character.x - p.x < 150) { s.parryReadyAt = 0; s.blockButton.pressed = true; parried = true; }
        step();
      }
      return { startX, endX: e.character.x, heroX: p.x, state: e.state, stunned: e.parryStunUntil > s.now, chain: s.parryChain.count, hp: p.maxHp - p.hp, elite: e.elite };
    })()`);
  };
  const elite = await charge('corrosion-executioner');
  assert.equal(elite.elite, true);
  assert.equal(elite.hp, 0, JSON.stringify(elite));
  assert.equal(elite.chain, 1, '정밀 패링');
  assert.ok(elite.endX < elite.heroX - 20, `주인공을 지나쳐 간다: ${JSON.stringify(elite)}`);
  assert.equal(elite.state, 'recover', '지나간 뒤 회복 상태로 전환');
  assert.equal(elite.stunned, false, '단타 일반 정밀 패링은 기절을 주지 않는다');
  const lizard = await charge('iron-scale-lizard');
  assert.equal(lizard.elite, false);
  assert.equal(lizard.hp, 0, JSON.stringify(lizard));
  assert.ok(lizard.endX > lizard.heroX, `보통 돌진은 주인공 앞에서 멈춘다: ${JSON.stringify(lizard)}`);
});

test('패링마다 공명 구슬이 1/3씩 차고, 구슬 다섯 개가 다 차야 10초 동안 주는 피해 1.2배·받는 피해 80%가 되며, 끝나면 돌아온다', async () => {
  await load('south-field');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.length > 0; })()`));
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player, e = s.enemies[0];
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    __saves.removeItem('untitled-rpg.resonance'); s.resonanceCharge = 0; s.resonanceUntil = 0;
    // 앞선 시험의 약초 기운(보너스 최대 체력)이 남아 있으면 첫 피격 때 최대 체력이 바뀌어 피해를 잘못 잰다.
    s.herb = 0; p.setMaxHp(s.stats.maxHp, true);
    const hit = () => {
      p.sprite.setAttackFacing(p.facing > 0 ? 'right' : 'left');
      e.character.placeAt(p.x + 80 * p.facing, p.y); e.character.facing = -p.facing;
      p.invulnerableUntil = 0; p.hp = p.maxHp; s.onEnemyStrike(e); return p.maxHp - p.hp;
    };
    // 막기 한 번은 패링 한 번이다: 앞 패링의 히트스톱이 끝나야 다음 막기를 누를 수 있다(멈춘 동안 누른 입력은 처리되지 않는다).
    const parry = () => {
      for (let i = 0; i < 40 && s.hitStopLeft > 0; i++) step();
      s.parryReadyAt = 0; s.blockButton.pressed = true; step(); hit(); step(2);
    };
    // 구슬이 없으면 공명할 수 없다.
    s.resonanceButton.pressed = true; step();
    const noCharge = !s.resonating;
    parry();
    const third = s.resonanceCharge;
    for (let i = 0; i < 13; i++) parry();
    // 14번: 아직 하나가 모자라 쓸 수 없다.
    // 패링 직후의 히트스톱 동안 누른 입력은 다음 프레임까지 남으므로 충분히 진행해 처리되게 한다.
    s.resonanceButton.pressed = true; step(30);
    const notYet = !s.resonating && s.resonanceCharge === 14;
    parry();
    const one = s.resonanceCharge, saved = __saves.getItem('untitled-rpg.resonance');
    step(80);
    const normal = hit(); step(80);
    s.resonanceButton.pressed = true; step();
    const active = s.resonating, spent = s.resonanceCharge, aura = s.resonanceAura.visible;
    const reduced = hit(); step(80);
    const scale = s.resonanceDamage();
    // 10초가 지나면 끝난다.
    step(Math.ceil(10000 / 16) + 5);
    const ended = !s.resonating && !s.resonanceAura.visible && s.resonanceDamage() === 1;
    return { noCharge, notYet, third, one, saved, normal, reduced, expected: Math.max(1, Math.round(normal * 0.8)), active, spent, aura, scale, ended };
  })()`, 90000); // 10초 공명을 프레임 단위로 다 돌려 30초 기본 제한에 가깝다.
  assert.equal(result.noCharge, true);
  assert.equal(result.third, 1, '패링 한 번 = 구슬 1/3');
  assert.equal(result.notYet, true, '구슬 다섯 개가 다 차야 쓴다 ' + JSON.stringify(result));
  assert.equal(result.one, 15);
  assert.equal(result.saved, '15');
  assert.equal(result.active, true);
  assert.equal(result.spent, 0);
  assert.equal(result.aura, true);
  assert.equal(result.reduced, result.expected, JSON.stringify(result));
  assert.equal(result.scale, 1.2);
  assert.equal(result.ended, true);
});

test('새 게임 오프닝: 시온이 스스로 걸으며 마을 사람과 이야기하고, 조작·버튼은 막히며, 건너뛰면 화면 UI가 돌아오고 다시 나오지 않는다', async () => {
  await load('village-north');
  await evaluate(`__saves.removeItem('untitled-rpg.opening'); true`);
  const search = '?test=' + ++navigation + '&map=village-north&opening';
  await leaveTo(search);
  await until(() => evaluate(`location.search === ${JSON.stringify(search)} && !!window.__game?.scene.getScene('game')?.damageNumbers`));
  await evaluate('window.__game.loop.sleep()');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now();
    const playing = !!s.opening;
    const hudHidden = !s.hud.hpText.visible && !s.attackButton.text.visible;
    const start = { x: s.player.x, y: s.player.y };
    // 첫 자막과 첫 걸음까지 진행한다. 대화가 열리면 넘긴다.
    let talked = 0;
    for (let i = 0; i < 1200 && s.opening && s.opening.step < 15; i++) {
      if (s.dialogue.isOpen) { s.dialogue.advance(); s.dialogue.advance(); talked++; }
      // 플레이어 입력은 무시된다.
      s.joystick.vector.set(-1, 0); s.attackButton.pressed = true;
      g.step(t += 16, 16);
    }
    s.joystick.vector.set(0, 0);
    const walked = Math.hypot(s.player.x - start.x, s.player.y - start.y) > 300;
    const noAttack = !s.player.isAttacking;
    const serena = s.npcs.find(n => n.def.id === 'serena');
    // 건너뛰기
    s.opening.skip();
    for (let i = 0; i < 5; i++) g.step(t += 16, 16);
    return { playing, hudHidden, talked: talked > 3, walked, noAttack,
      ended: !s.opening, hudBack: s.hud.hpText.visible && s.attackButton.text.visible,
      seen: __saves.getItem('untitled-rpg.opening'), released: !serena.scripted, dialogue: s.dialogue.isOpen };
  })()`);
  assert.deepEqual(result, { playing: true, hudHidden: true, talked: true, walked: true, noAttack: true,
    ended: true, hudBack: true, seen: 'seen', released: true, dialogue: false });
  // 다시 열어도(같은 새 게임이라도) 한 번 본 오프닝은 나오지 않는다.
  await load('village-north');
  const again = await evaluate(`(() => { const s = window.__game.scene.getScene('game'); const r = !s.opening; __saves.removeItem('untitled-rpg.opening'); return r; })()`);
  assert.equal(again, true);
});

test('시온이 쓰러지면 누구에게 몇 번 얼마나 맞았는지 보여 주고, 확인하면 마지막으로 쉰 곳에서 체력을 채워 다시 시작한다', async () => {
  await load('south-field');
  await evaluate(`__saves.setItem('untitled-rpg.rest', JSON.stringify({ version: 1, point: 'inn' })); true`);
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const e = s.enemies[0], c = e.character;
    s.blocking = false;
    let hits = 0;
    while (p.alive && hits < 200) {
      c.placeAt(p.x - 60, p.y); c.facing = 1; p.invulnerableUntil = 0;
      if (s.onEnemyStrike(e)) hits++;
    }
    const dead = !p.alive;
    let opened = false;
    for (let i = 0; i < 400 && !opened; i++) { g.step(t += 16, 16); opened = s.deathPanel.isOpen; }
    const panel = s.deathPanel;
    const killer = panel.killer.text, row = panel.rows[0].map(x => x.text), total = panel.total[2].text, dest = panel.destination.text;
    // 창이 열려 있는 동안 게임은 멈춘다.
    const frozenAt = s.now; for (let i = 0; i < 10; i++) g.step(t += 16, 16);
    const frozen = s.now === frozenAt && !p.alive;
    window.__deathT = t;
    return { dead, opened, hits, killer, row, total, dest, frozen, name: e.stats.name, level: e.level, logTotal: s.damageLog.entries.reduce((n, x) => n + x.damage, 0),
      note: panel.note.text, afterglow: !!s.afterglowSave.afterglow };
  })()`);
  assert.equal(result.dead, true);
  assert.equal(result.opened, true);
  assert.ok(result.killer.includes(result.name) && result.killer.includes('Lv. ' + result.level), result.killer);
  assert.deepEqual(result.row, [result.name + '  Lv. ' + result.level, result.hits + '회', String(result.logTotal)]);
  assert.equal(result.total, String(result.logTotal));
  assert.ok(result.dest.includes('여관'), result.dest);
  assert.equal(result.frozen, true);
  // 전투 수련 전에는 잔광이 남지 않고, 그 사실을 창에 알려 준다.
  assert.equal(result.afterglow, false);
  assert.ok(result.note.includes('전투 수련'), result.note);
  // 확인(Enter와 같은 동작)을 누르면 여관에서 체력을 다 채워 다시 시작한다.
  const after = await evaluate(`(async () => {
    const g = window.__game; let t = window.__deathT;
    g.scene.getScene('game').deathPanel.confirm();
    for (let i = 0; i < 400; i++) {
      g.step(t += 16, 16); const s = g.scene.getScene('game');
      if (s.mapId === 'in-inn' && s.sys.isActive() && s.minimap && !s.traveling) break;
      await new Promise(r => setTimeout(r, 5));
    }
    const s = g.scene.getScene('game');
    const r = { map: s.mapId, alive: s.player.alive, full: s.player.hp === s.player.maxHp, open: !!s.deathPanel?.isOpen, log: s.damageLog.entries.length };
    __saves.removeItem('untitled-rpg.rest');
    return r;
  })()`);
  assert.deepEqual(after, { map: 'in-inn', alive: true, full: true, open: false, log: 0 });
});

test('잔광: 쓰러지면 골드·공명 전부가 그 자리에 남고 공명에 금이 가며(흡수 1단까지), 깨어남 연출 뒤 그 자리에 닿으면 되찾는다(빈 형상 없음)', { timeout: 120000 }, async () => {
  await load('south-field&companion=none');
  await evaluate(`(() => { __saves.setItem('untitled-rpg.rest', JSON.stringify({ version: 1, point: 'inn' })); __saves.removeItem('untitled-rpg.afterglow'); return true; })()`);
  const died = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    s.quests = { ...s.quests, 'vernel-resonance': { status: 'done', count: 1 } };
    s.saveQuests();
    s.inventory = { ...s.inventory, gold: 120 }; s.setResonanceCharge(9);
    const e = s.enemies[0], c = e.character;
    let hits = 0;
    while (p.alive && hits < 200) {
      c.placeAt(p.x - 60, p.y); c.facing = 1; p.invulnerableUntil = 0;
      if (s.onEnemyStrike(e)) hits++;
    }
    const at = { x: Math.round(p.x), y: Math.round(p.y) };
    let opened = false;
    for (let i = 0; i < 400 && !opened; i++) { g.step(t += 16, 16); opened = s.deathPanel.isOpen; }
    window.__t = t;
    const saved = JSON.parse(__saves.getItem('untitled-rpg.afterglow'));
    return { at, a: s.afterglowSave.afterglow, gold: s.inventory.gold, charge: s.resonanceCharge,
      glow: !!s.afterglowGlow, note: s.deathPanel.note.text, saved: saved.afterglow?.gold, deaths: saved.deaths };
  })()`);
  assert.deepEqual({ map: died.a.map, x: died.a.x, y: died.a.y, gold: died.a.gold, resonance: died.a.resonance },
    { map: 'south-field', x: died.at.x, y: died.at.y, gold: 120, resonance: 9 }, '쓰러진 자리에 골드·공명 전부');
  assert.equal(died.a.shade, undefined, '빈 형상 정보는 남기지 않는다');
  assert.equal(died.gold, 0);
  assert.equal(died.charge, 0);
  assert.equal(died.glow, true);
  assert.equal(died.saved, 120);
  assert.equal(died.deaths, 1);
  assert.ok(died.note.includes('골드 120') && died.note.includes('빛에 닿으면') && !died.note.includes('빈 형상'), died.note);

  // 확인: 여관에서 어둠 속 빛 한 점 연출로 깨어난다(그동안 게임은 멈춘다). 처음이니 꿈 혼잣말과 로제타의 물음.
  const woke = await evaluate(`(async () => {
    const g = window.__game; let t = window.__t;
    g.scene.getScene('game').deathPanel.confirm();
    let s;
    for (let i = 0; i < 400; i++) {
      g.step(t += 16, 16); s = g.scene.getScene('game');
      if (s.mapId === 'in-inn' && s.sys.isActive() && s.minimap && s.awakenStage) break;
      await new Promise(r => setTimeout(r, 5));
    }
    const staged = !!s.awakenStage, frozenAt = s.now;
    for (let i = 0; i < 60; i++) g.step(t += 16, 16);
    const frozen = s.now === frozenAt;
    for (let i = 0; i < 200 && s.awakenStage; i++) g.step(t += 16, 16);
    const speakers = s.dialogue.isOpen ? s.dialogue.lines.map(l => l.speaker) : [];
    const first = s.dialogue.isOpen ? s.dialogue.lines[0].text : '';
    while (s.dialogue.isOpen) s.dialogue.advance();
    // 금 간 공명: 정밀 패링으로 담는 힘은 1단까지
    s.absorb = { tier: 0, element: 'force', charged: false };
    s.gainAbsorb({ kind: 'slime' }, 3);
    const cappedTier = s.absorb.tier;
    s.absorb = { tier: 0, element: 'force', charged: false };
    window.__t = t;
    return { map: s.mapId, staged, frozen, speakers, first, cracked: !!s.afterglowSave.afterglow, cappedTier, charge: s.resonanceCharge };
  })()`);
  assert.equal(woke.map, 'in-inn');
  assert.equal(woke.staged, true, '깨어남 연출');
  assert.equal(woke.frozen, true, '연출 동안 게임 시계는 멈춘다');
  assert.equal(woke.speakers[0], '시온');
  assert.match(woke.first, /빛 하나/);
  assert.ok(woke.speakers.includes('로제타'), woke.speakers.join(','));
  assert.equal(woke.cracked, true);
  assert.equal(woke.cappedTier, 1, '금 간 동안 흡수는 1단까지');

  // 남쪽 들판으로 돌아간다: 잔광 곁에 아무것도 새로 나타나지 않고, 다른 적을 정밀 패링해도 공명은 차지 않는다. 빛에 닿으면 되찾는다.
  const back = await evaluate(`(async () => {
    const g = window.__game; let t = window.__t;
    let s = g.scene.getScene('game');
    const a = s.afterglowSave.afterglow;
    s.scene.restart({ map: 'south-field', at: { x: a.x + 300, y: a.y } }); g.step(t += 16, 16);
    for (let i = 0; i < 300; i++) {
      s = g.scene.getScene('game');
      if (s.mapId === 'south-field' && s.sys.isActive() && s.minimap && !s.traveling) break;
      await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16);
    }
    const p = s.player;
    const enemiesBefore = s.enemies.length;
    for (let i = 0; i < 30; i++) g.step(t += 16, 16);
    const noNewEnemy = s.enemies.length === enemiesBefore && s.enemies.length === s.map.enemies.length;
    const glows = s.collectMinimap().glows.length;
    const stillThere = !!s.afterglowSave.afterglow;
    const parry = (enemy) => {
      const c = enemy.character;
      c.placeAt(p.x + 80, p.y); c.knockback.set(0, 0);
      p.invulnerableUntil = 0; p.face(1); p.sprite.setAttackFacing('right');
      enemy.state = 'windup';
      s.blocking = true; s.parryReadyAt = 0; s.parryStartedAt = s.now; s.parryUntil = s.now + 300;
      s.onEnemyStrike(enemy, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
      s.hitStopLeft = 0;
    };
    const other = s.enemies.find(e => e.character.alive);
    for (const e of s.enemies) if (e !== other) e.character.placeAt(p.x - 1500, p.y);
    s.absorb = { tier: 0, element: 'force', charged: false };
    parry(other); for (let i = 0; i < 20; i++) g.step(t += 16, 16);
    parry(other);
    const crackedParry = { charge: s.resonanceCharge, tier: s.absorb.tier };
    other.character.placeAt(p.x - 1500, p.y);
    // 쓰러진 자리로 걸어가 빛에 닿는다
    p.placeAt(a.x + 20, a.y); g.step(t += 16, 16);
    const r = { noNewEnemy, glows, stillThere, crackedParry, reclaimed: !s.afterglowSave.afterglow,
      gold: s.inventory.gold, charge: s.resonanceCharge, glow: !!s.afterglowGlow, savedAfterglow: JSON.parse(__saves.getItem('untitled-rpg.afterglow')).afterglow };
    __saves.removeItem('untitled-rpg.afterglow'); __saves.removeItem('untitled-rpg.rest'); __saves.removeItem('untitled-rpg.quests');
    return r;
  })()`);
  assert.equal(back.noNewEnemy, true, '잔광 곁에 몬스터(빈 형상)가 새로 나타나지 않는다');
  assert.equal(back.glows, 1, '미니맵에 잔광이 보인다');
  assert.equal(back.stillThere, true, '닿기 전에는 그대로 남아 있다');
  assert.deepEqual(back.crackedParry, { charge: 0, tier: 1 }, '금 간 동안 패링해도 공명은 차지 않고 흡수는 1단까지');
  assert.equal(back.reclaimed, true, '빛에 닿으면 되찾는다');
  assert.equal(back.gold, 120);
  assert.equal(back.charge, 9);
  assert.equal(back.glow, false);
  assert.equal(back.savedAfterglow, undefined);
});

test('잔광: 되찾기 전에 또 쓰러지면 앞의 잔광은 사라지고 새 잔광만 남는다', async () => {
  await load('south-field&companion=none');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    s.quests = { ...s.quests, 'vernel-resonance': { status: 'done', count: 1 } };
    const die = (gold) => { p.revive(p.x, p.y); s.inventory = { ...s.inventory, gold }; p.hurt(p.maxHp); s.onPlayerDeath(); };
    die(50);
    p.placeAt(p.x + 200, p.y);
    die(30);
    const note = s.afterglowNote, a = s.afterglowSave.afterglow, deaths = s.afterglowSave.deaths;
    p.revive(a.x + 300, a.y); s.playerRespawnAt = undefined; s.deathMessage?.destroy(); s.deathMessage = undefined;
    for (let i = 0; i < 4; i++) g.step(t += 16, 16);
    const before = !!s.afterglowSave.afterglow;
    p.placeAt(a.x, a.y); g.step(t += 16, 16);
    const r = { note, gold: a.gold, deaths, before, reclaimed: !s.afterglowSave.afterglow, wallet: s.inventory.gold };
    __saves.removeItem('untitled-rpg.afterglow'); __saves.removeItem('untitled-rpg.quests');
    return r;
  })()`);
  assert.ok(result.note.includes('골드 50') && result.note.includes('삼켜졌다'), result.note);
  assert.equal(result.gold, 30);
  assert.equal(result.deaths, 2);
  assert.equal(result.before, true);
  assert.equal(result.reclaimed, true);
  assert.equal(result.wallet, 30, '앞의 잔광(50)은 사라졌다');
});

test('잔광: 보스전에서 쓰러지면 잔광은 결계 정중앙에 남고, 다시 열린 결계의 정중앙으로 옮겨지며, 보스가 내려앉은 뒤 싸우면서 되찾는다', { timeout: 120000 }, async () => {
  await load('village-north&companion=none');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'vernel-resonance': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 6, step: 4 } };
    __saves.setItem('untitled-rpg.festival', 'seen'); __saves.removeItem('untitled-rpg.afterglow'); s.saveQuests(); return true; })()`);
  await load('village-north&companion=none');
  const result = await evaluate(`(async () => {
    const g = window.__game; let s = g.scene.getScene('game'); let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const waitBoss = () => { for (let i = 0; i < 400 && !s.boss; i++) step(); return !!s.boss; };
    const near = (a, b, r = 60) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
    const first = waitBoss();
    const arena1 = { ...s.arena };
    // 결계 안에서 보스에게 쓰러진다 → 잔광은 결계 정중앙
    const p = s.player;
    p.hurt(p.maxHp); s.onPlayerDeath();
    const a1 = { ...s.afterglowSave.afterglow };
    const atCenter1 = near(a1, arena1);
    // 남쪽 길에서 다시 들어온다
    const arrive = { x: 1700, y: 2050 };
    s.scene.restart({ map: 'village-north', at: arrive }); step();
    for (let i = 0; i < 300; i++) {
      s = g.scene.getScene('game');
      if (s.sys.isActive() && s.minimap && !s.traveling && s.player && near(s.player, arrive, 10)) break;
      await new Promise(r => setTimeout(r, 10)); step();
    }
    // 남쪽 길에서 다시 들어왔을 때는 바로 결계에 갇히지 않고 접근 대기 상태가 되며, 북쪽 보스 길목에 다가가면 결계가 열리고 잔광이 새 결계 정중앙으로 옮겨진다
    const awaitingBeforeApproach = s.bossAwaitingApproach && !s.arena;
    s.player.placeAt(arena1.x, arena1.y + 280);
    for (let i = 0; i < 15 && !s.arena; i++) step();
    const arena2 = { ...s.arena };
    const a2 = { ...s.afterglowSave.afterglow };
    const moved = near(a2, arena2) && !!s.afterglowGlow;
    const saved = JSON.parse(__saves.getItem('untitled-rpg.afterglow')).afterglow;
    // 경고 동안에는 정중앙에 서도 줍지 못한다
    s.player.placeAt(a2.x, a2.y); step(2);
    const blockedDuringWarning = !!s.afterglowSave.afterglow && s.bossWarningEnd !== undefined;
    const again = waitBoss();
    // 보스가 내려앉은 뒤 정중앙으로 가면 되찾는다 (보스는 그대로 싸운다)
    s.player.placeAt(a2.x, a2.y); step(2);
    const reclaimed = !s.afterglowSave.afterglow;
    const bossAlive = !!s.boss && s.boss.character.alive;
    const r = { first, atCenter1, moved, savedMoved: near(saved, arena2), blockedDuringWarning, again, reclaimed, bossAlive,
      quest: { ...s.quests['village-raid'] }, charge: s.resonanceCharge };
    __saves.removeItem('untitled-rpg.afterglow'); __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.festival');
    return r;
  })()`, 100000);
  assert.equal(result.first, true);
  assert.equal(result.atCenter1, true, '결계 안에서 쓰러지면 잔광은 결계 정중앙');
  assert.equal(result.moved, true, '새 결계가 열리면 그 정중앙으로 옮겨진다');
  assert.equal(result.savedMoved, true, '옮긴 자리를 저장한다');
  assert.equal(result.blockedDuringWarning, true, '보스 등장 경고 동안에는 줍지 못한다');
  assert.equal(result.again, true, '다시 오면 보스가 다시 나타난다');
  assert.equal(result.reclaimed, true, '보스가 내려앉은 뒤 정중앙에 닿으면 되찾는다');
  assert.equal(result.bossAlive, true, '되찾아도 보스전은 그대로');
  assert.deepEqual({ status: result.quest.status, step: result.quest.step, count: result.quest.count }, { status: 'active', step: 4, count: 6 });
});

test('패링: 따라붙은 추적자가 몸이 겹칠 만큼 가까우면 조준이 위아래로 돌아가도 정면 공격으로 받아낸다', async () => {
  await load('village-north&companion=none');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 0, step: 4 } };
    __saves.setItem('untitled-rpg.festival', 'seen'); s.saveQuests(); return true; })()`);
  await load('village-north&companion=none');
  const out = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const e = s.enemies.find(e => e.kind === 'corrosion-tracker');
    for (const o of s.enemies) if (o !== e) o.character.placeAt(p.x - 1500, p.y);
    const run = (ox, oy) => {
      p.revive(1300, 1500); p.face(1); p.sprite.setAttackFacing('right');
      e.character.revive(p.x + ox, p.y + oy);
      e.beginWindup(s.now, p.x - e.character.x, p.y - e.character.y);
      const aim = e.aimVector, before = p.hp;
      s.absorb = { tier: 0, element: 'force', charged: false };
      s.blocking = true; s.parryReadyAt = 0; s.parryStartedAt = s.now; s.parryUntil = s.now + 300; p.invulnerableUntil = 0;
      s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: e.character.x + aim.x * 40, toY: e.character.y + aim.y * 40,
        radiusX: 70, radiusY: 45, dx: aim.x, dy: aim.y, melee: true });
      const r = { ox, oy, aimY: aim.y, parried: s.absorb.tier > 0, hurt: p.hp < before };
      s.hitStopLeft = 0; s.parryGraceUntil = 0;
      return r;
    };
    const close = [[8, 35], [0, 25], [-10, 20]].map(([x, y]) => run(x, y));
    // 겹치지 않은 채 옆(아래)에서 온 공격은 여전히 막지 못한다
    const side = run(0, 120);
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.festival');
    return { close, side };
  })()`);
  for (const r of out.close) {
    assert.ok(Math.abs(r.aimY) > 0.8, '겹치면 조준이 위아래로 돈다: ' + JSON.stringify(r));
    assert.deepEqual({ parried: r.parried, hurt: r.hurt }, { parried: true, hurt: false }, JSON.stringify(r));
  }
  assert.equal(out.side.parried, false, '겹치지 않은 옆 공격은 막지 못한다');
});

test('몸 간격: 따라붙는 추적자와 시온의 공격 전진은 서로 몸이 겹치기 직전에 멈춘다', async () => {
  await load('village-north&companion=none');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 0, step: 4 } };
    __saves.setItem('untitled-rpg.festival', 'seen'); s.saveQuests(); return true; })()`);
  await load('village-north&companion=none');
  const out = await evaluate(`(async () => {
    const { spacingNorm } = await import('/src/combat/spacing.ts');
    const s = window.__game.scene.getScene('game'), p = s.player;
    const e = s.enemies.find(e => e.kind === 'corrosion-tracker');
    for (const o of s.enemies) if (o !== e) o.character.placeAt(p.x - 1500, p.y);
    const c = e.character;
    // 1) 추적자: 시온 바로 앞에서 예비 동작부터 타격 끝까지 따라붙고 전진 스텝을 해도 간격 안으로 들어오지 않는다
    p.revive(1300, 1500); s.now = 10000;
    c.revive(p.x + 90, p.y + 10);
    e.beginWindup(s.now, p.x - c.x, p.y - c.y);
    let minTracker = Infinity;
    for (let i = 0; i < 70; i++) {
      s.now += 16; p.placeAt(p.x - 0.5, p.y + 0.3);
      e.updateStrike(s.now, 0.016, { x: p.x, y: p.y, alive: true }, () => false, s.walkArea);
      minTracker = Math.min(minTracker, spacingNorm(c.x - p.x, c.y - p.y));
    }
    // 2) 시온의 3타 전진(62px)도 바로 앞의 적에게서 멈춘다
    p.revive(1300, 1500); c.revive(p.x + 100, p.y); e.state = 'wander'; e.attackStartedAt = undefined;
    s.now = 20000; s.comboStage = 2; s.comboExpiresAt = s.now + 10000;
    s.startAttack(s.now, 1, 0);
    let minHero = Infinity;
    for (let i = 0; i < 30; i++) { s.now += 16; s.updateAttackLunge(s.now); minHero = Math.min(minHero, spacingNorm(c.x - p.x, c.y - p.y)); }
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.festival');
    return { minTracker, minHero };
  })()`);
  assert.ok(out.minTracker >= 0.999, '추적자는 몸 간격 밖에 머문다: ' + out.minTracker);
  assert.ok(out.minHero >= 0.999, '시온의 공격 전진도 몸 간격에서 멈춘다: ' + out.minHero);
});

test('돌진 잔상: 안개 까마귀가 아닌 적이 오른쪽 아래로 돌진해도 없는 텍스처(초록 네모)가 아니라 자기 모습으로 남는다', async () => {
  await load('west-forest');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const lizard = s.enemies.find(e => e.kind === 'iron-scale-lizard');
    const sprite = lizard.character.sprite;
    sprite.direction = 'down-right';
    const image = sprite.createAfterimage(lizard.character.x, lizard.character.y);
    const r = { key: image.texture.key, own: sprite.image.texture.key, crowLoaded: s.textures.exists('monster-fog-afterimage') };
    image.destroy();
    return r;
  })()`);
  assert.equal(result.crowLoaded, false, '서쪽 숲길에는 까마귀 잔상 그림이 없다');
  assert.notEqual(result.key, '__MISSING');
  assert.equal(result.key, result.own);
});

test('초반 전투 가이드: 공격 수련은 창 없이 칼이 닿는 범위를 땅에 그려 보이고, 다른 수련은 여러 쪽 안내 창이 뜨며, 화면을 새로 눌러야만 넘어간다', async () => {
  await load('village');
  await evaluate(`(() => { __saves.removeItem('untitled-rpg.guide'); __saves.removeItem('untitled-rpg.quests'); return true; })()`);
  await load('village', { guide: true });
  const result = await evaluate(`(async () => {
    const g = window.__game; let s = g.scene.getScene('game');
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const restart = async (map) => {
      s.scene.restart({ map }); step();
      for (let i = 0; i < 300; i++) { s = g.scene.getScene('game'); if (s.mapId === map && s.sys.isActive() && s.minimap) return; await new Promise(r => setTimeout(r, 10)); step(); }
      throw Error('재시작 시간 초과');
    };
    const tap = (zone) => { zone.emit('pointerdown'); zone.emit('pointerup'); };
    // 안내 창을 쪽마다 넘긴다(쪽마다 잠깐 기다렸다가 화면을 누른다). 넘긴 쪽 수를 돌려준다.
    const readCard = () => { let pages = 0; while (s.guideCard.isOpen && pages < 10) { step(50); tap(s.guideCard.blocker); pages++; } return pages; };
    // 루안에게 첫 수련(공격)을 받으면 안내 창 없이 공격 범위 보기
    const ruan = s.npcs.find(n => n.def.id === 'ruan');
    s.openDialogue(ruan.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    step(2);
    const attack = { card: s.guideCard.isOpen, range: s.rangeGuide.isOpen, shape: s.rangeGuide.shape, title: s.rangeGuide.title.text,
      drawn: s.rangeGuide.ground.commandBuffer.length > 0 };
    const frozenAt = s.now; step(10); const frozen = s.now === frozenAt;
    // 막 뜬 직후의 누름, 공격·Esc 키로는 넘어가지 않는다.
    tap(s.rangeGuide.blocker);
    const early = s.rangeGuide.isOpen;
    s.onBackButton();
    step(50);
    // 창이 뜨기 전부터 누르고 있던 손(준비 전에 누르고 준비 뒤에 뗀 손)으로도 넘어가지 않는다.
    s.rangeGuide.armed = false; s.rangeGuide.blocker.emit('pointerup');
    const heldFinger = s.rangeGuide.isOpen;
    tap(s.rangeGuide.blocker);
    const closed = !s.rangeGuide.isOpen;
    step(3);
    const practice = { ring: s.guideCard.ring.commandBuffer.length > 0, lane: s.rangeGuide.ground.commandBuffer.length > 0 };
    step(5); const again = s.rangeGuide.isOpen || s.guideCard.isOpen;
    // 막기 수련: 여러 쪽 안내 창을 다 넘기면 막을 수 있는 방향을 땅 위에 그려 보인다.
    s.quests = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 }, 'ruan-parry': { status: 'active', count: 0 } };
    s.saveQuests();
    await restart('south-field');
    step(2);
    const parry = { open: s.guideCard.isOpen, title: s.guideCard.title.text, badge: s.guideCard.badge.text, pageCount: s.guideCard.pageCount };
    step(50); s.guideCard.confirm(); const secondPage = s.guideCard.currentPage;
    parry.pages = 1 + readCard();
    step(2);
    parry.range = { open: s.rangeGuide.isOpen, shape: s.rangeGuide.shape, title: s.rangeGuide.title.text };
    step(50); tap(s.rangeGuide.blocker); step(2);
    parry.fan = s.rangeGuide.ground.commandBuffer.length > 0;
    // 물약 수련: 에일라에게 들은 뒤(두 번째 단계) 다친 채로 안내가 뜬다.
    s.quests = { 'ruan-training': { status: 'done', count: 3 }, 'ruan-dodge': { status: 'done', count: 3 }, 'ruan-parry': { status: 'done', count: 2 },
      'ruan-field': { status: 'done', count: 5 }, 'eila-potion': { status: 'active', count: 0, step: 1 } };
    s.saveQuests(); __saves.setItem('untitled-rpg.flask', JSON.stringify({ version: 1, left: 0, extraCharges: 0, extraHeal: 0 }));
    await restart('in-clinic');
    step(2);
    const potion = { open: s.guideCard.isOpen, title: s.guideCard.title.text, hurt: s.player.hp < s.player.maxHp, filled: s.flask.left > 0 };
    readCard(); step(2);
    s.drinkFlask();
    const potionDone = s.quests['eila-potion'].status;
    // 공명 수련: 베르넬에게 들은 뒤 구슬이 가득 찬 채로 안내가 뜬다.
    s.quests = { ...s.quests, 'eila-potion': { status: 'done', count: 1, step: 1 }, 'vernel-resonance': { status: 'active', count: 0, step: 1 } };
    s.saveQuests(); s.setResonanceCharge(0);
    await restart('village');
    step(2);
    const resonance = { open: s.guideCard.isOpen, title: s.guideCard.title.text, full: s.resonanceCharge === 15 };
    readCard(); step(2);
    s.resonanceButton.pressed = true; step(3);
    const resonanceDone = s.quests['vernel-resonance'].status;
    const seen = JSON.parse(__saves.getItem('untitled-rpg.guide'));
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.resonance');
    return { attack, frozen, early, heldFinger, closed, practice, again, parry, secondPage, potion, potionDone, resonance, resonanceDone, seen };
  })()`);
  assert.deepEqual(result.attack, { card: false, range: true, shape: 'attack', title: '칼이 닿는 범위', drawn: true }, '공격 수련은 안내 창 없이 범위를 그린다');
  assert.equal(result.frozen, true, '범위 보기가 열려 있으면 게임이 멈춘다');
  assert.equal(result.early, true, '막 뜬 직후의 누름으로는 넘어가지 않는다');
  assert.equal(result.heldFinger, true, '뜨기 전부터 누르던 손을 떼도 넘어가지 않는다');
  assert.equal(result.closed, true, '잠시 뒤 화면을 새로 누르면 넘어간다');
  assert.deepEqual(result.practice, { ring: true, lane: true }, '연습하는 동안 공격 버튼이 반짝이고 범위가 땅에 남는다');
  assert.equal(result.again, false, '한 번 본 안내는 다시 뜨지 않는다');
  assert.equal(result.parry.open, true);
  assert.equal(result.parry.title, '막기 · 패링');
  assert.match(result.parry.badge, /전투 가이드 2\/5 · 루안/);
  assert.equal(result.parry.pages, result.parry.pageCount, '쪽마다 한 번씩 눌러 넘긴다');
  assert.equal(result.secondPage, 1, 'Enter·E로도 다음 쪽으로');
  assert.deepEqual(result.parry.range, { open: true, shape: 'parry', title: '막을 수 있는 방향' }, '안내 창 뒤에 막는 방향을 그린다');
  assert.equal(result.parry.fan, true, '연습하는 동안 막는 방향이 땅에 남는다');
  assert.deepEqual(result.potion, { open: true, title: '물약', hurt: true, filled: true }, '빈 병이면 연습할 수 있게 채워 둔다');
  assert.equal(result.potionDone, 'ready');
  assert.deepEqual(result.resonance, { open: true, title: '공명', full: true });
  assert.equal(result.resonanceDone, 'ready');
  assert.deepEqual(result.seen, ['attack-range', 'parry', 'parry-range', 'potion', 'resonance']);
});

test('전투 가이드가 그려 보이는 공격 범위는 실제 판정과 맞다: 띠 끝 안쪽의 적은 맞고, 훨씬 바깥의 적은 맞지 않는다', async () => {
  await load();
  const result = await evaluate(`(async () => {
    const { COMBO_REACH, spinReach } = await import('/src/combat/attackRange.ts');
    const s = window.__game.scene.getScene('game'), p = s.player, hero = p.sprite, enemy = s.enemies[0], runs = [];
    s.enemies = [enemy]; s.joystick.vector.set(0, 0);
    const dirs = [['side', 1, 0], ['side', -1, 0], ['down-diagonal', 1, 1], ['down', 0, 1], ['up-diagonal', -1, -1], ['up', 0, -1]];
    for (const [kind, sx, sy] of dirs) for (const stage of [0, 1, 2]) for (const extra of [-10, 70]) {
      // 안쪽: 그 단계가 닿는다고 그린 거리 조금 안, 바깥: 가장 긴 띠(3타) 끝보다 한참 바깥
      const far = spinReach(0), d = extra < 0 ? (stage === 2 ? far : COMBO_REACH[kind]) + extra : far + extra;
      const m = Math.hypot(sx, sy), x = sx / m, y = sy / m;
      p.revive(1000, 640);
      enemy.character.revive(1000 + x * d, 640 + y * d * .7);
      let hit = 0; enemy.character.hurt = () => { hit++; return false; }; enemy.interrupt = () => {};
      enemy.takeHitStagger = () => true; enemy.state = 'wander';
      s.comboStage = stage; s.comboExpiresAt = 10000; s.now = 1000;
      s.startAttack(1000, x, y);
      for (let i = 1; i <= 24; i++) { hero.advance(1000 / 60); s.now = 1000 + i * 1000 / 60; s.updateAttackLunge(s.now); s.updateAttackTrace(s.now); }
      s.attackTrace = undefined;
      runs.push({ kind, sx, sy, stage, extra, hit });
    }
    return runs;
  })()`);
  for (const run of result) assert.equal(run.hit > 0, run.extra < 0, JSON.stringify(run));
});

test('1장 보스 부식의 집행자: 경고 뒤 등장하고, 빠르게 두 번 연쇄 돌진하며, 보통 공격에 움찔하지 않고, 절반에서 모두 멈춘 채 포효한 뒤 물러나 2페이즈', async () => {
  await load('village-north');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 6, step: 4 } }; s.saveQuests(); return true; })()`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.headlessStep(t += 16, 16); };
    const warning = s.bossHud.warning && !s.boss && s.enemies.length === 0;
    const warnStart = s.now;
    step(1);
    for (let i = 0; i < 400 && !s.boss; i++) step();
    const boss = s.boss, c = boss.character;
    const appearedAfter = s.now - warnStart;
    const spawned = { kind: boss.kind, isBoss: boss.boss, hp: c.hp, bar: s.bossHud.barVisible };
    // 연속 돌진: 주인공을 가까이 두고 준비 동작이 시작되는 시각을 잰다.
    p.invulnerableUntil = Infinity;
    p.placeAt(c.x - 180, c.y);
    const windups = [], recovers = [], chargePoses = new Set();
    let returnedToWalk = false;
    let last = boss.state;
    for (let i = 0; i < 600 && windups.length < 3; i++) {
      step();
      const frame = c.sprite.image.frame.name;
      if (boss.state === 'windup' && frame.startsWith('attack-')) chargePoses.add(Number(frame.at(-1)));
      if (boss.state !== last) {
        if (boss.state === 'windup') windups.push(s.now);
        if (boss.state === 'recover') {
          recovers.push(s.now);
          returnedToWalk ||= frame.startsWith('walk-');
        }
        last = boss.state;
      }
    }
    // 첫 돌진이 끝나고(recover) 다음 준비 동작까지 짧은 연쇄 간격(360ms), 두 번째 돌진 뒤에는 숨 고르기(750ms)
    const gap1 = windups[1] - recovers[0], gap2 = windups[2] - recovers[1];
    // 슈퍼아머: 준비 동작 중에 맞아도 끊기지 않는다.
    for (let i = 0; i < 300 && boss.state !== 'windup'; i++) step();
    c.hurt(1); s.resolveEnemyHit(boss, false, 1, 0, 300);
    const armored = boss.state === 'windup';
    // 절반 아래로: 포효, 주인공도 멈춘다. 보스는 공격 사이에 거리를 재며 결계 가장자리로 갈 수 있으므로,
    // 물러날 자리가 있는 결계 가운데에서 가까이 붙은 채 포효하게 둔다.
    p.placeAt(s.arena.x - 100, s.arena.y); c.placeAt(s.arena.x + 40, s.arena.y);
    c.hp = Math.floor(c.maxHp / 2) + 3; c.hurt(5); s.resolveEnemyHit(boss, false, 1, 0, 300);
    const roar = { state: boss.state, untouchable: boss.untouchable, until: s.bossRoarUntil > s.now };
    const roarFrames = new Set([c.sprite.image.frame.name]);
    const before = { x: p.x, y: p.y };
    s.joystick.vector.set(1, 0);
    step(20);
    const frozen = Math.hypot(p.x - before.x, p.y - before.y) < 1;
    const startDist = Math.hypot(c.x - p.x, c.y - p.y);
    s.joystick.vector.set(0, 0);
    let retreated = false;
    // 포효를 시작하는 순간 2페이즈로 넘어가므로(다시 포효하지 않게) 포효·후퇴가 끝날 때까지 지켜본다.
    for (let i = 0; i < 300 && (boss.state === 'roar' || boss.state === 'retreat'); i++) {
      step();
      if (boss.state === 'roar') roarFrames.add(c.sprite.image.frame.name);
      if (boss.state === 'retreat') retreated = true;
    }
    const endDist = Math.hypot(c.x - p.x, c.y - p.y);
    const phase = boss.phase;
    // 쓰러뜨리면 막대가 사라지고 다음 단계(북쪽 골목 살피기)로
    c.hp = 0; s.resolveEnemyHit(boss, true, 1, 0, 0);
    const after = { bar: s.bossHud.barVisible, boss: !!s.boss, step: s.quests['village-raid'].step };
    __saves.removeItem('untitled-rpg.quests');
    return { warning, appearedAfter, spawned, gap1, gap2, chargePoses: [...chargePoses], returnedToWalk,
      armored, roar, roarFrames: [...roarFrames], frozen, retreated, farther: endDist > startDist + 150, phase, after };
  })()`);
  assert.equal(result.warning, true, '보스 등장 경고가 먼저 뜬다');
  assert.ok(result.appearedAfter >= 2700 && result.appearedAfter <= 3000, String(result.appearedAfter));
  assert.deepEqual(result.spawned, { kind: 'corrosion-executioner', isBoss: true, hp: 3000, bar: true });
  assert.ok(Math.abs(result.gap1 - BOSS.chainGapMs) <= 45, `연속 돌진 사이 ${result.gap1}ms`);
  assert.ok(result.gap2 >= 700, `두 번째 돌진 뒤에는 숨을 고른다 ${result.gap2}ms`);
  assert.deepEqual(result.chargePoses, [0, 1, 2, 3], '돌진 준비·타격·제동에 전용 공격 그림을 쓴다');
  assert.equal(result.returnedToWalk, true, '돌진이 끝나면 기본 자세로 돌아온다');
  assert.equal(result.armored, true);
  assert.deepEqual(result.roar, { state: 'roar', untouchable: true, until: true });
  assert.deepEqual(result.roarFrames, ['roar-windup', 'roar-cast', 'roar-recover']);
  assert.equal(result.frozen, true, '포효하는 동안 주인공도 움직이지 못한다');
  assert.equal(result.retreated, true);
  assert.equal(result.farther, true, '물러나 거리를 벌린다');
  assert.equal(result.phase, 2);
  assert.deepEqual(result.after, { bar: false, boss: false, step: 5 });
});

test('습격의 부식의 추적자와 잿빛 나방은 8방향 전용 공격 그림을 쓰며 한 번만 타격한다', async () => {
  await load('village-north');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 0, step: 4 } };
    __saves.setItem('untitled-rpg.festival', 'seen'); s.saveQuests(); return true; })()`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const directions = [[0,1],[-1,0],[1,0],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
    return Object.fromEntries(['corrosion-tracker', 'ashen-moth'].map(kind => {
      const enemy = s.enemies.find(e => e.kind === kind), sprite = enemy.character.sprite;
      const { strikeMs, returnMs } = enemy.stats;
      return [kind, directions.map(([x,y], i) => {
        let hits = 0;
        const now = s.now + i * 5000;
        enemy.beginWindup(now, x, y);
        // 연타 묶음의 타마다 예비 동작 길이가 다를 수 있어 이번 타의 길이를 쓴다. dt 0이면 지연 추적으로 돌지 않는다.
        const windupMs = enemy.windupMs;
        const at = (time) => {
          enemy.updateStrike(now + time, 0, { x: 0, y: 0, alive: false }, () => { hits++; return true; }, s.walkArea);
          return { frame: sprite.image.frame.name, key: sprite.image.texture.key };
        };
        const strike = windupMs + strikeMs, end = strike + returnMs;
        // 준비 앞부분(0)은 짧은 타에서 건너뛰므로, 몸을 다 웅크린 뒷부분(1)부터 본다.
        const poses = [at(windupMs * 0.7), at(windupMs + 1), at(strike), at(strike + 1), at(end)];
        return { poses, hits, state: enemy.state };
      })];
    }));
  })()`);
  const directions = ['down', 'left', 'right', 'up', 'down-left', 'down-right', 'up-left', 'up-right'];
  for (const [kind, attacks] of Object.entries(result)) {
    for (const [i, { poses, hits, state }] of attacks.entries()) {
      const direction = directions[i], sheet = i < 4 ? 'cardinal' : 'diagonal';
      for (const [j, pose] of [1, 2, 2, 3].entries()) {
        assert.deepEqual(poses[j], { frame: `attack-${direction}-${pose}`, key: `monster-${kind}-attack_${sheet}` });
      }
      assert.equal(poses[4].frame, `walk-${direction}-0`);
      assert.equal(hits, 1);
      assert.equal(state, 'recover');
    }
  }
});

test('보스전 결계: 경고와 함께 병사들이 물러나고 선명한 타원 결계가 번지며, 투명 출구 벽 없이 고리 밖만 막히고, 쓰러뜨리면 모두 돌아온다', async () => {
  await load('village-north');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 6, step: 4 } }; s.saveQuests(); return true; })()`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    step(2);
    const fighters = s.npcs.filter((n) => n.isFighter);
    const arena = s.arena;
    const away = fighters.length > 0 && fighters.every((n) => s.awayNpcs.has(n) && !s.interactables.includes(n.spot));
    // 고리 밖 멀리로 옮겨 두면 경고 동안 밀려 들어온다.
    const ellipse = (x, y, k = 1) => ((x - arena.x) / (arena.rx * k)) ** 2 + ((y - arena.y) / (arena.ry * k)) ** 2 <= 1;
    const outside = [[arena.x, arena.y + arena.ry * 1.6], [arena.x, arena.y - arena.ry * 1.6], [arena.x + arena.rx * 1.4, arena.y], [arena.x - arena.rx * 1.4, arena.y]]
      .find(([x, y]) => s.walkArea.contains(x, y));
    p.placeAt(outside[0], outside[1]);
    for (let i = 0; i < 400 && !s.boss; i++) step();
    step(30);
    const hidden = fighters.every((n) => !n.visible);
    const inside = ellipse(p.x, p.y);
    const boss = s.boss, c = boss.character;
    const bossInside = ellipse(c.x, c.y);
    // 닫힌 뒤에는 한쪽으로 계속 걸어도 고리 밖으로 나가지 못한다.
    p.invulnerableUntil = Infinity;
    s.joystick.vector.set(0, 1);
    step(240);
    s.joystick.vector.set(0, 0);
    const held = ellipse(p.x, p.y);
    const fenced = !s.walkArea.contains(arena.x, arena.y + arena.ry * 1.2) && s.baseWalkArea.contains(p.x, p.y);
    // 결계 내부에 출구 투명 벽(!findExit)이나 건물 벽이 끼어 있지 않은지 검증한다.
    let invisibleExitWall = false;
    let blockedInsideCount = 0;
    for (let y = arena.y - arena.ry; y <= arena.y + arena.ry; y += 24) {
      for (let x = arena.x - arena.rx; x <= arena.x + arena.rx; x += 24) {
        if (!ellipse(x, y)) continue;
        if (s.baseWalkArea.contains(x, y) && !s.walkArea.contains(x, y)) invisibleExitWall = true;
        if (!s.walkArea.contains(x, y)) blockedInsideCount++;
      }
    }
    // 보스전 중 출구 이탈도 exitBlockReason으로 차단된다.
    const exitBlocked = !!s.exitBlockReason(s.map.exits[0]);
    c.hp = 0; s.resolveEnemyHit(boss, true, 1, 0, 0);
    // 쓰러뜨린 뒤의 마무리 느린 화면(combat/bossTitles.ts BOSS_FINALE)만큼 더 기다린다.
    step(170);
    const back = fighters.every((n) => n.visible && n.alpha === 1 && s.interactables.includes(n.spot)) && s.awayNpcs.size === 0;
    const released = s.walkArea === s.baseWalkArea || s.baseWalkArea === undefined;
    const ringGone = s.arena === undefined;
    const exitRestored = !s.exitBlockReason(s.map.exits[0]);
    __saves.removeItem('untitled-rpg.quests');
    return { fighters: fighters.length, away, hidden, inside, bossInside, held, fenced, invisibleExitWall, blockedInsideCount, exitBlocked, back, released, ringGone, exitRestored };
  })()`);
  assert.ok(result.fighters > 0, '북쪽 맵에 병사가 있다');
  assert.equal(result.away, true, '경고와 함께 병사들이 물러난다(대화도 안 된다)');
  assert.equal(result.hidden, true);
  assert.equal(result.inside, true, '고리 밖의 주인공은 경고 동안 고리 안으로 들어온다');
  assert.equal(result.bossInside, true, '보스는 고리 안에 내려앉는다');
  assert.equal(result.held, true, '닫힌 고리 밖으로는 걸어 나가지 못한다');
  assert.equal(result.fenced, true);
  assert.equal(result.invisibleExitWall, false, '결계 안쪽에 출구 투명 벽이 생기지 않는다');
  assert.equal(result.blockedInsideCount, 0, `결계 안쪽에 건물·장애물이 끼지 않는다(${result.blockedInsideCount})`);
  assert.equal(result.exitBlocked, true, '보스전 중 출구 이탈은 차단된다');
  assert.equal(result.back, true, '보스를 쓰러뜨리면 병사들이 돌아온다');
  assert.equal(result.released, true, '걸을 수 있는 영역도 원래대로');
  assert.equal(result.ringGone, true, '결계 고리가 걷힌다');
  assert.equal(result.exitRestored, true, '보스를 쓰러뜨리면 출구가 다시 열린다');
});

test('보스 이름 카드와 결정타: 등장 때 칭호 카드, 기절하면 전용 버튼으로만 일섬이 나가고, 쓰러뜨리면 느린 화면 속 격파 카드', async () => {
  await load('village-north');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 6, step: 4 } }; s.saveQuests(); return true; })()`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player, hud = s.bossHud;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.headlessStep(t += 16, 16); };
    step(2);
    const warnText = hud.warnName.text;
    for (let i = 0; i < 400 && !s.boss; i++) step();
    step(10);
    const title = { kind: hud.cinematic, top: hud.cardTop.text, rank: hud.cardRank.text, name: hud.cardName.text, visible: hud.cardName.visible };
    step(Math.ceil(3000 / 16));
    const titleGone = hud.cinematic === undefined && !hud.cardName.visible;
    // 보스를 기절시키고 바로 앞에 선다: 공격 버튼은 평소 공격 그대로이고, 전용 버튼만 「일섬」으로 켜진다.
    const boss = s.boss, c = boss.character;
    p.invulnerableUntil = Infinity;
    boss.applyStaggerAmount(s.now, 99);
    // 결계 안에서 보스 곁의 걸을 수 있는 자리에 선다.
    const near = () => {
      for (const [dx, dy] of [[-90, 0], [90, 0], [0, 60], [0, -60], [-70, 40], [70, 40], [-70, -40], [70, -40]]) {
        if (s.walkArea.contains(c.x + dx, c.y + dy)) { p.placeAt(c.x + dx, c.y + dy); return; }
      }
    };
    near();
    s.updateInteraction();
    s.syncFlashButton(s.now);
    const label = s.attackButton.text.text;
    const flash = { label: s.flashButton.text.text, enabled: s.flashButton.enabled };
    // 공격 버튼으로 치면 평소 콤보가 나가고, 기절 처형 기회는 남는다.
    s.startAttack(s.now, 1, 0);
    const plainSwing = { swinging: !!s.attackTrace, stillExecutable: boss.canBreakExecute };
    step(40);
    near();
    const hpBefore = c.hp;
    // 전용 버튼(관통 일섬)으로 쳐야 기절 처형이 들어간다.
    s.flashButton.pressed = true;
    step();
    step(30);
    const executed = { consumed: !boss.canBreakExecute, damaged: c.hp < hpBefore, cinematic: hud.cinematic };
    // 쓰러뜨리면 「격파」와 이름·칭호, 그리고 긴 느린 화면.
    c.hp = 1; c.hurt(1); s.resolveEnemyHit(boss, true, 1, 0, 0);
    const finale = { kind: hud.cinematic, top: hud.cardTop.text, line: hud.cardLine.text, slow: s.timeFeel.slowOutLeft };
    step(20);
    finale.letterbox = hud.letterbox.visible;
    step(Math.ceil(6000 / 16));
    const finaleGone = hud.cinematic === undefined && !hud.letterbox.visible;
    __saves.removeItem('untitled-rpg.quests');
    return { warnText, title, titleGone, label, flash, plainSwing, executed, finale, finaleGone };
  })()`);
  assert.equal(result.warnText, '부식의 집행자 — 등불을 끄러 온 습격의 선두', '경고 띠에도 칭호가 나온다');
  assert.deepEqual(result.title, { kind: 'title', top: '등불을 끄러 온 습격의 선두', rank: '중급 · 정예', name: '부식의 집행자', visible: true });
  assert.equal(result.titleGone, true, '이름 카드는 잠시 뒤 사라진다');
  assert.equal(result.label, '공격', '기절한 보스가 가까워도 공격 버튼은 평소 공격이다');
  assert.deepEqual(result.flash, { label: '일섬', enabled: true }, '전용 버튼이 「일섬」으로 켜진다');
  assert.deepEqual(result.plainSwing, { swinging: true, stillExecutable: true }, '공격 버튼은 평소 칼질만 하고 기절 처형을 쓰지 않는다');
  assert.equal(result.executed.consumed, true, `전용 버튼으로 기절 처형이 들어간다 ${JSON.stringify(result.executed)}`);
  assert.equal(result.executed.damaged, true, '전용 버튼의 일섬이 보스에게 들어간다');
  assert.equal(result.executed.cinematic, undefined, '결정타에는 위아래 띠 컷인이 없다');
  assert.equal(result.finale.kind, 'finale');
  assert.equal(result.finale.top, '격 파');
  assert.equal(result.finale.line, '등불을 끄러 온 습격의 선두', '마무리 카드에는 대사 없이 칭호만');
  assert.ok(result.finale.slow > 1000, `마무리 느린 화면 ${result.finale.slow}`);
  assert.equal(result.finale.letterbox, true, '위아래 띠가 밀려 들어온다');
  assert.equal(result.finaleGone, true, '마무리 카드와 띠는 끝나면 걷힌다');
});

test('보스 노란색 게이지(15): 정밀 패링 1~4·5~6·7단 공격(-1·-2·-3), 연속 파훼(-2), 0에서 2.5초 기절(피해 1.2배), 15초 미피격 후 2초마다 1씩 회복', async () => {
  await load('village-north');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 6, step: 4 } };
    s.saveQuests(); return true; })()`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    // 글자는 프레임이 끝날 때 차례로 그린다 (core/paintTurns.ts).
    const step = (n = 1) => { for (let i = 0; i < n; i++) { s.update(0, 16); s.events.emit('postupdate', 0, 16); } };
    for (let i = 0; i < 400 && !s.boss; i++) step();
    const boss = s.boss, c = boss.character;
    p.invulnerableUntil = Infinity;
    s.derived.critChance = 0;
    s.stats.damageMin = 20;
    s.stats.damageMax = 20;
    c.hp = 1000;
    const initial = { cur: boss.stagger?.current, max: boss.stagger?.max, label: s.bossHud.staggerLabel.text };

    const swingAtBoss = (tier, settle = 30, after = 40) => {
      boss.state = 'recover'; boss.timer = Infinity;
      c.placeAt(p.x + 80, p.y);
      p.face(1); p.sprite.setAttackFacing('right');
      s.absorb = tier > 0 ? { tier, element: 'force', charged: tier >= 3 } : { tier: 0, element: 'force', charged: false };
      // 앞 칼질의 연계·후딜레이가 끝난 뒤 1타부터 새로 휘두른다.
      s.nextAttackAt = 0; s.attackTrace = undefined; s.comboExpiresAt = 0; s.comboStage = 0;
      step(settle);
      if (!boss.staggerStunned) { boss.state = 'recover'; boss.timer = Infinity; }
      c.placeAt(p.x + 80, p.y);
      const hpBefore = c.hp;
      s.startAttack(s.now, 0, { x: 1, y: 0 }, false);
      step(after);
      return { cur: boss.stagger.current, stunned: boss.staggerStunned, label: s.bossHud.staggerLabel.text, dmg: hpBefore - c.hp };
    };

    const after0 = swingAtBoss(0); // 15 (안 닳음)
    const after1 = swingAtBoss(1); // 14 (1~4단 -1)
    const after2 = swingAtBoss(5); // 12 (5~6단 -2)
    const after3 = swingAtBoss(7); // 9  (7단 -3)

    // 연속 패링 파훼(chainBreak): 별도 기절 없이 노란색 게이지만 -2 (9 -> 7)
    p.invulnerableUntil = 0;
    boss.chainTotal = 2; boss.chainLeft = 0; boss.comboParries = 1;
    boss.state = 'windup'; boss.attackStartedAt = s.now;
    p.face(1); p.sprite.setAttackFacing('right');
    s.blocking = true; s.parryStartedAt = s.now; s.parryUntil = s.now + 300;
    s.onEnemyStrike(boss, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    s.hitStopLeft = 0;
    p.invulnerableUntil = Infinity;
    const afterChainBreak = { cur: boss.stagger.current, stunned: boss.staggerStunned, parryStunned: boss.isParryStunned(s.now) };

    // 14.5초 경과: 아직 회복 없음 (7)
    boss.state = 'recover'; boss.timer = Infinity;
    step(Math.floor(14500 / 16));
    const beforeRegen = boss.stagger.current;
    // 2.6초 추가 경과(총 17.1초): 15초 뒤 첫 2초 틱 발동 -> 8
    step(Math.ceil(2600 / 16));
    const afterRegen1 = boss.stagger.current;
    // 2.1초 추가 경과(총 19.2초): 두 번째 2초 틱 발동 -> 9
    step(Math.ceil(2100 / 16));
    const afterRegen2 = boss.stagger.current;

    // 7단 정밀 패링 공격으로 끝까지 깎아 0 도달 -> 2.5초 기절 발동!
    let brokeState;
    let normalTier3Dmg = 0;
    for (let i = 0; i < 6; i++) {
      c.hp = 1000;
      brokeState = swingAtBoss(7);
      if (i === 0) normalTier3Dmg = brokeState.dmg;
      if (brokeState.stunned) break;
    }
    const stunnedDuring = { stunned: boss.staggerStunned, state: boss.state, label: s.bossHud.staggerLabel.text };
    // 기절 중 공격 시 1.2배 피해 확인
    c.hp = 1000;
    // 기절 시간을 거의 쓰지 않도록 기다리지 않고 바로 휘둘러 첫 타가 들어간 직후까지만 본다.
    const stunnedHit = swingAtBoss(7, 0, 14);
    // 1.5초 경과(누적 ~1.8초): 2.5초 기절이므로 아직 기절 유지
    step(Math.floor(1500 / 16));
    const stillStunnedAt1800 = boss.staggerStunned;
    // 1.0초 추가 경과(누적 ~2.8초): 기절 종료 & 노란색 게이지 15로 복구
    step(Math.ceil(1000 / 16));
    const afterStun = { cur: boss.stagger.current, stunned: boss.staggerStunned, label: s.bossHud.staggerLabel.text };

    __saves.removeItem('untitled-rpg.quests');
    return { initial, after0, after1, after2, after3, afterChainBreak, beforeRegen, afterRegen1, afterRegen2, brokeState, normalTier3Dmg, stunnedDuring, stunnedHit, stillStunnedAt1800, afterStun };
  })()`);
  assert.deepEqual(result.initial, { cur: 15, max: 15, label: '15 / 15' });
  assert.equal(result.after0.cur, 15, '0단 일반 공격으로는 노란색 게이지가 닳지 않는다');
  assert.equal(result.after1.cur, 14, '1~4단 정밀 패링 공격으로 1 감소');
  assert.equal(result.after2.cur, 12, '5~6단 정밀 패링 공격으로 2 감소');
  assert.equal(result.after3.cur, 9, '7단 정밀 패링 공격으로 3 감소');
  assert.equal(result.afterChainBreak.cur, 7, '연속 패링 파훼로 노란색 게이지 추가 2 감소');
  assert.equal(result.afterChainBreak.stunned, false);
  assert.equal(result.afterChainBreak.parryStunned, false, '연속 파훼 자체로는 별도 기절이 걸리지 않는다');
  assert.equal(result.beforeRegen, 7, '15초 전에는 회복되지 않는다');
  assert.equal(result.afterRegen1, 8, '15초 경과 후 2초 뒤 +1 회복');
  assert.equal(result.afterRegen2, 9, '추가 2초 뒤 +1 회복');
  assert.equal(result.brokeState.cur, 0);
  assert.equal(result.stunnedDuring.stunned, true, '게이지가 0이 되면 기절한다');
  assert.equal(result.stunnedDuring.state, 'recover');
  assert.equal(result.stunnedDuring.label, '기절!');
  assert.ok(result.stunnedHit.dmg > result.normalTier3Dmg, `기절 중 피해 1.2배 (${result.stunnedHit.dmg} > ${result.normalTier3Dmg})`);
  assert.equal(result.stillStunnedAt1800, true, '2.5초 기절이므로 1.8초 시점에도 기절 유지');
  assert.equal(result.afterStun.stunned, false, '2.5초가 지나면 기절이 풀린다');
  assert.equal(result.afterStun.cur, 15, '기절이 풀리면 노란색 게이지가 최대치(15)로 복구된다');
});

test('다수 몬스터 ms 단위 연속 패링: 히트스톱 중 빠른 L 연타·방향 전환과 동시 다중 타격이 헛막기·무적 간섭 없이 모두 정밀 패링된다', async () => {
  await load('south-field');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.length >= 3; })()`));
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const [e1, e2, e3] = s.enemies;
    s.enemies = [e1, e2, e3];
    p.revive(1200, 1200);
    p.invulnerableUntil = 0;
    e1.character.revive(1280, 1200); e1.state = 'recover'; e1.timer = Infinity;
    e2.character.revive(1120, 1200); e2.state = 'recover'; e2.timer = Infinity;
    e3.character.revive(1285, 1200); e3.state = 'recover'; e3.timer = Infinity;

    // 1) 오른쪽 적 e1을 L로 정밀 패링 -> 게임 시간은 멈추지 않고 player.invulnerableUntil도 올라가지 않음
    p.face(1); p.sprite.setAttackFacing('right');
    s.onBlockKeyDown(s.blockKeys[0], { repeat: false });
    step(1);
    s.onEnemyStrike(e1, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    const after1 = { chain: s.parryChain.count, hitStop: s.hitStopLeft, invulnBlocked: s.now < p.invulnerableUntil, hp: p.hp };

    // 2) 앞선 타격의 멈춤이 남은 채 단 16ms 뒤 왼쪽 입력 + 빠른 L 키다운/키업 -> 히트스톱이 즉시 풀리며 왼쪽 적 e2를 바로 정밀 패링!
    s.hitStopLeft = 60;
    s.joystick.vector.set(-1, 0);
    s.onBlockKeyDown(s.blockKeys[0], { repeat: false });
    step(1);
    s.joystick.vector.set(0, 0);
    const turnedLeft = p.sprite.lookDirection === 'left';
    const hitStopCancelled = s.hitStopLeft === 0;
    s.onEnemyStrike(e2, { fromX: p.x - 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: 1, dy: 0, melee: true });
    const after2 = { chain: s.parryChain.count, hp: p.hp, whiff: s.parryWhiff.count };

    // 3) 같은 방향(오른쪽)에서 e1과 e3가 같은 프레임(0ms 간격)에 동시 타격 -> 둘 다 정밀 패링!
    s.joystick.vector.set(1, 0);
    s.onBlockKeyDown(s.blockKeys[0], { repeat: false });
    step(1);
    s.joystick.vector.set(0, 0);
    s.onEnemyStrike(e1, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    s.onEnemyStrike(e3, { fromX: p.x + 85, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    const after3 = { chain: s.parryChain.count, hp: p.hp, absorb: s.absorb.tier };

    return { after1, turnedLeft, hitStopCancelled, after2, after3, maxHp: p.maxHp };
  })()`);
  assert.equal(result.after1.chain, 1);
  assert.equal(result.after1.hitStop, 0, '정밀 패링은 게임 시간을 멈추지 않는다');
  assert.equal(result.after1.invulnBlocked, false, '패링은 player.invulnerableUntil을 올리지 않아 다음 패링을 막지 않는다');
  assert.equal(result.turnedLeft, true, '히트스톱 중 입력으로도 즉시 반대 방향 전환');
  assert.equal(result.hitStopCancelled, true, '새 막기 입력이 남은 히트스톱을 즉시 해제');
  assert.equal(result.after2.chain, 2, '16ms 뒤 반대 방향 적도 즉시 정밀 패링');
  assert.equal(result.after2.hp, result.maxHp);
  assert.equal(result.after2.whiff, 0, '헛막기 페널티 없음');
  assert.equal(result.after3.chain, 4, '같은 프레임 동시 2마리 공격 모두 정밀 패링');
  assert.equal(result.after3.hp, result.maxHp);
  // 정밀 패링 한 번마다 흡수 1단: 네 번 막았으니 4단
  assert.equal(result.after3.absorb, 4);
});

test('보스 2페이즈: 멀면 부식 산탄 3발(빗나가면 웅덩이), 돌진 자리에 웅덩이, 웅덩이는 작은 피해·둔화, 체력 1/4에서 부식의 장막 한 번', async () => {
  await load('village-north');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 6, step: 4 } }; s.saveQuests(); return true; })()`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const step = (n = 1) => { for (let i = 0; i < n; i++) s.update(0, 16); };
    for (let i = 0; i < 400 && !s.boss; i++) step();
    const boss = s.boss, c = boss.character, hz = boss.hazards, casting = () => boss.skillsOf('executioner').casting?.skill;
    boss.phase = 2;
    p.invulnerableUntil = Infinity;
    // 부식 산탄: 멀리 서 있으면 겨눈 뒤 세 발. 쏜 뒤 비켜서면 떨어진 자리에 웅덩이가 남는다.
    p.placeAt(c.x - 460, c.y);
    const skillFrames = new Set();
    let volley = false, fired = 0;
    for (let i = 0; i < 200 && !fired; i++) {
      step();
      if (casting() === 'volley') volley = true;
      fired = hz.shotCount;
      skillFrames.add(c.sprite.image.frame.name);
    }
    p.placeAt(c.x - 120, c.y - 320);
    for (let i = 0; i < 150 && hz.shotCount; i++) { step(); skillFrames.add(c.sprite.image.frame.name); }
    const shotPools = hz.poolCount;
    // 웅덩이 위: 작은 피해와 둔화, 무적 시간은 주지 않는다.
    const pool = hz.pools[0];
    p.invulnerableUntil = 0; boss.state = 'recover'; boss.timer = s.now + 99999;
    const hp0 = p.hp; p.placeAt(pool.x, pool.y);
    step(45);
    const poolHurt = hp0 - p.hp, slowed = s.slowedUntil > s.now, noInvuln = p.invulnerableUntil <= s.now + 1;
    // 돌진이 끝난 자리에도 웅덩이
    p.hp = p.maxHp; p.invulnerableUntil = Infinity; hz.clear();
    boss.state = 'chase'; boss.skillsOf('executioner').readyAt = s.now + 99999;
    p.placeAt(c.x - 200, c.y);
    for (let i = 0; i < 400 && hz.poolCount === 0; i++) step();
    const chargePool = hz.poolCount > 0;
    // 부식의 장막: 체력 1/4 아래에서 한 번. 범위 안에 있으면 큰 피해.
    hz.clear(); boss.state = 'chase';
    c.hp = Math.floor(c.maxHp * 0.24);
    p.placeAt(c.x - 120, c.y); p.invulnerableUntil = 0; p.hp = p.maxHp;
    let veil = false;
    for (let i = 0; i < 30 && !veil; i++) { step(); veil = casting() === 'veil'; }
    // 장막이 터지기 전까지는 웅덩이·산탄 없이 기다린다(주인공은 범위 안).
    const hp1 = p.hp;
    for (let i = 0; i < 200 && casting() === 'veil'; i++) {
      p.placeAt(c.x - 120, c.y); step(); skillFrames.add(c.sprite.image.frame.name);
    }
    const veilHurt = hp1 - p.hp;
    for (let i = 0; i < 80 && c.sprite.image.frame.name === 'veil-cast'; i++) step();
    skillFrames.add(c.sprite.image.frame.name);
    boss.state = 'chase'; step(5);
    const once = casting() !== 'veil';
    const log = s.damageLog.entries.map(e => e.name);
    c.hp = 0; s.resolveEnemyHit(boss, true, 1, 0, 0);
    const cleared = hz.poolCount === 0 && hz.shotCount === 0;
    __saves.removeItem('untitled-rpg.quests');
    return { volley, fired, shotPools, poolHurt, slowed, noInvuln, chargePool, veil, veilHurt, once, log, cleared, skillFrames: [...skillFrames] };
  })()`);
  assert.equal(result.volley, true);
  assert.equal(result.fired, 3);
  for (const skill of ['volley', 'veil']) {
    for (const pose of ['windup', 'cast', 'recover']) assert.ok(result.skillFrames.includes(skill + '-' + pose), JSON.stringify(result.skillFrames));
  }
  assert.ok(result.shotPools >= 3, `빗나간 산탄 웅덩이 ${result.shotPools}`);
  assert.ok(result.poolHurt > 0 && result.poolHurt < 30, `웅덩이 피해 ${result.poolHurt}`);
  assert.equal(result.slowed, true);
  assert.equal(result.noInvuln, true, '웅덩이 틱은 무적 시간을 주지 않는다');
  assert.equal(result.chargePool, true, '2페이즈 돌진 자리에 웅덩이');
  assert.equal(result.veil, true);
  assert.ok(result.veilHurt >= 30, `장막 피해 ${result.veilHurt}`);
  assert.equal(result.once, true, '장막은 한 번만');
  assert.ok(result.log.includes('부식의 집행자(부식 웅덩이)') && result.log.includes('부식의 집행자(부식의 장막)'), result.log.join(','));
  assert.equal(result.cleared, true, '보스가 쓰러지면 부식 효과도 사라진다');
});

test('1장 수확제 연출: 경보 뒤 주민들이 피하고 남문을 넘은 권속이 같은 광장에서 전투를 시작한다', async () => {
  await load('village');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.quests = { 'festival-eve': { status: 'done', count: 1 }, 'village-raid': { status: 'active', count: 0 } }; s.saveQuests();
    __saves.setItem('untitled-rpg.festival', 'pending'); return true; })()`);
  await load('village');
  // 연출 전체(게임 시간 1분 남짓)를 여러 번에 나눠 진행한다(한 번의 evaluate는 30초 제한).
  await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    window.__fest = { t: performance.now(), playing: !!s.opening && s.playFestival,
      named: s.npcs.filter(n => !n.def.id.startsWith('guard-')).map(n => n.def.id).sort(),
      hudHidden: !s.hud.hpText.visible && !s.attackButton.text.visible, noEnemies: s.enemies.length === 0,
      lanterns: 0, raiders: 0, evacuated: [], cast: [], fought: false, talked: 0, attacked: false, siaHolds: false, siaEscapesWithLantern: false };
    return true;
  })()`);
  // 연출 로직은 렌더링 없이 진행한다. 화면 객체·UI 상태는 그대로 검사하고 재시작 후에는 실제 프레임을 그린다.
  for (let chunk = 0; chunk < 180; chunk++) {
    const running = await evaluate(`(() => {
      const g = window.__game, s = g.scene.getScene('game'), f = window.__fest;
      for (let i = 0; i < 100 && s.opening; i++) {
        if (s.dialogue.isOpen) { s.dialogue.advance(); s.dialogue.advance(); f.talked++; }
        // 플레이어 입력은 무시된다.
        s.joystick.vector.set(1, 0); s.attackButton.pressed = true;
        g.headlessStep(f.t += 16, 16);
        if (s.player.isAttacking) f.attacked = true;
        f.lanterns = Math.max(f.lanterns, s.festivalStage?.lanternCount ?? 0);
        f.raiders = Math.max(f.raiders, s.festivalRaiders.length);
        const sia = s.npcs.find(n => n.def.id === 'sia');
        if (sia?.figure.texture.key === 'npc-sia-unlit-sky-lantern') {
          if (sia.figure.frame.name === 'hug' && !s.leavingNpcs.has(sia)) {
            f.siaHolds = true;
            f.siaStart = { x: sia.x, y: sia.y };
          }
          if (sia.figure.frame.name === 'flee-up-right' && s.leavingNpcs.has(sia) && f.siaStart &&
            Math.hypot(sia.x - f.siaStart.x, sia.y - f.siaStart.y) > 32) f.siaEscapesWithLantern = true;
        }
        if (s.festivalRaiders.length && !f.cast.length) {
          f.cast = s.festivalRaiders.map(raider => raider.enemy);
          f.evacuated = [...s.leavingNpcs.keys()].map(n => n.def.id).sort();
        }
        // 연출 속 권속은 싸우는 적이 아니다
        if (s.festivalRaiders.length && s.enemies.length) f.fought = true;
      }
      s.joystick.vector.set(0, 0);
      return !!s.opening;
    })()`);
    if (!running) break;
  }
  const result = await evaluate(`(() => {
    const f = window.__fest;
    return { playing: f.playing, named: f.named, hudHidden: f.hudHidden, noEnemies: f.noEnemies, lanterns: f.lanterns > 10, raiders: f.raiders, evacuated: f.evacuated,
      notEnemies: !f.fought, talked: f.talked > 30, attacked: f.attacked, ended: !window.__game.scene.getScene('game').opening,
      seen: __saves.getItem('untitled-rpg.festival'), siaHolds: f.siaHolds, siaEscapesWithLantern: f.siaEscapesWithLantern };
  })()`);
  assert.deepEqual(result, { playing: true, named: ['doran', 'eila', 'herman', 'linea', 'merina', 'rosetta', 'ruan', 'serena', 'sia', 'teon', 'vernel'],
    hudHidden: true, noEnemies: true, lanterns: true, raiders: 7,
    evacuated: ['doran', 'eila', 'herman', 'linea', 'merina', 'rosetta', 'serena', 'sia', 'vernel'],
    notEnemies: true, talked: true, attacked: false, ended: true, seen: 'seen', siaHolds: true, siaEscapesWithLantern: true });
  // 광장을 다시 열지 않고 연출에서 본 적이 전투에 참여한다.
  const after = await evaluate(`(async () => {
    const g = window.__game; let t = window.__fest.t;
    for (let i = 0; i < 400; i++) {
      g.step(t += 16, 16); const s = g.scene.getScene('game');
      if (s.sys.isActive() && s.minimap && !s.traveling && !s.opening) break;
      await new Promise(r => setTimeout(r, 5));
    }
    const s = g.scene.getScene('game');
    const r = { map: s.mapId, festival: s.playFestival, enemies: s.enemies.filter(e => e.character.alive).length,
      sameEnemies: window.__fest.cast.every(enemy => s.raidEnemies.has(enemy)),
      residentsTalkable: s.interactables.some(spot => spot.id === 'npc-sia' || spot.id === 'npc-serena'),
      hud: s.hud.hpText.visible };
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.festival');
    return r;
  })()`);
  assert.deepEqual(after, { map: 'village', festival: false, enemies: 7, sameEnemies: true, residentsTalkable: false, hud: true });
});

test('패링 2단(1배) < 패링 3단(1.5배) < 저스트 회피 일섬(3배) 순으로 강하다', async () => {
  await load('south-field');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.length >= 1; })()`));
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const e = s.enemies[0];
    s.enemies = [e];
    e.character.setMaxHp(800, true);
    p.face(1); p.sprite.setAttackFacing('right');
    s.derived.critChance = 0;
    s.stats = { ...s.stats, damageMin: 10, damageMax: 10 };
    const hitWith = (tier, dodge) => {
      step(30);
      e.character.placeAt(p.x + 80, p.y);
      s.absorb = tier > 0 ? { tier, element: 'force', charged: false } : { tier: 0, element: 'force', charged: false };
      s.comboStage = 0; s.comboExpiresAt = 0; s.nextAttackAt = 0;
      const before = e.character.hp;
      if (dodge) { s.onJustDodge(e); s.hitStopLeft = 0; s.slowMotionLeft = 0; }
      s.startAttack(s.now, 1, 0);
      step(15);
      return before - e.character.hp;
    };
    const tier0 = hitWith(0, false);
    const tier2 = hitWith(2, false);
    const dodgeCounter = hitWith(0, true);
    const tier3 = hitWith(3, false);
    return { tier0, tier2, dodgeCounter, tier3 };
  })()`);
  assert.ok(result.tier0 > 0, JSON.stringify(result));
  assert.ok(result.tier2 > result.tier0, JSON.stringify(result));
  assert.ok(result.tier3 > result.tier2, `패링 3단(1.5배) > 패링 2단(1배): ${JSON.stringify(result)}`);
  assert.ok(result.dodgeCounter > result.tier3, `회피 일섬(3배) > 패링 3단(1.5배): ${JSON.stringify(result)}`);
});

test('여관의 로제타에게 쉬어 가거나 집 침대에서 쉬면 체력이 차고, 처음 화면에서 시작하면 그곳에서 이어진다', async () => {
  await load('in-inn');
  const inn = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    __saves.removeItem('untitled-rpg.rest');
    __saves.removeItem('untitled-rpg.quests');
    s.quests = {};
    s.player.hp = 10;
    const rosetta = s.npcs.find(n => n.def.id === 'rosetta');
    s.openDialogue(rosetta.spot);
    while (s.dialogue.isOpen) s.dialogue.advance();
    const asked = s.storyChoice.isOpen;
    s.storyChoice.accept();
    return { asked, hp: s.player.hp, max: s.player.maxHp, saved: JSON.parse(__saves.getItem('untitled-rpg.rest')).point };
  })()`);
  assert.equal(inn.asked, true, '평소 대화 뒤 쉬어 갈지 묻는다');
  assert.equal(inn.hp, inn.max);
  assert.equal(inn.saved, 'inn');

  await load('in-home');
  const home = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    const bed = s.interactables.find(i => i.id === 'rest-home');
    s.player.placeAt(bed.x, bed.y + 30);
    let t = performance.now();
    for (let i = 0; i < 3; i++) g.step(t += 16, 16);
    const label = s.attackButton.text.text;
    s.openDialogue(bed);
    const asked = s.storyChoice.isOpen;
    s.storyChoice.accept();
    return { label, asked, saved: JSON.parse(__saves.getItem('untitled-rpg.rest')).point };
  })()`);
  assert.deepEqual(home, { label: '쉬기', asked: true, saved: 'home' });

  // 치유소 침대: 체력과 둔화를 회복하지만 다시 시작할 자리는 바꾸지 않는다.
  await load('in-clinic');
  const clinic = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    const bed = s.interactables.find(i => i.id === 'heal-clinic');
    s.player.placeAt(bed.x, bed.y + 30);
    s.player.hp = 5;
    s.slowedUntil = s.now + 99999;
    let t = performance.now();
    for (let i = 0; i < 3; i++) g.step(t += 16, 16);
    const label = s.attackButton.text.text;
    s.openDialogue(bed);
    const base = s.stats.maxHp;
    return { label, full: s.player.hp === s.player.maxHp, boosted: s.player.maxHp === base + s.herb && s.herb > 0, slowed: s.now < s.slowedUntil, saved: JSON.parse(__saves.getItem('untitled-rpg.rest')).point };
  })()`);
  // 에일라와 평소 대화를 마치면 치료해 줄지 묻고, 받으면 체력이 찬다.
  const eilaHeal = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const eila = s.npcs.find(n => n.def.id === 'eila');
    s.player.hp = 5;
    s.openDialogue(eila.spot);
    while (s.dialogue.isOpen) s.dialogue.advance();
    const asked = s.storyChoice.isOpen;
    s.storyChoice.accept();
    return { asked, full: s.player.hp === s.player.maxHp };
  })()`);
  assert.deepEqual(eilaHeal, { asked: true, full: true });
  assert.deepEqual(clinic, { label: '치료받기', full: true, boosted: true, slowed: false, saved: 'home' });

  // 약초 기운은 맵을 옮겨도 이어지고, 처음 맞으면 사라진다.
  await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    s.scene.restart({ map: 'south-field', hp: s.player.hp, herb: s.herb }); g.step(performance.now(), 16);
  })()`);
  // 남쪽 들판의 몬스터 그림을 읽고 몬스터가 생길 때까지 기다린다.
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.mapId === 'south-field' && s.enemies.length > 0; })()`));
  const herb = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const carried = s.mapId === 'south-field' && s.herb > 0 && s.player.maxHp === s.stats.maxHp + s.herb && s.player.hp === s.player.maxHp;
    const enemy = s.enemies[0], c = enemy.character, p = s.player;
    c.placeAt(p.x - 60, p.y); c.facing = 1;
    p.invulnerableUntil = 0;
    const struck = s.onEnemyStrike(enemy);
    return { carried, struck, gone: s.herb === 0 && p.maxHp === s.stats.maxHp, hp: p.hp <= s.stats.maxHp };
  })()`);
  assert.deepEqual(herb, { carried: true, struck: true, gone: true, hp: true });

  // 처음 화면에서 시작하면 마지막으로 쉰 시온의 집 안에서 시작한다.
  // 저장된 진행이 없으면 처음 화면이 세계관 프롤로그부터 틀어 주므로(이 테스트만 돌릴 때), 본 것으로 적어 둔다.
  await evaluate(`__saves.setItem('untitled-rpg.prologue', 'seen'); true`);
  const search = '?test=' + ++navigation;
  await leaveTo(search);
  await until(() => evaluate(`location.search === ${JSON.stringify(search)} && !!window.__game?.scene.isActive('title')`));
  await evaluate(`window.__game.scene.getScene('title').start()`);
  await until(() => evaluate(`!!window.__game.scene.getScene('game')?.damageNumbers && window.__game.scene.isActive('game')`));
  const resumed = await evaluate(`(() => { const s = window.__game.scene.getScene('game'); return { map: s.mapId, walkable: s.walkArea.contains(s.player.x, s.player.y) }; })()`);
  assert.deepEqual(resumed, { map: 'in-home', walkable: true });
  await evaluate(`__saves.removeItem('untitled-rpg.rest'); __saves.removeItem('untitled-rpg.prologue'); window.__game.loop.sleep()`);
});


test('잡화점 구매·판매 탭은 한 개씩 거래하고 부족·한도를 막으며 거래 결과와 빈 상태를 보여 준다', async () => {
  await load('in-store');
  const result=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),m=s.itemPanel;
    const saved=__saves.getItem('untitled-rpg.inventory');
    s.inventory={gold:79,items:{'antidote-herb':1,'slime-gel':6,'iron-shard':2}};
    s.openItemPanel('shop');
    const objects=s.children.list.length, buyRows=m.visibleRows;
    m.rows[0].button.emit('pointerup');
    const bought={gold:s.inventory.gold,count:s.inventory.items['antidote-herb'],status:m.status.text};
    m.sellTab.emit('pointerup');const sellRows=m.visibleRows,sellNames=m.rows.filter(r=>r.name.visible).map(r=>r.name.text);
    m.rows[m.rows.findIndex(r=>r.name.text==='슬라임 점액')].button.emit('pointerup');
    const sold={gold:s.inventory.gold,count:s.inventory.items['slime-gel'],status:m.status.text};
    const bounds=[];
    for(const width of [960,1280,1728]){
      m.layout(width);
      bounds.push(m.rows.every(r=>!r.name.visible||(r.stock.getBounds().right<r.button.getBounds().left&&r.button.getBounds().right<width&&r.button.getBounds().bottom<m.status.getBounds().top)));
    }
    m.layout(s.scale.gameSize.width);
    s.inventory={gold:0,items:{}};m.refresh(s.inventory);m.buyTab.emit('pointerup');
    const blocked={enabled:!!m.rows[0].button.input.enabled,reason:m.rows[0].stock.text};
    m.rows[0].button.emit('pointerup');const noPurchase=s.inventory.gold===0&&!s.inventory.items['antidote-herb'];
    s.inventory={gold:100,items:{'antidote-herb':99}};m.refresh(s.inventory);
    const full={enabled:!!m.rows[0].button.input.enabled,reason:m.rows[0].stock.text};
    m.rows[0].button.emit('pointerup');const noOverflow=s.inventory.gold===100&&s.inventory.items['antidote-herb']===99;
    s.inventory={gold:999999,items:{'slime-gel':1}};m.refresh(s.inventory);m.sellTab.emit('pointerup');
    const goldCap=!m.rows[0].button.input.enabled;
    s.inventory={gold:0,items:{}};m.refresh(s.inventory);
    const empty=m.empty.visible&&m.visibleRows===0&&m.empty.text.includes('판매할');
    for(let i=0;i<5;i++){m.buyTab.emit('pointerup');m.sellTab.emit('pointerup');}
    const reused=s.children.list.length===objects;
    const now=s.now;s.update(0,50);const frozen=s.now===now;
    m.closeButton.emit('pointerup');
    if(saved===null)__saves.removeItem('untitled-rpg.inventory');else __saves.setItem('untitled-rpg.inventory',saved);
    return {buyRows,sellRows,sellNames,bought,sold,bounds,blocked,noPurchase,full,noOverflow,goldCap,empty,reused,frozen,closed:!m.isOpen};
  })()`);
  assert.equal(result.buyRows,2,'메리나는 해독 약초와 벼림 숫돌을 판다 (체력 회복은 물약 병)');assert.equal(result.sellRows,2,'승급 재료(철광석 조각)는 팔 수 없다');assert.ok(!result.sellNames.includes('철광석 조각'));
  assert.deepEqual([result.bought.gold,result.bought.count],[64,2]);assert.match(result.bought.status,/구매/);
  assert.deepEqual([result.sold.gold,result.sold.count],[68,5]);assert.match(result.sold.status,/판매/);
  assert.ok(result.bounds.every(Boolean));assert.equal(result.blocked.enabled,false);assert.match(result.blocked.reason,/골드/);
  assert.equal(result.full.enabled,false);assert.match(result.full.reason,/가득/);
  for(const key of ['noPurchase','noOverflow','goldCap','empty','reused','frozen','closed'])assert.equal(result[key],true,key);
});

test('창이 열려 있을 때 그 아래 전투 버튼 자리를 눌러도 버튼이 눌리지 않는다 (쉬어 가기 아래의 공명)', async () => {
  await load('in-inn');
  const at = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    __saves.removeItem('untitled-rpg.rest'); s.quests = {};
    s.setResonanceCharge(15); s.player.hp = 10;
    s.openDialogue(s.npcs.find(n => n.def.id === 'rosetta').spot);
    while (s.dialogue.isOpen) s.dialogue.advance();
    const c = s.resonanceButton.center, yes = s.storyChoice.yes.getBounds();
    const r = window.__game.canvas.getBoundingClientRect(), size = window.__game.scale.gameSize;
    return { open: s.storyChoice.isOpen, underYes: yes.contains(c.x, c.y),
      x: r.left + c.x * r.width / size.width, y: r.top + c.y * r.height / size.height };
  })()`);
  assert.equal(at.open, true);
  // 실제 마우스로 공명 버튼 가운데를 누른다. 이 자리는 쉬어 가기 버튼 위이기도 하다.
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
    await evaluate(`(() => { const g = window.__game; let t = performance.now(); for (let i = 0; i < 3; i++) g.step(t += 16, 16); return true; })()`);
  }
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    let t = performance.now(); for (let i = 0; i < 10; i++) g.step(t += 16, 16);
    const out = { choice: s.storyChoice.isOpen, resonating: s.resonating, charge: s.resonanceCharge, healed: s.player.hp === s.player.maxHp };
    __saves.removeItem('untitled-rpg.rest'); s.setResonanceCharge(0);
    return out;
  })()`);
  assert.equal(result.resonating, false, '공명이 쓰이지 않는다');
  assert.equal(result.charge, 15, '구슬도 그대로');
  if (at.underYes) assert.deepEqual([result.choice, result.healed], [false, true], '누른 곳의 창 버튼(쉬어 가기)만 동작한다');
});

test('대화를 넘기려고 공명·막기 버튼 자리를 눌러도, 대화가 닫힌 뒤 그 버튼이 쓰이지 않는다', async () => {
  await load('village');
  for (const name of ['resonanceButton', 'blockButton']) {
    const at = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      s.quests = {}; s.setResonanceCharge(15); s.parryReadyAt = 0; s.parryUntil = 0;
      s.openDialogue(s.npcs.find(n => n.def.id === 'vernel').spot);
      const c = s.${name}.center, r = window.__game.canvas.getBoundingClientRect(), size = window.__game.scale.gameSize;
      return { open: s.dialogue.isOpen, x: r.left + c.x * r.width / size.width, y: r.top + c.y * r.height / size.height };
    })()`);
    assert.equal(at.open, true);
    // 대화가 닫힐 때까지 같은 자리를 실제 마우스로 누른다(마지막 누름이 대화를 닫는다).
    for (let i = 0; i < 16; i++) {
      if (!await evaluate(`window.__game.scene.getScene('game').dialogue.isOpen`)) break;
      for (const type of ['mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
        await evaluate(`(() => { const g = window.__game; let t = performance.now(); for (let i = 0; i < 3; i++) g.step(t += 16, 16); return true; })()`);
      }
    }
    const result = await evaluate(`(() => {
      const g = window.__game, s = g.scene.getScene('game');
      let t = performance.now(); for (let i = 0; i < 10; i++) g.step(t += 16, 16);
      const out = { open: s.dialogue.isOpen, resonating: s.resonating, charge: s.resonanceCharge, parried: s.parryUntil > 0 };
      s.setResonanceCharge(0);
      return out;
    })()`);
    assert.deepEqual(result, { open: false, resonating: false, charge: 15, parried: false }, name);
  }
});

test('동료는 주인공을 따라오고, 가까운 적과 스스로 싸우며, 쓰러지면 다시 일어나고, 맵을 옮겨도 함께 온다', async () => {
  await load('south-field');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now(); const step = (n) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const before = !!s.companion;
    s.setCompanion('joan');
    const c = s.companion;
    const saved = __saves.getItem('untitled-rpg.companion');
    for (const e of s.enemies) e.character.placeAt(e.character.x + 6000, e.character.y);
    s.joystick.vector.set(1, 0); step(120); s.joystick.vector.set(0, 0); step(90);
    const follow = Math.hypot(c.x - p.x, c.y - p.y);
    p.invulnerableUntil = Infinity;
    const e = s.enemies[0]; e.character.placeAt(c.x + 60, c.y);
    const hp0 = e.character.hp; let hit = false;
    for (let i = 0; i < 400 && !hit; i++) { step(1); if (e.character.hp < hp0) hit = true; }
    c.receiveCombatHit(s.now, { x: c.x + 10, y: c.y }, 9999);
    const downed = c.downed;
    step(2);
    // 일어나기까지 기다리는 대신, 쓰러진 시각을 회복 시간만큼 앞당긴다.
    const stillDown = c.downed && s.companionDownAt !== undefined;
    s.companionDownAt -= 8000;
    step(2);
    return { before, name: c.def.name, saved, follow, hit, downed: downed && stillDown, revived: !c.downed && c.canFight };
  })()`);
  assert.equal(result.before, false, '정하기 전에는 동료가 없다');
  assert.equal(result.name, '조안');
  assert.equal(result.saved, 'joan');
  assert.ok(result.follow < 200, '걸어간 주인공을 따라온다: ' + result.follow);
  assert.equal(result.hit, true, '가까운 적을 스스로 친다');
  assert.equal(result.downed, true);
  assert.equal(result.revived, true, '쓰러져도 잠시 뒤 다시 일어난다');
  const after = await evaluate(`(async () => {
    const g = window.__game; let s = g.scene.getScene('game');
    s.travel(s.map.exits.find(x => x.to === 'village'));
    for (let i = 0; i < 400; i++) {
      await new Promise(r => setTimeout(r, 10)); g.step(performance.now(), 16); s = g.scene.getScene('game');
      if (s.mapId === 'village' && s.sys.isActive() && s.minimap && !s.traveling) break;
    }
    const near = s.companion && Math.hypot(s.companion.x - s.player.x, s.companion.y - s.player.y);
    s.setCompanion(undefined);
    return { map: s.mapId, near, gone: !s.companion && __saves.getItem('untitled-rpg.companion') === null };
  })()`);
  assert.equal(after.map, 'village');
  assert.ok(after.near < 250, '맵을 옮기면 주인공 곁에 함께 선다: ' + after.near);
  assert.equal(after.gone, true, '떠나보내면 사라지고 저장도 지운다');
});

test('여관 휴식 창은 회복량·다음 위치를 보여 주고 취소 시 유지하며 확인 시 한 번만 회복·저장한다', async () => {
  await load('in-inn');
  const result=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),m=s.storyChoice;
    __saves.removeItem('untitled-rpg.rest');s.quests={};s.player.hp=10;
    const n=s.npcs.find(n=>n.def.id==='rosetta');
    const ask=()=>{s.openDialogue(n.spot);while(s.dialogue.isOpen)s.dialogue.advance();};
    ask();const summary=m.summary.text, title=m.title.text;
    const now=s.now;s.update(0,50);const frozen=s.now===now;
    const bounds=[];
    for(const width of [960,1280,1728]){
      m.layout(width);const a=m.no.getBounds(),b=m.yes.getBounds();
      bounds.push(a.left>=0&&a.right<b.left&&b.right<=width&&a.bottom<=720&&b.bottom<=720&&m.summary.getBounds().bottom<m.hint.y);
    }
    m.layout(s.scale.gameSize.width);m.no.emit('pointerup');
    const cancelled=!m.isOpen&&s.player.hp===10&&__saves.getItem('untitled-rpg.rest')===null;
    ask();m.yes.emit('pointerup');
    const accepted=!m.isOpen&&s.player.hp===s.player.maxHp&&JSON.parse(__saves.getItem('untitled-rpg.rest')).point==='inn';
    s.player.hp=10;m.accept();const once=s.player.hp===10;
    __saves.removeItem('untitled-rpg.rest');
    return {summary,title,frozen,bounds,cancelled,accepted,once};
  })()`);
  assert.match(result.title,/여관/);assert.match(result.summary,/10 \/ /);assert.match(result.summary,/다음 시작 위치/);
  assert.ok(result.bounds.every(Boolean));
  for(const key of ['frozen','cancelled','accepted','once'])assert.equal(result[key],true,key);
});

test('마을 돌담은 긴 이동·회피 거리도 막고 세 문은 통과하며 지도와 미니맵에도 표시된다', async () => {
  await load('village');
  // 담과 문의 자리는 게임의 담 상수에서 계산한다(맵 배율·담 위치가 바뀌어도 따라간다).
  const L = mapLength, E = VILLAGE_EDGE, G = VILLAGE_GATES;
  const westStart = { x: WALL_INNER_LEFT + L(48), y: L(700) }, eastStart = { x: WALL_INNER_RIGHT - L(48), y: L(750) };
  const eastGate = { x: G.east.x - L(108), y: (G.east.top + G.east.bottom) / 2 };
  const plaza=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game');
    const out={x:0,y:0,set(x,y){this.x=x;this.y=y;return this;}};
    const move=(x,y,dx,dy)=>{s.walkArea.move(x,y,dx,dy,out);return {x:out.x,y:out.y};};
    const west=move(${westStart.x},${westStart.y},${-L(400)},0),east=move(${eastStart.x},${eastStart.y},${L(500)},0),south=move(${L(800)},${L(1580)},0,${L(400)});
    const gates=[move(${L(200)},${L(1050)},${-L(100)},0),move(${eastGate.x},${eastGate.y},${L(120)},0),move(${L(1180)},${L(1520)},0,${L(100)})];
    const bodyBounds=[];
    const bodyInside=[west,east].every((point,i)=>{
      s.player.placeAt(point.x,point.y);
      return [[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,-1],[0,1]].every(([dx,dy])=>{
        s.player.sprite.setMovement(dx,dy);
        s.player.sprite.play('hero-walk');
        const body=s.player.sprite.getBounds(),shadow=s.player.shadow.getBounds();
        bodyBounds.push({i,dx,dy,body,shadow,image:s.player.sprite.image.getBounds()});
        // 몸과 그림자가 담의 안쪽 면을 넘지 않는다.
        return i===0?Math.min(body.left,shadow.left)>=${E.left + WALL_HALF_WIDTH}:Math.max(body.right,shadow.right)<=${E.right - WALL_HALF_WIDTH + 2};
      });
    });
    const treesInside=s.children.list.filter(o=>o.name==='village-prop-oak'||o.name==='village-prop-pine')
      .every(o=>{const b=o.getBounds();return b.left>=${E.left + L(52)}&&b.right<=${E.right - L(50)};});
    const wallCount=s.children.list.filter(o=>o.name==='village-wall').length;
    const posts=s.children.list.filter(o=>o.name==='village-gate-west'||o.name==='village-gate-east').length;
    s.openWorldMap();
    const shared=s.worldMap.preview.key===s.minimap.preview.key;
    s.worldMap.close();
    return {west,east,south,gates,wallCount,posts,shared,bodyInside,treesInside,bodyBounds};
  })()`);
  assert.equal(plaza.bodyInside,true,JSON.stringify(plaza.bodyBounds));assert.equal(plaza.treesInside,true);
  // 담 안쪽 경계(담 반폭 + 캐릭터 여유)에서 멈춘다.
  assert.ok(plaza.west.x>=WALL_INNER_LEFT&&plaza.west.x<WALL_INNER_LEFT+L(14),JSON.stringify(plaza.west));
  assert.ok(plaza.east.x<=WALL_INNER_RIGHT&&plaza.east.x>WALL_INNER_RIGHT-L(14),JSON.stringify(plaza.east));
  assert.ok(plaza.south.y<=L(1656)&&plaza.south.y>L(1640),JSON.stringify(plaza.south));
  // 세 문은 막지 않는다.
  for (const [i, expected] of [{x:L(100),y:L(1050)},{x:eastGate.x+L(120),y:eastGate.y},{x:L(1180),y:L(1620)}].entries()) {
    assert.ok(Math.hypot(plaza.gates[i].x-expected.x,plaza.gates[i].y-expected.y)<1e-6,JSON.stringify([plaza.gates[i],expected]));
  }
  assert.ok(plaza.wallCount>30&&plaza.wallCount<90);assert.equal(plaza.posts,4);assert.equal(plaza.shared,true);
  await load('village-north');
  const north=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),out={x:0,y:0,set(x,y){this.x=x;this.y=y;return this;}};
    s.walkArea.move(${L(850)},${L(350)},0,${-L(400)},out);
    return {y:out.y,walls:s.children.list.filter(o=>o.name==='village-wall').length};
  })()`);
  assert.ok(north.y>=E.north+L(6)&&north.y<E.north+L(22),JSON.stringify(north));assert.ok(north.walls>30);
});

test('일반 병사들은 그림을 공유하고 세 문에 두 명씩 서며 순찰·8방향 모션·대화가 동작한다', async () => {
  await load('village');
  await evaluate(`__saves.removeItem('untitled-rpg.quests')`);
  await load('village');
  const plaza=await evaluate(`(()=>{
    const s=window.__game.scene.getScene('game'),guards=s.npcs.filter(n=>n.def.skin==='soldier');
    const start=new Map(guards.map(n=>[n.def.id,{x:n.x,y:n.y}]));
    const moved=Object.fromEntries(guards.map(n=>[n.def.id,0]));
    s.player.placeAt(1180,380);
    for(let i=0;i<1100;i++){
      s.update(i*16,16);
      for(const n of guards){const p=start.get(n.def.id);moved[n.def.id]=Math.max(moved[n.def.id],Math.hypot(p.x-n.x,p.y-n.y));}
    }
    const posts=guards.filter(n=>n.def.gate),patrol=guards.filter(n=>n.def.wander);
    const frames=[];const n=guards[0];
    for(const d of ['down','left','right','up','down-left','down-right','up-left','up-right'])for(let p=0;p<4;p++){
      n.direction=d;n.showFrame(p);frames.push(n.figure.texture.key+':'+n.figure.frame.name);
    }
    n.showFrame(0);
    const shared=guards.every(g=>g.walk===n.walk);
    const textures=Object.keys(s.textures.list).filter(k=>k.startsWith('npc-soldier-'));
    s.player.placeAt(n.spot.x,n.spot.y+20);s.openDialogue(n.spot);
    const dialogue={open:s.dialogue.isOpen,name:s.dialogue.nameText.text,key:s.dialogue.portrait.texture.key};
    while(s.dialogue.isOpen)s.dialogue.advance();
    return {count:guards.length,posts:posts.length,patrol:patrol.length,stationary:posts.every(n=>moved[n.def.id]===0),
      walking:patrol.every(n=>moved[n.def.id]>20),onGround:guards.every(n=>s.walkArea.contains(n.x,n.y)),
      frames:new Set(frames).size,shared,textures,dialogue};
  })()`);
  assert.deepEqual([plaza.count,plaza.posts,plaza.patrol],[8,6,2]);
  for(const key of ['stationary','walking','onGround','shared'])assert.equal(plaza[key],true,key);
  // 병사는 여럿이어도 그림을 나눠 쓴다: 걷기(정면·대각선), 전투, 쓰러짐 시트 하나씩.
  assert.equal(plaza.frames,32);assert.deepEqual([...plaza.textures].sort(),['npc-soldier-cardinal','npc-soldier-combat','npc-soldier-diagonal','npc-soldier-fallen']);
  assert.deepEqual(plaza.dialogue,{open:true,name:'서문 병사',key:'portrait-soldier'});
  await load('village-north');
  const north=await evaluate(`(()=>{const s=window.__game.scene.getScene('game');return s.npcs.filter(n=>n.def.skin==='soldier').map(n=>({wander:n.def.wander,clear:s.walkArea.contains(n.x,n.y)}));})()`);
  assert.equal(north.length,2);assert.ok(north.every(n=>n.wander>0&&n.clear));
});

test('물약 병 버튼은 등록 없이 남은 횟수만큼 마시고, 메뉴 입력은 버리며, 치유소에서 가득 차고 재시작해도 남는다', async () => {
  await load('village');
  const result=await evaluate(`(()=>{
    const g=window.__game,s=g.scene.getScene('game');
    __saves.removeItem('untitled-rpg.flask');
    s.flask={left:2,extraCharges:0,extraHeal:0};s.nextFlaskAt=0;s.refreshInventory();
    s.player.setMaxHp(200,true);s.player.hp=10;s.drawHud();
    const tick=(n=1)=>{for(let i=0;i<n;i++)s.update(0,50);};
    const noSlots={lunch:s.lunchButton===undefined,panel:s.quickSlotPanel===undefined,label:s.potionButton.text.text,icon:s.potionButton.icon.frame.name};
    s.potionButton.pressed=true;tick();
    const first={hp:s.player.hp,left:s.flask.left,label:s.potionButton.text.text,shade:s.potionButton.cooldownShade.visible};
    // 마시면 회복 빛이 시온 몸에 돌다가 사라진다.
    const glowObj=s.player.getByName('potion-recovery');
    const glowShown=!!(glowObj?.active&&glowObj.visible&&glowObj.parentContainer===s.player);
    const figure = s.player.sprite;
    const drink = [figure.image.frame.name];
    tick(3); drink.push(figure.image.frame.name);
    tick(4); drink.push(figure.image.frame.name);
    s.potionButton.pressed=true;tick();const tooSoon=s.player.hp===60&&s.flask.left===1;
    tick(30);s.potionButton.pressed=true;tick();
    const second={hp:s.player.hp,left:s.flask.left,saved:JSON.parse(__saves.getItem('untitled-rpg.flask')).left};
    figure.setMovement(1,0);
    const drinkInterrupted = !figure.image.frame.name.startsWith('potion-');
    figure.setMovement(0,0);
    tick(30);s.potionButton.pressed=true;tick();s.hud.turns.flush();const empty=s.player.hp===110&&s.flask.left===0&&s.hud.callout.text.includes('비었다');
    s.healAtClinic();const refilled={left:s.flask.left,label:s.potionButton.text.text};
    s.player.hp=10;s.drawHud();
    s.openPause();s.potionButton.pressed=true;tick(2);s.pauseMenu.close();tick(2);
    const noBufferedUse=s.player.hp===10&&s.flask.left===2;
    const guard=s.npcs.find(n=>n.def.skin==='soldier');s.openDialogue(guard.spot);
    s.potionButton.pressed=true;while(s.dialogue.isOpen)s.dialogue.advance();tick(2);
    const dialogueCleared=s.player.hp===10&&s.flask.left===2;
    s.potionButton.pressed=true;tick();
    s.scene.restart();g.step(performance.now(),16);g.step(performance.now()+16,16);
    const restored=s.flask.left;
    const layouts=[];
    for(const width of [960,1280,1728])for(const size of ['small','normal','large']){
      // 4:3(960) 화면의 '크게' 버튼은 물약 버튼이 조이스틱 쉬는 자리에 가까워지므로 뺀다(tools/button-layout.test.mjs와 같다).
      if(width===960&&size==='large')continue;
      s.applySettings({...s.settings,buttonSize:size,joystickSize:'large'});
      const original=s.scale.gameSize.width;s.scale.gameSize.width=width;s.layout();
      const a=s.potionButton,other=[s.attackButton,s.dodgeButton,s.blockButton,s.resonanceButton,...s.skillButtons];
      layouts.push(a.image.x-a.size*1.2>=0&&a.image.x+a.size*1.2<=width&&a.image.y+a.size*1.2<=720&&
        other.every(b=>Math.hypot(a.image.x-b.image.x,a.image.y-b.image.y)>=(a.size+b.size)*1.2+4)&&
        Math.hypot(a.image.x-s.joystick.centerX,a.image.y-s.joystick.centerY)>a.size*1.2+s.joystick.size*1.35);
      s.scale.gameSize.width=original;
    }
    s.applySettings({...s.settings,buttonSize:'normal',joystickSize:'normal'});
    __saves.removeItem('untitled-rpg.flask');
    const glowFaded=!!glowObj&&!glowObj.active&&!glowObj.visible;
    return {glow:glowShown&&glowFaded,drink,drinkInterrupted,noSlots,first,tooSoon,second,empty,refilled,noBufferedUse,dialogueCleared,restored,layouts};
  })()`);
  assert.deepEqual(result.noSlots,{lunch:true,panel:true,label:'물약 2/2',icon:'potion'},'등록 칸 없이 물약 병 하나');
  assert.deepEqual(result.first,{hp:60,left:1,label:'물약 1/2',shade:true});
  assert.deepEqual(result.second,{hp:110,left:0,saved:0});
  assert.deepEqual(result.drink,['potion-front-raise','potion-front-sip','potion-front-lower']);
  assert.equal(result.drinkInterrupted,true);
  assert.deepEqual(result.refilled,{left:2,label:'물약 2/2'},'치유소에서 가득 찬다');
  for(const key of ['glow','tooSoon','empty','noBufferedUse','dialogueCleared'])assert.equal(result[key],true,key);
  assert.equal(result.restored,1,'남은 횟수는 저장된다');
  assert.ok(result.layouts.every(Boolean));
});

test('회피·막기는 원형 대기가 줄어들고 메뉴에서는 멈추며 저스트 회피 시 회피 대기가 30% 단축된다', async () => {
  // 마을에서는 싸우지 않을 때 회피 대기가 1초라, 기존 대기를 재는 이 검사는 사냥터에서 한다.
  await load('south-field&companion=none');
  await evaluate(`(() => { for (const e of window.__game.scene.getScene('game').enemies) e.character.placeAt(-9999, -9999); return true; })()`);
  const result=await evaluate(`(()=>{
    const s=window.__game.scene.getScene('game');
    const tick=(n=1)=>{for(let i=0;i<n;i++)s.update(0,50);};
    const state=b=>({seconds:b.cooldownSeconds,step:b.cooldownStep,visible:b.cooldownShade.visible});
    // 앞 테스트(캐릭터 창)가 저장한 민첩 포인트가 회피 대기를 줄이지 않게 기본 배율로 맞춘다.
    s.derived.dodgeCooldown=1;
    // 게임 시계가 소수 ms에서 시작해도(실제 프레임 간격에 따라 달라진다) 남은 초가 1초 더 보이지 않아야 한다.
    s.now=1573.3629902798957;
    s.dodgeButton.pressed=true;tick();const dodge=state(s.dodgeButton);
    tick(30);const half=state(s.dodgeButton);
    s.openPause();const pausedAt=s.now;tick(20);
    const frozen=s.now===pausedAt&&s.dodgeButton.cooldownStep===half.step;s.pauseMenu.close();
    // 남은 1.5초에서 전체 대기(3초)의 30%(0.9초) 단축 → 한 걸음(50ms) 뒤 0.55초 남음
    s.onJustDodge({interrupt(){}});s.hitStopLeft=0;s.slowMotionLeft=0;tick();
    const refunded=state(s.dodgeButton);
    s.dodgeReadyAt=0;s.derived.dodgeCooldown=.5;s.dodgeButton.pressed=true;tick();const dex=state(s.dodgeButton);
    tick(8);s.blockButton.pressed=true;tick();const block=state(s.blockButton);
    // 헛막기 대기 BLOCK.cooldownMs(450ms)의 절반: 25ms씩 9번
    for(let i=0;i<9;i++)s.update(0,25);const blockHalf=state(s.blockButton);
    tick(12);const blockDone=state(s.blockButton);
    const a=s.dodgeButton.cooldownText.getBounds(),c=s.dodgeButton.text.getBounds();
    const labels=a.bottom<c.top&&c.bottom<s.dodgeButton.image.y+s.dodgeButton.size;
    return {dodge,half,frozen,refunded,dex,block,blockHalf,blockDone,labels};
  })()`);
  assert.deepEqual(result.dodge,{seconds:3,step:360,visible:true});
  assert.equal(result.half.seconds,2);assert.ok(Math.abs(result.half.step-180)<=1);
  assert.equal(result.frozen,true);
  assert.equal(result.refunded.visible,true);assert.equal(result.refunded.seconds,1);assert.ok(Math.abs(result.refunded.step-66)<=1);
  assert.equal(result.dex.seconds,2);assert.equal(result.dex.step,360);
  assert.equal(result.block.visible,true);assert.equal(result.block.step,360);
  assert.ok(Math.abs(result.blockHalf.step-180)<=1);assert.equal(result.blockDone.visible,false);
  assert.equal(result.labels,true);
});

test('캐릭터 창·장비창·대장간은 기존 아이템과 승급·장신구 아이콘을 원본 비율로 재사용한다', async () => {
  await load('village');
  const result=await evaluate(`(()=>{
    const s=window.__game.scene.getScene('game');
    s.inventory={gold:1000,items:{'iron-shard':3,'antidote-herb':2,'slime-gel':4}};
    s.character.gear={enhance:{weapon:0,head:0,body:0,hands:0,feet:0},rank:{weapon:1,head:1,body:1,hands:1,feet:1},bag:{'clover-charm':1,'blue-bead':1},equipped:{accessory1:'wildflower-bracelet'}};
    s.openCharacterPanel('items');const m=s.characterPanel;
    const read=c=>({key:c.image.texture.key,frame:c.image.frame.name,image:c.image.visible,glyph:c.glyph.text,
      fits:Math.abs(Math.max(c.image.displayWidth,c.image.displayHeight)-c.size*.82)<.01});
    const cells=Object.fromEntries(m.entries.map((e,i)=>[e.id,read(m.cells[i])]));
    const details={};m.entries.forEach((e,i)=>{m.selectCell(i);details[e.id]=read(m.detailIcon);});
    m.close();s.openCharacterPanel('equip');
    const weapon=read(m.slots[0].icon),body=read(m.slots[2].icon),acc=read(m.slots[5].icon);
    m.close();s.openCharacterPanel('items',true);
    m.switchShopTab('buy');
    const shop=Object.fromEntries(m.entries.map((e,i)=>[e.id,read(m.cells[i])]));m.close();
    const textures=Object.keys(s.textures.list).length;
    for(let i=0;i<3;i++){s.openCharacterPanel('items');m.close();}
    return {cells,details,weapon,body,acc,shop,reused:Object.keys(s.textures.list).length===textures};
  })()`);
  for(const id of ['slime-gel']){
    for(const group of [result.cells,result.details]){
      assert.deepEqual(group[id],{key:'item-icons',frame:id,image:true,glyph:'',fits:true});
    }
  }
  assert.equal(result.cells['clover-charm'].image,true);
  assert.equal(result.cells['blue-bead'].image,true);
  for(const [cell,id] of [[result.weapon,'iron-sword'],[result.body,'leather-armor']]){
    assert.equal(cell.key,'item-icons');assert.equal(cell.frame,id);assert.equal(cell.image,true);assert.equal(cell.fits,true);
  }
  assert.equal(result.acc.image,true);
  assert.equal(result.shop['clover-charm'].image,true);
  assert.equal(result.reused,true);
});

test('무기 강화는 외형을 바꾸지 않고, 무기 승급이 별도 레이어와 칼집 손잡이·잔상·저장에 반영된다', async () => {
  await load('village');
  const result=await evaluate(`(()=>{
    const g=window.__game,s=g.scene.getScene('game'),h=s.player.sprite;
    s.inventory={gold:2000,items:{'iron-shard':4,'slime-gel':4}};
    s.openCharacterPanel('items',true);
    for(let i=0;i<3;i++)s.enhanceGearSlot('weapon');
    const enhanceKeepsWood=h.weapon==='wooden-sword'&&s.character.gear.enhance.weapon===3;
    s.characterPanel.switchShopTab('promote');
    // 1장 도란의 검 완료 전에는 승급이 잠겨 있다.
    s.promoteGearSlot('weapon');
    const lockedBeforeQuest=s.character.gear.rank.weapon===0&&h.weapon==='wooden-sword'&&!s.upgradeCelebration.isOpen;
    s.quests['first-sword']={status:'done',count:1};
    const beforeAttack = [s.derived.damageMin, s.derived.damageMax].join('–');
    s.promoteGearSlot('weapon');
    const panel = s.upgradeCelebration;
    const attack = panel.notice.rows.find(row => row.label === '공격력');
    const strength = panel.notice.rows.find(row => row.label === '힘');
    const scale = panel.notice.rows.find(row => row.label === '공격력 배율');
    const gains = { title: panel.title.text, strength: strength?.change, scale, attack, beforeAttack,
      afterAttack: [s.derived.damageMin, s.derived.damageMax].join('–') };
    panel.confirmButton.emit('pointerup');
    const didNotSkip = panel.isOpen;
    s.onBackButton();
    const shopStayed = s.characterPanel.isOpen && !panel.isOpen;
    s.characterPanel.close();
    h.play('hero-idle');const promoted=h.weapon==='iron-sword'&&h.weaponFront.frame.name==='iron-sword-hilt'&&!h.weaponBack.visible;
    const errors=[];
    for(const weapon of ['wooden-sword','iron-sword']){
      h.setWeapon(weapon);
      for(const facing of ['left','right','down-left','down-right','up-left','up-right'])for(const action of ['attack1','attack2','attack3','dodge']){
        h.setAttackFacing(facing);h.setFlipX(facing.includes('left'));h.play('hero-'+action);
        for(let i=0;i<8;i++){
          h.advance(30);const f=h.frame,b=h.getBlade(),matrix=h.image.getWorldTransformMatrix(),body=h.getWorldTransformMatrix();
          const expected=p=>matrix.transformPoint(p.x-f.originX*f.w,p.y-f.originY*f.h);
          // 공격 중 몸이 늘었다 줄어들어도(attackBodyMotion) 코등이는 몸을 따라가고 칼날은 원래 배율(f.scale) 그대로다.
          // 휘두름 탄성(attackSwordAngle)은 주먹(grip)을 축으로 칼끝만 돌린다(원근 무기 자세 제외).
          const angle=action!=='dodge'&&!f.weaponPerspective&&Math.abs(h.attackSwordAngle)>1e-4?h.attackSwordAngle:0;
          const pivot=f.grip??f.blade.base,turn=q=>({x:pivot.x+(q.x-pivot.x)*Math.cos(angle)-(q.y-pivot.y)*Math.sin(angle),y:pivot.y+(q.x-pivot.x)*Math.sin(angle)+(q.y-pivot.y)*Math.cos(angle)});
          const bb=turn(f.blade.base),bt=turn(f.blade.tip);
          const sx=f.scale*(h.image.scaleX<0?-1:1),local={x:h.image.x+(bb.x-f.originX*f.w)*h.image.scaleX+(bt.x-bb.x)*sx,
            y:h.image.y+(bb.y-f.originY*f.h)*h.image.scaleY+(bt.y-bb.y)*f.scale};
          // 검이 몸과 함께 그려진 자세(bakedWeapon)는 칼도 그림 전체와 똑같이 늘고 줄어든다.
          const a=expected(f.blade.base),z=f.bakedWeapon?expected(f.blade.tip):body.transformPoint(local.x,local.y);
          errors.push(Math.hypot(a.x-b.base.x,a.y-b.base.y),Math.hypot(z.x-b.tip.x,z.y-b.tip.y));
        }
      }
    }
    h.setWeapon('iron-sword');h.play('hero-attack1');h.advance(50);
    // 공격 잔상은 검이 함께 그려진 몸 한 장, 회피 잔상은 몸과 따로 그린 검 조각을 복사한다.
    const shown=o=>o.list.filter(c=>c.visible).map(c=>c.texture.key+':'+c.frame.name);
    const attackGhost=h.spawnGhost(s.player.x,s.player.y,0,0x9fc4ff,.3),attackCopies=shown(attackGhost),attackFrame=h.frame.name;attackGhost.destroy();
    h.play('hero-dodge');h.advance(150);
    const ghost=h.spawnGhost(s.player.x,s.player.y,0,0x9fc4ff,.3),copies=shown(ghost);
    h.setWeapon(undefined);const empty=!h.weaponFront.visible&&!h.weaponBack.visible&&Math.hypot(h.getBlade().tip.x-h.getBlade().base.x,h.getBlade().tip.y-h.getBlade().base.y)===0;
    h.spawnGhost(s.player.x,s.player.y,0,0x9fc4ff,.3,ghost);
    // 무기를 뺀 잔상: 무기 그림 조각은 모두 숨는다(손잡이를 덮는 주먹 그림이 있는 자세는 조각 순서가 달라 순서로 찾지 않는다).
    const weaponCopies=ghost.list.filter(o=>o.texture.key.startsWith('hero-weapons'));const emptyGhost=weaponCopies.length===2&&weaponCopies.every(o=>!o.visible);ghost.destroy();
    s.scene.restart();g.step(performance.now(),16);g.step(performance.now()+16,16);
    const restored=s.player.sprite.weapon==='iron-sword'&&s.character.gear.rank.weapon===1&&s.character.gear.enhance.weapon===3;
    return {enhanceKeepsWood,lockedBeforeQuest,promoted,gains,didNotSkip,shopStayed,maxError:Math.max(...errors),attackCopies,attackFrame,copies,empty,emptyGhost,restored};
  })()`);
  for(const key of ['enhanceKeepsWood','lockedBeforeQuest','promoted','empty','emptyGhost','restored'])assert.equal(result[key],true,key);
  assert.equal(result.gains.title, '장비 승급');
  // 무기 승급은 힘 대신 최종 공격력 배율(×1.25)을 준다.
  assert.equal(result.gains.strength, undefined);
  assert.deepEqual(result.gains.scale, { label: '공격력 배율', before: '×1', after: '×1.25', change: '+25%' });
  assert.equal(result.gains.attack.before, result.gains.beforeAttack);
  assert.equal(result.gains.attack.after, result.gains.afterAttack);
  assert.ok(Number(result.gains.afterAttack.split('–')[0]) > Number(result.gains.beforeAttack.split('–')[0]));
  assert.equal(result.didNotSkip, true);
  assert.equal(result.shopStayed, true);
  assert.ok(result.maxError<.001,JSON.stringify(result));
  assert.deepEqual(result.attackCopies,['hero-academy-attack-side6:'+result.attackFrame]);
  // 회피 잔상은 무기의 손잡이와 칼날 조각을 함께 복사한다(조각 순서는 자세마다 다르다).
  assert.ok(result.copies.includes('hero-weapons:iron-sword-grip')&&result.copies.includes('hero-weapons:iron-sword-blade'),JSON.stringify(result.copies));
});

test('네 검은 공격 자세마다 몸 그림에 제 모습으로 함께 그려지고, 튕겨내기 자세에서는 주먹이 손잡이를 쥔다', async () => {
  await load('village');
  const results = await evaluate(`(async () => {
    const { strikePoseStart } = await import('/src/entities/heroFrames.ts');
    const s = window.__game.scene.getScene('game'), h = s.player.sprite;
    // 칼날을 따라 그림의 색을 읽는다: 칼이 판정 좌표(blade) 위에 실제로 그려져 있는지, 검마다 다르게 칠했는지 본다.
    const bladePixels = () => {
      const f = h.frame, source = h.image.texture.getSourceImage(), canvas = document.createElement('canvas');
      canvas.width = f.w; canvas.height = f.h;
      const ctx = canvas.getContext('2d'); ctx.drawImage(source, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      return [.35, .5, .65].map(k => [...ctx.getImageData(Math.round(f.blade.base.x + (f.blade.tip.x - f.blade.base.x) * k),
        Math.round(f.blade.base.y + (f.blade.tip.y - f.blade.base.y) * k), 1, 1).data]);
    };
    const runs = [];
    for (const id of ['wooden-sword', 'iron-sword', 'short-sword', 'long-sword']) {
      h.setWeapon(id);
      const attacks = ['right', 'left', 'down-right', 'down-left', 'down', 'up'].flatMap(facing => [0, 1, 2].map(stage => {
        h.play('hero-idle'); h.setAttackFacing(facing); h.play('hero-attack' + (stage + 1));
        h.time = strikePoseStart(stage, facing); h.applyFrame();
        const blade = h.getBlade();
        return { facing, stage, baked: !!h.frame.bakedWeapon, key: h.image.texture.key, sheet: h.frame.texture, mirrored: h.image.scaleX < 0,
          layers: h.weaponFront.visible || h.weaponBack.visible || h.supportHand.visible,
          length: Math.hypot(blade.tip.x - blade.base.x, blade.tip.y - blade.base.y), pixels: bladePixels() };
      }));
      h.play('hero-idle');
      const grips = [[1, 0], [-1, 0]].flatMap(([dx, dy]) => [1, 2, 3].flatMap(tier => {
        h.setMovement(dx, dy); h.setGuarding(true); h.parryTier = tier; h.setGuardMode('deflect'); h.applyFrame();
        const cover = h.frame.gripCover;
        if (!cover) return [];
        const fist = h.supportHand, grip = h.weaponBack;
        const pm = grip.getWorldTransformMatrix(), hm = fist.getWorldTransformMatrix();
        const center = hm.transformPoint(cover.w / 2, cover.h / 2);
        const a = pm.transformPoint(-grip.displayOriginX, 0), b = pm.transformPoint(-grip.displayOriginX + grip.width, 0);
        const span = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / span, uy = (b.y - a.y) / span;
        return [{ dx, tier, frame: h.frame.name, front: h.weaponFront.frame.name, grip: grip.frame.name, mirrored: fist.scaleX < 0,
          visible: fist.visible && grip.visible && h.weaponFront.visible,
          depth: h.list.indexOf(h.image) < h.list.indexOf(grip) && h.list.indexOf(grip) < h.list.indexOf(fist) && h.list.indexOf(fist) < h.list.indexOf(h.weaponFront),
          throughFist: Math.abs((center.x - a.x) * uy - (center.y - a.y) * ux), alongGrip: ((center.x - a.x) * ux + (center.y - a.y) * uy) / span }];
      }));
      h.setGuardMode('guard'); h.setGuarding(false);
      runs.push({ id, attacks, grips });
    }
    return runs;
  })()`);
  for (const { id, attacks, grips } of results) {
    for (const pose of attacks) {
      const about = JSON.stringify({ id, ...pose });
      assert.ok(pose.baked && !pose.layers, '공격 중에는 따로 그린 검을 숨긴다: ' + about);
      assert.equal(pose.key, id === 'iron-sword' ? pose.sheet : `${pose.sheet}-base-${id}`);
      assert.equal(pose.mirrored, pose.facing.endsWith('left'));
      assert.ok(pose.length > 40, about);
      assert.ok(pose.pixels.filter(([, , , alpha]) => alpha > 60).length >= 2, '판정 좌표 위에 칼날이 그려져 있다: ' + about);
    }
    assert.ok(grips.length >= 2, `${id}: 주먹 덮개가 있는 튕겨내기 자세`);
    for (const pose of grips) {
      const about = JSON.stringify({ id, ...pose });
      assert.ok(pose.visible && pose.depth, about);
      assert.equal(pose.front, `${id}-blade`);
      assert.equal(pose.grip, `${id}-grip`);
      assert.equal(pose.mirrored, pose.dx < 0);
      assert.ok(pose.throughFist < 6 && pose.alongGrip > 0 && pose.alongGrip < 1, about);
    }
  }
  // 네 검은 같은 자세에서도 서로 다르게 칠해진다.
  const looks = results.map(({ attacks }) => JSON.stringify(attacks.map((pose) => pose.pixels)));
  assert.equal(new Set(looks).size, looks.length);
});

test('타격 뒤 잠깐 멈춰도 세계 시계와 예약 입력·회피는 동작한다', async () => {
  // 각 타의 잔심 멈춤 구간(config.ts의 followPauseAtMs·followPauseMs). 경계의 자세 전환을 피해 안쪽 5ms만 쓴다.
  const holds = PLAYER.combo.map((c, stage) => [stage, c.followPauseAtMs + 5, c.followPauseMs - 5]);
  await load('village');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),p=s.player,h=p.sprite,runs=[];
    // 돌아다니는 주민이 곁에 오면 공격 버튼이 대화로 바뀌므로 말 걸 곳을 비운다.
    s.interactables=[];
    s.enemies=[];let starts=0;const blade=s.hero.blade,original=blade.start;
    blade.start=(...args)=>{starts++;return original.apply(blade,args);};
    const tick=()=>s.update(0,5);
    const reset=(stage,time)=>{
      p.revive(1180,1220);s.now=time;s.clearAttackInput();s.joystick.vector.set(0,0);
      s.attackButton.isDown=false;s.comboStage=stage;s.comboExpiresAt=1e9;s.nextAttackAt=0;
      s.dodgeProgress=1;s.dodgeUntil=0;s.dodgeReadyAt=0;s.hitStopLeft=0;s.slowMotionLeft=0;
    };
    for(const [stage,holdAt,holdMs] of ${JSON.stringify(holds)}){
      reset(stage,1000+stage*2000);const began=s.now;s.startAttack(began,1);const ready=s.nextAttackAt;
      while(s.now<began+holdAt)tick();
      const before={x:p.x,y:p.y,frame:h.image.frame.name,rotation:h.weaponFront.rotation,clock:s.now,count:starts};
      s.joystick.vector.set(1,0);s.attackButton.pressed=true;tick();
      while(s.now<began+holdAt+holdMs-5)tick();
      const stopped=p.x===before.x&&p.y===before.y&&h.image.frame.name===before.frame&&Math.abs(h.weaponFront.rotation-before.rotation)<1e-8;
      const waited=starts===before.count,clockRan=s.now>before.clock;
      while(s.now<ready+5)tick();
      runs.push({stage,stopped,waited,clockRan,queuedOnce:starts===before.count+1});
    }
    reset(0,9000);s.startAttack(s.now,1);while(s.now<9300)tick();
    s.dodgeButton.pressed=true;tick();const dodge=!p.isAttacking&&p.dodging&&!h.isInFollowPause;
    blade.start=original;return {runs,dodge};
  })()`);
  for (const run of result.runs) {
    for (const [key,value] of Object.entries(run).filter(([key])=>key!=='stage')) {
      assert.equal(value,true,JSON.stringify({key,...run}));
    }
  }
  assert.equal(result.dodge,true);
});

test('막기는 콤보·후딜을 즉시 취소하고 남은 공격 판정과 전진을 없애며 재사용 대기는 유지한다', async () => {
  await load();
  const result = await evaluate(`(async () => {
    const { PLAYER, BLOCK } = await import('/src/config.ts');
    const s = window.__game.scene.getScene('game'), p = s.player, h = p.sprite, e = s.enemies[0];
    s.enemies = [e];
    let ownHits = 0; e.character.hurt = () => { ownHits++; return false; };
    const reset = (stage) => {
      p.revive(1000,650);e.character.revive(1100,650);s.now=1000;
      s.clearAttackInput();s.attackButton.isDown=false;s.joystick.vector.set(0,0);
      s.dodgeProgress=1;s.dodgeUntil=0;s.dodgeReadyAt=0;
      s.parryUntil=0;s.parryReadyAt=0;s.blocking=false;
      s.comboStage=stage;s.comboExpiresAt=1e9;s.nextAttackAt=0;
      s.hitStopLeft=0;s.slowMotionLeft=0;ownHits=0;
    };
    const runs = [];
    for (const stage of [0,1,2]) {
      const combo = PLAYER.combo[stage];
      for (const elapsed of [20,combo.hitDelayMs+5,combo.followPauseAtMs+10]) {
        reset(stage);s.startAttack(s.now,1);
        for(let t=0;t<elapsed;t+=10)h.advance(Math.min(10,elapsed-t));
        s.now+=elapsed;s.updateAttackLunge(s.now);
        // 다음 공격도 가능한 순간에 두 버튼을 동시에 누른다. 막기가 우선해야 한다.
        s.nextAttackAt=s.now;s.attackButton.isDown=true;s.attackButton.pressed=true;s.blockButton.pressed=true;
        s.updatePlayer(s.now,0);s.drawShield(s.now);
        const canceled=!p.isAttacking&&!h.isInFollowPause&&s.attackTrace===undefined&&s.attackLunge===undefined;
        const cleared=s.attackBufferedUntil===undefined&&s.comboStage===0&&s.comboExpiresAt===0;
        const immediate=s.blocking&&s.shield.visible&&s.parryReadyAt===s.now+BLOCK.cooldownMs;
        const x=p.x,y=p.y;s.now+=100;h.advance(50);
        s.updatePlayer(s.now,0);s.updateAttackLunge(s.now);s.updateAttackTrace(s.now);
        const heldSafe=s.blocking&&!p.isAttacking&&p.x===x&&p.y===y&&ownHits===0;
        e.character.placeAt(p.x+80*p.facing,p.y);e.character.face(-p.facing);p.invulnerableUntil=0;
        const hp=p.hp;s.onEnemyStrike(e);
        runs.push({stage,elapsed,canceled,cleared,immediate,heldSafe,protected:p.hp===hp&&s.parryChain.count>0&&s.counterUntil<=s.now});
      }
    }
    reset(0);s.startAttack(s.now,1);const trace=s.attackTrace,lunge=s.attackLunge;
    s.parryReadyAt=s.now+500;s.blockButton.pressed=true;s.updatePlayer(s.now,0);
    const cooldownKept=p.isAttacking&&!s.blocking&&s.attackTrace===trace&&s.attackLunge===lunge;
    s.attackButton.isDown=false;
    return {runs,cooldownKept};
  })()`);
  assert.equal(result.runs.length, 9);
  for (const run of result.runs) {
    for (const key of ['canceled','cleared','immediate','heldSafe','protected']) {
      assert.equal(run[key], true, JSON.stringify({ key, ...run }));
    }
  }
  assert.equal(result.cooldownKept, true, JSON.stringify(result));
});

test('검 막기 자세는 여섯 방향에서 장착 검을 양손으로 들어 올리고 검날 접점에서 단계별 패링 효과를 그리며 종료·회피 시 복귀한다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),p=s.player,h=p.sprite,e=s.enemies[0],runs=[];
    s.enemies=[];
    const contacts=[],clash=s.impacts.parryClash;
    s.impacts.parryClash=(x,y,bladeAngle,sourceAngle,chain,now,groundY)=>{
      clash.call(s.impacts,x,y,bladeAngle,sourceAngle,chain,now,groundY);
      const effects=s.impacts.particles.filter(p=>p.born===now&&p.image.visible&&p.image.x===x&&p.image.y===y);
      const inward=s.impacts.particles.filter(p=>p.born===now&&p.image.visible&&p.image.texture.key==='fx-streak'&&(p.image.x!==x||p.image.y!==y));
      const crescent=effects.find(p=>p.image.texture.key==='fx-parry-crescent');
      contacts.push({x,y,chain,shapes:[...new Set(effects.map(p=>p.image.texture.key))].sort(),
        inwardCount:inward.length,shadeVisible:s.impacts.impactShade.visible,crescentAngle:crescent?.image.rotation});
    };
    const starts=[1000,1400,1800,2200,4200,4600];
    for(const [facing,dx,dy] of [['right',1,0],['left',-1,0],['down-right',1,1],['down-left',-1,1],['up-right',1,-1],['up-left',-1,-1]]){
      p.revive(1000,650);s.now=starts[runs.length];s.clearAttackInput();s.joystick.vector.set(0,0);
      s.dodgeProgress=1;s.dodgeUntil=0;s.dodgeReadyAt=0;s.parryUntil=0;s.parryReadyAt=0;
      s.comboStage=0;s.comboExpiresAt=0;s.nextAttackAt=0;
      h.setWeapon('iron-sword');s.startAttack(s.now,dx,dy);s.blockButton.pressed=true;
      s.updatePlayer(s.now,0);s.drawShield(s.now);
      const name=h.image.frame.name,texture=h.image.texture.key.replace(/-(?:base-match|bronze)$/,''),mirror=h.image.scaleX<0;
      const lengths=[];for(let i=0;i<5;i++){h.advance(20);s.now+=20;s.drawShield(s.now);const b=h.getBlade();lengths.push(Math.hypot(b.tip.x-b.base.x,b.tip.y-b.base.y));}
      const blade=h.getBlade(),raised=blade.tip.y<blade.base.y&&(blade.tip.x-blade.base.x)*dx>0;
      const tilt=Math.atan2(Math.abs(blade.tip.x-blade.base.x),Math.abs(blade.tip.y-blade.base.y))*180/Math.PI;
      // 양손 막기 원화의 검은 앞으로 약 25° 기울어 있고, 정밀 구간에는 상체를 앞으로 조금 더 싣는다(isPerfectGuard).
      const slanted=tilt>=18&&tilt<=38;
      // 좌우와 대각선 6방향은 검이 몸 그림에 함께 그려진 guard-baked-side(왼쪽은 반전)를 쓰고, 따로 얹는 검·손 그림은 숨긴다.
      const layersHidden=()=>!h.weaponFront.visible&&!h.weaponBack.visible&&!h.supportHand.visible;
      const held=h.isGuarding&&s.shield.visible&&!p.isAttacking&&!!h.frame.bakedWeapon&&layersHidden();
      h.setWeapon('wooden-sword');const wood=h.image.texture.key.endsWith('-wooden-sword')&&layersHidden();h.setWeapon('iron-sword');
      const dlen=Math.hypot(dx,dy)||1;
      e.character.revive(p.x+80*dx/dlen,p.y+40*dy/dlen);e.character.face(-dx);p.invulnerableUntil=0;const hp=p.hp;
      s.onEnemyStrike(e,{fromX:e.character.x,fromY:e.character.y,toX:p.x,toY:p.y,radiusX:80,radiusY:60,dx:-dx/dlen,dy:-dy/dlen,melee:true});
      const deflectBlade=h.getBlade(),dvx=deflectBlade.tip.x-deflectBlade.base.x,dvy=deflectBlade.tip.y-deflectBlade.base.y;
      const contact=contacts.at(-1),error=Math.hypot(contact.x-deflectBlade.base.x-dvx*.55,contact.y-deflectBlade.base.y-dvy*.55);
      const aligned=contact.crescentAngle!==undefined&&Math.abs(Math.sin(contact.crescentAngle-Math.atan2(dvy,dvx)))<.001;
      // 정밀 패링 뒤 막기 자세는 반동(guardPoseUntil)만큼 유지되고 그다음 돌아온다.
      s.now=Math.max(s.now,s.guardPoseUntil??0)+5;s.updatePlayer(s.now,0);s.drawShield(s.now);const restored=!h.isGuarding&&!h.image.texture.key.startsWith('hero-academy-guard');
      runs.push({facing,name,texture,mirror,raised,slanted,tilt,held,wood,lengths,error,aligned,chain:contact.chain,shapes:contact.shapes,inwardCount:contact.inwardCount,shadeVisible:contact.shadeVisible,restored,protected:p.hp===hp&&s.parryChain.count>0&&s.counterUntil<=s.now});
    }
    const verticalPoses=[];
    for(const dy of [-1,1]){
      h.play('hero-idle');h.setMovement(0,dy);h.setGuarding(true);
      verticalPoses.push(h.image.frame.name===(dy<0?'guard-baked-back':'guard-baked-front')
        &&!h.weaponFront.visible&&!h.weaponBack.visible&&!h.supportHand.visible);
      h.setGuarding(false);
    }
    s.parryReadyAt=0;s.blockButton.pressed=true;s.updatePlayer(s.now,0);s.drawShield(s.now);
    h.setWeapon(undefined);s.drawShield(s.now);const empty=h.getBlade();
    const unequipped=!h.weaponFront.visible&&!h.weaponBack.visible&&!h.supportHand.visible&&Math.hypot(empty.tip.x-empty.base.x,empty.tip.y-empty.base.y)===0;
    s.dodgeButton.pressed=true;s.updatePlayer(s.now,0);s.drawShield(s.now);
    const dodged=p.dodging&&!h.isGuarding&&!h.image.texture.key.startsWith('hero-academy-guard');
    s.impacts.parryClash=clash;return {runs,unequipped,dodged,verticalPoses};
  })()`);
  assert.deepEqual(result.runs.map(run=>run.chain),[1,2,3,4,1,2]);
  const requiredShapes=['fx-flash','fx-parry-crescent','fx-ring','fx-slash','fx-star','fx-streak'];
  for (const run of result.runs) {
    assert.equal(run.texture, 'hero-academy-guard-baked');
    assert.equal(run.name, 'guard-baked-side');
    assert.equal(run.mirror, run.facing.includes('left'));
    for (const key of ['raised','slanted','held','wood','aligned','restored','protected']) assert.equal(run[key],true,JSON.stringify({key,...run}));
    assert.equal(run.shadeVisible,false,'정밀 패링은 화면을 어둡게 하지 않는다');
    assert.deepEqual(run.shapes,requiredShapes);
    assert.ok(run.inwardCount>=5, '역류 흡수선이 검날로 수렴한다: ' + JSON.stringify(run));
    assert.ok(run.error<.001,JSON.stringify(run));
    // 검은 몸 그림과 함께 늘고 줄지만, 막는 동안 길이가 눈에 띄게 변하지 않는다.
    assert.ok(Math.min(...run.lengths)>40&&Math.max(...run.lengths)/Math.min(...run.lengths)<1.06,JSON.stringify(run));
  }
  assert.equal(result.unequipped,true);assert.equal(result.dodged,true);
  assert.ok(result.verticalPoses.every(Boolean),JSON.stringify(result));
});

test('Phase 1 모션 개편: 전방 130° 패링·1·2회 무슬로우/3회 슬로우·발도 반격·이동 캔슬·달리기 가감속이 실제 씬에서 동작한다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, h = p.sprite, e = s.enemies[0];
    s.enemies = [e]; s.joystick.vector.set(0, 0);
    p.revive(1000, 650); h.setAttackFacing('right'); p.face(1);
    s.now = 1000; s.parryReadyAt = 0; s.parryChain = { count: 0, lastAt: -Infinity };

    // 1) 오른쪽을 본 채 우상 대각선(45°) 공격을 정밀 패링: 130°(±65°) 안이므로 성공 + 1회는 슬로우아웃 없음 + 발도 반격 창 열림 + 1단 철벽 포즈 스냅
    e.character.revive(1070, 580);
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    const parried45 = s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: p.x, toY: p.y, radiusX: 80, radiusY: 80, dx: -0.7, dy: 0.7, melee: true });
    const deflectFrameAfterPerfect = h.image.frame.name;
    const slowAfter1 = s.parrySlowOutLeft;
    const riposteOpen = s.parryRiposteUntil > s.now;

    // 2) 발도 반격(Riposte) 연계: 즉시 1타 발동 + riposte 플래그·추가 전진 적용
    s.startAttack(s.now + 20, 1, 0);
    const riposteTrace = { stage: s.attackTrace?.stage, riposte: !!s.attackTrace?.riposte, lunge: s.attackLunge?.distance };

    // 3) 잔심 중에는 캔슬되지 않고, 잔심이 끝난 직후 이동 입력 시 공격 즉시 종료 + 달리기 가속 시작
    // (1타 잔심: followPauseAtMs부터 followPauseMs 동안, canMoveCancelAttack)
    s.now = 1020 + ${PLAYER.combo[0].followPauseAtMs + PLAYER.combo[0].followPauseMs - 5};
    s.joystick.vector.set(1, 0);
    s.updatePlayer(s.now, 0.016);
    const heldDuringPause = p.isAttacking;
    s.now = 1020 + ${PLAYER.combo[0].followPauseAtMs + PLAYER.combo[0].followPauseMs + 1};
    s.updatePlayer(s.now, 0.016);
    const moveCanceled = !p.isAttacking;
    const accelVx = s.moveVel.vx;
    for (let i = 0; i < 4; i++) { s.now += 16; s.updatePlayer(s.now, 0.016); }
    const fullVx = s.moveVel.vx;
    s.joystick.vector.set(0, 0);
    for (let i = 0; i < 6; i++) { s.now += 16; s.updatePlayer(s.now, 0.016); }
    const stoppedVx = s.moveVel.vx;

    // 4) 등 뒤(180°) 공격은 자동 보정 없이 130° 밖이므로 패링 실패
    p.revive(1000, 650); h.setAttackFacing('right'); p.face(1);
    s.parryReadyAt = 0; s.parryMultiUntil = 0; p.invulnerableUntil = 0;
    const hpBeforeBack = p.hp;
    e.character.revive(930, 650);
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: 1, dy: 0, melee: true });
    const backHit = p.hp < hpBeforeBack;

    // 5) 불완전 막기에서는 능동 튕겨내기가 아니라 버팀 가드 포즈(guard-baked-side)를 유지한다
    p.revive(1000, 650); h.setAttackFacing('right'); p.face(1);
    s.parryReadyAt = 0; p.invulnerableUntil = 0; s.now += 500;
    e.character.revive(1080, 650);
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.now += 220; // 정밀 창(170ms) 이후, 불완전 창(300ms) 안
    s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    const frameAfterImperfect = h.image.frame.name;

    // 6) 연속 1→2→3단 정밀 패링 시 1·2·3단 전용 패링 모션이 순서대로 전환된다
    p.revive(1000, 650); h.setAttackFacing('right'); p.face(1);
    s.now += 800; s.parryReadyAt = 0; s.parryMultiUntil = 0; p.invulnerableUntil = 0;
    s.parryChain = { count: 0, lastAt: -Infinity };
    e.character.revive(1080, 650);
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    s.now += 240; p.invulnerableUntil = 0; s.parryReadyAt = 0; e.character.revive(1080, 650);
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    const deflectFrameTier2 = h.image.frame.name;
    s.now += 240; p.invulnerableUntil = 0; s.parryReadyAt = 0; e.character.revive(1080, 650);
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.onEnemyStrike(e, { fromX: e.character.x, fromY: e.character.y, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    const deflectFrameTier3 = h.image.frame.name;

    return { parried45, deflectFrameAfterPerfect, deflectFrameTier2, deflectFrameTier3, frameAfterImperfect, slowAfter1, riposteOpen, riposteTrace, heldDuringPause, moveCanceled, accelVx, fullVx, stoppedVx, backHit };
  })()`);
  assert.equal(result.parried45, true);
  assert.equal(result.deflectFrameAfterPerfect, 'parry-deflect-side-1', '1단 정밀 패링 순간 1단 철벽 포즈로 즉시 스냅');
  assert.equal(result.deflectFrameTier2, 'parry-deflect-side-2', '2단 정밀 패링 순간 2단 사선 흘려치기 포즈로 전환');
  assert.equal(result.deflectFrameTier3, 'parry-deflect-side-3', '3단 정밀 패링 순간 3단 폭발 공명 튕겨내기 포즈로 전환');
  assert.equal(result.frameAfterImperfect, 'guard-baked-side', '불완전 막기는 버팀 가드 포즈 유지');
  assert.equal(result.slowAfter1, 0, '1회 정밀 패링은 슬로우아웃 없이 경쾌하게 연결');
  assert.equal(result.riposteOpen, true);
  assert.equal(result.riposteTrace.stage, 0);
  assert.equal(result.riposteTrace.riposte, true);
  assert.ok(result.riposteTrace.lunge > 40, '발도 반격은 추가 스텝 전진 적용');
  assert.equal(result.heldDuringPause, true, '잔심 구간 중에는 실루엣 유지');
  assert.equal(result.moveCanceled, true, '잔심 직후 이동 입력으로 공격 복귀 캔슬');
  assert.ok(result.accelVx > 0 && result.accelVx < result.fullVx, '출발 가속 곡선 동작');
  assert.equal(result.stoppedVx, 0, '정지 시 미끄러짐 없이 0으로 스냅');
  assert.equal(result.backHit, true, '등 뒤 공격은 자동 보정 없이 뚫림');
});

test('공격 버튼 하나가 가까운 대상에 따라 대화·입장으로 바뀌고 상호작용 입력은 공격으로 새지 않는다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),p=s.player,b=s.attackButton;
    s.enemies=[];s.joystick.vector.set(0,0);
    const spot=s.interactables.find(i=>i.id==='npc-teon');
    p.placeAt(spot.x,spot.y+35);s.update(0,16);
    const near={label:b.text.text,icon:b.icon.texture.key,x:b.image.x,y:b.image.y};
    const pointer={id:22,x:b.image.x,y:b.image.y};
    s.input.emit('pointerdown',pointer);s.update(0,16);
    const opened=s.dialogue.isOpen&&!p.isAttacking&&s.attackBufferedUntil===undefined;
    s.input.emit('pointerup',pointer);s.dialogue.close();if(s.storyChoice.isOpen)s.storyChoice.cancel();
    // 대화를 닫는 동안 누르고 있던 공격 키는 멀어져도 떼기 전까지 공격하지 않는다.
    s.attackKeys[0].isDown=true;
    p.placeAt(10,10);s.update(0,16);
    const far={label:b.text.text,icon:b.icon.texture.key,x:b.image.x,y:b.image.y,safe:!p.isAttacking};
    s.attackKeys[0].isDown=false;s.update(0,16);
    s.input.emit('pointerdown',pointer);s.update(0,16);
    const attacks=p.isAttacking;s.input.emit('pointerup',pointer);
    p.endAttack();s.attackTrace=undefined;s.attackLunge=undefined;s.clearAttackInput();
    const door=s.interactables.find(i=>i.id==='door-inn');
    p.placeAt(door.x,door.y+10);s.update(0,16);
    const enter={label:b.text.text,icon:b.icon.texture.key,x:b.image.x,y:b.image.y};
    s.enemies=[{state:'chase',character:{alive:false}}];s.updateInteraction(s.now);
    const combat=b.text.text==='공격'&&b.icon.texture.key==='action-icon-attack';s.enemies=[];
    return {near,far,enter,opened,attacks,combat,icons:[s.dodgeButton.icon.texture.key,s.blockButton.icon.texture.key]};
  })()`);
  assert.equal(result.near.label,'대화');assert.equal(result.near.icon,'action-icon-talk');
  assert.equal(result.enter.label,'들어가기');assert.equal(result.enter.icon,'action-icon-enter');
  assert.equal(result.far.label,'공격');assert.equal(result.far.icon,'action-icon-attack');
  assert.equal(result.near.x,result.far.x);assert.equal(result.near.y,result.enter.y);
  for(const key of ['opened','attacks','combat'])assert.equal(result[key],true,JSON.stringify(result));
  assert.equal(result.far.safe,true,JSON.stringify(result));
  assert.deepEqual(result.icons,['action-icon-dodge','action-icon-block']);
});

test('여덟 실내의 가구는 개별 객체이며 회피처럼 큰 이동으로도 가구·벽 위에 올라가지 않는다', async()=>{
  for(const id of ['home','linea','chief','clinic','hall','store','smithy','inn']){
    await load(`in-${id}`);
    const result=await evaluate(`(()=>{
      const s=window.__game.scene.getScene('game'),area=s.walkArea,room=s.map.bounds;
      const objects=s.children.list.filter(o=>o.name.startsWith('interior-furniture-'));
      let attempts=0,solid=true,stopped=true;
      for(const object of objects){
        const f=object.getData('footprint'),o=area.obstacles.find(o=>Math.abs(o.x-f.x)<.01&&Math.abs(o.y-f.y)<.01);
        solid&&=!!o&&!area.contains(f.x,f.y);
        if(!o)continue;
        for(const [x,y,dx,dy] of [[o.x,o.y+o.ry+2,0,-600],[o.x+o.rx+2,o.y,-600,0],[o.x-o.rx-2,o.y,600,0]]){
          if(!area.contains(x,y))continue;
          const end=area.move(x,y,dx,dy,s.joystick.vector.clone());
          stopped&&=area.contains(end.x,end.y)&&!((Math.abs(end.x-o.x)<o.rx)&&(Math.abs(end.y-o.y)<o.ry));
          // A large move must stop on the same side, rather than teleport across the footprint.
          if(dy<0)stopped&&=end.y>=o.y+o.ry-.01;
          if(dx<0)stopped&&=end.x>=o.x+o.rx-.01;
          if(dx>0)stopped&&=end.x<=o.x-o.rx+.01;
          attempts++;
        }
      }
      return {count:objects.length,expected:s.map.interior.furniture.length,solid,stopped,attempts,
        spawn:area.contains(s.player.x,s.player.y),wall:!area.contains((room.left+room.right)/2,room.top-30)};
    })()`);
    assert.equal(result.count,result.expected,id);
    for(const key of ['solid','stopped','spawn','wall'])assert.equal(result[key],true,JSON.stringify({id,key,...result}));
    assert.ok(result.attempts>=3,JSON.stringify({id,...result}));
  }
});

test('막기·차지 자세는 네 검 모두 제 모습으로 몸 그림에 함께 그려지고, 검날이 판정 좌표 위에 있다', async () => {
  await load();
  const results = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), h = s.player.sprite, results = [];
    h.play('hero-idle');
    for (const weapon of ['wooden-sword', 'iron-sword', 'short-sword', 'long-sword']) {
      for (const mode of ['guard', 'charging']) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        h.setGuarding(false); h.setMovement(dx, dy); h.setWeapon(weapon); h.setGuardMode(mode); h.setGuarding(true);
        const f = h.frame, canvas = document.createElement('canvas');
        canvas.width = f.w; canvas.height = f.h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(h.image.texture.getSourceImage(), f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
        const pixels = [.3, .4, .5, .6].map(k => [...ctx.getImageData(Math.round(f.blade.base.x + (f.blade.tip.x - f.blade.base.x) * k),
          Math.round(f.blade.base.y + (f.blade.tip.y - f.blade.base.y) * k), 1, 1).data]);
        results.push({ weapon, mode, dx, dy, name: f.name, key: h.image.texture.key, mirrored: h.image.scaleX < 0,
          layers: h.weaponFront.visible || h.weaponBack.visible || h.supportHand.visible, pixels });
      }
    }
    h.setGuardMode('guard'); h.setGuarding(false);
    return results;
  })()`);
  const looks = new Map();
  for (const pose of results) {
    const about = JSON.stringify(pose), side = pose.dy > 0 ? 'front' : pose.dy < 0 ? 'back' : 'side';
    assert.equal(pose.name, `guard-${pose.mode === 'charging' ? 'charge' : 'baked'}-${side}`);
    assert.equal(pose.key, `hero-academy-guard-baked${pose.weapon === 'iron-sword' ? '' : `-base-${pose.weapon}`}`);
    assert.equal(pose.mirrored, pose.dx < 0);
    assert.equal(pose.layers, false, '따로 그린 검을 숨긴다: ' + about);
    // 칼날은 불투명하고, 정면 자세의 그늘진 면도 회색 100은 넘는다. 장갑·옷·머리카락처럼 더 어두운 곳이면 좌표가 칼날을 벗어난 것이다.
    assert.ok(pose.pixels.filter(([r, g, b, a]) => a > 200 && Math.max(r, g, b) > 100).length >= 3, '판정 좌표 위에 칼날이 있다: ' + about);
    const id = `${pose.name}/${pose.dx}`;
    looks.set(id, (looks.get(id) ?? new Set()).add(JSON.stringify(pose.pixels)));
  }
  for (const [id, seen] of looks) assert.equal(seen.size, 4, `${id}: 네 검은 서로 다르게 칠해진다`);
});

test('글자와 함께 그린 8방향 막기 검날은 실제 화면에서도 중간이 투명하게 잘리지 않는다', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 850, deviceScaleFactor: 1, mobile: false });
  await load('village');
  const results = await evaluate(`(() => {
    const g=window.__game,s=g.scene.getScene('game'),camera=s.cameras.main;
    s.sys.sceneUpdate=()=>{};
    s.children.list.forEach(o=>o.setVisible(false));
    camera.setScroll(0,0).setZoom(1);
    const width=g.renderer.width,height=g.renderer.height;
    const directions=[[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]];
    const heroes=[];
    directions.forEach(([dx,dy],i)=>{
      const x=(i%4)*256,y=Math.floor(i/4)*325;
      // Separate text textures put weapons in different texture slots in the same GPU batch.
      s.add.text(x+35,y+30,'Direction '+i,{fontSize:'17px'}).setScrollFactor(0).setDepth(99999);
      s.add.text(x+30,y+70,'Idle          Guard',{fontSize:'14px'}).setScrollFactor(0).setDepth(99999);
      for(let j=0;j<2;j++){
        const h=new s.player.sprite.constructor(s);s.add.existing(h);
        h.setPosition(x+65+j*125,y+300).setScale(.55).setScrollFactor(0).setDepth(99999);
        h.setMovement(dx,dy);h.setWeapon('iron-sword');h.setGuarding(!!j);
        if(j)heroes.push(h);
      }
    });
    const results=[];
    for(const weapon of ['iron-sword','wooden-sword'])for(const time of [0,160]){
      for(const h of heroes){
        h.setWeapon(weapon);h.guardTime=time;h.applyFrame();
      }
      g.step(performance.now(),16);
      const gl=g.renderer.gl,pixels=new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      heroes.forEach((h,direction)=>{
        const blade=h.getBlade(),missing=[];let bright=0;
        for(let sample=1;sample<=18;sample++){
          const t=sample/20,x=Math.round(blade.base.x+(blade.tip.x-blade.base.x)*t);
          const y=Math.round(blade.base.y+(blade.tip.y-blade.base.y)*t);
          let brightest=0;
          for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
            const offset=((height-1-y-oy)*width+x+ox)*4;
            brightest=Math.max(brightest,pixels[offset]+pixels[offset+1]+pixels[offset+2]);
          }
          if(brightest<100)missing.push(sample);
          if(brightest>=300)bright++;
        }
        results.push({weapon,time,direction,missing,bright});
      });
    }
    return results;
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  for (const result of results) {
    assert.deepEqual(result.missing, [], JSON.stringify(result));
    // 끝 쪽을 받친 손이 가리는 곳을 빼면 밝은 칼날이 이어진다.
    assert.ok(result.bright >= 12, JSON.stringify(result));
  }
});

test('수비대 부상은 보고 전 적용되고 경비병은 재접속 뒤에도 회복 중이며 치료 후 복귀한다', async () => {
  await load('village');
  await evaluate(`(() => {
    __saves.removeItem('untitled-rpg.defender-injuries');
    __saves.setItem('untitled-rpg.quests', JSON.stringify({version:1,quests:{
      'festival-eve':{status:'done',count:0}, 'village-raid':{status:'active',step:0,count:0}
    }}));
  })()`);
  await load('village');
  const raid = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'), teon=s.npcs.find(n=>n.def.id==='teon'), ruan=s.npcs.find(n=>n.def.id==='ruan');
    const guard=s.npcs.find(n=>n.def.id==='guard-plaza-west');
    guard.receiveCombatHit(1000,{x:guard.x,y:guard.y+100},99999);
    s.updateNpcCombat(1001,0);
    const saved=JSON.parse(__saves.getItem('untitled-rpg.defender-injuries'));
    s.quests['village-raid'].step=1;s.refreshQuests();
    const teonBeforeTalk=teon.combatPose==='injured'&&!teon.canFight;
    teon.talkedTo(1100,s.player);s.updateNpcCombat(1101,0);
    s.quests['village-raid'].step=5;s.refreshQuests();
    const ruanBeforeReport=ruan.combatPose==='injured'&&!ruan.canFight;
    s.saveQuests();
    return {saved,teonBeforeTalk,teonAfterTalk:teon.combatPose,ruanBeforeReport};
  })()`);
  assert.ok(raid.saved.includes('guard-plaza-west'));
  assert.equal(raid.teonBeforeTalk,true);assert.equal(raid.teonAfterTalk,'injured');assert.equal(raid.ruanBeforeReport,true);
  await load('village');
  assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.find(n=>n.def.id==='guard-plaza-west').combatPose`),'injured');
  await evaluate(`(() => { const s=window.__game.scene.getScene('game');s.quests['village-raid']={status:'done',count:0};s.saveQuests(); })()`);
  await load('village');
  const recovery=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'), result=[];
    for(const id of ['ruan','teon','guard-plaza-west']) {
      const n=s.npcs.find(n=>n.def.id===id), x=n.x,y=n.y,frames=new Set();
      for(let i=0;i<50;i++){s.updateNpcCombat(2000+i*100,.1);n.update(2000+i*100,.1,s.player,s.walkArea);frames.add(n.figure.frame.name);}
      const stable=n.x===x&&n.y===y;
      s.openDialogue(n.spot);const portrait=s.dialogue.portrait.texture.key;
      while(s.dialogue.isOpen)s.dialogue.advance();
      n.update(9000,.1,s.player,s.walkArea);
      result.push({id,action:n.currentStoryAction,canFight:n.canFight,stable,frames:[...frames],portrait,afterTalk:n.figure.texture.key});
    }
    s.quests['first-sword']={status:'done',count:0};s.refreshQuests();s.saveQuests();
    return {result,healed:s.npcs.filter(n=>['teon','guard-plaza-west'].includes(n.def.id)).every(n=>!n.isRecovering&&!n.combatControlled)};
  })()`);
  assert.equal(recovery.healed,true);
  for(const n of recovery.result) {
    assert.equal(n.action,n.id==='teon'?'sentry':'rest');assert.equal(n.canFight,false);assert.equal(n.stable,true);
    assert.equal(n.frames.length,2);assert.equal(n.afterTalk,'npc-defender-recovery');
    assert.equal(n.portrait,n.id.startsWith('guard-')?'portrait-soldier':'portrait-'+n.id);
  }
  await load('village');
  assert.equal(await evaluate(`(() => { const s=window.__game.scene.getScene('game');return s.npcs.filter(n=>['teon','guard-plaza-west'].includes(n.def.id)).every(n=>!n.isRecovering&&!n.combatControlled);})()`),true);
  await evaluate(`__saves.removeItem('untitled-rpg.defender-injuries')`);
});

test('건강한 병사는 목재 수리 동작 뒤 걸어서 다음 작업장으로 이동한다', async () => {
  await load('village');
  await evaluate(`__saves.removeItem('untitled-rpg.defender-injuries');__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:{'village-raid':{status:'done',count:0},'first-sword':{status:'done',count:0}}}))`);
  await load('village');
  const result=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),n=s.npcs.find(n=>n.def.id==='guard-plaza-west');
    const frames=new Set(),start={x:n.x,y:n.y};let walked=false,returned=false,clear=true;
    for(let i=0;i<600;i++){
      n.update(i*50,.05,s.player,s.walkArea);
      clear &&= s.walkArea.contains(n.x,n.y);
      if(n.currentStoryAction==='repair')frames.add(n.figure.frame.name);
      if(n.figure.texture.key.includes('cardinal')||n.figure.texture.key.includes('diagonal'))walked=true;
      if(Math.hypot(n.x-start.x,n.y-start.y)>200&&n.currentStoryAction==='repair'){returned=true;break;}
    }
    return {frames:[...frames],walked,returned,clear};
  })()`);
  assert.equal(result.frames.length,2);assert.equal(result.walked,true);assert.equal(result.returned,true);assert.equal(result.clear,true);
});

test('마을 수비대는 습격 중 실제 공격·막기·피격·부상 그림을 쓰고 평소에는 순찰로 돌아온다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game');
    const savedQuests=__saves.getItem('untitled-rpg.quests');
    s.quests={'festival-eve':{status:'done',count:0},'village-raid':{status:'active',step:0,count:0}};
    s.syncRaidEnemies(false);
    const enemy=s.enemies[0];
    for(const e of s.enemies.slice(1))e.kill();
    let x=0,y=0;
    search:for(let yy=700;yy<2200;yy+=100)for(let xx=700;xx<2500;xx+=100){
      if(s.walkArea.contains(xx,yy)&&s.walkArea.contains(xx+90,yy)&&s.walkArea.hasClearPath(xx,yy,xx+90,yy)){x=xx;y=yy;break search;}
    }
    if(!x)throw Error('No test battle ground');
    s.player.placeAt(x-800,y-800);
    const runs=[];
    for(const [index,skin] of ['ruan','teon','soldier'].entries()){
      for(const n of s.npcs){n.setBattle(false);n.placeAt(x-700,y-700);}
      const npc=s.npcs.find(n=>n.skin===skin);npc.placeAt(x,y);
      enemy.respawn(x+80,y);enemy.character.face(-1);enemy.state='chase';
      s.now=1000+index*10000;
      const hp=enemy.character.hp;
      s.updateNpcCombat(s.now,0);
      const attack=npc.figure.texture.key==='npc-'+skin+'-combat'&&npc.figure.frame.name==='attack';
      const selected=s.defenderTarget(enemy)===npc;
      s.now+=210;s.updateNpcCombat(s.now,0);
      const damage=hp-enemy.character.hp;
      s.now+=10;s.updateNpcCombat(s.now,0);
      const once=hp-enemy.character.hp===damage;
      npc.setBattle(false);npc.setBattle(true);enemy.state='windup';
      s.now+=2000;s.updateNpcCombat(s.now,0);
      const before=npc.fighter.hp;
      const blocked=s.onEnemyStrike(enemy)&&npc.fighter.hp===before&&npc.combatPose==='guard';
      s.now+=800;s.updateNpcCombat(s.now,0);
      const hit=s.onEnemyStrike(enemy)&&npc.fighter.hp<before&&npc.figure.frame.name==='hit';
      npc.receiveCombatHit(s.now+800,enemy.character,9999);
      npc.update(s.now+900,.1,s.player,s.walkArea);
      const injuryFrame=skin==='soldier'
        ? npc.figure.texture.key==='npc-soldier-fallen' && npc.figure.frame.name.startsWith('fallen-')
        : npc.figure.frame.name==='injured';
      const injured=injuryFrame&&!npc.canFight;
      runs.push({skin,attack,selected,damage,once,blocked,hit,injured});
    }
    // 아군 마무리도 같은 습격 처치 이벤트를 사용한다.
    for(const n of s.npcs){n.setBattle(false);n.placeAt(x-700,y-700);}
    const ruan=s.npcs.find(n=>n.def.id==='ruan');ruan.placeAt(x,y);
    enemy.respawn(x+80,y);enemy.character.hp=1;enemy.state='chase';
    s.now+=4000;s.updateNpcCombat(s.now,0);s.now+=210;s.updateNpcCombat(s.now,0);
    const credited=enemy.state==='dead'&&s.quests['village-raid'].count===1;
    s.quests={};s.updateNpcCombat(s.now,0);
    for(const n of s.npcs)n.update(s.now,0,s.player,s.walkArea);
    const peace=s.npcs.filter(n=>['ruan','teon','soldier'].includes(n.skin)).every(n=>!n.combatControlled&&!n.figure.texture.key.endsWith('-combat'));
    s.quests={'village-raid':{status:'done',count:0}};s.updateNpcCombat(s.now,0);
    const aftermath=ruan.figure.frame.name.startsWith('ruan-rest-')&&!ruan.canFight;
    if(savedQuests===null)__saves.removeItem('untitled-rpg.quests');else __saves.setItem('untitled-rpg.quests',savedQuests);
    return {runs,credited,peace,aftermath};
  })()`);
  for (const run of result.runs) {
    for (const key of ['attack','selected','once','blocked','hit','injured']) assert.equal(run[key],true,JSON.stringify(run));
    assert.ok(run.damage>0,JSON.stringify(run));
  }
  for (const key of ['credited','peace','aftermath']) assert.equal(result[key],true,JSON.stringify(result));
});

test('습격의 적 AI는 가까운 경비병을 추격하고 실시간 교전으로 서로 피해를 준다', async () => {
  await load('village');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game');
    const savedQuests=__saves.getItem('untitled-rpg.quests');
    s.quests={'festival-eve':{status:'done',count:0},'village-raid':{status:'active',step:0,count:0}};
    s.syncRaidEnemies(false);
    const enemy=s.enemies[0];for(const e of s.enemies.slice(1))e.kill();
    let x=0,y=0;
    search:for(let yy=700;yy<2200;yy+=100)for(let xx=700;xx<2500;xx+=100){
      if(s.walkArea.contains(xx,yy)&&s.walkArea.contains(xx+250,yy)&&s.walkArea.hasClearPath(xx,yy,xx+250,yy)){x=xx;y=yy;break search;}
    }
    if(!x)throw Error('No test battle ground');
    for(const n of s.npcs)n.placeAt(x-800,y-800);
    const npc=s.npcs.find(n=>n.skin==='soldier');npc.placeAt(x,y);
    s.player.placeAt(x-1000,y-1000);
    enemy.respawn(x+210,y);enemy.character.setAlpha(1);
    const initial=enemy.character.hp,poses=new Set();let onGround=true;
    for(let i=0;i<1200&&enemy.character.alive;i++){
      s.now+=20;s.updateNpcCombat(s.now,.02);
      const defender=s.defenderTarget(enemy);
      enemy.update(s.now,.02,s.player,s.walkArea,s.nav,s.onEnemyStrike,undefined,
        defender?{x:defender.x,y:defender.y,alive:defender.canFight}:undefined);
      npc.update(s.now,.02,s.player,s.walkArea);
      poses.add(npc.combatPose);onGround&&=s.walkArea.contains(npc.x,npc.y);
      if(npc.combatPose==='injured')break;
    }
    if(savedQuests===null)__saves.removeItem('untitled-rpg.quests');else __saves.setItem('untitled-rpg.quests',savedQuests);
    return {poses:[...poses],enemyHurt:enemy.character.hp<initial,npcHurt:npc.fighter.hp<75,onGround};
  })()`);
  for (const key of ['enemyHurt','npcHurt','onGround']) assert.equal(result[key],true,JSON.stringify(result));
  for (const pose of ['attack','guard','hit']) assert.ok(result.poses.includes(pose),JSON.stringify(result));
});

test('삭제된 회전 베기가 들어 있는 예전 저장을 불러오면 기술 칸을 안전하게 비운다', async () => {
  await load('south-field');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    __saves.setItem('untitled-rpg.skills', JSON.stringify({ version: 1, learned: ['spin'], slots: ['spin', null, null, null, null] }));
    s.scene.restart(); g.step(performance.now(), 16); g.step(performance.now() + 16, 16);
    const r = g.scene.getScene('game');
    const restarted = { slots: r.skillSlots.slice(), label: r.skillButtons[0].text.text };
    __saves.removeItem('untitled-rpg.skills');
    return { restarted };
  })()`);
  assert.deepEqual(result.restarted, { slots: [null, null, null, null], label: '' });
});

test('페른의 수레는 여행 물품만 팔고, 해독 약초는 느려짐을 푼다', async () => {
  await load('south-field');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    s.inventory = { gold: 500, items: {} };
    s.openItemPanel('shop', 'fern');
    const m = s.itemPanel;
    const shown = m.rows.filter(r => r.name.visible).map(r => r.name.text);
    const title = m.title.text;
    const paged = m.nextButton.visible;
    m.nextButton.emit('pointerup');
    const second = m.rows.filter(r => r.name.visible).map(r => r.name.text);
    m.prevButton.emit('pointerup');
    s.onItemAction({ type: 'buy', id: 'antidote-herb' }); s.onItemAction({ type: 'buy', id: 'slime-gel' });
    const bought = { ...s.inventory.items }, gold = s.inventory.gold;
    m.close();
    s.nextUseAt = 0; s.slowedUntil = s.now + 5000;
    const usedHerb = s.useBagItem('antidote-herb'), slowedAfter = s.now < s.slowedUntil;
    s.nextUseAt = 0;
    const unused = s.useBagItem('antidote-herb');
    return { title, shown, paged, second, bought, gold, usedHerb, slowedAfter, unused };
  })()`);
  assert.equal(result.title, '페른의 수레');
  assert.deepEqual(result.shown, ['해독 약초', '벼림 숫돌', '부동 연고'], '체력 회복 물건은 팔지 않는다');
  assert.equal(result.paged, false, '한 쪽에 다 보인다');
  assert.deepEqual(result.second, result.shown);
  assert.deepEqual(result.bought, { 'antidote-herb': 1 }, '페른이 팔지 않는 물건은 살 수 없다');
  assert.equal(result.gold, 485);
  assert.equal(result.usedHerb, true);
  assert.equal(result.slowedAfter, false);
  assert.equal(result.unused, false, '느려지지 않았으면 해독 약초를 쓰지 않는다');
});

test('2장 남문의 수레: 광장에 페른과 삭은 수레가 서고, 들판의 나방 넷을 쫓으면 페른의 수레가 열린다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    const mains = QUESTS.filter(q => q.main);
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'first-sword') + 1)) seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 200, items: {} }));
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(resolve => setTimeout(resolve, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    await restart('village');
    const fern = s.npcs.find(n => n.def.id === 'fern');
    const cart = s.children.list.find(o => o.texture?.key === 'fern-cart-damaged');
    const quest = s.quests['fern-cart']?.status;
    const marker = s.npcs.find(n => n.def.id === 'fern')?.questMarker?.text ?? null;
    const blocked = !s.walkArea.contains(cart.x, cart.y - 30);
    s.openDialogue(fern.spot); const firstSpeaker = s.dialogue.lines?.[0]?.speaker ?? null; flush();
    const afterTalk = s.quests['fern-cart'];
    await restart('south-field');
    const moths = s.enemies.filter(e => e.kind === 'ashen-moth');
    const hint = s.hud.hint?.text ?? s.children.list.find(o => o.text?.includes?.('잿빛 나방'))?.text ?? '';
    // 나방 넷을 쓰러뜨린 것으로 친다(전투 자체는 다른 테스트가 본다).
    for (const m of moths) s.questEvent({ type: 'kill', map: 'south-field', monster: 'ashen-moth' });
    const afterHunt = s.quests['fern-cart'];
    await restart('village');
    const fern2 = s.npcs.find(n => n.def.id === 'fern');
    s.openDialogue(fern2.spot); flush();
    // 페른의 수레는 여행 물품과 여행 장비 가운데 고른다
    const goods = () => { if (s.storyChoice.isOpen) s.storyChoice.choose(0); };
    goods();
    const shop = { open: s.itemPanel.isOpen, title: s.itemPanel.title.text };
    const controls = () => [s.attackButton.visible, s.pauseButton.visible, s.characterButton.visible];
    const behindShop = controls();
    s.itemPanel.close();
    const afterShop = controls();
    const done = s.quests['fern-cart']?.status, herbs = s.inventory.items['antidote-herb'] ?? 0;
    // 남문의 수레 뒤 첫 대화는 서브 퀘스트 "행상인의 짐" 제안, 그다음 평소 대화 뒤에 수레가 열린다
    s.openDialogue(fern2.spot); flush();
    if (s.storyChoice.isOpen) s.storyChoice.accept();
    const cover = s.quests['fern-cover']?.status;
    if (s.storyChoice.isOpen) s.storyChoice.cancel();
    if (s.itemPanel.isOpen) s.itemPanel.close();
    s.openDialogue(fern2.spot); flush(); goods();
    const again = cover === 'active' && s.itemPanel.isOpen; s.itemPanel.close();
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.inventory');
    return { hint, hasFern: !!fern, fernName: fern?.def.name, cart: !!cart, blocked, quest, firstSpeaker, afterTalk, moths: moths.length, afterHunt, shop, behindShop, afterShop, done, herbs, again };
  })()`);
  assert.equal(result.hasFern, true);
  assert.equal(result.fernName, '페른');
  assert.equal(result.cart, true, '삭은 수레 그림');
  assert.equal(result.blocked, true, '수레 바퀴 자리는 지나갈 수 없다');
  assert.equal(result.quest, 'active', '도란의 검 다음에 이어진다');
  assert.equal(result.afterTalk.step, 1, '이야기를 들으면 나방 쫓기');
  assert.equal(result.moths, 4);
  assert.match(result.hint, /남은 잿빛 나방/);
  assert.equal(result.afterHunt.step, 2);
  assert.deepEqual(result.shop, { open: true, title: '페른의 수레' });
  assert.deepEqual(result.behindShop, [false, false, false], '고르기에서 연 상점 뒤에도 단추가 남지 않는다');
  assert.deepEqual(result.afterShop, [true, true, true], '상점을 닫으면 돌아온다');
  assert.equal(result.done, 'done');
  assert.equal(result.herbs, 2, '보상 해독 약초 둘');
  assert.equal(result.again, true, '그 뒤 평소 대화 뒤에도 수레가 열린다');
});

test('2장 떠날 채비: 루안·세레나·리네아·에일라에게 인사하고 헤르만이 여비를 준다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    const mains = QUESTS.filter(q => q.main);
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'fern-cart') + 1)) seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 0, items: {} }));
    __saves.removeItem('untitled-rpg.skills');
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(resolve => setTimeout(resolve, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const talk = id => { const n = s.npcs.find(n => n.def.id === id); s.openDialogue(n.spot); flush(); };
    await restart('village');
    const started = s.quests.farewell?.status;
    talk('ruan');
    const skill = { slots: s.skillSlots.slice(), label: s.skillButtons[0].text.text };
    await restart('village-north');
    await restart('in-linea');
    for (const id of ['serena', 'linea', 'eila']) talk(id);
    await restart('village-north'); talk('herman');
    const done = s.quests.farewell?.status, gold = s.inventory.gold;
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.inventory'); __saves.removeItem('untitled-rpg.skills');
    return { started, skill, done, gold };
  })()`);
  assert.equal(result.started, 'active');
  assert.deepEqual(result.skill, { slots: [null, null, null, null], label: '' });
  assert.equal(result.done, 'done');
  assert.ok(result.gold >= 100, '여비 100 G');
});

test('서리 딱정벌레는 그림과 전투가 연결되고, 정면의 칼은 껍질에 막히고 등 뒤에서는 베인다', async () => {
  await load('south-field&monsters=frost-beetle');
  const result = await evaluate(`(() => {
    const g = window.__game, s = g.scene.getScene('game');
    const beetles = s.enemies.filter(e => e.kind === 'frost-beetle');
    const b = beetles[0], c = b.character;
    for (const other of s.enemies) if (other !== b) { other.character.alive = false; other.character.setVisible(false); }
    const facing = c.sprite.facingVector();
    const p = s.player;
    // 정면: 딱정벌레가 바라보는 쪽에 선다
    p.placeAt(c.x + facing.x * 90, c.y + facing.y * 50);
    const hp0 = c.hp;
    const front = s.shellBlocked(b, false, c.x, c.y - 40);
    // 반격은 뚫는다
    const counter = s.shellBlocked(b, true, c.x, c.y - 40);
    // 등 뒤
    p.placeAt(c.x - facing.x * 90, c.y - facing.y * 50);
    const back = s.shellBlocked(b, false, c.x, c.y - 40);
    // 몸은 한 번에 한 칸씩 천천히 돈다
    const sprite = c.sprite, before = sprite.facingVector();
    sprite.setMovement(-before.x, -before.y);
    const step1 = sprite.facingVector();
    sprite.setMovement(-before.x, -before.y);
    const step2 = sprite.facingVector();
    return { count: beetles.length, name: b.stats.name, texture: c.sprite.list[0].texture.key, front, counter, back, hp: c.hp === hp0,
      turnedOneStep: Math.abs(step1.x * before.x + step1.y * before.y - 0.707) < 0.01, waited: step2.x === step1.x && step2.y === step1.y };
  })()`);
  assert.equal(result.count, 3);
  assert.equal(result.name, '서리 딱정벌레');
  assert.match(result.texture, /^monster-frost-beetle-/);
  assert.equal(result.front, true, '정면은 막힌다');
  assert.equal(result.counter, false, '반격은 뚫는다');
  assert.equal(result.back, false, '등 뒤는 베인다');
  assert.equal(result.turnedOneStep, true, '반대쪽을 봐도 한 칸만 돈다');
  assert.equal(result.waited, true, '다음 칸은 조금 기다렸다 돈다');
});

test('안개 까마귀는 고갯길에서 무리로 날고 덮치며, 피격 잔상과 안전한 이동·재사용 대기·사망 정리를 처리한다', async () => {
  await load('east-pass&companion=none');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'), flock=s.enemies.filter(e=>e.kind==='fog-crow');
    const e=flock[0], c=e.character, p=s.player, sprite=c.sprite;
    for(const other of s.enemies) if(other!==e) other.kill();
    c.placeAt(2900,1620); p.placeAt(3040,1620);
    const poses=new Set();
    for(let i=0;i<4;i++){sprite.advance(100);poses.add(sprite.list[0].frame.name);}
    const flight={count:flock.length, poses:poses.size, height:sprite.list[0].y, texture:sprite.list[0].texture.key};
    let t=s.now+1000, strikes=0;
    const strike=()=>{strikes++;return true;};
    e.state='chase'; e.update(t,0,p,s.walkArea,s.nav,strike);
    const windup=e.state==='windup';
    e.update(t+e.stats.windupMs+e.stats.strikeMs,0,p,s.walkArea,s.nav,strike);
    const swooped=c.x>3000 && sprite.list[0].frame.name.startsWith('attack-right-');
    // 덮치기가 끝난 뒤(공격 중이 아닐 때) 맞으면 안개로 흩어져 피한다. 공격 중에는 맞아도 공격이 끊기지 않는다.
    e.update(t+e.stats.windupMs+e.stats.strikeMs+e.stats.returnMs+1,0,p,s.walkArea,s.nav,strike); e.state='chase';
    s.now=t+1000; const old={x:c.x,y:c.y}, hp=c.hp;
    c.hurt(1);s.resolveEnemyHit(e,false,1,0,100);
    const moved=Math.hypot(c.x-old.x,c.y-old.y)>100, safe=s.walkArea.contains(c.x,c.y), decoy=e.decoy?.image;
    const at={x:c.x,y:c.y};
    c.hurt(1);s.resolveEnemyHit(e,false,1,0,100);
    const cooldown=c.x===at.x&&c.y===at.y, single=e.decoy?.image===decoy;
    e.updateDecoy(s.now+700);
    const expired=!e.decoy&&!decoy.active;
    s.now+=2500;c.hurt(1);s.resolveEnemyHit(e,false,1,0,100);
    const next=e.decoy?.image;
    const died=c.hurt(c.hp);s.resolveEnemyHit(e,died,1,0,0);
    return {flight,windup,strikes,swooped,moved,safe,cooldown,single,expired,damage:hp-c.hp>0,
      killed:e.state==='dead'&&!e.decoy&&(!next||!next.active)};
  })()`);
  assert.equal(result.flight.count,4);
  assert.equal(result.flight.poses,4,'hovering still flaps');
  assert.ok(result.flight.height<0);
  assert.match(result.flight.texture,/^monster-fog-crow-/);
  for(const key of ['windup','swooped','moved','safe','cooldown','single','expired','damage','killed']) assert.equal(result[key],true,key);
  assert.equal(result.strikes,1,'one swept strike');
});

test('동쪽 고갯길은 개울가에서 왕복하며 큰 카메라·지도·개별 소품·쉼터 가림·불을 연결한다', async () => {
  // 떠날 채비를 마치기 전에는 개울가에서 고갯길로 넘어가지 못한다. 떠날 채비를 끝낸 저장으로 시작한다.
  await load('east-stream&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'farewell') break;
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
  })()`);
  await load('east-stream&companion=none');
  await evaluate(`(() => {const s=window.__game.scene.getScene('game');s.player.placeAt(3280,1400);window.__passTime=performance.now();})()`);
  await until(()=>evaluate(`(() => {const g=window.__game;g.step(window.__passTime+=16,16);const s=g.scene.getScene('game');return s.mapId==='east-pass'&&s.sys.isActive()&&s.stages.activeIds.includes('east-pass-scenery')&&s.minimap&&!s.traveling;})()`));
  const result=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game');
    // 금 간 벽·밧줄 사다리처럼 id가 있는 관문 소품은 관문 코드가 따로 그린다.
    const props=s.map.props.filter(p=>p.texture&&!p.id);
    const painted=props.every(p=>s.children.list.some(o=>o.name==='village-prop-'+p.frame&&o.texture?.key===p.texture));
    const shelter=s.children.getByName('village-prop-stone-shelter');
    // 고갯길 연출(world/stages/eastPass.ts)은 주인공 자리를 보고 쉼터 지붕을 비친다.
    const home={x:s.player.x,y:s.player.y};
    s.player.placeAt(1800,1380);s.stages.update(s.now,0);const faded=shelter.alpha<1;
    s.player.placeAt(1800,1500);s.stages.update(s.now,0);const restored=shelter.alpha===1;
    s.player.placeAt(home.x,home.y);
    const fire=s.children.getByName('pass-fire'), before=fire.frame.name;s.stages.update(s.now+110,0);
    return {painted,faded,restored,fire:fire.frame.name!==before,camera:s.cameras.main.getBounds().width,
      map:s.minimap.preview.bounds.right,dor:s.npcs.some(n=>n.def.id==='dor'),
      tiles:s.children.list.filter(o=>o.name==='map-art-background').map(o=>[o.x,o.y,o.width,o.height,o.displayWidth,o.displayHeight])};
  })()`);
  const tiles = [0, 1600].flatMap(y => [0, 1600, 3200].map(x => [x, y, 1600, 1600, 1600, 1600]));
  assert.deepEqual(result,{painted:true,faded:true,restored:true,fire:true,camera:4800,map:4800,dor:true,tiles});
  await evaluate(`window.__game.scene.getScene('game').player.placeAt(120,2150)`);
  await until(()=>evaluate(`(() => {const g=window.__game;g.step(window.__passTime+=16,16);const s=g.scene.getScene('game');return s.mapId==='east-stream'&&s.sys.isActive()&&!s.stages.activeIds.includes('east-pass-scenery')&&s.minimap&&!s.traveling;})()`));
  assert.equal(await evaluate(`window.__game.scene.getScene('game').walkArea.contains(3040,1420)`),true);
  await evaluate(`__saves.removeItem('untitled-rpg.quests')`);
});

test('물안개 나루는 바닥을 1:1로 표시하고 고갯길에서 왕복하며 두 선착장만 강 위로 걸을 수 있다', async () => {
  // 나루로 가는 출구는 "멈춘 나루"를 받은 뒤에야 열린다(ferryOpen): 그 앞의 메인 퀘스트를 끝낸 저장으로 시작한다.
  await load('east-pass&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      if (q.id === 'still-ferry') break;
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    seed['still-ferry'] = { status: 'active', count: 0, step: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    return true;
  })()`);
  await load('east-pass&companion=none');
  await evaluate(`(() => { const s = window.__game.scene.getScene('game');
    s.player.placeAt(4680, 1960); window.__ferryTime = performance.now(); })()`);
  const reached = map => until(() => evaluate(`(() => {
    const g = window.__game; g.step(window.__ferryTime += 16, 16);
    const s = g.scene.getScene('game');
    return s.mapId === ${JSON.stringify(map)} && s.sys.isActive() && !!s.minimap && !s.traveling;
  })()`));
  await reached('ferry-village');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), a = s.walkArea;
    return { tiles: s.children.list.filter(c => c.name === 'map-art-background')
      .map(c => [c.x, c.y, c.width, c.height, c.displayWidth, c.displayHeight]),
      bounds: [s.minimap.preview.bounds.right, s.minimap.preview.bounds.bottom],
      camera: [s.cameras.main.getBounds().width, s.cameras.main.getBounds().height],
      decks: [1046.875, 2125].map(y => a.hasClearPath(2937.5, y, 3656.25, y)),
      water: [[3750, 1046.875], [3750, 2125], [3484.375, 1562.5], [3437.5, 921.875]].map(([x,y]) => a.contains(x, y)),
      spawn: [s.player.x, s.player.y] };
  })()`);
  const tiles = [0, 1600].flatMap(y => [0, 1600, 3200].map(x => [x, y, 1600, 1600, 1600, 1600]));
  assert.deepEqual(result, { tiles, bounds: [4800, 3200], camera: [4800, 3200],
    decks: [true, true], water: [false, false, false, false], spawn: [593.75, 1609.375] });
  await evaluate(`window.__game.scene.getScene('game').player.placeAt(181.25, 1609.375)`);
  await reached('east-pass');
  await evaluate(`__saves.removeItem('untitled-rpg.quests')`);
});

test('멈춘 나루: 나루 사람들이 제 그림으로 서고(여관 주인과 핀은 여관 안), 에반에게 말을 걸면 다음 단계로, 종소리의 밤 전에는 여관에서 쉬어 가지 않는다', async () => {
  await load('east-pass&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'pass-shelter') break;
    }
    seed['still-ferry'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.removeItem('untitled-rpg.rest');
  })()`);
  await load('ferry-village&companion=none');
  const outside = await evaluate(`window.__game.scene.getScene('game').npcs.map(n => ({ id: n.def.id, texture: n.figure.texture.key }))`);
  const evanResult = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const n = s.npcs.find(n => n.def.id === 'evan'), evanMarker = n.questMarker;
    s.player.placeAt(n.spot.x, n.spot.y + 10); s.attackButton.pressed = true; s.updateInteraction(s.now);
    const lines = [...s.dialogue.lines];
    while (s.dialogue.isOpen) s.dialogue.advance();
    return { evanMarker, evanSpeaks: lines.some(l => l.portrait === 'evan'), step: s.quests['still-ferry'].step, fog: s.children.list.filter(o => o.name === 'ferry-river-fog').length };
  })()`);
  // 여관 주인과 핀은 여관 안에 있다
  await load('in-ferry-inn&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const people = s.npcs.map(n => ({ id: n.def.id, texture: n.figure.texture.key }));
    const talk = id => {
      const n = s.npcs.find(n => n.def.id === id);
      s.player.placeAt(n.spot.x, n.spot.y + 10); s.attackButton.pressed = true; s.updateInteraction(s.now);
      if (s.storyChoice.isOpen && !s.dialogue.isOpen) s.storyChoice.choose(0);
      const lines = [...s.dialogue.lines];
      while (s.dialogue.isOpen) s.dialogue.advance();
      return lines;
    };
    const innLines = talk('fog-innkeeper');
    const afterInn = s.quests['still-ferry'].step;
    // 멈춘 나루 동안에는 안내 대화 뒤에도 쉬어 갈지 묻지 않는다(여관의 첫 밤은 종소리의 밤)
    __saves.removeItem('untitled-rpg.rest');
    talk('fog-innkeeper');
    const restOffered = s.storyChoice.isOpen;
    if (restOffered) s.storyChoice.accept();
    return { people, innSpeaks: innLines.some(l => l.portrait === 'fog-innkeeper'),
      afterInn, restOffered, rest: __saves.getItem('untitled-rpg.rest') };
  })()`);
  assert.deepEqual(outside.map(p => p.id).sort(), ['evan', 'ferry-fisher', 'morgan']);
  assert.deepEqual(result.people.map(p => p.id).sort(), ['finn', 'fog-innkeeper', 'innkeeper-wife']);
  for (const p of [...outside, ...result.people]) assert.notEqual(p.texture, '__MISSING', p.id);
  assert.equal(evanResult.evanMarker, 'target');
  assert.equal(evanResult.evanSpeaks, true); assert.equal(evanResult.step, 1);
  assert.equal(result.innSpeaks, true); assert.equal(result.afterInn, 2);
  assert.equal(result.restOffered, false);
  assert.equal(result.rest, null);
  assert.ok(evanResult.fog >= 10, '강 위 안개');
});

test('밤의 종소리: 여관에서 방을 얻으면 밤 연출 → 잠든 여관 주인과 안개 환영 → 물가에서 깨우기 → 핀을 달래면 여관에서 아침', { timeout: 120000 }, async () => {
  await load('east-pass&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'still-ferry') break;
    }
    seed['night-bell'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.removeItem('untitled-rpg.rest');
  })()`);
  await load('in-ferry-inn&companion=none');
  const result = await evaluate(`(async () => {
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.headlessStep(t += 16, 16); s = g.scene.getScene('game'); };
    const ready = async map => {
      for (let i = 0; i < 400; i++) {
        step();
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling && !s.opening) return;
        await new Promise(resolve => setTimeout(resolve, 8));
      }
      throw Error('준비 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const npc = id => s.npcs.find(n => n.def.id === id);
    const day = { people: s.npcs.map(n => n.def.id).sort(), marker: npc('fog-innkeeper').questMarker,
      spot: s.walkArea.contains(npc('fog-innkeeper').spot.x, npc('fog-innkeeper').spot.y) };
    const cues = [];
    s.combatAudio.playRestCue = cue => cues.push(cue);
    s.openDialogue(npc('fog-innkeeper').spot); flush();
    const bedroom = s.children.getByName('rest-bedroom-shot');
    const asleep = bedroom?.getByName('rest-hero-pose').frame.name;
    for (let i = 0; i < 200 && !s.opening; i++) { step(); await new Promise(r => setTimeout(r, 4)); }
    step();
    const inn = { opening: !!s.opening, shade: !!s.chapterShade, stage: !!s.nightBellStage, finn: npc('finn').figure.frame.name,
      step: s.quests['night-bell'].step, rest: JSON.parse(__saves.getItem('untitled-rpg.rest') ?? 'null')?.point ?? null };
    s.opening.skip(); await ready('ferry-village');
    const sleeper = npc('fog-innkeeper');
    const chase = { shade: !!s.chapterShade, phantoms: s.enemies.filter(e => e.kind === 'mist-phantom').length,
      sleeping: sleeper.sleepwalking, talkable: s.interactables.includes(sleeper.spot), finn: npc('finn').figure.frame.name,
      others: s.npcs.map(n => n.def.id).sort() };
    for (const e of s.enemies) e.character.setVisible(false);
    s.enemies = [];
    for (let i = 0; i < 3; i++) s.questEvent({ type: 'kill', map: 'ferry-village', monster: 'mist-phantom' });
    const bank = { step: s.quests['night-bell'].step, talkable: s.interactables.includes(sleeper.spot),
      fog: s.children.getByName('night-fog-path')?.texture.key,
      ripplesHidden: s.children.list.filter(o => o.name === 'night-fog-ripple' && !o.visible).length };
    s.player.placeAt(sleeper.spot.x - 60, sleeper.spot.y + 20);
    s.openDialogue(sleeper.spot);
    const stillAsleep = sleeper.sleepwalking;
    flush(); step();
    const river = { opening: !!s.opening, step: s.quests['night-bell'].step, stillAsleep };
    s.opening.skip(); await ready('ferry-village');
    const hug = { people: s.npcs.map(n => n.def.id), frame: npc('finn').figure.frame.name, marker: npc('finn').questMarker };
    s.openDialogue(npc('finn').spot); flush();
    const status = s.quests['night-bell'].status;
    await ready('in-ferry-inn');
    const morning = { people: s.npcs.map(n => n.def.id).sort(), shade: !!s.chapterShade, rest: JSON.parse(__saves.getItem('untitled-rpg.rest')).point };
    __saves.removeItem('untitled-rpg.quests');
    return { day, inn, chase, bank, river, hug, status, morning, asleep, cues };
  })()`, 80000);
  assert.equal(result.asleep, 'asleep');
  assert.deepEqual(result.cues, ['room', 'bell']);
  assert.deepEqual(result.day, { people: ['finn', 'fog-innkeeper', 'innkeeper-wife'], marker: 'target', spot: true });
  // 종소리에 잠이 깨어 쉬지 못했으므로 아직 여관이 쉬는 자리가 되지 않는다(아침에 저장한다).
  assert.deepEqual(result.inn, { opening: true, shade: true, stage: true, finn: 'watch-awake', step: 1, rest: null });
  assert.deepEqual(result.chase, { shade: true, phantoms: 3, sleeping: true, talkable: false, finn: 'warn-father', others: ['finn', 'fog-innkeeper'] });
  assert.deepEqual(result.bank, { step: 2, talkable: true, fog: 'night-fog-path', ripplesHidden: 3 });
  assert.deepEqual(result.river, { opening: true, step: 3, stillAsleep: true });
  assert.deepEqual(result.hug, { people: ['finn'], frame: 'hug-father', marker: 'target' });
  assert.equal(result.status, 'done');
  assert.deepEqual(result.morning, { people: ['finn', 'fog-innkeeper', 'innkeeper-wife'], shade: false, rest: 'ferry-inn' });
});

test('안개 환영은 안개 줄기에서 몸이 생기며 나타나고(그동안 멈춰 있다), 쓰러지면 몸이 흩어지고, 다시 나타날 때도 몸이 생긴다', async () => {
  await load('reed-swamp&monsters=mist-phantom&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), e = s.enemies.find(e => e.kind === 'mist-phantom'), sp = e.character.sprite;
    const tick = ms => e.update(s.now += ms, ms / 1000, s.player, s.walkArea, s.nav, () => {});
    s.player.placeAt(e.character.x - 150, e.character.y);
    sp.playFade('materialize');
    const start = { x: e.character.x, y: e.character.y }, frames = [sp.image.frame.name];
    for (let i = 0; i < 3; i++) { tick(130); frames.push(sp.image.frame.name); }
    const still = e.character.x === start.x && e.character.y === start.y && sp.materializing;
    tick(130);
    const after = { frame: sp.image.frame.name, texture: sp.image.texture.key, materializing: sp.materializing };
    e.character.hurt(99999); e.kill();
    const dying = [sp.image.frame.name];
    for (let i = 0; i < 3; i++) { tick(120); dying.push(sp.image.frame.name); }
    e.respawn(start.x, start.y);
    return { frames, still, after, dying, respawn: sp.image.frame.name, alpha: e.character.alpha };
  })()`);
  assert.deepEqual(result.frames, ['materialize-0', 'materialize-1', 'materialize-2', 'materialize-3']);
  assert.equal(result.still, true);
  assert.equal(result.after.materializing, false);
  assert.match(result.after.texture, /^monster-mist-phantom-walk/);
  assert.deepEqual(result.dying, ['dissipate-0', 'dissipate-1', 'dissipate-2', 'dissipate-3']);
  assert.equal(result.respawn, 'materialize-0');
  assert.equal(result.alpha, 1);
});

test('행상인의 짐: 메리나의 천을 페른에게 가져가면 그 자리에서 수레가 고쳐지고 수레 상점이 열린다', async () => {
  await load('south-field&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'fern-cart') break;
    }
    seed['fern-cover'] = { status: 'active', count: 0, step: 1 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 200, items: {} }));
  })()`);
  await load('village&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), fern = s.npcs.find(n => n.def.id === 'fern');
    const cart = () => s.children.getByName('fern-cart').texture.key;
    const before = cart(), marker = fern.questMarker;
    s.openDialogue(fern.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const after = cart(), status = s.quests['fern-cover'].status;
    // 끝낸 대화 뒤 바로 수레가 열린다: 물품과 장비 가운데 고른다
    const choice = s.storyChoice.isOpen;
    s.storyChoice.choose(1);
    const gearShop = { open: s.characterPanel.isOpen, title: s.characterPanel.title.text,
      bracelet: s.characterPanel.collectEntries(s.characterView()).some(e => e.id === 'reed-knot-bracelet') };
    s.characterPanel.close();
    s.openItemPanel('shop', 'fern');
    const names = s.itemPanel.rows.filter(r => r.name.visible).map(r => r.name.text);
    s.itemPanel.close();
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.inventory');
    return { before, marker, after, status, choice, gearShop, names };
  })()`);
  assert.deepEqual(result, { before: 'fern-cart-damaged', marker: 'target', after: 'fern-cart-repaired', status: 'done', choice: true,
    gearShop: { open: true, title: '페른의 수레 · 여행 장신구', bracelet: true }, names: ['해독 약초', '벼림 숫돌', '부동 연고'] });
});

test('마르타는 나루 대장간 안에 서 있고, 멈춘 나루를 끝낸 뒤 대화하면 2단계 강화와 청동 장신구를 연다', async () => {
  await load('east-pass&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'still-ferry') break;
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 1000, items: {} }));
  })()`);
  await load('in-ferry-marta-smithy&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), marta = s.npcs.find(n => n.def.id === 'marta');
    const placed = { people: s.npcs.map(n => n.def.id), texture: marta.figure.texture.key, spot: s.walkArea.contains(marta.spot.x, marta.spot.y) };
    s.player.placeAt(marta.spot.x - 60, marta.spot.y + 20);
    s.openDialogue(marta.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const panel = s.characterPanel, open = panel.isOpen, title = panel.title.text, tab = panel.currentShopTab;
    s.enhanceGearSlot('body');
    const bodyLv = s.character.gear.enhance.body;
    panel.switchShopTab('buy');
    const ids = panel.collectEntries(s.characterView()).map(e => e.id);
    s.tradeGear('bronze-bell-earring', 'buy');
    const bought = { gold: s.inventory.gold, bag: s.character.gear.bag['bronze-bell-earring'] };
    panel.close();
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.inventory'); __saves.removeItem('untitled-rpg.character');
    return { placed, open, title, tab, bodyLv, ids, bought };
  })()`);
  assert.deepEqual(result.placed.people, ['marta']);
  assert.notEqual(result.placed.texture, '__MISSING');
  assert.equal(result.placed.spot, true);
  assert.equal(result.open, true);
  assert.equal(result.title, '마르타의 대장간');
  assert.equal(result.tab, 'enhance');
  assert.equal(result.bodyLv, 1);
  assert.deepEqual(result.ids, ['bronze-bell-earring']);
  assert.deepEqual(result.bought, { gold: 660, bag: 1 });
});

test('사라진 다섯·새는 지붕·엉킨 그물: 증인은 각자 집에서 증언하고, 늪의 갈대와 그물을 모으면 여관 지붕이 고쳐진다', { timeout: 120000 }, async () => {
  await load('east-pass&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'night-bell') break;
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 0, items: {} }));
  })()`);
  await load('in-ferry-inn&companion=none');
  const result = await evaluate(`(async () => {
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(resolve => setTimeout(resolve, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    // 서브 퀘스트 수락 창은 받고, 쉬어 가기 같은 다른 창은 닫는다.
    const flush = () => {
      while (s.dialogue.isOpen) s.dialogue.advance();
      if (s.storyChoice?.isOpen && s.storyChoice.title.text.startsWith('서브 퀘스트')) s.storyChoice.accept();
      if (s.storyChoice?.isOpen) s.storyChoice.cancel();
      if (s.characterPanel?.isOpen) s.characterPanel.close();
    };
    const witnessPoses = {};
    const talk = id => {
      const n = s.npcs.find(n => n.def.id === id);
      if (!n) throw Error('NPC 없음: ' + id + ' @' + s.mapId);
      s.openDialogue(n.spot);
      const portrait = s.dialogue.portrait.texture.key;
      if (['fisher-daughter', 'herbalist-elder', 'evan'].includes(id)) {
        const poses = new Set();
        while (s.dialogue.isOpen) { poses.add(n.figure.frame.name); s.dialogue.advance(); }
        witnessPoses[id] = [...poses];
      }
      flush();
      return portrait;
    };
    const inspectAll = () => { for (const spot of s.interactables.filter(i => i.id.startsWith('story-'))) { s.openDialogue(spot); flush(); } };
    // 사라진 다섯: 여관 주인 → 증인 셋(각자 집) → 에반 → 마르타
    talk('fog-innkeeper');
    // 서브 의뢰도 받는다: 핀의 어머니(여관)
    talk('innkeeper-wife');
    const portraits = [];
    await restart('in-ferry-fisherman-house'); portraits.push(talk('fisher-daughter'));
    await restart('in-ferry-herbalist-shop'); portraits.push(talk('herbalist-elder'));
    await restart('in-ferry-watermill'); portraits.push(talk('mill-apprentice'));
    await restart('ferry-village'); talk('evan'); talk('ferry-fisher');
    const innBefore = s.children.getByName('village-prop-inn').texture.key;
    await restart('in-ferry-marta-smithy'); talk('marta');
    const missing = s.quests['missing-five'].status;
    // 갈대밭 늪: 갈대 묶음과 그물을 차례로 (한 번에 하나씩 보인다)
    await restart('reed-swamp');
    const art = s.storyMarkers.filter(m => m.type === 'Image').map(m => m.texture.key).sort();
    for (let i = 0; i < 3; i++) inspectAll();
    const ready = [s.quests['leaky-roof'].step, s.quests['tangled-nets'].step];
    const goldBefore = s.inventory.gold;
    await restart('in-ferry-inn'); talk('innkeeper-wife');
    await restart('ferry-village'); talk('ferry-fisher');
    const innAfter = s.children.getByName('village-prop-inn').texture.key;
    const result = { portraits, witnessPoses, missing, art, ready, roof: s.quests['leaky-roof'].status, nets: s.quests['tangled-nets'].status,
      reward: { gold: s.inventory.gold - goldBefore, fish: s.inventory.items['dried-fish'] ?? 0, lunch: s.inventory.items.lunch ?? 0 }, innBefore, innAfter };
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.inventory');
    return result;
  })()`);
  assert.deepEqual(result.portraits, ['portrait-fisher-daughter', 'portrait-herbalist-elder', 'portrait-mill-apprentice']);
  assert.deepEqual(result.witnessPoses, {
    'fisher-daughter': ['fidget-twine', 'tell-story', 'lower-gaze'],
    'herbalist-elder': ['add-herb', 'offer-cup', 'reassuring-nod'],
    evan: ['riverbank-rise', 'riverbank-point', 'riverbank-warn'],
  });
  assert.equal(result.missing, 'done');
  assert.deepEqual(result.art, ['quest-net-1', 'quest-reed-bundle']);
  assert.deepEqual(result.ready, [3, 3]);
  assert.equal(result.roof, 'done');
  assert.equal(result.nets, 'done');
  assert.deepEqual(result.reward, { gold: 50 + 70, fish: 0, lunch: 0 }, '음식 대신 골드');
  assert.equal(result.innBefore, 'ferry-inn');
  assert.equal(result.innAfter, 'ferry-inn-repaired');
});

test('나루 여관 주인은 전용 SD·잠든 걸음·대화 초상화를 사용하고 대화하면 깨어난다', async () => {
  await load('east-stream&npcs=innkeeper&sleepwalk=1&companion=none');
  const result=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'), n=s.npcs[0], start={x:n.x,y:n.y}, poses=new Set();
    const sleeping=n.sleepwalking, texture=n.figure.texture.key;
    for(let i=0;i<6;i++){n.update(s.now+i*250,.25,s.player,s.walkArea);poses.add(n.figure.frame.name);}
    const moved=n.x>start.x&&n.y>start.y, safe=s.walkArea.contains(n.x,n.y);
    const x=n.x,y=n.y;n.update(s.now,0,s.player,s.walkArea);const paused=x===n.x&&y===n.y;
    s.openDialogue(n.spot);
    const portrait=s.dialogue.portrait.texture.key, awake=!n.sleepwalking, idle=n.figure.texture.key;
    while(s.dialogue.isOpen)s.dialogue.advance();
    return {sleeping,texture,poses:poses.size,moved,safe,paused,portrait,awake,idle};
  })()`);
  assert.deepEqual(result,{sleeping:true,texture:'npc-fog-innkeeper-sleepwalk',poses:4,moved:true,safe:true,paused:true,
    portrait:'portrait-fog-innkeeper',awake:true,idle:'npc-fog-innkeeper-cardinal'});
});

test('2장 동쪽 고갯길 퀘스트: 떠날 채비 뒤 고갯길로 가서 딱정벌레 셋을 쫓고 쉼터의 도르를 만난다', async () => {
  await load('east-stream');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    const mains = QUESTS.filter(q => q.main);
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'farewell') + 1)) seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const ready = () => s.sys.isActive() && s.minimap && !s.traveling;
    s.scene.restart({ map: 'east-stream' }); g.step(t += 16, 16);
    for (let i = 0; i < 300 && !(s.mapId === 'east-stream' && ready()); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const started = s.quests['mountain-pass']?.status;
    const toPass = s.map.exits.find(e => e.to === 'east-pass');
    s.player.placeAt((toPass.zone.left + toPass.zone.right) / 2, (toPass.zone.top + toPass.zone.bottom) / 2);
    for (let i = 0; i < 300 && !(s.mapId === 'east-pass' && ready()); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const arrived = s.mapId, beetles = s.enemies.filter(e => e.kind === 'frost-beetle').length;
    const tracker = s.questTracker.text.text;
    for (let i = 0; i < 3; i++) s.questEvent({ type: 'kill', map: 'east-pass', monster: 'frost-beetle' });
    const step = s.quests['mountain-pass']?.step;
    const dor = s.npcs.find(n => n.def.id === 'dor');
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const done = s.quests['mountain-pass']?.status;
    __saves.removeItem('untitled-rpg.quests');
    return { started, arrived, beetles, tracker, step, done };
  })()`);
  assert.equal(result.started, 'active', '떠날 채비 뒤 이어진다');
  assert.equal(result.arrived, 'east-pass');
  assert.equal(result.beetles, 3);
  assert.match(result.tracker, /동쪽 고갯길/);
  assert.equal(result.step, 1, '딱정벌레 셋 뒤 도르를 찾아간다');
  assert.equal(result.done, 'done');
});

test('2장 고개의 쉼터: 까마귀 넷 뒤 도르와 하룻밤을 보내 쉼터가 시작 자리가 되고, 꼭대기를 살펴본 뒤 도르에게 인사한다', async () => {
  await load('east-pass');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    const mains = QUESTS.filter(q => q.main);
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'mountain-pass') + 1)) seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    seed['pass-shelter'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.removeItem('untitled-rpg.rest');
    const ready = () => s.sys.isActive() && s.minimap && !s.traveling;
    s.scene.restart({ map: 'east-pass' }); g.step(t += 16, 16);
    for (let i = 0; i < 300 && !(s.mapId === 'east-pass' && ready()); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const tracker = s.questTracker.text.text;
    for (let i = 0; i < 4; i++) s.questEvent({ type: 'kill', map: 'east-pass', monster: 'fog-crow' });
    const before = s.interactables.some(i => i.id === 'story-pass-summit');
    s.player.hp = 1;
    const dor = s.npcs.find(n => n.def.id === 'dor');
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const sleeping = s.traveling;
    for (let i = 0; i < 400 && s.traveling; i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); }
    const rest = JSON.parse(__saves.getItem('untitled-rpg.rest') ?? 'null')?.point;
    const healed = s.player.hp === s.player.maxHp;
    const summit = s.interactables.find(i => i.id === 'story-pass-summit');
    s.openDialogue(summit); while (s.dialogue.isOpen) s.dialogue.advance();
    const step = s.quests['pass-shelter'].step;
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const done = s.quests['pass-shelter'].status;
    // 끝낸 뒤 첫 대화는 서브 퀘스트 "쉼터의 약초" 제안, 그다음 평소 대화 뒤에 쉬어 갈지 묻는다
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const herbOffer = s.storyChoice.summary.text;
    if (s.storyChoice?.isOpen) s.storyChoice.accept();
    const herbs = s.quests['dor-herbs']?.status;
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const offer = herbs === 'active' && s.storyChoice?.isOpen;
    s.storyChoice?.cancel();
    for (let i = 1; i <= 5; i++) s.questEvent({ type: 'inspect', spot: 'pass-herb-' + i, map: 'east-pass' });
    s.flask = { left: 1, extraCharges: 0, extraHeal: 0 };
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const herbDone = s.quests['dor-herbs']?.status;
    const flaskUpgrade = { title: s.upgradeCelebration.title.text, rows: s.upgradeCelebration.notice.rows };
    s.upgradeCelebration.confirm();
    const beforeDrink = s.flask.left;
    s.player.hp = 1;
    s.drinkFlask();
    const potion = { heal: s.player.hp - 1, before: beforeDrink, left: s.flask.left };
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.rest');
    __saves.removeItem('untitled-rpg.flask');
    return { tracker, before, sleeping, rest, healed, summit: !!summit, step, done, offer, herbOffer, herbDone, flaskUpgrade, potion };
  })()`);
  assert.match(result.tracker, /고개의 쉼터/);
  assert.equal(result.before, false, '하룻밤 전에는 꼭대기 자리가 없다');
  assert.equal(result.sleeping, true, '화면이 어두워지는 동안 게임이 멈춘다');
  assert.equal(result.rest, 'shelter', '고개 쉼터가 다시 시작할 자리가 된다');
  assert.equal(result.healed, true);
  assert.equal(result.summit, true);
  assert.equal(result.step, 3);
  assert.equal(result.done, 'done');
  assert.equal(result.offer, true, '끝낸 뒤 도르에게 말하면 쉬어 갈지 묻는다');
  assert.match(result.herbOffer, /한 모금 회복량 \+25 HP/);
  assert.equal(result.herbDone, 'done');
  assert.deepEqual(result.flaskUpgrade, { title: '회복 물약 강화',
    rows: [{ label: '한 모금 회복량', before: '50 HP', after: '75 HP', change: '+25 HP' }] });
  assert.deepEqual(result.potion, { heal: 75, before: 1, left: 0 }, '약초 의뢰를 보고하면 기존 병에서 75를 회복한다');
});

test('모닥불 대화: 고개 쉼터에서 쉬기 전에 도르와 한 번 이야기하고, 다음에는 그냥 쉰다', async () => {
  await load('east-pass&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    const mains = QUESTS.filter(q => q.main);
    const fill = q => seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'pass-shelter') + 1)) fill(q);
    fill(QUESTS.find(q => q.id === 'dor-herbs'));
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.removeItem('untitled-rpg.campfire');
    const ready = () => s.sys.isActive() && s.minimap && !s.traveling;
    s.scene.restart({ map: 'east-pass' }); g.step(t += 16, 16);
    for (let i = 0; i < 300 && !(s.mapId === 'east-pass' && ready()); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const dor = s.npcs.find(n => n.def.id === 'dor');
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const first = { open: s.storyChoice.isOpen, yes: s.storyChoice.yes.text, hint: s.storyChoice.hint.text };
    s.storyChoice.accept();
    const talk = { open: s.dialogue.isOpen, lines: s.dialogue.lines.map(l => l.text) };
    const campHero = s.children.getByName('campfire-hero');
    const campDor = s.children.getByName('campfire-partner');
    while (s.dialogue.isOpen && s.dialogue.index < 6) s.dialogue.advance();
    const before = s.now;
    for (let i = 0; i < 24; i++) g.headlessStep(t += 16, 16);
    const presentation = { hero: campHero?.frame.name, dor: campDor?.frame.name, frozen: s.now === before };
    while (s.dialogue.isOpen) s.dialogue.advance();
    const resting = s.traveling && s.children.getByName('rest-hero-pose')?.frame.name === 'breathe' && !campHero.visible;
    for (let i = 0; i < 400 && s.traveling; i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); }
    const restored = !s.children.getByName('campfire-shade') && s.player.visible && dor.visible;
    const saved = JSON.parse(__saves.getItem('untitled-rpg.campfire') ?? 'null');
    s.openDialogue(dor.spot); while (s.dialogue.isOpen) s.dialogue.advance();
    const second = { open: s.storyChoice.isOpen, yes: s.storyChoice.yes.text };
    s.storyChoice.accept();
    const secondTalk = s.dialogue.isOpen;
    for (let i = 0; i < 400 && s.traveling; i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); }
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.rest'); __saves.removeItem('untitled-rpg.campfire');
    return { first, talk, presentation, resting, restored, saved, second, secondTalk };
  })()`);
  assert.equal(result.first.open, true, '도르의 평소 대화 뒤에 쉬어 갈지 묻는다');
  assert.match(result.first.yes, /🔥/, '나눌 이야기가 있으면 쉬기 버튼에 모닥불 표시가 붙는다');
  assert.match(result.first.hint, /잠들기 전에 나눌 이야기/);
  assert.equal(result.talk.open, true, '쉬기를 고르면 먼저 모닥불 대화가 열린다');
  assert.match(result.talk.lines[0], /장작 타는 소리/);
  assert.deepEqual(result.presentation, { hero: 'breathe', dor: 'fire-strike', frozen: true });
  assert.equal(result.resting, true, '대화가 끝나면 모닥불에 앉은 자세로 그대로 쉰다');
  assert.equal(result.restored, true, '쉰 뒤에는 불빛과 대화용 자세를 치우고 두 인물을 복원한다');
  assert.deepEqual(result.saved?.seen, ['dor-fire']);
  assert.equal(result.second.open, true);
  assert.doesNotMatch(result.second.yes, /🔥/, '본 대화는 다시 나오지 않는다');
  assert.equal(result.secondTalk, false, '두 번째에는 대화 없이 바로 쉰다');
});

test('장 카드: 1장을 마치면 장 끝 정리와 2장 시작이 차례로 뜨고, 지난 장에서 다시 볼 수 있다', async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    const mains = QUESTS.filter(q => q.main);
    for (const q of mains.slice(0, mains.findIndex(q => q.id === 'first-sword') + 1)) seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.chapter-cards', JSON.stringify({ seen: ['start-1'] }));
    const ready = () => s.sys.isActive() && s.minimap && !s.traveling;
    s.scene.restart({ map: 'village' }); g.step(t += 16, 16);
    for (let i = 0; i < 300 && !(ready() && s.transitions.chapterStage); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const stage = s.transitions.chapterStage;
    const first = stage?.current;
    const nowBefore = s.now;
    for (let i = 0; i < 20; i++) g.step(t += 16, 16);
    const frozen = s.now === nowBefore;
    const early = (stage.press(), stage.current?.id);
    for (let i = 0; i < 120; i++) g.step(t += 16, 16);
    stage.press();
    for (let i = 0; i < 40; i++) g.step(t += 16, 16);
    const second = stage.current;
    for (let i = 0; i < 120; i++) g.step(t += 16, 16);
    stage.press();
    for (let i = 0; i < 40; i++) g.step(t += 16, 16);
    const closed = !s.transitions.chapterStage;
    const saved = JSON.parse(__saves.getItem('untitled-rpg.chapter-cards')).seen;
    const list = s.transitions.replayableChapters();
    s.pauseMenu.open();
    s.pauseMenu.show('chapters');
    const buttons = s.pauseMenu.chapterChoices.filter(c => c.button.visible).map(c => c.button.text);
    s.pauseMenu.playChapter(1);
    const replay = s.transitions.chapterStage?.current?.id;
    const menuClosed = !s.pauseMenu.isOpen;
    for (let i = 0; i < 400 && s.transitions.chapterStage; i++) { s.transitions.chapterStage.press(); g.step(t += 16, 16); }
    const savedAfter = JSON.parse(__saves.getItem('untitled-rpg.chapter-cards')).seen;
    __saves.removeItem('untitled-rpg.quests');
    return { first: first && { id: first.id, title: first.title, recap: first.recap.map(r => r.value) }, frozen, early,
      second: second && { id: second.id, heading: second.heading, title: second.title, lines: second.lines },
      closed, saved, list, buttons, replay, menuClosed, savedAfter };
  })()`);
  assert.equal(result.first?.id, 'end-1', '1장을 마친 저장으로 들어오면 1장 끝 정리가 먼저 뜬다');
  assert.equal(result.first.title, '꺼져 가는 등불');
  assert.ok(result.first.recap.includes('부식의 집행자'));
  assert.equal(result.frozen, true, '카드가 떠 있는 동안 게임 시계가 멈춘다');
  assert.equal(result.early, 'end-1', '뜨자마자 누르면 넘어가지 않는다');
  assert.deepEqual(result.second, { id: 'start-2', heading: '제2장', title: '물안개 나루의 종소리',
    lines: ['처음으로 고개를 넘는다. 등 뒤로 로웬이 작아진다.', '강 건너 나루에서는, 밤마다 울리지 않아야 할 종이 운다.'] });
  assert.equal(result.closed, true);
  assert.deepEqual(result.saved, ['start-1', 'end-1', 'start-2']);
  assert.deepEqual(result.buttons, ['제1장 · 로웬의 하루', '제2장 · 물안개 나루의 종소리']);
  assert.equal(result.replay, 'start-1', '지난 장을 고르면 그 장의 시작 카드부터 다시 튼다');
  assert.equal(result.menuClosed, true);
  assert.deepEqual(result.savedAfter, result.saved, '다시 보기는 저장을 바꾸지 않는다');
});

test('미연결 조연: 토비·종 사내·어머니는 전용 외형과 초상화, 풀무·종·고치 동작을 쓴다', async () => {
  await load('east-stream&npcs=support&companion=none');
  const result=await evaluate(`(()=>{
    const s=window.__game.scene.getScene('game'),t=s.npcs.find(n=>n.def.id==='toby'),r=s.npcs.find(n=>n.def.id==='bell-ringer'),m=s.npcs.find(n=>n.def.id==='bell-ringer-mother');
    const start=t.figure.frame.name;t.update(s.now,.35,s.player,s.walkArea);const bellows=t.figure.frame.name!==start;
    const clock=t.storyElapsed;t.update(s.now,0,s.player,s.walkArea);const frozen=t.storyElapsed===clock;
    const ring=r.figure.frame.name;r.update(s.now,.26,s.player,s.walkArea);const ringing=r.figure.frame.name!==ring;
    const portraits=[];
    const witnesses=['fisher-daughter','herbalist-elder','mill-apprentice','innkeeper-wife','ferry-fisher'].map(id=>s.npcs.find(n=>n.def.id===id));
    for(const n of [r,m,t,...witnesses]){s.openDialogue(n.spot);portraits.push(s.dialogue.portrait.texture.key);while(s.dialogue.isOpen)s.dialogue.advance();}
    const stopped=r.currentStoryAction===undefined&&['npc-bell-ringer-cardinal','npc-bell-ringer-diagonal'].includes(r.figure.texture.key);
    const paused=t.storyElapsed;t.update(s.now,.3,s.player,s.walkArea);const talkPause=t.storyElapsed===paused;
    t.update(s.now+10000,.35,s.player,s.walkArea);const resumed=t.storyElapsed>paused;
    const set=t.setStoryAction('cocoon'),cocoon=t.figure.texture.key;
    s.openDialogue(t.spot);const hero=s.dialogue.portrait.texture.key,asleep=t.currentStoryAction==='cocoon';while(s.dialogue.isOpen)s.dialogue.advance();
    t.setStoryAction();const idle=t.figure.texture.key,normalTalk=t.spot.dialogue;
    return {ids:s.npcs.map(n=>n.def.id).sort(),bellows,frozen,ringing,portraits,stopped,talkPause,resumed,set,cocoon,hero,asleep,idle,normalTalk,
      mother:m.figure.texture.key,motherHeight:m.figure.displayHeight,unsupported:m.setStoryAction('ring'),unknown:r.setStoryAction('toString')};
  })()`);
  assert.deepEqual(result.ids,['bell-ringer','bell-ringer-mother','ferry-fisher','fisher-daughter','fog-innkeeper','herbalist-elder','innkeeper-wife','mill-apprentice','toby']);
  for(const key of ['bellows','frozen','ringing','stopped','talkPause','resumed','set','asleep'])assert.equal(result[key],true,key);
  assert.deepEqual(result.portraits,['portrait-bell-ringer','portrait-bell-ringer-mother','portrait-toby','portrait-fisher-daughter','portrait-herbalist-elder','portrait-mill-apprentice','portrait-innkeeper-wife','portrait-ferry-fisher']);
  assert.equal(result.cocoon,'npc-toby-cocoon');assert.equal(result.hero,'portrait-hero-neutral');
  assert.match(result.idle,/^npc-toby-(cardinal|diagonal)$/);assert.equal(result.normalTalk,'npc-toby');
  assert.match(result.mother,/^npc-bell-ringer-mother-(cardinal|diagonal)$/);assert.ok(Math.abs(result.motherHeight-136)<8,String(result.motherHeight));assert.equal(result.unsupported,false);assert.equal(result.unknown,false);
  await load('east-stream&npcs=support&companion=none&action=sleepwalk');
  assert.equal(await evaluate(`window.__game.scene.getScene('game').textures.get('npc-bell-ringer-ring').getFrameNames().length`),4);
  const motion = await evaluate(`(() => {
    const scene = window.__game.scene.getScene('game');
    const toby = scene.npcs.find(n => n.def.id === 'toby');
    const first = toby.figure.frame.name;
    toby.update(scene.now, .26, scene.player, scene.walkArea);
    const sleepwalk = { texture: toby.figure.texture.key, advanced: toby.figure.frame.name !== first };
    toby.setStoryAction();
    const directions = [[0,1],[-1,0],[1,0],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
    const frames = directions.map(([x,y]) => {
      toby.faceTowards(toby.x + x * 100, toby.y + y * 100);
      return toby.figure.frame.name;
    });
    toby.walkTo([{ x: toby.x + 80, y: toby.y }]);
    toby.update(scene.now, .25, scene.player, scene.walkArea);
    return { sleepwalk, frames, walk: toby.figure.frame.name };
  })()`);
  assert.deepEqual(motion.sleepwalk, { texture: 'npc-toby-sleepwalk', advanced: true });
  assert.deepEqual(motion.frames, ['down-0', 'left-0', 'right-0', 'up-0', 'down-left-0', 'down-right-0', 'up-left-0', 'up-right-0']);
  assert.match(motion.walk, /^right-[123]$/);

  await load('east-stream&npcs=support&companion=none&actor=toby&action=sleepwalk');
  const route = await evaluate(`(() => {
    const scene = window.__game.scene.getScene('game');
    const toby = scene.npcs.find(n => n.def.id === 'toby'), x = toby.x;
    const frames = new Set([toby.figure.frame.name]);
    for (let i = 0; i < 5; i++) {
      toby.update(scene.now + i * 100, .1, scene.player, scene.walkArea);
      frames.add(toby.figure.frame.name);
    }
    return { moving: toby.x > x, sleeping: toby.sleepwalking, frames: [...frames] };
  })()`);
  assert.equal(route.moving && route.sleeping, true);
  assert(route.frames.length > 1 && route.frames.every(name => name.startsWith('sleepwalk-')));
});

test('미연결 계승자 다섯은 각자의 8방향 이동·초상화를 쓰며 본편에 일찍 배치되지 않는다', async () => {
  await load('east-stream&npcs=successors&companion=none');
  const result=await evaluate(`(()=>{
    const s=window.__game.scene.getScene('game');
    return s.npcs.map(n=>{
      const dirs=[[0,1],[-1,0],[1,0],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
      const frames=dirs.map(([x,y])=>{n.faceTowards(n.x+x*100,n.y+y*100);return n.figure.frame.name;});
      const start={x:n.x,y:n.y};n.walkTo([{x:n.x+80,y:n.y}],1);n.update(s.now,.25,s.player,s.walkArea);const moved=n.x>start.x&&n.spot.x===n.x;
      n.release();s.openDialogue(n.spot);const portrait=s.dialogue.portrait.texture.key;while(s.dialogue.isOpen)s.dialogue.advance();
      return {id:n.def.id,frames:new Set(frames).size,moved,portrait,own:n.figure.texture.key.startsWith('npc-'+n.def.id+'-'),safe:s.walkArea.contains(n.x,n.y)};
    });
  })()`);
  assert.deepEqual(result.map(n=>n.id),['bram','mirel','kairen','velka','razen']);
  for(const n of result){assert.equal(n.frames,8,n.id);assert.equal(n.moved,true,n.id);assert.equal(n.own,true,n.id);assert.equal(n.safe,true,n.id);assert.equal(n.portrait,'portrait-'+n.id);}
  await load('east-stream&companion=none');
  assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.some(n=>['bram','mirel','kairen','velka','razen','toby','bell-ringer','bell-ringer-mother'].includes(n.def.id))`),false);
});

test('복구 상점 주민은 작업 그림을 유지하고 대화·거래·재접속 뒤에도 준비를 이어 간다', async () => {
  await load('in-smithy');
  assert.equal(await evaluate(`(() => {
    const doran = window.__game.scene.getScene('game').npcs.find(n => n.def.id === 'doran');
    return doran.currentStoryAction === 'hammer' && doran.figure.texture.key === 'npc-doran-hammer';
  })()`), true, '평상시에도 망치질한다');
  await evaluate(`__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:{'village-raid':{status:'done',count:0},'doran-gel':{status:'done',count:5}}}))`);
  for (const [map,id,action] of [['in-smithy','doran','hammer'],['in-store','merina','supplies'],['in-inn','rosetta','blankets']]) {
    await load(map);
    const result=await evaluate(`(() => {
      const s=window.__game.scene.getScene('game'),n=s.npcs.find(n=>n.def.id===${JSON.stringify(id)}),frames=new Set();
      for(let i=0;i<40;i++){n.update(4000+i*100,.1,s.player,s.walkArea);frames.add(n.figure.frame.name);}
      n.talkedTo(8000,s.player);const before=n.storyElapsed;n.update(8100,.1,s.player,s.walkArea);
      const paused=n.storyElapsed===before;
      s.openDialogue(n.spot);const portrait=s.dialogue.portrait.texture.key;
      while(s.dialogue.isOpen)s.dialogue.advance();
      const trade=n.def.id==='merina'?s.itemPanel.isOpen:n.def.id==='doran'?s.characterPanel.isOpen:true;
      n.update(12000,.6,s.player,s.walkArea);
      return {frames:[...frames],paused,portrait,trade,action:n.currentStoryAction,texture:n.figure.texture.key,resumed:n.storyElapsed>before,
        offset:n.spot.y-n.y,expectedOffset:n.def.talkOffset??0};
    })()`);
    if (id === 'doran') assert.deepEqual(result.frames, ['ready', 'raise', 'swing', 'strike']);
    else assert.equal(result.frames.length, 2, id);
    assert.equal(result.paused,true,id);assert.equal(result.resumed,true,id);
    assert.equal(result.trade,true,id);assert.equal(result.action,action,id);assert.equal(result.texture, id === 'doran' ? 'npc-doran-hammer' : 'npc-village-relief', id);
    assert.equal(result.portrait,'portrait-'+id);assert.ok(Math.abs(result.offset-result.expectedOffset)<.001,id);
    await load(map);
    assert.equal(await evaluate(`window.__game.scene.getScene('game').npcs.find(n=>n.def.id===${JSON.stringify(id)}).currentStoryAction`),action);
  }
});

test('서브 퀘스트는 의뢰를 들은 뒤 수락해야 받는다: 나중에를 고르면 받지 않은 채 남고 들판에 재료 자리도 생기지 않는다', async () => {
  await load('village-north');
  await evaluate(`__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:{'ruan-training':{status:'done',count:3}}}))`);
  await load('village-north');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const linea = s.npcs.find(n => n.def.id === 'linea');
    const talk = () => { s.openDialogue(linea.spot); while (s.dialogue.isOpen) s.dialogue.advance(); };
    talk();
    const asked = s.storyChoice.isOpen, title = s.storyChoice.title.text;
    s.storyChoice.cancel();
    const later = { status: s.quests['linea-flowers']?.status ?? null, marker: linea.questMarker };
    talk();
    const askedAgain = s.storyChoice.isOpen;
    s.storyChoice.accept();
    const accepted = s.quests['linea-flowers']?.status, saved = JSON.parse(__saves.getItem('untitled-rpg.quests')).quests['linea-flowers']?.status;
    return { asked, title, later, askedAgain, accepted, saved };
  })()`);
  assert.equal(result.asked, true, '의뢰 대사가 끝나면 수락 창이 뜬다');
  assert.match(result.title, /리네아|들꽃|서브 퀘스트/);
  assert.deepEqual(result.later, { status: null, marker: 'sub-new' }, '나중에를 고르면 받지 않고 초록 표시가 남는다');
  assert.equal(result.askedAgain, true, '다시 말을 걸면 또 묻는다');
  assert.equal(result.accepted, 'active');
  assert.equal(result.saved, 'active');
  // 받지 않은 동안에는 들판에 들꽃 자리가 없다(받은 뒤에만 생긴다).
  const field = async (state) => {
    await evaluate(`__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:${JSON.stringify(state)}}))`);
    await load('south-field');
    return evaluate(`window.__game.scene.getScene('game').interactables.some(i => i.id === 'story-wildflower')`);
  };
  assert.equal(await field({ 'ruan-training': { status: 'done', count: 3 } }), false);
  assert.equal(await field({ 'ruan-training': { status: 'done', count: 3 }, 'linea-flowers': { status: 'active', count: 0 } }), true);
});

test('1장 채집 소품은 조사 위치와 일치하고 모은 뒤 사라진다', { timeout: 75000 }, async () => {
  await load('south-field');
  const quests = {
    'ruan-training': { status: 'done', count: 3 },
    'linea-flowers': { status: 'active', count: 0 },
    'vernel-tablet': { status: 'active', count: 0 },
    'eila-herbs': { status: 'active', count: 0 },
    'sia-pebble': { status: 'active', count: 0 },
  };
  const saved = await evaluate(`(() => {
    const previous = __saves.getItem('untitled-rpg.quests');
    __saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(quests))});
    return previous;
  })()`);
  const collect = async (pairs) => evaluate(`(() => {
    const scene = window.__game.scene.getScene('game');
    return ${JSON.stringify(pairs)}.map(([id, key]) => {
      const spot = scene.interactables.find(item => item.id === id);
      const prop = scene.children.getByName(key);
      const aligned = prop.texture.key === key && prop.x === spot.x && Math.abs(prop.y - spot.y) <= 6;
      scene.openDialogue(spot);
      const opened = scene.dialogue.isOpen;
      while (scene.dialogue.isOpen) scene.dialogue.advance();
      return [aligned, opened, !prop.active, !scene.interactables.some(item => item.id === id)];
    });
  })()`);
  try {
    await load('south-field');
    const field = await collect([
      ['story-wildflower', 'gathering-wildflower'],
      ['story-ancient-tablet', 'gathering-ancient-tablet'],
      ...[1, 2, 3].map(i => [`story-silver-herb-${i}`, 'gathering-silver-herb']),
    ]);
    assert.deepEqual(field, Array.from({ length: 5 }, () => [true, true, true, true]));
    assert.equal(await evaluate(`!window.__game.scene.getScene('game').children.getByName('gathering-silver-herb')`), true);
    await load('east-stream');
    assert.deepEqual(await collect([['story-stream-pebble', 'icon:items/sia-pebble']]), [[true, true, true, true]]);
  } finally {
    await evaluate(`(() => {
      const saved = ${JSON.stringify(saved)};
      if (saved === null) __saves.removeItem('untitled-rpg.quests');
      else __saves.setItem('untitled-rpg.quests', saved);
    })()`);
  }
});

test('담금질 재료를 도란에게 보고하면 무기가 무료로 +1 강화되고 대장간 창이 열린다', async () => {
  await load('in-smithy');
  await evaluate(`__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:{'ruan-training':{status:'done',count:3},'doran-gel':{status:'ready',count:5}}}))`);
  await load('in-smithy');
  const result = await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),n=s.npcs.find(n=>n.def.id==='doran');
    const before=s.character.gear.enhance.weapon??0,gold=s.inventory.gold;
    s.openDialogue(n.spot);
    while(s.dialogue.isOpen)s.dialogue.advance();
    return {before,after:s.character.gear.enhance.weapon,gold,goldAfter:s.inventory.gold,status:s.quests['doran-gel'].status,panel:s.characterPanel.isOpen,
      saved:JSON.parse(__saves.getItem('untitled-rpg.character')).gear.enhance.weapon};
  })()`);
  assert.equal(result.status, 'done');
  assert.equal(result.after, result.before + 1, JSON.stringify(result));
  assert.equal(result.saved, result.after, '강화가 저장된다');
  assert.equal(result.goldAfter, result.gold, '골드는 그대로다(비용도 보상도 없다)');
  assert.equal(result.panel, true, '대장간 창이 열린다');
});

test('헤르만과 베르넬은 기록·조사 동작에서 걷기로 전환하고 다음 현장에서 작업을 재개한다', async () => {
  await load('village');
  await evaluate(`__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:{'village-raid':{status:'done',count:0}}}))`);
  for(const [map,id,action] of [['village-north','herman','record'],['village','vernel','inspect']]) {
    await load(map);
    const result=await evaluate(`(() => {
      const s=window.__game.scene.getScene('game'),n=s.npcs.find(n=>n.def.id===${JSON.stringify(id)}),start={x:n.x,y:n.y},frames=new Set();
      let walked=false,resumed=false,safe=true;
      for(let i=0;i<1800;i++){
        n.update(i*50,.05,s.player,s.walkArea,s.npcCanStand);safe&&=s.walkArea.contains(n.x,n.y);
        if(n.currentStoryAction===${JSON.stringify(action)})frames.add(n.figure.frame.name);
        else if(n.figure.texture.key.includes('cardinal')||n.figure.texture.key.includes('diagonal'))walked=true;
        if(walked&&Math.hypot(n.x-start.x,n.y-start.y)>100&&n.currentStoryAction===${JSON.stringify(action)}){resumed=true;break;}
      }
      n.talkedTo(100000,s.player);const before=n.storyElapsed;n.update(100100,.1,s.player,s.walkArea);
      const paused=n.storyElapsed===before;
      return {frames:[...frames],walked,resumed,safe,paused,action:n.currentStoryAction,label:n.nameLabel.y};
    })()`);
    assert.equal(result.frames.length,2,id);for(const key of ['walked','resumed','safe','paused'])assert.equal(result[key],true,id+':'+key);
    assert.equal(result.action,action);if(id==='vernel')assert.equal(result.label,-135);
  }
});

test('습격 중 메리나와 로제타는 치유소에서 구호 물품과 담요를 준비한다', async () => {
  await load('village');
  await evaluate(`__saves.setItem('untitled-rpg.quests',JSON.stringify({version:1,quests:{'festival-eve':{status:'done',count:0},'village-raid':{status:'active',step:5,count:0}}}))`);
  await load('in-clinic');
  const result=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game');
    return ['merina','rosetta'].map(id=>{const n=s.npcs.find(n=>n.def.id===id),frames=new Set();
      for(let i=0;i<30;i++) {n.update(i*100,.1,s.player,s.walkArea);frames.add(n.figure.frame.name);}
      return {id,action:n.currentStoryAction,frames:[...frames],safe:s.walkArea.contains(n.x,n.y),texture:n.figure.texture.key};});
  })()`);
  for(const n of result){assert.equal(n.action,n.id==='merina'?'supplies':'blankets');assert.equal(n.frames.length,2);assert.equal(n.safe,true);assert.equal(n.texture,'npc-village-relief');}
});

test('위아래 회피는 입력을 놓거나 스틱이 조금 흔들려도 직진하고 전용 정면·뒷면 그림을 쓴다', async () => {
  await load('south-field&companion=none');
  const results=await evaluate(`(() => {
    const s=window.__game.scene.getScene('game'),p=s.player,hero=p.sprite,out=[];
    s.enemies=[];s.joystick.vector.set(0,0);
    const dirs=['up','down','left','right','up-left','up-right','down-left','down-right'];
    const vector=name=>({x:name==='up'||name==='down'?0:name.includes('left')?-1:1,y:name==='left'||name==='right'?0:name.startsWith('up')?-1:1});
    let ground;
    outer:for(let y=600;y<1700;y+=150)for(let x=600;x<2400;x+=150){
      const safe=dirs.every(name=>{const v=vector(name),len=Math.hypot(v.x,v.y);for(let k=0;k<=25;k++)if(!s.walkArea.contains(x+v.x/len*k*10,y+v.y/len*k*7))return false;return true;});
      if(safe){ground={x,y};break outer;}
    }
    if(!ground)throw Error('회피 테스트용 빈 바닥 없음');
    for(const name of dirs)for(const mode of ['released','held',...(['up','down'].includes(name)?['drift']:[])]){
      p.setDodging(false);p.revive(ground.x,ground.y);hero.play('idle');hero.setAttackFacing(name);
      // The old left/right field deliberately disagrees with the eight-way visual facing.
      p.face(name==='up'?-1:1);
      const v=vector(name),input=mode==='released'?{x:0,y:0}:mode==='drift'?{x:.15,y:v.y}:v;
      s.now+=1000;s.dodgeReadyAt=0;s.startDodge(s.now,new p.knockback.constructor(input.x,input.y));
      const frames=new Set(),mirror=hero.image.scaleX<0;
      for(let i=0;i<6;i++){hero.advance(50);frames.add(hero.image.frame.name);s.now+=50;s.updateDodge(s.now);}
      const parts=hero.spawnGhost(p.x,p.y,p.y-1,0x9fc4ff,.35);const body=parts.getAt(1);
      const ghost=body.texture.key===hero.image.texture.key&&body.frame.name===hero.image.frame.name;parts.destroy();
      const len=Math.hypot(v.x,v.y);
      out.push({name,mode,dx:p.x-ground.x,dy:p.y-ground.y,expectedX:v.x/len*250,expectedY:v.y/len*250*.7,
        look:hero.lookDirection,frames:[...frames],mirror,ghost,finite:hero.parts.every(part=>Number.isFinite(part.x)&&Number.isFinite(part.y)&&Number.isFinite(part.scaleX))});
      p.setDodging(false);
    }
    return out;
  })()`);
  assert.equal(results.length,18);
  for(const r of results){
    assert.ok(Math.abs(r.dx-r.expectedX)<1e-6,JSON.stringify(r));assert.ok(Math.abs(r.dy-r.expectedY)<1e-6,JSON.stringify(r));
    assert.equal(r.look,r.name);assert.equal(r.ghost,true);assert.equal(r.finite,true);
    if(r.name==='up'||r.name==='down'){assert.equal(r.frames.length,4);assert.ok(r.frames.every(f=>f.startsWith('dodge-'+r.name+'-')));assert.equal(r.mirror,false);}
  }
});

test('갈대밭 늪에서 잠복 마물의 물줄기가 조준한 방향으로 나가며 벽과 공격 중단을 반영한다', async () => {
  // 갈대밭 늪은 물안개 나루 남서쪽 길에서 들어간다.
  await load('ferry-village&companion=none');
  assert.equal(await evaluate(`(() => {
    const game = window.__game, scene = game.scene.getScene('game');
    const exit = scene.map.exits.find(exit => exit.to === 'reed-swamp');
    scene.player.placeAt(exit.zone.left + 10, (exit.zone.top + exit.zone.bottom) / 2);
    game.loop.wake();
    return scene.checkExit();
  })()`), true);
  await until(() => evaluate(`window.__game.scene.getScene('game').mapId === 'reed-swamp'
    && window.__game.scene.getScene('game').enemies.some(enemy => enemy.kind === 'swamp-lurker')`));
  const result = await evaluate(`(() => {
    const game = window.__game, scene = game.scene.getScene('game');
    game.loop.sleep();
    const e = scene.enemies[0], p = scene.player, sprite = e.character.sprite;
    const jet = scene.children.getByName('swamp-water-jet-art'), warning = scene.children.getByName('swamp-jet-warning');
    const impact = scene.children.getByName('swamp-water-jet-impact');
    const { windupMs, strikeMs, returnMs } = e.stats;
    const tick = (ms) => {
      scene.now += ms;
      e.update(scene.now, ms / 1000, p, scene.walkArea, scene.nav, scene.onEnemyStrike);
    };
    const aim = (x, y, targetX, targetY) => {
      e.interrupt(scene.now, 0);
      e.state = 'chase';
      e.character.placeAt(x, y);
      p.revive(targetX, targetY);
      p.invulnerableUntil = 0;
      // 물속에 숨어 있던 잠복 마물은 다 올라온 뒤에야 겨누기 시작한다.
      for (let i = 0; i < 200 && e.state !== 'windup'; i++) tick(10);
    };
    aim(1240, 825, 1500, 825);
    const strikeEnd = scene.now + windupMs + strikeMs;
    tick(windupMs - 1);
    const prepared = warning.commandBuffer.length > 0 && !jet.visible
      && sprite.list[0].frame.name === 'attack-right-1' && p.hp === p.maxHp;
    tick(31);
    const fired = jet.visible && jet.texture.key === 'mud-maw-jet' && warning.commandBuffer.length === 0
      && sprite.list[0].frame.name === 'attack-right-2' && p.hp === p.maxHp && !impact.visible;
    tick(220);
    const splashed = impact.visible && impact.frame.name === 'jet-splash';
    const hpAfterHit = p.hp;
    p.invulnerableUntil = 0;
    tick(120);
    const hitOnce = hpAfterHit < p.maxHp && p.hp === hpAfterHit;
    tick(strikeEnd - scene.now + 10);
    const released = sprite.list[0].frame.name === 'attack-right-3';
    tick(returnMs);
    const cleared = !jet.visible && !impact.visible && !warning.commandBuffer.length;

    aim(1240, 825, 1500, 825);
    p.placeAt(1500, 935);
    tick(windupMs + 275);
    const avoided = p.hp === p.maxHp && sprite.list[0].frame.name === 'attack-right-2';
    e.interrupt(scene.now);
    const interrupted = !jet.visible && !impact.visible && !warning.commandBuffer.length;

    aim(1005, 781, 880, 781);
    p.placeAt(620, 781);
    tick(windupMs + 310);
    const wall = e.waterJet.aim.start.x - e.waterJet.aim.length;
    const blocked = p.hp === p.maxHp && wall > 780;
    const splashedAtWall = impact.visible && impact.x === wall && impact.y === 781;
    const terrain = scene.textures.exists('map-art-reed-swamp') && !scene.walkArea.contains(1300, 300);
    return { prepared, fired, splashed, hitOnce, released, cleared, avoided, interrupted, blocked, splashedAtWall, terrain };
  })()`);
  for (const [check, passed] of Object.entries(result)) assert.equal(passed, true, check);
});

test('안개 실 잣기는 바닥을 예고하고 시온·에반을 묶으며 검날에 끊어진다', async () => {
  const map = 'reed-swamp&companion=none&monsters=mist-weaver';
  await load(map);
  // 앞선 테스트가 남긴 저장(장비·능력치·레벨·퀘스트 등)이 검의 길이와 피해를 바꾸지 않게 깨끗한 저장으로 시작한다.
  await evaluate('localStorage.clear()');
  await load(map);
  const bound = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const {threads, caster, evan} = s.mistWeaver;
    const pattern = s.children.getByName('mist-thread-pattern');
    const weaveArt = s.children.getByName('mist-thread-pattern-art');
    const bindArt = s.children.getByName('mist-thread-bind-art');
    const cutArt = s.children.getByName('mist-thread-cut-art');
    const tick = (n = 1) => { for (let i = 0; i < n; i++) s.update(0, 16); };
    const until = (condition) => { for (let i = 0; !condition() && i < 450; i++) tick(); return condition(); };
    until(() => threads.active);
    const warned = pattern.commandBuffer.length > 0 && weaveArt.visible && weaveArt.frame.name === 'weave-start' && !threads.holds(p)
      && caster.character.sprite.list[0].frame.name === 'attack-left-0';
    const realShadow = caster.character.shadow.frame.name === 'shadow-left-0';
    const hp = p.hp, bossHp = caster.character.hp;
    const caught = until(() => threads.holds(p));
    const heldArt = bindArt.visible && bindArt.frame.name === 'bind-rise';
    tick(8);
    const knotVisible = bindArt.visible && bindArt.frame.name === 'bind-knot';
    const before = p.x;
    s.joystick.vector.set(1,0); s.dodgeButton.pressed = true;
    tick(16);
    const rooted = p.x === before && s.dodgeProgress === 1 && hp === p.hp;
    s.joystick.vector.set(0,0);
    s.onAttackKeyDown();
    const selfFreed = until(() => !threads.holds(p));
    const cutVisible = cutArt.visible && cutArt.frame.name === 'sever' && !bindArt.visible;

    tick(35); s.joystick.vector.set(1,0); tick(6); s.joystick.vector.set(0,0);
    const walkingAgain = p.x > before;
    const evanCaught = until(() => threads.holds(evan));
    const evanX = evan.x;
    tick(12);
    const evanRooted = threads.holds(evan) && evan.x === evanX;
    p.placeAt(caster.character.x - 92, caster.character.y);
    s.comboStage = 0;
    s.onAttackKeyDown(); tick(36);
    const bodyUnaffected = caster.untouchable && caster.character.hp === bossHp;
    const missedEvan = threads.holds(evan);
    p.placeAt(evan.x - 103, evan.y);
    s.comboStage = 0;
    s.onAttackKeyDown();
    const evanFreed = until(() => !threads.holds(evan));
    tick(8);
    const evanWalked = evan.x !== evanX;
    return {warned,realShadow,caught,heldArt,knotVisible,cutVisible,rooted,selfFreed,walkingAgain,evanCaught,evanRooted,bodyUnaffected,missedEvan,evanFreed,evanWalked};
  })()`);
  for (const [key, ok] of Object.entries(bound)) assert.equal(ok, true, key);

  await load(map);
  const dodged = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const {threads} = s.mistWeaver;
    const tick = (n = 1) => { for (let i = 0; i < n; i++) s.update(0,16); };
    for (let i = 0; !threads.active && i < 125; i++) tick();
    const origin = {...threads.weave.at};
    s.joystick.vector.set(1,0); s.dodgeButton.pressed = true; tick(); s.joystick.vector.set(0,0);
    tick(25);
    const fixed = origin.x === threads.weave.at.x && origin.y === threads.weave.at.y;
    tick(90);
    return {fixed, moved: p.x > origin.x + 84, escaped: !threads.holds(p)};
  })()`);
  assert.deepEqual(dodged, {fixed: true, moved: true, escaped: true});
});

test('나루의 아홉 실내가 기본 행동 버튼으로 열리고 원본 크기 배경과 투명 가구를 그린다', { timeout: 90000 }, async () => {
  await load('ferry-village&companion=none');
  const results = await evaluate(`(async () => {
    const game = window.__game, s = game.scene.getScene('game');
    s.quests['missing-bronze'] = { status: 'done', count: 1, step: 5 };
    s.saveQuests();
    let time = performance.now();
    const step = () => game.headlessStep(time += 16, 16);
    async function useDoor(spot, offsetY, action, target) {
      s.player.placeAt(spot.x, spot.y + offsetY);
      step();
      if (s.attackButton.text.text !== action) throw Error(spot.id + ': ' + s.attackButton.text.text);
      s.attackButton.pressed = true;
      for (let i = 0; i < 400; i++) {
        step();
        if (s.mapId === target && s.sys.isActive() && s.minimap?.title.text === s.map.name) {
          step();
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 8));
      }
      throw Error('지도 이동 시간 초과: ' + target);
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const results = [];
    for (const door of s.map.interactables.filter(i => i.enter)) {
      await useDoor(door, 0, '들어가기', door.enter.to);
      const bg = s.children.getByName('map-art-background');
      results.push({
        map: s.mapId,
        background: [bg.displayWidth, bg.displayHeight, bg.scaleX, bg.scaleY],
        safeArrival: s.walkArea.contains(s.player.x, s.player.y),
        props: s.map.props.every(p => {
          const object = s.children.getByName('village-prop-' + p.id);
          if (!object || object.texture.key !== p.texture || object.depth !== (p.depth ?? p.y)) return false;
          ctx.clearRect(0, 0, 1, 1);
          ctx.drawImage(object.texture.getSourceImage(), 0, 0);
          if (ctx.getImageData(0, 0, 1, 1).data[3] !== 0) return false;
          return !p.footprint || !s.walkArea.contains(p.x, p.y + p.footprint.offsetY);
        }),
      });
      await useDoor(s.map.interactables[0], -10, '나가기', 'ferry-village');
      results.at(-1).returned = s.walkArea.contains(s.player.x, s.player.y);
    }
    return results;
  })()`, 85000);
  assert.equal(results.length, 9);
  for (const room of results) {
    assert.deepEqual(room.background, [1536, 1024, 1, 1], room.map);
    assert.ok(room.safeArrival && room.props && room.returned, room.map);
  }
  await evaluate("__saves.removeItem('untitled-rpg.quests');");
});

test('나루의 후반부 원화와 늪 마물의 잠복·출현을 재생한다', { timeout: 120000 }, async () => {
  await load('east-stream&npcs=all&actor=bell-ringer&action=caught&companion=none');
  const actions = await evaluate(`(() => {
    const scene = window.__game.scene.getScene('game');
    const groups = {
      evan: ['riverbank', 'defense', 'oar-swing', 'rowing', 'mooring', 'rope-pull', 'cocoon-guard', 'reunion'],
      morgan: ['pole-row', 'work', 'bell-ring', 'confession'],
      marta: ['bell-repair', 'wax-earplugs'], finn: ['kite-flight'], 'mill-apprentice': ['bell-strike'],
    };
    const missing = [];
    for (const [id, names] of Object.entries(groups)) {
      const npc = scene.npcs.find(n => n.def.id === id);
      for (const name of names) {
        if (!npc.setStoryAction(name) || npc.figure.texture.key !== 'npc-' + id + '-' + name) missing.push([id, name]);
      }
    }
    const caught = scene.npcs.find(n => n.def.id === 'bell-ringer').figure.texture.key;
    return { missing, caught };
  })()`);
  assert.deepEqual(actions, { missing: [], caught: 'npc-bell-ringer-caught' });

  // 그림은 저절로 다음 칸으로 넘어가므로 어느 칸인지는 보지 않는다.
  for (const [group, count, prefix] of [['rescue', 4, 'cocoon-'], ['bell-carry', 1, 'carry-step-']]) {
    await load('east-stream&companion=none&npcs=' + group);
    const found = await evaluate(`window.__game.scene.getScene('game').children.list
      .filter(o => o.texture?.key.startsWith('../assets/chapter2/'))
      .map(o => [o.frame.name, o.texture.getFrameNames().length])`);
    assert.equal(found.length, count);
    assert(found.every(([name, size]) => name.startsWith(prefix) && size > 1), JSON.stringify(found));
  }

  await load('reed-swamp&companion=none');
  const swamp = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const enemy = s.enemies.find(e => e.kind === 'swamp-lurker');
    const c = enemy.character, sprite = c.sprite;
    const tick = (dt) => { s.now += dt * 1000; enemy.update(s.now, dt, s.player, s.walkArea, s.nav, () => false); };
    s.player.placeAt(c.x - 1000, c.y);
    tick(0); tick(.5);
    const hidden = [sprite.image.frame.name, enemy.untouchable, c.levelTagText.visible];
    s.player.placeAt(c.x - 100, c.y);
    tick(0);
    const emerge = sprite.image.texture.key;
    tick(.5);
    return { hidden, emerge, ready: enemy.state, frame: sprite.image.texture.key };
  })()`);
  assert.deepEqual(swamp.hidden, ['burrow-hidden', true, false]);
  assert.equal(swamp.emerge, 'monster-swamp-lurker-emerge');
  assert.equal(swamp.ready, 'chase');
  assert.match(swamp.frame, /^monster-swamp-lurker-walk_/);
});

test('축제 놀이: 전야가 되면 세 사람이 걸어 나오고, 반딧불이를 잡아 리본을 받은 뒤 호박과 방울도 할 수 있다', { timeout: 120000 }, async () => {
  await load('village&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const { BELL_TARGETS, BELLS, aimAt, targetAt, targetVisible } = await import('/src/story/bellToss.ts');
    const { GAME_ART } = await import('/src/world/festivalGames/art.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      if (q.id === 'moth-trail') { seed[q.id] = { status: 'ready', step: q.steps.length - 1, count: q.steps.at(-1).need }; break; }
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    // 세 사람의 서브 의뢰는 다른 테스트에서 본다.
    for (const q of QUESTS) if (!q.main && ['doran', 'merina', 'sia'].includes(q.giver)) seed[q.id] = { status: 'done', count: 1 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.removeItem('untitled-rpg.festival-games');
    s.scene.restart({ map: 'village', at: { x: 1650, y: 1500 } });
    for (let i = 0; i < 600; i++) {
      g.step(t += 16, 16); s = g.scene.getScene('game');
      if (s.mapId === 'village' && s.sys.isActive() && s.minimap && !s.traveling && i > 5) break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const step = (n, ms = 25) => { for (let i = 0; i < n; i++) g.headlessStep(t += ms, ms); };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const person = id => s.npcs.find(n => n.def.id === id);
    const talk = id => { s.openDialogue(person(id).spot); flush(); };
    const eve = () => s.quests['festival-eve'];

    const before = ['doran', 'merina', 'sia'].map(id => !!person(id));
    const ribbons = s.inventory.items['sia-festival-ribbon'] ?? 0;
    talk('teon');
    const from = ['doran', 'merina', 'sia'].map(id => ({ x: person(id).x, y: person(id).y }));
    step(600);
    const { FESTIVAL_PLACES } = await import('/src/story/festivalGames.ts');
    const arrived = [['doran', 'pumpkin'], ['merina', 'bells'], ['sia', 'fireflies']].map(([id, game], i) => {
      const n = person(id), at = FESTIVAL_PLACES[game].at;
      return Math.hypot(n.x - at.x, n.y - at.y) < 6 && Math.hypot(from[i].x - at.x, from[i].y - at.y) > 60;
    });

    // 반딧불이: 이야기 → 규칙 → 놀이. 일시정지하면 놀이의 시계도 멈춘다.
    talk('sia');
    const asked = s.storyChoice.isOpen && eve().step === 1;
    s.storyChoice.accept();
    step(60);
    const game1 = s.miniGame, hidden = !s.attackButton.visible && !s.hud.hpBar?.visible, others = s.npcs.filter(n => n.visible).map(n => n.def.id);
    const joystick = s.joystick.base.visible;
    s.onBackButton();
    const at = game1.run.t; step(10);
    const paused = s.pauseMenu.isOpen && game1.run.t === at;
    s.onBackButton(); step(2);
    const resumed = !s.pauseMenu.isOpen && game1.run.t > at && !s.attackButton.visible;
    const clock = s.now;
    for (let i = 0; i < 3000 && !s.dialogue.isOpen; i++) {
      const h = s.player, lit = game1.run.flies.filter(f => f.lit).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
      const d = lit ? Math.hypot(lit.x - h.x, lit.y - h.y) || 1 : 1;
      s.joystick.vector.set(lit ? (lit.x - h.x) / d : 0, lit ? (lit.y - h.y) / d : 0); s.joystick.force = lit ? 1 : 0;
      step(1);
    }
    const caught = { ...game1.run.caught }, frozen = s.now === clock;
    s.dialogue.advance(); s.dialogue.advance(); step(60);
    const released = game1.released.length;
    flush(); step(4);
    const fireflies = { frozen, won: caught.hero > caught.sia, released, step: eve().step, ribbon: s.inventory.items['sia-festival-ribbon'] - ribbons, closed: !s.miniGame && s.attackButton.visible,
      gold: s.inventory.gold > 0, people: s.npcs.every(n => n.visible) };

    // 도란: 가게와 놀이 중에서 고른다. 그만두면 기록 없이 돌아온다.
    talk('doran');
    const doranPicks = s.storyChoice.picks.map(p => p.label);
    s.storyChoice.choose(1);
    const smithy = s.characterPanel.isOpen; s.characterPanel.close();
    talk('doran'); s.storyChoice.choose(0); s.storyChoice.accept(); flush(); step(60);
    const game2 = s.miniGame;
    while (game2.run.t < game2.run.thrown[0].at - 12) step(1, 8);
    s.input.emit('pointerdown', { id: 1 }, []); step(1, 8);
    const slashed = game2.run.score;
    game2.cancel(); step(4);
    const quit = !s.miniGame && s.attackButton.visible && !JSON.parse(__saves.getItem('untitled-rpg.festival-games')).best.pumpkin;

    // 메리나: 방울 맞히기를 끝까지
    talk('merina'); const merinaPicks = s.storyChoice.picks.map(p => p.label);
    s.storyChoice.choose(0); s.storyChoice.accept(); flush(); step(60);
    const game3 = s.miniGame;
    for (let i = 0; i < 6000 && !s.dialogue.isOpen; i++) {
      const now = game3.run.t, a = aimAt(now), land = now + BELLS.flyMs;
      if (BELL_TARGETS.some(b => b.kind !== 'lantern' && targetVisible(b, land) && Math.hypot(targetAt(b, land).x - a.x, targetAt(b, land).y - a.y) < b.radius * 0.6)) s.input.emit('pointerdown', { id: 1 }, []);
      step(1, 16);
    }
    const bells = game3.run.score; flush(); step(4);
    const saved = JSON.parse(__saves.getItem('untitled-rpg.festival-games')).best;
    __saves.removeItem('untitled-rpg.festival-games');
    const painted = Object.values(GAME_ART).every(key => s.textures.get(key).getSourceImage() instanceof HTMLImageElement);
    return { before, arrived, asked, others, joystick, paused, resumed, hidden, fireflies, doranPicks, smithy, slashed, quit, merinaPicks, painted, bellsKept: bells >= 6 && saved.bells === bells, caughtKept: saved.fireflies === caught.hero };
  })()`, 100000);
  assert.deepEqual(result, {
    before: [false, false, false], arrived: [true, true, true], asked: true, others: ['sia'], joystick: true, paused: true, resumed: true, hidden: true,
    fireflies: { frozen: true, won: true, released: 14, step: 2, ribbon: 1, closed: true, gold: true, people: true },
    doranPicks: ['호박 베기', '장비 손보기'], smithy: true, slashed: 3, quit: true, merinaPicks: ['방울 맞히기', '물건 사고팔기'], painted: true, bellsKept: true, caughtKept: true,
  });
});

test('숲에서 들린 소리의 수색 단서는 단계별로 전용 원화를 표시한다', { timeout: 90000 }, async () => {
  await load('south-field&companion=none');
  const result = await evaluate(`(async () => {
    ${RESTART_AT}
    const { QUESTS } = await import('/src/story/quests.ts');
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      if (q.id === 'forest-voice') break;
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    const save = step => __saves.setItem('untitled-rpg.quests', JSON.stringify({
      version: 1, quests: { ...seed, 'forest-voice': { status: 'active', step, count: 0 } },
    }));
    const files = scene => scene.spotMarkers.objects
      .filter(o => o.texture?.getSourceImage() instanceof HTMLImageElement)
      .map(o => o.texture.key);
    save(1);
    let scene = await restartAt('south-field');
    const field = files(scene);
    save(3);
    scene = await restartAt('west-forest');
    const forest = files(scene);
    scene.openDialogue(scene.interactables.find(p => p.id === 'story-drag-marks'));
    while (scene.dialogue.isOpen) scene.dialogue.advance();
    const oak = files(scene);
    scene.quests['forest-voice'] = { status: 'active', step: 6, count: 0 };
    scene.stages.sync(scene.quests);
    const rick = scene.npcById('rick');
    scene.openDialogue(rick.spot);
    const rescue = [rick.figure.texture.key, rick.figure.frame.name, scene.dialogue.portrait.texture.key];
    __saves.removeItem('untitled-rpg.quests');
    return { field, forest, oak, rescue };
  })()`, 65000);
  assert.deepEqual(result, { field: ['forest-broken-spear'], forest: ['forest-drag-marks'], oak: ['forest-claw-marks'],
    rescue: ['npc-rick-story', 'oak-hide', 'portrait-rick'] });
});

test('셋이서 만드는 등불: 둘이 개울로 떠나고, 요정에게서 가지를 되찾아 리네아의 집 앞에서 등불을 만든다', { timeout: 120000 }, async () => {
  await load('village-north&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      if (q.id === 'sia-knot') { seed[q.id] = { status: 'active', step: 1, count: 0 }; break; }
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const opened = async map => {
      for (let i = 0; i < 600; i++) {
        g.step(t += 16, 16); s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('준비 시간 초과: ' + map);
    };
    const restart = async map => { s.scene.restart({ map }); g.step(t += 16, 16); await opened(map); };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const person = id => s.npcs.find(n => n.def.id === id);
    const talk = id => { s.openDialogue(person(id).spot); flush(); };
    const inspect = id => { s.openDialogue(s.interactables.find(p => p.id === id)); flush(); };
    const step = () => s.quests['three-lanterns'].step ?? 0;
    const hit = e => { e.character.hp = 0; s.resolveEnemyHit(e, true, 1, 0, 0); };

    await restart('village-north');
    talk('linea');
    const leaving = ['sia', 'linea'].map(id => s.leavingNpcs.has(person(id)));

    await restart('east-stream');
    const stream = { people: s.npcs.map(n => n.def.id).sort(), marker: person('sia').questMarker, levels: [...new Set(s.enemies.map(e => e.level))] };
    talk('sia');
    const art = s.spotMarkers.objects.some(o => o.texture?.key === 'gathering-willow-twigs');
    inspect('story-lantern-twigs');
    const bundle = s.spotMarkers.objects.some(o => o.texture?.key === 'gathering-lantern-frame-dry');
    const before = s.enemies.length;
    inspect('story-lantern-bundle');
    const thieves = s.enemies.slice(before);
    hit(s.enemies.find(e => e.kind === 'blink-fairy'));
    const wild = s.quests['three-lanterns'].count;
    const thiefView = thieves.map(e => [e.kind, e.level]);
    thieves.forEach(hit);
    const chased = step();
    inspect('story-lantern-dropped');
    s.openDialogue(person('sia').spot);
    const wetKey = 'gathering-lantern-frame-wet';
    const wetAtStream = s.children.getByName(wetKey)?.texture.key === wetKey;
    flush();
    await opened('village-north');
    const yard = { step: step(), people: ['sia', 'linea'].every(id => person(id)), near: Math.hypot(s.player.x - person('linea').x, s.player.y - person('linea').y) < 250 };
    for (let i = 0; i < 400 && s.transitions.active; i++) g.step(t += 16, 16);
    s.openDialogue(person('linea').spot);
    const wetAtYard = s.children.getByName(wetKey)?.texture.key === wetKey;
    flush();
    const framesCleared = !s.children.getByName(wetKey) && !s.children.getByName('gathering-lantern-frame-dry');
    const done = [s.quests['three-lanterns'].status, s.quests['harvest-help']?.status];
    __saves.removeItem('untitled-rpg.quests');
    return { leaving, stream, art, bundle, wetAtStream, wetAtYard, framesCleared, thiefView, wild, chased, yard, done };
  })()`, 90000);
  assert.deepEqual(result.leaving, [true, true]);
  assert.deepEqual(result.stream.people, ['linea', 'sia']);
  assert.equal(result.stream.marker, 'target');
  assert.deepEqual(result.stream.levels, [5]);
  assert.equal(result.art, true, '버들가지 그림이 보인다');
  assert.equal(result.bundle, true, '가지를 묶는 자리에는 뼈대 그림이 보인다');
  assert.ok(result.wetAtStream && result.wetAtYard && result.framesCleared);
  assert.deepEqual(result.thiefView, Array(3).fill(['blink-fairy', 5]));
  assert.equal(result.wild, 0, '원래 살던 요정은 세지 않는다');
  assert.equal(result.chased, 4);
  assert.deepEqual(result.yard, { step: 6, people: true, near: true });
  assert.deepEqual(result.done, ['done', 'active']);
});

test('1장 신규 시트: 시아의 매듭 대화와 개울가 전투에서 각 동작을 재생한다', { timeout: 120000 }, async () => {
  await load('village-north&companion=none');
  const knot = await evaluate(`(() => {
    const scene = window.__game.scene.getScene('game');
    scene.quests = { 'sia-knot': {status: 'active', count: 0, step: 0} };
    const sia = scene.npcs.find(n => n.def.id === 'sia');
    scene.openDialogue(sia.spot);
    const frames = new Set();
    while (scene.dialogue.isOpen) {
      if (sia.figure.texture.key === 'npc-sia-knot') frames.add(sia.figure.frame.name);
      scene.dialogue.advance();
    }
    const result = { frames: [...frames], step: scene.quests['sia-knot'].step, idle: !sia.currentStoryAction };
    __saves.removeItem('untitled-rpg.quests');
    return result;
  })()`);
  assert.deepEqual(knot, { frames: ['take-cord', 'first-wrap', 'second-wrap', 'finish-knot'], step: 1, idle: true });

  await load('east-stream&companion=none');
  const stream = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const fairy = s.enemies.find(e => e.kind === 'blink-fairy');
    const stone = s.enemies.find(e => e.kind === 'stone-sentry');
    const tick = (e, t, dt = .016) => e.update(t, dt, p, s.walkArea, s.nav, () => false);
    p.placeAt(fairy.character.x - 100, fairy.character.y);
    const left = fairy.character.x;
    const fairyFrames = new Set();
    const remember = () => fairyFrames.add(fairy.character.sprite.image.frame.name);
    fairy.onHit(1000, s.walkArea, p); remember();
    for (const offset of [120, 240, 300, 380]) { tick(fairy, 1000 + offset); remember(); }
    const moved = fairy.character.x > left && s.walkArea.contains(fairy.character.x, fairy.character.y);
    tick(fairy, 1600);
    const visible = !fairy.untouchable && fairy.character.sprite.image.frame.name.startsWith('walk-');
    fairy.onHit(1610, s.walkArea, p);
    const cooldown = !fairy.untouchable;
    p.placeAt(stone.character.x - 800, stone.character.y);
    const home = { x: stone.character.x, y: stone.character.y };
    let min = home.x, max = home.x, patrolled = false;
    for (let i = 0; i < 600; i++) {
      tick(stone, 2000 + i * 30, .03);
      min = Math.min(min, stone.character.x); max = Math.max(max, stone.character.x);
      patrolled ||= /^walk-(left|right)-[123]$/.test(stone.character.sprite.image.frame.name);
    }
    p.placeAt(stone.character.x - 68, stone.character.y);
    const stoneFrames = new Set();
    for (let i = 0; i < 60; i++) {
      tick(stone, 20010 + i * 30, .03);
      stoneFrames.add(stone.character.sprite.image.frame.name);
    }
    return { fairyFrames: [...fairyFrames], moved, visible, cooldown, patrolled,
      route: min >= home.x - 94 && min < home.x - 65 && max <= home.x + 94 && max > home.x + 65,
      strike: stoneFrames.has('attack-left-2') };
  })()`);
  assert.deepEqual(stream.fairyFrames, ['blink-ready', 'blink-break', 'blink-trace', 'blink-return']);
  for (const key of ['moved', 'visible', 'cooldown', 'patrolled', 'route', 'strike']) assert.equal(stream[key], true, key);
});

test('낚시 노인은 나루에서 낚시를 하다가 대화 중 정면 SD와 자신의 초상화를 쓴다', async () => {
  const map = 'ferry-village&companion=none';
  await load(map);
  const saved = await evaluate(`(() => {
    const save = __saves.getItem('untitled-rpg.quests');
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: {
      'first-sword': {status:'done',count:1}, 'still-ferry': {status:'done',count:1}
    } }));
    return save;
  })()`);
  try {
    await load(map);
    const checks = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const n = s.npcs.find(n => n.def.id === 'fishing-elder');
      const first = n.figure.frame.name;
      const tick = (n = 1) => { for (let i = 0; i < n; i++) s.update(0, 16); };
      tick(20);
      const fishing = n.figure.texture.key === 'npc-fishing-elder-fish-idle' && n.figure.frame.name !== first;
      s.player.placeAt(n.spot.x, n.spot.y);
      tick();
      const reachable = s.walkArea.contains(n.x, n.y) && s.walkArea.contains(n.spot.x, n.spot.y) && s.primaryAction === 'talk';
      s.onAttackKeyDown(); tick();
      const dialogue = s.dialogue.isOpen && s.dialogue.portrait.texture.key === 'portrait-fishing-elder'
        && n.figure.texture.key === 'npc-fishing-elder-idle';
      while (s.dialogue.isOpen) s.dialogue.advance();
      return { fishing, reachable, dialogue, resumed: n.figure.texture.key === 'npc-fishing-elder-fish-idle' };
    })()`);
    assert.deepEqual(checks, { fishing: true, reachable: true, dialogue: true, resumed: true });
  } finally {
    await evaluate(`(() => { const save = ${JSON.stringify(saved)};
      if (save === null) __saves.removeItem('untitled-rpg.quests');
      else __saves.setItem('untitled-rpg.quests', save);
    })()`);
  }
});

test('버들목 잡화점 문으로 드나들고 가구 발밑은 걸을 수 없다', { timeout: 90000 }, async () => {
  await load('willow-village&companion=none');
  const result = await evaluate(`(async () => {
    const game = window.__game, s = game.scene.getScene('game');
    let time = performance.now();
    const step = () => game.headlessStep(time += 16, 16);
    async function useDoor(id, action, target) {
      const door = s.interactables.find(spot => spot.id === id);
      s.player.placeAt(door.x, door.y);
      step();
      if (s.attackButton.text.text !== action) throw Error(id + ': ' + s.attackButton.text.text);
      s.attackButton.pressed = true;
      for (let i = 0; i < 400; i++) {
        step();
        if (s.mapId === target && s.sys.isActive() && s.minimap?.title.text === s.map.name) {
          step();
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 8));
      }
      throw Error('지도 이동 시간 초과: ' + target);
    }
    await useDoor('door-willow-store', '들어가기', 'in-willow-store');
    const ground = s.children.getByName('map-art-background');
    const background = [ground.displayWidth, ground.displayHeight, ground.scaleX, ground.scaleY];
    const entry = s.walkArea.contains(s.player.x, s.player.y);
    const aisleClear = [560, 640, 730, 820].every(y => s.walkArea.contains(750, y));
    const wallBlocked = !s.walkArea.contains(750, 430) && !s.walkArea.contains(130, 540);
    const furniture = s.map.props.filter(p => {
      const image = s.children.getByName('village-prop-' + p.frame);
      return image?.texture.key === p.texture && image.depth === p.y && image.scaleX <= 1 &&
        !s.walkArea.contains(p.x, p.y + p.footprint.offsetY);
    }).length;
    await useDoor('exit-willow-store', '나가기', 'willow-village');
    const returned = s.walkArea.contains(s.player.x, s.player.y);
    return { background, entry, aisleClear, wallBlocked, furniture, returned };
  })()`, 65000);
  assert.deepEqual(result, {
    background: [1536, 1024, 1, 1], entry: true, aisleClear: true, wallBlocked: true, furniture: 4, returned: true,
  });
});

test('버들목 주민 네 명이 각자의 걷기 시트와 대화 초상화를 사용한다', async () => {
  await load('willow-village&companion=none');
  const storageKey = 'untitled-rpg.quests';
  const saved = await evaluate(`__saves.getItem('${storageKey}')`);
  const questIndex = QUESTS.findIndex(quest => quest.id === 'white-flower-mark');
  const completed = Object.fromEntries(QUESTS.slice(0, questIndex).filter(quest => quest.main).map(quest => [quest.id, {
    status: 'done', count: (quest.steps?.at(-1) ?? quest.objective).need,
    ...(quest.steps ? { step: quest.steps.length - 1 } : {}),
  }]));
  const visits = [
    { map: 'in-willow-station', id: 'basque', step: 5 },
    { map: 'willow-village', id: 'arin', step: 6 },
    { map: 'willow-village', id: 'dona', step: 7 },
    { map: 'in-willow-inn', id: 'willow-innkeeper', step: 10 },
  ];
  try {
    for (const { map, id, step } of visits) {
      const quests = { ...completed, 'white-flower-mark': { status: 'active', count: 0, step } };
      await evaluate(`__saves.setItem('${storageKey}', ${JSON.stringify(serializeQuests(quests))}); true`);
      await load(`${map}&companion=none`);
      const result = await evaluate(`(() => {
        const s = window.__game.scene.getScene('game');
        const id = ${JSON.stringify(id)}, n = s.npcs.find(npc => npc.def.id === id);
        n.faceTowards(n.x + 100, n.y);
        const cardinal = n.figure.texture.key;
        n.faceTowards(n.x + 100, n.y + 100);
        const diagonal = n.figure.texture.key;
        s.openDialogue(n.spot);
        const result = { cardinal, diagonal, portrait: s.dialogue.portrait.texture.key, visible: s.dialogue.portrait.visible };
        if (id === 'arin') {
          const frames = new Set();
          while (s.dialogue.isOpen) {
            if (n.figure.texture.key === 'npc-arin-show-scar') frames.add(n.figure.frame.name);
            s.dialogue.advance();
          }
          result.frames = [...frames];
          result.resumed = n.currentStoryAction === undefined;
        }
        return result;
      })()`);
      assert.deepEqual(result, {
        cardinal: `npc-${id}-cardinal`, diagonal: `npc-${id}-diagonal`, portrait: `portrait-${id}`, visible: true,
        ...(id === 'arin' ? { frames: ['lift-hand', 'show-scar'], resumed: true } : {}),
      });
    }
  } finally {
    await evaluate(`(() => { const saved = ${JSON.stringify(saved)};
      if (saved === null) __saves.removeItem('${storageKey}');
      else __saves.setItem('${storageKey}', saved);
    })()`);
  }
});

test('강 끝의 약속에서 역참 편지와 렌의 지도를 단계에 맞춰 표시한다', async () => {
  const questKey = 'untitled-rpg.quests';
  const saveKeys = [questKey, 'untitled-rpg.inventory', 'untitled-rpg.ren-debt'];
  const questIndex = QUESTS.findIndex(quest => quest.id === 'river-end-promise');
  const quests = Object.fromEntries(QUESTS.slice(0, questIndex).filter(quest => quest.main).map(quest => [quest.id, {
    status: 'done', count: (quest.steps?.at(-1) ?? quest.objective).need,
    ...(quest.steps ? { step: quest.steps.length - 1 } : {}),
  }]));
  quests['river-end-promise'] = { status: 'active', count: 0, step: 3 };
  await load('in-willow-station&companion=none');
  const saved = await evaluate(`${JSON.stringify(saveKeys)}.map(key => __saves.getItem(key))`);
  try {
    await evaluate(`__saves.setItem('${questKey}', ${JSON.stringify(serializeQuests(quests))}); true`);
    await load('in-willow-station&companion=none');
    const letters = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const art = s.children.getByName('dialogue-illustration');
      return ['story-linea-letter', 'story-eila-note', 'story-fern-note'].map(id => {
        const spot = s.interactables.find(spot => spot.id === id);
        const prop = s.spotMarkers.objects.find(object => object.type === 'Image');
        s.openDialogue(spot);
        const choice = [prop?.texture.key, art.visible ? art.texture.key : null];
        while (s.dialogue.isOpen) s.dialogue.advance();
        return [...choice, !art.visible];
      });
    })()`);
    assert.deepEqual(letters, ['icon:items/linea-letter-willow', 'willow-eila-note', 'willow-fern-note']
      .map(key => [key, key, true]));

    await load('willow-village&companion=none');
    const maps = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const art = s.children.getByName('dialogue-illustration');
      const ren = s.npcs.find(npc => npc.def.id === 'ren');
      const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
      s.openDialogue(ren.spot);
      const rolled = art.visible ? art.texture.key : null;
      flush();
      s.economy.changeGold(300);
      s.openDialogue(ren.spot);
      s.storyChoice.accept();
      const unfolded = art.visible ? art.texture.key : null;
      flush();
      const icons = ['linea-letter-willow', 'ren-road-map'].every(id =>
        s.textures.exists('icon:items/' + id) && s.textures.get('item-icons').has(id));
      return { rolled, unfolded, icons, hidden: !art.visible };
    })()`);
    assert.deepEqual(maps, { rolled: 'icon:items/ren-road-map', unfolded: 'willow-ren-road-map-open', icons: true, hidden: true });
  } finally {
    await evaluate(`${JSON.stringify(saveKeys)}.forEach((key, i) => {
      const value = ${JSON.stringify(saved)}[i];
      if (value === null) __saves.removeItem(key);
      else __saves.setItem(key, value);
    })`);
  }
});

test('3장 메인 1에서 흰 꽃 표식과 지팡이 회수, 사냥개 숨결, 취침 그림을 재생한다', async () => {
  await load('river-road&companion=none');
  const storageKeys = ['untitled-rpg.quests', 'untitled-rpg.rest'];
  const saved = await evaluate(`${JSON.stringify(storageKeys)}.map(key => __saves.getItem(key))`);
  const questIndex = QUESTS.findIndex(quest => quest.id === 'white-flower-mark');
  const completed = Object.fromEntries(QUESTS.slice(0, questIndex).filter(quest => quest.main).map(quest => [quest.id, {
    status: 'done', count: (quest.steps?.at(-1) ?? quest.objective).need,
    ...(quest.steps ? { step: quest.steps.length - 1 } : {}),
  }]));
  const visit = async (map, step) => {
    const quests = { ...completed, 'white-flower-mark': { status: 'active', count: 0, step } };
    await evaluate(`__saves.setItem('${storageKeys[0]}', ${JSON.stringify(serializeQuests(quests))}); true`);
    await load(`${map}&companion=none`);
  };
  try {
    await visit('river-road', 1);
    const road = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const enok = () => s.npcs.find(npc => npc.def.id === 'enok');
      const tracks = s.children.list.filter(o => o.name === 'village-prop-ford-beast-tracks' && o.texture.key !== '__MISSING').length;
      const stone = s.children.getByName('village-prop-white-flower-stone')?.texture.key;
      s.openDialogue(s.interactables.find(spot => spot.id === 'story-white-flower-mark'));
      while (s.dialogue.isOpen) s.dialogue.advance();
      const pilgrims = s.npcs.filter(npc => npc.def.id.startsWith('pilgrim-')).map(npc => npc.figure.texture.key);
      const earlyEnok = enok().figure.texture.key;
      for (let i = 0; i < 3; i++) s.questEvent({ type: 'kill', map: 'river-road', monster: 'shoal-glider' });
      const magpies = s.enemies.filter(e => e.kind === 'water-magpie');
      const first = magpies[0], sprite = first.character.sprite;
      const carried = magpies.filter(e => e.character.sprite.carriesPilgrimStaff).length;
      const staff = sprite.getByName('pilgrim-staff-carried');
      const poses = new Set();
      for (const [dx, dy] of [[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1],[1,0],[1,1]]) {
        sprite.setMovement(dx, dy);
        sprite.showAttack(50, 100, 100, 100);
        if (Number.isFinite(staff.x) && Number.isFinite(staff.y)) poses.add(staff.x + ',' + staff.y);
      }
      first.character.alive = false;
      s.resolveEnemyHit(first, true, 1, 0, 0);
      const drop = s.children.getByName('pilgrim-staff-drop')?.texture.key;
      return { tracks, stone, pilgrims, earlyEnok, carried, poses: poses.size, drop,
        count: s.quests['white-flower-mark'].count, stillCarrying: first.character.sprite.carriesPilgrimStaff };
    })()`);
    assert.deepEqual(road, { tracks: 2, stone: 'river-road-white-flower-stone', pilgrims: ['npc-pilgrim-a-cardinal', 'npc-pilgrim-b-cardinal'],
      earlyEnok: 'npc-enok-empty-cardinal', carried: 3, poses: 8, drop: 'river-road-white-flower-staff', count: 1, stillCarrying: false });

    await load('river-road&companion=none');
    const returned = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const enok = () => s.npcs.find(npc => npc.def.id === 'enok');
      const carriers = s.enemies.filter(e => e.kind === 'water-magpie' && e.character.sprite.carriesPilgrimStaff);
      for (const bird of carriers) {
        bird.character.alive = false;
        s.resolveEnemyHit(bird, true, 1, 0, 0);
      }
      const recoveredEnok = enok().figure.texture.key;
      const npc = enok(), poses = new Set();
      s.openDialogue(npc.spot);
      let portrait;
      while (s.dialogue.isOpen) {
        if (npc.figure.texture.key === 'npc-enok-staff-return') poses.add(npc.figure.frame.name);
        if (s.dialogue.portrait.visible && !portrait) portrait = s.dialogue.portrait.texture.key;
        s.dialogue.advance();
      }
      return { remaining: carriers.length, recoveredEnok, portrait, poses: [...poses], departed: !enok() };
    })()`);
    assert.deepEqual(returned, { remaining: 2, recoveredEnok: 'npc-enok-cardinal', portrait: 'portrait-enok',
      poses: ['receive-staff', 'bow-with-staff', 'rise-with-staff'], departed: true });

    await visit('willow-field', 8);
    const breath = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game'), p = s.player;
      const stump = s.children.getByName('village-prop-ashen-willow-stump');
      const stumpArt = stump?.texture.key;
      const stumpSolid = stump && !s.walkArea.contains(stump.x, stump.y - 8);
      const e = s.enemies.find(enemy => enemy.kind === 'ashen-hound');
      const c = e.character;
      p.placeAt(c.x - 150, c.y);
      const initialHp = p.hp, x = c.x, y = c.y, frames = new Set();
      // 숨결 준비 시간(HOUND_BREATH.windupMs)이 조정되어도 숨결이 닿고 끝날 때까지 본다.
      for (let i = 0; i < ${Math.ceil((HOUND_BREATH.windupMs + 304) / 16)}; i++) {
        s.now = 10000 + i * 16;
        e.update(s.now, .016, p, s.walkArea, s.nav, s.onEnemyStrike);
        if (c.sprite.image.texture.key === 'monster-ashen-hound-breath') frames.add(c.sprite.image.frame.name);
      }
      return { stumpArt, stumpSolid, frames: frames.size, stationary: x === c.x && y === c.y, hit: p.hp < initialHp, marked: s.corrosionMarkUntil > s.now };
    })()`);
    assert.deepEqual(breath, { stumpArt: 'willow-field-ashen-willow-stump', stumpSolid: true, frames: 4, stationary: true, hit: true, marked: true });

    await visit('in-willow-inn', 10);
    const stay = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      s.openDialogue(s.npcs.find(npc => npc.def.id === 'willow-innkeeper').spot);
      while (s.dialogue.isOpen) s.dialogue.advance();
      const shot = s.children.getByName('rest-bedroom-shot');
      const hero = shot?.getByName('rest-hero-pose');
      const start = [hero?.texture.key, hero?.frame.name, shot?.getByName('rest-bedroom')?.texture.key];
      for (let i = 0; i < 180; i++) s.update(0, 16);
      return { start, morning: !s.traveling, completed: s.quests['white-flower-mark'].status };
    })()`);
    assert.deepEqual(stay, { start: ['hero-rest-sleep', 'asleep', 'rest-guest-room'], morning: true, completed: 'done' });
  } finally {
    await evaluate(`${JSON.stringify(storageKeys)}.forEach((key, i) => {
      const value = ${JSON.stringify(saved)}[i];
      if (value === null) __saves.removeItem(key);
      else __saves.setItem(key, value);
    })`);
  }
});

test('갈대밭 연습에서 시아의 환영과 안개 보스의 시트를 실제 행동으로 재생한다', async () => {
  await load('reed-swamp&companion=none&monsters=mist-weaver');
  const checks = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const {caster, threads, effects} = s.mistWeaver;
    const effect = s.children.getByName('mist-weaver-effect');
    const apparition = s.children.getByName('chapter2-sia-apparition');
    const ring = s.children.getByName('mist-weaver-cocoon-ring');
    const ringImage = ring.list[0];
    const tick = (n = 1) => { for (let i = 0; i < n; i++) s.update(0, 16); };
    const arrivedFromMist = effect.texture.key === 'mist-weaver-form' && !caster.character.visible;
    tick(35);
    p.placeAt(apparition.x, apparition.y);
    tick(); s.onAttackKeyDown(); tick();
    // 환영은 시아의 목소리로 말하지 않는다: 말없이 손을 흔드는 아이(초상화 없는 서술)와 시온의 깨달음.
    const sawIllusion = s.dialogue.isOpen && s.dialogue.lines[0].speaker === '안개 속' && !s.dialogue.portrait.visible
      && !s.dialogue.lines.some(l => l.portrait === 'sia');
    while (s.dialogue.isOpen) s.dialogue.advance();
    tick(36);
    const dissolving = apparition.frame.name === 'dissolve' && apparition.visible;
    tick(36);
    const gone = !apparition.visible && !s.interactables.some(spot => spot.id === 'fog-sia-apparition');

    // Start the extra skill cycle without waiting for the two thread casts covered by the preceding test.
    threads.clear();
    s.mistWeaver.threadCasts = 2;
    s.mistWeaver.nextSkillAt = s.now;
    p.placeAt(caster.character.x - 240, caster.character.y);
    const beforeX = p.x;
    // 돌풍은 예고(바람줄기)를 한참 보인 뒤에 나가므로, 시온이 밀려날 때까지 기다린다.
    for (let i = 0; i < 200 && !(p.x < beforeX); i++) tick();
    const gust = effect.texture.key === 'mist-weaver-gust' && p.x < beforeX;
    // 돌풍이 다 지나가야 다음 기술(안개 고리)이 나온다.
    for (let i = 0; i < 200 && effects.motionKind; i++) tick();
    p.knockback.set(0, 0);
    p.placeAt(caster.character.x - 130, caster.character.y);
    s.mistWeaver.nextSkillAt = s.now + 100;
    tick(28);
    const opening = ring.visible && ringImage.frame.name === 'wide' && ringImage.rotation > 0;
    for (let i = 0; !effects.bound && i < 140; i++) tick();
    const cocoon = effects.bound && effect.texture.key === 'mist-weaver-wrap' && !ring.visible;
    if (!cocoon) throw Error(JSON.stringify({ motion: effects.motion, texture: effect.texture.key,
      ring: ring.visible, extraSkill: s.mistWeaver.extraSkill, t: s.now, next: s.mistWeaver.nextSkillAt, p: [p.x,p.y] }));
    const beforeAttack = effects.motion.expires;
    s.onAttackKeyDown();
    tick(35);
    const cutsCocoon = effects.bound && effects.motion.expires < beforeAttack;
    tick(115);
    const from = {x:caster.character.x,y:caster.character.y};
    s.mistWeaver.nextSkillAt = s.now;
    tick(2);
    const disperses = !caster.character.visible && effect.frame.name === 'solid';
    tick(70);
    const reappears = caster.character.visible && caster.character.y !== from.y;
    const bell = s.interactables.find(spot => spot.id === 'fog-shrine-bell');
    p.placeAt(bell.x, bell.y);
    tick(); s.onAttackKeyDown(); tick();
    const dormancy = effects.sleeping && effect.texture.key === 'mist-weaver-dormant' && !caster.character.visible;
    tick(50);
    return {arrivedFromMist, sawIllusion, dissolving, gone, gust, opening, cocoon, cutsCocoon, disperses, reappears, dormancy,
      ended: !effect.visible && !caster.character.visible && !threads.active};
  })()`);
  for (const [check, passed] of Object.entries(checks)) assert.equal(passed, true, check);
});

test('2단 패링(내상·회복), 헛막기 연타, 차지 패링, 보스 산탄 직선 반사, 방어구 4부위 승급이 실제 씬에서 정상 동작한다', async () => {
  await load('south-field&monsters=corrosion-executioner');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.some(e => e.kind === 'corrosion-executioner'); })()`));
  const result = await evaluate(`(async () => {
    const { BLOCK } = await import('/src/config.ts');
    const { armorAppearanceStage: armorAppearanceRank } = await import('/src/items/equipment.ts');
    const g = window.__game, s = g.scene.getScene('game'), p = s.player;
    let t = performance.now();
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(t += 16, 16); };
    const exec = s.enemies.find(x => x.kind === 'corrosion-executioner');
    s.enemies = [exec];
    p.revive(1000, 650);
    exec.character.revive(1260, 650);
    // 공격 중인 적은 반사탄에 맞아도 공격이 끊기지 않으므로, 이 검사 동안에는 쉬게 둔다(스스로 돌진해 와 흡수를 깨지 않게).
    exec.state = 'recover'; exec.timer = Infinity;
    p.face(1); p.sprite.setAttackFacing('right');

    // 1) 보스(돌진형)의 원거리 산탄(!hit.melee) 패링 시 온 방향으로 반사탄 발사
    s.parryReadyAt = 0; s.blockButton.pressed = true; step();
    const volleyParried = s.onEnemyStrike(exec, {
      fromX: p.x + 30, fromY: p.y, toX: p.x, toY: p.y, radiusX: 30, radiusY: 30, dx: -1, dy: 0, damageScale: 0.45,
    });
    const volleyShots = s.reflectedShots.length;
    const volleyDx = s.reflectedShots[0]?.dx ?? 0;
    const execHpBefore = exec.character.hp;
    step(40);
    const volleyHit = exec.character.hp < execHpBefore;

    // 2) 불완전 막기(정밀 창+20ms) → 담아 둔 기운이 깨지고 내상 발생(HP 감소, 치명적이지 않음)
    s.blockButton.isDown = false; step(40);
    const tierBeforeImperfect = s.absorb.tier;
    p.hp = p.maxHp; p.invulnerableUntil = 0; s.internalDamage = 0;
    exec.character.placeAt(p.x + 80, p.y);
    s.parryReadyAt = 0; s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.now += BLOCK.whiffPerfectWindowsMs[0] + 20;
    s.onEnemyStrike(exec, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    const imperfectInternal = s.internalDamage > 0 && p.hp < p.maxHp && p.hp >= 1 && tierBeforeImperfect > 0 && s.absorb.tier === 0;

    // 3) 헛막기 누적 → 다음 막기의 activePerfectWindowMs 축소(170 → 110)
    s.blockButton.isDown = false;
    s.parryReadyAt = 0; s.parryWhiff = { count: 0, lastWhiffAt: -Infinity };
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.now += BLOCK.windowMs + 10; s.updatePlayer(s.now, 0);
    const afterWhiff = s.parryWhiff.count;
    s.now += BLOCK.cooldownMs;
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    const shrunkWindow = s.activePerfectWindowMs < BLOCK.whiffPerfectWindowsMs[0];

    // 4) 차지 패링: chargeHoldMs 충전 후 해제 → unboundUntil 활성, 공격 시 반사 피해 + 3단 흡수 (대경직 없음)
    //    4장 「행렬의 뒤」에서 브람에게 배운 뒤에만 모은다(chargeParryLearned). 배우기 전에는 길게 눌러도 모으지 않는다.
    s.blockButton.isDown = false;
    s.now += BLOCK.cooldownMs + 50;
    s.parryReadyAt = 0; s.blockNeedsRelease = false;
    s.blockButton.pressed = true; s.blockButton.isDown = true; s.updatePlayer(s.now, 0);
    s.now += BLOCK.chargeHoldMs + 20; s.updatePlayer(s.now, 0);
    s.blockButton.isDown = false; s.updatePlayer(s.now, 0);
    const lockedBeforeBram = !(s.unboundUntil > s.now);
    s.quests = { ...s.quests, 'refugee-column': { status: 'done', count: 0 } };
    s.blockButton.isDown = false;
    s.now += BLOCK.cooldownMs + 50;
    s.parryReadyAt = 0; s.blockNeedsRelease = false;
    s.blockButton.pressed = true; s.blockButton.isDown = true; s.updatePlayer(s.now, 0);
    s.now += BLOCK.chargeHoldMs + 20; s.updatePlayer(s.now, 0);
    s.blockButton.isDown = false; s.updatePlayer(s.now, 0);
    const unboundArmed = s.unboundUntil > s.now;
    p.invulnerableUntil = 0;
    const hpBeforeUnbound = exec.character.hp;
    s.onEnemyStrike(exec, { fromX: p.x + 80, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    const unboundWorked = exec.character.hp < hpBeforeUnbound && exec.parryStunUntil <= s.now && s.absorb.tier === 3;

    // 5) 방어구 4부위(head/body/hands/feet) 모두 1단계 승급 시 armorAppearanceStage === 1
    s.quests['first-sword'] = { status: 'done', count: 1 };
    s.inventory = { gold: 50000, items: { 'iron-shard': 50, 'slime-gel': 50, 'bronze-ingot': 50, 'tanned-leather': 50 } };
    s.openCharacterPanel('items', true);
    for (const slot of ['head', 'body', 'hands']) s.promoteGearSlot(slot);
    const armorBeforeFourth = armorAppearanceRank(s.character.gear);
    s.promoteGearSlot('feet');
    const armorAfterFourth = armorAppearanceRank(s.character.gear);
    // 장에 따른 상한은 없다: 재료가 남아 있으면 2단계로 오른다.
    s.promoteGearSlot('feet');
    const feetAgain = s.character.gear.rank.feet;
    s.characterPanel.close();

    return {
      volleyParried, volleyShots, volleyDx, volleyHit,
      imperfectInternal, afterWhiff, shrunkWindow,
      unboundArmed, unboundWorked, lockedBeforeBram,
      armorBeforeFourth, armorAfterFourth, feetAgain,
    };
  })()`);
  assert.equal(result.volleyParried, true);
  assert.equal(result.volleyShots, 1, '보스 산탄도 원거리 반사탄 생성');
  assert.ok(result.volleyDx > 0.9, '산탄이 온 방향(+x)으로 반사');
  assert.equal(result.volleyHit, true, '반사탄이 보스에게 명중');
  assert.equal(result.imperfectInternal, true, '불완전 막기 내상 적용');
  assert.equal(result.afterWhiff, 1, '헛막기 누적');
  assert.equal(result.shrunkWindow, true, '연타 시 정밀 창 축소');
  assert.equal(result.lockedBeforeBram, true, '브람에게 배우기 전에는 차지 패링이 모이지 않는다');
  assert.equal(result.unboundArmed, true, '차지 패링 방출 창 활성');
  assert.equal(result.unboundWorked, true, '차지 패링 발동');
  assert.equal(result.armorBeforeFourth, 0);
  assert.equal(result.armorAfterFourth, 1);
  assert.equal(result.feetAgain, 2, '재료가 있으면 이어서 승급한다');
});

test('2장 후반의 보라색 버섯과 나루 물 마물이 전투에서 새 시트를 쓴다', { timeout: 90000 }, async () => {
  await load('reed-swamp&companion=none&monsters=foundry-waterdrop-mushroom');
  const mushroom = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const enemy = s.enemies.find(e => e.kind === 'foundry-waterdrop-mushroom');
    const art = enemy.character.sprite.list[0];
    const idle = art.texture.key.startsWith('monster-foundry-waterdrop-mushroom-walk');
    const frames = new Set();
    let violetShot = false;
    for (let i = 0; i < 120; i++) {
      s.update(0, 16);
      frames.add(art.texture.key);
      violetShot ||= enemy.projectiles?.[0]?.image.texture.key === 'monster-foundry-water-shot';
    }
    const attacks = [...frames].some(key => key.startsWith('monster-foundry-waterdrop-mushroom-attack'));
    return { idle, attacks, violetShot, originalEnemiesRemoved: s.enemies.every(e => e.kind === enemy.kind) };
  })()`);
  assert.deepEqual(mushroom, { idle: true, attacks: true, violetShot: true, originalEnemiesRemoved: true });

  await load('reed-swamp&companion=none&monsters=river-fish-hunter');
  const river = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const enemy = s.enemies.find(e => e.kind === 'river-fish-hunter');
    const art = enemy.character.sprite.list[0];
    const surface = art.texture.key === 'monster-river-surface' && enemy.untouchable;
    const initialHp = p.hp;
    const frames = new Set();
    let exposed = false;
    for (let i = 0; i < 120; i++) {
      s.update(0, 16);
      frames.add(art.frame.name);
      if (art.frame.name === 'snap') exposed ||= !enemy.untouchable;
    }
    const atWaterline = enemy.character.x === 935 && enemy.character.y === 405
      && !s.walkArea.contains(enemy.character.x, enemy.character.y);
    const damage = p.hp < initialHp;
    p.placeAt(950, 466);
    p.knockback.set(0, 0);
    for (let i = 0; i < 210 && art.frame.name !== 'breach'; i++) s.update(0, 16);
    p.sprite.setMovement(0, -1);
    enemy.character.hp = 1;
    s.onAttackKeyDown();
    for (let i = 0; i < 42 && enemy.character.alive; i++) s.update(0, 16);
    return { surface, exposed, atWaterline, damage, defeated: !enemy.character.alive,
      defeatArt: art.texture.key === 'monster-river-fish-hunter-idle',
      sequence: ['prepare', 'breach', 'snap', 'submerge'].every(frame => frames.has(frame)) };
  })()`);
  assert.deepEqual(river, { surface: true, exposed: true, atWaterline: true, damage: true,
    sequence: true, defeated: true, defeatArt: true });
});

test('안개 분신은 매듭과 고치에서 각자 새 동작을 쓰고 검에 흩어진다', async () => {
  await load('reed-swamp&companion=none&monsters=mist-weaver&clones=1');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const {threads, clones} = s.mistWeaver;
    const tick = n => { for (let i = 0; i < n; i++) s.update(0, 16); };
    const untie = s.children.getByName.bind(s.children, 'mist-clone-untie');
    const reaching = () => s.children.list.filter(o => o.name === 'mist-clone-reach');
    tick(139);
    const works = untie()?.texture.key === 'mist-clone-untie' && reaching().length === 2
      && reaching().every(actor => actor.texture.key === 'mist-clone-reach');
    const targets = s.children.list.filter(o => o.name === 'mist-clone-target-cocoon').length === 2
      && !!s.children.getByName('mist-clone-target-knot');
    const firstPose = untie()?.frame.name;
    tick(19);
    const advances = untie()?.frame.name !== firstPose && !threads.active;
    for (const actor of [untie(), ...reaching()]) {
      const blade = { base: { x: actor.x - 30, y: actor.y - 85 }, tip: { x: actor.x + 30, y: actor.y - 85 } };
      clones.cut({ previous: blade, current: blade }, s.now);
    }
    tick(1);
    const dissolves = untie()?.texture.key === 'mist-weaver-form';
    tick(33);
    return {works, targets, advances, dissolves, cleared: !clones.active && !untie() && reaching().length === 0};
  })()`);
  assert.deepEqual(result, {works: true, targets: true, advances: true, dissolves: true, cleared: true});
});

test('구출 후 확인 씬에서 배 위 여섯 명과 두 회복 동작을 재생한다', async () => {
  await load('east-stream&companion=none&npcs=rescue-aftermath');
  const result = await evaluate(`(() => {
    const game = window.__game, s = game.scene.getScene('game');
    const boat = s.children.getByName('rescue-aftermath-boat');
    const aboard = s.children.list.filter(o => o.name?.startsWith('rescue-aboard-'));
    const fisher = s.children.getByName('rescue-fisher-sit-up');
    const joan = s.children.getByName('rescue-joan-supported-stand');
    const first = [fisher.frame.name, joan.frame.name];
    const registered = [fisher, joan].every(o => o.texture.getFrameNames().length === 4);
    let t = performance.now();
    for (let i = 0; i < 110; i++) game.headlessStep(t += 16, 16);
    return { aboard: aboard.length, onDeck: aboard.every(o => o.depth > boat.depth),
      first, registered, later: [fisher.frame.name, joan.frame.name] };
  })()`);
  assert.equal(result.aboard, 6);
  assert.equal(result.onDeck && result.registered, true);
  assert.deepEqual(result.first, ['resting', 'lean']);
  assert(result.later.every((name, i) => name !== result.first[i]));
});

test('집 휴식은 시온이 앉아 쉬는 시트와 서서히 차는 회복 막대를 보여 준다', async () => {
  await load('in-home&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player;
    const saved = __saves.getItem('untitled-rpg.rest');
    p.hp = 12; s.drawHud();
    const at = {x:p.x, y:p.y};
    const pose = () => s.children.getByName('rest-hero-pose');
    const hp = () => Number(s.hud.hpText.text.match(/HP (\\d+)/)[1]);
    const tick = n => { for (let i=0; i<n; i++) { s.update(0, 16); s.events.emit('postupdate', 0, 16); } };
    s.openDialogue(s.interactables.find(spot => spot.id === 'rest-home'));
    s.storyChoice.accept();
    const start = { locked: s.traveling, pose: pose()?.frame.name, hero: p.visible, saved: JSON.parse(__saves.getItem('untitled-rpg.rest')).point };
    tick(31);
    const during = { pose: pose()?.frame.name, hp: hp(), max: p.maxHp, hidden: !p.visible };
    s.openPause();
    const inputLocked = !s.pauseMenu.isOpen;
    tick(42);
    const ends = { released: !s.traveling, artGone: !pose(), hero: p.visible, filled: hp() === p.maxHp,
      samePlace: at.x === p.x && at.y === p.y };
    if (saved === null) __saves.removeItem('untitled-rpg.rest'); else __saves.setItem('untitled-rpg.rest', saved);
    return { start, during, ends, inputLocked };
  })()`);
  assert.deepEqual(result.start, {locked: true, pose: 'lower', hero: false, saved: 'home'});
  assert.equal(result.during.pose, 'breathe');
  assert(result.during.hp > 12 && result.during.hp < result.during.max);
  assert.equal(result.during.hidden && result.inputLocked, true);
  assert.deepEqual(result.ends, {released: true, artGone: true, hero: true, filled: true, samePlace: true});
});

test('여관 숙박은 눕고 어두워진 뒤 아침빛과 일어서는 시트를 보여 준다', async () => {
  await load('in-inn&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const cues = [];
    const saved = __saves.getItem('untitled-rpg.rest');
    s.combatAudio.playRestCue = cue => cues.push(cue);
    const tick = n => { for (let i=0; i<n; i++) s.update(0, 16); };
    s.restWithPresentation('inn');
    const shot = s.children.getByName('rest-bedroom-shot');
    const hero = shot.getByName('rest-hero-pose');
    const veil = shot.getByName('rest-veil');
    const initial = hero.frame.name;
    tick(68);
    const dark = veil.alpha > .9 && hero.frame.name === 'asleep';
    tick(51);
    const sits = hero.frame.name === 'sit-up';
    tick(21);
    const light = shot.getByName('rest-morning-light');
    const stands = hero.frame.name === 'awake' && veil.alpha < .1 && light.commandBuffer.length > 0;
    tick(34);
    const finished = !s.traveling && !s.children.getByName('rest-bedroom-shot');
    if (saved === null) __saves.removeItem('untitled-rpg.rest'); else __saves.setItem('untitled-rpg.rest', saved);
    return { initial, dark, sits, stands, finished, cues };
  })()`);
  assert.deepEqual(result, {initial: 'asleep', dark: true, sits: true, stands: true, finished: true, cues: ['room', 'morning']});
});

test('습격 중 리네아의 집은 북쪽 길을 막기 전까지 잠기고, 종소리의 밤에 쓰러지면 밤의 나루 여관 문 앞에서 다시 시작한다', async () => {
  await load('village-north&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const doneUntil = id => {
      const seed = {};
      for (const q of QUESTS.filter(q => q.main)) {
        if (q.id === id) break;
        seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      }
      return seed;
    };
    const restart = async (map, quests) => {
      __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests }));
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const tryLinea = () => {
      const door = s.interactables.find(i => i.enter?.to === 'in-linea');
      s.enterDoor(door);
      const r = { dialogue: s.dialogue.isOpen, traveling: s.traveling };
      while (s.dialogue.isOpen) s.dialogue.advance();
      return r;
    };
    await restart('village-north', { ...doneUntil('village-raid'), 'village-raid': { status: 'active', count: 0, step: 0 } });
    const locked = tryLinea();
    await restart('village-north', { ...doneUntil('village-raid'), 'village-raid': { status: 'active', count: 0, step: 5 } });
    const open = tryLinea();
    __saves.setItem('untitled-rpg.rest', JSON.stringify({ version: 1, point: 'shelter' }));
    await restart('ferry-village', { ...doneUntil('night-bell'), 'night-bell': { status: 'active', count: 1, step: 1 } });
    const night = s.restartPoint();
    await restart('ferry-village', { ...doneUntil('missing-five'), 'missing-five': { status: 'active', count: 0 } });
    const day = s.restartPoint();
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.rest');
    return { locked, open, night: night.map, day: day.map };
  })()`);
  assert.deepEqual(result.locked, { dialogue: true, traveling: false }, '습격 초반에는 문 앞에서 독백만 한다');
  assert.deepEqual(result.open, { dialogue: false, traveling: true }, '골목을 살필 때부터는 들어갈 수 있다');
  assert.equal(result.night, 'ferry-village');
  assert.equal(result.day, 'east-pass', '밤이 아니면 마지막으로 쉰 곳(고개 쉼터)');
});

test('퀘스트 8 두 개의 종소리: 핀의 제보 뒤 해 질 녘 나루, 창고 뒤 사내가 종을 치다 붙잡혀 끌려가고, 청동 부스러기를 주워 에반에게 알린다', { timeout: 120000 }, async () => {
  await load('in-ferry-inn&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'missing-five') break;
    }
    seed['two-bells'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const talk = id => {
      const n = s.npcs.find(n => n.def.id === id);
      s.openDialogue(n.spot);
      const poses = [];
      while (s.dialogue.isOpen) { poses.push(n.currentStoryAction); s.dialogue.advance(); }
      return poses;
    };
    await restart('in-ferry-inn');
    talk('finn');
    const afterFinn = s.quests['two-bells'].step;
    await restart('ferry-village');
    const dusk = !!s.chapterShade;
    const ringer = s.npcs.find(n => n.def.id === 'bell-ringer');
    const ringing = ringer?.currentStoryAction;
    const textureOk = ringer && ringer.figure.texture.key !== '__MISSING';
    const poses = talk('bell-ringer');
    const leading = s.leavingNpcs.size;
    const talkable = s.interactables.includes(ringer.spot);
    for (let i = 0; i < 900 && s.npcs.includes(ringer); i++) g.step(t += 16, 16);
    const gone = !s.npcs.includes(ringer);
    const shard = s.interactables.find(i => i.id === 'story-bronze-shard');
    s.openDialogue(shard); while (s.dialogue.isOpen) s.dialogue.advance();
    const afterShard = s.quests['two-bells'].step;
    await restart('in-ferry-inn'); talk('finn');
    await restart('ferry-village'); talk('evan');
    const done = s.quests['two-bells'].status;
    // 끝나면 "그날 밤" 자막을 거쳐 밤의 나루로 넘어간다.
    const transitioning = s.traveling;
    for (let i = 0; i < 800 && s.traveling; i++) { g.step(t += 16, 16); await new Promise(r => setTimeout(r, 5)); s = g.scene.getScene('game'); }
    for (let i = 0; i < 300 && !(s.mapId === 'ferry-village' && s.sys.isActive() && s.minimap && !s.traveling); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const nightAfter = transitioning && !!s.chapterShade && s.quests['that-night']?.status === 'active';
    __saves.removeItem('untitled-rpg.quests');
    return { afterFinn, dusk, ringing, textureOk, caught: poses.includes('caught-startle') && poses.includes('caught-silent'), leading, talkable, gone, shard: !!shard, afterShard, done, nightAfter };
  })()`, 100000);
  assert.deepEqual(result, { afterFinn: 1, dusk: true, ringing: 'ring', textureOk: true, caught: true, leading: 1, talkable: false,
    gone: true, shard: true, afterShard: 3, done: 'done', nightAfter: true });
});

test('퀘스트 9 그날 밤에도: 밤의 나루에서 마르타의 외침 → 발자국과 안개 환영 → 강가의 에반 → 여관에서 아침 → 마르타가 청동을 알아본다', { timeout: 120000 }, async () => {
  await load('ferry-village&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'two-bells') break;
    }
    seed['that-night'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const ready = map => s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling;
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (ready(map)) return;
        await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const talk = id => { s.openDialogue(s.npcs.find(n => n.def.id === id).spot); flush(); };
    const inspect = id => { s.openDialogue(s.interactables.find(i => i.id === id)); flush(); };
    await restart('ferry-village');
    const night = !!s.chapterShade, people = s.npcs.map(n => n.def.id).sort();
    talk('marta');
    inspect('story-toby-trail-1');
    const phantoms = s.enemies.filter(e => e.kind === 'mist-phantom' && e.character.alive).length;
    for (let i = 0; i < 3; i++) s.questEvent({ type: 'kill', map: 'ferry-village', monster: 'mist-phantom' });
    inspect('story-toby-trail-2');
    talk('evan');
    for (let i = 0; i < 800 && s.traveling; i++) { g.step(t += 16, 16); await new Promise(r => setTimeout(r, 5)); s = g.scene.getScene('game'); }
    for (let i = 0; i < 300 && !ready('in-ferry-inn'); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const morning = { map: s.mapId, shade: !!s.chapterShade, rest: JSON.parse(__saves.getItem('untitled-rpg.rest') ?? '{}').point };
    await restart('in-ferry-marta-smithy');
    talk('marta');
    const done = s.quests['that-night'].status;
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.rest');
    return { night, people, phantoms, morning, done };
  })()`);
  assert.deepEqual(result, { night: true, people: ['evan', 'marta'], phantoms: 3,
    morning: { map: 'in-ferry-inn', shade: false, rest: 'ferry-inn' }, done: 'done' });
});

test('퀘스트 10 마르타의 노래: 나루 북쪽 흙길로 주물터에 올라가 여울·실·버섯·노래 벽을 거쳐 마르타에게 돌아온다', { timeout: 120000 }, async () => {
  await load('ferry-village&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'that-night') break;
    }
    const ready = map => s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling;
    const settle = async map => {
      for (let i = 0; i < 800; i++) {
        s = g.scene.getScene('game');
        if (ready(map)) return;
        await new Promise(r => setTimeout(r, 5)); g.step(t += 16, 16);
      }
      throw Error('맵 이동 시간 초과: ' + map);
    };
    const restart = async map => { s.scene.restart({ map }); g.step(t += 16, 16); await settle(map); };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const talk = id => { s.openDialogue(s.npcs.find(n => n.def.id === id).spot); flush(); };
    const inspect = id => { const spot = s.interactables.find(i => i.id === id); if (!spot) throw Error('없음: ' + id); s.openDialogue(spot); flush(); };
    const walkInto = async (x, y, map) => { s.player.placeAt(x, y); g.step(t += 16, 16); await settle(map); };

    // 퀘스트 9만 끝낸 저장: 주물터 길은 아직 닫혀 있다.
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    await restart('ferry-village');
    const exit = s.map.exits.find(e => e.to === 'abandoned-foundry');
    // 저장을 읽으면 퀘스트 10이 바로 이어지므로, 이어지기 전 상태를 잠깐 넣어 닫혀 있는지 본다.
    const loaded = s.quests; s.quests = seed;
    const closedBefore = !!s.exitBlockReason(exit);
    s.quests = loaded;
    // 저장을 다시 읽으면 퀘스트 10이 이어진다.
    await restart('in-ferry-marta-smithy');
    const accepted = s.quests['marta-song']?.status;
    talk('marta');
    await restart('ferry-village');
    const openAfter = !s.exitBlockReason(exit);
    await walkInto(2975, 150, 'abandoned-foundry');
    const arrived = { x: Math.round(s.player.x), y: Math.round(s.player.y), mushrooms: s.enemies.filter(e => e.kind === 'foundry-waterdrop-mushroom').length,
      art: ['foundry-collapsed-kiln', 'foundry-song-wall', 'foundry-mold-1', 'foundry-sia-thread-rock'].every(k => s.textures.exists(k)) };
    inspect('story-ford-tracks');
    inspect('story-sia-thread');
    for (let i = 0; i < 4; i++) s.questEvent({ type: 'kill', map: 'abandoned-foundry', monster: 'foundry-waterdrop-mushroom' });
    inspect('story-song-wall');
    await walkInto(1690, 2250, 'ferry-village');
    const back = { x: Math.round(s.player.x), y: Math.round(s.player.y) };
    await restart('in-ferry-marta-smithy');
    talk('marta');
    const done = s.quests['marta-song'].status;
    __saves.removeItem('untitled-rpg.quests');
    return { closedBefore, accepted, openAfter, arrived, back, done };
  })()`);
  assert.deepEqual(result, { closedBefore: true, accepted: 'active', openAfter: true,
    arrived: { x: 1690, y: 2060, mushrooms: 5, art: true }, back: { x: 2975, y: 330 }, done: 'done' });
});

test('공격 중인 적은 칼에 맞아도 공격이 끊기지 않고 밀리지 않으며, 공격 중이 아닐 때만 움찔한다', async () => {
  await load('south-field');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const e = s.enemies.find(e => e.kind === 'slime'), c = e.character;
    e.beginWindup(s.now, 1, 0);
    const hp = c.hp;
    s.resolveEnemyHit(e, c.hurt(1), 1, 0, 40);
    const windup = { state: e.state, mid: e.midAttack, push: Math.hypot(c.knockback.x, c.knockback.y), hurt: c.hp < hp };
    // 연타의 다음 타를 기다리는 틈도 공격 중이다.
    e.state = 'recover'; e.chainPending = true; e.timer = s.now + 100;
    s.resolveEnemyHit(e, false, 1, 0, 40);
    const gap = { state: e.state, chainPending: e.chainPending };
    // 공격 중이 아니면 예전처럼 밀리고 멈칫한다.
    e.chainPending = false; e.state = 'chase'; c.knockback.set(0, 0);
    s.resolveEnemyHit(e, false, 1, 0, 40);
    const idle = { state: e.state, mid: e.midAttack, pushed: c.knockback.x > 0 };
    return { windup, gap, idle };
  })()`);
  assert.deepEqual(result, {
    windup: { state: 'windup', mid: true, push: 0, hurt: true },
    gap: { state: 'recover', chainPending: true },
    idle: { state: 'recover', mid: false, pushed: true },
  });
});

test('1장 보스의 돌진은 주인공을 치고 지나간 뒤 같은 빠르기로 더 달려가고, 결계에 닿으면 그 자리에서 멈춘다', async () => {
  await load('south-field&companion=none');
  const result = await evaluate(`(async () => {
    const { Enemy } = await import('/src/combat/Enemy.ts');
    const { BOSS } = await import('/src/combat/bossPattern.ts');
    const s = window.__game.scene.getScene('game'), p = s.player;
    for (const e of s.enemies) e.character.placeAt(-9999, -9999);
    const charge = (area) => {
      const boss = new Enemy(s, 'corrosion-executioner', 1300, 1300, 7, true);
      p.placeAt(1500, 1300);
      const c = boss.character, startX = c.x;
      let hitX;
      boss.beginWindup(0, 1, 0);
      let t = 0;
      while (boss.state === 'windup' && t < 3000) {
        t += 16;
        boss.update(t, 0.016, p, area, s.nav, () => { hitX ??= c.x; return false; });
      }
      const out = { travelled: Math.round(c.x - startX), pastHero: Math.round(c.x - p.x), hit: hitX !== undefined };
      boss.character.destroy();
      return out;
    };
    const open = charge(s.walkArea);
    // 주인공 바로 뒤(x 1600)에 결계가 있으면 거기서 멈춘다.
    const fenced = charge(s.walkArea.fenced((x) => x < 1600));
    return { open, fenced, planned: BOSS.chargeDistance + BOSS.chargeOvershoot };
  })()`);
  assert.equal(result.open.hit, true, '돌진이 주인공을 친다');
  assert.ok(result.open.travelled >= result.planned - 5, '열린 땅에서는 계획한 거리를 다 달린다: ' + JSON.stringify(result));
  // 주인공은 200px 앞에 서 있으므로, 계획한 거리에서 그만큼을 뺀 나머지를 지나쳐 달린다.
  assert.ok(result.open.pastHero >= result.planned - 205, '주인공을 지나 한참 더 간다: ' + JSON.stringify(result));
  assert.equal(result.fenced.hit, true);
  assert.ok(result.fenced.travelled <= 300 && result.fenced.pastHero <= 100, '결계 앞에서 멈춘다: ' + JSON.stringify(result));
});

test('버티기: 보통 적은 연속 두 번까지만 움찔하고 그다음엔 버티며, 정예는 공격 중이 아니어도 맞아서 움찔하지 않는다', async () => {
  await load('south-field&monsters=corrosion-executioner&companion=none');
  await until(() => evaluate(`(() => { const g = window.__game, s = g.scene.getScene('game'); g.step(performance.now(), 16); return s.enemies.some(e => e.kind === 'corrosion-executioner'); })()`));
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const slime = s.enemies.find(e => e.kind === 'slime'), c = slime.character;
    const hit = (e) => { e.state = e.state === 'recover' ? e.state : 'chase'; const ch = e.character; ch.knockback.set(0, 0); s.resolveEnemyHit(e, false, 1, 0, 40); return { state: e.state, pushed: ch.knockback.x > 0 }; };
    const t0 = s.now;
    const first = hit(slime);
    s.now = t0 + 320; const second = hit(slime);
    s.now = t0 + 640; slime.state = 'chase'; const third = hit(slime);
    const armored = slime.poiseArmored(s.now);
    const exec = s.enemies.find(e => e.kind === 'corrosion-executioner');
    exec.state = 'chase';
    const elite = { boss: exec.boss, elite: exec.elite, ...hit(exec) };
    return { first, second, third, armored, elite };
  })()`);
  assert.deepEqual(result.first, { state: 'recover', pushed: true });
  assert.deepEqual(result.second, { state: 'recover', pushed: true });
  assert.deepEqual(result.third, { state: 'chase', pushed: false }, '세 번째 연속 타에는 움찔하지 않는다');
  assert.equal(result.armored, true);
  assert.equal(result.elite.boss, false);
  assert.equal(result.elite.elite, true);
  assert.equal(result.elite.state, 'chase', '정예는 맞아도 움찔하지 않고 하던 일을 계속한다');
});

test('마을에서 싸우지 않을 때 회피 대기는 1초이고, 마을이라도 전투 중이거나 사냥터에서는 기존 대기를 쓴다', async () => {
  await load('village&companion=none');
  const town = await evaluate(`(async () => {
    const { DODGE } = await import('/src/config.ts');
    const s = window.__game.scene.getScene('game');
    const now = s.now;
    s.startDodge(now, { x: 1, y: 0 });
    const peace = Math.round(s.dodgeReadyAt - now);
    // 마을에 전투가 벌어지면(쫓아오는 적) 기존 대기를 쓴다.
    const { Enemy } = await import('/src/combat/Enemy.ts');
    const e = new Enemy(s, 'slime-green', s.player.x + 200, s.player.y, 1); e.state = 'chase'; s.enemies.push(e);
    s.dodgeReadyAt = 0; s.startDodge(now + 2000, { x: 1, y: 0 });
    const fight = Math.round(s.dodgeReadyAt - (now + 2000));
    // 전투가 끝나면 남은 긴 대기도 1초로 줄어든다.
    e.state = 'wander'; s.updateCombatCooldowns(now + 2100);
    const after = Math.round(s.dodgeReadyAt - (now + 2100));
    return { peace, fight, after, base: Math.round(DODGE.cooldownMs * s.derived.dodgeCooldown) };
  })()`);
  assert.equal(town.peace, 1000);
  assert.equal(town.fight, town.base);
  assert.ok(town.after <= 1000, JSON.stringify(town));
  await load('south-field&companion=none');
  const field = await evaluate(`(async () => {
    const { DODGE } = await import('/src/config.ts');
    const s = window.__game.scene.getScene('game');
    for (const e of s.enemies) e.state = 'wander';
    const now = s.now; s.startDodge(now, { x: 1, y: 0 });
    return { field: Math.round(s.dodgeReadyAt - now), base: Math.round(DODGE.cooldownMs * s.derived.dodgeCooldown) };
  })()`);
  assert.equal(field.field, field.base, '사냥터는 싸우지 않아도 기존 대기');
});

test('Phase 3 8방향 달리기: 야외 전속력은 전용 달리기 시트(좌측 반전 포함)를 쓰고 약입력·실내는 걷기를 쓴다', async () => {
  await load('south-field&companion=none');
  const out = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, h = p.sprite;
    s.enemies = [];
    const sx = 1500, sy = 1300;
    const sample = (vx, vy) => {
      p.placeAt(sx, sy);
      s.joystick.vector.set(vx, vy);
      for (let i = 0; i < 12; i++) { h.advance(32); s.updatePlayer(s.now += 32, 0.032); }
      return { tex: h.image.texture.key, frame: h.image.frame.name, scaleX: h.image.scaleX, weaponVisible: h.weaponFront.visible };
    };
    const rightRun = sample(1, 0);
    const leftRun = sample(-1, 0);
    const downRightRun = sample(0.75, 0.75);
    const upRun = sample(0, -1);
    const slowWalk = sample(0.3, 0);
    s.joystick.vector.set(0, 0);
    return { rightRun, leftRun, downRightRun, upRun, slowWalk };
  })()`);
  assert.equal(baseSheet(out.rightRun.tex), 'hero-academy-run');
  assert.ok(out.rightRun.frame.startsWith('run-right-'), JSON.stringify(out.rightRun));
  assert.ok(out.rightRun.scaleX > 0 && out.rightRun.weaponVisible);
  assert.equal(baseSheet(out.leftRun.tex), 'hero-academy-run');
  assert.ok(out.leftRun.frame.startsWith('run-right-'), JSON.stringify(out.leftRun));
  assert.ok(out.leftRun.scaleX < 0, '좌측 달리기는 좌우 반전');
  assert.equal(baseSheet(out.downRightRun.tex), 'hero-academy-run');
  assert.ok(out.downRightRun.frame.startsWith('run-down-right-'), JSON.stringify(out.downRightRun));
  assert.equal(baseSheet(out.upRun.tex), 'hero-academy-run');
  assert.ok(out.upRun.frame.startsWith('run-up-'), JSON.stringify(out.upRun));
  assert.equal(baseSheet(out.slowWalk.tex), 'hero-academy-walk', '약입력은 걷기 시트 유지');
});

test('전투·모션 버그 회귀: 민첩 확률 회피 삭제·play 가드 초기화·피격 후 가드 해제·감속 걷기 유지·다중 패링 공격 중 차단·스파크 첫 프레임 회전·포효 상태 정리', async () => {
  await load('south-field&companion=none');
  const out = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, h = p.sprite, e = s.enemies[0];
    s.enemies = [e]; s.joystick.vector.set(0, 0);
    p.revive(1500, 1300); h.setAttackFacing('right'); p.face(1);
    s.now = 1000; s.parryReadyAt = 0;

    // 1) 민첩이 아무리 높아도 확률 회피가 없으므로 가드 없이 맞으면 반드시 피격된다
    const hasEvadeField = 'evadeChance' in s.derived;
    const hpBefore = p.hp;
    e.character.revive(1560, 1300);
    s.onEnemyStrike(e, { fromX: 1560, fromY: 1300, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    const hitWithoutEvade = p.hp < hpBefore;

    // 2) 패링 후 공격 캔슬 시 HeroSprite.play()가 guardMode/guardRecoilAt을 초기화해 유령 반동이 남지 않는다
    p.revive(1500, 1300); p.invulnerableUntil = 0; s.now = 2000; s.parryReadyAt = 0;
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.onEnemyStrike(e, { fromX: 1560, fromY: 1300, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    h.play('hero-attack1');
    const afterPlayGuardMode = h.guardMode;
    const afterPlayRecoilCleared = h.guardRecoilAt === -Infinity;

    // 3) 다중 패링 유예창(65ms) 안에 공격을 시작하면 공짜 패링이 발동하지 않는다
    p.revive(1500, 1300); p.invulnerableUntil = 0; s.now = 3000; s.parryReadyAt = 0;
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    s.onEnemyStrike(e, { fromX: 1560, fromY: 1300, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: -1, dy: 0, melee: true });
    s.startAttack(s.now + 10, 1, 0);
    const multiClearedOnAttack = s.parryMultiUntil === 0;

    // 4) 공격 선딜 중 이동 입력을 누른 채 피격되어도 다음 프레임에 이동 캔슬로 공격이 끊기지 않고, 등 뒤 피격 시 blocking/parryUntil이 즉시 해제된다
    p.revive(1500, 1300); p.invulnerableUntil = 0; s.now = 4000; s.parryReadyAt = 0;
    s.startAttack(s.now, 1, 0);
    s.now += 20;
    s.hurtPlayer(e, 5, 'test');
    s.joystick.vector.set(1, 0);
    s.updatePlayer(s.now + 16, 0.016);
    const stillAttackingAfterWindupHit = p.isAttacking;
    s.joystick.vector.set(0, 0);
    p.endAttack();

    p.revive(1500, 1300); p.invulnerableUntil = 0; s.now = 5000; s.parryReadyAt = 0;
    s.blockButton.pressed = true; s.updatePlayer(s.now, 0);
    // 겹침 판정(BLOCK.overlapGuard, 64px) 안이어도 등 뒤
    e.character.revive(1440, 1300);
    s.onEnemyStrike(e, { fromX: 1440, fromY: 1300, toX: p.x, toY: p.y, radiusX: 80, radiusY: 60, dx: 1, dy: 0, melee: true });
    s.updatePlayer(s.now + 16, 0.016);
    const guardClearedAfterRearHit = !s.blocking && s.parryUntil === 0 && !h.isGuarding;

    // 5) 약입력 걷기에서 키를 뗀 직후 감속 중에도 달리기 시트로 튀지 않고 걷기 시트를 유지한다
    p.revive(1500, 1300); s.now = 6000;
    s.joystick.vector.set(0.3, 0);
    for (let i = 0; i < 6; i++) { h.advance(16); s.updatePlayer(s.now += 16, 0.016); }
    s.joystick.vector.set(0, 0);
    h.advance(16); s.updatePlayer(s.now += 16, 0.016);
    const decelTexFromWalk = h.image.texture.key;

    // 6) ImpactEffects align: true 파티클이 생성 첫 프레임부터 속도 각도로 회전한다
    s.impacts.parryClash(1500, 1200, 0, Math.PI / 3, 1, s.now, 1300);
    const alignedRotated = s.impacts.particles.some(pt => pt.align && pt.image.visible && Math.abs(pt.image.rotation) > 0.01);

    // 7) startBossRoar가 deflect/dodge/keyboardBlockPressed를 깔끔히 정리한다
    p.revive(1500, 1300); s.now = 7000;
    s.guardDeflectUntil = s.now + 200; s.dodgeProgress = 0.4; s.keyboardBlockPressed = true;
    h.setGuarding(true); h.setGuardMode('deflect');
    s.startBossRoar(e);
    const roarClean = !h.isGuarding && s.guardDeflectUntil === 0 && s.dodgeProgress === 1 && !s.keyboardBlockPressed;

    return { hasEvadeField, hitWithoutEvade, afterPlayGuardMode, afterPlayRecoilCleared, multiClearedOnAttack, stillAttackingAfterWindupHit, guardClearedAfterRearHit, decelTexFromWalk, alignedRotated, roarClean };
  })()`);
  assert.equal(out.hasEvadeField, false, 'DerivedStats에서 evadeChance 완전 제거');
  assert.equal(out.hitWithoutEvade, true, '확률 회피 없이 피격 정상 반영');
  assert.equal(out.afterPlayGuardMode, 'guard');
  assert.equal(out.afterPlayRecoilCleared, true);
  assert.equal(out.multiClearedOnAttack, true);
  assert.equal(out.stillAttackingAfterWindupHit, true);
  assert.equal(out.guardClearedAfterRearHit, true);
  assert.equal(baseSheet(out.decelTexFromWalk), 'hero-academy-walk', '약입력 걷기 감속 시 달리기 시트로 튀지 않음');
  assert.equal(out.alignedRotated, true, '스파크 생성 첫 프레임부터 속도 방향 회전');
  assert.equal(out.roarClean, true, '보스 포효 시 가드/회피/블록 입력 깔끔 정리');
});

test('스토리·UI·입력·오디오·마이너 버그 회귀: 동쪽 고개 나루 차단·대화/연출 입력 잠금·장신구 설명 비겹침·프롤로그 재재생·오디오 루프·마이너 5건', async () => {
  // 1) 동쪽 고개(east-pass)에서 퀘스트 3 미진행 시 물안개 나루 출구 차단 (앞 테스트가 남긴 퀘스트 저장은 지운다)
  await load('east-pass');
  await evaluate(`(() => { __saves.removeItem('untitled-rpg.quests'); return true; })()`);
  await load('east-pass');
  const gateBlocked = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const exit = s.map.exits.find(e => e.to === 'ferry-village');
    return { hasExit: !!exit, reason: exit ? s.exitBlockReason(exit) : null };
  })()`);
  assert.equal(gateBlocked.hasExit, true);
  assert.ok(typeof gateBlocked.reason === 'string' && gateBlocked.reason.length > 0, '퀘스트 3 미진행 시 나루 출구 차단');

  // 2) 종소리의 밤(night-bell 활성) 상태에서 타이틀 이어하기 시 물안개 나루 밤 위치로 복귀
  await evaluate(`(() => {
    history.replaceState(null, '', '/');
    const s = window.__game.scene.getScene('game');
    s.quests = { 'still-ferry': { status: 'done', count: 1 }, 'night-bell': { status: 'active', count: 0, step: 1 } };
    s.saveQuests();
    __saves.setItem('untitled-rpg.rest', JSON.stringify({ version: 1, point: 'home' }));
    window.__game.loop.wake();
    s.scene.restart({ fromTitle: true });
  })()`);
  await until(() => evaluate("window.__game.scene.getScene('game')?.player && window.__game.scene.getScene('game')?.mapId === 'ferry-village'"));
  const nightSpawn = await evaluate(`(() => {
    window.__game.loop.sleep();
    const s = window.__game.scene.getScene('game');
    return { mapId: s.mapId, x: Math.round(s.player.x), y: Math.round(s.player.y) };
  })()`);
  assert.equal(nightSpawn.mapId, 'ferry-village', '종소리의 밤 이어하기는 물안개 나루로 복귀');
  await evaluate("__saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.rest');");

  // 3) 대화 모달 잠금·조이스틱 release·ActionButton holdTimer 해제·장신구 상세 비겹침·HeroSprite/Enemy/OrbAbsorb 마이너 5건
  await load('south-field&companion=none');
  const uiAndMinor = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), p = s.player, h = p.sprite, e = s.enemies[0];

    // Dialogue shade interactive & pause/character blocked while dialogue is open
    const shadeInteractive = !!s.dialogue.shade.input?.enabled;
    s.dialogue.open([{ speaker: '시온', text: '테스트 대사' }], () => {});
    s.openPause();
    const pauseBlockedInDialogue = !s.pauseMenu.isOpen;
    const menuOpenInDialogue = s.menuOpen();
    while (s.dialogue.isOpen) s.dialogue.advance();

    // VirtualJoystick.release() clears pointerId/force/vector
    s.joystick.pointerId = 7;
    s.joystick.force = 0.8;
    s.joystick.vector.set(0.8, 0);
    s.joystick.release();
    const joystickReleased = !s.joystick.isActive && s.joystick.force === 0 && s.joystick.vector.lengthSq() === 0;

    // ActionButton setVisible(false) clears holdTimer and release() clears isDown
    const potionBtn = s.potionButton;
    potionBtn.setVisible(true);
    potionBtn.holdTimer = s.time.delayedCall(500, () => {});
    potionBtn.pointerId = 9;
    potionBtn.setVisible(false);
    const holdClearedOnHide = !potionBtn.holdTimer && potionBtn.pointerId === null && !potionBtn.isDown;
    potionBtn.setVisible(true);

    // CharacterPanel equipment tab accessory detail (2줄 컴팩트 모드 포함): description bottom <= button top
    Object.assign(s.character.gear.bag, {
      'bronze-bell-earring': 1, 'reed-knot-bracelet': 1, 'clover-charm': 1, 'blue-bead': 1, 'wildflower-bracelet': 1,
    });
    s.character.gear.equipped.accessory1 = 'wildflower-bracelet';
    const openedEquip = s.openCharacterPanel('equip');
    const cp = s.characterPanel;
    cp.selectSlot('accessory1');
    cp.selectCell(3); // bronze-bell-earring (가장 긴 설명)
    const textBottom = cp.detailText.y + cp.detailText.height;
    const btnTop = cp.actionButton.y - 19;
    const accessoryNoOverlap = openedEquip && cp.entries.length === 5 && cp.detailText.visible && textBottom <= btnTop;
    cp.close();

    // HeroSprite: deflect -> guard resets guardTime and guardRecoilAt
    h.setGuarding(true);
    h.setGuardMode('deflect');
    h.guardTime = 0.25;
    h.triggerGuardRecoil();
    h.setGuardMode('guard');
    const guardResetFromDeflect = h.guardTime === 0 && h.guardRecoilAt === -Infinity;
    h.setGuarding(false);

    // Enemy.kill() clears pending swingCue
    e.swingCue = true;
    e.kill();
    const swingCueClearedOnKill = e.takeSwingCue() === false;

    // launchOrbAbsorb uses cam.worldView.x/y when zoomed
    s.cameras.main.setZoom(1.12);
    s.cameras.main.preRender();
    let orbStart = null;
    const origAbsorbOrb = s.impacts.absorbOrb.bind(s.impacts);
    s.impacts.absorbOrb = (sx, sy, ...rest) => { orbStart = { x: sx, y: sy }; return origAbsorbOrb(sx, sy, ...rest); };
    s.launchOrbAbsorb(p.x, p.y, 1);
    s.impacts.absorbOrb = origAbsorbOrb;
    const expectedSx = (p.x - s.cameras.main.worldView.x) * s.cameras.main.zoom;
    const expectedSy = (p.y - s.cameras.main.worldView.y) * s.cameras.main.zoom;
    const orbUsesWorldView = !!orbStart && Math.abs(orbStart.x - expectedSx) < 1 && Math.abs(orbStart.y - expectedSy) < 1;
    s.cameras.main.setZoom(1);

    // CombatAudio: suspended context skips scheduling; playNoise loops buffer
    const audio = s.combatAudio;
    let fakeScheduled = 0;
    const origCtx = audio.ctx;
    audio.ctx = { state: 'suspended', resume: () => Promise.resolve(), createOscillator: () => { fakeScheduled++; return {}; } };
    audio.playGlint(false);
    const suspendedSkipped = fakeScheduled === 0;
    let noiseLooped = false;
    const fakeCtx = {
      state: 'running', sampleRate: 44100, currentTime: 0, destination: {},
      createBuffer: () => ({ sampleRate: 44100, getChannelData: () => new Float32Array(5292) }),
      createBufferSource: () => {
        const node = { buffer: null, loop: false, connect: () => ({ connect: () => ({ connect: () => {} }) }), start: () => { noiseLooped = node.loop; }, stop: () => {} };
        return node;
      },
      createBiquadFilter: () => ({ type: '', frequency: { setValueAtTime: () => {} }, Q: { setValueAtTime: () => {} }, connect: () => ({ connect: () => {} }) }),
      createGain: () => ({ gain: { value: 1, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: next => next }),
      createDynamicsCompressor: () => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: next => next }),
    };
    // 출력 단(음량과 리미터)은 문맥마다 한 번 만들므로, 가짜 문맥의 것이 진짜 게임 소리에 남지 않게 되돌린다.
    const origMaster = audio.master;
    audio.master = undefined;
    audio.noise = undefined;
    audio.playNoise(fakeCtx, 0, 0.8, 360, 'lowpass', 0.62, 0.1);
    audio.ctx = origCtx;
    audio.master = origMaster;
    audio.noise = undefined;

    return {
      shadeInteractive, pauseBlockedInDialogue, menuOpenInDialogue, joystickReleased,
      holdClearedOnHide, accessoryNoOverlap, guardResetFromDeflect, swingCueClearedOnKill,
      orbUsesWorldView, suspendedSkipped, noiseLooped,
    };
  })()`);
  assert.equal(uiAndMinor.shadeInteractive, true);
  assert.equal(uiAndMinor.pauseBlockedInDialogue, true);
  assert.equal(uiAndMinor.menuOpenInDialogue, true);
  assert.equal(uiAndMinor.joystickReleased, true);
  assert.equal(uiAndMinor.holdClearedOnHide, true);
  assert.equal(uiAndMinor.accessoryNoOverlap, true, '장신구 상세 설명이 장착/해제 버튼과 겹치지 않음');
  assert.equal(uiAndMinor.guardResetFromDeflect, true);
  assert.equal(uiAndMinor.swingCueClearedOnKill, true);
  assert.equal(uiAndMinor.orbUsesWorldView, true);
  assert.equal(uiAndMinor.suspendedSkipped, true);
  assert.equal(uiAndMinor.noiseLooped, true);

  // 4) PrologueScene 두 번째 재생 시 currentImage 잔여 참조로 크래시하지 않음
  await evaluate("window.__game.loop.wake(); window.__game.scene.start('prologue', { next: 'title' }); true");
  await until(() => evaluate("window.__game.scene.isActive('prologue') && !!window.__game.scene.getScene('prologue')?.currentImage"));
  await evaluate("window.__game.scene.start('title'); true");
  await until(() => evaluate("window.__game.scene.isActive('title')"));
  await evaluate("window.__game.scene.start('prologue', { next: 'title' }); true");
  await until(() => evaluate("window.__game.scene.isActive('prologue') && !!window.__game.scene.getScene('prologue')?.currentImage"));
  const prologueReplayOk = await evaluate(`(() => {
    window.__game.loop.sleep();
    const sc = window.__game.scene.getScene('prologue');
    return !!sc.currentImage && !sc.outgoingImage && sc.currentImage.active;
  })()`);
  assert.equal(prologueReplayOk, true, '프롤로그 재재생 시 파괴된 currentImage 참조 없이 정상 동작');
});

test('퀘스트 11 회귀: 창고 문 잠금·감시자 충돌체, 퀘스트 창의 승급 보상 표시', async () => {
  // 1) 퀘스트 11 전 창고 문 차단 및 단계 1 진입 시 감시자 충돌체 등록
  await load('ferry-village&companion=none');
  const warehouseCheck = await evaluate(`(async () => {
    const game = window.__game, s = game.scene.getScene('game');
    let time = performance.now();
    const step = () => game.headlessStep(time += 16, 16);
    const door = s.map.interactables.find(i => i.enter?.to === 'in-ferry-morgan-warehouse');
    s.player.placeAt(door.x, door.y);
    step();
    s.attackButton.pressed = true;
    step();
    const blocked = s.mapId === 'ferry-village' && s.dialogue.isOpen;
    while (s.dialogue.isOpen) s.dialogue.advance();

    // 퀘스트 11 단계 1 활성화 후 재진입 → 잠입 스테이지 + 감시자 발밑 장애물 등록
    s.quests['still-ferry'] = { status: 'done', count: 1 };
    s.quests['missing-bronze'] = { status: 'active', count: 0, step: 1 };
    s.saveQuests();
    s.player.placeAt(door.x, door.y);
    step();
    s.attackButton.pressed = true;
    for (let i = 0; i < 400; i++) {
      step();
      if (s.mapId === 'in-ferry-morgan-warehouse' && s.sys.isActive()) break;
      await new Promise(r => setTimeout(r, 8));
    }
    const inWarehouse = s.mapId === 'in-ferry-morgan-warehouse';
    const hasStealth = !!s.stealth;
    const sentryBlocked = hasStealth && s.stealth.guards.every(g => !s.walkArea.contains(g.sentry.x, g.sentry.y));
    __saves.removeItem('untitled-rpg.quests');
    return { blocked, inWarehouse, hasStealth, sentryBlocked };
  })()`);
  assert.equal(warehouseCheck.blocked, true, '퀘스트 11 전에는 창고 문이 대사로 막힌다');
  assert.equal(warehouseCheck.inWarehouse, true, '퀘스트 11 단계 1에서는 창고에 입장할 수 있다');
  assert.equal(warehouseCheck.hasStealth, true);
  assert.equal(warehouseCheck.sentryBlocked, true, '잠입 감시자 위치는 walkArea 장애물로 막힌다');

  // 2) 퀘스트 창에 승급 보상이 보인다
  const rewardLine = await evaluate(`(() => {
    const cur = window.__game.scene.getScene('game');
    // 퀘스트 창에서 first-sword(rewardPromote) 선택 시 '무기 승급' 표시 확인
    cur.quests['first-sword'] = { status: 'done', count: 1, step: 0 };
    cur.questJournal.show(cur.quests);
    const raidArc = [...cur.questJournal.active, ...cur.questJournal.done].find(b => b.id === 'ch1-raid');
    const firstSword = raidArc.sections.find(sec => sec.quest.id === 'first-sword');
    cur.questJournal.showDetail(firstSword);
    const rewardLine = cur.questJournal.detailReward.text;
    cur.questJournal.close();
    __saves.removeItem('untitled-rpg.quests');
    return rewardLine;
  })()`);
  assert.ok(rewardLine.includes('무기 승급'), `승급 보상 표시 누락: ${rewardLine}`);
});

test('퀘스트 14 버티기: 결계에 들어서면 권속이 일어서고, 시온이 쓰러지지 않은 실패는 처음부터, 종이 걸리면 고치가 풀린다', async () => {
  // 퀘스트 13까지 끝내고 퀘스트 14 단계 1(버티기)에 선 저장
  const state = {};
  for (const q of QUESTS) { if (q.id === 'mist-weaver') break; state[q.id] = { status: 'done', count: 0 }; }
  state['mist-weaver'] = { status: 'active', count: 0, step: 1 };
  await load('mist-island&companion=none');
  await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(state))}); true`);
  await load('mist-island&companion=none');
  const run = (body) => evaluate(`(() => { const game = window.__game, cur = game.scene.getScene('game');
    let time = performance.now(); const step = (n, dt = 25) => { for (let i = 0; i < n; i++) game.headlessStep(time += dt, dt); };
    ${body} })()`);
  const started = await run(`
    const before = !!cur.holdout;
    cur.player.placeAt(1800, 900);
    step(5);
    const warned = cur.holdoutWarningEnd !== undefined && !!cur.arena;
    let n = 0; while (!cur.holdout && n++ < 400) step(1);
    step(2);
    const card = { up: cur.bossHud.cinematic, name: cur.bossHud.cardName.text, line: cur.bossHud.cardTop.text, rank: cur.bossHud.cardRank.text };
    step(200);
    const h = cur.holdout;
    return { before, warned, card, stage: h?.state.stage, caster: !!cur.holdoutCaster, evanHidden: !cur.npcs.find(n => n.def.id === 'evan').visible,
      fenced: !cur.walkArea.contains(600, 1700), inCombat: cur.inCombat() };`);
  assert.deepEqual(started, { before: false, warned: true, card: { up: 'title', name: '안개를 잣는 자', line: '그리움을 실로 잣는 안개', rank: '상급 · 네임드' }, stage: 'carry', caster: true, evanHidden: true, fenced: true, inCombat: true });

  // 들보에 돌풍이 세 번 닿으면 모르간이 버티지 못한다: 잔광 없이 실패 대사 뒤 버티기를 처음부터
  const failed = await run(`
    const h = cur.holdout;
    h.state.stage = 'tie';
    h.state.grip = 0;
    h.state.failed = 'morgan';
    step(2);
    const talking = cur.dialogue.isOpen;
    const afterglow = __saves.getItem('untitled-rpg.afterglow');
    return { talking, afterglow, quest: cur.quests['mist-weaver'].step };`);
  assert.deepEqual(failed, { talking: true, afterglow: null, quest: 1 });

  await load('mist-island&companion=none');
  const done = await run(`
    cur.player.placeAt(1800, 900);
    step(5); step(200);
    const h = cur.holdout;
    h.state.stage = 'tie'; h.state.tied = 32000 - 100; h.state.nextCloneAt = Infinity;
    step(20);
    return { step: cur.quests['mist-weaver'].step, reload: cur.holdoutReloadAt !== undefined, arenaOpen: cur.walkArea.contains(600, 1700) };`);
  assert.deepEqual(done, { step: 2, reload: true, arenaOpen: true });
  await evaluate(`__saves.removeItem('untitled-rpg.quests'); true`);
});

test('나루 귀환: 약초 가게 할머니가 물약 병을 최대 3회로 늘려 주며 한 회분만 바로 채운다', async () => {
  const state = {};
  for (const q of QUESTS) {
    if (q.id === 'rising-boat') break;
    if (q.main) state[q.id] = { status: 'done', count: 0 };
  }
  state['rising-boat'] = { status: 'active', count: 0, step: 1 };
  await load('ferry-village&companion=none');
  const oldFlask = await evaluate(`(() => {
    const stash = __saves.getItem('untitled-rpg.flask');
    __saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(state))});
    __saves.setItem('untitled-rpg.flask', JSON.stringify({ version: 1, left: 0, extraCharges: 0, extraHeal: 0 }));
    return stash;
  })()`);
  try {
    await load('ferry-village&companion=none');
    const result = await evaluate(`(async () => {
      const { flaskMax } = await import('/src/items/healFlask.ts');
      const s = window.__game.scene.getScene('game');
      const bottle = () => [s.flask.left, flaskMax(s.flask)];
      const before = bottle();
      const joan = s.npcs.find(npc => npc.def.id === 'joan');
      const reunion = s.children.getByName('ferry-fisher-reunion');
      const onShore = reunion.texture.key === 'ferry-fisher-reunion' && reunion.scrollFactorX === 1
        && s.walkArea.contains(reunion.x, reunion.y);
      s.openDialogue(joan.spot);
      const duringReunion = reunion.active && s.dialogue.isOpen && s.dialogue.lines[0].text.includes('아버지의 품');
      while (s.dialogue.isOpen) s.dialogue.advance();
      const after = bottle();
      const reunionEnded = !s.children.getByName('ferry-fisher-reunion');
      const step = s.quests['rising-boat'].step;
      const panel = s.upgradeCelebration;
      const notice = { title: panel.title.text, note: panel.note.text, rows: panel.notice.rows };
      const waited = !s.traveling && panel.isOpen;
      panel.confirmButton.emit('pointerdown');
      panel.confirmButton.emit('pointerup');
      const moved = s.traveling && !panel.isOpen;
      const saved = JSON.parse(__saves.getItem('untitled-rpg.flask'));
      __saves.setItem('untitled-rpg.flask', JSON.stringify({ ...saved, left: 0 }));
      return { before, after, step, notice, waited, moved, onShore, duringReunion, reunionEnded };
    })()`);
    assert.deepEqual(result, { before: [0, 2], after: [1, 3], step: 2, waited: true, moved: true, onShore: true, duringReunion: true, reunionEnded: true,
      notice: { title: '물약 병 확장', note: '물약 1회분을 채웠어요',
        rows: [{ label: '최대 사용 횟수', before: '2회', after: '3회', change: '+1회' }] } });
    await load('ferry-village&companion=none');
    const reload = await evaluate(`(async () => {
      const { flaskMax } = await import('/src/items/healFlask.ts');
      const s = window.__game.scene.getScene('game');
      return [s.flask.left, flaskMax(s.flask)];
    })()`);
    assert.deepEqual(reload, [0, 3]);
  } finally {
    await evaluate(`(() => {
      __saves.removeItem('untitled-rpg.quests');
      const oldFlask = ${JSON.stringify(oldFlask)};
      if (oldFlask === null) __saves.removeItem('untitled-rpg.flask');
      else __saves.setItem('untitled-rpg.flask', oldFlask);
    })()`);
  }
});

test('2장 갈대밭 단서 소품은 조사가 끝나면 사라지고 보상·재료 아이콘은 원화를 불러온다', async () => {
  const state = {};
  for (const quest of QUESTS) {
    if (quest.id === 'still-ferry') break;
    if (quest.main) state[quest.id] = { status: 'done', count: 0 };
  }
  state['still-ferry'] = { status: 'active', count: 0, step: 7 };
  await load('reed-swamp&companion=none');
  const saved = await evaluate(`(() => {
    const previous = __saves.getItem('untitled-rpg.quests');
    __saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(state))});
    return previous;
  })()`);
  try {
    await load('reed-swamp&companion=none');
    const result = await evaluate(`(() => {
      const g = window.__game, s = g.scene.getScene('game');
      const spot = s.interactables.find(candidate => candidate.id === 'story-reed-kite');
      const props = ['quest-reed-kite', 'quest-muddy-brass-bell'];
      const present = props.map(key => s.children.getByName(key)?.texture.key);
      const ids = ['marta-wax-earplug', 'iron-shard', 'bronze-ingot', 'resonance-ore'];
      const icons = ids.map(id => s.textures.exists('icon:items/' + id));
      for (const enemy of s.enemies) enemy.character.placeAt(s.map.spawn.x, s.map.spawn.y);
      s.player.placeAt(spot.x, spot.y);
      const now = performance.now();
      g.headlessStep(now, 16);
      const canInspect = s.attackButton.text.text === '살펴보기';
      s.attackButton.pressed = true;
      s.updateInteraction(now + 16);
      const mentionsBell = s.dialogue.isOpen && s.dialogue.lines.some(line => line.text.includes('놋쇠 종'));
      while (s.dialogue.isOpen) s.dialogue.advance();
      return {
        present, icons, canInspect, mentionsBell,
        remaining: props.filter(key => s.children.getByName(key)),
        nextStep: s.quests['still-ferry'].step,
      };
    })()`);
    assert.deepEqual(result, {
      present: ['quest-reed-kite', 'quest-muddy-brass-bell'],
      icons: [true, true, true, true], canInspect: true, mentionsBell: true, remaining: [], nextStep: 8,
    });
  } finally {
    await evaluate(`(() => {
      const previous = ${JSON.stringify(saved)};
      if (previous === null) __saves.removeItem('untitled-rpg.quests');
      else __saves.setItem('untitled-rpg.quests', previous);
    })()`);
  }
});

test('2장 마지막 도강: 앱을 닫아도 도강을 이어 보고 조안과 동쪽 숲길을 살펴본다', { timeout: 90000 }, async () => {
  await load('ferry-village');
  const state = {};
  for (const quest of QUESTS) {
    if (quest.id === 'rising-boat') break;
    if (quest.main) state[quest.id] = { status: 'done', count: 0 };
  }
  state['rising-boat'] = { status: 'active', count: 0, step: 3 };
  const previous = await evaluate(`(() => {
    const keys = ['untitled-rpg.quests', 'untitled-rpg.companion', 'untitled-rpg.visited', 'untitled-rpg.rest'];
    const saved = keys.map(key => [key, __saves.getItem(key)]);
    __saves.setItem(keys[0], ${JSON.stringify(serializeQuests(state))});
    __saves.removeItem(keys[1]);
    __saves.setItem(keys[2], '[]');
    __saves.setItem(keys[3], JSON.stringify({ version: 1, point: 'ferry-inn' }));
    return saved;
  })()`);
  try {
    await load('ferry-village');
    const voyage = await evaluate(`(async () => {
      const g = window.__game;
      const s = g.scene.getScene('game');
      let time = performance.now();
      const step = () => g.headlessStep(time += 16, 16);
      const rowingFrames = new Set();
      const waitForMap = async map => {
        for (let i = 0; i < 450; i++) {
          step();
          const boat = s.children.getByName('east-bank-crossing-boat');
          if (boat?.texture.key === 'east-bank-boat-row' && boat.alpha > 0) rowingFrames.add(boat.frame.name);
          if (s.mapId === map && s.sys.isActive() && s.minimap?.title.text === s.map.name && !s.traveling) return;
          await new Promise(resolve => setTimeout(resolve, 8));
        }
        throw Error('지도 이동 시간 초과: ' + map);
      };
      const canLeaveEarly = s.interactables.some(spot => spot.id === 'ferry-east-bank-boat');
      s.openDialogue(s.npcs.find(npc => npc.def.id === 'joan').spot);
      while (s.dialogue.isOpen) s.dialogue.advance();
      const departed = s.traveling && s.quests['rising-boat'].status === 'done';
      const rewardedGold = s.inventory.gold;
      s.scene.restart({ fromTitle: true });
      await waitForMap('east-bank');
      const noDuplicateReward = s.inventory.gold === rewardedGold;
      const bg = s.children.getByName('map-art-background');
      const arrival = [s.companion?.def.id, bg.displayWidth, bg.displayHeight, bg.scaleX, bg.scaleY, s.walkArea.contains(s.player.x, s.player.y)];
      const tracks = s.children.list.filter(child => child.name === 'village-prop-ford-beast-tracks')
        .map(child => [child.texture.key, child.depth > bg.depth, s.walkArea.contains(child.x, child.y)]);
      const clue = s.interactables.find(spot => spot.id === 'east-bank-trail');
      s.player.placeAt(clue.x, clue.y);
      step();
      const canInspect = s.attackButton.text.text === '살펴보기';
      s.attackButton.pressed = true;
      step();
      const clueDialogue = s.dialogue.isOpen && s.dialogue.lines.some(line => line.speaker === '조안' && line.text.includes('동쪽 숲길'));
      while (s.dialogue.isOpen) s.dialogue.advance();
      const board = async (id, destination) => {
        const spot = s.interactables.find(spot => spot.id === id);
        s.player.placeAt(spot.x, spot.y);
        step();
        if (s.attackButton.text.text !== '배 타기') throw Error(id + ': ' + s.attackButton.text.text);
        s.attackButton.pressed = true;
        await waitForMap(destination);
      };
      await board('east-bank-ferry-boat', 'ferry-village');
      const ferrySpots = s.interactables.filter(spot => spot.enter?.boat).map(spot => spot.enter.to).sort();
      await board('ferry-east-bank-boat', 'east-bank');
      const finalCompanion = s.companion?.def.id;
      s.scene.restart({ fromTitle: true });
      await waitForMap('in-ferry-inn');
      return { canLeaveEarly, departed, noDuplicateReward, arrival, tracks, canInspect, clueDialogue, ferrySpots, finalCompanion,
        rowingFrames: [...rowingFrames].sort() };
    })()`, 60000);
    assert.deepEqual(voyage, {
      canLeaveEarly: false, departed: true, noDuplicateReward: true, arrival: ['companion-joan', 1536, 1024, 1, 1, true],
      tracks: [['foundry-ford-beast-tracks', true, true], ['foundry-ford-beast-tracks', true, true]],
      canInspect: true, clueDialogue: true,
      ferrySpots: ['east-bank', 'mist-island'], finalCompanion: 'companion-joan',
      rowingFrames: ['row-dip', 'row-drive', 'row-reach', 'row-recover'],
    });
    await load('mist-island');
    assert.deepEqual(await evaluate(`window.__game.scene.getScene('game').enemies.filter(enemy=>enemy.kind==='mist-phantom').map(enemy=>enemy.level)`), [12, 13, 12]);
  } finally {
    await evaluate(`(() => {
      for (const [key, value] of ${JSON.stringify(previous)}) {
        if (value === null) __saves.removeItem(key);
        else __saves.setItem(key, value);
      }
    })()`);
  }
});

test('2장 UI: 연 날리기는 전용 입력을 쓰며 일시정지 중에는 타이머가 멈춘다', async () => {
  const mains = QUESTS.filter(q => q.main);
  const quests = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'mist-weaver') + 1)
    .map(q => [q.id, { status: 'done', count: 0 }]));
  quests['kite-again'] = { status: 'active', count: 0 };
  await load('ferry-village&companion=none');
  await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(quests))}); true`);
  await load('ferry-village&companion=none');
  const result = await evaluate(`(() => {
    const game = window.__game, s = game.scene.getScene('game');
    const finn = s.npcs.find(n => n.def.id === 'finn');
    s.openWorldMap();
    const target = s.worldMap.dots.objective;
    const landmarks = s.worldMap.labels.map(l => l.text.text).filter(t => t.includes('선착장'));
    s.worldMap.close();
    s.openDialogue(finn.spot);
    while (s.dialogue.isOpen) s.dialogue.advance();
    s.storyChoice.accept();
    let time = performance.now();
    const step = n => { for (let i = 0; i < n; i++) game.headlessStep(time += 25, 25); };
    step(60);
    const kite = s.kiteStage;
    s.onBackButton();
    const before = kite.kite.t;
    step(10);
    const paused = s.pauseMenu.isOpen && kite.kite.t === before;
    s.onBackButton();
    kite.pullButton.emit('pointerdown', { id: 1 });
    step(12);
    const pulled = kite.kite.tension;
    s.input.emit('pointerupoutside', { id: 1 });
    step(12);
    const released = kite.kite.tension;
    const layers = kite.kiteArt.depth < kite.ui.depth;
    kite.quitButton.emit('pointerup');
    const returned = !s.kiteStage && s.attackButton.visible && s.quests['kite-again'].status === 'active';
    __saves.removeItem('untitled-rpg.quests');
    return { target: target?.caption, landmarks, paused, pulled, released, layers, returned };
  })()`);
  assert.equal(result.target, '다시 나는 연');
  assert.deepEqual(result.landmarks, ['윗선착장', '아래 선착장']);
  assert.equal(result.paused, true);
  assert.ok(result.pulled > result.released);
  assert.equal(result.layers, true);
  assert.equal(result.returned, true);
});

test('안개섬 구조 귀환 시트와 사당 등잔 상태가 장면 전환에 맞춰 표시된다', async () => {
  const state = {};
  for (const quest of QUESTS) {
    if (quest.id === 'rising-boat') break;
    if (quest.main) state[quest.id] = { status: 'done', count: 0 };
  }
  state['rising-boat'] = { status: 'active', count: 0, step: 0 };
  state['shrine-lantern'] = { status: 'active', count: 0, step: 2 };
  await load('mist-island');
  const previous = await evaluate(`(() => {
    const previous = __saves.getItem('untitled-rpg.quests');
    __saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(state))});
    return previous;
  })()`);
  try {
    await load('mist-island');
    const voyage = await evaluate(`(async () => {
      const game = window.__game;
      const scene = game.scene.getScene('game');
      const lamp = () => scene.children.getByName('island-shrine-lamp').texture.key;
      const passengers = () => scene.children.list.filter(object => object.name.startsWith('rescue-aboard-'));
      const before = lamp();
      const inspect = scene.interactables.find(spot => spot.id === 'story-shrine-lantern');
      scene.openDialogue(inspect);
      while (scene.dialogue.isOpen) scene.dialogue.advance();
      const after = lamp();
      const docked = passengers().length;
      scene.openDialogue(scene.npcs.find(npc => npc.def.id === 'morgan').spot);
      while (scene.dialogue.isOpen) scene.dialogue.advance();
      const departure = scene.quests['rising-boat'].step;
      let now = performance.now();
      let crossing = [];
      let fisherPose;
      for (let i = 0; i < 300; i++) {
        game.headlessStep(now += 16, 16);
        crossing = passengers().filter(object => object.scrollFactorX === 0 && object.alpha > 0);
        fisherPose = crossing.find(object => object.name === 'rescue-aboard-missing-fisher')?.frame.name;
        if (fisherPose === 'sit') break;
        await new Promise(resolve => setTimeout(resolve, 8));
      }
      return { before, after, docked, departure, crossing: crossing.length, fisherPose };
    })()`);
    assert.deepEqual(voyage, { before: 'shrine-lamp-unlit', after: 'shrine-lamp-lit', docked: 6, departure: 1,
      crossing: 6, fisherPose: 'sit' });
    await load('mist-island');
    assert.deepEqual(await evaluate(`(() => {
      const scene = window.__game.scene.getScene('game');
      return [scene.children.getByName('island-shrine-lamp').texture.key,
        scene.children.list.some(object => object.name.startsWith('rescue-aboard-'))];
    })()`), ['shrine-lamp-lit', false]);
  } finally {
    await evaluate(`(() => {
      const previous = ${JSON.stringify(previous)};
      if (previous === null) __saves.removeItem('untitled-rpg.quests');
      else __saves.setItem('untitled-rpg.quests', previous);
    })()`);
  }
});

test('2장 UI: 안개섬 바닥은 1:1이고, 전체 지도와 갈림길에서 길을 구분할 수 있다', async () => {
  const mains = QUESTS.filter(q => q.main);
  const quests = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'mist-island'))
    .map(q => [q.id, { status: 'done', count: 0 }]));
  quests['mist-island'] = { status: 'active', count: 0, step: 2 };
  await load('mist-island&companion=none');
  await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(quests))}); true`);
  await load('mist-island&companion=none');
  const result = await evaluate(`(async () => {
    const { REAL_WAYMARKER, ILLUSION_WAYMARKER } = await import('/src/world/mistIsland.ts');
    const s = window.__game.scene.getScene('game');
    const ground = s.children.list.find(o => o.name === 'map-art-background');
    s.openWorldMap();
    const route = s.worldMap.labels.find(label => label.boat)?.text.text;
    const reason = s.worldMap.subtitle.text;
    const target = s.worldMap.dots.objective?.caption;
    s.worldMap.close();
    const fork = s.interactables.find(spot => spot.id === 'story-island-fork');
    s.openDialogue(fork);
    const shadows = s.islandStage.shadows.filter(o => o?.visible);
    const real = shadows.some(o => o.x === REAL_WAYMARKER.x && o.y === REAL_WAYMARKER.y);
    const illusory = shadows.some(o => o.x === ILLUSION_WAYMARKER.x && o.y === ILLUSION_WAYMARKER.y);
    while (s.dialogue.isOpen) s.dialogue.advance();
    const hud = s.bossHud;
    hud.setHoldout(0.5, '종 설치 2/3', '고치 3/3');
    hud.layout(1280);
    const hudX = hud.barName.x;
    __saves.removeItem('untitled-rpg.quests');
    return { ground: [ground.width, ground.height, ground.scaleX], route, reason, target, real, illusory, hudX };
  })()`);
  assert.deepEqual(result.ground, [3072, 2048, 1]);
  assert.match(result.route, /물안개 나루행 · 잠김/);
  assert.match(result.reason, /종을 걸기 전/);
  assert.equal(result.target, '안개섬');
  assert.equal(result.real, true);
  assert.equal(result.illusory, false);
  assert.equal(result.hudX, 640);
});

test('2장 후반 회귀: 방어구 승급 필요 재료 표시·낚시 노인 이름·시아 환영 동적 생성·축하 카드 큐·안개섬 이어하기·연 날리기 가드', async () => {
  // 1) 대장간 방어구 승급 6번째 줄('필요 재료') 표시, 낚시 노인 이름, UpgradeCelebration FIFO 큐
  await load('village&companion=none');
  const uiChecks = await evaluate(`(async () => {
    const { npcName } = await import('/src/ui/QuestTracker.ts');
    const s = window.__game.scene.getScene('game');
    s.quests['first-sword'] = { status: 'done', count: 1 };
    // 앞선 테스트가 투구를 이미 승급해 저장해 두었을 수 있어 기본 단계로 되돌린다.
    const gear = s.character.gear;
    s.character = { ...s.character, gear: { ...gear, rank: { ...gear.rank, head: 0 } } };
    s.openCharacterPanel('equip', true, false, 'doran');
    const cp = s.characterPanel;
    cp.switchShopTab('promote');
    cp.selectSlot('head');
    const visibleSpecs = cp.detailSpecs.filter(sp => sp.label.visible).map(sp => sp.label.text);
    cp.close();

    const order = [];
    s.upgradeCelebration.show({ title: '첫째', subject: 'A', rows: [{ label: 'L1', before: '1', after: '2' }, { label: 'L2', before: '3', after: '4' }] }, () => order.push('first'));
    s.upgradeCelebration.show({ title: '둘째', subject: 'B', rows: [{ label: 'L1', before: '5', after: '6' }] }, () => order.push('second'));
    const firstTitle = s.upgradeCelebration.title.text;
    s.upgradeCelebration.confirm();
    const secondTitle = s.upgradeCelebration.title.text;
    const secondRowHidden = !s.upgradeCelebration.rows[1][0].visible;
    s.upgradeCelebration.confirm();
    const closed = !s.upgradeCelebration.isOpen;
    return { fisherName: npcName('fishing-elder'), visibleSpecs, firstTitle, secondTitle, secondRowHidden, closed, order };
  })()`);
  assert.equal(uiChecks.fisherName, '낚시 노인');
  assert.ok(uiChecks.visibleSpecs.includes('필요 재료'), `방어구 승급 필요 재료 누락: ${uiChecks.visibleSpecs}`);
  assert.equal(uiChecks.firstTitle, '첫째');
  assert.equal(uiChecks.secondTitle, '둘째');
  assert.equal(uiChecks.secondRowHidden, true);
  assert.equal(uiChecks.closed, true);
  assert.deepEqual(uiChecks.order, ['first', 'second']);

  // 2) 안개섬 퀘스트 13 단계 2 -> 3 진행 시 시아 환영 즉시 생성 & 타이틀 이어하기 시 안개섬 유지
  const mains = QUESTS.filter(q => q.main);
  const q13 = Object.fromEntries(mains.slice(0, mains.findIndex(q => q.id === 'mist-island'))
    .map(q => [q.id, { status: 'done', count: 0 }]));
  q13['mist-island'] = { status: 'active', count: 0, step: 2 };
  await load('mist-island&companion=none');
  await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(q13))}); true`);
  await load('mist-island&companion=none');
  const islandCheck = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const siaBefore = !!s.islandStage.sia;
    s.questEvent({ type: 'inspect', map: 'mist-island', spot: 'island-fork' });
    const siaAfter = !!s.islandStage.sia;
    history.replaceState(null, '', '/');
    __saves.setItem('untitled-rpg.rest', JSON.stringify({ version: 1, point: 'ferry-inn' }));
    window.__game.loop.wake();
    s.scene.restart({ fromTitle: true });
    return { siaBefore, siaAfter };
  })()`);
  assert.equal(islandCheck.siaBefore, false);
  assert.equal(islandCheck.siaAfter, true, '갈림길 조사 직후 시아 환영이 즉시 생성된다');
  await until(() => evaluate("window.__game.scene.getScene('game')?.player && window.__game.scene.getScene('game')?.mapId === 'mist-island'"));
  const continuedOnIsland = await evaluate(`(() => {
    window.__game.loop.sleep();
    const s = window.__game.scene.getScene('game');
    __saves.removeItem('untitled-rpg.quests');
    __saves.removeItem('untitled-rpg.rest');
    return s.mapId;
  })()`);
  assert.equal(continuedOnIsland, 'mist-island', '안개섬 진행 중 이어하기 시 섬 모래톱으로 복귀한다');
});

test('3장 메인 3: 연못골에서 카야가 손님으로 함께 싸우고, 정원지기를 쓰러뜨리면 덩굴이가 함께 풀어지며 중간 보상을 받는다', async () => {
  // 강 끝의 약속까지 메인을 끝내고 시들지 않는 정원 단계 4(서쪽 물길의 수로지기)에 선 저장
  const base = {};
  for (const q of QUESTS) {
    if (q.id === 'undying-garden') break;
    if (q.main) base[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
  }
  const at = (step) => serializeQuests({ ...base, 'undying-garden': { status: 'active', count: 0, step } });
  await load('pond-village');
  const stash = await evaluate(`__saves.getItem('untitled-rpg.companion')`);
  try {
    await evaluate(`__saves.removeItem('untitled-rpg.companion'); __saves.setItem('untitled-rpg.quests', ${JSON.stringify(at(4))}); true`);
    await load('pond-village');
    const channel = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const alive = s.enemies.filter(e => e.character.alive);
      const children = s.children;
      const ground = children.getAll('name', 'map-art-background');
      const fixtures = ['pond-sluice-west', 'pond-sluice-north', 'pond-sluice-east', 'pond-campfire'];
      return { companion: s.companionId, saved: __saves.getItem('untitled-rpg.companion'), kayaStanding: s.npcs.some(n => n.def.id === 'kaya'),
        keepers: alive.filter(e => e.kind === 'channel-keeper').length, creepers: alive.filter(e => e.kind === 'pondweed-creeper').length,
        nativeGround: ground.length === 6 && ground.every(tile => tile.texture.key.startsWith('map-art-pond-village') && tile.scaleX === 1 && tile.scaleY === 1),
        flood: children.getByName('pond-flood-water')?.visible, bindings: children.getAll('name', 'pond-binding').length,
        art: fixtures.map(name => children.getByName(name)?.frame.name) };
    })()`);
    assert.deepEqual(channel, { companion: 'kaya', saved: null, kayaStanding: false, keepers: 1, creepers: 3,
      nativeGround: true, flood: true, bindings: 8, art: ['east-west-open', 'north-open', 'east-west-open', 'unlit'] },
      '손님 카야와 이야기 몬스터가 등장하고, 침수·수문·묶인 사람을 연못골 원화로 표시한다');

    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(at(11))}); true`);
    await load('pond-village');
    const fight = await evaluate(`(() => {
      const game = window.__game, s = game.scene.getScene('game');
      let time = performance.now();
      const step = (n, dt = 25) => { for (let i = 0; i < n; i++) { game.headlessStep(time += dt, dt); s.player.hp = s.player.maxHp; } };
      s.player.placeAt(1880, 1260);
      for (let i = 0; i < 160 && !s.boss; i++) step(1);
      const boss = s.boss;
      if (!boss) return { boss: false };
      const drained = ['pond-sluice-west', 'pond-sluice-north', 'pond-sluice-east']
        .every(name => s.children.getByName(name).frame.name.endsWith('-closed'))
        && !s.children.getByName('pond-flood-water').visible && !s.children.getByName('pond-flood-growth').visible;
      const risen = { boss: boss.midBoss, arena: !!s.arena, kayaInArena: !!s.companion?.visible };
      // 결계 안의 카야는 시온을 따라다니지 않고 서쪽 물가의 자리를 지킨다.
      const post = { x: 1400, y: 1150 }; // ARENA_POSTS.kaya['undying-gardener']
      for (let i = 0; i < 200; i++) { s.player.placeAt(post.x + 950, post.y + 230); step(1); }
      const kaya = s.companion;
      const kayaPost = { fromPost: Math.round(Math.hypot(kaya.x - post.x, kaya.y - post.y)), fromHero: Math.round(Math.hypot(kaya.x - s.player.x, kaya.y - s.player.y)) };
      boss.character.hp = Math.floor(boss.character.maxHp * 0.45);
      step(40);
      const phaseTwo = { phase: boss.phase, creepers: s.enemies.filter(e => e.kind === 'pondweed-creeper' && e.character.alive).length };
      const bronzeBefore = s.inventory.items['bronze-ingot'] ?? 0;
      // 물에 녹아 있는 동안에는 어떤 칼도 닿지 않는다.
      for (let i = 0; i < 200 && boss.untouchable; i++) step(1);
      s.allyStrike(s.companion, boss, boss.character.hp * 10, s.now);
      step(4);
      const quest = s.quests['undying-garden'];
      return { risen, kayaPost, phaseTwo, drained,
        after: { boss: !!s.boss, fenced: s.arenaClosed, creepers: s.enemies.filter(e => e.kind === 'pondweed-creeper' && e.character.alive).length,
          step: quest.step, bronze: (s.inventory.items['bronze-ingot'] ?? 0) - bronzeBefore } };
    })()`);
    assert.deepEqual(fight.risen, { boss: 'undying-gardener', arena: true, kayaInArena: true }, '앞마당에 들어서면 정원지기가 일어서고 카야는 결계 안에 남는다');
    assert.ok(fight.kayaPost.fromPost < 120 && fight.kayaPost.fromHero > 500, `카야는 시온을 따라다니지 않고 물가 자리를 지킨다 ${JSON.stringify(fight.kayaPost)}`);
    assert.equal(fight.drained, true, '수문 셋이 닫히면 골목의 물과 꽃 레이어가 걷힌다');
    assert.equal(fight.phaseTwo.phase, 2);
    assert.ok(fight.phaseTwo.creepers >= 2, `2페이즈에 덩굴이가 기어 올라온다 (${fight.phaseTwo.creepers})`);
    assert.deepEqual(fight.after, { boss: false, fenced: false, creepers: 0, step: 12, bronze: 1 }, '정원지기와 함께 덩굴이가 풀어지고 중간 보상을 받는다');
  } finally {
    await evaluate(`__saves.removeItem('untitled-rpg.quests'); ${stash === null ? `__saves.removeItem('untitled-rpg.companion')` : `__saves.setItem('untitled-rpg.companion', ${JSON.stringify(stash)})`}; true`);
  }
});

test('샘물 달팽이 물길과 떠돌이 추 중력장이 순례자 길에서 생기고 만료된다', async () => {
  await load('pilgrim-road&companion=none');
  const ground = await evaluate(`(async () => {
    const { DRIFTING_WEIGHT, SNAIL_TRAIL } = await import('/src/combat/mobPatterns.ts');
    const s = window.__game.scene.getScene('game');
    const zones = s.mobGroundZones;
    const snail = s.enemies.find(e => e.kind === 'spring-snail');
    const weight = s.enemies.find(e => e.kind === 'drifting-weight');
    const now = s.now;
    const art = s.children.getByName('mob-ground-zones');
    const decal = () => s.children.getAll('name', 'snail-trail-art').filter(o => o.visible).length;
    const heavyDecal = () => s.children.getAll('name', 'heavy-ground-art').filter(o => o.visible).length;
    // 평소 회피 거리
    s.player.placeAt(400, 400);
    s.startDodge(now, { x: 1, y: 0 });
    const dryDodge = s.dodge.step(s.dodge.until).dx;
    // 달팽이 물길: 한 시스템에서만 한 번 줄어든다.
    const { x, y } = snail.character;
    zones.addSlick(x, y, now);
    zones.update(now + 60);
    const wet = zones.dodgeScaleAt(x, y, now + 60);
    s.dodge = new s.dodge.constructor();
    s.player.placeAt(x, y);
    s.startDodge(now + 60, { x: 1, y: 0 });
    const wetDodge = s.dodge.step(s.dodge.until).dx;
    const drawnTrail = art.commandBuffer.length > 0 && decal() === 1;
    // 떠돌이 추: 실제 낙하(slam)가 끝나는 순간 중력장이 생긴다.
    const t = now + 100;
    weight.state = 'weight';
    weight.airDrop = { phase: 'slam', at: t, targetX: weight.character.x, targetY: weight.character.y };
    const area = { move(x, y, dx, dy, out) { out.x = x + dx; out.y = y + dy; } };
    const far = { x: -9999, y: -9999, alive: false };
    weight.updateAirDrop(t + DRIFTING_WEIGHT.slamMs - 10, .016, s.player.character ?? s.player, far, area);
    const beforeLanding = weight.takeGravityDrop();
    weight.updateAirDrop(t + DRIFTING_WEIGHT.slamMs + 1, .016, s.player.character ?? s.player, far, area);
    const drop = weight.takeGravityDrop();
    zones.addGravity(drop.x, drop.y, t + DRIFTING_WEIGHT.slamMs + 1);
    zones.update(t + DRIFTING_WEIGHT.slamMs + 1);
    const heavy = zones.speedScaleAt(drop.x, drop.y, t + DRIFTING_WEIGHT.slamMs + 1);
    const heavyDrawn = heavyDecal() === 1;
    const expired = t + DRIFTING_WEIGHT.slamMs + 1 + Math.max(SNAIL_TRAIL.lifeMs, DRIFTING_WEIGHT.gravity.lifeMs);
    zones.update(expired);
    return { wet, dodgeRatio: Math.round(wetDodge / dryDodge * 100) / 100, drawnTrail, beforeLanding: beforeLanding === undefined,
      heavy, heavyDrawn, dry: zones.dodgeScaleAt(x, y, expired), normal: zones.speedScaleAt(drop.x, drop.y, expired),
      clear: art.commandBuffer.length === 0 && decal() === 0 && heavyDecal() === 0,
      oldStage: !!s.children.getByName('monster-ground-effects'),
      expect: { wet: SNAIL_TRAIL.dodgeScale, heavy: DRIFTING_WEIGHT.gravity.speedScale } };
  })()`);
  assert.deepEqual(ground, { wet: ground.expect.wet, dodgeRatio: ground.expect.wet, drawnTrail: true, beforeLanding: true,
    heavy: ground.expect.heavy, heavyDrawn: true, dry: 1, normal: 1, clear: true, oldStage: false, expect: ground.expect });
});

test('3장 서브 카야의 덫: 덫에 묶인 덩굴이만 세고, 뒷숲 샘터에서 세 무리를 버티면 결계가 걷히며 중간 보상을 받는다', async () => {
  const base = {};
  for (const q of QUESTS) {
    if (q.main) base[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    if (q.id === 'undying-garden') break;
  }
  const at = (step) => serializeQuests({ ...base, 'kaya-snares': { status: 'active', count: 0, step } });
  await load('pond-village');
  const stash = await evaluate(`__saves.getItem('untitled-rpg.companion')`);
  try {
    await evaluate(`__saves.removeItem('untitled-rpg.companion'); __saves.setItem('untitled-rpg.quests', ${JSON.stringify(at(2))}); true`);
    await load('pond-village');
    const snare = await evaluate(`(() => {
      const game = window.__game, s = game.scene.getScene('game');
      let time = performance.now();
      const step = (n, dt = 25) => { for (let i = 0; i < n; i++) { game.headlessStep(time += dt, dt); s.player.hp = s.player.maxHp; } };
      s.player.placeAt(1000, 700);
      step(2);
      const traps = s.allyTraps.filter(t => t.fixed);
      const creepers = () => s.enemies.filter(e => e.kind === 'pondweed-creeper' && e.character.alive);
      const before = { traps: traps.length, creepers: creepers().length };
      // 묶이지 않은 덩굴이를 쓰러뜨리면 세지 않고, 자기 자리에서 다시 나온다
      const loose = creepers()[0];
      loose.character.hp = 0;
      s.resolveEnemyHit(loose, true, 0, 0, 0);
      const countLoose = s.quests['kaya-snares'].count;
      // 되살아나는 때는 게임 시계라 타격 멈춤과 느려짐만큼 밀린다. 넉넉히 기다린다.
      for (let i = 0; i < ${ENEMY.respawnMs} / 25 * 2 && creepers().length < 3; i++) step(1);
      const respawned = creepers().length;
      // 덫 위로 데려간 덩굴이는 묶이고, 묶인 채 쓰러뜨리면 센다
      const bound = creepers()[0];
      const trap = traps.find(t => t.armAt <= s.now) ?? traps[0];
      let caught = false;
      for (let i = 0; i < 80 && !caught; i++) {
        bound.character.x = trap.x; bound.character.y = trap.y;
        step(1);
        caught = (s.trapBoundUntil.get(bound) ?? 0) > s.now;
      }
      bound.character.hp = 0;
      s.resolveEnemyHit(bound, true, 0, 0, 0);
      return { before, countLoose, respawned, caught, countBound: s.quests['kaya-snares'].count, trapsAfter: s.allyTraps.filter(t => t.fixed).length };
    })()`);
    assert.deepEqual(snare, { before: { traps: 3, creepers: 3 }, countLoose: 0, respawned: 3, caught: true, countBound: 1, trapsAfter: 3 },
      '밭고랑의 덫 셋, 묶이지 않은 덩굴이는 세지 않고 다시 나오며, 덫에 묶인 덩굴이만 센다');

    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(at(6))}); true`);
    await load('pond-backwood');
    const hold = await evaluate(`(() => {
      const game = window.__game, s = game.scene.getScene('game');
      let time = performance.now();
      const step = (n, dt = 25) => { for (let i = 0; i < n; i++) { game.headlessStep(time += dt, dt); s.player.hp = s.player.maxHp; } };
      const kaya = s.companionId;
      s.player.placeAt(2150, 1050);
      step(4);
      const started = { holdout: !!s.springHoldout, fenced: s.arenaClosed };
      const waves = [];
      for (let w = 0; w < 3; w++) {
        for (let i = 0; i < 200 && (!s.springHoldout || s.springHoldout.wave < w || s.springHoldout.nextAt !== undefined); i++) step(1);
        const foes = s.springHoldout.foes.filter(e => e.character.alive);
        waves.push(foes.map(e => e.kind).sort().join(','));
        for (const e of foes) { e.character.hp = 0; s.resolveEnemyHit(e, true, 0, 0, 0); }
        step(2);
      }
      step(4);
      const exitWhileFading = s.arenaClosed;
      step(80);
      return { kaya, started, waves, step: s.quests['kaya-snares'].step, fenced: s.arenaClosed, exitWhileFading, slime: s.inventory.items['slime-gel'] ?? 0 };
    })()`);
    assert.equal(hold.kaya, 'kaya', '뒷숲에서는 카야가 손님으로 함께 싸운다');
    assert.deepEqual(hold.started, { holdout: true, fenced: true }, '샘 앞마당에 들어서면 결계가 닫힌다');
    assert.deepEqual(hold.waves, ['pondweed-creeper,pondweed-creeper,pondweed-creeper', 'pondweed-creeper,pondweed-creeper,pondweed-creeper,pondweed-creeper',
      'channel-keeper,pondweed-creeper,pondweed-creeper'], '세 무리, 마지막 무리에 수로지기');
    assert.equal(hold.step, 7, '버티고 나면 서쪽 물꼬를 틀 차례');
    assert.equal(hold.fenced, false, '결계가 걷힌다');
    assert.ok(hold.slime >= 3, '중간 보상(슬라임 젤)을 받는다');
  } finally {
    await evaluate(`__saves.removeItem('untitled-rpg.quests'); ${stash === null ? `__saves.removeItem('untitled-rpg.companion')` : `__saves.setItem('untitled-rpg.companion', ${JSON.stringify(stash)})`}; true`);
  }
});

test('퀘스트 원화 연결: 재회·그림 전달·손목 확인·물통 대사와 전투 물 효과를 표시한다', async () => {
  await load('village');
  const visit = async (map, main, step, side) => {
    const progress = {};
    for (const q of QUESTS) {
      if (!q.main) continue;
      const active = q.id === main;
      progress[q.id] = active && step !== undefined ? { status: 'active', count: 0, step }
        : { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (active) break;
    }
    if (side) progress[side.id] = { status: 'active', count: 0, step: side.step };
    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(progress))}); true`);
    await load(map);
  };
  const poses = (npcId, texture) => evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const npc = s.npcs.find(n => n.def.id === ${JSON.stringify(npcId)});
    s.openDialogue(npc.spot);
    const frames = new Set();
    for (let i = 0; i < 25 && s.dialogue.isOpen; i++) {
      if (npc.figure.texture.key === ${JSON.stringify(texture)}) frames.add(npc.figure.frame.name);
      s.dialogue.advance();
    }
    return [...frames];
  })()`);
  try {
    await visit('ferry-village', 'rising-boat', 1);
    assert.deepEqual(await poses('joan', 'npc-evan-reunion'),
      ['reunion-shoulder', 'reunion-embrace', 'reunion-smile', 'reunion-support']);

    await visit('ferry-village', 'rising-boat', 2);
    const scale = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const [morgan, evan] = ['morgan', 'evan'].map(id => s.npcs.find(n => n.def.id === id));
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const bodyHeight = ({ figure }) => {
        const f = figure.frame;
        canvas.width = f.cutWidth;
        canvas.height = f.cutHeight;
        ctx.drawImage(figure.texture.getSourceImage(), f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
        const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let top = canvas.height, bottom = -1;
        for (let i = 3; i < rgba.length; i += 4) {
          if (rgba[i] < 100) continue;
          const y = Math.floor((i >> 2) / canvas.width);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
        return (bottom - top + 1) * figure.scaleY;
      };
      return { frame: morgan.figure.frame.name, kneeling: bodyHeight(morgan), standing: bodyHeight(evan) };
    })()`);
    assert.equal(scale.frame, 'confession-kneel');
    assert.ok(scale.kneeling / scale.standing > .68 && scale.kneeling / scale.standing < .86,
      `무릎을 꿇은 모르간은 서 있는 에반보다 낮다 (${scale.kneeling} / ${scale.standing})`);

    await visit('willow-village', 'undying-garden', 0, { id: 'arin-flowerpot', step: 12 });
    assert.equal(await evaluate(`window.__game.scene.getScene('game').children.getByName('arin-flowerpot').texture.key`), 'arin-pot-drooping');
    await visit('willow-village', 'undying-garden', 0, { id: 'arin-flowerpot', step: 13 });
    assert.equal(await evaluate(`window.__game.scene.getScene('game').children.getByName('arin-flowerpot').texture.key`), 'arin-pot-upright');
    assert.deepEqual(await poses('arin', 'npc-arin-drawings'), ['drawings-held', 'drawings-open', 'drawings-offer', 'drawings-hold']);

    await visit('pond-village', 'undying-garden', 14);
    assert.deepEqual(await poses('enok', 'npc-enok-wrist'), ['wrist-rest', 'wrist-turn', 'wrist-check', 'wrist-settle']);
    const water = await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      const skills = s.gardenSkills;
      const point = { x: 1900, y: 1250 };
      skills.spouts([point], 1000);
      skills.splash([point], 1000);
      const framesAt = time => {
        skills.update(time);
        return s.children.getAll('name', 'gardener-water-impact').filter(image => image.visible).map(image => image.frame.name);
      };
      return [1000, 1140, 1340, 1530].map(framesAt);
    })()`);
    assert.deepEqual(water, [['pillar-rise', 'rain-hit'], ['pillar-peak', 'rain-spread'], ['pillar-break', 'rain-ripple'], []]);

    await visit('pond-village', 'undying-garden', undefined, { id: 'kaya-snares', step: 1 });
    assert.deepEqual(await evaluate(`(() => {
      const s = window.__game.scene.getScene('game');
      return [s.children.getByName('pond-broken-snare-line').visible, s.textures.exists('icon:items/arin-drawing'),
        s.textures.exists('icon:items/kaya-feather')];
    })()`), [true, true, true]);

    await visit('pond-backwood', 'undying-garden', undefined, { id: 'kaya-snares', step: 6 });
    const tiles = await evaluate(`window.__game.scene.getScene('game').children.getAll('name', 'map-art-background')
      .map(tile => [tile.texture.key, tile.width * tile.height, tile.scaleX, tile.scaleY])`);
    assert.equal(tiles.length, 6);
    assert.ok(tiles.every(([key, , x, y]) => key.startsWith('map-art-pond-backwood') && x === 1 && y === 1));
    assert.equal(tiles.reduce((area, [, size]) => area + size, 0), WORLD_WIDTH * WORLD_HEIGHT);

    await visit('pond-village', 'undying-garden', undefined, { id: 'kaya-snares', step: 9 });
    assert.deepEqual(await poses('kaya', 'npc-kaya-canteen'), ['canteen-lap', 'canteen-feel', 'canteen-close', 'canteen-look']);
  } finally {
    await evaluate(`__saves.removeItem('untitled-rpg.quests'); true`);
  }
});

test('토마가 대화 뒤 전용 동작으로 수레를 끌고 새 바닥은 원본 배율로 그린다', async () => {
  await load('jaeneomi-station');
  const prior = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'station-informant')).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const saved = serializeQuests({ ...prior, 'station-informant': { status: 'active', count: 0, step: 3 } });
  await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(saved)}); true`);
  await load('jaeneomi-station');
  const station = await evaluate(`(() => {
    const game = __game, s = game.scene.getScene('game');
    const toma = s.npcs.find(n => n.def.id === 'toma');
    const cart = s.children.getByName('station-cart-1');
    const idle = toma.figure.texture.key;
    const walkTextures = ['npc-toma-cardinal', 'npc-toma-diagonal'].every(key => s.textures.exists(key));
    const oldCartX = cart.x;
    s.openDialogue(toma.spot);
    const portrait = s.dialogue.portrait.texture.key;
    for (let i = 0; i < 20 && s.dialogue.isOpen; i++) s.dialogue.advance();
    const frames = new Set();
    let pulling = false, stillBehind = true, finished, time = performance.now();
    for (let i = 0; i < 1700; i++) {
      game.headlessStep(time += 25, 25);
      const current = s.npcs.find(n => n.def.id === 'toma');
      if (!current) continue;
      if (current !== toma && cart.x > oldCartX + 100) {
        finished = current.figure.texture.key;
        break;
      }
      if (current.figure.texture.key === 'npc-toma-pull-cart' && cart.x > oldCartX + 90) {
        pulling = true;
        frames.add(current.figure.frame.name);
        stillBehind &&= cart.x < current.x;
      }
    }
    return { idle, walkTextures, portrait, pulling, frames: [...frames].sort(), stillBehind, finished, cartX: cart.x };
  })()`);
  assert.deepEqual(station, { idle: 'npc-toma-idle', walkTextures: true, portrait: 'portrait-toma', pulling: true,
    frames: ['pull-0', 'pull-1', 'pull-2'], stillBehind: true, finished: 'npc-toma-idle', cartX: 2900 });

  for (const map of ['west-forest', 'east-stream']) {
    await load(map);
    const ground = await evaluate(`(() => {
      const s = __game.scene.getScene('game');
      return s.children.getAll('name', 'map-art-background').map(tile =>
        [tile.texture.key, tile.x, tile.y, tile.width, tile.height, tile.scaleX, tile.scaleY]);
    })()`);
    assert.deepEqual(ground, [0, 1600].flatMap((y, row) => [0, 1600, 3200].map((x, column) => {
      const index = row * 3 + column;
      return [`map-art-${map}${index ? `-${index}` : ''}`, x, y,
        Math.min(1600, 3432 - x), Math.min(1600, 2288 - y), 1, 1];
    })));
  }
});

test('4장 원화는 지도·실내·몬스터 기술에 연결된다', { timeout: 120000 }, async () => {
  await load('jaeneomi-station');
  const quests = Object.fromEntries(QUESTS.slice(0, QUESTS.findIndex(q => q.id === 'station-informant')).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const save = async step => {
    const state = { ...quests, 'station-informant': { status: 'active', count: 0, step } };
    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests(state))}); true`);
  };
  await save(6);
  await load('in-jaeneomi-tavern');
  const tavern = await evaluate(`(() => {
    const s = __game.scene.getScene('game');
    const inn = s.npcs.find(n => n.def.id === 'tavern-keeper');
    const bg = s.children.getByName('map-art-background');
    const door = s.children.getByName('tavern-backroom-door');
    return { npc: inn.figure.texture.key, door: door.texture.key, counter: s.children.getByName('tavern-counter').texture.key,
      ground: [bg.width, bg.height, bg.scaleX, bg.scaleY] };
  })()`);
  assert.deepEqual(tavern, { npc: 'npc-tavern-keeper-idle', door: 'tavern-backroom-door-closed',
    counter: 'tavern-counter', ground: [1536, 1024, 1, 1] });
  await save(7);
  await load('in-jaeneomi-backroom');
  const razen = await evaluate(`(() => {
    const s = __game.scene.getScene('game');
    const npc = s.npcs.find(n => n.def.id === 'razen');
    s.openDialogue(npc.spot);
    const frames = new Set();
    for (let i = 0; i < 30 && s.dialogue.isOpen; i++) {
      frames.add(npc.figure.frame.name);
      s.dialogue.advance();
    }
    return [...frames].filter(frame => frame.startsWith('die-'));
  })()`);
  assert.deepEqual(razen, ['die-reach', 'die-draw', 'die-palm', 'die-show']);
  await save(9);
  await load('messenger-post');
  const post = await evaluate(`(async () => {
    const s = __game.scene.getScene('game');
    const { Enemy } = await import('/src/combat/Enemy.ts');
    const hero = s.player;
    const mole = s.enemies.find(e => e.kind === 'snow-mole') ?? new Enemy(s, 'snow-mole', hero.x + 250, hero.y, 12);
    const rock = new Enemy(s, 'rock-shell', hero.x + 200, hero.y, 12);
    mole.state = 'dive';
    mole.burrow = { phase: 'sink', at: 0 };
    mole.updateBurrow(20, 0, hero, hero, s.area);
    const sink = mole.character.sprite.image.frame.name;
    mole.burrow = { phase: 'mark', at: 0 };
    mole.drawBurrowMark(20);
    const mound = mole.burrowMound.texture.key;
    mole.updateBurrow(2000, 0, hero, hero, s.area);
    const emerge = mole.character.sprite.image.frame.name;
    rock.character.sprite.reactToShell(false);
    const guard = rock.character.sprite.image.frame.name;
    rock.breakShell(4000);
    const broken = rock.character.sprite.image.frame.name;
    return { sink, emerge, guard, broken, mound, box: s.children.getByName('post-message-box').texture.key,
      groundAtScale: s.children.getAll('name', 'map-art-background').every(tile => tile.scaleX === 1 && tile.scaleY === 1) };
  })()`);
  assert.deepEqual(post, { sink: 'burrow-down-left-0', emerge: 'emerge-down-left-2', guard: 'shell-guard-down-left-0',
    broken: 'shell-break-down-left-0', mound: 'monster-snow-mole-mound-warning', box: 'messenger-outpost-dispatch-box', groundAtScale: true });

  await load('frost-ridge-road');
  const ridge = await evaluate(`(async () => {
    const s = __game.scene.getScene('game');
    const { Enemy } = await import('/src/combat/Enemy.ts');
    const hero = s.player;
    const bear = new Enemy(s, 'frost-mane', hero.x + 250, hero.y, 22);
    const wolf = new Enemy(s, 'frost-wolf', hero.x + 350, hero.y, 21);
    const skills = ['slam', 'cart'].map(skill => {
      const skills = bear.skillsOf('frost-mane');
      skills.begin({ skill, step: { slam: 'cast', cart: 'windup' }[skill], at: 100 }, -1, 0);
      skills.update(bear.skillTurn(120, 0, hero, hero, s.area, () => false));
      return bear.character.sprite.image.frame.name;
    });
    return { skills, wolf: wolf.character.sprite.image.texture.key,
      cart: s.children.getByName('ridge-overturned-cart').texture.key,
      track: s.children.getByName('convoy-wheel-tracks').texture.key };
  })()`);
  assert.deepEqual(ridge, { skills: ['bear-slam-down-left-0', 'bear-charge-down-left-0'],
    wolf: 'monster-frost-wolf-walk_cardinal', cart: 'column-overturned-wagon', track: 'column-convoy-wheel-tracks' });

});

test('서리 수레 시험에서 하겔 시트와 효과, 수레 상태, 초상화를 표시한다', { timeout: 120000 }, async () => {
  await load('blizzard-pass');
  const index = QUESTS.findIndex(q => q.id === 'frost-cart');
  const quests = Object.fromEntries(QUESTS.slice(0, index).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const saved = serializeQuests({ ...quests, 'frost-cart': { status: 'active', count: 0, step: 7 } });
  await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(saved)}); true`);
  await load('blizzard-pass');
  const frames = await evaluate(`(async () => {
    const s = __game.scene.getScene('game');
    const { HAGEL_TRIAL_ENCOUNTER } = await import('/src/scenes/game/encounters/HagelTrial.ts');
    const { BLIZZARD_STAGE } = await import('/src/world/stages/blizzardPass.ts');
    const { HAGEL } = await import('/src/combat/hagelTrial.ts');
    const { BOSS } = await import('/src/combat/bossPattern.ts');
    const { hagelGuardSteps } = await import('/src/story/frostCart.ts');
    const trial = s.encounters.get(HAGEL_TRIAL_ENCOUNTER);
    const stage = s.stages.get(BLIZZARD_STAGE);
    const cart = s.children.getByName('blizzard-frost-cart');
    const now = s.now + 3000;
    const hero = s.player;
    hero.placeAt(2690, 1570);
    trial.afterHero(now, .016);
    trial.afterHero(now + BOSS.warningMs + 1, .016);
    const { run, hagel } = trial;
    if (!run || !hagel) throw Error('하겔의 시험이 시작되지 않았다');
    const sprite = hagel.character.sprite;
    const card = [s.bossHud.cardName.text, s.bossHud.cardTop.text, s.bossHud.cardRank.text];
    const normal = cart.frame.name;
    const walk = [];
    for (const [x, y] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      hagel.script(run.hagel, { x, y }, true, 130);
      walk.push(sprite.image.texture.key + '/' + sprite.image.frame.name);
    }
    hagel.script(run.hagel, { x: 1, y: 1 }, false, 0);
    const idle = sprite.image.texture.key;
    const at = now + 6000;
    const line = { from: { x: 2400, y: 1160 }, dir: { x: 1, y: 0 }, length: 540 };
    const wall = { center: { x: 2740, y: 1250 }, along: { x: 1, y: 0 }, length: 600, thickness: 64 };
    const pairs = [
      [{ skill: 'wall', at, facing: line.dir }, at + 300],
      [{ skill: 'spikes', at, line, telegraphMs: HAGEL.spikes.telegraphMs, shotsLeft: 0, shotIndex: 0, stop: 400, resolved: 'hero' }, at + HAGEL.spikes.telegraphMs + 290],
      [{ skill: 'rise', at, wall }, at + HAGEL.rise.telegraphMs],
      [{ skill: 'shove', at, line }, at + HAGEL.shove.windupMs + 80],
    ];
    const skills = pairs.map(([cast, time]) => {
      run.cast = cast; run.wall = undefined; run.phase = 'fight';
      trial.afterHero(time, .08);
      stage.update(time);
      return [sprite.image.frame.name, s.children.getAll('name', 'hagel-shield-effect')
        .filter(o => o.visible).map(o => o.frame.name), s.children.getByName('hagel-frost-spear').visible];
    });
    const spear = s.children.getByName('hagel-frost-spear');
    const flightAt = at + HAGEL.spikes.telegraphMs;
    const stop = 400;
    const collisionAt = flightAt + stop / HAGEL.spikes.speed * 1000;
    const phases = [
      // 준비 시간이 바뀌어도 같은 모습을 보도록 비율로 잰다
      [{}, at + HAGEL.spikes.telegraphMs * 0.244], [{}, at + HAGEL.spikes.telegraphMs * 0.915], [{ heroChecked: true }, flightAt + 100],
      [{ stop, resolved: 'hero', parried: 'perfect' }, collisionAt + 20],
      [{ stop, resolved: 'cart' }, collisionAt + 20],
      // 착탄 뒤 holdMs 사이에 파편(shards)으로 바뀐다(t ≥ 0.44).
      [{ stop, resolved: 'cart' }, collisionAt + HAGEL.spikes.holdMs * 0.6],
    ].map(([extra, time]) => {
      run.cast = { skill: 'spikes', at, line, telegraphMs: HAGEL.spikes.telegraphMs, shotsLeft: 0, shotIndex: 0, ...extra };
      trial.afterHero(time, .016);
      stage.update(time);
      return [spear.texture.key, spear.frame.name, Math.round(spear.x),
        s.children.getAll('name', 'hagel-shield-effect').filter(o => o.visible).map(o => o.frame.name)];
    });
    run.cartHits = 1; run.phase = 'fight'; run.cast = undefined; run.wall = undefined;
    trial.afterHero(at + 5000, .016); stage.update(at + 5000);
    const cracked = cart.frame.name;
    run.cartHits = 3; run.phase = 'failed'; run.phaseAt = at + 5000;
    trial.afterHero(at + 5001, .016); stage.update(at + 5001);
    const failed = cart.frame.name;
    trial.afterHero(at + 5100 + HAGEL.resetMs, .016); stage.update(at + 5100 + HAGEL.resetMs);
    const reset = cart.frame.name;
    stage.crumbleFrostCart(at + 9000); stage.update(at + 9300);
    const collapse = cart.visible && cart.frame.name;
    stage.update(at + 10500);
    const faded = !cart.visible;
    const lines = hagelGuardSteps().find(step => step.type === 'say').lines;
    s.dialogue.open(lines);
    const portraits = new Set();
    for (let i = 0; i < 25 && s.dialogue.isOpen; i++) {
      if (s.dialogue.portrait.visible) portraits.add(s.dialogue.portrait.texture.key);
      s.dialogue.advance();
    }
    return { card, walk, idle, skills, phases, spearHidden: !spear.visible, normal, cracked, failed, reset, collapse, faded, portrait: portraits.has('portrait-hagel') };
  })()`);
  assert.deepEqual(frames.card, ['방패의 거인', '눈보라를 거느린 무너지지 않는 성벽', '사령관']);
  assert.equal(new Set(frames.walk).size, 8);
  assert.ok(frames.walk.every(name => /^monster-hagel-walk_(cardinal|diagonal)\/walk-/.test(name)));
  assert.equal(frames.idle, 'monster-hagel-idle');
  for (const [i, [pose, effects, spear]] of frames.skills.entries()) {
    assert.match(pose, new RegExp(`^hagel-${['wall','spikes','rise','shove'][i]}-down-right-[012]$`));
    if (i === 1) assert.ok(spear && !effects.length, pose);
    else assert.ok(effects.length && effects.every(name => name.startsWith(`effect-${i}-`)) && !spear, pose);
  }
  assert.ok(frames.phases.every(([texture]) => texture === 'hagel-frost-spear'));
  assert.deepEqual(frames.phases.map(([, frame, x, extra]) => [frame, x, extra]), [
    ['gather', 2470, []], ['formed', 2486, []], ['flight', 2490, []], ['parry', 2802, []],
    ['collision', 2802, ['effect-1-0']], ['shards', 2814, ['effect-1-2']],
  ]);
  assert.equal(frames.spearHidden, true);
  assert.deepEqual([frames.normal, frames.cracked, frames.failed, frames.reset, frames.collapse, frames.faded, frames.portrait],
    ['intact', 'cracked', 'broken', 'intact', 'broken', true, true]);
});

test('서리갈기 곰은 떨어진 자리에서 파고들며 연계로 치고, 붙어서 두들겨도 몸 둘레를 휩쓸지 않는다', { timeout: 120000 }, async () => {
  // 곰의 그림은 행렬의 뒤를 마치기 전까지만 불러온다
  const result = await atMainStep('frost-ridge-road', 'refugee-column', 5, () => evaluate(`(async () => {
    const s = __game.scene.getScene('game');
    const { Enemy } = await import('/src/combat/Enemy.ts');
    const { FROST_MANE_MOVES } = await import('/src/combat/bossMoves.ts');
    for (const e of s.enemies) e.kill();
    s.enemies.length = 0;
    const hero = s.player;
    hero.maxHp = 999999; hero.hp = 999999;
    const bear = new Enemy(s, 'frost-mane', hero.x + 420, hero.y + 40, 20);
    s.enemies.push(bear);
    bear.wake(s.now);
    let t = performance.now();
    const step = () => { hero.hp = hero.maxHp; t += 16; __game.step(t, 16); };
    // 1) 떨어진 자리(420px)에서 걸어오지 않고 곧장 연계를 시작해, 일격 동안 크게 파고든다.
    const random = Math.random;
    try {
      Math.random = () => 0;
      for (let i = 0; i < 20 && bear.state !== 'windup'; i++) step();
    } finally {
      Math.random = random;
    }
    const opener = { state: bear.state, pose: bear.strikePose, from: Math.round(bear.character.x - hero.x) };
    const motion = s.children.getByName('frost-mane-motion');
    const rushFrames = new Set();
    for (let i = 0; i < 120 && bear.state === 'windup'; i++) {
      step();
      if (motion?.visible) rushFrames.add(motion.frame.name);
    }
    const landed = Math.round(Math.hypot(bear.character.x - hero.x, bear.character.y - hero.y));
    // 2) 빈틈에 붙어서 연달아 맞혀도 쳐내지 않는다(그건 집행자의 몫이다).
    for (let i = 0; i < 200 && (bear.state === 'windup' || bear.chainPending); i++) step();
    const swept = [];
    for (let i = 0; i < 160; i++) {
      if (bear.state !== 'windup' && i % 10 === 0) bear.character.hp -= 5;
      hero.placeAt(bear.character.x - 120, bear.character.y);
      step();
      if (bear.strikePose === 'sweep') swept.push(Math.round(s.now));
    }
    const sprite = bear.character.sprite;
    sprite.snapFacing(-1, -1);
    const claw = [0, 400, 600, 770].map(elapsed => {
      bear.showStrikePose(sprite, { pose: 'claw' }, elapsed, 600, 170, 200);
      return [sprite.image.frame.name, sprite.image.flipX];
    });
    bear.showStrikePose(sprite, { pose: 'claw' }, 970, 600, 170, 200);
    return { opener, landed, rushFrames: [...rushFrames], swept: swept.length, ring: s.children.getByName('boss-strike-ground') !== null,
      claw, clawEnded: sprite.image.texture.key !== 'monster-frost-mane-claw-swipe',
      start: FROST_MANE_MOVES.strings.some(str => str[0].pose === 'rush') };
  })()`));
  assert.equal(result.opener.state, 'windup');
  assert.equal(result.opener.pose, 'rush', '멀리서는 달려드는 연계로 연다');
  assert.ok(result.opener.from >= 380, `연계를 시작한 거리 ${result.opener.from}`);
  assert.ok(result.landed <= 140, `일격이 끝난 거리 ${result.landed}`);
  assert.deepEqual(result.rushFrames, ['frost-rush-start', 'frost-rush-fast']);
  assert.equal(result.swept, 0);
  assert.ok(result.ring && result.start);
  assert.deepEqual(result.claw, [0, 1, 2, 3].map(pose => ['bear-claw-up-left-' + pose, true]));
  assert.equal(result.clawEnded, true);
});

/** 메인 퀘스트 하나를 그 단계에 놓고 맵을 연 뒤, 끝나면 저장을 되돌린다 */
async function atMainStep(map, quest, step, run) {
  const index = QUESTS.findIndex(q => q.id === quest);
  const past = Object.fromEntries(QUESTS.slice(0, index).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  await load(map);
  const stash = await evaluate(`__saves.getItem('untitled-rpg.quests')`);
  try {
    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(serializeQuests({ ...past, [quest]: { status: 'active', step, count: 0 } }))}); true`);
    await load(map);
    return await run();
  } finally {
    await evaluate(`(() => { const v = ${JSON.stringify(stash)}; if (v === null) __saves.removeItem('untitled-rpg.quests'); else __saves.setItem('untitled-rpg.quests', v); return true; })()`);
  }
}

/** 페이지 안에서 쓰는 도우미: 체력을 채우며 돌리고(step), 조건이 될 때까지 돌린다(until) */
const FIGHT_TOOLS = `
  const game = window.__game, s = game.scene.getScene('game'), hero = s.player;
  let time = performance.now();
  const step = (n = 1, dt = 16) => { for (let i = 0; i < n; i++) { game.headlessStep(time += dt, dt); hero.hp = hero.maxHp; } };
  const until = (done, limit = 900) => { for (let i = 0; i < limit; i++) { if (done()) return true; step(); } return done(); };`;

test('정원지기는 걸어오지 않고 물에 녹아 다른 물에서 솟는다: 꽃잎이 뜬 물가에서 기다리면 들키고, 채찍을 패링하면 끌려 나온다', { timeout: 120000 }, async () => {
  const result = await atMainStep('pond-village', 'undying-garden', 11, () => evaluate(`(() => {
    ${FIGHT_TOOLS}
    hero.placeAt(1900, 1400);
    until(() => s.boss, 400);
    const boss = s.boss, skills = boss.skillsOf('undying-gardener'), at = () => [Math.round(boss.character.x), Math.round(boss.character.y)];
    skills.healUsed = true;
    const risen = at();
    until(() => skills.casting?.skill === 'whip');
    const whip = { pose: undefined, moved: at().join() !== risen.join() };
    until(() => { whip.pose ??= boss.strikePose; return skills.casting?.skill !== 'whip'; });
    until(() => skills.casting?.step === 'ripple');
    const { real } = skills.casting.ripples;
    const melted = { untouchable: boss.untouchable, onScreen: Math.abs(real.x - hero.x) <= 640 && Math.abs(real.y - hero.y) <= 320 };
    // 꽃잎이 뜬 물가로 가서 기다린다.
    hero.placeAt(real.x + 60, real.y + 20);
    const caught = until(() => skills.casting?.step === 'caught', 300);
    const rose = at().join() === [real.x, real.y].join();
    // 다시 떨어져 서서 채찍을 정밀 패링한다.
    hero.placeAt(real.x > 1900 ? real.x - 420 : real.x + 420, real.y);
    until(() => skills.casting?.skill === 'whip' && skills.casting.step === 'strike');
    const before = at();
    boss.onParried(s.now, 0, 1, 0, 0, true);
    const dragged = skills.casting?.step;
    until(() => skills.casting?.step !== 'dragged', 60);
    step(0);
    return { risen, whip, melted, caught, rose, dragged, pulled: Math.round(Math.hypot(at()[0] - before[0], at()[1] - before[1])) };
  })()`));
  assert.deepEqual(result.whip, { pose: 'whip', moved: false }, '멀리서 제자리 채찍');
  assert.equal(result.melted.untouchable, true);
  assert.equal(result.melted.onScreen, true, '진짜 물은 화면 안에 있다');
  assert.equal(result.caught, true);
  assert.equal(result.rose, true);
  assert.equal(result.dragged, 'dragged');
  assert.ok(result.pulled > 100, `물 밖으로 끌려 나온 거리 ${result.pulled}`);
});

test('서리갈기 곰은 결계 없이 나타나고, 식량 수레로 달려들며, 브람이 곁에서 함께 싸운다', { timeout: 120000 }, async () => {
  const result = await atMainStep('frost-ridge-road', 'refugee-column', 6, () => evaluate(`(() => {
    ${FIGHT_TOOLS}
    hero.placeAt(${BEAR_RISE.x - 300}, ${BEAR_RISE.y});
    const found = () => s.enemies.find(e => e.kind === 'frost-mane');
    until(found, 300);
    const bear = found(), skills = bear.skillsOf('frost-mane');
    const shown = { boss: !!s.boss, arena: !!s.arena, companion: s.companionId, visible: s.companion.visible };
    const ice = s.children.getByName('bear-slam-ice');
    const center = { x: bear.character.x, y: bear.character.y };
    const now = s.now;
    const slam = (step, elapsed) => {
      skills.painter.draw({ step, center, at: now }, center, bear.aim, undefined, now + elapsed);
      return ice.visible && ice.x === center.x && ice.y === center.y ? ice.frame.name : null;
    };
    const slamFrames = [slam('telegraph', 0), slam('burst', 0), slam('burst', 110), slam('burst', 250), slam('burst', 321)];
    // 비켜서 있으면 수레까지 달려가 먹는다.
    const from = bear.character.x;
    const charged = until(() => { hero.placeAt(${BEAR_RISE.x - 260}, ${BEAR_RISE.y + 60}); return skills.casting?.skill === 'cart'; }, 1200);
    bear.character.hp = 1;
    s.allyStrike(s.companion, bear, 9999, s.now);
    step(6);
    return { shown, slamFrames, charged, alive: bear.character.alive, quest: s.quests['refugee-column'].step };
  })()`));
  assert.deepEqual(result.shown, { boss: false, arena: false, companion: 'bram', visible: true }, '보스 막대도 결계도 없다');
  assert.deepEqual(result.slamFrames, ['outer-warn', 'outer-hit', 'outer-spread', 'outer-fade', null]);
  assert.equal(result.charged, true);
  assert.equal(result.alive, false);
  assert.equal(result.quest, 7, '쓰러뜨리면 다음 단계로 간다');
});

test('진흙 아가리에게서 달아나기: 추를 메면 물결이 뒤쫓고, 세 번 물리면 다시 하고, 서쪽 마른 땅에 닿으면 빠져나간다', { timeout: 120000 }, async () => {
  const result = await atMainStep('reed-swamp', 'bell-tongue', 4, async () => {
    const chase = await evaluate(`(() => {
      ${FIGHT_TOOLS}
      const escape = () => s.encounters.encounters[0].run;
      step(4);
      const foes = s.enemies.filter(e => e.character.alive).length;
      hero.placeAt(1810, 860);
      const lifted = until(escape, 200);
      const carrying = s.children.getByName('swamp-clapper').visible;
      hero.placeAt(1700, 900);
      const wave = s.children.getByName('swamp-maw-chase-wave');
      const swimming = until(() => escape()?.phase === 'swim' && wave.visible, 200);
      const tracked = swimming && wave.x === escape().maw.x && wave.y === escape().maw.y
        && wave.texture.key === 'mud-maw-wave-art';
      const marked = until(() => escape()?.phase === 'mark', 400);
      const waveHidden = !wave.visible;
      // 물결 위에 그대로 서 있으면 물린다.
      const bitten = until(() => escape()?.caught === 1, 200);
      return { foes, lifted, carrying, marked, tracked, waveHidden, bitten, alive: hero.alive, exit: typeof s.exitBlockReason?.(s.map.exits[0]) };
    })()`);
    // 놓치지 않고 마른 땅에 닿는다.
    const escaped = await evaluate(`(() => {
      ${FIGHT_TOOLS}
      const tuft = s.children.getByName('swamp-tussock');
      const ripple = s.children.getByName('swamp-tussock-ripple');
      const firm = tuft.visible && tuft.frame.name;
      hero.placeAt(tuft.x, tuft.y);
      const pressed = until(() => tuft.frame.name === 'pressed', 150);
      const sunk = until(() => tuft.frame.name === 'sunk' && ripple.visible, 150);
      hero.placeAt(540, 860);
      until(() => !s.encounters.encounters[0].run, 60);
      return { step: s.quests['bell-tongue'].step, run: !!s.encounters.encounters[0].run,
        carrying: s.children.getByName('swamp-clapper').visible, firm, pressed, sunk, groundHidden: !tuft.visible && !ripple.visible };
    })()`);
    return { chase, escaped };
  });
  assert.deepEqual({ ...result.chase, exit: undefined }, { foes: 0, lifted: true, carrying: true, marked: true,
    tracked: true, waveHidden: true, bitten: true, alive: true, exit: undefined });
  assert.deepEqual(result.escaped, { step: 5, run: false, carrying: false, firm: 'firm', pressed: true, sunk: true, groundHidden: true });
});

test('수련 어미는 봉오리를 모두 벨 때까지 칼을 막고, 다 베면 꽃을 연다', { timeout: 120000 }, async () => {
  const result = await atMainStep('spring-source', 'clouded-spring', 7, () => evaluate(`(() => {
    ${FIGHT_TOOLS}
    hero.placeAt(1716, 1420);
    until(() => s.boss, 400);
    const mother = s.boss, skills = mother.skillsOf('lotus-mother'), home = [mother.character.x, mother.character.y].join();
    const buds = () => s.enemies.filter(e => e.kind === 'lotus-bud' && e.character.alive);
    until(() => skills.planted && buds().length > 0 && skills.buds.length > 0);
    const planted = buds().length;
    const blocked = s.shellBlocked(mother, { x: hero.x, y: hero.y }, false, s.now);
    until(() => skills.casting?.skill === 'vine', 1600);
    const attack = skills.casting?.skill;
    const painter = skills.painter, x = mother.character.x, y = mother.character.y, now = s.now;
    painter.play('rebloom-gather', x, y, now);
    painter.whirl('gather', x, y, now);
    const gathering = ['rebloom-gather', 'whirl-gather'].every(name => s.children.getByName(name)?.visible);
    painter.whirl('spread', x, y, now);
    const whirl = s.children.getByName('whirl-burst');
    const burst = whirl?.visible && whirl.frame.name === 'whirl-burst';
    skills.draw(now + 230);
    const fade = whirl?.visible && whirl.frame.name === 'whirl-fade';
    s.absorbSystem.reflect(mother, x, y, 1, 0, false, 1, now);
    const returned = s.children.getByName('lotus-pollen-return');
    const pollen = returned?.visible && returned.frame.name === 'pollen-flight';
    s.absorbSystem.shots.length = 0;
    s.absorbSystem.updateShots(now, 0);
    for (const bud of buds()) bud.kill();
    const opened = until(() => skills.casting?.skill === 'open', 60);
    return { gathering, burst, fade, pollen, planted, closedBefore: !!blocked, attack, opened, closed: skills.closed, moved: home !== [mother.character.x, mother.character.y].join() };
  })()`));
  assert.deepEqual([result.gathering, result.burst, result.fade, result.pollen], [true, true, true, true]);
  assert.ok(result.planted >= 2);
  assert.equal(result.attack, 'vine');
  assert.equal(result.opened, true);
  assert.equal(result.closed, false);
  assert.equal(result.moved, false, '뿌리를 내려 움직이지 않는다');
});

test('브람과의 결투는 칼의 자세가 묻는다: 치켜든 칼은 패링, 눕힌 칼은 회피, 내린 칼끝은 기다린다', { timeout: 120000 }, async () => {
  const result = await atMainStep('frost-ridge-road', 'refugee-column', 4, () => evaluate(`(() => {
    ${FIGHT_TOOLS}
    hero.placeAt(${DUEL_ARENA.x - 120}, ${DUEL_ARENA.y + 80});
    until(() => s.boss, 400);
    const bram = s.boss, skills = bram.skillsOf('bram-duel');
    const pose = (stance) => {
      skills.cancel(s.now);
      bram.state = 'chase';
      skills.queue = [{ stance }];
      skills.takeStance(s.now, hero.x - bram.character.x, hero.y - bram.character.y);
      step(20);
      return bram.character.sprite.image.frame.name.split('-').at(-1);
    };
    const frames = ['raised', 'level', 'lowered'].map(pose);
    // 내린 칼끝을 치면 받아친다.
    const caught = skills.bladeContact(s.now, hero.x, hero.y, false) && skills.casting.step;
    pose('raised');
    until(() => skills.casting?.step === 'strike', 200);
    bram.onParried(s.now, 0, 1, 0, 0, true);
    const broken = skills.casting?.step;
    // 눕힌 칼은 막아도 맞는다.
    pose('level');
    let blow;
    const sweepFrames = new Set();
    until(() => {
      const art = s.children.list.find(o => o.name === 'bram-duel-sweep' && o.visible);
      if (art?.texture.key === 'ruan-sweep-art') sweepFrames.add(art.frame.name);
      blow ||= skills.casting?.landed;
      return sweepFrames.size === 3 && blow;
    }, 200);
    return { frames, caught, broken, blow, sweepFrames: [...sweepFrames] };
  })()`));
  assert.deepEqual(result, { frames: ['1', '0', '3'], caught: 'riposte', broken: 'broken', blow: true,
    sweepFrames: ['sweep-start', 'sweep-crest', 'sweep-release'] });
});

test('부식의 집행자는 돌진을 그대로 쓰고, 돌진 뒤 빈틈에 붙어서 두들기면 칼날을 휘둘러 쳐낸다', { timeout: 120000 }, async () => {
  await load('frost-ridge-road');
  const result = await evaluate(`(async () => {
    const s = __game.scene.getScene('game');
    const { Enemy } = await import('/src/combat/Enemy.ts');
    for (const e of s.enemies) e.kill();
    s.enemies.length = 0;
    const hero = s.player;
    hero.maxHp = 999999; hero.hp = 999999;
    const boss = new Enemy(s, 'corrosion-executioner', hero.x + 380, hero.y, 7, true);
    s.enemies.push(boss);
    let t = performance.now();
    const step = () => { hero.hp = hero.maxHp; t += 16; __game.step(t, 16); };
    // 1) 처음 공격은 여전히 돌진이다 (휘두르기가 아니다).
    for (let i = 0; i < 200 && boss.state !== 'windup'; i++) step();
    const opener = { state: boss.state, pose: boss.strikePose ?? 'charge' };
    let charged = false;
    for (let i = 0; i < 400 && (boss.state === 'windup' || boss.chainPending); i++) { step(); charged ||= boss.chargingNow(s.now); }
    // 2) 돌진이 끝난 빈틈에 붙어서 두들기면 몸 둘레를 휘두른다.
    let swept = 0, sweepCharging = false;
    for (let i = 0; i < 400 && !swept; i++) {
      if (boss.state !== 'windup' && boss.state !== 'roar' && i % 10 === 0) boss.character.hp -= 3;
      hero.placeAt(boss.character.x - 120, boss.character.y);
      step();
      if (boss.strikePose === 'sweep') { swept++; sweepCharging = boss.chargingNow(s.now); }
    }
    const before = { x: Math.round(boss.character.x), y: Math.round(boss.character.y) };
    for (let i = 0; i < 80 && boss.strikePose === 'sweep'; i++) { hero.placeAt(boss.character.x - 120, boss.character.y); step(); }
    const moved = Math.round(Math.hypot(boss.character.x - before.x, boss.character.y - before.y));
    return { opener, charged, swept, sweepCharging, moved };
  })()`);
  assert.deepEqual(result.opener, { state: 'windup', pose: 'charge' });
  assert.ok(result.charged, '돌진은 몸이 실제로 달린다');
  assert.equal(result.swept, 1, '붙어서 두들기면 휘둘러 쳐낸다');
  assert.equal(result.sweepCharging, false, '휘두르기는 돌진이 아니다');
  assert.ok(result.moved <= 10, `휘두르는 동안 제자리에서 버틴다 (${result.moved}px)`);
});

test('눈보라 고개와 하얀 샘 갈림길 원화가 퀘스트 단계에 맞춰 나온다', { timeout: 150000 }, async () => {
  const index = QUESTS.findIndex(q => q.id === 'frost-cart');
  const prior = Object.fromEntries(QUESTS.slice(0, index).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const visit = async (map, step) => {
    const saved = serializeQuests({ ...prior, 'frost-cart': { status: 'active', count: 0, step } });
    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(saved)}); true`);
    await load(map);
  };
  await load('blizzard-pass');
  await visit('blizzard-pass', 3);
  const snowy = await evaluate(`(async () => {
    const s = __game.scene.getScene('game');
    const { BLIZZARD_STAGE } = await import('/src/world/stages/blizzardPass.ts');
    const stage = s.stages.get(BLIZZARD_STAGE);
    const find = name => s.children.getByName(name);
    const view = { now: 0, cart: { x: 800, y: 1300 }, buried: false, zone: 0, warning: .7, falling: 0, piles: [] };
    stage.avalanche(view); stage.update(0);
    const warning = find('blizzard-avalanche-plume').frame.name;
    stage.avalanche({ ...view, warning: 0, falling: .8, buried: true, piles: [{ zone: 1, age: 30 }] }); stage.update(30);
    const effects = ['blizzard-avalanche-plume','blizzard-avalanche-buried','blizzard-avalanche-deposit-1']
      .map(name => [find(name).frame.name, find(name).visible]);
    const ground = s.children.getAll('name', 'map-art-background');
    return { warning, effects, ford: find('blizzard-stream').frame.name,
      blocked: !s.walkArea.contains(2050, 1240),
      native: ground.length === 6 && ground.every(o => o.scaleX === 1 && o.scaleY === 1),
      leather: s.textures.exists('icon:items/tanned-leather') };
  })()`);
  assert.deepEqual(snowy, { warning: 'warning-1', effects: [['fall-1', true], ['buried-cart-snow', true], ['deposit', true]],
    ford: 'thin-ice', blocked: true, native: true, leather: true });

  await visit('blizzard-pass', 6);
  const pushing = await evaluate(`(() => {
    const s = __game.scene.getScene('game');
    const npc = s.npcs.find(n => n.def.id === 'orsa');
    const prop = s.children.getByName('blizzard-hero-push');
    const ford = s.children.getByName('blizzard-stream').frame.name;
    s.openDialogue(npc.spot);
    const portrait = s.dialogue.portrait.texture.key;
    for (let i = 0; i < 12 && s.dialogue.index < 2; i++) s.dialogue.advance();
    const began = prop.visible && !s.player.visible && prop.frame.name === 'push-brace';
    let t = performance.now();
    for (let i = 0; i < 45; i++) __game.headlessStep(t += 25, 25);
    const drove = prop.visible && prop.frame.name !== 'push-brace';
    for (let i = 0; i < 7 && s.dialogue.index < 3; i++) s.dialogue.advance();
    return { ford, portrait, began, drove, restored: s.player.visible && !prop.visible };
  })()`);
  assert.deepEqual(pushing, { ford: 'roped', portrait: 'portrait-orsa', began: true, drove: true, restored: true });

  await visit('blizzard-pass', 9);
  const mark = await evaluate(`(() => {
    const s = __game.scene.getScene('game');
    const bram = s.npcs.find(n => n.def.id === 'bram');
    s.openDialogue(bram.spot);
    const frames = new Set();
    for (let i = 0; i < 11; i++) { frames.add(bram.currentStoryAction); s.dialogue.advance(); }
    return [...frames].filter(f => f?.startsWith('mark-'));
  })()`);
  assert.deepEqual(mark, ['mark-covered', 'mark-revealed']);

  await visit('white-spring-fork', 10);
  const fork = await evaluate(`(() => {
    const s = __game.scene.getScene('game');
    const ground = s.children.getAll('name', 'map-art-background');
    const pio = s.npcs.find(n => n.def.id === 'pio');
    s.openDialogue(pio.spot);
    return { native: ground.length === 6 && ground.every(o => o.texture.key.startsWith('map-art-white-spring-fork')
      && o.scaleX === 1 && o.scaleY === 1), portrait: s.dialogue.portrait.texture.key,
      hanna: s.textures.exists('portrait-hanna') };
  })()`);
  assert.deepEqual(fork, { native: true, portrait: 'portrait-pio', hanna: true });
});

test('4장 서브 원화가 조사·대화·인벤토리에서 나온다', { timeout: 150000 }, async () => {
  const index = QUESTS.findIndex(q => q.id === 'station-informant');
  const prior = Object.fromEntries(QUESTS.slice(0, index).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  const visit = async (map, side = {}) => {
    const quests = serializeQuests({ ...prior, 'station-informant': { status: 'active', step: 6, count: 0 }, ...side });
    await evaluate(`__saves.setItem('untitled-rpg.quests', ${JSON.stringify(quests)});
      __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 100, items: {} })); true`);
    await load(map);
  };
  const active = step => ({ status: 'active', step, count: 0 });
  const play = `
    const s = __game.scene.getScene('game');
    const find = name => s.children.getByName(name);
    const see = (id, acceptPurchase = false) => {
      const spot = s.interactables.find(i => i.id === id);
      if (!spot) throw Error('상호작용 없음: ' + id);
      s.openDialogue(spot);
      if (acceptPurchase) s.storyChoice.accept();
      const seen = new Set();
      for (let i = 0; i < 50 && s.dialogue.isOpen; i++) {
        const art = find('dialogue-illustration');
        if (art.visible) seen.add(art.texture.key);
        s.dialogue.advance();
      }
      if (s.dialogue.isOpen || find('dialogue-illustration').visible) throw Error('대화 그림이 닫히지 않음');
      return [...seen];
    };
  `;
  await load('jaeneomi-station');
  await visit('jaeneomi-station', { 'scattered-names': active(6) });
  const station = await evaluate(`(() => { ${play}
    const tracks = find('station-goat-tracks');
    const before = tracks.visible && tracks.texture.key === 'side-goat-tracks';
    const reunion = see('story-goat-girl');
    const inactive = !tracks.visible;
    const branch = see('npc-bram');
    const atlas = s.textures.get('item-icons');
    const icons = ['pio-carving', 'orsa-ledger-page'].map(id => [s.textures.exists('icon:items/' + id), atlas.has(id)]);
    return { before, reunion, inactive, branch, icons };
  })()`);
  assert.deepEqual(station, { before: true, reunion: ['side-goat-girl-reunion'], inactive: true,
    branch: ['side-pio-branch-practice'], icons: [[true, true], [true, true]] });

  await visit('jaeneomi-station', { 'wooden-sword': active(4) });
  assert.deepEqual(await evaluate(`(() => { ${play}
    return [see('npc-bram'), see('npc-pio')];
  })()`), [['side-bram-woodcarving'], ['side-pio-wooden-sword-guard']]);

  await visit('frost-ridge-road', { 'wooden-sword': active(3), 'scattered-names': active(2) });
  const ridge = await evaluate(`(() => { ${play}
    const props = ['dry-ash', 'blocked-ravine', 'hollow-pine'].map(id => find('village-prop-' + id).texture.key);
    see('story-dry-ash');
    const elder = see('story-ravine-elder');
    const cleared = find('village-prop-blocked-ravine').texture.key;
    return { props, elder, cleared };
  })()`);
  assert.deepEqual(ridge, { props: ['side-dry-ash', 'side-blocked-ravine', 'side-hollow-pine'],
    elder: ['side-ravine-elder-rescue'], cleared: 'snow-props' });

  await visit('frost-ridge-road', { 'scattered-names': active(4) });
  assert.deepEqual(await evaluate(`(() => { ${play} return see('story-hollow-pine'); })()`), ['side-hollow-pine-boy']);

  await visit('in-jaeneomi-tavern', { 'scattered-names': active(5) });
  assert.deepEqual(await evaluate(`(() => { ${play}
    const main = see('npc-tavern-keeper');
    const purchase = see('npc-tavern-keeper', true);
    return { main, purchase, gold: s.inventory.gold };
  })()`), { main: [], purchase: ['side-shoeless-teamster'], gold: 60 });
});

test('재너미 약방 전용 원화와 마그다 치료·걷기 시트를 재생한다', { timeout: 110000 }, async () => {
  await load('jaeneomi-station');
  const index = QUESTS.findIndex(q => q.id === 'station-informant');
  const quests = Object.fromEntries(QUESTS.slice(0, index).filter(q => q.main)
    .map(q => [q.id, { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) }]));
  quests['station-informant'] = { status: 'active', step: 1, count: 0 };
  const storageKey = 'untitled-rpg.quests';
  const previous = await evaluate(`__saves.getItem('${storageKey}')`);
  try {
    await evaluate(`__saves.setItem('${storageKey}', ${JSON.stringify(serializeQuests(quests))})`);
    await load('jaeneomi-station');
    const outside = await evaluate(`(() => {
      const s = __game.scene.getScene('game');
      const building = s.children.getByName('village-prop-jaeneomi-apothecary');
      const door = s.interactables.find(i => i.id === 'door-jaeneomi-apothecary');
      return { art: building.texture.key, width: building.displayWidth, to: door.enter.to };
    })()`);
    assert.deepEqual(outside, { art: 'jaeneomi-apothecary', width: 440, to: 'in-jaeneomi-apothecary' });

    await load('in-jaeneomi-apothecary');
    const inside = await evaluate(`(() => {
      const s = __game.scene.getScene('game');
      const ground = s.children.getByName('map-art-background');
      const magda = s.npcs.find(n => n.def.id === 'magda');
      const start = { x: magda.x, y: magda.y };
      const idle = magda.figure.texture.key;
      const directions = ['down-left','down-right','up-left','up-right'].every(d =>
        ['0','1','2','3'].every(i => s.textures.get('npc-magda-diagonal').has(d + '-' + i)));
      const bed = s.interactables.find(i => i.id === 'heal-jaeneomi');
      let time = performance.now();
      const tick = (n) => { for (let i = 0; i < n; i++) s.update(time += 25, 25); };
      s.player.placeAt(magda.spot.x, magda.spot.y + 20);
      s.openDialogue(magda.spot);
      const portrait = s.dialogue.portrait.texture.key;
      while (s.dialogue.isOpen) s.dialogue.advance();
      s.storyChoice.accept();
      const counter = magda.figure.frame.name;
      tick(70);
      s.player.placeAt(bed.x, bed.y);
      s.player.hp = 1;
      s.openDialogue(bed);
      const treatedAtBed = magda.x > 850 && magda.figure.frame.name === 'unroll-bandage';
      const healed = s.player.hp > 1;
      tick(25);
      const herbs = magda.figure.frame.name;
      tick(50);
      const walks = magda.walking && magda.figure.texture.key === 'npc-magda-cardinal';
      tick(200);
      const returned = magda.x === start.x && magda.y === start.y && !magda.walking;
      return { art: ground.texture.key, size: [ground.displayWidth, ground.displayHeight], idle, directions,
        portrait, counter, treatedAtBed, healed, herbs, walks, returned };
    })()`);
    assert.deepEqual(inside, { art: 'map-art-in-jaeneomi-apothecary', size: [1536, 1024], idle: 'npc-magda-idle',
      directions: true, portrait: 'portrait-magda', counter: 'unroll-bandage', treatedAtBed: true, healed: true,
      herbs: 'offer-herbs', walks: true, returned: true });
  } finally {
    await evaluate(previous === null ? `__saves.removeItem('${storageKey}')`
      : `__saves.setItem('${storageKey}', ${JSON.stringify(previous)})`);
  }
});

test('방어구 네 부위 승급으로 청동 경갑을 입고 위쪽 공격 자세와 검 좌표를 유지한다', { timeout: 90000 }, async () => {
  await load('village');
  const result = await evaluate(`(async () => {
    const { grantSlotRank, startingGear } = await import('/src/items/equipment.ts');
    const s = __game.scene.getScene('game');
    const hero = s.player.sprite;
    const original = s.character;
    const snapshot = () => ({
      key: hero.image.texture.key, frame: hero.image.frame.name,
      origin: [hero.image.originX, hero.image.originY],
      blade: hero.getBlade(),
    });
    const upper = () => [1, 2, 3].map(hit => {
      hero.setAttackFacing('up');
      hero.play('hero-attack' + hit);
      const frames = [];
      for (let i = 0; i < 16; i++) {
        frames.push(snapshot());
        hero.advance(24);
      }
      return frames;
    });
    // 갑옷·검에 따라 다시 칠한 이름을 떼고, 어느 시트의 어떤 자세인지만 견준다.
    const plain = hits => hits.map(hit => hit.map(f => ({ ...f, key: f.key.replace(${PAINTED_SUFFIX}, '') })));
    const apply = gear => { s.character = { ...original, gear }; s.applyCharacterChange(); };
    try {
      hero.play('hero-idle');
      let gear = startingGear();
      apply(gear);
      const from = snapshot().key;
      for (const slot of ['head', 'body', 'hands']) gear = grantSlotRank(gear, slot, 1).gear;
      apply(gear);
      const partial = snapshot().key;
      const basicDefenses = [[0, 1], [1, 0], [0, -1]].map(([dx, dy]) => {
        hero.play('hero-idle');
        hero.setMovement(dx, dy);
        hero.setGuarding(true);
        const basicGuard = snapshot().key;
        hero.setGuardMode('deflect');
        const basicParry = snapshot().key;
        hero.play('hero-dodge');
        return [basicGuard, basicParry, snapshot().key];
      });
      const before = upper();
      gear = grantSlotRank(gear, 'feet', 1).gear;
      apply(gear);
      const after = upper();
      hero.play('hero-idle');
      hero.setMovement(0, 1);
      const idle = snapshot().key;
      hero.setGuarding(true);
      const guard = snapshot().key;
      // 두 손과 검이 몸 그림에 함께 그려져 있어 손만 따로 덧그리지 않는다.
      const cover = hero.supportHand.visible;
      hero.play('hero-dodge');
      const dodge = snapshot().key;
      hero.play('hero-death');
      const death = snapshot().key;
      return { from, partial, basicDefenses, idle, guard, cover, dodge, death,
        upgraded: hero.currentArmorStage,
        sameUp: JSON.stringify(plain(before)) === JSON.stringify(plain(after)),
        allUp: [...new Set(after.flat().map(f => f.key))].sort(),
      };
    } finally {
      hero.play('hero-idle');
      apply(original.gear);
    }
  })()`);
  assert.deepEqual(result, {
    from: 'hero-academy-walk', partial: 'hero-academy-walk', idle: 'hero-academy-walk-bronze',
    basicDefenses: ['hero-academy-dodge-cardinal', 'hero-academy-combat', 'hero-academy-dodge-cardinal']
      .map(sheet => ['hero-academy-guard-baked-base-wooden-sword', 'hero-academy-parry-deflect-base-match', sheet + '-base-match']),
    guard: 'hero-academy-guard-baked-bronze-wooden-sword', cover: false,
    dodge: 'hero-academy-dodge-cardinal-bronze', death: 'hero-academy-death-bronze', upgraded: 1, sameUp: true,
    allUp: ['hero-academy-attack-back6-bronze-wooden-sword', 'hero-academy-attack2-back6-bronze-wooden-sword', 'hero-academy-attack3-back6-bronze-wooden-sword'],
  });
});

test('6장 메인 1: 성읍 서문을 나서면 동쪽 개울가 언덕에 서고, 복구된 로웬을 돌아 집의 세레나에게 닿는다', { timeout: 150000 }, async () => {
  await load('white-spring-town&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'white-spring-promise') break;
    }
    seed['return-square'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const ready = map => s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling;
    const restart = async map => {
      s.scene.restart({ map }); g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (ready(map)) return;
        await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const talk = id => { s.openDialogue(s.npcs.find(n => n.def.id === id).spot); flush(); };
    const inspect = id => { s.openDialogue(s.interactables.find(i => i.id === id)); flush(); };
    await restart('white-spring-town');
    inspect('story-west-gate-road');
    for (let i = 0; i < 800 && s.mapId !== 'east-stream'; i++) { g.step(t += 16, 16); await new Promise(r => setTimeout(r, 5)); s = g.scene.getScene('game'); }
    for (let i = 0; i < 300 && !ready('east-stream'); i++) { await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16); s = g.scene.getScene('game'); }
    const hill = { map: s.mapId, rest: JSON.parse(__saves.getItem('untitled-rpg.rest') ?? '{}').point,
      spot: s.interactables.some(i => i.id === 'story-rowen-hill') };
    s.openDialogue(s.interactables.find(i => i.id === 'story-rowen-hill'));
    const vista = s.children.getByName('dialogue-illustration');
    s.dialogue.advance(); s.dialogue.advance();
    const panorama = vista.visible && vista.texture.key === 'dialogue-rowen-homecoming' && vista.displayWidth > 450;
    flush();
    const cleared = !vista.visible;
    await restart('in-inn'); talk('rosetta');
    await restart('village');
    // 고친 지붕·기둥 조각은 건물 그림과 자리·크기가 같고, 그 위에 그려진다.
    const repaired = [['inn', 'rowen-inn-repaired-roof'], ['south-gate', 'rowen-gate-repaired-posts']].every(([frame, name]) => {
      const list = s.children.list, patch = s.children.getByName(name);
      const building = list.find(o => o.texture?.key === 'village-buildings' && o.frame.name === frame);
      return patch && building && patch.texture.key === name && patch.x === building.x && patch.y === building.y && patch.depth === building.depth
        && patch.displayWidth === building.displayWidth && Math.abs(patch.displayHeight - building.displayHeight) < 1
        && list.indexOf(patch) > list.indexOf(building);
    });
    const square = s.npcs.map(n => n.def.id).filter(id => !id.startsWith('guard')).sort();
    talk('ruan');
    await restart('in-smithy'); talk('doran');
    await restart('village'); talk('teon');
    await restart('in-clinic'); talk('eila');
    await restart('in-home');
    const home = s.npcs.map(n => n.def.id);
    const serena = s.npcs.find(n => n.def.id === 'serena');
    const firstFrame = serena.figure.frame.name;
    serena.update(s.now, 0.25, s.player, s.walkArea);
    const cooking = serena.currentStoryAction === 'cook-at-hearth'
      && serena.figure.texture.key === 'npc-serena-cooking' && firstFrame !== serena.figure.frame.name;
    s.openDialogue(serena.spot);
    const facing = serena.figure.texture.key.startsWith('npc-serena-') && serena.figure.texture.key !== 'npc-serena-cooking';
    flush();
    const done = s.quests['return-square'].status;
    const tracker = s.questTracker.text.text;
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.rest');
    return { hill, panorama, cleared, repaired, square, home, cooking, facing, done, next: /등불 상자와 첫 빛/.test(tracker) };
  })()`, 120000);
  assert.deepEqual(result, {
    hill: { map: 'east-stream', rest: 'home', spot: true },
    panorama: true, cleared: true, repaired: true,
    // 릭은 1장 「숲에서 들린 소리」 뒤로 남문을 지킨다.
    square: ['rick', 'ruan', 'teon', 'vernel'], home: ['serena'], cooking: true, facing: true, done: 'done', next: true,
  });
});

test('6장 메인 2: 리네아와 다시 만나 손끝에 빛이 스치고, 첫 우물과 등불 상자를 지나 베르넬에게 서신 사본을 받는다', { timeout: 150000 }, async () => {
  await load('in-home&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const { findInteractable } = await import('/src/world/interactables.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      if (q.id === 'lantern-box') break;
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    seed['lantern-box'] = { status: 'active', count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.headlessStep(t += 25, 25); };
    const restart = async map => {
      s.scene.restart({ map }); step();
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(r => setTimeout(r, 10)); step();
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const person = id => s.npcs.find(n => n.def.id === id);
    const people = () => s.npcs.filter(n => !s.leavingNpcs.has(n)).map(n => n.def.id).sort();
    const talk = id => { s.openDialogue(person(id).spot); flush(); };
    const at = () => s.quests['lantern-box'].step ?? 0;
    const out = {};
    // 0: 아침의 세레나. 말을 마치면 문으로 나가 집이 빈다.
    await restart('in-home');
    const serena = person('serena');
    out.porridgeAction = serena.currentStoryAction;
    out.porridgeFrames = [serena.figure.frame.name];
    for (let i = 0; i < 4; i++) {
      serena.update(s.now, 0.67, s.player, s.walkArea);
      out.porridgeFrames.push(serena.figure.frame.name);
    }
    talk('serena'); step(200);
    out.homeAfter = s.npcs.length;
    // 1: 재회. 일지를 놓치는 줄부터 떨고, 손을 붙잡는 줄에서만 빛이 스쳤다 사라진 뒤 떨림이 가라앉는다.
    await restart('in-linea');
    out.visit = people(); out.pose = person('linea').currentStoryAction;
    s.openDialogue(person('linea').spot);
    const tableau = s.children.getByName('linea-first-light-pose');
    const glow = s.children.getByName('linea-first-light-glow');
    const lineAt = text => { while (s.dialogue.isOpen && !s.dialogue.lines[s.dialogue.index].text.includes(text)) s.dialogue.advance(); };
    const illustration = () => s.children.getByName('dialogue-illustration');
    const shownArt = key => illustration().visible && illustration().texture.key === key;
    out.calm = tableau.visible && tableau.frame.name === 'journal' && !s.player.visible && !person('linea').visible;
    lineAt('글씨는 뒤로 갈수록');
    out.symptomJournal = shownArt('dialogue-linea-symptom-journal');
    lineAt('일지가 무릎 위로'); out.trembles = tableau.frame.name === 'falter' && !illustration().visible; out.before = glow.visible;
    lineAt('옅은 빛이'); step(41); out.during = glow.visible && tableau.frame.name === 'catch';
    step(20); out.faded = glow.visible; out.clockHeld = s.dialogue.isOpen;
    lineAt('가라앉는다'); out.settled = tableau.frame.name === 'settled'; flush();
    out.restored = s.player.visible && person('linea').visible && !tableau.visible;
    // 2: 에일라가 문으로 들어와 침상 가까이 선다. 말을 마치면 나간다.
    step(200);
    const eila = person('eila'); out.eilaNear = !!eila && Math.hypot(eila.x - eila.def.x, eila.y - eila.def.y) < 8;
    talk('eila'); step(200); out.lineaRoomAfter = people();
    // 3: 첫 우물. 세레나가 다가와 말하고 먼저 집으로 돌아간다.
    await restart('village-north');
    const well = s.interactables.find(i => i.id === 'story-first-well');
    out.serenaBefore = !!person('serena');
    s.player.setPosition(well.x, well.y + 20); step(2);
    out.wellTarget = findInteractable(s.player.x, s.player.y, s.interactables)?.id;
    s.openDialogue(well); s.dialogue.advance(); if (s.dialogue.index === 0) s.dialogue.advance();
    out.serenaAtWell = !!person('serena');
    flush(); step(400); out.serenaGone = !person('serena');
    // 4: 등불 상자 (중간 보상 280 G)
    await restart('in-home');
    out.byBox = people(); const gold = s.inventory.gold;
    const box = s.children.getByName('rowen-lantern-box');
    const lantern = s.children.getByName('rowen-box-unlit-lantern');
    const closed = () => box.texture.key === 'chapter6-lantern-box-closed' && !lantern.visible;
    out.boxClosed = closed() && !s.walkArea.contains(box.x, box.y - 16);
    s.openDialogue(s.interactables.find(i => i.id === 'story-lantern-box'));
    lineAt('뚜껑을 열자');
    out.boxOpened = box.texture.key === 'chapter6-lantern-box-open' && lantern.visible
      && shownArt(lantern.texture.key);
    lineAt('엄마, 오빠, 언니.');
    out.waxNote = shownArt('chapter6-sia-wax-note');
    lineAt('상자를 조용히 닫았다');
    out.boxReclosed = closed() && !illustration().visible;
    flush();
    out.gold = s.inventory.gold - gold; out.step = at();
    await restart('in-home');
    out.boxRestored = s.children.getByName('rowen-lantern-box').texture.key === 'chapter6-lantern-box-closed'
      && !s.interactables.some(i => i.id === 'story-lantern-box');
    await restart('in-chief'); talk('herman');
    await restart('village');
    s.openDialogue(person('vernel').spot);
    lineAt('이건 서신 사본이야');
    out.copyArt = shownArt('dialogue-ancient-letter-copy');
    out.copyIcon = s.textures.exists('icon:items/ancient-letter-copy');
    flush();
    out.done = s.quests['lantern-box'].status;
    out.copy = s.inventory.items['ancient-letter-copy'];
    out.next = s.quests['linea-outing']?.status;
    __saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.inventory');
    return out;
  })()`, 120000);
  assert.deepEqual(result, {
    porridgeAction: 'wrap-porridge',
    porridgeFrames: ['wrap-porridge-1', 'wrap-porridge-2', 'wrap-porridge-3', 'wrap-porridge-4', 'wrap-porridge-4'],
    homeAfter: 0, visit: ['linea', 'serena'], pose: 'journal', calm: true, symptomJournal: true, trembles: true, before: false, during: true, faded: false, clockHeld: true,
    settled: true, restored: true, eilaNear: true, lineaRoomAfter: ['linea', 'serena'], serenaBefore: false, wellTarget: 'story-first-well', serenaAtWell: true, serenaGone: true,
    byBox: ['serena'], boxClosed: true, boxOpened: true, waxNote: true, boxReclosed: true, boxRestored: true,
    gold: 280, step: 5, copyArt: true, copyIcon: true, done: 'done', copy: 1, next: 'active',
  });
});

/** 6장 뒤쪽 퀘스트 테스트가 함께 쓰는 준비: 앞의 메인을 다 마친 저장(`before`)과 맵 다시 열기, 말 걸기 (evaluate 안에서 쓴다) */
const CHAPTER_SIX_SETUP = `
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const before = (id, step, count = 0) => {
      const seed = {};
      for (const q of QUESTS.filter(q => q.main)) {
        if (q.id === id) break;
        seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      }
      return { ...seed, [id]: { status: 'active', count, step } };
    };
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.headlessStep(t += 20, 20); };
    const open = async (map, quests, at) => {
      if (quests) __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests }));
      s.scene.restart({ map, at }); step();
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) return;
        await new Promise(r => setTimeout(r, 10)); step();
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const flush = () => { for (let i = 0; i < 80 && s.dialogue.isOpen; i++) s.dialogue.advance(); };
    const person = id => s.npcs.find(n => n.def.id === id);
    const inspect = id => { s.openDialogue(s.interactables.find(i => i.id === id)); flush(); };
    const clear = () => { for (const key of ['quests', 'inventory', 'save', 'character', 'rest']) __saves.removeItem('untitled-rpg.' + key); };
`;

test('6장 메인 3: 리네아를 손수레에 태워 우물까지 밀고, 그만두면 처음부터 다시 민다', { timeout: 120000 }, async () => {
  await load('village-north&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const out = {};
    await open('village-north', before('linea-outing', 3));
    const linea = person('linea');
    out.seat = linea.currentStoryAction;
    out.seatArt = linea.figure.texture.key;
    const nearPanel = s.children.getByName('handcart-near-panel');
    const farPanel = s.children.getByName('handcart-back');
    out.layers = farPanel.depth < linea.depth && nearPanel.depth > linea.depth;
    const gravel = s.children.getByName('outing-road-gravel');
    out.gravel = [gravel.list.length, gravel.list.every(p => p.texture.key === gravel.name && gravel.depth < farPanel.depth)];
    out.empty = !person('rosetta') && !person('rick');
    const ask = () => { s.openDialogue(person('linea').spot); flush(); const asked = s.storyChoice.isOpen; s.storyChoice.accept(); return asked; };
    out.asked = ask();
    out.riding = !!s.miniGame;
    out.greeters = s.children.getByName('cart-ride-ui')?.visible;
    // 조금 밀다가 그만두면 아무것도 세지 않고 수레가 집 앞으로 돌아온다.
    s.miniGame.pointer = 1; step(160); const moved = person('linea').x - linea.def.x;
    for (let i = 0; i < 900 && !s.miniGame.run.jolting; i++) step();
    out.braced = /-brace$/.test(linea.figure.frame.name) && s.miniGame.run.jolts > 0;
    for (let i = 0; i < 65 && s.miniGame.run.jolting; i++) step();
    out.settled = !/-brace$/.test(linea.figure.frame.name);
    s.miniGame.report(undefined); step(5);
    out.moved = moved > 20; out.quit = !s.miniGame && s.quests['linea-outing'].step === 3;
    out.back = Math.abs(person('linea').x - linea.def.x) < 1;
    out.seatReset = linea.figure.frame.name === 'cart-seat';
    // 끝까지 민다: 자갈길에서는 손을 떼어 늦춘다.
    ask(); const ride = s.miniGame, gold = s.inventory.gold;
    for (let i = 0; i < 4000 && s.miniGame && !s.dialogue.isOpen; i++) {
      ride.pointer = ride.run.onRough && ride.run.speed > 70 ? undefined : 1;
      step();
    }
    out.jolts = ride.run.jolts; out.praise = /한 번도/.test(s.dialogue.lines[0].text);
    flush(); step(5);
    out.over = !s.miniGame; out.step = s.quests['linea-outing'].step; out.gold = s.inventory.gold - gold;
    out.spot = s.interactables.some(i => i.id === 'story-outing-well');
    out.near = Math.hypot(s.player.x - person('linea').x, s.player.y - person('linea').y) < 220;
    inspect('story-outing-well'); out.after = s.quests['linea-outing'].step;
    out.gravelCleared = !s.children.getByName('outing-road-gravel');
    clear();
    return out;
  })()`, 100000);
  assert.deepEqual(result, {
    seat: 'cart-seat', seatArt: 'npc-linea-cart-seat', layers: true, gravel: [12, true], empty: true, asked: true, riding: true, greeters: true,
    moved: true, braced: true, settled: true, quit: true, back: true, seatReset: true,
    jolts: 0, praise: true, over: true, step: 4, gold: 200, spot: true, near: true, after: 5, gravelCleared: true,
  });
});

test('6장 메인 4: 횃불을 켜고 테온과 함께 두 무리를 쫓아내며, 바람에 꺼진 횃불을 다시 켠다', { timeout: 120000 }, async () => {
  await load('village-north&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const { NORTH_WALL_TRACE_X, TORCHES } = await import('/src/story/litNight.ts');
    const out = {};
    const beasts = () => s.enemies.filter(e => e.character.alive).map(e => e.kind).sort().join();
    const teons = () => [s.npcs.filter(n => n.def.id === 'teon' && !s.leavingNpcs.has(n)).length, s.companionId ?? '-'].join();
    const torchParts = part => TORCHES.map(p => s.children.list.find(obj => obj.x === p.x && obj.texture?.key === 'night-torch-' + part));
    const litTorches = () => torchParts('flame').map((flame, i) => flame.visible && torchParts('glow')[i].visible);
    const traces = () => ['wall-claw-marks', 'broken-pot', 'tipped-pot'].map(part =>
      s.children.list.find(obj => obj.texture?.key === 'night-' + part && obj.visible));
    await open('village-north', before('linea-outing', 0));
    out.beforeTraces = traces().some(Boolean);
    await open('village-north', before('lit-night', 0));
    out.traces = traces().every(Boolean);
    out.teonByTraces = Math.abs(person('teon').x - NORTH_WALL_TRACE_X) < 80;
    await open('village-north', before('lit-night', 4));
    out.day = [beasts(), teons()];
    const rickFrame = () => person('rick').figure.frame.name;
    const carried = new Set();
    for (let i = 0; i < 130 && person('rick').walking; i++) { step(); carried.add(rickFrame()); }
    out.oilWalk = ['rick-oil-step-a', 'rick-oil-mid', 'rick-oil-step-b'].every(frame => carried.has(frame));
    out.oilIdle = rickFrame();
    out.oilDelivered = !person('rick').walking && Math.hypot(person('rick').x - TORCHES[1].x, person('rick').y - TORCHES[1].y) < 105;
    out.stands = torchParts('stand').every(stand => stand?.type === 'Image' && stand.visible);
    out.torchLighting = [litTorches()];
    for (const n of [1, 2, 3]) {
      inspect('story-north-torch-' + n);
      out.torchLighting.push(litTorches());
    }
    out.torches = s.quests['lit-night'].step;
    out.ruan = !!person('ruan');
    await open('village-north', before('lit-night', 8), { x: TORCHES[0].x, y: TORCHES[0].y + 60 });
    s.player.invulnerableUntil = Infinity;
    out.night = [beasts(), teons()];
    out.rest = !!s.exitBlockReason(s.map.exits[0]);
    out.rickWatching = rickFrame();
    const hero = s.player;
    s.companion.placeAt(hero.x - 75, hero.y);
    const guardian = s.companions.intercept(s.now, { x: hero.x + 100, y: hero.y });
    out.intercept = [guardian === s.companion, guardian?.figure.frame.name];
    step(8);
    out.brace = guardian?.figure.frame.name;
    step(26);
    out.resumes = guardian?.figure.texture.key !== 'npc-teon-intercept';
    const flame = torchParts('flame')[0], firstFrame = flame.frame.name;
    step(7);
    out.flicker = flame.frame.name !== firstFrame;
    const chase = () => { for (const e of s.enemies.filter(e => e.character.alive)) { const died = e.character.hurt(1e6); s.resolveEnemyHit(e, died, 1, 0, 0); } step(3); };
    // 다섯 가운데 둘만 쫓아내고 맵을 다시 열면 셋만 남는다.
    for (const e of s.enemies.filter(e => e.character.alive).slice(0, 2)) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
    step(3); await open('village-north'); s.player.invulnerableUntil = Infinity;
    out.left = beasts();
    chase(); out.blown = [s.quests['lit-night'].step, beasts()];
    out.blownArt = torchParts('flame').map((flame, i) => [flame.visible, torchParts('glow')[i].visible]);
    out.rickChecksWick = rickFrame();
    inspect('story-north-torch-out'); step(3);
    out.second = [s.quests['lit-night'].step, beasts(), teons()];
    out.relit = litTorches();
    out.rickBackOnWatch = rickFrame();
    const rock = s.enemies.find(enemy => enemy.kind === 'rock-shell' && enemy.character.alive);
    const dust = rock.mobFx.rockArt;
    const firstBlock = rock.onShellBlocked(s.now, 1, 0);
    out.rockCounter = !firstBlock && rock.onShellBlocked(s.now + 10, 1, 0);
    const counterAt = rock.attackStartedAt + rock.windupMs;
    rock.drawMobFx(counterAt - 10);
    out.rockTelegraph = !dust.visible;
    out.rockFrames = [counterAt + 20, counterAt + rock.strikeMs, counterAt + rock.strikeMs + rock.stats.returnMs * .6].map(at => {
      rock.drawMobFx(at);
      return dust.visible ? dust.frame.name : null;
    });
    rock.drawMobFx(counterAt + rock.strikeMs + rock.stats.returnMs + 1);
    out.rockCleared = !dust.visible;
    chase(); step(3);
    out.calm = [s.quests['lit-night'].step, beasts(), teons()];
    clear();
    return out;
  })()`, 100000);
  const wave = kinds => kinds.sort().join();
  const L = 'iron-scale-lizard', R = 'rock-shell';
  assert.deepEqual(result, {
    day: ['', '1,-'], torches: 7, ruan: true, night: [wave([L, L, L, L, L]), '0,teon'], rest: true, left: wave([L, L, L]),
    beforeTraces: false, traces: true, teonByTraces: true,
    oilWalk: true, oilIdle: 'rick-oil-idle', oilDelivered: true, rickWatching: 'rick-torch-watch',
    rockCounter: true, rockTelegraph: true, rockFrames: ['wake','impact','settle'], rockCleared: true,
    rickChecksWick: 'rick-torch-check', rickBackOnWatch: 'rick-torch-watch',
    intercept: [true, 'side-step'], brace: 'side-brace', resumes: true,
    stands: true, torchLighting: [[false, false, false], [true, false, false], [true, true, false], [true, true, true]],
    flicker: true, blownArt: [[true, true], [false, false], [true, true]], relit: [true, true, true],
    blown: [9, ''], second: [10, wave([L, L, L, R, R]), '0,teon'], calm: [11, '', '1,-'],
  });
});

test('7장 메인 1: 베르넬이 수첩을 주고 북쪽 문으로 나가면 문이 열리고, 잠든 석상은 다가가야 깨어난다', { timeout: 120000 }, async () => {
  await load('village-north&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const out = {};
    const north = () => s.map.exits.find(e => e.to === 'north-ruins-outer');
    await open('village-north', before('lit-night', 0));
    out.closed = !!s.exitBlockReason(north());
    out.gateLeaf = s.children.list.some(o => o.texture?.key === 'ruins-village-gate' && o.visible);
    __saves.removeItem('untitled-rpg.notebook');
    await open('village-north', before('ruins-stele', 1));
    out.noNotebook = !s.monsterNotebook.owned;
    s.openDialogue(person('vernel').spot); flush(); step(2);
    out.step = s.quests['ruins-stele'].step;
    out.owned = s.monsterNotebook.owned;
    out.open = !s.exitBlockReason(north());
    for (let i = 0; i < 700 && person('vernel'); i++) step();
    out.left = !person('vernel');
    await open('north-ruins-outer');
    out.beside = !!person('vernel');
    const ground = s.children.list.filter(o => o.name === 'map-art-background');
    out.nativeGround = ground.length === 6 && ground.every(o => o.displayWidth === 1144 && o.displayHeight === 1144 && o.scaleX === 1 && o.scaleY === 1);
    out.ruinsArt = ['wall', 'side', 'cap', 'stele', 'relief', 'pulley'].every(id =>
      s.children.list.some(o => o.texture?.key === 'ruins-' + id));
    inspect('story-ruins-stele');
    const bats = s.enemies.filter(e => e.character.alive && s.storyFoes.isStory(e));
    out.bats = bats.map(e => e.kind).join();
    const bat = bats[0], dives = () => bat.character.sprite.image.frame.name.startsWith('dive-');
    out.batArt = bat.character.sprite.art === 'frost-bat';
    s.player.invulnerableUntil = Infinity;
    s.player.placeAt(bat.character.x, bat.character.y + 105);
    let sawDive = false, sawImpact = false;
    for (let i = 0; i < 145 && !sawImpact; i++) {
      step();
      sawDive ||= dives();
      sawImpact ||= !!bat.mobFx.batArt?.visible;
    }
    out.batAttack = [sawDive, sawImpact];
    await open('north-ruins-outer', before('ruins-stele', 5), { x: 1000, y: 1420 });
    s.player.invulnerableUntil = Infinity;
    const statue = s.enemies.find(e => s.storyFoes.isStory(e));
    step(60);
    out.asleep = statue.dormant;
    s.player.placeAt(statue.character.x + 120, statue.character.y + 40); step(33);
    out.wakeArt = statue.character.sprite.art === 'moss-statue' && statue.character.sprite.image.frame.name.startsWith('wake-');
    step(37);
    out.awake = !statue.dormant;
    out.met = s.monsterNotebook.pages.met.includes('moss-statue');
    clear(); __saves.removeItem('untitled-rpg.notebook');
    return out;
  })()`, 110000);
  assert.deepEqual(result, {
    closed: true, gateLeaf: true, noNotebook: true, step: 2, owned: true, open: true, left: true, beside: true,
    nativeGround: true, ruinsArt: true, bats: 'frost-bat,frost-bat,frost-bat,frost-bat', batArt: true, batAttack: [true, true],
    asleep: true, wakeArt: true, awake: true, met: true,
  });
});

test('7장 메인 2: 탁본을 지키면 쇠창살 문이 열리고, 모닥불 뒤에는 고대 광석을 캐 도란에게 가져간다', { timeout: 120000 }, async () => {
  await load('north-ruins-outer&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const out = {}, quest = () => s.quests['three-tablets'];
    await open('north-ruins-outer', before('three-tablets', 1), { x: 900, y: 1190 });
    const passes = () => s.walkArea.contains(1120, 1190), gate = () => s.walkArea.contains(2730, 1560);
    out.blocked = !passes();
    s.player.invulnerableUntil = Infinity;
    const beetle = s.enemies.find(e => s.storyFoes.isStory(e));
    const beetleSprite = beetle.character.sprite;
    beetleSprite.reactToShell(false);
    out.beetleArt = beetleSprite.art === 'ward-beetle' && beetleSprite.image.frame.name.startsWith('shell-guard-');
    s.resolveEnemyHit(beetle, beetle.character.hurt(1e6), 1, 0, 0); step(3);
    out.passed = [passes(), quest().step];
    await open('north-ruins-outer', before('three-tablets', 4), { x: 2500, y: 1150 });
    s.player.invulnerableUntil = Infinity; step(5);
    const rubbing = () => s.encounters.encounters.find(e => 'run' in e && e.quarry);
    out.started = !!rubbing().run;
    out.stay = s.exitBlockReason(s.map.exits[0]);
    // 적이 베르넬 곁에 닿아 있으면 손이 멈추고, 떼어 내면 다시 뜬다.
    const foe = s.enemies.find(e => e.character.alive), vernel = person('vernel');
    out.rubbingArt = [vernel.currentStoryAction];
    s.player.placeAt(3000, 1450); foe.character.placeAt(vernel.x - 40, vernel.y + 40); step(1);
    const held = rubbing().run.progress; step(10);
    out.paused = rubbing().run.paused && rubbing().run.progress === held;
    out.rubbingArt.push(vernel.currentStoryAction);
    for (let i = 0; i < 2600 && quest().step === 4; i++) {
      for (const e of s.enemies) if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
      step();
    }
    out.rubbed = quest().step;
    out.rubbingArt.push(person('vernel').currentStoryAction);
    out.shut = !gate();
    s.openDialogue(s.interactables.find(i => i.id === 'story-ruins-tablet-3'));
    out.tabletArt = s.dialogue.illustration.visible && s.dialogue.illustration.texture.key;
    flush();
    out.gateArt = [s.children.list.some(o => o.texture?.key === 'ruins-gate')];
    inspect('story-ruins-pulley'); step(3);
    out.gateArt.push(s.children.list.some(o => o.texture?.key === 'ruins-gate-up'));
    out.gate = [gate(), quest().step];
    const after = { ...before('inner-sound', 0), 'new-forging': { status: 'active', count: 0, step: 0 } };
    await open('north-ruins-outer', after);
    out.fire = s.interactables.some(i => i.id === 'rest-ruins');
    const ores = () => s.children.list.filter(o => o.texture?.key === 'ruins-ore' && o.visible).length;
    out.ores = [ores()];
    for (const n of [1, 2, 3]) { inspect('story-ancient-ore-' + n); step(2); out.ores.push(ores()); }
    await open('in-smithy');
    s.openDialogue(person('doran').spot); flush(); step(2);
    out.forged = [s.quests['new-forging'].status, !!s.character.gear.bag['ruins-iron-ring'] || Object.values(s.character.gear.equipped).includes('ruins-iron-ring')];
    clear();
    return out;
  })()`, 110000);
  assert.deepEqual(result, {
    blocked: true, beetleArt: true, passed: [true, 2], started: true, stay: '베르넬을 두고 갈 수는 없어', paused: true,
    rubbed: 5, rubbingArt: ['rubbing', 'rubbing-pause', 'rubbing-finish'], shut: true, tabletArt: 'ruins-tablet-2', gateArt: [true, true], gate: [true, 7],
    fire: true, ores: [3, 2, 1, 0], forged: ['done', true],
  });
});

test('7장 메인 3: 석상을 석판 그림대로 돌리면 문지기가 깨어나고, 물리치면 돌문이 열리며 7장이 끝난다', { timeout: 120000 }, async () => {
  await load('north-ruins-outer&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const out = {}, quest = () => s.quests['inner-sound'];
    await open('north-ruins-outer', before('inner-sound', 1), { x: 1716, y: 720 });
    s.player.invulnerableUntil = Infinity;
    const turn = (statue, gaze) => {
      s.openDialogue(s.interactables.find(i => i.id === 'story-door-statue-' + statue));
      out.title ??= [s.storyChoice.title.text, s.storyChoice.picks.map(p => p.label).join()];
      s.storyChoice.choose(gaze); flush(); step();
    };
    turn(0, 0); turn(1, 0); turn(2, 0); out.wrong = quest().step;
    turn(0, 2); out.half = quest().step; turn(2, 1); step(2);
    out.right = quest().step; step(60);
    const hasTexture = key => s.children.list.some(o => o.texture?.key === key);
    out.turned = ['0-back', '1-left', '2-right'].every(id => hasTexture('ruins-statue-' + id));
    out.doorArt = [hasTexture('ruins-door')];
    const guards = () => s.enemies.filter(e => e.character.alive && s.storyFoes.isStory(e));
    out.guards = [guards().map(e => e.kind).sort().join(), guards().every(e => !e.dormant)];
    for (const e of guards()) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
    step(3); out.cleared = quest().step;
    out.doorArt.push(hasTexture('ruins-door-open'));
    inspect('story-open-door'); inspect('story-beyond-door'); step(2);
    s.openDialogue(person('vernel').spot); flush(); step(2);
    out.done = quest().status;
    // 수첩: 이미 이긴 마물은 채워져 있고, 창이 열려 있는 동안 게임은 멈춘다.
    s.openPause(); step();
    out.button = s.pauseMenu.notebookButton.visible;
    s.pauseMenu.openNotebook(); const now = s.now; step(10);
    out.frozen = s.menuOpen() && s.now === now;
    const book = s.panels.notebook.get();
    out.first = [book.region.text, book.name.text, book.note.visible];
    book.turn(4); out.last = [book.region.text, book.pageLabel.text];
    book.close(); out.closed = !s.menuOpen();
    clear(); __saves.removeItem('untitled-rpg.notebook');
    return out;
  })()`, 110000);
  assert.deepEqual(result, {
    title: ['등불을 든 석상', '우물 쪽,산길 쪽,돌문 쪽'], wrong: 1, half: 1, right: 2, turned: true, doorArt: [true, true], guards: ['moss-statue,moss-statue,ward-beetle', true], cleared: 3,
    done: 'done', button: true, frozen: true, first: ['로웬 둘레', '슬라임', true], last: ['북쪽 유적', '5 / 7'], closed: true,
  });
});

/** 8장 성소의 퍼즐을 대화 단추로 다루는 손 */
const SANCTUM_HANDS = `
    const M = 'north-ruins-sanctum';
    // 퍼즐이 내놓는 자리는 그때그때 바뀌어 맵의 살펴보는 자리 목록에는 없다.
    const live = id => s.stages.liveSpots.find(i => i.id === id);
    const take = id => { s.openDialogue(live(id)); flush(); };
    /** 그 자리에 서서 단추를 누른다. 무엇을 눌렀는지 단추 이름을 돌려준다 */
    const press = (x, y) => {
      s.player.placeAt(x, y); step(2);
      const label = s.attackButton.text.text;
      s.talkPressed = () => true; step(); delete s.talkPressed;
      return label;
    };
    const look = dir => Object.defineProperty(s.player.sprite, 'lookDirection', { get: () => dir, configurable: true });
`;

test('8장 메인 1: 상자를 밀고 석상을 꾀어 새김돌을 꺼내고, 불을 옮겨 석등을 켠 뒤, 네 홈의 문을 손바닥으로 연다', { timeout: 120000 }, async () => {
  await load('north-ruins-outer&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}${SANCTUM_HANDS}
    const { WEIGHT_ROOM: W, WeightRoom } = await import('/src/story/weightRoom.ts');
    const { FIRE_ROOM: F } = await import('/src/story/fireRoom.ts');
    const out = {}, quest = () => s.quests['sleeping-sanctum'];
    const art = key => s.children.list.filter(o => o.texture?.key === 'sanctum-' + key && o.visible);
    await open('north-ruins-outer', before('sleeping-sanctum', 0));
    out.door = live('ruins-stone-door')?.enter?.to;
    await open(M);
    s.player.invulnerableUntil = Infinity;
    inspect('story-stair-marks'); inspect('story-sanctum-mural'); step(2);
    out.start = quest().step;
    // 무게의 방: 규칙으로 찾은 길대로 상자를 민다.
    const sides = [[-80, 0], [80, 0], [0, -56], [0, 56]], key = p => p.x + ',' + p.y;
    const queue = [[{ ...W.box }, []]], seen = new Set([key(W.box)]);
    let route;
    while (queue.length && !route) {
      const [at, path] = queue.shift();
      for (const side of sides) {
        const room = new WeightRoom(); Object.assign(room.box, at);
        if (room.push({ x: at.x + side[0], y: at.y + side[1] }) === 'stuck' || seen.has(key(room.box))) continue;
        seen.add(key(room.box)); const next = [...path, side];
        if (room.boxSeated) { route = next; break; }
        queue.push([{ ...room.box }, next]);
      }
    }
    const box = () => live('sanctum-box');
    out.push = new Set();
    for (const [dx, dy] of route) { const b = box(); out.push.add(press(b.x + dx, b.y + dy)); step(12); }
    out.push = [...out.push].join(); flush(); step(2);
    out.seated = !box();
    out.plateArt = [art('plate-up').length, art('plate-down').length];
    // 등을 돌리면 다가오고, 발판 위에서 바라보면 잠든다.
    s.player.placeAt(W.statuePlate.x + 100, W.statuePlate.y + 70); look('right');
    let seat = 0;
    for (; seat < 700; seat++) {
      const near = s.children.list.some(o => o !== s.player && o.anims && Math.hypot(o.x - W.statuePlate.x, (o.y - W.statuePlate.y) * 1.6) < 45);
      if (near) look('left');
      step(); if (s.dialogue.isOpen) break;
    }
    out.lured = seat < 700; flush(); step(2);
    take('story-eye-stone'); step(2); out.eye = quest().step;
    out.plateArt.push(art('plate-down').length);
    // 불의 방: 화로에서 불을 얻어 석등 셋을 켠다. 바람을 맞으면 꺼진다.
    out.fire = [press(F.brazier.x, F.brazier.y + 60)];
    step(3); out.torchArt = art('torch').length === 1;
    s.player.placeAt(2650, 2100); step(300);
    out.blown = press(F.brazier.x, F.brazier.y + 60);
    for (const lamp of F.lamps) {
      let name = press(lamp.x, lamp.y + 50);
      for (let i = 0; i < 8 && name !== '불 켜기'; i++) { press(F.brazier.x, F.brazier.y + 60); name = press(lamp.x, lamp.y + 50); }
      out.fire.push(name); flush();
    }
    step(4); flush();
    out.lampArt = [art('lamp').length, art('lamp-lit').length];
    take('story-lantern-stone'); step(4); out.lantern = quest().step;
    const foes = () => s.enemies.filter(e => e.character.alive && s.storyFoes.isStory(e));
    s.player.placeAt(1716, 2300); step(4);
    out.foes = foes().length;
    for (const e of foes()) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
    step(3); out.cleared = quest().step;
    // 네 홈의 문
    const { DOOR_SOCKETS, RUNE_STONES } = await import('/src/story/fourSockets.ts');
    const spots = s.interactables.filter(i => i.id.includes('socket')).sort((a, b) => a.x - b.x);
    out.sockets = spots.length;
    const choose = (index, label) => {
      s.openDialogue(spots[index]);
      s.storyChoice.choose(s.storyChoice.picks.findIndex(p => p.label === label)); flush(); step(2);
    };
    out.shut = !s.walkArea.contains(1716, 1760);
    out.doorArt = [art('door-closed').length];
    out.clues = [0,1,2,3].every(i => art('socket-' + i).length === 1);
    choose(3, '손바닥을 댄다'); choose(0, '눈이 새겨진 돌'); out.wrong = quest().step;
    DOOR_SOCKETS.forEach((d, i) => { if (d.answer) choose(i, RUNE_STONES.find(r => r.id === d.answer).label); });
    choose(3, '손바닥을 댄다'); step(3);
    out.opened = [quest().step, s.walkArea.contains(1716, 1760)];
    out.doorArt.push(art('door-open').length);
    out.fitted = ['well','lantern','eye'].every(key => art('rune-' + key).some(i => i.y < 1800));
    inspect('story-lantern-hall'); step(400);
    s.openDialogue(person('vernel').spot); flush(); step(2);
    out.done = quest().status;
    clear();
    return out;
  })()`, 110000);
  assert.deepEqual(result, {
    door: 'north-ruins-sanctum', start: 2, push: '밀기', seated: true, lured: true, eye: 3, fire: ['불 옮기기', '불 켜기', '불 켜기', '불 켜기'], blown: '불 옮기기',
    lantern: 4, foes: 3, cleared: 5, sockets: 4, shut: true, wrong: 5, opened: [6, true], done: 'done',
    plateArt: [1, 1, 2], torchArt: true, lampArt: [0, 3], doorArt: [1, 1], clues: true, fitted: true,
  });
});

test('8장 메인 2: 파수꾼은 기둥을 들이받으면 가슴이 열리고, 마지막 버티기를 견디면 무릎을 꿇는다. 노기사가 이름을 말한다', { timeout: 120000 }, async () => {
  await load('north-ruins-outer&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}${SANCTUM_HANDS}
    const out = {}, quest = () => s.quests['thousand-years'];
    await open(M, before('thousand-years', 0), { x: 1716, y: 1010 });
    s.player.invulnerableUntil = Infinity;
    const hasPose = name => {
      const bossSprite = s.boss?.character.sprite;
      return [bossSprite, ...s.children.list].some(o => o?.kind === 'pillar-warden'
        && o.visible && o.alpha > 0 && o.image.frame.name.startsWith(name));
    };
    step(60); out.quiet = !s.boss;
    out.dormantArt = hasPose('warden-dormant');
    inspect('story-sanctum-pillar'); s.player.placeAt(1716, 820);
    for (let i = 0; i < 500 && !s.boss; i++) step();
    const boss = s.boss, skills = boss.skillsOf('pillar-warden');
    const { standFloor } = await import('/src/combat/pillarWarden.ts');
    out.boss = [boss.kind, boss.character.hpFloor === standFloor(boss.character.maxHp), s.arenaClosed ?? !!s.arena];
    // 기둥이 솟으면 남아서 길을 막는다.
    out.wardenArt = boss.character.sprite.art === 'pillar-warden';
    out.wakeArt = hasPose('warden-wake'); out.raiseArt = false;
    for (let i = 0; i < 600 && !skills.pillars.length; i++) {
      step(); out.wakeArt ||= hasPose('warden-wake'); out.raiseArt ||= hasPose('warden-raise');
    }
    const [p] = skills.pillars; s.player.placeAt(p.x + 6, p.y + 2); step(1);
    out.blocks = Math.hypot((s.player.x - p.x) / 46, (s.player.y - p.y) / 24) > 0.99;
    // 멀리서 기둥으로 달려들게 한다.
    for (let i = 0; i < 400 && boss.state === 'skill'; i++) step();
    skills.pillars.splice(0); boss.character.placeAt(1250, 690); skills.pillars.push({ x: 1600, y: 690, cracked: false }); s.player.placeAt(1760, 690);
    skills.begin({ skill: 'ram', step: 'windup', at: s.now, strike: 0, ran: 0 }, 510, 0);
    const closed = boss.damageTakenScale;
    const effect = (name, frame) => s.children.list.some(o => o.name === 'warden-' + name &&
      o.visible && o.texture?.key === 'pillar-warden-effects' && (!frame || o.frame.name === frame));
    const prop = key => s.children.list.some(o => o.visible && o.texture?.key === 'sanctum-' + key);
    out.pillarEffect = effect('pillar', 'pillar');
    out.ramArt = false;
    out.ramWake = false;
    for (let i = 0; i < 200 && !skills.opened; i++) {
      step();
      out.ramArt ||= hasPose('warden-ram');
      out.ramWake ||= effect('ram-wake', 'wake');
    }
    step(); out.openArt = hasPose('warden-open');
    out.impactArt = ['collision', 'crumble'].every(frame => effect('impact', frame));
    out.chestLight = effect('chest-light', 'chest');
    out.opened = [skills.opened, skills.pillars.length, boss.damageTakenScale > closed];
    // 칼로는 5분의 1 아래로 깎이지 않는다. 기둥 여섯이 하나씩 다 무너질 때까지 버티면 물러난다.
    boss.character.hurt(1e7); step(2);
    out.held = [!!s.boss, boss.character.hp === boss.character.hpFloor];
    for (let i = 0; i < 900 && !skills.standing; i++) step();
    out.six = skills.pillars.length;
    const beats = [], hps = new Set();
    for (let i = 0; i < 4000 && s.boss; i++) {
      step();
      const now = skills.casting?.skill;
      if (now && now !== beats.at(-1)) beats.push(now);
      if (s.boss) hps.add(boss.character.hp);
    }
    out.stand = [beats.filter(k => k !== 'stand').join(' '), hps.size];
    out.end = [quest().step, !s.boss]; step(120); out.free = !s.arenaClosed;
    for (let i = 0; i < 800 && !hasPose('warden-kneel'); i++) step();
    out.kneelArt = hasPose('warden-kneel');
    out.coreArt = [prop('pillar-core')];
    s.openDialogue(s.interactables.find(i => i.id === 'story-kneeling-warden'));
    let coreAppeared = false;
    while (s.dialogue.isOpen) {
      coreAppeared ||= prop('pillar-core');
      s.dialogue.advance();
    }
    out.coreArt.push(coreAppeared);
    step(2);
    out.coreArt.push(prop('pillar-core'));
    out.core = s.inventory.items['pillar-core'];
    s.openDialogue(s.interactables.find(i => i.id === 'story-old-knight'));
    const seen = new Set();
    for (let i = 0; i < 80 && s.dialogue.isOpen; i++) {
      for (const pose of ['asleep', 'awake', 'settled']) if (prop('orwen-' + pose)) seen.add(pose);
      s.dialogue.advance();
    }
    out.orwen = [...seen];
    out.roomArt = ['wall', 'wall-side', 'wall-cap', 'blank-door'].every(prop);
    step(2); inspect('story-deep-door'); step(2); out.step = quest().step;
    s.openDialogue(person('vernel').spot); flush(); step(2); out.done = quest().status;
    clear(); __saves.removeItem('untitled-rpg.notebook');
    return out;
  })()`, 110000);
  assert.deepEqual(result, {
    quiet: true, boss: ['pillar-warden', true, true], held: [true, true], six: 6, stand: ['ram quake ram quake ram quake', 6], blocks: true, opened: [true, 0, true], end: [2, true], free: true, core: 1, orwen: ['asleep', 'awake', 'settled'], step: 5, done: 'done',
    pillarEffect: true, ramWake: true, impactArt: true, chestLight: true, coreArt: [false, true, false], roomArt: true,
    dormantArt: true, wardenArt: true, wakeArt: true, raiseArt: true, ramArt: true, openArt: true, kneelArt: true,
  });
});

test('8장 메인 3: 리네아의 등불에 불을 옮겨 빈자리에 놓고, 우물물을 두고 오면 8장이 끝난다', { timeout: 120000 }, async () => {
  await load('north-ruins-outer&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}${SANCTUM_HANDS}
    const { FIRE_ROOM: F } = await import('/src/story/fireRoom.ts');
    const out = {}, quest = () => s.quests['one-lantern'];
    await open(M, before('one-lantern', 3));
    out.early = !!live('story-last-lantern');
    out.light = press(F.brazier.x, F.brazier.y + 60); step(2);
    out.spot = !!live('story-last-lantern');
    s.player.placeAt(1600, 1400); take('story-last-lantern'); step(2);
    const cup = key => s.children.list.some(o => o.visible && o.texture?.key === 'sanctum-' + key);
    out.cup = [cup('cup')];
    inspect('story-knight-cup'); step(2);
    out.cup.push(cup('cup-filled'));
    inspect('story-warden-hands'); step(2);
    out.step = quest().step;
    await open('north-ruins-outer');
    s.openDialogue(person('vernel').spot); flush(); step(2);
    out.done = quest().status;
    clear();
    return out;
  })()`, 110000);
  assert.deepEqual(result, { early: false, light: '불 옮기기', spot: true, cup: [true, true], step: 6, done: 'done' });
});

test('8장 서브 「두 번째 벼림」: 도란의 풀무를 밟으면 칼이 무기 2단계로 오르고, 불을 꺼뜨리면 처음부터 다시 밟는다', { timeout: 120000 }, async () => {
  await load('in-smithy&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const out = {}, quest = () => s.quests['second-forging'];
    // 도란의 다른 서브는 모두 마쳤다.
    const seed = before('one-lantern', 0);
    for (const q of QUESTS) if (!q.main && q.giver === 'doran' && q.id !== 'second-forging') seed[q.id] = { status: 'done', count: 1, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    await open('in-smithy', seed);
    s.economy?.setGear?.({ ...s.character.gear, rank: { ...s.character.gear.rank, weapon: 1 } });
    s.openDialogue(person('doran').spot); flush();
    out.offer = s.storyChoice.summary?.text?.includes('2단계 승급');
    s.storyChoice.accept(); flush(); step(2);
    if (!s.storyChoice.isOpen) { s.openDialogue(person('doran').spot); flush(); step(); }
    out.title = s.storyChoice.title.text;
    s.storyChoice.accept(); step(2);
    const game = s.miniGame;
    const now = s.now;
    const flame = s.children.getByName('forge-flame');
    const initialHeat = game.run.heat;
    out.fireStates = [0.2, 0.54, 0.97].map(heat => { game.run.heat = heat; game.draw(); return flame.frame.name.split('-')[0]; });
    game.run.heat = initialHeat;
    for (let i = 0; i < 60; i++) game.update(50, { held: false, pressed: false, move: { x: 0, y: 0 } });
    out.out = game.run.outs > 0;
    const sparks = new Set();
    let strikeWithSparks = false;
    for (let i = 0; i < 3000 && s.miniGame; i++) {
      const r = game.run;
      game.update(20, { held: r.heat < (r.wanted.from + r.wanted.to) / 2, pressed: false, move: { x: 0, y: 0 } });
      const burst = s.children.getByName('hammer-start');
      if (burst?.visible) {
        sparks.add(burst.frame.name);
        strikeWithSparks ||= person('doran').figure.frame.name === 'forge-strike';
      }
    }
    out.sparks = [...sparks];
    out.strikeWithSparks = strikeWithSparks;
    out.cleaned = !s.children.getByName('forge-flame') && !s.children.getByName('hammer-start');
    out.played = [quest().step, !s.miniGame, s.now === now];
    s.openDialogue(person('doran').spot); flush(); step(2);
    out.done = [quest().status, s.character.gear.rank.weapon];
    clear();
    return out;
  })()`, 110000);
  assert.deepEqual(result, { offer: true, title: '풀무 밟기', out: true, fireStates: ['low', 'steady', 'high'], sparks: ['hammer-start', 'hammer-burst', 'hammer-fade'],
    strikeWithSparks: true, cleaned: true, played: [1, true, true], done: ['done', 2] });
});

test('6장 서브: 루안과 겨루면 정면의 평범한 칼은 흘려 내고, 져도 다시 걸 수 있으며, 이기면 손목끈을 받는다', { timeout: 120000 }, async () => {
  await load('village&companion=none');
  const result = await evaluate(`(async () => {${CHAPTER_SIX_SETUP}
    const out = {};
    const quests = { ...before('lit-night', 0) };
    quests['lit-night'] = { status: 'done', count: 1, step: 12 };
    quests['returned-sword'] = { status: 'active', count: 0, step: 1 };
    await open('village', quests);
    const home = { x: person('ruan').x, y: person('ruan').y };
    const challenge = () => {
      s.player.placeAt(home.x + 90, home.y + 110);
      s.openDialogue(person('ruan').spot); flush();
      const asked = s.storyChoice.isOpen; s.storyChoice.accept();
      for (let i = 0; i < 400 && !s.boss; i++) step();
      return asked && s.boss?.midBoss === 'ruan-duel';
    };
    const settle = () => { for (let i = 0; i < 400 && (s.opening || s.dialogue.isOpen || s.boss); i++) { flush(); step(2); } };
    // 첫 판: 진다. 쓰러지지 않고, 퀘스트도 그대로다.
    out.first = challenge();
    out.hidden = !person('ruan').visible;
    out.clear = !s.npcs.some(n => n.visible && n.alpha > 0.5 && n.isFighter && Math.hypot((n.x - s.arena.x) / s.arena.rx, (n.y - s.arena.y) / s.arena.ry) < 1);
    s.player.hurt(1e6); out.alive = s.player.alive && s.player.hp > 0;
    step(3); settle();
    out.lost = [s.quests['returned-sword'].step, !!s.boss, person('ruan').visible];
    out.home = Math.hypot(person('ruan').x - home.x, person('ruan').y - home.y) < 10;
    // 둘째 판: 겨눈 루안의 정면은 흘려 내고, 등 뒤나 꿰뚫는 칼은 맞는다.
    out.again = challenge();
    const ruan = s.boss, c = ruan.character; s.player.invulnerableUntil = Infinity;
    for (let i = 0; i < 300 && ruan.state !== 'chase' && ruan.state !== 'footwork'; i++) step();
    const f = ruan.facing, side = k => { s.player.placeAt(c.x + f.x * 90 * k, c.y + f.y * 90 * k); };
    const clash = ruan.steelFx.catchArt;
    const hitX = c.x + 16, hitY = c.y - 84;
    side(1);
    out.pierce = s.shellBlocked(ruan, true, hitX, hitY);
    out.noPierceFx = !clash.visible;
    out.front = s.shellBlocked(ruan, false, hitX, hitY);
    out.clash = [clash.visible, clash.frame.name, clash.x === hitX && clash.y === hitY];
    const sprite = c.sprite;
    out.deflectArt = sprite.image.frame.name.startsWith('ruan-duel-') && sprite.image.frame.name.endsWith('-5');
    ruan.skillsOf('ruan-duel').draw(s.now + 90);
    out.clashFade = clash.frame.name;
    ruan.skillsOf('ruan-duel').draw(s.now + 200);
    side(-1); out.behind = s.shellBlocked(ruan, false, c.x, c.y);
    out.noRearFx = !clash.visible;
    const { RUAN_DUEL_MOVES } = await import('/src/combat/bossMoves.ts');
    const slow = RUAN_DUEL_MOVES.strings[0].at(-1);
    ruan.bossString = [slow]; ruan.comboIndex = 0;
    sprite.setMovement(0, -1);
    const pose = (strike, elapsed) => {
      ruan.showStrikePose(sprite, strike, elapsed, strike.windupMs, strike.strikeMs, 400);
      return sprite.image.frame.name;
    };
    const phase = [0, slow.windupMs * .75, slow.windupMs, slow.windupMs + slow.strikeMs];
    out.attackArt = phase.map(ms => pose(slow, ms));
    const rush = RUAN_DUEL_MOVES.phaseTwoStrings.at(-1).at(-1);
    out.drawArt = [rush.windupMs, rush.windupMs + rush.strikeMs].map(ms => pose(rush, ms));
    const sweep = RUAN_DUEL_MOVES.punish.strike;
    ruan.beginBossString(s.now, [sweep], 0, -1);
    out.sweepArt = pose(sweep, sweep.windupMs);
    const trail = ruan.strikeFx.attackTrail;
    const strikeAt = s.now + ruan.windupMs;
    ruan.drawStrikeFx(strikeAt - 30);
    out.sweepTelegraphOnly = trail.texture.key === 'ruan-sweep-art' && !trail.visible;
    out.sweepFrames = [strikeAt + 20, strikeAt + sweep.strikeMs, strikeAt + sweep.strikeMs + ruan.stats.returnMs * .7].map(at => {
      ruan.drawStrikeFx(at);
      return trail.visible ? trail.frame.name : null;
    });
    ruan.drawStrikeFx(strikeAt + sweep.strikeMs + ruan.stats.returnMs + 1);
    out.sweepCleared = !trail.visible;
    sprite.endStrike();
    ruan.bossString = undefined;
    c.hurt(1e6); out.standing = c.alive;
    step(3); settle();
    out.won = [s.quests['returned-sword'].step, !!s.boss, person('ruan').visible];
    s.openDialogue(person('ruan').spot); flush(); step(3);
    out.done = s.quests['returned-sword'].status;
    out.cord = s.character.gear.owned?.includes('mentor-wrist-cord') ?? JSON.stringify(s.character.gear).includes('mentor-wrist-cord');
    out.icon = s.textures.exists('icon:items/mentor-wrist-cord');
    clear();
    return out;
  })()`, 100000);
  assert.deepEqual(result, {
    first: true, hidden: true, clear: true, alive: true, lost: [1, false, true], home: true, again: true,
    front: true, pierce: false, behind: false, deflectArt: true, noPierceFx: true, noRearFx: true,
    clash: [true, 'blade-catch', true], clashFade: 'blade-sparks',
    attackArt: ['ruan-duel-up-0', 'ruan-duel-up-1', 'ruan-duel-up-2', 'ruan-duel-up-3'], sweepArt: 'ruan-duel-up-4',
    drawArt: ['ruan-draw-up-0', 'ruan-draw-up-1'], sweepTelegraphOnly: true, sweepFrames: ['sweep-start', 'sweep-crest', 'sweep-release'], sweepCleared: true,
    standing: true, won: [2, false, true], done: 'done', cord: true, icon: true,
  });
});

test('하얀 샘 성읍: 전용 여관 숙박, 관청 접수실, 용품점 상점과 갈림길 안내', { timeout: 150000 }, async () => {
  await load('white-spring-town&companion=none');
  const result = await evaluate(`(async () => {
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const saveGate = (status, step) => __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: { 'lily-gate': { status, count: 1, step } } }));
    const ready = map => s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling;
    const waitForMap = async map => {
      g.step(t += 16, 16);
      for (let i = 0; i < 300; i++) {
        s = g.scene.getScene('game');
        if (ready(map)) return;
        await new Promise(r => setTimeout(r, 10)); g.step(t += 16, 16);
      }
      throw Error('맵 재시작 시간 초과: ' + map);
    };
    const restart = async map => { s.scene.restart({ map }); await waitForMap(map); };
    const enter = async (id, map) => {
      const door = s.interactables.find(spot => spot.id === id);
      s.player.placeAt(door.x, door.y);
      s.enterDoor(door);
      await waitForMap(map);
    };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    saveGate('active', 3);
    await restart('white-spring-town');
    const callouts = [];
    s.hud.showCallout = text => callouts.push(text);
    s.enterDoor(s.interactables.find(i => i.id === 'door-white-spring-town-hall'));
    const hallLocked = !s.traveling && callouts.some(c => c.includes('관청'));
    saveGate('done', 5);
    await restart('white-spring-town');
    const town = s.npcs.map(n => n.def.id).sort();
    const outfitter = s.npcs.find(n => n.def.id === 'white-spring-outfitter').spot;
    s.openDialogue(outfitter); flush();
    if (s.storyChoice.isOpen) s.storyChoice.choose(0);
    const itemShop = s.itemPanel.isOpen; s.itemPanel.close();
    s.openDialogue(outfitter); flush();
    if (s.storyChoice.isOpen) s.storyChoice.choose(1);
    const gearShop = s.characterPanel.isOpen && s.characterPanel.shop === 'white-spring'; s.characterPanel.close();
    await enter('door-white-spring-town-hall', 'in-white-spring-town-hall');
    const hall = {
      floor: s.children.getByName('map-art-background').texture.key,
      counter: s.children.getByName('village-prop-white-spring-reception-counter').texture.key,
      spots: s.interactables.filter(spot => spot.inspect).map(spot => spot.id),
    };
    await enter('exit-white-spring-town-hall', 'white-spring-town');
    await enter('door-white-spring-inn', 'in-white-spring-inn');
    const inn = { map: s.mapId, floor: s.children.getByName('map-art-background').texture.key, people: s.npcs.map(n => n.def.id) };
    s.openDialogue(s.npcs[0].spot); flush();
    if (s.storyChoice?.isOpen) s.storyChoice.cancel();
    let rested = false;
    s.playRestStage('white-spring-inn', {}, () => { rested = true; });
    const bedroom = s.children.getByName('rest-bedroom-shot');
    const sleep = [bedroom?.getByName('rest-bedroom')?.texture.key, bedroom?.getByName('rest-hero-pose')?.frame.name];
    for (let i = 0; i < 240 && !rested; i++) g.headlessStep(t += 16, 16);
    await enter('exit-white-spring-inn', 'white-spring-town');
    await restart('white-spring-fork');
    const forkCallouts = [];
    s.hud.showCallout = text => forkCallouts.push(text);
    s.player.placeAt(1700, 1300); g.step(t += 16, 16);
    s.player.placeAt(3200, 300); g.step(t += 16, 16); g.step(t += 16, 16);
    __saves.removeItem('untitled-rpg.quests');
    __saves.removeItem('untitled-rpg.rest');
    return { town, itemShop, gearShop, hallLocked, hall, inn, sleep, rested, fork: forkCallouts };
  })()`, 120000);
  assert.deepEqual(result.town, ['hospice-gatekeeper', 'lily-priest', 'white-spring-outfitter']);
  assert.equal(result.itemShop, true);
  assert.equal(result.gearShop, true);
  assert.equal(result.hallLocked, true);
  assert.deepEqual(result.hall, { floor: 'map-art-in-white-spring-town-hall', counter: 'white-spring-reception-counter',
    spots: ['hall-reception', 'hall-notice-board', 'hall-arrival-register'] });
  assert.deepEqual(result.inn, { map: 'in-white-spring-inn', floor: 'map-art-in-white-spring-inn', people: ['white-spring-innkeeper'] });
  assert.deepEqual(result.sleep, ['rest-white-spring-bedroom', 'asleep']);
  assert.equal(result.rested, true);
  assert.ok(result.fork.some(c => c.includes('북동쪽 길')), JSON.stringify(result.fork));
});

test('맵을 옮기면 두 맵 전의 그림을 지우고, 실내는 그 권역 사람의 그림만 부른다', async () => {
  await load('ferry-village');
  const result = await evaluate(`(async () => {
    const g = window.__game;
    let t = performance.now();
    // 나루에서 부른 그림 가운데 지금 남은 것의 수
    const ferryArt = g.textures.getTextureKeys().filter(key => key.startsWith('ferry-'));
    const left = () => ferryArt.filter(key => g.textures.exists(key)).length;
    const visit = async map => {
      g.scene.getScene('game').scene.restart({ map });
      const deadline = performance.now() + 30000;
      while (performance.now() < deadline) {
        g.step(t += 16, 16);
        const s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling) break;
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      const broken = [];
      const walk = o => { if (o.texture?.key === '__MISSING') broken.push(o.name || o.type); o.list?.forEach(walk); };
      g.scene.getScene('game').children.list.forEach(walk);
      return { ferry: left(), broken };
    };
    const has = key => g.textures.exists(key);
    const start = left();
    const next = await visit('white-spring-town');
    const inn = await visit('in-white-spring-inn');
    const rooms = { innkeeper: has('portrait-white-spring-innkeeper'), rowen: g.textures.getTextureKeys().filter(key => key.startsWith('npc-herman')) };
    const back = await visit('ferry-village');
    return { start, next, inn, rooms, back };
  })()`, 120000);
  assert.ok(result.start > 0);
  assert.equal(result.next.ferry, result.start, '바로 앞 맵의 그림은 남긴다');
  assert.ok(result.inn.ferry < result.start, `두 맵 전의 그림을 지운다: ${result.inn.ferry}/${result.start}`);
  assert.deepEqual(result.rooms, { innkeeper: true, rowen: [] });
  assert.equal(result.back.ferry, result.start, '되돌아가면 다시 부른다');
  assert.deepEqual([result.next.broken, result.inn.broken, result.back.broken], [[], [], []]);
});

test('전투 글자는 글과 색이 함께 바뀌어도 한 번만, 그것도 한 프레임에 하나씩 그린다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), hud = s.hud, g = window.__game;
    const proto = Object.getPrototypeOf(hud.hpText), update = proto.updateText;
    let t = performance.now();
    const drawn = [];
    proto.updateText = function () { drawn.push(this); return update.apply(this, arguments); };
    const count = act => { drawn.length = 0; act(); return drawn.length; };
    const step = () => g.step(t += 16, 16);
    for (let i = 0; i < 5; i++) step();
    try {
      const absorb = { name: '흡수', tier: 2, maxTier: 7, damageScale: 1, color: 0xffffff, textColor: '#abcdef' };
      // 패링 한 번에 바뀌는 것들을 한꺼번에 부른다.
      const atOnce = count(() => {
        hud.showParryFeedback({ title: '시험 패링', accent: 0xffffff, titleColor: '#123456', chips: [{ label: '태세 -1', color: '#ffffff' }] });
        hud.setAbsorb(absorb);
        hud.setCombo(7);
        s.progressEffects.showPopup(100, 100, '테스트', '#123456');
      });
      const perFrame = [];
      for (let i = 0; i < 8; i++) perFrame.push(count(step));
      const shown = hud.parryBanner.visible && hud.parryTitle.text === '시험 패링' && hud.absorbBadge.visible
        && hud.absorbLabel.text.startsWith('흡수') && hud.comboText.visible && hud.comboText.text === '7 연격';
      const again = count(() => { hud.setAbsorb(absorb); hud.setAbsorb(undefined); step(); });
      // 글자를 그리기 전에 맵이 바뀌어도 사라진 글자를 건드리지 않는다.
      hud.setAbsorb({ ...absorb, tier: 3, name: '이전 맵' });
      const old = hud.absorbLabel;
      s.scene.restart();
      for (let i = 0; i < 5; i++) step();
      return { atOnce, most: Math.max(...perFrame), total: perFrame.reduce((a, b) => a + b, 0), shown, again, stale: !!old.active || old.text === '이전 맵' };
    } finally { proto.updateText = update; }
  })()`);
  assert.deepEqual(result, { atOnce: 0, most: 1, total: 5, shown: true, again: 0, stale: false });
});

test('사라지는 호박파이: 범인을 짐작하고, 두건 쓴 사람을 뒤쫓다 들키면 다시 하고, 루안의 비밀을 본다', { timeout: 120000 }, async () => {
  await load('in-inn&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'three-lanterns') break;
    }
    seed['pumpkin-pie'] = { status: 'active', step: 3, count: 0 };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    const ready = async map => {
      for (let i = 0; i < 600; i++) {
        g.step(t += 16, 16); s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling && i > 5) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('준비 시간 초과: ' + map);
    };
    const step = (n, ms = 16) => { for (let i = 0; i < n; i++) g.headlessStep(t += ms, ms); };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    s.scene.restart({ map: 'in-inn', at: { x: 1465, y: 960 } });
    await ready('in-inn');
    const painted = ['pie-plate-empty', 'pie-pumpkin', 'pie-barrel']
      .every(key => s.textures.get(key).getSourceImage() instanceof HTMLImageElement);

    s.openDialogue(s.interactables.find(p => p.id === 'story-pie-barrel'));
    const guesses = s.storyChoice.isOpen ? s.storyChoice.picks.length : 0;
    s.storyChoice.choose(1); step(2); flush();
    await ready('village');
    const chased = () => s.stealth?.guards[0].sentry;
    const start = { x: s.player.x, y: s.player.y, chasing: !!chased() };

    // 바짝 붙어 서 있으면 돌아볼 때 들켜 처음 자리에서 다시 한다.
    let caught = false;
    for (let i = 0; i < 3000 && !caught; i++) {
      const q = chased(); if (!q) break;
      s.player.setPosition(q.x + 60, q.y + 40); step(1);
      caught = s.dialogue.isOpen;
    }
    flush(); step(1);
    await ready('village');
    const again = { near: Math.hypot(s.player.x - start.x, s.player.y - start.y) < 60, chasing: !!chased(), step: s.quests['pumpkin-pie'].step };

    // 멀찍이 떨어져 있으면 끝까지 들키지 않는다.
    let arrived = false;
    for (let i = 0; i < 6000 && !arrived; i++) {
      const q = chased(); if (!q || s.dialogue.isOpen) break;
      s.player.setPosition(q.x + 620, q.y + 420); step(1);
      arrived = !chased();
    }
    const hooded = s.npcs.find(n => n.def.id === 'hooded-figure');
    const disguisedFrames = ['cardinal', 'diagonal'].map(sheet => s.textures.get('npc-hooded-figure-' + sheet).getFrameNames().length);
    s.openDialogue(hooded.spot); flush(); step(5);
    return { guesses, start: start.chasing, caught, again, arrived, painted, disguisedFrames, end: s.quests['pumpkin-pie'],
      ruan: s.npcs.some(n => n.def.id === 'ruan' && n.visible), guess: __saves.getItem('untitled-rpg.pie-guess') };
  })()`, 110000);
  assert.equal(result.guesses, 4);
  assert.equal(result.start, true, '통을 살피면 추격이 시작된다');
  assert.equal(result.caught, true, '가까이 붙으면 들킨다');
  assert.deepEqual(result.again, { near: true, chasing: true, step: 4 }, '들켜도 처음 자리에서 다시 한다');
  assert.equal(result.arrived, true, '거리를 두면 끝까지 따라간다');
  assert.equal(result.painted, true);
  assert.deepEqual(result.disguisedFrames, [16, 16]);
  assert.equal(result.end.step, 5);
  assert.equal(result.ruan, true, '두건을 벗은 루안');
  assert.ok(result.guess);
});

test('마음속 수련: 루안에게 배워 도전을 고르고, 막은 만큼 세며, 눈을 뜨면 레벨과 자리가 돌아온다', { timeout: 120000 }, async () => {
  await load('village&companion=none');
  const result = await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts');
    const g = window.__game;
    let s = g.scene.getScene('game'), t = performance.now();
    const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
      if (q.id === 'ruan-forest') break;
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.save', JSON.stringify({ version: 1, level: 9, xp: 7 }));
    __saves.removeItem('untitled-rpg.mind-training');
    const ready = async map => {
      for (let i = 0; i < 600; i++) {
        g.step(t += 16, 16); s = g.scene.getScene('game');
        if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling && i > 5) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('준비 시간 초과: ' + map);
    };
    const step = (n, ms = 16) => { for (let i = 0; i < n; i++) g.headlessStep(t += ms, ms); };
    const flush = () => { while (s.dialogue.isOpen) s.dialogue.advance(); };
    const at = { x: 1330, y: 1180 };
    s.scene.restart({ map: 'village', at });
    await ready('village');
    s.openDialogue(s.npcs.find(n => n.def.id === 'ruan').spot); flush();
    flush(); // 처음 듣는 말
    const offered = s.storyChoice.picks.length;
    s.storyChoice.choose(0); const prompt = s.storyChoice.isOpen; s.storyChoice.accept();
    await ready('mind-ring');
    const ground = s.children.getByName('map-art-background');
    const nativeGround = [ground.texture.key, ground.width, ground.height, ground.scaleX, ground.scaleY];
    const inside = { level: s.progress.level, flask: s.flask.left, name: s.mindTraining.active?.title };
    for (let i = 0; i < 400 && !s.enemies.length; i++) step(1);
    // 정면에서 막기: 실제 판정을 거쳐 한 번 센다.
    const e = s.enemies[0], run = () => s.encounters.encounters[0].run, hp = e.character.hp;
    const p = s.player;
    e.character.setPosition(p.x + 60, p.y);
    p.invulnerableUntil = 0;
    p.face(1); p.sprite.setAttackFacing('right');
    s.parryReadyAt = 0; s.blockNeedsRelease = false; s.blockButton.pressed = true; step(1);
    s.onEnemyStrike(e, { fromX: p.x + 60, fromY: p.y, toX: p.x, toY: p.y, radiusX: 60, radiusY: 40, dx: -1, dy: 0, melee: true });
    const counted = run().count;
    const blow = e.scriptedContact?.(s.player), hurtFoe = e.character.hp < hp;
    // 체력이 다하면 쓰러지지 않고 판이 끝난다.
    for (let i = 0; i < 60 && !run().done; i++) { s.player.hp = 1; step(1); }
    const ended = run().done, alive = s.player.alive;
    for (let i = 0; i < 200 && !s.dialogue.isOpen; i++) step(1);
    flush(); step(1);
    const asked = s.storyChoice.text.text;
    s.storyChoice.cancel();
    await ready('village');
    const back = { level: s.progress.level, xp: s.progress.xp, near: Math.hypot(s.player.x - at.x, s.player.y - at.y) < 40, quests: s.quests['ruan-forest'].status };
    const record = JSON.parse(__saves.getItem('untitled-rpg.mind-training'));

    // 쉬는 곳에서도 할 수 있다.
    s.scene.restart({ map: 'in-home' });
    await ready('in-home');
    s.openDialogue(s.interactables.find(p => p.id === 'rest-home'));
    const extra = s.storyChoice.extra.visible && s.storyChoice.extra.text;
    s.storyChoice.acceptExtra();
    return { offered, prompt, inside, nativeGround, counted, blocked: blow?.blocked, hurtFoe, ended, alive, asked, back, record, extra, picks: s.storyChoice.picks.length };
  })()`, 110000);
  assert.equal(result.offered, 3);
  assert.equal(result.prompt, true);
  assert.deepEqual(result.inside, { level: 5, flask: 0, name: '받아내는 칼' });
  assert.deepEqual(result.nativeGround, ['map-art-mind-ring', 1536, 1024, 1, 1]);
  assert.equal(result.counted, 1);
  assert.deepEqual([result.blocked, result.hurtFoe], [true, false], '칼은 통하지 않는다');
  assert.deepEqual([result.ended, result.alive], [true, true]);
  assert.match(result.asked, /이번 1번/);
  assert.deepEqual(result.back, { level: 9, xp: 7, near: true, quests: 'done' });
  assert.deepEqual(result.record, { version: 1, met: true, best: { 'catching-blade': 1 } });
  assert.equal(result.extra, '마음속 수련');
  assert.equal(result.picks, 3);
});

/** 9~10장 테스트의 준비: 앞의 메인을 모두 마치고 quest의 step 단계인 저장으로 map을 연다 (evaluate 안에서 쓴다) */
const WHITE_CART_KIT = `
  const { QUESTS } = await import('/src/story/quests.ts');
  const g = window.__game;
  let s = g.scene.getScene('game'), t = performance.now();
  const step = (n, ms = 16) => { for (let i = 0; i < n; i++) g.headlessStep(t += ms, ms); };
  const flush = () => { for (let i = 0; i < 80 && s.dialogue.isOpen; i++) { s.dialogue.advance(); step(4); } };
  const ready = async (map, done = () => true) => {
    for (let i = 0; i < 900; i++) {
      g.step(t += 16, 16); s = g.scene.getScene('game');
      if (s.mapId === map && s.sys.isActive() && s.minimap && !s.traveling && !s.transitions.active && done() && i > 5) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw Error('준비 시간 초과: ' + map);
  };
  const open = async (map, quest, at, more = {}) => {
    const seed = { ...more };
    for (const q of QUESTS.filter(q => q.main)) {
      if (q.id === quest) break;
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    seed[quest] = { status: 'active', count: 0, step: at.step };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    s.scene.restart({ map, at });
    await ready(map);
  };
  const talk = id => { s.openDialogue(s.interactables.find(p => p.id === id)); step(2); };
`;

test('9장 메인 1: 단지를 잘못 고르면 다시 고르고, 조안의 배로 강을 건너면 동쪽 강변에서 하얀 수레를 만난다', { timeout: 120000 }, async () => {
  await load('east-pass&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('east-pass', 'over-the-pass', { x: 1560, y: 1740, step: 8 });
    talk('story-dor-tea'); s.storyChoice.choose(0); step(2); flush();
    const wrong = s.quests['over-the-pass'].step;
    talk('story-dor-tea'); s.storyChoice.choose(2); step(2); flush();
    await ready('ferry-village');
    const ferry = { step: s.quests['over-the-pass'].step, linea: s.npcs.some(n => n.def.id === 'linea'), fern: s.npcs.some(n => n.def.id === 'fern') };

    await open('ferry-village', 'over-the-pass', { x: 2900, y: 2200, step: 12 });
    s.hud.showCallout('첫 알림'); s.hud.showCallout('기다리던 알림');
    talk('npc-joan'); flush();
    const asked = s.storyChoice.isOpen;
    s.storyChoice.accept(); step(2);
    const river = !!s.miniGame, quiet = !s.hud.calloutBox.visible;
    const art = name => s.children.getByName('river-crossing-' + name);
    const waterArt = ['water', 'bank-north', 'bank-south', 'landing', 'wake', 'log', 'branch', 'reeds']
      .every(name => art(name)?.texture.key === 'river-crossing-' + name);
    let bell = false, bumps = 0, splash = false, landing = false;
    for (let i = 0; i < 1100 && s.miniGame && !s.dialogue.isOpen; i++) {
      const game = s.miniGame;
      const push = !!game.run.reachable && bumps > 0;
      bell ||= game.run.quiet;
      bumps = game.run.bumps;
      splash ||= art('splash-rise').visible && art('splash-rise').texture.key.startsWith('river-crossing-splash-');
      landing ||= art('landing').visible;
      game.update(50, { held: false, pressed: push, move: { x: 0, y: 0 } });
    }
    flush();
    await ready('east-bank');
    return { wrong, ferry, asked, river, quiet, bell, bumps, waterArt, splash, landing, step: s.quests['over-the-pass'].step,
      priest: s.npcs.some(n => n.def.id === 'lily-priest'), portrait: s.textures.exists('portrait-lily-priest') };
  })()`, 110000);
  assert.equal(result.wrong, 8, '틀린 단지로는 넘어가지 않는다');
  assert.deepEqual(result.ferry, { step: 9, linea: true, fern: true });
  assert.equal(result.asked && result.river, true);
  assert.equal(result.quiet, true, '놀이가 시작되면 기다리던 알림을 거둔다');
  assert.equal(result.bell, true, '강 한가운데에서 종소리를 듣는다');
  assert.deepEqual([result.waterArt, result.splash, result.landing], [true, true, true]);
  assert.ok(result.bumps <= 3, `장대로 밀면 거의 부딪히지 않는다 (${result.bumps})`);
  assert.deepEqual([result.step, result.priest, result.portrait], [13, true, true]);
});

test('9장 메인 2: 수레는 시온이 곁에 있어야 가고, 짐승을 물리치며 승강대에 닿아, 무게를 맞추면 윗길로 오른다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('pilgrim-gorge', 'pilgrim-lower-road', { x: 700, y: 2150, step: 2 });
    const escort = s.encounters.encounters?.find(e => e.run?.wagon) ?? [...(s.encounters.list ?? [])].find(e => e.run?.wagon);
    const { run } = escort;
    s.player.setPosition(run.wagon.x + 900, run.wagon.y); step(1);
    const before = run.progress;
    step(30);
    const alone = run.progress - before;
    let seen = 0, halted = false;
    for (let i = 0; i < 4500 && s.quests['pilgrim-lower-road'].step === 2; i++) {
      s.player.hp = s.player.maxHp;
      const spot = run.onSlope ? run.pushSpot : { x: run.wagon.x, y: run.wagon.y + 100 };
      s.player.setPosition(spot.x, spot.y);
      halted ||= run.state === 'halted';
      const live = escort.foes.filter(f => f.character.alive);
      seen = Math.max(seen, live.length);
      if (i % 40 === 0) live[0]?.kill();
      step(1, 25);
    }
    const arrived = s.quests['pilgrim-lower-road'].step;
    const pull = () => { talk('story-cart-hoist'); s.storyChoice.choose(0); step(2); };
    const stone = s.children.getByName('gorge-stone-0');
    const stoneOnGround = stone.list[0].texture.key === 'hoist-stone-6' && stone.scaleX === 1;
    s.stages.use('gorge-stone-0');
    const stoneInBasket = stone.scaleX < 1 && stone.x < 3070;
    pull(); flush();
    const light = s.quests['pilgrim-lower-road'].step;
    s.stages.use('gorge-stone-2'); s.stages.use('gorge-stone-3'); pull();
    const wagon = s.children.getByName('white-wagon'), from = wagon.y;
    const deck = s.children.getByName('cart-hoist-deck'), deckFrom = deck.y;
    step(60); s.dialogue.advance(); step(500);
    const rose = from - wagon.y;
    const deckRise = deckFrom - deck.y;
    const deckArt = deck.texture.key === 'hoist-deck' && s.children.getByName('cart-hoist').texture.key === 'hoist-frame';
    flush();
    await ready('pilgrim-gorge', () => s.npcs.some(n => n.def.id === 'linea'));
    return { alone, seen, halted, arrived, light, rose, deckRise, deckArt, stoneOnGround, stoneInBasket, night: s.quests['pilgrim-lower-road'].step, portrait: s.textures.exists('portrait-lily-priest') };
  })()`, 110000);
  assert.equal(result.alone, 0, '떨어져 있으면 수레가 가지 않는다');
  assert.ok(result.seen >= 2 && result.halted, '짐승이 붙으면 멈춘다');
  assert.equal(result.arrived, 3);
  assert.equal(result.light, 3, '가벼우면 움직이지 않는다');
  assert.ok(result.rose > 300, `수레가 오른다 (${result.rose})`);
  assert.ok(result.deckArt && result.stoneOnGround && result.stoneInBasket && result.deckRise > 300);
  assert.deepEqual([result.night, result.portrait], [4, true]);
});

test('9장 원화: 협곡 소품과 원본 크기 바닥, 불티 늑대 전용 자세와 이펙트를 표시한다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('pilgrim-gorge', 'pilgrim-lower-road', { x: 2350, y: 920, step: 5 });
    const art = s.children.list.map(o => o.texture?.key);
    const gorgeArt = ['gorge-cliff-a', 'gorge-cliff-b', 'gorge-cracked-wall-closed', 'gorge-scorched-rock'].every(key => art.includes(key));
    const floorTiles = s.children.list.filter(o => o.name === 'map-art-background');
    const nativeGround = floorTiles.length === 9 && floorTiles.every(o => o.scaleX === 1 && o.scaleY === 1);
    const wolf = s.enemies.find(e => e.kind === 'ember-wolf');
    const sprite = wolf.character.sprite;
    sprite.snapFacing(1, -1);
    const wolfWalk = [sprite.art, sprite.image.frame.name];
    sprite.showAttack(300, 250, 110, 180);
    const wolfAttack = [sprite.image.texture.key, sprite.image.frame.name];
    wolf.mobFx.slash(wolf.character.x, wolf.character.y, 118, { x: 1, y: -1 }, 0.3, 1, 110);
    const ember = s.children.list.find(o => o.name === 'ember-wolf-bite-art' && o.visible);
    return { gorgeArt, nativeGround, wolfWalk, wolfAttack, ember: ember?.frame.name };
  })()`, 65000);
  assert.ok(result.gorgeArt && result.nativeGround);
  assert.equal(result.wolfWalk[0], 'ember-wolf');
  assert.match(result.wolfWalk[1], /^walk-up-right-[0-3]$/);
  assert.deepEqual(result.wolfAttack, ['monster-ember-wolf-attack_diagonal', 'attack-up-right-2']);
  assert.equal(result.ember, 'spread');
});


test('9장 돌봄: 고른 행동에 맞춰 리네아의 자세를 바꾸고 시온을 다시 세운다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('pilgrim-gorge', 'pilgrim-lower-road', { x: 2210, y: 925, step: 6 });
    const care = s.children.getByName('linea-gorge-care');
    const pose = () => care.visible ? care.texture.key : null;
    const read = () => [pose(), s.player.visible];
    const seen = [read()];
    const choose = index => { talk('story-linea-fit'); s.storyChoice.choose(index); };
    choose(0); seen.push(read()); flush(); // 잘못 고른 손 덥히기는 자세를 바꾸지 않는다.
    choose(2); seen.push(read()); flush(); seen.push(read());
    choose(0); seen.push(read()); flush();
    choose(1);
    let settled = false;
    while (s.dialogue.isOpen) {
      settled ||= pose() === 'care-settled' && !s.player.visible;
      s.dialogue.advance();
    }
    seen.push(read());
    return { seen, settled, step: s.quests['pilgrim-lower-road'].step };
  })()`, 85000);
  assert.deepEqual(result, { seen: [
    ['care-unwell', true], ['care-unwell', true], ['care-head', false], ['care-waiting', true],
    ['care-hands', false], ['care-relieved', true],
  ], settled: true, step: 7 });
});

test('9장 소품: 늪의 통나무 다섯 개를 낱개로 치우고 가려진 나무는 그대로 남긴다', { timeout: 120000 }, async () => {
  await load('reed-swamp&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('reed-swamp', 'changed-bellringer', { x: 930, y: 570, step: 1 });
    const { JAM_LOGS } = await import('/src/story/logJam.ts');
    const byId = id => s.children.getByName('jam-' + id);
    const initial = JAM_LOGS.every(({ id }) => byId(id)?.texture.key === 'swamp-jam-' + id && byId(id).visible);
    const pick = id => {
      talk('story-log-jam');
      const label = JAM_LOGS.find(log => log.id === id).name;
      s.storyChoice.choose(s.storyChoice.picks.findIndex(p => p.label === label));
      flush();
    };
    pick('black');
    const blocked = byId('black').visible;
    const counts = [];
    for (const id of ['rope', 'birch', 'forked', 'mossy', 'black']) {
      pick(id);
      counts.push(JAM_LOGS.filter(log => byId(log.id)?.visible).length);
    }
    return { initial, blocked, counts, step: s.quests['changed-bellringer'].step };
  })()`, 85000);
  assert.deepEqual(result, { initial: true, blocked: true, counts: [4, 3, 2, 1, 0], step: 2 });
});

test('9장 복선: 협곡 불길을 조사하면 낙하하는 불티와 뿔 그림자가 순서대로 나타난다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('pilgrim-gorge', 'pilgrim-lower-road', { x: 1880, y: 640, step: 7 });
    const visible = name => s.children.getByName('gorge-omen-' + name)?.visible === true;
    const ambient = ['haze', 'flame', 'smoke'].every(visible);
    const before = visible('horns') || visible('debris');
    talk('story-gorge-fire');
    const order = [];
    for (let i = 0; i < 80 && s.dialogue.isOpen; i++) {
      for (const name of ['debris', 'horns']) if (visible(name) && !order.includes(name)) order.push(name);
      s.dialogue.advance(); step(4);
    }
    return { ambient, before, order, after: visible('horns') || visible('debris'), step: s.quests['pilgrim-lower-road'].step };
  })()`, 85000);
  assert.deepEqual(result, { ambient: true, before: false, order: ['debris', 'horns'], after: false, step: 8 });
});

test('9장 찻물 원화: 도르의 탁자와 약초 단지가 각각 표시되고 고른 단지만 움직인다', { timeout: 120000 }, async () => {
  await load('east-pass&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('east-pass', 'over-the-pass', { x: 1560, y: 1740, step: 8 });
    const names = ['table', 'white-leaf', 'purple-flower', 'red-root'];
    const tea = names.map(name => s.children.getByName('dor-tea-' + name));
    const seen = tea.map(o => o?.visible && o?.texture.key === o?.name);
    const y = tea.map(o => o.y);
    talk('story-dor-tea'); s.storyChoice.choose(0); step(2);
    const lifted = tea.map((o, i) => o.y < y[i]);
    flush();
    const back = tea.every((o, i) => o.y === y[i]);
    return { seen, lifted, back, step: s.quests['over-the-pass'].step };
  })()`, 85000);
  assert.deepEqual(result, { seen: [true, true, true, true], lifted: [false, true, false, false], back: true, step: 8 });
});

/** 10장: 고르기 창에서 이름으로 고르고 대사를 넘긴다 */
const PICK_KIT = `
  const pick = label => { const at = s.storyChoice.picks.findIndex(o => o.label === label);
    if (at < 0) throw Error('없는 선택: ' + label); s.storyChoice.choose(at); step(2); flush(); };
  const stepOf = id => s.quests[id].status === 'done' ? 'done' : s.quests[id].step ?? 0;
`;

test('10장 메인 1: 풀을 베어 불길을 끊고, 늑대를 쫓고, 카르가스를 쓰러뜨리면 하얀 샘 서문에 닿는다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { FIRE_FIELD_AT } = await import('/src/story/chapterTen.ts');
    const { HOLDING_CUTS } = await import('/src/story/fireBreak.ts');
    await open('pilgrim-gorge', 'gorge-embers', { x: 1900, y: 740, step: 1 });
    const prop = name => s.children.getByName(name);
    const field = (col, row) => prop('fire-field-' + col + '-' + row).texture.key.replace('gorge-embers-', '');
    const art = {
      start: [field(0, 0), field(1, 0), field(1, 2), field(0, 1)],
      cart: prop('burnt-cart').texture.key,
      brush: prop('gorge-ember-brush-1').visible && prop('gorge-ember-brush-1').texture.key,
    };
    const cut = (col, row) => {
      s.player.placeAt(FIRE_FIELD_AT.left + (col + 0.5) * FIRE_FIELD_AT.width, FIRE_FIELD_AT.top + (row + 0.5) * FIRE_FIELD_AT.height);
      step(3); s.stages.use('gorge-dry-grass'); step(2);
    };
    for (let row = 0; row < 5 && !s.dialogue.isOpen; row++) cut(6, row);
    const failed = s.dialogue.isOpen; flush();
    const again = stepOf('gorge-embers');
    art.reset = field(6, 0);
    const [first, ...rest] = HOLDING_CUTS;
    cut(first.col, first.row);
    art.changed = [field(first.col, first.row), field(1, 1)];
    for (const at of rest) cut(at.col, at.row);
    art.brushCleared = !prop('gorge-ember-brush-1').visible;
    talk('story-fire-break'); flush();
    const held = stepOf('gorge-embers');
    const smoke = prop('gorge-smoke-2');
    const smokeX = smoke.x;
    talk('story-smoke-bell'); flush(); step(5);
    art.smoke = smoke.visible && smoke.texture.key === 'gorge-embers-smoke-2' && smoke.x !== smokeX;
    const wolves = s.enemies.filter(e => e.character.alive && s.storyFoes.isStory(e));
    for (const w of wolves) for (let i = 0; i < 40 && w.character.alive; i++) { s.resolveEnemyHit(w, w.character.hurt(1e6), 1, 0, 0); step(1); }
    const chased = stepOf('gorge-embers');
    talk('npc-gorge-pilgrim'); flush();
    const met = stepOf('gorge-embers');
    s.player.placeAt(1250, 820);
    let portrait = false;
    for (let i = 0; i < 700 && !s.boss; i++) {
      if (s.dialogue.isOpen) {
        for (let line = 0; s.dialogue.isOpen && line < 20; line++) {
          portrait ||= s.dialogue.portrait.visible && s.dialogue.portrait.texture.key === 'portrait-kargas';
          s.dialogue.advance();
        }
      }
      s.player.hp = s.player.maxHp;
      step(1);
    }
    const boss = s.boss, spawned = boss?.midBoss;
    const sprite = boss.character.sprite;
    const bodyArt = sprite.getAt(0);
    const texture = bodyArt.texture.key;
    const north = bodyArt.texture.has('walk-up-0');
    const poses = ['kargas-claw', 'kargas-charge', 'kargas-horn', 'kargas-roar'];
    const techniques = poses.every(pose => bodyArt.texture.has(pose + '-up-right-2'))
      && bodyArt.texture.has('kargas-broken-up-right-0') && bodyArt.texture.has('roar-cast-up-0');
    const blocked = !!s.exitBlockReason({ to: 'white-spring-town' });
    step(90); s.player.hp = s.player.maxHp;
    s.resolveEnemyHit(boss, boss.character.hurt(1e6), 1, 0, 0);
    const defeatPose = bodyArt.frame.name.startsWith('kargas-fallen-');
    for (let i = 0; i < 400; i++) { if (s.dialogue.isOpen) flush(); step(1); }
    const fallen = stepOf('gorge-embers'), free = !s.arenaClosed;
    art.smokeCleared = !smoke.visible;
    talk('story-horn-shard'); flush();
    const horn = JSON.stringify(s.inventory).includes('kargas-horn');
    talk('npc-lily-priest'); flush();
    await ready('white-spring-town');
    return { art, failed, again, held, wolves: wolves.length, chased, met, spawned, portrait, texture, north, techniques, defeatPose, blocked, fallen, free, horn, end: stepOf('gorge-embers'), next: stepOf('white-ward'),
      people: ['mirel', 'linea', 'lily-priest', 'gorge-pilgrim', 'gorge-grandma', 'cart-driver'].filter(id => !s.npcs.some(n => n.def.id === id)) };
  })()`, 110000);
  assert.deepEqual(result, {
    art: { start: ['grass', 'grass-alt', 'stone', 'scorch'], cart: 'gorge-embers-burnt-cart', brush: 'gorge-embers-brush',
      reset: 'grass', changed: ['cut', 'scorch'], brushCleared: true, smoke: true, smokeCleared: true },
    failed: true, again: 1, held: 2, wolves: 3, chased: 4, met: 5, spawned: 'kargas',
    portrait: true, texture: 'monster-kargas-walk_cardinal', north: true, techniques: true, defeatPose: true, blocked: true, fallen: 6, free: true, horn: true,
    end: 'done', next: 0, people: [] });
});

test('10장 주민 세 명이 순례 협곡과 하얀 샘에서 각자의 방향별 원화를 쓴다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    const check = id => {
      const n = s.npcs.find(npc => npc.def.id === id);
      if (!n) return false;
      n.faceTowards(n.x + 120, n.y + 120);
      const front = n.figure.texture.key === 'npc-' + id + '-diagonal' && n.figure.frame.name === 'down-right-0';
      n.faceTowards(n.x - 120, n.y);
      const side = n.figure.texture.key === 'npc-' + id + '-cardinal' && n.figure.frame.name === 'left-0';
      n.faceTowards(n.x, n.y - 120);
      return front && side && n.figure.frame.name === 'up-0' && Math.abs(n.figure.displayHeight - n.def.height) < 2;
    };
    await open('pilgrim-gorge', 'gorge-embers', { x: 1660, y: 530, step: 3 });
    const gorge = ['gorge-pilgrim', 'gorge-grandma'].map(check);
    await open('white-spring-town', 'white-ward', { x: 1080, y: 1460, step: 0 });
    return { gorge, town: ['gorge-pilgrim', 'gorge-grandma', 'cart-driver'].map(check) };
  })()`, 100000);
  assert.deepEqual(result, { gorge: [true, true], town: [true, true, true] });
});

test('카르가스 전용 화염 원화가 타격과 불씨 상태를 따라 표시되고 사라진다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    const { KARGAS } = await import('/src/combat/kargas.ts');
    __saves.setItem('untitled-rpg.kargas-met', 'met');
    await open('pilgrim-gorge', 'gorge-embers', { x: 1235, y: 815, step: 5 });
    for (let i = 0; i < 500 && !s.boss; i++) step(1);
    const skills = s.boss.skillsOf('kargas');
    const c = s.boss.character, now = s.now, painter = skills.painter;
    const fx = frame => s.children.list.find(o => o.name === 'kargas-fx-' + frame && o.visible);
    skills.clear();
    for (const burst of ['ring', 'echo', 'leap', 'ember-cut', 'backfire']) painter.burst(burst, c, now);
    skills.trails.push({ from: { x: c.x, y: c.y }, to: { x: c.x + 300, y: c.y }, until: now + 1500, fissure: true });
    skills.begin({ skill: 'siphon', step: 'hold', at: now, fury: false, round: 0, parries: 0 }, 1, 0);
    const ember = { x: c.x + 250, y: c.y + 60 };
    skills.embers.push({ ...ember, from: ember });
    skills.draw(now + 20);
    const start = ['ring-0', 'echo-0', 'leap', 'fissure-hot', 'ember', 'ember-cut', 'siphon-backfire'].every(frame => !!fx(frame));
    const preparing = !fx('siphon-stream');
    const located = fx('ember')?.x === ember.x && fx('leap')?.x === c.x;
    skills.draw(now + KARGAS.siphon.waitMs + 30);
    const pulling = !!fx('siphon-stream') && !!fx('fissure-cool') && !fx('ember-cut');
    skills.clear();
    const cleared = !s.children.list.some(o => o.name.startsWith('kargas-fx-') && o.visible);
    const storm = { skill: 'storm', step: 'cast', at: now, fury: false, round: 0, parries: 0 };
    skills.begin(storm, 1, 0);
    const sprite = s.boss.character.sprite;
    const pose = time => { skills.draw(time); return sprite.image.frame.name.split('-').at(-1); };
    const poses = [pose(now), pose(now + 220)];
    Object.assign(skills.casting, { step: 'telegraph', at: now + 460 });
    poses.push(pose(now + 480));
    skills.casting.rockThrown = true;
    poses.push(pose(now + 460 + KARGAS.storm.waveMs * .44 + 15));
    const stormArt = sprite.image.texture.key === 'monster-kargas-storm' && !!sprite.hornMarks;
    skills.rocks.push({ x: c.x + 45, y: c.y + 25, dx: 1, dy: 0, gone: 0, speed: 320, ember: true });
    skills.draw(now + 1000);
    const scattered = !!fx('ember');
    const absorb = s.absorbSystem;
    absorb.reflect(s.boss, c.x, c.y, 1, 0, false, 1, now, 'kargas-ember');
    const emberReturn = s.children.getByName('kargas-ember-return');
    const reflected = emberReturn?.visible && emberReturn.frame.name === 'ember';
    absorb.shots.length = 0;
    absorb.updateShots(now, 0);
    return { start, preparing, located, pulling, cleared, poses, stormArt, scattered, reflected, returnCleared: !emberReturn?.visible };
  })()`, 95000);
  assert.deepEqual(result, { start: true, preparing: true, located: true, pulling: true, cleared: true, poses: ['0', '1', '2', '3'], stormArt: true, scattered: true, reflected: true, returnCleared: true });
});

test('카르가스 불벽과 불바위: 패링하면 반사 원화가 나오고 마지막 반사에 벽이 터진다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    const { KARGAS, wallBetween } = await import('/src/combat/kargas.ts');
    __saves.setItem('untitled-rpg.kargas-met', 'met');
    await open('pilgrim-gorge', 'gorge-embers', { x: 1235, y: 815, step: 5 });
    for (let i = 0; i < 500 && !s.boss; i++) step(1);
    const boss = s.boss, skills = boss.skillsOf('kargas'), p = s.player, c = boss.character;
    p.placeAt(c.x + 360, c.y); p.knockback.set(0, 0);
    const still = () => { p.knockback.set(0, 0); c.knockback.set(0, 0); };
    const drawn = name => s.children.list.find(o => o.name === name && o.visible);
    const frame = name => drawn(name)?.frame.name;
    skills.clear();
    skills.begin({ skill: 'wall', step: 'hold', at: s.now, wallAt: s.now - KARGAS.wall.windupMs,
      throws: 0, fury: false, round: 0, parries: 0 }, 1, 0);
    skills.wall = wallBetween(c, p);
    skills.fire.cells = 2;
    step(4);
    const wall = frame('kargas-wall-fire')?.startsWith('wall-');
    const fire = frame('kargas-rock-out');
    const startsWithParry = () => {
      p.invulnerableUntil = 0; p.face(-1); p.sprite.setAttackFacing('left');
      s.blocking = true; s.parryReadyAt = 0; s.parryStartedAt = s.now; s.parryUntil = s.now + 300;
      s.onEnemyStrike(boss, { fromX: p.x - 15, fromY: p.y, toX: p.x, toY: p.y,
        radiusX: 48, radiusY: 36, dx: 1, dy: 0, damageScale: 1 });
    };
    const advanceReturn = () => {
      for (let i = 0; i < 42 && s.absorbSystem.shots.length; i++) s.absorbSystem.updateShots(s.now, 0.026);
    };
    startsWithParry();
    const returnArt = drawn('kargas-rock-return');
    const returned = returnArt?.frame.name;
    const returningLeft = Math.abs(returnArt?.rotation ?? 0) > 3;
    const flash = s.impacts.particles.some(p => p.image.visible && p.image.frame.name === 'rock-parry');
    advanceReturn();
    const swatted = skills.casting.swatAt !== undefined && skills.fire.cells === 1 && !!skills.wall;
    still(); step(35);
    const sentBack = frame('kargas-rock-out');
    still(); startsWithParry();
    advanceReturn();
    skills.draw(s.now + 16);
    return { wall, fire, returned, returningLeft, flash, swatted, sentBack, broken: frame('kargas-wall-break'),
      opened: skills.casting?.why, cleared: !drawn('kargas-wall-fire') && !drawn('kargas-rock-return') };
  })()`, 100000);
  assert.deepEqual(result, { wall: true, fire: 'rock-out', returned: 'rock-return', returningLeft: true,
    flash: true, swatted: true, sentBack: 'rock-out', broken: 'wall-break', opened: 'rock', cleared: true });
});

test('10장 메인 2: 검사와 밤을 지나 창가 자리를 꾸미고, 미렐에게 리네아를 맡기면 2부가 끝난다', { timeout: 120000 }, async () => {
  await load('white-spring-town&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const at = () => stepOf('white-ward');
    await open('white-spring-town', 'white-ward', { x: 700, y: 1400, step: 0 }, { 'linea-ink': { status: 'active', step: 1, count: 0 } });
    const seated = s.npcs.find(n => n.def.id === 'linea')?.def.storyAction;
    talk('npc-mirel'); flush(); await ready('white-spring-hospice');
    talk('npc-hospice-examiner'); flush(); await ready('in-white-spring-hospice-ward');
    const night = at();
    const go = async map => { s.enterDoor(s.interactables.find(p => p.enter?.to === map)); await ready(map); };
    await go('in-white-spring-hospice-herb');
    talk('story-spring-bowl'); flush();
    await go('in-white-spring-hospice-ward');
    talk('npc-lily-abbess'); flush(); await ready('in-white-spring-hospice-ward', () => s.npcs.some(n => n.def.id === 'mirel'));
    const dawn = at();
    talk('npc-mirel'); flush();
    talk('npc-linea'); flush();
    const seat = at();
    const place = label => { talk('story-window-seat'); pick(label); };
    place('창틀 위');
    const wrong = at();
    for (const label of ['맞은편 벽의 못', '머리맡 탁자', '창틀 위', '베개 밑']) place(label);
    const decorated = at();
    const things = ['seat-lantern', 'seat-bottle', 'seat-paper'].filter(name => s.children.getByName(name)?.visible).length;
    // 받아만 두었던 잉크는 병상의 리네아에게도 건넬 수 있다
    talk('npc-linea'); flush();
    const ink = s.quests['linea-ink'].status, portraits = ['linea', 'mirel', 'lily-abbess'].every(id => s.textures.exists('portrait-' + id));
    return { seated, night, dawn, seat, wrong, decorated, things, ink, portraits };
  })()`, 110000);
  assert.deepEqual(result, { seated: 'cart-seat-down', night: 2, dawn: 4, seat: 6, wrong: 6, decorated: 7, things: 3, ink: 'done', portraits: true });
});

test('10장 메인 2의 끝: 사제, 리네아, 미렐과 차례로 인사하면 그날 밤 병실에서 2부가 끝난다', { timeout: 120000 }, async () => {
  await load('white-spring-town&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    await open('white-spring-town', 'white-ward', { x: 1100, y: 1500, step: 7 });
    talk('npc-lily-priest'); flush();
    const news = stepOf('white-ward');
    await open('white-spring-hospice', 'white-ward', { x: 1600, y: 1400, step: 9 });
    talk('npc-mirel'); flush(); await ready('in-white-spring-hospice-ward');
    return { news, end: stepOf('white-ward'), linea: s.npcs.find(n => n.def.id === 'linea')?.def.storyAction, lantern: s.children.getByName('seat-lantern').visible };
  })()`, 110000);
  assert.deepEqual(result, { news: 8, end: 'done', linea: 'awake', lantern: true });
});

test('10장 서브: 협곡에서 찾은 짐 셋을 안에 든 물건을 보고 주인에게 돌려준다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const luggage = step => ({ 'lost-luggage': { status: 'active', step, count: 0 } });
    await open('pilgrim-gorge', 'white-ward', { x: 1700, y: 1130, step: 9 }, luggage(0));
    for (const i of [1, 2, 3]) { talk('story-luggage-' + i); flush(); }
    const found = stepOf('lost-luggage');
    await open('white-spring-town', 'white-ward', { x: 1050, y: 1500, step: 8 }, luggage(3));
    const give = label => { talk('story-luggage-return'); pick(label); };
    give('순례자 할머니');
    const wrong = stepOf('lost-luggage');
    give('수레 몰이꾼'); give('순례자 할머니'); give('순례자');
    const given = stepOf('lost-luggage');
    talk('npc-gorge-pilgrim'); flush();
    return { found, wrong, given, done: stepOf('lost-luggage'), charm: JSON.stringify(s.character).includes('singed-bell') };
  })()`, 110000);
  assert.deepEqual(result, { found: 3, wrong: 3, given: 4, done: 'done', charm: true });
});

test('11장 메인 1: 밤에 낯선 이의 꽃잎 벽을 지나 침상까지 다가가고, 이튿날 기도실에서 사과한다', { timeout: 120000 }, async () => {
  await load('white-spring-town&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { WARD, laneCenter } = await import('/src/combat/wardVisitor.ts');
    const WARD_MAP = 'in-white-spring-hospice-ward', at = () => stepOf('ward-visitor');
    const go = async map => { s.enterDoor(s.interactables.find(p => p.enter?.to === map)); await ready(map); };
    await open(WARD_MAP, 'ward-visitor', { x: 800, y: 720, step: 0 });
    talk('npc-linea'); flush(); await ready(WARD_MAP);
    const night = at(), linea = s.npcs.find(n => n.def.id === 'linea').def.storyAction;
    await go('in-white-spring-hospice-herb');
    talk('story-night-water'); flush();
    await go(WARD_MAP);
    step(3); flush(); step(3);
    const visitor = s.npcs.find(n => n.def.id === 'lumiera');
    const quiet = !s.interactables.includes(visitor.spot), name = visitor.def.name;
    const fight = [...s.encounters.byDefinition].find(([d]) => d.id === 'ward-visitor')[1];
    const hp = s.player.hp;
    // 벽에 닿으면 밀려나고, 벽이 없는 줄로만 들어가면 라운드가 넘어간다
    for (let i = 0; i < 400 && !fight.run.walls.length; i++) step(1);
    s.player.placeAt(WARD.start.x - 60, laneCenter((fight.run.walls[0].gap + 1) % WARD.lanes));
    for (let i = 0; i < 400 && fight.run.round === 0 && s.player.x < WARD.start.x - 10; i++) step(1);
    const pushed = s.player.x >= WARD.start.x - 10 && fight.run.round === 0;
    // 싸우는 동안에는 문 곁에서도 공격 단추가 그대로다
    fight.run.walls.length = 0; s.player.placeAt(860, 826); step(1);
    const nearDoor = [s.primaryAction, s.encounters.busy];
    const rounds = [];
    for (let i = 0; i < 900 && fight.run; i++) {
      if (!rounds.includes(fight.run.round)) rounds.push(fight.run.round);
      if (fight.run.phase === 'play') { fight.run.walls.length = 0; s.player.placeAt(WARD.visitor.x + 60, WARD.visitor.y + 20); }
      step(1);
    }
    flush(); step(3); flush();
    await ready(WARD_MAP, () => s.npcs.some(n => n.def.id === 'mirel'));
    const dawn = at(), unhurt = s.player.hp >= hp;
    talk('npc-mirel'); flush();
    await go('in-white-spring-hospice-prayer');
    const portrait = s.textures.exists('portrait-lumiera');
    talk('npc-lumiera'); flush();
    await go(WARD_MAP);
    talk('npc-linea'); flush();
    return { night, linea, quiet, name, pushed, nearDoor, rounds, dawn, unhurt, portrait, end: at(), next: stepOf('wall-patrol') };
  })()`, 110000);
  assert.deepEqual(result, { night: 1, linea: 'unconscious', quiet: true, name: '낯선 이', pushed: true, nearDoor: ['attack', true], rounds: [0, 1, 2], dawn: 3, unhurt: true, portrait: true, end: 'done', next: 0 });
});

test('11장 메인 2: 외침에 깨어난 마물을 막고, 거울로 신호를 보내고, 구령에 맞춰 방패선을 지킨다', { timeout: 120000 }, async () => {
  await load('pilgrim-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { SHIELD_ARENA } = await import('/src/world/plateauFoot.ts');
    const at = () => stepOf('wall-patrol'), P = 'plateau-foot';
    await open('pilgrim-gorge', 'wall-patrol', { x: 2900, y: 420, step: 0 });
    talk('story-cold-slope'); flush(); await ready(P);
    talk('story-wall-tracks'); flush(); step(5); flush();
    const woken = s.enemies.filter(e => e.character.alive).length, guest = s.companionId;
    for (const e of [...s.enemies]) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
    step(5); flush();
    const saved = at();
    const woundedArt = s.npcs.find(n => n.def.id === 'graben-knight-a').figure.frame.name;
    const mirrorArt = s.children.getByName('signal-mirror-art-1').texture.key;
    talk('npc-iris'); flush();
    // 거울 셋을 답이 될 때까지 돌린다
    const spots = s.stages.liveSpots.map(x => x.id);
    let turns = 0;
    search: for (let a = 0; a < 8; a++) { for (let b = 0; b < 8; b++) { for (let c = 0; c < 8; c++) {
      if (!s.stages.liveSpots.length) break search;
      s.stages.use(spots[2]); turns++;
    } if (!s.stages.liveSpots.length) break search; s.stages.use(spots[1]); } if (!s.stages.liveSpots.length) break search; s.stages.use(spots[0]); }
    const solved = !s.stages.liveSpots.length;
    talk('story-mirror-signal'); flush(); await ready(P);
    const night = at();
    talk('npc-iris'); flush(); await ready(P);
    const folk = s.npcs.map(n => n.def.id).sort();
    talk('npc-kairen'); flush(); await ready(P);
    s.player.placeAt(SHIELD_ARENA.x - 40, SHIELD_ARENA.y); step(5); flush();
    const line = [...s.encounters.byDefinition].find(([d]) => d.id === 'shield-line')[1];
    const closed = s.arenaClosed, hushed = !s.interactables.some(p => p.id === 'npc-kairen');
    const kairens = s.children.list.filter(o => o.def?.id === 'kairen').length;
    let covered = 0, safe = true, calls = 0, last;
    for (let i = 0; i < 6000 && line.run; i++) {
      const { run } = line;
      if (run.phase !== last) { if (run.phase === 'call') calls++; if (last === 'rush') covered++; last = run.phase; }
      if (run.mark) s.player.placeAt(run.mark.x, run.mark.y);
      else if (i % 20 === 0) for (const e of [...s.enemies]) if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
      if (run.phase === 'rush') safe = safe && s.player.hp > 0;
      s.player.invulnerableUntil = run.phase === 'rush' ? 0 : s.now + 100;
      step(1, 25);
    }
    flush();
    const held = at(), opened = !s.arenaClosed;
    talk('npc-kairen'); flush(); await ready('graben');
    return { woken, guest, saved, woundedArt, mirrorArt, spots: spots.length, solved, night, folk, closed, hushed, kairens, calls, covered, safe, held, opened, end: at(), next: stepOf('carved-gate') };
  })()`, 110000);
  assert.deepEqual(result, { woken: 5, guest: 'iris', saved: 3, woundedArt: 'wounded', mirrorArt: 'plateau-foot-props', spots: 3, solved: true, night: 5, folk: ['graben-knight-a', 'graben-knight-b', 'iris', 'kairen'],
    closed: true, hushed: true, kairens: 1, calls: 6, covered: 6, safe: true, held: 8, opened: true, end: 'done', next: 0 });
});


test('11장 충돌 원화: 구르미가 돌가루를 남기고 방패에 닿을 때 불꽃이 튄다', { timeout: 90000 }, async () => {
  await load('plateau-foot&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    const { SHIELD_ARENA } = await import('/src/world/plateauFoot.ts');
    const { AshRollerPainter } = await import('/src/combat/bosses/AshRollerPainter.ts');
    const { x, y } = SHIELD_ARENA;
    await open('plateau-foot', 'wall-patrol', { x, y, step: 7 });
    const painter = new AshRollerPainter(s);
    painter.crash(x, y, s.now);
    const crash = s.children.getByName('roller-crash-start');
    const crashFrames = [0, 170, 330, 430].map(age => {
      painter.draw(undefined, { x, y }, { x: 1, y: 0 }, s.now + age);
      return crash.visible ? crash.frame.name : null;
    });
    painter.clear();

    s.player.placeAt(x, y);
    step(5); flush(); step(5);
    const line = [...s.encounters.byDefinition].find(([d]) => d.id === 'shield-line')[1];
    const shieldFrames = new Set();
    for (let i = 0; i < 650 && line.run && line.run.index < 1; i++) {
      if (line.run.mark) s.player.placeAt(line.run.mark.x, line.run.mark.y);
      if (i % 20 === 0) for (const e of s.enemies) {
        if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
      }
      step(1, 25);
      for (const image of s.children.list) {
        if (image.name === 'shield-impact-start' && image.visible) shieldFrames.add(image.frame.name);
      }
    }
    return { crashFrames, shieldFrames: [...shieldFrames], covered: line.run?.covered };
  })()`, 65000);
  assert.deepEqual(result, {
    crashFrames: ['roller-crash-start', 'roller-crash-burst', 'roller-crash-fade', null],
    shieldFrames: ['shield-impact-start', 'shield-impact-burst', 'shield-impact-fade'], covered: 1,
  });
});

test('11장 메인 3과 서브: 조항을 읽어 성문을 열고, 돌 글자를 맞춘 뒤 숙소에서 하루를 마친다', { timeout: 120000 }, async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { GATE_ARTICLES } = await import('/src/story/gateArticles.ts');
    const { STONE_SLOTS, stoneText } = await import('/src/story/stoneLetters.ts');
    const at = () => stepOf('carved-gate'), label = a => '제' + a.n + '조 · ' + a.text;
    const luggage = { 'lost-luggage': { status: 'done', step: 4, count: 1 }, 'grandma-reply': { status: 'active', step: 0, count: 0 } };
    await open('graben', 'carved-gate', { x: 1144, y: 1480, step: 0 }, luggage);
    const shut = s.children.getByName('graben-gate').texture.key;
    talk('npc-graben-gatekeeper'); flush();
    const choose = a => { talk('story-gate-article'); pick(label(a)); };
    choose(GATE_ARTICLES.find(a => !a.right));
    const wrong = at();
    choose(GATE_ARTICLES.find(a => a.right)); await ready('graben');
    const inside = at(), openGate = s.children.getByName('graben-gate').texture.key;
    talk('npc-graben-mason'); flush();
    const place = id => { talk('story-stone-letters'); pick('「' + stoneText(id) + '」'); };
    place('yield');
    const loose = [1, 2, 3, 4].filter(i => s.children.getByName('letter-stone-' + i).visible).length;
    for (const slot of STONE_SLOTS) place(slot.answer);
    const left = [1, 2, 3, 4].filter(i => s.children.getByName('letter-stone-' + i).visible).length;
    talk('npc-graben-mason'); flush();
    const reply = stepOf('grandma-reply'), rubbing = JSON.stringify(s.inventory).includes('stone-rubbing');
    talk('story-worn-line'); flush(); await ready('in-graben-barracks');
    const night = at();
    talk('npc-iris'); flush(); await ready('in-graben-barracks');
    return { shut, wrong, inside, openGate, loose, left, reply, rubbing, night, end: at(), rest: !!s.interactables.find(p => p.id === 'rest-graben') };
  })()`, 110000);
  assert.deepEqual(result, { shut: 'graben-gate-closed', wrong: 1, inside: 2, openGate: 'graben-gate-open', loose: 4, left: 0, reply: 'done', rubbing: true, night: 3, end: 'done', rest: true });
});

test('12장 메인 1: 증표를 받아 거리를 돌고, 첫 현상금을 잡은 뒤 게시판의 의뢰를 맡고 보고한다', { timeout: 120000 }, async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { BOUNTIES, BOUNTY_BY_ID } = await import('/src/story/bounties.ts');
    const at = () => stepOf('seventh-token'), hunt = () => [...s.encounters.byDefinition].find(([d]) => d.id === 'bounty-hunt')[1];
    const save = status => __saves.setItem('untitled-rpg.bounties', JSON.stringify({ status, badgeClaimed: false }));
    await open('graben', 'seventh-token', { x: 1144, y: 1000, step: 0 });
    const knight = s.npcById('graben-knight-a').figure.texture.key;
    const weary = s.npcById('graben-knight-b').figure.texture.key;
    talk('npc-graben-knight-a');
    const knightPortrait = s.dialogue.portrait.texture.key;
    flush();
    s.scene.restart({ map: 'graben-street', at: { x: 1144, y: 1700 } }); await ready('graben-street');
    const streetCast = ['graben-clerk', 'graben-merchant', 'graben-smith', 'graben-medic'].every(id =>
      s.npcById(id).figure.texture.key === 'npc-' + id + '-idle' && s.textures.exists('portrait-' + id));
    talk('npc-graben-clerk');
    const clerkPortrait = s.dialogue.portrait.texture.key;
    flush();
    talk('npc-iris'); flush();
    const sent = at();
    const target = BOUNTY_BY_ID['wall-roller'];
    s.scene.restart({ map: 'plateau-foot', at: { x: target.at.x - 200, y: target.at.y + 40 } }); await ready('plateau-foot');
    step(5);
    const along = s.companionId, foe = [...hunt().active.values()][0].enemy;
    const body = foe.character.sprite;
    body.setMovement(1, 0);
    body.advance(180);
    const moving = body.image.texture.key;
    body.setTint(0xffffff).clearTint();
    body.advance(180);
    const afterFlash = body.image.texture.key;
    s.resolveEnemyHit(foe, foe.character.hurt(1e6), 1, 0, 0); step(5);
    const caught = at();
    s.scene.restart({ map: 'graben-street', at: { x: 1144, y: 1700 } }); await ready('graben-street');
    talk('npc-iris'); flush();
    // 여섯 의뢰가 모두 열린 게시판: 보고 줄까지 더해도 창 안에 다 보인다
    save(Object.fromEntries(BOUNTIES.slice(0, 1).map(b => [b.id, 'ready'])));
    await open('graben-street', 'ten-bells', { x: 760, y: 1600, step: 0 });
    // 다가가면 단추가 게시판을 가리키고, 눌러서 연다
    s.player.placeAt(700, 1540); step(4);
    const near = s.talkMarker.visible && s.primaryAction === 'inspect';
    const board = () => { s.openDialogue(s.stages.liveSpots.find(p => p.id === 'story-bounty-board')); step(2); return s.storyChoice.picks.map(o => o.label); };
    const rows = board(), full = s.stages.choice('story-bounty-board').options.length;
    const buttons = s.storyChoice.options.filter(o => o.visible), hint = s.storyChoice.hint, no = s.storyChoice.no;
    const last = buttons.at(-1), bottom = last.y + last.displayHeight * (1 - last.originY);
    const clear = bottom <= hint.y && hint.y + hint.height <= no.y - no.displayHeight * no.originY + 1;
    const gold = s.inventory.gold;
    pick(rows[0]);
    const paid = s.inventory.gold - gold;
    pick(board().find(l => l.includes('잿더미 우두머리')));
    const after = board(); s.storyChoice.cancel(); step(2);
    return { knight, weary, knightPortrait, streetCast, clerkPortrait, moving, afterFlash, sent, along, caught, near, shown: rows.length === full, rows: rows.length, clear, paid, taken: after.filter(l => l.startsWith('[수주 중]')).length, left: after.length };
  })()`, 110000);
  assert.deepEqual(result, { knight: 'npc-graben-knight-recovered-idle', weary: 'npc-graben-knight-weary-idle',
    knightPortrait: 'portrait-graben-knight-recovered', streetCast: true, clerkPortrait: 'portrait-graben-clerk',
    moving: 'bounty-wall-roller-walk_cardinal', afterFlash: 'bounty-wall-roller-walk_cardinal', sent: 3, along: 'iris', caught: 4, near: true, shown: true, rows: 6, clear: true, paid: 320, taken: 1, left: 5 });
});

test('12장 메인 2: 명부의 빈칸을 채우고, 쓰러져도 잃는 것 없이 두 군데의 틈을 지켜 낸다', { timeout: 120000 }, async () => {
  await load('graben-camp&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { ROSTER_NOTES, ROSTER_SLOTS } = await import('/src/story/rosterPuzzle.ts');
    const { TWO_GAPS_ARENA, GRABEN_CAMP_REST_AT, EAST_GAP, CAMP_DEFENSE_Y } = await import('/src/world/grabenCamp.ts');
    const at = () => stepOf('outer-roster'), label = id => ROSTER_NOTES.find(n => n.id === id).label;
    await open('graben-camp', 'outer-roster', { x: 1050, y: 1230, step: 0 });
    talk('npc-bram'); flush(); talk('npc-orsa');
    const notes = () => s.children.getByName('dialogue-illustration');
    let notesShown = false;
    for (let i = 0; i < 30 && s.dialogue.isOpen; i++) {
      notesShown ||= notes().visible && notes().texture.key === 'graben-notes-art';
      s.dialogue.advance(); step(2);
    }
    const notesOnTable = s.children.getByName('graben-roster-notes').visible;
    talk('story-roster-blanks'); pick(label('toma')); const wrong = at();
    for (const slot of ROSTER_SLOTS) { talk('story-roster-blanks'); pick(label(slot.answer)); }
    const filled = at();
    s.scene.restart({ map: 'graben-street', at: { x: 700, y: 900 } }); await ready('graben-street');
    talk('npc-graben-clerk'); flush();
    s.scene.restart({ map: 'graben-camp', at: { x: 1050, y: 1230 } }); await ready('graben-camp');
    step(5);
    const gaps = [...s.encounters.byDefinition].find(([d]) => d.id === 'two-gaps')[1];
    const enter = () => { s.player.placeAt(TWO_GAPS_ARENA.x, TWO_GAPS_ARENA.y); step(3); };
    s.inventory = { ...s.inventory, gold: 777 };
    enter();
    step(5);
    const started = !!gaps.run, along = s.companionId, away = [...s.awayNpcs].map(n => n.def.id);
    step(60);
    gaps.foes[0].enemy.character.placeAt(EAST_GAP.x, CAMP_DEFENSE_Y - 26);
    gaps.update(s.now);
    const burst = s.children.list.filter(image => image.visible && image.texture?.key === 'graben-gap-breach');
    const eastBreach = burst.length === 1 && burst[0].x === EAST_GAP.x;
    s.player.invulnerableUntil = 0;
    s.hurtPlayer(gaps.foes[0].enemy, 99999, '시험');
    step(5);
    const again = { alive: s.player.alive, gold: s.inventory.gold, glow: !!s.afterglowGlow, hp: s.player.hp === s.player.maxHp, step: at(),
      back: Math.hypot(s.player.x - GRABEN_CAMP_REST_AT.x, s.player.y - GRABEN_CAMP_REST_AT.y) < 40, people: s.awayNpcs.size };
    enter();
    let waves = 0;
    for (let i = 0; i < 4000 && at() === 4; i++) {
      s.player.invulnerableUntil = s.now + 100;
      if (gaps.run) waves = Math.max(waves, gaps.run.wave + 1);
      if (i % 60 === 59) for (const e of [...s.enemies]) if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(1e6), 1, 0, 0);
      step(1, 25);
    }
    step(3);
    talk('npc-orsa'); flush();
    return { notesShown, notesOnTable, eastBreach, wrong, filled, started, along, away, again, waves, floor: s.player.hpFloor, end: at() };
  })()`, 110000);
  assert.deepEqual(result, { notesShown: true, notesOnTable: true, eastBreach: true, wrong: 2, filled: 3, started: true, along: 'bram', away: ['benya'],
    again: { alive: true, gold: 777, glow: false, hp: true, step: 4, back: true, people: 0 }, waves: 3, floor: 0, end: 'done' });
});

test('12장 메인 3: 통금 밤에 그대로인 자리를 가려내며 다섯 곳을 찾고, 종탑에 오르면 아침 명령서가 온다', { timeout: 120000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { CURFEW_DECOYS, CURFEW_DIFFS } = await import('/src/story/curfewPatrol.ts');
    const at = () => stepOf('ten-bells'), live = () => s.stages.liveSpots;
    await open('graben-street', 'ten-bells', { x: 1000, y: 1650, step: 0 });
    const landmarks = () => ['street-fountain', 'street-side-gate', 'street-lantern', 'street-lantern-4'].map(name => s.children.getByName(name).frame.name);
    const clues = () => ['street-drain-lid', 'street-torn-order', 'street-wet-prints', 'street-oil-pot'].map(name => s.children.getByName(name));
    const dayArt = landmarks(), hidden = clues().every(image => !image.visible);
    const tiles = s.children.list.filter(image => image.name === 'map-art-background');
    const native = tiles.length === 4 && tiles.every(tile => tile.scaleX === 1 && tile.scaleY === 1);
    const windowLight = n => s.children.getByName('curfew-window-' + n);
    const glow = n => s.children.getByName('curfew-lamp-glow-' + n);
    const illustration = () => s.children.getByName('dialogue-illustration');
    const windowsAtDusk = [0, 1, 2, 3].every(n => windowLight(n).visible);
    const anvil = s.children.getByName('street-anvil')?.texture.key;
    talk('npc-iris');
    for (let i = 0; i < 20 && s.dialogue.isOpen && s.dialogue.index < 3; i++) s.dialogue.advance();
    s.stages.dialogueUpdate(600);
    const closingInOrder = windowLight(0).visible && !windowLight(1).visible && windowLight(2).visible;
    flush(); await ready('graben-street');
    const nightLights = windowLight(0).visible && !windowLight(1).visible && !glow(0).visible && glow(1).visible;
    const nightArt = landmarks(), distinctClues = new Set(clues().filter(image => image.visible).map(image => image.frame.name)).size;
    step(3);
    const night = at(), spots = live().length, names = [...new Set(live().map(p => p.act.marker))];
    const shut = !!s.exitBlockReason(s.map.exits.find(e => e.to === 'graben'));
    for (const p of CURFEW_DECOYS) { s.stages.use(p.spotId); step(2); flush(); }
    const same = at(), rest = live().length;
    for (const p of CURFEW_DIFFS) { s.stages.use(p.spotId); step(2); flush(); }
    step(2);
    const found = at();
    talk('story-wall-overlook');
    const wall = illustration().visible && illustration().texture.key;
    flush(); step(2);
    talk('story-bell-tower');
    const tower = illustration().visible && illustration().texture.key;
    flush(); await ready('graben');
    const morning = at();
    talk('npc-kairen');
    let order = false;
    for (let i = 0; s.dialogue.isOpen && i < 35; i++) {
      order ||= illustration().visible && illustration().texture.key === 'graben-sealed-order-art';
      s.dialogue.advance(); step(2);
    }
    return { windowsAtDusk, closingInOrder, nightLights, anvil, wall, tower, order, dayArt, nightArt, hidden, native, distinctClues, night, spots, names, shut, same, rest, found, morning, end: at() };
  })()`, 110000);
  assert.deepEqual(result, { windowsAtDusk: true, closingInOrder: true, nightLights: true, anvil: 'street-anvil',
    wall: 'graben-overlook-art', tower: 'graben-tower-view-art', order: true,
    dayArt: ['fountain-flowing', 'gate-closed', 'lantern-lit', 'lantern-lit'],
    nightArt: ['fountain-dry', 'gate-ajar', 'lantern-out', 'lantern-lit'], hidden: true, native: true, distinctClues: 4,
    night: 1, spots: 9, names: ['◆ 살펴보기'], shut: true, same: 1, rest: 5, found: 2, morning: 4, end: 'done' });
});

test('12장 서브: 아홉 번째 양말의 주인을 찾고, 피오의 목검 세 차례를 받아 낸다', { timeout: 120000 }, async () => {
  await load('graben-camp&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    await open('in-graben-barracks', 'outer-roster', { x: 700, y: 640, step: 0 }, { 'ninth-sock': { status: 'active', step: 0, count: 0 } });
    talk('story-barracks-ninth-rule');
    const rule = s.children.getByName('dialogue-illustration');
    const rulesArt = rule.visible && rule.texture.key === 'graben-rules-art' && !!s.children.getByName('graben-barracks-rules-art');
    flush();
    s.scene.restart({ map: 'graben', at: { x: 1144, y: 1000 } }); await ready('graben');
    talk('npc-kairen'); flush(); talk('npc-graben-knight-b'); flush();
    const sock = stepOf('ninth-sock');
    await open('graben-camp', 'ten-bells', { x: 1300, y: 1100, step: 0 }, { 'pio-spar': { status: 'active', step: 0, count: 0 } });
    const campCast = ['benya', 'ida'].every(id =>
      s.npcById(id).figure.texture.key === 'npc-' + id + '-idle' && s.textures.exists('portrait-' + id));
    const { CAMP_BARRICADES, CAMP_DEFENSE_Y, WEST_GAP, EAST_GAP } = await import('/src/world/grabenCamp.ts');
    const tiles = s.children.list.filter(image => image.name === 'map-art-background');
    const native = tiles.length === 6 && tiles.every(tile => tile.scaleX === 1 && tile.scaleY === 1);
    const fences = CAMP_BARRICADES.every(({ x }, i) => s.children.getByName('camp-barricade-' + (i + 1)).frame.name === 'palisade'
      && !s.walkArea.contains(x, CAMP_DEFENSE_Y));
    const lanes = [WEST_GAP, EAST_GAP].every(gap => s.walkArea.contains(gap.x, CAMP_DEFENSE_Y));
    const table = s.children.getByName('roster-table').frame.name;
    const spar = [...s.encounters.byDefinition].find(([d]) => d.id === 'pio-spar')[1];
    s.player.placeAt(1400, 1010); step(6);
    const started = !!spar.run, hp = s.player.hp;
    const poses = new Set();
    let missed = 0;
    for (let i = 0; i < 4000 && spar.run; i++) {
      const run = spar.run;
      missed = Math.max(missed, run.misses);
      // 첫 차례는 막지 않아 한 번 놓치고, 그다음부터는 휘두르는 순간 막는다
      if (missed > 0 && run.phase === 'strike') { s.blocking = true; s.parryReadyAt = 0; s.parryStartedAt = s.now; s.parryUntil = s.now + 300; }
      step(1);
      const pose = s.npcById('pio').currentStoryAction;
      if (pose) poses.add(pose);
    }
    const motion = [0, 1, 2].every(round => ['ready', 'strike'].every(phase => poses.has('spar-branch-' + round + '-' + phase)));
    const recovered = [...poses].some(pose => pose.endsWith('-recover'));
    const restored = s.npcById('pio').currentStoryAction === undefined;
    const ready2 = stepOf('pio-spar'), unhurt = s.player.hp === hp;
    talk('npc-pio'); flush();
    return { rulesArt, sock, campCast, native, fences, lanes, table, motion, recovered, restored, started, missed, unhurt, ready2, end: stepOf('pio-spar') };
  })()`, 110000);
  assert.deepEqual(result, { rulesArt: true, sock: 'done', campCast: true, native: true, fences: true, lanes: true, table: 'roster-table', motion: true, recovered: true, restored: true, started: true, missed: 1, unhurt: true, ready2: 1, end: 'done' });
});


test('12장 모닥불: 기존 브람 시트가 실제 야영지 불 옆에 나온다', { timeout: 60000 }, async () => {
  await load('graben-camp&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    const { CAMPFIRE_SAVE_KEY } = await import('/src/story/campfireTalks.ts');
    __saves.removeItem(CAMPFIRE_SAVE_KEY);
    await open('graben-camp', 'ten-bells', { x: 1050, y: 1230, step: 0 });
    talk('npc-hanna'); flush();
    s.storyChoice.accept(); step(4);
    const partner = s.children.getByName('campfire-partner');
    const fire = s.children.getByName('graben-camp-fire');
    return { partner: partner?.texture.key, gesture: partner?.frame.name === s.transitions.campfireStage?.otherArt?.frames[3]?.name,
      noLamp: !s.children.getByName('campfire-lamp'),
      staged: s.transitions.campfireStage?.fire.x === fire.x && s.transitions.campfireStage?.fire.y === fire.y,
      standingHidden: !s.npcById('bram')?.visible };
  })()`);
  assert.deepEqual(result, { partner: 'campfire-bram-pose', gesture: true, noLamp: true, staged: true, standingHidden: true });
});

/** 13장: 파쇄 일격을 (dx, dy) 쪽으로 진짜로 쓴다 */
const SHATTER_KIT = `
  const shatter = (x, y, dx, dy) => { s.player.placeAt(x, y); s.player.invulnerableUntil = s.now + 5000; s.shatterSkill.host.input = () => ({ x: dx, y: dy });
    for (let i = 0; i < 1500 && !s.shatterSkill.ready(s.now); i++) { s.player.invulnerableUntil = s.now + 5000; step(1); } s.player.placeAt(x, y);
    if (!s.shatterSkill.start(s.now)) throw Error('파쇄 일격을 쓸 수 없다');
    const hero = s.player.sprite;
    const charge = hero.image.frame.name;
    let contact = false;
    for (let i = 0; i < 200 && s.shatterSkill.active; i++) {
      s.player.invulnerableUntil = s.now + 200; step(1);
      if (hero.image.frame.name === 'shatter-side-1' && s.children.getByName('shatter-impact').visible) contact = true;
    }
    return { charge, contact };
  };
`;

test('13장 메인 1: 세 군데에서 두드려 사람들을 찾고, 칼이 안 드는 돌 언덕 앞에서 잃는 것 없이 물러난다', { timeout: 120000 }, async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { KNOCK_GAPS, KNOCK_SPOTS } = await import('/src/story/stoneKnock.ts');
    const { HILL, STONE_CLAD_ARENA } = await import('/src/world/stoneGorge.ts');
    const at = () => stepOf('knock-in-stone');
    await open('graben-camp', 'knock-in-stone', { x: 2300, y: 1100, step: 0 });
    const shut = !!s.exitBlockReason(s.map.exits.find(e => e.to === 'stone-gorge'));
    s.scene.restart({ map: 'graben', at: { x: 1144, y: 1000 } }); await ready('graben');
    talk('npc-kairen'); flush(); await ready('stone-gorge');
    const people = ['kairen', 'iris', 'graben-mason'].every(id => s.npcById(id)), leave = !!s.exitBlockReason(s.map.exits[0]);
    talk('story-gorge-cracked-wall'); flush();
    s.player.placeAt(KNOCK_SPOTS[0].x, KNOCK_SPOTS[0].y); step(3); const greeted = s.dialogue.isOpen; flush();
    const gaps = () => s.stages.liveSpots.filter(p => p.id.startsWith('gorge-gap')).length, early = gaps();
    let knockChips = false;
    KNOCK_SPOTS.forEach((_, i) => {
      s.stages.use('gorge-knock-' + i);
      knockChips ||= !!s.children.getByName('quarry-chips')?.visible;
      step(300);
    });
    const heard = gaps();
    s.stages.use('gorge-gap-' + KNOCK_GAPS.find(g => g.id !== 'wet-gap').id); flush(); const wrong = at();
    s.stages.use('gorge-gap-wet-gap'); flush(); const found = at();
    talk('story-narrow-gap'); flush();
    const gold = s.inventory.gold;
    s.player.placeAt(STONE_CLAD_ARENA.x - 400, HILL.y + 160); step(1);
    const risingArt = s.children.getByName('gorge-hill').frame.name;
    step(199);
    const hill = s.boss, full = hill?.character.hp === hill?.character.maxHp, title = !!s.children.getByName('boss-title-card')?.visible;
    const contact = hill.contactRule?.(false) ?? null;
    s.player.invulnerableUntil = 0; s.hurtPlayer(hill, 99999, '시험'); step(3);
    const talked = s.dialogue.isOpen; flush(); await ready('stone-gorge');
    const after = { step: at(), kept: gold > 0 && s.inventory.gold === gold, alive: s.player.alive, hp: s.player.hp === s.player.maxHp, floor: s.player.hpFloor, boss: !!s.boss, note: !!s.afterglowGlow };
    talk('npc-kairen'); flush();
    return { shut, people, leave, greeted, early, heard, knockChips, wrong, found, risingArt, hill: hill?.midBoss, full, title, blocked: contact?.blocked, talked, after, end: at(), next: stepOf('keystone') };
  })()`, 110000);
  assert.deepEqual(result, { shut: true, people: true, leave: true, greeted: true, early: 0, heard: 5, knockChips: true, wrong: 2, found: 3, risingArt: 'rise', hill: 'stone-clad', full: true, title: false, blocked: true, talked: true,
    after: { step: 5, kept: true, alive: true, hp: true, floor: 0, boss: false, note: false }, end: 'done', next: 0 });
});

test('13장 메인 2: 결을 읽어 돌 셋을 가르고, 브람에게 파쇄 일격을 배워 금 간 벽을 깬다', { timeout: 120000 }, async () => {
  await load('stone-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${SHATTER_KIT}
    const { GRAIN_STONES } = await import('/src/story/stoneGrain.ts');
    const { GRAIN_STONE_SPOTS, MINE_WALL } = await import('/src/world/stoneGorge.ts');
    const at = () => stepOf('keystone');
    await open('stone-gorge', 'keystone', { x: 900, y: 1000, step: 0 });
    talk('npc-graben-mason'); flush();
    s.player.placeAt(GRAIN_STONE_SPOTS[0].x + 110, GRAIN_STONE_SPOTS[0].y + 60); step(3); flush();
    const dry = s.stages.liveSpots.map(p => p.id), slab = s.children.getByName('grain-stone-1');
    const dryFrame = slab.frame.name;
    s.stages.use('gorge-pour'); const wetFrame = slab.frame.name, water = s.children.getByName('water-pour').visible; step(400);
    const wrongLine = GRAIN_STONES[0].lines.findIndex((_, i) => i !== GRAIN_STONES[0].grain);
    s.stages.use('gorge-strike-' + wrongLine + '-0'); const chipped = s.dialogue.isOpen, chipEffect = s.children.getByName('quarry-chips').visible; flush();
    // 틀리면 결이 바뀌므로 지금 돌의 결을 규칙에서 읽는다
    const { STONE_GORGE_STAGE } = await import('/src/world/stages/stoneGorge.ts');
    const rule = s.stages.get(STONE_GORGE_STAGE).grain.grain;
    for (const _ of GRAIN_STONES) { s.stages.use('gorge-pour'); step(400); s.stages.use('gorge-strike-' + rule.grain + '-0'); flush(); }
    const whole = s.stages.liveSpots.map(p => p.id), still = at(), splitFrame = slab.frame.name;
    s.stages.use('gorge-whole-stone'); flush();
    const bounced = at();
    talk('npc-kairen'); flush(); await ready('graben-camp');
    talk('npc-toma'); flush(); const known = s.learnedSkills.length;
    talk('npc-bram');
    let charged = false, lessonHit = false;
    for (let i = 0; i < 80 && s.dialogue.isOpen; i++) {
      const lessonStone = s.children.getByName('shatter-lesson-stone');
      charged ||= lessonStone.visible && s.player.sprite.image.frame.name === 'shatter-side-0';
      lessonHit ||= lessonStone.frame.name === 'lesson-split' && !!s.children.getByName('shatter-hit')?.visible;
      s.dialogue.advance(); step(4);
    }
    await ready('stone-gorge');
    const learned = [...s.learnedSkills], back = at(), wall = s.children.getByName('gorge-mine-wall').texture.key;
    s.learnedSkills = learned;
    shatter(MINE_WALL.x, MINE_WALL.y + 90, 0, -1); flush(); await ready('stone-gorge', () => stepOf('keystone') === 6);
    const open6 = s.children.getByName('gorge-mine-wall').texture.key, door = s.interactables.some(p => p.id === 'gorge-mine-door');
    talk('npc-graben-mason'); flush(); await ready('old-mine');
    return { dry, dryFrame, wetFrame, splitFrame, water, chipped, chipEffect, charged, lessonHit, whole, still, bounced, known, learned, back, wall, open6, door, end: at(), next: stepOf('stone-wearer') };
  })()`, 110000);
  assert.deepEqual(result, { dry: ['gorge-pour'], dryFrame: 'slab-dry', wetFrame: 'slab-wet', splitFrame: 'slab-split', water: true, chipped: true, chipEffect: true, charged: true, lessonHit: true, whole: ['gorge-whole-stone'], still: 1, bounced: 2, known: 0, learned: ['shatter'], back: 5,
    wall: 'gorge-mine-wall-closed', open6: 'gorge-mine-wall-open', door: true, end: 'done', next: 0 });
});

test('13장 메인 3: 카이렌이 백을 세는 동안 받침돌 셋을 깨고, 돌을 껴입는 자를 쓰러뜨리면 이튿날 성문에 손님이 와 있다', { timeout: 120000 }, async () => {
  await load('old-mine&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${SHATTER_KIT}
    const { MINE_HEAPS } = await import('/src/combat/ceilingHold.ts');
    const { HEAP_SPOTS, HOLD_RETRY_AT, heapStone } = await import('/src/world/oldMine.ts');
    const { STONE_CLAD_ARENA } = await import('/src/world/stoneGorge.ts');
    const at = () => stepOf('stone-wearer');
    await open('old-mine', 'stone-wearer', { x: 330, y: 760, step: 0 });
    s.learnSkill('shatter'); step(3);
    const resting = s.npcById('quarry-mason-4').figure.texture.key;
    talk('npc-kairen'); flush(); step(5);
    const hold = [...s.encounters.byDefinition].find(([d]) => d.id === 'ceiling-hold')[1];
    const started = !!hold.run, pose = s.npcById('kairen').currentStoryAction, foes = s.enemies.filter(e => e.character.alive).length;
    const mason = s.npcById('graben-mason');
    const installFrames = new Set(), showMasonAction = mason.showActionFrame.bind(mason);
    mason.showActionFrame = (action, frame, flip) => {
      showMasonAction(action, frame, flip);
      if (mason.figure.texture.key === 'npc-graben-mason-install') installFrames.add(mason.figure.frame.name);
    };
    const carrying = mason.walking && mason.figure.texture.key === 'npc-graben-mason-carry';
    const grit = s.children.getByName('mine-grit').texture.key;
    const neutralStone = s.children.getByName('mine-stone-0-0').frame.name;
    const hit = (heap, stone) => {
      for (const e of [...s.enemies]) if (e.character.alive) e.kill();
      const p = heapStone(HEAP_SPOTS[heap], stone, MINE_HEAPS[heap].stones);
      const art = shatter(p.x - 70, p.y, 1, 0); step(2);
      return art;
    };
    const before = hold.run.count(s.now);
    const shatterArt = hit(0, MINE_HEAPS[0].keystone === 0 ? 1 : 0);
    const wrong = { opened: hold.run.opened, slipped: hold.run.count(s.now) - before > 5 };
    hit(0, MINE_HEAPS[0].keystone);
    const first = hold.run.opened;
    const collapse = !!s.children.getByName('quarry-chips')?.visible
      && !s.children.getByName('mine-prop-0').visible;
    const broken = s.children.getByName('mine-broken-keystone-0').visible;
    s.inventory = { ...s.inventory, gold: 432 };
    s.player.invulnerableUntil = 0; s.hurtPlayer(hold.foes.at(-1) ?? s.enemies[0], 99999, '시험'); step(1);
    const retry = { opened: hold.run.opened, back: Math.hypot(s.player.x - HOLD_RETRY_AT[1].x, s.player.y - HOLD_RETRY_AT[1].y) < 30, gold: s.inventory.gold, alive: s.player.alive };
    hit(1, MINE_HEAPS[1].keystone);
    const trapped = s.npcs.filter(n => n.def.id.startsWith('quarry-mason') || n.def.id === 'old-mason');
    const starts = trapped.map(n => n.x);
    hit(2, MINE_HEAPS[2].keystone);
    const lastHeap = s.children.getByName('mine-broken-keystone-2').visible;
    const beforeFarewell = !s.dialogue.isOpen && s.mapId === 'old-mine';
    step(76);
    const walking = trapped.filter((n, i) => n.walking && n.x < starts[i] - 20
      && n.figure.texture.key.startsWith('npc-' + n.def.id + '-')
      && (!n.currentStoryAction || (n.def.id === 'quarry-mason-4' && n.currentStoryAction === 'limp'))).length;
    const injured = s.npcById('quarry-mason-4');
    const limp = injured.walking && injured.figure.texture.key === 'npc-quarry-mason-4-limp';
    for (let i = 0; i < 900 && !s.dialogue.isOpen; i++) step(1);
    const masonInstall = [...installFrames].sort();
    const support = [0, 1, 2].every(index => s.children.getByName('mine-prop-' + index).visible);
    flush(); await ready('stone-gorge');
    const out = { step: at(), floor: s.player.hpFloor, masons: s.npcs.filter(n => n.def.id.startsWith('quarry-mason') || n.def.id === 'old-mason').length };
    const foreman = s.npcById('old-mason').figure.texture.key;
    talk('npc-old-mason'); const portrait = s.dialogue.portrait.texture.key; flush();
    s.player.placeAt(STONE_CLAD_ARENA.x - 300, STONE_CLAD_ARENA.y + 120); step(200);
    const boss = s.boss, bossName = boss?.midBoss, hillGone = !s.children.getByName('gorge-hill').visible;
    const art = boss.character.sprite.image.texture.key.startsWith('monster-stone-clad-');
    const plate = s.children.getByName('clad-paw').texture.key;
    const skills = boss.skillsOf('stone-clad'), painter = skills.painter;
    const body = boss.character, aim = { x: 1, y: 0 };
    const view = { body, aim, height: boss.stats.height, armor: skills.armor, rocks: [], shards: [], arena: skills.arena, opened: false };
    const show = (kind, stepName, extra = {}) => painter.draw({
      ...view, cast: { at: s.now - 35, round: 0, beats: [{ kind }], step: stepName, ...extra },
    }, s.now);
    const cut = s.children.getByName('clad-cut'), trail = s.children.getByName('clad-burrow-trail');
    const attackArt = ['dash', 'upper', 'tail'].map(kind => {
      show(kind, 'strike', { from: { x: body.x - 100, y: body.y } });
      return cut.visible && cut.frame.name;
    });
    show('dash', 'run', { hidden: true, from: body, to: { x: body.x + 100, y: body.y } });
    const trailFrame = trail.visible && trail.frame.name;
    const rows = { axis: 'x', from: skills.arena.x, width: 120, parity: 0 };
    show('spikes', 'strike', { rows });
    painter.rise({ x: body.x, y: body.y }, s.now);
    painter.draw(view, s.now + 60);
    const rockArt = [...new Set(s.children.list.filter(part => part.name === 'clad-rising-stone' && part.visible)
      .map(part => part.frame.name))].sort();
    painter.crash(body, s.now);
    const impact = s.children.getByName('crash-fissure');
    const crash = impact.visible && ['crash-fissure', 'crash-wave', 'crash-dust'].map((_, i) => {
      painter.draw(view, s.now + i * 160);
      return impact.frame.name;
    });
    s.absorbSystem.reflect(boss, s.player.x, s.player.y, 1, 0, false, 1, s.now);
    const returned = s.children.getByName('clad-return-stone'), edge = s.children.getByName('clad-return-edge');
    const reflectedArt = returned?.visible && edge?.visible && returned.frame.name === 'falling';
    s.absorbSystem.shots.length = 0;
    s.absorbSystem.updateShots(s.now, 0);
    const returnedCleared = !returned?.visible && !edge?.visible;
    painter.clear();
    painter.stand(body);
    s.player.invulnerableUntil = s.now + 1e6;
    s.resolveEnemyHit(boss, boss.character.hurt(1e7), 1, 0, 0); step(400); flush();
    const felled = at(), lies = s.children.getByName('fallen-clad').visible;
    talk('story-claw-marks'); const scars = s.dialogue.illustration.texture.key; flush(); await ready('stone-gorge', () => at() === 5);
    talk('npc-kairen'); flush(); await ready('graben');
    const morning = at();
    talk('npc-graben-gatekeeper'); flush();
    return { started, pose, carrying, masonInstall, collapse, foes, grit, neutralStone, resting, foreman, portrait, shatterArt, wrong, first, support, broken, retry, lastHeap, beforeFarewell, walking, limp, out, bossName, hillGone, art, plate, attackArt, trailFrame, rockArt, crash, reflectedArt, returnedCleared, felled, lies, scars, morning, end: at() };
  })()`, 110000);
  assert.deepEqual(result, { started: true, pose: 'ceiling-brace', carrying: true, masonInstall: ['install-0', 'install-1', 'install-2'], collapse: true, foes: result.foes, grit: 'mine-rescue', neutralStone: 'plain-keystone', resting: 'npc-quarry-mason-4-rest', foreman: 'npc-old-mason-cardinal', portrait: 'portrait-old-mason', shatterArt: { charge: 'shatter-side-0', contact: true }, wrong: { opened: 0, slipped: true }, first: 1, support: true, broken: true, retry: { opened: 1, back: true, gold: 432, alive: true },
    lastHeap: true, beforeFarewell: true, walking: 5, limp: true, out: { step: 2, floor: 0, masons: 5 }, bossName: 'stone-clad', hillGone: true, art: true, plate: 'stone-clad-armor', attackArt: ['dash', 'upper', 'tail'], trailFrame: 'burrow', rockArt: ['pillar', 'spike'], crash: ['crash-fissure', 'crash-wave', 'crash-dust'], reflectedArt: true, returnedCleared: true, felled: 4, lies: true, scars: 'stone-clad-claw-marks', morning: 6, end: 'done' });
  assert.ok(result.foes > 0);
});

test('13장 서브와 숨은 굴: 돌탑 일곱 개를 쌓고, 예전 금 간 벽을 깨면 굴 안에 한 번만 여는 상자가 있다', { timeout: 120000 }, async () => {
  await load('stone-gorge&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${SHATTER_KIT}
    const { TOWER_STONES, StoneTower, TOWER_PLACES } = await import('/src/story/stoneTower.ts');
    const { HIDDEN_GATES } = await import('/src/world/gates.ts');
    await open('stone-gorge', 'stone-wearer', { x: 1180, y: 1660, step: 6 }, {});
    const done = { ...s.quests, 'stone-wearer': { status: 'done', count: 1, step: 6 }, 'stone-tower': { status: 'active', count: 0, step: 0 } };
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: done }));
    s.scene.restart({ map: 'stone-gorge', at: { x: 1180, y: 1660 } }); await ready('stone-gorge');
    // 규칙 모듈로 무너지지 않는 답을 찾은 뒤, 창에서 그대로 고른다
    const solve = (picks) => { const t = new StoneTower(); for (const [f, p] of picks) if (['narrow', 'leaned'].includes(t.lay(f, p))) return undefined; if (t.done) return picks;
      for (const f of [false, true]) for (const { place } of TOWER_PLACES) { const r = solve([...picks, [f, place]]); if (r) return r; } };
    const picks = solve([]);
    for (const [flipped, place] of picks) { talk('story-stone-tower'); pick((flipped ? '뒤집어서 ' : '그대로 ') + TOWER_PLACES.find(p => p.place === place).label); }
    const laid = picks.length === TOWER_STONES.length, tower = stepOf('stone-tower');
    const towerArt = s.children.getByName('tower-stone-7').texture.key;
    talk('npc-old-mason'); flush();
    const plumb = JSON.stringify(s.character).includes('mason-plumb');
    s.learnSkill('shatter'); step(3);
    s.scene.restart({ map: 'west-forest', at: { x: 400, y: 1100 } }); await ready('west-forest');
    const gate = HIDDEN_GATES.filter(g => g.needs === 'shatter').length === 5, wall = s.interactables.find(p => p.needs === 'shatter');
    for (const e of [...s.enemies]) if (e.character.alive) e.kill();
    let broke = false;
    for (const [x, y] of [[90, 0], [0, 90], [-90, 0], [0, -90]]) { if (broke || !s.walkArea.contains(wall.x + x, wall.y + y)) continue; shatter(wall.x + x, wall.y + y, -Math.sign(x), -Math.sign(y)); flush(); step(5); broke = !s.interactables.some(p => p.needs === 'shatter'); }
    const door = s.interactables.find(p => p.enter?.to === 'forest-cave');
    s.scene.restart({ map: 'forest-cave' }); await ready('forest-cave');
    const gold = s.inventory.gold;
    s.stages.use('hidden-cache'); flush(); step(3);
    const got = s.inventory.gold - gold; s.stages.use('hidden-cache'); flush();
    return { laid, tower, towerArt, sub: stepOf('stone-tower'), plumb, gate, broke, door: !!door, got, twice: s.inventory.gold - gold };
  })()`, 110000);
  assert.deepEqual(result, { laid: true, tower: 1, towerArt: 'quarry-tower', sub: 'done', plumb: true, gate: true, broke: true, door: true, got: 800, twice: 800 });
});

test('14장 메인 1: 같은 이름을 아는 두 사람을 모셔 라젠을 들이고, 휴가를 얻어 해받이 마을에 닿는다', { timeout: 120000 }, async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { WITNESSES } = await import('/src/story/twoVouchers.ts');
    const at = () => stepOf('leaning-guest');
    const vouch = name => { talk('story-gate-vouch'); pick(name + '에게 부탁한다'); };
    await open('graben', 'leaning-guest', { x: 1500, y: 1500, step: 0 });
    const outside = s.npcById('razen').y > 1200, table = !!s.children.getByName('vouch-table');
    talk('npc-razen'); flush();
    vouch('의무병'); vouch('서기관'); vouch('잡화 상인');
    const second = (talk('story-gate-vouch'), s.storyChoice.picks.length); s.storyChoice.close?.(); step(2);
    vouch('석공'); const cleared = at();
    vouch('석공'); vouch('대장장이'); step(5); await ready('graben', () => s.player.y < 1200);
    const inside = s.npcById('razen').y < 1200, entered = at();
    talk('npc-razen'); const letter = s.dialogue.illustration?.visible ?? false; flush();
    const iris = !!s.npcById('iris');
    s.scene.restart({ map: 'graben-street' }); await ready('graben-street');
    talk('npc-iris'); flush();
    s.scene.restart({ map: 'graben', at: { x: 1250, y: 900 } }); await ready('graben');
    const beside = !!s.npcById('iris');
    talk('npc-kairen'); flush(); await ready('sunlit-village');
    return { outside, table, witnesses: WITNESSES.length, second, cleared, inside, entered, iris, beside, end: at(), next: stepOf('sun-village') };
  })()`, 110000);
  assert.deepEqual(result, { outside: true, table: true, witnesses: 5, second: 4, cleared: 1, inside: true, entered: 2, iris: false, beside: true, end: 'done', next: 0 });
});

test('14장 메인 2: 저녁을 먹고 불빛 말을 읽어 답하고, 덧문이 열리는 동안 등불을 지키면 아침에 옛 글자를 베낀다', { timeout: 170000 }, async () => {
  await load('sunlit-village&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { LIGHT_WORDS, TOWER_MESSAGE, LIGHT_REPLY, beatText, lightWord } = await import('/src/story/lightWords.ts');
    const { SHUTTER_ARENA, SIGNAL_STAND } = await import('/src/world/sunlitVillage.ts');
    const at = () => stepOf('sun-village'), label = w => w.text + ' (' + beatText(w.beats) + ')';
    __saves.setItem('untitled-rpg.guide', JSON.stringify([...(JSON.parse(__saves.getItem('untitled-rpg.guide') ?? '[]')), 'shutter-watch']));
    await open('sunlit-village', 'sun-village', { x: 1700, y: 1600, step: 0 });
    const stand = s.children.getByName('signal-stand');
    const props = stand.texture.key === 'sunlit-signal-art' &&
      s.children.getByName('village-mirror-1').texture.key === 'sunlit-signal-art';
    const buildings = ['sunlit-jorn-house', 'sunlit-cellar'].every(key =>
      s.children.getByName('village-prop-' + key)?.texture.key === key);
    const villagers = ['sun-villager-a', 'sun-villager-b'].every(id =>
      s.textures.exists('npc-' + id + '-idle') && s.textures.exists('portrait-' + id));
    const jorn = s.npcById('jorn').figure.texture.key.startsWith('npc-jorn-');
    talk('npc-jorn'); const jornPortrait = s.dialogue.portrait.texture.key; flush();
    step(12);
    const jornWalking = s.npcById('jorn').walking;
    talk('npc-iris'); flush();
    const supper = s.children.getByName('sun-pool').visible === false &&
      s.children.getByName('supper-table').visible && s.children.getByName('supper-table').texture.key === 'sunlit-supper-table';
    talk('story-supper-table'); flush(); await ready('sunlit-village', () => at() === 3);
    let blink = 0, was = false; const tower = s.children.getByName('far-tower-light');
    for (let i = 0; i < 250; i++) { step(1, 32); if (tower.visible !== was) { was = tower.visible; blink++; } }
    talk('story-light-words'); pick(label(LIGHT_WORDS.find(w => w.id !== TOWER_MESSAGE[0]))); const wrong = at();
    for (const id of TOWER_MESSAGE) { talk('story-light-words'); pick(label(lightWord(id))); }
    talk('story-light-words'); pick('길게 연다');
    for (const beat of lightWord(LIGHT_REPLY).beats) { talk('story-light-words'); pick(beat === 's' ? '짧게 연다' : '길게 연다'); }
    const answered = at();
    const lantern = s.children.getByName('shutter-lantern');
    const loadedBeforeFight = s.textures.exists('monster-wall-climber-walk_cardinal');
    const enc = [...s.encounters.byDefinition].find(([d]) => d.id === 'shutter-watch')[1];
    s.inventory = { ...s.inventory, gold: 321 };
    s.player.placeAt(SHUTTER_ARENA.x, SHUTTER_ARENA.y + 60); step(8);
    const started = !!enc.run, hushed = s.npcById('iris').spot && !s.interactables.some(p => p.id === 'npc-iris');
    const guard = () => { s.player.invulnerableUntil = s.now + 5000; };
    let foes = 0, openArt = false, blindArt = false, fell = false, descending = false, landed = false;
    const clear = () => { for (const e of [...s.enemies]) if (e.character.alive) e.kill(); };
    for (let i = 0; i < 4000 && enc.sentWords < 1; i++) {
      guard(); step(1, 32);
      const live = s.enemies.filter(e => e.character.alive);
      foes = Math.max(foes, live.length);
      descending ||= s.children.list.some(part => part.name === 'wall-climber-motion' && part.visible && part.frame.name.startsWith('descent-'));
      landed ||= live.length > 0 && s.children.list.some(part => part.name === 'quarry-chips' && part.visible);
      openArt ||= lantern.frame.name === 'lantern-open' && s.npcById('iris').currentStoryAction === 'shutter-open'
        && s.npcById('jorn').currentStoryAction === 'mirror-turn';
      blindArt ||= live.some(e => e.character.sprite.image.frame.name.startsWith('climber-blind-'));
      if (!fell && enc.run?.open && live.length) {
        const c = live[0].character, from = { x: c.x, y: c.y };
        c.placeAt(SIGNAL_STAND.x + 45, SIGNAL_STAND.y);
        enc.showClimbers(true, { x: c.x + 400, y: c.y }, s.now);
        fell = c.sprite.image.frame.name.startsWith('climber-lamp-') &&
          c.sprite.image.texture.key === 'monster-wall-climber-walk_cardinal';
        enc.showClimbers(false, s.player, s.now);
        blindArt ||= c.sprite.image.frame.name.startsWith('climber-blind-');
        c.placeAt(from.x, from.y);
        enc.showClimbers(true, s.player, s.now);
      }
      if (i % 100 === 99) clear();
    }
    for (let i = 0; i < 400 && !s.enemies.some(e => e.character.alive); i++) step(1);
    s.player.invulnerableUntil = 0; s.hurtPlayer(s.enemies.find(e => e.character.alive), 99999, '시험'); step(1);
    const retry = { gold: s.inventory.gold, alive: s.player.alive, hp: s.player.hp === s.player.maxHp, words: enc.sentWords, note: !!s.afterglowGlow, step: at() };
    s.player.placeAt(SHUTTER_ARENA.x, SHUTTER_ARENA.y + 60); step(3);
    const resumed = enc.run?.word;
    for (let i = 0; i < 6000 && !s.dialogue.isOpen; i++) { guard(); step(1, 32); if (i % 20 === 0) clear(); }
    flush(); await ready('sunlit-village', () => at() === 5);
    const floor = s.player.hpFloor;
    const singing = s.npcById('nora').figure.texture.key === 'npc-nora-song';
    talk('npc-nora'); const noraPortrait = s.dialogue.portrait.texture.key; flush();
    const carved = s.children.getByName('old-stone')?.texture.key === 'sunlit-old-stone';
    step(28, 32);
    const dawn = s.children.getByName('old-stone-mirror-beam')?.visible
      && s.children.getByName('old-stone-letters').alpha > .95;
    talk('story-old-stone'); flush(); talk('npc-iris'); flush(); await ready('graben-street');
    return { props, buildings, villagers, jorn, jornPortrait, jornWalking, loadedBeforeFight, openArt, blindArt, fell, singing, noraPortrait, supper, blink: blink > 4, wrong, answered, started, hushed, foes, retry, resumed, floor, carved, descending, landed, dawn, end: at(), mirror: s.inventory.items['iris-signal-mirror'] ?? 0, next: stepOf('half-read-letter') };
  })()`, 155000);
  assert.deepEqual(result, { props: true, buildings: true, villagers: true, jorn: true, jornPortrait: 'portrait-jorn', jornWalking: true, loadedBeforeFight: true,
    openArt: true, blindArt: true, fell: true, singing: true, noraPortrait: 'portrait-nora', supper: true, blink: true, wrong: 3, answered: 4, started: true, hushed: true, foes: 2,
    retry: { gold: 321, alive: true, hp: true, words: 1, note: false, step: 4 }, resumed: 1, floor: 0, carved: true, descending: true, landed: true, dawn: true, end: 'done', mirror: 1, next: 0 });
});

test('14장 메인 3: 노래로 옛 글자 넷을 맞추고, 편지를 부친 밤 이리스와 종탑에 오르면 해 뜨기 전 숙소에서 장이 끝난다', { timeout: 120000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { OLD_LETTERS, MEANINGS } = await import('/src/story/oldLetters.ts');
    const at = () => stepOf('half-read-letter'), name = id => '「' + MEANINGS.find(m => m.id === id).text + '」';
    await open('graben-street', 'half-read-letter', { x: 1450, y: 1600, step: 0 });
    talk('npc-razen'); flush();
    talk('story-old-letters');
    const paper = s.children.getByName('street-unfolded-letter');
    const card = s.children.getByName('old-letter-card');
    const letterArt = paper.visible && card.visible && paper.texture.key === 'chapter14-unfolded-letter' && card.texture.key === paper.texture.key;
    pick(name('water')); const wrong = at();
    for (const letter of OLD_LETTERS) { talk('story-old-letters'); pick(name(letter.answer)); }
    const read = at();
    talk('npc-razen'); flush();
    s.scene.restart({ map: 'in-graben-barracks' }); await ready('in-graben-barracks');
    talk('story-letter-desk');
    const desk = s.dialogue.illustration.visible && s.dialogue.illustration.texture.key === 'dialogue-chapter14-letter-desk';
    flush(); await ready('graben-street', () => at() === 4);
    const night = { exits: s.map.exits.every(e => !!s.exitBlockReason(e)), people: s.npcs.map(n => n.def.id) };
    talk('story-bell-tower-night');
    const summit = new Set();
    let persistent = true;
    for (let i = 0; i < 80 && s.dialogue.isOpen; i++) {
      persistent &&= s.dialogue.backdrop.visible && s.dialogue.backdrop.texture.key === 'graben-tower-view-art';
      if (s.dialogue.illustration.visible) summit.add(s.dialogue.illustration.texture.key);
      s.dialogue.advance(); step(4);
    }
    persistent &&= !s.dialogue.backdrop.visible;
     talk('npc-iris'); flush(); await ready('in-graben-barracks');
    const map = s.mapId; step(5);
    return { letterArt, wrong, read, desk, persistent, summit: [...summit], night, map, end: at() };
  })()`, 110000);
  assert.deepEqual(result, { letterArt: true, wrong: 1, read: 2, desk: true, persistent: true,
    summit: ['chapter6-sia-wax-note', 'chapter6-sia-unlit-lantern', 'dialogue-chapter14-notebook'], night: { exits: true, people: ['iris'] }, map: 'in-graben-barracks', end: 'done' });
});

test('14장 서브: 꾸러미를 열면 라젠이 다시 묶어 주고, 국 솥은 물 둘에 감자 하나처럼 간과 건더기가 함께 맞아야 끝난다', { timeout: 120000 }, async () => {
  await load('graben-camp&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}
    const { SOUP_ORDER, SOUP_THINGS, SoupPot } = await import('/src/story/soupTaste.ts');
    await open('graben-camp', 'half-read-letter', { x: 620, y: 1480, step: 0 }, { 'sealed-parcel': { status: 'active', count: 0, step: 0 }, 'ladle-and-half': { status: 'active', count: 0, step: 0 } });
    const stranger = s.npcById('parcel-stranger').figure.texture.key;
    const pot = s.children.getByName('camp-soup-pot').texture.key;
    talk('story-parcel-stranger');
    const peekChoice = s.storyChoice.picks.findIndex(o => o.label === '한 번만 열어 본다');
    s.storyChoice.choose(peekChoice); step(2);
    const illustrated = new Set();
    for (let i = 0; i < 30 && s.dialogue.isOpen; i++) {
      if (s.dialogue.illustration.visible) illustrated.add(s.dialogue.illustration.texture.key);
      s.dialogue.advance(); step(4);
    }
    const peeked = stepOf('sealed-parcel');
    talk('story-parcel-stranger'); pick('봉한 채로 지킨다'); const kept = stepOf('sealed-parcel');
    talk('npc-benya'); flush();
    const recipes = [];
    for (const a of SOUP_ORDER) for (const b of SOUP_ORDER) for (const c of SOUP_ORDER) { const pot = new SoupPot(); pot.add(a); pot.add(b); if (pot.add(c) === 'right') recipes.push([a, b, c]); }
    for (let i = 0; i < 3; i++) { talk('story-camp-soup'); pick(SOUP_THINGS.bread.label); } const salty = stepOf('ladle-and-half');
    for (const id of recipes[0]) { talk('story-camp-soup'); pick(SOUP_THINGS[id].label); } const right = stepOf('ladle-and-half');
    s.scene.restart({ map: 'graben-street' }); await ready('graben-street');
    // 라젠은 메인 이야기를 먼저 꺼내고, 다시 말을 걸면 꾸러미 이야기를 한다
    talk('npc-razen'); flush(); talk('npc-razen'); flush(); talk('npc-iris'); flush();
    s.scene.restart({ map: 'graben-camp', at: { x: 1000, y: 1300 } }); await ready('graben-camp');
    talk('npc-hanna'); flush();
    return { stranger, pot, illustrated: [...illustrated], peeked, kept, salty, right, recipes: recipes.length > 0,
      parcel: stepOf('sealed-parcel'), knot: JSON.stringify(s.character).includes('untied-knot'), ladle: stepOf('ladle-and-half') };
  })()`, 110000);
  assert.deepEqual(result, { stranger: 'npc-parcel-stranger-idle', pot: 'camp-soup-pot',
    illustrated: ['dialogue-chapter14-parcel-open', 'dialogue-chapter14-parcel-sealed'],
    peeked: 0, kept: 1, salty: 0, right: 1, recipes: true, parcel: 'done', knot: true, ladle: 'done' });
});

test('장 카드 원화와 12~14장 보상 아이콘이 연결된다', async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    const s = window.__game.scene.getScene('game');
    const art = () => s.children.getByName('chapter-card-art')?.texture.key ?? null;
    // 그림은 그 카드가 뜰 때 불러온다
    const drawn = async stage => { for (let i = 0; i < 400 && !art(); i++) { s.load.update?.(); await new Promise(r => setTimeout(r, 10)); stage.update(1); } return art(); };
    const before = s.textures.exists('chapter-card-graben-day');
    s.transitions.replayChapter(12);
    const stage = s.transitions.chapterStage;
    stage.update(1500);
    const day = await drawn(stage);
    stage.press();
    stage.update(450);
    const night = await drawn(stage);
    stage.update(1500);
    stage.press();
    stage.update(450);
    const cleared = art() === null;
    const icons = ['graben-guest-token', 'knights-spare-socks', 'graben-wall-seal', 'pio-wood-charm', 'graben-bounty-badge']
      .every(id => s.textures.get('icon:items/' + id).getSourceImage().width === 192);
    const beforeQuarry = s.textures.exists('chapter-card-quarry-day');
    s.transitions.replayChapter(13);
    const quarryStage = s.transitions.chapterStage;
    quarryStage.update(1500);
    const quarry = await drawn(quarryStage);
    quarryStage.press();
    quarryStage.update(450);
    const dusk = await drawn(quarryStage);
    const quarryIcons = ['ice-bead-necklace', 'mason-plumb', 'knocking-stone']
      .every(id => s.textures.get('icon:items/' + id).getSourceImage().width === 256);
    quarryStage.update(1500);
    quarryStage.press();
    quarryStage.update(450);
    const beforeLetter = s.textures.exists('chapter-card-graben-gate-dawn');
    s.transitions.replayChapter(14);
    const letterStage = s.transitions.chapterStage;
    const letterStart = await drawn(letterStage);
    letterStage.update(1500);
    letterStage.press();
    letterStage.update(450);
    const letterEnd = await drawn(letterStage);
    letterStage.update(1500);
    letterStage.press();
    letterStage.update(450);
    const earlyCards = [];
    for (const chapter of [2, 5, 6, 10]) {
      s.transitions.replayChapter(chapter);
      const card = s.transitions.chapterStage;
      if (chapter === 6) earlyCards.push(await drawn(card));
      card.update(1500);
      card.press();
      card.update(450);
      if (chapter !== 6) earlyCards.push(await drawn(card));
      card.update(1500);
      card.press();
      card.update(450);
    }
    return { before, beforeQuarry, day, night, cleared, icons, quarry, dusk, quarryIcons, beforeLetter, letterStart, letterEnd, earlyCards };
  })()`);
  assert.deepEqual(result, { before: false, beforeQuarry: false, day: 'chapter-card-graben-day', night: 'chapter-card-graben-night',
    cleared: true, icons: true, quarry: 'chapter-card-quarry-day', dusk: 'chapter-card-quarry-dusk', quarryIcons: true,
    beforeLetter: false, letterStart: 'chapter-card-graben-gate-dawn', letterEnd: 'chapter-card-graben-window-dawn',
    earlyCards: ['chapter-card-ferry-dawn', 'chapter-card-spring-promise', 'dialogue-rowen-homecoming', 'chapter-card-ward-lantern'] });
});

test('11장 원화: 이리스의 초상화와 밧줄 갈고리 자세가 협곡에서 연결된다', async () => {
  await load('pilgrim-gorge&chapter11-art=iris');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const iris = s.npcById('iris');
    const idle = iris.figure.texture.key;
    s.openDialogue(iris.spot);
    const portrait = s.dialogue.portrait.texture.key;
    while (s.dialogue.isOpen) s.dialogue.advance();
    iris.faceTowards(iris.x + 100, iris.y - 100);
    const diagonal = iris.figure.texture.key;
    s.stages.use('iris-hook-preview');
    const hooks = [0, 220, 440, 660].map(ms => {
      s.stages.update(s.now + ms, 0);
      return iris.currentStoryAction ?? null;
    });
    return { idle, portrait, diagonal, hooks };
  })()`);
  assert.deepEqual(result, {
    idle: 'npc-iris-idle', portrait: 'portrait-iris', diagonal: 'npc-iris-diagonal',
    hooks: ['hook-ready', 'hook-cast', 'hook-pull', null],
  });
});

test('11장 원화: 이리스 손님 동료의 걷기와 찌르기, 방어 그림이 전환된다', async () => {
  await load('south-field&companion=iris');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const c = s.companion;
    const frame = () => [c.figure.texture.key, c.figure.frame.name];
    c.setCutsceneReady(c.x + 1);
    const guard = frame();
    c.placeAt(s.player.x - 240, s.player.y);
    c.followHero(s.player, 0.1, 200, s.walkArea, { kind: 'move', x: 1, y: 0, scale: 1 }, s.player);
    const walk = frame();
    const targets = [{ id: 0, alive: true, attacking: false, x: c.x + 65, y: c.y }];
    const acts = { strike: () => {} };
    const at = s.now;
    c.updateCombat(at + 10, 0, targets, s.walkArea, () => true, acts);
    const ready = frame();
    c.updateCombat(at + 200, 0, targets, s.walkArea, () => true, acts);
    const strike = frame();
    return { guard, walk, ready, strike, saved: __saves.getItem('untitled-rpg.companion') };
  })()`);
  assert.deepEqual(result.guard, ['npc-iris-actions', 'back-to-back']);
  assert.equal(result.walk[0], 'npc-iris-cardinal');
  assert.deepEqual(result.ready, ['npc-iris-actions', 'preempt-ready']);
  assert.deepEqual(result.strike, ['npc-iris-actions', 'preempt-strike']);
  assert.notEqual(result.saved, 'iris');
});

test('11장 원화: 루미에라 병상 확인에서 꽃잎 벽이 나타났다 사라진다', async () => {
  // 앞 테스트의 진행이 남으면 깨어난 리네아가 나온다.
  await evaluate(`(() => { __saves.removeItem('untitled-rpg.quests'); return true; })()`);
  await load('in-white-spring-hospice-ward&chapter11-art=ward&companion=none');
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game');
    const visitor = s.npcById('lumiera');
    const sleeper = s.npcById('linea');
    const left = s.children.getByName('chapter-eleven-petal-wall-left');
    const right = s.children.getByName('chapter-eleven-petal-wall-right');
    const pose = () => [visitor.figure.frame.name, left.visible ? left.frame.name : null];
    const bedside = pose();
    s.openDialogue(visitor.spot);
    const portrait = s.dialogue.portrait.texture.key;
    while (s.dialogue.isOpen) s.dialogue.advance();
    s.stages.use('chapter-eleven-petal-wall');
    const sequence = [120, 420, 940, 1500].map(age => { s.stages.update(s.now + age, 0); return pose(); });
    return { bedside, sequence, portrait, sleeper: sleeper.figure.frame.name, gap: Math.round(right.x - left.x - left.displayWidth) };
  })()`);
  assert.deepEqual(result, {
    bedside: ['bedside', null], sequence: [['defend', 'rise'], ['defend', 'hold'], ['retreat', 'release'], ['bedside', null]],
    portrait: 'portrait-lumiera', sleeper: 'unconscious', gap: 104,
  });
});

test('그라벤 원화: 성문에 맞춰 길이 열리고 기사단 숙소 문으로 드나든다', { timeout: 90000 }, async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    const game = window.__game;
    const s = game.scene.getScene('game');
    let time = performance.now();
    const step = () => game.headlessStep(time += 16, 16);
    const art = name => s.children.getByName(name);
    // 앞 테스트가 남긴 진행에서는 성문이 이미 열려 있을 수 있어 처음 상태로 되돌린다
    s.quests = {};
    s.stages.sync(s.quests);
    const gate = art('graben-gate');
    const sealed = gate.texture.key === 'graben-gate-closed' && !s.walkArea.contains(1144, 1100);
    const ground = s.children.list.filter(o => o.name === 'map-art-background');
    const native = ground.length === 4 && ground.every(o => o.scaleX === 1 && o.scaleY === 1);
    const outside = ['graben-law-plaque', 'graben-worn-plaque', 'village-prop-graben-barracks'].map(name => art(name).texture.key);
    s.quests['carved-gate'] = { status: 'active', count: 0, step: 2 };
    // 저장도 같게 둔다: 앞 테스트가 남긴 진행에 따라 숙소 문이 잠겨(첫날 밤, 떠나는 새벽) 나오지 못하지 않게
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: s.quests }));
    s.stages.sync(s.quests);
    const open = gate.texture.key === 'graben-gate-open' && s.walkArea.contains(1144, 1100);
    async function useDoor(id, map) {
      const door = s.interactables.find(spot => spot.id === id);
      s.player.placeAt(door.x, door.y);
      step();
      s.attackButton.pressed = true;
      for (let i = 0; i < 600; i++) {
        step();
        if (s.mapId === map && s.sys.isActive() && !s.traveling && s.children.getByName('map-art-background') && i > 4) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw Error('문 전환 시간 초과: ' + id);
    }
    await useDoor('door-graben-barracks', 'in-graben-barracks');
    const room = art('map-art-background');
    const interior = [room.texture.key, room.displayWidth, room.displayHeight];
    const floor = s.walkArea.contains(768, 880) && !s.walkArea.contains(400, 392) && !s.walkArea.contains(400, 860);
    const furnished = ['barracks-bed-1', 'barracks-bed-2', 'barracks-bed-3', 'barracks-desk'].every(id => !!art('village-prop-' + id));
    await useDoor('exit-graben-barracks', 'graben');
    return { sealed, native, outside, open, interior, floor, furnished, exit: s.mapId };
  })()`, 65000);
  assert.deepEqual(result, {
    sealed: true, native: true, outside: ['graben-law-plaque', 'graben-worn-plaque', 'graben-barracks'], open: true,
    interior: ['map-art-in-graben-barracks', 1536, 1024], floor: true, furnished: true, exit: 'graben',
  });
});

test('11장 본편 원화: 그라벤 인물과 퀘스트 소품, 병실의 꽃잎 벽과 퇴장 자세', { timeout: 90000 }, async () => {
  await load('graben&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}
    await open('graben', 'carved-gate', { x: 1144, y: 1480, step: 0 }, {
      'grandma-reply': { status: 'active', step: 0, count: 0 },
    });
    const art = name => s.children.getByName(name);
    const keeper = s.npcById('graben-gatekeeper').figure.texture.key;
    s.openDialogue(s.npcById('graben-gatekeeper').spot);
    const keeperPortrait = s.dialogue.portrait.texture.key;
    const stretcher = art('stretcher').visible && art('stretcher').texture.key;
    const knight = s.npcById('graben-knight-a'), bed = art('stretcher');
    const lying = [knight.figure.frame.name, knight.x === bed.x, knight.depth > bed.depth];
    const stones = [1, 2, 3, 4].map(i => art('letter-stone-' + i));
    const hidden = stones.every(stone => !stone.visible);

    s.quests['carved-gate'] = { status: 'active', count: 0, step: 2 };
    s.quests['grandma-reply'] = { status: 'active', count: 0, step: 1 };
    s.stages.sync(s.quests);
    const mason = s.npcById('graben-mason').figure.texture.key;
    const slabs = stones.map(stone => [stone.list[0].texture.key, stone.list[1].text, stone.visible]);
    const leftStretcher = !art('stretcher').visible;
    const portraitLoaded = s.textures.exists('portrait-graben-mason');

    const wardMap = 'in-white-spring-hospice-ward';
    await open(wardMap, 'ward-visitor', { x: 1200, y: 700, step: 2 });
    const { WARD_VISITOR_STAGE } = await import('/src/world/stages/wardVisitor.ts');
    const { WARD, laneCenter } = await import('/src/combat/wardVisitor.ts');
    const ward = s.stages.get(WARD_VISITOR_STAGE);
    const visitor = s.npcById('lumiera');
    const curtain = () => s.children.list.filter(o => o.name === 'ward-petal-curtain' && o.visible);
    ward.petals({ walls: [], gathering: { gap: 1, bloom: 0.7 }, snore: 'loud' }, s.now);
    const gathering = curtain().map(o => [o.frame.name, o.depth]);
    const wall = { x: 1000, gap: 1, cut: 0 };
    ward.petals({ walls: [wall], snore: 'loud' }, s.now);
    const active = curtain().map(o => [o.frame.name, o.x]);
    ward.petals({ walls: [{ ...wall, x: WARD.wallTo - 25 }], snore: 'loud' }, s.now);
    const fading = curtain().map(o => o.frame.name);
    ward.petals(undefined, s.now);
    ward.visitorLeaves();
    return { keeper, keeperPortrait, stretcher, lying, hidden, mason, slabs, leftStretcher, portraitLoaded,
      gathering, depths: [laneCenter(0) + 21, laneCenter(2) + 21], active, fading,
      clear: curtain().length === 0, retreat: visitor.figure.frame.name, mirel: !!s.npcById('mirel') };
  })()`, 65000);
  assert.deepEqual(result, {
    keeper: 'npc-graben-gatekeeper-idle', keeperPortrait: 'portrait-graben-gatekeeper',
    stretcher: 'graben-stretcher', lying: ['stretcher', true, true], hidden: true, mason: 'npc-graben-mason-idle',
    slabs: [
      ['graben-letter-stone-road-first', '길을 먼저', true], ['graben-letter-stone-yield', '내준다', true],
      ['graben-letter-stone-load', '짐을 든', true], ['graben-letter-stone-to-one', '이에게는', true],
    ],
    leftStretcher: true, portraitLoaded: true,
    gathering: result.depths.map(depth => ['gather', depth]), depths: result.depths,
    active: [['active', 1000]], fading: ['dissipate'], clear: true, retreat: 'retreat', mirel: true,
  });
});

test('화면 흔들림: 세상만 부드럽게 밀렸다가 제자리로 돌아오고, 체력 막대 같은 고정된 표시는 흔들리지 않는다', async () => {
  await load();
  const result = await evaluate(`(() => {
    const s = window.__game.scene.getScene('game'), g = window.__game, cam = s.cameras.main;
    s.enemies.forEach(e => e.kill());
    let t = performance.now();
    const step = () => g.step(t += 1000 / 60, 1000 / 60);
    for (let i = 0; i < 90; i++) step();
    const at = o => { const m = o.getWorldTransformMatrix(), c = cam.matrixCombined;
      return c.e + (m.tx + cam.scrollX * (1 - o.scrollFactorX)) * c.a; };
    // 흔들림은 그리는 동안만 카메라에 실렸다가 그리자마자 되돌아가므로, 그림이 그려진 그 순간의 화면 위 자리를 잰다.
    let drawn;
    const emit = cam.emit;
    cam.emit = function (event, ...args) {
      if (event === 'postrender') drawn = { world: at(s.player), hud: at(s.hud.hpText) };
      return emit.call(this, event, ...args);
    };
    step();
    const rest = { ...drawn, scroll: cam.scrollX };
    s.feedback.shakeFor('hurtHeavy', { x: 1, y: 0 });
    const world = [], hud = [];
    for (let i = 0; i < 20; i++) { step(); world.push(drawn.world - rest.world); hud.push(drawn.hud - rest.hud); }
    s.feedback.shakeFor('normal', { x: 1, y: 0 });
    step();
    return { peak: Math.max(...world), least: Math.min(...world), jump: Math.max(...world.map((x, i) => Math.abs(x - (world[i - 1] ?? 0)))),
      end: world.at(-1), hud: Math.max(...hud.map(Math.abs)), scroll: cam.scrollX - rest.scroll, normal: cam.shakeEffect.isRunning };
  })()`);
  assert.ok(result.peak > 4 && result.peak < 14, JSON.stringify(result));
  assert.ok(result.least > -0.6 && result.jump < 6, `한쪽으로 이어져 움직인다 ${JSON.stringify(result)}`);
  assert.ok(Math.abs(result.end) < 0.5 && Math.abs(result.scroll) < 0.5, `제자리로 돌아온다 ${JSON.stringify(result)}`);
  assert.ok(result.hud < 0.01, `고정된 표시는 흔들리지 않는다 ${result.hud}`);
  assert.equal(result.normal, false, '평타는 화면을 밀지 않는다');
});

/** 15장: 그라벤을 떠난 뒤의 하루를 여는 도구. shoot(이름)은 PHOTO_DIR이 있을 때만 사진을 남긴다 */
const RESCUE_KIT = `
  const chosen = (id, label) => { s.openDialogue([...s.stages.liveSpots, ...s.interactables].find(p => p.id === id)); step(2); pick(label); };
  const enc = id => [...s.encounters.byDefinition].find(([d]) => d.id === id)?.[1];
  const guard = () => { s.player.invulnerableUntil = s.now + 5000; };
`;

test('15장 메인 1: 흔적 넷의 차례를 맞추고, 카이렌이 누른 자리에서 떼를 베고, 창고 문을 두드리면 요른이 답한다', { timeout: 170000 }, async () => {
  await load('in-graben-barracks&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    const { TRACES, trace } = await import('/src/story/darkSignal.ts');
    const { SWARM_ARENA } = await import('/src/world/sunlitVillage.ts');
    const at = () => stepOf('dark-beacon'), event = id => trace(id).event;
    await open('in-graben-barracks', 'dark-beacon', { x: 760, y: 620, step: 0 });
    const packed = ['kairen', 'iris'].every(id => !!s.npcById(id));
    talk('npc-kairen'); flush(); await ready('sunlit-village', () => at() === 1);
    step(6); flush();
    const traces = TRACES.map(t => t.spotId).every(id => s.stages.liveSpots.some(p => p.id === id));
    const clueArt = ['covered-signal-lantern', 'cellar-footprints'].map(name => {
      const image = s.children.getByName(name);
      return image.visible && image.texture.key;
    });
    for (const t of TRACES) { s.stages.use(t.spotId); step(2); flush(); step(3); }
    chosen('story-dark-signal', event('covered-lamp')); const wrong = at();
    for (const id of ['fallen-stones', 'covered-lamp', 'barred-door', 'bent-mirror']) chosen('story-dark-signal', event(id));
    const read = at();
    step(3);
    const swarm = () => enc('roof-swarm'), kairen = () => s.npcById('kairen').currentStoryAction;
    const poses = new Set([kairen()]);
    s.player.placeAt(SWARM_ARENA.x, SWARM_ARENA.y); step(4);
    const started = !!swarm().run, floor = s.player.hpFloor;
    for (let i = 0; i < 400 && s.enemies.filter(e => e.character.alive).length < 2; i++) { guard(); step(1); }
    const foe = s.enemies.find(e => e.character.alive), hp = foe.character.hp;
    s.player.placeAt(foe.character.x - 90, foe.character.y);
    const loose = foe.contactRule ? !!foe.contactRule(s.player, false, 1)?.blocked : undefined;
    step(4);
    const leapt = !s.enemies.includes(foe);
    let marks = 0, pinned = 0, marked = false;
    const press = s.stages.get.bind(s.stages);
    for (let i = 0; i < 9000 && !s.dialogue.isOpen; i++) {
      guard(); step(1); poses.add(kairen());
      const { run } = swarm(); if (!run) break;
      if (run.mark && !marked) { marked = true; marks++; } else if (!run.mark) marked = false;
      const { mark } = run;
      for (const f of swarm().foes) {
        if (s.now < f.pinnedUntil) { if (!f.counted) { f.counted = true; pinned++; } if (i % 3 === 0 && f.enemy.character.alive) s.resolveEnemyHit(f.enemy, f.enemy.character.hurt(1e6), 1, 0, 0); }
        else if (mark) f.enemy.character.placeAt(mark.x, mark.y);
      }
    }
    flush(); step(4);
    const cleared = { step: at(), floor: s.player.hpFloor };
    talk('story-cellar-knock');
    for (let i = 0; i < 16 && s.dialogue.index < 5; i++) s.dialogue.advance();
    const glow = s.children.getByName('cellar-signal-glow'), flashes = [glow.visible];
    for (const ms of [160, 110, 160, 110, 160, 110]) {
      s.stages.dialogueUpdate(ms);
      flashes.push(glow.visible);
    }
    flush();
    const hiddenClues = !s.children.getByName('covered-signal-lantern').visible && !s.children.getByName('cellar-footprints').visible;
    const opened = at(), door = s.children.list.some(c => c.texture?.key === 'sunlit-cellar-open');
    talk('npc-iris'); flush(); await ready('in-sunlit-cellar');
    return { packed, traces, clueArt, flashes, hiddenClues, wrong, read, started, floor, loose, leapt, marks: marks > 2, pinned: pinned >= 8, poses: [...poses].filter(Boolean).sort(), cleared, opened, door, people: s.npcs.map(n => n.def.id).sort(), end: at(), next: stepOf('cellar-people') };
  })()`, 155000);
  assert.deepEqual(result, { packed: true, traces: true, clueArt: ['sunlit-covered-lantern', 'sunlit-cellar-footprints'],
    flashes: [true, false, true, false, true, false, false], hiddenClues: true, wrong: 1, read: 2, started: true, floor: 1, loose: true, leapt: true, marks: true, pinned: true,
    poses: ['gravity-gather-left', 'gravity-hold-left', 'gravity-press-left', 'gravity-ready-left', 'gravity-recover-left', 'gravity-release-left'],
    cleared: { step: 3, floor: 0 }, opened: 4, door: true,
    people: ['iris', 'jorn', 'nora', 'sun-villager-a', 'sun-villager-b'], end: 'done', next: 0 });
});

test('15장 메인 2: 거울을 이어 벗겨 놈의 눈을 돌리면 아이들과 어른들과 요른이 차례로 건너고, 요른이 신호대로 간다', { timeout: 170000 }, async () => {
  await load('in-sunlit-cellar&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    const at = () => stepOf('cellar-people');
    await open('in-sunlit-cellar', 'cellar-people', { x: 768, y: 760, step: 0 });
    const crack = s.children.getByName('cellar-crack')?.texture?.key;
    talk('npc-jorn'); flush(); talk('npc-nora'); flush(); await ready('sunlit-village', () => at() === 2);
    step(6); flush(); step(3);
    const eyes = s.stages.get((await import('/src/world/stages/sunlitRescue.ts')).SUNLIT_RESCUE_STAGE).eyes, run = eyes.run;
    const watcher = s.children.getByName('cliff-watcher').visible;
    const coverArt = [1, 2, 3].every(i => s.children.getByName('mirror-cover-' + i).texture.key === 'sunlit-mirror-cover');
    // 한 거울만 벗기면 눈이 돌아온다
    s.stages.use('eye-mirror-0'); step(1);
    const beam = s.children.getByName('eye-beam').visible, covered = !s.children.getByName('mirror-cover-1').visible;
    let moved = 0; const nora = { x: s.npcById('nora').x, y: s.npcById('nora').y };
    for (let i = 0; i < 9000 && !run.done; i++) {
      const free = [0, 1, 2, 3].filter(m => s.stages.liveSpots.some(p => p.id === 'eye-mirror-' + m) && run.mirrorLeft(m, s.now) <= 0);
      if (run.gaze === undefined ? free.length > 1 : run.walked !== undefined && run.gazeLeft(s.now) < 400) if (free.length) s.stages.use('eye-mirror-' + free[0]);
      step(1);
      moved = Math.max(moved, Math.hypot(s.npcById('nora').x - nora.x, s.npcById('nora').y - nora.y));
    }
    step(3); flush(); step(3);
    const crossed = at(), caught = run.caught, gate = s.npcById('jorn').y < 1700;
    talk('npc-jorn'); flush(); await ready('sunlit-village', () => stepOf('cellar-people') === 'done');
    return { crack, coverArt, watcher, beam, covered, moved: moved > 900, crossed, caught, gate, next: stepOf('three-days') };
  })()`, 155000);
  assert.deepEqual(result, { crack: 'sunlit-cellar-ceiling-crack', coverArt: true, watcher: true, beam: true, covered: true, moved: true, crossed: 3, caught: 0, gate: true, next: 0 });
});

test('15장 메인 3: 벽을 내려온 자를 떨어뜨려 쓰러뜨리고, 도장 여섯의 차례를 맞추면 3부가 끝난다', { timeout: 170000 }, async () => {
  await load('sunlit-village&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    const { DESCENDER_ARENA, LAMP_LURE } = await import('/src/world/sunlitVillage.ts');
    const { DESKS, STAMPS } = await import('/src/story/threeDaysRoad.ts');
    const at = () => stepOf('three-days'), desk = id => DESKS.find(d => d.id === id).name;
    await open('sunlit-village', 'three-days', { x: 2560, y: 1470, step: 0 });
    const posts = ['kairen', 'iris', 'jorn'].every(id => !!s.npcById(id)), ready15 = s.npcById('kairen').currentStoryAction;
    s.player.placeAt(DESCENDER_ARENA.x, DESCENDER_ARENA.y + 100);
    for (let i = 0; i < 700 && !s.boss; i++) { guard(); step(1); }
    const boss = s.boss, skills = boss.skillsOf('wall-descender'), kept = s.npcById('kairen').visible;
    const seen = new Set(), glints = new Set(), stand = s.children.getByName('signal-stand');
    let high = 0, hold = false, lit = false, dazzled = false, dropped = 0, scratch = false, wake = false;
    const glint = s.impacts.glint.bind(s.impacts); s.impacts.glint = (...a) => { glints.add(a[3] === true ? 'charge' : a[3] || 'parry'); return glint(...a); };
    for (let i = 0; i < 9000 && !(seen.size >= 6 && hold && dazzled); i++) {
      guard();
      const cast = skills.casting;
      if (cast && cast.skill !== 'open') seen.add(cast.skill);
      high = Math.max(high, skills.up);
      if (i === 2200) boss.character.hp = boss.character.maxHp * 0.49;
      scratch ||= s.children.getByName('descender-scratch-warning').visible;
      wake ||= s.children.getByName('descender-rush-wake').visible;
      if (cast?.skill === 'rush' && cast.step === 'strike' && wake) { skills.unbound(s.now); dropped++; }
      hold ||= s.npcById('kairen').currentStoryAction === 'gravity-hold' && s.children.list.some(c => c.visible && c.texture?.key?.startsWith('kairen-gravity'));
      lit ||= skills.lampLit;
      dazzled ||= cast?.why === 'dazzled' && Math.hypot(boss.character.x - LAMP_LURE.x, boss.character.y - LAMP_LURE.y) < 60;
      step(1);
    }
    s.player.invulnerableUntil = s.now + 1e6;
    s.resolveEnemyHit(boss, boss.character.hurt(1e7), 1, 0, 0);
    const fallen = boss.character.sprite.image.frame.name;
    for (let i = 0; i < 500 && !s.dialogue.isOpen; i++) step(1);
    const felled = at(); flush(); await ready('sunlit-village', () => !s.boss);
    const pot = s.children.getByName('relief-soup-pot');
    const night = { feast: s.npcs.map(n => n.def.id).sort(), others: s.children.getByName('rescued-1').visible, pot: pot.visible && pot.texture.key };
    talk('story-supper-again'); flush(); await ready('graben-street');
    talk('npc-graben-clerk'); flush();
    s.openDialogue(s.interactables.find(p => p.id === 'story-three-days-road'));
    const card = s.children.getByName('story-choice-art'), order = card.visible && card.texture.key;
    s.storyChoice.cancel();
    const paperClosed = !card.visible;
    chosen('story-three-days-road', desk('seal')); const wrong = at();
    for (const stamp of STAMPS) chosen('story-three-days-road', desk(stamp.answer));
    const stamped = at();
    s.scene.restart({ map: 'in-graben-barracks' }); await ready('in-graben-barracks');
    talk('npc-kairen');
    let signed = false;
    for (let i = 0; i < 80 && s.dialogue.isOpen; i++) {
      signed ||= s.dialogue.illustration.visible && s.dialogue.illustration.texture.key === 'chapter15-signed-rules';
      s.dialogue.advance(); step(4);
    }
    await ready('graben-street', () => at() === 'done').catch(() => ready(s.mapId));
    return { posts, ready15, kept, skills: [...seen].sort(), glints: [...glints].sort(), high: high > 300, hold, lit, dazzled, dropped: dropped > 0, scratch, wake, fallen, felled, night, order, paperClosed, signed, wrong, stamped, end: at(), shard: JSON.stringify(s.character).includes('sunlit-shard') || !!s.inventory.items['jorn-signal-cord'], map: s.mapId };
  })()`, 155000);
  assert.deepEqual(result, { posts: true, ready15: 'gravity-ready', kept: true, skills: ['claws', 'gravel', 'haze', 'lamp', 'plunge', 'rush'], glints: ['charge', 'dodge', 'parry'], high: true, hold: true, lit: true, dazzled: true,
    dropped: true, scratch: true, wake: true, fallen: 'descender-fallen-down-left-0',
    felled: 1, night: result.night, order: 'chapter15-stamped-order', paperClosed: true, signed: true,
    wrong: 3, stamped: 4, end: 'done', shard: result.shard, map: result.map });
  assert.deepEqual(result.night, { feast: ['iris', 'jorn', 'kairen', 'nora', 'sun-villager-a', 'sun-villager-b'], others: true, pot: 'sunlit-supper-pot' });
});

test('15장 서브: 휜 거울의 흠을 두드려 펴고, 노라의 박자를 똑같이 따라 하면 요른과 노라가 나란히 신호대를 지킨다', { timeout: 120000 }, async () => {
  await load('sunlit-village&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    const { ECHO_ROUNDS, showMs } = await import('/src/story/signalEcho.ts');
    await open('sunlit-village', 'three-days', { x: 1700, y: 1700, step: 2 }, { 'bent-mirror': { status: 'active', count: 0, step: 0 }, 'little-signaler': { status: 'active', count: 0, step: 0 } });
    const bent = s.children.list.some(c => c.visible && c.texture?.key?.includes('mirror') && c.name?.includes('bent'));
    // 규칙대로 풀릴 때까지 넓이 우선으로 찾는다: 왼쪽 끝과 오른쪽 끝이 움푹하다
    const taps = (() => { for (let n = 0; n < 32; n++) { const p = [1, 0, 0, 0, 1]; const list = []; for (let i = 0; i < 5; i++) if (n >> i & 1) { list.push(i); for (const j of [i - 1, i, i + 1]) if (j in p) p[j] ^= 1; } if (p.every(v => !v)) return list; } })();
    for (const i of taps) { talk('story-mirror-mend'); s.storyChoice.choose(i); step(2); flush(); }
    const mended = stepOf('bent-mirror');
    talk('npc-jorn'); flush();
    const live = id => s.stages.liveSpots.some(p => p.id === id);
    const { SIGNAL_STAND } = await import('/src/world/sunlitVillage.ts');
    s.player.placeAt(SIGNAL_STAND.x, SIGNAL_STAND.y + 90); step(2);
    let spots = false;
    for (const round of ECHO_ROUNDS) {
      step(Math.ceil(showMs(round) / 16) + 2);
      spots ||= live('signal-echo-short') && live('signal-echo-long');
      for (const beat of round) { s.stages.use(beat === 's' ? 'signal-echo-short' : 'signal-echo-long'); step(6); }
    }
    step(4); flush();
    const echoed = stepOf('little-signaler');
    talk('npc-nora'); flush(); step(4);
    s.scene.restart({ map: 'sunlit-village', at: { x: 1700, y: 1700 } }); await ready('sunlit-village');
    return { bent, taps: taps.length, mended, mirror: stepOf('bent-mirror'), spots, echoed, signaler: stepOf('little-signaler'), together: s.npcById('jorn').currentStoryAction, nora: !!s.npcById('nora') };
  })()`, 110000);
  assert.deepEqual(result, { bent: true, taps: result.taps, mended: 1, mirror: 'done', spots: true, echoed: 1, signaler: 'done', together: 'with-nora', nora: false });
});

test('기억 속의 대련: 이기거나 겨루기를 마치면 결과를 보여 주고 원래 자리로 돌아오며, 대련용 레벨과 물약 병이 남지 않는다', async () => {
  await load('village&companion=none');
  await evaluate(`(async () => {
    const { QUESTS } = await import('/src/story/quests.ts'); const seed = {};
    for (const q of QUESTS.filter(q => q.main)) {
      seed[q.id] = { status: 'done', count: (q.steps?.at(-1) ?? q.objective).need, ...(q.steps ? { step: q.steps.length - 1 } : {}) };
    }
    __saves.setItem('untitled-rpg.quests', JSON.stringify({ version: 1, quests: seed }));
    __saves.setItem('untitled-rpg.save', JSON.stringify({ version: 1, level: 12, xp: 50 }));
  })()`);
  await load('village&companion=none');
  // 보스 앞에 서서 싸움이 시작되면 finish로 승부를 내고, 돌아올 때까지 시계를 돌린다
  const fight = (id, at, finish) => evaluate(`(async () => {
    const { HAGEL_TRIAL_ENCOUNTER } = await import('/src/scenes/game/encounters/HagelTrial.ts');
    const g = window.__game, s = g.scene.getScene('game');
    let t = window.__clock ?? performance.now();
    const step = async (until, limit) => {
      for (let i = 0; i < limit; i++) {
        for (let k = 0; k < 6; k++) g.headlessStep(t += 16, 16);
        await new Promise(r => setTimeout(r, 10));
        if (s.guideCard?.isOpen) s.guideCard.close();
        while (s.dialogue?.isOpen) s.dialogue.advance();
        if (s.player && s.sys.settings.status === 5) s.player.invulnerableUntil = Infinity;
        if (until()) return true;
      }
      return false;
    };
    const ready = () => s.sys.settings.status === 5 && !s.traveling;
    const before = { map: s.mapId, level: s.progress.level, flask: s.flask.extraCharges, gold: s.inventory.gold };
    s.startBossRematch('${id}');
    await step(() => ready() && s.bossRematch.active?.id === '${id}' && s.now < 3000, 400);
    const during = { level: s.progress.level, list: s.bossRematch.list().length };
    s.player.placeAt(${at.x}, ${at.y});
    const met = await step(() => (${finish})(s), 300);
    const returning = s.bossRematch.returning;
    s.gainXp(10, 0, 0); s.player.hp = 1; s.drinkFlask();
    const notice = s.hud.calloutActive;
    const back = await step(() => ready() && !s.bossRematch.returning && s.mapId === before.map, 400);
    window.__clock = t;
    return { before, during, met, returning, notice, back, borrowed: localStorage.getItem('untitled-rpg-practice'),
      after: { map: s.mapId, level: s.progress.level, flask: s.flask.extraCharges, gold: s.inventory.gold } };
  })()`, 90000);
  const results = {
    kargas: await fight('kargas', { x: 1000, y: 800 }, `s => { const e = s.boss; if (!e) return false; e.character.hp = 0; s.resolveEnemyHit(e, true, 1, 0, 10); return true; }`),
    bram: await fight('bram-duel', { x: 1400, y: 1210 }, `s => { const e = s.boss; if (e?.character.hpFloor) e.character.hp = e.character.hpFloor; return s.bossRematch.returning; }`),
    hagel: await fight('hagel', { x: 2700, y: 1330 }, `s => { const h = s.encounters.get(HAGEL_TRIAL_ENCOUNTER); if (h?.run) h.handle({ kind: 'guarded' }, s.now); return s.bossRematch.returning; }`),
  };
  for (const [id, r] of Object.entries(results)) {
    assert.equal(r.met, true, id + ': 싸움이 시작된다');
    assert.ok(r.during.level > 12, id);
    assert.equal(r.during.list, 0, id + ': 대련 중에는 다른 보스를 고를 수 없다');
    assert.equal(r.returning, true, id);
    assert.match(r.notice, /기억 속의 대련 완료/, id);
    assert.equal(r.back, true, id + ': 원래 자리로 돌아온다');
    assert.equal(r.borrowed, null, id);
    assert.deepEqual([r.after.map, r.after.level, r.after.flask], [r.before.map, 12, r.before.flask], id + ': 본편 저장이 그대로다');
    assert.ok(r.after.gold > r.before.gold, id + ': 처음 이긴 상금은 받는다');
  }
  await evaluate(`__saves.removeItem('untitled-rpg.quests'); __saves.removeItem('untitled-rpg.save'); __saves.removeItem('untitled-rpg.inventory'); __saves.removeItem('untitled-rpg.boss-rematch'); true`);
});

// ---------------------------------------------------------------- 16장 「참새 세 마리」
const SPARROW_KIT = `
  const game = () => s.miniGame;
  /** 화면에 뜬 놀이의 단추를 이름으로 누른다 (같은 이름이 여럿이면 몇 번째인지) */
  const press = (label, nth = 0) => {
    const found = [], walk = list => { for (const o of list) { if (o.type === 'Text' && o.text === label && o.visible) found.push(o); if (o.list) walk(o.list); } };
    walk(s.children.list);
    if (!found[nth]) throw Error('없는 단추: ' + label);
    found[nth].emit('pointerup'); step(2);
  };
  const played = async () => { for (let i = 0; i < 300 && game(); i++) step(2); step(2); };
`;

test('16장 메인 1: 얇은 종이 석 장을 겹치면 한 줄이 떠오르고, 며칠 전의 병실을 보고 숙소로 돌아온다', { timeout: 170000 }, async () => {
  await load('in-graben-barracks&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}${SPARROW_KIT}
    const at = () => stepOf('three-sparrows');
    await open('in-graben-barracks', 'three-sparrows', { x: 820, y: 700, step: 1 });
    talk('story-sparrow-letter'); flush(); step(2);
    const read = at();
    talk('story-sparrow-overlay'); step(20);
    const table = !!game(), hud = s.hud.calloutActive;
    press('그만두기'); step(4);
    const quit = { open: !!game(), step: at() };
    talk('story-sparrow-overlay'); step(20);
    press('창에 대 보기'); step(4);
    const wrong = { open: !!game(), done: game().overlay.solved === true };
    for (let i = 0; i < 2; i++) for (let k = 0; k < 12; k++) {
      const sheet = game().overlay.sheets[i + 1];
      if (sheet.turn === 0 && !sheet.flipped) break;
      press(sheet.flipped ? '뒤집기' : '돌리기', i);
    }
    press('창에 대 보기'); await played();
    const spoke = s.dialogue.isOpen;
    flush(); await ready('in-white-spring-hospice-ward', () => at() === 3);
    step(6);
    const memory = { hero: s.player.visible, people: s.npcs.map(n => n.def.id).sort(), talking: s.dialogue.isOpen };
    flush(); await ready('in-graben-barracks', () => at() === 4);
    step(4);
    const back = { hero: s.player.visible, iris: !!s.npcById('iris') };
    talk('npc-iris'); flush(); await ready('graben-street');
    return { read, table, quit, wrong, spoke, memory, back, end: at(), next: stepOf('three-lines'), keepsake: s.inventory.items['overlaid-letter'] };
  })()`, 155000);
  assert.deepEqual(result, { read: 2, table: true, quit: { open: false, step: 2 }, wrong: { open: true, done: false }, spoke: true,
    memory: { hero: false, people: ['lily-priest', 'linea', 'mirel'], talking: true }, back: { hero: true, iris: true }, end: 'done', next: 0, keepsake: 1 });
});

test('16장 메인 2: 라젠의 값을 돈이나 이야기로 치르고, 지도에서 다른 놈의 것을 치우고 세 줄을 맞춘다', { timeout: 170000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}${SPARROW_KIT}
    const { RAZEN_PRICE_TEXT } = await import('/src/story/chapterSixteen.ts');
    const at = () => stepOf('three-lines');
    __saves.setItem('untitled-rpg.inventory', JSON.stringify({ version: 1, gold: 100, items: {} }));
    // 벽 밑 길의 현상금을 받아 두어도 순찰조의 모닥불에는 나오지 않는다
    __saves.setItem('untitled-rpg.bounties', JSON.stringify({ status: { 'wall-roller': 'accepted', 'cliff-plume': 'accepted' }, badgeClaimed: false }));
    await open('graben-street', 'three-lines', { x: 1400, y: 1600, step: 0 });
    talk('npc-razen'); flush(); step(4);
    const haggling = { step: at(), talkable: s.interactables.some(p => p.id === 'npc-razen') };
    chosen('story-razen-price', RAZEN_PRICE_TEXT.pay);
    const short = { step: at(), gold: s.inventory.gold };
    chosen('story-razen-price', RAZEN_PRICE_TEXT.tell);
    await ready('sunlit-village', () => at() === 2);
    step(4);
    const dusk = s.interactables.some(p => p.id === 'story-three-lines');
    talk('npc-jorn'); flush(); await ready('sunlit-village', () => at() === 3);
    step(4); talk('story-three-lines'); flush(); step(20);
    const table = !!game();
    press('다른 놈의 것'); const kept = game().lines.traces.length;
    game().pick(game().lines.traces.find(t => t.id === 'frame')); press('다른 놈의 것');
    const left = game().lines.traces.length;
    for (let i = 0; i < 40; i++) {
      const trace = game()?.lines.traces.find(t => !game().lines.fits(t.id)); if (!trace) break;
      game().pick(trace); press('줄 돌리기');
    }
    await played(); flush(); await ready('in-graben-barracks', () => at() === 4);
    step(4); talk('npc-kairen'); flush(); await ready('plateau-foot');
    step(4);
    return { haggling, short, dusk, table, kept, left, end: at(), next: stepOf('blocked-gully'), fire: s.children.getByName('night-patrol-fire')?.visible, foes: s.enemies.length };
  })()`, 155000);
  assert.deepEqual(result, { haggling: { step: 1, talkable: false }, short: { step: 1, gold: 100 }, dusk: false, table: true, kept: 4, left: 3, end: 'done', next: 0, fire: true, foes: 0 });
});

test('16장 메인 3: 돌 더미를 깨고 검은 떼를 따라가면 들켜도 덤비지 않고, 비탈의 마물을 뒤집어 베면 끊긴 계단에 닿는다', { timeout: 170000 }, async () => {
  await load('plateau-foot&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}${SPARROW_KIT}
    const { SHELTERS, SLOPE_FIELD, SLOPE_RETRY } = await import('/src/world/dryGully.ts');
    const at = () => stepOf('blocked-gully');
    __saves.setItem('untitled-rpg.guide', JSON.stringify([...(JSON.parse(__saves.getItem('untitled-rpg.guide') ?? '[]')), 'rolling-slope']));
    await open('plateau-foot', 'blocked-gully', { x: 1500, y: 1000, step: 1 });
    const closed = s.stages.liveSpots.some(p => p.id === 'plateau-gully-door');
    talk('story-gully-rocks'); flush(); await ready('dry-gully', () => at() === 2);
    step(6); const whispered = s.dialogue.isOpen; flush(); step(4);
    // 들키면 그 자리에서 다시 할 뿐, 덤비지 않는다
    const tail = () => s.stages.stealth?.view.guards[0].sentry;
    for (let i = 0; i < 900 && !s.stages.stealth.view.caught; i++) { s.player.placeAt(tail().x, tail().y + 150); step(1); }
    const hp = s.player.hp; flush(); step(4);
    const caught = { hp: hp === s.player.maxHp, step: at(), foes: s.enemies.length, again: !s.stages.stealth.view.caught && tail().toward === 1 };
    const seen = [];
    for (const [i, { shade }] of SHELTERS.entries()) {
      s.player.placeAt(shade.x, shade.y);
      for (let k = 0; k < 1500 && tail() && tail().toward <= i + 1; k++) step(1);
      seen.push(!!s.stages.stealth?.view.caught);
    }
    for (let i = 0; i < 1500 && !s.dialogue.isOpen; i++) step(1);
    flush(); step(4);
    const followed = { step: at(), iris: s.companionId, seen: seen.some(Boolean) };
    talk('story-small-footprint'); flush(); step(4);
    const ledges = s.stages.liveSpots.map(p => p.id).filter(id => id.startsWith('gully-ledge')).length;
    // 턱이 솟을 자리에 서서 깨도 갇히지 않는다
    const { LEDGES } = await import('/src/world/dryGully.ts');
    s.player.placeAt(LEDGES[0].x, LEDGES[0].y);
    s.stages.use('gully-ledge-1'); step(2);
    const freed = s.walkArea.contains(s.player.x, s.player.y) && Math.hypot(s.player.x - LEDGES[0].x, s.player.y - LEDGES[0].y) < 60;
    const built = s.stages.liveSpots.filter(p => p.id.startsWith('gully-ledge')).length;
    const slope = () => enc('rolling-slope');
    s.player.placeAt(SLOPE_FIELD.x, SLOPE_FIELD.y); step(6);
    const started = !!slope().run, floor = s.player.hpFloor;
    for (let i = 0; i < 300 && slope().foes.length < 2; i++) { guard(); step(1); }
    const roller = slope().foes.find(f => f.kind === 'ash-roller');
    const shell = !!roller.contactRule(s.player, false, 1)?.blocked;
    roller.skills.cast = { skill: 'roll', step: 'belly', at: s.now, knocked: 1 };
    const belly = roller.contactRule(s.player, false, 1);
    s.player.hp = 1; step(3);
    const knelt = { hp: s.player.hp > 1, back: Math.hypot(s.player.x - SLOPE_RETRY.x, s.player.y - SLOPE_RETRY.y) < 60, step: at(), glow: !!s.afterglowSave?.spot };
    s.player.placeAt(SLOPE_FIELD.x, SLOPE_FIELD.y); let most = 0;
    for (let i = 0; i < 3000 && !s.dialogue.isOpen; i++) {
      guard(); step(1); const foes = slope()?.foes ?? []; most = Math.max(most, foes.length);
      if (i % 20 === 0) for (const f of [...foes]) if (f.character.alive) s.resolveEnemyHit(f, f.character.hurt(1e6), 1, 0, 0);
    }
    flush(); step(4);
    const cleared = { step: at(), floor: s.player.hpFloor };
    talk('story-broken-stairs'); flush(); await ready('in-graben-barracks', () => at() === 6);
    step(4); talk('npc-kairen'); flush(); step(4);
    return { closed, whispered, caught, followed, ledges, freed, built, started, floor, shell, belly: belly === undefined, knelt, most, cleared, end: at() };
  })()`, 155000);
  assert.deepEqual(result, { closed: false, whispered: true, caught: { hp: true, step: 2, foes: 0, again: true }, followed: { step: 3, iris: 'iris', seen: false },
    ledges: 2, freed: true, built: 1, started: true, floor: 1, shell: true, belly: true, knelt: { hp: true, back: true, step: 4, glow: false }, most: 4, cleared: { step: 5, floor: 0 }, end: 'done' });
});

test('16장 서브: 여섯 집을 한 번씩 지나는 길을 짜고, 박자를 맞춰 물지게를 지면 두 통이 남는다', { timeout: 120000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}${SPARROW_KIT}
    await open('graben-street', 'faster-route', { x: 700, y: 900, step: 0 });
    const paper = s.children.getByName('street-route-map').visible;
    talk('story-faster-route'); step(20);
    press('종탑지기'); press('빵집'); press('의무실');
    const stuck = game().route.route.length;
    for (const name of ['종탑지기', '의무실', '빵집', '대장간', '성문', '잡화점']) press(name);
    await played(); flush(); step(2);
    const routed = stepOf('faster-route');
    talk('npc-graben-clerk'); flush(); step(2);
    const route = stepOf('faster-route');
    await open('graben-camp', 'pail-and-half', { x: 760, y: 1760, step: 0 });
    const gold = s.inventory.gold;
    talk('story-water-yoke'); step(4);
    const marks = s.storyMarkers.length;
    let held = false;
    for (let i = 0; i < 4000 && game(); i++) { const { run } = game(); if (run.phase > 0.94 && !held) { held = true; run.press(); } else if (run.phase < 0.5) held = false; step(1); if (run.done) break; }
    // 다 올라온 뒤에 그만두기를 눌러도 지고 온 물은 그대로다
    press('그만두기'); const kept = !!game(); await played();
    step(4);
    const water = { kept, marks, step: stepOf('pail-and-half'), bonus: s.inventory.gold - gold };
    talk('npc-hanna'); flush(); step(2);
    return { paper, stuck, routed, route, water, end: stepOf('pail-and-half'), ring: s.character.gear.bag['yoke-ring'] };
  })()`, 105000);
  assert.deepEqual(result, { paper: true, stuck: 1, routed: 1, route: 'done', water: { kept: true, marks: 0, step: 1, bonus: 150 }, end: 'done', ring: 1 });
});

test('길드: 단원과 수레를 지켜 이기면 별과 기록이 남고, 돌아오면 체력·물약·자리가 떠날 때 그대로다', { timeout: 150000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}${SPARROW_KIT}
    await open('graben-camp', 'three-sparrows', { x: 760, y: 1760, step: 0 });
    __saves.removeItem('untitled-rpg.guild'); s.guild.reload();
    s.economy.setFlaskLeft(1); s.player.hp = 50; step(2);
    const from = [Math.round(s.player.x), Math.round(s.player.y)];
    s.guild.enterTown(); await ready('guild-town'); step(4);
    const told = s.dialogue.isOpen; flush(); step(4);
    const again = s.dialogue.isOpen, greeted = !!s.guild.save.greeted;
    s.stages.use('guild-board'); step(2);
    const panel = s.panels.guild.made, tap = label => panel.dynamicButtons.filter(b => b.text === label);
    const lists = tap('의뢰서').length;
    tap('의뢰서')[1].emit('pointerup'); step(1); tap('출발')[0].emit('pointerup');
    await ready('guild-hunt'); step(2);
    const flask = s.flask.left === s.economy.flask.extraCharges + 2 + (s.economy.flask.questCharges ?? 0);
    const cart = !!s.children.getByName('guild-hunt-cart'), run = s.encounters.encounters.find(e => e.run).run;
    s.economy.setFlaskLeft(0);
    let most = 0;
    for (let i = 0; i < 4000 && !run.result; i++) {
      most = Math.max(most, s.enemies.filter(e => e.character.alive).length);
      if (i % 40 === 0) for (const e of s.enemies) if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(99999), 1, 0);
      step(1);
    }
    const won = run.result; step(150); await ready('guild-town'); step(4);
    const record = s.guild.save.records['h2-frost-pack'], gear = s.character.gear.bag['guild-bronze-crest'];
    s.stages.use('guild-exit'); await ready('graben-camp'); step(2);
    return { told, again, greeted, lists, flask, cart, most, won: [won.won, won.stars], record: [record.stars, record.bestMs === won.ms], gear,
      back: [s.flask.left, Math.round(s.player.hp), Math.abs(s.player.x - from[0]) + Math.abs(s.player.y - from[1]) < 60, s.guild.save.returnSpot ?? null] };
  })()`, 135000);
  assert.deepEqual(result, { told: true, again: false, greeted: true, lists: 2, flask: true, cart: true, most: 3, won: [true, 7], record: [7, true], gear: 1, back: [1, 50, true, null] });
});

test('길드: 단원의 이야기를 끝까지 들으면 기술을 쓰고, 특기가 맞는 파견은 대성공하며, 돌아온 소식이 본편에서 한 번 뜬다', { timeout: 150000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    const save = () => s.guild.save;
    const grown = (more = {}) => JSON.stringify({ version: 1, greeted: true, guildXp: 99999, resources: { wood: 100, stone: 100, seal: 5 },
      facilities: { hall: 3, smithy: 1, quarters: 1, board: 3 }, records: { 'h1-pond-slimes': { stars: 1 } },
      members: { sed: { xp: 9999 }, lian: { xp: 9999, talks: 3, answer: 0 }, tabi: { xp: 0 } }, party: ['sed', 'lian', 'tabi'], ...more });
    await open('graben-camp', 'three-sparrows', { x: 760, y: 1760, step: 0 });
    // 돌아온 파견의 소식
    __saves.setItem('untitled-rpg.guild', grown({ dispatches: [{ id: 'd1-timber-7', missionId: 'd1-timber', memberIds: ['tabi'], startedAt: 1, endsAt: 2 }] })); s.guild.reload();
    const shown = [], callout = s.hud.showCallout.bind(s.hud); s.hud.showCallout = (text, ...rest) => { shown.push(text); return callout(text, ...rest); };
    for (let i = 0; i < 300 && !save().dispatches[0].told; i++) step(1);
    step(120); const news = shown.filter(text => text.includes('길드 소식')).length;
    // 세드의 이야기 셋
    s.guild.enterTown(); await ready('guild-town'); step(6);
    const sed = () => s.stages.liveSpots.find(p => p.id === 'guild-talk-sed');
    const walkers = () => s.stages.liveSpots.filter(p => p.id.startsWith('guild-talk-')).map(p => p.id.slice(11)).join();
    const waiting = sed().act.marker, talks = [], yard = [walkers()];
    for (let i = 0; i < 3; i++) {
      s.stages.use('guild-talk-sed'); step(2); flush(); step(2);
      if (s.storyChoice.isOpen) pick('답장부터 쓰세요');
      step(4); talks.push([save().members.sed.talks, save().members.sed.answer ?? null]);
    }
    s.stages.use('guild-talk-sed'); step(2); const plain = s.dialogue.isOpen; flush();
    const calm = sed().act.marker;
    // 파견: 맞이하고, 특기가 맞는 사람을 보낸다
    s.stages.use('guild-board'); step(2);
    const panel = s.panels.guild.made, tap = (label, at = 0) => { const b = panel.dynamicButtons.filter(b => b.text.includes(label))[at]; if (!b) throw Error('없는 단추: ' + label); b.emit('pointerup'); step(1); };
    tap('맞이하기'); const answers = panel.dynamicButtons.filter(b => b.x < 640 && b.y > 290 && b.text !== '목록으로');
    answers.find(b => b.input.enabled).emit('pointerup'); step(1);
    const home = save().dispatches.length; tap('목록으로');
    tap('파견', 1); tap('세드'); tap('보내기');
    const sent = [save().dispatches[0].memberIds, save().party]; yard.push(walkers(), s.npcs.some(n => n.def.id === 'guild-sed'));
    // 거친 의뢰
    __saves.setItem('untitled-rpg.guild', JSON.stringify({ ...JSON.parse(grown()), members: save().members })); s.guild.reload(); step(2);
    s.stages.use('guild-board'); step(2); tap('의뢰서'); tap('거친 의뢰');
    await ready('guild-hunt');
    for (let i = 0; i < 300 && !s.enemies.some(e => e.character.alive && !e.untouchable); i++) step(1);
    const fierce = !!save().activeFierce, party = s.guild.partyFighters.length, foe = s.enemies.find(e => e.character.alive), pops = [];
    const popup = s.progressEffects.showPopup.bind(s.progressEffects); s.progressEffects.showPopup = (x, y, text, color) => { pops.push(text); return popup(x, y, text, color); };
    guard(); s.focusCompanion(foe, 'parry'); step(20);
    s.player.hp = Math.floor(s.player.maxHp * 0.3); step(4);
    const ward = s.allies.consumeWard(s.now);
    return { news, waiting, yard, talks, plain, calm, home, sent, fierce, party, arts: [pops.includes('겨눈 한 발'), pops.includes('버팀목'), ward] };
  })()`, 135000);
  assert.deepEqual(result, {
    news: 1, waiting: '세드 · 할 이야기가 있다', yard: ['sed,lian', 'lian,tabi', false], talks: [[1, null], [2, 1], [3, 1]], plain: true, calm: '세드', home: 0,
    sent: [['sed'], ['lian']], fierce: true, party: 3, arts: [true, true, true],
  });
});

test('길드: 모닥불 이야기와 텃밭과 허수아비를 쓰고, 등급이 오르면 새 이야기를 한 번 듣는다', { timeout: 150000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    const save = () => s.guild.save, spot = id => s.stages.liveSpots.find(p => p.id === id)?.act, use = id => { s.stages.use(id); step(3); };
    await open('graben-camp', 'three-sparrows', { x: 760, y: 1760, step: 0 });
    __saves.setItem('untitled-rpg.guild', JSON.stringify({ version: 1, greeted: true, guildXp: 2e3, resources: { wood: 100, stone: 100, seal: 5 }, facilities: { hall: 1, smithy: 1, quarters: 1, board: 1 },
      members: { sed: { xp: 0 }, lian: { xp: 0 } }, party: ['sed'], unlockedDecor: ['center-campfire', 'corner-pumpkin', 'corner-dummy'], decor: { center: 'center-campfire', corner: 'corner-pumpkin' } }));
    s.guild.reload(); s.guild.enterTown(); await ready('guild-town'); step(6);
    const hearthArt = s.children.getByName('guild-decor-campfire')?.frame.name;
    const told = s.dialogue.isOpen; flush(); step(6);
    const tales = [told, s.dialogue.isOpen, save().tales.length];
    const fire = [spot('guild-hearth').marker]; use('guild-hearth'); fire.push(s.dialogue.isOpen); flush(); step(3);
    fire.push(spot('guild-hearth').marker); use('guild-hearth'); fire.push(s.dialogue.isOpen);
    const gold = s.inventory.gold, patch = [spot('guild-garden').button]; use('guild-garden'); patch.push(spot('guild-garden').button);
    __saves.setItem('untitled-rpg.guild', JSON.stringify({ ...JSON.parse(__saves.getItem('untitled-rpg.guild')), plantedAt: Date.now() - 2 * 3600e3 })); s.guild.reload(); step(130);
    const ripeArt = s.children.getByName('guild-decor-pumpkin-3')?.texture.key;
    patch.push(spot('guild-garden').button); use('guild-garden'); patch.push(spot('guild-garden').button, s.inventory.gold - gold);
    s.guild.selectDecor('corner', 'corner-dummy'); step(3);
    const dummyArt = s.children.getByName('guild-decor-dummy')?.texture.key;
    const at = s.stages.liveSpots.find(p => p.id === 'guild-dummy'), xp = s.progress.xp, quests = JSON.stringify(s.quests);
    s.player.placeAt(at.x - 80, at.y + 4); step(2); use('guild-dummy'); step(4);
    const body = s.enemies.at(-1), still = [body.character.alpha, s.stages.liveSpots.length];
    for (let i = 0; i < 1400 && s.enemies.includes(body) && body.character.alive; i++) { if (i % 20 === 0) s.resolveEnemyHit(body, body.character.hurt(25), 1, 0); step(1); }
    const drill = save().drill; step(4);
    return { tales, fire, patch, still, hearthArt, ripeArt, dummyArt, drill: drill.damage > 200 && drill.hits > 5, back: !!spot('guild-dummy'), mark: spot('guild-dummy').marker === '허수아비 · 기록 ' + drill.damage,
      clean: s.progress.xp === xp && JSON.stringify(s.quests) === quests };
  })()`, 135000);
  assert.deepEqual(result, { tales: [true, false, 1], fire: ['모닥불 · 이야기 소리가 들린다', true, '모닥불', false], patch: ['심기', '살피기', '거두기', '심기', 80],
    still: [0, 0], hearthArt: 'base', ripeArt: 'guild-decor-pumpkin-3', dummyArt: 'guild-decor-dummy', drill: true, back: true, mark: true, clean: true });
});

test('길드: 습격의 밤에는 단원 모두가 등불을 나눠 지키고, 꺼진 등불을 다시 켜며, 이기면 지킴 등불을 얻는다', { timeout: 150000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    await open('graben-camp', 'three-sparrows', { x: 760, y: 1760, step: 0 });
    __saves.setItem('untitled-rpg.guild', JSON.stringify({ version: 1, greeted: true, tales: ['raid'], guildXp: 2e3, resources: { wood: 100, stone: 100, seal: 5 }, facilities: { hall: 2, smithy: 1, quarters: 1, board: 1 },
      members: { sed: { xp: 0 }, lian: { xp: 0 }, moa: { xp: 0 }, garen: { xp: 0 } }, party: ['sed'] }));
    s.guild.reload(); s.guild.enterTown(); await ready('guild-town'); step(6);
    s.guild.startHunt('h6-raid-night', false); await ready('guild-night'); guard(); step(4);
    const fight = s.encounters.encounters.find(e => e.run), run = fight.run, crew = s.guild.partyFighters.length, town = s.stages.activeIds.join(), shade = !!s.chapterShade;
    const shown = name => s.children.list.filter(obj => obj.name === name && obj.visible);
    let incomingArt = false, descent = false;
    for (let i = 0; i < 400 && !s.enemies.some(e => e.character.alive); i++) {
      incomingArt ||= shown('guild-night-omen').some(marker => marker.texture.key === 'guild-raid-direction');
      descent ||= shown('wall-climber-motion').some(climber => climber.frame.name.startsWith('descent-'));
      step(1);
    }
    const landed = shown('wall-climber-motion').length === 0 && shown('guild-night-omen').length === 0;
    const posts = shown('guild-raid-lamp-post').length;
    const said = [], callout = s.hud.showCallout.bind(s.hud); s.hud.showCallout = (text, ...rest) => { said.push(text); return callout(text, ...rest); };
    // 등불 하나가 꺼지면 그 곁에 서서 다시 켠다
    const C = { x: 1520, y: 1200 }, lamp = { x: C.x + 240, y: C.y + 160 };
    for (const { npc } of s.guild.partyFighters) npc.placeAt(C.x - 300, C.y + 200);
    const held = s.enemies.filter(e => e.character.alive); s.player.placeAt(C.x - 300, C.y + 240);
    const flame = shown('guild-raid-lamp-flame').find(art => art.depth === lamp.y + 1 && art.x > lamp.x);
    const full = flame.scaleX;
    let dimmed = false;
    for (let i = 0; i < 400 && run.lamps[3] > 0; i++) {
      for (const e of held) { e.character.placeAt(lamp.x + 30, lamp.y + 20); e.interrupt(s.now, 200); }
      step(1);
      dimmed ||= flame.visible && flame.scaleX < full * .78;
    }
    const out = run.lamps[3] <= 0;
    const flameOut = !flame.visible;
    for (const e of held) if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(99999), 1, 0);
    s.player.placeAt(lamp.x + 30, lamp.y + 24);
    for (let i = 0; i < 200 && run.lamps[3] <= 0; i++) step(1);
    const relit = run.lamps[3] === 1;
    const flameRelit = flame.visible;
    for (let i = 0; i < 4000 && !run.result; i++) { if (i % 20 === 0) for (const e of s.enemies) if (e.character.alive) s.resolveEnemyHit(e, e.character.hurt(99999), 1, 0); step(1); }
    const won = run.result.won; step(150); await ready('guild-town'); step(6);
    return { crew, night: town.includes('guild-night'), shade, out, relit, coming: said.some(text => text.endsWith('에서 온다!')), won, lamp: s.guild.save.unlockedDecor.includes('lamps-watch'), map: s.mapId,
      incomingArt, descent, landed, posts, dimmed, flameOut, flameRelit };
  })()`, 135000);
  assert.deepEqual(result, { crew: 4, night: true, shade: true, out: true, relit: true, coming: true, won: true, lamp: true, map: 'guild-town',
    incomingArt: true, descent: true, landed: true, posts: 4, dimmed: true, flameOut: true, flameRelit: true });
});

test('길드: 흉내 내는 자는 시온의 동작 셋을 외워 되돌려 치고, 같은 것 셋에는 걸려 넘어지며, 이기면 본편에 남는 것 없이 메아리 종을 얻는다', { timeout: 150000 }, async () => {
  await load('graben-street&companion=none');
  const result = await evaluate(`(async () => {
    ${WHITE_CART_KIT}${PICK_KIT}${RESCUE_KIT}
    await open('graben-camp', 'three-sparrows', { x: 760, y: 1760, step: 0 });
    __saves.setItem('untitled-rpg.guild', JSON.stringify({ version: 1, greeted: true, tales: ['raid', 'mimic'], guildXp: 99999, resources: { wood: 100, stone: 100, seal: 5 }, facilities: { hall: 2, smithy: 1, quarters: 1, board: 1 },
      members: { sed: { xp: 0 }, lian: { xp: 0 } }, party: ['sed'] }));
    s.guild.reload(); s.guild.enterTown(); await ready('guild-town'); step(6);
    s.guild.startHunt('h7-step-mimic', false); await ready('guild-hunt'); guard();
    for (let i = 0; i < 900 && !s.boss; i++) step(1);
    const boss = s.boss, skills = boss.skillsOf('step-mimic'), xp = s.progress.xp, gold = s.inventory.gold, alone = s.guild.partyFighters.length;
    const until = (check, n = 2000) => { for (let i = 0; i < n; i++) { if (check(skills.casting)) return true; s.player.hp = s.player.maxHp; step(1); } return false; };
    // 단추로 가르친다: 막기 셋이면 제 발에 걸려 넘어진다
    until(c => c?.step === 'listen');
    for (let i = 0; i < 400 && skills.casting?.step === 'listen'; i++) { if (i % 30 === 0) s.blockButton.pressed = true; s.player.hp = s.player.maxHp; step(1); }
    const trip = skills.casting?.why;
    const openArt = boss.character.sprite.image.frame.name.startsWith('mimic-open-');
    // 회피와 베기를 가르치면 그 차례가 그대로 나온다
    until(c => c?.step === 'listen');
    const taught = ['roll', 'cut', 'guard']; for (const [i, kind] of taught.entries()) skills.hear(kind, s.now + i * 400);
    until(c => c?.skill === 'recite'); const beats = [...skills.casting.beats];
    until(c => c?.step === 'windup' && c.beats[c.round] === 'guard'); step(12);
    const guardArt = boss.character.sprite.image.frame.name.startsWith('mimic-guard-');
    const notes = s.children.list.filter(obj => obj.name === 'mimic-note' && obj.visible);
    const readArt = notes.length === 3 && notes.every(obj => obj.texture.key.startsWith('guild-effect-note-'));
    s.player.placeAt(boss.character.x - 90, boss.character.y);
    const blocked = skills.bladeContact(s.now, s.player.x, s.player.y, false), riposte = skills.casting.step;
    boss.character.hp = 1; const { run } = s.encounters.encounters.find(e => e.run); s.resolveEnemyHit(boss, boss.character.hurt(99999), 1, 0);
    for (let i = 0; i < 200 && !run.result; i++) step(1);
    const won = run.result?.won; step(500); await ready('guild-town'); step(4);
    return { alone, trip, beats, openArt, guardArt, readArt, blocked, riposte, won, xp: s.progress.xp === xp, gold: s.inventory.gold - gold > 0, bell: s.guild.save.unlockedDecor.includes('center-bell'), notebook: !s.notebook?.save?.kills?.['step-mimic'] };
  })()`, 135000);
  assert.deepEqual(result, { alone: 0, trip: 'tripped', beats: ['roll', 'cut', 'guard'], openArt: true, guardArt: true, readArt: true, blocked: true, riposte: 'riposte', won: true, xp: true, gold: true, bell: true, notebook: true });
});
