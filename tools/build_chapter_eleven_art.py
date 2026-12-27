"""그라벤과 고원 벽 밑 길의 전용 원화에서 확대 없이 실제 월드 크기의 바닥 타일을 만든다.

길과 빈터는 world/plateauFoot.ts와 world/graben.ts의 배치에 맞춘다. 성벽과 성문은 별도 스프라이트다.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_pilgrim_gorge_ground import TILE, spline
from ground_patches import scatter

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
MAPS = ASSETS / 'maps'
PLATEAU, GRABEN = MAPS / 'plateau-foot', MAPS / 'graben'
PLATEAU_SIZE = (3432, 2288)
GRABEN_SIZE = (2288, 2288)
CLIFF_FOOT = 470

def soft(size, blur, paint):
    mask = Image.new('L', size)
    paint(ImageDraw.Draw(mask))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255


def road(points, width, rng):
    def paint(draw):
        for x, y in spline(points):
            r = width / 2 * rng.uniform(0.86, 1.08)
            draw.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.8), fill=255)
    return paint


def ovals(spots, fill=215):
    def paint(draw):
        for x, y, rx, ry in spots:
            draw.ellipse((x - rx, y - ry, x + rx, y + ry), fill=fill)
    return paint


def mix(base, over, mask):
    return base * (1 - mask) + over * mask


def save_tiles(ground, folder):
    image = Image.fromarray(np.clip(ground, 0, 255).astype(np.uint8))
    tiles = []
    for y in range(0, image.height, TILE):
        for x in range(0, image.width, TILE):
            right, bottom = min(x + TILE, image.width), min(y + TILE, image.height)
            file = f'ground-{len(tiles)}.webp'
            image.crop((x, y, right, bottom)).save(folder / file, quality=90, method=6)
            tiles.append(dict(file=file, x=x, y=y, width=right - x, height=bottom - y))
    (folder / 'ground.json').write_text(json.dumps(dict(sourceWidth=image.width, sourceHeight=image.height, tiles=tiles), indent=2) + '\n')


def plateau_ground():
    rng, size = np.random.default_rng(111), PLATEAU_SIZE
    with Image.open(PLATEAU / 'ground-source.png') as art:
        # 원화에서 자른 자갈과 길 조각을 원래 픽셀 크기로만 배치한다.
        gravel = np.asarray(scatter(art, [(100, 766, 1450, 1005)], size, patch=225, step=116, seed=111), np.float32)
        way = np.asarray(scatter(art, [(0, 469, 1410, 638)], size, patch=160, step=82, seed=114), np.float32)
    route = soft(size, 32, road([(-40, 1350), (500, 1330), (900, 1230), (1400, 1290), (1900, 1380), (2400, 1330), (2900, 1340), (3480, 1350)], 173, rng))
    trail = soft(size, 26, road([(900, 1230), (840, 960), (860, 640)], 80, rng))
    clearings = soft(size, 74, ovals([(1330, 1010, 320, 175), (2300, 830, 380, 250), (2380, 1610, 645, 335)], 182))
    ground = mix(gravel, way, np.maximum(np.maximum(route, trail), clearings))
    rows = np.arange(size[1])
    shade = np.where(rows < CLIFF_FOOT, 0.4, 0.59 + 0.41 * np.clip((rows - CLIFF_FOOT) / 260, 0, 1))
    save_tiles(ground * shade[:, None, None], PLATEAU)


def graben_ground():
    rng, size = np.random.default_rng(121), GRABEN_SIZE
    with Image.open(GRABEN / 'ground-source.png') as art:
        # 위 절반은 광장의 판석, 아래 절반은 성문 밖 흙과 자갈이다.
        # 조각의 원본 픽셀을 그대로 써서 포석과 자갈의 크기를 유지한다.
        width, height = art.size
        paving = (32, 32, width - 32, height // 2 - 55)
        gravel = (32, height // 2 + 55, width - 32, height - 32)
        inside = np.asarray(scatter(art, [paving], size, patch=420, step=180, seed=121), np.float32)
        outside = np.asarray(scatter(art, [gravel], size, patch=300, step=138, seed=122), np.float32)

    road_mask = soft(size, 34, road([(-40, 1800), (400, 1790), (800, 1700),
                                     (1100, 1520), (1144, 1200)], 185, rng))
    outside = mix(outside, outside * np.array([1.12, 1.08, 1.02], np.float32), road_mask)
    rows = np.arange(size[1])
    split = np.clip((rows - 1170) / 60, 0, 1)[:, None, None]
    ground = mix(inside, outside, split)
    shade = np.where(rows >= 1240, 0.70 + 0.30 * np.clip((rows - 1240) / 150, 0, 1), 1)
    save_tiles(ground * shade[:, None, None], GRABEN)


def main(only=()):
    """plateau, graben 가운데 다시 만들 맵을 고른다. 비우면 둘 다 다시 만든다."""
    for name, build in {'plateau': plateau_ground, 'graben': graben_ground}.items():
        if not only or name in only:
            build()


if __name__ == '__main__':
    main(sys.argv[1:])
