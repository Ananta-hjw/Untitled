import type Phaser from 'phaser';
import { PaintCourier, type PaintLane } from '../core/paintCourier';
import { PaintQueue, type PaintJob } from '../core/paintQueue';
import { uploadCanvas } from '../world/bakedTexture';
import { restTexture, wakeTexture } from '../world/textureMemory';
import type { ArmorPalette } from './armorMaterials';
import { paintArmorFrame, type ArmorFrame, type ArmorPaint } from './armorPaint';
import type { PaintOrder } from './armorWorker';
import ArmorWorker from './armorWorker?worker&inline';
import type { WeaponId } from './weaponPose';

export type { ArmorFrame } from './armorPaint';

/** 원화 한 장을 입은 갑옷과 든 검에 맞춰 다시 칠한 것 */
export interface HeroSheet {
  key: string;
  frames: readonly ArmorFrame[];
  palette?: ArmorPalette;
  weapon?: WeaponId | null;
  /** 원화 파일의 주소. 있으면 배경 일꾼이 직접 읽어 칠한다. */
  url?: string;
}

/** 칠한 그림의 이름. 원화를 그대로 쓰면 원화의 이름이다. */
function sheetKey({ key, palette, weapon }: HeroSheet): string {
  const tint = tintOf(weapon);
  return palette || tint ? `${key}-${palette ?? 'base'}${tint ? `-${tint}` : ''}` : key;
}

/** 철검은 원화의 칼날 그대로다 */
const tintOf = (weapon?: WeaponId | null): WeaponId | undefined => weapon && weapon !== 'iron-sword' ? weapon : undefined;

const paintOf = ({ key, frames, palette, weapon }: HeroSheet): ArmorPaint =>
  ({ frames, palette, tint: tintOf(weapon), grounded: key !== 'hero-academy-death' });

/** 다 칠한 그림을 텍스처로 올린다. 몸, 손 덮개, 닻점은 원화의 좌표를 그대로 쓴다. */
function hang(textures: Phaser.Textures.TextureManager, sheet: HeroSheet, canvas: HTMLCanvasElement): void {
  const texture = uploadCanvas(textures, sheetKey(sheet), canvas);
  for (const { name, x, y, w, h } of sheet.frames) if (!texture.has(name)) texture.add(name, 0, x, y, w, h);
}

/** 화면 쪽에서 직접 칠하기: 자세(프레임) 하나씩 칠하고, 다 칠하면 올린다. */
class SheetPainting implements PaintJob {
  private readonly textures: Phaser.Textures.TextureManager;
  private readonly sheet: HeroSheet;
  private readonly paint: ArmorPaint;
  private pen?: CanvasRenderingContext2D;
  private next = 0;

  constructor(textures: Phaser.Textures.TextureManager, sheet: HeroSheet) {
    this.textures = textures;
    this.sheet = sheet;
    this.paint = paintOf(sheet);
  }

  private ensurePen(): CanvasRenderingContext2D {
    if (this.pen) return this.pen;
    const source = this.textures.get(this.sheet.key).getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(source, 0, 0);
    this.pen = pen;
    return pen;
  }

  step(): boolean {
    const { frames } = this.sheet, pen = this.ensurePen();
    if (this.next < frames.length) paintArmorFrame(pen, this.paint, this.next++);
    if (this.next < frames.length) return false;
    hang(this.textures, this.sheet, pen.canvas);
    return true;
  }
}

/** 함께 도는 배경 일꾼 수. 휴대폰의 남는 코어를 쓰되 싸움에 쓸 몫은 남긴다. */
const WORKERS = 2;
/** 화면 쪽이 직접 칠할 때 한 프레임에 쓰는 시간. 전투가 버벅이지 않을 만큼만 쓴다. */
const PAINT_MS = 3;

/**
 * 갑옷과 검에 맞춰 시온의 그림을 칠해 두는 작업실. 칠한 그림은 게임이 도는 동안 남으므로(맵을 옮겨도) 게임마다 하나다.
 * 칠하기는 배경 일꾼에게 맡겨 화면을 멈추지 않고, 일꾼을 못 쓰는 기기나 일꾼이 실패한 그림만 화면 쪽이 조금씩 칠한다.
 */
class ArmorStudio {
  private readonly textures: Phaser.Textures.TextureManager;
  private readonly queue = new PaintQueue(() => performance.now());
  private readonly courier?: PaintCourier<ImageBitmap>;
  private readonly createdKeys = new Set<string>();
  /** 지금 차림의 그림들 (칠한 그림의 이름으로 찾는다) */
  private look = new Map<string, HeroSheet>();
  private rested = false;

  constructor(textures: Phaser.Textures.TextureManager) {
    this.textures = textures;
    this.courier = this.hire();
  }

  private hire(): PaintCourier<ImageBitmap> | undefined {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return undefined;
    try {
      return new PaintCourier(Array.from({ length: WORKERS }, () => this.lane(new ArmorWorker())));
    } catch {
      return undefined;
    }
  }

