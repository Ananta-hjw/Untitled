#!/usr/bin/env python3
"""두건 쓴 루안의 8방향 원화에서 런타임 시트와 프레임을 만든다."""
import json
from pathlib import Path
from statistics import median

from PIL import Image


ASSETS = Path(__file__).resolve().parents[1] / 'src/assets/characters/hooded-figure'
DIRECTIONS = {
    'cardinal': ('down', 'left', 'right', 'up'),
    'diagonal': ('down-left', 'down-right', 'up-left', 'up-right'),
}
CELL, ANCHOR_X, ANCHOR_Y = 320, 160, 310


def main() -> None:
    frames, sheets = [], {}
    for group, directions in DIRECTIONS.items():
        file = f'walk_{group}.png'
        sheet = Image.open(ASSETS / file).convert('RGBA')
        assert sheet.size == (4 * CELL, 4 * CELL), file
        alpha = sheet.getchannel('A')
        sheets[file] = {'width': sheet.width, 'height': sheet.height}

        for row, direction in enumerate(directions):
            for pose in range(4):
                x, y = pose * CELL, row * CELL
                left, top, right, bottom = alpha.crop((x, y, x + CELL, y + CELL)).getbbox()
                assert left > 3 and right < CELL - 3 and top > 3 and bottom <= ANCHOR_Y, (direction, pose)
                left, top, right, bottom = left - 3, top - 3, right + 3, ANCHOR_Y + 4
                frames.append({
                    'name': f'{direction}-{pose}', 'sheet': file, 'direction': direction, 'pose': pose,
                    'x': x + left, 'y': y + top, 'w': right - left, 'h': bottom - top,
                    'originX': round((ANCHOR_X - left) / (right - left), 6),
                    'originY': round((ANCHOR_Y - top) / (bottom - top), 6),
                    'bodyHeight': ANCHOR_Y - top - 3, 'scale': 1,
                })
        sheet.resize((768, 768), Image.Resampling.LANCZOS).save(
            ASSETS / f'walk_{group}-60.webp', quality=92, method=6,
        )

    data = {
        'character': 'hooded-figure', 'fps': 8, 'idlePose': 0, 'walkPoses': [1, 2, 3, 2],
        'referenceHeight': median(f['bodyHeight'] for f in frames if f['pose'] == 0),
        'sheets': sheets, 'frames': frames,
    }
    (ASSETS / 'walk_frames.json').write_text(json.dumps(data, indent=2) + '\n')


if __name__ == '__main__':
    main()
