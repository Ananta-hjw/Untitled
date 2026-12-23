#!/usr/bin/env python3
"""「사라지는 호박파이」의 두건 쓴 사람(임시 그림)을 만든다.

순례자(pilgrim-a)의 걷기 시트에서 망토를 어두운 색으로 물들이고 머리에 두건을 덮어 그린다. 원본 시트는 고치지 않는다.
전용 그림이 생기면 src/assets/characters/hooded-figure/ 의 파일만 바꾸면 된다.

실행: python3 tools/build_hooded_figure.py  (Pillow, numpy 필요)
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / 'src/assets/characters'
SOURCE, OUT = ROOT / 'pilgrim-a', ROOT / 'hooded-figure'
SCALE = 0.6           # walk_*-60.webp의 배율
HEAD = 0.415          # 발끝까지의 키에서 머리(두건으로 덮는 부분)의 몫
K = 6                 # 크게 그려 줄여 가장자리를 매끈하게 한다
DARK, LIGHT = np.array([34, 26, 26]), np.array([148, 118, 92])
# 얼굴이 보이는 쪽: 두건 너비에 대한 가로 자리와 너비 (뒷모습은 없음)
FACE = {'down': (0.5, 0.50), 'down-left': (0.36, 0.42), 'down-right': (0.64, 0.42), 'left': (0.24, 0.30), 'right': (0.76, 0.30)}


def cloak(rgb: np.ndarray) -> np.ndarray:
    """밝은 망토를 어두운 천으로: 밝기만 남기고 두 색 사이로 옮긴다."""
    lum = (rgb @ np.array([0.3, 0.59, 0.11]) / 255.0)[..., None]
    return DARK + (LIGHT - DARK) * np.clip(lum * 1.05 - 0.08, 0, 1)


def smooth(points, steps=10):
    """닫힌 점들을 부드럽게 잇는다 (캣멀-롬)."""
    n, out = len(points), []
    for i in range(n):
        p0, p1, p2, p3 = (np.array(points[(i + j) % n]) for j in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, steps, endpoint=False):
            out.append(tuple(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)))
    return out


def hooded(cell: Image.Image, direction: str) -> Image.Image:
    px = np.asarray(cell).astype(float)
    alpha = px[..., 3]
    rows = np.where(alpha.max(axis=1) > 60)[0]
    top, bottom = rows[0], rows[-1]
    neck = int(top + (bottom - top) * HEAD)
    body = px.copy()
    body[..., :3] = cloak(px[..., :3])
    base = Image.fromarray(body.clip(0, 255).astype(np.uint8), 'RGBA')

    cols = np.where(alpha[top:neck].max(axis=0) > 60)[0]
    left, right = cols[0], cols[-1]
    w, h, cx = right - left, neck - top, (left + right) / 2
    lean = {'left': -1, 'right': 1, 'down-left': -0.5, 'down-right': 0.5, 'up-left': -0.5, 'up-right': 0.5}.get(direction, 0)
    # 이마 쪽은 둥글고 뒤로 살짝 뾰족하며, 아래는 어깨 위로 퍼지는 두건의 윤곽 (머리 상자에 대한 비율)
    outline = [(0.5 - lean * 0.16, -0.03), (0.80 - lean * 0.06, 0.10), (0.99, 0.42), (0.95, 0.74), (0.98, 1.02), (0.74, 1.13),
               (0.5, 1.17), (0.26, 1.13), (0.02, 1.02), (0.05, 0.74), (0.01, 0.42), (0.20 - lean * 0.06, 0.10)]
    curve = [((left + w * u) * K, (top + h * v) * K) for u, v in smooth(outline)]
    size = (cell.width * K, cell.height * K)
    mask = Image.new('L', size)
    ImageDraw.Draw(mask).polygon(curve, fill=255)
    # 음영: 왼쪽 위에서 드는 빛을 머리 둥근 면에 비추고, 가장자리는 어둡게 둔다.
    yy, xx = np.mgrid[0:size[1], 0:size[0]]
    u, v = (xx / K - left) / w, (yy / K - top) / h
    light = 0.62 - 0.55 * np.hypot(u - 0.36, (v - 0.26) * 0.9) + 0.05 * np.sin(u * 19 + v * 5) * np.clip(v, 0, 1)
    rim = np.asarray(mask.filter(ImageFilter.GaussianBlur(K * 2.2))).astype(float) / 255
    light = np.clip(light, 0, 1) * np.clip(rim * 2 - 0.85, 0, 1)
    cloth = DARK + (LIGHT - DARK) * light[..., None]
    if direction in FACE:
        fx, fw = FACE[direction]
        opening = Image.new('L', size)
        x, y, rx, ry = left + w * fx, top + h * 0.66, w * fw / 2, h * 0.33
        ImageDraw.Draw(opening).ellipse([(x - rx) * K, (y - ry) * K, (x + rx) * K, (y + ry) * K], fill=255)
        hem = np.asarray(opening.filter(ImageFilter.MaxFilter(K * 2 + 1)).filter(ImageFilter.GaussianBlur(K * 0.6))).astype(float)[..., None] / 255
        hole = np.asarray(opening.filter(ImageFilter.GaussianBlur(K * 0.8))).astype(float)[..., None] / 255
        cloth = cloth * (1 - hem) + (DARK + (LIGHT - DARK) * 0.72) * hem
        cloth = cloth * (1 - hole) + np.array([20, 14, 16]) * hole
    big = Image.fromarray(np.dstack([cloth.clip(0, 255), np.asarray(mask)]).astype(np.uint8), 'RGBA').resize(cell.size, Image.LANCZOS)
    # 머리카락이 두건 밖으로 비치지 않게 머리 부분을 먼저 지운다.
    arr = np.asarray(base).copy()
    arr[:neck - 3, :, 3] = 0
    base = Image.fromarray(arr, 'RGBA')
    base.alpha_composite(big)
    return base


def main() -> None:
    OUT.mkdir(exist_ok=True)
    data = json.loads((SOURCE / 'walk_frames.json').read_text())
    for name in ('walk_cardinal', 'walk_diagonal'):
        sheet = Image.open(SOURCE / f'{name}-60.webp').convert('RGBA')
        out = Image.new('RGBA', sheet.size)
        for f in data['frames']:
            if f['sheet'] != f'{name}.png':
                continue
            x, y, w, h = (round(f[key] * SCALE) for key in 'xywh')
            out.paste(hooded(sheet.crop((x, y, x + w, y + h)), f['direction']), (x, y))
        out.save(OUT / f'{name}-60.webp', quality=92, method=6)
    data['character'] = 'hooded-figure'
    (OUT / 'walk_frames.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
