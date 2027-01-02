// 맵 연출이 스스로 여는 놀이를 돌린다 (StageContext.startGame). 화면 UI를 감췄다가 돌려주는 일만 하고, 놀이의 내용은 모른다.
import type { MiniGame } from '../../../world/MiniGame';
import type { StageGameHost } from '../GameContext';
import type { CutsceneHost } from './Cutscenes';
import { hideScreenUi, restoreScreenUi, type Hideable } from './screenUi';

export interface StageGameTools extends Pick<StageGameHost, 'cue' | 'strideHero'> {
  /** 땅 위의 ◆ 표시를 지운다. 놀이가 끝나면 refreshQuests가 다시 그린다. */
  clearSpotMarkers(): void;
}

export class StageGame {
  /** 지금 떠 있는 놀이 화면 */
  stage?: MiniGame;
  private hidden: Hideable[] = [];

  constructor(private readonly host: CutsceneHost, private readonly tools: StageGameTools) {}

  start(open: (host: StageGameHost) => MiniGame): void {
    const { host, tools } = this;
    if (this.stage) return;
    host.clearAttackInput();
    host.stopJoystick();
    host.clearCallouts();
    host.hero.setMotion(false);
    tools.clearSpotMarkers();
    this.hidden = hideScreenUi(host.scene, host.shade);
    const stage: MiniGame = open({
      scene: host.scene, cue: tools.cue, strideHero: tools.strideHero,
      finish: after => { if (this.stage === stage) this.finish(after); },
    });
    this.stage = stage;
  }

  private finish(after?: () => void): void {
    const { host } = this;
    this.stage?.destroy();
    this.stage = undefined;
    restoreScreenUi(this.hidden);
    this.hidden = [];
    host.clearAttackInput();
    host.resume();
    host.refreshQuests();
    after?.();
  }
}
