"""ETAPA 6 — Ejemplo de integración: simula al componente OCR que entrega placas leídas en varios fotogramas.

SINTÉTICO: usa la página local tests/fixtures/simit_simulado.html, no el SIMIT. No integra el OCR real ni la RAG.

    python examples/integracion_ocr.py                 # lecturas de ejemplo
    python examples/integracion_ocr.py UNA0001 una0001 # lecturas propias (siempre contra la página local)

Salida: una línea JSON por fotograma en stdout (estado, código de infracciones, si se reutilizó);
los diagnósticos van a stderr. No pide nada por teclado ni guarda archivos.
"""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))  # permite ejecutarlo sin instalar el paquete

from web_search.repeticiones import FiltroRepeticiones  # noqa: E402
from web_search.simit import consultar_simit  # noqa: E402,F401  (interfaz pública que consumiría el OCR)

PAGINA_LOCAL = (RAIZ / "tests" / "fixtures" / "simit_simulado.html").resolve().as_uri() + "?modal=carga"
# Lecturas sintéticas: repetidas, sin reconocimiento (None), con espacios/minúsculas y una inválida.
LECTURAS = ["UNA0001", "una0001", None, "UNA 0001", "SINREG1", "AB-12", "MULTI01", "SINREG1"]


def procesar(lecturas, url: str = PAGINA_LOCAL, ventana_s: float = 300) -> list[dict]:
    """Lo que haría el programa del OCR: una llamada por fotograma, sin consultar dos veces la misma placa."""
    filtro = FiltroRepeticiones(ventana_s=ventana_s)
    salida = []
    for i, placa in enumerate(lecturas, 1):
        r = filtro.consultar(placa, headless=True, url=url, timeout_ms=15_000)
        resumen = {"fotograma": i, "placa": r["placa"], "estado": r["estado_consulta"],
                   "tiene_infracciones": r["tiene_infracciones"],
                   "codigos": [g["codigo_infraccion"] for g in r["infracciones"]] if r["infracciones"] is not None else None,
                   "causa_error": (r["error"] or {}).get("causa"), "reutilizado": r["diagnostico"]["reutilizado"]}
        salida.append(resumen)
        print(json.dumps(resumen, ensure_ascii=False), flush=True)
    return salida


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING, stream=sys.stderr, format="[SIMIT %(levelname)s] %(message)s")
    procesar(sys.argv[1:] or LECTURAS)
