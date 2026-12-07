"""Consulta en el SIMIT con Playwright (ETAPAS 2 a 5).

API para otros programas (sin lectura de teclado ni menús; importar no abre el navegador):
    from web_search.simit import consultar_simit      # dict del contrato JSON (recomendada)
    from web_search import consultar_simit            # ResultadoConsulta (compatibilidad)

Un único flujo para los dos modos; el modo solo cambia parámetros (`ModoEjecucion`).
La espera "hasta Enter" es responsabilidad de la terminal (main.py) mediante el callback
`al_mostrar_resultado`; esta función nunca lee del teclado.
Responsabilidades: este módulo navega y consulta; `estado` identifica la respuesta;
`extraccion` interpreta la página; `estructura` arma el contrato JSON; `presentacion` y main.py
muestran en terminal; `registro` configura el logging; `repeticiones` evita consultas repetidas.
ETAPA 5: validación de entrada con causa, clasificación de errores de red, HTTP y redirecciones,
tiempos por fase con límite global, reintento seguro de la carga, logging y cierre ordenado.
"""
from __future__ import annotations

import logging
import signal
import threading
import time
from dataclasses import asdict, dataclass, field, replace
from datetime import datetime
from typing import Callable
from urllib.parse import urlsplit

from playwright.sync_api import Error as PWError
from playwright.sync_api import Page
from playwright.sync_api import TimeoutError as PWTimeout
from playwright.sync_api import sync_playwright

from web_search import registro
from web_search import selectores as S
from web_search.estado import esperar_senal
from web_search.extraccion import extraer
from web_search.validacion import PATRON_ENTRADA, enmascarar, normalizar, placa_valida, validar_entrada  # noqa: F401

LOG = logging.getLogger("web_search.consulta")

SLOW_MO_VISIBLE = 500                               # pausa de depuración visual (no es un tiempo de espera)
MAX_CIERRES_MODAL = 5  # una ventana que reaparece más veces se considera bloqueante
ESPERA_VALIDACION_MS = 30_000  # ETAPA 8: espera a que el sitio termine su validación automática (#whcModal sin controles)

# Estados (contrato de la ETAPA 4: web_search/estructura.py y docs/estructura_json.md)
CON_INFRACCIONES = "CON_INFRACCIONES"                # consulta satisfactoria con registros extraídos
SIN_INFRACCIONES = "SIN_INFRACCIONES"                # solo con el mensaje explícito del sitio y 0 filas
EXTRACCION_PARCIAL = "EXTRACCION_PARCIAL"            # hay registros pero faltan datos esenciales (número, tipo, código) o no cuadran
SOLO_ACUERDOS_PAGO = "SOLO_ACUERDOS_PAGO"            # consulta satisfactoria: sin comparendos ni multas, con acuerdos de pago
RESULTADO_DESCONOCIDO = "RESULTADO_DESCONOCIDO"      # página de resultados sin señal reconocible
ERROR_NAVEGACION = "ERROR_NAVEGACION"
TIEMPO_AGOTADO = "TIEMPO_AGOTADO"
ACCESO_RESTRINGIDO = "ACCESO_RESTRINGIDO"            # HTTP 401/403/429
REQUIERE_INTERVENCION = "REQUIERE_INTERVENCION_HUMANA"
ERROR_SITIO = "ERROR_SITIO"
ERROR_MODAL = "ERROR_MODAL"
ENTRADA_INVALIDA = "ENTRADA_INVALIDA"              # placa inválida (se conserva el nombre por compatibilidad)
PLACA_INVALIDA = ENTRADA_INVALIDA
ERROR_INTERNO = "ERROR_INTERNO"                      # ETAPA 5: excepción no prevista; nunca "sin infracciones"
EXITOSOS = (CON_INFRACCIONES, SIN_INFRACCIONES, SOLO_ACUERDOS_PAGO)
HTTP_RESTRINGIDO = (401, 403, 429)
# Nombres de la ETAPA 2 (compatibilidad)
SIN_REGISTROS, CON_REGISTROS = SIN_INFRACCIONES, CON_INFRACCIONES
RESULTADO_NO_VERIFICADO, ERROR_NAVEGADOR = RESULTADO_DESCONOCIDO, ERROR_NAVEGACION

