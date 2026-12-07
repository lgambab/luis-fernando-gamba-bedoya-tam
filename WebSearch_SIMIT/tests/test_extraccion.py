"""ETAPA 3 — Pruebas de extracción con DATOS SINTÉTICOS (página local simulada; no es el SIMIT).

La estructura de las filas reproduce la plantilla oficial pública EstadoCuenta.html.
"""
from __future__ import annotations

import http.server
import json
import threading

import pytest

from conftest import FIXTURES
from web_search import consulta as C
from web_search import consultar_simit
from web_search.extraccion import interpretar, parse_codigo, parse_fecha, parse_moneda
from web_search.presentacion import formatear

BASE = (FIXTURES / "simit_simulado.html").resolve().as_uri() + "?modal=ninguno"


def consulta(valor, **kw):
    return consultar_simit(valor, headless=True, url=kw.pop("url", BASE), timeout_ms=kw.pop("timeout_ms", 15_000), **kw)


# ---------------------------------------------------------------- funciones puras
@pytest.mark.parametrize("texto,esperado", [
    ("$ 1.234.567", 1234567), ("$1,234,567.00", 1234567), ("COP 50000", 50000), ("$ 0", 0),
    ("$ 604.100", 604100), ("$ 1.500,50", 1501), (" ", None), ("No disponible", None), (None, None)])
def test_e3_moneda(texto, esperado):
    assert parse_moneda(texto) == esperado


@pytest.mark.parametrize("texto,esperado", [
    ("Fecha imposición: 12/03/2024", "2024-03-12"), ("12/03/2024 10:15:00", "2024-03-12"),
    ("2024-03-12", "2024-03-12"), ("31/02/2024", None), ("sin fecha", None), (None, None)])
def test_e3_fecha(texto, esperado):
    assert parse_fecha(texto) == esperado


def test_e3_codigo():
    assert parse_codigo("C02... ")[0] == "C02"
    cod, adv = parse_codigo("F... - Renuencia")
    assert cod == "F" and any("renuencia" in a for a in adv)
    assert parse_codigo(None) == (None, ["código de infracción ausente"])
    assert parse_codigo("  ")[0] is None


def test_e3_interpretar_resumen_que_no_cuadra():
    e = interpretar({"filas": [{"tipo": "Comparendo", "numero": "1", "codigo": "C02..."}],
                     "resumen": {"comparendos": "2", "multas": "0", "acuerdos": "0", "total": "$ 0"}})
    assert not e.completa and any("resumen indica 2" in a for a in e.advertencias)


# ---------------------------------------------------------------- flujo completo (headless, local)
def test_e3_sin_infracciones():
    r = consulta("SINREG1")
    assert r.estado == C.SIN_INFRACCIONES and r.registros == [] and r.acuerdos == []


def test_e3_una_infraccion_campos_completos():
    r = consulta("UNA0001")
    assert r.estado == C.CON_INFRACCIONES, r
    (g,) = r.registros
    assert g["tipo"] == "COMPARENDO" and g["numero"] == "99999999000000000001"
    assert g["codigo_infraccion"] == "C02" and g["descripcion"] == "Descripción sintética de prueba"
    assert g["fecha"] == "2024-03-12" and g["fecha_tipo"] == "imposición"
    assert g["estado"] == "Pendiente" and g["secretaria"] == "Secretaría Sintética"
    assert g["valor"] == 604100 and g["valor_a_pagar"] == 302050      # sin "Interés" ni el popover oculto
    assert g["placa"] == "UNA****"
    assert r.resumen == {"comparendos": 1, "multas": 0, "acuerdos": 0, "total": 302050}
    assert "9999" not in json.dumps(r.registros).replace("99999999000000000001", "")  # sin documento de la proyección


def test_e3_multiples_y_tipos():
    r = consulta("MULTI01")
    assert r.estado == C.CON_INFRACCIONES
    assert [g["tipo"] for g in r.registros] == ["COMPARENDO", "COMPARENDO", "MULTA"]
    assert [g["codigo_infraccion"] for g in r.registros] == ["C02", "D12", "B01"]
    assert r.registros[1]["secretaria"] == "Secretaría Sintética"           # sin "VÍA NACIONAL"
    assert r.registros[2]["fecha_tipo"] == "resolución" and r.registros[2]["fecha"] == "2023-06-05"


