"""Paquete del módulo Web Search SIMIT.

Interfaz para otros módulos (ETAPA 4; devuelve un dict serializable a JSON):
    from web_search.simit import consultar_simit
    resultado = consultar_simit(placa, headless=False)

`web_search.consultar_simit` (ETAPAS 2 y 3) se conserva por compatibilidad y devuelve `ResultadoConsulta`.
Importar el paquete no abre el navegador ni carga Playwright: los nombres se resuelven al usarlos
(ETAPA 6), de modo que `web_search.validacion` puede usarse sin Playwright.

Módulos: `simit` (interfaz pública), `consulta` (navegación), `validacion` (entrada), `estado`
(identificación de la respuesta), `extraccion`, `estructura` (contrato JSON), `registro` (logging),
`repeticiones` (lecturas repetidas del OCR), `presentacion` (terminal), `selectores`.
"""
__all__ = ["consultar_simit", "ModoEjecucion", "ResultadoConsulta"]


def __getattr__(nombre):
    if nombre in __all__:
        from web_search import consulta
        return getattr(consulta, nombre)
    raise AttributeError(f"module 'web_search' has no attribute {nombre!r}")
