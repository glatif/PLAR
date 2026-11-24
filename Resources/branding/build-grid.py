"""Build logo-grid.svg (3x3 colour sheet) from plar-logo.svg. Run: python3 build-grid.py"""
import re
from pathlib import Path
here = Path(__file__).parent
paths = "\n".join(re.findall(r"<path\b[^>]*/>", (here / "plar-logo.svg").read_text()))
T, ICON = 480, 372   # tile size, size of the icon's 512-unit box on the tile
# (label, background, icon fill): colours are the design system's tangerine ramp
tiles = [
    ("White on tangerine", "#F5761A", "#FFFFFF"),
    ("Tangerine on off-white", "#F7F6F3", "#F5761A"),
    ("White on near-black", "#1C1C1E", "#FFFFFF"),
    ("Tangerine on deep brown", "#3D1706", "#F5761A"),
    ("Gradient on white", "#FFFFFF", "url(#g-ink)"),
    ("White on gradient", "url(#g-bg)", "#FFFFFF"),
    ("Near-black on white", "#FFFFFF", "#1C1C1E"),
    ("Burnt orange on peach", "#FFEBD6", "#8A3B0F"),
    ("Gradient on near-black", "#1C1C1E", "url(#g-glow)"),
]
def grad(id, stops, units="objectBoundingBox", box=(0, 0, 1, 1)):
    s = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    x1, y1, x2, y2 = box
    return f'<linearGradient id="{id}" gradientUnits="{units}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>'
mark = (58, 36, 454, 476)    # the gradient spans the whole mark, not each shape
defs = "".join([
    grad("g-bg", [(0, "#FF9342"), (.5, "#F5761A"), (1, "#C2550A")]),
    grad("g-ink", [(0, "#FFB474"), (.5, "#F5761A"), (1, "#A8470B")], "userSpaceOnUse", mark),
    grad("g-glow", [(0, "#FFD3AA"), (1, "#F5761A")], "userSpaceOnUse", mark),
])
body = ""
for i, (label, bg, fill) in enumerate(tiles):
    x, y, off = (i % 3) * T, (i // 3) * T, (T - ICON) / 2
    body += f'<g transform="translate({x} {y})"><title>{label}</title><rect width="{T}" height="{T}" fill="{bg}"/><use href="#plar" transform="translate({off} {off}) scale({ICON/512:.5f})" fill="{fill}"/></g>\n'
(here / "logo-grid.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {3*T} {3*T}" width="{3*T}" height="{3*T}"><defs>{defs}<g id="plar">{paths}</g></defs>\n{body}</svg>\n')
