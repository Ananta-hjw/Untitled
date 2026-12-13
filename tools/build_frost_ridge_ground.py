"""Lay out the southeast pass texture at Frost Ridge's native world size."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from build_map_art import encode_ground_tiles
from ground_patches import scatter

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
SIZE = (3432, 2288)
SOURCE = ASSETS / 'chapter4/southeast-pass/ground.png'
TARGET = ASSETS / 'maps/frost-ridge-road/ground.png'


# 원화에서 길·빈터·어두운 가장자리를 뺀 풀밭과 흙 빈터 (원화 픽셀 좌표)
GRASS = [(260, 20, 1496, 280), (1000, 30, 1496, 500), (40, 440, 330, 990), (40, 760, 1496, 990)]
DIRT = [(420, 400, 880, 680)]


def surface(source, regions, seed, low, mid, high):
    """원화 조각을 무작위로 흩어 맵 전체를 덮고(거울 반복 무늬 없이) 눈·흙 빛으로 물들인다."""
    patches = scatter(source, regions, SIZE, patch=256, step=100, seed=seed)
    return ImageOps.colorize(ImageOps.grayscale(patches), low, high, mid,
                             blackpoint=25, midpoint=120, whitepoint=225)


def main():
    with Image.open(SOURCE) as source:
        snow = surface(source, GRASS, 41, '#606b6b', '#a8b3b6', '#e3e6df')
        dirt = surface(source, DIRT, 42, '#696455', '#a99d88', '#d1c3a8')

    mask = Image.new('L', SIZE)
    draw = ImageDraw.Draw(mask)
    # Entry, overturned cart, duel clearing, food cart, camp exit.
    centerline = [(-120, 420), (260, 420), (760, 600), (1500, 775),
                  (1560, 1170), (2170, 1475), (2620, 1560),
                  (3000, 1310), (3200, 1610), (3260, 1950), (3510, 2030)]
    draw.line(centerline, fill=230, width=198, joint='curve')
    for x, y, rx, ry in [(1500, 1150, 465, 275), (2630, 1510, 345, 210)]:
        draw.ellipse((x-rx, y-ry, x+rx, y+ry), fill=190)
    ground = Image.composite(dirt, snow, mask.filter(ImageFilter.GaussianBlur(70)))
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    ground.save(TARGET)
    TARGET.with_suffix('.json').write_text(json.dumps(encode_ground_tiles(TARGET), indent=2) + '\n')


if __name__ == '__main__':
    main()
