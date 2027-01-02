import type { WeaponId } from './weaponPose.ts';
import radiantArt from '../assets/hero/academy/radiant-materials.json' with { type: 'json' };

/** 승급한 장비의 소재별 색. 원화의 명암과 알파를 그대로 사용한다. */
function ramp(from: number, to: number, value: number): number {
  const t = (value - from) / (to - from);
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

export type ArmorPalette = 'base-match' | 'bronze' | 'scale-steel' | 'radiant-plate';

export function heroArmorPalette(stage: number): ArmorPalette | undefined {
  if (stage >= 5) return 'radiant-plate';
  return stage >= 3 ? 'scale-steel' : stage >= 1 ? 'bronze' : undefined;
}
const COAT_COLOR: Record<ArmorPalette, readonly [number, number, number]> = {
  'base-match': [132, 53, 52],
  bronze: [54, 72, 105],
  'scale-steel': [39, 83, 74],
  'radiant-plate': [176, 186, 199],
};

/** 코트의 중간 명도와 보호대 주변의 천 면적을 같은 패스로 잰다. */
function measureCloth(pixels: Uint8ClampedArray, width: number, height: number) {
  const reds = new Uint32Array(256);
  let count = 0;
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
      // 가드와 회피의 원화에는 채도가 낮은 적갈색 천이 많다.
      if (pixels[p + 3] >= 192 && r > 76 && r - g >= 36 && r - b >= 40 && g - b <= 17 && g < 108) {
        row++;
        reds[r]++;
        count++;
      }
      const i = (y + 1) * stride + x + 1;
      sums[i] = sums[i - stride] + row;
    }
  }
  let middle = 0, seen = 0;
  while (seen < count / 2) seen += reds[middle++];
  return { sums, redMidpoint: count ? middle - 1 : 122 };
}

/** 어깨·손목의 금속 면에 밝은 테를 둘러 보호대의 폭을 넓히고 리벳을 박는다. */
function reinforcePlates(pixels: Uint8ClampedArray, plate: Uint8Array, fabric: Uint8Array, width: number, height: number,
  steel: boolean, radiant: boolean): void {
  const radius = Math.max(1, Math.round(height * (steel ? .016 : .012)));
  const queue: number[] = [];
  const edge = new Uint8Array(plate.length);
  for (let start = 0; start < plate.length; start++) {
    if (plate[start] !== 1) continue;
    queue.length = 0;
    queue.push(start);
    plate[start] = 2;
    let sumX = 0, sumY = 0;
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i], x = p % width, y = Math.floor(p / width);
      sumX += x;
      sumY += y;
      if (x > 0 && plate[p - 1] === 1) { plate[p - 1] = 2; queue.push(p - 1); }
      if (x + 1 < width && plate[p + 1] === 1) { plate[p + 1] = 2; queue.push(p + 1); }
      if (plate[p - width] === 1) { plate[p - width] = 2; queue.push(p - width); }
      if (plate[p + width] === 1) { plate[p + width] = 2; queue.push(p + width); }
    }
    if (queue.length < radius * radius * 7 || queue.length > height * 2.5) continue;
    // 천 위에만 테가 얹힌다. 몸 바깥, 피부, 칼집과 가려진 부분은 지나가지 않는다.
    for (const at of queue) {
      const sx = at % width, sy = Math.floor(at / width);
      for (let dy = 0; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (sx + dx < 0 || sx + dx >= width || sy + dy >= height) continue;
          const near = at + dy * width + dx;
          if (plate[near] || fabric[near] < 115 || Math.hypot(dx, dy) > radius) continue;
          edge[near] = Math.max(edge[near], dy >= radius - 1 ? 1 : 2);
        }
      }
    }
    if (queue.length < radius * radius * 12) continue;
    const cx = Math.round(sumX / queue.length), cy = Math.round(sumY / queue.length);
    // 시트에서 한 칸의 보호대가 충분히 보일 때만, 이미 칠해진 금속 면 안쪽에 박는다.
    if (plate[cy * width + cx] !== 2 || plate[cy * width + cx - radius] !== 2 || plate[cy * width + cx + radius] !== 2
      || plate[(cy - radius) * width + cx] !== 2 || plate[(cy + radius) * width + cx] !== 2) continue;
    if (radiant) {
      stampRadiantCrest(pixels, plate, width, cx, cy, radius * 2);
      continue;
    }
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.hypot(dx, dy) / radius;
        if (dist > 1) continue;
        const at = (cy + dy) * width + cx + dx;
        if (plate[at] !== 2) continue;
        const p = at * 4;
        const value = dist > .68 ? -34 : dx + dy <= 0 ? 38 : 9;
        pixels[p] += value;
        pixels[p + 1] += value * (steel ? 1 : .86);
        pixels[p + 2] += value * (steel ? 1.1 : .64);
      }
    }
  }
  for (let at = 0; at < edge.length; at++) {
    if (!edge[at]) continue;
    const p = at * 4;
    const lit = edge[at] === 2;
    if (radiant) {
      const gold = radiantArt.gold;
      for (let c = 0; c < 3; c++) pixels[p + c] = pixels[p + c] * .16 + gold[c]! * (lit ? .98 : .41);
    } else {
      pixels[p] = pixels[p] * .27 + (lit ? (steel ? 164 : 147) : (steel ? 46 : 74));
      pixels[p + 1] = pixels[p + 1] * .28 + (lit ? (steel ? 170 : 119) : (steel ? 56 : 42));
      pixels[p + 2] = pixels[p + 2] * .28 + (lit ? (steel ? 176 : 63) : (steel ? 64 : 25));
    }
  }
}

