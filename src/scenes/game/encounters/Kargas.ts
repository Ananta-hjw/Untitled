// 10장 메인 1 「협곡의 잿불」의 보스 잿불 뿔짐승 카르가스 (docs/story-part2.md 제10장).
// 협곡 윗길의 너른 터 가운데로 다가서면 바위인 줄 알았던 것이 고개를 든다. 이 사건이 맡는 것: 마주하는 대사와 깨우기,
// 불벽이 시온의 길을 막기, 뿔이 꺼지고 부러질 때의 말, 처음 겪는 기술의 안내.
// 기술 규칙은 combat/kargas.ts와 combat/bosses/KargasSkills.ts, 불의 피해는 hero/GroundHazards.ts가 맡는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { KARGAS, heldByWall } from '../../../combat/kargas.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { KARGAS_MEETING, KARGAS_WAKE_WITHIN } from '../../../story/chapterTen.ts';
import { KARGAS_MET_KEY, kargasActive } from '../../../story/chapterTenSteps.ts';
import { KARGAS_ARENA, KARGAS_RISE, PILGRIM_GORGE } from '../../../world/pilgrimGorge.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 처음 겪는 기술의 안내 (기술마다 한 번) */
const FIRST_SIGHT = {
  ring: '바깥이 모두 타오른다. 물러서지 말고 품 안으로!',
  flurry: '탁, 탁… 마지막 한 방은 한 박자 늦다',
  charge: '결계에 부딪혀 꺾여 온다. 패링으로 막아 세워라',
  wall: '불벽이 섰다. 불바위를 정밀 패링으로 되돌려라',
  clash: '카르가스: 밀려라!',
  siphon: '불씨를 뿔로 빨아들인다! 베거나 패링해 둘 이상 쳐내면 역류한다',
  storm: '잿불 폭풍! 고리를 피하며 불바위를 두 번 되돌리면 폭풍이 깨진다',
} as const;
/** 불 먹은 기술의 안내. 여기 없는 기술은 보통 때와 같다 */
const FIRST_FURY: Partial<Record<string, string>> = {
  ring: '불이 넘친다! 이번에는 품 안이 먼저 터진다',
  flurry: '패링으로 불을 꺼라! 못 끄면 마지막 한 방이 땅을 가른다',
  charge: '달린 자리가 타오른다. 패링으로 세우면 불길도 꺼진다',
};

