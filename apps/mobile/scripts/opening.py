# Draws the art of modules/opening: the parts of Ignis on one sheet, and the wind that
# shapes his fire. Needs rsvg-convert, Pillow and numpy.
import io, pathlib, subprocess
import numpy as np
from PIL import Image

APP = pathlib.Path(__file__).parents[1]
PARTS = APP / 'assets/phoenix/parts'
RES = APP / 'modules/opening/android/src/main/res'

# Two pixels per unit of the drawings. The places are those of `Art` in Painter.kt.
SHEET = {
    'trunk': (0, 0), 'feather': (656, 0), 'feather-dark': (872, 0), 'crest': (1088, 0), 'crest-dark': (1224, 0),
    'eye': (1088, 236), 'joy': (1224, 236), 'spark': (1088, 372), 'head': (656, 656),
}
sheet = Image.new('RGBA', (1360, 1008))
for name, place in SHEET.items():
    svg = (PARTS / f'{name}.svg').read_text()
    if name == 'spark':
        svg = svg.replace('#ffc94a', '#fff')  # painted while drawing
    png = subprocess.run(['rsvg-convert', '-z', '2'], input=svg.encode(), stdout=subprocess.PIPE, check=True).stdout
    sheet.paste(Image.open(io.BytesIO(png)), place)
sheet.save(RES / 'drawable-nodpi/ignis.webp', lossless=True, exact=False, method=6)

# The directions of four layers of Perlin noise, 35 wide, one under another.
rng = np.random.default_rng(5)
rows = []
for period_y, period_z, first in ((3, 4, 4), (4, 4, 0), (6, 6, -3), (2, 3, 0)):
    wind = rng.normal(size=(period_z, period_y, 64, 3))
    wind /= np.linalg.norm(wind, axis=-1, keepdims=True)
    rows.append(np.take(wind, range(first, first + 35), axis=2, mode='wrap').reshape(-1, 35, 3))
(RES / 'raw/wind.bin').write_bytes(((np.concatenate(rows) + 1) * 127.5).round().astype('uint8').tobytes())
