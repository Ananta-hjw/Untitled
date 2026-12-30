// 4장 메인 3 「서리 수레」 단계 7의 하겔의 시험 (docs/story-chapter4.md "하겔"): 서리 수레를 지키는 버티기.
// 눈보라 속 결계 자리에 들어서면 경고 → 결계 → 하겔이 걸어 나오고, 진행 막대가 다 찰 때까지 수레를 지킨다.
// 규칙은 순수 combat/hagelTrial.ts, 기술 그림과 수레는 눈보라 고개 연출(world/stages/blizzardPass.ts)이 그린다.
// 하겔은 쓰러뜨릴 수 없는 적(Enemy)으로, 이 사건이 매 프레임 자리와 몸짓을 정해 준다(Enemy.script).
// 수레에 기술이 세 번 닿으면 하겔이 "지키지 못했군. 다시"라며 처음부터 다시 건다(잔광 없음). 시온이 쓰러지면 보통처럼 쓰러진다.
// 진행 막대가 차고 시온이 수레 앞 표시에 서면 수레가 서리로 흩어지고 짧은 연출 뒤 처치 사건을 기록한다.
import { insideArena } from '../../../combat/bossArena.ts';
import { BOSS } from '../../../combat/bossPattern.ts';
import { HOLDOUT_TITLES } from '../../../combat/bossTitles.ts';
import { HAGEL, HagelTrialRun, keepWallSide } from '../../../combat/hagelTrial.ts';
import type { HagelCast, HagelEvent } from '../../../combat/hagelTrial.ts';
import { hagelGuardSteps, hagelTrialActive } from '../../../story/frostCart.ts';
import { HAGEL_ARENA, HAGEL_RISE } from '../../../world/blizzardPass.ts';
import type { TrialView } from '../../../world/blizzardPainter';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 수레 앞을 막아선 뒤 수레가 흩어지는 것을 보여 주고 연출로 넘어가기까지 (ms) */
const GUARD_PAUSE_MS = 1700;

function skillPose(cast: HagelCast, elapsed: number): number {
  switch (cast.skill) {
    case 'wall': return elapsed < 180 ? 0 : elapsed < HAGEL.wall.holdMs - 220 ? 1 : 2;
    case 'spikes': return elapsed < cast.telegraphMs ? 0 : elapsed < cast.telegraphMs + 260 ? 1 : 2;
    case 'rise': return elapsed < HAGEL.rise.telegraphMs * .55 ? 0 : 1;
    case 'shove': return cast.endAt !== undefined ? 2 : elapsed < HAGEL.shove.windupMs ? 0 : 1;
  }
}

export class HagelTrial implements Encounter<Enemy> {
  run?: HagelTrialRun;
  hagel?: Enemy;
  warningEnd?: number;
  /** 수레 앞을 막아선 때 */
  private guardedAt?: number;
  private wallWave?: TrialView['wallWave'];
  private scripted = false;
  /** 현재 기술에서 예고 안광을 이미 띄웠는지 */
  private glintCastAt = -Infinity;
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  quietMap(): boolean {
    return hagelTrialActive(this.host.quests(), this.host.mapId);
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.hagel;
  }

