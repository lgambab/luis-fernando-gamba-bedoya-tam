# Validación final — WebSearch_SIMIT (ETAPA 7)

> Alcance: **solo el módulo Web Search** del proyecto TAM. El reconocimiento de placas y la RAG no forman parte de este módulo y no están implementados: este documento **no** declara completado el proyecto general. La aprobación definitiva depende de la auditoría de Codex y la revisión de ChatGPT.

## 1. Resumen ejecutivo
El módulo es **estable y reutilizable con datos sintéticos**. Lo que hace:
- Recibe una placa, desde la terminal o desde otro programa.
- Consulta el portal con Playwright y Chromium, en modo visible o headless.
- Cierra las ventanas informativas.
- Extrae los registros.
- Devuelve un `dict` validado (contrato JSON v1.1).
- Nunca convierte un fallo en "sin infracciones".

Contra el **SIMIT real** solo hay evidencia de 3 consultas visibles a una placa autorizada sin infracciones (ETAPAS 1 y 2), hechas con una versión anterior del código. **Siguen sin verificar en el SIMIT real**:
- la extracción con infracciones;
- el modo headless;
- el CAPTCHA visible.

Estado del módulo: **APROBADO CON LIMITACIONES** (verificación final en WSL: 272/272 pruebas y tres rondas completas, §4), pendiente de la auditoría externa.

## 2. Arquitectura final
```
otro programa (OCR) ──placa──► web_search.simit.consultar_simit() ──dict v1.1──► consumidor (RAG futura)
                                   │ validacion → consulta (Playwright) → estado / extraccion → estructura
main.py (menú y CLI) ──────────────┘    registro (logging) · repeticiones (FiltroRepeticiones) · presentacion (terminal)
```
| Módulo | Responsabilidad |
|---|---|
| `simit.py` | interfaz pública; nunca lanza excepciones (fallos → `ERROR_INTERNO`) |
| `validacion.py` | normalización y validación de la placa (sin Playwright) |
| `consulta.py` | navegador, tiempos, reintentos de carga, ventanas, cierre de recursos |
| `estado.py`, `extraccion.py`, `selectores.py` | señal de resultado, lectura de tablas y selectores verificados |
| `estructura.py` | contrato JSON v1.1: construir, validar, serializar, exportar |
| `registro.py`, `repeticiones.py`, `presentacion.py` | logging, filtro de lecturas repetidas, salida legible |
| `main.py` | menú `[1]/[2]/[0]` y CLI; único lugar con `input()` |

Ambos modos comparten la misma función (`consulta._ejecutar`); solo cambian visibilidad, `slow_mo` y mensajes.

## 3. Auditoría técnica interna (ETAPA 7)
| Área | Hallazgo | Acción |
|---|---|---|
| Arquitectura y dependencias | Responsabilidades separadas. Sin ciclos: `simit` → `consulta` → `validacion`/`estado`/`extraccion`/`selectores`; `estructura` solo usa constantes. | ninguna |
| Funciones públicas | `consultar_simit`, `FiltroRepeticiones`, `validar_entrada`, `validar`/`a_json`/`desde_json`/`exportar`. Importar no abre Chromium (R1.3; test_e6_06). | ninguna |
| Menú manual | Solo se mostraba **sin ningún argumento**, así que no se podía probar a mano contra la página local sin consultar el SIMIT real. | **corregido**: el menú aparece cuando no hay placa ni `--headless`, y admite `--url`. `--url` aparece ahora en la ayuda. test_e7_04, R3.6–R3.8 |
| Pruebas y red | Ninguna prueba usaba el SIMIT, pero nada lo impedía. | **corregido**: una guarda (`tests/conftest.py`) aborta cualquier petición a `*.fcm.org.co` antes de enviarla y hace fallar la prueba. test_e7_01, 01b |
| Contrato RAG | El contrato permite distinguir satisfactoria, parcial y fallida, pero no había ningún consumidor de ejemplo. | **añadido** `examples/consumidor_modulos.py` (`obtener_placa_simulada`, `interpretar`). test_e7_02, 03 |
| `CLAUDE.md` §8 | Mostraba los estados en inglés del plan, no los del contrato v1.1. | **actualizado**: remite al contrato v1.1, con la equivalencia |
| Duplicado u obsoleto | Hay alias heredados (`PLACA_INVALIDA`, `SIN_REGISTROS`, `CON_REGISTROS`…) que se mantienen por compatibilidad y están documentados. `examples/consulta_basica.py` es un atajo a `main.py` de la ETAPA 2. Los scripts `etapa*_pruebas.sh` son evidencia histórica. | se conservan (no se borran evidencias ni herramientas de depuración) |
| Ejemplos JSON | `scripts/generar_ejemplos_json.py` reescribe `fecha_consulta` y `duracion_s`, y deja cambios en Git en cada ejecución. | la ETAPA 7 **valida** los ejemplos (test_e7_07) y no los regenera |
| Seguridad y privacidad | Sin secretos ni la placa real (R1.6). La placa va enmascarada en el JSON y en los logs. No se lee el documento del infractor. `logs/` está excluido de Git. | ninguna |
| Rutas absolutas | Ninguna en el código (R1.7). Los documentos usan la ruta documentada del proyecto en WSL. | ninguna |
| Reproducibilidad | `requirements.txt` y `requirements-lock.txt` coinciden con el entorno (R1.4). Activación desde `env -i` (R3.1). | ninguna |
| Términos de uso (E1-14) | Se revisaron las fuentes públicas (detalle en la §7). | se documenta como limitación |

