"""13장 물건의 임시 아이콘 (얼음 구슬 목걸이, 석공의 다림추, 두드림 돌)을 그린다. 제 원화가 생기면 파일만 바꾸면 된다."""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / 'src/assets/icons/items'
SIZE, K = 256, 4
INK = (48, 38, 34, 255)


def canvas():
    image = Image.new('RGBA', (SIZE * K, SIZE * K))
    return image, ImageDraw.Draw(image)


def ball(image, x, y, r, dark, light, shine=(255, 255, 255, 220)):
    """한쪽이 밝은 둥근 것: 테두리, 바탕, 왼쪽 위의 빛."""
    layer = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(layer)
    x, y, r = x * K, y * K, r * K
    draw.ellipse((x - r, y - r, x + r, y + r), fill=INK)
    r -= 5 * K
    for i in range(24):
        t = i / 23
        q, d = r * (1 - t * 0.8), r * 0.28 * t
        draw.ellipse((x - q - d, y - q - d, x + q - d, y + q - d), fill=tuple(round(a + (b - a) * t) for a, b in zip(dark, light)) + (255,))
    draw.ellipse((x - r * 0.55, y - r * 0.6, x - r * 0.15, y - r * 0.28), fill=shine)
    image.alpha_composite(layer)


def necklace():
    image, draw = canvas()
    ring = [(128 + 88 * math.sin(a), 104 - 84 * math.cos(a)) for a in (i / 40 * 2 * math.pi for i in range(41))]
    draw.line([(x * K, y * K) for x, y in ring], fill=INK, width=9 * K, joint='curve')
    draw.line([(x * K, y * K) for x, y in ring], fill=(150, 116, 84, 255), width=4 * K, joint='curve')
    for deg, r in ((104, 15), (128, 19), (232, 19), (256, 15)):
        a = math.radians(deg)
        ball(image, 128 + 88 * math.sin(a), 104 - 84 * math.cos(a), r, (74, 130, 178), (206, 240, 255))
    ball(image, 128, 200, 40, (62, 122, 180), (214, 246, 255))
    return image


def plumb():
    image, draw = canvas()
    draw.line((128 * K, 14 * K, 128 * K, 112 * K), fill=INK, width=10 * K)
    draw.line((128 * K, 14 * K, 128 * K, 112 * K), fill=(214, 190, 140, 255), width=5 * K)
    ball(image, 128, 26, 18, (150, 104, 60), (226, 184, 120))
    shape = [(100, 104), (156, 104), (176, 140), (128, 244), (80, 140)]
    draw.polygon([(x * K, y * K) for x, y in shape], fill=INK)
    draw.polygon([(x * K, y * K) for x, y in ((104, 110), (128, 110), (128, 230), (88, 141))], fill=(206, 160, 84, 255))
    draw.polygon([(x * K, y * K) for x, y in ((128, 110), (152, 110), (168, 141), (128, 230))], fill=(146, 102, 50, 255))
    draw.polygon([(x * K, y * K) for x, y in ((110, 114), (118, 114), (106, 166), (98, 142))], fill=(250, 224, 160, 255))
    draw.line((84 * K, 141 * K, 172 * K, 141 * K), fill=INK, width=4 * K)
    return image


def stone():
    image, draw = canvas()
    outer = [(54, 96), (96, 52), (166, 46), (216, 92), (224, 160), (180, 208), (92, 212), (36, 164)]
    draw.polygon([(x * K, y * K) for x, y in outer], fill=INK)
    inner = [(128 + (x - 128) * 0.93, 130 + (y - 130) * 0.92) for x, y in outer]
    draw.polygon([(x * K, y * K) for x, y in inner], fill=(150, 146, 140, 255))
    draw.polygon([(x * K, y * K) for x, y in (inner[0], inner[1], inner[2], inner[3], (150, 118), (96, 122))], fill=(196, 192, 184, 255))
    draw.polygon([(x * K, y * K) for x, y in (inner[3], inner[4], inner[5], (150, 118))], fill=(118, 113, 110, 255))
    # 두드려 하얗게 닳은 한쪽 귀퉁이
    for r, color in ((24, (226, 220, 206, 255)), (14, (250, 246, 236, 255))):
        draw.ellipse(((78 - r) * K, (92 - r * 0.7) * K, (78 + r) * K, (92 + r * 0.7) * K), fill=color)
    draw.line([(x * K, y * K) for x, y in ((104, 190), (122, 162), (118, 142), (138, 122))], fill=(92, 88, 86, 255), width=4 * K)
    return image


for name, draw_icon in (('ice-bead-necklace', necklace), ('mason-plumb', plumb), ('knocking-stone', stone)):
    icon = draw_icon().filter(ImageFilter.GaussianBlur(K * 0.4)).resize((SIZE, SIZE), Image.LANCZOS)
    icon.save(OUT / f'{name}.webp', quality=88, method=6)
