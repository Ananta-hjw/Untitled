"""Export the interchangeable herb rows and two independent garden objects."""
from pathlib import Path

from PIL import Image, ImageChops

ART = Path(__file__).resolve().parents[1] / 'src/assets/maps/lily-herb-garden/objects'


def trim(image):
    bounds = image.getchannel('A').point(lambda a: 255 if a > 36 else 0).getbbox()
    left, top, right, bottom = bounds
    return image.crop((max(0, left-3), max(0, top-3), min(image.width, right+3), min(image.height, bottom+3)))


def save(image, name):
    image.save(ART / f'{name}.webp', quality=92, method=6)
    print(name, image.size)


def main():
    props = Image.open(ART / 'herb-garden-objects-source.png').convert('RGBA')
    red, green, blue, opacity = props.split()
    highest = ImageChops.lighter(ImageChops.lighter(red, green), blue)
    lowest = ImageChops.darker(ImageChops.darker(red, green), blue)
    chroma = ImageChops.subtract(highest, lowest)
    ink = ImageChops.lighter(chroma, ImageChops.invert(props.convert('L')))
    # 원화의 옅은 회색 바탕을 지우고 색이 있는 윤곽만 부드럽게 남긴다.
    matte = ImageChops.multiply(
        ink.point(lambda a: min(255, max(0, (a-10)*8))),
        opacity.point(lambda a: min(255, max(0, (a-189)*5))),
    )
    props.putalpha(matte)
    split = round(props.width * .70)
    save(trim(props.crop((0, 0, split, props.height))), 'herb-shed')
    save(trim(props.crop((split, 0, props.width, props.height))), 'old-lily-lamp')

    rows = Image.open(ART / 'herb-rows-source.png').convert('RGBA')
    cell_width, cell_height = 550, 66
    for i, state in enumerate(('healthy', 'withered', 'cleared')):
        cell = rows.crop((0, i * rows.height // 3, rows.width, (i+1) * rows.height // 3))
        strip = trim(cell)
        strip.thumbnail((cell_width, cell_height), Image.Resampling.LANCZOS)
        result = Image.new('RGBA', (cell_width, cell_height))
        # 세 상태에서 흙두둑 아랫선을 맞춰 조사 직후에도 자리가 움직이지 않는다.
        result.paste(strip, ((cell_width-strip.width)//2, cell_height-strip.height))
        save(result, f'row-{state}')


if __name__ == '__main__':
    main()
