# CONTEXTO MAESTRO — WebSearch_SIMIT

> Documento de entrada para una persona o una IA que continúe el proyecto sin acceso a las conversaciones anteriores.
> Todo lo que aquí se afirma está respaldado por el código, por `PROGRESS.md` o por registros en `logs/` (no versionados).
> Lo que no se ha verificado se marca como **NO VERIFICADO** o **HIPÓTESIS**.

## 0. Tarjeta de contexto rápido

| Aspecto | Valor |
|---|---|
| Qué es | Módulo Python que, dada una placa vehicular colombiana, consulta el portal oficial del SIMIT con Playwright + Chromium y devuelve un `dict`/JSON validado (contrato v1.1) |
| Para qué | Componente "Web Search" del proyecto TAM: recibe la placa del **OCR** (otro componente) y entrega códigos de infracción a la futura **RAG** (otro componente) |
| Dónde | Windows `C:\WebSearch_SIMIT` = Ubuntu/WSL `/mnt/c/WebSearch_SIMIT` |
| Punto de entrada para otros programas | `from web_search.simit import consultar_simit` → `consultar_simit(placa, headless=True)` |
| Puntos de entrada para personas | `python gui.py` (ventana Tkinter) · `python main.py` (terminal) |
| Estado | ETAPAS 0–7 cerradas (etiqueta `v1.0-websearch`). ETAPA 8 (interfaz gráfica y operación real) lograda funcionalmente; **su código no está confirmado en Git todavía** (ver `docs/REPOSITORIO.md`) |
| Evidencia real | Consultas reales con **una** placa autorizada **sin** infracciones: `SIN_INFRACCIONES` en modo visible y en modo invisible, dos veces cada uno desde `gui.py` (2026-11-29), con cierre automático de Chromium comprobado en la segunda. El caso real **con** multas nunca se ha observado |
| Pruebas | 290 pruebas recolectadas (272 de las ETAPAS 0–7 aprobadas en WSL; 18 de la interfaz aprobadas solo en el contenedor de Claude) |
| IA en tiempo de ejecución | **Ninguna.** Sin OCR, sin LLM, sin API Keys, sin servicios comerciales |
| Repositorio | Git **local** (rama `master`), sin remoto. No existe URL de GitHub |
| Regla de oro | Una consulta fallida **nunca** significa "sin multas" |

## 1. Ruta de lectura recomendada

| Orden | Documento | Para qué |
|---|---|---|
| 1 | este documento | visión completa y reglas |
| 2 | `CLAUDE.md` / `AGENTS.md` | reglas permanentes para agentes de IA |
| 3 | `PROGRESS.md` (sección final) | estado exacto, decisiones y evidencia por etapa |
| 4 | `docs/ARQUITECTURA.md` | componentes, flujo de datos y diagramas |
| 5 | `docs/MANUAL_TECNICO.md` | módulos, funciones, selectores, hilos, registro, inventario de archivos |
| 6 | `docs/estructura_json.md` y `docs/manejo_errores.md` | contrato v1.1, estados y causas |
| 7 | `docs/MANUAL_INTEGRACION.md` | cómo lo consume el OCR o la RAG |
| 8 | `docs/MANUAL_PRUEBAS.md` | cómo verificar sin tocar el SIMIT |
| 9 | `docs/MANUAL_USUARIO.md` y `docs/interfaz_grafica.md` | uso de la aplicación |
| 10 | `docs/INFORME_FINAL.md` y `docs/validacion_final.md` | historia, rendimiento medido, matriz, limitaciones |
| 10b | `docs/ERRORES_CORREGIDOS.md` | errores reales encontrados, causa, corrección y verificación |
| 11 | `docs/REPOSITORIO.md` | Git, commits, qué falta confirmar |
| — | `docs/inspeccion_simit.md`, `docs/extraccion_resultados.md` | detalle de la ETAPA 1 (sitio real) y de la ETAPA 3 (selectores de la tabla) |

