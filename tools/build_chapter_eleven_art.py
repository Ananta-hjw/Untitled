"""11장의 바닥과 임시 그림을 만든다: 바위 고원 벽 밑 길(plateau-foot), 그라벤(graben).

바닥은 순례 협곡의 지면 원화(pilgrim-gorge/terrain-source.png) 조각을 깔아 만들고, 길과 빈터는
world/plateauFoot.ts·world/graben.ts의 자리와 맞춘다. 새긴 성벽과 성문은 전용 원화가 생기기 전까지
같은 원화의 잿빛 돌로 쌓아 그린다(tools/build_sanctum_art.py와 같은 임시 그림이다).
루미에라의 게임용 걷기 시트와 초상화도 원화에서 줄여 만든다.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

from build_pilgrim_gorge_ground import TILE, spline
from build_rowen_assets import WALK_SCALE, fit_height
from ground_patches import scatter

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
MAPS = ASSETS / 'maps'
SOURCE = MAPS / 'pilgrim-gorge/terrain-source.png'
PLATEAU, GRABEN = MAPS / 'plateau-foot', MAPS / 'graben'
PLATEAU_SIZE = (3432, 2288)
GRABEN_SIZE = (2288, 2288)
CLIFF_FOOT = 470

GRASS, SAND, SLATE, ROAD, STONE = [(0, 0)], [(1, 0)], [(2, 0)], [(1, 1)], [(2, 1)]


def material(source, cells, size, seed):
    w, h = source.width // 3, source.height // 2
    regions = [(c * w + 8, r * h + 8, (c + 1) * w - 8, (r + 1) * h - 8) for c, r in cells]
    return np.asarray(scatter(source, regions, size, patch=300, step=146, seed=seed), np.float32)


def soft(size, blur, paint):
    mask = Image.new('L', size)
    paint(ImageDraw.Draw(mask))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255


def road(points, width, rng):
    def paint(draw):
        for x, y in spline(points):
            r = width / 2 * rng.uniform(0.86, 1.08)
            draw.ellipse((x - r, y - r * 0.8, x + r, y + r * 0.8), fill=255)
    return paint


def ovals(spots, fill=215):
    def paint(draw):
        for x, y, rx, ry in spots:
            draw.ellipse((x - rx, y - ry, x + rx, y + ry), fill=fill)
    return paint


def mix(base, over, mask):
    return base * (1 - mask) + over * mask


def save_tiles(ground, folder):
    image = Image.fromarray(np.clip(ground, 0, 255).astype(np.uint8))
    tiles = []
    for y in range(0, image.height, TILE):
        for x in range(0, image.width, TILE):
            right, bottom = min(x + TILE, image.width), min(y + TILE, image.height)
            file = f'ground-{len(tiles)}.webp'
            image.crop((x, y, right, bottom)).save(folder / file, quality=90, method=6)
            tiles.append(dict(file=file, x=x, y=y, width=right - x, height=bottom - y))
    (folder / 'ground.json').write_text(json.dumps(dict(sourceWidth=image.width, sourceHeight=image.height, tiles=tiles), indent=2) + '\n')


def plateau_ground(source):
    rng, size = np.random.default_rng(111), PLATEAU_SIZE
    slate, sand = material(source, SLATE, size, 111), material(source, SAND, size, 112)
    stone, way = material(source, STONE, size, 113), material(source, ROAD, size, 114)
    ground = mix(stone * 1.12, slate, soft(size, 70, ovals([(600, 1950, 620, 260), (3100, 760, 360, 230), (1500, 1980, 520, 220), (2950, 2050, 420, 200)])))
    ground = mix(ground, sand, soft(size, 60, ovals([(1330, 1010, 430, 270), (2300, 830, 520, 300), (2380, 1610, 740, 400), (850, 690, 330, 170)])))
    ground = mix(ground, way, soft(size, 20, road([(-40, 1350), (500, 1330), (900, 1230), (1400, 1290), (1900, 1380), (2400, 1330), (2900, 1340), (3480, 1350)], 150, rng)))
    ground = mix(ground, way, soft(size, 18, road([(900, 1230), (840, 960), (860, 640)], 80, rng)))
    # 벽 밑의 그늘: 벽 그림이 덮는 자리는 어둡다
    rows = np.arange(size[1])
    shade = np.where(rows < CLIFF_FOOT, 0.4, 0.55 + 0.45 * np.clip((rows - CLIFF_FOOT) / 260, 0, 1))
    save_tiles(ground * shade[:, None, None], PLATEAU)


def paving(size, rng):
    """광장의 네모난 포석 줄눈: 1이면 돌, 0에 가까우면 줄눈"""
    lines = Image.new('L', size, 255)
    draw = ImageDraw.Draw(lines)
    for row, y in enumerate(range(0, size[1], 74)):
        draw.line((0, y, size[0], y + int(rng.integers(-3, 4))), fill=150, width=4)
        for x in range(-60 + (row % 2) * 62, size[0], 124):
            jitter = int(rng.integers(-9, 10))
            draw.line((x + jitter, y, x + jitter, y + 74), fill=150, width=4)
    return np.asarray(lines.filter(ImageFilter.GaussianBlur(1.6)), np.float32)[..., None] / 255


def graben_ground(source):
    rng, size = np.random.default_rng(121), GRABEN_SIZE
    stone, sand = material(source, STONE, size, 121), material(source, SAND, size, 122)
    way, slate = material(source, ROAD, size, 123), material(source, SLATE, size, 124)
    outside = mix(sand * 0.94, slate, soft(size, 60, ovals([(260, 2150, 380, 170), (2050, 2100, 380, 220), (1950, 1420, 300, 130)])))
    outside = mix(outside, way, soft(size, 20, road([(-40, 1800), (400, 1790), (800, 1700), (1100, 1520), (1144, 1200)], 170, rng)))
    inside = (stone * 0.45 + 92) * paving(size, rng)
    split = np.clip((np.arange(size[1]) - 1170) / 60, 0, 1)[:, None, None]
    ground = mix(inside, outside, split)
    rows = np.arange(size[1])
    shade = np.where(rows >= 1240, 0.62 + 0.38 * np.clip((rows - 1240) / 150, 0, 1), 1)
    save_tiles(ground * shade[:, None, None], GRABEN)


# ---------------------------------------------------------------- 새긴 성벽과 성문

def masonry(source, size, seed, course=46):
    """줄눈을 넣은 잿빛 돌벽. 위쪽 여장은 조금 밝다."""
    rng = np.random.default_rng(seed)
    base = Image.fromarray(np.clip(material(source, STONE, size, seed) * 0.55 + 88, 0, 255).astype(np.uint8)).convert('RGBA')
    joints = Image.new('RGBA', size)
    draw = ImageDraw.Draw(joints)
    for row, y in enumerate(range(0, size[1], course)):
        draw.line((0, y, size[0], y), fill=(38, 38, 44, 210), width=3)
        draw.line((0, y + 3, size[0], y + 3), fill=(222, 218, 205, 70), width=2)
        for i in range(-1, size[0] // 92 + 2):
            x = i * 92 + (row % 2) * 46
            draw.line((x, y, x, y + course), fill=(38, 38, 44, 190), width=3)
            if rng.random() < .3:
                draw.rectangle((x + 3, y + 3, x + 89, y + course - 3), fill=(20, 22, 30, int(rng.integers(12, 40))))
    return Image.alpha_composite(base, joints)


def carve(image, box, rng, rows, faint_from=1.0):
    """법을 새긴 줄: 읽을 수 없을 만큼 작은 글자들. 아랫줄로 갈수록 faint_from부터 닳아 옅다."""
    layer = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(layer)
    left, top, right, bottom = box
    for row in range(rows):
        y, x = top + (bottom - top) * row / rows, left
        worn = max(0.25, 1 - max(0, row / rows - faint_from) * 3)
        while x < right - 14:
            w = int(rng.integers(6, 13))
            for _ in range(int(rng.integers(2, 5))):
                a, b = (x + int(rng.integers(0, w)), y + int(rng.integers(0, 13))), (x + int(rng.integers(0, w)), y + int(rng.integers(0, 13)))
                draw.line((a[0] + 1, a[1] + 1, b[0] + 1, b[1] + 1), fill=(236, 226, 196, int(90 * worn)), width=2)
                draw.line((*a, *b), fill=(34, 32, 40, int(220 * worn)), width=2)
            x += w + (16 if rng.random() < .2 else 5)
    image.alpha_composite(layer)


def crenels(image, height, step=64):
    alpha = image.getchannel('A')
    draw = ImageDraw.Draw(alpha)
    for x in range(step // 2, image.width, step * 2):
        draw.rectangle((x, 0, x + step - 14, height), fill=0)
    image.putalpha(alpha)


def wall_art(source):
    rng = np.random.default_rng(131)
    wall = masonry(source, (512, 300), 131)
    carve(wall, (16, 74, 500, 262), rng, 8)
    ImageDraw.Draw(wall).rectangle((0, 278, 512, 300), fill=(52, 50, 54, 255))
    crenels(wall, 30)
    wall.save(GRABEN / 'objects/carved-wall.webp', quality=90, method=6)
    for name, is_open in (('gate-closed', False), ('gate-open', True)):
        gate = masonry(source, (420, 380), 132)
        crenels(gate, 34, 60)
        draw = ImageDraw.Draw(gate)
        carve(gate, (36, 62, 390, 116), rng, 2)
        arch = Image.new('L', gate.size)
        shape = ImageDraw.Draw(arch)
        shape.pieslice((110, 130, 310, 330), 180, 360, fill=255)
        shape.rectangle((110, 230, 310, 380), fill=255)
        ring = Image.new('RGBA', gate.size)
        ImageDraw.Draw(ring).arc((98, 118, 322, 342), 180, 360, fill=(206, 196, 168, 255), width=14)
        ImageDraw.Draw(ring).rectangle((98, 230, 111, 380), fill=(206, 196, 168, 255))
        ImageDraw.Draw(ring).rectangle((309, 230, 322, 380), fill=(206, 196, 168, 255))
        if is_open:
            gate.putalpha(ImageChops.subtract(gate.getchannel('A'), arch))
            # 열린 문짝은 문설주 안쪽에 접혀 있다
            draw = ImageDraw.Draw(gate)
            for x in (112, 286):
                draw.rectangle((x, 236, x + 22, 380), fill=(92, 64, 42, 255), outline=(48, 34, 26, 255), width=3)
        else:
            door = Image.new('RGBA', gate.size)
            planks = ImageDraw.Draw(door)
            for i, x in enumerate(range(110, 311, 25)):
                planks.rectangle((x, 120, x + 25, 380), fill=(112 - i % 3 * 9, 76 - i % 3 * 6, 48, 255), outline=(54, 36, 26, 255), width=2)
            for y in (212, 286, 352):
                planks.rectangle((110, y, 310, y + 13), fill=(70, 72, 82, 255))
                for x in range(122, 306, 26):
                    planks.ellipse((x, y + 2, x + 8, y + 10), fill=(170, 172, 180, 255))
            planks.line((210, 130, 210, 380), fill=(34, 24, 20, 255), width=5)
            gate.paste(door, (0, 0), arch)
        gate.alpha_composite(ring)
        gate.save(GRABEN / f'objects/{name}.webp', quality=90, method=6)


def lumiera():
    source, target = ASSETS / 'commanders/lumiera', ASSETS / 'characters/lumiera'
    target.mkdir(exist_ok=True)
    fit_height(source / 'dialogue.png', target / 'dialogue-768.webp', 768)
    for name in ('walk_cardinal', 'walk_diagonal'):
        with Image.open(source / f'{name}.png') as image:
            size = (round(image.width * WALK_SCALE), round(image.height * WALK_SCALE))
            image.convert('RGBA').resize(size, Image.LANCZOS).save(target / f'{name}-60.webp', quality=88, method=6)
    (target / 'walk_frames.json').write_text((source / 'walk_frames.json').read_text())


def main(only=()):
    """only: plateau, graben, wall, lumiera 가운데 다시 만들 것 (비우면 모두)"""
    (GRABEN / 'objects').mkdir(parents=True, exist_ok=True)
    PLATEAU.mkdir(exist_ok=True)
    with Image.open(SOURCE) as source:
        source = source.convert('RGB')
        for name, build in {'plateau': plateau_ground, 'graben': graben_ground, 'wall': wall_art}.items():
            if not only or name in only:
                build(source)
    if not only or 'lumiera' in only:
        lumiera()


if __name__ == '__main__':
    main(sys.argv[1:])
