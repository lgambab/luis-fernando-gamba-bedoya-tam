"""ETAPAS 4 y 5 — Estructura de resultados (contrato JSON, versión 1.1).

Convierte un `ResultadoConsulta` (ETAPAS 2 y 3) en un diccionario nativo de Python serializable
a JSON; además lo valida, lo serializa, lo deserializa y lo exporta. Solo usa la biblioteca estándar.

Reglas del contrato (detalle en docs/estructura_json.md):
- Un dato desconocido es None/null; nunca se convierte en 0, "" ni False.
- En una consulta fallida, `tiene_infracciones`, `cantidad_infracciones` e `infracciones` son null:
  una consulta fallida jamás equivale a "sin infracciones".
- `error` es null si y solo si `consulta_exitosa` es true.
- Los códigos de infracción y los textos se conservan tal como se extrajeron (tildes y ñ incluidas).
"""
from __future__ import annotations

import json
from datetime import date, datetime
from pathlib import Path

from web_search import consulta as C
from web_search import selectores as S

VERSION_ESQUEMA = "1.1"  # 1.1 (ETAPA 5): error.causa, diagnostico.reintentos/reutilizado/http_pagina, ERROR_INTERNO
MONEDA = "COP"

ESTADOS = (C.CON_INFRACCIONES, C.SIN_INFRACCIONES, C.SOLO_ACUERDOS_PAGO, C.EXTRACCION_PARCIAL,
           C.RESULTADO_DESCONOCIDO, C.ENTRADA_INVALIDA, C.ERROR_NAVEGACION, C.TIEMPO_AGOTADO,
           C.ACCESO_RESTRINGIDO, C.REQUIERE_INTERVENCION, C.ERROR_SITIO, C.ERROR_MODAL, C.ERROR_INTERNO)
EXITOSOS = C.EXITOSOS
TIPOS_REGISTRO = ("COMPARENDO", "MULTA", "DESCONOCIDO")
TIPOS_FECHA = ("imposición", "resolución", "coactivo")
ORIGENES = ("portal_oficial", "pagina_local_prueba")

CAMPOS = ("version_esquema", "placa", "fuente", "fecha_consulta", "estado_consulta", "consulta_exitosa",
          "tiene_infracciones", "cantidad_infracciones", "cantidad_extraida", "cantidad_total_sitio",
          "moneda", "infracciones", "acuerdos_pago", "resumen_sitio", "advertencias", "error", "diagnostico")
CAMPOS_INFRACCION = ("tipo_registro", "numero", "codigo_infraccion", "descripcion", "fecha", "tipo_fecha",
                     "estado", "secretaria", "valor", "valor_a_pagar", "placa", "advertencias")
CAMPOS_ACUERDO = ("numero", "secretaria", "estado", "valor_acuerdo", "pendiente")
CAMPOS_RESUMEN = ("comparendos", "multas", "acuerdos", "total")
CAMPOS_ERROR = ("tipo", "causa", "mensaje", "etapa", "http_estado")
CAMPOS_DIAGNOSTICO = ("etapa", "duracion_s", "modales_cerrados", "http_backend", "http_pagina", "url_final",
                      "reintentos", "reutilizado")


class EstructuraInvalida(ValueError):
    """El diccionario o el JSON no cumple el contrato."""


# ------------------------------------------------------------------ construcción
def _origen(url: str | None) -> str:
    return "portal_oficial" if (url or S.URL_SIMIT).startswith(S.URL_SIMIT.split("#")[0]) else "pagina_local_prueba"


def _infraccion(reg: dict) -> dict:
    return {"tipo_registro": reg.get("tipo"), "numero": reg.get("numero"),
            "codigo_infraccion": reg.get("codigo_infraccion"), "descripcion": reg.get("descripcion"),
            "fecha": reg.get("fecha"), "tipo_fecha": reg.get("fecha_tipo"), "estado": reg.get("estado"),
            "secretaria": reg.get("secretaria"), "valor": reg.get("valor"),
            "valor_a_pagar": reg.get("valor_a_pagar"), "placa": reg.get("placa"),
            "advertencias": list(reg.get("advertencias") or [])}


def _total_sitio(resumen: dict | None) -> int | None:
    """Comparendos + multas según el resumen del sitio; None si no puede verificarse."""
    if not resumen or resumen.get("comparendos") is None or resumen.get("multas") is None:
        return None
    return resumen["comparendos"] + resumen["multas"]


