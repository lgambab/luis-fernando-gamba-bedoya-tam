# Manual técnico — WebSearch_SIMIT

Para desarrolladores e IA que mantengan el código. Complementa `docs/ARQUITECTURA.md` (diagramas de componentes y secuencia), `docs/estructura_json.md` (contrato) y `docs/manejo_errores.md` (causas, tiempos, reintentos).

## 1. Inventario de archivos (clasificación A–H)
**Indispensable** = necesario para ejecutar el producto (consulta desde Python, `main.py` o `gui.py`). Los demás sirven para verificar, documentar o reproducir la historia.

| Cat. | Contenido | Archivos | ¿Indispensable? |
|---|---|---|---|
| A | Núcleo del paquete | `web_search/__init__.py`, `simit.py`, `consulta.py`, `validacion.py`, `estado.py`, `extraccion.py`, `estructura.py`, `selectores.py`, `registro.py`, `repeticiones.py`, `presentacion.py` | **Sí** (`repeticiones.py` solo si se filtran lecturas repetidas; `presentacion.py` lo usa `main.py`) |
| B | Puntos de entrada | `main.py` (terminal), `gui.py` (ventana) | **Sí** para uso humano; un programa externo solo necesita A |
| C | Entorno y configuración | `requirements.txt`, `requirements-lock.txt`, `scripts/activar_entorno.sh`, `scripts/etapa0_setup.sh`, `.gitignore`, `.gitattributes`, `pytest.ini` | **Sí**: `requirements.txt` y `scripts/activar_entorno.sh` (y `scripts/etapa0_setup.sh` para instalar). `pytest.ini` solo para pruebas |
| D | Pruebas automatizadas | `tests/conftest.py`, `tests/test_entorno.py`, `test_consulta_simulada.py`, `test_extraccion.py`, `test_estructura.py`, `test_robustez.py`, `test_integracion.py`, `test_validacion_final.py`, `test_gui.py` | No |
| E | Datos sintéticos | `tests/fixtures/simit_simulado.html`, `tests/fixtures/formulario_prueba.html`, `examples/json/*.json` (10 ejemplos) | No (la página simulada solo para el modo SIMULADO) |
| F | Ejemplos de consumo | `examples/consulta_basica.py`, `examples/consumidor_modulos.py`, `examples/integracion_ocr.py`, `examples/demo_navegador_visible.py` | No |
| G | Scripts de verificación, diagnóstico e inspección | `scripts/verificar_etapa0.sh`, `scripts/inspeccion_etapa1.sh`, `scripts/inspeccion_simit.py`, `scripts/etapa2_pruebas.sh` … `scripts/etapa7_pruebas.sh`, `scripts/diagnostico_simit.py`, `scripts/comparar_lock.py`, `scripts/generar_ejemplos_json.py` | No |
| H | Documentación | `README.md`, `CLAUDE.md`, `AGENTS.md`, `PROGRESS.md`, `docs/*.md` | No (pero obligatoria para continuar el proyecto) |
| — | Generados, **no versionados** | `.venv/` (entorno), `browsers/` (Chromium), `logs/` (registros y evidencia real), `__pycache__/` | `.venv/` y `browsers/` **sí**, se recrean con `scripts/etapa0_setup.sh` |

Tamaño del código del producto (A + B): 2 060 líneas (`wc -l`), de las cuales `consulta.py` tiene 508 y `gui.py` 391.

## 2. Diagrama de llamadas

```mermaid
flowchart TD
    gui_main["gui.main(argv)"] --> App["gui.App.__init__"]
    App --> cp["App.consultar_placa"]
    cp --> ve1["validacion.validar_entrada"]
    cp --> Tr["gui.Trabajo.run (hilo)"]
    Tr --> sim["simit.consultar_simit"]
    main_main["main.main → _main"] --> menu["main.menu_interactivo"]
    main_main --> sim
    main_main --> fmt["presentacion.formatear (vía mostrar_y_esperar)"]
    main_main --> aj["estructura.a_json / exportar"]
    rep["FiltroRepeticiones.consultar"] --> sim
    sim --> cc["consulta.consultar_simit"]
    sim --> estr["estructura.estructurar"]
    sim --> vld["estructura.validar / asegurar_valido"]
    cc --> pm["consulta.problema_de_modo"]
    cc --> ve2["validacion.validar_entrada"]
    cc --> ej["consulta._ejecutar"]
    ej --> ip["consulta._iniciar_playwright"]
    ej --> es["estado.esperar_senal"]
    ej --> ex["extraccion.extraer"]
    ex --> ld["extraccion.leer_dom"]
    ex --> it["extraccion.interpretar"]
    it --> pmn["parse_moneda / parse_fecha / parse_codigo"]
    ej --> clc["consulta.clasificar_causa"]
    ej --> fin["fin(...) → ResultadoConsulta"]
    ej --> cer["consulta._cerrar (finally)"]
    Tr -. "al_mostrar_resultado" .-> am["Trabajo._al_mostrar (pausa)"]
```

