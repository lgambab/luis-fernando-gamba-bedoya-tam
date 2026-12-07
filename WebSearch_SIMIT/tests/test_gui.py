"""ETAPA 8 — Interfaz gráfica (gui.py). Todo SINTÉTICO: página local; la guarda de conftest impide tocar el SIMIT."""
from __future__ import annotations

import logging
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

tk = pytest.importorskip("tkinter", reason="Tkinter no instalado (Ubuntu: python3-tk)")

import gui  # noqa: E402
from web_search import consulta as C  # noqa: E402
from web_search import estructura as E  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
LOCAL = (ROOT / "tests" / "fixtures" / "simit_simulado.html").resolve().as_uri() + "?modal=carga"


@pytest.fixture
def raiz():
    try:
        r = tk.Tk()
    except tk.TclError as exc:
        pytest.skip(f"sin entorno gráfico: {exc}")
    r.withdraw()
    h = gui.configurar_terminal("INFO")   # como `python gui.py`: registro en la terminal (stderr)
    yield r
    logging.getLogger("web_search").removeHandler(h)
    try:
        for a in r.tk.call("after", "info"):
            r.after_cancel(a)
        r.destroy()
    except tk.TclError:
        pass


def bombear(app, condicion, limite_s=60.0):
    """Procesa eventos de Tk (como mainloop) hasta que se cumpla la condición."""
    fin = time.monotonic() + limite_s
    while time.monotonic() < fin:
        app.raiz.update()
        if condicion():
            return True
        time.sleep(0.02)
    return False


def consulta_fija(estado_placa: str = "SINREG1", demora: float = 0.0, llamadas: list | None = None):
    """Sustituto de consultar_simit (para pruebas de la interfaz): devuelve un resultado válido del contrato."""
    def _c(placa, modo=None, al_mostrar_resultado=None, **_):
        if llamadas is not None:
            llamadas.append(placa)
        time.sleep(demora)
        r = C.ResultadoConsulta(estado=C.SIN_INFRACCIONES, placa=C.enmascarar(placa), mensaje="sintético", etapa="resultado")
        return E.asegurar_valido(E.estructurar(r, url=LOCAL))
    return _c


# 01 — apertura, componentes e indicador real/simulado ----------------------------------------------------
def test_e8_01_ventana_y_componentes(raiz):
    app = gui.App(raiz, url=LOCAL)
    assert raiz.title() == "WebSearch SIMIT — Proyecto TAM"
    assert "SIMULADO" in app.fuente.cget("text") and "NO es el SIMIT" in app.fuente.cget("text")
    assert (app.boton.cget("text"), app.nueva.cget("text")) == ("Consultar placa", "Nueva consulta")
    assert app.modo.get() == "produccion" and not hasattr(app, "cerrar_nav")


def test_e8_01b_indicador_real_por_defecto(raiz):
    app = gui.App(raiz)   # no consulta nada: solo construye la ventana
    assert "SIMIT REAL" in app.fuente.cget("text")


# 02-05 — entrada y modos -----------------------------------------------------------------------------
def test_e8_02_mayusculas_visuales(raiz):
    app = gui.App(raiz, url=LOCAL)
    app.placa.set("abc 123")
    raiz.update()
    assert app.placa.get() == "ABC 123"


@pytest.mark.parametrize("valor,texto", [("", "ingrese una placa"), ("   ", "ingrese una placa"), ("AB-12", "Solo se admiten")])
def test_e8_03_placa_invalida_o_vacia_no_consulta(raiz, valor, texto):
    llamadas = []
    app = gui.App(raiz, url=LOCAL, consultar=consulta_fija(llamadas=llamadas))
    app.placa.set(valor)
    app.consultar_placa()
    raiz.update()
    assert app.trabajo is None and llamadas == []
    assert "Placa no válida" in app.titular.cget("text") and texto in app.titular.cget("text")


def test_e8_04_seleccion_de_modos(raiz):
    app = gui.App(raiz, url=LOCAL)
    app.modo.set("desarrollo"); app._modo_cambiado()
    assert str(app.slow_spin.cget("state")) == "normal" and str(app.pausa_spin.cget("state")) == "normal"
    app.modo.set("produccion"); app._modo_cambiado()
    assert str(app.slow_spin.cget("state")) == "disabled"


# 06-08 — consultas simuladas reales del módulo (página local) ---------------------------------------------
def _consultar(app, placa):
    app.placa.set(placa)
    app.consultar_placa()
    assert bombear(app, lambda: app.trabajo is None and app.ultimo is not None, 90)
    return app.ultimo


def test_e8_06_con_infracciones_tabla_multiple(raiz, capsys):
    app = gui.App(raiz, url=LOCAL)
    d = _consultar(app, "multi01")
    assert d["estado_consulta"] == C.CON_INFRACCIONES
    assert "3 registro(s)" in app.titular.cget("text") and "RESULTADO SIMULADO" in app.detalle.get()
    filas = [app.tabla.item(i, "values") for i in app.tabla.get_children()]
    assert [f[2] for f in filas] == ["C02", "D12", "B01"]
    assert filas[2][7] == "$ 1.200.000" and filas[0][6] == "Secretaría Sintética"
    err = capsys.readouterr().err
    for paso in ("[INFO] Validando placa", "Iniciando Chromium", "Entrando a la página local de prueba (SIMULADA",
                 "[OK] ", "Página cargada", "Digitando placa MUL****", "Presionando botón de consulta",
                 "Esperando resultados", "Revisando multas y comparendos", "Extrayendo información",
                 "Generando JSON", "Consulta completada: CON_INFRACCIONES", "Resultados presentados en la interfaz"):
        assert paso in err, paso
    assert "MULTI01" not in err                                   # sin placa completa en la terminal


