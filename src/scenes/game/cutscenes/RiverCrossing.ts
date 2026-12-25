// 9장 「강과 고개를 넘어」의 강 건너기 (규칙은 story/riverCrossing.ts, 화면은 world/RiverCrossingStage.ts).
// 놀이를 돌리고, 건너면 몇 마디를 나눈 뒤 퀘스트에 알린다. 화면 UI를 감췄다가 돌려준다.
import { npcStoryAction } from '../../../entities/npcStoryActions';
import type { InspectSpot } from '../../../story/quests';
import { crossingEndLines } from '../../../story/chapterNine';
import { RiverCrossingStage, type RiverCrossingHost } from '../../../world/RiverCrossingStage';
import type { CutsceneHost } from './Cutscenes';
import { hideScreenUi, restoreScreenUi, type Hideable } from './screenUi';

/** 연출이 쓰는 것(CutsceneHost) 말고 놀이만 더 빌리는 장면의 일 */
export interface RiverCrossingTools extends Pick<RiverCrossingHost, 'splash' | 'pushOff' | 'bell'> {
  showJoystick(): void;
  /** 살펴본 것으로 적고 이어지는 장면(동쪽 강변)을 튼다 */
  inspected(spot: InspectSpot): void;
}

export class RiverCrossing {
  /** 지금 떠 있는 놀이 화면 */
  stage?: RiverCrossingStage;
  private hidden: Hideable[] = [];

  constructor(private readonly host: CutsceneHost, private readonly tools: RiverCrossingTools) {}

  start(): void {
    const { host, tools } = this, seat = npcStoryAction('linea', 'cart-seat');
    if (this.stage || !seat) return;
    host.clearAttackInput();
    host.stopJoystick();
    host.clearCallouts();
    this.hidden = hideScreenUi(host.scene, host.shade);
    this.stage = new RiverCrossingStage({
      scene: host.scene, lineaSheet: seat.key, splash: tools.splash, pushOff: tools.pushOff, bell: tools.bell, end: bumps => this.finish(bumps),
    });
    tools.showJoystick();
  }

  private finish(bumps: number | undefined): void {
    if (bumps === undefined) { this.close(); return; }
    this.host.stopJoystick();
    this.stage?.hidePanel();
    this.host.say(crossingEndLines(bumps), () => {
      this.close();
      this.tools.inspected('river-crossing');
    });
  }

  private close(): void {
    const { host } = this;
    this.stage?.destroy();
    this.stage = undefined;
    restoreScreenUi(this.hidden);
    this.hidden = [];
    host.clearAttackInput();
    host.stopJoystick();
    host.resume();
    host.refreshQuests();
  }
}
