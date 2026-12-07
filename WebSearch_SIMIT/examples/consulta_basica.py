"""Ejemplo de la ETAPA 2 (plan maestro): python examples/consulta_basica.py <PLACA_AUTORIZADA> [opciones]

Usa exactamente el mismo código que main.py. ABC123 es ilustrativa: no la consulte sin autorización.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from main import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
