import type Phaser from 'phaser';
import type { StorySpotArt } from './interactables';
import { iconKey } from '../ui/icons';
import wildflowerUrl from '../assets/maps/chapter1-gathering/wildflower.webp?url';
import tabletUrl from '../assets/maps/chapter1-gathering/ancient-tablet.webp?url';
import herbUrl from '../assets/maps/chapter1-gathering/silver-herb.webp?url';

const wildflower = { key: 'gathering-wildflower', width: 44, dy: 5 };
const tablet = { key: 'gathering-ancient-tablet', width: 54, flat: true };
const twigs = { key: 'gathering-willow-twigs', width: 150, flat: true };
const spear = { key: 'forest-broken-spear', width: 150, flat: true };
const dragMarks = { key: 'forest-drag-marks', width: 260, flat: true };
// 참나무 줄기 앞면 (줄기 밑동은 살펴보는 자리보다 위쪽)
const clawMarks = { key: 'forest-claw-marks', width: 74, dy: -48 };
const silverHerb = { key: 'gathering-silver-herb', width: 43, dy: 6 };

export const CHAPTER_ONE_SPOT_ART: Record<string, readonly StorySpotArt[]> = {
  'story-wildflower': [wildflower],
  'story-ancient-tablet': [tablet],
  'story-silver-herb-1': [silverHerb],
  'story-silver-herb-2': [silverHerb],
  'story-silver-herb-3': [silverHerb],
  'story-lantern-twigs': [twigs],
  'story-lantern-dropped': [{ ...twigs, width: 124 }],
  'story-broken-spear': [spear],
  'story-drag-marks': [dragMarks],
  'story-forest-voice': [clawMarks],
  'story-stream-pebble': [{ key: iconKey('items', 'sia-pebble'), width: 33, flat: true }],
};

export function preloadChapterOneSpotArt(scene: Phaser.Scene): void {
  for (const [key, url] of [[wildflower.key, wildflowerUrl], [tablet.key, tabletUrl], [silverHerb.key, herbUrl]]) {
    if (!scene.textures.exists(key)) scene.load.image(key, url);
  }
}

/** 버들가지 셋 (전용 그림이 생기기 전까지 쓰는 코드 그림): 휘어진 가지와 가는 잎 */
export function drawWillowTwigs(scene: Phaser.Scene): void {
  if (scene.textures.exists(twigs.key)) return;
  const texture = scene.textures.createCanvas(twigs.key, 192, 96)!;
  const g = texture.context;
  g.lineCap = 'round';
  for (const [y, bend] of [[34, -18], [50, 4], [64, 22]] as const) {
    const at = (t: number) => ({ x: 14 + 164 * t, y: y + bend * 4 * t * (1 - t) });
    for (const [width, color] of [[11, '#2e1f10'], [6, '#c79a55']] as const) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(at(0).x, at(0).y);
      for (let i = 1; i <= 12; i++) g.lineTo(at(i / 12).x, at(i / 12).y);
      g.stroke();
    }
    for (let i = 3; i <= 11; i++) {
      const p = at(i / 12), side = i % 2 ? 1 : -1;
      g.beginPath();
      g.ellipse(p.x + 6, p.y + side * 9, 12, 4, side * 0.55, 0, Math.PI * 2);
      g.fillStyle = i % 3 ? '#a9cf5e' : '#d3eb8f';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = '#24381a';
      g.stroke();
    }
  }
  texture.refresh();
}

/** 한 번만 그리는 캔버스 그림. 같은 이름의 텍스처가 있으면 그것을 쓴다. */
export function drawOnce(scene: Phaser.Scene, key: string, width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height)!;
  texture.context.lineCap = 'round';
  texture.context.lineJoin = 'round';
  draw(texture.context);
  texture.refresh();
}

function stroke(g: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], width: number, color: string): void {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

/** 「숲에서 들린 소리」의 흔적 (전용 그림이 생기기 전까지 쓰는 코드 그림): 두 동강 난 병사의 창, 다리를 끈 자국, 나무의 발톱 자국 */
export function drawForestTraces(scene: Phaser.Scene): void {
  drawOnce(scene, spear.key, 200, 90, g => {
    const wood = (points: readonly (readonly [number, number])[]) => { stroke(g, points, 11, '#2a1a0e'); stroke(g, points, 6, '#a9743f'); };
    wood([[10, 62], [84, 48]]);
    stroke(g, [[84, 48], [94, 40]], 3, '#e2bd86');
    stroke(g, [[84, 50], [95, 51]], 3, '#e2bd86');
    wood([[112, 58], [160, 30]]);
    stroke(g, [[112, 58], [102, 58]], 3, '#e2bd86');
    // 창날과 붉은 술
    g.beginPath();
    g.moveTo(154, 24); g.lineTo(192, 10); g.lineTo(166, 40); g.closePath();
    g.fillStyle = '#c9d3da'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#2a1a0e'; g.stroke();
    stroke(g, [[154, 32], [148, 50]], 5, '#a8352c');
    stroke(g, [[158, 36], [158, 54]], 4, '#c9473a');
  });
  drawOnce(scene, dragMarks.key, 320, 120, g => {
    g.globalAlpha = 0.5;
    // 끌린 발이 남긴 긴 줄과, 성한 발이 디딘 자국
    for (let i = 0; i < 4; i++) {
      const x = 300 - i * 76, y = 34 + i * 14;
      stroke(g, [[x, y], [x - 28, y + 9], [x - 58, y + 10]], 13, '#4a3018');
      g.beginPath(); g.ellipse(x - 34, y + 42, 15, 8, 0.2, 0, Math.PI * 2); g.fillStyle = '#3d2712'; g.fill();
    }
  });
  drawOnce(scene, clawMarks.key, 96, 110, g => {
    for (const [x, y, lean] of [[14, 12, 10], [46, 34, -8], [26, 62, 14]] as const) {
      for (let i = 0; i < 3; i++) {
        const from = [x + i * 13, y + i * 3] as const, to = [x + i * 13 + lean, y + 34 + i * 3] as const;
        stroke(g, [from, to], 7, '#2b190c');
        stroke(g, [from, to], 3, '#d9a566');
      }
    }
  });
}
