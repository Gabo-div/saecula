"""Writes assets/icons.ttf with only the icons listed in src/components/icons.json.

To use a new one, add its MaterialCommunityIcons name to the list with a 0 and run
`python3 scripts/icons.py` (needs fonttools).
"""

import json
import subprocess
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

APP = Path(__file__).resolve().parent.parent
LIST = APP / "src/components/icons.json"

package = subprocess.run(
    ["node", "-p", "require.resolve('@expo/vector-icons/package.json')"],
    cwd=APP, check=True, capture_output=True, text=True,
).stdout.strip()
vendor = Path(package).parent / "build/vendor/react-native-vector-icons"
known = json.loads((vendor / "glyphmaps/MaterialCommunityIcons.json").read_text())

icons = {name: known[name] for name in sorted(json.loads(LIST.read_text()))}
LIST.write_text(json.dumps(icons, indent=2) + "\n")

font = TTFont(vendor / "Fonts/MaterialCommunityIcons.ttf")
subsetter = subset.Subsetter()
subsetter.populate(unicodes=icons.values())
subsetter.subset(font)
# The original says that every drawing starts at the left edge of its square. Saving
# measures them again, and without its margin an icon would slide to that edge.
for name in font.getGlyphOrder():
    glyph = font["glyf"][name]
    glyph.recalcBounds(font["glyf"])
    font["hmtx"][name] = (font["hmtx"][name][0], getattr(glyph, "xMin", 0))
# iOS finds a font by the names inside it, Android by the name of the file.
for record in font["name"].names:
    if record.nameID in (1, 4, 6):
        record.string = "icons"
font.save(APP / "assets/icons.ttf")
print(f"{len(icons)} icons, {(APP / 'assets/icons.ttf').stat().st_size} bytes")
