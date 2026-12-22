"""검이 함께 그려진 시트에서 칼날의 하얀 부분이 배경과 함께 지워져 난 구멍을 메운다.

칼날 판정 좌표(blade) 둘레에서 바깥 배경과 이어지지 않은 투명 픽셀만 밝은 쇠빛으로 채운다.
몇 번 돌려도 결과가 같다. 새 시트를 넣은 뒤 `python3 tools/fix_blade_holes.py`로 돌린다.
"""
import json
import math
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / 'src/assets/hero/academy'
SHEETS = [('guard/guard-baked-frames.json', 'guard/guard-baked.webp'), ('iaido/frames.json', 'iaido/iaido.webp')]
BLADE_RADIUS = 11  # 칼날 중심선에서 메울 거리(px)
STEEL = np.array([236, 239, 245], float)


def blade_holes(alpha, blade):
    """바깥과 이어지지 않은, 칼날 위의 (반)투명 픽셀."""
    h, w = alpha.shape
    outside = np.zeros((h, w), bool)
    queue = deque((i, j) for i in range(h) for j in range(w) if (i in (0, h - 1) or j in (0, w - 1)) and alpha[i, j] < 60)
    for i, j in queue:
        outside[i, j] = True
    while queue:
        i, j = queue.popleft()
        for u, v in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if 0 <= u < h and 0 <= v < w and not outside[u, v] and alpha[u, v] < 60:
                outside[u, v] = True
                queue.append((u, v))
    # 바깥에 닿은 외곽선의 부드러운 가장자리는 건드리지 않는다.
    edge = outside.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            edge |= np.roll(np.roll(outside, di, 0), dj, 1)
    bx, by = blade['base']['x'], blade['base']['y']
    dx, dy = blade['tip']['x'] - bx, blade['tip']['y'] - by
    length = math.hypot(dx, dy)
    ys, xs = np.mgrid[0:h, 0:w]
    along = ((xs - bx) * dx + (ys - by) * dy) / length ** 2
    across = abs((xs - bx) * dy - (ys - by) * dx) / length
    return (alpha < 250) & ~edge & (across <= BLADE_RADIUS) & (along > -0.02) & (along < 1.1)


def main():
    for meta, sheet in SHEETS:
        pixels = np.array(Image.open(ROOT / sheet).convert('RGBA'))
        filled = 0
        for f in json.loads((ROOT / meta).read_text())['frames']:
            if not f.get('blade'):
                continue
            cell = pixels[f['y']:f['y'] + f['h'], f['x']:f['x'] + f['w']]
            mask = blade_holes(cell[..., 3].astype(int), f['blade'])
            a = cell[..., 3:4][mask] / 255.0
            cell[..., :3][mask] = np.round(cell[..., :3][mask] * a + STEEL * (1 - a)).astype(np.uint8)
            cell[..., 3][mask] = 255
            filled += int(mask.sum())
        print(sheet, '메운 픽셀', filled)
        if filled:
            Image.fromarray(pixels).save(ROOT / sheet, quality=92, alpha_quality=100, method=6)


if __name__ == '__main__':
    main()
