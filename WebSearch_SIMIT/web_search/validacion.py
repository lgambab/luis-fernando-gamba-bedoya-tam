"""Validación de la placa de entrada (separada de la navegación en la ETAPA 6).

No abre el navegador ni hace solicitudes. No corrige caracteres que el OCR pudo confundir (O/0, I/1):
solo quita espacios y pasa a mayúsculas. Formato admitido (ETAPA 2): 4 a 20 caracteres A-Z y 0-9.
"""
from __future__ import annotations

import re

PATRON_ENTRADA = re.compile(r"[A-Za-z0-9]{4,20}")  # se aplica con fullmatch (cadena completa)


def normalizar(placa) -> str:
    """Quita solo espacios (no otros separadores ni saltos de línea) y pasa a mayúsculas. No corrige caracteres."""
    return placa.replace(" ", "").upper() if isinstance(placa, str) else ""


def validar_entrada(placa) -> tuple[str | None, str | None, str]:
    """(placa normalizada | None, causa | None, mensaje). causa None = entrada válida."""
    if placa is None:
        return None, "sin_placa", "No se recibió placa (sin reconocimiento)."
    if not isinstance(placa, str):
        return None, "tipo_invalido", f"Se esperaba texto (str) y se recibió {type(placa).__name__}."
    n = normalizar(placa)
    if not n:
        return None, "sin_placa", "Placa vacía."
    if PATRON_ENTRADA.fullmatch(n):
        return n, None, ""
    if not re.fullmatch(r"[A-Za-z0-9]*", n):
        return None, "caracteres_no_permitidos", ("Solo se admiten letras A-Z y dígitos; los separadores distintos "
                                                  "del espacio, los saltos de línea y las letras con tilde no se corrigen.")
    return None, "formato_invalido", "Se esperan 4 a 20 caracteres alfanuméricos."


def placa_valida(placa) -> bool:
    return isinstance(placa, str) and PATRON_ENTRADA.fullmatch(placa) is not None


def enmascarar(placa) -> str:
    """Placa válida: 3 primeros caracteres visibles. Entrada rechazada: nunca se muestra."""
    if placa is None:
        return "[sin placa]"
    if not isinstance(placa, str):
        return f"[entrada oculta, tipo {type(placa).__name__}]"
    if placa_valida(placa) and len(placa) >= 6:
        return placa[:3] + "*" * (len(placa) - 3)
    return f"[entrada oculta, {len(placa)} caracteres]"
