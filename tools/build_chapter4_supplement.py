"""Convert the Chapter 4 supplemental art to runtime textures and frame data."""
import json
import sys
from pathlib import Path

from PIL import Image

sys.dont_write_bytecode = True

import build_monster_frames as monsters
import build_npc_frames as npcs

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
CHAPTER = ASSETS / 'chapter4'


def webp(source, size=None, trim=False, target=None, quality=88):
    with Image.open(source) as im:
        if trim:
            mask = im.convert('RGBA').getchannel('A').point(lambda a: 255 if a > 30 else 0)
            im = im.crop(mask.getbbox())
        if size:
            im.thumbnail(size, Image.Resampling.LANCZOS)
        im.save(target or source.with_suffix('.webp'), quality=quality, method=6)
        return im.size


def frame_sheet(source, columns, rows, names, body_anchor=True):
    path = CHAPTER / source
    with Image.open(path) as im:
        im = im.convert('RGBA')
        frames = []
        for i, name in enumerate(names):
            col, row = i % columns, i // columns
            x, y = round(col * im.width / columns), round(row * im.height / rows)
            right, bottom = round((col + 1) * im.width / columns), round((row + 1) * im.height / rows)
            mask = im.getchannel('A').crop((x, y, right, bottom)).point(lambda a: 255 if a > 45 else 0)
            l, top, r, foot = mask.getbbox()
            origin_x = (l + r) / 2
            if body_anchor:
                feet = mask.crop((0, max(top, foot - 20), mask.width, foot)).getbbox()
                origin_x = (feet[0] + feet[2]) / 2
            frames.append(dict(name=name, x=x, y=y, w=right - x, h=bottom - y,
                               originX=round(origin_x / mask.width, 6), originY=round(foot / mask.height, 6),
                               bodyHeight=foot - top))
        im.save(path.with_suffix('.webp'), quality=88, method=6)
    path.with_name(path.stem + '-frames.json').write_text(json.dumps({'frames': frames}, indent=2) + '\n')


def build():
    wolf = ASSETS / 'monsters/frost-wolf'
    monsters.build('frost-wolf')
    for path in sorted(wolf.glob('*.png')):
        webp(path, (900, 900), trim=path.stem == 'sd_idle')
    webp(ASSETS / 'maps/refugee-camp/ground.png')
    for name in ['overturned-wagon', 'convoy-wheel-tracks', 'handcart-wheel-track',
                 'barricade-intact', 'barricade-cracked', 'barricade-collapsed']:
        webp(CHAPTER / f'caravan/objects/{name}.png', (640, 640), trim=True)
    webp(CHAPTER / 'caravan/mercenary-crest.png', (256, 256))
    for path in sorted((ASSETS / 'maps/pond-backwood/objects').glob('*.png')):
        webp(path, (840, 640), trim=True)
    for letter in 'abc':
        root = CHAPTER / f'caravan/deserters/{letter}'
        width, height = webp(root / 'sd_idle.png', (256, 256), trim=True, target=root / 'sd_idle-256.webp')
        (root / 'sd_idle.json').write_text(json.dumps(dict(width=width, height=height, originX=.5, originY=1)) + '\n')
        width, height = webp(root / 'surrender.png', (256, 256), trim=True)
        (root / 'surrender-frames.json').write_text(json.dumps({'frames': [
            dict(name='surrender', x=0, y=0, w=width, h=height, originX=.5, originY=1)
        ]}) + '\n')
    frame_sheet('razen/reveal-die.png', 2, 2, ['die-reach', 'die-draw', 'die-palm', 'die-show'])
    webp(CHAPTER / 'razen/relic-die.png', (288, 288), trim=True)
    frame_sheet('hagel/shield-skills.png', 4, 3, [f'shield-{p}-{i}' for i in range(3) for p in range(4)])
    frame_sheet('hagel/shield-effects.png', 4, 3, [f'effect-{p}-{i}' for i in range(3) for p in range(4)], False)
    frame_sheet('hagel/frost-wagon.png', 3, 1, ['intact', 'cracked', 'broken'], False)
    commander = ASSETS / 'commanders/hagel'
    webp(commander / 'dialogue.png', (768, 768), target=CHAPTER / 'hagel/dialogue-768.webp', quality=90)
    webp(commander / 'sd_idle.png', (512, 512), trim=True, target=CHAPTER / 'hagel/sd_idle.webp', quality=90)
    npcs.build('hagel', CHAPTER)
    for sheet in npcs.SHEETS:
        webp(CHAPTER / 'hagel' / sheet, (752, 752), target=CHAPTER / 'hagel' / (Path(sheet).stem + '-60.webp'))
    frame_sheet('mirel/treat-patient.png', 2, 2, [f'treat-{i}' for i in range(4)])
    frame_sheet('mirel/healing-effects.png', 2, 2, [f'heal-{i}' for i in range(4)], False)
    webp(CHAPTER / 'southeast-pass/ground.png')
    webp(CHAPTER / 'white-spring/ward-ground.png')
    webp(CHAPTER / 'white-spring/infirmary.png', (880, 880), trim=True)
    for path in sorted((CHAPTER / 'white-spring/objects').glob('*.png')):
        webp(path, (480, 480), trim=True)


if __name__ == '__main__':
    build()
