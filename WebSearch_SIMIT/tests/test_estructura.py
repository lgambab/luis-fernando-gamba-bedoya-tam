"""ETAPA 4 — Pruebas del contrato JSON con DATOS SINTÉTICOS (páginas locales; no es el SIMIT).

Numeración = casos 1–16 de la solicitud de la ETAPA 4.
"""
from __future__ import annotations

import copy
import http.server
import json
import os
import subprocess
import sys
import threading

import pytest

from conftest import FIXTURES, ROOT
from web_search import consulta as C
from web_search import estructura as E
from web_search.extraccion import interpretar
from web_search.simit import consultar_simit

BASE = (FIXTURES / "simit_simulado.html").resolve().as_uri() + "?modal=ninguno"
GRAFICO = bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))
FALLIDOS = (C.ERROR_NAVEGACION, C.TIEMPO_AGOTADO, C.ACCESO_RESTRINGIDO, C.REQUIERE_INTERVENCION,
            C.ERROR_SITIO, C.ERROR_MODAL, C.RESULTADO_DESCONOCIDO, C.ENTRADA_INVALIDA)


def q(valor, **kw):
    return consultar_simit(valor, headless=True, url=kw.pop("url", BASE), timeout_ms=kw.pop("timeout_ms", 15_000), **kw)


def sintetico(estado, registros=(), acuerdos=(), resumen=None, **kw):
    """ResultadoConsulta sintético para las pruebas puras (sin navegador)."""
    return C.ResultadoConsulta(estado=estado, placa="ABC***", registros=list(registros), acuerdos=list(acuerdos),
                               resumen=resumen, fecha="2026-11-29T00:00:00-05:00", **kw)


REG = {"tipo": "COMPARENDO", "numero": "99999999000000000001", "fecha": "2024-03-12", "fecha_tipo": "imposición",
       "codigo_infraccion": "C02", "descripcion": "Descripción sintética", "estado": "Pendiente",
       "secretaria": "Secretaría Sintética", "valor": 604100, "valor_a_pagar": 302050, "placa": "ABC***",
       "advertencias": []}


def assert_fallida(d):
    assert d["consulta_exitosa"] is False and d["error"] is not None and d["error"]["tipo"] == d["estado_consulta"]
    for k in ("tiene_infracciones", "cantidad_infracciones", "cantidad_extraida", "infracciones", "acuerdos_pago"):
        assert d[k] is None, (k, d[k])   # nunca falsos ceros ni falsos "sin infracciones"
    assert E.validar(d) == []


# 1 ------------------------------------------------------------------------
def test_e4_01_una_infraccion():
    d = q("UNA0001")
    assert E.validar(d) == []
    assert d["estado_consulta"] == C.CON_INFRACCIONES and d["consulta_exitosa"] is True and d["error"] is None
    assert d["tiene_infracciones"] is True and d["cantidad_infracciones"] == 1 == d["cantidad_extraida"]
    (g,) = d["infracciones"]
    assert g == {"tipo_registro": "COMPARENDO", "numero": "99999999000000000001", "codigo_infraccion": "C02",
                 "descripcion": "Descripción sintética de prueba", "fecha": "2024-03-12", "tipo_fecha": "imposición",
                 "estado": "Pendiente", "secretaria": "Secretaría Sintética", "valor": 604100,
                 "valor_a_pagar": 302050, "placa": "UNA****", "advertencias": g["advertencias"]}
    assert d["moneda"] == "COP" and d["placa"] == "UNA****"
    assert d["fuente"] == {"sistema": "SIMIT", "url": BASE, "origen": "pagina_local_prueba"}
    assert d["cantidad_total_sitio"] == 1 and d["resumen_sitio"]["total"] == 302050


# 2 ------------------------------------------------------------------------
def test_e4_02_multiples_infracciones():
    d = q("MULTI01")
    assert E.validar(d) == [] and d["estado_consulta"] == C.CON_INFRACCIONES
    assert d["cantidad_infracciones"] == 3 == len(d["infracciones"])
    assert [g["codigo_infraccion"] for g in d["infracciones"]] == ["C02", "D12", "B01"]
    assert [g["tipo_registro"] for g in d["infracciones"]] == ["COMPARENDO", "COMPARENDO", "MULTA"]


def test_e4_02b_paginacion_20_filas():
    d = q("PAGIN01")
    assert d["cantidad_infracciones"] == 20 == d["cantidad_total_sitio"] and E.validar(d) == []


