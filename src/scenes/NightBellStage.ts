import Phaser from 'phaser';
import fogPathUrl from '../assets/chapter2/effects/night-fog-path.webp?url';
import fogRippleUrl from '../assets/chapter2/effects/night-fog-ripples.webp?url';
import { DEPTH_LIGHTING, VIEW_HEIGHT } from '../config';
import { FERRY_FOG_PATH } from '../story/chapterTwo';

/** 종소리 한 번이 화면을 흐리는 시간(ms, 게임 시계) */
const BELL_MS = 5200;
/** 안개 길이 물로 풀리는 시간 */
const DISSOLVE_MS = 1800;
const FOG_PATH = 'night-fog-path';
const FOG_RIPPLE = 'night-fog-ripple';
const RIPPLE_WIDTH = 256;
const RIPPLE_HEIGHT = 72;
const RIPPLE_FRAMES = 3;
const RIPPLE_MS = 1060;
const RIPPLE_INTERVAL_MS = 230;
const FOG_RIPPLES = [
  { offset: 85, yOffset: 14, width: 104 },
  { offset: 250, yOffset: 26, width: 127 },
  { offset: 450, yOffset: 20, width: 148 },
] as const;

export function preloadNightBellRiverArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(FOG_PATH)) scene.load.image(FOG_PATH, fogPathUrl);
  if (!scene.textures.exists(FOG_RIPPLE)) {
    scene.load.spritesheet(FOG_RIPPLE, fogRippleUrl, {
      frameWidth: RIPPLE_WIDTH, frameHeight: RIPPLE_HEIGHT, endFrame: RIPPLE_FRAMES - 1,
    });
  }
}

/**
 * 퀘스트 6 "밤의 종소리"의 장면 효과 (story/nightBell.ts의 cue).
 *  - 종소리(bell): 화면 가운데에서 퍼지는 맑은 소리의 물결과, 시야가 하얗게 흐려졌다 돌아오는 맥박.
 *  - 안개 길(fogPath): 물가 강둑 끝에서 강 위로 낮게 깔린 하얀 길. 잠든 사람만 디딜 수 있다(그림일 뿐 걸을 수 없다).
 *    여관 주인이 깨어나면(dissolve) 물로 풀려 가라앉는다.
 * 모두 장면의 게임 시계로 움직여 대화 중에는 멈춘다. 장면이 다시 시작하면 함께 사라진다.
 */
export class NightBellStage {
  private readonly scene: Phaser.Scene;
  private readonly haze: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;
  private fog?: Phaser.GameObjects.Image;
  private readonly ripples: Phaser.GameObjects.Image[] = [];
  private width = 0;
  private now = 0;
  private bellAt = -Infinity;
  private dissolveAt = Infinity;

  constructor(scene: Phaser.Scene, options: { fogPath?: boolean } = {}) {
    this.scene = scene;
    this.haze = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING + 1);
    this.rings = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH_LIGHTING + 2);
    if (options.fogPath) this.showFogPath();
  }

  layout(width: number): void { this.width = width; }

  /** 종소리: 작은 흔들림(보이는 연출만이라 실시간 카메라 효과를 쓴다)과 흐려짐 */
  bell(): void {
    this.bellAt = this.now;
    this.scene.cameras.main.shake(500, 0.0025);
  }

  /** 강둑 끝에서 강 위로 깔린 안개 길 */
  showFogPath(): void {
    if (this.fog || !this.scene.textures.exists(FOG_PATH)) return;
    const { x, y, length } = FERRY_FOG_PATH;
    this.fog = this.scene.add.image(x, y, FOG_PATH).setOrigin(0, 0.62)
      .setDisplaySize(length, 100).setAlpha(0.88).setDepth(y - 2).setName(FOG_PATH);
    if (this.scene.textures.exists(FOG_RIPPLE)) {
      for (const ripple of FOG_RIPPLES) {
        this.ripples.push(this.scene.add.image(x + ripple.offset, y + ripple.yOffset, FOG_RIPPLE, 0)
          .setDepth(y - 3).setName(FOG_RIPPLE).setVisible(false));
      }
    }
  }

  /** 여관 주인이 깨어나 안개 길이 물로 풀린다 */
  dissolve(): void { this.dissolveAt = this.now; }

  update(now: number): void {
    this.now = now;
    this.drawBell(now - this.bellAt);
    const elapsed = now - this.dissolveAt;
    const fade = Phaser.Math.Clamp(elapsed / DISSOLVE_MS, 0, 1);
    this.fog?.setPosition(FERRY_FOG_PATH.x, FERRY_FOG_PATH.y + Math.sin(now / 1150) * 2 + fade * 14)
      .setAlpha(0.88 * (1 - fade)).setVisible(fade < 1);
    for (const [i, image] of this.ripples.entries()) {
      const progress = (elapsed - 80 - i * RIPPLE_INTERVAL_MS) / RIPPLE_MS;
      const visible = progress > 0 && progress < 1;
      image.setVisible(visible);
      if (!visible) continue;
      const width = FOG_RIPPLES[i].width * (0.75 + 0.4 * progress);
      image.setFrame(Math.floor(progress * RIPPLE_FRAMES)).setDisplaySize(width, width * RIPPLE_HEIGHT / RIPPLE_WIDTH)
        .setAlpha(Math.sin(progress * Math.PI) * (0.62 - i * 0.06));
    }
  }

  destroy(): void {
    this.haze.destroy();
    this.rings.destroy();
    this.fog?.destroy();
    for (const ripple of this.ripples) ripple.destroy();
  }

  private drawBell(elapsed: number): void {
    this.haze.clear();
    this.rings.clear();
    if (elapsed < 0 || elapsed > BELL_MS) return;
    const w = this.width || this.scene.scale.gameSize.width, h = VIEW_HEIGHT;
    const k = elapsed / BELL_MS;
    // 세 번 숨 쉬듯 하얗게 흐려지고, 점점 잦아든다.
    const pulse = Math.max(0, Math.sin(k * Math.PI * 3)) * (1 - k) * 0.32;
    this.haze.fillStyle(0xe8eef2, pulse).fillRect(0, 0, w, h);
    // 가장자리는 어둡게 조여 시야가 좁아진다.
    this.haze.fillStyle(0x0a1020, (1 - k) * 0.28);
    this.haze.fillRect(0, 0, w, h * 0.12).fillRect(0, h * 0.88, w, h * 0.12);
    // 소리의 물결: 가운데에서 둥글게 퍼진다.
    for (let i = 0; i < 3; i++) {
      const r = ((elapsed + i * 650) % 1950) / 1950;
      this.rings.lineStyle(3, 0xf4f8ff, (1 - r) * 0.45 * (1 - k)).strokeEllipse(w / 2, h * 0.42, 160 + r * w * 0.9, 70 + r * h * 0.55);
    }
  }
}
