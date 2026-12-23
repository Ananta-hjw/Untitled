#!/usr/bin/env python3
"""6장 서브 「돌아온 제자의 검」의 루안(monster kind 'ruan-duelist')이 쓸 몬스터 그림을 만든다.

걷기는 마을 사람 루안의 시트를, 겨누기·베기는 습격의 밤 전투 원화(combat.webp)를 좌우로 뒤집어 쓴다.
Pillow 필요. 저장소 뿌리에서: python3 tools/build_ruan_duelist.py
"""
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'src/assets/characters/ruan'
TARGET = ROOT / 'src/assets/monsters/ruan-duelist'
CELL = (512, 384)
# 시트의 칸: 자세(방어, 공격)와 뒤집음
CELLS = [('guard', False), ('attack', False), ('guard', True), ('attack', True)]
RIGHT = ('right', 'down-right', 'up-right', 'down')
LEFT = ('left', 'down-left', 'up-left', 'up')
# 공격 자세 번호: 0·1 겨누기, 2 베기, 3 거두기
POSES = {0: 'guard', 1: 'guard', 2: 'attack', 3: 'attack'}


def main() -> None:
    walk = json.loads((SOURCE / 'walk_frames.json').read_text(encoding='utf-8'))
    TARGET.mkdir(parents=True, exist_ok=True)
    frames = [{'name': f"walk-{f['direction']}-{f['pose']}", 'animation': 'walk',
               **{k: f[k] for k in ('direction', 'pose', 'sheet', 'x', 'y', 'w', 'h', 'originX', 'originY', 'scale')}}
              for f in walk['frames']]
    standing = max(f['h'] * f['scale'] for f in frames if f['pose'] == 0)

    w, h = CELL
    sheet = Image.new('RGBA', (w * 2, h * 2))
    rects = {}
    for i, (pose, flip) in enumerate(CELLS):
        cell = Image.open(SOURCE / f'{pose}.webp').convert('RGBA')
        if flip:
            cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        x, y = i % 2 * w, i // 2 * h
        sheet.paste(cell, (x, y))
        # 두 발의 가운데를 기준점으로 잡는다(칼끝은 빼고 맨 아래 띠만 본다).
        alpha = cell.getchannel('A').point(lambda a: 255 if a >= 100 else 0)
        bottom = alpha.getbbox()[3]
        left, _, right, _ = alpha.crop((0, bottom - 24, w, bottom)).getbbox()
        rects[(pose, flip)] = dict(x=x, y=y, w=w, h=h, originX=(left + right) / (2 * w), originY=bottom / h)
    # 방어 자세의 머리끝에서 발끝까지를 선 키의 95%로 맞춘다(무릎을 조금 굽힌 자세).
    guard = Image.open(SOURCE / 'guard.webp').convert('RGBA').getchannel('A').getbbox()
    scale = standing * 0.95 / (guard[3] - guard[1])
    for directions, flip in ((RIGHT, False), (LEFT, True)):
        for direction in directions:
            for number, pose in POSES.items():
                frames.append({'name': f'attack-{direction}-{number}', 'animation': 'attack', 'direction': direction,
                               'pose': number, 'sheet': 'attack.png', **rects[(pose, flip)], 'scale': scale})
    sheet.save(TARGET / 'attack.webp', quality=88, method=6)
    out = {
        'monster': 'ruan-duelist',
        'note': 'tools/build_ruan_duelist.py가 루안의 걷기·전투 원화로 만든다.',
        'animations': {
            'idle': {'fps': 8, 'poses': [0], 'source': 'walk', 'loop': True},
            'walk': {'fps': walk['fps'], 'poses': walk['walkPoses'], 'source': 'walk', 'loop': True},
        },
        'sheets': {**walk['sheets'], 'attack.png': {'width': w * 2, 'height': h * 2}},
        'frames': frames,
    }
    (TARGET / 'animation_frames.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for name in walk['sheets']:
        stem = Path(name).stem
        shutil.copyfile(SOURCE / f'{stem}-60.webp', TARGET / f'{stem}.webp')
    print(f'{len(frames)} frames → {TARGET.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
