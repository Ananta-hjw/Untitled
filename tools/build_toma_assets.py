"""Measure Toma's sprites and export the WebP textures used in the game."""
import json
from statistics import median

from PIL import Image

from build_npc_frames import ASSETS, SHEETS, build

ROOT = ASSETS / 'chapter4/main2/characters/toma'


def bounds(alpha):
    return alpha.point(lambda value: 255 if value >= 128 else 0).getbbox()


def save(image, name, size=None):
    if size:
        image.thumbnail(size, Image.Resampling.LANCZOS)
    image.save(ROOT / name, quality=88, method=6)


def main():
    build('toma', ROOT.parent)
    for sheet in SHEETS:
        with Image.open(ROOT / sheet) as image:
            save(image, sheet.replace('.png', '-60.webp'), (752, 752))
    with Image.open(ROOT / 'sd_idle.png') as image:
        trimmed = image.crop(bounds(image.getchannel('A')))
        save(trimmed, 'sd_idle-256.webp', (256, 256))
        (ROOT / 'sd_idle.json').write_text(json.dumps({
            'width': trimmed.width, 'height': trimmed.height, 'originX': .5, 'originY': 1,
        }) + '\n')
    with Image.open(ROOT / 'dialogue.png') as image:
        save(image, 'dialogue-768.webp', (512, 768))
    with Image.open(ROOT / 'pull-cart.png') as image:
        cell = image.height
        assert image.width == 3 * cell
        frames, heights = [], []
        for index in range(3):
            x = cell * index
            alpha = image.getchannel('A').crop((x, 0, x + cell, cell))
            _, top, _, foot = bounds(alpha)
            face = bounds(alpha.crop((0, top, cell, top + (foot - top) // 4)))
            frames.append(dict(name=f'pull-{index}', x=x, y=0, w=cell, h=cell,
                               originX=(face[0] + face[2]) / (2 * cell), originY=foot / cell))
            heights.append(foot - top)
        save(image, 'pull-cart.webp')
        (ROOT / 'pull-cart-frames.json').write_text(json.dumps({
            'frames': frames, 'bodyHeight': median(heights),
        }, indent=2) + '\n')


if __name__ == '__main__':
    main()
