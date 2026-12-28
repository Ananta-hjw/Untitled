"""13장 바위 협곡, 옛 갱도, 숨은 굴의 바닥을 고원과 순례 협곡의 원화에서 확대 없이 조합한다.

길과 빈터는 world/stoneGorge.ts, 굴의 걷는 넓이는 world/oldMine.ts(MINE_FLOOR)와 world/hiddenCaves.ts(CAVE_FLOOR)에 맞춘다.
굴 밖은 어두운 바위이고, 걷는 넓이의 위쪽 가장자리에는 바위벽이 선다.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_chapter_eleven_art import MAPS, mix, ovals, road, save_tiles, soft
from ground_patches import scatter

PLATEAU = MAPS / 'plateau-foot/ground-source.png'
GORGE = MAPS / 'pilgrim-gorge/terrain-source.png'
GRAVEL, WAY = [(100, 766, 1450, 1005)], [(0, 469, 1410, 638)]
CLIFF = [(60, 20, 1500, 270)]
SLATE, ASH = [(1034, 10, 1526, 502)], [(1034, 522, 1526, 1014)]

MINE_FLOOR = [(140, 610), (280, 540), (310, 330), (400, 250), (560, 250), (640, 330), (650, 530), (820, 580), (980, 500), (1180, 500),
              (1330, 580), (1480, 500), (1680, 500), (1820, 580), (1950, 470), (2130, 450), (2250, 560), (2290, 720), (2230, 880), (2100, 960),
              (1950, 940), (1820, 860), (1680, 940), (1480, 940), (1330, 860), (1180, 940), (980, 940), (820, 860), (650, 940), (420, 930), (240, 880), (140, 790)]
CAVE_FLOOR = [(640, 990), (600, 880), (380, 830), (210, 690), (170, 520), (260, 350), (470, 240), (750, 200), (1030, 240), (1240, 350),
              (1330, 520), (1290, 690), (1120, 830), (900, 880), (860, 990)]


def patches(path, regions, size, patch, step, seed):
    with Image.open(path) as art:
        return np.asarray(scatter(art, regions, size, patch=patch, step=step, seed=seed), np.float32)


def folder(name):
    target = MAPS / name
    target.mkdir(exist_ok=True)
    return target


def gorge_ground():
    size, rng = (3432, 2288), np.random.default_rng(131)
    ground = patches(PLATEAU, GRAVEL, size, 225, 116, 131)
    way = patches(PLATEAU, WAY, size, 160, 82, 132)
    slate = patches(GORGE, SLATE, size, 300, 150, 133) * np.array([1.28, 1.36, 1.5], np.float32)
    # 돌을 떠 낸 자리와 무너진 갱도 앞은 부서진 돌이 깔려 있다.
    broken = soft(size, 70, ovals([(1720, 640, 560, 210), (940, 1290, 430, 280), (2420, 1450, 520, 260)], 190))
    route = soft(size, 32, road([(-40, 1750), (420, 1740), (900, 1660), (1350, 1580), (1750, 1330), (1760, 1000), (1690, 700)], 165, rng))
    branches = [
        soft(size, 26, road([(700, 1690), (560, 1300), (640, 940), (700, 600)], 92, rng)),
        soft(size, 28, road([(1500, 1500), (1950, 1560), (2380, 1590), (2900, 1500)], 130, rng)),
    ]
    ground = mix(mix(ground, slate, broken * 0.8), way, np.maximum.reduce([route, *branches]) * 0.9)
    rows = np.arange(size[1])
    shade = np.where(rows < 470, 0.4, 0.62 + 0.38 * np.clip((rows - 470) / 240, 0, 1))
    save_tiles(ground * shade[:, None, None] * np.array([0.97, 0.99, 1.03], np.float32), folder('stone-gorge'))


def cavern(name, size, floor, seed):
    """어두운 바위 속에 걷는 넓이만 밝게 판 굴"""
    def cut(points, blur, grow=0):
        mask = Image.new('L', size)
        ImageDraw.Draw(mask).polygon(points, fill=255)
        if grow:
            mask = mask.filter(ImageFilter.MaxFilter(grow * 2 + 1))
        return np.asarray(mask.filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255
    dirt = patches(GORGE, ASH, size, 300, 150, seed) * np.array([0.9, 0.88, 0.88], np.float32)
    face = patches(PLATEAU, CLIFF, size, 230, 120, seed + 1)
    # 벽은 걷는 넓이를 위로 밀어 올린 만큼 드러난다. 아래로 갈수록 어둡다.
    wall = cut([(x, y - 96) for x, y in floor], 7, 12)
    inside = cut(floor, 9, 9)
    near = np.asarray(Image.fromarray((inside[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(70)), np.float32)[..., None] / 255
    ground = np.clip(face * 0.13, 0, 255)
    ground = mix(ground, face * np.array([0.42, 0.44, 0.5], np.float32), wall)
    ground = mix(ground, dirt * (0.5 + 0.62 * np.clip((near - 0.45) / 0.5, 0, 1)), inside)
    save_tiles(ground, folder(name))


BUILDS = {
    'gorge': gorge_ground,
    'mine': lambda: cavern('old-mine', (2432, 1300), MINE_FLOOR, 141),
    'cave': lambda: cavern('hidden-cave', (1500, 1100), CAVE_FLOOR, 151),
}

if __name__ == '__main__':
    for key, build in BUILDS.items():
        if not sys.argv[1:] or key in sys.argv[1:]:
            build()
