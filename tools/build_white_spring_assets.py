"""Encode the Chapter Five cast, town props and quest icon for the game."""
import json
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
CAST = (
    'lily-priest', 'hospice-gatekeeper', 'white-spring-innkeeper', 'white-spring-outfitter', 'lily-abbess', 'hospice-examiner',
    'hospice-patient-a', 'hospice-patient-b', 'hospice-patient-c', 'hospice-patient-seated',
)
SEATED = 'hospice-patient-seated'


def encode(source, target, max_size=None, trim=False):
    image = Image.open(source).convert('RGBA')
    if trim:
        image = image.crop(image.getchannel('A').getbbox())
    if max_size:
        image.thumbnail(max_size, Image.Resampling.LANCZOS)
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, quality=90, method=6)
    return image.size


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n')


def main():
    for npc in CAST:
        folder = ASSETS / 'characters' / npc
        encode(folder / 'dialogue.png', folder / 'dialogue-768.webp', (512, 768), trim=True)
        width, height = encode(folder / 'sd_idle.png', folder / 'sd_idle-256.webp', (256, 256), trim=True)
        write_json(folder / 'sd_idle.json', dict(width=width, height=height, originX=.5, originY=1))

    folder = ASSETS / 'characters' / SEATED
    source_size = 512
    contact = 450 / source_size
    # 같은 SD 크기의 서 있는 인물이 약 380px이다. 의자에 앉은 자세를 이 높이로 보정한다.
    atlas = Image.new('RGBA', (source_size * 2, source_size))
    frames = []
    for index, name in enumerate(('sd_idle', 'seated-rest')):
        x = index * source_size
        atlas.paste(Image.open(folder / f'{name}.png').convert('RGBA'), (x, 0))
        frames.append(dict(name=f'seat-{index}', x=x, y=0, w=source_size, h=source_size, originX=.5, originY=contact))
    atlas.save(folder / 'seated-rest.webp', quality=90, method=6)
    write_json(folder / 'seated-rest-frames.json', dict(frames=frames, bodyHeight=380))

    for relative in (
        'maps/lily-pilgrim-road/objects/pilgrim-cart',
        'maps/white-spring-town/objects/pilgrim-inn',
        'maps/white-spring-town/objects/pilgrim-outfitter',
        'maps/white-spring-town/objects/town-hall',
        'maps/white-spring-town/objects/town-house-a',
        'maps/white-spring-town/objects/town-house-b',
    ):
        source = ASSETS / f'{relative}.png'
        encode(source, source.with_suffix('.webp'))
    encode(ASSETS / 'items/mirel-petal.png', ASSETS / 'icons/items/mirel-petal.webp', (256, 256), trim=True)


if __name__ == '__main__':
    main()
