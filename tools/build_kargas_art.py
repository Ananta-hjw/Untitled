"""카르가스 원화에서 발 기준점과 뿔의 불씨 위치를 재어 런타임 아틀라스를 만든다."""
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parents[1] / 'src/assets/monsters/kargas'
SHEET = 'walk_cardinal.png'
# 측정 좌표는 768×512 검토 이미지 기준. 원화는 두 배 크기다.
# 몸 중심과 뿔을 따라가는 불씨 네 점. 정면에서는 반대쪽 뿔에도 같은 점을 밝힌다.
STANCE = [
    (124, ((93, 75), (68, 66), (76, 46), (92, 48)), 125),
    (385, ((421, 68), (412, 38), (444, 33), (451, 63)), None),
    (645, ((616, 53), (597, 43), (597, 24), (613, 17)), 651),
    (120, ((145, 355), (118, 329), (137, 307), (158, 332)), None),
    (384, ((447, 297), (445, 276), (467, 278), (469, 302)), None),
    (634, ((678, 416), (649, 397), (657, 372), (681, 377)), None),
]
CARDINAL = [
    (126, ((94, 79), (70, 72), (78, 47), (97, 54)), 127),
    (383, ((351, 79), (326, 71), (336, 48), (354, 54)), 384),
    (639, ((606, 79), (583, 71), (591, 47), (609, 54)), 640),
    (125, ((88, 310), (68, 304), (76, 287), (93, 273)), 126),
    (383, ((342, 310), (322, 302), (332, 285), (350, 273)), 383),
    (639, ((598, 310), (577, 302), (587, 285), (606, 273)), 639),
]
DIAGONAL = [
    (113, ((135, 111), (108, 88), (118, 48), (148, 57)), None),
    (371, ((395, 115), (370, 95), (383, 56), (413, 63)), None),
    (627, ((649, 113), (625, 89), (640, 49), (669, 60)), None),
    (113, ((172, 318), (166, 297), (183, 281), (191, 300)), None),
    (374, ((432, 321), (424, 300), (436, 284), (448, 302)), None),
    (630, ((694, 319), (682, 294), (693, 278), (707, 295)), None),
]
FRONT = [
    (112, ((149, 148), (119, 142), (130, 107), (157, 107)), None),
    (365, ((425, 150), (396, 131), (403, 103), (436, 112)), None),
    (619, ((656, 125), (622, 119), (627, 87), (658, 87)), None),
    (104, ((150, 312), (120, 305), (122, 269), (151, 271)), None),
    (371, ((421, 400), (393, 383), (399, 357), (431, 367)), None),
    (625, ((661, 331), (635, 313), (650, 281), (670, 286)), None),
]
REAR = [
    (118, ((154, 159), (134, 144), (145, 111), (174, 117)), None),
    (368, ((435, 129), (419, 112), (427, 86), (446, 90)), None),
    (629, ((655, 90), (638, 72), (641, 44), (665, 50)), None),
    (114, ((139, 309), (120, 290), (129, 265), (150, 272)), None),
    (377, ((412, 402), (396, 381), (407, 351), (431, 358)), None),
    (628, ((661, 321), (643, 306), (647, 275), (672, 281)), None),
]
SIDE = [
    (113, ((159, 101), (135, 78), (149, 50), (174, 60)), None),
    (372, ((416, 102), (389, 78), (404, 51), (427, 60)), None),
    (626, ((674, 103), (646, 80), (659, 52), (687, 61)), None),
    (139, ((100, 333), (75, 337), (80, 300), (105, 298)), 138),
    (384, ((345, 300), (334, 296), (339, 285), (353, 278)), 384),
    (626, ((666, 348), (640, 330), (648, 294), (674, 297)), None),
]
BROKEN = [
    (117, (), None), (375, (), None), (643, (), None),
    (120, (), None), (359, (), None), (632, (), None),
]
SOURCES = {
    'stance': (STANCE, ((0, 250, 548, 768), (0, 260, 511, 768))),
    'cardinal-walk': (CARDINAL, ((0, 256, 512, 768),) * 2),
    'diagonal-walk': (DIAGONAL, ((0, 256, 512, 768),) * 2),
    'front-attacks': (FRONT, ((0, 226, 521, 768), (0, 233, 514, 768))),
    'rear-attacks': (REAR, ((0, 247, 515, 768), (0, 240, 508, 768))),
    'broken-horn': (BROKEN, ((0, 227, 525, 768), (0, 248, 505, 768))),
    'side': (SIDE, ((0, 256, 512, 768),) * 2),
}


