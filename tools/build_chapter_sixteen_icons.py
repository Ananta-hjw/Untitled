"""16장 보상 둘(겹친 편지, 물지게 고리)의 임시 아이콘을 그린다. 전용 원화가 생기면 같은 이름의 파일로 바꾸고 이 스크립트는 지운다."""
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / 'src/assets/icons/items'
SIZE, SCALE = 256, 4
FULL = SIZE * SCALE


def at(*points):
    return [(x * SCALE, y * SCALE) for x, y in points]


def save(image, name):
    shadow = Image.new('RGBA', image.size, (24, 16, 10, 0))
    shadow.putalpha(image.getchannel('A').point(lambda a: a * 5 // 10))
    base = Image.new('RGBA', image.size)
    base.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8 * SCALE)), (0, 6 * SCALE))
    base.alpha_composite(image)
    base.resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(OUT / f'{name}.webp', quality=94, method=4)


def overlaid_letter():
    image = Image.new('RGBA', (FULL, FULL))
    # 비칠 만큼 얇은 종이 석 장을 조금씩 틀어 겹친다
    for angle, color, alpha in ((9, (214, 190, 140), 235), (-7, (232, 212, 168), 225), (1, (250, 236, 204), 225)):
        sheet = Image.new('RGBA', image.size)
        pen = ImageDraw.Draw(sheet)
        pen.rounded_rectangle([58 * SCALE, 34 * SCALE, 198 * SCALE, 222 * SCALE], 5 * SCALE, fill=(*color, alpha), outline=(140, 104, 58, 255), width=3 * SCALE)
        image.alpha_composite(sheet.rotate(angle, Image.Resampling.BICUBIC, center=(FULL / 2, FULL / 2)))
    draw = ImageDraw.Draw(image)
    ink = (84, 58, 38, 255)
    # 참새 한 마리
    draw.ellipse([v * SCALE for v in (90, 82, 156, 134)], fill=(156, 104, 62, 255), outline=ink, width=3 * SCALE)
    draw.ellipse([v * SCALE for v in (100, 100, 146, 134)], fill=(236, 214, 178, 255))
    draw.ellipse([v * SCALE for v in (132, 62, 172, 100)], fill=(124, 76, 46, 255), outline=ink, width=3 * SCALE)
    draw.polygon(at((169, 76), (187, 82), (169, 89)), fill=(222, 166, 74, 255), outline=ink)
    draw.polygon(at((94, 98), (62, 84), (68, 102), (92, 114)), fill=(110, 70, 44, 255), outline=ink)
    draw.ellipse([v * SCALE for v in (152, 74, 160, 82)], fill=(26, 18, 14, 255))
    draw.arc([v * SCALE for v in (98, 90, 144, 128)], 20, 170, fill=ink, width=4 * SCALE)
    for x in (116, 130):
        draw.line(at((x, 133), (x - 3, 148), (x + 6, 148)), fill=ink, width=3 * SCALE)
    # 세 장이 만나는 밤 셋과, 모여서 드러난 한 줄
    for x in (92, 128, 164):
        draw.ellipse([v * SCALE for v in (x - 7, 163, x + 7, 177)], fill=(176, 60, 44, 255))
    draw.line(at((84, 197), (172, 197)), fill=(196, 142, 50, 255), width=6 * SCALE)
    save(image, 'overlaid-letter')


def yoke_ring():
    image = Image.new('RGBA', (FULL, FULL))
    draw = ImageDraw.Draw(image)
    # 두들겨 다듬은 쇠고리: 바깥에서 안으로 밝아졌다 어두워지는 테
    for i in range(30):
        k = i / 29
        light = 0.45 + 0.55 * sin(k * pi)
        r = 86 - 30 * k
        draw.ellipse([v * SCALE for v in (128 - r, 142 - r, 128 + r, 142 + r)], fill=(round(150 * light), round(158 * light), round(170 * light), 255))
    draw.ellipse([v * SCALE for v in (72, 86, 184, 198)], fill=(0, 0, 0, 0))
    draw.ellipse([v * SCALE for v in (41, 55, 215, 229)], outline=(44, 42, 48, 255), width=4 * SCALE)
    draw.ellipse([v * SCALE for v in (71, 85, 185, 199)], outline=(44, 42, 48, 255), width=4 * SCALE)
    # 망치 자국
    for i in range(12):
        a = i * pi / 6 + 0.2
        x, y = 128 + 71 * cos(a), 142 + 71 * sin(a)
        draw.ellipse([v * SCALE for v in (x - 7, y - 5, x + 7, y + 5)], fill=(196, 204, 214, 130))
    # 물지게 나무 조각과 물방울
    draw.rounded_rectangle([v * SCALE for v in (84, 30, 172, 70)], 12 * SCALE, fill=(134, 88, 48, 255), outline=(62, 38, 20, 255), width=4 * SCALE)
    for y in (42, 52, 61):
        draw.line(at((94, y), (162, y - 2)), fill=(98, 62, 32, 255), width=2 * SCALE)
    draw.polygon(at((128, 108), (108, 150), (148, 150)), fill=(104, 180, 226, 255))
    draw.ellipse([v * SCALE for v in (106, 130, 150, 174)], fill=(104, 180, 226, 255))
    draw.ellipse([v * SCALE for v in (116, 142, 128, 158)], fill=(226, 246, 255, 255))
    save(image, 'yoke-ring')


overlaid_letter()
yoke_ring()
