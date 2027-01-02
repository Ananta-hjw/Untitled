// 물지게를 지고 걷는 시온 (16장 「물 한 통 반」, WaterYokeStage.ts). 걷는 시온을 대신하며, 입은 갑옷의 색을 따른다.
import type Phaser from 'phaser';
import poses from '../assets/chapter16/props/hero-yoke-frames.json';
import { armorTexture } from '../entities/armorAppearance';
import { heroArmorPalette } from '../entities/armorMaterials';
import { SPARROW_ART, type SparrowArtId } from './stages/chapterSixteenArt';

/** 선 그림과 걷는 그림 둘 (poses의 이름 → 원화) */
const ART = { yoke: 'heroYoke', yokeWalkA: 'heroYokeStepFirst', yokeWalkB: 'heroYokeStepSecond' } as const satisfies Record<keyof typeof poses, SparrowArtId>;
type YokePose = keyof typeof ART;
export const YOKE_ART: readonly SparrowArtId[] = Object.values(ART);
/** 시온이 서 있는 키 */
const HEIGHT = 146;

export class YokeCarrier {
  private readonly image: Phaser.GameObjects.Image;
  private readonly looks: Record<YokePose, string>;
  private pose: YokePose = 'yoke';

  constructor(scene: Phaser.Scene, armorStage: number) {
    const palette = heroArmorPalette(armorStage);
    const look = (pose: YokePose): string => {
      const { key } = SPARROW_ART[ART[pose]];
      if (!palette) return key;
      const { width: w, height: h } = scene.textures.getFrame(key, '__BASE');
      return armorTexture(scene, { key, frames: [{ name: 'carry', x: 0, y: 0, w, h }], palette });
    };
    this.looks = { yoke: look('yoke'), yokeWalkA: look('yokeWalkA'), yokeWalkB: look('yokeWalkB') };
    this.image = scene.add.image(0, 0, this.looks.yoke, '__BASE').setName('water-yoke');
  }

  /** 디딘 걸음 수에 맞춰 발을 바꾼다. 걷지 않으면 선 그림 */
  show(x: number, y: number, step: number | undefined, tilt: number): void {
    this.pose = step === undefined ? 'yoke' : step % 2 ? 'yokeWalkB' : 'yokeWalkA';
    const { footX, footY, bodyHeight } = poses[this.pose], { image } = this;
    // 물통 조각을 잘라 두면 그것이 기본 그림이 되므로 온 그림을 골라 쓴다.
    if (image.texture.key !== this.looks[this.pose]) image.setTexture(this.looks[this.pose], '__BASE');
    image.setOrigin(footX / image.width, footY / image.height).setScale(HEIGHT / bodyHeight)
      .setPosition(x, y).setDepth(y + 1).setRotation(tilt);
  }

  /** 지금 그림에서 앞뒤 물통의 물이 있는 자리 */
  get pails(): readonly { readonly x: number; readonly y: number; readonly side: -1 | 1 }[] {
    const { image } = this, { footX, footY, waterX, waterY } = poses[this.pose];
    // 뒤쪽 물통은 원화의 왼쪽 끝에서 앞쪽 물통이 오른쪽 끝에서 떨어진 만큼 안쪽에 있다.
    const offsetY = (waterY - footY) * image.scaleY, sin = Math.sin(image.rotation), cos = Math.cos(image.rotation);
    return ([-1, 1] as const).map(side => {
      const offsetX = ((side < 0 ? image.width - waterX : waterX) - footX) * image.scaleX;
      return { x: image.x + offsetX * cos - offsetY * sin, y: image.y + offsetX * sin + offsetY * cos, side };
    });
  }

  destroy(): void { this.image.destroy(); }
}
