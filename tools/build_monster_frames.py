"""Measure monster movement/attack sheets without modifying source image pixels."""
import argparse
import json
from math import sqrt
from pathlib import Path
from statistics import median

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'src/assets/monsters'
MONSTERS = ['slime', 'waterdrop-mushroom', 'iron-scale-lizard', 'frost-beetle', 'corrosion-executioner',
            'corrosion-tracker', 'ashen-moth', 'swamp-lurker', 'reed-stalker', 'mist-phantom', 'mist-weaver',
            'blink-fairy', 'stone-sentry', 'shoal-toad', 'shoal-glider', 'water-magpie',
            'spring-snail', 'pondweed-creeper', 'drifting-weight', 'channel-keeper', 'ashen-hound', 'undying-gardener']
DIRECTIONS = {
    'cardinal': ['down', 'left', 'right', 'up'],
    'diagonal': ['down-left', 'down-right', 'up-left', 'up-right'],
}
SPECIAL_SHEET_ROWS = {
    'channel-keeper': {'roll.png': [('roll', d) for d in DIRECTIONS['cardinal']]},
    'ashen-hound': {'breath.png': [('breath', d) for d in DIRECTIONS['cardinal']]},
    'undying-gardener': {'skills.png': [
        (skill, 'down-left') for skill in ['water-drop-rain', 'failed-heal', 'rain-veil', 'water-pillar']
    ]},
}
# Move crop seams into transparent gaps without shifting the drawing origin.
COLUMN_EDGES = {
    ('corrosion-executioner', 'attack_diagonal.png', 0): [0, 314, 620, 940, 1254],
    ('ashen-moth', 'attack_diagonal.png', 2): [0, 314, 620, 940, 1254],
    ('ashen-moth', 'attack_diagonal.png', 3): [0, 314, 620, 940, 1254],
}


def build(name):
    frames, sheets, rows = [], {}, []
    sheet_rows = {
        f'{animation}_{kind}.png': [(animation, d) for d in directions]
        for animation in ('walk', 'attack')
        for kind, directions in DIRECTIONS.items()
    }
    sheet_rows.update(SPECIAL_SHEET_ROWS.get(name, {}))
    for filename, row_types in sheet_rows.items():
        with Image.open(ROOT / name / filename) as image:
            assert image.mode == 'RGBA', (name, filename, 'RGBA required')
            alpha = image.getchannel('A')
            assert sum(alpha.histogram()[:8]) > image.width * image.height * .25, (name, filename, 'Background is not transparent')
            sheets[filename] = {'width': image.width, 'height': image.height}
            for row, (animation, direction) in enumerate(row_types):
                poses = []
                for col in range(4):
                    nominal_left = round(col * image.width / 4)
                    edges = COLUMN_EDGES.get((name, filename, row))
                    left, right = edges[col:col + 2] if edges else (nominal_left, round((col + 1) * image.width / 4))
                    top, bottom = round(row * image.height / 4), round((row + 1) * image.height / 4)
                    mask = alpha.crop((left, top, right, bottom)).point(lambda a: 255 if a >= 128 else 0)
                    bounds = mask.getbbox()
                    assert bounds, (name, filename, row, col, 'Empty frame')
                    x0, y0, x1, y1 = bounds
                    assert x0 > 0 and y0 > 0 and x1 < mask.width and y1 < mask.height, (name, filename, row, col, 'Art touches cell boundary')
                    poses.append((left, top, mask, bounds, nominal_left - left))
                idle = poses[0]
                # Fixed per-row idle pivot preserves squish, forward lean and attack reach.
                pivot_x = (idle[3][0] + idle[3][2]) / 2
                baseline = idle[3][3]
                area = idle[2].histogram()[255]
                rows.append((filename, animation, direction, area, pivot_x, baseline, poses))
    reference_area = median(r[3] for r in rows if r[0] == 'walk_cardinal.png')
    extents = []
    for filename, animation, direction, area, pivot_x, baseline, poses in rows:
        # Area is more stable than head/height for blobs, long-tailed reptiles and shells.
        # One scale per direction, shared across all its poses: never normalize a squashed pose.
        scale = sqrt(reference_area / area)
        for pose, (left, top, mask, bounds, pivot_offset) in enumerate(poses):
            frame_pivot = pivot_x + pivot_offset
            x0, y0, x1, y1 = bounds
            x, y = max(0, x0 - 3), max(0, y0 - 3)
            width = min(mask.width, x1 + 3) - x
            height = min(mask.height, y1 + 3) - y
            frames.append({
                'name': f'{animation}-{direction}-{pose}', 'animation': animation,
                'direction': direction, 'pose': pose, 'sheet': filename,
                'x': left + x, 'y': top + y, 'w': width, 'h': height,
                'originX': round((frame_pivot - x) / width, 6),
                'originY': round((baseline - y) / height, 6), 'scale': round(scale, 6),
            })
            extents.append(((x - frame_pivot) * scale, (y - baseline) * scale,
                            (x + width - frame_pivot) * scale, (y + height - baseline) * scale))
    data = {
        'monster': name, 'referenceArea': reference_area,
        'bounds': {'left': min(e[0] for e in extents), 'top': min(e[1] for e in extents),
                   'right': max(e[2] for e in extents), 'bottom': max(e[3] for e in extents)},
        'animations': {
            'idle': {'fps': 8, 'poses': [0], 'source': 'walk', 'loop': True},
            'walk': {'fps': 8, 'poses': [1, 2, 3, 2], 'source': 'walk', 'loop': True},
            'attack': {'fps': 8, 'poses': [0, 1, 1, 2, 3, 0, 0, 0], 'source': 'attack',
                       'loop': False, 'windupPose': 1, 'strikePose': 2, 'recoveryPose': 3},
        },
        'sheets': sheets, 'frames': frames,
        'anchorNote': 'Fixed idle silhouette center and baseline per direction; scales measured from idle area. Verify contact and projectile origins on game integration.',
    }
    if name == 'blink-fairy':
        data['animations']['walk'] = {'fps': 10, 'poses': [0, 1, 2, 3], 'source': 'walk', 'loop': True}
    if name in ('shoal-toad', 'water-magpie'):
        data['animations']['walk']['poses'] = [0, 1, 2, 3]
    if name == 'ashen-moth':
        data['anchorNote'] = 'Fixed idle silhouette pivot per direction for hover and attack. Flight height and lunge travel are applied in-game.'
    (ROOT / name / 'animation_frames.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print(f'{name}: {len(frames)} frames across {len(sheets)} sheets')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--monsters', nargs='+', choices=MONSTERS + ['fog-crow', 'mud-maw'], default=MONSTERS)
    for monster in parser.parse_args().monsters:
        build(monster)
