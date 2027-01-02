// 15장 메인 1 「꺼진 신호대」의 싸움 「지붕 위의 떼」 (docs/story-part3.md 제15장). 규칙은 combat/roofSwarm.ts.
// 묻는 것: 카이렌이 짚은 자리로 떼를 몰아올 수 있는가. 묶이지 않은 벽타기는 칼이 닿으면 지붕으로 튀어 오른다.
// 시온이 무릎을 꿇으면 잃는 것 없이 그 물결부터 다시 한다(HERO_FLOOR: 사망 처리와 잔광까지 가지 않는다).
import { insideArena } from '../../../combat/bossArena.ts';
import type { Enemy } from '../../../combat/Enemy';
import { ROOF_SWARM, RoofSwarmRun, insideMark, type SwarmEvent } from '../../../combat/roofSwarm.ts';
import { SWARM_DONE_LINES, SWARM_RETRY } from '../../../story/chapterFifteen.ts';
import { rescueDawn, swarmActive } from '../../../story/chapterFifteenSteps.ts';
import type { Point } from '../../../world/maps.ts';
import { CLIMBER_DESCENT_MS } from '../../../world/shutterPainter.ts';
import { SUNLIT_VILLAGE, SWARM_ARENA, SWARM_LANDINGS, SWARM_MARKS } from '../../../world/sunlitVillage.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';
import { KairenGravityPose } from './KairenGravityPose.ts';

const CLIMBER = 'wall-climber' as const;
const HERO_FLOOR = 1;
const COUNT: readonly string[] = ['', '하나', '둘', '셋'];

interface SwarmFoe { readonly enemy: Enemy; pinnedUntil: number; leap?: boolean }
/** 지붕에서 내려오는 중인 놈. hp는 튀어 오르기 전에 남아 있던 체력 */
interface Incoming { readonly at: Point; readonly landAt: number; readonly hp?: number; shown?: boolean }

