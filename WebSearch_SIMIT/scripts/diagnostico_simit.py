"""ETAPA 8 — Diagnóstico de ACCESO al SIMIT real, SIN consultar ninguna placa.

Abre la portada oficial con el mismo Chromium y los mismos selectores que el módulo y comprueba, paso a paso:
carga y código HTTP, URL final, aparición del formulario, ventanas informativas (y su cierre con el botón
del propio sitio) y presencia del CAPTCHA. NUNCA escribe una placa ni pulsa "Consultar": no hace consultas.

    source scripts/activar_entorno.sh
    python scripts/diagnostico_simit.py            # visible (WSLg)
    python scripts/diagnostico_simit.py --headless # invisible

Deja un resumen en stdout, el detalle en logs/diagnostico_simit_<fecha>.log y una captura de la portada
(sin datos personales) en logs/evidencia/. Una sola carga de página: no la repita en bucle.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import sys
import time
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from web_search import selectores as S  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--headless", action="store_true")
    ap.add_argument("--url", default=S.URL_SIMIT, help=argparse.SUPPRESS)  # solo para probar el script en local
    ap.add_argument("--espera", type=int, default=25, help="segundos observando ventanas tras el formulario (25)")
    args = ap.parse_args()
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    (RAIZ / "logs" / "evidencia").mkdir(parents=True, exist_ok=True)
    log_path = RAIZ / "logs" / f"diagnostico_simit_{ts}.log"
    t0 = time.monotonic()
    pasos: list[dict] = []

    def paso(nombre: str, ok: bool | None, detalle: str = "") -> None:
        marca = {True: "OK", False: "FALLO", None: "INFO"}[ok]
        linea = f"[{marca}] [{time.monotonic() - t0:5.1f}s] {nombre}" + (f": {detalle}" if detalle else "")
        print(linea, file=sys.stderr, flush=True)
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(linea + "\n")
        pasos.append({"paso": nombre, "ok": ok, "detalle": detalle, "t_s": round(time.monotonic() - t0, 1)})

    paso("entorno", None, f"Python {platform.python_version()}, DISPLAY={os.environ.get('DISPLAY', '')!r}, "
                          f"WAYLAND_DISPLAY={os.environ.get('WAYLAND_DISPLAY', '')!r}, "
                          f"PLAYWRIGHT_BROWSERS_PATH={os.environ.get('PLAYWRIGHT_BROWSERS_PATH', '(sin definir)')}")
    try:
        import tkinter
        paso("tkinter", True, f"Tk {tkinter.TkVersion}")
    except Exception as exc:  # noqa: BLE001
        paso("tkinter", False, f"{type(exc).__name__}: {exc} (necesario solo para gui.py)")

    from playwright.sync_api import Error as PWError, sync_playwright
    resumen = {"url_pedida": args.url, "headless": args.headless, "formulario": False, "captcha_visible": None,
               "ventanas_cerradas": 0, "consulta_enviada": False}
    with sync_playwright() as p:
        try:
            nav = p.chromium.launch(headless=args.headless, slow_mo=0 if args.headless else 300)
        except PWError as exc:
            paso("iniciar Chromium", False, str(exc).splitlines()[0][:300])
            print(json.dumps({**resumen, "pasos": pasos}, ensure_ascii=False, indent=2))
            return 1
        paso("iniciar Chromium", True, f"{p.chromium.name} {nav.version}, headless={args.headless}")
        try:
            pg = nav.new_context(locale="es-CO", viewport={"width": 1366, "height": 900}).new_page()
            redirecciones = []
            pg.on("framenavigated", lambda fr: redirecciones.append(fr.url) if fr == pg.main_frame else None)
            try:
                r = pg.goto(args.url, wait_until="domcontentloaded", timeout=60_000)
                resumen.update(http=r.status if r else None, url_final=pg.url)
                paso("entrar al SIMIT", bool(r and r.status < 400), f"HTTP {r.status if r else '?'}; URL final {pg.url}")
            except PWError as exc:
                paso("entrar al SIMIT", False, str(exc).splitlines()[0][:300])
                return 1
            try:
                pg.locator(S.CAMPO_BUSQUEDA).wait_for(state="visible", timeout=60_000)
                resumen["formulario"] = True
                paso("formulario de placa (#txtBusqueda) visible", True)
            except PWError as exc:
                paso("formulario de placa (#txtBusqueda) visible", False, str(exc).splitlines()[0][:200])
            fin = time.monotonic() + args.espera
            paso("vigilando ventanas informativas y CAPTCHA", None, f"{args.espera} s, sin escribir ninguna placa")
            while time.monotonic() < fin:
                if pg.locator(S.MODAL_CAPTCHA).filter(visible=True).count():
                    resumen["captcha_visible"] = True
                    paso("CAPTCHA visible", None, "requiere intervención humana; no se toca")
                    break
                modal = pg.locator(S.MODALES_INFORMATIVOS).filter(visible=True).first
                if modal.count():
                    ident = modal.get_attribute("id") or "(sin id)"
                    for sel in S.BOTONES_CIERRE_MODAL:
                        b = modal.locator(sel).filter(visible=True).first
                        if b.count():
                            b.click(timeout=10_000)
                            try:
                                pg.locator(f"#{ident}").filter(visible=True).first.wait_for(state="hidden", timeout=10_000)
                                resumen["ventanas_cerradas"] += 1
                                paso(f"ventana informativa #{ident}", True, f"cerrada con '{sel}'")
                            except PWError:
                                paso(f"ventana informativa #{ident}", False, f"sigue visible tras '{sel}'")
                            break
                    else:
                        paso(f"ventana informativa #{ident}", False, "sin botón de cierre reconocible")
                        break
                pg.wait_for_timeout(500)
            if resumen["captcha_visible"] is None:
                resumen["captcha_visible"] = False
            resumen["boton_consultar_visible"] = pg.locator(S.BOTON_CONSULTAR).filter(visible=True).count() > 0
            paso("botón Consultar (#consultar) visible", resumen["boton_consultar_visible"], "no se pulsa")
            captura = RAIZ / "logs" / "evidencia" / f"diagnostico_portada_{ts}.png"
            pg.screenshot(path=str(captura))
            paso("captura de la portada", True, str(captura.relative_to(RAIZ)))
            resumen["redirecciones"] = redirecciones[:10]
        finally:
            nav.close()
            paso("navegador cerrado", True)
    listo = resumen["formulario"] and resumen.get("boton_consultar_visible") and not resumen["captcha_visible"]
    resumen["conclusion"] = ("ACCESO_OK: la portada carga y el formulario está listo (no se hizo ninguna consulta)"
                             if listo else "ACCESO_CON_PROBLEMAS: ver los pasos con FALLO")
    print(json.dumps({**resumen, "log": str(log_path.relative_to(RAIZ)), "pasos": pasos}, ensure_ascii=False, indent=2))
    return 0 if listo else 1


if __name__ == "__main__":
    sys.exit(main())