# Causas técnicas (error.causa). Se toman del código de error de Chromium; si no hay uno reconocible,
# la causa es "indeterminada" (no se inventa un diagnóstico).
CAUSAS_RED = (
    ("ERR_INTERNET_DISCONNECTED", "sin_conexion"),
    ("ERR_NAME_NOT_RESOLVED", "dns"), ("ERR_NAME_RESOLUTION_FAILED", "dns"),
    ("ERR_CERT_", "tls"), ("ERR_SSL_", "tls"), ("ERR_BAD_SSL_CLIENT_AUTH_CERT", "tls"),
    ("ERR_CONNECTION_REFUSED", "conexion_rechazada"),
    ("ERR_CONNECTION_RESET", "conexion_reiniciada"), ("ERR_CONNECTION_CLOSED", "conexion_reiniciada"),
    ("ERR_EMPTY_RESPONSE", "conexion_reiniciada"),
    ("ERR_CONNECTION_TIMED_OUT", "conexion_agotada"), ("ERR_TIMED_OUT", "conexion_agotada"),
    ("ERR_ADDRESS_UNREACHABLE", "red_inalcanzable"), ("ERR_NETWORK_CHANGED", "red_cambiada"),
    ("ERR_TOO_MANY_REDIRECTS", "redireccion_inesperada"),
    ("ERR_FILE_NOT_FOUND", "recurso_no_encontrado"),
    ("has been closed", "navegador_cerrado"), ("Target closed", "navegador_cerrado"),
    ("Browser closed", "navegador_cerrado"), ("crashed", "navegador_cerrado"),
)
# Solo estas causas se reintentan, y solo durante la carga (antes de escribir la placa).
CAUSAS_TEMPORALES = frozenset({"conexion_reiniciada", "conexion_agotada", "red_cambiada", "http_502", "http_503",
                               "http_504", "tiempo_navegacion", "tiempo_formulario"})


def clasificar_causa(mensaje: str | None) -> str:
    texto = mensaje or ""
    for marca, causa in CAUSAS_RED:
        if marca in texto:
            return causa
    return "indeterminada"


class ModalNoCerrable(Exception):
    """Una ventana informativa no tiene control de cierre utilizable o no desaparece."""


class LimiteGlobal(Exception):
    """Se agotó la duración máxima de la consulta."""


@dataclass(frozen=True)
class Tiempos:
    """Tiempos máximos por fase (ms). Justificación en docs/manejo_errores.md §4."""
    navegacion_ms: int = 60_000    # carga inicial de la página (goto)
    formulario_ms: int = 60_000    # campo de búsqueda visible; también acciones (fill/click)
    modal_ms: int = 10_000         # cierre de una ventana informativa
    resultado_ms: int = 60_000     # señal de resultado (incluye el CAPTCHA de prueba de trabajo)
    extraccion_ms: int = 10_000    # estabilización del contenido antes de extraer
    global_ms: int = 150_000       # duración total de la consulta (incluye reintentos)

    @classmethod
    def desde_timeout(cls, timeout_ms: int) -> "Tiempos":
        """Compatibilidad con `timeout_ms` (ETAPAS 2 a 4): un solo valor para navegación, formulario y resultado."""
        return cls(navegacion_ms=timeout_ms, formulario_ms=timeout_ms, resultado_ms=timeout_ms,
                   global_ms=2 * timeout_ms + 30_000)


