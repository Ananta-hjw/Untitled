"""16장 마른 물골의 바닥을 13장 채석장의 질감 원화에서 확대 없이 조합한다.

걷는 넓이는 world/dryGully.ts의 GULLY_FLOOR와 같은 점을 쓴다. 양옆은 어두운 바위벽이고, 가운데로 물이 말라붙은 자갈 바닥이 이어진다.
전용 원화가 오면 질감 원본만 바꾸면 된다.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_chapter_eleven_art import mix, ovals, road, save_tiles, soft
from build_chapter_thirteen_ground import CLIFF, DAMP, GRAVEL, MATERIALS, SLATE, WAY, folder, patches

SIZE = (2400, 3400)
GULLY_FLOOR = [(420, 3320), (380, 2960), (560, 2600), (780, 2360), (760, 2060), (600, 1800), (560, 1500), (620, 1300), (620, 700), (780, 560),
               (1980, 560), (2070, 720), (2060, 1180), (1800, 1360), (1480, 1470), (1360, 1640), (1460, 1850), (1590, 2150), (1540, 2480), (1300, 2760),
               (1060, 2940), (900, 3120), (880, 3320)]


def cut(points, blur, grow=0):
    mask = Image.new('L', SIZE)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    if grow:
        mask = mask.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255


def gully_ground():
    rng = np.random.default_rng(161)
    gravel = patches(MATERIALS, GRAVEL, SIZE, 225, 116, 161)
    way = patches(MATERIALS, WAY, SIZE, 160, 82, 162)
    damp = patches(MATERIALS, DAMP, SIZE, 250, 130, 163)
    slate = patches(MATERIALS, SLATE, SIZE, 276, 145, 164)
    face = patches(MATERIALS, CLIFF, SIZE, 250, 130, 165)
    # 물이 흐르던 자리: 굽이마다 넓어졌다 좁아지는 고운 바닥
    bed = soft(SIZE, 30, road([(640, 3400), (650, 3050), (850, 2700), (1130, 2420), (1130, 2130), (980, 1810), (940, 1540), (1120, 1330), (1360, 1050), (1500, 760), (1680, 600)], 250, rng))
    pools = soft(SIZE, 60, ovals([(1210, 2330, 220, 120), (820, 1470, 180, 95), (1340, 950, 420, 190)], 170))
    ground = mix(gravel, slate, soft(SIZE, 80, ovals([(1340, 900, 760, 380), (1480, 2300, 160, 420)], 190)) * 0.75)
    ground = mix(ground, way, bed * 0.85)
    ground = mix(ground, damp * np.array([1.12, 1.08, 1.02], np.float32), pools * 0.5)
    # 벽은 걷는 넓이를 위로 밀어 올린 만큼 드러난다.
    inside = cut(GULLY_FLOOR, 10, 10)
    wall = cut([(x, y - 170) for x, y in GULLY_FLOOR], 9, 16)
    near = np.asarray(Image.fromarray((inside[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60)), np.float32)[..., None] / 255
    base = mix(face * 0.2, face * np.array([0.52, 0.53, 0.58], np.float32), wall)
    ground = mix(base, ground * (0.58 + 0.42 * np.clip((near - 0.45) / 0.45, 0, 1)), inside)
    save_tiles(ground, folder('dry-gully'))


if __name__ == '__main__':
    gully_ground()
