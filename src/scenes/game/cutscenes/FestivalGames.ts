// 1장 「축제 전야」의 놀이 (규칙·대사·기록은 story/festivalGames.ts, 화면은 world/festivalGames/).
// 첫 판의 이야기 → 놀이 → 결과 대사 → 기록과 상금까지를 차례로 하고, 화면 UI와 카메라를 돌려준다.
import {
  FESTIVAL_GAMES, FESTIVAL_GAMES_SAVE_KEY, FESTIVAL_PLACES, FIREFLY_SPOT, RELEASE_CUES, RELEASE_LINES, parseFestivalRecords, recordFestivalGame, resultLines,
  serializeFestivalRecords, type FestivalGameId, type FestivalRecords,
} from '../../../story/festivalGames';
import type { InspectSpot } from '../../../story/quests';
import type { Npc } from '../../../entities/Npc';
import { BellStage } from '../../../world/festivalGames/BellStage';
import type { BellFrame } from '../../../world/festivalGames/bellFrame';
import { FireflyStage } from '../../../world/festivalGames/FireflyStage';
import type { FestivalGameHost, FestivalGameStage } from '../../../world/festivalGames/FestivalGameStage';
import { PumpkinStage } from '../../../world/festivalGames/PumpkinStage';
import type { CutsceneHost } from './Cutscenes';
import { hideScreenUi, restoreScreenUi, type Hideable } from './screenUi';

/** 연출이 쓰는 것(CutsceneHost) 말고 놀이만 더 빌리는 장면의 일 */
export interface FestivalGameTools extends Pick<FestivalGameHost, 'walkHero' | 'walkNpc' | 'sound'> {
  /** 광장에 세워 둔 방울 틀 (world/stages/festivalSquare.ts) */
  readonly bells: BellFrame | undefined;
  /** 이번에 반딧불이 잡기를 마치면 메인 단계가 넘어간다(리본을 받는다) */
  readonly fireflyStep: boolean;
  showJoystick(): void;
  gold(amount: number): void;
  callout(text: string): void;
  inspected(spot: InspectSpot): void;
}

export class FestivalGames {
  private readonly host: CutsceneHost;
  /** 지금 떠 있는 놀이 화면 */
  stage?: FestivalGameStage;
  private hidden: Hideable[] = [];
  private bystanders: Npc[] = [];
  /** 저장이 막혀 있어도 이번 판 동안은 기록이 남는다 */
  private records: FestivalRecords;

  constructor(host: CutsceneHost, private readonly tools: FestivalGameTools) {
    this.host = host;
    this.records = parseFestivalRecords(host.storage?.getItem(FESTIVAL_GAMES_SAVE_KEY) ?? null);
  }

  best(id: FestivalGameId): number | undefined { return this.records[id]; }

  start(id: FestivalGameId): void {
    const { intro, host: hostId } = FESTIVAL_GAMES[id];
    const npc = this.host.npcById(hostId);
    if (!npc || this.stage || (id === 'bells' && !this.tools.bells)) return;
    if (this.best(id) === undefined && intro.length > 0) {
      this.host.hideButtons();
      this.host.say(intro, () => this.open(id, npc));
    } else this.open(id, npc);
  }

  layout(width: number): void { this.stage?.layout(width); }

  private open(id: FestivalGameId, npc: Npc): void {
    const { host, tools } = this, place = FESTIVAL_PLACES[id];
    host.clearAttackInput();
    host.stopJoystick();
    this.hidden = hideScreenUi(host.scene, host.shade);
    npc.setQuestMarker(undefined);
    // 지나가던 사람이 놀이 앞을 가리지 않게 잠시 비킨다.
    this.bystanders = host.npcs.filter(n => n !== npc && n.visible);
    for (const other of this.bystanders) other.setVisible(false);
    npc.placeAt(place.at.x, place.at.y);
    host.hero.placeAt(place.hero.x, place.hero.y);
    npc.faceTowards(place.hero.x, place.hero.y);
    const game: FestivalGameHost = {
      scene: host.scene, hero: host.hero, npc, best: this.best(id),
      walkable: (x, y) => host.walkable(x, y),
      walkHero: (move, speed, ms) => tools.walkHero(move, speed, ms),
      walkNpc: (who, ms) => tools.walkNpc(who, ms),
      sound: cue => tools.sound(cue),
      end: result => this.finish(id, npc, result),
    };
    this.stage = id === 'pumpkin' ? new PumpkinStage(game) : id === 'bells' ? new BellStage(game, tools.bells!) : new FireflyStage(game);
    if (this.stage.walks) tools.showJoystick();
  }

  private finish(id: FestivalGameId, npc: Npc, result: { score: number; won: boolean } | undefined): void {
    const { host, tools } = this;
    host.hero.endAttack();
    host.stopJoystick();
    if (!result) { this.close(npc, id); return; }
    const outcome = recordFestivalGame(this.records, id, result.score);
    this.records = outcome.best;
    try {
      host.storage?.setItem(FESTIVAL_GAMES_SAVE_KEY, serializeFestivalRecords(this.records));
    } catch {
      // 저장이 막혀 있으면 이번 판에서만 기록이 남는다.
    }
    const lines = resultLines(id, outcome.medal, result.won);
    // 처음 시아와 논 날에는 잡은 반딧불이를 함께 놓아준다.
    const release = id === 'fireflies' && tools.fireflyStep;
    this.stage?.hidePanel();
    host.say([...lines, ...(release ? RELEASE_LINES : [])], () => {
      this.close(npc, id);
      if (outcome.gold > 0) tools.gold(outcome.gold);
      if (outcome.isBest) tools.callout(`${FESTIVAL_GAMES[id].title} 최고 기록 ${result.score}${FESTIVAL_GAMES[id].unit}`);
      if (release) tools.inspected(FIREFLY_SPOT);
    }, release ? index => {
      const cue = RELEASE_CUES[index - lines.length];
      if (cue && this.stage instanceof FireflyStage) this.stage[cue]();
    } : undefined);
  }

  /** 놀이 화면을 치우고 UI·사람·카메라를 돌려준다. */
  private close(npc: Npc, id: FestivalGameId): void {
    const { host } = this;
    this.stage?.destroy();
    this.stage = undefined;
    restoreScreenUi(this.hidden);
    this.hidden = [];
    for (const other of this.bystanders) if (other.active) other.setVisible(true);
    this.bystanders = [];
    npc.walkTo([{ ...FESTIVAL_PLACES[id].at }]);
    host.scene.cameras.main.startFollow(host.hero, false, 0.12, 0.12, 0, host.cameraOffsetY);
    host.clearAttackInput();
    host.resume();
    host.refreshQuests();
  }
}
