"""Compara `pip freeze` del .venv con requirements-lock.txt normalizando nombres (PEP 503).

Uso: .venv/bin/python scripts/comparar_lock.py
Salida: LOCK_COINCIDE (exit 0) o las diferencias (exit 1).
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

LOCK = Path(__file__).resolve().parent.parent / "requirements-lock.txt"


def normalizar(lineas: list[str]) -> dict[str, str]:
    paquetes: dict[str, str] = {}
    for linea in lineas:
        linea = linea.split("#", 1)[0].strip()
        if not linea or "==" not in linea:
            continue
        nombre, version = linea.split("==", 1)
        paquetes[re.sub(r"[-_.]+", "-", nombre).lower()] = version.strip()
    return paquetes


instalado = normalizar(subprocess.run([sys.executable, "-m", "pip", "freeze"],
                                      capture_output=True, text=True, check=True).stdout.splitlines())
bloqueado = normalizar(LOCK.read_text(encoding="utf-8").splitlines())
difs = [f"{n}: instalado={instalado.get(n, '-')} lock={bloqueado.get(n, '-')}"
        for n in sorted(instalado.keys() | bloqueado.keys()) if instalado.get(n) != bloqueado.get(n)]
print("\n".join(difs) if difs else "LOCK_COINCIDE")
sys.exit(1 if difs else 0)