# 3 ------------------------------------------------------------------------
def test_e4_03_sin_infracciones():
    d = q("SINREG1")
    assert E.validar(d) == [] and d["estado_consulta"] == C.SIN_INFRACCIONES and d["error"] is None
    assert d["tiene_infracciones"] is False and d["cantidad_infracciones"] == 0 and d["infracciones"] == []
    assert d["acuerdos_pago"] == []


def test_e4_03b_solo_acuerdos_distinto_de_sin_infracciones():
    d = q("ACUERD1")
    assert E.validar(d) == [] and d["estado_consulta"] == C.SOLO_ACUERDOS_PAGO
    assert d["infracciones"] == [] and d["acuerdos_pago"][0]["pendiente"] == 400000


# 4 ------------------------------------------------------------------------
@pytest.mark.parametrize("valor,esperado,t", [("ERROR1", C.ERROR_SITIO, 10_000), ("CAPTCHA1", C.REQUIERE_INTERVENCION, 10_000),
                                              ("LENTO1", C.TIEMPO_AGOTADO, 3_000), ("VACIA01", C.RESULTADO_DESCONOCIDO, 3_000)])
def test_e4_04_consulta_fallida_nunca_es_sin_infracciones(valor, esperado, t):
    d = q(valor, timeout_ms=t)
    assert d["estado_consulta"] == esperado, d
    assert_fallida(d)


def test_e4_04b_error_de_navegacion():
    d = q("ABC123", url="file:///ruta/inexistente/simit.html", timeout_ms=5_000)
    assert d["estado_consulta"] == C.ERROR_NAVEGACION
    assert_fallida(d)


@pytest.mark.parametrize("codigo,esperado", [(403, C.ACCESO_RESTRINGIDO), (429, C.ACCESO_RESTRINGIDO)])
def test_e4_04c_acceso_restringido(codigo, esperado):
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(codigo); self.end_headers(); self.wfile.write(b"bloqueado (sintetico)")
        def log_message(self, *a): pass
    srv = http.server.HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        d = q("ABC123", url=f"http://127.0.0.1:{srv.server_port}/", timeout_ms=5_000)
    finally:
        srv.shutdown()
    assert d["estado_consulta"] == esperado and d["error"]["mensaje"].endswith(f"{codigo}.")
    assert_fallida(d)


@pytest.mark.parametrize("estado", FALLIDOS)
def test_e4_04d_todos_los_estados_fallidos_dan_null(estado):
    d = E.estructurar(sintetico(estado, registros=[REG], mensaje="sintético"))
    assert_fallida(d)


@pytest.mark.parametrize("entrada", ["AB-123", "", "ABC 12;", "X" * 30])
def test_e4_04e_placa_invalida(entrada):
    d = consultar_simit(entrada, headless=True, url=BASE)
    assert d["estado_consulta"] == C.ENTRADA_INVALIDA == C.PLACA_INVALIDA and d["placa"] is None
    assert_fallida(d)
    if entrada.strip():
        assert entrada not in E.a_json(d)


# 5 ------------------------------------------------------------------------
def test_e4_05_extraccion_parcial_diferencia_extraidos_y_total():
    d = q("PARCIA1")
    assert E.validar(d) == [] and d["estado_consulta"] == C.EXTRACCION_PARCIAL and d["consulta_exitosa"] is False
    assert d["cantidad_extraida"] == 2 and d["cantidad_total_sitio"] == 3 and d["cantidad_infracciones"] == 3
    assert d["tiene_infracciones"] is True and len(d["infracciones"]) == 2
    assert d["error"]["tipo"] == C.EXTRACCION_PARCIAL and d["error"]["mensaje"]


def test_e4_05b_parcial_sin_total_verificable():
    d = E.estructurar(sintetico(C.EXTRACCION_PARCIAL, registros=[{**REG, "codigo_infraccion": None}]))
    assert E.validar(d) == []
    assert d["cantidad_extraida"] == 1 and d["cantidad_total_sitio"] is None and d["cantidad_infracciones"] is None


def test_e4_05c_parcial_con_estructura_inesperada_no_afirma_infracciones():
    d = q("INESP01")
    assert d["estado_consulta"] == C.EXTRACCION_PARCIAL and d["tiene_infracciones"] is None and E.validar(d) == []


