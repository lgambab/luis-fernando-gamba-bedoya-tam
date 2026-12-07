"""Configuración compartida de las pruebas de la ETAPA 0.

Proporciona rutas del proyecto y un control automático de procesos de Chromium:
después de cada prueba se verifica que no queden procesos iniciados desde
browsers/ (Prueba 09 — cierre de recursos).
"""
from __future__ import annotations

import os
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
VENV = ROOT / ".venv"
BROWSERS = ROOT / "browsers"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
EVIDENCIA = ROOT / "logs" / "evidencia"


def procesos_navegador_proyecto() -> dict[int, str]:
    """PIDs cuyo ejecutable o línea de comandos está dentro de browsers/."""
    marca = str(BROWSERS)
    encontrados: dict[int, str] = {}
    propio = os.getpid()
    for entrada in Path("/proc").iterdir():
        if not entrada.name.isdigit() or int(entrada.name) == propio:
            continue
        try:
            cmd = (entrada / "cmdline").read_bytes().replace(b"\0", b" ").decode(errors="replace")
        except OSError:
            continue
        if marca in cmd and "pytest" not in cmd:
            encontrados[int(entrada.name)] = cmd[:160]
    return encontrados


def esperar_cierre(previos: set[int], limite_s: float = 5.0) -> dict[int, str]:
    """Espera (con límite) a que terminen los procesos nuevos; devuelve los restantes."""
    fin = time.monotonic() + limite_s
    while True:
        nuevos = {p: c for p, c in procesos_navegador_proyecto().items() if p not in previos}
        if not nuevos or time.monotonic() > fin:
            return nuevos
        time.sleep(0.2)


@pytest.fixture(scope="session")
def rutas() -> dict[str, Path]:
    EVIDENCIA.mkdir(parents=True, exist_ok=True)
    return {"root": ROOT, "venv": VENV, "browsers": BROWSERS,
            "fixtures": FIXTURES, "evidencia": EVIDENCIA}


@pytest.fixture(scope="session")
def url_formulario() -> str:
    return (FIXTURES / "formulario_prueba.html").resolve().as_uri()


# Ámbito de módulo (no de sesión): una instancia síncrona de Playwright abierta durante toda la
# sesión impide que consultar_simit() inicie la suya en módulos posteriores
# ("Sync API inside the asyncio loop"; detectado en la ETAPA 3, logs/etapa3_20261128_234718.log).
@pytest.fixture(scope="module")
def playwright_sync():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        yield p


@pytest.fixture(autouse=True)
def sin_procesos_huerfanos():
    """Prueba 09 aplicada a cada prueba: ningún Chromium del proyecto debe sobrevivir."""
    previos = set(procesos_navegador_proyecto())
    yield
    restantes = esperar_cierre(previos)
    assert not restantes, f"Procesos de Chromium sin cerrar: {restantes}"


# --- ETAPA 7: ninguna prueba puede contactar el SIMIT real -------------------------------------------
# Todo navegador abierto durante las pruebas recibe una ruta que ABORTA, antes de enviarla, cualquier
# petición a un host del SIMIT o de la FCM, y la anota. La prueba falla si hubo algún intento.
# El host centinela .test (RFC 6761, nunca resuelve) permite comprobar la guarda sin tocar el sitio real.
import re as _re

HOSTS_BLOQUEADOS = _re.compile(r"^https?://([^/]*\.)?(fcm\.org\.co|guarda-simit\.test)(:\d+)?(/|$)", _re.I)
INTENTOS_BLOQUEADOS: list[str] = []


def es_host_bloqueado(url: str) -> bool:
    return bool(HOSTS_BLOQUEADOS.match(url or ""))


def _instalar_guarda(objetivo):
    def _abortar(route):
        INTENTOS_BLOQUEADOS.append(route.request.url.split("?")[0][:120])
        route.abort("blockedbyclient")
    objetivo.route(HOSTS_BLOQUEADOS, _abortar)
    return objetivo


@pytest.fixture(autouse=True)
def sin_contacto_con_simit(monkeypatch):
    from playwright.sync_api import Browser
    original_ctx, original_page = Browser.new_context, Browser.new_page
    monkeypatch.setattr(Browser, "new_context", lambda self, *a, **k: _instalar_guarda(original_ctx(self, *a, **k)))
    monkeypatch.setattr(Browser, "new_page", lambda self, *a, **k: _instalar_guarda(original_page(self, *a, **k)))
    inicio = len(INTENTOS_BLOQUEADOS)
    yield
    nuevos = INTENTOS_BLOQUEADOS[inicio:]
    centinela = [u for u in nuevos if "guarda-simit.test" in u]
    reales = [u for u in nuevos if u not in centinela]
    assert not reales, f"Una prueba intentó contactar el SIMIT real (bloqueado): {reales}"
