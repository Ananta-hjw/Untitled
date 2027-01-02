"""Sample painted materials for the runtime hero armor compositor."""

import json
from pathlib import Path
from statistics import median

from PIL import Image

ART = Path(__file__).resolve().parents[1] / 'src/assets/hero/academy'
SIZE = 16


def texture(sheet, bounds):
    """Keep the brush variation while leaving overall lighting to each pose."""
    patch = sheet.crop(bounds).convert('L').resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    samples = patch.tobytes()
    middle = round(median(samples))
    return [max(-48, min(48, sample - middle)) for sample in samples]


def flower(sheet):
    image = sheet.crop((270, 38, 469, 218))
    bounds = image.getchannel('A').point(lambda alpha: 255 if alpha >= 128 else 0).getbbox()
    image = image.crop(bounds)
    image.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
    crest = Image.new('RGBA', (SIZE, SIZE))
    crest.paste(image, ((SIZE - image.width) // 2, (SIZE - image.height) // 2))
    return list(crest.tobytes())


if __name__ == '__main__':
    sheet = Image.open(ART / 'radiant-materials.webp').convert('RGBA')
    gold = sheet.crop((296, 305, 313, 440)).convert('RGB').tobytes()
    materials = dict(
        size=SIZE,
        silver=texture(sheet, (104, 57, 197, 145)),
        cloth=texture(sheet, (44, 297, 219, 462)),
        gold=[round(median(gold[channel::3])) for channel in range(3)],
        crest=flower(sheet),
    )
    (ART / 'radiant-materials.json').write_text(json.dumps(materials, indent=2).replace(
        ',\n    ', ', ').replace('[\n    ', '[').replace('\n  ]', ']') + '\n')
