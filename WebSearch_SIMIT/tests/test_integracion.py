"""ETAPA 6 — Integración con DATOS SINTÉTICOS: otro programa importa la función y consume su resultado.
Ninguna prueba contacta el SIMIT.
"""
from __future__ import annotations

import importlib.metadata as md
import json
import os
import subprocess
import sys

import pytest

from conftest import FIXTURES, ROOT
from web_search import consulta as C
from web_search import estructura as E
from web_search.repeticiones import FiltroRepeticiones

BASE = (FIXTURES / "simit_simulado.html").resolve().as_uri() + "?modal=ninguno"
GRAFICO = bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))
# Entorno de "otro programa": sin la carpeta del proyecto en PYTHONPATH (se conservan otras rutas del sistema).
ENV_LIMPIO = {**os.environ, "PYTHONPATH": os.pathsep.join(
    p for p in os.environ.get("PYTHONPATH", "").split(os.pathsep) if p and os.path.realpath(p) != os.path.realpath(ROOT))}


def correr(args, cwd=ROOT, env=None, timeout=120):
    return subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, timeout=timeout,
                          stdin=subprocess.DEVNULL, env=env or ENV_LIMPIO)


def test_e6_01_ejemplo_ocr_desde_otro_directorio(tmp_path):
    proc = correr([str(ROOT / "examples" / "integracion_ocr.py")], cwd=tmp_path)
    assert proc.returncode == 0, proc.stderr
    filas = [json.loads(l) for l in proc.stdout.splitlines()]
    assert [f["estado"] for f in filas] == [C.CON_INFRACCIONES, C.CON_INFRACCIONES, C.ENTRADA_INVALIDA, C.CON_INFRACCIONES,
                                            C.SIN_INFRACCIONES, C.ENTRADA_INVALIDA, C.CON_INFRACCIONES, C.SIN_INFRACCIONES]
    assert [f["reutilizado"] for f in filas] == [False, True, False, True, False, False, False, True]
    assert filas[0]["codigos"] == ["C02"] and filas[6]["codigos"] == ["C02", "D12", "B01"]
    assert filas[2]["causa_error"] == "sin_placa" and filas[2]["tiene_infracciones"] is None
    assert list(tmp_path.iterdir()) == []                           # no deja archivos


def test_e6_02_segundo_script_simula_al_ocr(tmp_path):
    script = tmp_path / "componente_ocr.py"
    script.write_text(
        "import json, sys\n"
        f"sys.path.insert(0, {str(ROOT)!r})\n"
        "from web_search.simit import consultar_simit\n"
        "def placa_reconocida(i): return [None, 'UNA0001', 'SINREG1'][i]  # sustituto sintético del OCR\n"
        f"r = [consultar_simit(placa_reconocida(i), headless=True, url={BASE!r}, timeout_ms=15000) for i in range(3)]\n"
        "assert all(isinstance(x, dict) for x in r)\n"
        "print(json.dumps(r, ensure_ascii=False))\n", encoding="utf-8")
    proc = correr([str(script)], cwd=tmp_path)
    assert proc.returncode == 0 and proc.stderr == "", proc.stderr
    r = json.loads(proc.stdout)
    assert [x["estado_consulta"] for x in r] == [C.ENTRADA_INVALIDA, C.CON_INFRACCIONES, C.SIN_INFRACCIONES]
    assert all(E.validar(x) == [] for x in r)
    assert r[1]["infracciones"][0]["codigo_infraccion"] == "C02"     # lo que consumirá la RAG


def test_e6_03_cli_con_placa_emite_solo_json_en_stdout():
    proc = correr(["main.py", "--placa", "UNA0001", "--headless", "--url", BASE, "--log-nivel", "INFO"])
    assert proc.returncode == 0, proc.stderr
    d = json.loads(proc.stdout)                                       # stdout completo = un único JSON
    assert d["estado_consulta"] == C.CON_INFRACCIONES and E.validar(d) == []
    assert "[SIMIT INFO]" in proc.stderr and "fin: CON_INFRACCIONES" in proc.stderr