# 6 ------------------------------------------------------------------------
def test_e4_06_campos_faltantes_son_null():
    d = q("FALTA01")
    g = d["infracciones"][0]
    assert g["descripcion"] is None and g["fecha"] is None and g["tipo_fecha"] is None
    assert g["valor"] is None and g["valor_a_pagar"] is None         # nunca 0
    assert E.validar(d) == []


def test_e4_06b_campo_ausente_en_la_estructura_es_invalido():
    d = E.estructurar(sintetico(C.CON_INFRACCIONES, registros=[REG]))
    del d["infracciones"][0]["secretaria"]
    assert any("faltan campos ['secretaria']" in e for e in E.validar(d))


# 7 ------------------------------------------------------------------------
def test_e4_07_moneda_invalida_o_desconocida():
    d = q("FORMAT01")
    v = [(g["valor"], g["valor_a_pagar"]) for g in d["infracciones"]]
    assert v == [(1234567, 50000), (604100, 0), (None, 1501)]   # "No disponible" → null; "$ 0" → 0
    assert any("valor ilegible" in a for a in d["infracciones"][2]["advertencias"])


@pytest.mark.parametrize("valor", ["604100", -5, 1.5, True])
def test_e4_07b_validacion_rechaza_montos_no_enteros_o_negativos(valor):
    d = E.estructurar(sintetico(C.CON_INFRACCIONES, registros=[{**REG, "valor": valor}]))
    assert any("infracciones[0].valor" in e for e in E.validar(d))


# 8 ------------------------------------------------------------------------
def test_e4_08_fechas_validas_e_invalidas():
    d = q("FORMAT01")
    assert [g["fecha"] for g in d["infracciones"]] == ["2024-03-12", "2024-03-12", None]   # 31/02/2024 → null
    assert any("fecha ilegible" in a for a in d["infracciones"][2]["advertencias"])


def test_e4_08b_fecha_consulta_iso_con_zona_horaria():
    from datetime import datetime
    d = q("SINREG1")
    assert datetime.fromisoformat(d["fecha_consulta"]).utcoffset() is not None
    for malo in ("2026-11-29T00:00:00", "29/11/2026", None):
        x = dict(d, fecha_consulta=malo)
        assert any(e.startswith("fecha_consulta") for e in E.validar(x)), malo
    x = E.estructurar(sintetico(C.CON_INFRACCIONES, registros=[{**REG, "fecha": "12/03/2024"}]))
    assert any("infracciones[0].fecha" in e for e in E.validar(x))


# 9 ------------------------------------------------------------------------
def test_e4_09_codigo_ausente():
    d = q("SINCOD1")
    assert d["estado_consulta"] == C.EXTRACCION_PARCIAL and E.validar(d) == []
    (g,) = d["infracciones"]
    assert g["codigo_infraccion"] is None and g["numero"] == "99999999000000000031" and g["valor"] == 604100


def test_e4_09b_codigos_originales_se_conservan():
    d = E.estructurar(sintetico(C.CON_INFRACCIONES, registros=[{**REG, "codigo_infraccion": c} for c in ("C02", "F", "D12")]))
    assert [g["codigo_infraccion"] for g in E.desde_json(E.a_json(d))["infracciones"]] == ["C02", "F", "D12"]


# 10 -----------------------------------------------------------------------
def test_e4_10_caracteres_especiales_y_tildes():
    texto = "Conducir sin licencia — señal «PARE» en vía, Bogotá D.C. (Ñandú, ü)"
    d = E.estructurar(sintetico(C.CON_INFRACCIONES, registros=[{**REG, "descripcion": texto,
                                                                "secretaria": "Secretaría de Tránsito de Peñalosa"}]))
    s = E.a_json(d)
    assert texto in s and "Peñalosa" in s and "\\u00" not in s
    assert E.desde_json(s)["infracciones"][0]["descripcion"] == texto
    assert "Secretaría Sintética" in E.a_json(q("UNA0001"))   # también desde la página


# 11 -----------------------------------------------------------------------
def test_e4_11_serializacion():
    d = q("MULTI01")
    s = E.a_json(d)
    assert json.loads(s) == d
    assert E.a_json(d, indent=None).count("\n") == 0
    malo = copy.deepcopy(d); malo["estado_consulta"] = "OK"
    with pytest.raises(E.EstructuraInvalida):
        E.a_json(malo)


