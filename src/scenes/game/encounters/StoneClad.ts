// 13장 메인 3의 보스 「돌을 껴입는 자」 (docs/story-part3.md 제13장). 묻는 것은 하나다: 박자를 따라올 수 있는가.
// 이 사건이 맡는 것: 빈터의 언덕이 일어서기, 돌이 벗겨지고 붙을 때의 흔들림과 소리, 처음 겪는 기술의 안내와 놈의 말.
// 규칙은 combat/stoneClad.ts, 기술은 combat/bosses/StoneCladSkills.ts, 바닥 공격의 피해는 hero/GroundHazards.ts.
import { insideArena } from '../../../combat/bossArena.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import type { OpenWhy } from '../../../combat/bosses/StoneCladSkills';
import { STONE_CLAD, type CladSkill } from '../../../combat/stoneClad.ts';
import { stoneCladActive, stoneCladFallen } from '../../../story/chapterThirteenSteps.ts';
import { HILL, STONE_CLAD_ARENA, STONE_GORGE } from '../../../world/stoneGorge.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 처음 겪는 기술의 안내 (기술마다 한 번) */
const FIRST_SIGHT: Readonly<Record<CladSkill, string>> = {
  slash: '금빛은 모두 받아칠 수 있다. 스쳐 간 뒤 돌아서서 한 번 더 온다!',
  dive: '그림자가 굳으면 떨어진다. 막을 수 없다, 비켜라',
  shards: '날아오는 돌조각을 받아치면 되돌아간다. 박자를 맞춰라!',
  spikes: '보랏빛 띠에서 돌이 솟는다. 빈 띠로 옮겨 서라',
  chase: '발밑을 쫓아 돌이 솟는다. 멈추지 말고 걸어라!',
  storm: '시온: 통째로 걸쳤네. 결이 빛나는 쪽에서 파쇄 일격!',
};
const OPENED: Partial<Record<OpenWhy, string>> = {
  bare: '돌을 껴입는 자: …보지 마라. 보지 말란 말이다!',
  shatter: '결을 깼다! 큰 돌이 한꺼번에 쏟아진다',
  worn: '돌옷이 닳아 떨어졌다! 몰아쳐라',
  tail: '꼬리를 세웠다! 지금이다',
  parried: '모두 받아 냈다! 놈이 휘청인다',
  returned: '제 돌에 맞고 휘청인다! 지금이다',
  spent: '돌을 새로 껴입느라 지쳤다. 지금 쳐라',
};
/** 돌이 벗겨지고 붙을 때: 흔들림과, 처음 한 번만 하는 말 */
const NEWS: Partial<Record<HazardKind, { readonly shake: number; readonly ice?: boolean; readonly text?: string }>> = {
  'paw-off': { shake: 0.006, text: '시온: 앞발은 벗겼어!' },
  'back-off': { shake: 0.006, text: '시온: 등도 벗겼어!' },
  'tail-off': { shake: 0.006, text: '시온: 꼬리도 벗겼어!' },
  'mantle-on': { shake: 0.008, ice: true },
  'mantle-off': { shake: 0.012 },
  'grain-shown': { shake: 0 },
  bloom: { shake: 0.004, ice: true },
  'plates-on': { shake: 0.006, ice: true },
};

export class StoneClad implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private clad?: Enemy;
  private readonly told = new Set<string>();
  /** 방금 본 기술이나 무너진 까닭 */
  private seen?: string;

  constructor(host: EncounterHost<Enemy>) { this.host = host; }

  owns(enemy: Enemy): boolean { return enemy === this.clad; }
  /** 돌 언덕이 일어선 협곡에는, 놈이 쓰러진 날 저녁까지 다른 마물이 얼씬도 하지 않는다 */
  quietMap(): boolean {
    const quests = this.host.quests();
    return stoneCladActive(quests) || stoneCladFallen(quests);
  }

  update(): void {
    const { host } = this;
    if (this.clad) return this.watch(this.clad);
    const hero = host.hero();
    if (!hero || !stoneCladActive(host.quests()) || !host.heroAlive() || host.bossWarning() || host.bossPresent() || host.cutscene() || host.talking()
      || !insideArena(STONE_CLAD_ARENA, hero.x, hero.y)) return;
    if (host.fightGuide('stone-clad')) return;
    host.clearMapFoes();
    host.warnBoss([{ key: 'stone-clad', ...HILL, level: STONE_CLAD.level, boss: true, midBoss: 'stone-clad' }], STONE_CLAD.name, {
      arena: STONE_CLAD_ARENA,
      rise: true,
      entrance: () => '돌을 껴입는 자: 돌아가라. …내 돌이다.',
      phaseTwo: () => {
        host.callout('돌을 껴입는 자: 더… 더 무거운 돌을!');
        host.shake(420, 0.009);
      },
      spawned: enemy => {
        this.clad = enemy;
        host.hill()?.hillRises(true);
        const skills = enemy.skillsOf('stone-clad');
        if (skills) skills.arena = STONE_CLAD_ARENA;
      },
    });
  }

  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    const news = enemy === this.clad ? NEWS[kind] : undefined;
    if (!news) return false;
    const { host } = this, { x, y } = enemy.character;
    if (news.shake) {
      host.shake(240, news.shake);
      host.sound?.(news.ice ? 'frost-crack' : 'heavy');
      host.dust(x, y, 10, now, 110);
    }
    if (news.text) this.tell(kind, news.text);
    return true;
  }

  defeated(enemy: Enemy): void {
    if (enemy !== this.clad) return;
    this.clad = undefined;
    this.host.callout('돌을 껴입는 자: …춥군. 이렇게, 가벼웠나.');
  }

  destroy(): void { this.clad = undefined; }

  private watch(clad: Enemy): void {
    const cast = clad.skillsOf('stone-clad')?.casting;
    const now = cast?.step === 'open' ? `open-${cast.why}` : cast?.skill;
    if (now === this.seen) return;
    this.seen = now;
    if (!cast) return;
    const text = cast.step === 'open' ? cast.why && OPENED[cast.why] : cast.skill !== 'open' ? FIRST_SIGHT[cast.skill] : undefined;
    if (text) this.tell(now!, text);
  }

  private tell(id: string, text: string): void {
    if (this.told.has(id)) return;
    this.told.add(id);
    this.host.callout(text);
  }
}

export const STONE_CLAD_ENCOUNTER: EncounterDefinition<Enemy, StoneClad> = {
  id: 'stone-clad',
  active: (_quests, map) => map === STONE_GORGE,
  preloadSpawns: quests => quests['stone-wearer']?.status === 'active' ? [{ key: 'stone-clad' }] : [],
  nextArena: quests => stoneCladActive(quests) ? STONE_CLAD_ARENA : undefined,
  create: host => new StoneClad(host),
};
