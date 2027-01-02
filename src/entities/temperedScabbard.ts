/** 뒷면 원화에서 머리나 옷에 가리지 않은 칼집의 중심선. 각 프레임을 180×170에 맞춰 잰 좌표다. */
type Segment = readonly [number, number, number, number];
const BACK_SHEATHS: Readonly<Record<string, Segment>> = {
  'attack-back6-0': [56, 108, 31, 127],
  'attack-back6-1': [72, 100, 35, 124],
  'attack-back6-2': [52, 99, 28, 124],
  'attack-back6-3': [105, 119, 72, 135],
  'attack-back6-4': [115, 104, 109, 129],
  'attack-back6-5': [132, 98, 116, 126],
  'attack2-back6-0': [115, 93, 102, 126],
  'attack2-back6-1': [130, 94, 114, 128],
  'attack2-back6-2': [125, 92, 113, 117],
  'attack2-back6-3': [77, 85, 30, 124],
  'attack2-back6-4': [73, 83, 33, 123],
  'attack2-back6-5': [77, 82, 21, 124],
  'attack3-back6-0': [55, 106, 31, 125],
  'attack3-back6-1': [66, 96, 24, 125],
  'attack3-back6-2': [99, 108, 68, 131],
  'attack3-back6-3': [92, 96, 42, 127],
  'attack3-back6-4': [76, 91, 28, 127],
  'attack3-back6-5': [56, 107, 32, 126],
  'guard-baked-back': [95, 86, 41, 129],
  'guard-charge-back': [98, 86, 45, 129],
  'parry-deflect-back-1': [69, 105, 39, 130],
  'parry-deflect-back-2': [111, 72, 70, 129],
  'parry-deflect-back-3': [120, 72, 47, 126],
  'dodge-up-0': [56, 114, 22, 146],
  'dodge-up-1': [48, 107, 19, 141],
  'dodge-up-2': [52, 110, 20, 144],
  'dodge-up-3': [56, 111, 22, 146],
  'run-up-0': [63, 116, 35, 139],
  'run-up-1': [81, 105, 50, 130],
  'run-up-2': [71, 105, 36, 130],
  'run-up-3': [62, 113, 32, 141],
  'run-up-4': [86, 101, 47, 128],
  'run-up-5': [74, 99, 32, 131],
};

export function paintScabbard(pixels: Uint8ClampedArray, width: number, height: number, frame: string,
  weapon: 'tempered-sword' | 'radiant-sword', source = pixels): void {
  const segment = BACK_SHEATHS[frame];
  if (!segment) return;
  const [x0, y0, x1, y1] = segment;
  const dx = x1 - x0, dy = y1 - y0, length = Math.hypot(dx, dy);
  const scaleX = width / 180, scaleY = height / 170;
  const radiant = weapon === 'radiant-sword';
  for (let y = Math.max(0, Math.floor((Math.min(y0, y1) - 9) * scaleY)); y < Math.min(height, (Math.max(y0, y1) + 9) * scaleY); y++) {
    for (let x = Math.max(0, Math.floor((Math.min(x0, x1) - 9) * scaleX)); x < Math.min(width, (Math.max(x0, x1) + 9) * scaleX); x++) {
      const px = x / scaleX - x0, py = y / scaleY - y0;
      const t = (px * dx + py * dy) / (length * length);
      const across = Math.abs(px * dy - py * dx) / length;
      const edge = Math.max(0, Math.min(1, (6.9 - across) / 2.4, (t + .04) * 20, (1.05 - t) * 20));
      const i = (y * width + x) * 4;
      const r = source[i], g = source[i + 1], b = source[i + 2];
      // 칼집에 닿은 머리·붉은 코트의 명암 경계는 유지한다.
      if (edge === 0 || pixels[i + 3] < 150 || r - g > 31 || (g - r > 12 && g - b > 6)) continue;
      const lum = r * .30 + g * .52 + b * .18;
      const fitting = lum > 107;
      const blue = radiant ? (fitting ? lum * .90 + 23 : lum + 28) : (fitting ? lum * 1.09 : lum * .97 + 19);
      const green = radiant ? (fitting ? lum * 1.05 + 29 : lum * .77 + 15) : (fitting ? lum * 1.03 : lum * 1.01 + 13);
      const red = radiant ? (fitting ? lum * 1.19 + 25 : lum * .59 + 4) : (fitting ? lum * .92 : lum * .52);
      pixels[i] += (red - pixels[i]) * edge;
      pixels[i + 1] += (green - pixels[i + 1]) * edge;
      pixels[i + 2] += (blue - pixels[i + 2]) * edge;
    }
  }
}
