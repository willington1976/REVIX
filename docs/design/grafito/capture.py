"""Capturas antes/después del rediseño "Grafito neutro" contra los EMULADORES (nunca producción).

  npx firebase emulators:start --only auth,firestore,storage --project demo-revix
  npm run emu:seed && npm run emu:migrate -- --apply
  (con las variables de emulador) node docs/design/grafito/extra-seed.mjs
  npm run dev:emu
  python docs/design/grafito/capture.py before|after <qr.y4m>      # genera también comparacion.html

SCEN=admin,flujo limita los escenarios.
"""
import json
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
MODE, CAM = sys.argv[1], sys.argv[2]
BASE = "http://localhost:5173"
OUT = HERE / MODE
OUT.mkdir(exist_ok=True)
SIZES = {"390": (390, 844), "360": (360, 800)}
PW = "Revix-test-2026"
ONLY = set(filter(None, os.environ.get("SCEN", "").split(",")))
problems = []
R = lambda s: re.compile(s, re.I)

# Revisión automática: scroll horizontal, mayúsculas por CSS y bordes de 2px o más.
CHECK = """() => {
  const out = []
  if (document.documentElement.scrollWidth > innerWidth) out.push('scroll horizontal ' + document.documentElement.scrollWidth)
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('#qr-viewport') || el.closest('svg')) continue
    const s = getComputedStyle(el)
    if (s.textTransform === 'uppercase') out.push('uppercase: ' + el.textContent.slice(0, 30))
    if (+s.fontWeight > 600 && el.textContent.trim()) out.push('peso ' + s.fontWeight + ': ' + el.textContent.slice(0, 30))
    if (['Top','Right','Bottom','Left'].some(d => parseFloat(s['border' + d + 'Width']) >= 2)) out.push('borde 2px: ' + el.tagName + ' ' + el.className)
    const tap = el.matches('button,a[href],select,input:not([type=hidden]):not([type=file]),textarea')
    const r = el.getBoundingClientRect()
    const min = location.pathname.startsWith('/inspect') ? 55.5 : 47.5
    if (tap && r.height && r.width && (r.height < min || r.width < 47.5)) out.push(`táctil ${Math.round(r.width)}x${Math.round(r.height)}: ${el.textContent.slice(0, 30) || el.getAttribute('aria-label')}`)
  }
  return [...new Set(out)]
}"""


def shot(page, name, wait=600, full=True):
    page.wait_for_timeout(wait)
    size = str(page.viewport_size["width"])
    page.screenshot(path=str(OUT / f"{name}-{size}.jpg"), type="jpeg", quality=80, full_page=full)
    if MODE == "after":
        for p in page.evaluate(CHECK):
            problems.append(f"{name}-{size}: {p}")
    print("  ", name, size, flush=True)


def step(label, fn):
    try:
        fn()
    except Exception as e:
        print(f"  !! {label}: {str(e).splitlines()[0][:160]}", flush=True)
        problems.append(f"FALLÓ {label}")


def new_page(browser, size):
    w, h = SIZES[size]
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, is_mobile=True, has_touch=True,
                              reduced_motion="reduce", locale="es-CO", service_workers="block")
    page = ctx.new_page()
    page.set_default_timeout(20000)
    return page


def go(page, path, wait=1500):
    page.goto(BASE + path)
    page.wait_for_timeout(wait)


def nav(page, path, wait=1500):
    """Navega sin recargar (conserva el modo soporte y el estado sin conexión)."""
    page.evaluate("p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')) }", path)
    page.wait_for_timeout(wait)


def login(page, email):
    go(page, "/login", 500)
    page.fill("input[type=email]", email)
    page.fill("input[type=password]", PW)
    page.get_by_role("button", name=R("Ingresar")).click()
    page.wait_for_url(lambda u: "/login" not in u)
    page.wait_for_timeout(2500)


def btn(page, name):
    return page.get_by_role("button", name=R(name)).first


def tab(page, name):
    return page.get_by_role("tab", name=R(name)).first


