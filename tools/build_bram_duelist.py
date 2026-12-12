#!/usr/bin/env python3
"""4장 오해의 결투의 브람(monster kind 'bram-duelist')이 쓸 몬스터 그림을 만든다.

걷기·공격·방어 원화를 몬스터 스프라이트 형식으로 변환한다.
Pillow 필요. 저장소 뿌리에서: python3 tools/build_bram_duelist.py
"""
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'src/assets/characters/bram'
TARGET = ROOT / 'src/assets/monsters/bram-duelist'
ART = ROOT / 'src/assets/chapter4/bram'
CARDINAL = ('down', 'left', 'right', 'up')
DIAGONALS = {'left': ('down-left', 'up-left'), 'right': ('down-right', 'up-right')}


def pack_sheet(name, cols, rows, count, height, describe, flip=False):
    source = Image.open(ART / f'{name}.png').convert('RGBA')
    width, total_h = source.size
    frames = []
    for i in range(count):
        col, row = i % cols, i // cols
        x, y = round(col * width / cols), round(row * total_h / rows)
        w, h = round((col + 1) * width / cols) - x, round((row + 1) * total_h / rows) - y
        cell = source.crop((x, y, x + w, y + h))
        if flip:
            cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            source.paste(cell, (x, y))
        alpha = cell.getchannel('A').point(lambda a: 255 if a >= 100 else 0)
        _, top, _, bottom = alpha.getbbox()
        left_foot, _, right_foot, _ = alpha.crop((0, max(0, bottom - 28), w, bottom)).getbbox()
        rect = dict(sheet=f'{name}.png', x=x, y=y, w=w, h=h,
                    originX=(left_foot + right_foot) / (2 * w), originY=bottom / h,
                    scale=height / (bottom - top))
        frames.extend({**rect, **desc} for desc in describe(i))
    source.thumbnail((900, 900), Image.Resampling.LANCZOS)
    source.save(TARGET / f'{name}.webp', quality=88, method=6)
    return {'width': width, 'height': total_h}, frames


def strikes(i):
    direction, pose = CARDINAL[i // 4], i % 4
    return [dict(name=f'attack-{d}-{pose}', animation='attack', direction=d, pose=pose)
            for d in (direction, *DIAGONALS.get(direction, ()))]


def defense(i):
    return [dict(name=f'bram-defense-down-left-{i}', animation='skill', direction='down-left', pose=i)]


def main() -> None:
    data = json.loads((SOURCE / 'walk_frames.json').read_text(encoding='utf-8'))
    TARGET.mkdir(parents=True, exist_ok=True)
    frames = []
    for f in data['frames']:
        walk = {
            'name': f"walk-{f['direction']}-{f['pose']}",
            'animation': 'walk',
            'direction': f['direction'],
            'pose': f['pose'],
            'sheet': f['sheet'],
            'x': f['x'], 'y': f['y'], 'w': f['w'], 'h': f['h'],
            'originX': f['originX'], 'originY': f['originY'],
            'scale': f['scale'],
        }
        frames.append(walk)
    height = max(f['h'] * f['scale'] for f in frames if f['pose'] == 0)
    attack, attack_frames = pack_sheet('attack_cardinal', 4, 4, 16, height, strikes)
    guard, guard_frames = pack_sheet('defense-orders', 3, 2, 3, height, defense, flip=True)
    def gestures(i):
        action = 'bram-shove' if i < 3 else 'bram-shout'
        pose = i % 3
        return [dict(name=f'{action}-down-left-{pose}', animation=action, direction='down-left', pose=pose)]
    gestures_sheet, gesture_frames = pack_sheet('shove-shout-source', 3, 2, 6, height, gestures)
    frames.extend(attack_frames + guard_frames + gesture_frames)
    out = {
        'monster': 'bram-duelist',
        'note': 'tools/build_bram_duelist.py가 브람의 보행·검술·방어 원화를 사용한다.',
        'animations': {
            'idle': {'fps': 8, 'poses': [0], 'source': 'walk', 'loop': True},
            'walk': {'fps': data.get('fps', 8), 'poses': data.get('walkPoses', [1, 2, 3, 2]), 'source': 'walk', 'loop': True},
        },
        'sheets': {**data['sheets'], 'attack_cardinal.png': attack, 'defense-orders.png': guard, 'shove-shout-source.png': gestures_sheet},
        'frames': frames,
    }
    (TARGET / 'animation_frames.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    # 게임은 줄인 시트(60%)를 읽는다. 프레임 좌표는 원본 크기 그대로 두고 MonsterSprite가 비율을 맞춘다.
    for sheet in data['sheets']:
        stem = Path(sheet).stem
        shutil.copyfile(SOURCE / f'{stem}-60.webp', TARGET / f'{stem}.webp')
    print(f'{len(frames)} frames → {TARGET.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