/** 원화에서 따온 작은 문장. 실제 보호대 안에만 찍어 손이나 머리 위에 겹치지 않게 한다. */
function stampRadiantCrest(pixels: Uint8ClampedArray, plate: Uint8Array, width: number,
  cx: number, cy: number, radius: number): void {
  const { size, crest } = radiantArt;
  for (let dy = -radius; dy < radius; dy++) {
    for (let dx = -radius; dx < radius; dx++) {
      const x = cx + dx, at = (cy + dy) * width + x;
      if (x < 0 || x >= width || plate[at] !== 2) continue;
      const sample = (Math.floor((dy + radius) * size / (2 * radius)) * size
        + Math.floor((dx + radius) * size / (2 * radius))) * 4;
      const alpha = crest[sample + 3]! / 255;
      for (let c = 0; c < 3; c++) pixels[at * 4 + c] += (crest[sample + c]! - pixels[at * 4 + c]) * alpha;
    }
  }
}

/**
 * 남청색 천, 청동 보호대, 짙은 무두질 가죽을 원래 프레임의 소재 위에 입힌다.
 * 피부와 머리카락은 색 범위와 위치로 제외한다. 발밑 가죽은 서 있는 자세에만 적용한다.
 */
export function paintArmorMaterials(pixels: Uint8ClampedArray, width: number, height: number,
  palette: ArmorPalette, detail = false, grounded = true): void {
  const { sums: cloth, redMidpoint } = measureCloth(pixels, width, height);
  const [coatRed, coatGreen, coatBlue] = COAT_COLOR[palette];
  const armored = palette !== 'base-match';
  const radiant = palette === 'radiant-plate';
  const steel = palette === 'scale-steel' || radiant;
  const plate = armored && !detail && grounded ? new Uint8Array(width * height) : undefined;
  const clothMask = plate && new Uint8Array(width * height);
  const stride = width + 1;
  const radius = Math.max(5, Math.round(height * .055));
  const tileScale = radiantArt.size * 3 / height;
  for (let y = 0; y < height; y++) {
    const vertical = y / height;
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
    const top = y0 * stride, bottom = y1 * stride;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!pixels[i + 3]) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const red = Math.min(r - g, r - b);
      // 검을 머리 위로 든 원화에서는 볼이 어깨 높이에 놓인다. 그 살색은 금속 마스크에서 제외한다.
      if (radiant && vertical < .67 && r >= 151 && r - g >= 11 && r - g <= 48 && g - b >= 8 && g - b <= 45) continue;

      const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1);
      const redNearby = (cloth[bottom + x1] - cloth[bottom + x0] - cloth[top + x1] + cloth[top + x0])
        / ((x1 - x0) * (y1 - y0));
      const nextToCoat = ramp(.06, .25, redNearby);
      // 머리카락·피부처럼 붉은 천도, 그 둘레도, 신발도 아닌 점은 달라질 것이 없다(시트의 절반쯤이 여기서 끝난다).
      if (red <= 31 && nextToCoat === 0 && !(armored && !detail && grounded && vertical > .79)) continue;
      const fabric = Math.max(ramp(49, 68, red), ramp(31, 49, red) * ramp(.12, .44, redNearby))
        * (1 - ramp(105, 143, g)) * (1 - ramp(16, 36, g - b));
      // 남청색의 음영을 살리고 밝은 주름은 채도가 낮은 청회색으로 이어지게 한다.
      const shade = r - redMidpoint;
      const light = armored ? Math.max(0, shade) : 0;
      const dark = armored ? Math.min(0, shade) : 0;
      const clothR = coatRed + (armored ? light * (steel ? .58 : .88) + dark * .40 : shade * .85);
      const clothG = coatGreen + (armored ? light * (steel ? .98 : .80) + dark * .52 : shade * .52);
      const clothB = coatBlue + (armored ? light * (steel ? .90 : .68) + dark * .65 : shade * .59);
      if (!armored) {
        pixels[i] = r + (clothR - r) * fabric;
        pixels[i + 1] = g + (clothG - g) * fabric;
        pixels[i + 2] = b + (clothB - b) * fabric;
        continue;
      }
      const armorHeight = detail ? 1 : ramp(.40, .49, vertical);
      // 볼과 손의 옅은 살색은 포화도가 높거나 붉은 기가 더 강하다.
      const alloy = ramp(79, 133, g) * ramp(5, 14, g - b) * (1 - ramp(31, 48, r - g))
        * (1 - fabric) * armorHeight * nextToCoat;
      const boot = !detail && grounded ? ramp(.79, .90, vertical) : 0;
      const leather = ramp(8, 17, r - g) * (1 - ramp(31, 47, r - g)) * ramp(1, 8, g - b)
        * (1 - ramp(100, 147, g)) * Math.max(boot, nextToCoat * armorHeight * .59);
      if (plate && clothMask) {
        if (alloy >= .32 && vertical < .80 && pixels[i + 3] >= 200) plate[y * width + x] = 1;
        clothMask[y * width + x] = Math.round(fabric * pixels[i + 3]);
      }
      if (fabric + alloy + leather < .01) continue;

      if (radiant) {
        const { size, silver, cloth: threads, gold } = radiantArt;
        const sample = (Math.floor(y * tileScale) % size) * size + Math.floor(x * tileScale) % size;
        // 원래 주름의 어두운 면은 청회색 천, 빛을 받는 면은 상아빛 판금으로 이어진다.
        const fold = Math.max(-98, Math.min(68, shade * 1.27));
        const edgeLight = silver[sample]! * .24;
        const thread = threads[sample]! * .18;
        const plateLight = Math.min(236, 56 + (r * .30 + g * .52 + b * .18) * 1.25 + edgeLight);
        const trim = ramp(12, 24, r - g) * ramp(18, 30, g - b) * alloy * .92;
        const metal = alloy - trim;
        pixels[i] = r + (coatRed + fold + thread - r) * fabric + (plateLight + 15 - r) * metal
          + (gold[0]! - r) * trim + 6 * leather;
        pixels[i + 1] = g + (coatGreen + fold * .93 + thread - g) * fabric + (plateLight + 10 - g) * metal
          + (gold[1]! - g) * trim + 13 * leather;
        pixels[i + 2] = b + (coatBlue + fold * .84 + thread - b) * fabric + (plateLight + 8 - b) * metal
          + (gold[2]! - b) * trim + 29 * leather;
        continue;
      }

      // 3단계는 기존 보호대의 곡면을 유지하면서 은회색 냉간 강철과 검은 가죽을 쓴다.
      const metalLight = Math.min(255, 42 + (.30 * r + .52 * g + .18 * b) * 1.08);
      pixels[i] = r + (clothR - r) * fabric + (steel ? metalLight - r : 36) * alloy - 30 * leather;
      pixels[i + 1] = g + (clothG - g) * fabric + (steel ? metalLight + 1 - g : 8) * alloy - 25 * leather;
      pixels[i + 2] = b + (clothB - b) * fabric + (steel ? metalLight + 7 - b : -44) * alloy - 16 * leather;
    }
  }
  if (plate && clothMask) reinforcePlates(pixels, plate, clothMask, width, height, steel, radiant);
}

