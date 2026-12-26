"""Capturas del prototipo (Playwright de Python, deviceScaleFactor 2).

  python docs/design/capture.py            # todas las pantallas y el style tile
  python docs/design/capture.py login checklist   # solo las indicadas (valor de data-shot)
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
only = set(sys.argv[1:])
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1500, "height": 1000}, device_scale_factor=2, reduced_motion="reduce")
    pg.goto((here / "preview.html").as_uri(), wait_until="networkidle")
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(400)
    pg.add_style_tag(content=".device{padding:0;background:none}.screen{border-radius:0}")
    for el in pg.query_selector_all("[data-shot]"):
        name = el.get_attribute("data-shot")
        if only and name not in only:
            continue
        out = here / f"preview-{name}.png"
        el.screenshot(path=str(out))
        print(out.name)
    b.close()
