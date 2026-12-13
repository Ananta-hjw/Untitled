/** 1단계 경갑의 소재별 색. 원화의 명암과 알파를 그대로 사용한다. */
const ramp = (from: number, to: number, value: number): number =>
  Math.max(0, Math.min(1, (value - from) / (to - from)));

export type ArmorPalette = 'base-match' | 'bronze';
const COAT_COLOR: Record<ArmorPalette, readonly [number, number, number]> = {
  'base-match': [132, 53, 52],
  bronze: [54, 72, 105],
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
function reinforcePlates(pixels: Uint8ClampedArray, plate: Uint8Array, fabric: Uint8Array, width: number, height: number): void {
  const radius = Math.max(1, Math.round(height * .012));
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
      for (const next of [x > 0 ? p - 1 : -1, x + 1 < width ? p + 1 : -1, p - width, p + width]) {
        if (plate[next] !== 1) continue;
        plate[next] = 2;
        queue.push(next);
      }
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
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const dist = Math.hypot(dx, dy) / radius;
        if (dist > 1) continue;
        const at = (cy + dy) * width + cx + dx;
        if (plate[at] !== 2) continue;
        const p = at * 4;
        const value = dist > .68 ? -34 : dx + dy <= 0 ? 38 : 9;
        pixels[p] += value;
        pixels[p + 1] += value * .86;
        pixels[p + 2] += value * .64;
      }
    }
  }
  for (let at = 0; at < edge.length; at++) {
    if (!edge[at]) continue;
    const p = at * 4;
    const lit = edge[at] === 2;
    pixels[p] = pixels[p] * .27 + (lit ? 147 : 74);
    pixels[p + 1] = pixels[p + 1] * .28 + (lit ? 119 : 42);
    pixels[p + 2] = pixels[p + 2] * .28 + (lit ? 63 : 25);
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
  const bronze = palette === 'bronze';
  const plate = bronze && !detail && grounded ? new Uint8Array(width * height) : undefined;
  const clothMask = plate && new Uint8Array(width * height);
  const stride = width + 1;
  const radius = Math.max(5, Math.round(height * .055));
  for (let y = 0; y < height; y++) {
    const vertical = y / height;
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!pixels[i + 3]) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const red = Math.min(r - g, r - b);

      const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1);
      const redNearby = (cloth[y1 * stride + x1] - cloth[y1 * stride + x0] - cloth[y0 * stride + x1] + cloth[y0 * stride + x0])
        / ((x1 - x0) * (y1 - y0));
      const nextToCoat = ramp(.06, .25, redNearby);
      const fabric = Math.max(ramp(49, 68, red), ramp(31, 49, red) * ramp(.12, .44, redNearby))
        * (1 - ramp(105, 143, g)) * (1 - ramp(16, 36, g - b));
      // 남청색의 음영을 살리고 밝은 주름은 채도가 낮은 청회색으로 이어지게 한다.
      const shade = r - redMidpoint;
      const light = bronze ? Math.max(0, shade) : 0;
      const dark = bronze ? Math.min(0, shade) : 0;
      const clothR = coatRed + (bronze ? light * .88 + dark * .40 : shade * .85);
      const clothG = coatGreen + (bronze ? light * .80 + dark * .52 : shade * .52);
      const clothB = coatBlue + (bronze ? light * .68 + dark * .65 : shade * .59);
      if (!bronze) {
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

      pixels[i] = r + (clothR - r) * fabric + 36 * alloy - 30 * leather;
      pixels[i + 1] = g + (clothG - g) * fabric + 8 * alloy - 25 * leather;
      pixels[i + 2] = b + (clothB - b) * fabric - 44 * alloy - 16 * leather;
    }
  }
  if (plate && clothMask) reinforcePlates(pixels, plate, clothMask, width, height);
}
