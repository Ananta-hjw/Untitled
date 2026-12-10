import Phaser from 'phaser';
import { DEPTH_LIGHTING } from '../../config';
import type { Interactable } from '../../world/interactables';
import { CHAPTER_ONE_SPOT_ART } from '../../world/chapterOneArt';
import { WILLOW_LETTER_SPOT_ART } from '../../world/willowQuestArt';
import { STORY_SPOT_ART } from '../../story/chapterTwo';
import { storySpotLabel } from '../../story/spotLabels';

/**
 * 살펴볼 자리 위에 그리는 것: 그 자리에 놓인 물건 그림(갈대 묶음, 엉킨 그물, 골목의 깨진 등불과 리본 …)과
 * ◆ 이름표(서브는 초록, 메인은 노랑). 퀘스트가 바뀔 때마다 `sync`가 지우고 새로 그린다.
 */
export class StorySpotMarkers {
  /** 지금 그려 둔 것 (화면 테스트가 읽는다) */
  objects: Phaser.GameObjects.GameObject[] = [];

  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  sync(spots: readonly Interactable[]): void {
    this.clear();
    for (const spot of spots) this.draw(spot);
  }

  clear(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
  }

  private draw(spot: Interactable): void {
    const add = this.scene.add;
    if (spot.id === 'story-north-alley') {
      this.objects.push(
        add.image(spot.x - 19, spot.y + 10, 'alley-broken-lantern').setOrigin(.5, .94)
          .setScale(.15).setDepth(spot.y + 10).setName('alley-broken-lantern'),
        add.image(spot.x + 20, spot.y + 5, 'alley-sia-ribbon').setOrigin(.5, .94)
          .setScale(.085).setDepth(spot.y + 5).setName('alley-sia-ribbon'),
      );
    }
    // 갈대 묶음·엉킨 그물처럼 그 자리에 놓인 물건 그림 (story/chapterTwo.ts STORY_SPOT_ART)
    for (const art of CHAPTER_ONE_SPOT_ART[spot.id] ?? STORY_SPOT_ART[spot.id] ?? WILLOW_LETTER_SPOT_ART[spot.id] ?? []) {
      if (!this.scene.textures.exists(art.key)) continue;
      const y = spot.y + (art.dy ?? (art.flat ? 0 : 18));
      const image = add.image(spot.x + (art.dx ?? 0), y, art.key)
        .setOrigin(0.5, art.flat ? 0.5 : 1).setDepth(art.flat ? -38 : y).setName(art.key);
      image.setDisplaySize(art.width, art.height ?? image.height * art.width / image.width);
      this.objects.push(image);
    }
    const label = storySpotLabel(spot.id);
    this.objects.push(add.text(spot.x, spot.y - spot.markerHeight, label.text, {
      fontFamily: 'system-ui, sans-serif', fontSize: '22px', color: label.color, stroke: '#1a1008', strokeThickness: 5,
    }).setOrigin(0.5, 1).setDepth(DEPTH_LIGHTING + 2).setResolution(2));
  }
}
