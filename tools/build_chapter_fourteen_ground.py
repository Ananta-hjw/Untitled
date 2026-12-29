"""14장 해받이 마을의 바닥을 있는 질감 원화에서 확대 없이 조합한다. 길과 밭 자리는 world/sunlitVillage.ts에 맞춘다."""
import numpy as np
from PIL import Image

from build_chapter_eleven_art import MAPS, mix, ovals, road, save_tiles, soft
from ground_patches import scatter

SIZE = (3432, 2288)
CLIFF_FOOT = 470


def camp_ground():
    """야영지와 같은 땅: 이어진 고원의 풀밭과 다져진 흙"""
    folder = MAPS / 'graben-camp'
    import json
    data = json.loads((folder / 'ground.json').read_text())
    image = Image.new('RGB', (data['sourceWidth'], data['sourceHeight']))
    for tile in data['tiles']:
        with Image.open(folder / tile['file']) as part:
            image.paste(part.convert('RGB'), (tile['x'], tile['y']))
    return image


def main():
    rng = np.random.default_rng(141)
    art = camp_ground()
    grass = np.asarray(scatter(art, [(20, 20, 3400, 560)], SIZE, patch=300, step=150, seed=141), np.float32)
    way = np.asarray(scatter(art, [(700, 800, 1500, 1450)], SIZE, patch=200, step=100, seed=142), np.float32)
    soil = way * np.array([0.62, 0.56, 0.5], np.float32)
    routes = [
        soft(SIZE, 30, road([(-40, 1400), (520, 1410), (1000, 1420), (1600, 1430), (2150, 1360), (2560, 1220)], 165, rng)),
        soft(SIZE, 26, road([(1600, 1430), (1900, 1640), (2100, 1920), (2430, 1960)], 110, rng)),
        soft(SIZE, 24, road([(1000, 1420), (1060, 1700), (1130, 1960)], 92, rng)),
        soft(SIZE, 24, road([(2560, 1200), (2800, 980), (3010, 790)], 92, rng)),
        soft(SIZE, 24, road([(620, 1400), (690, 1180), (700, 1030)], 88, rng)),
    ]
    yard = soft(SIZE, 70, ovals([(2560, 1150, 560, 280), (2300, 1960, 300, 110)], 170))
    ground = mix(grass, way, np.maximum.reduce([*routes, yard]))
    fields = soft(SIZE, 14, ovals([(1250, 1090, 190, 82), (1560, 1060, 190, 82), (1800, 1120, 165, 82)], 235))
    ground = mix(ground, soil, fields)
    # 고원 벽의 그늘: 벽에 가까울수록 어둡고 푸르다. 거울이 닿는 밭은 무대가 햇빛을 얹는다.
    rows = np.arange(SIZE[1])
    shade = np.where(rows < CLIFF_FOOT, 0.38, 0.56 + 0.36 * np.clip((rows - CLIFF_FOOT) / 900, 0, 1))
    target = MAPS / 'sunlit-village'
    target.mkdir(exist_ok=True)
    save_tiles(ground * shade[:, None, None] * np.array([0.95, 0.98, 1.05], np.float32), target)


if __name__ == '__main__':
    main()
