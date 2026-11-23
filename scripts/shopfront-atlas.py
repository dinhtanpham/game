"""Bake original shopfront artwork, including Japanese lettering, for the offline 3D scene.

Run with Python, Pillow and a Japanese font, e.g. python scripts/shopfront-atlas.py NotoSansJP.ttf.
The businesses, in atlas order, are the entries with a front in src/explore/shops.json.
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT, COLUMNS = 384, 256, 8
FONT = sys.argv[1]
FOOD = {'oden', 'sushi', 'gyoza', 'izakaya', 'yakitori', 'yakiniku', 'takoyaki', 'udon'}
RETAIL = {'retail', 'pharmacy', 'market', 'books', 'toys', 'pets', 'convenience', 'mobile', 'wagashi', 'butcher'}


def lettering(draw, text, center, size, fill, limit):
    font = ImageFont.truetype(FONT, size)
    while font.getlength(text) > limit and size > 8:
        size -= 1
        font = ImageFont.truetype(FONT, size)
    draw.text(center, text, font=font, fill=fill, anchor='mm', stroke_width=int(size >= 24), stroke_fill=fill)


def paint(shop, index):
    rng = random.Random(index + 412)
    board, ink, kind = shop['board'], shop['ink'], shop['kind']
    wood = kind in FOOD or kind in {'bakery', 'cafe'}
    metal = '#4b3a30' if wood else '#46545a'
    image = Image.new('RGB', (WIDTH, HEIGHT), metal)
    draw = ImageDraw.Draw(image)
    # Recessed shop window with a lintel, reflected sky, merchandise and a sliding entrance.
    for y in range(66, 248):
        t = (y - 66) / 182
        top = (69, 69, 63) if kind == 'bar' else (123, 141, 143)
        bottom = (53, 46, 44) if wood or kind == 'bar' else (82, 88, 84)
        draw.line((5, y, 378, y), fill=tuple(round(a + (b-a)*t) for a, b in zip(top, bottom)))
    if kind in RETAIL:
        for y in (142, 177, 214):
            for x in range(12, 249, 10):
                h = rng.randint(6, 17)
                tint = rng.choice(['#c7c6b7', '#aaa17f', '#8f9798', '#c29975', '#ac8f85'])
                draw.rectangle((x, y-h, x+rng.randint(4, 8), y), fill=tint)
            draw.rectangle((8, y, 252, y+3), fill='#706d62')
    else:
        for x in (52, 141, 227):
            draw.line((x, 69, x, 94), fill='#48463f', width=2)
            draw.pieslice((x-15, 86, x+15, 109), 180, 360, fill='#cbbc94')
        draw.rectangle((8, 197, 252, 205), fill='#615247')
        if wood:
            for x in range(10, 252, 11):
                draw.rectangle((x, 209, x+7, 245), fill=rng.choice(['#67564a', '#716154', '#5e5046']))
    pane = Image.new('RGBA', image.size)
    glass = ImageDraw.Draw(pane)
    for x in (-35, 103, 276):
        glass.polygon([(x, 70), (x+48, 70), (x-24, 246), (x-55, 246)], fill=(221, 231, 225, 24))
    image.paste(pane, mask=pane.getchannel('A'))
    for x in (4, 124, 254, 374):
        draw.rectangle((x, 67, x+4, 248), fill=metal)
        draw.line((x+4, 69, x+4, 247), fill='#adafa7')
    draw.rectangle((263, 155, 266, 180), fill='#d6d5c7')
    draw.rectangle((0, 246, WIDTH, 255), fill='#7d7972')
    if kind in FOOD:
        for x in range(255, 370, 24):
            draw.rectangle((x, 69, x+22, 102+rng.randrange(5)), fill=board)
        # Printed menu by the entrance.
        draw.rectangle((194, 117, 235, 180), fill='#55433a')
        draw.rectangle((197, 120, 232, 177), fill='#e4d9bd')
        lettering(draw, '品書', (214, 129), 11, '#4e443b', 31)
        for y in range(140, 173, 6):
            draw.line((202, y, rng.randrange(219, 230), y), fill='#9b856e')
    elif kind == 'cafe':
        for x in range(4, 378, 22):
            draw.rectangle((x, 67, x+20, 82), fill=ink if x % 44 == 4 else board)
    if kind == 'gyoza':
        for i in range(6):
            x, y = 14 + i % 3 * 35, 108 + i // 3 * 43
            draw.rectangle((x, y, x+31, y+39), fill='#ede2b9')
            draw.ellipse((x+3, y+5, x+28, y+23), fill='#ac5e3a', outline='#696156', width=2)
            draw.line((x+6, y+29, x+25, y+29), fill='#6b4c3b', width=2)
    if kind == 'salon':
        for y in range(90, 183, 15):
            draw.rectangle((10, y, 20, y+14), fill='#eee9d6')
            draw.polygon([(10,y+5), (20,y), (20,y+6), (10,y+11)], fill='#a84e48')
    if kind == 'convenience':
        for y, color in [(120, '#1372ae'), (126, '#f0eded'), (129, '#c45b6f')]:
            draw.rectangle((7, y, 373, y+3), fill=color)
    draw.rectangle((0, 0, WIDTH, 60), fill=board)
    short = shop['name'].split(' 京阪')[0].split(' エル')[0].split(' 大和田店')[0]
    if kind == 'gyoza':
        short = '餃子の王将'
        draw.rounded_rectangle((112, 6, 272, 44), radius=8, fill='#ba342b', outline='#50844e', width=3)
        ink = '#fff3db'
    elif shop['label'] == 'Watts':
        short = 'Watts with'
    elif shop['label'] == 'Lawson':
        short = 'LAWSON'
    elif shop['label'] == 'DAISO':
        short = 'DAISO'
    lettering(draw, short, (192, 25), 31, ink, 366)
    lettering(draw, shop['label'].upper(), (192, 49), 12, shop['ink'], 345)
    draw.rectangle((0, 60, WIDTH, 65), fill=metal)
    return image


entries = json.loads((ROOT / 'src/explore/shops.json').read_text())
fronts = [entry for entry in entries if 'front' in entry]
rows = (len(fronts) + COLUMNS - 1) // COLUMNS
atlas = Image.new('RGB', (WIDTH*COLUMNS, HEIGHT*rows))
for i, entry in enumerate(fronts):
    atlas.paste(paint(entry, i), (i % COLUMNS * WIDTH, i // COLUMNS * HEIGHT))
atlas.save(ROOT / 'public/textures/shopfronts.jpg', quality=89, optimize=True)
