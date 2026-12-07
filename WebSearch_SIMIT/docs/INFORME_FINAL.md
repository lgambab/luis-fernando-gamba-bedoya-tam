# Informe final — WebSearch_SIMIT (ETAPAS 0 a 8)

Fecha de cierre documental: 2026-11-29. Fuentes: `PROGRESS.md`, `docs/validacion_final.md`, `git log` y registros de `logs/` (no versionados). No se ejecutaron consultas ni pruebas nuevas para este informe.

## 1. Resumen
WebSearch_SIMIT consulta, para una placa autorizada, el portal oficial del SIMIT con Playwright + Chromium y devuelve un `dict`/JSON validado (contrato v1.1). Se usa desde otro programa (`web_search.simit.consultar_simit`), desde la terminal (`main.py`) o desde una ventana (`gui.py`). No usa IA, API Keys ni servicios comerciales en tiempo de ejecución.

- **Validado con datos sintéticos:** 272/272 pruebas en WSL (ETAPA 7) y 18 pruebas de la interfaz en el contenedor de Claude (ETAPA 8).
- **Validado contra el SIMIT real:** acceso, ventana informativa, formulario, envío y `SIN_INFRACCIONES` con una placa autorizada sin registros, en los modos visible e invisible, con cierre automático de Chromium.
- **Corregido y verificado en real:** falso positivo de CAPTCHA con el aviso automático `#whcModal` (`docs/ERRORES_CORREGIDOS.md`).
- **No validado contra el SIMIT real:** la extracción de multas (la placa autorizada no tiene registros) y un CAPTCHA que pida interacción humana.

## 2. Historia por etapa
| Etapa | Objetivo | Resultado principal | Pruebas (WSL salvo indicación) | Commit |
|---|---|---|---|---|
| 0 Entorno | navegador controlado desde Python, aislado | `.venv` (Python 3.14.4), Playwright 1.65.2, Chromium 159 en `browsers/`, activación reproducible, 3 rondas | 17 passed (24/24 requisitos) | `8f5a840` |
| 1 Inspección | identificar el formulario y las restricciones | `#txtBusqueda`, `#consultar`, `#modalInformation`, CAPTCHA de prueba de trabajo `#whcModal` (se resolvió solo), servicio `estadocuenta/consulta` solo observado (`docs/inspeccion_simit.md`) | 11/14 requisitos aprobados, 2 parciales, 1 pendiente | `1df3cec` |
| 2 Automatización | consulta autorizada reproducible, visible | menú, modos, cierre de ventanas con `add_locator_handler`, detención ante CAPTCHA; 3 consultas reales visibles, sin registros (14,9 s la de R2) | 61 | `1df3cec` |
| 3 Extracción | datos que coinciden con lo visible | selectores de la plantilla oficial, estados de resultado, extracción pura (`docs/extraccion_resultados.md`); D-05: `SOLO_ACUERDOS_PAGO` | 97 | `1df3cec` |
| 4 JSON | contrato sin ambigüedad éxito/error | contrato v1.0, `validar()`, 10 ejemplos sintéticos; auditoría de Codex (3 inconsistencias corregidas) | 148 → 154 | `1df3cec` |
| 5 Robustez | errores sin falsos negativos | contrato v1.1, `error.causa`, `Tiempos`, reintentos de carga, `ERROR_INTERNO`, logging, `FiltroRepeticiones`, Ctrl+C | 228 → 239 | `fb123c2` |
| 6 Integración | función importable y CLI | `web_search/validacion.py`, importación sin Playwright, `simit.py` sin excepciones, corrección del falso positivo del escaneo R1.7 | 251 | `537f54a` |
| 7 Validación | pruebas diferenciadas y documentación | guarda de red, manuales, matriz de 39 requisitos, 3 rondas | **272/272** (641,1 s) | `9854039`, etiqueta `v1.0-websearch` |
| 8 Interfaz y operación real | ventana y consulta real | `gui.py` (Tkinter, hilo + cola), nivel `OK`, indicador REAL/SIMULADO, `scripts/diagnostico_simit.py`, cierre automático de Chromium; consultas reales `SIN_INFRACCIONES` en ambos modos | 18 GUI + 271 regresión, **solo contenedor** | **sin confirmar** |

Revisiones externas: auditoría independiente de la ETAPA 2 (7 hallazgos corregidos), auditoría de Codex en la ETAPA 4 y supervisión de ChatGPT en todas las etapas, con el material que compartió el usuario.

## 3. Evolución de las pruebas
| Momento | Pruebas | Entorno | Evidencia |
|---|---|---|---|
| ETAPA 0 | 17 passed | WSL | `logs/verificacion_20261128_190601.log` |
| ETAPA 2 | 61 | WSL | `logs/pytest_etapa2_*.xml` |
| ETAPA 3 | 97 | WSL | `logs/pytest_etapa3_20261128_235636.xml` |
| ETAPA 4 | 148; 154 tras la auditoría de Codex | WSL | `logs/pytest_etapa4_20261129_003129.xml`, `logs/pytest_codex_e4.xml` |
| ETAPA 5 | 228; 239 tras la revisión | WSL | `logs/pytest_etapa5_*.xml`, `logs/pytest_e5_revision.xml` |
| ETAPA 6 | 251 | WSL | `logs/pytest_etapa6_20261129_033156.xml` |
| ETAPA 7 | 272/272 | WSL | `logs/pytest_etapa7_20261129_110243.xml` |
| ETAPA 8 | 271 regresión + 18 interfaz | contenedor de Claude (no es el WSL) | `PROGRESS.md`, E8 |
| Recolección actual | 290 | — | `pytest --collect-only` (sin ejecutar) |