  afterHero(now: number, dt: number): void {
    const host = this.host;
    const painter = host.blizzard();
    if (!hagelTrialActive(host.quests(), host.mapId)) {
      if (this.run) this.clear();
      return;
    }
    const hero = host.hero();
    if (!hero || !host.heroAlive() || host.cutscene() || host.talking() || host.traveling()) return;
    if (this.guardedAt !== undefined) {
      host.stopHero();
      if (!this.scripted && now - this.guardedAt >= GUARD_PAUSE_MS) {
        this.scripted = true;
        host.playScript(hagelGuardSteps(), () => this.finish());
      }
      return;
    }
    if (!this.run && this.warningEnd === undefined && insideArena(HAGEL_ARENA, hero.x, hero.y)) {
      // 안개를 잣는 자처럼 처음 맞붙을 때 안내 창을 먼저 띄우고, 닫힌 다음 프레임에 경고·흔들림·알림을 시작한다.
      if (host.fightGuide('hagel-trial')) return;
      this.warningEnd = now + BOSS.warningMs;
      host.showWarning(HAGEL.name, now, '수레를 지켜라', HOLDOUT_TITLES['hagel-trial']);
      host.openArena(HAGEL_ARENA);
      host.shake(BOSS.warningMs * .3, .003);
      host.clearMapFoes();
      host.callout('눈보라 속에서 거대한 방패가 먼저 보인다…');
    }
    if (this.warningEnd !== undefined) {
      host.updateWarning(now);
      if (now < this.warningEnd) return;
      this.warningEnd = undefined;
      host.hideWarning();
      host.closeArena();
      this.start(now);
    }
    const run = this.run;
    const hagel = this.hagel;
    if (!run || !hagel) return;
    const tryParry = host.parryProjectile
      ? (line: { readonly from: { x: number; y: number }; readonly dir: { x: number; y: number } }, chargeOnly = false, attack: 'spikes' | 'wall-wave' | 'shove' = chargeOnly ? 'shove' : 'spikes') => {
          const damage = attack === 'shove' ? HAGEL.shove.damage : attack === 'wall-wave' ? HAGEL.wall.waveDamage : HAGEL.spikes.damage;
          const label = attack === 'wall-wave' ? '방패 파동' : undefined;
          return host.parryProjectile!(line.from, line.dir, damage, hagel, chargeOnly, label);
        }
      : undefined;
    const wallFacing = run.cast?.skill === 'wall' ? run.cast.facing : undefined;
    for (const event of run.step(now, dt, hero, host.heroDodging(), tryParry)) {
      if (event.kind === 'wall-wave' && wallFacing) this.wallWave = { at: now, origin: { ...run.hagel }, facing: { ...wallFacing } };
      this.handle(event, now);
    }
    // 예고 안광: 서리 창(매 연사 발마다 황금 패링), 성벽 마무리 파동(황금 패링), 방패 밀치기(진홍 차지 패링), 솟는 땅(보라 회피 전용)
    if (run.cast && this.glintCastAt !== run.cast.at) {
      const castElapsed = now - run.cast.at;
      if (run.cast.skill === 'spikes' && castElapsed >= Math.max(0, run.cast.telegraphMs - 440)) {
        this.glintCastAt = run.cast.at;
        host.glint?.(run.hagel.x + run.cast.line.dir.x * 52, run.hagel.y - 68, 'parry', Math.min(run.cast.telegraphMs, 440));
      } else if (run.cast.skill === 'wall' && castElapsed >= HAGEL.wall.holdMs - 460) {
        this.glintCastAt = run.cast.at;
        host.glint?.(run.hagel.x + run.cast.facing.x * 48, run.hagel.y - 70, 'parry', 460);
      } else if (run.cast.skill === 'shove') {
        this.glintCastAt = run.cast.at;
        host.glint?.(run.hagel.x + run.cast.line.dir.x * 46, run.hagel.y - 72, 'charge', HAGEL.shove.windupMs);
      } else if (run.cast.skill === 'rise' && castElapsed >= Math.max(0, HAGEL.rise.telegraphMs - 680)) {
        this.glintCastAt = run.cast.at;
        host.glint?.(run.hagel.x, run.hagel.y - 78, 'dodge', Math.min(HAGEL.rise.telegraphMs, 680));
      }
    }
    // 빙판 미끄럼 스텝 중 발밑 서리 먼지
    if (run.walking && !run.cast && Math.floor(now / 95) !== Math.floor((now - dt * 1000) / 95)) {
      host.dust(run.hagel.x, run.hagel.y, 3, now, 36);
    }
    if (this.guardedAt !== undefined) {
      hagel.script(run.hagel, run.facing, false, dt * 1000, { name: 'hagel-shove', index: 1 });
      host.hideBossBar();
      painter?.trial(undefined);
      return;
    }
    // 솟은 땅은 시온을 처음 있던 쪽에 붙잡아 둔다(끝을 돌아가는 것은 된다).
    if (run.wall) {
      const back = keepWallSide(run.wall, hero);
      if (back && host.walkable(back.x, back.y)) host.placeHero(back);
    }
    const elapsed = run.castElapsed(now);
    const spawnedWall = run.wall && run.wall.until - now > HAGEL.rise.holdMs - 230;
    const pose = run.phase === 'guarded' ? { name: 'hagel-shove', index: 1 }
      : run.phase === 'final' && !run.walking ? { name: 'hagel-shove', index: 0 }
      : run.cast ? { name: `hagel-${run.cast.skill}`, index: skillPose(run.cast, elapsed) }
      : spawnedWall ? { name: 'hagel-rise', index: 2 } : undefined;
    hagel.script(run.hagel, run.facing, run.walking, dt * 1000, pose);
    const final = run.phase === 'final' ? Math.min(1, (now - run.phaseAt) / HAGEL.final.windupMs) : undefined;
    host.holdoutBar(run.phase === 'final' ? 1 : run.progress, '수레 지키기',
      run.phase === 'final' ? '수레 앞을 막아서라' : `수레 ${HAGEL.cartHitsToFail - run.cartHits}/${HAGEL.cartHitsToFail}`);
    painter?.trial({
      now, hagel: run.hagel, facing: run.facing, cast: run.cast, elapsed, wall: run.wall, wallWave: this.wallWave,
      cartHits: run.cartHits, final, failed: run.phase === 'failed',
    });
  }