export class RoofSwarm implements Encounter<Enemy> {
  run?: RoofSwarmRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly gravityPose: KairenGravityPose;
  private readonly foes: SwarmFoe[] = [];
  private readonly incoming: Incoming[] = [];
  private seq = 0;
  /** 이미 끝낸 물결. 쓰러져도 여기서부터 잇는다 */
  private wave = 0;
  private hinted = false;
  /** 카이렌이 지금 센 수 */
  private count = '하나';
  private over = false;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    this.gravityPose = new KairenGravityPose(action => host.poseNpc?.('kairen', action), '-left');
  }

  private get active(): boolean { return !this.over && swarmActive(this.host.quests()); }

  quietMap(): boolean { return this.active; }
  owns(enemy: Enemy): boolean { return this.foes.some(f => f.enemy === enemy); }
  busy(): boolean { return !!this.run; }

  update(now: number): void {
    const { host } = this, hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      if (!insideArena(SWARM_ARENA, hero.x, hero.y) || host.fightGuide('roof-swarm')) return;
      this.start(now);
    }
    if (host.heroHealth().hp <= HERO_FLOOR) return this.restart();
    this.land(now);
    this.collect(now);
    for (const event of this.run!.step(now, hero)) this.play(event, now);
    const { run } = this;
    if (!run) return;
    this.gravityPose.update(now);
    host.stage('rescue')?.swarmMark(run.mark && { at: run.mark, share: run.share(now), held: run.phase === 'hold' });
    host.holdoutBar(run.progress, '지붕 위의 떼',
      run.phase === 'hold' ? '묶였다' : run.phase === 'mark' ? `카이렌: ${this.count}!` : '카이렌이 다음 자리를 고른다', RoofSwarmRun.marks);
  }

  heroDown(): void { this.cleanup(); }
  destroy(): void { this.cleanup(); }

  private start(now: number): void {
    const { host } = this;
    host.clearMapFoes();
    host.openArena(SWARM_ARENA);
    host.closeArena();
    host.setHeroFloor(HERO_FLOOR);
    host.sound?.('warn');
    host.callout('카이렌: 짚은 자리로 데려와 주십시오. 셋을 세겠습니다.');
    this.run = new RoofSwarmRun(now, SWARM_MARKS, this.wave);
  }

  private play(event: SwarmEvent, now: number): void {
    const { host } = this;
    switch (event.kind) {
      case 'drop':
        for (let i = 0; i < event.count; i++) this.descend(now + i * 160);
        break;
      case 'wave':
        this.wave = event.wave;
        host.callout(event.wave === 1 ? '지붕에서 더 온다!' : '마지막 떼다!');
        break;
      case 'mark': this.gravityPose.gather(); break;
      case 'count': this.count = COUNT[4 - event.left]!; break;
      case 'press': this.press(event.at, event.ms, now); break;
      case 'release': this.gravityPose.ready(); break;
      case 'done': this.finish();
    }
  }

  /** 셈이 끝났다: 짚은 자리 안에 있던 놈은 무게에 눌려 묶인다 */
  private press(at: Point, ms: number, now: number): void {
    const { host } = this;
    this.gravityPose.press(now, ms);
    host.stage('rescue')?.press(at, now, ms);
    host.shake(220, 0.006);
    host.sound?.('heavy');
    let caught = 0;
    for (const foe of this.foes) {
      const { x, y } = foe.enemy.character;
      if (foe.leap || !host.fighting(foe.enemy) || !insideMark(at, x, y)) continue;
      foe.pinnedUntil = now + ms;
      foe.enemy.interrupt(now, ms);
      caught++;
    }
    host.callout(caught ? `카이렌: 눌렀습니다! · ${caught}마리가 묶였다` : '카이렌: …비었습니다. 자리를 옮기겠습니다.');
  }

  /** 칼에 닿은 놈은 묶여 있지 않으면 지붕으로 튀어 오른다. 꿰뚫는 칼(반격, 일섬)은 놓치지 않는다 */
  private touch(foe: SwarmFoe, piercing: boolean): { blocked: true; popup: string } | undefined {
    if (piercing || this.host.now() < foe.pinnedUntil) return undefined;
    foe.leap = true;
    if (!this.hinted) {
      this.hinted = true;
      this.host.callout('시온: 지붕으로 튀었어!');
    }
    return { blocked: true, popup: '튀어 오름' };
  }

  /** 쓰러진 놈을 세고, 튀어 오른 놈을 지붕으로 보낸다 */
  private collect(now: number): void {
    const { host } = this;
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const foe = this.foes[i]!, { character } = foe.enemy;
      if (!host.fighting(foe.enemy)) this.run!.felled();
      else if (foe.leap) {
        host.stage('shutter')?.climberMotion?.('recoil', character, now);
        host.dust(character.x, character.y, 6, now, 50);
        this.descend(now + ROOF_SWARM.leapMs, character.hp);
        host.vanish(foe.enemy);
      } else continue;
      this.foes.splice(i, 1);
    }
  }

  private descend(at: number, hp?: number): void {
    this.incoming.push({ at: SWARM_LANDINGS[this.seq++ % SWARM_LANDINGS.length]!, landAt: at + CLIMBER_DESCENT_MS, hp });
  }

  private land(now: number): void {
    for (let i = this.incoming.length - 1; i >= 0; i--) {
      const drop = this.incoming[i]!;
      if (!drop.shown && now >= drop.landAt - CLIMBER_DESCENT_MS) {
        drop.shown = true;
        this.host.stage('shutter')?.climberMotion?.('descent', drop.at, now);
      }
      if (now < drop.landAt) continue;
      this.incoming.splice(i, 1);
      const enemy = this.host.spawnStory(CLIMBER, drop.at.x, drop.at.y, ROOF_SWARM.level);
      if (drop.hp !== undefined) enemy.character.hp = Math.min(enemy.character.hp, drop.hp);
      const foe: SwarmFoe = { enemy, pinnedUntil: 0 };
      enemy.setContactRule((_hero, piercing) => this.touch(foe, piercing));
      enemy.wake(now);
      this.foes.push(foe);
    }
  }

  private restart(): void {
    const { host } = this;
    this.cleanup();
    host.healHero?.();
    host.placeHero(SWARM_RETRY);
    host.callout('무릎이 꺾였다 · 카이렌이 끌어냈다. 숨을 고르고 다시 들어가자');
  }

  private finish(): void {
    const { host } = this;
    this.cleanup();
    this.over = true;
    host.speak(SWARM_DONE_LINES, () => host.record({ type: 'kill', map: host.mapId, encounter: 'roof-swarm' }));
  }

  private cleanup(): void {
    const { host } = this;
    if (this.run) {
      host.setHeroFloor(0);
      this.gravityPose.ready();
      host.hideBossBar();
      host.liftArena();
    }
    this.run = undefined;
    for (const { enemy } of this.foes) if (host.fighting(enemy)) host.vanish(enemy);
    this.foes.length = 0;
    this.incoming.length = 0;
    host.stage('shutter')?.clearClimberDescents?.();
    host.stage('rescue')?.swarmMark(undefined);
  }
}

export const ROOF_SWARM_ENCOUNTER: EncounterDefinition<Enemy, RoofSwarm> = {
  id: 'roof-swarm',
  active: (quests, map) => map === SUNLIT_VILLAGE && rescueDawn(quests),
  preloadSpawns: quests => rescueDawn(quests) ? [{ key: CLIMBER }] : [],
  nextArena: quests => swarmActive(quests) ? SWARM_ARENA : undefined,
  create: host => new RoofSwarm(host),
};
