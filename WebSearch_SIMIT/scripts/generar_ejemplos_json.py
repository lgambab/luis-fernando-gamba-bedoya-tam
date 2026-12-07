"""ETAPA 4 — Genera los ejemplos JSON SINTÉTICOS de examples/json/ ejecutando la consulta real del módulo
contra la página local simulada (tests/fixtures/simit_simulado.html) y un servidor HTTP local.
No consulta el SIMIT. Todos los ejemplos llevan fuente.origen = "pagina_local_prueba".

Uso: python scripts/generar_ejemplos_json.py   (sobrescribe examples/json/*.json)
"""
from __future__ import annotations

import http.server
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from web_search.estructura import exportar  # noqa: E402
from web_search.simit import consultar_simit  # noqa: E402

BASE = (ROOT / "tests" / "fixtures" / "simit_simulado.html").resolve().as_uri() + "?modal=ninguno"
DESTINO = ROOT / "examples" / "json"


class Bloqueo(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(403); self.end_headers(); self.wfile.write(b"bloqueado (sintetico)")

    def log_message(self, *a):
        pass


def main() -> int:
    DESTINO.mkdir(parents=True, exist_ok=True)
    srv = http.server.HTTPServer(("127.0.0.1", 0), Bloqueo)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    casos = [("con_infracciones", "MULTI01", BASE, 15_000), ("sin_infracciones", "SINREG1", BASE, 15_000),
             ("solo_acuerdos_pago", "ACUERD1", BASE, 15_000), ("extraccion_parcial", "PARCIA1", BASE, 15_000),
             ("resultado_desconocido", "VACIA01", BASE, 3_000), ("placa_invalida", "AB-12", BASE, 3_000),
             ("error_navegacion", "ABC123", "file:///ruta/inexistente/simit.html", 5_000),
             ("tiempo_agotado", "LENTO1", BASE, 3_000), ("intervencion_humana", "CAPTCHA1", BASE, 10_000),
             ("acceso_restringido", "ABC123", f"http://127.0.0.1:{srv.server_port}/", 5_000)]
    fallos = 0
    try:
        for nombre, valor, url, t in casos:
            d = consultar_simit(valor, headless=True, url=url, timeout_ms=t)
            ruta = exportar(d, DESTINO / f"{nombre}.json", sobrescribir=True)
            print(f"{ruta.name:28} {d['estado_consulta']}")
    except Exception as exc:  # noqa: BLE001
        print(f"FALLO: {exc}", file=sys.stderr)
        fallos = 1
    finally:
        srv.shutdown()
    return fallos


if __name__ == "__main__":
    sys.exit(main())
