# Draws the pictures the app shows of Ignis, his flames and his fire: assets/phoenix/*.svg
# at the sizes and densities of a phone. Needs rsvg-convert and Pillow.
import io, pathlib, subprocess
from PIL import Image

ART = pathlib.Path(__file__).parents[1] / 'assets/phoenix'

# The width of each picture, in points: the largest it is shown at, and a small one for
# those also shown at less than half of it.
WIDTHS = {
    'rest': 300, 'rest-small': 128, 'hello': 300, 'hello-small': 128, 'read': 300, 'pray': 300, 'talk': 300,
    'rise': 300, 'party': 390, 'head': 112, 'head-small': 44, 'day': 46, 'fire': 360, 'embers': 360,
}

for name, width in WIDTHS.items():
    svg = ART / f"{name.removesuffix('-small')}.svg"
    for scale in (2, 3, 4):
        png = subprocess.run(['rsvg-convert', '-w', str(width * scale), '-a', svg], stdout=subprocess.PIPE, check=True).stdout
        Image.open(io.BytesIO(png)).save(ART / f'pictures/{name}@{scale}x.webp', lossless=True, method=6)
