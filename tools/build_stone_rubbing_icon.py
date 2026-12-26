"""11장 서브 「할머니의 답장」 기념품 「돌 글자 탁본」의 임시 아이콘. 전용 원화가 오면 파일만 바꾸고 이 도구는 지운다."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import random

OUT = Path(__file__).resolve().parent.parent / 'src/assets/icons/items/stone-rubbing.webp'
SIZE = 1024
random.seed(11)
paper = Image.new('RGBA', (SIZE, SIZE))
d = ImageDraw.Draw(paper)
d.polygon([(170, 220), (840, 150), (880, 800), (210, 880)], fill=(238, 224, 192, 255), outline=(92, 66, 44, 255), width=18)
ink = Image.new('L', (SIZE, SIZE))
i = ImageDraw.Draw(ink)
i.polygon([(255, 300), (775, 245), (802, 715), (285, 780)], fill=225)
# 먹이 묻지 않은 글자 자국: 네 줄의 획
for row in range(4):
    y = 345 + row * 104
    for col in range(4):
        x = 330 + col * 112 + row * 6
        for _ in range(3):
            ax, ay = x + random.randint(0, 60), y + random.randint(-8, 52) - col * 11
            bx, by = (ax + random.randint(26, 58), ay) if random.random() < .55 else (ax, ay + random.randint(26, 48))
            i.line([(ax, ay), (bx, by)], fill=0, width=13)
noise = Image.effect_noise((SIZE, SIZE), 90).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 116 else 120)
mask = Image.composite(ink, Image.new('L', ink.size), noise)
paper.paste(Image.new('RGBA', paper.size, (52, 46, 44, 255)), (0, 0), mask)
d = ImageDraw.Draw(paper)
d.polygon([(840, 150), (752, 160), (846, 250)], fill=(204, 184, 146, 255), outline=(92, 66, 44, 255), width=12)
paper.resize((256, 256), Image.LANCZOS).save(OUT, quality=88, method=6)
