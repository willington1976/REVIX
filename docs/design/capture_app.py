"""Capturas de la app real contra los emuladores (solo presentación, nada se escribe).

Requiere: emuladores con datos (npm run emu, emu:seed, emu:migrate -- --apply), la app nueva en
http://localhost:5173 (npm run dev:emu) y, para 'antes', la versión anterior en el puerto 5174.
Cámara falsa: python docs/design/make_fake_camera.py <qr.y4m>  y  QR_Y4M=<qr.y4m>

  python docs/design/capture_app.py after     -> docs/design/final-<pantalla>-<390|360>.png
  python docs/design/capture_app.py before    -> docs/design/before-<pantalla>-390.png
"""
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
MODE = sys.argv[1] if len(sys.argv) > 1 else "after"
BASE = "http://localhost:5173" if MODE == "after" else "http://localhost:5174"
PREFIX = "final" if MODE == "after" else "before"
SIZES = {"390": (390, 844), "360": (360, 800)} if MODE == "after" else {"390": (390, 844)}
PW = "Revix-test-2026"
ONLY = set(filter(None, os.environ.get("SCEN", "").split(",")))  # p. ej. SCEN=flow,nocam
CAM = os.environ["QR_Y4M"]


def ctx(browser, size):
    w, h = SIZES[size]
    return browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True,
                               has_touch=True, reduced_motion="reduce", locale="es-CO")


def login(page, email):
    page.goto(BASE + "/login")
    page.wait_for_selector("input[type=email]")
    page.fill("input[type=email]", email)
    page.fill("input[type=password]", PW)
    page.get_by_role("button", name=re.compile("Ingresar")).click()
    page.wait_for_url(lambda u: "/login" not in u, timeout=20000)
    page.wait_for_timeout(2500)


def make_shot(page, size):
    def shot(name, wait=700):
        page.wait_for_timeout(wait)
        out = here / f"{PREFIX}-{name}-{size}.png"
        page.screenshot(path=str(out))
        print("  ", out.name)
    return shot


def go(page, path, wait=1800):
    page.goto(BASE + path)
    page.wait_for_timeout(wait)


def step(label, fn):
    try:
        fn()
    except Exception as e:  # una pantalla que falle no detiene el resto
        print(f"  !! {label}: {str(e)[:120]}")


def scenario_unauth(browser, size):
    page = ctx(browser, size).new_page()
    page.goto(BASE + "/login"); page.wait_for_selector("input[type=email]")
    make_shot(page, size)("login")
    page.context.close()


def scenario_admin(browser, size):
    page = ctx(browser, size).new_page(); S = make_shot(page, size)
    login(page, "admin@eyp.test")
    S("dashboard-admin")
    if MODE == "before":
        page.context.close(); return
    go(page, "/extinguishers"); S("inventario")
    step("filtro", lambda: (page.get_by_role("tab", name=re.compile("Vencidos")).click(), S("inventario-vencidos")))
    step("detalle", lambda: (go(page, "/extinguishers"), page.locator("button", has_text="EYP-002").first.click(), S("ficha")))
    for tab, name in (("QR", "ficha-qr"), ("Fotos", "ficha-fotos"), ("Historial", "ficha-historial")):
        step(name, lambda t=tab, n=name: (page.get_by_role("tab", name=re.compile(t)).click(), S(n)))
    step("editar", lambda: (page.get_by_role("tab", name=re.compile("Datos")).click(), S("ficha-datos"),
                            page.get_by_role("button", name=re.compile("Editar datos")).click(), S("ficha-editar")))
    step("eliminar", lambda: (page.reload(), page.wait_for_timeout(1500),
                              page.get_by_role("button", name=re.compile("Dar de baja")).click(), S("ficha-eliminar")))
    go(page, "/extinguishers/new"); S("registrar")
    go(page, "/reports"); S("informes")
    go(page, "/account"); S("cuenta")
    go(page, "/sites"); S("organizacion-sedes")
    step("sede", lambda: (page.get_by_role("button", name=re.compile("Terminal|principal|Sede", re.I)).first.click(), S("sede-zonas")))
    go(page, "/users"); S("usuarios")
    step("acciones", lambda: (page.get_by_role("button", name=re.compile("Acciones de")).first.click(), S("usuarios-acciones")))
    step("nuevo", lambda: (go(page, "/users"), page.get_by_role("button", name="Nuevo usuario").click(), S("usuario-nuevo")))
    page.context.close()


def scenario_superadmin(browser, size):
    page = ctx(browser, size).new_page(); S = make_shot(page, size)
    login(page, "superadmin@revix.test")
    S("dashboard-superadmin")
    go(page, "/organizations"); S("organizaciones")
    step("org", lambda: (page.locator("button[aria-expanded]").first.click(), S("organizaciones-abierta")))
    def support():
        go(page, "/")
        page.locator("select").first.select_option(index=1)
        page.get_by_role("button", name=re.compile("Entrar en modo soporte")).click()
        page.wait_for_timeout(1800); S("modo-soporte")
    step("soporte", support)
    page.context.close()


def scenario_inspector(browser, size):
    page = ctx(browser, size).new_page(); S = make_shot(page, size)
    login(page, "inspector@eyp.test")
    S("dashboard-inspector")
    if MODE == "after":
        go(page, "/extinguishers"); S("inventario-inspector")
        go(page, "/reports"); S("informes-inspector")
    go(page, "/inspect"); S("inspeccion-inicio")
    page.context.close()


def scenario_flow(browser, size):
    """Con cámara falsa: escanea el QR de EYP-001 y recorre checklist, escáner, aviso y resumen."""
    page = ctx(browser, size).new_page(); S = make_shot(page, size)
    login(page, "inspector@eyp.test")
    go(page, "/inspect")
    page.get_by_role("button", name=re.compile("Iniciar nueva inspecci")).click()
    page.wait_for_selector("text=ítems completados", timeout=25000)
    S("checklist", 900)
    page.evaluate("window.scrollTo(0, 650)"); S("checklist-items")
    step("todo ok", lambda: page.get_by_role("button", name=re.compile("Marcar todo como OK")).click())
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)"); S("checklist-completo")
    page.get_by_role("button", name=re.compile("Guardar y escanear")).click()
    page.wait_for_timeout(1500); S("escaner", 500)
    step("aviso", lambda: (page.get_by_role("button", name=re.compile("Finalizar")).click(), S("finalizar-aviso"),
                           page.get_by_role("button", name="Finalizar igual").click(), S("resumen", 900)))
    page.context.close()


def scenario_nocam(browser, size):
    page = ctx(browser, size).new_page(); S = make_shot(page, size)
    login(page, "inspector@eyp.test")
    go(page, "/inspect")
    page.get_by_role("button", name=re.compile("Iniciar nueva inspecci")).click()
    page.wait_for_timeout(2500); S("escaner-sin-camara")
    page.context.close()


with sync_playwright() as p:
    cam_args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={CAM}"]
    for size in SIZES:
        print(f"== {MODE} {size}")
        b = p.chromium.launch()
        for fn in ((scenario_unauth, scenario_admin, scenario_superadmin, scenario_inspector, scenario_nocam) if MODE == "after"
                   else (scenario_admin, scenario_inspector, scenario_nocam)):
            if ONLY and fn.__name__.replace("scenario_", "") not in ONLY:
                continue
            step(fn.__name__, lambda f=fn: f(b, size))
        b.close()
        if ONLY and "flow" not in ONLY:
            continue
        b = p.chromium.launch(args=cam_args)
        step("flow", lambda: scenario_flow(b, size))
        b.close()
