"""ETAPA 3 — Identificación del estado de la respuesta del SIMIT.

`esperar_senal()` sondea la página (sin pausas fijas) hasta una señal explícita y, si hay
registros, hasta que el contenido deje de cambiar. Nunca devuelve "sin registros" por la
ausencia de una tabla, por una tabla vacía o por un fallo: exige el mensaje explícito del sitio
y que no haya filas de multas ni de acuerdos.
"""
from __future__ import annotations

import time

from playwright.sync_api import Error as PWError
from playwright.sync_api import TimeoutError as PWTimeout

from web_search import selectores as S

# Visibilidad real: con caja, sin display:none, sin visibility:hidden/collapse y opacidad > 0.
JS_VIS = """e => {
  if (!e) return false;
  if (e.checkVisibility) return e.checkVisibility({visibilityProperty: true, opacityProperty: true});
  const st = getComputedStyle(e);
  return st.display !== 'none' && st.visibility === 'visible' && Number(st.opacity) > 0 && e.getClientRects().length > 0;
}"""

# Devuelve null mientras no haya señal. Las filas se cuentan aunque estén ocultas por la paginación.
JS_SENAL = """([s]) => {
  const vis = """ + JS_VIS + """;
  const whc = document.querySelector(s.captcha);
  // ETAPA 8: #whcModal sin controles = validación automática del sitio; se sigue esperando (ver selectores.py).
  if (vis(whc) && [...whc.querySelectorAll(s.controles)].some(vis)) return {senal: 'captcha'};
  const err = document.querySelector(s.msgError);
  if (vis(err) && err.innerText.trim()) return {senal: 'error', texto: err.innerText.trim()};
  const toast = [...document.querySelectorAll('.toast, .swal2-popup, [role=alert]')].find(vis);
  if (toast && toast.innerText.trim()) return {senal: 'error', texto: toast.innerText.trim()};
  if (!location.hash.startsWith(s.ruta)) return null;
  const loader = document.querySelector(s.loader);
  if (loader && loader.classList.contains('active') && vis(loader)) return null;
  const multas = document.querySelectorAll(s.filasMultas).length;
  const acuerdos = document.querySelectorAll(s.filasAcuerdos).length;
  if (multas || acuerdos) return {senal: 'registros', multas, acuerdos};
  const h = [...document.querySelectorAll('h1,h2,h3,h4')].find(e => vis(e) && e.innerText.trim().startsWith(s.sinReg));
  if (h) return {senal: 'sin_registros', texto: h.innerText.trim()};
  const raiz = document.querySelector('#mainView') || document.body;
  if ([...raiz.querySelectorAll('table tbody tr')].some(tr => vis(tr) && !tr.closest('.modal')))
    return {senal: 'desconocido', texto: 'Tabla visible que no es la de multas ni la de acuerdos.'};
  return null;
}"""

JS_CONTEO = """([s]) => [document.querySelectorAll(s.filasMultas).length, document.querySelectorAll(s.filasAcuerdos).length,
  !!(document.querySelector(s.loader) || {classList: {contains: () => false}}).classList.contains('active')]"""

ARG = [{"captcha": S.MODAL_CAPTCHA, "controles": S.CONTROLES_CAPTCHA, "msgError": S.MENSAJE_ERROR_CAMPO, "ruta": S.RUTA_RESULTADOS,
        "loader": S.LOADER, "filasMultas": S.FILAS_MULTAS, "filasAcuerdos": S.FILAS_ACUERDOS,
        "sinReg": S.TEXTO_SIN_REGISTROS}]

SONDEO_MS = 250
ESTABLE_SONDEOS = 3           # conteo igual en 3 sondeos seguidos (~0,75 s) y sin loader activo
MAX_ESTABILIZACION_S = 10.0


def esperar_senal(pagina, timeout_ms: int, estabilizacion_ms: int = int(MAX_ESTABILIZACION_S * 1000)) -> dict:
    """{'senal': 'captcha'|'error'|'registros'|'sin_registros'|'desconocido'|'sin_senal', ...}

    'sin_senal' incluye 'en_resultados' (True si se llegó a la ruta de resultados).
    Con 'registros' añade 'estable' (False si el contenido siguió cambiando)."""
    try:
        senal = pagina.wait_for_function(JS_SENAL, arg=ARG, timeout=timeout_ms, polling=SONDEO_MS).json_value()
    except PWTimeout:
        try:  # la validación automática del sitio (#whcModal) nunca terminó: no se confunde con "sin resultado"
            validando = pagina.evaluate("s => (" + JS_VIS + ")(document.querySelector(s))", S.MODAL_CAPTCHA)
        except PWError:
            validando = False
        if validando:
            return {"senal": "captcha", "texto": "La validación de seguridad del sitio no terminó a tiempo."}
        return {"senal": "sin_senal", "en_resultados": S.RUTA_RESULTADOS in (pagina.url or "")}
    if senal["senal"] != "registros":
        return senal
    ultimo, iguales, fin = None, 0, time.monotonic() + estabilizacion_ms / 1000  # tiempo de extracción (ETAPA 5)
    while time.monotonic() < fin:
        conteo = pagina.evaluate(JS_CONTEO, ARG)
        iguales = iguales + 1 if conteo == ultimo and not conteo[2] else 0
        ultimo = conteo
        if iguales >= ESTABLE_SONDEOS - 1:
            senal.update(multas=conteo[0], acuerdos=conteo[1], estable=True)
            return senal
        pagina.wait_for_timeout(SONDEO_MS)  # intervalo de sondeo, no una espera de resultado
    senal.update(multas=ultimo[0], acuerdos=ultimo[1], estable=False)
    return senal
