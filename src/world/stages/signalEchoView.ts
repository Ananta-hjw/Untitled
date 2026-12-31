// 15장 서브 「꼬마 신호지기」의 화면 (규칙은 story/signalEcho.ts): 노라의 손거울이 반짝이는 박자를 덧문으로 따라 한다.
import type Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../../config';
import type { StageContext } from '../../scenes/game/GameContext';
import type { Beat } from '../../story/lightWords';
import { ECHO_LINES, ECHO_LONG_ID, ECHO_SHORT_ID, SIGNAL_ECHO, SignalEcho } from '../../story/signalEcho';
import { CURFEW_LIGHTS } from '../grabenDetailArt';
import type { Interactable } from '../interactables';
import type { Point } from '../maps';
import { SIGNAL_STAND } from '../sunlitVillage';

const NO_SPOTS: readonly Interactable[] = [];
const KEYS: readonly Interactable[] = [
  { id: ECHO_SHORT_ID, x: SIGNAL_STAND.x - 95, y: SIGNAL_STAND.y + 40, radius: 88, markerHeight: 120, act: { button: '짧게 열기', marker: '▼ 짧게' } },
  { id: ECHO_LONG_ID, x: SIGNAL_STAND.x + 95, y: SIGNAL_STAND.y + 40, radius: 88, markerHeight: 120, act: { button: '길게 열기', marker: '▼ 길게' } },
];
const NEAR = 260;

export class SignalEchoView {
  readonly echo = new SignalEcho();
  private readonly flash: Phaser.GameObjects.Image;
  private openUntil = 0;
  private ending = false;
  private shown?: Beat;

  /** nora: 손거울을 든 노라가 선 자리, shutter: 신호대의 덧문을 여닫는다 */
  constructor(private readonly ctx: StageContext, private readonly active: () => boolean, private readonly nora: Point, private readonly shutter: (open: boolean) => void) {
    this.flash = ctx.scene.add.image(nora.x + 16, nora.y - 74, CURFEW_LIGHTS, 0).setDisplaySize(150, 150).setBlendMode('ADD')
      .setDepth(DEPTH_LIGHTING + 3).setVisible(false).setName('nora-mirror-flash');
  }

  get liveSpots(): readonly Interactable[] { return this.active() && this.echo.phase(this.ctx.now) === 'answer' ? KEYS : NO_SPOTS; }

  use(spotId: string): boolean {
    const beat: Beat | undefined = spotId === ECHO_SHORT_ID ? 's' : spotId === ECHO_LONG_ID ? 'l' : undefined;
    if (!beat) return false;
    const { ctx, echo } = this, { round } = echo;
    this.openUntil = ctx.now + SIGNAL_ECHO[beat === 's' ? 'short' : 'long'];
    switch (echo.press(beat, ctx.now)) {
      case 'early': ctx.callout(ECHO_LINES.early); break;
      case 'wrong': ctx.callout(ECHO_LINES.wrong); break;
      case 'round': ctx.callout(ECHO_LINES.rounds[round]!); break;
      case 'done':
        this.ending = true;
        ctx.speak(ECHO_LINES.done, () => ctx.record({ type: 'inspect', spot: 'signal-echo', map: ctx.mapId }));
        break;
      case 'ok': ctx.callout(`${echo.answered.length}/${echo.beats.length}`);
    }
    return true;
  }

  update(now: number): void {
    const active = this.active() && !this.ending;
    if (active && this.echo.phase(now) === 'idle' && Math.hypot(this.ctx.hero.x - SIGNAL_STAND.x, this.ctx.hero.y - SIGNAL_STAND.y) < NEAR) {
      this.ctx.callout(ECHO_LINES.start);
      this.echo.show(now);
    }
    const beat = active ? this.echo.shownBeat(now) : undefined;
    if (beat !== this.shown) {
      const nora = this.ctx.npcById('nora');
      this.shown = beat;
      nora?.setStoryAction(beat === 's' ? 'mirror-short' : beat === 'l' ? 'mirror-long' : undefined);
      this.flash.setVisible(beat !== undefined);
      const at = nora ?? this.nora;
      this.flash.setPosition(at.x + (beat === 'l' ? 28 : 31), at.y - (beat === 'l' ? 96 : 82));
    }
    if (active) this.shutter(now < this.openUntil);
  }

  destroy(): void { this.flash.destroy(); }
}
