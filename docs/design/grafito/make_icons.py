"""Íconos de la PWA desde la marca Grafito: fondo tinta, letra blanca, barra roja.
Uso: python docs/design/grafito/make_icons.py   (Playwright + Pillow)"""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[3]
font = base64.b64encode((root / "public/fonts/archivo-latin.woff2").read_bytes()).decode()

# (archivo, lado, texto, tamaño de letra relativo al lado)
ICONS = [
    ("favicon-16x16.png", 16, "R", .78), ("favicon-32x32.png", 32, "R", .72),
    ("apple-touch-icon.png", 180, "REVIX", .25), ("pwa-192x192.png", 192, "REVIX", .25),
    ("pwa-512x512.png", 512, "REVIX", .25), ("pwa-maskable-512.png", 512, "REVIX", .2),  # zona segura
]

with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page()
    for name, side, text, scale in ICONS:
        page.set_viewport_size({"width": side, "height": side})
        page.set_content(f"""<style>@font-face{{font-family:A;font-weight:600;src:url(data:font/woff2;base64,{font})}}
          body{{margin:0;width:{side}px;height:{side}px;background:#16181B;color:#fff;display:flex;flex-direction:column;
          align-items:center;justify-content:center;font:600 {side * scale}px/1 A}}
          i{{display:block;width:{side * scale * 1.1}px;height:{max(2, round(side * scale * .14))}px;background:#B7121F;margin-top:{max(1, round(side * scale * .14))}px}}</style>
          {text}<i></i>""")
        page.evaluate("document.fonts.ready")
        page.screenshot(path=str(root / "public" / name))
        print(name)
    b.close()
