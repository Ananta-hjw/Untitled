import type Phaser from 'phaser';
import { PaintQueue, type PaintJob } from '../core/paintQueue';
import { uploadCanvas } from '../world/bakedTexture';
import { paintArmorMaterials, paintBakedWeapon, type ArmorPalette } from './armorMaterials';
import type { WeaponId } from './weaponPose';

export interface ArmorFrame {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  detail?: boolean;
  bakedWeapon?: boolean;
  blade?: { base: { x: number; y: number }; tip: { x: number; y: number } } | null;
}

/** 원화 한 장을 입은 갑옷과 든 검에 맞춰 다시 칠한 것 */
export interface HeroSheet {
  key: string;
  frames: readonly ArmorFrame[];
  palette?: ArmorPalette;
  weapon?: WeaponId | null;
}

/** 칠한 그림의 이름. 원화를 그대로 쓰면 원화의 이름이다. */
function sheetKey({ key, palette, weapon }: HeroSheet): string {
  const tint = tintOf(weapon);
  return palette || tint ? `${key}-${palette ?? 'base'}${tint ? `-${tint}` : ''}` : key;
}

/** 철검은 원화의 칼날 그대로다 */
const tintOf = (weapon?: WeaponId | null): WeaponId | undefined => weapon && weapon !== 'iron-sword' ? weapon : undefined;

/** 한 장을 자세(프레임) 하나씩 칠하고, 다 칠하면 텍스처로 올린다. 몸, 손 덮개, 닻점은 원화의 좌표를 그대로 쓴다. */
class SheetPainting implements PaintJob {
  private readonly scene: Phaser.Scene;
  private readonly sheet: HeroSheet;
  private pen?: CanvasRenderingContext2D;
  private next = 0;

  constructor(scene: Phaser.Scene, sheet: HeroSheet) {
    this.scene = scene;
    this.sheet = sheet;
  }

  private ensurePen(): CanvasRenderingContext2D {
    if (this.pen) return this.pen;
    const source = this.scene.textures.get(this.sheet.key).getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(source, 0, 0);
    this.pen = pen;
    return pen;
  }

  step(): boolean {
    const { frames } = this.sheet;
    const pen = this.ensurePen();
    if (this.next < frames.length) this.paint(pen, frames[this.next++]!);
    if (this.next < frames.length) return false;
    const texture = uploadCanvas(this.scene.textures, sheetKey(this.sheet), pen.canvas);
    for (const { name, x, y, w, h } of frames) if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
    return true;
  }

  private paint(pen: CanvasRenderingContext2D, frame: ArmorFrame): void {
    const { sheet: { key, frames, palette, weapon } } = this, { name, x, y, w, h, detail } = frame, tint = tintOf(weapon);
    // 몸 그림 안에 든 손 덮개는 몸과 함께 이미 칠해졌다.
    if (detail && frames.some(f => !f.detail && x >= f.x && y >= f.y && x + w <= f.x + f.w && y + h <= f.y + f.h)) return;
    const pixels = pen.getImageData(x, y, w, h);
    if (palette) paintArmorMaterials(pixels.data, w, h, palette, detail, key !== 'hero-academy-death');
    if (tint && frame.bakedWeapon && frame.blade) paintBakedWeapon(pixels.data, w, h, tint, frame.blade, name.endsWith('-3'));
    pen.putImageData(pixels, x, y);
  }
}

/** 칠한 그림은 게임이 도는 동안 남으므로(맵을 옮겨도) 순서표도 게임마다 하나다 */
const queues = new WeakMap<Phaser.Textures.TextureManager, PaintQueue>();
const paintedKeys = new WeakMap<Phaser.Textures.TextureManager, Set<string>>();
function queueOf({ textures }: Phaser.Scene): PaintQueue {
  let queue = queues.get(textures);
  if (!queue) queues.set(textures, queue = new PaintQueue(() => performance.now()));
  return queue;
}
function trackedKeys(textures: Phaser.Textures.TextureManager): Set<string> {
  let set = paintedKeys.get(textures);
  if (!set) paintedKeys.set(textures, set = new Set());
  return set;
}

/** 지금 그릴 그림의 이름. 아직 안 칠했으면 바로 칠한다. */
export function armorTexture(scene: Phaser.Scene, sheet: HeroSheet): string {
  const key = sheetKey(sheet);
  if (!scene.textures.exists(key)) queueOf(scene).finish(key, () => new SheetPainting(scene, sheet));
  if (key !== sheet.key) trackedKeys(scene.textures).add(key);
  return key;
}

/** 곧 쓸 그림들을 차례대로 미리 칠해 두게 한다. 실제로 칠하는 일은 paintAhead가 프레임마다 조금씩 한다. */
export function planArmorTextures(scene: Phaser.Scene, sheets: readonly HeroSheet[]): void {
  const needed = new Map(sheets.map(sheet => [sheetKey(sheet), sheet]));
  for (const [key, sheet] of needed) if (key !== sheet.key) trackedKeys(scene.textures).add(key);
  for (const key of needed.keys()) if (scene.textures.exists(key)) needed.delete(key);
  queueOf(scene).plan([...needed.keys()], key => new SheetPainting(scene, needed.get(key)!));
}

/** 다른 갑옷·무기 차림으로 갈아입었을 때 이전 차림의 재채색 캔버스 텍스처를 VRAM에서 해제한다. */
export function evictUnusedArmorTextures(scene: Phaser.Scene, keepKeys: ReadonlySet<string>): void {
  const tracked = paintedKeys.get(scene.textures);
  if (!tracked) return;
  for (const key of [...tracked]) {
    if (keepKeys.has(key)) continue;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    tracked.delete(key);
  }
}

/** 한 프레임에 칠하는 시간. 전투가 버벅이지 않을 만큼만 쓴다. */
const PAINT_MS = 3;
export function paintAhead(scene: Phaser.Scene): void {
  queueOf(scene).work(PAINT_MS);
}
