import type Phaser from 'phaser';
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

/** Cache a second palette per used atlas. Body, hand overlays and animation anchors share the original frame coordinates. */
export function armorTexture(
  scene: Phaser.Scene,
  key: string,
  frames: readonly ArmorFrame[],
  palette?: ArmorPalette,
  weaponTint?: WeaponId | null,
): string {
  const effectiveWeapon = weaponTint && weaponTint !== 'iron-sword' ? weaponTint : undefined;
  if (!palette && !effectiveWeapon) return key;
  const upgradedKey = `${key}-${palette ?? 'base'}${effectiveWeapon ? `-${effectiveWeapon}` : ''}`;
  if (scene.textures.exists(upgradedKey)) return upgradedKey;
  const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const texture = scene.textures.createCanvas(upgradedKey, source.width, source.height);
  if (!texture) return key;
  const ctx = texture.getContext();
  ctx.drawImage(source, 0, 0);
  for (const frame of frames) {
    const { name, x, y, w, h, detail } = frame;
    if (texture.has(name)) continue;
    // Grip-cover frames inside a body frame already contain the same material treatment.
    if (!detail || !frames.some(f => !f.detail && x >= f.x && y >= f.y && x + w <= f.x + f.w && y + h <= f.y + f.h)) {
      const pixels = ctx.getImageData(x, y, w, h);
      if (palette) paintArmorMaterials(pixels.data, w, h, palette, detail, key !== 'hero-academy-death');
      if (effectiveWeapon && frame.bakedWeapon && frame.blade) {
        const smear = name.endsWith('-3');
        paintBakedWeapon(pixels.data, w, h, effectiveWeapon, frame.blade, smear);
      }
      ctx.putImageData(pixels, x, y);
    }
    texture.add(name, 0, x, y, w, h);
  }
  texture.refresh();
  return upgradedKey;
}