## 4. Resultados de las tres rondas
| Ronda | Dónde | Resultado |
|---|---|---|
| Previa (Claude) | contenedor, Chrome del sistema + `xvfb-run` (**no** es el WSL) | Suite sin `test_entorno.py` ni la autoprueba del script de la ETAPA 2: **250 passed**, 0 failed (308 s). Script adaptado: R1 sin las comprobaciones de Git (no hay repositorio), R3.2–R3.5 y R3.8 OK, menú manual simulado con `script` OK. R3.1 falla en el contenedor porque `.venv` es un enlace. |
| R1 estática (WSL) | `scripts/etapa7_pruebas.sh`, `logs/etapa7_20261129_110243.log` | R1.1–R1.9: exit 0 (`LOCK_COINCIDE`, exclusiones de Git, sin secretos, placa real ni rutas absolutas) |
| R2 Pytest (WSL) | `python -m pytest -v -rA --junitxml=… tests`, `logs/pytest_etapa7_20261129_110243.xml` | **272 pruebas, 272 aprobadas**, 0 fallidas, 0 omitidas, 0 errores, 641,1 s |
| R3 integral (WSL, sesión `env -i`) | ídem | R3.1–R3.5, R3.8 y R3.9 OK. R3.6/R3.7 manuales: en la primera ejecución se escribió otra placa y la página local respondió `ERROR_SITIO` (correcto; sin contacto con el SIMIT). Repetidos aparte (`logs/etapa7_menu1.txt`, `logs/etapa7_menu2.txt`): desarrollo y producción → CON_INFRACCIONES, `MUL****`, C02, D12, B01; producción sin pedir Enter. La opción inválida del menú solo se verificó con entrada simulada (test_e2_menu_3_ya_no_sale, test_e7_04) |

## 5. Evidencias disponibles
- Bitácora completa con comandos y resultados por etapa: `PROGRESS.md`.
- Registros en WSL (no versionados): `logs/etapa{0..6}_*.log`, `logs/pytest_*.xml`. Los más recientes: `logs/pytest_etapa6_20261129_033156.xml` (251 passed) y `logs/etapa6_20261129_033156.log`.
- Evidencia real redactada: `docs/inspeccion_simit.md` (ETAPA 1), capturas en `logs/evidencia/`.
- Commits locales: `8f5a840` (E0), `1df3cec` (E1–E4), `fb123c2` (E5), `537f54a` (E6). No hay remotos ni push.

## 6. Matriz consolidada (ETAPAS 0 a 7)
Estados permitidos: APROBADO, FALLIDO, PARCIAL, NO VERIFICADO, NO APLICA. "sintético" significa páginas locales: **no** prueba el funcionamiento contra el SIMIT real.

