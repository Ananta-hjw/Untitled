#!/usr/bin/env python3
"""루안의 걷기와 6장 전용 대련 원화를 몬스터 런타임 아틀라스로 묶는다.

Pillow 필요. 저장소 뿌리에서: python3 tools/build_ruan_duelist.py
"""
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'src/assets/characters/ruan'
TARGET = ROOT / 'src/assets/monsters/ruan-duelist'
CELL = 512
RUNTIME_CELL = 320
POSES = 6
# 걷기에 맞춰 쓰는 조준·칼끝 낮추기·베기·회수·돌려 베기·흘려 막기 순서.
# 원화에서 검을 빼고 잰 대기 자세의 키와, 각 칸의 발 디딘 자리.
VIEWS = {
    'down': (476, [(255, 487), (255, 487), (234, 491), (248, 487), (224, 485), (255, 487)]),
    'right': (466, [(202, 479), (204, 479), (224, 479), (200, 479), (198, 479), (200, 479)]),
    'up': (454, [(224, 486), (226, 486), (231, 485), (240, 490), (221, 482), (241, 488)]),
}
DIRECTIONS = {
    'right': ('right', False), 'left': ('right', True),
    'down': ('down', False), 'down-right': ('down', False), 'down-left': ('down', True),
    'up': ('up', False), 'up-right': ('up', False), 'up-left': ('up', True),
}


def main() -> None:
    walk = json.loads((SOURCE / 'walk_frames.json').read_text(encoding='utf-8'))
    TARGET.mkdir(parents=True, exist_ok=True)
    frames = [{'name': f"walk-{f['direction']}-{f['pose']}", 'animation': 'walk',
               **{k: f[k] for k in ('direction', 'pose', 'sheet', 'x', 'y', 'w', 'h', 'originX', 'originY', 'scale')}}
              for f in walk['frames']]
    standing = max(f['h'] * f['scale'] for f in frames if f['pose'] == 0)

    sheet = Image.new('RGBA', (RUNTIME_CELL * POSES, RUNTIME_CELL * len(VIEWS)))
    positions = {}
    for row, (view, (body_height, anchors)) in enumerate(VIEWS.items()):
        source = Image.open(TARGET / f'duel-{view}-source.png').convert('RGBA')
        source.putalpha(source.getchannel('A').point(lambda a: max(0, round((a - 12) * 255 / 243))))
        for pose, (foot_x, foot_y) in enumerate(anchors):
            x, y = pose % 3 * CELL, pose // 3 * CELL
            tile = source.crop((x, y, x + CELL, y + CELL))
            x, y = pose * RUNTIME_CELL, row * RUNTIME_CELL
            sheet.alpha_composite(tile.resize((RUNTIME_CELL, RUNTIME_CELL), Image.Resampling.LANCZOS), (x, y))
            positions[view, pose] = dict(x=x, y=y, w=RUNTIME_CELL, h=RUNTIME_CELL,
                                         originX=foot_x / CELL, originY=foot_y / CELL,
                                         scale=standing / body_height * CELL / RUNTIME_CELL)

    def add_frame(animation, direction, index, view, pose, flip):
        frames.append(dict(name=f'{animation}-{direction}-{index}', animation=animation, direction=direction, pose=index,
                           sheet='attack.png', flip=flip, **positions[view, pose]))

    for direction, (view, flip) in DIRECTIONS.items():
        for pose in range(POSES):
            add_frame('ruan-duel', direction, pose, view, pose, flip)
        for index, pose in enumerate((0, 0, 2, 3)):
            add_frame('attack', direction, index, view, pose, flip)

    sheet.save(TARGET / 'attack.webp', quality=92, method=5)
    out = {
        'monster': 'ruan-duelist',
        'note': 'tools/build_ruan_duelist.py가 루안의 걷기·대련 원화로 만든다.',
        'animations': {
            'idle': {'fps': 8, 'poses': [0], 'source': 'walk', 'loop': True},
            'walk': {'fps': walk['fps'], 'poses': walk['walkPoses'], 'source': 'walk', 'loop': True},
        },
        'sheets': {**walk['sheets'], 'attack.png': {'width': sheet.width, 'height': sheet.height}},
        'frames': frames,
    }
    (TARGET / 'animation_frames.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for name in walk['sheets']:
        stem = Path(name).stem
        shutil.copyfile(SOURCE / f'{stem}-60.webp', TARGET / f'{stem}.webp')
    print(f'{len(frames)} frames → {TARGET.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