## 3. Interfaces públicas (firmas reales)
```python
# web_search/simit.py — interfaz pública; devuelve SIEMPRE un dict validado (contrato v1.1), nunca lanza (salvo KeyboardInterrupt)
consultar_simit(placa, headless: bool = False, *, modo=None, slow_mo=None, timeout_ms=None, verbose=None,
                url=None, tiempos=None, reintentos=None, al_mostrar_resultado=None) -> dict

# web_search/consulta.py — núcleo; devuelve ResultadoConsulta (dataclass), usado por simit.py
consultar_simit(placa, modo: ModoEjecucion | None = None, *, headless=None, slow_mo=None, timeout_ms=None,
                verbose=None, url=None, tiempos=None, reintentos=None, al_mostrar_resultado=None) -> ResultadoConsulta
ModoEjecucion(headless=False, slow_mo=500, verbose=True, timeout_ms=60_000, url=URL_SIMIT, tiempos=None,
              reintentos=1, pausa_reintento_ms=2_000)        # ModoEjecucion.visible(**kw) / .headless_(**kw)
Tiempos(navegacion_ms=60_000, formulario_ms=60_000, modal_ms=10_000, resultado_ms=60_000,
        extraccion_ms=10_000, global_ms=150_000)             # Tiempos.desde_timeout(ms)

# web_search/validacion.py
normalizar(placa) -> str; validar_entrada(placa) -> (normalizada | None, causa | None, mensaje)
placa_valida(placa) -> bool; enmascarar(placa) -> str          # 3 primeros caracteres + "*"

# web_search/estructura.py
estructurar(resultado, url=None) -> dict; validar(d) -> list[str]; asegurar_valido(d) -> dict
a_json(d, indent=2) -> str; desde_json(texto) -> dict; exportar(d, ruta, sobrescribir=False) -> Path; importar(ruta) -> dict

# web_search/repeticiones.py
FiltroRepeticiones(ventana_s=300.0, max_placas=100, consultar=None, reloj=time.monotonic)
    .consultar(placa, **kw) -> dict; .olvidar(placa=None); len(filtro)

# web_search/registro.py
OK = 25; configurar(nivel="WARNING", archivo=None)  (gestor de contexto); salida_desarrollo(activa); nivel_de_estado(estado)
```
`web_search/__init__.py` exporta perezosamente (`__getattr__`) para que `import web_search` no cargue Playwright.

## 4. Estados de `consulta.py`
Exitosos (`EXITOSOS`): `CON_INFRACCIONES`, `SIN_INFRACCIONES`, `SOLO_ACUERDOS_PAGO`. Fallidos: `EXTRACCION_PARCIAL`, `RESULTADO_DESCONOCIDO`, `ENTRADA_INVALIDA` (alias `PLACA_INVALIDA`), `ERROR_NAVEGACION`, `TIEMPO_AGOTADO`, `ACCESO_RESTRINGIDO` (HTTP 401/403/429), `REQUIERE_INTERVENCION_HUMANA`, `ERROR_SITIO`, `ERROR_MODAL`, `ERROR_INTERNO`. Catálogo de causas: `docs/manejo_errores.md` §3.

Etapas registradas (`diagnostico.etapa` / `error.etapa`): `validacion`, `apertura`, `carga`, `escritura`, `envio`, `espera_resultado`, `extraccion`, `resultado`, `estructuracion` (solo `ERROR_INTERNO` de `simit.py`).

