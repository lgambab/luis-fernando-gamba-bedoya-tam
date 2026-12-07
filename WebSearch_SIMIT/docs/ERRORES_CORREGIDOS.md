# Errores corregidos — WebSearch_SIMIT

Registro de los defectos reales encontrados durante el desarrollo: síntoma, evidencia, causa, corrección y verificación. Las fuentes son `PROGRESS.md` y los registros de `logs/`, que no se versionan. La placa aparece siempre enmascarada.

## EC-01 · Falso positivo de CAPTCHA con `#whcModal` (ETAPA 8) — **CORREGIDO Y VERIFICADO EN REAL**

| Aspecto | Detalle |
|---|---|
| Fecha | 2026-11-29, 14:09 (America/Bogota) |
| Síntoma | Consulta real desde `gui.py`, modo desarrollo: «Consulta fallida — El sitio pide verificación humana (CAPTCHA)». Estado `REQUIERE_INTERVENCION_HUMANA`, causa `captcha`, etapa `carga`, a los 9,0 s. La consulta anterior, en producción, había dado `SIN_INFRACCIONES` |
| Evidencia | `logs/gui_real_20261129_140910.log`: `#modalInformation` cerrada a los 8,9 s y `deteniendo la consulta: El sitio pide verificación humana (CAPTCHA)` a los 9,0 s, **antes de escribir la placa** |
| Causa | En el SIMIT real, `#whcModal` es el aviso automático de WeHateCaptcha: «¡Espera un momento! Estamos realizando algunas validaciones para la seguridad de tu información», con una barra de progreso animada y **sin ningún control** (DOM real de la ETAPA 1, `logs/etapa1/20261128_220724/dom_renderizado.html`). El navegador resuelve solo la prueba de trabajo: en la ETAPA 1, los desafíos bajaron de 5 a 4 sin interacción. El código de la ETAPA 2 trataba **cualquier** aparición visible de `#whcModal` como un CAPTCHA que pide a una persona. Además, Playwright considera visible un elemento con opacidad 0, por ejemplo un modal en transición |
| Por qué no apareció antes | Es intermitente: depende de si el sitio necesita validar en ese momento. En las consultas anteriores no se mostró mientras el programa actuaba |
| Corrección | Commit `a059115`, «ETAPA 8: corrige el falso positivo de CAPTCHA (#whcModal sin controles)»: `web_search/selectores.py` (`CONTROLES_CAPTCHA`), `web_search/consulta.py` (`manejar_captcha`, `ESPERA_VALIDACION_MS` = 30 s), `web_search/estado.py` (mismo criterio al esperar el resultado) |
| Regla nueva | `#whcModal` visible **con** un control interactivo (`input`, `select`, `textarea`, `button`, `iframe`, `a[href]`, `canvas`, `[contenteditable]`) → `REQUIERE_INTERVENCION_HUMANA` inmediato. **Sin** controles → se espera, sin tocar nada, a que el propio sitio lo cierre (máx. 30 s, dentro del límite global). Si no lo cierra → `REQUIERE_INTERVENCION_HUMANA` («La validación de seguridad del sitio no terminó a tiempo») |
| Lo que **no** hace | No pulsa, no oculta, no resuelve ni omite el CAPTCHA, y no llama al servicio del CAPTCHA. El sitio termina su propia validación igual que con una persona |
| Pruebas existentes | En el contenedor de Claude (no en WSL): las 10 pruebas de CAPTCHA aprobadas. `test_consulta_simulada.py` y `test_extraccion.py`: 79 aprobadas y 1 fallida, la autoprueba de la ETAPA 2, que depende de `.venv`. La página simulada tiene un botón dentro de `#whcModal`, así que sigue dando `REQUIERE_INTERVENCION_HUMANA`. No se crearon pruebas ni páginas nuevas |
| Verificación real | 2026-11-29, 14:33–14:35, `gui.py`, placa autorizada: 5 consultas (2 en desarrollo y 3 en producción), todas `SIN_INFRACCIONES`. El aviso apareció 3 veces: `validación de seguridad del sitio en curso (#whcModal sin controles)` → `[OK] validación … terminada` en 3,2 s, 2,3 s y 1,3 s. Registros: `logs/gui_real_20261129_143344.log` y `logs/gui_real_20261129_143529.log` |
| Pendiente | Nunca se ha observado un CAPTCHA que pida interacción humana. Si aparece, la regla lo detiene, pero esa situación no está verificada en real |

Ejemplo del registro tras la corrección (producción, `logs/gui_real_20261129_143529.log`):
```
[OK] [  7.0s] Página cargada (HTTP 200)
[INFO] [  8.5s] validación de seguridad del sitio en curso (#whcModal sin controles); se espera a que el propio sitio la termine (máx. 30 s)
[OK] [  9.9s] validación de seguridad del sitio terminada (1.3 s)
[INFO] [ 10.1s] espera_resultado: Esperando resultados (registros, ausencia de registros, error o CAPTCHA)
[INFO] [ 12.3s] fin: SIN_INFRACCIONES, etapa 'resultado', 12.3 s, reintentos 0 — No tienes comparendos ni multas registradas en Simit
```

## Otros defectos corregidos (resumen; detalle en `PROGRESS.md`)
| ID | Etapa | Síntoma | Causa | Corrección |
|---|---|---|---|---|
| EC-02 | 8 | «No entra al SIMIT» | La prueba manual de la ETAPA 7 usaba a propósito la página local (`--url file://…`), pero la pantalla no lo indicaba | Indicador de fuente: franja verde o amarilla en `gui.py`, línea `Fuente:` en `main.py` y `Entrando al SIMIT` / `a la página local` en el registro |
| EC-03 | 8 | Las pruebas de la interfaz no veían el registro de la terminal | El manejador apuntaba a un `stderr` anterior a la captura de pytest | `TerminalHandler` escribe siempre en el `sys.stderr` vigente |
| EC-04 | 8 | El estado «Consulta terminada» se sobrescribía | El registro propio de la interfaz llegaba a la línea de estado | `ColaHandler` ignora `web_search.gui` |
| EC-05 | 8 | Texto «Entrando a el SIMIT» | Concatenación gramatical | «Entrando al SIMIT» |
| EC-06 | 6 | Falso positivo del control R1.7 (búsqueda de secretos) | El patrón coincidía consigo mismo y con la bitácora | El patrón exige un valor tras la palabra clave |
| EC-07 | 5 | Ctrl+C podía dejar el programa colgado en WSL | El proceso auxiliar de Playwright recibía SIGINT antes de que Python cerrara el navegador | SIGINT ignorado en el auxiliar y `handle_sigint=False` (`docs/manejo_errores.md` §7) |
| EC-08 | 4 | 3 inconsistencias del contrato JSON | Auditoría de Codex | Corregidas (`PROGRESS.md`, E4) |
| EC-09 | 2 | 7 hallazgos de la auditoría independiente | Auditoría de la ETAPA 2 | Corregidos (`PROGRESS.md`, E2) |

Los problemas de entorno, como la falta de `python3-tk` en WSL, que instaló el usuario, no son defectos del código y no se listan aquí.
