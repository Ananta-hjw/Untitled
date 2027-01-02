// 16장 메인 3 「막힘」의 싸움 「구르는 비탈」 (docs/story-part4.md 제16장). 떼의 차례는 combat/rollingSlope.ts.
// 묻는 것: 굴러 내려오는 놈을 무엇에 부딪히게 할까. 배가 드러나기 전에는 칼이 튕긴다.
// 결계는 없다. 시온이 무릎을 꿇으면 잃는 것 없이 그 떼부터 다시 한다(HERO_FLOOR: 사망 처리와 잔광까지 가지 않는다).
import type { Enemy } from '../../../combat/Enemy';
import { ROLLING_SLOPE, RollingSlopeRun, type SlopeWave } from '../../../combat/rollingSlope.ts';
import { SLOPE_DONE_LINES } from '../../../story/chapterSixteen.ts';
import { gullyNight, slopeActive } from '../../../story/chapterSixteenSteps.ts';
import { DRY_GULLY, HAWK_POINTS, ROLLER_POINTS, SLOPE_FIELD, SLOPE_RETRY } from '../../../world/dryGully.ts';
import { insideArena } from '../../../combat/bossArena.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

const ROLLER = 'ash-roller' as const, HAWK = 'cliff-hawk' as const;
const HERO_FLOOR = 1;
/** 칼이 튕겼을 때의 귀띔은 이만큼 튕긴 뒤에 한 번만 한다 */
const HINT_AFTER = 4;

export class RollingSlope implements Encounter<Enemy> {
  /** 지금 도는 싸움 (화면 시험과 전투 재생도 읽는다) */
  run?: RollingSlopeRun;
  private readonly host: EncounterHost<Enemy>;
  private readonly foes: Enemy[] = [];
  /** 이미 몰아낸 떼. 쓰러져도 여기서부터 잇는다 */
  private wave = 0;
  private bounces = 0;
  private over = false;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  private get active(): boolean { return !this.over && slopeActive(this.host.quests()); }

  /** 마른 물골의 밤에는 이야기의 마물만 나온다 */
  quietMap(): boolean { return gullyNight(this.host.quests()); }
  owns(enemy: Enemy): boolean { return this.foes.includes(enemy); }
  busy(): boolean { return !!this.run; }
  /** 떼가 몰려오는 동안만 막는다. 무릎을 꿇고 비탈 아래로 내려오면 나가서 채비할 수 있다 */
  exitBlock(): string | undefined { return this.run ? '비탈 위에서 짐승들이 몰려온다. 끝까지 버티자.' : undefined; }

  update(now: number): void {
    const { host } = this, hero = host.hero();
    if (!this.active || !hero || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.run) {
      if (!insideArena(SLOPE_FIELD, hero.x, hero.y) || host.fightGuide('rolling-slope')) return;
      host.clearMapFoes();
      host.setHeroFloor(HERO_FLOOR);
      host.sound?.('warn');
      this.run = new RollingSlopeRun(now, this.wave);
    }
    if (host.heroHealth().hp <= HERO_FLOOR) return this.restart();
    this.countFallen();
    const event = this.run.step(now);
    if (event?.kind === 'done') return this.finish();
    if (event) this.call(event.index, event.wave, now);
    host.holdoutBar(this.run.progress, '구르는 비탈', '돌과 바위 턱에 부딪히게 하라', RollingSlopeRun.marks);
  }

  heroDown(): void { this.cleanup(); }
  destroy(): void { this.cleanup(); }

  private countFallen(): void {
    for (let i = this.foes.length - 1; i >= 0; i--) {
      if (this.host.fighting(this.foes[i]!)) continue;
      this.foes.splice(i, 1);
      this.run!.felled();
    }
  }

  private call(index: number, { rollers, hawks }: SlopeWave, now: number): void {
    const { host } = this;
    this.wave = index;
    host.callout(['이리스: 매부터 온다! 떨어지는 돌을 써!', '이리스: 둘이 굴러와! 바위 턱 뒤로!', '이리스: 마지막 떼야!'][index]!);
    host.shake(260, 0.004);
    for (let i = 0; i < hawks; i++) this.wake(host.spawnStory(HAWK, ...at(HAWK_POINTS, i + index), ROLLING_SLOPE.level), now);
    for (let i = 0; i < rollers; i++) {
      const roller = host.spawnStory(ROLLER, ...at(ROLLER_POINTS, i + index), ROLLING_SLOPE.level);
      roller.setContactRule((_hero, piercing) => this.touch(roller, piercing));
      this.wake(roller, now);
    }
  }

  private wake(enemy: Enemy, now: number): void {
    enemy.wake(now);
    this.foes.push(enemy);
    this.host.dust(enemy.character.x, enemy.character.y, 8, now, 70);
  }

  /** 등딱지는 칼을 튕긴다. 뒤집혀 배가 드러난 동안과, 꿰뚫는 칼(반격·일섬)만 든다 */
  private touch(roller: Enemy, piercing: boolean): { blocked: true; popup: string } | undefined {
    if (piercing || roller.skillsOf(ROLLER)?.casting?.step === 'belly') return undefined;
    if (++this.bounces === HINT_AFTER) this.host.callout('이리스: 등은 돌덩이야! 어디든 부딪혀서 뒤집히게 해!');
    return { blocked: true, popup: '튕김' };
  }

  private restart(): void {
    const { host } = this;
    this.cleanup();
    host.healHero?.();
    host.placeHero(SLOPE_RETRY);
    host.callout('무릎이 꺾였다 · 이리스가 비탈 아래로 끌어냈다. 다시 올라가자');
  }

  private finish(): void {
    const { host } = this;
    this.cleanup();
    this.over = true;
    host.speak(SLOPE_DONE_LINES, () => host.record({ type: 'kill', map: host.mapId, encounter: 'rolling-slope' }));
  }

  private cleanup(): void {
    const { host } = this;
    if (this.run) {
      host.setHeroFloor(0);
      host.hideBossBar();
    }
    this.run = undefined;
    for (const enemy of this.foes) if (host.fighting(enemy)) host.vanish(enemy);
    this.foes.length = 0;
  }
}

const at = (points: readonly { readonly x: number; readonly y: number }[], i: number): [number, number] => {
  const { x, y } = points[i % points.length]!;
  return [x, y];
};

export const ROLLING_SLOPE_ENCOUNTER: EncounterDefinition<Enemy, RollingSlope> = {
  id: 'rolling-slope',
  active: (quests, map) => map === DRY_GULLY && gullyNight(quests),
  preloadSpawns: () => [{ key: ROLLER }, { key: HAWK }],
  create: host => new RollingSlope(host),
};