| ID | Etapa | Requisito | Prueba | Resultado esperado | Resultado obtenido | Evidencia | Estado |
|---|---|---|---|---|---|---|---|
| F-01 | 0 | Entorno aislado (venv, Playwright 1.65.2, Pytest 9.2.0, Chromium en `browsers/`) | E0-01…E0-08, E0-17 | versiones exactas, sin cambios globales | coincide; `LOCK_COINCIDE` | PROGRESS R-6 | APROBADO |
| F-02 | 0 | Chromium gráfico y headless desde Python | E0-09…E0-13 | ventana y headless operan un formulario local | PASSED en ambos | PROGRESS R-6 | APROBADO |
| F-03 | 0 | Reproducibilidad en entorno limpio | E0-24; R3.1 E7 | activación desde `env -i` | E0: 17 passed; E7: `env -i` → `.venv/bin/python` y `browsers/` del proyecto (R3.1) | `logs/etapa7_20261129_110243.log` | APROBADO |
| F-04 | 1 | Formulario real, selectores y carga dinámica identificados | E1-01…E1-06, E1-10 | selectores con evidencia | `#txtBusqueda`, `#consultar`, SPA | `docs/inspeccion_simit.md` | APROBADO |
| F-05 | 1 | Contenedor de resultados **con registros** en el DOM real | E1-07, E1-09 | tabla real observada | solo plantilla oficial; sin placa con registros | PROGRESS E1 | PARCIAL |
| F-06 | 1 | CAPTCHA y restricciones identificados | E1-08 | mecanismo documentado | WeHateCaptcha resuelto por el sitio | PROGRESS E1 | APROBADO |
| F-07 | 1 | Términos de uso revisados | E1-14; §7 | revisión documentada | sin términos específicos del portal; política de datos revisada | §7 | PARCIAL |
| F-08 | 2 | Consulta real autónoma en modo visible | E2-01, E2-16 | SIN_REGISTROS sin intervención | HTTP 200, 14,9 s, modal cerrado | `logs/etapa2_20261128_224353.log` | APROBADO |
| F-09 | 2 | Menú `[1]/[2]/[0]`, validación de opciones | E2-12; test_e7_04, 04b; R3.6–R3.8 | opción inválida repregunta; 0 sale sin Chromium | R2 WSL: test_e7_04/04b y test_e2_menu_* aprobadas (incl. opción inválida, entrada simulada); manual WSL: `1` visible y `2` producción → CON_INFRACCIONES; R3.8 `0` sale | `logs/etapa7_menu1.txt`, `logs/etapa7_menu2.txt`; `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-10 | 2 | Modo desarrollo: visible, `slow_mo`, mensajes, Enter | E2-06; R3.6 | ventana observable y espera Enter | E2 real OK; E7: menú opción 1 en WSL, Enter y cierre (`logs/etapa7_menu1.txt`) | PROGRESS E2 | APROBADO |
| F-11 | 2 | Modo producción sin preguntas ni pausas | E2-07; test_e7_04b; R3.7 | JSON sin `input()` | OK (sintético) | pytest E6 | APROBADO |
| F-12 | 2/5 | Ventanas informativas: inmediata, tardía, ausente, reaparece, no cerrable | test_e2_05…08b, test_e5_08…10 | se cierran o `ERROR_MODAL` | PASSED; real: inmediata/tardía cerrada | pytest E6; PROGRESS E2 | APROBADO |
| F-13 | 2/5 | CAPTCHA → intervención humana, sin evasión ni reintento | test_e5_11; R3.4 | `REQUIERE_INTERVENCION_HUMANA` | PASSED (sintético); no observado en real | pytest E6 | PARCIAL |
| F-14 | 3 | Extracción: una, varias, sin infracciones, parcial, campos y códigos ausentes, montos y fechas | test_e3_*, test_e4_01…10 | campos tipados; ausentes = null | PASSED (sintético) | pytest E6 | APROBADO |
| F-15 | 3 | Extracción con infracciones **reales** coincide con lo visible | E3-14, E4-17 | comparación terminal vs SIMIT | no ejecutada (sin autorización ni placa con registros) | — | NO VERIFICADO |
| F-16 | 3 | Headless contra el SIMIT real | E3-15 | resultado igual al visible | no ejecutada | — | NO VERIFICADO |
| F-17 | 3/5 | Cambio de estructura HTML, resultados desconocidos | test_e5_12, 14; test_e3_estructura_inesperada | `RESULTADO_DESCONOCIDO`, nunca "sin infracciones" | PASSED | pytest E6 | APROBADO |
| F-18 | 4 | Contrato JSON v1.1: estructura, coherencia, validador | test_e4_*, Codex 1–3 | error ⇔ fallo; fallidas con null | PASSED | pytest E6; PROGRESS E4 | APROBADO |
| F-19 | 4 | Serialización, deserialización y exportación opcional | test_e4_11…13b | ida y vuelta sin pérdida; no sobrescribe | PASSED | pytest E6 | APROBADO |
| F-20 | 5 | Entradas: válida, inválida, vacía, None, minúsculas y separadores | test_e5_01_02, 01b; R3.4 | normaliza o `ENTRADA_INVALIDA` sin Chromium | PASSED | pytest E6 | APROBADO |
| F-21 | 5 | Errores de conexión, navegación, DNS, redirección, HTTP | test_e5_03…05b; R3.4 | estado y causa precisos | PASSED (sintético) | pytest E6 | APROBADO |
| F-22 | 5 | Errores contra el SIMIT real | E5-22 | — | prohibido provocarlos | — | NO APLICA |
| F-23 | 5 | Timeouts por fase y límite global | test_e5_06…06d; R3.4 | `TIEMPO_AGOTADO` con causa | PASSED | pytest E6 | APROBADO |
| F-24 | 5 | Reintentos limitados; nunca tras enviar; nunca ante bloqueo o CAPTCHA | test_e5_16…17c | ≤ N en la carga | PASSED | pytest E6 | APROBADO |
| F-25 | 5 | Cierre inesperado del navegador e interrupción (Ctrl+C) | test_e5_04e, 18b | `navegador_cerrado`; código 130 y sin procesos | PASSED | pytest E5/E6 | APROBADO |
| F-26 | 5 | Liberación de recursos | fixture autouse (todas las pruebas); R3.9 | 0 procesos de `browsers/` | `NINGUN_PROCESO_RESTANTE` en E2–E6 | logs E2–E6 | APROBADO |
| F-27 | 5 | Logging sin placa completa, configurable | test_e5_20b, 20c | niveles; archivo solo si se pide | PASSED | pytest E6 | APROBADO |
| F-28 | 6 | Función importable; importar no abre Chromium ni consulta | test_e6_06; R1.3 | silencioso | PASSED | pytest E6 | APROBADO |
| F-29 | 6 | CLI `--placa`: JSON en stdout, códigos de salida | test_e6_03…05 | stdout = un JSON | PASSED | pytest E6 | APROBADO |
| F-30 | 6 | Detecciones repetidas: placa + fuente, sin `ERROR_INTERNO` | test_e5_17c, 17d, e6_07; R3.3 | reutiliza dentro de la ventana | PASSED | pytest E6 | APROBADO |
| F-31 | 6/7 | Otro programa: placa sintética → función → resultado procesado sin intervención | test_e6_01, 02, e7_02; R3.2 | 4 tipos de resultado correctos | R3.2: 4 resultados (satisfactoria ×2, parcial, fallida) sin intervención; test_e7_02 aprobada | `logs/etapa7_20261129_110243.log`; `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-32 | 7 | Consumo por la RAG: satisfactoria, parcial y fallida; fallida ≠ sin multas | test_e7_03 (todos los estados) | `tiene_infracciones` nunca es `false` si falló | test_e7_03 (10 estados) aprobada en WSL | `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-33 | 7 | Misma información en ambos modos (con ventana informativa) | test_e4_14, e7_05; R3.5 | igual salvo fecha y diagnóstico | R3.5: igual en ambos modos (C02, D12, B01); test_e7_05 aprobada | `logs/etapa7_20261129_110243.log`; `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-34 | 7 | Las pruebas no contactan el SIMIT | guarda autouse; test_e7_01, 01b; R1.8 | 0 intentos | R1.8 OK; test_e7_01/01b aprobadas; guarda activa en las 272 pruebas sin intentos | `logs/etapa7_20261129_110243.log`; `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-35 | 7 | Documentación sin archivos ni opciones inventadas | test_e7_06 | rutas y opciones existen | test_e7_06 (4 documentos) aprobada | `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-36 | 7 | Git: exclusiones, sin secretos, sin rutas absolutas | R1.5–R1.7 | todo excluido y limpio | R1.5–R1.7 exit 0 | `logs/etapa7_20261129_110243.log` | APROBADO |
| F-37 | 7 | Regresión completa de las ETAPAS 0 a 7 en WSL | R2 | 0 fallidas | 272 pruebas: 272 aprobadas, 0 fallidas, 0 omitidas, 0 errores (641,1 s) | `logs/pytest_etapa7_20261129_110243.xml` | APROBADO |
| F-38 | 7 | Consultas reales en la ETAPA 7 (sin y con infracciones, visible y headless) | §8 del encargo | solo con autorización expresa | no autorizadas; no ejecutadas | — | NO VERIFICADO |
| F-39 | — | OCR real y RAG | — | fuera del alcance del módulo | no implementados por instrucción | — | NO APLICA |