def test_e4_11b_falso_sin_infracciones_es_invalido():
    d = E.estructurar(sintetico(C.TIEMPO_AGOTADO, mensaje="x"))
    for k, v in (("tiene_infracciones", False), ("cantidad_infracciones", 0), ("infracciones", [])):
        assert any(k in e for e in E.validar(dict(d, **{k: v}))), k


# 12 -----------------------------------------------------------------------
def test_e4_12_deserializacion():
    d = q("UNA0001")
    assert E.desde_json(E.a_json(d)) == d
    with pytest.raises(E.EstructuraInvalida, match="mal formado"):
        E.desde_json("{no es json")
    sin = {k: v for k, v in d.items() if k != "error"}
    with pytest.raises(E.EstructuraInvalida, match="faltan campos"):
        E.desde_json(json.dumps(sin))


# 13 -----------------------------------------------------------------------
def test_e4_13_exportacion_opcional(tmp_path):
    d = q("UNA0001")
    ruta = E.exportar(d, tmp_path / "r.json")
    assert E.importar(ruta) == d and "Descripción" in ruta.read_text(encoding="utf-8")
    with pytest.raises(FileExistsError):
        E.exportar(d, ruta)
    E.exportar(d, ruta, sobrescribir=True)


def test_e4_13b_main_exporta_solo_si_se_pide(tmp_path, capsys):
    import main
    antes = set(tmp_path.iterdir())
    assert main.main(["UNA0001", "--headless", "--url", BASE, "--timeout", "15"], entrada=lambda m="": "") == 0
    assert set(tmp_path.iterdir()) == antes                         # sin --exportar no se escribe nada
    salida = json.loads(capsys.readouterr().out)
    assert salida["estado_consulta"] == C.CON_INFRACCIONES
    destino = tmp_path / "salida.json"
    assert main.main(["UNA0001", "--headless", "--url", BASE, "--exportar", str(destino)], entrada=lambda m="": "") == 0
    assert E.importar(destino)["cantidad_infracciones"] == 1
    assert main.main(["UNA0001", "--headless", "--url", BASE, "--exportar", str(destino)], entrada=lambda m="": "") == 3


# 14 -----------------------------------------------------------------------
@pytest.mark.skipif(not GRAFICO, reason="sin soporte gráfico")
@pytest.mark.parametrize("valor", ["MULTI01", "SINREG1", "PARCIA1"])
def test_e4_14_desarrollo_y_produccion_misma_estructura(valor):
    def comparable(d):
        return {k: v for k, v in d.items() if k not in ("fecha_consulta", "diagnostico")}
    prod = consultar_simit(valor, headless=True, url=BASE, timeout_ms=15_000)
    dev = consultar_simit(valor, headless=False, slow_mo=0, verbose=False, url=BASE, timeout_ms=15_000)
    assert comparable(dev) == comparable(prod)
    assert set(dev["diagnostico"]) == set(prod["diagnostico"])


# 15 -----------------------------------------------------------------------
def test_e4_15_otro_programa_recibe_el_resultado_sin_entradas():
    codigo = (
        "import json\n"
        "from web_search.simit import consultar_simit\n"
        f"r = consultar_simit('MULTI01', headless=True, url={BASE!r}, timeout_ms=15000)\n"
        "assert isinstance(r, dict)\n"
        "print(json.dumps([r['estado_consulta'], [g['codigo_infraccion'] for g in r['infracciones']]]))\n"
    )
    proc = subprocess.run([sys.executable, "-c", codigo], cwd=ROOT, capture_output=True, text=True, timeout=60,
                          stdin=subprocess.DEVNULL,
                          env={**os.environ, "PYTHONPATH": os.pathsep.join([str(ROOT), os.environ.get("PYTHONPATH", "")])})
    assert proc.returncode == 0, proc.stderr
    assert json.loads(proc.stdout.strip().splitlines()[-1]) == [C.CON_INFRACCIONES, ["C02", "D12", "B01"]]
    assert proc.stderr == ""


# 16 -----------------------------------------------------------------------
def test_e4_16_compatibilidad_con_estados_y_api_anteriores():
    from web_search import ResultadoConsulta, consultar_simit as anterior
    r = anterior("SINREG1", headless=True, url=BASE, timeout_ms=15_000)
    assert isinstance(r, ResultadoConsulta) and r.estado == C.SIN_REGISTROS == C.SIN_INFRACCIONES
    assert C.CON_REGISTROS == C.CON_INFRACCIONES and C.ERROR_NAVEGADOR == C.ERROR_NAVEGACION
    assert E.estructurar(r)["estado_consulta"] == C.SIN_INFRACCIONES
    assert set(E.ESTADOS) >= {C.CON_INFRACCIONES, C.SIN_INFRACCIONES, C.SOLO_ACUERDOS_PAGO, C.EXTRACCION_PARCIAL,
                              C.RESULTADO_DESCONOCIDO, C.ENTRADA_INVALIDA, C.ERROR_NAVEGACION, C.TIEMPO_AGOTADO,
                              C.ACCESO_RESTRINGIDO, C.REQUIERE_INTERVENCION}


