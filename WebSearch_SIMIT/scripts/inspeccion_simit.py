"""ETAPA 1 — Inspección técnica de la página pública del SIMIT (sin consultar placas).

Uso (Ubuntu/WSL):  bash /mnt/c/WebSearch_SIMIT/scripts/inspeccion_etapa1.sh

Qué hace:
  1. Abre https://www.fcm.org.co/simit/#/home-public una sola vez con Chromium del proyecto.
  2. Registra la cadena de redirecciones, el estado HTTP y cabeceras relevantes.
  3. Guarda el DOM renderizado, una captura y el árbol de accesibilidad del formulario.
  4. Comprueba los selectores candidatos (conteo, visibilidad, atributos).
  5. Detecta mecanismos CAPTCHA declarados en la configuración y presentes en el DOM.
  6. Prueba SOLO la validación del lado del cliente con un valor sintético inválido
     ("AB", menor que minlength=4) y verifica que NO salga ninguna petición al backend
     de consulta. No se escribe ninguna placa ni documento real.
  7. Guarda el registro de red (solo método, URL sin query, tipo y estado; sin cookies ni cuerpos).

Todo queda en logs/etapa1/<fecha>/. No hay consultas masivas ni reintentos.
"""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import TimeoutError as PWTimeout
from playwright.sync_api import sync_playwright

URL = "https://www.fcm.org.co/simit/#/home-public"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "logs" / "etapa1" / datetime.now().strftime("%Y%m%d_%H%M%S")
BACKEND_CONSULTA = "estadocuenta/consulta"
VALOR_INVALIDO = "AB"  # sintético: no es placa ni documento (minlength=4)
HEADLESS = os.environ.get("ETAPA1_HEADLESS", "0") == "1"
# Consulta real ÚNICA, solo si el usuario la autoriza pasando la placa por variable de entorno.
PLACA = os.environ.get("ETAPA1_PLACA", "").strip().upper()
PLACA_MASC = (PLACA[:3] + "*" * (len(PLACA) - 3)) if PLACA else ""

SELECTORES = {
    "formulario": "#formGetEstadoCuenta",
    "campo_busqueda": "#txtBusqueda",
    "boton_consultar": "#consultar",
    "campo_por_rol": "role=textbox[name='Número de identificación o placa del vehículo']",
    "boton_por_rol": "role=button[name='Consultar estado de cuenta']",
    "modal_informativo": "#modalInformation",
    "cerrar_modal": "#modalInformation button.modal-info-close",
    "form_captcha_wehate": "form#wehatecaptchas",
    "modal_captcha_wehate": "#whcModal",
    "loader": ".loader, #loader, .loading",
}

JS_ELEMENTOS = """() => {
  const a = e => ({tag: e.tagName.toLowerCase(), id: e.id || null, name: e.getAttribute('name'),
    type: e.getAttribute('type'), placeholder: e.getAttribute('placeholder'),
    aria_label: e.getAttribute('aria-label'), clase: e.className || null,
    visible: !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length)});
  return {
    formularios: [...document.forms].map(f => ({id: f.id || null, role: f.getAttribute('role'),
        aria_label: f.getAttribute('aria-label'), novalidate: f.hasAttribute('novalidate')})),
    campos: [...document.querySelectorAll('input,select,textarea')].map(a),
    botones: [...document.querySelectorAll('button,[type=submit]')].map(e => ({...a(e), texto: e.innerText.trim().slice(0, 40)})),
    frameworks: {vue: typeof window.Vue !== 'undefined', jquery: typeof window.jQuery !== 'undefined',
                 angular_ng_version: document.querySelector('[ng-version]')?.getAttribute('ng-version') || null},
  };
}"""

JS_CAPTCHA = """() => {
  const c = window.$CONFIG || {};
  const pick = k => c[k] ? {enabled: c[k].enabled ?? null, api: c[k].api ?? null, difficulty: c[k].difficulty ?? null} : null;
  return {
    config: {reCaptcha_web: c.reCaptchaConfig?.web?.enabled ?? null, weHateCaptcha: pick('weHateCaptchaConfig'),
             mosparo: pick('mosparoCaptchaConfig'), turnstile: pick('cloudflareTurnstileCaptchaConfig')},
    backend: {contexto: window.$ContextoBackend || null,
              estado_cuenta: c.contexto_servicios?.estadoCuentaSimitContextoBackend || null},
    scripts_captcha: performance.getEntriesByType('resource').map(e => e.name)
        .filter(n => /captcha|wehate|mosparo|turnstile|recaptcha/i.test(n)),
    dom_captcha: [...document.querySelectorAll('[id*=captcha i],[class*=captcha i],#whcModal,form#wehatecaptchas,iframe[src*=captcha i]')]
        .map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')),
  };
}"""