Totales (39 requisitos): **31 APROBADO**, **3 PARCIAL**, **0 FALLIDO**, **3 NO VERIFICADO** (todos dependen de consultas reales autorizadas), **2 NO APLICA**.

## 7. Requisitos incumplidos o pendientes
| Pendiente | Clasificación | Impacto |
|---|---|---|
| Extracción con infracciones reales (F-05, F-15) | **bloqueante para declarar funcional la consulta real con multas**; no bloquea la integración | si el DOM real difiere de la plantilla, el resultado será `RESULTADO_DESCONOCIDO` o `EXTRACCION_PARCIAL`, nunca un falso "sin infracciones" |
| Headless contra el SIMIT real (F-16) | pendiente | la integración prevé `headless=True`; el sitio podría comportarse distinto |
| CAPTCHA visible en el real (F-13) | pendiente | se detiene con `REQUIERE_INTERVENCION_HUMANA`; no se puede forzar sin provocar al sitio |
| El código actual nunca se ha ejecutado contra el SIMIT real (desde la ETAPA 2) | pendiente | mismo riesgo que los anteriores; requiere 1–2 consultas autorizadas |
| Términos de uso (F-07) | pendiente / limitación | No se encontraron términos específicos del portal. La [política de datos de la FCM](https://www.fcm.org.co/politica-de-datos/) trata los datos personales (Ley 1581 de 2012) y no menciona el uso automatizado. Las [preguntas frecuentes del SIMIT](https://www.fcm.org.co/preguntas-frecuentes-simit/) indican que cualquier ciudadano puede consultar, sin hablar de límites. Mantener: bajo volumen, placas autorizadas, sin datos personales |

## 8. Compatibilidad con otros módulos
- **OCR:** entrega `str` o `None` a `consultar_simit(placa, headless=True)`, o a `FiltroRepeticiones.consultar` si hay varios fotogramas. No hay `input()`, archivos ni excepciones. Ver `docs/MANUAL_INTEGRACION.md` (antes `manual_integracion.md`).
- **RAG:** lee `estado_consulta`, `consulta_exitosa`, `tiene_infracciones`, `infracciones[].codigo_infraccion` y los demás campos, `error` y `advertencias`. Clasificación de referencia: `interpretar()` en `examples/consumidor_modulos.py`. No hay interpretación jurídica.

## 9. Conclusión técnica
El módulo cumple los requisitos de diseño, contrato, robustez, modularización e integración **con datos sintéticos** y está preparado para integrarse con el OCR y la RAG. Para declararlo funcional contra el SIMIT real hacen falta, como mínimo, una consulta autorizada con infracciones (visible) y una headless. La verificación final en WSL se completó (272/272; rondas 1 a 3, con los pasos manuales repetidos), así que se puede proponer la versión estable `v1.0-websearch` (§10).

## 10. Propuesta de versión estable (requiere autorización)
1. Commit local de la ETAPA 7 con la lista exacta de archivos.
2. Etiqueta anotada local `v1.0-websearch` ("Web Search SIMIT: validado con datos sintéticos; real parcial").
3. Sin push ni repositorio remoto.

## 11. Actualización posterior (ETAPA 8, cierre documental)
Esta matriz refleja el cierre de la ETAPA 7 y no se reescribe. Cambios observados después (detalle en `PROGRESS.md`, ETAPA 8, y en `docs/INFORME_FINAL.md`):
- F-16 (headless contra el SIMIT real): consulta real invisible desde `gui.py` → `SIN_INFRACCIONES` (2026-11-29). Resuelto para el caso sin registros.
- "El código actual nunca se ha ejecutado contra el SIMIT real": resuelto (diagnóstico y 4 consultas reales desde `gui.py`).
- Sin cambios: F-05 (PARCIAL) y F-15 (NO VERIFICADO), extracción con infracciones reales; F-13 (PARCIAL), CAPTCHA visible en el sitio real; F-07 (PARCIAL), términos de uso.
- Los manuales cambiaron de nombre: `docs/MANUAL_PRUEBAS.md` y `docs/MANUAL_INTEGRACION.md`.
