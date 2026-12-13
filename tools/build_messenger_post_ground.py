"""전령 초소 언덕(messenger-post)의 바닥을 맵 크기 그대로 만든다.

원화(messenger-outpost/ground.png, 1536×1024)의 서리 풀밭과 흙 빈터에서 조각을 무작위로 떼어
맵 전체에 흩어 깐다(ground_patches.scatter). 예전처럼 한 조각을 거울로 되풀이하면 같은 무늬가
줄지어 보였다. 흙길과 마당의 모양은 path-mask.png(맵의 1/4 크기, 흰색이 흙)를 따른다.
"""
import json
from pathlib import Path

from PIL import Image, ImageFilter

from build_map_art import encode_ground_tiles
from ground_patches import scatter

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
SIZE = (3432, 2288)
FOLDER = ASSETS / 'chapter4/main2/messenger-outpost'
TARGET = ASSETS / 'maps/messenger-post/ground.png'

# 원화에서 길과 어두운 가장자리를 뺀 서리 풀밭, 그리고 흙 빈터 (원화 픽셀 좌표)
FROST = [(40, 600, 380, 990), (910, 710, 1330, 990), (1100, 20, 1496, 310)]
DIRT = [(580, 110, 900, 400)]


def main():
    with Image.open(FOLDER / 'ground.png') as source:
        source = source.convert('RGB')
        frost = scatter(source, FROST, SIZE, patch=256, step=100, seed=51)
        dirt = scatter(source, DIRT, SIZE, patch=256, step=100, seed=52)
    with Image.open(FOLDER / 'path-mask.png') as mask:
        mask = mask.convert('L').resize(SIZE, Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(24))
    ground = Image.composite(dirt, frost, mask)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    ground.save(TARGET)
    TARGET.with_suffix('.json').write_text(json.dumps(encode_ground_tiles(TARGET), indent=2) + '\n')


if __name__ == '__main__':
    main()
