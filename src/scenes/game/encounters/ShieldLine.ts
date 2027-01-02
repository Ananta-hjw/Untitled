// 11장 메인 2 「벽 밑의 순찰병」의 방패선. 규칙과 구령의 차례는 combat/shieldLine.ts, 자리 표시와 기사들의 움직임은 벽 밑 길의 연출이 그린다.
// 순찰조가 이 길에 있는 동안에는 맵의 마물이 나오지 않는다(quietMap).
import { insideArena } from '../../../combat/bossArena.ts';
import { ORDER_CALLS, SHIELD_LINE, ShieldLineRun, type ShieldEvent } from '../../../combat/shieldLine.ts';
import { patrolOnPlateau, shieldLineActive } from '../../../story/chapterElevenSteps.ts';
import { patrolSupper } from '../../../story/chapterSixteenSteps.ts';
import { SHIELD_ARENA } from '../../../world/plateauFoot.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Point } from '../../../world/maps';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

const PHASE_TEXT = { melee: '몰려온 마물과 싸우세요', call: '구령이 들렸다 · 땅에 뜬 자리로', rush: '자리를 지키세요', last: '남은 마물을 물리치세요', done: '' } as const;

export class ShieldLine implements Encounter<Enemy> {
  /** 지금 도는 싸움 (화면 테스트도 읽는다) */
  run?: ShieldLineRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly foes: Enemy[] = [];

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  private get active(): boolean { return shieldLineActive(this.host.quests()); }

  quietMap(): boolean { const quests = this.host.quests(); return patrolOnPlateau(quests) || patrolSupper(quests); }
  owns(enemy: Enemy): boolean { return this.foes.includes(enemy); }
  busy(): boolean { return !!this.run; }
  exitBlock(): string | undefined { return this.active ? '방패선을 두고 갈 수는 없어' : undefined; }

  update(now: number): void {
    const { host } = this, hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      if (!insideArena(SHIELD_ARENA, hero.x, hero.y) || host.fightGuide('shield-line')) return;
      host.openArena(SHIELD_ARENA);
      host.closeArena();
      host.callout('카이렌: 방패 들어!');
      this.run = new ShieldLineRun(now, SHIELD_ARENA);
    }
    const { run } = this;
    const left = this.foes.filter(foe => host.fighting(foe)).length;
    for (const event of run.step(now, hero, left)) this.play(event, now, hero);
    if (!this.run) return;
    const elapsed = now - run.phaseAt;
    host.stage('shields')?.line({
      mark: run.mark, order: run.mark ? run.round.order : undefined, urgency: run.phase === 'call' ? Math.min(1, elapsed / run.round.callMs) : run.phase === 'rush' ? 1 : 0,
      rush: run.phase === 'rush' ? Math.min(1, elapsed / run.rushMs) : undefined,
    }, now);
    host.holdoutBar(run.progress, '방패선', run.phase === 'call' || run.phase === 'rush' ? `${ORDER_CALLS[run.round.order]} · ${PHASE_TEXT[run.phase]}` : PHASE_TEXT[run.phase]);
  }

  heroDown(): void {
    this.host.hideBossBar();
    this.host.stage('shields')?.line(undefined, this.host.now());
    this.run = undefined;
  }

  private play(event: ShieldEvent, now: number, hero: Point): void {
    const { host } = this;
    switch (event.kind) {
      case 'foes':
        for (const { key, dx, dy } of event.round.foes) {
          const at = { x: SHIELD_ARENA.x + dx, y: SHIELD_ARENA.y + dy };
          const foe = host.spawnStory(key, at.x, at.y, SHIELD_LINE.level);
          foe.wake(now);
          this.foes.push(foe);
          host.dust(at.x, at.y, 8, now, 80);
        }
        break;
      case 'call': host.callout(`카이렌: ${ORDER_CALLS[event.round.order]}`); host.sound?.('warn'); break;
      case 'rush': host.shake(this.run!.rushMs, 0.004); host.sound?.('heavy'); break;
      case 'covered': this.scales(hero, now); break;
      case 'exposed':
        host.callout('이리스: 시온, 이쪽!');
        host.groundHit({ name: '잿돌 구르미 떼', level: SHIELD_LINE.level, what: '휩쓸기', damage: SHIELD_LINE.damage,
          from: { x: hero.x - 100, y: hero.y }, push: SHIELD_LINE.push });
        break;
      case 'done': this.finish(); break;
    }
  }

  /** 저울 베기: 자리를 지키면 카이렌이 방패 앞의 마물 하나를 벤다. 늘 같은 힘으로 한 번. */
  private scales(hero: Point, now: number): void {
    const { host } = this;
    let nearest: Enemy | undefined, best: number = SHIELD_LINE.scales.reach;
    for (const foe of this.foes) {
      const distance = Math.hypot(foe.character.x - hero.x, foe.character.y - hero.y);
      if (host.fighting(foe) && distance <= best) { nearest = foe; best = distance; }
    }
    if (nearest) {
      host.stage('shields')?.cut?.(now);
      host.allyBlow('kairen', nearest, SHIELD_LINE.scales.damage, '저울 베기');
    }
  }

  private finish(): void {
    const { host } = this;
    this.run = undefined;
    host.hideBossBar();
    host.stage('shields')?.line(undefined, host.now());
    host.liftArena();
    host.record({ type: 'kill', map: host.mapId, encounter: 'shield-line' });
    host.callout('먼지가 가라앉는다 · 방패선이 버텼다');
  }
}

export const SHIELD_LINE_ENCOUNTER: EncounterDefinition<Enemy, ShieldLine> = {
  id: 'shield-line',
  preloadSpawns: quests => patrolOnPlateau(quests) ? [{ key: 'ash-roller' }, { key: 'cliff-hawk' }] : [],
  nextArena: quests => shieldLineActive(quests) ? SHIELD_ARENA : undefined,
  create: host => new ShieldLine(host),
};
