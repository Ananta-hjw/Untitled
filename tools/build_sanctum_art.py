"""Build the temporary art of the northern ruins' inner sanctum (chapter 8).

Until the painted floor and Orwen's seated poses exist, the floor tiles are cut from the
outer ruins' flagstones (darkened, moss removed) and Orwen's seated poses are cut from his
standing picture. Replace the output files in place once real art arrives.
Requires Pillow and numpy. The room rectangles are read from src/world/northSanctum.ts.
"""
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
MAPS = ROOT / 'src/assets/maps'
ORWEN = ROOT / 'src/assets/commanders/orwen'
ICONS = ROOT / 'src/assets/icons/items'
SIZE = (3432, 3000)
TILE = 1144
VOID = (17, 20, 23)
# 외곽 회랑 바닥에서 돌이 깔린 부분
FLAGSTONES = (260, 330, 3180, 1450)
# 네모난 돌을 줄 맞춰 깐 자리 (통로와 결계)
DOORWAYS = [(1616, 1160, 1816, 1200), (1616, 1740, 1816, 1780), (1616, 2540, 1816, 2580), (1616, 2920, 1816, 3000),
            (1090, 2080, 1140, 2280), (2290, 2080, 2340, 2280)]


def rooms():
    text = (ROOT / 'src/world/northSanctum.ts').read_text()
    body = text[text.index('SANCTUM_ROOMS = {'):text.index('} as const satisfies')]
    return [tuple(int(v) for v in m) for m in re.findall(r'left: (\d+), right: (\d+), top: (\d+), bottom: (\d+)', body)]


def ground():
    """돌바닥을 거울처럼 이어 붙여 방마다 깔고, 벽 가까이와 방 밖을 어둡게 한다."""
    with Image.open(MAPS / 'north-ruins-outer/ground.png') as source:
        stone = np.asarray(source.convert('RGB').crop(FLAGSTONES), dtype=np.float32)
    # 이끼의 초록을 빼고 차가운 회색으로 눌러 둔다.
    grey = stone @ np.array([0.34, 0.42, 0.24], dtype=np.float32)
    cool = np.stack([grey * 0.66, grey * 0.70, grey * 0.74], axis=-1)
    cool = cool * 0.86 + stone * 0.10
    sheet = np.concatenate([cool, cool[::-1]], axis=0)
    sheet = np.concatenate([sheet, sheet[:, ::-1]], axis=1)
    floor = Image.fromarray(np.clip(sheet[:SIZE[1] if sheet.shape[0] >= SIZE[1] else None, :SIZE[0]], 0, 255).astype(np.uint8))
    canvas = Image.new('RGB', SIZE)
    for y in range(0, SIZE[1], floor.height):
        canvas.paste(floor, (0, y))
    mask = Image.new('L', SIZE, 0)
    draw = ImageDraw.Draw(mask)
    for left, right, top, bottom in rooms():
        draw.rectangle((left, top, right, bottom), fill=255)
    for box in DOORWAYS:
        draw.rectangle(box, fill=255)
    # 벽 밑으로 갈수록 어두워진다.
    small = mask.resize((SIZE[0] // 8, SIZE[1] // 8)).filter(ImageFilter.GaussianBlur(11)).resize(SIZE, Image.Resampling.BICUBIC)
    shade = np.clip((np.asarray(small, dtype=np.float32) / 255 - 0.42) / 0.55, 0, 1)[..., None] * 0.62 + 0.38
    inside = np.asarray(mask, dtype=np.float32)[..., None] / 255
    pixels = np.asarray(canvas, dtype=np.float32) * shade * inside + np.array(VOID, dtype=np.float32) * (1 - inside)
    image = Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))
    target = MAPS / 'north-ruins-sanctum'
    target.mkdir(parents=True, exist_ok=True)
    tiles = []
    for y in range(0, SIZE[1], TILE):
        for x in range(0, SIZE[0], TILE):
            box = (x, y, min(x + TILE, SIZE[0]), min(y + TILE, SIZE[1]))
            file = f'ground-{len(tiles)}.webp'
            image.crop(box).save(target / file, quality=86, method=6)
            tiles.append({'file': file, 'x': x, 'y': y, 'width': box[2] - x, 'height': box[3] - y})
    (target / 'ground.json').write_text(json.dumps({'sourceWidth': SIZE[0], 'sourceHeight': SIZE[1], 'tiles': tiles}, indent=2) + '\n')
    print(f'sanctum ground: {len(tiles)} tiles, {sum((target / t["file"]).stat().st_size for t in tiles) // 1024} KiB')
    return image


