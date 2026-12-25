"""순례 협곡(pilgrim-gorge)의 임시 바닥을 맵 크기 그대로 만든다 (전용 원화가 오면 이 도구는 지운다).

동쪽 고갯길 원화의 풀밭과 모래땅에서 조각을 떼어 흩어 깔고(ground_patches.scatter), 순례 수레가 다니는 길은
백합 순례길 원화의 흙길 결로 그린다. 길과 빈터의 자리는 src/world/pilgrimGorge.ts의 좌표와 맞춘다.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from ground_patches import scatter

MAPS = Path(__file__).resolve().parents[1] / 'src/assets/maps'
TARGET = MAPS / 'pilgrim-gorge'
SIZE = (3432, 2600)
TILE = 1144

# 동쪽 고갯길 원화(4800×3200)에서 길을 뺀 풀밭과 모래 빈터
GRASS = [(3650, 1500, 4780, 3180), (0, 0, 2600, 480), (0, 2650, 2400, 3180)]
SAND = [(800, 600, 2700, 1650)]

LOWER_ROAD = [(-40, 2110), (500, 2080), (900, 1960), (1400, 1900), (1800, 2050), (2250, 2120), (2600, 1960), (2860, 1720), (2860, 1500)]
UPPER_ROAD = [(2860, 1290), (2820, 1080), (2640, 900), (2250, 820), (1800, 790), (1350, 770), (700, 700), (-40, 640)]
LADDER_PATHS = [[(420, 1530), (400, 1800), (470, 2080)], [(420, 1290), (470, 1000), (620, 710)]]
CLEARINGS = [(1350, 770, 700, 370), (2540, 680, 330, 190), (2820, 1700, 250, 150), (330, 2110, 230, 140)]
UPPER_EDGE = 1262
TOP_EDGE = 262


def spline(points, steps=40):
    """꼭짓점을 부드럽게 지나는 곡선 (Catmull-Rom)"""
    pts = [points[0], *points, points[-1]]
    out = []
    for p0, p1, p2, p3 in zip(pts, pts[1:], pts[2:], pts[3:]):
        for i in range(steps):
            t = i / steps
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                             for a, b, c, d in zip(p0, p1, p2, p3)))
    return [*out, points[-1]]


def stroke_mask(rng):
    mask = Image.new('L', SIZE)
    draw = ImageDraw.Draw(mask)
    for points, width in [(LOWER_ROAD, 150), (UPPER_ROAD, 150), *((path, 76) for path in LADDER_PATHS)]:
        for x, y in spline(points):
            r = width / 2 * rng.uniform(0.86, 1.08)
            draw.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.8), fill=255)
    return mask.filter(ImageFilter.GaussianBlur(20))


def clearing_mask(rng):
    mask = Image.new('L', SIZE)
    draw = ImageDraw.Draw(mask)
    for cx, cy, rx, ry in CLEARINGS:
        turn = np.linspace(0, 2 * np.pi, 48, endpoint=False)
        wobble = 1 + 0.10 * np.sin(turn * 3 + rng.uniform(0, 6)) + 0.06 * np.sin(turn * 5 + rng.uniform(0, 6))
        draw.polygon([(cx + rx * k * np.cos(t), cy + ry * k * np.sin(t)) for t, k in zip(turn, wobble)], fill=215)
    return mask.filter(ImageFilter.GaussianBlur(60))


def rock_shade():
    """절벽 띠 아래와 위 절벽 밑의 그늘. 절벽 그림이 덮는 자리는 어두운 바위색이다."""
    shade = np.ones((SIZE[1], SIZE[0]), np.float32)
    rows = np.arange(SIZE[1])
    for top, bottom in [(0, TOP_EDGE - 20), (UPPER_EDGE + 8, 1505)]:
        shade[top:bottom] = 0.42
    for foot in (TOP_EDGE - 20, 1505):
        near = np.clip((rows - foot) / 130, 0, 1)
        falloff = np.where(rows >= foot, 0.62 + 0.38 * near, 1)
        shade *= falloff[:, None]
    return shade


def main():
    rng = np.random.default_rng(91)
    with Image.open(MAPS / 'east-pass/ground.png') as source:
        source = source.convert('RGB')
        grass = scatter(source, GRASS, SIZE, patch=380, step=170, seed=91)
        sand = scatter(source, SAND, SIZE, patch=380, step=170, seed=92)
    grass = np.asarray(grass, np.float32) * (1.02, 0.93, 0.86)
    sand = np.asarray(sand, np.float32)
    road = sand * (1.16, 1.12, 1.06) + 8
    clear = np.asarray(clearing_mask(rng), np.float32)[..., None] / 255
    path = np.asarray(stroke_mask(rng), np.float32)[..., None] / 255
    ground = grass * (1 - clear) + sand * (0.98, 0.92, 0.86) * clear
    ground = ground * (1 - path) + road * path
    ground *= rock_shade()[..., None]
    image = Image.fromarray(np.clip(ground, 0, 255).astype(np.uint8))

    tiles = []
    for y in range(0, SIZE[1], TILE):
        for x in range(0, SIZE[0], TILE):
            right, bottom = min(x + TILE, SIZE[0]), min(y + TILE, SIZE[1])
            file = f'ground-{len(tiles)}.webp'
            image.crop((x, y, right, bottom)).save(TARGET / file, quality=88, method=6)
            tiles.append(dict(file=file, x=x, y=y, width=right - x, height=bottom - y))
    (TARGET / 'ground.json').write_text(json.dumps(dict(sourceWidth=SIZE[0], sourceHeight=SIZE[1], tiles=tiles), indent=2) + '\n')
    return image


if __name__ == '__main__':
    main()
