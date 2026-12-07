"""ETAPA 7 — Validación final: solo cubre lo que las ETAPAS 0 a 6 no probaban. Todo SINTÉTICO (páginas locales).

Escenarios ya cubiertos se reutilizan (ver docs/validacion_final.md, matriz consolidada).
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

import conftest
from web_search import consulta as C
from web_search import estructura as E
from web_search.simit import consultar_simit

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "tests" / "fixtures"
BASE = (FIXTURES / "simit_simulado.html").resolve().as_uri()
sys.path.insert(0, str(ROOT / "examples"))


def _entradas(*valores):
    it = iter(valores)
    return lambda _msg="": next(it)


# 01 — la guarda de red impide contactar el SIMIT desde las pruebas --------------------------------------
def test_e7_01_guarda_reconoce_los_hosts_del_simit():
    for u in ("https://www.fcm.org.co/simit/#/home-public", "https://consultasimit.fcm.org.co/x", "http://fcm.org.co/",
              "https://FCM.ORG.CO:443/simit"):
        assert conftest.es_host_bloqueado(u), u
    for u in ("file:///tmp/simit.html", "http://127.0.0.1:8000/simit", "https://example.com/fcm.org.co",
              "https://fcm.org.co.example.com/"):
        assert not conftest.es_host_bloqueado(u), u


def test_e7_01b_guarda_aborta_peticiones_antes_de_enviarlas(tmp_path):
    """Host centinela .test (nunca resuelve): demuestra que la ruta intercepta sin tocar el sitio real."""
    pagina = tmp_path / "pide_host_bloqueado.html"
    pagina.write_text('<img src="http://guarda-simit.test/sonda.png"><p id="ok">listo</p>', encoding="utf-8")
    previos = len(conftest.INTENTOS_BLOQUEADOS)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        navegador = p.chromium.launch(headless=True)
        try:
            pg = navegador.new_page()
            pg.goto(pagina.as_uri())
            pg.wait_for_load_state("load")
        finally:
            navegador.close()
    assert any("guarda-simit.test" in u for u in conftest.INTENTOS_BLOQUEADOS[previos:])


# 02 — contrato con el OCR (§5): placa sintética → función pública → resultado procesado sin intervención --
def test_e7_02_otro_programa_consume_el_resultado_sin_intervencion(tmp_path):
    proc = subprocess.run([sys.executable, str(ROOT / "examples" / "consumidor_modulos.py")], cwd=tmp_path,
                          capture_output=True, text=True, timeout=180, stdin=subprocess.DEVNULL)
    assert proc.returncode == 0 and proc.stderr == "", proc.stderr
    filas = [json.loads(l) for l in proc.stdout.splitlines()]
    assert [(f["estado"], f["tipo_resultado"]) for f in filas] == [
        (C.CON_INFRACCIONES, "satisfactoria"), (C.SIN_INFRACCIONES, "satisfactoria"),
        (C.EXTRACCION_PARCIAL, "parcial"), (C.ENTRADA_INVALIDA, "fallida")]
    assert filas[0]["codigos"] == ["C02", "D12", "B01"] and filas[0]["registros"] == 3
    assert filas[3]["tiene_infracciones"] is None and filas[3]["codigos"] is None   # fallida ≠ sin multas


# 03 — lectura para la RAG (§9): ningún estado fallido se puede leer como "sin multas" ---------------------
@pytest.mark.parametrize("estado", [s for s in E.ESTADOS if s not in C.EXITOSOS])
def test_e7_03_estado_no_satisfactorio_nunca_es_sin_multas(estado):
    from consumidor_modulos import interpretar
    r = C.ResultadoConsulta(estado=estado, placa="ABC123", mensaje="sintético", etapa="prueba",
                            causa=None if estado == C.EXTRACCION_PARCIAL else "prueba")
    d = E.estructurar(r, url=BASE)
    if estado == C.EXTRACCION_PARCIAL:
        d["infracciones"] = []; d["cantidad_extraida"] = 0
    i = interpretar(d)
    assert i["tipo_resultado"] in ("parcial", "fallida")
    assert i["tiene_infracciones"] is not False


# 04 — menú manual con página local (§4): 1/2/0, opción inválida, entrada normalizada, JSON ---------------
def test_e7_04_menu_admite_pagina_local(monkeypatch, capsys):
    import main
    monkeypatch.setattr(main, "consultar_simit", lambda placa, modo, **k: (
        pytest.fail("debe usar la página local") if not modo.url.startswith("file:") else
        consultar_simit(placa, modo=modo, **k)))
    rc = main.main(["--url", BASE + "?modal=carga"], entrada=_entradas("7", "2", " multi 01 "))
    out = capsys.readouterr().out
    d = json.loads(out[out.index("{"):])
    assert rc == 0 and "Opción no válida" in out
    assert d["estado_consulta"] == C.CON_INFRACCIONES and d["placa"] == "MUL****" and E.validar(d) == []
    assert d["fuente"]["origen"] == "pagina_local_prueba"


def test_e7_04b_menu_salir_y_headless_sin_placa(monkeypatch):
    import main
    monkeypatch.setattr(C, "sync_playwright", lambda: pytest.fail("no debe abrir Chromium"))
    assert main.main(["--url", BASE], entrada=_entradas("0")) == 0
    assert main.main(["--headless", "--url", BASE], entrada=_entradas()) == 2   # producción: nunca pregunta


# 05 — consistencia de modos con ventana informativa y varias infracciones (§6) -----------------------------
def test_e7_05_misma_informacion_en_ambos_modos_con_ventana_informativa():
    def comparable(d):
        return {k: v for k, v in d.items() if k not in ("fecha_consulta", "diagnostico")}
    url = BASE + "?modal=carga"
    prod = consultar_simit("MULTI01", headless=True, url=url, timeout_ms=15_000)
    dev = consultar_simit("MULTI01", headless=False, slow_mo=0, verbose=False, url=url, timeout_ms=15_000)
    assert prod["estado_consulta"] == C.CON_INFRACCIONES
    assert comparable(dev) == comparable(prod)
    assert dev["diagnostico"]["modales_cerrados"] == prod["diagnostico"]["modales_cerrados"] == 1


# 06 — los manuales solo citan archivos y opciones que existen (§11: "no inventes") ----------------------
DOCS = ["docs/MANUAL_PRUEBAS.md", "docs/MANUAL_INTEGRACION.md", "docs/validacion_final.md", "README.md"]


def _opciones_main() -> set[str]:
    import main
    ap: argparse.ArgumentParser = main.crear_parser()
    return {o for a in ap._actions for o in a.option_strings}


@pytest.mark.parametrize("doc", DOCS)
def test_e7_06_documentacion_sin_archivos_ni_opciones_inventadas(doc):
    texto = (ROOT / doc).read_text(encoding="utf-8")
    rutas = set(re.findall(r"(?<![\w/.-])((?:web_search|tests|examples|scripts|docs)/[\w./-]+\.(?:py|sh|md|html|json))", texto))
    rutas |= set(re.findall(r"\b(main\.py|requirements(?:-lock)?\.txt|PROGRESS\.md|CLAUDE\.md)\b", texto))
    faltan = sorted(r for r in rutas if not (ROOT / r).exists())
    assert not faltan, f"{doc} cita archivos inexistentes: {faltan}"
    opciones = _opciones_main()
    for linea in re.findall(r"python (?:\S*/)?main\.py[^\n`]*", texto):
        usadas = set(re.findall(r"(?<!\S)(--[a-z][\w-]*)", linea))
        assert usadas <= opciones, f"{doc}: opciones inexistentes {usadas - opciones} en «{linea}»"


def test_e7_07_ejemplos_json_versionados_siguen_el_contrato():
    for f in sorted((ROOT / "examples" / "json").glob("*.json")):
        d = E.desde_json(f.read_text(encoding="utf-8"))
        assert E.validar(d) == [] and d["fuente"]["origen"] == "pagina_local_prueba", f.name
