"""버려진 주물터(abandoned-foundry) 런타임 그림을 만든다. 원본 PNG는 그대로 둔다.

- ground.png (3432×2288) → ground.webp 한 장 (남쪽 들판과 같은 크기라 조각내지 않는다)
- 소품은 투명 여백을 잘라 각자 WebP로 만든다.
- rusted-molds.png에는 거푸집 세 덩이가 나란히 그려져 있어, 투명한 세로 틈에서 나눠 mold-1~3.webp로 만든다.

Pillow가 필요하다. 배치·충돌은 src/world/abandonedFoundry.ts가 정한다.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'src/assets/maps/abandoned-foundry'
PROPS = ['collapsed-kiln', 'song-wall', 'ford-beast-tracks', 'sia-thread-rock']
LIMIT = 768


def trim(image):
    box = image.getchannel('A').point(lambda a: 255 if a >= 24 else 0).getbbox()
    assert box is not None
    l, t, r, b = box
    return image.crop((max(0, l - 4), max(0, t - 4), min(image.width, r + 4), min(image.height, b + 4)))


def save(image, name):
    image = trim(image)
    image.thumbnail((LIMIT, LIMIT), Image.Resampling.LANCZOS)
    target = ROOT / f'{name}.webp'
    image.save(target, quality=90, method=6)
    print(f'{target.name}: {image.width}×{image.height}')


def split_columns(image):
    """투명한 세로 줄이 이어진 곳에서 그림을 나눈다."""
    alpha = image.getchannel('A').point(lambda a: 255 if a >= 24 else 0)
    width, height = alpha.size
    filled = [alpha.crop((x, 0, x + 1, height)).getbbox() is not None for x in range(width)]
    pieces, start = [], None
    for x, on in enumerate(filled + [False]):
        if on and start is None:
            start = x
        elif not on and start is not None:
            if x - start > 40:
                pieces.append((start, x))
            start = None
    return [image.crop((l, 0, r, height)) for l, r in pieces]


def main():
    with Image.open(ROOT / 'ground.png') as source:
        ground = source.convert('RGB')
    assert ground.size == (3432, 2288), ground.size
    ground.save(ROOT / 'ground.webp', 'WEBP', quality=84, method=6)
    print(f'ground.webp: {ground.width}×{ground.height}')
    for name in PROPS:
        with Image.open(ROOT / f'{name}.png') as source:
            save(source.convert('RGBA'), name)
    with Image.open(ROOT / 'rusted-molds.png') as source:
        molds = split_columns(source.convert('RGBA'))
    assert len(molds) == 3, len(molds)
    for i, mold in enumerate(molds, 1):
        save(mold, f'mold-{i}')


if __name__ == '__main__':
    main()
