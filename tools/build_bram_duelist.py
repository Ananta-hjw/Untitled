#!/usr/bin/env python3
"""4장 오해의 결투의 브람(monster kind 'bram-duelist')이 쓸 몬스터 그림을 만든다.

브람은 아직 공격 시트가 없다(docs/story-chapter4.md "정할 것"). 그래서 브람의 걷기 시트
(src/assets/characters/bram/walk_*-60.webp, 원본 좌표는 walk_frames.json)를 몬스터 그림 형식
(src/assets/monsters/bram-duelist/animation_frames.json + walk_*.webp)으로 옮긴다.
공격 칸(attack-<방향>-0..3)은 걷기 자세를 다시 쓴다: 선 자세(0), 예비 동작은 내딛기 전(2), 치는 순간은 크게 내디딘 발(1),
되돌림은 선 자세(0). 칼빛은 combat/BramDuelFx.ts가 코드로 그린다.
공격 시트가 생기면 이 스크립트 대신 다른 몬스터처럼 attack_*.webp와 프레임을 넣으면 된다.

표준 라이브러리만 쓴다. 저장소 뿌리에서: python3 tools/build_bram_duelist.py
"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'src/assets/characters/bram'
TARGET = ROOT / 'src/assets/monsters/bram-duelist'
# 공격 칸 → 다시 쓸 걷기 자세
ATTACK_POSES = {0: 0, 1: 2, 2: 1, 3: 0}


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
    by_name = {f['name']: f for f in frames}
    for f in list(frames):
        for attack, walk_pose in ATTACK_POSES.items():
            if f['pose'] != walk_pose:
                continue
            frames.append({**f, 'name': f"attack-{f['direction']}-{attack}", 'animation': 'attack', 'pose': attack})
    assert all(f"walk-{d}-0" in by_name for d in ('down', 'up', 'left', 'right'))
    out = {
        'monster': 'bram-duelist',
        'note': 'tools/build_bram_duelist.py가 브람의 걷기 시트에서 만든다. 공격 칸은 걷기 자세를 다시 쓴다.',
        'animations': {
            'idle': {'fps': 8, 'poses': [0], 'source': 'walk', 'loop': True},
            'walk': {'fps': data.get('fps', 8), 'poses': data.get('walkPoses', [1, 2, 3, 2]), 'source': 'walk', 'loop': True},
        },
        'sheets': data['sheets'],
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
