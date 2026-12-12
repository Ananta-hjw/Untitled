"""Lay out the southeast pass texture at Frost Ridge's native world size."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from build_map_art import encode_ground_tiles

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
SIZE = (3432, 2288)
SOURCE = ASSETS / 'chapter4/southeast-pass/ground.png'
TARGET = ASSETS / 'maps/frost-ridge-road/ground.png'


def surface(patch, low, mid, high):
    tinted = ImageOps.colorize(ImageOps.grayscale(patch), low, high, mid,
                               blackpoint=25, midpoint=120, whitepoint=225)
    image = Image.new('RGB', SIZE)
    w, h = tinted.size
    mirror = ImageOps.mirror(tinted)
    for y in range(0, SIZE[1], h):
        for x in range(0, SIZE[0], w):
            tile = mirror if x // w % 2 else tinted
            if y // h % 2:
                tile = ImageOps.flip(tile)
            image.paste(tile, (x, y))
    return image


def main():
    with Image.open(SOURCE) as source:
        snow = surface(source.crop((45, 25, 1510, 225)), '#606b6b', '#a8b3b6', '#e3e6df')
        dirt = surface(source.crop((696, 424, 975, 568)), '#696455', '#a99d88', '#d1c3a8')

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