## 4. Rendimiento medido (solo mediciones reales)
| Medición | Valor | Fuente |
|---|---|---|
| Consulta real visible (ETAPA 2, código anterior) | 14,9 s | `PROGRESS.md`, E2 R2 |
| Diagnóstico: Chromium iniciado / portada HTTP 200 / formulario / ventana cerrada | 4,1 s / 7,7 s / 8,0 s / 8,8 s | `logs/diagnostico_simit_20261129_114409.log` |
| `gui.py` producción (12:06): inicio de carga / página cargada / fin | 4,2 s / 7,0 s / 11,9 s | `logs/gui_real_20261129_120656.log` |
| `gui.py` desarrollo, `slow_mo` 500 (12:06): inicio de carga / página cargada / fin | 3,6 s / 9,4 s / 13,6 s | ídem |
| `gui.py` producción (12:14): página cargada / fin / navegador cerrado | 4,6 s / 7,6 s / 7,7 s | `logs/gui_real_20261129_121449.log` |
| `gui.py` desarrollo (12:14): página cargada / fin / pausa 3 s / navegador cerrado | 6,0 s / 11,5 s / — / 14,7 s | ídem |
| Validación automática del sitio (`#whcModal`, aviso sin controles) | 1,3 s / 2,3 s / 3,2 s (3 apariciones) | `logs/gui_real_20261129_143344.log`, `logs/gui_real_20261129_143529.log` |
| `gui.py` tras la corrección (5 consultas, 14:33–14:35) | 12,3 s a 17,4 s hasta el resultado | ídem |
| Suite completa en WSL (272 pruebas) | 641,1 s | `logs/pytest_etapa7_20261129_110243.xml` |

Son mediciones aisladas de una sola placa y una sola red: no son promedios ni garantías. No se midieron consumo de memoria ni de CPU.

## 5. Matriz consolidada
- ETAPAS 0–7 (`docs/validacion_final.md` §6, al cierre de la ETAPA 7): 39 requisitos, 31 APROBADO, 3 PARCIAL, 0 FALLIDO, 3 NO VERIFICADO, 2 NO APLICA.
- ETAPA 8 (`PROGRESS.md`, actualizada al cierre):

| ID | Requisito | Estado |
|---|---|---|
| E8-01 | Causa del "no entra al SIMIT" (la prueba manual usaba la página local sin indicarlo) | APROBADO |
| E8-02 | Acceso real a la portada con el código actual | APROBADO (diagnóstico real) |
| E8-03 | Tkinter en WSL | APROBADO (instalado por el usuario; la interfaz abrió en WSL) |
| E8-04 a E8-10 | Componentes, validación, modos, consultas simuladas, registro, concurrencia, importación sin Tkinter | APROBADO (solo contenedor) |
| E8-11 | Pruebas de la interfaz y regresión en WSL | NO VERIFICADO |
| E8-12 | Consulta real visible desde la interfaz | APROBADO (`SIN_INFRACCIONES`) |
| E8-13 | Consulta real invisible desde la interfaz | APROBADO (`SIN_INFRACCIONES`) |
| E8-14 | Cierre automático de Chromium en uso real | APROBADO (`logs/gui_real_20261129_121449.log`) |
| E8-15 | Sin falso positivo de CAPTCHA ante el aviso automático `#whcModal` | APROBADO (corregido en `a059115`; 3 apariciones reales resueltas por el sitio en 1,3–3,2 s, `logs/gui_real_20261129_143344.log` y `logs/gui_real_20261129_143529.log`) |

## 6. Limitaciones (comprobadas) e hipótesis (no comprobadas)
**Limitaciones comprobadas**
1. Solo se ha consultado una placa autorizada, sin registros. Ninguna consulta real con multas.
2. Cada consulta abre y cierra su propio Chromium: varios segundos por consulta; no apta para cada fotograma sin `FiltroRepeticiones`.
3. Solo se extrae la primera infracción de cada fila (la tabla no muestra más).
4. `/mnt/c` es más lento que el disco Linux; se mantiene por requisito del proyecto.
5. `FiltroRepeticiones` vive en la memoria del proceso.
6. Una redirección legítima a otro host se reportaría como `redireccion_inesperada`.
7. No se encontraron términos de uso específicos del portal (`docs/validacion_final.md` §7).

**Hipótesis (requieren evidencia real)**
1. La tabla real con multas coincide con la plantilla oficial (`#multaTable`, celdas `data-label`). Si no, el resultado será `RESULTADO_DESCONOCIDO` o `EXTRACCION_PARCIAL`, nunca un falso "sin multas".
2. Un CAPTCHA que pida interacción humana mostraría un control dentro de `#whcModal` (`CONTROLES_CAPTCHA`). En uso real solo se ha visto el aviso automático sin controles, que el sitio cierra solo.
3. Las causas de red, HTTP y reintentos se comportan contra el sitio real como con los servidores locales.

## 7. Conclusión
El módulo está completo para su alcance, integrado con una interfaz gráfica y verificado contra el SIMIT real para el caso sin infracciones en ambos modos. Para declarar funcional la extracción real hace falta, con autorización, una placa autorizada con multas. Queda pendiente confirmar en Git el código de la ETAPA 8 y esta documentación (`docs/REPOSITORIO.md` §5).
