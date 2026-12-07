"""ETAPA 7 — Ejemplo del contrato entre módulos: OCR (simulado) → Web Search → consumidor (futuro RAG).

SINTÉTICO: no reconoce imágenes ni consulta el SIMIT. `obtener_placa_simulada()` solo devuelve placas
de prueba, como lo haría el modelo de reconocimiento; la consulta usa la página local de tests/fixtures/.
No implementa la RAG ni interpreta jurídicamente las infracciones: solo muestra cómo leer el resultado.

    python examples/consumidor_modulos.py            # 4 placas sintéticas, una línea JSON por placa
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))  # sin instalar el paquete

from web_search.simit import consultar_simit  # noqa: E402

PAGINA_LOCAL = (RAIZ / "tests" / "fixtures" / "simit_simulado.html").resolve().as_uri() + "?modal=carga"
_PLACAS_SINTETICAS = iter(["MULTI01", "SINREG1", "PARCIA1", None])  # None = el OCR no reconoció placa


def obtener_placa_simulada():
    """Sustituto del modelo de reconocimiento: entrega la siguiente placa sintética (o None)."""
    return next(_PLACAS_SINTETICAS)


def interpretar(r: dict) -> dict:
    """Lectura recomendada del contrato v1.1 para otro programa (p. ej. la futura RAG).

    - satisfactoria: consulta_exitosa es true (CON_INFRACCIONES, SIN_INFRACCIONES, SOLO_ACUERDOS_PAGO).
    - parcial: EXTRACCION_PARCIAL; los registros extraídos son válidos pero puede haber más o faltar datos.
    - fallida: cualquier otro estado; tiene_infracciones es null y NUNCA significa "sin multas".
    """
    if r["consulta_exitosa"]:
        tipo = "satisfactoria"
    elif r["estado_consulta"] == "EXTRACCION_PARCIAL":
        tipo = "parcial"
    else:
        tipo = "fallida"
    registros = r["infracciones"]                         # None si la consulta falló: no es una lista vacía
    return {
        "placa": r["placa"],                              # enmascarada
        "tipo_resultado": tipo,
        "estado": r["estado_consulta"],
        "tiene_infracciones": r["tiene_infracciones"],    # true / false / null (desconocido)
        "codigos": None if registros is None else [g["codigo_infraccion"] for g in registros],  # None = código ausente
        "registros": None if registros is None else len(registros),
        "error": None if r["error"] is None else {"tipo": r["error"]["tipo"], "causa": r["error"]["causa"]},
    }


def main() -> int:
    for _ in range(4):
        placa = obtener_placa_simulada()
        resultado = consultar_simit(placa, headless=True, url=PAGINA_LOCAL, timeout_ms=15_000)
        print(json.dumps(interpretar(resultado), ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
