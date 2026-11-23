"""Bake the signs seen under the Keihan viaduct between her home and FamilyMart Kadoma Furukawachō.

Original artwork, not photographs. Run with Python, Pillow and a Japanese font, e.g.
python scripts/viaduct-signs.py NotoSansJP-Bold.otf. The pictures sit side by side; src/explore/viaductStreet.ts
reads them by the same fractions of the width.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONT = sys.argv[1]
ROOT = Path(__file__).resolve().parent.parent
atlas = Image.new('RGB', (1024, 256), '#ffffff')
d = ImageDraw.Draw(atlas)


def text(s, center, size, fill, limit=None):
    font = ImageFont.truetype(FONT, size)
    while limit and font.getlength(s) > limit and size > 8:
        size -= 1
        font = ImageFont.truetype(FONT, size)
    d.text(center, s, font=font, fill=fill, anchor='mm')


# 0-512: the rental-storage banner hung on the panel wall.
d.rectangle((0, 0, 512, 256), fill='#f4f1e8')
d.rectangle((0, 0, 512, 34), fill='#c8202c')
text('レンタル収納スペース', (256, 17), 24, '#fff')
d.rectangle((20, 50, 190, 206), fill='#c8202c')
text('収納', (105, 128), 78, '#fff', 160)
text('スペース', (346, 104), 70, '#c8202c', 300)
text('24時間出し入れ自由', (346, 176), 26, '#222', 300)
d.rectangle((0, 222, 512, 256), fill='#c8202c')
text('月々3,000円から  セキュリティ完備', (256, 239), 22, '#fff', 490)

# 512-768: the notice board at the fenced bicycle park.
d.rectangle((512, 0, 768, 256), fill='#f7f7f2')
d.rectangle((512, 0, 768, 56), fill='#1e50a8')
text('自転車駐車場', (640, 28), 34, '#fff', 240)
text('古川橋駅', (640, 92), 34, '#1e50a8', 230)
text('定期利用・一時利用', (640, 140), 24, '#222', 236)
d.rectangle((530, 168, 750, 240), outline='#c8202c', width=4)
text('放置自転車は撤去します', (640, 190), 20, '#c8202c', 210)
text('門真市', (640, 220), 20, '#222')

# 768-896: the pink banner tied to the fence by the crossing.
d.rectangle((768, 0, 896, 256), fill='#e8457c')
for i, glyph in enumerate('入居者募集'):
    text(glyph, (832, 30 + i * 49), 44, '#fff')

atlas.save(ROOT / 'public/textures/viaduct-signs.jpg', quality=86, optimize=True)
