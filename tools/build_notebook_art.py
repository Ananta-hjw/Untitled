"""마물 수첩에 쓸 몬스터 초상 모음을 만든다: 게임이 쓰는 걷기 시트의 정면 첫 칸을 한 장에 모은다.

원화가 바뀌면 다시 실행한다. 전용 원화가 없는 몬스터는 게임처럼 빌린 그림에 색을 입힌다(monsterTypes.ts의 BORROWED_*).
"""
import json
from pathlib import Path

from PIL import Image, ImageChops

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
MONSTERS = ASSETS / 'monsters'
OUT = ASSETS / 'ui/notebook'
CELL, PAD, COLUMNS = 192, 8, 7

# 수첩의 칸 → (좌표를 잰 폴더, 그림이 있는 폴더, 입히는 색)
PLAIN = [
    'slime', 'ashen-moth', 'waterdrop-mushroom', 'iron-scale-lizard', 'corrosion-tracker', 'blink-fairy', 'stone-sentry',
    'corrosion-executioner', 'frost-beetle', 'fog-crow', 'reed-stalker', 'swamp-lurker', 'mist-phantom', 'mist-weaver',
    'shoal-glider', 'water-magpie', 'shoal-toad', 'spring-snail', 'drifting-weight', 'ashen-hound', 'pondweed-creeper',
    'channel-keeper', 'undying-gardener', 'frost-wolf', 'frost-mane', 'lotus-mother',
    'moss-statue', 'frost-bat', 'ward-beetle',
]
MAIN2 = ASSETS / 'chapter4/main2/monsters'
SOURCES = {name: (MONSTERS / name, MONSTERS / name, None) for name in PLAIN} | {
    'foundry-waterdrop-mushroom': (MONSTERS / 'waterdrop-mushroom', ASSETS / 'chapter2/foundry-waterdrop-mushroom', None),
    'swamp-maw': (MONSTERS / 'mud-maw', MONSTERS / 'mud-maw', None),
    'snow-mole': (MAIN2 / 'snowdrift-mole', MAIN2 / 'snowdrift-mole', None),
    'rock-shell': (MAIN2 / 'rock-shell', MAIN2 / 'rock-shell', None),
    'ash-roller': (MONSTERS / 'ash-roller', MONSTERS / 'ash-roller', None),
    'wall-climber': (MONSTERS / 'wall-climber', MONSTERS / 'wall-climber', None),
    'cliff-hawk': (MONSTERS / 'cliff-hawk', MONSTERS / 'cliff-hawk', None),
    'ember-wolf': (MONSTERS / 'ember-wolf', MONSTERS / 'ember-wolf', None),
    'kargas': (MONSTERS / 'kargas', MONSTERS / 'kargas', None),
    'pillar-warden': (MONSTERS / 'pillar-warden', MONSTERS / 'pillar-warden', None),
    'stone-clad': (MONSTERS / 'stone-clad', MONSTERS / 'stone-clad', None),
    'wall-descender': (MONSTERS / 'wall-descender', MONSTERS / 'wall-descender', None),
}
# 걷기 시트가 없는 몬스터는 서 있는 그림을 그대로 쓴다
STILLS = {'river-fish-hunter': ASSETS / 'chapter2/river-fish-hunter/sd_idle.webp'}


def front_pose(measured, art):
    data = json.loads((measured / 'animation_frames.json').read_text())
    frame = next(f for f in data['frames'] if f['animation'] == 'walk' and f['direction'] == 'down')
    sheet = Image.open(art / frame['sheet'].replace('.png', '.webp')).convert('RGBA')
    k = sheet.width / data['sheets'][frame['sheet']]['width']
    x, y, w, h = (round(frame[key] * k) for key in 'xywh')
    return sheet.crop((x, y, x + w, y + h))


def dye(image, color):
    solid = Image.new('RGBA', image.size, ((color >> 16) & 255, (color >> 8) & 255, color & 255, 255))
    return ImageChops.multiply(image, solid)


def clear_haze(image):
    """안개 까마귀 시트에 옅게 깔린 안개를 걷어 낸다 (초상에서는 네모난 얼룩으로 보인다)."""
    image.putalpha(image.getchannel('A').point(lambda a: max(0, (a - 70) * 255 // 185)))
    return image


def portrait(name):
    if name in STILLS:
        image = Image.open(STILLS[name]).convert('RGBA')
    else:
        measured, art, color = SOURCES[name]
        image = front_pose(measured, art)
        if color is not None:
            image = dye(image, color)
        if measured.name == 'fog-crow':
            image = clear_haze(image)
    image = image.crop(image.getchannel('A').point(lambda a: 255 if a >= 40 else 0).getbbox())
    room = CELL - PAD * 2
    k = min(room / image.width, room / image.height)
    return image.resize((max(1, round(image.width * k)), max(1, round(image.height * k))), Image.LANCZOS)


def main():
    names = [*SOURCES, *STILLS]
    rows = -(-len(names) // COLUMNS)
    sheet = Image.new('RGBA', (COLUMNS * CELL, rows * CELL))
    for index, name in enumerate(names):
        image = portrait(name)
        x, y = index % COLUMNS * CELL, index // COLUMNS * CELL
        sheet.alpha_composite(image, (x + (CELL - image.width) // 2, y + CELL - PAD - image.height))
    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / 'portraits.webp', quality=84, method=6)
    (OUT / 'portraits.json').write_text(json.dumps({'cell': CELL, 'columns': COLUMNS, 'names': names}, indent=1) + '\n')


if __name__ == '__main__':
    main()