## 5. Selectores (`web_search/selectores.py`)
| Constante | Valor | Verificación |
|---|---|---|
| `URL_SIMIT` | `https://www.fcm.org.co/simit/#/home-public` | **real** (ETAPAS 1, 2 y 8) |
| `CAMPO_BUSQUEDA` | `#txtBusqueda` | **real** |
| `BOTON_CONSULTAR` | `#consultar` (portada) | **real** |
| `BOTON_CONSULTAR_RESULTADOS` | `#btnNumDocPlaca` (página de resultados) | **real** (observado, ETAPA 8) |
| `RUTA_RESULTADOS` | `#/estado-cuenta` | **real** |
| `MODAL_INFORMATIVO`, `CERRAR_MODAL` | `#modalInformation`, `button.modal-info-close` | **real** (cerrado automáticamente en cada consulta real) |
| `MODALES_INFORMATIVOS`, `BOTONES_CIERRE_MODAL` | `.modal.show:not(#whcModal)`; `button.modal-info-close`, `button.close`, `button[data-dismiss='modal']` | genéricos; el primero de cada uno **real** |
| `MODAL_CAPTCHA` | `#whcModal` | **real**: aviso automático «¡Espera un momento!» con barra de progreso y sin controles (DOM de la ETAPA 1); visto visible en uso real el 2026-11-29 14:09 |
| `CONTROLES_CAPTCHA` | `input, select, textarea, button, iframe, a[href], canvas, [contenteditable]` | criterio de la ETAPA 8: solo con uno de estos visible dentro de `#whcModal` se pide intervención humana |
| `TEXTO_SIN_REGISTROS` | "No tienes comparendos ni multas registradas en Simit" | **real** |
| `FORMULARIO`, `MENSAJE_ERROR_CAMPO` | `#formGetEstadoCuenta`, `#messageErrorTxtBusqueda` | inspección real de la ETAPA 1 |
| `TABLA_MULTAS`, `FILAS_MULTAS` | `#multaTable`, `#multaTable tbody tr.page-row` | **solo plantilla oficial** (nunca renderizada con multas reales) |
| `TABLA_ACUERDOS`, `FILAS_ACUERDOS` | `#acuerdoPagoTable`, `… tbody tr` | **solo plantilla** |
| `RESUMEN` | `#resumenEstadoCuenta` | **solo plantilla** |
| `LOADER` | `#loader` (clase `active`) | **solo plantilla** |
| `CELDA` | celdas `td[data-label=…]` (Tipo, Notificación, Placa, Secretaría, …) | **solo plantilla** |
| `URL_BACKEND_CONSULTA` | `estadocuenta/consulta` | solo se **observa** la respuesta HTTP; **nunca se llama** |

Las páginas `tests/fixtures/*.html` son **simulaciones** que reproducen estos selectores; no son evidencia del sitio real.

## 6. Ventanas informativas y CAPTCHA
- `pagina.add_locator_handler(modal_visible, manejar_modal)`: cierra cualquier `.modal.show` distinta de `#whcModal` con su propio botón y verifica que desaparezca; también si aparece con retraso. Más de `MAX_CIERRES_MODAL` = 5 reapariciones o sin botón → `ERROR_MODAL`.
- `pagina.add_locator_handler(#whcModal, manejar_captcha)` (corregido en la ETAPA 8 tras un falso positivo real):
  - con un control interactivo visible (`CONTROLES_CAPTCHA`): CAPTCHA para una persona → `REQUIERE_INTERVENCION_HUMANA` (causa `captcha`) de inmediato;
  - sin controles: es la validación automática del propio sitio (prueba de trabajo de WeHateCaptcha). No se toca; se espera a que el sitio la cierre, como máximo `ESPERA_VALIDACION_MS` = 30 s (dentro del límite global). Si no termina, `REQUIERE_INTERVENCION_HUMANA`.
  - `estado.esperar_senal` aplica el mismo criterio durante la espera del resultado. Nunca se resuelve, oculta ni omite el CAPTCHA.

## 7. Espera del resultado (`estado.esperar_senal`)
Sondeo cada `SONDEO_MS` = 250 ms (sin pausas fijas) hasta una señal: `captcha`, `error`, `sin_registros` (texto explícito y 0 filas), `registros`. Con registros, espera a que el conteo sea igual en `ESTABLE_SONDEOS` = 3 sondeos seguidos y el loader esté inactivo, con un máximo de `MAX_ESTABILIZACION_S` = 10 s. La ausencia de tabla nunca se interpreta como "sin registros".

## 8. Extracción (`extraccion.py`)
- `leer_dom(pagina)`: lee textos crudos con los selectores de la plantilla, incluidas filas ocultas por la paginación propia del sitio. No modifica el DOM y no lee la "proyección" de la fila (documento del infractor).
- `interpretar(crudo)`: funciones puras. `parse_moneda` (enteros COP, redondeo comercial), `parse_fecha` (formatos `%d/%m/%Y`, `%d/%m/%Y %H:%M:%S`, `%d/%m/%Y %H:%M`, `%Y-%m-%d`, `%Y-%m-%dT%H:%M:%S`, `%d-%m-%Y` → ISO), `parse_codigo` (patrón `[A-Z][0-9]{1,3}`, p. ej. `C02`; fuera de patrón → advertencia). Un dato ausente es `None`.
- Solo se omite una fila duplicada si es idéntica en todos sus campos (con advertencia).

