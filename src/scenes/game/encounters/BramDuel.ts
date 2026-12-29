// 4장 메인 1 「행렬의 뒤」 단계 4의 오해의 결투, 그리고 메인 1을 마친 뒤 야영지의 재대결 (docs/story-chapter4.md).
// 브람은 죽지 않는다: 시온도 브람도 체력이 20% 바닥(combat/bramDuel.ts)에서 더 떨어지지 않고, 둘 중 하나가 닿으면 싸움이 멈춘다.
// 고갯길에서는 피오가 한나를 끌고 달려와 끼어들고(승패와 상관없이 퀘스트가 넘어간다), 재대결(야영지, 행렬이 옮긴 뒤로는 재너미 역참)은 브람과 둘이서 끝난다.
// 이기면 녹슨 용병단 표식을 한 번만 받는다. 자세와 칼은 bosses/BramDuelSkills.ts의 일.
import { withinApproach } from '../../../combat/encounterFlow.ts';
import {
  BRAM_DUEL, BRAM_DUEL_SAVE_KEY, afterDuel, duelFloor, duelOutcome, heroDuelFloor, parseBramDuel, serializeBramDuel, type DuelOutcome,
} from '../../../combat/bramDuel.ts';
import {
  BRAM, BRAM_AT_STATION, BRAM_DUEL_LEVEL, BRAM_DUEL_RISE, bramDuelEndSteps, bramDuelRestSpots, chapterFourMainOneDone, columnAtStation, refugeeStep,
} from '../../../story/chapterFour.ts';
import { columnLeftStation } from '../../../story/frostCart.ts';
import { campBountiesOpen } from '../../../story/chapterTwelveSteps.ts';
import type { Point } from '../../../world/maps.ts';
import { DUEL_ARENA } from '../../../world/frostRidgeRoad.ts';
import type { Enemy } from '../../../combat/Enemy';
import type { Encounter, EncounterDefinition, EncounterHost } from './Encounter';

/** 브람이 나선 뒤, 그의 첫마디가 지나갈 때까지 */
const ADVICE_DELAY_MS = 2600;

export class BramDuel implements Encounter<Enemy> {
  private readonly host: EncounterHost<Enemy>;
  /** 야영지나 재너미 역참의 재대결인지 (고갯길이면 첫 싸움) */
  private readonly rematch: boolean;
  /** 재대결에서 브람이 서 있던 자리 (야영지 모닥불 곁, 행렬이 옮긴 뒤로는 역참 마당) */
  private readonly home: Point;
  private bram?: Enemy;
  /** 자세를 읽는 법을 혼잣말로 알려 줄 때 (한 번만) */
  private adviceAt?: number;
  private heroFloor = 0;
  private bramFloor = 0;
  private advised = false;
  /** 이 맵에서 결투를 한 번 끝냈다 (연출이 도는 동안 다시 걸지 않는다) */
  private done = false;

  constructor(host: EncounterHost<Enemy>) {
    this.host = host;
    this.rematch = host.mapId !== 'frost-ridge-road';
    this.home = host.mapId === 'graben-camp' ? { x: 1220, y: 1080 }
      : host.mapId === 'jaeneomi-station' ? BRAM_AT_STATION : BRAM;
  }

  /** 고갯길 결투 차례에는 늑대가 나오지 않는다 */
  quietMap(): boolean {
    return !this.rematch && refugeeStep(this.host.quests()) === 4;
  }

  owns(enemy: Enemy): boolean {
    return enemy === this.bram;
  }

  update(now: number): void {
    if (this.bram) {
      this.adviceAt ??= now + ADVICE_DELAY_MS;
      if (now >= this.adviceAt && !this.advised) {
        this.advised = true;
        this.host.callout('시온: 칼이 말을 한다. 치켜들면 막고, 눕히면 피하고, 내리면… 기다린다');
      }
      this.watch();
      return;
    }
    const host = this.host;
    const hero = host.hero();
    if (this.done || !hero || host.bossWarning() || host.bossPresent() || !host.heroAlive() || host.cutscene() || host.talking()) return;
    if (this.rematch ? !this.rematchPending() : refugeeStep(host.quests()) !== 4 || !withinApproach(hero, DUEL_ARENA)) return;
    this.warn();
  }

  heroDown(): void {
    this.host.setHeroFloor(0);
  }

  destroy(): void {
    if (this.bram) this.host.setHeroFloor(0);
    this.bram = undefined;
  }

  private rematchPending(): boolean {
    const quests = this.host.quests();
    // 브람은 행렬이 옮기기 전에는 야영지에, 옮긴 뒤로는 역참에, 12장 메인 2 뒤로는 성벽 밖 야영지에 있다.
    if (this.host.mapId === 'graben-camp') {
      if (!campBountiesOpen(quests)) return false;
    } else if (this.host.mapId === 'jaeneomi-station') {
      if (!columnAtStation(quests) || columnLeftStation(quests)) return false;
    } else if (columnAtStation(quests)) {
      return false;
    }
    return chapterFourMainOneDone(quests) && !!parseBramDuel(this.host.readSave(BRAM_DUEL_SAVE_KEY)).rematch;
  }

