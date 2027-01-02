import { paintScabbard } from './temperedScabbard.ts';
import { paintArmorMaterials, paintBakedWeapon, type ArmorPalette } from './armorMaterials.ts';
import type { WeaponId } from './weaponPose.ts';

/** 원화 한 장에서 갑옷과 검을 다시 칠하는 규칙 (Phaser와 화면 없음). 배경 일꾼(armorWorker.ts)과 화면 쪽이 함께 쓴다. */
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

export interface ArmorPaint {
  frames: readonly ArmorFrame[];
  palette?: ArmorPalette;
  /** 칼날을 바꿔 칠할 검 (원화의 철검 그대로면 없다) */
  tint?: WeaponId;
  /** 발이 땅에 닿은 자세인지 (쓰러진 자세는 아니다) */
  grounded: boolean;
}

type PaintPen = Pick<CanvasRenderingContext2D, 'getImageData' | 'putImageData'>;

/** 자세 하나를 칠한다. */
export function paintArmorFrame(pen: PaintPen, { frames, palette, tint, grounded }: ArmorPaint, index: number): void {
  const { name, x, y, w, h, detail, bakedWeapon, blade } = frames[index]!;
  // 몸 그림 안에 든 손 덮개는 몸과 함께 이미 칠해졌다.
  if (detail && frames.some(f => !f.detail && x >= f.x && y >= f.y && x + w <= f.x + f.w && y + h <= f.y + f.h)) return;
  const pixels = pen.getImageData(x, y, w, h);
  // 원본에서 금속을 찾아야 은백색 갑주가 검이나 칼집으로 잘못 분류되지 않는다.
  const source = tint && palette && (palette === 'radiant-plate' || tint === 'radiant-sword')
    ? pixels.data.slice() : pixels.data;
  if (palette) paintArmorMaterials(pixels.data, w, h, palette, detail, grounded);
  if (tint === 'tempered-sword' || tint === 'radiant-sword') paintScabbard(pixels.data, w, h, name, tint, source);
  if (tint && bakedWeapon && blade) paintBakedWeapon(pixels.data, w, h, tint, blade, name.endsWith('-3'), source);
  pen.putImageData(pixels, x, y);
}
