// 퀘스트 12 「종의 혀」의 중간 보스 진흙 아가리 (docs/refactor-plan.md 8단계 ③).
// 늪 한가운데에 다가가면 늪 마물이 흩어지고 보스 경고 → 결계 → 진흙을 뚫고 솟아오른다.
// 기술(물줄기, 잠수, 진흙 웅덩이)의 규칙은 combat/swampMaw.ts와 적(Enemy) 안, 주인공 피해는 장면의 onBossHazard.
import { withinApproach } from '../../../combat/encounterFlow.ts';
import { SWAMP_MAW } from '../../../combat/swampMaw.ts';
import { SWAMP_MAW as SWAMP_MAW_POINT, SWAMP_MAW_LEVEL, swampMawActive } from '../../../story/chapterTwo.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

export class SwampMaw implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
  }

  /** 진흙 아가리와 싸울 차례에는 늪에 다른 마물이 나오지 않는다 */
  quietMap(): boolean {
    return swampMawActive(this.host.quests(), this.host.mapId);
  }

  update(): void {
    const host = this.host;
    const hero = host.hero();
    if (!hero || host.bossWarning() || host.bossPresent() || !host.heroAlive() || host.cutscene()) return;
    if (!swampMawActive(host.quests(), host.mapId) || host.midBossAlive() || !withinApproach(hero, SWAMP_MAW_POINT)) return;
    host.warnBoss([{ key: 'swamp-lurker', ...SWAMP_MAW_POINT, level: SWAMP_MAW_LEVEL, boss: true, midBoss: 'swamp-maw' }], SWAMP_MAW.name, {
      entrance: boss => `${boss.stats.name}가 진흙을 뚫고 솟아오른다!`,
      phaseTwo: boss => {
        host.callout(`${boss.stats.name}가 진흙을 토해 낸다! 진흙 웅덩이를 피하세요`);
        host.shake(300, 0.008);
      },
    });
    // 결계 안팎의 늪 마물은 진흙 속으로 흩어진다(싸움은 진흙 아가리 하나와).
    host.clearMapFoes();
    host.callout('늪 한가운데의 진흙이 크게 부풀어 오른다!');
  }
}

export const SWAMP_MAW_ENCOUNTER: EncounterDefinition<Enemy, SwampMaw> = {
  id: 'swamp-maw',
  create: host => new SwampMaw(host),
};
