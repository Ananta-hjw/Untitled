// 8장 서브 「두 번째 벼림」의 풀무 밟기 (규칙은 story/forgeBellows.ts, 화면은 world/ForgeBellowsStage.ts).
// 놀이를 돌리고, 다 벼리면 퀘스트에 알린다. 화면 UI를 감췄다가 돌려준다.
import type { InspectSpot } from '../../../story/quests';
import { ForgeBellowsStage, type ForgeBellowsHost } from '../../../world/ForgeBellowsStage';
import { INTERIORS, interiorArtPoint } from '../../../world/interiors';
import type { CutsceneHost } from './Cutscenes';
import { hideScreenUi, restoreScreenUi, type Hideable } from './screenUi';

/** 연출이 쓰는 것(CutsceneHost) 말고 놀이만 더 빌리는 장면의 일 */
export interface ForgeBellowsTools extends Pick<ForgeBellowsHost, 'hammer' | 'hiss'> {
  inspected(spot: InspectSpot): void;
}

/** 대장간 그림에서 화덕의 불이 있는 자리 (원화 좌표) */
const FIRE_ART = { x: 351, y: 394 } as const;
const ANVIL_ART = { x: 307, y: 568 } as const;
/** 도란의 말풍선: 불을 가리지 않게 오른쪽 위에 띄운다 */
const SPEECH = { x: 190, y: -150 } as const;

export class ForgeBellows {
  /** 지금 떠 있는 놀이 화면 */
  stage?: ForgeBellowsStage;
  private hidden: Hideable[] = [];

  constructor(private readonly host: CutsceneHost, private readonly tools: ForgeBellowsTools) {}

  start(): void {
    const { host, tools } = this, doran = host.npcById('doran');
    if (!doran || this.stage) return;
    host.clearAttackInput();
    host.stopJoystick();
    host.clearCallouts();
    this.hidden = hideScreenUi(host.scene, host.shade);
    doran.setQuestMarker(undefined);
    const smithy = INTERIORS.find(room => room.id === 'smithy')!;
    const fire = interiorArtPoint(smithy, FIRE_ART.x, FIRE_ART.y);
    const anvil = interiorArtPoint(smithy, ANVIL_ART.x, ANVIL_ART.y);
    const previousPose = doran.currentStoryAction;
    this.stage = new ForgeBellowsStage({
      scene: host.scene, fire, anvil, smith: { x: doran.x + SPEECH.x, y: doran.y + SPEECH.y },
      hammer: tools.hammer, hiss: tools.hiss,
      hammerPose: pose => {
        const action = `forge-${pose}`;
        if (doran.currentStoryAction !== action) doran.setStoryAction(action);
      },
      end: done => { doran.setStoryAction(previousPose); this.finish(done); },
    });
  }

  private finish(done: boolean): void {
    const { host } = this;
    this.stage?.destroy();
    this.stage = undefined;
    restoreScreenUi(this.hidden);
    this.hidden = [];
    host.clearAttackInput();
    host.resume();
    if (done) this.tools.inspected('forge-bellows');
    host.refreshQuests();
  }
}
