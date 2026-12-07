"""ETAPA 5 — Registro de eventos con la biblioteca estándar `logging`.

Todos los módulos escriben en el logger "web_search" (y sus hijos). Como biblioteca, no configura
nada por sí misma: el programa que la usa decide el nivel y el destino (`configurar()` o su propia
configuración de logging). Solo en modo desarrollo (`verbose=True`) y si nadie configuró logging,
se muestra una salida temporal por stderr durante la consulta.

Nunca se registran placas completas (solo enmascaradas), documentos, credenciales, cookies ni DOM.
"""
from __future__ import annotations

import logging
import sys
from contextlib import contextmanager
from pathlib import Path

RAIZ = "web_search"
FORMATO = "[SIMIT %(levelname)s] %(message)s"
NIVELES = ("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL")
OK = 25  # ETAPA 8: paso comprobado (entre INFO y WARNING); solo se emite tras verificar la operación
logging.addLevelName(OK, "OK")

logging.getLogger(RAIZ).addHandler(logging.NullHandler())

_NIVEL_ESTADO = {
    "CON_INFRACCIONES": logging.INFO, "SIN_INFRACCIONES": logging.INFO, "SOLO_ACUERDOS_PAGO": logging.INFO,
    "EXTRACCION_PARCIAL": logging.WARNING, "RESULTADO_DESCONOCIDO": logging.WARNING,
    "ENTRADA_INVALIDA": logging.WARNING, "ACCESO_RESTRINGIDO": logging.WARNING,
    "REQUIERE_INTERVENCION_HUMANA": logging.WARNING,
    "ERROR_NAVEGACION": logging.ERROR, "TIEMPO_AGOTADO": logging.ERROR, "ERROR_SITIO": logging.ERROR,
    "ERROR_MODAL": logging.ERROR, "ERROR_INTERNO": logging.CRITICAL,
}


def nivel_de_estado(estado: str) -> int:
    return _NIVEL_ESTADO.get(estado, logging.ERROR)


def _configurado() -> bool:
    """True si el logger del paquete o la raíz tienen algún destino real (no NullHandler)."""
    lg = logging.getLogger(RAIZ)
    while lg:
        if any(not isinstance(h, logging.NullHandler) for h in lg.handlers):
            return True
        if not lg.propagate:
            break
        lg = lg.parent
    return False


@contextmanager
def salida_desarrollo(activa: bool):
    """Modo desarrollo: muestra todos los mensajes (DEBUG) por stderr mientras dura la consulta."""
    if not activa or _configurado():
        yield
        return
    lg = logging.getLogger(RAIZ)
    h = logging.StreamHandler(sys.stderr)
    h.setFormatter(logging.Formatter(FORMATO))
    nivel_previo = lg.level
    lg.addHandler(h)
    lg.setLevel(logging.DEBUG)
    try:
        yield
    finally:
        lg.removeHandler(h)
        lg.setLevel(nivel_previo)


@contextmanager
def configurar(nivel: str = "WARNING", archivo: str | Path | None = None):
    """Destino temporal para el logger del paquete: stderr o el archivo que indique el usuario."""
    lg = logging.getLogger(RAIZ)
    h = logging.FileHandler(archivo, encoding="utf-8") if archivo else logging.StreamHandler(sys.stderr)
    h.setFormatter(logging.Formatter("%(asctime)s " + FORMATO if archivo else FORMATO))
    nivel_previo = lg.level
    lg.addHandler(h)
    lg.setLevel(getattr(logging, nivel.upper()))
    try:
        yield lg
    finally:
        lg.removeHandler(h)
        h.close()
        lg.setLevel(nivel_previo)
