"""Marca REVIX: "REVI" blanco y "X" roja sobre tinta, con Archivo 600 convertida a trazos.
Genera public/icon.svg (fuente), public/favicon.svg, los PNG y docs/design/icono.png.
Uso: python docs/design/grafito/make_icons.py   (fontTools + brotli + Playwright)"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[3]
INK, WHITE, RED = "#16181C", "#FFFFFF", "#E5484D"

font = TTFont(root / "public/fonts/archivo-latin.woff2")
axes = {a.axisTag: a.defaultValue for a in font["fvar"].axes} | {"wght": 600}
font = instantiateVariableFont(font, axes)
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()


def word():
    """Trazos de REVI y de X (eje y hacia abajo) y la caja de la palabra."""
    paths, boxes, x = ["", ""], [], 0
    for i, char in enumerate("REVIX"):
        glyph = glyphs[cmap[ord(char)]]
        svg, bounds = SVGPathPen(glyphs), BoundsPen(glyphs)
        for pen in (svg, bounds):
            glyph.draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
        paths[i == 4] += svg.getCommands()
        boxes.append(bounds.bounds)
        x += glyph.width
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    return paths, box


(revi, ex), (x0, y0, x1, y1) = word()


def icon(ratio, radius=0):
    """SVG de 512: la palabra ocupa `ratio` del ancho, centrada."""
    k = 512 * ratio / (x1 - x0)
    tx, ty = 256 - k * (x0 + x1) / 2, 256 - k * (y0 + y1) / 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
            f'<rect width="512" height="512" rx="{radius}" fill="{INK}"/>'
            f'<g transform="translate({tx:.2f} {ty:.2f}) scale({k:.5f})">'
            f'<path fill="{WHITE}" d="{revi}"/><path fill="{RED}" d="{ex}"/></g></svg>\n')


ANY = icon(.70, 112)
# Pestaña (SVG, 16 y 32px): solo la X, porque la palabra no se lee a ese tamaño.
FAVICON = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#16181C"/>'
           '<path transform="translate(-1121.7 432) scale(0.5131)" fill="#E5484D" d="M2353 0 2600 -360 2376 -686H2535L2687 -457H2692'
           'L2844 -686H2993L2769 -361L3017 0H2859L2683 -265H2677L2503 0Z"/></svg>\n')
(root / "public/icon.svg").write_text(ANY, encoding="utf-8")
(root / "public/favicon.svg").write_text(FAVICON, encoding="utf-8")

PNGS = [
    ("public/pwa-192x192.png", 192, ANY), ("public/pwa-512x512.png", 512, ANY),
    ("public/pwa-maskable-512.png", 512, icon(.64)),  # fondo completo, marca dentro del 80% central
    ("public/apple-touch-icon.png", 180, icon(.70)),  # iOS recorta las esquinas
    ("public/favicon-16x16.png", 16, FAVICON),
    ("public/favicon-32x32.png", 32, FAVICON),
    ("docs/design/icono.png", 512, ANY),
]
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    for name, side, svg in PNGS:
        page.set_viewport_size({"width": side, "height": side})
        page.set_content(f"<style>body{{margin:0}}svg{{display:block;width:{side}px;height:{side}px}}</style>{svg}")
        page.screenshot(path=str(root / name), omit_background=True)
        print(name)
    browser.close()
