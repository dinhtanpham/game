"""Bake original signs and wall panels for the block north of Keihan Ōwada Station.

Run with Python, Pillow and a Japanese font, e.g. python scripts/station-front-atlas.py NotoSansJP.ttf.
Writes public/textures/station-front.jpg and the cell rectangles in src/explore/stationFrontAtlas.json.
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SIZE = (2048, 2048)
FONT = sys.argv[1]
atlas = Image.new('RGB', SIZE, '#777')
cells = {}
cursor = [0, 0, 0]
rng = random.Random(3474)


def cell(name, w, h, fill):
    """Shelf-pack a cell and return a drawing surface for it."""
    if cursor[0] + w > SIZE[0]:
        cursor[0], cursor[1], cursor[2] = 0, cursor[1] + cursor[2], 0
    x, y = cursor[0], cursor[1]
    assert y + h <= SIZE[1], name
    cursor[0], cursor[2] = x + w, max(cursor[2], h)
    cells[name] = [x / SIZE[0], 1 - (y + h) / SIZE[1], (x + w) / SIZE[0], 1 - y / SIZE[1]]
    image = Image.new('RGB', (w, h), fill)
    return image, ImageDraw.Draw(image), (x, y)


def done(image, at):
    atlas.paste(image, at)


def text(draw, s, center, size, fill, limit=None, bold=True):
    font = ImageFont.truetype(FONT, size)
    while limit and font.getlength(s) > limit and size > 8:
        size -= 1
        font = ImageFont.truetype(FONT, size)
    draw.text(center, s, font=font, fill=fill, anchor='mm', stroke_width=1 if bold and size >= 18 else 0, stroke_fill=fill)


def vertical(draw, s, x, top, bottom, size, fill):
    step = (bottom - top) / len(s)
    for i, ch in enumerate(s):
        text(draw, ch, (x, top + step * (i + .5)), min(size, int(step * .95)), fill)


def glass(draw, box, top=(150, 170, 176), bottom=(74, 84, 86)):
    x0, y0, x1, y1 = box
    for y in range(y0, y1):
        t = (y - y0) / max(1, y1 - y0)
        draw.line((x0, y, x1, y), fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))


def goods(draw, box, rows, palette):
    x0, y0, x1, y1 = box
    for r in range(rows):
        y = y0 + (y1 - y0) * (r + 1) / rows
        draw.line((x0, y, x1, y), fill='#d8d8d0', width=2)
        x = x0 + 2
        while x < x1 - 8:
            w, h = rng.randint(7, 15), rng.randint(10, int((y1 - y0) / rows) - 6)
            draw.rectangle((x, y - h, x + w, y - 2), fill=rng.choice(palette))
            x += w + 2


def bricks(draw, w, h, base=(112, 58, 46)):
    for row in range(0, h, 8):
        for col in range(-16, w, 16):
            x = col + (8 if (row // 8) % 2 else 0)
            k = rng.uniform(.84, 1.12)
            draw.rectangle((x, row, x + 15, row + 7), fill=tuple(int(c * k) for c in base), outline=(70, 40, 34))


# FamilyMart Ōwada Ekimae.
im, d, at = cell('fmLogo', 512, 96, '#ffffff')
d.rectangle((0, 0, 512, 26), fill='#12a84b'); d.rectangle((0, 78, 512, 96), fill='#1978c8')
d.rectangle((92, 36, 132, 50), fill='#12a84b'); d.rectangle((92, 54, 132, 68), fill='#1978c8')
text(d, 'FamilyMart', (300, 51), 46, '#1978c8', 320); done(im, at)
im, d, at = cell('fmBand', 64, 96, '#ffffff')
d.rectangle((0, 0, 64, 26), fill='#12a84b'); d.rectangle((0, 78, 64, 96), fill='#1978c8'); done(im, at)
im, d, at = cell('fmWindow', 256, 256, '#e9e4d6')
glass(d, (8, 40, 248, 236)); d.rectangle((8, 8, 248, 36), fill='#dfe8ea')
for x in (8, 128, 244): d.rectangle((x, 8, x + 4, 240), fill='#f1f1ec')
goods(d, (14, 150, 122, 232), 3, ['#d85a66', '#f0d35a', '#5a9ad8', '#f4f4f4', '#6fc07a'])
for i in range(3): d.rectangle((140 + i * 34, 96, 168 + i * 34, 150), fill=['#e86a8c', '#f4d44c', '#58a8dc'][i])
d.rectangle((136, 176, 244, 232), fill='#c44a8a'); text(d, 'ファミチキ', (190, 204), 20, '#fff', 100)
d.rectangle((0, 240, 256, 256), fill='#b9b3a5'); done(im, at)
im, d, at = cell('fmDoor', 256, 256, '#e9e4d6')
d.rectangle((0, 8, 128, 44), fill='#e8558a'); d.rectangle((128, 8, 256, 44), fill='#3aa655')
text(d, '新発売', (64, 26), 22, '#fff'); text(d, 'お弁当フェア', (192, 26), 20, '#fff', 118)
d.rectangle((40, 50, 216, 244), fill='#1d2224'); glass(d, (16, 50, 40, 244)); glass(d, (216, 50, 240, 244))
for x in (56, 96, 150, 190): d.rectangle((x, 110, x + 20, 244), fill='#39403f')
d.rectangle((60, 60, 196, 76), fill='#f3f0e6'); text(d, 'いらっしゃいませ', (128, 68), 13, '#333', 130, False)
d.rectangle((104, 244, 152, 256), fill='#e6b730'); done(im, at)
im, d, at = cell('fmPylon', 128, 128, '#ffffff')
d.rectangle((0, 0, 128, 44), fill='#12a84b'); d.rectangle((0, 100, 128, 128), fill='#1978c8')
text(d, 'FamilyMart', (64, 72), 22, '#1978c8', 118); done(im, at)

# Sugi Pharmacy.
im, d, at = cell('sugiFascia', 768, 96, '#fbfbf6')
d.rectangle((0, 0, 768, 16), fill='#7fc06a')
d.ellipse((40, 26, 100, 86), fill='#2f9a52'); text(d, '杉', (70, 56), 30, '#fff')
text(d, 'スギ薬局グループ', (420, 58), 62, '#d2202b', 600); done(im, at)
im, d, at = cell('sugiKusuri', 320, 224, '#d3202c')
text(d, 'くすり', (160, 108), 104, '#ffffff', 290); done(im, at)
im, d, at = cell('sugiDrug', 320, 192, '#fbfbf6')
text(d, 'スギ', (160, 56), 66, '#d2202b'); text(d, 'ドラッグ', (160, 136), 66, '#d2202b', 290); done(im, at)
im, d, at = cell('sugiWindow', 256, 256, '#ece8dc')
glass(d, (8, 12, 248, 240), (176, 190, 190), (110, 116, 112))
for x in (8, 126, 244): d.rectangle((x, 8, x + 4, 240), fill='#f4f4ef')
goods(d, (14, 70, 244, 236), 5, ['#e0484e', '#f2c838', '#4f8fd0', '#f6f6f6', '#58b06a', '#f08a3a'])
for i in range(4):
    d.rectangle((16 + i * 58, 20, 66 + i * 58, 52), fill='#e23a3a'); text(d, ['15%', '8%', '特価', '15%'][i], (41 + i * 58, 36), 18, '#fff', 46)
d.rectangle((0, 240, 256, 256), fill='#b9b3a5'); done(im, at)
im, d, at = cell('sugiDoor', 256, 256, '#ece8dc')
glass(d, (20, 12, 236, 244), (120, 134, 136), (52, 58, 58))
d.rectangle((126, 12, 130, 244), fill='#e9e9e4')
d.rectangle((150, 52, 232, 96), fill='#2a57a8'); text(d, '年中無休', (191, 64), 15, '#fff', 76); text(d, '9:00-22:00', (191, 84), 14, '#fff', 76)
d.rectangle((30, 60, 104, 150), fill='#e23a3a'); text(d, 'ポイント', (67, 90), 16, '#fff', 68); text(d, '5倍', (67, 122), 28, '#ffe14a')
d.rectangle((104, 244, 152, 256), fill='#e6b730'); done(im, at)

# Brown brick building with the prescription counter.
im, d, at = cell('brickUpper', 256, 256, '#70392e'); bricks(d, 256, 256)
for x in (34, 150):
    d.pieslice((x, 44, x + 72, 116), 180, 360, fill='#2a2d30'); d.rectangle((x, 80, x + 72, 196), fill='#2a2d30')
    d.arc((x - 3, 41, x + 75, 119), 180, 360, fill='#4b2a22', width=6)
    d.line((x + 36, 46, x + 36, 196), fill='#5b4a40', width=3); d.rectangle((x - 6, 196, x + 78, 206), fill='#5a2f26')
d.rectangle((0, 236, 256, 256), fill='#5a2f26'); done(im, at)
im, d, at = cell('brickGround', 256, 256, '#70392e'); bricks(d, 256, 256)
d.rectangle((24, 60, 150, 256), fill='#e9e7df'); glass(d, (34, 72, 140, 250), (150, 166, 170), (66, 74, 76))
d.rectangle((86, 72, 90, 250), fill='#e9e7df')
d.rectangle((24, 14, 150, 56), fill='#d3202c'); text(d, 'スギ薬局', (87, 35), 30, '#fff', 118)
d.rectangle((170, 80, 240, 250), fill='#3a2a26'); d.rectangle((0, 246, 256, 256), fill='#4e4a46'); done(im, at)
im, d, at = cell('rxVertical', 96, 320, '#f2b21c')
vertical(d, '処方せん', 48, 8, 214, 52, '#2a2a2a')
d.rectangle((0, 222, 96, 320), fill='#2248a8'); d.polygon([(12, 290), (30, 258), (48, 290)], fill='#e02a2a'); d.rectangle((24, 288, 36, 308), fill='#e02a2a')
vertical(d, '受付', 70, 232, 314, 36, '#fff'); done(im, at)
im, d, at = cell('rxBoard', 256, 160, '#f2b21c')
d.rectangle((0, 0, 48, 160), fill='#2248a8'); vertical(d, '当ビル1階', 24, 6, 154, 26, '#fff')
d.rectangle((48, 0, 256, 78), fill='#d3202c'); text(d, 'スギ薬局', (152, 39), 44, '#fff', 196)
text(d, '処方せん', (152, 120), 46, '#2a2a2a', 196); done(im, at)
im, d, at = cell('rxShop', 256, 128, '#d3202c')
text(d, 'スギ薬局', (128, 40), 44, '#fff', 236); d.rectangle((0, 80, 256, 128), fill='#f2b21c'); text(d, '処方せん受付', (128, 104), 30, '#2a2a2a', 240); done(im, at)

# Grey apartment block with Kōriyama Books on the ground floor.
im, d, at = cell('koriUpper', 256, 192, '#4a4d52')
for x in range(0, 256, 8): d.line((x, 0, x, 192), fill='#3e4146')
d.rectangle((0, 96, 256, 164), fill='#d9d5c8'); d.rectangle((0, 20, 256, 96), fill='#2c3034')
for x in (40, 130, 200): glass(d, (x, 30, x + 44, 96), (120, 136, 140), (70, 78, 80))
for x in (0, 232): d.rectangle((x, 92, x + 24, 168), fill='#c9483a')
for x in (56, 148): d.rectangle((x, 104, x + 52, 160), fill='#c9c5b8')
done(im, at)
im, d, at = cell('koriShops', 512, 256, '#3a3d41')
d.rectangle((0, 0, 512, 46), fill='#33363a'); text(d, 'BARBER', (70, 24), 20, '#f1efe6', 110, False); text(d, 'カプセルトイ', (330, 24), 24, '#f4d23a', 220)
d.polygon([(150, 46), (512, 46), (512, 78), (150, 70)], fill='#e9bf2c')
d.rectangle((10, 56, 136, 246), fill='#2c5d9c'); glass(d, (26, 72, 120, 246), (150, 170, 190), (70, 86, 110))
for i in range(7): d.polygon([(138, 60 + i * 26), (148, 60 + i * 26), (148, 73 + i * 26), (138, 86 + i * 26)], fill=['#d0282e', '#f4f4f4', '#2a5cc0'][i % 3])
glass(d, (156, 80, 390, 150), (120, 130, 132), (60, 64, 64))
for r in range(2):
    for c in range(5):
        x, y = 160 + c * 46, 154 + r * 46
        d.rectangle((x, y, x + 42, y + 42), fill='#f1f1ec', outline='#9a9a94')
        d.rectangle((x + 4, y + 4, x + 38, y + 24), fill=rng.choice(['#e8558a', '#3a9ad8', '#f0c83a', '#58b06a', '#e0683a']))
        d.ellipse((x + 15, y + 27, x + 27, y + 39), fill='#55585c')
d.rectangle((400, 84, 500, 246), fill='#d0242c'); d.rectangle((408, 92, 492, 170), fill='#eef3f4')
for c in range(6): d.rectangle((412 + c * 13, 98, 422 + c * 13, 130), fill=rng.choice(['#d84a3a', '#3a7ad8', '#e8c83a', '#4aa85a']))
d.rectangle((0, 246, 512, 256), fill='#77736b'); done(im, at)

# Station side: L-Ōwada, karaoke, stairs sign and wall lettering.
im, d, at = cell('eruLogo', 384, 96, '#ecebe6')
d.ellipse((16, 16, 80, 80), fill='#2f6fc0'); text(d, 'L', (48, 46), 40, '#fff'); text(d, 'エル大和田', (228, 48), 54, '#2f6fc0', 280); done(im, at)
im, d, at = cell('jankara', 96, 384, '#d8202a'); vertical(d, 'ジャンカラ', 48, 10, 374, 70, '#fff'); done(im, at)
im, d, at = cell('keihanStairs', 320, 80, '#1c3f8f'); text(d, '京阪電車 大和田駅', (160, 40), 34, '#fff', 300); done(im, at)
im, d, at = cell('keihanWall', 512, 96, '#eeeeea')
text(d, 'KEIHAN', (86, 48), 26, '#303438', 150); text(d, '大和田駅', (300, 38), 40, '#303438', 220); text(d, 'Owada Station', (300, 76), 16, '#303438', 220, False); done(im, at)
im, d, at = cell('daiso', 320, 96, '#e2447c'); text(d, 'DAISO', (160, 48), 64, '#fff', 290); done(im, at)

# Coin parking boards, the clinic and the old grill across the lane.
im, d, at = cell('park1100', 256, 192, '#f6d21c')
d.rectangle((0, 0, 256, 44), fill='#1f8f4a'); text(d, '入庫後24時間', (128, 22), 24, '#fff', 240)
text(d, '最大', (40, 96), 30, '#222'); text(d, '1,100円', (158, 96), 62, '#d21f1f', 180)
d.rectangle((0, 140, 256, 192), fill='#fff8c8'); text(d, '20分 200円  /  60分 100円', (128, 166), 18, '#222', 240, False); done(im, at)
im, d, at = cell('park800', 256, 256, '#f6d21c')
d.rectangle((0, 0, 44, 256), fill='#1e50a8'); text(d, 'P', (22, 30), 36, '#fff'); vertical(d, 'エフケイ', 22, 70, 240, 30, '#fff')
text(d, '入庫から24時間', (150, 22), 20, '#222', 200); text(d, '最大', (76, 72), 24, '#222'); text(d, '800円', (170, 70), 66, '#d21f1f', 160)
d.rectangle((48, 112, 256, 142), fill='#1e50a8'); text(d, '夜間最大 20:00-8:00', (152, 127), 18, '#fff', 200, False)
text(d, '300円', (152, 178), 56, '#d21f1f'); d.rectangle((48, 214, 256, 256), fill='#fff8c8'); text(d, '20分100円 60分100円', (152, 235), 17, '#222', 200, False); done(im, at)
im, d, at = cell('fpark', 96, 256, '#1e50a8')
d.polygon([(18, 16), (78, 16), (78, 28), (40, 28), (40, 44), (70, 44), (70, 56), (40, 56), (40, 84), (18, 84)], fill='#fff')
vertical(d, 'エフケイパーク', 48, 92, 196, 24, '#fff'); d.rectangle((14, 202, 82, 248), fill='#1f9a4c'); text(d, '空', (48, 225), 34, '#fff'); done(im, at)
im, d, at = cell('warning', 128, 256, '#f7f7f2')
d.rectangle((0, 0, 128, 256), outline='#c8c8c0', width=3); text(d, '警告', (64, 34), 44, '#d21f1f')
vertical(d, 'この付近は放置', 98, 66, 232, 20, '#222'); vertical(d, '禁止区域です。', 66, 66, 232, 20, '#d21f1f'); vertical(d, '門真市', 30, 150, 240, 22, '#222'); done(im, at)
im, d, at = cell('bikePark', 320, 128, '#2aa39a')
text(d, '駐輪場', (84, 40), 42, '#fff'); d.rectangle((176, 16, 308, 60), fill='#fff'); text(d, '自転車専用', (242, 38), 22, '#2aa39a', 124)
text(d, '24h OPEN', (242, 94), 30, '#fff'); text(d, '100円', (84, 94), 34, '#ffe14a'); done(im, at)
im, d, at = cell('clinic', 320, 96, '#f4f4ee')
d.rectangle((0, 0, 320, 14), fill='#2f9a6a'); text(d, '長岡整形外科クリニック', (160, 54), 30, '#2f7d5a', 300); done(im, at)
im, d, at = cell('higuma', 384, 96, '#9fb59a')
for x in range(0, 384, 48): d.line((x, 0, x, 96), fill='#8fa78b', width=2)
text(d, 'GRILL', (60, 48), 22, '#b4543c', 100); text(d, 'ヒグマ', (310, 48), 44, '#b4543c', 130); text(d, 'COFFEE', (170, 48), 22, '#b4543c', 100); done(im, at)

# Vending machines, banners, boards and road signs.
for name, body, label in (('vendBlue', '#1d4fb0', 'つめた〜い'), ('vendRed', '#d0242c', 'Coca-Cola')):
    im, d, at = cell(name, 128, 256, body)
    d.rectangle((10, 12, 118, 150), fill='#eef3f4')
    for r in range(3):
        for c in range(8):
            d.rectangle((14 + c * 13, 20 + r * 44, 24 + c * 13, 52 + r * 44), fill=rng.choice(['#d84a3a', '#3a7ad8', '#e8c83a', '#4aa85a', '#f0f0f0', '#70402a']))
    text(d, label, (64, 176), 18, '#fff', 108); d.rectangle((24, 204, 104, 238), fill='#20242a'); done(im, at)
im, d, at = cell('vendBoss', 96, 256, '#17409a')
d.ellipse((12, 70, 84, 142), fill='#f4f2ea'); text(d, 'BOSS', (48, 170), 28, '#fff', 84); text(d, 'COFFEE', (48, 106), 13, '#17409a', 64, False); done(im, at)
im, d, at = cell('vendYellow', 96, 256, '#17409a')
d.rectangle((14, 60, 82, 170), fill='#f4cf2a'); d.ellipse((30, 76, 66, 112), fill='#f2b98a'); d.rectangle((34, 112, 62, 152), fill='#2a66c8'); done(im, at)
for name, color, s, ink in (('flagRed', '#e03a2e', 'ポイント5倍', '#ffe14a'), ('flagOden', '#1f3b78', 'おでん', '#fff'), ('flagGreen', '#3fae5a', '新商品フェス', '#fff')):
    im, d, at = cell(name, 64, 256, color); vertical(d, s, 32, 12, 244, 46, ink); done(im, at)
im, d, at = cell('pBoard', 128, 192, '#f7f7f2')
d.rectangle((0, 0, 128, 44), fill='#d3202c'); text(d, 'P', (26, 22), 34, '#fff'); text(d, '提携', (86, 22), 22, '#fff')
for i in range(5): d.line((10, 62 + i * 24, 118, 62 + i * 24), fill='#555', width=3)
done(im, at)
im, d, at = cell('speed20', 96, 96, '#777'); d.ellipse((2, 2, 94, 94), fill='#d21f1f'); d.ellipse((14, 14, 82, 82), fill='#fff'); text(d, '20', (48, 46), 44, '#1e3fa0'); done(im, at)
im, d, at = cell('noParking', 96, 96, '#777'); d.ellipse((2, 2, 94, 94), fill='#d21f1f'); d.ellipse((14, 14, 82, 82), fill='#1e3fa0'); d.line((22, 22, 74, 74), fill='#d21f1f', width=10); done(im, at)
im, d, at = cell('crossing', 96, 96, '#777'); d.polygon([(48, 2), (94, 40), (94, 94), (2, 94), (2, 40)], fill='#1e56c0')
d.ellipse((42, 26, 54, 38), fill='#fff'); d.line((48, 38, 48, 64), fill='#fff', width=6); d.line((48, 64, 36, 86), fill='#fff', width=5); d.line((48, 64, 62, 86), fill='#fff', width=5); d.line((34, 50, 64, 46), fill='#fff', width=4); done(im, at)
im, d, at = cell('noEntry', 96, 96, '#777'); d.ellipse((2, 2, 94, 94), fill='#d21f1f'); d.rectangle((16, 40, 80, 56), fill='#fff'); done(im, at)
im, d, at = cell('oneWay', 128, 48, '#1e56c0'); d.polygon([(10, 24), (40, 6), (40, 17), (118, 17), (118, 31), (40, 31), (40, 42)], fill='#fff'); done(im, at)
im, d, at = cell('post', 96, 96, '#d3202c'); text(d, '〒', (48, 34), 40, '#fff'); d.rectangle((14, 62, 82, 70), fill='#3a0c0e'); text(d, 'POST', (48, 84), 14, '#fff', 80, False); done(im, at)
im, d, at = cell('closed', 128, 96, '#f7f7f2'); vertical(d, '車両通行止', 64, 4, 92, 20, '#222'); done(im, at)

atlas.save(ROOT / 'public/textures/station-front.jpg', quality=84, optimize=True)
(ROOT / 'src/explore/stationFrontAtlas.json').write_text(json.dumps({k: [round(v, 5) for v in r] for k, r in cells.items()}, indent=0).replace('\n', ' ') + '\n')
print(len(cells), 'cells, used height', cursor[1] + cursor[2])