def publico(b, s):
    page = new_page(b, s)
    go(page, "/login"); shot(page, "login")
    page.fill("input[type=email]", "nadie@x.test"); page.fill("input[type=password]", "x-incorrecta-123")
    btn(page, "Ingresar").click(); page.wait_for_selector("[role=alert]"); shot(page, "login-error")
    page.context.close()


def sistema(b, s):
    page = new_page(b, s)
    login(page, "admin@eyp.test")
    go(page, "/no-existe"); shot(page, "404")
    page.route("**/identitytoolkit.googleapis.com/**", lambda r: None)
    page.goto(BASE + "/"); page.wait_for_selector("[aria-label=Cargando]"); shot(page, "splash", 200)
    page.context.close()
    # perfil que no carga: Firestore no responde
    page = new_page(b, s)
    page.route("**/127.0.0.1:8080/**", lambda r: None)
    page.goto(BASE + "/login"); page.wait_for_selector("input[type=email]")
    page.fill("input[type=email]", "admin@eyp.test"); page.fill("input[type=password]", PW)
    btn(page, "Ingresar").click()
    page.wait_for_selector("text=No se pudo cargar tu perfil", timeout=30000); shot(page, "error-carga")
    page.context.close()
    # error global: una página que lanza al renderizar
    page = new_page(b, s)
    page.route("**/src/pages/NotFound.jsx*", lambda r: r.fulfill(content_type="text/javascript", body="export default function X(){ throw new Error('x') }"))
    go(page, "/login", 500); login(page, "admin@eyp.test")
    go(page, "/no-existe"); shot(page, "error-global")
    page.context.close()


def admin(b, s):
    page = new_page(b, s)
    login(page, "admin@eyp.test")
    shot(page, "hoy-alerta-cerrada", 1200)
    step("alerta", lambda: (page.locator("button[aria-expanded]").first.click(), shot(page, "hoy-alerta-abierta")))
    go(page, "/extinguishers"); shot(page, "inventario-todos")
    for name, label in (("inventario-al-dia", "Al día"), ("inventario-por-vencer", "Por vencer"), ("inventario-vencidos", "Vencidos")):
        step(name, lambda: (tab(page, label).click(), shot(page, name)))
    step("vacia", lambda: (tab(page, "Todos").click(), page.get_by_label("Buscar").fill("zzzz"), shot(page, "inventario-busqueda-vacia")))
    go(page, "/extinguishers/ext-co2"); shot(page, "ficha-datos")
    for name, label in (("ficha-qr", "QR"), ("ficha-fotos", "Fotos"), ("ficha-historial", "Historial")):
        step(name, lambda: (tab(page, label).click(), shot(page, name, 1500)))
    step("editar", lambda: (tab(page, "Datos").click(), btn(page, "Editar datos").click(), shot(page, "ficha-edicion")))
    step("eliminar", lambda: (go(page, "/extinguishers/ext-co2"), btn(page, "Dar de baja").click(), shot(page, "ficha-eliminar", full=False)))
    go(page, "/extinguishers/no-existe"); shot(page, "ficha-no-encontrada")
    go(page, "/extinguishers/new"); shot(page, "nuevo-extintor")
    step("errores", lambda: (btn(page, "Guardar y generar").click(), shot(page, "nuevo-extintor-errores")))
    def registrado():
        page.get_by_placeholder("EXT-001").fill("CAP-" + s)
        page.locator("select").nth(0).select_option("CO2")
        page.locator("input[type=number]").first.fill("5")
        zone = page.get_by_placeholder(R("Bodega norte"))
        if zone.count():
            zone.first.fill("Hangares")
        else:
            page.locator("select").filter(has_text=R("Selecciona zona")).select_option(index=1)
        btn(page, "Guardar y generar").click()
        page.wait_for_selector("text=Registrado correctamente"); shot(page, "extintor-registrado")
    step("registrado", registrado)
    go(page, "/reports"); shot(page, "informes")
    go(page, "/account"); shot(page, "cuenta")
    step("cuenta-error", lambda: (btn(page, "Actualizar contraseña").click(), shot(page, "cuenta-error")))
    step("salir", lambda: (btn(page, "Cerrar sesión").click(), shot(page, "cuenta-cerrar-sesion", full=False)))
    go(page, "/users"); shot(page, "usuarios")
    step("acciones", lambda: (btn(page, "Acciones de").click(), shot(page, "usuarios-acciones", full=False)))
    step("nuevo", lambda: (go(page, "/users"), btn(page, "Nuevo usuario").click(), shot(page, "usuario-nuevo"),
                           btn(page, "Crear usuario").click(), page.locator("input").first.fill("Pedro García"), shot(page, "usuario-nuevo-errores")))
    go(page, "/sites"); shot(page, "organizacion-sedes")
    step("sede", lambda: (btn(page, "Sede principal").click(), shot(page, "sede-zonas")))
    go(page, "/")
    step("offline", lambda: (page.context.set_offline(True), shot(page, "hoy-sin-conexion", full=False), page.context.set_offline(False)))
    def avisos():
        page.evaluate("async () => (await import('/src/lib/pwaUpdate.js')).setUpdateAvailable(() => {})")
        page.evaluate("async () => (await import('/src/lib/toast.js')).toast('Organización actualizada', { ms: 60000 })")
        shot(page, "aviso-version-nueva", full=False)
    step("avisos", avisos)
    def fotos():
        go(page, "/account")
        page.context.set_offline(True)
        page.evaluate("""async () => {
          const q = await import('/src/lib/photoQueue.js')
          const uid = (await import('/src/firebase.js')).auth.currentUser.uid
          await q.enqueuePhoto({ uid, orgId: 'EYP', blob: new Blob(['x'], { type: 'image/jpeg' }), storagePath: 'x/foto.jpg' })
        }""")
        shot(page, "fotos-pendientes", 900, full=False)
        page.context.set_offline(False)
    step("fotos", fotos)
    page.context.close()


