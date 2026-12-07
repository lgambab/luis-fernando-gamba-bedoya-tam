"""Pruebas de la ETAPA 0 — verificación del entorno de desarrollo.

Solo usan una página HTML local sintética y https://example.com.
No consultan el SIMIT ni utilizan placas reales.
"""
from __future__ import annotations

import os
import shutil
import socket
import ssl
import subprocess
import sys
from pathlib import Path

import pytest

from conftest import BROWSERS, ROOT, VENV, esperar_cierre, procesos_navegador_proyecto

TIMEOUT_MS = 30_000
PAUSA_VISUAL_S = float(os.environ.get("ETAPA0_PAUSA_VISUAL", "1.5"))
HOST_RED = "example.com"


def _hay_soporte_grafico() -> bool:
    return bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))


# --------------------------------------------------------------------------
# Prueba 01 — Entorno virtual
# --------------------------------------------------------------------------
def test_01_python_es_del_venv():
    assert sys.prefix != sys.base_prefix, "Python no se ejecuta dentro de un entorno virtual"
    assert Path(sys.prefix).resolve() == VENV.resolve(), f"sys.prefix={sys.prefix}"
    assert str(Path(sys.executable)).startswith(str(VENV)), f"sys.executable={sys.executable}"


def test_01_pip_es_del_venv():
    salida = subprocess.run([sys.executable, "-m", "pip", "--version"],
                            capture_output=True, text=True, check=True).stdout
    print(salida.strip())
    assert str(VENV) in salida, salida
    pip_path = shutil.which("pip")
    if pip_path is not None and os.environ.get("VIRTUAL_ENV"):
        assert pip_path.startswith(str(VENV)), f"pip en PATH: {pip_path}"


# --------------------------------------------------------------------------
# Prueba 02 — Importación de dependencias
# --------------------------------------------------------------------------
def test_02_importaciones():
    import importlib.metadata as md

    import playwright
    import pytest as _pytest
    from playwright.sync_api import sync_playwright  # noqa: F401

    print("playwright", md.version("playwright"), playwright.__file__)
    print("pytest", _pytest.__version__, _pytest.__file__)
    assert str(VENV) in playwright.__file__
    assert str(VENV) in _pytest.__file__


# --------------------------------------------------------------------------
# Prueba 03 — Disponibilidad de Chromium en la ruta configurada
# --------------------------------------------------------------------------
def test_03_variable_browsers_path():
    valor = os.environ.get("PLAYWRIGHT_BROWSERS_PATH")
    assert valor, "PLAYWRIGHT_BROWSERS_PATH no definido: use scripts/activar_entorno.sh"
    assert Path(valor).resolve() == BROWSERS.resolve(), valor


def test_03_chromium_localizado_y_ejecutable(playwright_sync):
    ruta = Path(playwright_sync.chromium.executable_path)
    print("executable_path:", ruta)
    assert ruta.is_file(), f"No existe {ruta}"
    assert str(ruta).startswith(str(BROWSERS)), f"Chromium fuera de browsers/: {ruta}"
    version = subprocess.run([str(ruta), "--version"], capture_output=True, text=True, timeout=60)
    print("chromium --version:", version.stdout.strip(), version.stderr.strip()[:300])
    assert version.returncode == 0, version.stderr[:500]


# --------------------------------------------------------------------------
# Prueba 04 — Ejecución en modo gráfico (headless=False)
# --------------------------------------------------------------------------
def test_04_modo_grafico(playwright_sync, url_formulario, rutas):
    if not _hay_soporte_grafico():
        pytest.skip("BLOQUEADO: sin DISPLAY ni WAYLAND_DISPLAY (no hay WSLg/X11/Wayland en esta sesión)")
    navegador = playwright_sync.chromium.launch(headless=False)
    try:
        pagina = navegador.new_page()
        pagina.goto(url_formulario, timeout=TIMEOUT_MS)
        agente = pagina.evaluate("navigator.userAgent")
        alto = pagina.evaluate("window.outerHeight")
        ancho = pagina.evaluate("window.outerWidth")
        print("userAgent:", agente, "| ventana:", ancho, "x", alto)
        assert "HeadlessChrome" not in agente, "El navegador se ejecutó sin ventana"
        assert alto > 0 and ancho > 0
        assert pagina.title() == "Formulario de prueba local - Etapa 0"
        pagina.screenshot(path=str(rutas["evidencia"] / "prueba04_modo_grafico.png"))
        pagina.wait_for_timeout(PAUSA_VISUAL_S * 1000)  # solo para observación humana
    finally:
        navegador.close()


