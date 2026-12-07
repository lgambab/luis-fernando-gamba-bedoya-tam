"""Interfaz pública para otros módulos del proyecto (OCR, RAG). ETAPAS 4 y 5.

    from web_search.simit import consultar_simit
    resultado = consultar_simit(placa, headless=False)   # dict nativo, validado y serializable a JSON

No lee del teclado, no usa menús ni archivos intermedios y no guarda nada en disco.
Nunca lanza excepciones al programa que la llama (salvo KeyboardInterrupt, tras liberar los
recursos): cualquier fallo no previsto se devuelve como ERROR_INTERNO, que nunca equivale a
"sin infracciones". Para varias lecturas de la misma placa: `repeticiones.FiltroRepeticiones`.
"""
from __future__ import annotations

import logging
from typing import Callable

from web_search import consulta as _consulta
from web_search import registro
from web_search.estructura import EstructuraInvalida, a_json, asegurar_valido, desde_json, estructurar, exportar, validar

__all__ = ["consultar_simit", "a_json", "desde_json", "exportar", "validar", "EstructuraInvalida"]
LOG = logging.getLogger("web_search.simit")


def consultar_simit(placa, headless: bool = False, *, modo: _consulta.ModoEjecucion | None = None,
                    slow_mo: int | None = None, timeout_ms: int | None = None, verbose: bool | None = None,
                    url: str | None = None, tiempos: _consulta.Tiempos | None = None, reintentos: int | None = None,
                    al_mostrar_resultado: Callable | None = None) -> dict:
    """Ejecuta UNA consulta y devuelve el diccionario validado del contrato JSON.

    headless=False: modo desarrollo (visible, slow_mo 500 ms, mensajes en stderr).
    headless=True: modo producción (invisible, sin pausas ni mensajes). Ambos dan la misma estructura.
    """
    if modo is None:  # con `modo` explícito, `headless` no lo sobrescribe
        modo = _consulta.ModoEjecucion.headless_() if headless else _consulta.ModoEjecucion.visible()
    url_efectiva = url if isinstance(url, str) else getattr(modo, "url", None)
    url_efectiva = url_efectiva if isinstance(url_efectiva, str) and url_efectiva else None  # modo inválido: error controlado
    try:
        resultado = _consulta.consultar_simit(placa, modo, slow_mo=slow_mo, timeout_ms=timeout_ms, verbose=verbose,
                                              url=url, tiempos=tiempos, reintentos=reintentos,
                                              al_mostrar_resultado=al_mostrar_resultado)
        LOG.info("Generando JSON (contrato %s)", "v1.1")
        d = estructurar(resultado, url=url_efectiva)
        errores = validar(d)
        if not errores:
            if d["consulta_exitosa"]:
                LOG.log(registro.OK, "Consulta completada: %s (%s)", d["estado_consulta"], d["fuente"]["origen"])
            else:
                LOG.warning("Consulta NO completada: %s (causa: %s, etapa: %s); no equivale a «sin multas»",
                            d["estado_consulta"], (d["error"] or {}).get("causa"), (d["error"] or {}).get("etapa"))
            return d
        causa, mensaje = "estructura_invalida", "; ".join(errores)[:300]
    except Exception as exc:  # noqa: BLE001 — el programa principal nunca recibe una excepción
        LOG.debug("detalle de la excepción", exc_info=True)
        causa, mensaje = f"excepcion_{type(exc).__name__}", type(exc).__name__
    LOG.critical("resultado reemplazado por ERROR_INTERNO (%s)", causa)
    interno = _consulta.ResultadoConsulta(estado=_consulta.ERROR_INTERNO, placa=_consulta.enmascarar(
        _consulta.validar_entrada(placa)[0] or placa), mensaje=mensaje, etapa="estructuracion", causa=causa)
    return asegurar_valido(estructurar(interno, url=url_efectiva))