## 2. Identificación del proyecto
- **Proyecto:** WebSearch_SIMIT, módulo del proyecto grupal TAM.
- **Asignatura:** Teoría de Aprendizaje de Máquinas (TAM), Ingeniería Electrónica, Universidad Nacional de Colombia, sede Manizales.
- **Autor y responsable:** Phillip (autor de todos los commits locales).
- **Especificación de origen:** `Plan_WebSearch_SIMIT_Claude.pdf` (Especificación v1.0), resumida en `CLAUDE.md`.
- **Sitio consultado:** SIMIT (Sistema Integrado de Información sobre Multas y Sanciones por Infracciones de Tránsito), Federación Colombiana de Municipios: `https://www.fcm.org.co/simit/#/home-public`.

## 3. Tecnologías y versiones verificadas (WSL del usuario)
| Componente | Versión | Dónde |
|---|---|---|
| Windows + WSL2 | WSL 2.7.12 | equipo del usuario |
| Ubuntu | 26.04.1 | WSL |
| Python | 3.14.4 | `.venv/` del proyecto |
| Playwright (Python) | 1.65.2 (driver 1.65.1) | `requirements.txt` |
| Chromium | revisión 1255 = Chrome for Testing 159.0.8154.6 | `browsers/` (`PLAYWRIGHT_BROWSERS_PATH`) |
| Pytest | 9.2.0 | `requirements.txt` (solo pruebas) |
| Tkinter | paquete del sistema `python3-tk` (instalado por el usuario en la ETAPA 8) | Ubuntu |
| Entorno gráfico | WSLg (`DISPLAY=:0`, `WAYLAND_DISPLAY=wayland-0`) | WSL |
| Git | local, rama `master` | proyecto |

`requirements-lock.txt` congela el árbol completo (`pip freeze`). El paquete solo usa la biblioteca estándar y Playwright.

## 4. Modelos de IA y servicios
- **En tiempo de ejecución no hay ningún modelo de IA.** No hay OCR, LLM, RAG, modelos locales, API Keys, API de Claude ni servicios comerciales o de scraping de pago.
- **Herramientas de desarrollo (no dependencias del producto):** Claude (implementación, ejecución y documentación), ChatGPT (supervisión y revisión independiente con el material que comparte el usuario) y Codex (auditoría de la ETAPA 4).
- **Componentes futuros, fuera de este módulo y pendientes:** OCR de placas (entrega la placa) y RAG (interpreta los códigos de infracción). Este módulo solo define la interfaz para ellos.

## 5. Qué hace, paso a paso (flujo real)
1. Valida la placa sin abrir el navegador: 4–20 caracteres A–Z/0–9, quita espacios y pasa a mayúsculas (`web_search/validacion.py`). Si no es válida, devuelve `ENTRADA_INVALIDA`.
2. Inicia Playwright y Chromium (visible o invisible) y abre la portada del SIMIT.
3. Cierra automáticamente la ventana informativa `#modalInformation` con su propio botón. Si aparece `#whcModal` sin controles (aviso automático «¡Espera un momento!»), espera hasta 30 s a que el propio sitio lo cierre. Si muestra un control interactivo o no termina, se detiene con `REQUIERE_INTERVENCION_HUMANA` y **no lo evade**.
4. Escribe la placa en `#txtBusqueda` y pulsa `#consultar`.
5. Espera una señal explícita (`web_search/estado.py`): registros, mensaje "No tienes comparendos ni multas registradas en Simit", error del sitio o CAPTCHA.
6. Si hay registros, extrae la tabla (`web_search/extraccion.py`); si no, `SIN_INFRACCIONES` solo con el mensaje explícito y 0 filas.
7. Construye y valida el `dict` del contrato v1.1 (`web_search/estructura.py`), con la placa enmascarada.
8. Cierra página, contexto, navegador y Playwright en un `finally`, también ante errores.

Selectores **verificados en el sitio real**: `#txtBusqueda`, `#consultar`, `#modalInformation` + `button.modal-info-close`, `#whcModal`, el texto de ausencia de registros, la ruta `#/estado-cuenta` y `#btnNumDocPlaca`. Selectores **solo de la plantilla oficial, nunca vistos con multas reales**: `#multaTable`, `tr.page-row`, `#acuerdoPagoTable`, `#resumenEstadoCuenta`, `#loader` y las celdas `data-label`. Detalle en `docs/MANUAL_TECNICO.md` §5.

