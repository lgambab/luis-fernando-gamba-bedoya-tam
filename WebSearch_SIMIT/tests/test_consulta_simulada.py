"""ETAPA 2 — Pruebas del flujo de consulta contra una página LOCAL simulada (no es el SIMIT).

Cubren: menú (visible / headless / salir), argumentos de terminal, importación de
consultar_simit() desde otro programa, ventanas informativas (al cargar, con retraso,
ausente, sin cierre, que no se cierra), CAPTCHA no confundido con ventana informativa,
continuación hasta el formulario y cierre del navegador.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

import pytest

from conftest import FIXTURES, ROOT
from web_search import consulta as C
from web_search import consultar_simit

BASE = (FIXTURES / "simit_simulado.html").resolve().as_uri()
GRAFICO = bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))
solo_grafico = pytest.mark.skipif(not GRAFICO, reason="sin soporte gráfico")


def url(modal: str = "carga", **extra) -> str:
    q = "&".join([f"modal={modal}"] + [f"{k}={v}" for k, v in extra.items()])
    return f"{BASE}?{q}"


def sin_teclado(_msg=""):
    pytest.fail("no debe pedirse entrada por teclado")


# --- Estados básicos (headless) -------------------------------------------
@pytest.mark.parametrize("valor,esperado", [
    ("SINREG1", C.SIN_REGISTROS), ("CONREG1", C.RESULTADO_NO_VERIFICADO),
    ("CAPTCHA1", C.REQUIERE_INTERVENCION), ("ERROR1", C.ERROR_SITIO)])
def test_e2_estados_headless(valor, esperado):
    r = consultar_simit(valor, headless=True, url=url(), timeout_ms=10_000)
    assert r.estado == esperado, r
    assert r.placa == C.enmascarar(valor)


def test_e2_tiempo_agotado_sin_pausa_fija():
    r = consultar_simit("LENTO1", headless=True, url=url(), timeout_ms=3_000)
    assert r.estado == C.TIEMPO_AGOTADO and r.etapa == "espera_resultado" and r.duracion_s < 15


@pytest.mark.parametrize("valor", ["", "AB", "ABC-123", "X" * 21, "ABC123\n", "ABC123\t", "ÁBC123"])
def test_e2_entrada_invalida(valor, monkeypatch):
    monkeypatch.setattr(C, "sync_playwright", lambda: pytest.fail("no debe abrirse el navegador"))
    r = consultar_simit(valor, headless=True, url=url())
    assert r.estado == C.ENTRADA_INVALIDA
    assert r.placa.startswith("[entrada oculta") and (not valor.strip() or valor.strip() not in r.placa)


def test_e2_entrada_corta_no_se_muestra():
    assert C.enmascarar("AB") == "[entrada oculta, 2 caracteres]"
    assert C.enmascarar("ABC123") == "ABC***"


# --- Resultado: tabla ajena, desconocido (hallazgo 5) -----------------------
def test_e2_tabla_ajena_nunca_es_infraccion():
    r = consultar_simit("TABLAAJENA1", headless=True, url=url(), timeout_ms=10_000)
    assert r.estado == C.RESULTADO_NO_VERIFICADO and r.estado not in C.EXITOSOS, r


def test_e2_tabla_con_id_no_verificado_tampoco_es_infraccion():
    # ETAPA 3: solo #multaTable (plantilla oficial) cuenta; cualquier otra tabla da RESULTADO_DESCONOCIDO
    assert consultar_simit("CONREG1", headless=True, url=url(), timeout_ms=10_000).estado == C.RESULTADO_DESCONOCIDO


@pytest.mark.parametrize("valor,timeout", [("DESCONOCIDO1", 3_000), ("LENTO1", 3_000), ("ERROR1", 10_000)])
def test_e2_desconocido_timeout_o_error_nunca_sin_registros(valor, timeout):
    assert consultar_simit(valor, headless=True, url=url(), timeout_ms=timeout).estado != C.SIN_REGISTROS


# --- Arranque de Chromium (hallazgo 2) --------------------------------------
class _PWFalso:
    def __init__(self, exc): self.exc, self.detenido = exc, False
    def start(self): return self
    def stop(self): self.detenido = True
    @property
    def chromium(self):
        exc = self.exc
        class _B:
            def launch(self, **kw): raise exc
        return _B()


@pytest.mark.parametrize("exc", [C.PWError("Executable doesn't exist (simulado)"), OSError("sin permisos (simulado)")])
def test_e2_fallo_de_arranque_controlado(monkeypatch, exc):
    falso = _PWFalso(exc)
    monkeypatch.setattr(C, "sync_playwright", lambda: falso)
    r = consultar_simit("SINREG1", headless=True, url=url())
    assert r.estado == C.ERROR_NAVEGADOR and r.etapa == "apertura", r
    assert falso.detenido, "Playwright debe detenerse aunque launch falle"


def test_e2_fallo_de_inicio_de_playwright(monkeypatch):
    class _NoInicia:
        def start(self): raise RuntimeError("driver no inicia (simulado)")
    monkeypatch.setattr(C, "sync_playwright", lambda: _NoInicia())
    r = consultar_simit("SINREG1", headless=True, url=url())
    assert r.estado == C.ERROR_NAVEGADOR and r.etapa == "apertura"


# --- Ventanas informativas (5–9) --------------------------------------------
def test_e2_05_modal_al_cargar_se_cierra_y_continua():
    r = consultar_simit("SINREG1", headless=True, url=url("carga"), timeout_ms=10_000)
    assert r.estado == C.SIN_REGISTROS and r.modales_cerrados == 1, r


def test_e2_06_modal_con_retraso_se_cierra_y_continua():
    # El formulario está listo antes que el modal; con slow_mo el modal aparece entre escritura y clic.
    r = consultar_simit("SINREG1", headless=True, slow_mo=400, url=url("retraso", ms=600), timeout_ms=10_000)
    assert r.estado == C.SIN_REGISTROS and r.modales_cerrados == 1, r


def test_e2_07_sin_modal():
    r = consultar_simit("SINREG1", headless=True, url=url("ninguno"), timeout_ms=10_000)
    assert r.estado == C.SIN_REGISTROS and r.modales_cerrados == 0, r


def test_e2_08a_modal_sin_boton_de_cierre():
    r = consultar_simit("SINREG1", headless=True, url=url("sincierre"), timeout_ms=10_000)
    assert r.estado == C.ERROR_MODAL and "no tiene un botón de cierre" in r.mensaje, r
    assert r.etapa.endswith("modal"), r.etapa  # etapa exacta en la que apareció


def test_e2_08b_modal_que_no_desaparece():
    r = consultar_simit("SINREG1", headless=True, url=url("atascado"), timeout_ms=15_000)
    assert r.estado == C.ERROR_MODAL and "sigue visible" in r.mensaje, r


@pytest.mark.parametrize("modal,esperado", [("oculto_primero", 1), ("reaparece", 2), ("boton_ambiguo", 1)])
def test_e2_modal_casos_de_seleccion(modal, esperado):
    r = consultar_simit("SINREG1", headless=True, slow_mo=300, url=url(modal), timeout_ms=15_000)
    assert r.estado == C.SIN_REGISTROS and r.modales_cerrados == esperado, r


@pytest.mark.parametrize("modal,esperado", [
    ("captcha", C.REQUIERE_INTERVENCION),   # visible
    ("captcha_none", C.SIN_REGISTROS),      # display:none
    ("captcha_hidden", C.SIN_REGISTROS)])   # visibility:hidden
def test_e2_visibilidad_del_captcha(modal, esperado):
    r = consultar_simit("SINREG1", headless=True, slow_mo=400, url=url(modal), timeout_ms=10_000)
    assert r.estado == esperado, r


def test_e2_captcha_no_se_trata_como_modal_informativo():
    r = consultar_simit("SINREG1", headless=True, slow_mo=400, url=url("captcha"), timeout_ms=10_000)
    assert r.estado == C.REQUIERE_INTERVENCION and r.modales_cerrados == 0, r


# --- Interfaz de terminal (1–3) ---------------------------------------------
def _entradas(*valores):
    it = iter(valores)
    return lambda _msg="": next(it)


def test_e2_menu_salir_con_0_sin_placa_ni_navegador(monkeypatch, capsys):
    import main
    monkeypatch.setattr(main, "consultar_simit", lambda *a, **k: pytest.fail("no debe consultar"))
    monkeypatch.setattr(C, "sync_playwright", lambda: pytest.fail("no debe abrir Chromium"))
    pedidos = []
    assert main.main([], entrada=lambda m="": pedidos.append(m) or "0") == 0
    assert "Saliendo" in capsys.readouterr().out
    assert len(pedidos) == 1 and "Placa" not in pedidos[0]


def test_e2_menu_3_ya_no_sale(monkeypatch, capsys):
    import main
    assert main.main([], entrada=_entradas("3", "0")) == 0
    assert "Opción no válida" in capsys.readouterr().out


def test_e2_menu_placa_vacia_cancela_sin_volver_a_pedir(monkeypatch):
    import main
    monkeypatch.setattr(main, "consultar_simit", lambda *a, **k: pytest.fail("no debe consultar"))
    pedidos = []
    seq = iter(["2", "   "])
    assert main.main([], entrada=lambda m="": pedidos.append(m) or next(seq)) == 2
    assert len(pedidos) == 2  # opción y placa; no se vuelve a pedir


# --- Código de salida del script de pruebas (hallazgo 7) ---------------------
def test_e2_script_devuelve_error_si_falla_una_comprobacion():
    proc = subprocess.run(["bash", str(ROOT / "scripts" / "etapa2_pruebas.sh")], cwd=ROOT, capture_output=True,
                          text=True, timeout=60, env={**os.environ, "ETAPA2_FALLO_SIMULADO": "1"})
    assert proc.returncode == 1, proc.stdout[-500:]
    assert "fallos=1" in proc.stdout


def test_e2_02_menu_headless(monkeypatch, capsys):
    import main
    monkeypatch.setattr(main, "URL_SIMIT", url("retraso", ms=300))
    monkeypatch.setattr(main, "crear_parser", lambda f=main.crear_parser: _parser_con_url(f, url("carga")))
    rc = main.main([], entrada=_entradas("9", "2", "SINREG1"))  # opción inválida, luego headless
    out = capsys.readouterr().out
    assert rc == 0 and "Opción no válida" in out
    assert json.loads(out[out.index("{"):])["estado_consulta"] == C.SIN_REGISTROS  # ETAPA 4: salida con el contrato v1.0


@solo_grafico
def test_e2_01_menu_visible_espera_enter(monkeypatch, capsys):
    import main
    monkeypatch.setattr(main, "crear_parser", lambda f=main.crear_parser: _parser_con_url(f, url("retraso", ms=300)))
    pedidos = []
    seq = iter(["1", "SINREG1"])
    rc = main.main([], entrada=lambda m="": pedidos.append(m) or next(seq, ""))
    assert rc == 0
    assert any("Presione Enter" in m for m in pedidos), pedidos


def test_e2_03_argumentos_headless(capsys):
    import main
    rc = main.main(["SINREG1", "--headless", "--url", url(), "--timeout", "10"], entrada=sin_teclado)
    salida = json.loads(capsys.readouterr().out)
    assert rc == 0 and salida["estado_consulta"] == C.SIN_REGISTROS and salida["placa"] == "SIN****"  # ETAPA 4


def test_e2_03_headless_sin_placa_falla_sin_preguntar():
    import main
    assert main.main(["--headless"], entrada=sin_teclado) == 2


@solo_grafico
def test_e2_03_argumentos_visible_no_keep_open():
    import main
    assert main.main(["SINREG1", "--url", url(), "--slow-mo", "100", "--no-keep-open", "--quiet"],
                     entrada=sin_teclado) == 0


# --- Importación desde otro programa (4) -----------------------------------
def test_e2_04_importacion_desde_otro_programa():
    codigo = (
        "import sys, json\n"
        "from web_search import consultar_simit\n"
        "import playwright.sync_api as s\n"
        f"r = consultar_simit('SINREG1', headless=True, url={url()!r}, timeout_ms=10000)\n"
        "print(json.dumps(r.a_dict()))\n"
    )
    proc = subprocess.run([sys.executable, "-c", codigo], cwd=ROOT, capture_output=True, text=True,
                          stdin=subprocess.DEVNULL, timeout=60, env={**os.environ, "PYTHONPATH": os.pathsep.join([str(ROOT), os.environ.get("PYTHONPATH", "")])})
    assert proc.returncode == 0, proc.stderr
    assert json.loads(proc.stdout.strip().splitlines()[-1])["estado"] == C.SIN_REGISTROS
    assert proc.stderr == ""  # headless: sin mensajes ni preguntas


def test_e2_04_importar_no_abre_navegador():
    proc = subprocess.run([sys.executable, "-c", "import web_search, main; print('ok')"], cwd=ROOT,
                          capture_output=True, text=True, timeout=30, env={**os.environ, "PYTHONPATH": os.pathsep.join([str(ROOT), os.environ.get("PYTHONPATH", "")])})
    assert proc.stdout.strip() == "ok", proc.stderr


def _parser_con_url(fabrica, u):
    ap = fabrica()
    ap.set_defaults(url=u)
    return ap