def orwen_seated():
    """서 있는 그림의 치마 아래를 접어 올려 벽에 기대앉은 모습을 만든다. 잠든 그림은 눈을 감긴다."""
    with Image.open(ORWEN / 'sd_idle.png') as source:
        stand = source.convert('RGBA')
    scale = stand.width / 650
    cut = lambda *box: tuple(round(v * scale) for v in box)
    body = stand.crop(cut(100, 0, 545, 560))
    # 지팡이의 아랫부분과 다리를 지운다.
    erase = ImageDraw.Draw(body)
    erase.rectangle(cut(0, 505, 445, 560), fill=(0, 0, 0, 0))
    boots = [stand.crop(cut(214, 545, 292, 640)), stand.crop(cut(332, 545, 432, 640))]
    seat = Image.new('RGBA', cut(445, 580), (0, 0, 0, 0))
    seat.alpha_composite(body)
    for boot, x in zip(boots, (78, 262)):
        seat.alpha_composite(boot, cut(x, 446))
    asleep = seat.copy()
    pen = ImageDraw.Draw(asleep)
    skin, line = (222, 160, 122, 255), (70, 38, 26, 255)
    for x, y, rx, ry in ((239, 118, 17, 9), (302, 128, 15, 8)):
        pen.ellipse(cut(x - rx, y - ry, x + rx, y + ry), fill=skin)
        pen.arc(cut(x - rx + 1, y - ry - 2, x + rx - 1, y + ry - 1), 15, 165, fill=line, width=round(2.6 * scale))
    for name, pose in (('awake', seat), ('asleep', asleep)):
        small = pose.resize((round(pose.width * 300 / pose.height), 300), Image.Resampling.LANCZOS)
        small.save(ORWEN / f'seated-{name}.webp', quality=90, method=6)
        print(f'orwen seated-{name}: {small.size}')


def pillar_core():
    """석주의 심 아이콘 (임시): 모난 돌 안에서 주황빛이 새어 나온다."""
    size = 256
    icon = Image.new('RGBA', (size, size))
    glow = Image.new('RGBA', (size, size))
    ImageDraw.Draw(glow).ellipse((34, 34, 222, 222), fill=(255, 168, 70, 120))
    icon.alpha_composite(glow.filter(ImageFilter.GaussianBlur(20)))
    d = ImageDraw.Draw(icon)
    top, left, right, bottom, middle = (128, 26), (52, 92), (204, 92), (128, 232), (128, 118)
    d.polygon([top, right, middle, left], fill=(168, 172, 166, 255))
    d.polygon([left, middle, bottom, (62, 176)], fill=(112, 118, 116, 255))
    d.polygon([right, middle, bottom, (194, 176)], fill=(84, 90, 92, 255))
    crack = [(128, 62), (112, 98), (136, 124), (116, 156), (132, 204)]
    for width, color in ((26, (214, 96, 32, 255)), (14, (255, 176, 74, 255)), (5, (255, 244, 208, 255))):
        d.line(crack, fill=color, width=width, joint='curve')
    d.line([top, right, (194, 176), bottom, (62, 176), left, top], fill=(48, 46, 46, 255), width=6, joint='curve')
    icon.save(ICONS / 'pillar-core.webp', quality=90, method=6)


def orwen_portrait():
    with Image.open(ORWEN / 'dialogue.png') as source:
        portrait = source.convert('RGBA').crop((95, 0, 929, 1536)).resize((417, 768), Image.Resampling.LANCZOS)
    portrait.save(ORWEN / 'dialogue-768.webp', quality=90, method=6)


if __name__ == '__main__':
    ground()
    orwen_seated()
    orwen_portrait()
    pillar_core()
