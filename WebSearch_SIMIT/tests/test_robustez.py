"""ETAPA 5 — Robustez con DATOS SINTÉTICOS: páginas locales, servidores HTTP locales y dobles.
Ninguna prueba contacta el SIMIT. Numeración = casos 1–20 de la solicitud de la ETAPA 5.
"""
from __future__ import annotations

import contextlib
import http.server
import json
import logging
import os
import signal
import subprocess
import sys
import threading
import time

import pytest
from playwright.sync_api import Browser

from conftest import FIXTURES, ROOT, procesos_navegador_proyecto
from web_search import consulta as C
from web_search import estructura as E
from web_search import registro
from web_search.repeticiones import FiltroRepeticiones
from web_search.simit import consultar_simit

ARCHIVO = FIXTURES / "simit_simulado.html"
BASE = ARCHIVO.resolve().as_uri() + "?modal=ninguno"
HTML = ARCHIVO.read_bytes()
RAPIDO = C.Tiempos(navegacion_ms=5_000, formulario_ms=5_000, modal_ms=5_000, resultado_ms=8_000,
                   extraccion_ms=5_000, global_ms=40_000)


def q(valor, url=BASE, **kw):
    kw.setdefault("tiempos", RAPIDO)
    return consultar_simit(valor, headless=True, url=url, **kw)


def assert_fallida(d, estado, causa=None):
    assert d["estado_consulta"] == estado, d
    assert d["consulta_exitosa"] is False and d["tiene_infracciones"] is None and d["infracciones"] is None
    assert d["cantidad_infracciones"] is None and E.validar(d) == []
    if causa:
        assert d["error"]["causa"] == causa, d["error"]


@contextlib.contextmanager
def servidor(respuestas):
    """Servidor HTTP local. `respuestas`: lista de (código, cabeceras, cuerpo) por petición; la última se repite."""
    pedidos = []

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path.startswith("/favicon"):   # petición automática del navegador: no cuenta
                self.send_response(404); self.end_headers(); return
            pedidos.append(self.path)
            codigo, cab, cuerpo = respuestas[min(len(pedidos), len(respuestas)) - 1]
            self.send_response(codigo)
            for k, v in {"Content-Type": "text/html; charset=utf-8", **cab}.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(cuerpo)

        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{srv.server_port}/?modal=ninguno", pedidos
    finally:
        srv.shutdown()
        srv.server_close()


def puerto_cerrado() -> int:
    import socket
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close()
    return p


# 1 y 2 ------------------------------------------------------------- entradas
@pytest.mark.parametrize("entrada,causa", [
    (None, "sin_placa"), ("", "sin_placa"), ("   ", "sin_placa"),
    (123456, "tipo_invalido"), (b"ABC123", "tipo_invalido"), (True, "tipo_invalido"), (["ABC123"], "tipo_invalido"),
    ("ABC-123", "caracteres_no_permitidos"), ("ABC.123", "caracteres_no_permitidos"), ("ABC123\n", "caracteres_no_permitidos"),
    ("ÁBC123", "caracteres_no_permitidos"), ("AB", "formato_invalido"), ("X" * 21, "formato_invalido")])
def test_e5_01_02_entradas_invalidas_no_abren_chromium(entrada, causa, monkeypatch):
    monkeypatch.setattr(C, "sync_playwright", lambda: pytest.fail("no debe abrirse el navegador"))
    d = q(entrada)
    assert_fallida(d, C.ENTRADA_INVALIDA, causa)
    assert d["placa"] is None and d["diagnostico"]["reintentos"] == 0
    if isinstance(entrada, str) and entrada.strip():
        assert entrada.strip() not in E.a_json(d)


def test_e5_01b_minusculas_y_espacios_se_normalizan_sin_corregir_caracteres():
    assert C.validar_entrada(" abc 123 ") == ("ABC123", None, "")
    assert C.validar_entrada("O0I1SB")[0] == "O0I1SB"          # no se “corrigen” O/0 ni I/1 (posibles errores OCR)
    d = q("sin reg1")                                          # → SINREG1 en la página local
    assert d["estado_consulta"] == C.SIN_INFRACCIONES and d["placa"] == "SIN****"


