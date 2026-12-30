import type Phaser from 'phaser';
import { restyle } from './restyle';
import { sceneTurns } from './sceneTurns';

let nextId = 0;

/**
 * 처음 쓰일 때, 자기 차례에 만들어지는 글자. 싸움이 시작되는 프레임에 안내 글자 여럿이 한꺼번에 만들어지지 않게
 * 한 프레임에 하나씩 그린다(sceneTurns). 숨어 있던 글자는 새 문구가 그려진 뒤에야 나타난다.
 */
export class TurnLabel {
  private readonly scene: Phaser.Scene;
  private readonly make: () => Phaser.GameObjects.Text;
  private readonly key = `turn-label-${++nextId}`;
  private label?: Phaser.GameObjects.Text;
  private text = '';
  private color?: string;

  constructor(scene: Phaser.Scene, make: () => Phaser.GameObjects.Text) {
    this.scene = scene;
    this.make = make;
  }

  /** 이 문구를 보여 준다. 화면에 놓을 글자를 돌려준다 (아직 그려지지 않았으면 undefined) */
  show(text: string, color?: string): Phaser.GameObjects.Text | undefined {
    if (text !== this.text || color !== this.color) {
      this.text = text;
      this.color = color;
      sceneTurns(this.scene).put(this.key, () => this.paint());
    }
    const { label } = this;
    if (!label || (!label.visible && sceneTurns(this.scene).has(this.key))) return undefined;
    return label.setVisible(true);
  }

  hide(): void { if (this.label?.visible) this.label.setVisible(false); }

  destroy(): void {
    sceneTurns(this.scene).drop(this.key);
    this.label?.destroy();
    this.label = undefined;
  }

  private paint(): boolean {
    this.label ??= this.make().setVisible(false);
    return restyle(this.label, this.text, { color: this.color });
  }
}
