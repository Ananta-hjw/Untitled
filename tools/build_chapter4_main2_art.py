"""Prepare runtime WebP and measured frames from the Chapter 4 Main 2 source art."""
import json
import sys
from pathlib import Path
from PIL import Image
sys.dont_write_bytecode = True

import build_monster_frames as monsters
import build_npc_frames as npcs

ASSETS = npcs.ASSETS
SOURCE = ASSETS / 'chapter4/main2'


def save(source, target, size=None, trim=False):
    target.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as im:
        if trim:
            im = im.crop(im.getchannel('A').point(lambda a: 255 if a >= 24 else 0).getbbox())
        if size:
            im.thumbnail(size, Image.Resampling.LANCZOS)
        im.save(target, quality=88, method=6)
        return im.size


def mark_right_facing(path, actions):
    """곰의 기술 원화는 오른쪽을 본다: 게임이 왼쪽을 볼 때 뒤집도록 `flip`을 남긴다."""
    data = json.loads(path.read_text(encoding='utf-8'))
    for frame in data['frames']:
        if frame.get('animation') in actions:
            frame['flip'] = True
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def build():
    for sub in ['post-village', 'tavern', 'messenger-outpost']:
        for path in (SOURCE / sub).rglob('*.png'):
            if path.parent.name == 'objects' or path.stem.endswith('ground'):
                save(path, path.with_suffix('.webp'), trim=path.parent.name == 'objects' and not any(
                    name in path.stem for name in ('entrance-', 'backroom-door-')))
    for name in ['gord', 'tavernkeeper']:
        folder = SOURCE / 'characters' / name
        size = save(folder / 'sd_idle.png', folder / 'sd_idle-256.webp', (256, 256), True)
        (folder / 'sd_idle.json').write_text(json.dumps(dict(width=size[0], height=size[1], originX=.5, originY=1)) + '\n')
        save(folder / 'dialogue.png', folder / 'dialogue.webp', (512, 768), True)
        if name == 'gord':
            npcs.build(name, folder.parent)
            for sheet in npcs.SHEETS:
                save(folder / sheet, folder / f'{Path(sheet).stem}-60.webp', (752, 752))
    for name, special, actions in [
        ('snowdrift-mole', 'burrow-emerge-source.png', ('burrow', 'emerge')),
        ('rock-shell', 'guard-break-source.png', ('shell-guard', 'shell-break')),
        ('frost-mane', 'skills-source.png', ('bear-slam', 'bear-charge', 'bear-roar')),
    ]:
        monsters.ROOT = ASSETS / 'monsters' if name == 'frost-mane' else SOURCE / 'monsters'
        folder = monsters.ROOT / name
        monsters.SPECIAL_SHEET_ROWS[name] = {special: [(action, 'down-left') for action in actions]}
        monsters.build(name, optional_attack=name == 'frost-mane')
        if name == 'frost-mane':
            mark_right_facing(folder / 'animation_frames.json', actions)
        for path in folder.glob('*.png'):
            save(path, path.with_suffix('.webp'), (1024, 1024), trim=path.stem.startswith(('sd_idle', 'mound-')))
    for name in ['dispatch-box', 'razen-note']:
        save(SOURCE / f'items/{name}.png', SOURCE / f'items/{name}.webp', (256, 256))


if __name__ == '__main__':
    build()
