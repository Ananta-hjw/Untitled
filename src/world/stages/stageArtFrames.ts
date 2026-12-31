import type Phaser from 'phaser';

export function registerStageFrames(scene: Phaser.Scene, key: string,
  frames: Readonly<Record<string, { x: number; y: number; w: number; h: number }>>): void {
  const texture = scene.textures.get(key);
  for (const [name, { x, y, w, h }] of Object.entries(frames)) {
    if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
  }
}