# 3 y 4 ------------------------------------------------------------- red, DNS, TLS
def test_e5_03_sin_conexion_simulada(monkeypatch):
    original = Browser.new_context
    monkeypatch.setattr(Browser, "new_context", lambda self, **kw: original(self, **{**kw, "offline": True}))
    with servidor([(200, {}, HTML)]) as (url, pedidos):
        d = q("SINREG1", url=url)
    assert_fallida(d, C.ERROR_NAVEGACION, "sin_conexion")
    assert pedidos == [] and d["diagnostico"]["reintentos"] == 0   # sin_conexion no es temporal: sin reintento


def test_e5_03b_conexion_rechazada():
    d = q("SINREG1", url=f"http://127.0.0.1:{puerto_cerrado()}/")
    assert_fallida(d, C.ERROR_NAVEGACION, "conexion_rechazada")


def test_e5_04_fallo_dns():
    d = q("SINREG1", url="http://simit-prueba-inexistente.invalid/")   # dominio reservado (RFC 2606): nunca existe
    assert_fallida(d, C.ERROR_NAVEGACION)
    assert d["error"]["causa"] in ("dns", "sin_conexion"), d["error"]


@pytest.mark.parametrize("mensaje,causa", [
    ("net::ERR_CERT_AUTHORITY_INVALID at https://x", "tls"), ("net::ERR_SSL_PROTOCOL_ERROR", "tls"),
    ("net::ERR_NAME_NOT_RESOLVED", "dns"), ("net::ERR_INTERNET_DISCONNECTED", "sin_conexion"),
    ("net::ERR_CONNECTION_RESET", "conexion_reiniciada"), ("net::ERR_TOO_MANY_REDIRECTS", "redireccion_inesperada"),
    ("Target page, context or browser has been closed", "navegador_cerrado"), ("algo raro", "indeterminada"), (None, "indeterminada")])
def test_e5_04b_clasificacion_de_causas_sin_inventar(mensaje, causa):
    assert C.clasificar_causa(mensaje) == causa


def test_e5_04c_archivo_inexistente():
    d = q("SINREG1", url="file:///ruta/inexistente/simit.html")
    assert_fallida(d, C.ERROR_NAVEGACION, "recurso_no_encontrado")


def test_e5_04d_redireccion_inesperada_a_otro_origen():
    with servidor([(200, {}, HTML)]) as (destino, _):
        with servidor([(302, {"Location": destino}, b"")]) as (url, _p):
            d = q("SINREG1", url=url)
    assert_fallida(d, C.ERROR_NAVEGACION, "redireccion_inesperada")


def test_e5_04e_cierre_inesperado_del_navegador(monkeypatch):
    original = C.esperar_senal
    def cerrar_y_esperar(pagina, *a, **kw):
        pagina.context.browser.close()
        return original(pagina, *a, **kw)
    monkeypatch.setattr(C, "esperar_senal", cerrar_y_esperar)
    d = q("SINREG1")
    assert_fallida(d, C.ERROR_NAVEGACION, "navegador_cerrado")


# 5 ----------------------------------------------------------------- HTTP
@pytest.mark.parametrize("codigo,estado,causa", [
    (404, C.ERROR_SITIO, "http_404"), (500, C.ERROR_SITIO, "http_500"), (503, C.ERROR_SITIO, "http_503"),
    (401, C.ACCESO_RESTRINGIDO, "http_401"), (403, C.ACCESO_RESTRINGIDO, "http_403"), (429, C.ACCESO_RESTRINGIDO, "http_429")])
def test_e5_05_respuestas_http_inesperadas(codigo, estado, causa):
    with servidor([(codigo, {}, b"sintetico")]) as (url, _):
        d = q("SINREG1", url=url, reintentos=0)
    assert_fallida(d, estado, causa)
    assert d["error"]["http_estado"] == codigo and d["diagnostico"]["http_pagina"] == codigo


def test_e5_05b_pagina_servida_por_http_funciona():
    with servidor([(200, {}, HTML)]) as (url, pedidos):
        d = q("UNA0001", url=url)
    assert d["estado_consulta"] == C.CON_INFRACCIONES and d["diagnostico"]["http_pagina"] == 200 and len(pedidos) == 1


# 6 ----------------------------------------------------------------- tiempos
def test_e5_06_tiempo_de_resultado():
    d = q("LENTO1", tiempos=C.Tiempos(resultado_ms=2_000, global_ms=30_000))
    assert_fallida(d, C.TIEMPO_AGOTADO, "tiempo_resultado")
    assert d["diagnostico"]["etapa"] == "espera_resultado"


