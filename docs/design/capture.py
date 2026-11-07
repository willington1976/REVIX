"""Capturas del prototipo: python docs/design/capture.py  (requiere playwright de Python)."""
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1500, "height": 1000}, device_scale_factor=2, reduced_motion="reduce")
    pg.goto((here / "preview.html").as_uri(), wait_until="networkidle")
    pg.evaluate("document.fonts.ready")
    pg.add_style_tag(content=".device{padding:0;background:none}.screen{border-radius:0}")
    for el in pg.query_selector_all("[data-shot]"):
        name = el.get_attribute("data-shot")
        out = here / f"preview-{name}.png"
        el.screenshot(path=str(out))
        print(out.name)
    b.close()