  /** 시온이 쓰러졌다: 시험을 거두고 하겔을 숨긴다 (다시 일어나면 처음부터) */
  heroDown(): void {
    this.clear();
  }

  destroy(): void {
    this.host.blizzard()?.trial(undefined);
  }

  private start(now: number): void {
    this.wallWave = undefined;
    const host = this.host;
    this.run = new HagelTrialRun(now);
    const hagel = this.hagel = host.spawnStory('hagel', HAGEL_RISE.x, HAGEL_RISE.y, HAGEL.level);
    host.titleCard(HAGEL.name, HOLDOUT_TITLES['hagel-trial'], now);
    // 쓰러뜨릴 수 없다: 무엇에 맞아도 체력이 깎이지 않는다.
    hagel.character.hpFloor = hagel.character.maxHp;
    hagel.setContactRule(hero => {
      const result = this.run?.bladeContact(host.now(), hero) ?? 'quiet';
      if (result === 'shaken') {
        host.callout('거인의 자세가 흔들렸다!');
        host.shake(180, .005);
        host.sound?.('frost-crack');
        return { blocked: true, popup: '흔들렸다!', color: '#ffe7a3', heavy: true };
      }
      if (result === 'blocked') return { blocked: true, popup: '막힘', color: '#bfe8ff' };
      if (result === 'glance') return { blocked: true, popup: '꿈쩍도 않는다', color: '#d6dde3' };
      return { blocked: true };
    });
    host.callout('거인: 뒤를 맡았다고 들었다. 지켜 봐라.');
  }