def test_e5_06b_limite_global():
    t0 = time.monotonic()
    d = q("LENTO1", tiempos=C.Tiempos(resultado_ms=60_000, global_ms=3_000))
    assert_fallida(d, C.TIEMPO_AGOTADO)
    assert d["error"]["causa"] in ("limite_global", "tiempo_resultado") and time.monotonic() - t0 < 20


def test_e5_06c_formulario_ausente_agota_su_tiempo():
    with servidor([(200, {}, b"<html><body>sin formulario</body></html>")]) as (url, pedidos):
        d = q("SINREG1", url=url, reintentos=0, tiempos=C.Tiempos(formulario_ms=1_500, global_ms=20_000))
    assert_fallida(d, C.TIEMPO_AGOTADO, "tiempo_formulario")
    assert len(pedidos) == 1


def test_e5_06d_timeout_ms_heredado_sigue_funcionando():
    t = C.Tiempos.desde_timeout(3_000)
    assert (t.navegacion_ms, t.formulario_ms, t.resultado_ms, t.modal_ms) == (3_000, 3_000, 3_000, 10_000)
    assert consultar_simit("LENTO1", headless=True, url=BASE, timeout_ms=3_000)["estado_consulta"] == C.TIEMPO_AGOTADO


# 7 ----------------------------------------------------------------- inicialización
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
def test_e5_07_fallo_de_inicializacion(monkeypatch, exc):
    falso = _PWFalso(exc)
    monkeypatch.setattr(C, "sync_playwright", lambda: falso)
    d = q("SINREG1")
    assert_fallida(d, C.ERROR_NAVEGACION, "navegador_no_inicia")
    assert falso.detenido and d["diagnostico"]["etapa"] == "apertura"


# 8 a 11 ------------------------------------------------------------ ventanas y CAPTCHA
MODAL = ARCHIVO.resolve().as_uri() + "?modal="


@pytest.mark.parametrize("modal,cerrados", [("carga", 1), ("retraso&ms=600", 1), ("oculto_primero", 1),
                                            ("reaparece", 2), ("boton_ambiguo", 1)])
def test_e5_08_ventanas_inmediatas_tardias_y_casos_de_seleccion(modal, cerrados):
    d = q("SINREG1", url=MODAL + modal, slow_mo=400)
    assert d["estado_consulta"] == C.SIN_INFRACCIONES and d["diagnostico"]["modales_cerrados"] == cerrados, d


def test_e5_09_sin_ventana_no_es_error():
    d = q("SINREG1", url=MODAL + "ninguno")
    assert d["estado_consulta"] == C.SIN_INFRACCIONES and d["diagnostico"]["modales_cerrados"] == 0 and d["error"] is None


@pytest.mark.parametrize("modal", ["sincierre", "atascado"])
def test_e5_10_modal_que_no_se_puede_cerrar(modal):
    d = q("SINREG1", url=MODAL + modal, tiempos=C.Tiempos(modal_ms=2_000, global_ms=30_000, resultado_ms=8_000))
    assert_fallida(d, C.ERROR_MODAL, "modal_no_cerrable")


def test_e5_11_captcha_sin_reintento():
    d = q("CAPTCHA1")
    assert_fallida(d, C.REQUIERE_INTERVENCION, "captcha")
    assert d["diagnostico"]["reintentos"] == 0


# 12 a 14 ----------------------------------------------------------- resultados
def test_e5_12_cambio_de_estructura_html():
    d = q("INESP01")
    assert d["estado_consulta"] == C.EXTRACCION_PARCIAL and d["tiene_infracciones"] is None and E.validar(d) == []
    assert any("encabezados ausentes" in a for a in d["advertencias"])


def test_e5_13_extraccion_parcial_conserva_datos():
    d = q("PARCIA1")
    assert d["estado_consulta"] == C.EXTRACCION_PARCIAL and d["error"]["causa"] == "extraccion_incompleta"
    assert d["cantidad_extraida"] == 2 and d["cantidad_total_sitio"] == 3 and len(d["infracciones"]) == 2


