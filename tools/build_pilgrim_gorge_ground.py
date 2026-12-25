"""순례 협곡의 전용 지면 원화를 3432×2600 맵에 1:1로 조합한다.

원화의 3×2 칸에서 지면 조각을 떼어 깔고, 길·비탈·빈터 위치는 world/pilgrimGorge.ts와 맞춘다.
절벽, 다리, 조사 바위 등 별도로 배치할 소품은 바닥에 합치지 않는다.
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
    with Image.open(TARGET / 'terrain-source.png') as source:
        cell_w, cell_h = source.width // 3, source.height // 2

        def material(cells, seed):
            regions = []
            for col, row in cells:
                x, y = col * cell_w, row * cell_h
                regions.append((x + 8, y + 8, x + cell_w - 8, y + cell_h - 8))
            return np.asarray(scatter(source, regions, SIZE, patch=300, step=146, seed=seed), dtype=np.float32)

        grass = material([(0, 0), (0, 1)], 91)
        sand = material([(1, 0), (2, 1)], 92)
        road = material([(1, 1)], 93)
        stone = material([(2, 0)], 94)

    clear = np.asarray(clearing_mask(rng), np.float32)[..., None] / 255
    path = np.asarray(stroke_mask(rng), np.float32)[..., None] / 255
    ground = grass * (1 - clear) + sand * clear
    ground = ground * (1 - path) + road * path
    shade = rock_shade()[..., None]
    stone_blend = np.clip((0.65 - shade) * 4, 0, 1)
    ground = (ground * (1 - stone_blend) + stone * stone_blend) * shade
    image = Image.fromarray(np.clip(ground, 0, 255).astype(np.uint8))

    tiles = []
    for y in range(0, SIZE[1], TILE):
        for x in range(0, SIZE[0], TILE):
            right, bottom = min(x + TILE, SIZE[0]), min(y + TILE, SIZE[1])
            file = f'ground-{len(tiles)}.webp'
            image.crop((x, y, right, bottom)).save(TARGET / file, quality=90, method=6)
            tiles.append(dict(file=file, x=x, y=y, width=right - x, height=bottom - y))
    (TARGET / 'ground.json').write_text(json.dumps(dict(sourceWidth=SIZE[0], sourceHeight=SIZE[1], tiles=tiles), indent=2) + '\n')
    return image


if __name__ == '__main__':
    main()