# --------------------------------------------------------------------------
# Prueba 05 — Ejecución headless
# --------------------------------------------------------------------------
def test_05_modo_headless(playwright_sync, url_formulario):
    navegador = playwright_sync.chromium.launch(headless=True)
    try:
        pagina = navegador.new_page()
        pagina.goto(url_formulario, timeout=TIMEOUT_MS)
        agente = pagina.evaluate("navigator.userAgent")
        print("userAgent:", agente)
        assert pagina.title() == "Formulario de prueba local - Etapa 0"
        assert pagina.get_by_role("heading", name="Formulario de prueba local").is_visible()
    finally:
        navegador.close()


# --------------------------------------------------------------------------
# Prueba 06 — Interacción con elementos HTML
# --------------------------------------------------------------------------
@pytest.mark.parametrize("modo_headless", [True, False], ids=["headless", "grafico"])
def test_06_interaccion_formulario(playwright_sync, url_formulario, rutas, modo_headless):
    if not modo_headless and not _hay_soporte_grafico():
        pytest.skip("BLOQUEADO: sin soporte gráfico")
    from playwright.sync_api import expect

    navegador = playwright_sync.chromium.launch(headless=modo_headless)
    try:
        pagina = navegador.new_page()
        pagina.goto(url_formulario, timeout=TIMEOUT_MS)
        campo = pagina.get_by_label("Texto de prueba")
        campo.fill("texto sintetico 01")                       # escritura (E0-11)
        assert campo.input_value() == "texto sintetico 01"
        pagina.get_by_role("button", name="Enviar").click()   # botón (E0-12)
        resultado = pagina.get_by_role("status")
        expect(resultado).to_have_attribute("data-estado", "listo", timeout=TIMEOUT_MS)  # espera explícita
        texto = resultado.inner_text()                         # extracción (E0-13)
        print("resultado extraído:", repr(texto))
        assert texto == "Recibido: TEXTO SINTETICO 01"
        sufijo = "headless" if modo_headless else "grafico"
        pagina.screenshot(path=str(rutas["evidencia"] / f"prueba06_{sufijo}.png"))
    finally:
        navegador.close()


# --------------------------------------------------------------------------
# Prueba 07 — Conectividad (se separan DNS, TCP, TLS y navegador)
# --------------------------------------------------------------------------
def test_07a_dns():
    try:
        direcciones = {r[4][0] for r in socket.getaddrinfo(HOST_RED, 443)}
    except socket.gaierror as exc:
        pytest.fail(f"FALLO DNS: no se resolvió {HOST_RED}: {exc}")
    print("DNS:", sorted(direcciones))
    assert direcciones


def test_07b_tcp():
    try:
        with socket.create_connection((HOST_RED, 443), timeout=10):
            pass
    except OSError as exc:
        pytest.fail(f"FALLO DE CONEXIÓN TCP a {HOST_RED}:443: {exc}")


def test_07c_tls():
    contexto = ssl.create_default_context()
    try:
        with socket.create_connection((HOST_RED, 443), timeout=10) as s:
            with contexto.wrap_socket(s, server_hostname=HOST_RED) as tls:
                cert = tls.getpeercert()
                print("TLS:", tls.version(), "| emisor:", dict(x[0] for x in cert["issuer"]).get("organizationName"))
    except ssl.SSLCertVerificationError as exc:
        pytest.fail(f"FALLO DE CERTIFICADO: {exc}")
    except OSError as exc:
        pytest.fail(f"FALLO TLS/RED: {exc}")