def test_e4_16b_registros_distintos_no_se_deduplican():
    fila = {"tipo": "Comparendo", "numero": "N1", "codigo": "C02...", "fecha": "Fecha imposición: 12/03/2024",
            "estado": "Pendiente", "secretaria": "S", "valor": "$ 100", "valor_pagar": "$ 100", "placa": "X"}
    e = interpretar({"filas": [fila, dict(fila, estado="Pagado", valor_pagar="$ 0"), fila]})
    assert [r.estado for r in e.registros] == ["Pendiente", "Pagado"]   # el idéntico se omite; el distinto no
    assert sum("duplicada" in a for a in e.advertencias) == 1


def test_e4_16c_ejemplos_json_documentados_son_validos():
    carpeta = ROOT / "examples" / "json"
    archivos = sorted(carpeta.glob("*.json"))
    assert archivos, "faltan los ejemplos sintéticos"
    estados = set()
    for a in archivos:
        d = E.importar(a)
        assert d["fuente"]["origen"] == "pagina_local_prueba"
        estados.add(d["estado_consulta"])
    assert estados >= {C.CON_INFRACCIONES, C.SIN_INFRACCIONES, C.EXTRACCION_PARCIAL, C.RESULTADO_DESCONOCIDO,
                       C.ENTRADA_INVALIDA, C.ERROR_NAVEGACION, C.TIEMPO_AGOTADO, C.ACCESO_RESTRINGIDO,
                       C.REQUIERE_INTERVENCION}


# ---------------------------------------------------------------- regresiones de la auditoría de Codex
def _ejemplo(nombre):
    return E.importar(ROOT / "examples" / "json" / f"{nombre}.json")


@pytest.mark.parametrize("nombre", ["con_infracciones", "extraccion_parcial", "solo_acuerdos_pago"])
def test_e4_codex_ejemplos_originales_siguen_validos(nombre):
    assert E.validar(_ejemplo(nombre)) == []


def test_e4_codex_1_cantidad_extraida_inconsistente():
    d = _ejemplo("con_infracciones")
    assert d["infracciones"]
    d["cantidad_extraida"] = 0
    assert any(e.startswith("cantidad_extraida") for e in E.validar(d))
    d["cantidad_extraida"] = None
    assert any(e.startswith("cantidad_extraida") for e in E.validar(d))


def test_e4_codex_2_parcial_con_infracciones_extraidas_no_admite_false():
    d = _ejemplo("extraccion_parcial")
    assert d["infracciones"] and d["tiene_infracciones"] is True
    for valor in (False, None):
        x = dict(d, tiene_infracciones=valor)
        assert any("tiene_infracciones" in e for e in E.validar(x)), valor
    # Sin COMPARENDO ni MULTA extraídos lo correcto es null, y false sigue rechazado.
    solo_desconocidos = dict(d, infracciones=[dict(g, tipo_registro="DESCONOCIDO") for g in d["infracciones"]])
    assert E.validar(dict(solo_desconocidos, tiene_infracciones=None)) == []
    assert any("tiene_infracciones" in e for e in E.validar(dict(solo_desconocidos, tiene_infracciones=False)))


def test_e4_codex_3_tipos_de_fuente():
    d = _ejemplo("solo_acuerdos_pago")
    assert d["tiene_infracciones"] is False                       # se conserva (decisión del usuario)
    origen = d["fuente"]["origen"]
    d["fuente"] = {"sistema": 17, "url": False, "origen": origen}
    errores = E.validar(d)
    assert any(e.startswith("fuente.sistema") for e in errores) and any(e.startswith("fuente.url") for e in errores)
    d["fuente"] = {"sistema": None, "url": None, "origen": origen}  # el contrato no admite null en fuente
    errores = E.validar(d)
    assert any(e.startswith("fuente.sistema") for e in errores) and any(e.startswith("fuente.url") for e in errores)
