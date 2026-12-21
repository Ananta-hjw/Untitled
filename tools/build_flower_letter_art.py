"""Build runtime art for the White Flower on the Back of the Hand quest."""
import json
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'src/assets'
QUEST = ASSETS / 'chapter5/flower-letters'
TESSA = ASSETS / 'characters/tessa'
MIREL = ASSETS / 'characters/mirel'


def crop_subject(image, padding=4):
    alpha = image.getchannel('A')
    left, top, right, bottom = alpha.point(lambda value: 255 if value >= 64 else 0).getbbox()
    return image.crop((max(0, left-padding), max(0, top-padding),
                       min(image.width, right+padding), min(image.height, bottom+padding)))


def webp(image, target, size):
    runtime = image.copy()
    runtime.thumbnail(size, Image.Resampling.LANCZOS)
    runtime.save(target, quality=92, method=6)
    return runtime


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n')


def make_tessa():
    sheet = Image.open(TESSA / 'portrait-and-sd-source.png').convert('RGBA')
    mid = sheet.width // 2
    portrait = crop_subject(sheet.crop((0, 0, mid, sheet.height)), 8)
    portrait.save(TESSA / 'dialogue.png')
    webp(portrait, TESSA / 'dialogue-768.webp', (768, 768))
    figure = crop_subject(sheet.crop((mid, 0, sheet.width, sheet.height)))
    figure.save(TESSA / 'sd_idle.png')
    idle = webp(figure, TESSA / 'sd_idle-256.webp', (256, 256))
    write_json(TESSA / 'sd_idle.json', dict(width=idle.width, height=idle.height, originX=.5, originY=1))


def make_letters():
    sheet = Image.open(QUEST / 'letter-props-source.png').convert('RGBA')
    w, h = sheet.width // 2, sheet.height // 2
    for i, name in enumerate(('thank-you-letters', 'writing-paper', 'replies', 'flower-mark-letter')):
        x, y = i % 2 * w, i // 2 * h
        sprite = crop_subject(sheet.crop((x, y, x+w, y+h)), 8)
        webp(sprite, QUEST / f'{name}.webp', (768, 768))
        if name == 'flower-mark-letter':
            webp(sprite, ASSETS / 'icons/items/flower-mark-letter.webp', (256, 256))


def make_reading_poses():
    sheet = Image.open(MIREL / 'read-letters-source.png').convert('RGBA')
    names = ('letters-open', 'letters-turn', 'letters-pause')
    width = sheet.width // len(names)
    cell_width, cell_height = 256, 512
    atlas = Image.new('RGBA', (len(names) * cell_width, cell_height))
    frames = []
    scale = min((cell_width-6) / width, (cell_height-8) / sheet.height)
    for i, name in enumerate(names):
        sprite = crop_subject(sheet.crop((i*width, 0, (i+1)*width, sheet.height)))
        sprite = sprite.resize((round(sprite.width*scale), round(sprite.height*scale)), Image.Resampling.LANCZOS)
        alpha = sprite.getchannel('A').point(lambda value: 255 if value >= 96 else 0)
        _, top, _, sole = alpha.getbbox()
        feet = alpha.crop((0, sole-8, sprite.width, sole)).getbbox()
        left = (cell_width - sprite.width)//2
        y = cell_height - sprite.height - 3
        atlas.paste(sprite, (i*cell_width + left, y))
        frames.append(dict(name=name, x=i*cell_width, y=0, w=cell_width, h=cell_height,
                           originX=round((left+(feet[0]+feet[2])/2)/cell_width, 5),
                           originY=round((y+sole)/cell_height, 5), bodyHeight=frames[0]['bodyHeight'] if frames else sole-top))
    atlas.save(MIREL / 'read-letters.webp', quality=91, method=6)
    write_json(MIREL / 'read-letters-frames.json', dict(frames=frames))


if __name__ == '__main__':
    make_tessa()
    make_letters()
    make_reading_poses()
