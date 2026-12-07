"""ETAPA 3 — Presentación del resultado en terminal (sin lógica de consulta ni de extracción)."""
from __future__ import annotations


def _pesos(v) -> str:
    return "—" if v is None else "$ " + f"{v:,}".replace(",", ".")


def _v(x) -> str:
    return "—" if x in (None, "") else str(x)


def formatear(resultado) -> str:
    r = resultado if isinstance(resultado, dict) else resultado.a_dict()
    lineas = [f"Estado: {r['estado']}   Placa: {r['placa']}   Consulta: {r['fecha']}"]
    if r.get("mensaje"):
        lineas.append(f"Mensaje: {r['mensaje']}")
    if r.get("resumen"):
        rs = r["resumen"]
        lineas.append(f"Resumen del sitio: comparendos={_v(rs.get('comparendos'))} multas={_v(rs.get('multas'))} "
                      f"acuerdos={_v(rs.get('acuerdos'))} total={_pesos(rs.get('total'))}")
    for i, g in enumerate(r.get("registros", []), 1):
        lineas += [f"\n[{i}] {g['tipo']} {_v(g['numero'])}",
                   f"    Código infracción : {_v(g['codigo_infraccion'])}",
                   f"    Descripción       : {_v(g['descripcion'])}",
                   f"    Fecha ({_v(g['fecha_tipo'])}) : {_v(g['fecha'])}",
                   f"    Estado            : {_v(g['estado'])}",
                   f"    Secretaría        : {_v(g['secretaria'])}",
                   f"    Valor / A pagar   : {_pesos(g['valor'])} / {_pesos(g['valor_a_pagar'])}"]
        lineas += [f"    ⚠ {a}" for a in g.get("advertencias", [])]
    for i, a in enumerate(r.get("acuerdos", []), 1):
        lineas.append(f"\n[A{i}] ACUERDO DE PAGO {_v(a['numero'])} — {_v(a['secretaria'])} — {_v(a['estado'])} — "
                      f"valor {_pesos(a['valor_acuerdo'])}, pendiente {_pesos(a['pendiente'])}")
    if r.get("advertencias"):
        lineas.append("\nAdvertencias:")
        lineas += [f"  ⚠ {a}" for a in r["advertencias"]]
    return "\n".join(lineas)