@dataclass(frozen=True)
class ModoEjecucion:
    headless: bool = False
    slow_mo: int = SLOW_MO_VISIBLE
    verbose: bool = True
    timeout_ms: int = 60_000
    url: str = S.URL_SIMIT
    tiempos: Tiempos | None = None   # None: Tiempos.desde_timeout(timeout_ms)
    reintentos: int = 1              # reintentos de la CARGA ante causas temporales (0 = ninguno)
    pausa_reintento_ms: int = 2_000  # pausa antes del reintento n: n × pausa

    @classmethod
    def visible(cls, **kw) -> "ModoEjecucion":
        return cls(**{"headless": False, "slow_mo": SLOW_MO_VISIBLE, "verbose": True, **kw})

    @classmethod
    def headless_(cls, **kw) -> "ModoEjecucion":
        return cls(**{"headless": True, "slow_mo": 0, "verbose": False, **kw})

    desarrollo = visible
    produccion = headless_


@dataclass
class ResultadoConsulta:
    estado: str
    placa: str                       # enmascarada
    mensaje: str = ""
    etapa: str = ""                  # última etapa alcanzada o etapa del error
    modales_cerrados: int = 0
    url_final: str | None = None
    http_backend: int | None = None
    duracion_s: float = 0.0
    registros: list[dict] = field(default_factory=list)   # comparendos y multas (ETAPA 3)
    acuerdos: list[dict] = field(default_factory=list)    # acuerdos de pago
    resumen: dict | None = None                           # contadores del sitio, si existen
    advertencias: list[str] = field(default_factory=list)
    fecha: str = field(default_factory=lambda: datetime.now().astimezone().isoformat(timespec="seconds"))
    causa: str | None = None         # ETAPA 5: causa técnica (catálogo en docs/manejo_errores.md)
    reintentos: int = 0              # ETAPA 5: reintentos de carga realizados
    http_pagina: int | None = None   # ETAPA 5: código HTTP de la página cargada

    def a_dict(self) -> dict:
        return asdict(self)


def problema_de_modo(modo) -> str | None:
    """Comprueba tipos y rangos de la configuración; None si es válida."""
    if not isinstance(modo, ModoEjecucion):
        return f"modo debe ser ModoEjecucion, no {type(modo).__name__}."
    entero = lambda x: isinstance(x, int) and not isinstance(x, bool)  # noqa: E731
    reglas = [("headless", isinstance(modo.headless, bool)), ("verbose", isinstance(modo.verbose, bool)),
              ("slow_mo", entero(modo.slow_mo) and modo.slow_mo >= 0),
              ("timeout_ms", entero(modo.timeout_ms) and modo.timeout_ms > 0),
              ("url", isinstance(modo.url, str) and bool(modo.url.strip())),
              ("reintentos", entero(modo.reintentos) and modo.reintentos >= 0),
              ("pausa_reintento_ms", entero(modo.pausa_reintento_ms) and modo.pausa_reintento_ms >= 0),
              ("tiempos", modo.tiempos is None or (isinstance(modo.tiempos, Tiempos) and all(
                  entero(v) and v > 0 for v in asdict(modo.tiempos).values())))]
    malos = [nombre for nombre, ok in reglas if not ok]
    return f"configuración inválida en: {', '.join(malos)}." if malos else None


def _origen(url: str | None) -> tuple[str, str]:
    p = urlsplit(url or "")
    return p.scheme, p.netloc