def estructurar(resultado, url: str | None = None) -> dict:
    """`ResultadoConsulta` (o su `a_dict()`) → diccionario del contrato v1.0. Función pura."""
    r = resultado if isinstance(resultado, dict) else resultado.a_dict()
    estado = r["estado"]
    exitosa = estado in EXITOSOS
    hubo_extraccion = estado in EXITOSOS or estado == C.EXTRACCION_PARCIAL
    infracciones = [_infraccion(g) for g in r.get("registros") or []] if hubo_extraccion else None
    acuerdos = [{k: a.get(k) for k in CAMPOS_ACUERDO} for a in r.get("acuerdos") or []] if hubo_extraccion else None
    resumen = r.get("resumen")
    total_sitio = _total_sitio(resumen)

    if exitosa:
        tiene, cantidad = bool(infracciones), len(infracciones)
    elif estado == C.EXTRACCION_PARCIAL:
        # Se sabe que existe al menos una si se extrajo alguna; la cantidad solo si el sitio la confirma.
        # (un registro de tipo DESCONOCIDO no basta para afirmarlo).
        tiene = True if any(g["tipo_registro"] in ("COMPARENDO", "MULTA") for g in infracciones) else None
        cantidad = total_sitio
    else:
        tiene = cantidad = None

    error = None
    if not exitosa:
        mensaje = r.get("mensaje") or ""
        if estado == C.EXTRACCION_PARCIAL and not mensaje:
            mensaje = "Extracción incompleta: faltan datos esenciales o no coinciden con el resumen del sitio."
        causa = r.get("causa") or ("extraccion_incompleta" if estado == C.EXTRACCION_PARCIAL else "indeterminada")
        http = int(causa[5:]) if causa.startswith("http_") and causa[5:].isdigit() else None
        error = {"tipo": estado, "causa": causa, "mensaje": mensaje, "etapa": r.get("etapa") or None,
                 "http_estado": http}

    return {
        "version_esquema": VERSION_ESQUEMA,
        "placa": None if estado == C.ENTRADA_INVALIDA else r.get("placa"),
        "fuente": {"sistema": "SIMIT", "url": url or S.URL_SIMIT, "origen": _origen(url)},
        "fecha_consulta": r["fecha"],
        "estado_consulta": estado,
        "consulta_exitosa": exitosa,
        "tiene_infracciones": tiene,
        "cantidad_infracciones": cantidad,
        "cantidad_extraida": len(infracciones) if infracciones is not None else None,
        "cantidad_total_sitio": total_sitio,
        "moneda": MONEDA,
        "infracciones": infracciones,
        "acuerdos_pago": acuerdos,
        "resumen_sitio": {k: resumen.get(k) for k in CAMPOS_RESUMEN} if resumen else None,
        "advertencias": list(r.get("advertencias") or []),
        "error": error,
        "diagnostico": {"etapa": r.get("etapa") or None, "duracion_s": r.get("duracion_s"),
                        "modales_cerrados": r.get("modales_cerrados"), "http_backend": r.get("http_backend"),
                        "http_pagina": r.get("http_pagina"), "url_final": r.get("url_final"),
                        "reintentos": r.get("reintentos") or 0, "reutilizado": False},
    }


# ------------------------------------------------------------------ validación
def _es_int(x) -> bool:
    return isinstance(x, int) and not isinstance(x, bool)


def _tipo(errores, ruta, valor, tipos, nulo=True):
    if valor is None:
        if not nulo:
            errores.append(f"{ruta}: no puede ser null")
        return
    ok = _es_int(valor) if tipos is int else isinstance(valor, tipos) and not (tipos is not bool and isinstance(valor, bool))
    if not ok:
        errores.append(f"{ruta}: tipo {type(valor).__name__} no válido")


def _claves(errores, ruta, d, esperadas):
    if not isinstance(d, dict):
        errores.append(f"{ruta}: debe ser un objeto")
        return False
    faltan, sobran = set(esperadas) - set(d), set(d) - set(esperadas)
    if faltan:
        errores.append(f"{ruta}: faltan campos {sorted(faltan)}")
    if sobran:
        errores.append(f"{ruta}: campos no previstos {sorted(sobran)}")
    return not faltan


def _monto(errores, ruta, v):
    _tipo(errores, ruta, v, int)
    if _es_int(v) and v < 0:
        errores.append(f"{ruta}: monto negativo")


