// 13장 메인 1 「돌 속의 두드림」의 짧은 싸움: 돌 언덕이 몸을 일으킨다. 칼이 튕겨 나오고, 얼마 버티면 석공과 카이렌이 물러나라고 외친다.
// 보스 「돌을 껴입는 자」와 같은 몸(combat/bosses/StoneCladSkills.ts)을 부르되 쓰러뜨리지 않는다. 잃는 것도 없다.
import { insideArena } from '../../../combat/bossArena.ts';
import type { Enemy } from '../../../combat/Enemy';
import { STONE_CLAD } from '../../../combat/stoneClad.ts';
import { HILL_LINES } from '../../../story/chapterThirteen.ts';
import { hillStirs } from '../../../story/chapterThirteenSteps.ts';
import { HILL, STONE_CLAD_ARENA, STONE_GORGE } from '../../../world/stoneGorge.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export const HILL_STIRS = {
  /** 이만큼 버티면 물러난다 */
  lastMs: 13_000,
  /** 싸우는 동안 시온의 체력이 멈추는 바닥 (비율). 여기 닿으면 곧바로 물러난다. */
  heroFloor: 0.3,
} as const;
/** 물러난 뒤 서는 옛 갱도 앞 */
const BACK_AT = { x: 780, y: 860 } as const;

export class HillStirs implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private hill?: Enemy;
  private until = 0;
  private over = false;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  owns(enemy: Enemy): boolean { return enemy === this.hill; }
  quietMap(): boolean { return hillStirs(this.host.quests()); }
  busy(): boolean { return !!this.hill; }

  update(now: number): void {
    const { host } = this;
    if (this.over || !hillStirs(host.quests()) || !host.heroAlive() || host.talking() || host.cutscene() || host.traveling()) return;
    if (!this.hill) {
      const hero = host.hero();
      if (hero && insideArena(STONE_CLAD_ARENA, hero.x, hero.y) && !host.bossWarning() && !host.bossPresent()) this.rise();
      return;
    }
    const { hp, maxHp } = host.heroHealth();
    if (now >= this.until || hp <= Math.ceil(maxHp * HILL_STIRS.heroFloor)) this.withdraw();
  }

  destroy(): void {
    if (this.hill) this.host.setHeroFloor(0);
    this.hill = undefined;
  }

  private rise(): void {
    const { host } = this;
    host.clearMapFoes();
    host.stage('hill')?.hillWakes();
    host.warnBoss([{ key: 'stone-clad', ...HILL, level: STONE_CLAD.level, boss: true, midBoss: 'stone-clad' }], '움직이는 돌 언덕', {
      arena: STONE_CLAD_ARENA,
      rise: true,
      nameless: true,
      barName: '움직이는 돌 언덕',
      entrance: () => '이리스: 언덕이 아니야. 저거 살아 있어!',
      spawned: enemy => {
        this.hill = enemy;
        this.until = host.now() + HILL_STIRS.lastMs;
        host.stage('hill')?.hillRises(true);
        host.setHeroFloor(Math.ceil(host.heroHealth().maxHp * HILL_STIRS.heroFloor));
        const skills = enemy.skillsOf('stone-clad');
        if (skills) {
          skills.arena = STONE_CLAD_ARENA;
          skills.repertoire = ['slash', 'dive'];
        }
        // 지금은 결을 모른다: 어디를 쳐도 튕겨 나온다.
        enemy.setContactRule(() => ({ blocked: true, popup: '튕김' }));
      },
    });
  }

  private withdraw(): void {
    const { host } = this;
    this.over = true;
    host.shake(520, 0.008);
    host.sound?.('heavy');
    host.speak(HILL_LINES, () => {
      const { hill } = this;
      this.hill = undefined;
      host.setHeroFloor(0);
      host.endBoss();
      if (hill) host.vanish(hill);
      host.stage('hill')?.hillRises(false);
      host.healHero?.();
      host.record({ type: 'kill', map: host.mapId, encounter: 'hill-stirs' });
      host.turnTo(BACK_AT, STONE_GORGE, { title: '잠시 뒤', sub: '바위 협곡 · 막아 둔 옛 갱도 앞' });
    });
  }
}

export const HILL_STIRS_ENCOUNTER: EncounterDefinition<Enemy, HillStirs> = {
  id: 'hill-stirs',
  // 앞 단계(틈 너머의 안부)에서 맵을 다시 열지 않고 일어나므로 그림을 미리 불러 둔다.
  preloadSpawns: quests => quests['knock-in-stone']?.status === 'active' ? [{ key: 'stone-clad' }] : [],
  nextArena: quests => hillStirs(quests) ? STONE_CLAD_ARENA : undefined,
  create: host => new HillStirs(host),
};