def test_07d_chromium_internet(playwright_sync):
    navegador = playwright_sync.chromium.launch(headless=True)
    try:
        pagina = navegador.new_page()
        try:
            respuesta = pagina.goto(f"https://{HOST_RED}", timeout=TIMEOUT_MS)
        except Exception as exc:  # error de navegación: se reporta el código de Chromium
            pytest.fail(f"FALLO DEL NAVEGADOR al navegar (ver net::ERR_*): {exc}")
        assert respuesta is not None
        print("HTTP:", respuesta.status, "| título:", pagina.title())
        assert respuesta.status == 200
        # La conectividad se valida con el estado HTTP y el título del documento
        # (ambos vienen del servidor). No se depende del marcado interno de la
        # página (p. ej. un <h1>), que example.com puede cambiar sin aviso.
        assert "Example Domain" in pagina.title()
        cuerpo = pagina.locator("body").inner_text(timeout=5_000)
        print("encabezados h1:", pagina.locator("h1").count(),
              "| inicio del cuerpo:", " ".join(cuerpo.split())[:120])
        assert cuerpo.strip(), "La página cargó sin texto visible en <body>"
    finally:
        navegador.close()


# --------------------------------------------------------------------------
# Prueba 09 — Cierre de recursos (explícita; además conftest la aplica a todas)
# --------------------------------------------------------------------------
def test_09_cierre_de_recursos(playwright_sync, url_formulario):
    previos = set(procesos_navegador_proyecto())
    navegador = playwright_sync.chromium.launch(headless=True)
    try:
        activos = {p for p in procesos_navegador_proyecto() if p not in previos}
        print("procesos durante la ejecución:", len(activos))
        assert activos, "No se detectaron procesos de Chromium: el control de procesos no es fiable"
        navegador.new_page().goto(url_formulario, timeout=TIMEOUT_MS)
    finally:
        navegador.close()
    restantes = esperar_cierre(previos)
    print("procesos restantes tras close():", restantes)
    assert not restantes


def test_09_cierre_ante_excepcion(playwright_sync, url_formulario):
    """El navegador se cierra aunque ocurra un error durante la prueba."""
    previos = set(procesos_navegador_proyecto())
    with pytest.raises(RuntimeError):
        navegador = playwright_sync.chromium.launch(headless=True)
        try:
            navegador.new_page().goto(url_formulario, timeout=TIMEOUT_MS)
            raise RuntimeError("error provocado")
        finally:
            navegador.close()
    assert not esperar_cierre(previos)


def test_ubicacion_del_proyecto():
    """E0-22: el proyecto, el entorno y los navegadores están en el disco C."""
    for ruta in (ROOT, VENV, BROWSERS):
        assert str(ruta.resolve()).startswith("/mnt/c/WebSearch_SIMIT"), ruta


# --------------------------------------------------------------------------
# Prueba 10 — Configuración reproducible (proceso nuevo, entorno limpio)
# --------------------------------------------------------------------------
def test_10_activacion_en_entorno_limpio():
    """scripts/activar_entorno.sh debe bastar en un shell sin VIRTUAL_ENV ni PLAYWRIGHT_BROWSERS_PATH."""
    script = ROOT / "scripts" / "activar_entorno.sh"
    sonda = ("import os,sys;from playwright.sync_api import sync_playwright as s;"
             "p=s().start();print(sys.prefix);print(os.environ['PLAYWRIGHT_BROWSERS_PATH']);"
             "print(p.chromium.executable_path);p.stop()")
    cmd = f'source "{script}" >/dev/null && python -c "{sonda}"'
    entorno = {"HOME": os.environ.get("HOME", "/tmp"), "PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8"}
    r = subprocess.run(["bash", "--noprofile", "--norc", "-c", cmd], env=entorno,
                       capture_output=True, text=True, timeout=120)
    print(r.stdout, r.stderr[:500])
    assert r.returncode == 0, r.stderr[:800]
    prefijo, browsers_path, ejecutable = r.stdout.strip().splitlines()[-3:]
    assert Path(prefijo).resolve() == VENV.resolve()
    assert Path(browsers_path).resolve() == BROWSERS.resolve()
    assert ejecutable.startswith(str(BROWSERS))