def cut_sprites(stem, measurements, bounds):
    source = Image.open(ART / f'{stem}-source.png').convert('RGBA')
    assert source.size == (1536, 1024)
    for i, (center, horn, mirror) in enumerate(measurements):
        row, col = divmod(i, 3)
        left, right = bounds[row][col:col + 2]
        top, bottom = ((0, 250), (250, 512))[row]
        image = source.crop((left * 2, top * 2, right * 2, bottom * 2))
        alpha = image.getchannel('A')
        solid = alpha.point(lambda value: 255 if value >= 82 else 0)
        x1, y1, x2, y2 = solid.getbbox()
        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
        # 원화에서 이웃 칸의 갈기 끝이 넘어와도 몸에 붙은 픽셀만 남긴다.
        seed_x = min((x for x in range(x1, x2) if solid.getpixel((x, cy))), key=lambda x: abs(x - cx))
        ImageDraw.floodfill(solid, (seed_x, cy), 128)
        mask = solid.point(lambda value: 255 if value == 128 else 0).filter(ImageFilter.MaxFilter(5))
        clean = ImageChops.multiply(alpha, mask).point(lambda value: value if value >= 32 else 0)
        image.putalpha(clean)
        x1, y1, x2, y2 = clean.getbbox()
        image = image.crop((x1, y1, x2, y2))
        x0, y0 = left * 2 + x1, top * 2 + y1
        marks = []
        if horn:
            marks.append(horn)
        if mirror is not None:
            marks.append(tuple((2 * mirror - x, y) for x, y in horn))
        marks = [[[round((x * 2 - x0) / image.width, 4), round((y * 2 - y0) / image.height, 4)] for x, y in line] for line in marks]
        yield image, (center * 2 - x0) / image.width, marks


def build():
    frames = {}
    slots = {}
    sprites = {stem: list(cut_sprites(stem, *settings)) for stem, settings in SOURCES.items()}
    runtime = Image.new('RGBA', (3600, 3640))
    for stem, images in sprites.items():
        for index, (image, origin_x, horns) in enumerate(images):
            slot = len(slots)
            x, y = slot % 6 * 600 + 8, slot // 6 * 520 + 8
            assert image.width < 584 and image.height < 504, (stem, index, image.size)
            runtime.alpha_composite(image, (x, y))
            slots[(stem, index)] = dict(x=x, y=y, w=image.width, h=image.height, originX=round(origin_x, 4),
                                         originY=round(1 - 2 / image.height, 4), scale=1, horns=horns)

    def frame(animation, direction, index, source, flip):
        name = f'{animation}-{direction}-{index}'
        frames[name] = dict(name=name, animation=animation, direction=direction, pose=index, sheet=SHEET,
                            **slots[source], flip=flip)

    for direction, stance, walking, rear, flip in (
        ('down', 0, ('cardinal-walk', 0), False, False),
        ('up', 2, ('cardinal-walk', 3), True, False),
        ('right', 1, ('side', 0), False, False),
        ('left', 1, ('side', 0), False, True),
        ('down-right', 3, ('diagonal-walk', 0), False, False),
        ('down-left', 3, ('diagonal-walk', 0), False, True),
        ('up-right', 4, ('diagonal-walk', 3), True, False),
        ('up-left', 4, ('diagonal-walk', 3), True, True),
    ):
        idle = 'stance', stance
        attack = 'rear-attacks' if rear else 'front-attacks'
        roar_source = {'down': ('side', 3), 'up': ('side', 4), 'left': ('side', 5), 'right': ('side', 5)}
        roar = roar_source.get(direction, (attack, 5))
        frame('walk', direction, 0, idle, flip)
        for pose in range(3):
            frame('walk', direction, pose + 1, (walking[0], walking[1] + pose), flip)
        for animation, sequence in {
            'kargas-charge': ((attack, 0), (attack, 1), (attack, 4), idle),
            'kargas-claw': (idle, (attack, 0), (attack, 2), idle),
            'kargas-horn': ((attack, 0), (attack, 3), (attack, 4), idle),
            'kargas-clash': (idle, (attack, 0), (attack, 4), idle),
            'kargas-roar': ((attack, 0), (attack, 3), roar, idle),
            'roar-windup': ((attack, 0),),
            'roar-cast': (roar,),
            'roar-recover': (idle,),
            'kargas-broken': (('broken-horn', stance),),
            'kargas-fallen': ((attack, 4) if rear else ('stance', 5),),
        }.items():
            for pose, source in enumerate(sequence):
                frame(animation, direction, pose, source, flip)

    webp = ART / 'walk_cardinal.webp'
    pending = webp.with_suffix('.tmp')
    runtime.resize((2700, 2730), Image.Resampling.LANCZOS).save(pending, format='WEBP', quality=88, method=4)
    pending.replace(webp)
    body_height = slots[('stance', 3)]['h']
    data = dict(bodyHeight=body_height, animations={'walk': {'fps': 12, 'poses': [1, 2, 3, 2]}},
                sheets={SHEET: dict(width=runtime.width, height=runtime.height)}, frames=list(frames.values()))
    header = {key: value for key, value in data.items() if key != 'frames'}
    frame_lines = ',\n'.join('    ' + json.dumps(frame, separators=(',', ':')) for frame in data['frames'])
    (ART / 'animation_frames.json').write_text(json.dumps(header, indent=2)[:-2] + ',\n  "frames": [\n' + frame_lines + '\n  ]\n}\n')

    build_portrait(sprites['stance'][0][0])


def build_portrait(front):
    # 세로 대화 창에 두 뿔과 얼굴이 들어오게 가슴 위를 사용한다.
    bust = front.crop((0, 0, front.width, round(front.height * .65)))
    portrait = Image.new('RGBA', (512, 768))
    width = 494
    bust = bust.resize((width, round(bust.height * width / bust.width)), Image.Resampling.LANCZOS)
    portrait.alpha_composite(bust, ((portrait.width - width) // 2, portrait.height - bust.height))
    portrait.save(ART / 'dialogue.webp', quality=91, method=6)


if __name__ == '__main__':
    build()