export class Kargas implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private kargas?: Enemy;
  private greeting = false;
  /** 한 번씩만 하는 말 */
  private readonly told = new Set<string>();
  /** 방금 본 기술이나 쓰러진 까닭 */
  private seen?: string;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  owns(enemy: Enemy): boolean { return enemy === this.kargas; }
  /** 카르가스가 자리를 잡은 터에는 다른 짐승이 얼씬도 하지 않는다 */
  quietMap(): boolean { return kargasActive(this.host.quests()); }

  update(): void {
    const { host } = this;
    if (this.kargas) return this.watch(this.kargas);
    const hero = host.hero();
    if (this.greeting || !hero || !host.heroAlive() || host.bossWarning() || host.bossPresent() || host.cutscene() || host.talking()
      || !kargasActive(host.quests()) || !insideArena(KARGAS_ARENA, hero.x, hero.y, KARGAS_WAKE_WITHIN)) return;
    if (host.readSave(KARGAS_MET_KEY)) return this.wake();
    this.greeting = true;
    host.shake(500, 0.006);
    host.sound?.('heavy');
    host.speak(KARGAS_MEETING, () => {
      host.writeSave(KARGAS_MET_KEY, 'met');
      this.greeting = false;
      this.wake();
    });
  }

  /** 불벽은 시온을 막는다. 구르다 넘으면 벽 앞으로 밀려난다 */
  afterHero(): void {
    const { host } = this, hero = host.hero(), wall = this.kargas?.skillsOf('kargas')?.wall;
    if (!hero || !wall) return;
    const back = heldByWall(wall, hero);
    if (back && host.walkable(back.x, back.y)) host.placeHero(back);
  }

  hazard(enemy: Enemy, kind: HazardKind, hit: boolean, now: number): boolean {
    if (enemy !== this.kargas) return false;
    const { host } = this, { x, y } = enemy.character;
    switch (kind) {
      case 'fire-ring':
        // 흔들림·소리는 GroundHazards.ts(HAZARD_RULES['fire-ring'])가 낸다. 여기서는 안전 구역 안내만 띄운다.
        if (!hit) this.tell('ring-safe', '품 안은 타지 않는다!');
        return false;
      case 'fire-echo':
        return false;
      case 'wall-up':
        host.sound?.('heavy');
        return true;
      case 'bounce':
        host.shake(140, 0.006);
        host.dust(x, y, 8, now, 80);
        return true;
      case 'volley':
        host.shake(120, 0.005);
        host.sound?.('heavy');
        this.tell('volley', '뿔로 되받아쳤다! 불이 다 꺼질 때까지 받아쳐라');
        return true;
      case 'horn-lit':
        this.tell('horn-lit', '멀리 떨어져 있으면 뿔의 불이 커진다. 네 칸이 다 차면 기술이 사나워진다');
        return true;
      case 'feint-brake':
        host.shake(150, 0.006);
        host.dust(x, y, 10, now, 95);
        this.tell('feint-brake', '급제동! 멈칫한 뒤 곧바로 들이받는다. 황금 안광에 패링!');
        return true;
      case 'ember-cut':
        host.shake(90, 0.004);
        host.sound?.('heavy');
        return true;
      case 'ember-fed':
        this.tell('ember-fed', '불씨를 삼켜 뿔의 불이 커졌다!');
        return true;
      default:
        return false;
    }
  }

  defeated(enemy: Enemy): void {
    if (enemy !== this.kargas) return;
    enemy.skillsOf('kargas')?.showDefeat();
    this.kargas = undefined;
  }

  destroy(): void { this.kargas = undefined; }

  private wake(): void {
    const { host } = this;
    host.clearMapFoes();
    host.warnBoss([{ key: 'kargas', ...KARGAS_RISE, level: KARGAS.level, boss: true, midBoss: 'kargas' }], KARGAS.name, {
      arena: KARGAS_ARENA,
      rise: true,
      entrance: () => '카르가스: 다들 뛰더군. 너는 얼마나 버티나 보자.',
      phaseTwo: () => {
        host.callout('카르가스: 왜 안 물러나지. …좋다. 물러날 곳을 없애 주마.');
        host.shake(320, 0.008);
      },
      spawned: enemy => {
        this.kargas = enemy;
        const skills = enemy.skillsOf('kargas');
        if (skills) skills.arena = KARGAS_ARENA;
      },
    });
  }

  /** 새로 시작한 기술과 쓰러진 까닭을 보고 말을 고른다 */
  private watch(kargas: Enemy): void {
    const cast = kargas.skillsOf('kargas')?.casting;
    if (cast?.skill === 'clash' && cast.parries > 0) this.tell('push-back', '시온: …안 밀려!');
    if (cast?.skill === 'flurry' && cast.branch === 'gore') this.tell('branch-gore', '붙어 있으면 뿔로 치받는다! 붉은 안광에 차지 패링');
    if (cast?.skill === 'flurry' && cast.branch === 'leap') this.tell('branch-leap', '물러서면 뛰어올라 찍는다! 품 안으로 피해라');
    const now = !cast ? undefined : cast.step === 'open' ? `open-${cast.why}` : cast.fury ? `${cast.skill}-fury` : cast.skill;
    if (now === this.seen) return;
    this.seen = now;
    if (!cast) return;
    if (cast.step === 'open') this.fell(cast.why);
    else if (cast.skill !== 'open') {
      const fury = cast.fury ? FIRST_FURY[cast.skill] : undefined;
      this.tell(fury ? now! : cast.skill, fury ?? FIRST_SIGHT[cast.skill]);
    }
  }

  private fell(why: string | undefined): void {
    const { host } = this;
    host.shake(why === 'broken' ? 520 : 260, why === 'broken' ? 0.013 : 0.008);
    host.sound?.('heavy');
    if (why === 'cold') this.tell('cold', '시온: (꺼졌어. 지금이야!)');
    else if (why === 'broken') host.callout('카르가스: 내… 뿔이.');
    else if (why === 'rock') this.tell('rock', '되돌린 바위가 벽을 뚫었다! 몰아쳐라');
    else if (why === 'stopped') this.tell('stopped', '막아 세웠다! 휘청이는 지금이다');
    else if (why === 'siphon') this.tell('siphon-backfire', '불씨를 쳐내 흡수가 역류했다! 몰아쳐라');
  }

  private tell(id: string, text: string): void {
    if (this.told.has(id)) return;
    this.told.add(id);
    this.host.callout(text);
  }
}

export const KARGAS_ENCOUNTER: EncounterDefinition<Enemy, Kargas> = {
  id: 'kargas',
  active: (_quests, map) => map === PILGRIM_GORGE,
  // 앞 단계(순례자와의 대화)에서 맵을 다시 열지 않고 깨어나므로 그림을 미리 불러 둔다.
  preloadSpawns: quests => quests['gorge-embers']?.status === 'active' ? [{ key: 'kargas' }] : [],
  nextArena: quests => kargasActive(quests) ? KARGAS_ARENA : undefined,
  create: host => new Kargas(host),
};