/**
 * 무기 일체형 공격 시트의 철검 칼날·스미어 영역만 장착 무기 재질(나무검·장검·단검)에 맞게 재채색한다.
 * - iron-sword는 원본 강철 원화를 그대로 사용한다.
 * - 시온의 의상(진홍 코트·짙은 갈색 머리/장갑/부츠·살색 피부)에는 밝은 무채색 강철 픽셀이 없으므로,
 *   검 선분(base→tip) 주변의 무채색 금속·스미어 픽셀만 정확히 골라 명암과 윤곽선을 살린 채 색감을 입힌다.
 */
export function paintBakedWeapon(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  weapon: WeaponId,
  blade: { base: { x: number; y: number }; tip: { x: number; y: number } },
  smearFrame = false,
  source = pixels,
): void {
  if (weapon === 'iron-sword') return;
  const bx = blade.base.x, by = blade.base.y;
  const vx = blade.tip.x - bx, vy = blade.tip.y - by;
  const lenSq = Math.max(1, vx * vx + vy * vy);
  const len = Math.sqrt(lenSq);
  const radius = smearFrame ? Math.max(125, len * 1.15) : Math.max(26, len * 0.24);
  const rSq = radius * radius;
  const minX = Math.max(0, Math.floor(Math.min(bx, blade.tip.x) - radius));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(bx, blade.tip.x) + radius));
  const minY = Math.max(0, Math.floor(Math.min(by, blade.tip.y) - radius));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(by, blade.tip.y) + radius));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = (y * width + x) * 4;
      const a = pixels[i + 3];
      if (a < 18) continue;
      const proj = Math.max(-0.08, Math.min(1.08, ((x - bx) * vx + (y - by) * vy) / lenSq));
      const cx = bx + vx * proj, cy = by + vy * proj;
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > rSq) continue;

      const r = source[i], g = source[i + 1], b = source[i + 2];
      const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
      const sat = mx - mn;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 88) continue;
      if (r - b > 26 && r > g) continue;
      if (!(sat <= 34 || (b >= r - 6 && sat <= 58))) continue;

      const weight = ramp(88, 128, lum) * (1 - ramp(28, 56, sat));
      if (weight <= 0.02) continue;

      if (weapon === 'wooden-sword') {
        if (a < 210 || lum > 240) {
          pixels[i] = Math.round(r + (Math.min(255, lum * 1.05) - r) * weight * 0.72);
          pixels[i + 1] = Math.round(g + (Math.min(255, lum * 0.92) - g) * weight * 0.72);
          pixels[i + 2] = Math.round(b + (Math.min(255, lum * 0.68) - b) * weight * 0.72);
        } else {
          const wr = Math.min(242, lum * 1.04 + 14);
          const wg = Math.min(200, lum * 0.72 + 4);
          const wb = Math.min(138, lum * 0.39);
          pixels[i] = Math.round(r + (wr - r) * weight);
          pixels[i + 1] = Math.round(g + (wg - g) * weight);
          pixels[i + 2] = Math.round(b + (wb - b) * weight);
        }
      } else if (weapon === 'tempered-sword') {
        // 칼 중심의 푸른 홈과 밝은 날을 원래 칼 선분에 맞춘다. 낮은 알파의 스미어는 선 굵기를 그대로 둔다.
        if (g - r > 14 && g - b > 9) continue;
        const fuller = a >= 222 && proj > .06 && proj < .83
          ? 1 - ramp(Math.max(1, len * .009), Math.max(3, len * .022), Math.hypot(dx, dy)) : 0;
        pixels[i] = r + (Math.min(255, lum * (1.03 - fuller * .47) + 9) - r) * weight;
        pixels[i + 1] = g + (Math.min(255, lum * (1.08 - fuller * .29) + 13) - g) * weight;
        pixels[i + 2] = b + (Math.min(255, lum * (1.10 - fuller * .22) + 13) - b) * weight;
      } else if (weapon === 'radiant-sword') {
        const fuller = a >= 215 && proj > .04 && proj < .85
          ? 1 - ramp(Math.max(1, len * .008), Math.max(3, len * .021), Math.hypot(dx, dy)) : 0;
        pixels[i] += (Math.min(255, lum * 1.14 + 20) - pixels[i]) * weight;
        pixels[i + 1] += (Math.min(255, lum * (1.13 - fuller * .07) + 17) - pixels[i + 1]) * weight;
        pixels[i + 2] += (Math.min(255, lum * (1.18 - fuller * .41) + 12) - pixels[i + 2]) * weight;
      } else if (weapon === 'long-sword') {
        const lr = Math.min(255, lum * 0.96 + 10);
        const lg = Math.min(255, lum * 1.03 + 14);
        const lb = Math.min(255, lum * 1.12 + 22);
        pixels[i] = Math.round(r + (lr - r) * weight * 0.85);
        pixels[i + 1] = Math.round(g + (lg - g) * weight * 0.85);
        pixels[i + 2] = Math.round(b + (lb - b) * weight * 0.85);
      } else if (weapon === 'short-sword') {
        const sr = Math.min(255, lum * 0.88);
        const sg = Math.min(255, lum * 1.02 + 8);
        const sb = Math.min(255, lum * 1.14 + 18);
        pixels[i] = Math.round(r + (sr - r) * weight * 0.78);
        pixels[i + 1] = Math.round(g + (sg - g) * weight * 0.78);
        pixels[i + 2] = Math.round(b + (sb - b) * weight * 0.78);
      }
    }
  }
}