def vacio(b, s):
    page = new_page(b, s)
    login(page, "admin@demo.test")
    shot(page, "hoy-sin-inspecciones", 1200)
    go(page, "/extinguishers"); shot(page, "inventario-sin-extintores")
    go(page, "/reports"); shot(page, "informes-vacio")
    page.route("**/127.0.0.1:8080/**", lambda r: None)
    nav(page, "/extinguishers", 16500); shot(page, "carga-reintentar")
    page.context.close()


def superadmin(b, s):
    page = new_page(b, s)
    login(page, "superadmin@revix.test")
    shot(page, "hoy-superadmin")
    go(page, "/organizations"); shot(page, "organizaciones")
    step("nueva", lambda: (btn(page, "Nueva organización").click(), btn(page, "Crear organización").click(), shot(page, "organizacion-nueva")))
    step("editor", lambda: (go(page, "/organizations"), page.locator("button[aria-expanded]", has_text="El Yopal").click(), shot(page, "organizacion-editor", 1500)))
    step("admin", lambda: (btn(page, "^Crear administrador$").click(), shot(page, "organizacion-crear-admin")))
    step("usuarios", lambda: (go(page, "/users"), btn(page, "Acciones de Admin El Yopal").click(), shot(page, "usuarios-acciones-superadmin", full=False),
                              btn(page, "Eliminar usuario").click(), shot(page, "usuarios-eliminar", full=False)))
    def soporte():
        go(page, "/")
        page.locator("select").first.select_option(label="El Yopal")
        btn(page, "Entrar en modo soporte").click()
        shot(page, "modo-soporte", 2000)
        nav(page, "/extinguishers/ext-co2"); shot(page, "modo-soporte-ficha")
    step("soporte", soporte)
    page.context.close()


def inspector(b, s):
    page = new_page(b, s)
    login(page, "inspector@eyp.test")
    shot(page, "hoy-inspector", 1200)
    go(page, "/extinguishers"); shot(page, "inventario-inspector")
    go(page, "/reports"); shot(page, "informes-inspector")
    page.context.close()


def sin_camara(b, s):
    page = new_page(b, s)
    login(page, "inspector@eyp.test")
    go(page, "/inspect"); shot(page, "inspeccion-inicio")
    btn(page, "Iniciar nueva inspecci").click(); shot(page, "escaner-sin-camara", 2500)
    page.context.close()