def test_e3_campos_faltantes_son_none():
    r = consulta("FALTA01")
    g = r.registros[0]
    assert g["descripcion"] is None and g["fecha"] is None and g["valor"] is None and g["valor_a_pagar"] is None
    assert r.estado == C.CON_INFRACCIONES  # número y tipo presentes: datos opcionales ausentes, no inventados


def test_e3_formatos_de_moneda_y_fecha():
    r = consulta("FORMAT01")
    v = [(g["valor"], g["valor_a_pagar"], g["fecha"]) for g in r.registros]
    assert v == [(1234567, 50000, "2024-03-12"), (604100, 0, "2024-03-12"), (None, 1501, None)]
    assert any("valor ilegible" in a for a in r.registros[2]["advertencias"])
    assert any("fecha ilegible" in a for a in r.registros[2]["advertencias"])


def test_e3_codigo_ausente_da_parcial_y_conserva_datos():
    r = consulta("SINCOD1")
    assert r.estado == C.EXTRACCION_PARCIAL and r.estado != C.CON_INFRACCIONES, r
    (g,) = r.registros
    assert g["codigo_infraccion"] is None and "código de infracción ausente" in g["advertencias"]
    assert g["numero"] == "99999999000000000031" and g["tipo"] == "COMPARENDO"
    assert g["valor"] == 604100 and g["secretaria"] == "Secretaría Sintética" and g["fecha"] == "2024-03-12"


def test_e3_duplicados():
    r = consulta("DUPLI01")
    assert len(r.registros) == 1 and any("duplicada" in a for a in r.advertencias)


def test_e3_contenido_dinamico_espera_a_que_se_estabilice():
    r = consulta("DINAMI1")
    assert r.estado == C.CON_INFRACCIONES and [g["numero"] for g in r.registros] == ["DIN1", "DIN2", "DIN3"], r


def test_e3_resultado_parcial():
    r = consulta("PARCIA1")
    assert r.estado == C.EXTRACCION_PARCIAL and len(r.registros) == 2


def test_e3_estructura_inesperada():
    r = consulta("INESP01")
    assert r.estado == C.EXTRACCION_PARCIAL and r.estado not in C.EXITOSOS
    assert any("encabezados ausentes" in a for a in r.advertencias)


def test_e3_paginacion_del_sitio_lee_filas_ocultas():
    r = consulta("PAGIN01")
    assert r.estado == C.CON_INFRACCIONES and len(r.registros) == 20


def test_e3_solo_acuerdos_estado_propio_y_conserva_acuerdos():
    r = consulta("ACUERD1")
    assert r.estado == C.SOLO_ACUERDOS_PAGO and r.estado not in (C.CON_INFRACCIONES, C.SIN_INFRACCIONES), r
    assert r.registros == [] and r.resumen["acuerdos"] == 1
    assert r.acuerdos == [{"numero": "AP-SIM-1", "secretaria": "Secretaría Sintética", "estado": "Vigente",
                           "valor_acuerdo": 1000000, "pendiente": 400000}]


@pytest.mark.parametrize("valor", ["VACIA01", "TABLAAJENA1", "DESCONOCIDO1"])
def test_e3_tabla_vacia_ajena_o_sin_senal_nunca_es_sin_infracciones(valor):
    r = consulta(valor, timeout_ms=3_000)
    assert r.estado == C.RESULTADO_DESCONOCIDO, r


def test_e3_presentacion_en_terminal():
    texto = formatear(consulta("MULTI01"))
    assert "Código infracción : D12" in texto and "$ 1.200.000" in texto


# ---------------------------------------------------------------- restricción de acceso (HTTP local)
@pytest.mark.parametrize("codigo,esperado", [(403, C.ACCESO_RESTRINGIDO), (429, C.ACCESO_RESTRINGIDO), (503, C.ERROR_SITIO)])
def test_e3_respuestas_http(codigo, esperado):
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(codigo); self.end_headers(); self.wfile.write(b"bloqueado (sintetico)")
        def log_message(self, *a): pass
    srv = http.server.HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        r = consulta("SINREG1", url=f"http://127.0.0.1:{srv.server_port}/simit")
    finally:
        srv.shutdown()
    assert r.estado == esperado and r.etapa == "carga", r