@pytest.mark.parametrize("valor", ["VACIA01", "TABLAAJENA1", "DESCONOCIDO1"])
def test_e5_14_resultados_desconocidos(valor):
    d = q(valor, tiempos=C.Tiempos(resultado_ms=3_000, global_ms=20_000))
    assert_fallida(d, C.RESULTADO_DESCONOCIDO)
    assert d["error"]["causa"] in ("sin_senal_en_resultados", "estructura_no_reconocida")


# 15 ---------------------------------------------------------------- serialización
def test_e5_15_errores_de_serializacion():
    d = q("UNA0001")
    for malo in (dict(d, advertencias=[float("nan")]), dict(d, advertencias=[object()])):
        with pytest.raises(E.EstructuraInvalida):
            E.a_json(malo)
    with pytest.raises(E.EstructuraInvalida):
        E.desde_json("[1, 2")


def test_e5_15b_estructura_invalida_se_devuelve_como_error_interno(monkeypatch, caplog):
    import web_search.simit as SIM
    monkeypatch.setattr(SIM, "estructurar", lambda r, url=None: {"roto": True} if r.estado != C.ERROR_INTERNO
                        else E.estructurar(r, url))
    with caplog.at_level(logging.CRITICAL, logger="web_search"):
        d = SIM.consultar_simit("SINREG1", headless=True, url=BASE, tiempos=RAPIDO)
    assert_fallida(d, C.ERROR_INTERNO, "estructura_invalida")
    assert any(r.levelno == logging.CRITICAL for r in caplog.records)


def test_e5_15c_excepcion_interna_no_llega_al_programa(monkeypatch):
    monkeypatch.setattr(C, "extraer", lambda p: (_ for _ in ()).throw(ZeroDivisionError("fallo simulado")))
    d = q("UNA0001")
    assert_fallida(d, C.ERROR_INTERNO, "excepcion_ZeroDivisionError")


# 16 y 17 ----------------------------------------------------------- reintentos
def test_e5_16_reintento_limitado_ante_error_temporal():
    with servidor([(503, {}, b"no disponible"), (200, {}, HTML)]) as (url, pedidos):
        d = q("SINREG1", url=url, reintentos=1)
    assert d["estado_consulta"] == C.SIN_INFRACCIONES and d["diagnostico"]["reintentos"] == 1 and len(pedidos) == 2


def test_e5_16b_maximo_de_reintentos_configurable():
    with servidor([(503, {}, b"no disponible")]) as (url, pedidos):
        d = q("SINREG1", url=url, reintentos=2)
    assert_fallida(d, C.ERROR_SITIO, "http_503")
    assert d["diagnostico"]["reintentos"] == 2 and len(pedidos) == 3


@pytest.mark.parametrize("codigo", [401, 403, 429, 404])
def test_e5_17_sin_reintento_ante_restricciones(codigo):
    with servidor([(codigo, {}, b"x")]) as (url, pedidos):
        d = q("SINREG1", url=url, reintentos=3)
    assert len(pedidos) == 1 and d["diagnostico"]["reintentos"] == 0


def test_e5_17b_nunca_se_repite_una_consulta_enviada():
    # LENTO1 agota el tiempo DESPUÉS de enviar la placa: no se reintenta aunque haya reintentos disponibles.
    with servidor([(200, {}, HTML)]) as (url, pedidos):
        d = q("LENTO1", url=url, reintentos=3, tiempos=C.Tiempos(resultado_ms=2_000, global_ms=30_000))
    assert d["estado_consulta"] == C.TIEMPO_AGOTADO and len(pedidos) == 1 and d["diagnostico"]["reintentos"] == 0


def test_e5_17c_filtro_de_placas_repetidas_del_ocr():
    llamadas, reloj = [], [0.0]
    def falso(placa, **kw):
        llamadas.append(placa)
        return q("SINREG1")
    f = FiltroRepeticiones(ventana_s=60, consultar=falso, reloj=lambda: reloj[0])
    a = f.consultar("sinreg1")
    b = f.consultar(" SINREG1 ")                       # mismo vehículo en otro fotograma
    assert len(llamadas) == 1 and b["diagnostico"]["reutilizado"] is True and a["diagnostico"]["reutilizado"] is False
    assert E.validar(b) == []
    reloj[0] = 61
    f.consultar("SINREG1")
    assert len(llamadas) == 2                           # fuera de la ventana se consulta de nuevo
    f.consultar(None); f.consultar("AB-1")
    assert len(f) == 1                                  # las entradas inválidas no se guardan