# ------------------------------------------------------------------ consulta
def consultar_simit(placa, modo: ModoEjecucion | None = None, *,
                    headless: bool | None = None, slow_mo: int | None = None,
                    timeout_ms: int | None = None, verbose: bool | None = None, url: str | None = None,
                    tiempos: Tiempos | None = None, reintentos: int | None = None,
                    al_mostrar_resultado: Callable[[Page, "ResultadoConsulta"], None] | None = None
                    ) -> ResultadoConsulta:
    """Ejecuta UNA consulta y devuelve el resultado. Nunca lanza excepciones (salvo KeyboardInterrupt,
    tras cerrar los recursos): las convierte en un estado de error. Solo reintenta la carga inicial."""
    if modo is None:
        modo = ModoEjecucion.headless_() if headless else ModoEjecucion.visible()
    if isinstance(modo, ModoEjecucion):
        modo = replace(modo, **{k: v for k, v in dict(headless=headless, slow_mo=slow_mo, timeout_ms=timeout_ms,
                                                       verbose=verbose, url=url, tiempos=tiempos,
                                                       reintentos=reintentos).items() if v is not None})
        problema_modo = problema_de_modo(modo)
    else:  # error controlado: no se abre el navegador
        problema_modo = f"modo debe ser ModoEjecucion, no {type(modo).__name__}."
        modo = ModoEjecucion.headless_()
    t = Tiempos() if problema_modo else (modo.tiempos or Tiempos.desde_timeout(modo.timeout_ms))
    normalizada, causa_entrada, mensaje_entrada = validar_entrada(placa)
    masc = enmascarar(normalizada if normalizada else placa)
    t0 = time.monotonic()
    limite = t0 + t.global_ms / 1000
    ctx: dict = {"etapa": "validacion", "modales": 0, "reintentos": 0}
    http_backend: list[int] = []
    http_pagina: list[int] = []

    def seguro(texto: str) -> str:
        return texto.replace(normalizada, masc) if normalizada and texto else (texto or "")

    def log(msg: str, nivel: int = logging.DEBUG) -> None:
        LOG.log(nivel, "[%5.1fs] %s", time.monotonic() - t0, seguro(msg))

    def etapa(nombre: str, msg: str) -> None:
        ctx["etapa"] = nombre
        log(f"{nombre}: {msg}", logging.INFO)  # ETAPA 8: los pasos se ven en la terminal (INFO)

    def plazo(ms: int) -> int:
        """Tiempo disponible para una fase sin superar el límite global."""
        resto = int((limite - time.monotonic()) * 1000)
        if resto <= 0:
            raise LimiteGlobal()
        return max(1, min(ms, resto))

    def fin(estado: str, mensaje: str = "", url_final: str | None = None, extraccion=None,
            advertencias: list[str] | None = None, causa: str | None = None) -> ResultadoConsulta:
        r = ResultadoConsulta(estado=estado, placa=masc, mensaje=seguro(mensaje), etapa=ctx["etapa"],
                              modales_cerrados=ctx["modales"], url_final=url_final,
                              http_backend=http_backend[-1] if http_backend else None,
                              duracion_s=round(time.monotonic() - t0, 2), advertencias=list(advertencias or []),
                              causa=None if estado in EXITOSOS else (causa or "indeterminada"),
                              reintentos=ctx["reintentos"], http_pagina=http_pagina[-1] if http_pagina else None)
        if extraccion is not None:
            for reg in extraccion.registros:
                d = asdict(reg)
                if d["placa"]:
                    d["placa"] = masc if normalizada and d["placa"].upper() == normalizada else enmascarar(d["placa"])
                r.registros.append(d)
            r.acuerdos = [asdict(a) for a in extraccion.acuerdos]
            r.resumen = extraccion.resumen
            r.advertencias += extraccion.advertencias
        nivel = registro.nivel_de_estado(estado)
        log(f"fin: {estado}" + (f" (causa: {r.causa})" if r.causa else "") + f", etapa '{r.etapa}', "
            f"{r.duracion_s:.1f} s, reintentos {r.reintentos}" + (f" — {r.mensaje}" if r.mensaje else ""), nivel)
        return r

    with registro.salida_desarrollo(modo.verbose):
        log(f"inicio: consulta de {masc} (headless={modo.headless}, slow_mo={modo.slow_mo} ms)", logging.INFO)
        if problema_modo:
            return fin(ERROR_INTERNO, problema_modo, causa="modo_invalido")
        if causa_entrada:
            return fin(ENTRADA_INVALIDA, mensaje_entrada, causa=causa_entrada)
        return _ejecutar(normalizada, masc, modo, t, ctx, http_backend, http_pagina, log, etapa, plazo, fin,
                         al_mostrar_resultado)