## 6. Modos (dos ejes independientes)
| Eje | Valores | Qué cambia |
|---|---|---|
| **Visibilidad** | Desarrollo (`headless=False`): Chromium visible, `slow_mo` 500 ms, mensajes. Producción (`headless=True`): invisible, sin pausas ni preguntas | solo la observación; la lógica, la extracción y el JSON son los mismos |
| **Origen de datos** | **REAL**: URL por defecto (SIMIT). **SIMULADO**: `url=`/`--url` con la página local `tests/fixtures/simit_simulado.html` | de dónde salen los datos; `fuente.origen` = `portal_oficial` o `pagina_local_prueba` |

Cualquier combinación es posible. La interfaz muestra una franja verde (REAL) o amarilla (SIMULADO) y `main.py` imprime `Fuente: SIMIT REAL …` o `Fuente: SIMULADA …` en stderr.

## 7. Estado por etapa (resumen; detalle en `docs/INFORME_FINAL.md`)
| Etapa | Resultado | Commit |
|---|---|---|
| 0 Entorno | `.venv`, Playwright y Chromium locales; 17 pruebas | `8f5a840` |
| 1 Inspección | formulario real, ventana informativa y CAPTCHA documentados | `1df3cec` |
| 2 Automatización | consulta real visible reproducible (3 consultas, sin registros) | `1df3cec` |
| 3 Extracción | tabla de la plantilla oficial; solo datos sintéticos | `1df3cec` |
| 4 JSON | contrato v1.0 | `1df3cec` |
| 5 Robustez | contrato v1.1, causas, tiempos, reintentos, logging | `fb123c2` |
| 6 Integración | `consultar_simit()` importable, CLI | `537f54a` |
| 7 Validación | 272/272 en WSL, manuales, matriz | `9854039`, etiqueta `v1.0-websearch` |
| 8 Interfaz y operación real | `gui.py`, diagnóstico, consulta real visible e invisible | **sin confirmar** |

## 8. Reglas permanentes (no negociables)
- Cada consulta real requiere autorización expresa del usuario y una placa autorizada; nunca consultas masivas.
- No llamar directamente al servicio interno del SIMIT (`estadocuenta/consulta` solo se observa).
- No evadir CAPTCHA, autenticación, límites ni bloqueos: detenerse y documentar.
- No usar API Keys ni servicios comerciales; no hay IA en tiempo de ejecución.
- No inventar selectores, resultados, mediciones ni evidencias. Distinguir real, simulado, fallido y no verificado.
- No registrar placas completas, documentos, credenciales, cookies ni DOM completos. La placa se enmascara (3 caracteres + `*`).
- Pedir permiso antes de usar `sudo` o instalar algo.
- Git: Claude propone el commit y el usuario lo autoriza y lo ejecuta en WSL. Sin `push` ni remotos sin autorización.
- No avanzar de etapa sin autorización expresa del usuario.

## 9. Limitaciones e hipótesis principales
- **Verificado:** acceso real, ventana informativa, formulario, envío, `SIN_INFRACCIONES` real en los dos modos de visibilidad y cierre automático de Chromium (inmediato en producción; tras 3 s en desarrollo).
- **Error corregido (ETAPA 8):** falso positivo de CAPTCHA con `#whcModal` (aviso automático del sitio, sin controles). Corregido y verificado en real; detalle en `docs/ERRORES_CORREGIDOS.md`.
- **NO VERIFICADO:** extracción con multas reales; un CAPTCHA que pida interacción humana (nunca observado); reintentos y causas de red contra el sitio real; las 18 pruebas de la interfaz en WSL.
- **HIPÓTESIS:** que la tabla real con multas coincide con la plantilla oficial leída en la ETAPA 3. Si no coincide, el resultado será `RESULTADO_DESCONOCIDO` o `EXTRACCION_PARCIAL`, nunca un falso "sin multas".

## 10. Siguiente trabajo posible (requiere autorización)
1. Confirmar en Git el código de la ETAPA 8 y esta documentación (`docs/REPOSITORIO.md` §5).
2. Ejecutar `tests/test_gui.py` en WSL (`python -m pytest -q tests/test_gui.py`).
3. Validar la extracción con una placa autorizada **con** multas, si el usuario consigue una.
4. Integración con los componentes OCR y RAG del equipo (`docs/MANUAL_INTEGRACION.md`).
