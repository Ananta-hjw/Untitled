"""Encode runtime map backgrounds; preserve every source PNG and its composition.

Requires Pillow (pip install Pillow). Layout coordinates stay in source pixels.
"""
import argparse
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'src/assets'
SOURCES = [*(ROOT / 'village/rowen/interiors').glob('*.png'), ROOT / 'village/ground.png',
           ROOT / 'maps/south-field/overview.png', ROOT / 'maps/south-field/ground.png',
           ROOT / 'maps/reed-swamp/ground.png',
           *(ROOT / 'maps/willow-village/interiors/rooms').glob('*.png')]


TILED_MAPS = {
    'ferry-village': 1600, 'river-road': 1600, 'willow-village': 1600,
    'north-ruins-outer': 1144, 'pilgrim-road': 1144, 'pond-backwood': 1600, 'west-forest': 1600,
    'east-stream': 1600, 'frost-ridge-road': 1600, 'jaeneomi-station': 1600,
    'messenger-post': 1600, 'blizzard-pass': 1600, 'white-spring-fork': 1600, 'spring-source': 1600,
    'lily-pilgrim-road': 1600, 'white-spring-town': 1600, 'white-spring-hospice': 1600, 'lily-herb-garden': 1600,
}
SINGLE_MAPS = {'willow-field'}
EXPECTED_GROUND_SIZES = {
    'river-road': (4800, 2400),
    'willow-village': (4800, 3200),
    'pilgrim-road': (3432, 2288),
    'north-ruins-outer': (3432, 2288),
    'willow-field': (3072, 2048),
    'blizzard-pass': (3432, 2288),
    'white-spring-fork': (3432, 2288),
    'spring-source': (3432, 2288),
    'lily-pilgrim-road': (3432, 2288),
    'white-spring-town': (3432, 2288),
    'white-spring-hospice': (3432, 2288),
    'lily-herb-garden': (3432, 2288),
}


def require_native_size(source, size):
    expected = EXPECTED_GROUND_SIZES.get(source.parent.name)
    if source.name == 'ground.png' and expected and size != expected:
        raise ValueError(f'{source}: expected {expected[0]}×{expected[1]}, got {size[0]}×{size[1]}')


def encode_ground_tiles(source, tile_size=1600):
    with Image.open(source) as image:
        require_native_size(source, image.size)
        image = image.convert('RGB')
        tiles = []
        for y in range(0, image.height, tile_size):
            for x in range(0, image.width, tile_size):
                right = min(x + tile_size, image.width)
                bottom = min(y + tile_size, image.height)
                file = f'{source.stem}-{len(tiles)}.webp'
                image.crop((x, y, right, bottom)).save(source.with_name(file), quality=90, method=6)
                tiles.append({'file': file, 'x': x, 'y': y, 'width': right - x, 'height': bottom - y})
        return {'sourceWidth': image.width, 'sourceHeight': image.height, 'tiles': tiles}


def encode_background(source, quality=84):
    with Image.open(source) as image:
        require_native_size(source, image.size)
        image = image.convert('RGB')
        if source.stem == 'overview':
            image.thumbnail((1536, 1024), Image.Resampling.LANCZOS)
        target = source.with_suffix('.webp')
        image.save(target, 'WEBP', quality=quality, method=6)
        print(f'{target.relative_to(ROOT)}: {image.width}×{image.height}, {target.stat().st_size / 1024:.0f} KiB')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--map', action='append', choices=sorted(TILED_MAPS.keys() | SINGLE_MAPS),
                        help='Only encode the selected map ground. Repeat to select multiple maps.')
    options = parser.parse_args()
    if not options.map:
        for source in sorted(SOURCES):
            encode_background(source)

    for name in options.map or [*TILED_MAPS, *sorted(SINGLE_MAPS)]:
        source = ROOT / f'maps/{name}/ground.png'
        if not source.is_file() and not options.map:
            continue
        if name in SINGLE_MAPS:
            encode_background(source, quality=90)
            continue
        data = encode_ground_tiles(source, TILED_MAPS[name])
        manifest = source.with_suffix('.json')
        if not manifest.exists() or json.loads(manifest.read_text()) != data:
            manifest.write_text(json.dumps(data, indent=2) + '\n')
        print(f'{source.parent.relative_to(ROOT)}: {data["sourceWidth"]}×{data["sourceHeight"]}, {len(data["tiles"])} tiles')


if __name__ == '__main__':
    main()
