"""14장 보상 둘(신호 거울, 안 푼 매듭)의 임시 아이콘을 그린다. 전용 원화가 생기면 같은 이름의 파일로 바꾸고 이 스크립트는 지운다."""
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / 'src/assets/icons/items'
SIZE, SCALE = 256, 4
FULL = SIZE * SCALE


def canvas():
    image = Image.new('RGBA', (FULL, FULL))
    return image, ImageDraw.Draw(image)


def circle(draw, x, y, r, **style):
    draw.ellipse([v * SCALE for v in (x - r, y - r, x + r, y + r)], **style)


def save(image, name):
    shadow = Image.new('RGBA', image.size, (24, 16, 10, 0))
    shadow.putalpha(image.getchannel('A').point(lambda a: a * 5 // 10))
    base = Image.new('RGBA', image.size)
    base.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8 * SCALE)), (0, 6 * SCALE))
    base.alpha_composite(image)
    base.resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(OUT / f'{name}.webp', quality=94, method=4)


def signal_mirror():
    image, draw = canvas()
    # 가죽 끈과 놋쇠 테
    draw.line([(v[0] * SCALE, v[1] * SCALE) for v in ((172, 60), (206, 30), (226, 46), (202, 82))], fill=(96, 62, 38, 255), width=10 * SCALE, joint='curve')
    circle(draw, 122, 138, 92, fill=(74, 48, 24, 255))
    circle(draw, 122, 138, 87, fill=(186, 138, 62, 255))
    circle(draw, 120, 135, 80, fill=(231, 190, 104, 255))
    circle(draw, 122, 138, 73, fill=(88, 60, 32, 255))
    glass = Image.new('RGBA', image.size)
    pen = ImageDraw.Draw(glass)
    for i in range(70):
        k = i / 69
        circle(pen, 122 - 14 * k, 138 - 18 * k, 69 * (1 - k), fill=(round(92 + 150 * k), round(140 + 108 * k), round(168 + 80 * k), 255))
    glare = Image.new('RGBA', image.size)
    for offset, width in ((-10, 16), (18, 7)):
        ImageDraw.Draw(glare).line([((86 + offset) * SCALE, 200 * SCALE), ((150 + offset) * SCALE, 74 * SCALE)], fill=(255, 255, 255, 110), width=width * SCALE)
    glass.alpha_composite(glare)
    mask = Image.new('L', image.size)
    circle(ImageDraw.Draw(mask), 122, 138, 69, fill=255)
    image.paste(glass, (0, 0), Image.composite(glass.getchannel('A'), Image.new('L', image.size), mask))
    # 햇빛 한 점
    draw = ImageDraw.Draw(image)
    for i in range(8):
        a, r = i * pi / 4, 34 if i % 2 == 0 else 17
        draw.line([(92 * SCALE, 104 * SCALE), ((92 + r * cos(a)) * SCALE, (104 + r * sin(a)) * SCALE)], fill=(255, 246, 206, 235), width=4 * SCALE)
    circle(draw, 92, 104, 9, fill=(255, 253, 240, 255))
    save(image, 'iris-signal-mirror')


def untied_knot():
    image, _ = canvas()
    # 세잎 매듭: 위로 지나는 가닥을 나중에 그려 서로 얽혀 보이게 한다
    steps = 720
    points = []
    for i in range(steps + 1):
        t = i / steps * 2 * pi
        x, y, z = sin(t) + 2 * sin(2 * t), cos(t) - 2 * cos(2 * t), -sin(3 * t)
        points.append((128 + x * 31, 122 + y * 31, z))
    draw = ImageDraw.Draw(image)
    chunk = 30
    # 가닥을 토막 내어 아래 것부터: 토막마다 테두리를 먼저 긋고, 속은 이웃 토막까지 넘겨 이음매를 지운다
    for start in sorted(range(0, steps, chunk), key=lambda i: points[i + chunk // 2][2]):
        for i in range(start, start + chunk):
            circle(draw, *points[i][:2], 18, fill=(48, 28, 16, 255))
        for dx, dy, r, color in ((0, 0, 14.5, (142, 88, 48)), (-3, -4, 9, (182, 121, 70)), (-5, -6, 3.5, (222, 170, 112))):
            for i in range(start - 7, start + chunk + 7):
                x, y, z = points[i % steps]
                shade = 0.78 + 0.22 * (z + 1) / 2
                circle(draw, x + dx, y + dy, r, fill=tuple(round(c * shade) for c in color) + (255,))
    save(image, 'untied-knot')


signal_mirror()
untied_knot()
