// 13장 메인 3의 보스 「돌을 껴입는 자」 (docs/story-part3.md 제13장). 묻는 것은 하나다: 무엇부터 벗길까.
// 이 사건이 맡는 것: 빈터의 언덕이 일어서기, 돌이 벗겨지고 붙을 때의 흔들림과 소리, 처음 겪는 기술의 안내.
// 규칙은 combat/stoneClad.ts, 기술은 combat/bosses/StoneCladSkills.ts, 돌비의 피해는 hero/GroundHazards.ts.
import { insideArena } from '../../../combat/bossArena.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { STONE_CLAD } from '../../../combat/stoneClad.ts';
import { stoneCladActive, stoneCladFallen } from '../../../story/chapterThirteenSteps.ts';
import { HILL, STONE_CLAD_ARENA, STONE_GORGE } from '../../../world/stoneGorge.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 처음 겪는 기술의 안내 (기술마다 한 번) */
const FIRST_SIGHT: Partial<Record<string, string>> = {
  paw: '금빛 앞발은 막아라. 정밀 패링이면 앞발의 돌이 갈라진다',
  tail: '옆이나 뒤에 붙으면 꼬리가 온다. 붉은 안광에 차지 패링!',
  rain: '그늘진 자리로 돌이 떨어진다. 막을 수 없다, 비켜라',
  wear: '시온: 또 입으려고 해. 저 돌부터 깨야겠다!',
  tear: '땅에서 돌을 뜯어낸다. 지금 몰아쳐라',
  mantle: '시온: 통째로 걸쳤네. …받침돌 하나. 어디에 있지?',
};
const OPENED: Partial<Record<string, string>> = {
  bare: '시온: 다 벗겼다. 지금이야!',
  shatter: '받침돌을 깼다! 돌이 한꺼번에 쏟아진다',
  worn: '돌옷이 닳아 떨어졌다! 몰아쳐라',
  tail: '꼬리를 세웠다! 넘어진 지금이다',
  missed: '입을 돌이 없어 헛디뎠다! 몰아쳐라',
};
/** 돌이 벗겨지고 붙을 때: 흔들림과, 처음 한 번만 하는 말 */
const NEWS: Partial<Record<HazardKind, { readonly shake: number; readonly text?: string }>> = {
  'paw-off': { shake: 0.006, text: '시온: 앞발은 벗겼어!' },
  'back-off': { shake: 0.006, text: '시온: 등도 벗겼어!' },
  'tail-off': { shake: 0.006, text: '시온: 꼬리도 벗겼어!' },
  'mantle-on': { shake: 0.008 },
  'mantle-off': { shake: 0.012 },
  'grain-shown': { shake: 0, text: '시온: 저기다. 결이 빛나는 쪽에서 파쇄 일격!' },
  'stone-cut': { shake: 0.003 },
  'stone-worn': { shake: 0.004, text: '돌을 다시 붙였다. 바닥에 남은 돌을 먼저 깨면 못 입는다' },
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
      entrance: () => '시온: 돌마다 얼음으로 붙였어. 하나씩 벗기자.',
      phaseTwo: () => {
        host.callout('이리스: 시온! 제일 큰 걸 뜯어내고 있어!');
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
      host.sound?.(kind === 'stone-worn' || kind === 'mantle-on' ? 'frost-crack' : 'heavy');
      host.dust(x, y, 10, now, 110);
    }
    if (news.text) this.tell(kind, news.text);
    return true;
  }

  defeated(enemy: Enemy): void {
    if (enemy === this.clad) this.clad = undefined;
  }

  destroy(): void { this.clad = undefined; }

  private watch(clad: Enemy): void {
    const cast = clad.skillsOf('stone-clad')?.casting;
    const now = cast?.step === 'open' ? `open-${cast.why}` : cast?.skill;
    if (now === this.seen) return;
    this.seen = now;
    if (!cast) return;
    const text = cast.step === 'open' ? OPENED[cast.why ?? ''] : FIRST_SIGHT[cast.skill];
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
  create: host => new StoneClad(host),
};
