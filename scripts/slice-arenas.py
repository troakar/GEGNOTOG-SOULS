"""Assemble the four supplied quadrants and export a 6x6 grid. Requires Pillow and NumPy."""
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
src = root / 'спрайты' / 'АРЕНЫ'
out = root / 'public/assets/arena'
out.mkdir(exist_ok=True)
sheet = Image.new('RGBA', (2508, 2508))
for i, name in enumerate(['4', 'metropolitan museum', 'NET NALA institutional decor', 'УЛИЦА 3']):
    tile = Image.open(src / (name + '.png')).convert('RGBA')
    assert tile.size == (1254, 1254)
    sheet.paste(tile, (1254*(i%2), 1254*(i//2)))

names = """counter boxes rack gate temple column
pillar arch obelisk banner rope throne
bench lamp tree wallpaper couch radiator
relief pharaoh podium terminal atm receipts
case salad fruit rock altar stairs
linux desk fir bin fence lights""".split()
for i, name in enumerate(names):
    x, y = 418*(i%6), 418*(i//6)
    pixels = np.array(sheet.crop((x,y,x+418,y+418)))
    r,g,b,a = pixels.astype(int).transpose(2,0,1)
    # Native alpha plus optional saturated green / magenta key.
    pixels[(a < 55) | ((g > 200) & (r < 50) & (b < 50)) |
           ((r > 225) & (b > 225) & (g < 35)), 3] = 0
    im = Image.fromarray(pixels)
    assert im.getbbox()
    im.thumbnail((256,256), Image.LANCZOS)
    im.save(out / (name + '.png'))
