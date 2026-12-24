// 8장 메인 2 「천 년을 지킨 자」의 보스 잠든 성역의 석주 파수꾼 (docs/story-part2.md 제8장).
// 웅크린 돌기둥을 살펴본 뒤 성소 가운데로 다가서면 깨어난다. 이 사건이 맡는 것: 깨우기, 기둥이 시온의 길을 막기,
// 기둥이 솟고 부서질 때의 연출과 안내, 체력이 바닥나면 부수지 않고 싸움을 끝내기.
// 기술 규칙은 combat/pillarWarden.ts와 combat/bosses/PillarWardenSkills.ts, 울림과 솟는 기둥의 피해는 hero/GroundHazards.ts가 맡는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { PILLAR_WARDEN, pushedOut } from '../../../combat/pillarWarden.ts';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { wardenActive } from '../../../story/chapterEight.ts';
import { SANCTUM_CENTER, WARDEN_ARENA } from '../../../world/northSanctum.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 이 넓이(결계의 비율) 안에 들어서면 깨어난다 */
const WAKE_WITHIN = 0.62;

export class PillarWarden implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private warden?: Enemy;
  /** 처음 겪는 것만 한 번씩 알려 준다 */
  private readonly told = new Set<string>();

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.warden;
  }

  update(): void {
    const { host, warden } = this;
    if (warden) {
      if (warden.character.hp <= warden.character.hpFloor) this.finish(warden);
      return;
    }
    const hero = host.hero();
    if (!hero || !host.heroAlive() || host.bossWarning() || host.bossPresent() || host.cutscene() || host.talking()
      || !wardenActive(host.quests()) || !insideArena(WARDEN_ARENA, hero.x, hero.y, WAKE_WITHIN)) return;
    host.warnBoss([{ key: 'pillar-warden', ...SANCTUM_CENTER, level: PILLAR_WARDEN.level, boss: true, midBoss: 'pillar-warden' }], PILLAR_WARDEN.name, {
      arena: WARDEN_ARENA,
      rise: true,
      entrance: () => '이끼가 갈라지고 돌이 일어선다. 말은 없고, 낡은 울림만 성소를 채운다.',
      phaseTwo: () => {
        host.callout('기둥이 둘씩 솟는다! 울림이 두 번 이어진다. 금 간 기둥은 두 번 막아 주지 못한다');
        host.shake(260, 0.007);
      },
      spawned: enemy => this.rise(enemy),
    });
    host.callout('기둥이 아니다. 숨소리처럼 돌 긁는 소리가 커진다…');
  }

  /** 서 있는 기둥은 시온을 막는다. 구르다 겹치면 가까운 가장자리로 밀려난다 */
  afterHero(): void {
    const { host } = this, hero = host.hero(), pillars = this.warden?.skillsOf('pillar-warden')?.pillars;
    if (!hero || !pillars?.length) return;
    const to = pushedOut(hero, pillars);
    if (to && host.walkable(to.x, to.y)) host.placeHero(to);
  }

  hazard(enemy: Enemy, kind: HazardKind, hit: boolean, now: number): boolean {
    if (enemy !== this.warden) return false;
    const { host } = this;
    if (kind === 'raise') {
      for (const p of enemy.skillsOf('pillar-warden')?.casting?.spots ?? []) host.dust(p.x, p.y, 10, now, 90);
      host.shake(160, 0.005);
      this.tell('pillar', '돌기둥이 남았다. 뒤에 숨을 수도, 들이받게 할 수도 있다');
      return false;
    }
    if (kind === 'quake') {
      if (!hit) this.tell('shelter', '기둥이 울림을 막아 주었다! 금이 갔으니 다음은 못 버틴다');
      else this.tell('exposed', '성한 기둥 뒤, 노란 그늘에 숨어야 한다');
      return false;
    }
    if (kind !== 'shatter') return false;
    const { x, y } = enemy.character;
    host.dust(x, y, 14, now, 120);
    host.shake(hit ? 340 : 180, hit ? 0.011 : 0.006);
    host.sound?.('heavy');
    if (hit) host.callout('기둥을 들이받았다! 가슴이 열렸다');
    else this.tell('short', '너무 가까워 힘이 실리지 않았다. 멀리서 달려오게 해야 한다');
    return true;
  }

  destroy(): void {
    this.warden = undefined;
  }

  private rise(enemy: Enemy): void {
    this.warden = enemy;
    // 쓰러지지 않는다: 체력이 바닥나면 무릎을 꿇는다.
    enemy.character.hpFloor = 1;
    const skills = enemy.skillsOf('pillar-warden');
    if (skills) skills.arena = WARDEN_ARENA;
    this.host.sanctum()?.wardenAsleep(false);
  }

  private finish(warden: Enemy): void {
    const { host } = this, { x, y } = warden.character;
    this.warden = undefined;
    warden.skillsOf('pillar-warden')?.clear();
    host.shake(420, 0.01);
    host.sound?.('heavy');
    host.vanish(warden);
    host.endBoss();
    host.sanctum()?.wardenRetires({ x, y });
    host.callout('파수꾼이 멈춰 섰다. 시온에게서 돌아서서, 벽 쪽으로 걸어간다');
    host.record({ type: 'kill', map: host.mapId, encounter: 'pillar-warden' });
  }

  private tell(id: string, text: string): void {
    if (this.told.has(id)) return;
    this.told.add(id);
    this.host.callout(text);
  }
}

export const PILLAR_WARDEN_ENCOUNTER: EncounterDefinition<Enemy, PillarWarden> = {
  id: 'pillar-warden',
  // 돌기둥을 살펴본 뒤 맵을 다시 열지 않고 깨어나므로 늘 불러 둔다(석상과 같은 그림이라 가볍다).
  preloadSpawns: () => [{ key: 'pillar-warden' }],
  create: host => new PillarWarden(host),
};
