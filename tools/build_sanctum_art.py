"""Assemble the painted Chapter 8 floor at native resolution using Pillow and numpy."""
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'src/assets/maps/north-ruins-sanctum'
SIZE = (3432, 3000)
TILE = 1144
VOID = (17, 20, 23)
# Source sheet order, from the top left: sanctum, lanterns, hub, weight, fire, stairs.
FLOORS = {'stairs': 5, 'hub': 2, 'weight': 3, 'fire': 4, 'lanterns': 1, 'sanctum': 0}
DOORWAYS = [
    (1616, 1160, 1816, 1200), (1616, 1740, 1816, 1780),
    (1616, 2540, 1816, 2580), (1616, 2920, 1816, 3000),
    (1090, 2080, 1140, 2280), (2290, 2080, 2340, 2280),
]


def rooms():
    text = (ROOT / 'src/world/northSanctum.ts').read_text()
    body = text[text.index('SANCTUM_ROOMS = {'):text.index('} as const satisfies')]
    pattern = r'(\w+): \{ left: (\d+), right: (\d+), top: (\d+), bottom: (\d+)'
    for name, left, right, top, bottom in re.findall(pattern, body):
        yield name, tuple(map(int, (left, top, right, bottom)))


def paint(canvas, box, texture):
    """Mirror the painted swatch at its edges and keep each texel at its original scale."""
    left, top, right, bottom = box
    height, width = texture.shape[:2]

    def mirror(coords, size):
        offset = coords % (2 * size)
        return np.minimum(offset, 2 * size - 1 - offset)

    rows = mirror(np.arange(top, bottom), height)
    columns = mirror(np.arange(left, right), width)
    canvas.paste(Image.fromarray(texture[rows[:, None], columns]), (left, top))


def ground():
    with Image.open(TARGET / 'terrain-source.png') as source:
        sheet = np.asarray(source.convert('RGB'))
    height, width = sheet.shape[:2]
    swatch_height, swatch_width = height // 2, width // 3
    swatches = []
    for index in range(6):
        row, col = divmod(index, 3)
        x, y = col * swatch_width, row * swatch_height
        swatches.append(sheet[y + 3:y + swatch_height - 3, x + 3:x + swatch_width - 3])

    canvas = Image.new('RGB', SIZE, VOID)
    mask = Image.new('L', SIZE)
    draw = ImageDraw.Draw(mask)
    boxes = [(box, FLOORS[name]) for name, box in rooms()]
    boxes.extend((box, FLOORS['hub']) for box in DOORWAYS)
    for (left, top, right, bottom), index in boxes:
        paint(canvas, (left, top, right, bottom), swatches[index])
        draw.rectangle((left, top, right - 1, bottom - 1), fill=255)

    small = mask.resize((SIZE[0] // 8, SIZE[1] // 8)).filter(ImageFilter.GaussianBlur(11))
    soft = np.asarray(small.resize(SIZE, Image.Resampling.BICUBIC), dtype=np.float32) / 255
    shade = (0.43 + 0.57 * np.clip((soft - 0.36) / 0.58, 0, 1))[..., None]
    inside = np.asarray(mask, dtype=np.float32)[..., None] / 255
    pixels = np.asarray(canvas, dtype=np.float32) * shade * inside + np.asarray(VOID) * (1 - inside)
    image = Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))

    tiles = []
    for y in range(0, SIZE[1], TILE):
        for x in range(0, SIZE[0], TILE):
            right, bottom = min(x + TILE, SIZE[0]), min(y + TILE, SIZE[1])
            file = f'ground-{len(tiles)}.webp'
            image.crop((x, y, right, bottom)).save(TARGET / file, quality=90, method=6)
            tiles.append(dict(file=file, x=x, y=y, width=right - x, height=bottom - y))
    manifest = dict(sourceWidth=SIZE[0], sourceHeight=SIZE[1], tiles=tiles)
    (TARGET / 'ground.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Sanctum ground: {SIZE[0]}×{SIZE[1]}, {len(tiles)} tiles')
    return image


if __name__ == '__main__':
    ground()
