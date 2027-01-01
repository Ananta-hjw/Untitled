"""16장 마른 물골의 바닥을 전용 원화(maps/dry-gully/ground.webp)의 질감에서 확대 없이 조합한다.

원화는 좁은 골 한 장이라 그대로 늘리면 흐려진다. 모래 바닥과 바위벽의 질감만 떼어 와, 걷는 넓이에 맞춰 다시 짠다.
걷는 넓이는 world/dryGully.ts의 GULLY_FLOOR와 같은 점을 쓴다.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_chapter_eleven_art import MAPS, mix, ovals, road, save_tiles, soft
from build_chapter_thirteen_ground import folder, patches

SOURCE = MAPS / 'dry-gully/ground.webp'
# 원화에서 바닥과 벽이 섞이지 않은 칸
SAND = [(330, 560, 690, 850), (380, 230, 700, 520), (330, 1160, 700, 1500)]
ROCK = [(790, 500, 1024, 780), (0, 30, 420, 240), (560, 0, 1024, 215), (790, 1060, 1024, 1330)]
MOSSY = [(200, 250, 420, 480), (560, 620, 790, 880), (180, 980, 400, 1200)]

SIZE = (2400, 3400)
GULLY_FLOOR = [(420, 3320), (380, 2960), (560, 2600), (780, 2360), (760, 2060), (600, 1800), (560, 1500), (620, 1300), (620, 700), (780, 560),
               (1980, 560), (2070, 720), (2060, 1180), (1800, 1360), (1480, 1470), (1360, 1640), (1460, 1850), (1590, 2150), (1540, 2480), (1300, 2760),
               (1060, 2940), (900, 3120), (880, 3320)]


def cut(points, blur, grow=0):
    mask = Image.new('L', SIZE)
    pen = ImageDraw.Draw(mask)
    pen.polygon(points, fill=255)
    if grow:
        pen.line([*points, points[0]], fill=255, width=grow * 2, joint='curve')
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255


def gully_ground():
    rng = np.random.default_rng(161)
    sand = patches(SOURCE, SAND, SIZE, 230, 118, 161)
    mossy = patches(SOURCE, MOSSY, SIZE, 190, 98, 162)
    rock = patches(SOURCE, ROCK, SIZE, 205, 104, 163)
    # 물이 흐르던 자리는 고운 모래이고, 가장자리와 비탈 위에는 이끼 낀 자갈이 남았다.
    bed = soft(SIZE, 34, road([(640, 3400), (650, 3050), (850, 2700), (1130, 2420), (1130, 2130), (980, 1810), (940, 1540), (1120, 1330), (1360, 1050), (1500, 760), (1680, 600)], 330, rng))
    stones = soft(SIZE, 70, ovals([(1340, 900, 760, 380), (1480, 2300, 160, 420), (700, 1500, 160, 300), (700, 2700, 220, 260)], 190))
    # 벽은 걷는 넓이를 위로 밀어 올린 만큼 밝게 드러나고, 멀어질수록 그늘진다.
    inside = cut(GULLY_FLOOR, 16, 10)
    wall = cut([(x, y - 170) for x, y in GULLY_FLOOR], 26, 30)
    reach = cut(GULLY_FLOOR, 150, 60)
    near = np.asarray(Image.fromarray((inside[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60)), np.float32)[..., None] / 255
    rim = np.clip((0.92 - near) / 0.3, 0, 1)
    ground = mix(sand, mossy, np.clip(np.maximum(stones * 0.9 + 0.35 - bed, rim), 0, 0.92)) * 0.94
    shade = 0.42 + 0.3 * reach + 0.2 * wall
    ground = mix(rock * shade * np.array([0.97, 0.99, 1.04], np.float32), ground * (0.74 + 0.26 * np.clip((near - 0.45) / 0.45, 0, 1)), inside)
    save_tiles(ground, folder('dry-gully'))


if __name__ == '__main__':
    gully_ground()
