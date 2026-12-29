// 8장 메인 2 「천 년을 지킨 자」의 보스 잠든 성역의 석주 파수꾼 (docs/story-part2.md 제8장).
// 웅크린 돌기둥을 살펴본 뒤 성소 가운데로 다가서면 깨어난다. 이 사건이 맡는 것: 깨우기, 기둥이 시온의 길을 막기,
// 기둥이 솟고 부서질 때의 연출과 안내, 체력이 바닥나면 부수지 않고 싸움을 끝내기.
// 기술 규칙은 combat/pillarWarden.ts와 combat/bosses/PillarWardenSkills.ts, 울림과 솟는 기둥의 피해는 hero/GroundHazards.ts가 맡는다.
import { insideArena } from '../../../combat/bossArena.ts';
import { PILLAR_WARDEN, pushedOut, standFloor } from '../../../combat/pillarWarden.ts';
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
  private lastOpenAt?: number;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.warden;
  }

  update(): void {
    const { host, warden } = this;
    if (warden) return this.watch(warden);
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
    if (kind === 'last-stand') {
      host.shake(520, 0.009);
      host.sound?.('heavy');
      host.callout('기둥 여섯이 한꺼번에 솟는다. 마지막 기둥이 무너질 때까지 버텨라!');
      return true;
    }
    if (kind === 'crumble') {
      const left = enemy.skillsOf('pillar-warden')?.pillars.length ?? 0;
      host.shake(200, 0.007);
      host.sound?.('heavy');
      // 하나하나 세어 주면 안내가 밀려 엉뚱한 수가 보인다. 남은 수는 체력 막대와 기둥이 보여 준다.
      if (left === 1) host.callout('마지막 기둥이다!');
      return true;
    }
    if (kind === 'dimmed') {
      host.shake(260, 0.008);
      host.callout('빛이 다했다! 가슴이 열렸다');
      return true;
    }
    if (kind === 'watch-light') {
      this.tell('lit', '빛이 돈다. 성한 기둥 뒤로! 숨겨 준 기둥은 곧 무너진다');
      return false;
    }
    if (kind === 'pillar-tether') {
      this.tell('tether', '기둥 사이의 공명선이 터졌다! 빛줄기가 이어지면 선 밖으로 벗어나자');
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
    // 칼로는 쓰러지지 않는다: 마지막 버티기를 견뎌야 무릎을 꿇는다.
    enemy.character.hpFloor = standFloor(enemy.character.maxHp);
    const skills = enemy.skillsOf('pillar-warden');
    if (skills) skills.arena = WARDEN_ARENA;
    this.host.sanctum()?.wardenAsleep(false);
  }

  /** 버티는 동안 체력은 기둥과 함께 준다. 기둥이 다 무너질 때까지 시온이 서 있으면 끝난다 */
  private watch(warden: Enemy): void {
    const skills = warden.skillsOf('pillar-warden'), c = warden.character;
    if (!skills) return;
    if (skills.casting?.skill === 'watch') this.tell('watch', '가슴의 빛이 돈다! 빛이 닿기 전에 성한 기둥 뒤로');
    if (skills.casting?.skill === 'tether') this.tell('tether-cast', '기둥 사이로 빛줄기가 이어진다! 선 밖으로 빠져라');
    if (skills.casting?.skill === 'shatter') this.tell('shatter-cast', '금 간 기둥을 부순다! 가운데 빛나는 파편을 정밀 패링으로 되돌려라');
    const cast = skills.casting;
    if (cast?.step === 'open' && cast.at !== this.lastOpenAt) {
      this.lastOpenAt = cast.at;
      if (cast.openWhy === 'fist-charge') {
        this.host.shake(300, 0.01);
        this.host.sound?.('heavy');
        this.tell('fist-charge', '내리친 주먹을 받아쳐 가슴이 열렸다!');
      } else if (cast.openWhy === 'shard') {
        this.host.shake(320, 0.011);
        this.host.sound?.('heavy');
        this.tell('shard-open', '되돌린 파편이 가슴을 열어젖혔다!');
      }
    }
    c.hpFloor = standFloor(c.maxHp, skills.standing ? skills.pillars.length : undefined);
    if (skills.standing) c.hp = Math.min(c.hp, c.hpFloor);
    if (skills.outlasted && this.host.heroAlive()) this.finish(warden);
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
  // 돌기둥을 살펴본 뒤 맵을 다시 열지 않고 깨어나므로 전용 그림을 미리 불러 둔다.
  preloadSpawns: () => [{ key: 'pillar-warden' }],
  nextArena: quests => wardenActive(quests) ? WARDEN_ARENA : undefined,
  create: host => new PillarWarden(host),
};