def validar(d) -> list[str]:
    """Devuelve la lista de incumplimientos del contrato (vacía si es válido)."""
    e: list[str] = []
    if not _claves(e, "raiz", d, CAMPOS):
        return e
    if d["version_esquema"] != VERSION_ESQUEMA:
        e.append(f"version_esquema: se esperaba {VERSION_ESQUEMA}")
    estado = d["estado_consulta"]
    if estado not in ESTADOS:
        e.append(f"estado_consulta: valor no reconocido {estado!r}")
    _tipo(e, "placa", d["placa"], str)
    if _claves(e, "fuente", d["fuente"], ("sistema", "url", "origen")):
        # Ningún campo de `fuente` admite null (Codex, caso 3).
        _tipo(e, "fuente.sistema", d["fuente"]["sistema"], str, nulo=False)
        _tipo(e, "fuente.url", d["fuente"]["url"], str, nulo=False)
        if d["fuente"]["origen"] not in ORIGENES:
            e.append("fuente.origen: valor no reconocido")
    try:
        if datetime.fromisoformat(d["fecha_consulta"]).utcoffset() is None:
            e.append("fecha_consulta: sin zona horaria")
    except (TypeError, ValueError):
        e.append("fecha_consulta: no es ISO 8601")
    _tipo(e, "consulta_exitosa", d["consulta_exitosa"], bool, nulo=False)
    _tipo(e, "tiene_infracciones", d["tiene_infracciones"], bool)
    for k in ("cantidad_infracciones", "cantidad_extraida", "cantidad_total_sitio"):
        _monto(e, k, d[k])
    if d["moneda"] != MONEDA:
        e.append("moneda: se esperaba COP")
    if not isinstance(d["advertencias"], list) or not all(isinstance(a, str) for a in d["advertencias"]):
        e.append("advertencias: debe ser una lista de textos")

    inf, acu = d["infracciones"], d["acuerdos_pago"]
    for nombre, lista in (("infracciones", inf), ("acuerdos_pago", acu)):
        if lista is not None and not isinstance(lista, list):
            e.append(f"{nombre}: debe ser una lista o null")
    for i, g in enumerate(inf if isinstance(inf, list) else []):
        ruta = f"infracciones[{i}]"
        if not _claves(e, ruta, g, CAMPOS_INFRACCION):
            continue
        if g["tipo_registro"] not in TIPOS_REGISTRO:
            e.append(f"{ruta}.tipo_registro: valor no reconocido")
        if g["tipo_fecha"] is not None and g["tipo_fecha"] not in TIPOS_FECHA:
            e.append(f"{ruta}.tipo_fecha: valor no reconocido")
        for k in ("numero", "codigo_infraccion", "descripcion", "estado", "secretaria", "placa"):
            _tipo(e, f"{ruta}.{k}", g[k], str)
        if g["fecha"] is not None:
            try:
                date.fromisoformat(g["fecha"])
            except (TypeError, ValueError):
                e.append(f"{ruta}.fecha: no es ISO 8601 (AAAA-MM-DD)")
        _monto(e, f"{ruta}.valor", g["valor"])
        _monto(e, f"{ruta}.valor_a_pagar", g["valor_a_pagar"])
        if not isinstance(g["advertencias"], list):
            e.append(f"{ruta}.advertencias: debe ser una lista")
    for i, a in enumerate(acu if isinstance(acu, list) else []):
        if _claves(e, f"acuerdos_pago[{i}]", a, CAMPOS_ACUERDO):
            for k in ("numero", "secretaria", "estado"):
                _tipo(e, f"acuerdos_pago[{i}].{k}", a[k], str)
            _monto(e, f"acuerdos_pago[{i}].valor_acuerdo", a["valor_acuerdo"])
            _monto(e, f"acuerdos_pago[{i}].pendiente", a["pendiente"])
    if d["resumen_sitio"] is not None and _claves(e, "resumen_sitio", d["resumen_sitio"], CAMPOS_RESUMEN):
        for k in CAMPOS_RESUMEN:
            _monto(e, f"resumen_sitio.{k}", d["resumen_sitio"][k])
    if d["error"] is not None and _claves(e, "error", d["error"], CAMPOS_ERROR):
        if d["error"]["tipo"] != estado:
            e.append("error.tipo: debe coincidir con estado_consulta")
        _tipo(e, "error.mensaje", d["error"]["mensaje"], str, nulo=False)
        _tipo(e, "error.http_estado", d["error"]["http_estado"], int)
        _tipo(e, "error.causa", d["error"]["causa"], str)
    if _claves(e, "diagnostico", d["diagnostico"], CAMPOS_DIAGNOSTICO):
        _monto(e, "diagnostico.reintentos", d["diagnostico"]["reintentos"])
        _tipo(e, "diagnostico.reutilizado", d["diagnostico"]["reutilizado"], bool, nulo=False)
        _tipo(e, "diagnostico.reintentos", d["diagnostico"]["reintentos"], int, nulo=False)

    # Coherencia entre estado y contenido
    exitosa = estado in EXITOSOS
    if d["consulta_exitosa"] is not exitosa:
        e.append("consulta_exitosa: no coincide con estado_consulta")
    if (d["error"] is None) is not exitosa:
        e.append("error: debe ser null solo en consultas exitosas")
    n = len(inf) if isinstance(inf, list) else None
    # cantidad_extraida = len(infracciones) siempre; null solo si infracciones es null (Codex, caso 1).
    if d["cantidad_extraida"] != n:
        e.append("cantidad_extraida: debe coincidir con len(infracciones) (null si infracciones es null)")
    if estado == C.CON_INFRACCIONES and not (d["tiene_infracciones"] is True and n and d["cantidad_infracciones"] == n):
        e.append("CON_INFRACCIONES: requiere tiene_infracciones=true y cantidad_infracciones=len(infracciones)>0")
    if estado in (C.SIN_INFRACCIONES, C.SOLO_ACUERDOS_PAGO) and not (
            d["tiene_infracciones"] is False and d["cantidad_infracciones"] == 0 and inf == []):
        e.append(f"{estado}: requiere tiene_infracciones=false, cantidad_infracciones=0 e infracciones=[]")
    if estado == C.SIN_INFRACCIONES and acu != []:
        e.append("SIN_INFRACCIONES: no admite acuerdos de pago")
    if estado == C.SOLO_ACUERDOS_PAGO and not acu:
        e.append("SOLO_ACUERDOS_PAGO: requiere al menos un acuerdo de pago")
    if estado == C.EXTRACCION_PARCIAL:
        if not isinstance(inf, list) or d["cantidad_extraida"] != n:
            e.append("EXTRACCION_PARCIAL: requiere infracciones (lista) y cantidad_extraida=len(infracciones)")
        # Con al menos un COMPARENDO o MULTA extraído, tiene_infracciones debe ser true; sin ninguno
        # (p. ej. solo filas DESCONOCIDO), null. Nunca false en una extracción parcial (Codex, caso 2).
        confirmadas = isinstance(inf, list) and any(
            isinstance(g, dict) and g.get("tipo_registro") in ("COMPARENDO", "MULTA") for g in inf)
        if d["tiene_infracciones"] is not (True if confirmadas else None):
            e.append("EXTRACCION_PARCIAL: tiene_infracciones debe ser true si se extrajo alguna infracción, "
                     "null si no; nunca false")
        if d["cantidad_infracciones"] != d["cantidad_total_sitio"]:
            e.append("EXTRACCION_PARCIAL: cantidad_infracciones solo puede ser la cantidad verificada por el sitio")
    if not exitosa and estado != C.EXTRACCION_PARCIAL:
        for k in ("tiene_infracciones", "cantidad_infracciones", "cantidad_extraida", "infracciones", "acuerdos_pago"):
            if d[k] is not None:
                e.append(f"{estado}: {k} debe ser null en una consulta fallida")
    if estado == C.ENTRADA_INVALIDA and d["placa"] is not None:
        e.append("ENTRADA_INVALIDA: la entrada rechazada no se devuelve (placa=null)")
    return e