def test_e8_07_sin_infracciones(raiz):
    app = gui.App(raiz, url=LOCAL)
    d = _consultar(app, "SINREG1")
    assert d["estado_consulta"] == C.SIN_INFRACCIONES
    assert "No se encontraron multas ni comparendos" in app.titular.cget("text")
    assert d["fecha_consulta"] in app.detalle.get() and "SIMIT" in app.detalle.get()
    assert not app.tabla.get_children()


@pytest.mark.parametrize("placa,estado", [("CAPTCHA1", C.REQUIERE_INTERVENCION), ("DESCONOCIDO1", C.RESULTADO_DESCONOCIDO)])
def test_e8_08_consulta_fallida_nunca_dice_sin_multas(raiz, placa, estado, capsys):
    app = gui.App(raiz, url=LOCAL)
    d = _consultar(app, placa)
    assert d["estado_consulta"] == estado
    assert app.titular.cget("text").startswith("Consulta fallida")
    assert "No se encontraron" not in app.titular.cget("text") and gui.MENSAJE_FALLO in app.detalle.get()
    assert "Consulta NO completada" in capsys.readouterr().err   # la etapa y la causa quedan en la terminal


def test_e8_08b_ningun_estado_fallido_se_presenta_como_sin_multas():
    for estado in E.ESTADOS:
        if estado in C.EXITOSOS:
            continue
        r = C.ResultadoConsulta(estado=estado, placa="ABC***", mensaje="x", etapa="prueba",
                                causa=None if estado == C.EXTRACCION_PARCIAL else "prueba")
        d = E.estructurar(r, url=LOCAL)
        nivel, titular, detalle = gui.texto_resultado(d)
        assert nivel in ("aviso", "error") and "No se encontraron" not in titular and "Sin multas" not in titular


# 09-12 — estados, congelamiento, consultas simultáneas, cierre ------------------------------------------
def test_e8_09_estado_se_actualiza_y_no_se_congela(raiz):
    app = gui.App(raiz, url=LOCAL, consultar=consulta_fija(demora=2.0))
    vistos, latidos = [], []
    app.estado.trace_add("write", lambda *_: vistos.append(app.estado.get()))
    def latido():
        latidos.append(time.monotonic())
        if app.trabajo is not None:
            raiz.after(50, latido)
    app.placa.set("SINREG1")
    app.consultar_placa()
    raiz.after(50, latido)
    assert str(app.boton.cget("state")) == "disabled"
    assert bombear(app, lambda: app.trabajo is None, 30)
    saltos = [b - a for a, b in zip(latidos, latidos[1:])]
    assert len(latidos) > 20 and max(saltos) < 0.5, max(saltos)  # la ventana siguió respondiendo
    assert any("Consultando" in v for v in vistos) and "Consulta terminada" in vistos[-1]
    assert str(app.boton.cget("state")) == "normal"


def test_e8_10_no_hay_consultas_simultaneas(raiz):
    llamadas = []
    app = gui.App(raiz, url=LOCAL, consultar=consulta_fija(demora=1.0, llamadas=llamadas))
    app.placa.set("SINREG1")
    app.consultar_placa()
    app.consultar_placa()                          # segundo clic
    app.entrada.event_generate("<Return>")         # Enter durante la consulta
    assert bombear(app, lambda: app.trabajo is None, 30)
    assert llamadas == ["SINREG1"]


def test_e8_11_cerrar_durante_consulta_espera_y_libera(raiz):
    app = gui.App(raiz, url=LOCAL)
    destruida = []
    app._destruir = lambda: destruida.append(True)   # no destruir la raíz del fixture
    app.placa.set("MULTI01")
    app.consultar_placa()
    hilo = app.trabajo
    app.cerrar()
    assert app.cerrando and not destruida           # no se cierra con Chromium abierto
    assert bombear(app, lambda: destruida, 90)
    assert not hilo.is_alive()                     # recursos liberados (la fixture autouse comprueba Chromium)


def test_e8_12_desarrollo_visible_cierra_solo_tras_la_pausa(raiz, capsys):
    app = gui.App(raiz, url=LOCAL)
    app.modo.set("desarrollo"); app._modo_cambiado()
    app.slow_mo.set(0); app.pausa.set(1)
    app.placa.set("UNA0001")
    inicio = time.monotonic()
    app.consultar_placa()
    assert bombear(app, lambda: app.trabajo is None, 90)          # sin pulsar ningún botón
    assert time.monotonic() - inicio >= 1 and len(app.tabla.get_children()) == 1
    err = capsys.readouterr().err
    assert "Pausa de observación: 1 s" in err and "Cerrando el navegador" in err and "[OK]" in err and "Navegador cerrado" in err


def test_e8_13_nueva_consulta_limpia(raiz):
    app = gui.App(raiz, url=LOCAL, consultar=consulta_fija())
    _consultar(app, "SINREG1")
    app.nueva_consulta()
    assert app.placa.get() == "" and app.titular.cget("text") == "" and app.ultimo is None


# 14 — la interfaz es solo una capa: el módulo no depende de Tkinter -----------------------------------------
def test_e8_14_modulo_importable_sin_tkinter():
    codigo = ("import sys; import web_search, web_search.simit, web_search.repeticiones, main; "
              "assert 'tkinter' not in sys.modules; print('ok')")
    p = subprocess.run([sys.executable, "-c", codigo], cwd=ROOT, capture_output=True, text=True, timeout=60)
    assert p.stdout.strip() == "ok", p.stderr
    for f in (ROOT / "web_search").glob("*.py"):
        assert "tkinter" not in f.read_text(encoding="utf-8"), f.name
