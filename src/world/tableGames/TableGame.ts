// 탁자에 펴 놓고 하는 놀이의 공통 화면 (16장의 겹쳐 보기, 세 줄, 편지 길). 어두운 바탕, 틀, 제목, 한 줄 안내, 그만두기.
// 규칙은 놀이마다 순수 모듈(story/)에 있고, 화면은 이것을 이어받아 그리기만 한다. 시계는 놀이가 받은 걸음(ms).
import Phaser from 'phaser';
import { DEPTH_UI } from '../../config';
import type { StageGameHost } from '../../scenes/game/GameContext';
import { drawMenuFrame, menuButton, menuText, MENU_COLOR, placeMenuButton } from '../../ui/menuSkin';
import type { MiniGame } from '../MiniGame';

const DEPTH = DEPTH_UI + 12;
export const TABLE = { width: 920, height: 660, middle: 360 } as const;
/** 놀이를 연 손가락이 떨어지면서 단추를 누르지 않게 잠깐 받지 않는다 */
const DEAF_MS = 260;

export abstract class TableGame implements MiniGame {
  /** 화면 한가운데가 (0, 0) */
  protected readonly root: Phaser.GameObjects.Container;
  protected elapsed = 0;
  private readonly noteText: Phaser.GameObjects.Text;
  private closing?: { readonly at: number; readonly after?: () => void };

  constructor(protected readonly host: StageGameHost, name: string, title: string, note: string) {
    const { scene } = host, { width, height } = TABLE, top = -height / 2;
    const dim = scene.add.graphics().fillStyle(0x0b0806, 0.72).fillRect(-1400, -500, 2800, 1000);
    const blocker = scene.add.zone(0, 0, 2800, 1000).setInteractive();
    const frame = scene.add.graphics();
    drawMenuFrame(frame, -width / 2, top, width, height);
    const heading = menuText(scene, DEPTH, title, 28, MENU_COLOR.gold, true).setOrigin(0.5, 0).setPosition(0, top + 20);
    this.noteText = menuText(scene, DEPTH, note, 20, MENU_COLOR.ink).setOrigin(0.5).setAlign('center').setPosition(0, height / 2 - 100);
    this.root = scene.add.container(scene.scale.gameSize.width / 2, TABLE.middle, [dim, blocker, frame, heading, this.noteText])
      .setScrollFactor(0).setDepth(DEPTH).setName(name);
    this.button('그만두기', width / 2 - 100, height / 2 - 40, 150, 50, () => this.host.finish());
  }

  update(stepMs: number): void {
    this.elapsed += stepMs;
    this.animate(stepMs);
    if (this.closing && this.elapsed >= this.closing.at) this.host.finish(this.closing.after);
  }

  layout(width: number): void { this.root.setX(width / 2); }
  clearPull(): void {}
  destroy(): void { this.root.destroy(); }

  /** 매 프레임 움직이는 그림 */
  protected animate(_stepMs: number): void {}

  /** 다 풀었다: 완성된 모습을 delayMs 동안 보여 준 뒤 놀이를 걷는다 */
  protected solve(delayMs: number, after: () => void): void {
    this.host.cue('good');
    this.closing = { at: this.elapsed + delayMs, after };
  }

  protected get solved(): boolean { return !!this.closing; }

  protected note(text: string): void {
    if (this.noteText.text !== text) this.noteText.setText(text);
  }

  protected add<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.root.add(object);
    return object;
  }

  protected text(x: number, y: number, content: string, size: number, color: string = MENU_COLOR.ink, bold = false): Phaser.GameObjects.Text {
    return this.add(menuText(this.host.scene, DEPTH, content, size, color, bold).setOrigin(0.5).setAlign('center').setPosition(x, y));
  }

  protected button(label: string, x: number, y: number, w: number, h: number, onTap: () => void, primary = false): Phaser.GameObjects.Text {
    const { scene } = this.host, skin = this.add(scene.add.graphics());
    const button = menuButton(scene, DEPTH, label, () => {
      if (this.solved || this.elapsed < DEAF_MS) return;
      this.host.cue('tap');
      onTap();
    }, 20);
    placeMenuButton(skin, button, x, y, w, h, primary ? 'primary' : 'quiet');
    // 바탕도 함께 숨길 수 있게 이어 둔다.
    button.setData('skin', skin);
    return this.add(button);
  }

  protected showButton(button: Phaser.GameObjects.Text, visible: boolean): void {
    button.setVisible(visible);
    (button.getData('skin') as Phaser.GameObjects.Graphics).setVisible(visible);
  }
}