@pytest.mark.parametrize("args,rc", [(["main.py", "UNA0001", "--placa", "SINREG1", "--headless"], 2),
                                     (["main.py", "UNA0001", "--placa", "UNA0001", "--headless", "--url", BASE], 0),
                                     (["main.py", "--placa", "AB-12", "--headless"], 1)])
def test_e6_04_codigos_de_salida_de_la_cli(args, rc):
    proc = correr(args)
    assert proc.returncode == rc, proc.stderr
    if rc in (0, 1):
        json.loads(proc.stdout)


@pytest.mark.skipif(not GRAFICO, reason="sin soporte gráfico")
def test_e6_05_modo_visible_diagnosticos_en_stderr():
    proc = correr(["main.py", "--placa", "UNA0001", "--url", BASE, "--slow-mo", "0", "--no-keep-open"])
    assert proc.returncode == 0, proc.stderr
    assert json.loads(proc.stdout)["estado_consulta"] == C.CON_INFRACCIONES
    assert "[SIMIT DEBUG]" in proc.stderr and "Código infracción : C02" in proc.stderr


def test_e6_06_importar_no_abre_navegador_ni_red():
    # -S: sin site-packages. Si `validacion` (o el paquete) necesitara Playwright, fallaría con ImportError.
    solo_validacion = (f"import sys; sys.path.insert(0, {str(ROOT)!r})\n"
                       "from web_search.validacion import validar_entrada\n"
                       "assert 'playwright' not in sys.modules\nprint(validar_entrada('abc123')[0])\n")
    proc = correr(["-S", "-c", solo_validacion])
    assert proc.stdout.strip() == "ABC123" and proc.stderr == "", proc.stderr
    codigo = "import web_search, web_search.simit, web_search.repeticiones, main\nprint('ok')\n"
    proc = correr(["-c", codigo], env={**ENV_LIMPIO, "PYTHONPATH": os.pathsep.join(filter(None, [str(ROOT), ENV_LIMPIO["PYTHONPATH"]]))})
    assert proc.stdout.strip() == "ok" and proc.stderr == "", proc.stderr


def test_e6_07_filtro_no_reutiliza_error_interno():
    llamadas = []
    def contar(placa, **kw):
        llamadas.append(kw.get("modo"))
        from web_search.simit import consultar_simit
        return consultar_simit(placa, url=BASE, **kw)
    f = FiltroRepeticiones(ventana_s=60, consultar=contar)
    malo = f.consultar("UNA0001", modo="produccion")
    assert malo["estado_consulta"] == C.ERROR_INTERNO and len(f) == 0       # no se guarda
    bueno = f.consultar("UNA0001", modo=C.ModoEjecucion.headless_(timeout_ms=15_000))
    assert bueno["estado_consulta"] == C.CON_INFRACCIONES and bueno["diagnostico"]["reutilizado"] is False
    assert len(llamadas) == 2 and len(f) == 1


def test_e6_08_validacion_separada_y_compatible():
    from web_search import validacion as V
    assert C.validar_entrada is V.validar_entrada and C.enmascarar is V.enmascarar
    assert V.validar_entrada(" abc123 ") == ("ABC123", None, "") and V.enmascarar("ABC123") == "ABC***"


def test_e6_09_requirements_coinciden_con_el_entorno():
    fijadas = dict(l.strip().split("==") for l in (ROOT / "requirements.txt").read_text().splitlines()
                   if l.strip() and not l.startswith("#"))
    assert {"playwright", "pytest"} <= set(fijadas)
    for paquete, version in fijadas.items():
        assert md.version(paquete) == version, paquete


def test_e6_10_readme_documenta_lo_exigido():
    texto = (ROOT / "README.md").read_text(encoding="utf-8")
    for titulo in ("## Uso rápido e integración", "## Instalación", "## Limitaciones"):
        assert titulo in texto, titulo
    for termino in ("from web_search.simit import consultar_simit", "python main.py --placa", "--timeout",
                    "--headless", "examples/integracion_ocr.py", "requirements.txt"):
        assert termino in texto, termino
