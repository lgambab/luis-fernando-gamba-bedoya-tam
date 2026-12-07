"""ETAPA 5 — Evita consultas repetidas de una misma placa (p. ej. varios fotogramas del OCR).

Memoria local del proceso, sin archivos ni bases de datos. Dentro de la ventana de tiempo, la misma
placa normalizada **consultada en la misma fuente efectiva** (URL) devuelve una copia del último resultado (`diagnostico.reutilizado = true`) sin
abrir el navegador. Se reutilizan también los fallos, para no insistir ante un CAPTCHA, un bloqueo
o un sitio caído. No se guardan las entradas inválidas (no abren el navegador de todos modos) ni los
`ERROR_INTERNO` (p. ej. `modo_invalido`): son fallos del programa o de su configuración, no del sitio, y
reutilizarlos ocultaría la corrección (observación 1 de la ETAPA 5, resuelta en la ETAPA 6).

    from web_search.repeticiones import FiltroRepeticiones
    filtro = FiltroRepeticiones(ventana_s=300)
    resultado = filtro.consultar(placa_del_ocr, headless=True)
"""
from __future__ import annotations

import copy
import logging
import time
from collections import OrderedDict
from typing import Callable

from web_search import selectores as S
from web_search.validacion import enmascarar, validar_entrada

LOG = logging.getLogger("web_search.repeticiones")
NO_SE_GUARDA = "ERROR_INTERNO"


class FiltroRepeticiones:
    def __init__(self, ventana_s: float = 300.0, max_placas: int = 100,
                 consultar: Callable[..., dict] | None = None, reloj: Callable[[], float] = time.monotonic):
        if ventana_s < 0 or max_placas < 1:
            raise ValueError("ventana_s debe ser >= 0 y max_placas >= 1")
        if consultar is None:
            from web_search.simit import consultar_simit as consultar
        self.ventana_s, self.max_placas = ventana_s, max_placas
        self._consultar, self._reloj = consultar, reloj
        self._memoria: OrderedDict[tuple[str, str], tuple[float, dict]] = OrderedDict()

    @staticmethod
    def fuente_efectiva(**kw) -> str:
        """La URL que usará la consulta: `url`, o la de `modo`, o la del SIMIT (igual que simit.consultar_simit)."""
        url = kw.get("url")
        if not isinstance(url, str) or not url:
            url = getattr(kw.get("modo"), "url", None)
        return url if isinstance(url, str) and url else S.URL_SIMIT

    def consultar(self, placa, **kw) -> dict:
        placa_n, causa, _ = validar_entrada(placa)
        if causa:
            return self._consultar(placa, **kw)
        clave = (placa_n, self.fuente_efectiva(**kw))  # misma placa en otra fuente → otra consulta
        ahora = self._reloj()
        guardado = self._memoria.get(clave)
        if guardado and ahora - guardado[0] <= self.ventana_s:
            LOG.info("placa %s consultada hace %.0f s en la misma fuente: se reutiliza el resultado",
                     enmascarar(placa_n), ahora - guardado[0])
            r = copy.deepcopy(guardado[1])
            r["diagnostico"]["reutilizado"] = True
            return r
        r = self._consultar(placa, **kw)
        if r.get("estado_consulta") == NO_SE_GUARDA:
            LOG.info("resultado %s de %s no se guarda en memoria", NO_SE_GUARDA, enmascarar(placa_n))
            return r
        self._memoria[clave] = (ahora, copy.deepcopy(r))
        self._memoria.move_to_end(clave)
        while len(self._memoria) > self.max_placas:
            self._memoria.popitem(last=False)
        return r

    def olvidar(self, placa=None) -> None:
        """Sin argumento borra toda la memoria; con placa, la olvida en todas las fuentes."""
        if placa is None:
            self._memoria.clear()
        else:
            n = validar_entrada(placa)[0]
            for clave in [c for c in self._memoria if c[0] == n]:
                del self._memoria[clave]

    def __len__(self) -> int:
        return len(self._memoria)