  private handle(event: HagelEvent, now: number): void {
    const host = this.host;
    const run = this.run!;
    switch (event.kind) {
      case 'skill':
        if (event.skill === 'rise') {
          host.callout('발밑이 갈라진다! 벽을 돌아 다음 서리 창에 대비하라');
        } else if (event.skill === 'shove') {
          host.callout('거인이 방패를 앞세운다! 차지 패링으로 받아치거나 수레 밖으로 비켜라');
        } else if (event.skill === 'wall' && run.count <= 3) {
          host.callout('거인이 방패를 땅에 박는다 · 옆이나 뒤로 돌아라');
        }
        break;
      case 'spike-hero':
        host.dust(event.at.x, event.at.y, 8, now, 60);
        host.sound?.('frost-crack');
        if (event.parried !== 'none') {
          if (event.parried === 'perfect' || event.parried === 'unbound') {
            host.callout('서리 창을 쳐냈다!');
          }
        } else if (event.hit) {
          host.groundHit({
            name: HAGEL.name, level: HAGEL.level, damage: HAGEL.spikes.damage, what: '서리 창', from: run.hagel, push: .6,
            slow: { scale: HAGEL.spikes.slowScale, ms: HAGEL.spikes.slowMs, callout: '서리 창에 꿰뚫려 발이 얼어붙었다' }, color: '#bfe4ff',
          });
        }
        break;
      case 'wall-wave':
        host.shake(190, .006);
        host.dust(run.hagel.x + run.facing.x * 80, run.hagel.y + run.facing.y * 40, 12, now, 110);
        host.sound?.('frost-crack');
        if (event.parried !== 'none') {
          host.callout('방패 서리 파동을 받아냈다!');
        } else if (event.hit) {
          host.groundHit({
            name: HAGEL.name, level: HAGEL.level, damage: HAGEL.wall.waveDamage, what: '방패 파동',
            from: run.hagel, push: HAGEL.wall.wavePush, color: '#bfe4ff',
          });
        }
        break;
      case 'rise':
        host.shake(260, .007);
        host.sound?.('heavy');
        if (event.heroHit) {
          const hero = host.hero()!;
          host.groundHit({
            name: HAGEL.name, level: HAGEL.level, damage: HAGEL.rise.damage, what: '솟는 땅',
            from: { x: hero.x - event.push.x * 100, y: hero.y - event.push.y * 100 }, push: HAGEL.rise.push, color: '#e2c7a3',
          });
        }
        break;
      case 'shove-hero':
        host.sound?.('heavy');
        if (event.parried) {
          host.shake(220, .009);
          host.callout('거인의 돌진을 받아쳐 멈춰 세웠다!');
        } else if (event.hit) {
          const hero = host.hero()!;
          host.groundHit({
            name: HAGEL.name, level: HAGEL.level, damage: HAGEL.shove.damage, what: '방패 밀치기',
            from: { x: hero.x - event.push.x * 100, y: hero.y - event.push.y * 100 }, push: HAGEL.shove.push, color: '#ffb47a',
          });
        }
        break;
      case 'cart-hit':
        host.shake(220, .006);
        host.sound?.('frost-crack');
        host.flash(0xcfe6f7, .25, 200);
        if (event.by !== 'final' && event.count < HAGEL.cartHitsToFail) host.callout(`수레에 금이 갔다 (${event.count}/${HAGEL.cartHitsToFail})`);
        break;
      case 'shaken':
        host.callout('거인의 자세가 흔들렸다!');
        break;
      case 'fail':
        host.callout('거인: 지키지 못했군. 다시.');
        break;
      case 'restart':
        host.callout('거인이 다시 방패를 든다');
        break;
      case 'final':
        host.callout('거인이 수레를 향해 방패를 높이 든다! 수레 앞을 막아서라');
        break;
      case 'guarded':
        this.guardedAt = now;
        host.stopHero();
        host.sound?.('frost-crack');
        host.blizzard()?.crumbleFrostCart(now);
        host.flash(0xeef7ff, .5, 500);
        host.shake(300, .006);
        break;
    }
  }

  /** 연출이 끝났다: 결계를 걷고 하겔을 거두고, 시험을 마친 것으로 기록한다 */
  private finish(): void {
    const host = this.host;
    host.hideBossBar();
    host.liftArena();
    if (this.hagel) host.vanish(this.hagel);
    this.hagel = undefined;
    host.blizzard()?.trial(undefined);
    this.run = undefined;
    host.record({ type: 'kill', map: host.mapId, monster: 'hagel', encounter: 'hagel-trial' });
  }

  private clear(): void {
    this.wallWave = undefined;
    const host = this.host;
    if (this.hagel) host.vanish(this.hagel);
    this.hagel = undefined;
    this.run = undefined;
    this.warningEnd = undefined;
    this.guardedAt = undefined;
    this.scripted = false;
    this.glintCastAt = -Infinity;
    host.blizzard()?.trial(undefined);
  }
}

export const HAGEL_TRIAL_ENCOUNTER: EncounterDefinition<Enemy, HagelTrial> = {
  id: 'hagel-trial',
  preloadSpawns: (quests, map) => hagelTrialActive(quests, map) ? [{ key: 'hagel' }] : [],
  nextArena: (quests, map) => hagelTrialActive(quests, map) ? HAGEL_ARENA : undefined,
  create: host => new HagelTrial(host),
};