# 18 ---------------------------------------------------------------- recursos
def test_e5_18_recursos_se_liberan_ante_excepciones(monkeypatch):
    cerrados = []
    original = Browser.new_context
    def rastrear(self, **kw):
        ctx = original(self, **kw)
        self.on("disconnected", lambda *_: cerrados.append("navegador"))
        ctx.on("close", lambda *_: cerrados.append("contexto"))
        return ctx
    monkeypatch.setattr(Browser, "new_context", rastrear)
    monkeypatch.setattr(C, "extraer", lambda p: (_ for _ in ()).throw(RuntimeError("fallo simulado")))
    d = q("UNA0001")
    assert d["estado_consulta"] == C.ERROR_INTERNO
    assert "contexto" in cerrados and "navegador" in cerrados


def _esperar_linea(proc, texto, limite_s=30):
    fin = time.monotonic() + limite_s
    while time.monotonic() < fin:
        linea = proc.stderr.readline()
        if texto in linea:
            return True
    return False


@pytest.mark.parametrize("grupo", [False, True], ids=["senal_al_proceso", "ctrl_c_al_grupo"])
def test_e5_18b_ctrl_c_libera_el_navegador(grupo):
    previos = set(procesos_navegador_proyecto())
    proc = subprocess.Popen([sys.executable, "main.py", "LENTO1", "--headless", "--url", BASE, "--timeout", "60",
                             "--log-nivel", "DEBUG"], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                            text=True, start_new_session=True,
                            env={**os.environ, "PYTHONPATH": os.pathsep.join([str(ROOT), os.environ.get("PYTHONPATH", "")])})
    try:
        assert _esperar_linea(proc, "espera_resultado"), "la consulta no llegó a la espera"
        (os.killpg if grupo else os.kill)(proc.pid, signal.SIGINT)
        try:
            salida, error = proc.communicate(timeout=45)
        except subprocess.TimeoutExpired:
            proc.kill()
            salida, error = proc.communicate()
            pytest.fail("el proceso no terminó tras Ctrl+C; stderr final:\n" + error[-1500:])
    finally:
        if proc.poll() is None:
            proc.kill()
    assert proc.returncode == 130, error[-500:]
    assert "interrumpida" in error
    fin = time.monotonic() + 10
    while time.monotonic() < fin and set(procesos_navegador_proyecto()) - previos:
        time.sleep(0.3)
    assert not (set(procesos_navegador_proyecto()) - previos), "quedaron procesos de Chromium del proyecto"


# 19 ---------------------------------------------------------------- otro programa
def test_e5_19_importacion_no_interactiva_con_errores():
    codigo = (
        "import json\n"
        "from web_search.simit import consultar_simit\n"
        f"r = [consultar_simit(p, headless=True, url={BASE!r}, timeout_ms=5000)['estado_consulta'] "
        "for p in (None, 42, 'AB-1', 'CAPTCHA1', 'UNA0001')]\n"
        "print(json.dumps(r))\n")
    proc = subprocess.run([sys.executable, "-c", codigo], cwd=ROOT, capture_output=True, text=True, timeout=120,
                          stdin=subprocess.DEVNULL,
                          env={**os.environ, "PYTHONPATH": os.pathsep.join([str(ROOT), os.environ.get("PYTHONPATH", "")])})
    assert proc.returncode == 0, proc.stderr
    assert json.loads(proc.stdout.strip().splitlines()[-1]) == [C.ENTRADA_INVALIDA] * 3 + [C.REQUIERE_INTERVENCION,
                                                                                            C.CON_INFRACCIONES]
    assert proc.stderr == ""   # producción: sin mensajes ni preguntas si el programa no configura logging


# 20 ---------------------------------------------------------------- JSON y logging
def test_e5_20_json_consistente_en_todos_los_estados():
    casos = [q(None), q("UNA0001"), q("SINREG1"), q("ACUERD1"), q("PARCIA1"), q("CAPTCHA1"),
             q("LENTO1", tiempos=C.Tiempos(resultado_ms=1_500, global_ms=20_000)),
             q("SINREG1", url="file:///no/existe.html")]
    for d in casos:
        assert E.validar(d) == [] and E.desde_json(E.a_json(d)) == d and d["version_esquema"] == "1.1"
        assert set(d) == set(E.CAMPOS) and set(d["diagnostico"]) == set(E.CAMPOS_DIAGNOSTICO)
        if not d["consulta_exitosa"]:
            assert d["error"]["causa"] and d["error"]["tipo"] == d["estado_consulta"]