  private lane(worker: Worker): PaintLane<ImageBitmap> {
    return async key => {
      const sheet = this.look.get(key);
      if (!sheet?.url) return undefined;
      const picture = await (await fetch(sheet.url)).blob();
      return new Promise((resolve, reject) => {
        worker.onmessage = ({ data }: MessageEvent<ImageBitmap | undefined>) => resolve(data);
        worker.onerror = () => reject(new Error('갑옷 칠하기 일꾼이 멈췄다'));
        worker.postMessage({ picture, paint: paintOf(sheet) } satisfies PaintOrder);
      });
    };
  }

  /** 이 차림에 쓸 그림들을 먼저 쓸 것부터 칠하게 한다. */
  plan(sheets: readonly HeroSheet[]): void {
    this.look = new Map(sheets.map(sheet => [sheetKey(sheet), sheet]));
    for (const [name, { key }] of this.look) if (name !== key) this.createdKeys.add(name);
    this.rested = false;
    const missing = [...this.look].filter(([name, { key }]) => name !== key && !this.textures.exists(name)).map(([name]) => name);
    if (this.courier) this.courier.plan(missing);
    this.paintHere(this.courier ? [] : missing);
  }

  private paintHere(keys: readonly string[]): void {
    this.queue.plan(keys, key => new SheetPainting(this.textures, this.look.get(key)!));
  }

  /** 지금 그릴 그림의 이름. 아직 없으면 바로 칠한다. */
  use(sheet: HeroSheet): string {
    const name = sheetKey(sheet);
    if (name === sheet.key) wakeTexture(this.textures, name);
    else {
      this.createdKeys.add(name);
      if (!this.textures.exists(name)) {
        const arrived = this.courier?.take(name);
        if (arrived) this.hangBitmap(sheet, arrived.item);
        else this.queue.finish(name, () => new SheetPainting(this.textures, sheet));
      }
    }
    return name;
  }

  /** 다른 갑옷·무기 차림으로 갈아입었을 때 이전 차림의 재채색 캔버스 텍스처를 VRAM에서 해제한다. */
  evictUnused(keepKeys: ReadonlySet<string>): void {
    for (const key of [...this.createdKeys]) {
      if (keepKeys.has(key)) continue;
      if (this.textures.exists(key)) this.textures.remove(key);
      this.createdKeys.delete(key);
    }
  }

  /** 프레임이 끝날 때마다: 다 된 그림을 한 장만 올린다. 모두 갖추면 더는 그리지 않는 원화를 GPU에서 내린다. */
  work(): void {
    if (this.rested) return;
    const arrived = this.courier?.take();
    if (arrived) {
      const sheet = this.look.get(arrived.key);
      if (sheet) this.hangBitmap(sheet, arrived.item);
      else arrived.item.close();
      return;
    }
    const lost = this.courier?.takeLost();
    if (lost?.length) this.paintHere([...this.queue.keys, ...lost]);
    if (this.queue.waiting) this.queue.work(PAINT_MS);
    else if (!this.courier?.waiting) this.restOriginals();
  }

  /** 화면이 가려진 동안(맵에 들어올 때) 이미 다 된 그림을 모두 올린다. */
  hangArrived(): void {
    for (let arrived; (arrived = this.courier?.take());) {
      const sheet = this.look.get(arrived.key);
      if (sheet) this.hangBitmap(sheet, arrived.item);
      else arrived.item.close();
    }
  }

  private hangBitmap(sheet: HeroSheet, bitmap: ImageBitmap): void {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
    bitmap.close();
    hang(this.textures, sheet, canvas);
  }

  private restOriginals(): void {
    this.rested = true;
    for (const [name, { key }] of this.look) if (name !== key) restTexture(this.textures, key);
  }
}

const studios = new WeakMap<Phaser.Textures.TextureManager, ArmorStudio>();
function studioOf({ textures }: Phaser.Scene): ArmorStudio {
  let studio = studios.get(textures);
  if (!studio) studios.set(textures, studio = new ArmorStudio(textures));
  return studio;
}

/** 지금 그릴 그림의 이름. 아직 안 칠했으면 바로 칠한다. */
export const armorTexture = (scene: Phaser.Scene, sheet: HeroSheet): string => studioOf(scene).use(sheet);
/** 곧 쓸 그림들을 차례대로 미리 칠해 두게 한다. */
export const planArmorTextures = (scene: Phaser.Scene, sheets: readonly HeroSheet[]): void => studioOf(scene).plan(sheets);
/** 칠해 온 그림을 모두 올린다 (화면이 가려진 동안) */
export const hangArmorTextures = (scene: Phaser.Scene): void => studioOf(scene).hangArrived();
/** 다른 갑옷·무기 차림으로 갈아입었을 때 이전 차림의 재채색 텍스처를 VRAM에서 해제한다. */
export const evictUnusedArmorTextures = (scene: Phaser.Scene, keepKeys: ReadonlySet<string>): void => studioOf(scene).evictUnused(keepKeys);
/** 프레임마다 한 번: 미리 칠하는 일을 조금 이어 간다 */
export const paintAhead = (scene: Phaser.Scene): void => studioOf(scene).work();