def _ejecutar(placa, masc, modo, t, ctx, http_backend, http_pagina, log, etapa, plazo, fin, al_mostrar_resultado):
    pw = navegador = contexto = pagina = None

    def url_actual():
        try:
            return pagina.url if pagina and not pagina.is_closed() else None
        except PWError:
            return None

    try:
        etapa("apertura", f"Iniciando Chromium ({'invisible' if modo.headless else 'visible'}, slow_mo {modo.slow_mo} ms)")
        pw = _iniciar_playwright()
        # handle_sigint=False: el proceso auxiliar de Playwright no reacciona a Ctrl+C; la interrupción la
        # gestiona Python (KeyboardInterrupt → finally), que cierra el navegador en orden.
        navegador = pw.chromium.launch(headless=modo.headless, slow_mo=modo.slow_mo, handle_sigint=False)
        navegador.on("disconnected", lambda *_: ctx.setdefault("caida", "navegador desconectado"))
        contexto = navegador.new_context(locale="es-CO", viewport={"width": 1366, "height": 900})
        pagina = contexto.new_page()
        pagina.set_default_timeout(t.formulario_ms)
        pagina.on("crash", lambda *_: ctx.setdefault("caida", "la página se bloqueó (crash)"))
        pagina.on("response", lambda r: http_backend.append(r.status)
                  if S.URL_BACKEND_CONSULTA in r.url and r.request.method == "POST" else None)

        fuente = "al SIMIT (portal oficial)" if _origen(modo.url) == _origen(S.URL_SIMIT) else \
            "a la página local de prueba (SIMULADA, no es el SIMIT)"
        modal_visible = pagina.locator(S.MODALES_INFORMATIVOS).filter(visible=True).first

        def cerrar_modal_informativo() -> None:
            """Cierra la ventana informativa VISIBLE con su propio botón y verifica que desaparezca."""
            if ctx["modales"] >= MAX_CIERRES_MODAL:
                raise ModalNoCerrable(f"la ventana informativa reaparece tras {MAX_CIERRES_MODAL} cierres")
            ident = modal_visible.get_attribute("id") or "(sin id)"
            for sel in S.BOTONES_CIERRE_MODAL:
                boton = modal_visible.locator(sel).filter(visible=True).first
                if boton.count():
                    log(f"ventana informativa #{ident} detectada; cerrando con '{sel}'", logging.INFO)
                    misma = pagina.locator(f"#{ident}" if ident != "(sin id)" else S.MODALES_INFORMATIVOS).filter(visible=True)
                    try:
                        boton.click(timeout=plazo(t.modal_ms))
                        misma.first.wait_for(state="hidden", timeout=plazo(t.modal_ms))
                    except PWTimeout:
                        if misma.count():
                            raise ModalNoCerrable(f"la ventana #{ident} sigue visible tras pulsar '{sel}'") from None
                        log(f"ventana #{ident} ya no está visible (se cerró durante el intento)")
                    ctx["modales"] += 1
                    log(f"ventana #{ident} cerrada")
                    return
            raise ModalNoCerrable(f"la ventana #{ident} no tiene un botón de cierre visible reconocible")

        # Los errores dentro de un locator handler no llegan a la acción bloqueada:
        # se anotan y se cierra la página para que la acción termine de inmediato.
        def abortar(clave: str, mensaje: str) -> None:
            ctx[clave] = mensaje
            log(f"deteniendo la consulta: {mensaje}", logging.WARNING)
            pagina.close()

        def manejar_modal(_=None) -> None:
            try:
                cerrar_modal_informativo()
            except (ModalNoCerrable, PWError, LimiteGlobal) as exc:
                ctx["etapa"] += ":modal"
                abortar("modal", (str(exc).splitlines() or ["límite global agotado"])[0][:200])

        def manejar_captcha(_=None) -> None:
            """#whcModal visible. Con un control interactivo es un CAPTCHA que pide a una persona: se detiene.
            Sin controles es la validación automática del propio sitio («¡Espera un momento!»): no se toca;
            solo se espera a que el sitio la cierre. Si no termina a tiempo, también se detiene."""
            captcha = pagina.locator(S.MODAL_CAPTCHA)
            try:
                if captcha.locator(S.CONTROLES_CAPTCHA).filter(visible=True).count():
                    abortar("captcha", "El sitio pide verificación humana (CAPTCHA). Consulta detenida.")
                    return
                log("validación de seguridad del sitio en curso (#whcModal sin controles); se espera a que el "
                    f"propio sitio la termine (máx. {ESPERA_VALIDACION_MS // 1000} s)", logging.INFO)
                inicio = time.monotonic()
                captcha.wait_for(state="hidden", timeout=plazo(ESPERA_VALIDACION_MS))
                log(f"validación de seguridad del sitio terminada ({time.monotonic() - inicio:.1f} s)", registro.OK)
            except (PWTimeout, LimiteGlobal):
                abortar("captcha", "La validación de seguridad del sitio no terminó a tiempo; requiere verificación "
                        "humana. Consulta detenida.")
            except PWError as exc:
                abortar("captcha", f"No se pudo comprobar la validación del sitio ({(str(exc).splitlines() or [''])[0][:120]}).")

        pagina.add_locator_handler(modal_visible, manejar_modal)
        pagina.add_locator_handler(pagina.locator(S.MODAL_CAPTCHA), manejar_captcha)

        # --- Carga: única fase que se reintenta (la placa todavía no se ha enviado) ---
        intento = 0
        while True:
            etapa("carga", f"Entrando {fuente}" + (f" (reintento {intento}/{modo.reintentos})" if intento else ""))
            causa, estado_fallo, mensaje = None, None, ""
            try:
                resp = pagina.goto(modo.url, wait_until="domcontentloaded", timeout=plazo(t.navegacion_ms))
                if resp is not None:
                    http_pagina.append(resp.status)
                if resp is not None and resp.status in HTTP_RESTRINGIDO:
                    return fin(ACCESO_RESTRINGIDO, f"El sitio respondió HTTP {resp.status}.", url_actual(),
                               causa=f"http_{resp.status}")
                if resp is not None and resp.status >= 400:
                    causa, estado_fallo = f"http_{resp.status}", ERROR_SITIO
                    mensaje = f"El sitio respondió HTTP {resp.status}" + (" (no disponible)." if resp.status >= 500 else ".")
                elif _origen(url_actual()) != _origen(modo.url):
                    return fin(ERROR_NAVEGACION, f"Redirección inesperada a otro origen ({_origen(url_actual())[1] or 'local'}).",
                               url_actual(), causa="redireccion_inesperada")
                else:
                    log(f"Página cargada (HTTP {resp.status if resp is not None else 'sin respuesta'})", registro.OK)
                    log("Verificando ventana informativa (se cierra automáticamente si aparece)", logging.INFO)
                    try:
                        pagina.locator(S.CAMPO_BUSQUEDA).wait_for(state="visible", timeout=plazo(t.formulario_ms))
                        break
                    except PWTimeout:
                        if "modal" in ctx or "captcha" in ctx or "caida" in ctx:
                            raise
                        causa, estado_fallo = "tiempo_formulario", TIEMPO_AGOTADO
                        mensaje = f"El formulario no apareció en {t.formulario_ms} ms."
            except PWTimeout as exc:
                if "modal" in ctx or "captcha" in ctx or "caida" in ctx:
                    raise
                causa, estado_fallo = "tiempo_navegacion", TIEMPO_AGOTADO
                mensaje = (str(exc).splitlines() or ["tiempo agotado"])[0][:300]
            except PWError as exc:
                if "modal" in ctx or "captcha" in ctx or "caida" in ctx:
                    raise
                mensaje = (str(exc).splitlines() or [type(exc).__name__])[0][:300]
                causa, estado_fallo = clasificar_causa(mensaje), ERROR_NAVEGACION
            if causa not in CAUSAS_TEMPORALES or intento >= modo.reintentos:
                return fin(estado_fallo, mensaje, url_actual(), causa=causa)
            intento += 1
            ctx["reintentos"] = intento
            pausa = min(intento * modo.pausa_reintento_ms, max(0, plazo(t.global_ms) - 1))
            log(f"carga fallida ({causa}); reintento {intento}/{modo.reintentos} tras {pausa} ms", logging.WARNING)
            pagina.wait_for_timeout(pausa)  # pausa entre reintentos, no una espera de resultado

        # Una ventana presente al cargar la cierra el handler antes de escribir (ETAPA 5: se quitó el cierre
        # explícito, que competía con el handler cuando la ventana aparecía justo al estar listo el formulario).
        log("Formulario de placa disponible", registro.OK)

        # --- Desde aquí la consulta puede haberse enviado: nunca se repite ---
        etapa("escritura", f"Digitando placa {masc}")
        pagina.locator(S.CAMPO_BUSQUEDA).fill(placa, timeout=plazo(t.formulario_ms))
        etapa("envio", "Presionando botón de consulta")
        pagina.locator(S.BOTON_CONSULTAR).click(timeout=plazo(t.formulario_ms))

        etapa("espera_resultado", "Esperando resultados (registros, ausencia de registros, error o CAPTCHA)")
        senal = esperar_senal(pagina, plazo(t.resultado_ms), estabilizacion_ms=t.extraccion_ms)
        restringido = [c for c in http_backend if c in HTTP_RESTRINGIDO]
        if restringido:
            return fin(ACCESO_RESTRINGIDO, f"El servicio de consulta respondió HTTP {restringido[-1]}.", url_actual(),
                       causa=f"http_{restringido[-1]}")
        if _origen(url_actual()) != _origen(modo.url):
            return fin(ERROR_NAVEGACION, "Redirección inesperada a otro origen durante la consulta.", url_actual(),
                       causa="redireccion_inesperada")
        tipo = senal["senal"]
        log(f"Revisando multas y comparendos: señal '{tipo}'", logging.INFO)
        if tipo == "captcha":
            return fin(REQUIERE_INTERVENCION, senal.get("texto") or "El sitio pide verificación humana (CAPTCHA). "
                       "Consulta detenida.", url_actual(), causa="captcha")
        if tipo == "error":
            return fin(ERROR_SITIO, senal.get("texto", ""), url_actual(), causa="mensaje_del_sitio")
        if tipo == "sin_senal":
            if senal.get("en_resultados"):
                return fin(RESULTADO_DESCONOCIDO, "Página de resultados sin señal reconocible.", url_actual(),
                           causa="sin_senal_en_resultados")
            return fin(TIEMPO_AGOTADO, f"Sin señal reconocible en {t.resultado_ms} ms.", url_actual(),
                       causa="tiempo_resultado")
        if tipo == "desconocido":
            return fin(RESULTADO_DESCONOCIDO, senal.get("texto", ""), url_actual(), causa="estructura_no_reconocida")
        if tipo == "sin_registros":
            etapa("resultado", "el sitio indica que no hay comparendos ni multas")
            resultado = fin(SIN_INFRACCIONES, senal.get("texto", ""), url_actual())
        else:
            etapa("extraccion", f"Extrayendo información: {senal['multas']} fila(s) de multas y {senal['acuerdos']} de acuerdos")
            try:
                ext = extraer(pagina)
            except PWError as exc:
                if "caida" in ctx:
                    raise
                return fin(RESULTADO_DESCONOCIDO, (str(exc).splitlines() or ["error"])[0][:300], url_actual(),
                           causa="error_extraccion")
            adv = [] if senal.get("estable") else ["el contenido siguió cambiando durante la extracción"]
            causa = None
            if not (ext.registros or ext.acuerdos):
                estado, causa = EXTRACCION_PARCIAL, "sin_registros_extraibles"
                adv.append("hay filas en la página, pero no se pudo extraer ningún registro")
            elif not senal.get("estable"):
                estado, causa = EXTRACCION_PARCIAL, "contenido_inestable"
            elif not ext.completa:
                estado, causa = EXTRACCION_PARCIAL, "extraccion_incompleta"
            elif not ext.registros:
                estado = SOLO_ACUERDOS_PAGO   # se conservan los acuerdos; no hay comparendos ni multas
            else:
                estado = CON_INFRACCIONES
            etapa("resultado", f"{len(ext.registros)} registro(s) y {len(ext.acuerdos)} acuerdo(s) extraídos")
            resultado = fin(estado, "", url_actual(), extraccion=ext, advertencias=adv, causa=causa)
        if al_mostrar_resultado:
            try:
                al_mostrar_resultado(pagina, resultado)
            except Exception as exc:  # noqa: BLE001 — un fallo de la presentación no cambia el resultado
                log(f"el callback de presentación falló: {type(exc).__name__}", logging.WARNING)
        return resultado
    except ModalNoCerrable as exc:
        return fin(ERROR_MODAL, str(exc), url_actual(), causa="modal_no_cerrable")
    except LimiteGlobal:
        return fin(TIEMPO_AGOTADO, f"Se superó la duración máxima de la consulta ({t.global_ms} ms).", url_actual(),
                   causa="limite_global")
    except PWError as exc:  # incluye TimeoutError y fallos de arranque (launch)
        if "captcha" in ctx:
            return fin(REQUIERE_INTERVENCION, ctx["captcha"], causa="captcha")
        if "modal" in ctx:
            return fin(ERROR_MODAL, ctx["modal"], causa="modal_no_cerrable")
        mensaje = (str(exc).splitlines() or [type(exc).__name__])[0][:300]
        if "caida" in ctx:
            return fin(ERROR_NAVEGACION, f"Cierre inesperado del navegador: {ctx['caida']}.", causa="navegador_cerrado")
        if ctx["etapa"] == "apertura":
            return fin(ERROR_NAVEGACION, mensaje, causa="navegador_no_inicia")
        if isinstance(exc, PWTimeout):
            return fin(TIEMPO_AGOTADO, mensaje, url_actual(), causa=f"tiempo_{ctx['etapa'].split(':')[0]}")
        return fin(ERROR_NAVEGACION, mensaje, url_actual(), causa=clasificar_causa(mensaje))
    except Exception as exc:  # p. ej. el driver no arranca, o un fallo no previsto: nunca SIN_INFRACCIONES
        if ctx["etapa"] == "apertura":
            return fin(ERROR_NAVEGACION, f"{type(exc).__name__}: {str(exc)[:250]}", causa="navegador_no_inicia")
        LOG.debug("detalle de la excepción interna", exc_info=True)
        return fin(ERROR_INTERNO, f"{type(exc).__name__}: {str(exc).splitlines()[0][:250] if str(exc) else ''}",
                   url_actual(), causa=f"excepcion_{type(exc).__name__}")
    finally:  # también ante KeyboardInterrupt (Ctrl+C): se cierra en orden y la interrupción continúa
        _cerrar(log, (("página", pagina, "close"), ("contexto", contexto, "close"),
                      ("navegador", navegador, "close"), ("playwright", pw, "stop")))


