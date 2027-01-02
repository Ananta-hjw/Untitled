// 15장 메인 3의 보스 「벽을 내려온 자」 (docs/story-part3.md 제15장). 묻는 것은 하나다: 벽에 붙은 놈을 떨어뜨릴 수 있는가.
// 이 사건이 맡는 것: 카이렌의 남은 횟수와 요른의 말, 신호대의 불, 내리꽂을 때의 회피.
// 규칙은 combat/wallDescender.ts, 기술은 combat/bosses/WallDescenderSkills.ts, 바닥 공격의 피해는 hero/GroundHazards.ts.
import { insideArena } from '../../../combat/bossArena.ts';
import { BOSS_FINALE } from '../../../combat/bossTitles.ts';
import type { WallCast } from '../../../combat/bosses/WallDescenderSkills';
import type { Enemy, HazardKind } from '../../../combat/Enemy';
import { WALL_DESCENDER } from '../../../combat/wallDescender.ts';
import { DESCENDER_DONE_LINES, RELIEF_AT } from '../../../story/chapterFifteen.ts';
import { descenderActive } from '../../../story/chapterFifteenSteps.ts';
import { DESCENDER_ARENA, LAMP_LURE, SUNLIT_VILLAGE, VILLAGE_CLIFF_FOOT } from '../../../world/sunlitVillage.ts';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';
import { KairenGravityPose } from './KairenGravityPose.ts';

const LEFT = ['제 몫은 여기까지입니다. 이제부터는 시온 님 차례입니다.', '한 번 남았습니다.', '두 번 남았습니다.', '세 번 남았습니다.', '네 번 남았습니다.', '다섯 번 남았습니다.'] as const;

export class WallDescender implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  private boss?: Enemy;
  private seen?: WallCast;
  private step?: WallCast['step'];
  private presses: number = WALL_DESCENDER.presses;
  private lit = false;
  /** 내리꽂기 빨간 안광 이후 굴러 비킨 시각 */
  private plungeDodgedAt = -Infinity;
  private readonly gravityPose: KairenGravityPose;
  /** 결정타 연출이 끝나 그날 밤으로 넘어갈 때 */
  private endsAt?: number;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    this.gravityPose = new KairenGravityPose(action => host.poseNpc?.('kairen', action));
  }

  owns(enemy: Enemy): boolean { return enemy === this.boss; }
  quietMap(): boolean { return descenderActive(this.host.quests()); }

  update(now: number): void {
    const { host } = this;
    if (this.endsAt !== undefined) return this.close(now);
    if (this.boss) return this.watch(this.boss, now);
    const hero = host.hero();
    if (!hero || !descenderActive(host.quests()) || !host.heroAlive() || host.bossWarning() || host.bossPresent() || host.cutscene() || host.talking()
      || !insideArena(DESCENDER_ARENA, hero.x, hero.y)) return;
    if (host.fightGuide('wall-descender')) return;
    host.clearMapFoes();
    host.warnBoss([{ key: 'wall-descender', x: DESCENDER_ARENA.x, y: DESCENDER_ARENA.y - 120, level: WALL_DESCENDER.level, boss: true, midBoss: 'wall-descender' }], WALL_DESCENDER.name, {
      arena: DESCENDER_ARENA,
      entrance: () => '벽을 내려온 자: 사흘. 또 사흘. 아무도 오지 않더군.',
      phaseTwo: () => {
        host.callout('벽을 내려온 자: 왜 왔지. 너희는… 늦는 것들이잖아.');
        host.shake(420, 0.009);
      },
      spawned: enemy => {
        this.boss = enemy;
        const skills = enemy.skillsOf('wall-descender');
        if (skills) Object.assign(skills, { arena: DESCENDER_ARENA, lamp: LAMP_LURE, wallLine: VILLAGE_CLIFF_FOOT + 22 });
      },
    });
  }

  /** 내리꽂히는 자리에서 굴러 비켰다면 놈이 땅에 처박힌다. 피해는 장면이 맡는다 */
  hazard(enemy: Enemy, kind: HazardKind, _hit: boolean, now: number): boolean {
    if (enemy === this.boss && kind === 'wall-plunge' && (this.host.heroDodging() || now - this.plungeDodgedAt <= 420)) {
      enemy.skillsOf('wall-descender')?.evaded(now);
    }
    return false;
  }

  defeated(enemy: Enemy, now: number): void {
    if (enemy !== this.boss) return;
    const { host } = this;
    this.release();
    host.callout('벽을 내려온 자: …빨리 왔군. 이번에는.');
    this.endsAt = now + BOSS_FINALE.ms;
  }

  private close(now: number): void {
    const { host } = this;
    if (now < this.endsAt! || host.talking() || host.traveling()) return;
    this.endsAt = Infinity;
    host.speak(DESCENDER_DONE_LINES, () => host.turnTo(RELIEF_AT, host.mapId, { title: '그날 밤', sub: '해받이 마을 · 요른의 집 마당에 솥이 걸렸다' }));
  }

  heroDown(): void { this.release(); }
  destroy(): void { this.boss = undefined; }

  private watch(boss: Enemy, now: number): void {
    const { host } = this, skills = boss.skillsOf('wall-descender');
    if (!skills) return;
    if (skills.lampLit !== this.lit) {
      host.stage('shutter')?.beacon(this.lit = skills.lampLit);
      if (this.lit) host.callout('요른: 불 켠다!');
    }
    const cast = skills.casting as WallCast | undefined;
    if (cast?.step === 'windup' && cast.beats[cast.round]?.kind === 'plunge' && cast.glinted && host.heroDodging()) {
      this.plungeDodgedAt = now;
    }
    this.gravityPose.update(now);
    if (cast === this.seen && cast?.step === this.step) return;
    this.seen = cast;
    this.step = cast?.step;
    if (cast?.step === 'open') this.opened(cast, skills.presses);
    else this.gravityPose.ready();
  }

  /** 카이렌이 눌렀다면 남은 횟수를 말한다 */
  private opened({ why, pressed, at, openMs }: WallCast, left: number): void {
    if (!why) return;
    if (pressed && openMs !== undefined) this.gravityPose.press(at, openMs);
    if (pressed && left < this.presses && LEFT[left]) this.host.callout(`카이렌: ${LEFT[left]}`);
    this.presses = left;
  }

  private release(): void {
    this.boss = undefined;
    this.plungeDodgedAt = -Infinity;
    if (this.lit) this.host.stage('shutter')?.beacon(this.lit = false);
    this.gravityPose.ready();
  }
}

export const WALL_DESCENDER_ENCOUNTER: EncounterDefinition<Enemy, WallDescender> = {
  id: 'wall-descender',
  active: (quests, map) => map === SUNLIT_VILLAGE && descenderActive(quests),
  preloadSpawns: () => [{ key: 'wall-descender' }],
  nextArena: quests => descenderActive(quests) ? DESCENDER_ARENA : undefined,
  create: host => new WallDescender(host),
};