def guardar(nombre: str, datos) -> None:
    ruta = OUT / nombre
    if isinstance(datos, (dict, list)):
        ruta.write_text(json.dumps(datos, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        ruta.write_text(str(datos), encoding="utf-8")
    print(f"  guardado: {ruta.relative_to(ROOT)}")


JS_ESTRUCTURA = """(placa) => {
  const m = t => placa ? t.split(placa).join('[PLACA]') : t;
  const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const raiz = document.querySelector('#mainView') || document.body;
  return {
    hash: location.hash.split('?')[0],
    encabezados: [...raiz.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(vis).map(e => ({tag: e.tagName.toLowerCase(), id: e.id || null, clase: e.className || null, texto: m(e.innerText.trim()).slice(0, 80)})).slice(0, 40),
    tablas: [...raiz.querySelectorAll('table')].filter(vis).map(t => ({id: t.id || null, clase: t.className || null, columnas: [...t.querySelectorAll('thead th')].map(th => th.innerText.trim()), filas: t.querySelectorAll('tbody tr').length})),
    ids_visibles: [...raiz.querySelectorAll('[id]')].filter(vis).map(e => e.tagName.toLowerCase() + '#' + e.id).slice(0, 150),
    mensajes: [...document.querySelectorAll('.toast, .alert, .swal2-popup, [role=alert], .modal.show .modal-body')].filter(vis).map(e => m(e.innerText.trim()).slice(0, 200)).slice(0, 10),
    botones: [...raiz.querySelectorAll('button, a.btn')].filter(vis).map(e => ({id: e.id || null, texto: e.innerText.trim().slice(0, 40)})).filter(b => b.id || b.texto).slice(0, 40),
    whc_modal_visible: vis(document.querySelector('#whcModal') || document.createElement('i')),
    whc_desafios_en_cache: (JSON.parse(sessionStorage.getItem('whcQuestions') || '{"questions":[]}').questions || []).length,
  };
}"""


def consulta_autorizada(pagina, red, resumen) -> None:
    """Una sola consulta real con la placa autorizada por el usuario. Sin reintentos."""
    print(f"[6] Consulta real ÚNICA autorizada (placa {PLACA_MASC})")
    info: dict = {"placa": PLACA_MASC}
    info["antes"] = pagina.evaluate(JS_ESTRUCTURA, PLACA)
    antes = len(red)
    pagina.locator(SELECTORES["campo_busqueda"]).fill(PLACA)
    t0 = time.monotonic()
    try:
        with pagina.expect_response(lambda r: BACKEND_CONSULTA in r.url and r.request.method == "POST",
                                    timeout=90_000) as rinfo:
            pagina.locator(SELECTORES["boton_consultar"]).click()
        r = rinfo.value
        info["respuesta_backend"] = {"estado": r.status, "segundos": round(time.monotonic() - t0, 2),
                                     "content_type": r.headers.get("content-type")}
    except PWTimeout:
        info["respuesta_backend"] = "sin petición al backend en 90 s"
    pagina.wait_for_timeout(5_000)
    try:
        pagina.wait_for_load_state("networkidle", timeout=20_000)
    except PWTimeout:
        pass
    info["despues"] = pagina.evaluate(JS_ESTRUCTURA, PLACA)
    info["peticiones_nuevas"] = [x for x in red[antes:] if x["tipo"] in ("xhr", "fetch", "document")]
    pagina.screenshot(path=str(OUT / "04_resultado_consulta.png"), full_page=True)
    # El DOM del resultado puede contener datos personales: queda solo en logs/ (excluido de Git).
    guardar("dom_resultado_SENSIBLE.html", pagina.content().replace(PLACA, "[PLACA]"))
    resumen["consulta_real"] = info


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    resumen: dict = {"url": URL, "inicio": datetime.now().isoformat(timespec="seconds"), "headless": HEADLESS}
    red: list[dict] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch(headless=HEADLESS)
        try:
            contexto = navegador.new_context(locale="es-CO", viewport={"width": 1366, "height": 900})
            pagina = contexto.new_page()

            def al_responder(r):
                u = urlsplit(r.url)
                red.append({"t": round(time.monotonic(), 3), "metodo": r.request.method,
                            "url": f"{u.scheme}://{u.netloc}{u.path}", "tipo": r.request.resource_type,
                            "estado": r.status})
            pagina.on("response", al_responder)

            print("[1] Navegación")
            t0 = time.monotonic()
            resp = pagina.goto(URL, wait_until="domcontentloaded", timeout=60_000)
            cadena, req = [], resp.request
            while req.redirected_from:
                req = req.redirected_from
                cadena.insert(0, req.url)
            try:
                pagina.wait_for_load_state("networkidle", timeout=30_000)
            except PWTimeout:
                resumen["networkidle"] = "no alcanzado en 30 s (hay tráfico continuo)"
            pagina.wait_for_selector(SELECTORES["campo_busqueda"], state="attached", timeout=30_000)
            resumen["navegacion"] = {
                "estado_http": resp.status, "url_final": pagina.url, "redirecciones_previas": cadena,
                "titulo": pagina.title(), "segundos_hasta_campo": round(time.monotonic() - t0, 2),
                "cabeceras": {k: v for k, v in resp.headers.items() if k.lower() in {
                    "server", "content-type", "x-frame-options", "content-security-policy",
                    "strict-transport-security", "cf-ray", "x-powered-by"}},
            }
            # El formulario se monta por JavaScript: comparar HTML inicial vs DOM renderizado.
            html_inicial = resp.text()
            resumen["carga_dinamica"] = {"txtBusqueda_en_html_inicial": "txtBusqueda" in html_inicial,
                                         "bytes_html_inicial": len(html_inicial)}
            guardar("html_inicial.html", html_inicial)

            print("[2] DOM y captura inicial")
            pagina.screenshot(path=str(OUT / "01_carga_inicial.png"), full_page=False)
            guardar("dom_renderizado.html", pagina.content())
            guardar("elementos.json", pagina.evaluate(JS_ELEMENTOS))

            print("[3] Selectores")
            sel = {}
            for nombre, s in SELECTORES.items():
                loc = pagina.locator(s)
                n = loc.count()
                sel[nombre] = {"selector": s, "coincidencias": n,
                               "visible": loc.first.is_visible() if n else False}
            resumen["selectores_antes_de_cerrar_modal"] = sel

            if sel["cerrar_modal"]["visible"]:
                pagina.locator(SELECTORES["cerrar_modal"]).click()
                pagina.wait_for_timeout(1_000)
                resumen["modal_informativo"] = "visible al cargar; cerrado con .modal-info-close"
            else:
                resumen["modal_informativo"] = "no visible al cargar"
            pagina.screenshot(path=str(OUT / "02_sin_modal.png"))

            try:
                guardar("aria_formulario.yml", pagina.locator(SELECTORES["formulario"]).aria_snapshot())
            except Exception as exc:  # aria_snapshot puede no estar disponible en todos los casos
                resumen["aria_snapshot_error"] = str(exc)

            print("[4] CAPTCHA y configuración")
            resumen["captcha"] = pagina.evaluate(JS_CAPTCHA)

            print("[5] Validación del cliente con valor sintético inválido (sin consulta)")
            antes = len([r for r in red if BACKEND_CONSULTA in r["url"]])
            campo = pagina.locator(SELECTORES["campo_busqueda"])
            campo.fill(VALOR_INVALIDO)
            pagina.locator(SELECTORES["boton_consultar"]).click()
            pagina.wait_for_timeout(3_000)
            despues = len([r for r in red if BACKEND_CONSULTA in r["url"]])
            pagina.screenshot(path=str(OUT / "03_validacion_invalida.png"))
            mensajes = pagina.evaluate("""() => [...document.querySelectorAll(
                '.toast, .toast-message, .alert, label.error, .invalid-feedback, .swal2-popup, [role=alert]')]
                .filter(e => e.offsetParent).map(e => e.innerText.trim()).filter(Boolean).slice(0, 10)""")
            resumen["validacion_cliente"] = {
                "valor": VALOR_INVALIDO, "peticiones_consulta_enviadas": despues - antes,
                "mensajes_visibles": mensajes, "url_tras_clic": pagina.url,
                "captcha_tras_clic": pagina.evaluate(JS_CAPTCHA)["dom_captcha"],
            }
            campo.fill("")

            if PLACA:
                consulta_autorizada(pagina, red, resumen)
        except Exception as exc:
            resumen["error"] = f"{type(exc).__name__}: {exc}"[:800]
            print("ERROR:", resumen["error"])
            try:
                pagina.screenshot(path=str(OUT / "99_error.png"))
            except Exception:
                pass
        finally:
            navegador.close()

    resumen["fin"] = datetime.now().isoformat(timespec="seconds")
    resumen["peticiones_totales"] = len(red)
    resumen["dominios"] = sorted({urlsplit(r["url"]).netloc for r in red})
    guardar("red.json", red)
    guardar("resumen.json", resumen)
    print(f"FIN inspección — error={'sí' if 'error' in resumen else 'no'} — consulta real={'sí' if PLACA else 'no'} — {OUT.relative_to(ROOT)}")
    return 1 if "error" in resumen else 0


if __name__ == "__main__":
    sys.exit(main())