def _iniciar_playwright():
    """Arranca el proceso auxiliar de Playwright con SIGINT ignorado (lo hereda), para que un Ctrl+C de la
    terminal, que llega a todo el grupo de procesos, no lo termine antes de que Python cierre el navegador.
    Solo en el hilo principal; la señal se restaura de inmediato."""
    if threading.current_thread() is not threading.main_thread():
        return sync_playwright().start()
    previo = signal.signal(signal.SIGINT, signal.SIG_IGN)
    try:
        return sync_playwright().start()
    finally:
        signal.signal(signal.SIGINT, previo)


def _cerrar(log, recursos) -> None:
    if not any(r is not None for _, r, _ in recursos):
        return
    log("Cerrando el navegador y liberando los recursos de Playwright", logging.INFO)
    fallos = 0
    for nombre, recurso, metodo in recursos:
        if recurso is None:
            continue
        try:
            if nombre == "página" and recurso.is_closed():
                continue
            getattr(recurso, metodo)()
            log(f"recurso liberado: {nombre}")
        except Exception as exc:  # noqa: BLE001 — el cierre nunca debe ocultar el resultado
            fallos += 1
            log(f"no se pudo liberar {nombre}: {type(exc).__name__}", logging.WARNING)
    if not fallos:
        log("Navegador cerrado", registro.OK)


consultar_placa = consultar_simit  # nombre de la versión inicial de la ETAPA 2