def asegurar_valido(d: dict) -> dict:
    errores = validar(d)
    if errores:
        raise EstructuraInvalida("; ".join(errores))
    return d


# ------------------------------------------------------------------ serialización
def a_json(d: dict, indent: int | None = 2) -> str:
    """Serializa (UTF-8 legible: conserva tildes y ñ). Falla si la estructura no es válida."""
    asegurar_valido(d)
    try:
        return json.dumps(d, ensure_ascii=False, indent=indent, allow_nan=False)
    except (TypeError, ValueError) as exc:  # valor no serializable (p. ej. NaN u objeto) en un campo libre
        raise EstructuraInvalida(f"no serializable: {exc}") from None


def desde_json(texto: str) -> dict:
    """Deserializa y valida. Lanza EstructuraInvalida si el JSON no cumple el contrato."""
    try:
        d = json.loads(texto)
    except json.JSONDecodeError as exc:
        raise EstructuraInvalida(f"JSON mal formado: {exc}") from None
    return asegurar_valido(d)


def exportar(d: dict, ruta: str | Path, sobrescribir: bool = False) -> Path:
    """Escribe el JSON en la ruta indicada por el usuario. Nunca se llama automáticamente."""
    ruta = Path(ruta)
    if ruta.exists() and not sobrescribir:
        raise FileExistsError(f"{ruta} ya existe")
    ruta.write_text(a_json(d) + "\n", encoding="utf-8")
    return ruta


def importar(ruta: str | Path) -> dict:
    return desde_json(Path(ruta).read_text(encoding="utf-8"))