## 9. Tiempos, reintentos y recursos
- Tiempos por fase y global: `consulta.Tiempos` (§3); cada fase usa `min(su tiempo, tiempo global restante)`.
- Reintentos: solo la carga inicial (`goto` y aparición del formulario), ante `conexion_reiniciada`, `conexion_agotada`, `red_cambiada`, `http_502/503/504`, `tiempo_navegacion` y `tiempo_formulario`. Pausa `n × 2 s`. Nunca tras enviar la placa.
- `slow_mo` (500 ms en desarrollo) es una pausa visual, no un tiempo de espera.
- Cierre (`consulta._cerrar`, en `finally`): página → contexto → navegador → Playwright; cada uno independiente. Registra `INFO Cerrando el navegador y liberando los recursos de Playwright` y `OK Navegador cerrado`, o un `WARNING` por recurso que no se pudo liberar.
- Ctrl+C en la terminal: el proceso auxiliar de Playwright arranca con SIGINT ignorado y Chromium con `handle_sigint=False`; `main.py` sale con 130 tras liberar recursos.

## 10. Registro (logging)
- Logger raíz `web_search` con `NullHandler`: como biblioteca no imprime nada si el programa no configura logging.
- Nivel propio `OK` = 25 (entre INFO y WARNING), solo tras comprobar el paso.
- Formato de `registro.configurar`: `[SIMIT %(levelname)s] %(message)s`; la interfaz usa `[%(levelname)s] %(message)s`.
- Mensajes de pasos (INFO/OK): `Iniciando Chromium (visible|invisible, slow_mo N ms)`, `Entrando al SIMIT (portal oficial)` o `Entrando a la página local de prueba (SIMULADA, no es el SIMIT)`, `Página cargada (HTTP x)`, `Verificando ventana informativa …`, `Formulario de placa disponible`, `Digitando placa ABC***`, `Presionando botón de consulta`, `Esperando resultados (…)`, `Revisando multas y comparendos: señal '…'`, `Extrayendo información: …`, `Generando JSON (contrato v1.1)`, `Consulta completada: ESTADO (origen)` o `WARNING Consulta NO completada: … no equivale a «sin multas»`.
- Nunca se registran la placa completa, documentos, credenciales, cookies ni DOM. Los mensajes de Playwright se recortan a su primera línea.

## 11. Interfaz gráfica (`gui.py`)
- Clases: `App` (ventana), `Trabajo(threading.Thread)` (una consulta), `ColaHandler` (registros → cola → línea de estado; ignora `web_search.gui`), `TerminalHandler` (escribe siempre en el `sys.stderr` vigente).
- Constantes: `PAUSA_VISIBLE_S` = 3, `COLUMNAS` (tipo, número, código, descripción, fecha, estado, autoridad de tránsito, valor, saldo pendiente), `MENSAJE_FALLO`.
- Funciones puras: `es_real(url)`, `moneda(v)`, `texto_resultado(d)` (nunca dice "sin multas" si falló), `filas(d)`.
- Opciones: `--url`, `--log-nivel` (INFO por defecto). Devuelve 2 si falta Tkinter o el entorno gráfico.
- Detalle de uso: `docs/interfaz_grafica.md` y `docs/MANUAL_USUARIO.md`.

## 12. Terminal (`main.py`)
Opciones reales (`crear_parser()`): `placa` (posicional), `--placa`, `--headless`, `--slow-mo MS`, `--keep-open` / `--no-keep-open`, `--timeout S` (60), `--url URL`, `--quiet`, `--exportar RUTA`, `--sobrescribir`, `--log-nivel`, `--log-archivo RUTA`, `--reintentos N`. Sin placa y sin `--headless` muestra el menú `[1] Desarrollo`, `[2] Producción`, `[0] Salir`. Códigos de salida: 0 satisfactoria, 1 fallida o placa inválida, 2 uso incorrecto, 3 exportación fallida, 130 Ctrl+C.

## 13. Reglas para modificar el código
- Mantener la lógica en `web_search/`; las capas `gui.py` y `main.py` no deben duplicarla.
- Un selector nuevo solo con evidencia del sitio real; si no, marcarlo como plantilla o hipótesis.
- Ningún estado fallido puede producir `tiene_infracciones = false`, `0` ni `[]` (lo impide `estructura.validar`).
- Cambios en el contrato: subir `VERSION_ESQUEMA` y documentarlo en `docs/estructura_json.md`.
- Las pruebas nunca contactan el SIMIT: la guarda de red de `tests/conftest.py` lo impide.
