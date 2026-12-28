"""13장 보상 원화의 세 칸을 인벤토리 아이콘으로 나눈다."""
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
NAMES = ('ice-bead-necklace', 'mason-plumb', 'knocking-stone')
SIZE = 256

with Image.open(ASSETS / 'chapter13/quarry/rewards-source.webp') as source:
    sheet = source.convert('RGBA')

for index, name in enumerate(NAMES):
    left, right = (round(sheet.width * pos / len(NAMES)) for pos in (index, index + 1))
    art = sheet.crop((left, 0, right, sheet.height))
    art = art.crop(art.getchannel('A').point(lambda value: 255 if value >= 32 else 0).getbbox())
    art.thumbnail((SIZE - 28, SIZE - 28), Image.Resampling.LANCZOS)
    icon = Image.new('RGBA', (SIZE, SIZE))
    icon.alpha_composite(art, ((SIZE - art.width) // 2, (SIZE - art.height) // 2))
    icon.save(ASSETS / 'icons/items' / f'{name}.webp', quality=94, method=4)