def test_e5_20b_logging_niveles_sin_placa_completa(caplog):
    with caplog.at_level(logging.DEBUG, logger="web_search"):
        q("UNA0001")
        q("CAPTCHA1")
    textos = [r.getMessage() for r in caplog.records]
    assert not any("UNA0001" in t or "CAPTCHA1" in t for t in textos)          # solo placas enmascaradas
    assert any("inicio:" in t for t in textos) and any("fin: CON_INFRACCIONES" in t for t in textos)
    assert any("recurso liberado: navegador" in t for t in textos)
    niveles = {r.levelname for r in caplog.records}
    assert {"DEBUG", "INFO", "WARNING"} <= niveles
    assert not any("<html" in t.lower() or "<table" in t.lower() for t in textos)   # sin DOM


def test_e5_20c_log_a_archivo_solo_si_se_pide(tmp_path, capsys):
    import main
    antes = set(tmp_path.iterdir())
    assert main.main(["UNA0001", "--headless", "--url", BASE, "--timeout", "10"], entrada=lambda m="": "") == 0
    assert set(tmp_path.iterdir()) == antes
    destino = tmp_path / "consulta.log"
    assert main.main(["UNA0001", "--headless", "--url", BASE, "--log-nivel", "DEBUG", "--log-archivo", str(destino)],
                     entrada=lambda m="": "") == 0
    texto = destino.read_text(encoding="utf-8")
    assert "fin: CON_INFRACCIONES" in texto and "UNA0001" not in texto and "UNA****" in texto
    assert registro.nivel_de_estado(C.ERROR_INTERNO) == logging.CRITICAL


# ---------------------------------------------------------------- correcciones de la revisión (2026-11-29)
def test_e5_17d_repeticiones_distinguen_la_fuente_efectiva():
    llamadas = []
    def contar(placa, **kw):
        llamadas.append(kw.get("url"))
        return q(placa, **kw)
    url_a, url_b = MODAL + "ninguno", MODAL + "carga"          # misma página local, dos URL distintas
    f = FiltroRepeticiones(ventana_s=60, consultar=contar)
    a = f.consultar("SINREG1", url=url_a)
    b = f.consultar("SINREG1", url=url_b)                       # misma placa, otra fuente: nueva consulta
    c = f.consultar("sinreg1", url=url_a)                       # misma placa y fuente: se reutiliza
    assert llamadas == [url_a, url_b]
    assert a["fuente"]["url"] == url_a and b["fuente"]["url"] == url_b and c["fuente"]["url"] == url_a
    assert [x["diagnostico"]["reutilizado"] for x in (a, b, c)] == [False, False, True]
    assert b["diagnostico"]["modales_cerrados"] == 1 and len(f) == 2
    assert f.fuente_efectiva(modo=C.ModoEjecucion.headless_(url=url_b)) == url_b
    assert f.fuente_efectiva() == C.S.URL_SIMIT
    f.olvidar("SINREG1")
    assert len(f) == 0


@pytest.mark.parametrize("modo", ["produccion", 1, {"headless": True}, C.ModoEjecucion(timeout_ms=-1),
                                  C.ModoEjecucion(reintentos=-2), C.ModoEjecucion(url=5),
                                  C.ModoEjecucion(tiempos="rapido"), C.ModoEjecucion(slow_mo="lento"),
                                  C.ModoEjecucion(headless="no"), C.ModoEjecucion(tiempos=C.Tiempos(global_ms=0))])
def test_e5_02b_modo_invalido_da_error_controlado(modo, monkeypatch):
    monkeypatch.setattr(C, "sync_playwright", lambda: pytest.fail("no debe abrirse el navegador"))
    d = consultar_simit("UNA0001", modo=modo)
    assert_fallida(d, C.ERROR_INTERNO, "modo_invalido")
    assert d["placa"] == "UNA****" and d["fuente"]["origen"] in E.ORIGENES
    r = C.consultar_simit("UNA0001", modo)                     # API anterior: tampoco lanza excepciones
    assert r.estado == C.ERROR_INTERNO and r.causa == "modo_invalido"
