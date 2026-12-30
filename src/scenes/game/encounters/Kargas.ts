// 10장 메인 1 「협곡의 잿불」의 보스 잿불 뿔짐승 카르가스 (docs/story-part2.md 제10장).
// 협곡 윗길의 너른 터 가운데로 다가서면 바위인 줄 알았던 것이 고개를 든다. 이 사건이 맡는 것: 마주하는 대사와 깨우기,
// 불벽이 시온의 길을 막기, 뿔이 부러질 때와 힘겨루기의 대사.
// 기술 규칙은 combat/kargas.ts와 combat/bosses/KargasSkills.ts, 불의 피해는 hero/GroundHazards.ts가 맡는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { KARGAS, heldByWall } from '../../../combat/kargas.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { KARGAS_MEETING, KARGAS_WAKE_WITHIN } from '../../../story/chapterTen.ts';
import { KARGAS_MET_KEY, kargasActive } from '../../../story/chapterTenSteps.ts';
import { KARGAS_ARENA, KARGAS_RISE, PILGRIM_GORGE } from '../../../world/pilgrimGorge.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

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

  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy !== this.kargas) return false;
    const { host } = this, { x, y } = enemy.character;
    switch (kind) {
      case 'fire-ring':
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
        return true;
      case 'horn-lit':
        return true;
      case 'feint-brake':
        host.shake(150, 0.006);
        host.dust(x, y, 10, now, 95);
        return true;
      case 'ember-cut':
        host.shake(90, 0.004);
        host.sound?.('heavy');
        return true;
      case 'ember-fed':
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

  /** 힘겨루기 대사와 쓰러진 연출만 처리한다 (전투 중 공략 안내 문구는 띄우지 않는다) */
  private watch(kargas: Enemy): void {
    const cast = kargas.skillsOf('kargas')?.casting;
    if (cast?.skill === 'clash' && cast.parries > 0) this.tell('push-back', '시온: …안 밀려!');
    const now = !cast ? undefined : cast.step === 'open' ? `open-${cast.why}` : cast.skill;
    if (now === this.seen) return;
    this.seen = now;
    if (!cast) return;
    if (cast.step === 'open') this.fell(cast.why);
    else if (cast.skill === 'clash') this.tell('clash', '카르가스: 밀려라!');
  }

  private fell(why: string | undefined): void {
    const { host } = this;
    host.shake(why === 'broken' ? 520 : 260, why === 'broken' ? 0.013 : 0.008);
    host.sound?.('heavy');
    if (why === 'broken') host.callout('카르가스: 내… 뿔이.');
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
