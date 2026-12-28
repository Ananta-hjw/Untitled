"""원화의 흙과 석재를 1:1 픽셀로 이어 종탑 거리와 야영지 바닥을 만든다."""
import sys

import numpy as np
from PIL import Image

from build_chapter_eleven_art import MAPS, mix, ovals, road, save_tiles, soft
from ground_patches import scatter


def street_ground():
    folder = MAPS / 'graben-street'
    size = (2288, 2288)
    with Image.open(folder / 'ground-source.png') as art:
        street = np.asarray(art.convert('RGB'), np.float32)
        height, width = street.shape[:2]
        # 분수가 놓이는 중앙 타원과 길을 원화와 같은 픽셀 밀도로 배치한다.
        x, y = 1144 - width // 2, 1220 - height // 2
        margins = np.asarray(scatter(art, [(105, 65, 305, 210), (961, 65, 1158, 212)],
                                     size, patch=128, step=72, seed=72), np.float32)
        # 직선 구간을 원래 크기로 이어 붙여 남쪽 광장과 북쪽 종탑까지 연결한다.
        block = 277
        rows = np.arange(size[1]) - y
        top_walk = (-rows - 1) % (2 * block)
        bottom_walk = (rows - height) % (2 * block)
        top = np.minimum(top_walk, 2 * block - 1 - top_walk)
        bottom = height - 1 - np.minimum(bottom_walk, 2 * block - 1 - bottom_walk)
        indices = np.clip(np.where(rows < 0, top, np.where(rows >= height, bottom, rows)), 0, height - 1)
        edge = np.minimum(np.arange(width), np.arange(width)[::-1])
        mask = np.clip((edge - 4) / 68, 0, 1)[None, :, None]
        margins[:, x:x + width] = mix(margins[:, x:x + width], street[indices], mask)
    save_tiles(margins, folder)


def camp_ground():
    folder = MAPS / 'graben-camp'
    size, rng = (3432, 2288), np.random.default_rng(73)
    with Image.open(folder / 'ground-source.png') as art:
        grass = np.asarray(scatter(art, [(1020, 40, 1500, 780), (60, 40, 560, 375)],
                                   size, patch=200, step=113, seed=73), np.float32)
        dirt = np.asarray(scatter(art, [(425, 425, 790, 655)], size, patch=157, step=92, seed=74), np.float32)
    clearing = soft(size, 62, ovals([(1050, 1100, 650, 480), (1750, 1360, 420, 275), (2620, 1150, 265, 212)], 200))
    paths = [
        soft(size, 29, road([(-40, 1180), (280, 1170), (670, 1140), (1060, 1130), (1480, 1000), (2090, 880), (2640, 1120)], 136, rng)),
        soft(size, 23, road([(1080, 1030), (1320, 1180), (1320, 1410), (1210, 1890), (1180, 2320)], 97, rng)),
        soft(size, 25, road([(1500, 1000), (2040, 1180), (2040, 1420), (2300, 1780), (2510, 2320)], 112, rng)),
    ]
    save_tiles(mix(grass, dirt, np.maximum.reduce([clearing, *paths])), folder)


if __name__ == '__main__':
    for key, build in [('street', street_ground), ('camp', camp_ground)]:
        if not sys.argv[1:] or key in sys.argv[1:]:
            build()