def flujo(b, s):
    """Cámara falsa con el QR de ext-pqs."""
    page = new_page(b, s)
    login(page, "inspector@eyp.test")
    go(page, "/inspect")
    btn(page, "Iniciar nueva inspecci").click()
    page.wait_for_selector("text=ítems completados", timeout=30000)
    shot(page, "checklist", 900)
    page.evaluate("scrollTo(0, 650)"); shot(page, "checklist-compacto", full=False)
    page.evaluate("scrollTo(0, 0)")
    btn(page, "Marcar todo como OK").click()
    page.get_by_role("button", name="Falla").nth(2).click()
    btn(page, "Guardar y escanear").click(); shot(page, "checklist-novedad-error")
    page.locator("#obs-novedad").fill("Sello roto")
    jpg = OUT / f"login-{s}.jpg"
    page.locator("input[type=file]").set_input_files(str(jpg)); shot(page, "checklist-foto", 1500)
    btn(page, "Guardar y escanear").click()
    shot(page, "escaner", 2500)
    step("aviso", lambda: (btn(page, "Finalizar").click(), shot(page, "finalizar-aviso", full=False),
                           btn(page, "Finalizar igual").click(), shot(page, "resumen", 900)))
    # recargar: la inspección en curso queda guardada en el dispositivo
    go(page, "/inspect", 2500); shot(page, "inspeccion-retomar-descartar", full=False)
    btn(page, "Retomar inspecci").click()
    btn(page, "Iniciar nueva inspecci").click()
    page.wait_for_selector("text=Pausar y guardar", timeout=30000)
    page.context.set_offline(True)
    btn(page, "Pausar y guardar").click()
    shot(page, "guardado-pendiente", 2500, full=False)
    page.context.set_offline(False)
    page.wait_for_timeout(2500)
    go(page, "/inspect", 2500)
    step("sesion", lambda: (btn(page, "Retomar sesión guardada").click(), shot(page, "inspeccion-sesion-guardada", full=False),
                            btn(page, "Descartar y empezar").click(), page.wait_for_timeout(1500)))
    page.context.close()


NAMES = [publico, sistema, admin, vacio, superadmin, inspector, sin_camara]

with sync_playwright() as p:
    cam = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={CAM}"]
    for size in SIZES:
        print(f"== {MODE} {size}", flush=True)
        b = p.chromium.launch()
        for fn in NAMES:
            if not ONLY or fn.__name__ in ONLY:
                step(fn.__name__, lambda: fn(b, size))
        b.close()
        if not ONLY or "flujo" in ONLY:
            b = p.chromium.launch(args=cam)
            step("flujo", lambda: flujo(b, size))
            b.close()

# comparacion.html: antes y después lado a lado
names = sorted({f.stem.rsplit("-", 1)[0] for d in ("before", "after") for f in (HERE / d).glob("*.jpg")})
html = ['<!doctype html><html lang="es"><meta charset="utf-8"><title>REVIX: antes y después</title>',
        '<style>body{font:14px system-ui;margin:24px;background:#e4e6e9;color:#16181b}section{margin:0 0 48px}'
        'div{display:flex;gap:16px;align-items:flex-start;overflow-x:auto}figure{margin:0}img{display:block;border:1px solid #999}'
        'nav a{display:inline-block;margin:0 12px 6px 0}</style>',
        f'<h1>REVIX: antes y después ({len(names)} pantallas)</h1><nav>', *[f'<a href="#{n}">{n}</a>' for n in names], '</nav>']
for n in names:
    html.append(f'<section id="{n}"><h2>{n}</h2><div>')
    for size in SIZES:
        for d, label in (("before", "Antes"), ("after", "Después")):
            if (HERE / d / f"{n}-{size}.jpg").exists():
                html.append(f'<figure><figcaption>{label} {size}px</figcaption><img loading="lazy" width="{size}" src="{d}/{n}-{size}.jpg" alt="{n} {label}"></figure>')
    html.append('</div></section>')
(HERE / "comparacion.html").write_text("\n".join(html), encoding="utf-8")
print("\n".join(problems) or "sin problemas")
