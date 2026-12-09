"""Create mobile WebP copies; preserve all original PNG art and measured coordinates."""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'src/assets/monsters'
for name in ['slime', 'waterdrop-mushroom', 'iron-scale-lizard', 'ashen-moth', 'corrosion-tracker',
             'corrosion-executioner', 'frost-beetle', 'swamp-lurker', 'reed-stalker', 'mist-phantom', 'mist-weaver',
             'shoal-toad', 'shoal-glider', 'water-magpie', 'spring-snail', 'pondweed-creeper', 'drifting-weight',
             'channel-keeper', 'ashen-hound', 'undying-gardener']:
    for source in sorted((ROOT / name).glob('*.png')):
        if not (source.stem.startswith(('walk_', 'attack_')) or source.stem in {'projectile', 'roll', 'breath', 'skills'}):
            continue
        with Image.open(source) as image:
            image.resize((round(image.width * .6), round(image.height * .6)), Image.Resampling.LANCZOS).save(
                source.with_suffix('.webp'), 'WEBP', quality=82, method=6)
        print(source.with_suffix('.webp').relative_to(ROOT))

for name in ['reed-stalker', 'mist-phantom', 'mist-weaver']:
    with Image.open(ROOT / name / 'sd_idle.png') as image:
        bounds = image.getchannel('A').point(lambda a: 255 if a >= 16 else 0).getbbox()
        if bounds is None:
            raise ValueError(f'{name}: empty idle sprite')
        idle = image.crop(bounds)
        idle.thumbnail((512, 512), Image.Resampling.LANCZOS)
        idle.save(ROOT / name / 'sd_idle.webp', 'WEBP', quality=88, method=6)

# Tight runtime frames keep transparent source padding out of the projectile hit positions.
for name in ['waterdrop-mushroom', 'shoal-toad', 'water-magpie', 'channel-keeper']:
    with Image.open(ROOT / name / 'projectile.webp') as image:
        x0, y0, x1, y1 = image.getchannel('A').point(lambda a: 255 if a >= 128 else 0).getbbox()
        frame = {'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0}
    (ROOT / name / 'projectile_frame.json').write_text(json.dumps(frame, indent=2) + '\n')