  private warn(): void {
    const host = this.host;
    const rematch = this.rematch;
    const at = rematch ? { x: this.home.x, y: this.home.y } : BRAM_DUEL_RISE;
    // 재대결에서는 서 있던 브람이 그대로 일어선다(사람 브람은 싸우는 동안 숨긴다).
    if (rematch) host.standNpc('bram', undefined);
    const title = rematch ? '브람' : BRAM_DUEL.name;
    host.warnBoss([{ key: 'bram-duelist', ...at, level: BRAM_DUEL_LEVEL, boss: true, midBoss: 'bram-duel' }], title, {
      ...(rematch ? { clearPeople: true } : { arena: DUEL_ARENA, rise: true }),
      barName: title,
      entrance: () => rematch ? '브람이 칼을 고쳐 쥔다. "들어와라. 이번엔 제대로."' : '늙은 용병이 칼을 뽑았다! "아이를 어디로 데려가려 했나."',
      phaseTwo: () => {
        host.callout(`${title}의 자세가 쉴 새 없이 바뀐다! "이제 몸이 풀렸군."`);
        host.shake(220, 0.006);
      },
      spawned: enemy => this.begin(enemy),
    });
    if (!rematch) host.clearMapFoes();
    host.callout(rematch ? (host.mapId === 'jaeneomi-station' ? '역참 마당의 사람들이 물러선다.' : '모닥불 곁에서 사람들이 물러선다.') : '수레 곁의 늙은 용병이 칼자루에 손을 얹는다…');
  }

  /** 브람이 나섰다: 둘 다 바닥을 정한다 */
  private begin(enemy: Enemy): void {
    const host = this.host;
    this.bram = enemy;
    const c = enemy.character;
    this.bramFloor = duelFloor(c.maxHp);
    c.hpFloor = this.bramFloor;
    const hero = host.heroHealth();
    this.heroFloor = heroDuelFloor(hero.hp, hero.maxHp);
    host.setHeroFloor(this.heroFloor);
  }

  private watch(): void {
    const bram = this.bram!;
    const hero = this.host.heroHealth();
    const outcome = duelOutcome({ hp: hero.hp, floor: this.heroFloor }, { hp: bram.character.hp, floor: this.bramFloor });
    if (outcome) this.finish(outcome);
  }

  /** 한쪽이 바닥에 닿았다: 칼을 거두고, 기록을 남기고, 끝 연출 */
  private finish(outcome: DuelOutcome): void {
    const host = this.host;
    const bram = this.bram!;
    this.bram = undefined;
    // 재대결에서 졌을 때는 같은 맵에서 곧바로 다시 걸 수 있어야 한다(afterDuel이 rematch 예약을 지운다).
    if (!this.rematch || outcome === 'won') this.done = true;
    const at = { x: bram.character.x, y: bram.character.y };
    const hero = host.hero()!;
    const heroAt = { x: hero.x, y: hero.y };
    host.setHeroFloor(0);
    host.vanish(bram);
    host.endBoss();
    const { record, crest } = afterDuel(parseBramDuel(host.readSave(BRAM_DUEL_SAVE_KEY)), outcome);
    host.writeSave(BRAM_DUEL_SAVE_KEY, serializeBramDuel(record));
    // 첫 싸움은 승패와 상관없이 다음 단계로: 퀘스트가 넘어가면 맵 연출이 브람·피오·한나를 세운다.
    if (!this.rematch) host.record({ type: 'kill', map: 'frost-ridge-road', encounter: 'bram-duel' });
    host.standNpc('bram', at);
    host.playScript(bramDuelEndSteps(outcome, this.rematch, crest, at, heroAt, this.home), () => {
      for (const spot of bramDuelRestSpots(this.rematch, this.home)) host.standNpc(spot.id, spot.at);
      if (crest) host.giveGear(['mercenary-crest']);
    });
  }
}

export const BRAM_DUEL_ENCOUNTER: EncounterDefinition<Enemy, BramDuel> = {
  id: 'bram-duel',
  // 단계 3에서 브람과 말을 마치면 맵을 다시 열지 않고 결투가 시작되므로, 고갯길에서는 단계 4까지 그림을 미리 읽어 둔다.
  preloadSpawns: (quests, map) => (map !== 'frost-ridge-road' ? chapterFourMainOneDone(quests) : (refugeeStep(quests) ?? Infinity) <= 4)
    ? [{ key: 'bram-duelist' }] : [],
  nextArena: (quests, map) => map === 'frost-ridge-road' && refugeeStep(quests) === 4 ? DUEL_ARENA : undefined,
  create: host => new BramDuel(host),
};
