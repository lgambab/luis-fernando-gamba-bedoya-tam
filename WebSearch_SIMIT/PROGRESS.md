# PROGRESS.md — Bitácora del proyecto WebSearch_SIMIT

## Etapa actual
> **Estado vigente (2026-11-29):** ETAPA 8 lograda y cierre documental; ver las secciones finales de esta bitácora y `docs/CONTEXTO_MAESTRO.md`. Las líneas siguientes son el registro histórico de cada etapa.

**ETAPA 0: preparación del entorno.** Estado: **COMPLETADA** (24/24 aprobados, verificación V2 del 2026-11-28 19:06, aprobada por la revisión externa con observaciones menores).
**ETAPA 1: inspección del SIMIT.** Estado: **COMPLETADA CON PENDIENTES MENORES**. 11 de 14 requisitos aprobados, 2 parciales y 1 pendiente; ver la sección *ETAPA 1*. Aprobada por el usuario para continuar.
**ETAPA 2: automatización básica.** Estado: **APROBADA CON OBSERVACIONES** (usuario, 2026-11-28): 44 pruebas específicas y 61 totales aprobadas en WSL. Hay casos pendientes (ver *E2. Cierre*). Aprobada por el usuario para continuar.
**ETAPA 3: extracción de resultados.** Estado: **VERIFICADA CON DATOS SINTÉTICOS EN WSL** (R2 del 2026-11-28 23:56: `fallos=0`, 97/97 Pytest). **Pendiente: evidencia real con multas.** Espera la auditoría (Codex) y la aprobación (ChatGPT). No se avanza a la ETAPA 4.
Fecha de inicio: 2026-11-28 (America/Bogota).

## Restricción de ejecución detectada (decisión técnica D-01)
Claude trabaja desde una sesión enlazada al equipo mediante la app de escritorio:
- La consola directa de Claude es una VM aislada de la app, **no** el Ubuntu/WSL del usuario. Un `.venv` creado allí no serviría en WSL.
- El control del computador solo permite usar las terminales (Ubuntu) en modo "clic": no puede escribir comandos.

Por eso Claude escribe los archivos en `C:\WebSearch_SIMIT` mediante el enlace de carpetas.
El usuario ejecuta **un único script** (`scripts/etapa0_setup.sh`) en Ubuntu, sin sudo.
El script deja toda la salida real en `logs/`, y Claude la lee para diagnosticar y documentar.
Ningún resultado de esta bitácora se marcará como aprobado sin esa evidencia.

## Archivos creados por Claude (antes de la ejecución)
| Archivo | Propósito |
|---|---|
| `scripts/etapa0_setup.sh` | Inspección, venv, instalación local, diagnóstico de dependencias y rondas 1–3 |
| `scripts/activar_entorno.sh` | Activación reproducible (`.venv` + `PLAYWRIGHT_BROWSERS_PATH`) |
| `tests/conftest.py` | Rutas y control automático de procesos Chromium (Prueba 09) |
| `tests/test_entorno.py` | Pruebas 01–07 y 09 (la 08 es la propia ejecución de pytest) |
| `tests/fixtures/formulario_prueba.html` | Página local sintética: campo, botón y contenedor de resultados |
| `examples/demo_navegador_visible.py` | Demostración visual manual |
| `web_search/__init__.py` | Reserva del paquete, sin lógica |
| `docs/README.md` | Descripción de la carpeta docs |
| `pytest.ini`, `.gitignore`, `.gitattributes` | Configuración |
| `CLAUDE.md`, `README.md`, `PROGRESS.md` | Documentación |

Los archivos `requirements.txt` y `requirements-lock.txt` los **genera el script** a partir de lo realmente instalado.

## Cambios a la estructura propuesta (justificados)
- `scripts/`: alberga el instalador y el script de activación exigido para reproducir la configuración sin tocar archivos globales.
- `logs/` (ignorado por Git): guarda la evidencia de ejecución y las capturas de la página sintética.
- `tests/fixtures/`: página HTML controlada para las pruebas.
- `requirements-lock.txt`: árbol completo de dependencias para reproducibilidad exacta. `requirements.txt` conserva solo las dependencias directas.
- `pytest.ini`, `.gitattributes`: configuración de pytest y finales de línea LF para los scripts editados desde Windows.

## Pendiente de ejecución
Las secciones de entorno detectado, versiones, comandos, resultados, errores y matriz se completarán con la salida real de `logs/`.

---

# Reanudación (2026-11-28, 18:49)

## R-1. Registro original (conservado)
`logs/etapa0_20261128_182523.log` se interrumpió durante `pip install playwright pytest`. Hasta ese punto había registrado:
- **Sistema:** Ubuntu 26.04.1 LTS, kernel 6.18.33.2-microsoft-standard-WSL2, x86_64.
- **WSL y gráficos:** WSL 2.7.12.0, WSLg 1.0.73.2, Windows 10.0.26200.9974; `DISPLAY=:0`, `WAYLAND_DISPLAY=wayland-0`, `/mnt/wslg` presente.
- **Herramientas:** Python 3.14.4 (`/usr/bin/python3`), pip del sistema 25.1.1, venv y ensurepip disponibles, Git 2.53.0, Claude Code 2.1.332.
- **Disco C:** `/mnt/c` montado como 9p/drvfs con permisos rw; 68 GB libres (86 % usado); escritura en el proyecto comprobada.
- **Instalaciones previas:** sin Playwright, pytest, greenlet ni pyee globales; sin `~/.cache/ms-playwright`.
- **`.venv`:** creado con symlinks. `prefix=/mnt/c/WebSearch_SIMIT/.venv`, `base_prefix=/usr`, pip dentro de `.venv`; pip actualizado a 26.3 solo en `.venv`.

## R-2. Actividades realizadas por el USUARIO (evidencia externa, supervisada por ChatGPT)
No las ejecutó Claude y se registran tal como las informó el usuario:
- **Instalación completada:** pip 26.3, playwright 1.65.2, pytest 9.2.0 y Chromium, Chromium Headless Shell (rev. 1255) y FFmpeg (rev. 1013) en `browsers/`.
- **`pip check`:** `No broken requirements found.`
- **Error inicial:** Chromium no arrancaba porque faltaba `libnspr4.so`.
- **Solución:** `python -m playwright install-deps chromium`, con sudo y autorizada por el usuario. Instaló 19 paquetes del sistema, entre ellos libnspr4 y libnss3, sin eliminar ni actualizar paquetes existentes.
- **Comprobación posterior:** `ldd` sin bibliotecas faltantes en Chromium y Headless Shell.
- **Prueba de navegación a example.com:** modo gráfico y headless con HTTP 200 y título "Example Domain"; total de fallos 0.
- **Prueba de automatización:** página local con placa ficticia ABC123; escritura, clic, extracción ("Consulta simulada para ABC123") y cierre aprobados.

## R-3. Verificado por CLAUDE (lectura directa de archivos en C:\WebSearch_SIMIT)
| Comprobación | Evidencia |
|---|---|
| Paquetes en `.venv` | dist-info: greenlet 3.5.6, iniconfig 2.3.1, packaging 26.4, pip 26.3, playwright 1.65.2, pluggy 1.7.0, pygments 2.21.0, pytest 9.2.0 |
| Aislamiento | `.venv/pyvenv.cfg`: `include-system-site-packages = false`, `version = 3.14.4` |
| Navegadores | `browsers/`: `chromium-1255`, `chromium_headless_shell-1255`, `ffmpeg-1013`, `.links/` |
| Vínculo browsers ↔ venv | `browsers/.links/b473b3f3…` → `/mnt/c/WebSearch_SIMIT/.venv/.../playwright/driver/package` |
| `requirements.txt` | no existía, porque el script se interrumpió antes de generarlo; lo creó Claude a partir de los dist-info |

**Discrepancia 1.65.2 / 1.65.1, resuelta sin corrección:** `playwright/_repo_version.py` = 1.65.2, que es la versión del paquete Python. En cambio, `driver/package/package.json` = `playwright-core` 1.65.1, el driver Node que incluye el paquete. El listado de navegadores informa la versión del driver. `browsers.json` exige chromium 1255, headless shell 1255 y ffmpeg 1013, que coinciden con lo instalado. Es el desfase habitual entre el binding Python y el driver incluido, así que no se necesita ninguna acción.

## R-4. Cambios de Claude en la reanudación
| Archivo | Cambio |
|---|---|
| `requirements.txt` | creado con las dependencias directas: playwright==1.65.2, pytest==9.2.0 |
| `requirements-lock.txt` | creado con el árbol completo, derivado de los dist-info; `verificar_etapa0.sh` lo compara con `pip freeze` |
| `tests/test_entorno.py` | añadida la Prueba 10 (activación en un shell limpio sin variables previas); el resto no cambió |
| `scripts/verificar_etapa0.sh` | nuevo: rondas 1–3 **sin instalar nada**; registra todo en `logs/verificacion_*.log` |
| `README.md`, `PROGRESS.md` | actualizados |

`scripts/etapa0_setup.sh` se conserva como procedimiento de instalación desde cero. No se recreó `.venv` ni se reinstaló nada.

## R-5. Limitación de ejecución (D-01, vigente)
Claude no puede escribir en la terminal de WSL. La VM aislada de la app tampoco sirve para esto, porque `.venv/bin/python` apunta a `/usr/bin/python3` de WSL. Por eso el usuario debe ejecutar la verificación:
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/verificar_etapa0.sh
```

## R-6. Matriz de verificación — ETAPA 0
Ext = evidencia externa del usuario. Cl = verificado por Claude leyendo archivos. Log = `logs/etapa0_20261128_182523.log`. V1 = `logs/verificacion_20261128_185729.log` (R1/R2/R3 = rondas) y `logs/pytest_ronda{2,3}_20261128_185729.xml`. V2 = `logs/verificacion_20261128_190601.log` y `logs/pytest_ronda{2,3}_20261128_190601.xml`.

| ID | Requisito | Comando o prueba | Esperado | Obtenido | Evidencia | Estado |
|---|---|---|---|---|---|---|
| E0-01 | SO identificado | `cat /etc/os-release`, `uname -a`, `wsl.exe --version` | Datos reales | Ubuntu 26.04.1, WSL2 2.7.12, x86_64 | Log | APROBADO |
| E0-02 | Python y pip | `python3 --version`; `.venv/bin/python -m pip --version` | Python ≥3.9; pip en .venv | 3.14.4; pip 26.3 en .venv | Log + Cl (dist-info) | APROBADO |
| E0-03 | Disco C accesible | `mount`, `df -h`, escritura con mktemp | rw y escritura | 9p rw; ESCRITURA_OK; 68 GB libres | Log | APROBADO |
| E0-04 | Directorio del proyecto | listado de `C:\WebSearch_SIMIT` | estructura pedida | presente (+ scripts/, logs/) | Cl | APROBADO |
| E0-05 | venv operativo | `sys.prefix`, `pyvenv.cfg` | prefix=.venv, aislado | prefix=.venv, base=/usr, system-site=false | Log + Cl | APROBADO |
| E0-06 | Playwright | dist-info + `_repo_version.py` | instalado en .venv | 1.65.2 (driver 1.65.1) | Cl + Ext | APROBADO |
| E0-07 | Pytest | dist-info | instalado en .venv | 9.2.0 | Cl + Ext | APROBADO |
| E0-08 | Chromium localizado | `browsers/` + test_03 | rev. 1255 en browsers/ | `executable_path` = browsers/chromium-1255/chrome-linux64/chrome; Chrome for Testing 159.0.8154.6; ldd sin faltantes | V1 (R2+R3) | APROBADO |
| E0-09 | Apertura gráfica | test_04 | ventana sin HeadlessChrome | userAgent `Chrome/159.0.0.0` (sin Headless), ventana 1288×805; captura `logs/evidencia/prueba04_modo_grafico.png` | V1 (R2+R3) | APROBADO |
| E0-10 | Headless | test_05 | carga página local | userAgent `HeadlessChrome/159.0.8154.6` | V1 (R2+R3) | APROBADO |
| E0-11 | Escritura en campo | test_06 | valor escrito | PASSED en headless y gráfico | V1 (R2+R3) | APROBADO |
| E0-12 | Botón | test_06 | clic con respuesta | PASSED en headless y gráfico | V1 (R2+R3) | APROBADO |
| E0-13 | Extracción | test_06 | "Recibido: TEXTO SINTETICO 01" | `'Recibido: TEXTO SINTETICO 01'` en ambos modos | V1 (R2+R3) | APROBADO |
| E0-14 | Internet | test_07a–d | DNS/TCP/TLS/HTTP 200 | 07a DNS, 07b TCP, 07c TLSv1.3 y 07d Chromium: HTTP 200, título "Example Domain", cuerpo con texto (0 `<h1>`: causa confirmada del fallo de V1) | V2 (R2+R3) | APROBADO |
| E0-15 | Pruebas automatizadas | `pytest -v -rA` | 0 fallidas | 17 passed, 0 failed, 0 errors, 0 skipped (21,97 s) | V2 + `pytest_ronda2_20261128_190601.xml` | APROBADO |
| E0-16 | Cierre del navegador | test_09 + fixture autouse + pgrep | 0 procesos restantes | test_09 PASSED (5 procesos durante, `{}` tras close); pgrep: NINGUN_PROCESO_RESTANTE tras R2 y R3, incluso con 07d fallida | V1 | APROBADO |
| E0-17 | requirements.txt | archivo + `pip freeze` vs lock | versiones exactas | playwright==1.65.2, pytest==9.2.0; `LOCK_COINCIDE` | V2 (R1) + Cl | APROBADO |
| E0-18 | CLAUDE.md | archivo | instrucciones maestras | presente | Cl | APROBADO |
| E0-19 | PROGRESS.md | archivo | bitácora | este archivo | Cl | APROBADO |
| E0-20 | README.md | archivo | instalación, activación, pruebas | presente | Cl | APROBADO |
| E0-21 | .gitignore | archivo | .venv, browsers, cachés, logs, secretos | presente | Cl | APROBADO |
| E0-22 | Ubicación | rutas de .venv, browsers y `.links` | todo bajo /mnt/c/WebSearch_SIMIT | test_ubicacion_del_proyecto PASSED | V1 (R2+R3) | APROBADO |
| E0-23 | Independencia | pyvenv.cfg; pip global; ~/.bashrc | sin cambios globales de Python | SIN_REFERENCIAS_GLOBALES en ~/.bashrc y ~/.profile; sin ~/.cache/ms-playwright; system-site=false | V1 + Log | APROBADO. Nota: install-deps instaló 19 paquetes del sistema (no Python) con autorización del usuario |
| E0-24 | Reproducibilidad | test_10 + ronda 3 con `env -i` | pruebas aprobadas sin variables previas | Proceso limpio sin VIRTUAL_ENV ni PLAYWRIGHT_BROWSERS_PATH; tras `activar_entorno.sh`: 17 passed (23,54 s) | V2 (R3) + `pytest_ronda3_20261128_190601.xml` | APROBADO |

## R-7. Verificación V1 (2026-11-28 18:57, ejecutada por el usuario)
Registro: `logs/verificacion_20261128_185729.log`. Resultado: `comprobaciones_fallidas=3`.
- Ronda 1: sin instalaciones activas; Python 3.14.4 y pip 26.3 del `.venv`; `pip check` sin problemas; ldd sin faltantes; sin referencias globales. **Falló** la comparación `pip freeze` vs lock solo por mayúsculas (`Pygments`).
- Ronda 2: 16 aprobadas, 1 fallida (`test_07d_chromium_internet`). Ronda 3 (`env -i`): idéntico.
- Causa de 07d: la navegación funcionó (HTTP 200, título "Example Domain"), pero la página no expuso ningún elemento con rol `heading` en 30 s. El fallo está en la aserción sobre el marcado de example.com, no en la red ni en Chromium.
- Git: `git init` local creado por el script, sin commits ni remotos.

### Correcciones de Claude tras V1
| Archivo | Cambio |
|---|---|
| `requirements-lock.txt` | `pygments==2.21.0` → `Pygments==2.21.0` (nombre exacto que imprime `pip freeze`) |
| `tests/test_entorno.py` (07d) | se valida HTTP 200 + título + `<body>` con texto visible; imprime cuántos `<h1>` hay y el inicio del cuerpo para diagnóstico. Ya no depende de un encabezado concreto |


## R-8. Verificación V2 (2026-11-28 19:06, ejecutada por el usuario)
Registro: `logs/verificacion_20261128_190601.log`. Resultado: **`comprobaciones_fallidas=0`**.
- Ronda 1: `LOCK_COINCIDE`; `pip check` sin problemas; ldd sin faltantes; `SIN_REFERENCIAS_GLOBALES`; sin `~/.cache/ms-playwright`.
- Ronda 2: 17 passed en 21,97 s. `NINGUN_PROCESO_RESTANTE`.
- Ronda 3 (`env -i` + `activar_entorno.sh`): 17 passed en 23,54 s. `NINGUN_PROCESO_RESTANTE`.
- 07d confirma la causa del fallo de V1: example.com tiene hoy **0 elementos `<h1>`**.

## R-9. Informe final — ETAPA 0
**Estado: COMPLETADA (24/24 requisitos APROBADOS con evidencia).** Pendiente solo la revisión externa (ChatGPT) y la autorización del usuario para iniciar la ETAPA 1.

| Ámbito | Resultado |
|---|---|
| Sistema | Ubuntu 26.04.1 LTS, WSL2 (kernel 6.18.33.2), x86_64, WSLg (DISPLAY=:0) |
| Entorno | `.venv` en /mnt/c/WebSearch_SIMIT, Python 3.14.4, pip 26.3, aislado |
| Dependencias | playwright 1.65.2 (driver 1.65.1), pytest 9.2.0; lock idéntico a `pip freeze` |
| Navegadores | Chromium y Headless Shell rev. 1255 (Chrome for Testing 159.0.8154.6) en `browsers/` |
| Pruebas | 17/17 en sesión actual y 17/17 en proceso limpio |
| Independencia | sin cambios de Python global ni en `~/.bashrc`/`~/.profile` |
| Git | repositorio local inicializado, sin commits ni remotos |

Incidencias resueltas: (1) instalación interrumpida, completada por el usuario; (2) `libnspr4` faltante, resuelto con `install-deps` autorizado (19 paquetes del sistema); (3) mayúsculas de `Pygments` en el lock; (4) aserción de 07d dependiente del marcado de example.com.

Observaciones para la ETAPA 1 (no bloquean): el disco C está al 86 % de uso; `browsers/` ocupa 699 MB; ningún archivo está versionado aún en Git.

## R-10. Observaciones de la revisión externa (cierre de ETAPA 0)
- **Normalización de nombres en la comparación del lock:** en V2 **no** estaba implementada; la coincidencia se logró ajustando `Pygments` en el lock. Ahora `scripts/comparar_lock.py` normaliza los nombres según PEP 503 (minúsculas y `-`/`_`/`.` equivalentes) y `verificar_etapa0.sh` lo usa. Validación pendiente en la próxima ejecución del script.

---
# ETAPA 1 — Inspección del SIMIT
Autorizada por el usuario el 2026-11-28, tras la revisión externa de la ETAPA 0. Restricciones: sin API keys ni API comerciales, sin scraper definitivo, sin RAG, sin evadir CAPTCHA, sin consultas masivas y sin placa real sin autorización.

Fuentes: **NB** = navegador integrado de la app de Claude en el equipo del usuario (2026-11-28 ~19:15). **PW-1** = `logs/etapa1_20261128_191914.log`. **PW-2** = `logs/etapa1_20261128_220721.log` + `logs/etapa1/20261128_220724/` (Playwright, Ubuntu, modo gráfico). Detalle en `docs/inspeccion_simit.md`.

## E1. Archivos de la ETAPA 1
| Archivo | Propósito |
|---|---|
| `scripts/inspeccion_simit.py` | carga la página una vez; guarda DOM, capturas, árbol ARIA, selectores, CAPTCHA y red (sin cookies ni cuerpos); prueba solo la validación con "AB" |
| `scripts/inspeccion_etapa1.sh` | envoltorio de un solo comando; registro en `logs/etapa1_*.log` |
| `docs/inspeccion_simit.md` | informe de inspección |

## E1. Matriz de verificación — ETAPA 1
| ID | Requisito | Esperado | Obtenido | Evidencia | Estado |
|---|---|---|---|---|---|
| E1-01 | URL oficial y redirecciones | URL válida, sin redirecciones inesperadas | HTTP 200; `redirecciones_previas: []`; URL final = pedida | NB + PW-2 | APROBADO |
| E1-02 | Condiciones de acceso | público / autenticación | consulta pública sin login; robots.txt sin Disallow | NB + PW-2 | APROBADO (términos de uso: pendiente, ver E1-14) |
| E1-03 | DOM real inspeccionado | DOM renderizado guardado | `dom_renderizado.html` (115 973 B), `elementos.json`, `aria_formulario.yml` | PW-2 | APROBADO |
| E1-04 | Campos de entrada y atributos | id, name, tipo, validación | `#txtBusqueda` (1 coincidencia, visible); validación: obligatorio, 4–20, `^[a-z0-9\\]+$` | NB + PW-2 | APROBADO |
| E1-05 | Botón de consulta y selectores | selector estable | portada `#consultar`; resultados `#btnNumDocPlaca`; por rol ARIA, 1 coincidencia | PW-2 | APROBADO |
| E1-06 | Carga dinámica | mecanismo identificado | SPA Vue; `txtBusqueda` ausente en HTML inicial (8 718 B); campo listo en 10,98 s; POST JSON a consultasimit.fcm.org.co | PW-1 + PW-2 | APROBADO |
| E1-07 | Contenedores y mensajes de resultados | selectores reales | ruta `#/estado-cuenta`; `h3` "No tienes comparendos ni multas registradas en Simit"; `#messageErrorTxtBusqueda`. Sin tablas (placa sin registros) | PW-2 | PARCIAL: caso sin multas APROBADO; caso con multas PENDIENTE |
| E1-08 | CAPTCHA, autenticación y restricciones | mecanismos identificados | WeHateCaptcha activo; el sitio lo resolvió solo (5→4 desafíos, `#whcModal` oculto); otros CAPTCHA desactivados; modal informativo al cargar | NB + PW-2 | APROBADO |
| E1-09 | Información recuperable autorizada | campos definidos | verificado: estado "sin comparendos ni multas"; con registros: solo inferido del código | PW-2 + código | PARCIAL (depende de E1-07) |
| E1-10 | Selectores documentados con evidencia | tabla con fuente | `docs/inspeccion_simit.md` §4, con fuente por fila | PW-2 | APROBADO |
| E1-11 | Validación del cliente sin consulta | 0 peticiones con "AB" | 0 peticiones a `estadocuenta/consulta` | PW-2 | APROBADO (mensaje de validación no capturado) |
| E1-12 | Viabilidad de Playwright | conclusión fundamentada | VIABLE CON CONDICIONES: consulta completa en 1,5 s con el flujo propio del sitio | PW-2 | APROBADO |
| E1-13 | Mínima recolección de datos personales | 1 consulta autorizada | 1 consulta real (`IUG***`), autorizada por el usuario; DOM sensible solo en `logs/` (excluido de Git), con la placa reemplazada | PW-2 | APROBADO |
| E1-14 | Términos de uso del SIMIT revisados | revisión documentada | — | — | PENDIENTE |

### E1. Ejecución PW-1 (2026-11-28 19:19)
- Registro: `logs/etapa1_20261128_191914.log`; evidencias en `logs/etapa1/20261128_191916/`.
- Pasos 1–2 OK: `html_inicial.html` (8 741 B) **no** contiene `txtBusqueda` (0 coincidencias), mientras que `dom_renderizado.html` (115 929 B) sí lo contiene. Esto **confirma que el formulario se carga dinámicamente** (E1-06).
- **Paso 3 FALLÓ:** `#modalInformation .modal-info-close` resolvió 2 elementos (el `<button>` y su `<span>`), lo que es una violación del modo estricto. Corrección: `#modalInformation button.modal-info-close`. El script ahora guarda `resumen.json` aunque ocurra un error.
- `NINGUN_PROCESO_RESTANTE`. No se envió ninguna consulta.
- Git: el usuario hizo el commit local `8f5a840` "ETAPA 0 completada: entorno verificado" (21 archivos, incluidos los borradores de la ETAPA 1).
- El usuario autorizó una consulta real única con su placa (se registra enmascarada como `IUG***`). Se añadió el modo `ETAPA1_PLACA`: una sola consulta y sin reintentos.

### E1. Ejecución PW-2 (2026-11-28 22:07)
- `error=no`, `NINGUN_PROCESO_RESTANTE`. Corrección del modal validada: 1 coincidencia.
- Consulta real única: CAPTCHA resuelto por el sitio, POST de consulta 200 en 1,5 s, ruta `#/estado-cuenta`, resultado "No tienes comparendos ni multas registradas en Simit".
- Pendientes: estructura con multas (requiere otra consulta autorizada) y términos de uso.

---
# ETAPA 2 — Automatización básica
Autorizada por el usuario el 2026-11-28, con un requisito adicional: dos modos de ejecución sobre el mismo código. No se avanza a la ETAPA 3 sin autorización.

## Decisión técnica D-02: modos de ejecución
- **Un solo flujo** (`consultar_placa`) y un objeto inmutable `ModoEjecucion(headless, slow_mo, keep_open, verbose, timeout_ms, url)`. `ModoEjecucion.desarrollo()` y `.produccion()` solo cambian parámetros; no hay código duplicado.
- **Desarrollo (predeterminado):** `headless=False`, mensajes por operación en stderr, `--slow-mo` configurable, y `--keep-open` espera Enter (solo si stdin es una terminal).
- **Producción (`--headless`):** sin ventana, `slow_mo=0`, sin `input()` y sin mensajes; devuelve `ResultadoConsulta` al programa (e imprime JSON en `main.py`).
- **Esperas:** no hay pausas fijas. `wait_for_function` sondea cada 250 ms una señal explícita (`#whcModal` visible, error visible, ruta `#/estado-cuenta` con mensaje de "sin registros" o con filas de tabla) hasta `timeout_ms`.
- **Intervención humana:** si `#whcModal` se hace visible, se devuelve `REQUIERE_INTERVENCION_HUMANA` y la consulta se detiene, en ambos modos.
- **Cierre:** `navegador.close()` va en `finally`. No hay reintentos.
- **Validación local:** se usa `tests/fixtures/simit_simulado.html` (SIMULACIÓN, no es el SIMIT) con los selectores de la ETAPA 1. El modo headless **no** se valida contra el SIMIT hasta aclarar las condiciones de acceso.
- **Provisionales:** la detección de `CON_REGISTROS` (filas `table tbody tr`) no está verificada en el SIMIT real (E1-07 parcial). Los estados no son todavía el contrato de la ETAPA 4.

## E2. Archivos
| Archivo | Cambio |
|---|---|
| `web_search/selectores.py` | nuevo: selectores verificados en la ETAPA 1 |
| `web_search/consulta.py` | nuevo: `ModoEjecucion`, `ResultadoConsulta`, `consultar_placa` |
| `main.py` | nuevo: CLI con argparse (`--headless`, `--slow-mo`, `--keep-open`, `--timeout`, `--quiet`) |
| `examples/consulta_basica.py` | nuevo: ejemplo del plan; reutiliza `main` |
| `tests/fixtures/simit_simulado.html` | nuevo: página local simulada |
| `tests/test_consulta_simulada.py` | nuevo: 12 pruebas (estados, tiempo agotado, entradas inválidas, modo desarrollo, CLI) |
| `scripts/etapa2_pruebas.sh` | nuevo: un solo comando para ejecutar las pruebas y demostraciones |
| `pytest.ini` | `pythonpath = .` |
| `README.md`, `web_search/__init__.py` | documentación |

## E2. Prueba previa de Claude (fuera del equipo del usuario)
En el contenedor de Claude, con Playwright 1.65 y Google Chrome del sistema (no es el entorno del proyecto): `tests/test_consulta_simulada.py` dio **11 passed, 1 skipped** (el skip es la prueba gráfica, por falta de pantalla). Esto **no** sustituye la ejecución en Ubuntu.

## E2. Matriz de verificación — ETAPA 2
| ID | Requisito | Esperado | Obtenido | Evidencia | Estado |
|---|---|---|---|---|---|
| E2-01 | Consulta real autorizada en navegador visible | apertura, escritura, envío y respuesta observados | R1: no autónoma (modal cerrado a mano). R2: SIN_REGISTROS, HTTP 200, 14,9 s, sin intervención | R1, R2 | APROBADO (R2) |
| E2-02 | Script recibe la placa como argumento | `main.py PLACA` | R1 OK | R1 | APROBADO |
| E2-03 | Espera del formulario con tiempo máximo configurable | `--timeout` | R1 OK | R1 | APROBADO |
| E2-04 | Señal explícita sin pausas fijas | estados por condición | R1 pasos A, C, D y E | R1 | APROBADO |
| E2-05 | Cierre del navegador incluso con excepción | 0 procesos | `NINGUN_PROCESO_RESTANTE`; 08a/08b/CAPTCHA PASSED en Ubuntu | R2 | APROBADO |
| E2-06 | Modo visible: ventana, slow_mo 500, Enter, mensajes por etapa | observable | pasos C y E: `slow_mo=500`, mensajes por etapa, "Presione Enter" y cierre tras Enter | R2 | APROBADO |
| E2-07 | Modo headless: sin pausas ni preguntas, devuelve resultado | JSON y sin `input()` | paso D: JSON, `modales_cerrados: 1`; test_e2_04 stderr vacío | R2 | APROBADO |
| E2-08 | Intervención humana detiene la consulta | `REQUIERE_INTERVENCION_HUMANA` | CAPTCHA1 y `modal=captcha` PASSED (simulado); no observado en SIMIT real | R2 | APROBADO (simulado) |
| E2-09 | Mismo código para ambos modos | sin duplicación | un solo `consultar_placa` | código | APROBADO |
| E2-10 | Evidencia redactada | placa enmascarada | `IUG***` en R1 | R1 | APROBADO |
| E2-11 | Regresión de la ETAPA 0 | sin fallos | 40 passed | R2 | APROBADO |
| E2-12 | Menú interactivo sin argumentos (1 visible, 2 headless, 3 salir) | menú y luego placa | test_e2_menu_salir, test_e2_02_menu_headless, test_e2_01_menu_visible PASSED (entrada simulada) | R2 | APROBADO (uso manual por el usuario: opcional) |
| E2-13 | `consultar_simit()` importable y sin `input()` | importación desde otro proceso | test_e2_04 (×2) PASSED | R2 | APROBADO |
| E2-14 | Ventana informativa al cargar, con retraso o ausente | se cierra y continúa | tests 05/06/07 PASSED; SIMIT real: `#modalInformation` detectada a los 10,3 s, cerrada a los 12,9 s, `modales_cerrados: 1` | R2 | APROBADO |
| E2-15 | Error al cerrar ventana informada con etapa | `ERROR_MODAL` + etapa | 08a (`carga:modal`) y 08b PASSED | R2 | APROBADO |
| E2-16 | Consulta real autónoma (modal cerrado sin intervención) | `modales_cerrados ≥ 1`, sin intervención humana | `modales_cerrados: 1`, SIN_REGISTROS, HTTP 200, 14,9 s (R1: 63,8 s con intervención) | R2 | APROBADO |

## E2. Ejecución real R1 (2026-11-28 22:28, usuario) — `logs/etapa2_20261128_222847.log`
- Pasos A–D: OK (29 passed en regresión; simulada visible y headless SIN_REGISTROS). E: consulta real SIN_REGISTROS, HTTP 200, `NINGUN_PROCESO_RESTANTE`.
- **Fallo 1 (menú):** sin argumentos no se ofrecía elegir modo.
- **Fallo 2 (modal):** el formulario estaba listo a los 7,7 s, pero `#modalInformation` aún no era visible; la comprobación única se saltó. El modal apareció después y bloqueó el clic en `#consultar` (Playwright esperó a que fuera accionable). El usuario cerró la X a mano; la espera fue de 8,1 s → 62,8 s. **La consulta de R1 no fue autónoma.**
- Verificación del modal (NB, 2026-11-28 ~22:40): durante 20 s tras la carga, el único `.modal.show` visible fue `#modalInformation`, cuyo único botón es `button.close.modal-info-close` con `data-dismiss="modal"`. Los selectores de la ETAPA 1 sí corresponden a esa ventana.

## Decisión técnica D-03: ventanas informativas y menú
- Cierre robusto: `page.add_locator_handler` sobre `.modal.show:not(#whcModal)`. Playwright lo ejecuta antes de cada acción, así que cubre modales que aparecen con retraso. El handler pulsa el botón de cierre propio del modal (sin `force`, sin modificar el DOM), verifica `state="hidden"` (10 s) y registra el `id` cerrado (`modales_cerrados`).
- Los errores dentro de un handler no se propagan a la acción bloqueada. Por eso el handler anota el error y cierra la página, la acción falla de inmediato y se devuelve `ERROR_MODAL` (sin botón o modal que no desaparece) con la etapa exacta (p. ej. `carga:modal`).
- CAPTCHA: `#whcModal` tiene su propio handler, que no lo cierra. Detiene la consulta con `REQUIERE_INTERVENCION_HUMANA`.
- `consultar_simit()` (se conserva el alias `consultar_placa`) no usa `input()`. La espera de Enter es un callback `al_mostrar_resultado` que solo pasa `main.py`. El menú está en `main.menu_interactivo()`.
- Modo visible: `slow_mo` de 500 ms por defecto, mensajes por etapa en stderr y los errores muestran la etapa. Modo headless: sin ventana, sin pausas, sin mensajes ni preguntas.

## E2. Prueba previa de Claude tras D-03 (contenedor, Chrome del sistema, no es el entorno del proyecto)
`tests/test_consulta_simulada.py`: **21 passed, 2 skipped** (las 2 omitidas necesitan pantalla). Escenarios: modal al cargar, modal con retraso (cerrado entre la escritura y el clic), sin modal, modal sin botón, modal que no desaparece, CAPTCHA (no se toca), menú (salir / opción inválida + headless / visible), argumentos de terminal, importación desde otro proceso.

## E2. Ejecución R2 (2026-11-28 22:43, usuario) — `logs/etapa2_20261128_224353.log`
- A: 23/23 passed (`pytest_etapa2_20261128_224353.xml`, sin omisiones: las pruebas gráficas sí corrieron). B: 40 passed. D: headless OK.
- E (real, visible): `#modalInformation` detectada y cerrada automáticamente (10,3 s → 12,9 s); SIN_REGISTROS, HTTP 200, 14,9 s; navegador abierto hasta Enter. `NINGUN_PROCESO_RESTANTE`, `fallos=0`.
- Observación: en el paso C el modal simulado (1,5 s) apareció **después** del clic, por lo que no se cerró (`modales_cerrados: 0`) y no afectó el resultado. Se ajustó a 0,8 s para que la demostración visual lo muestre. El escenario retrasado ya está cubierto por test_e2_06 y por el SIMIT real.

## E2. Auditoría independiente: hallazgos y correcciones (2026-11-28 ~23:05)
Antes de cambiar nada se confirmó que los 7 hallazgos seguían vigentes: el código del equipo era idéntico (md5) a la versión de R2.

| # | Hallazgo | Confirmado en el código | Corrección |
|---|---|---|---|
| 1 | El menú sale con 3 y no con 0 | sí (`OPCIONES_MENU`) | `0` = salir con código 0 sin pedir placa ni abrir Chromium; `3` ahora es una opción inválida |
| 2 | `sync_playwright()` y `launch()` estaban fuera del `try` | sí | `sync_playwright().start()`, `launch` y `new_page` están dentro del `try`; `finally` cierra el navegador y detiene Playwright si llegaron a abrirse; también una excepción que no sea de Playwright en `apertura` devuelve `ERROR_NAVEGADOR` |
| 3 | `.first` podía elegir un modal o un botón oculto | sí | `.filter(visible=True).first` para el modal y para el botón; se verifica que desaparezca; si la ventana reaparece más de 5 veces se devuelve `ERROR_MODAL`. Se conserva el comportamiento validado en el SIMIT real (R2) |
| 4 | `visibility:hidden` contaba como visible en la señal JS | sí (`offsetWidth`) | `checkVisibility({visibilityProperty, opacityProperty})` con respaldo por `getComputedStyle` |
| 5 | Una tabla ajena podía dar `CON_REGISTROS` | sí | `CON_REGISTROS` solo si existe `selectores.TABLA_RESULTADOS` (ahora `None`, pendiente de evidencia autorizada con multas); cualquier otra tabla visible da `RESULTADO_NO_VERIFICADO`. `SIN_REGISTROS` exige el encabezado explícito; un resultado desconocido, un timeout o un error nunca dan `SIN_REGISTROS` |
| 6 | `^…$` aceptaba un salto de línea final; entradas cortas se mostraban | sí | `re.fullmatch`; las entradas rechazadas o de menos de 6 caracteres se muestran como `[entrada oculta, N caracteres]`; en el menú, una placa vacía cancela con código 2 sin volver a pedirla |
| 7 | `etapa2_pruebas.sh` terminaba con 0 aunque hubiera fallos | sí (último comando `tee`) | `exit $(( FALLOS > 0 ? 1 : 0 ))`; autoprueba con `ETAPA2_FALLO_SIMULADO=1` (debe salir con 1) |

Supuesto documentado (hallazgo 5): en la pantalla `#/estado-cuenta` del SIMIT real, sin multas no había ninguna tabla (E1-07). Que la tabla de multas sea la única tabla visible con filas **no está verificado**. Hasta tener evidencia autorizada de un resultado con multas, no se clasifica ninguna tabla como infracción.

Regresiones nuevas (página local `tests/fixtures/simit_simulado.html`, datos sintéticos): tabla ajena, `CON_REGISTROS` solo con selector, desconocido/timeout/error ≠ `SIN_REGISTROS`, fallo de `launch` (`PWError` y `OSError`) y fallo de `start` con dobles, modal oculto antes del visible, modal que reaparece antes del envío, botón de cierre ambiguo, CAPTCHA visible / `display:none` / `visibility:hidden`, entradas con `\n`, `\t` y no ASCII, entradas cortas ocultas, menú 0 / 3 / placa vacía, código de salida del script.

Prueba previa de Claude (contenedor, Chrome del sistema, **no** es el WSL del usuario): **43 passed, 2 skipped** (las gráficas), con la prueba del script excluida porque necesita `.venv`. Verificación manual aparte: el script con `ETAPA2_FALLO_SIMULADO=1` devolvió `rc=1`.
## E2. Cierre — verificación en Ubuntu WSL tras la auditoría (2026-11-28 23:17–23:21, usuario)
| Comprobación | Resultado | Evidencia |
|---|---|---|
| Pytest completo | **61 passed** | `logs/pytest_auditoria_e2.log` |
| Pytest específicas de la ETAPA 2 | **44 passed**, 0 fallos, 0 omitidas | `logs/pytest_etapa2_20261128_231744.xml` |
| `etapa2_pruebas.sh` (sin placa: no consulta el SIMIT) | `fallos=0` | `logs/etapa2_20261128_231744.log` |
| Demostración visible con ventana retrasada 0,8 s (paso C) y headless (paso D) | SIN_REGISTROS, `modales_cerrados: 1` en ambos; paso E (real) NO EJECUTADO | `logs/etapa2_20261128_231744.log` |
| Autoprueba del código de salida (`ETAPA2_FALLO_SIMULADO=1`) | `fallos=1`, `[exit=1]` | `logs/etapa2_20261128_232118.log` |

**Estado: APROBADA CON OBSERVACIONES**, por decisión del usuario.

### Casos pendientes (se conservan)
1. **Selector de la tabla de multas o comparendos** (`selectores.TABLA_RESULTADOS = None`): necesita evidencia autorizada de un resultado con registros. Hasta entonces, cualquier tabla visible da `RESULTADO_NO_VERIFICADO` y nunca `CON_REGISTROS` (E1-07 y E1-09 parciales).
2. **CAPTCHA con intervención humana en el SIMIT real**: solo está probado con HTML sintético. No se ha observado `#whcModal` visible en el portal.
3. **Modo headless contra el SIMIT real**: no se ha validado; está pendiente aclarar las condiciones de acceso.
4. **Términos de uso del SIMIT** (E1-14): sin revisar.
5. **Las correcciones de la auditoría no se han probado contra el SIMIT real**: no se hizo una consulta nueva. Cualquier consulta real necesita autorización expresa.
6. **Commit local** de los cambios de las ETAPAS 1 y 2: pendiente de que lo autorice el usuario.

Próxima etapa: ETAPA 3, autorizada el 2026-11-28.

---
# ETAPA 3 — Extracción de resultados
Autorizada por el usuario el 2026-11-28, condicionada a la ETAPA 2. Restricciones: sin API keys, sin backend directo, sin consultas masivas, sin evasión de controles, sin esquema JSON definitivo, sin RAG ni reconocimiento de placas, y sin avanzar a la ETAPA 4.

## E3. Verificación previa
- `auditoria/INFORME_AUDITORIA_ETAPA_2.md`: **no existe** en la carpeta del proyecto. Se usaron los hallazgos que el usuario transmitió y la sección *E2. Auditoría*.
- No hay fallos críticos ni altos abiertos: menú, modal, consulta autónoma (R2 real), identificación del resultado, cierre de recursos y función importable sin `input()` están APROBADOS (61 pruebas en WSL). Los pendientes de la ETAPA 2 (tabla de multas, CAPTCHA real, headless real, términos de uso) no bloquean y se abordan aquí o siguen abiertos.

## E3. Inspección (sin consultas)
Se usó la plantilla oficial pública `EstadoCuenta.html`, `EstadoCuentaControllerImpl.js` y los `$MESSAGES`/`$UTIL.moneda` de la página. El detalle está en `docs/extraccion_resultados.md`. La evidencia viene del **código del sitio**, no de un resultado renderizado con multas.

## Decisión técnica D-04: arquitectura y reglas de la ETAPA 3
- Módulos: `consulta` (navegación), `estado` (señal y estabilización: 3 sondeos iguales y loader inactivo, máximo 10 s), `extraccion` (`leer_dom` sobre copias de nodos, sin modificar la página, e `interpretar`, que es pura) y `presentacion` (terminal).
- `selectores.TABLA_MULTAS = "#multaTable"`, tomado de la plantilla oficial. Cualquier otra tabla da `RESULTADO_DESCONOCIDO`.
- `SIN_INFRACCIONES` exige el mensaje explícito y 0 filas. Una tabla vacía, una tabla ajena, la falta de señal, un error o un fallo de extracción nunca dan ese estado.
- Se leen todas las filas `tr.page-row`, también las ocultas por la paginación del sitio (más de 15).
- No se lee la proyección (documento del infractor). El código se busca solo dentro del popover de la infracción. Esto corrigió un fallo detectado en la prueba previa: sin código, el selector tomaba la etiqueta "Número de identificación".
- Moneda con redondeo comercial (`$ 1.500,50` → 1501, igual que `$UTIL.moneda`). Fechas en ISO; si no son válidas, `None` con advertencia.
- Solo acuerdos de pago: `CON_INFRACCIONES` con advertencia (sustituido por D-05).
- Los nombres de estado de la ETAPA 2 se conservan como alias (`SIN_REGISTROS` → `SIN_INFRACCIONES`, etc.).

## E3. Archivos
| Archivo | Cambio |
|---|---|
| `web_search/estado.py`, `web_search/extraccion.py`, `web_search/presentacion.py` | nuevos |
| `web_search/consulta.py` | estados de la ETAPA 3, ACCESO_RESTRINGIDO por HTTP, integración con estado y extracción, campos `registros`/`acuerdos`/`resumen`/`advertencias` |
| `web_search/selectores.py` | selectores de resultados (plantilla oficial) |
| `main.py` | menú `[1]`/`[2]`/`[0]`; en modo visible imprime lo extraído antes de esperar Enter |
| `tests/fixtures/simit_simulado.html` | 12 casos sintéticos de resultados, `#loader` |
| `tests/test_extraccion.py` | nuevo: 36 pruebas |
| `tests/test_consulta_simulada.py` | la prueba de tabla con selector se adapta a la ETAPA 3 |
| `scripts/etapa3_pruebas.sh` | nuevo: 3 rondas y código de salida |
| `docs/extraccion_resultados.md`, `README.md` | documentación |

## E3. Prueba previa de Claude (contenedor, Chrome del sistema, **no** es el WSL)
- Primera ejecución: 3 fallos (redondeo `1.500,50`; código ausente que leía la proyección ×2). Corregidos.
- Segunda ejecución: **77 passed, 2 skipped** (gráficas). Falla solo `test_e2_script_devuelve_error…`, porque el contenedor no tiene `.venv`. Pasó en WSL en la ETAPA 2.

## E3. Matriz de verificación
| ID | Requisito | Evidencia | Estado |
|---|---|---|---|
| E3-01 | Contenedores, tabla, encabezados, filas y celdas identificados | plantilla oficial | APROBADO (plantilla); renderizado PENDIENTE |
| E3-02 | Mensaje sin infracciones | DOM real (ETAPA 1/2) | APROBADO |
| E3-03 | Mensajes de error, carga y paginación | plantilla y controlador | APROBADO (código); renderizado PENDIENTE |
| E3-04 | Campos disponibles; ausentes = None | test_e3_una…, test_e3_campos_faltantes (WSL R2) | APROBADO (sintético) |
| E3-05 | Código de infracción para el RAG | test_e3_codigo, test_e3_multiples, test_e3_codigo_ausente (WSL R2) | APROBADO (sintético); real PENDIENTE |
| E3-06 | Diferencia comparendo / multa / acuerdo | test_e3_multiples_y_tipos, test_e3_solo_acuerdos (WSL R2) | APROBADO (sintético) |
| E3-07 | Sin datos personales innecesarios | proyección no leída; placa enmascarada (WSL R2) | APROBADO (sintético) |
| E3-08 | Arquitectura en 4 responsabilidades; `consultar_simit()` sin `input()` | R1.2, R1.5 (WSL R2) | APROBADO |
| E3-09 | Estados diferenciados; nunca falso SIN_INFRACCIONES | tests VACIA01/TABLAAJENA1/DESCONOCIDO1, ERROR, timeout (WSL R2) | APROBADO (sintético) |
| E3-10 | Ambos modos con la misma extracción; visible muestra registros y espera Enter | R3 headless ×6 y visible MULTI01 (WSL R2) | APROBADO (sintético) |
| E3-11 | Casos límite | 36 pruebas de test_extraccion.py PASSED (WSL R2) | APROBADO (sintético) |
| E3-12 | ACCESO_RESTRINGIDO (403/429) y ERROR_SITIO (503) | servidor HTTP local (WSL R2) | APROBADO (sintético) |
| E3-13 | Cierre de recursos | `NINGUN_PROCESO_RESTANTE`; fixture autouse en 97 pruebas (WSL R2) | APROBADO |
| E3-14 | Comparación visual real terminal vs. SIMIT con multas | — | PENDIENTE (requiere autorización y placa con registros) |
| E3-15 | Headless contra el SIMIT real | — | NO EJECUTADO |

## E3. Ejecución en WSL R1 (2026-11-28 23:47, usuario) — `logs/etapa3_20261128_234718.log`
- Ronda 1 (estática): 5/5 OK.
- Ronda 3 (integración sintética, headless): los 6 casos dieron el estado esperado. En modo visible, MULTI01 se mostró en la terminal (C02, D12, B01) y se cerró tras Enter. `NINGUN_PROCESO_RESTANTE`. Caso real: NO EJECUTADO.
- **Ronda 2: FALLIDA**, 19 fallos de 97 (`pytest_etapa3_20261128_234718.xml`). Todas las pruebas de flujo de `test_extraccion.py` devolvieron `ERROR_NAVEGACION`: *"Playwright Sync API inside the asyncio loop"*.
- **Causa:** la fixture `playwright_sync` de `tests/conftest.py` (ETAPA 0) tenía ámbito de **sesión**. Seguía abierta después de `test_entorno.py`, así que `consultar_simit()` no podía iniciar su propia instancia en `test_extraccion.py`. `test_consulta_simulada.py` no fallaba porque se ejecuta antes. No es un fallo del código de la etapa: el error se convirtió correctamente en `ERROR_NAVEGACION` y nunca en `SIN_INFRACCIONES`.
- **Reproducción en el contenedor:** con ámbito de sesión fallan las mismas 19; con ámbito de **módulo** dan 78 passed y 2 skipped.
- **Corrección:** `scope="module"` en `tests/conftest.py`. Es un cambio mínimo en la infraestructura de pruebas; no se tocó la lógica de la ETAPA 0.

## E3. Ejecución en WSL R2 (2026-11-28 23:56, usuario) — `logs/etapa3_20261128_235636.log`
- Ronda 1: 5/5. **Ronda 2: 97 passed**, 0 fallos y 0 omitidas (`pytest_etapa3_20261128_235636.xml`; 36 de `test_extraccion.py`). Ronda 3: 6/6 casos headless con el estado esperado y MULTI01 visible OK. Real: NO EJECUTADA. `NINGUN_PROCESO_RESTANTE`, `fallos=0`.
- Todas las pruebas de la ETAPA 3 son **sintéticas**. Siguen PENDIENTES E3-14 (comparación real con multas, que requiere autorización y una placa con registros) y E3-15 (headless contra el SIMIT real). También queda pendiente la decisión sobre los casos con "solo acuerdos de pago", que hay que revisar.
- Archivos de la etapa sin commit.

## Decisión D-05 (usuario, 2026-11-29): dos casos de la ETAPA 3
- **Fila sin código de infracción:** devuelve `EXTRACCION_PARCIAL` y conserva todos los datos de la fila (`codigo_infraccion: None` y una advertencia). El código es esencial porque lo consume el RAG.
- **Solo acuerdos de pago:** se crea el estado `SOLO_ACUERDOS_PAGO`. Conserva los acuerdos y se distingue de `CON_INFRACCIONES` y de `SIN_INFRACCIONES`. Es una consulta satisfactoria (`EXITOSOS`, `main.py` sale con 0).
- Regresiones: `test_e3_codigo_ausente_da_parcial_y_conserva_datos`, `test_e3_solo_acuerdos_estado_propio_y_conserva_acuerdos`.
- Archivos: `web_search/consulta.py`, `web_search/extraccion.py`, `tests/test_extraccion.py`, `docs/extraccion_resultados.md`, `README.md`.
- Prueba previa en el contenedor (no es el WSL): 77 passed, 2 skipped (se excluyó la prueba del script, que necesita `.venv`). Resultado en WSL: ver más abajo.
- Sigue pendiente la validación con multas reales (E3-14). No se avanza a la ETAPA 4.

## D-05. Resultado en WSL (2026-11-29 00:08, usuario) — `logs/pytest_d05.log`, `logs/pytest_d05.xml`
- Pytest completo con datos sintéticos: **97 passed**, 0 fallos, 0 errores y 0 omitidas (201,53 s).
- `test_e3_codigo_ausente_da_parcial_y_conserva_datos`: PASSED. `test_e3_solo_acuerdos_estado_propio_y_conserva_acuerdos`: PASSED.
- El total sigue en 97 porque las dos regresiones **sustituyen** a las pruebas anteriores de esos casos (`test_e3_codigo_ausente` y `test_e3_solo_acuerdos`), que validaban el comportamiento previo.
- Pendiente: validación con multas reales (E3-14) y headless contra el SIMIT real (E3-15). No se avanza a la ETAPA 4.

---
# ETAPA 4 — Estructuración de resultados JSON
Autorizada por el usuario el 2026-11-29. Restricciones: sin reinstalar herramientas, sin API keys ni servicios comerciales, sin backend directo, sin consultas masivas ni reales innecesarias, sin evadir controles, sin RAG ni OCR, y sin avanzar a la ETAPA 5.

## E4. Verificación previa
- Revisados `CLAUDE.md`, `PROGRESS.md` y `docs/extraccion_resultados.md`. **No hay informe de auditoría** de la ETAPA 3 en la carpeta del proyecto (ni `auditoria/`).
- Campos realmente extraídos (ETAPA 3, plantilla oficial): tipo, número, fecha y su tipo, código de infracción (solo el primero), descripción, estado, secretaría, valor, valor a pagar, placa; acuerdos de pago y resumen del sitio.
- Sin fallos bloqueantes: 97 passed en WSL (D-05). **La extracción real no está comprobada**: solo hay pruebas sintéticas; siguen PENDIENTES E3-14 (multas reales) y E3-15 (headless real).

## Decisión técnica D-06: contrato JSON v1.0
- Nuevo `web_search/estructura.py`: `estructurar()` (pura), `validar()`, `a_json()`, `desde_json()`, `exportar()`, `importar()`. Solo biblioteca estándar; sin `jsonschema` ni `pydantic`.
- Nuevo `web_search/simit.py`: `consultar_simit(placa, headless=False) -> dict`, validado. Reutiliza sin cambios la navegación y la extracción. `web_search.consultar_simit` (devuelve `ResultadoConsulta`) se conserva por compatibilidad.
- `estado_consulta` usa los nombres de las ETAPAS 2 y 3. `PLACA_INVALIDA` es alias de `ENTRADA_INVALIDA`. Equivalencia con `CLAUDE.md` §8 en `docs/estructura_json.md` §4.
- `error` es null si y solo si `consulta_exitosa`. En un fallo, `tiene_infracciones`, `cantidad_infracciones`, `cantidad_extraida`, `infracciones` y `acuerdos_pago` son null; `validar()` rechaza `false`/`0`/`[]` en ese caso.
- `EXTRACCION_PARCIAL`: `cantidad_extraida` = filas extraídas, `cantidad_total_sitio` = comparendos + multas del resumen (null si no se puede verificar), `cantidad_infracciones` = solo ese total verificado. `tiene_infracciones` = true solo si se extrajo un COMPARENDO o MULTA; si no, null.
- `SOLO_ACUERDOS_PAGO`: `tiene_infracciones=false`, `cantidad_infracciones=0`, `infracciones=[]`, acuerdos conservados. **Pendiente de revisión** por el usuario (un acuerdo proviene de multas anteriores).
- `placa` enmascarada (null si la entrada fue rechazada). `fuente.origen` distingue `portal_oficial` de `pagina_local_prueba`.
- **Cambio en `extraccion.py`**: la deduplicación solo omite filas idénticas en todos sus campos (antes: tipo, número, código y fecha). Así no se pierden registros distintos con el mismo número.
- `main.py` imprime el JSON del contrato v1.0 y acepta `--exportar RUTA` (no sobrescribe sin `--sobrescribir`; si falla sale con 3). Sin `--exportar` no escribe nada. El menú se conserva solo para pruebas.

## E4. Archivos
| Archivo | Cambio |
|---|---|
| `web_search/estructura.py`, `web_search/simit.py` | nuevos |
| `web_search/extraccion.py` | deduplicación solo de filas idénticas |
| `web_search/consulta.py`, `web_search/__init__.py` | alias `PLACA_INVALIDA`, comentarios |
| `main.py` | salida con el contrato v1.0, `--exportar`, `--sobrescribir` |
| `tests/test_estructura.py` | nuevo: 51 pruebas (casos 1–16) |
| `tests/test_consulta_simulada.py` | 2 pruebas leen `estado_consulta` en lugar de `estado` en la salida de `main.py` |
| `scripts/etapa4_pruebas.sh`, `scripts/generar_ejemplos_json.py` | nuevos |
| `scripts/etapa3_pruebas.sh` | acepta `estado_consulta` o `estado` |
| `docs/estructura_json.md`, `examples/json/` (los genera R1.6), `README.md` | documentación |

## E4. Prueba previa de Claude (contenedor, Chrome del sistema; **no** es el WSL)
- `test_estructura.py` + `test_extraccion.py` + `test_consulta_simulada.py`: **125 passed, 5 skipped** (pruebas gráficas), con la prueba del script de la ETAPA 2 excluida (necesita `.venv`). Las 3 pruebas gráficas de la prueba 14 pasaron aparte con `xvfb-run`: **3 passed**.
- `etapa4_pruebas.sh` adaptado al contenedor (sin R2 ni el paso visible): R1 6/6, R3 12/12, `NINGUN_PROCESO_RESTANTE`, `fallos=0`.

## E4. Matriz de verificación
Todas las pruebas son **sintéticas**. Ninguna consulta real en la ETAPA 4.

| ID | Requisito | Evidencia | Estado |
|---|---|---|---|
| E4-01 | Una infracción | test_e4_01 (contenedor) | APROBADO (sintético, WSL) |
| E4-02 | Múltiples infracciones y paginación | test_e4_02, 02b | APROBADO (sintético, WSL) |
| E4-03 | Sin infracciones; solo acuerdos distinto | test_e4_03, 03b | APROBADO (sintético, WSL) |
| E4-04 | Consulta fallida nunca es "sin infracciones" (sitio, CAPTCHA, tiempo, desconocido, navegación, 403/429, placa inválida) | test_e4_04 a 04e | APROBADO (sintético, WSL) |
| E4-05 | Extracción parcial: extraídos vs total verificable | test_e4_05, 05b, 05c | APROBADO (sintético, WSL) |
| E4-06 | Campos faltantes = null | test_e4_06, 06b | APROBADO (sintético, WSL) |
| E4-07 | Montos inválidos o desconocidos | test_e4_07, 07b | APROBADO (sintético, WSL) |
| E4-08 | Fechas válidas e inválidas; zona horaria | test_e4_08, 08b | APROBADO (sintético, WSL) |
| E4-09 | Código ausente; códigos originales | test_e4_09, 09b | APROBADO (sintético, WSL) |
| E4-10 | Tildes y caracteres especiales | test_e4_10 | APROBADO (sintético, WSL) |
| E4-11 | Serialización (y rechazo de estructuras inválidas) | test_e4_11, 11b | APROBADO (sintético, WSL) |
| E4-12 | Deserialización | test_e4_12 | APROBADO (sintético, WSL) |
| E4-13 | Exportación opcional | test_e4_13, 13b; R3 | APROBADO (sintético, WSL) |
| E4-14 | Misma estructura en desarrollo y producción | test_e4_14 (xvfb en el contenedor) | APROBADO (sintético, WSL) |
| E4-15 | Otro programa recibe el dict sin entradas | test_e4_15; R3 | APROBADO (sintético, WSL) |
| E4-16 | Regresión de etapas anteriores; dedup sin pérdida; ejemplos válidos | pytest completo; test_e4_16, 16b, 16c | APROBADO (sintético, WSL) |
| E4-17 | Consulta real con multas | — | NO EJECUTADO (depende de E3-14) |

## E4. Comando para el usuario (Ubuntu WSL)
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/etapa4_pruebas.sh
```
Regenera `examples/json/`, ejecuta las 3 rondas y deja `logs/etapa4_<fecha>.log` y `logs/pytest_etapa4_<fecha>.xml`. En el paso visible, compare la terminal con la ventana y pulse Enter. No consulta el SIMIT.

## E4. Limitaciones
1. Sin validación con multas reales (E3-14) ni headless real (E3-15); los términos de uso siguen sin revisar.
2. Decisión abierta: `tiene_infracciones=false` en `SOLO_ACUERDOS_PAGO`.
3. Solo la primera infracción de cada comparendo.
4. `error.http_estado` solo recoge el código del servicio de consulta; un bloqueo al cargar la página aparece en `error.mensaje`.
5. Archivos de las ETAPAS 1 a 4 sin commit (pendiente de autorización). No se avanza a la ETAPA 5.

## E4. Ejecución en WSL (2026-11-29 00:31, usuario) — `logs/etapa4_20261129_003129.log`
- Ronda 1 (estática): 6/6, incluida la generación de los 10 ejemplos de `examples/json/` (fechas con zona `-05:00`).
- **Ronda 2: 148 passed**, 0 fallos, 0 errores y 0 omitidas (`logs/pytest_etapa4_20261129_003129.xml`, 320,65 s). Incluye las 51 de `test_estructura.py` y las 3 gráficas de la prueba 14 (desarrollo = producción).
- Ronda 3: 10/10 casos headless con el estado esperado, exportación y no sobrescritura OK, otro programa recibe el `dict`, paso visible MULTI01 `exit=0`. Real: NO EJECUTADA. `NINGUN_PROCESO_RESTANTE`, `fallos=0`.
- Matriz E4-01 a E4-16: APROBADO (sintético). E4-17 (multas reales): NO EJECUTADO.
- Sigue abierta la decisión de `tiene_infracciones` en `SOLO_ACUERDOS_PAGO` (se mantiene `false`). No se avanza a la ETAPA 5.

## E4. Correcciones de la auditoría de Codex (2026-11-29, usuario)
- **SOLO_ACUERDOS_PAGO:** se mantiene `tiene_infracciones: false` (decisión del usuario). `docs/estructura_json.md` §4 y §7 indican que el consumidor debe leer también `estado_consulta` (y `acuerdos_pago`).
- **Validador (`web_search/estructura.py`), tres casos que antes devolvían `[]`:**
  1. `cantidad_extraida` debe ser igual a `len(infracciones)` en cualquier estado, y solo puede ser `null` si `infracciones` es `null`.
  2. En `EXTRACCION_PARCIAL`, `tiene_infracciones` debe ser `true` si se extrajo algún COMPARENDO o MULTA y `null` si solo hay filas DESCONOCIDO. `false` se rechaza siempre.
  3. `fuente.sistema` y `fuente.url` deben ser texto y no admiten `null`. `fuente.origen` sigue limitado a sus dos valores.
- Regresiones nuevas en `tests/test_estructura.py`: `test_e4_codex_1_…`, `test_e4_codex_2_…`, `test_e4_codex_3_…` y `test_e4_codex_ejemplos_originales_siguen_validos` (×3: con_infracciones, extraccion_parcial, solo_acuerdos_pago).
- Al preparar la lista del commit, la placa real autorizada se sustituyó por la ficticia `ABC123` en la ayuda de `main.py` y en una prueba de enmascarado.
- Prueba previa en el contenedor (no es el WSL): 136 passed con `xvfb-run`, excluida la prueba del script que necesita `.venv`.

### Resultado en WSL — `logs/pytest_codex_e4.log`, `logs/pytest_codex_e4.xml`
- Pytest completo con datos sintéticos: **154 passed**, 0 fallos, 0 errores y 0 omitidas (317,68 s). Son las 148 anteriores más las 6 regresiones nuevas, y todas dieron PASSED.
- Pendientes: E3-14 / E4-17 (multas reales) y E3-15 (headless real). El commit de las ETAPAS 1 a 4 y la ETAPA 5 esperan la autorización del usuario.

## E4. Cierre (2026-11-29, usuario)
**Estado: APROBADA CON OBSERVACIONES**, por decisión del usuario. Evidencia: `logs/etapa4_20261129_003129.log` (3 rondas, `fallos=0`, 148 passed) y `logs/pytest_codex_e4.log` (154 passed tras las correcciones de Codex). Todas las pruebas son sintéticas.

### Observaciones (se conservan)
1. Sin validación con multas reales (E3-14 / E4-17) ni headless contra el SIMIT real (E3-15). Términos de uso sin revisar.
2. `SOLO_ACUERDOS_PAGO` lleva `tiene_infracciones: false`; el consumidor debe leer también `estado_consulta`.
3. Solo se devuelve la primera infracción de cada comparendo.
4. `error.http_estado` solo recoge el código del servicio de consulta; un bloqueo al cargar la página aparece en `error.mensaje`.
5. Commit de las ETAPAS 1 a 4 (36 archivos) pendiente de autorización. La ETAPA 5 no se inicia sin autorización expresa.

---
# ETAPA 5 — Manejo de errores, excepciones y robustez
Autorizada por el usuario el 2026-11-29, condicionada a la ETAPA 4 (aprobada con observaciones; commit `1df3cec`). Restricciones: reutilizar el código, sin reinstalar, sin API keys, sin backend directo, sin evadir controles, sin consultas masivas ni reales, sin OCR ni RAG, y sin avanzar a la ETAPA 6.

## E5. Verificación previa
- Revisados `CLAUDE.md`, `PROGRESS.md`, `README.md`, `docs/` y el código. No hay informe de auditoría de Codex en la carpeta; se usaron los tres casos que transmitió el usuario (ya corregidos).
- **Sin errores bloqueantes:** 154 passed en WSL.
- Mecanismos ya existentes (se conservan, no se duplican): validación con `fullmatch` y enmascarado; modales con `add_locator_handler`; CAPTCHA → `REQUIERE_INTERVENCION_HUMANA`; esperas explícitas; estados sin falso "sin infracciones"; contrato validado.
- **Carencias encontradas y corregidas:** (1) `consultar_simit(123)` lanzaba `AttributeError` (tipo no `str`); (2) HTTP 404 y otros 4xx no se detectaban y terminaban en tiempo agotado; (3) sin causa técnica (DNS, TLS, sin conexión…); (4) sin detección de redirecciones; (5) un solo `timeout_ms` para todo y sin límite global; (6) mensajes con `print` y no con `logging`; (7) contexto implícito (`new_page`) sin cierre explícito; (8) una excepción no prevista después de abrir el navegador llegaba al programa principal.

## Decisión técnica D-07: robustez
- **Entrada:** `validar_entrada()` devuelve la causa (`sin_placa`, `tipo_invalido`, `caracteres_no_permitidos`, `formato_invalido`). Se conserva el formato de 4 a 20 caracteres alfanuméricos; solo se quitan espacios y se pasan a mayúsculas. No se corrigen caracteres (O/0, I/1) ni separadores.
- **Causas:** `clasificar_causa()` usa el código `net::ERR_…` de Chromium, o es `indeterminada`. HTTP 401/403/429 → `ACCESO_RESTRINGIDO`; otros 4xx y 5xx → `ERROR_SITIO` con `http_<código>`. Otro origen tras cargar o durante la consulta → `redireccion_inesperada`. Eventos `disconnected`/`crash` → `navegador_cerrado`.
- **Tiempos:** `Tiempos` por fase y límite global (valores y justificación en `docs/manejo_errores.md` §4). `timeout_ms` se conserva.
- **Reintentos:** solo la carga inicial, antes de escribir la placa, ante causas temporales (502/503/504, conexión reiniciada o agotada, tiempo de navegación o de formulario). Por defecto 1, pausa `n × 2 s`. Nunca CAPTCHA, 401/403/429, entrada inválida, DNS, TLS, sin conexión ni después del envío.
- **Repeticiones (OCR):** `FiltroRepeticiones` en memoria (ventana 300 s, 100 placas); no usa archivos.
- **Logging:** logger `web_search` con `NullHandler`; en desarrollo, salida temporal por stderr; `main.py --log-nivel/--log-archivo`. CRITICAL solo para `ERROR_INTERNO`.
- **Recursos:** contexto explícito; cierre en `finally` en orden página → contexto → navegador → Playwright; Ctrl+C → 130.
- **Contrato v1.1 (aditivo):** `error.causa`, `diagnostico.http_pagina/reintentos/reutilizado`, estado `ERROR_INTERNO`. `simit.consultar_simit()` nunca lanza excepciones (salvo Ctrl+C).

## E5. Archivos
| Archivo | Cambio |
|---|---|
| `web_search/consulta.py` | entrada, causas, HTTP, redirecciones, cierre inesperado, `Tiempos`, reintentos, logging, contexto y cierre, `ERROR_INTERNO` |
| `web_search/registro.py`, `web_search/repeticiones.py` | nuevos |
| `web_search/estructura.py`, `web_search/simit.py`, `web_search/estado.py` | contrato v1.1; envoltura sin excepciones; estabilización configurable |
| `main.py` | `--log-nivel`, `--log-archivo`, `--reintentos`; Ctrl+C → 130 |
| `tests/test_robustez.py` | nuevo: 74 pruebas (casos 1–20) |
| `scripts/etapa5_pruebas.sh` | nuevo: 3 rondas |
| `docs/manejo_errores.md` | nuevo: catálogo, tiempos, reintentos, logging, recursos |
| `docs/estructura_json.md`, `README.md`, `examples/json/` | v1.1 (los ejemplos los regenera R1.7) |

## E5. Prueba previa de Claude (contenedor, Chrome del sistema con `xvfb-run`; **no** es el WSL)
- `test_robustez.py`: primera ejecución, 1 fallo (la prueba contaba las peticiones automáticas a `/favicon.ico`; se corrigió la prueba, no el código). Segunda: **74 passed**.
- Regresión `test_estructura.py` + `test_extraccion.py` + `test_consulta_simulada.py`: **136 passed** (excluida la prueba del script, que necesita `.venv`).
- `etapa5_pruebas.sh` adaptado (sin R2 ni el paso visible): R1 7/7, R3 15/15, `fallos=0`. Ctrl+C al grupo de procesos: código 130 en 5 de 5; en 1 de 5 Playwright imprimió un mensaje interno *Connection closed while reading from the driver* (sin efecto en el resultado ni en los procesos).
- En el contenedor, Chromium no está en `browsers/`, así que el control de procesos del proyecto solo es concluyente en WSL.

## E5. Matriz de verificación
Todas las pruebas son **sintéticas**. Ninguna consulta real en la ETAPA 5.

| ID | Requisito | Evidencia | Estado |
|---|---|---|---|
| E5-01 | Entradas vacías, None o sin reconocimiento | test_e5_01_02 (sin_placa) | APROBADO (sintético, WSL) |
| E5-02 | Tipos incorrectos; separadores, minúsculas, caracteres no permitidos | test_e5_01_02, 01b; R3 | APROBADO (sintético, WSL) |
| E5-03 | Sin conexión, conexión rechazada | test_e5_03, 03b; R3 | APROBADO (sintético, WSL) |
| E5-04 | DNS, TLS (clasificación), recurso inexistente, redirección, cierre inesperado | test_e5_04 a 04e | APROBADO (sintético, WSL) |
| E5-05 | HTTP 401/403/404/429/500/503 | test_e5_05, 05b | APROBADO (sintético, WSL) |
| E5-06 | Tiempos por fase, límite global, compatibilidad con `timeout_ms` | test_e5_06 a 06d; R3 | APROBADO (sintético, WSL) |
| E5-07 | Fallo de inicialización de Chromium | test_e5_07 | APROBADO (sintético, WSL) |
| E5-08 | Ventanas inmediatas, tardías, ocultas, que reaparecen, botón ambiguo | test_e5_08; R3 | APROBADO (sintético, WSL) |
| E5-09 | Sin ventana no es error | test_e5_09 | APROBADO (sintético, WSL) |
| E5-10 | Ventana que no se puede cerrar | test_e5_10; R3 | APROBADO (sintético, WSL) |
| E5-11 | CAPTCHA, sin reintento | test_e5_11; R3 | APROBADO (sintético, WSL) |
| E5-12 | Cambio de estructura HTML | test_e5_12 | APROBADO (sintético, WSL) |
| E5-13 | Extracción parcial conserva datos | test_e5_13; R3 | APROBADO (sintético, WSL) |
| E5-14 | Resultados desconocidos | test_e5_14 | APROBADO (sintético, WSL) |
| E5-15 | Errores de serialización; estructura inválida; excepción interna | test_e5_15, 15b, 15c | APROBADO (sintético, WSL) |
| E5-16 | Reintentos limitados y configurables | test_e5_16, 16b; R3 | APROBADO (sintético, WSL) |
| E5-17 | Sin reintentos ante restricciones ni tras el envío; placas repetidas | test_e5_17, 17b, 17c; R3 | APROBADO (sintético, WSL) |
| E5-18 | Recursos liberados ante excepciones y Ctrl+C | test_e5_18, 18b; R3 | APROBADO (sintético, WSL) |
| E5-19 | Importación no interactiva desde otro programa | test_e5_19 | APROBADO (sintético, WSL) |
| E5-20 | JSON consistente en todos los estados; logging sin placa completa | test_e5_20, 20b, 20c; R3 | APROBADO (sintético, WSL) |
| E5-21 | Regresión de las ETAPAS 0 a 4 | pytest completo | APROBADO (sintético, WSL) |
| E5-22 | Errores contra el SIMIT real | — | NO EJECUTADO (prohibido provocarlos; sin autorización) |

## E5. Comando para el usuario (Ubuntu WSL)
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/etapa5_pruebas.sh
```
Regenera `examples/json/` (contrato 1.1), ejecuta las 3 rondas y deja `logs/etapa5_<fecha>.log` y `logs/pytest_etapa5_<fecha>.xml`. En el último paso (visible) compare y pulse Enter. No consulta el SIMIT.

## E5. Limitaciones
1. Ninguna causa de error se ha observado contra el SIMIT real; TLS solo se verifica con la clasificación de mensajes.
2. Una redirección legítima a otro host del SIMIT se reportaría como `redireccion_inesperada`.
3. Siguen PENDIENTES E3-14 / E4-17 (multas reales) y E3-15 (headless real); términos de uso sin revisar.
4. `FiltroRepeticiones` se pierde al reiniciar el proceso.
5. Mensaje interno ocasional de Playwright tras Ctrl+C (ver prueba previa).
6. Archivos de la ETAPA 5 sin commit. No se avanza a la ETAPA 6.

## E5. Ejecución en WSL R1 (2026-11-29 01:53, usuario) — `logs/etapa5_20261129_015318.log`
- Ronda 1: 7/7. Ronda 3: 15/15 (Ctrl+C al grupo: código 130, Chromium abierto durante la espera y 0 procesos restantes). `NINGUN_PROCESO_RESTANTE`.
- **Ronda 2: FALLIDA, 227 passed y 1 failed** de 228 (`logs/pytest_etapa5_20261129_015318.xml`): `test_e2_06_modal_con_retraso_se_cierra_y_continua` devolvió `ERROR_MODAL` ("sigue visible tras pulsar") con `modales_cerrados=1`.
- **Causa:** carrera entre dos caminos de cierre. Cuando la ventana aparecía justo al quedar listo el formulario, el cierre explícito ("ventana presente al cargar") pulsaba el botón; esa acción disparaba antes el `locator handler`, que cerraba la ventana; el clic explícito esperaba entonces un botón ya oculto hasta agotar el tiempo. Existía desde la ETAPA 2, pero no se había manifestado; no es un fallo del sitio.
- **Corrección (`consulta.py`):** se quitó el cierre explícito redundante (el handler cierra la ventana antes de escribir la placa) y, si el clic agota su tiempo pero la ventana ya no es visible, se considera cerrada. Una ventana que sigue visible da `ERROR_MODAL` como antes.
- Verificación en el contenedor (no es WSL): 22 pruebas de ventanas y CAPTCHA passed; `test_e2_06` 6/6; barrido de retrasos de 0 a 1250 ms con `slow_mo` 400: ningún `ERROR_MODAL` (con 900 ms o más la ventana aparece después del envío y no bloquea).
- También se corrigió que dos archivos se copiaron a la carpeta con una versión anterior (`docs/manejo_errores.md` y `scripts/etapa5_pruebas.sh`); se verificó su contenido en la carpeta.

## E5. Ejecución en WSL R2 (2026-11-29 02:14, usuario) — `logs/etapa5_20261129_021420.log`
- Ronda 1: 7/7. Ronda 3: 15/15, incluido Ctrl+C al grupo (130, 0 procesos). `NINGUN_PROCESO_RESTANTE`.
- **Ronda 2: 227 passed y 1 failed** de 228 (`logs/pytest_etapa5_20261129_021420.xml`). `test_e2_06` (modal tardío) **pasó** tras la corrección anterior.
- Falló `test_e5_18b_ctrl_c_libera_el_navegador[ctrl_c_al_grupo]`: tras enviar SIGINT al grupo, el proceso **no terminó en 30 s** (TimeoutExpired). La misma situación pasó en la ronda 3, así que es intermitente.
- **Causa probable:** Ctrl+C llegaba también al proceso auxiliar de Playwright (mismo grupo de procesos), que terminaba a la vez que Python gestionaba la interrupción. Según dónde llegara la señal, la interrupción podía perderse y el programa quedaba esperando a un proceso auxiliar ya terminado. Coincide con el mensaje interno *Connection closed while reading from the driver* que se vio en el contenedor (1 de 5).
- **Corrección (`consulta.py`):** el proceso auxiliar se arranca con SIGINT ignorado (lo hereda; solo en el hilo principal y restaurando la señal de inmediato), y Chromium se lanza con `handle_sigint=False`. Ctrl+C lo gestiona solo Python (`KeyboardInterrupt` → `finally`). La prueba ahora muestra el stderr del proceso si vuelve a colgarse.
- Verificación en el contenedor (no es WSL): 12 interrupciones (8 al grupo y 4 al proceso), todas con código 130 en 1,1 s, sin mensajes internos y sin procesos de Chromium; suite sintética **210 passed** (excluida la prueba del script que necesita `.venv`).

## E5. Ejecución en WSL R3 (2026-11-29 02:33, usuario) — `logs/etapa5_20261129_023315.log`
- Ronda 1: 7/7. **Ronda 2: 228 passed**, 0 fallos, 0 errores y 0 omitidas (`logs/pytest_etapa5_20261129_023315.xml`, 539,20 s). Pasaron `test_e2_06` y las dos variantes de `test_e5_18b` (Ctrl+C al proceso y al grupo).
- Ronda 3: 15/15 y paso visible `exit=0`. Ctrl+C al grupo: código 130, Chromium abierto durante la espera y 0 procesos restantes. `NINGUN_PROCESO_RESTANTE`, `fallos=0`. Real: NO EJECUTADA.
- Matriz E5-01 a E5-21: APROBADO (sintético). E5-22 (SIMIT real): NO EJECUTADO.
- Pendientes: E3-14 / E4-17 (multas reales), E3-15 (headless real), términos de uso; archivos de la ETAPA 5 sin commit. No se avanza a la ETAPA 6.

## E5. Correcciones de la revisión (2026-11-29, usuario)
1. **`FiltroRepeticiones`** reutilizaba el resultado de una placa aunque la consulta se hiciera en otra URL. Ahora la clave es (placa normalizada, fuente efectiva): `url`, o la de `modo`, o la del SIMIT, igual que en `simit.consultar_simit`. `olvidar(placa)` la borra en todas las fuentes.
2. **Modo inválido en la interfaz pública:** `consultar_simit(placa, modo="produccion")` lanzaba `AttributeError`. Ahora `problema_de_modo()` comprueba el tipo y los rangos (`headless`, `verbose`, `slow_mo`, `timeout_ms`, `url`, `reintentos`, `pausa_reintento_ms`, `tiempos`) y devuelve `ERROR_INTERNO` con causa `modo_invalido`, sin abrir Chromium. También en la API anterior (`web_search.consultar_simit`).
- Regresiones: `test_e5_17d_repeticiones_distinguen_la_fuente_efectiva` (misma placa, dos URL locales) y `test_e5_02b_modo_invalido_da_error_controlado` (×10).
- Prueba previa en el contenedor (no es WSL): 221 passed (excluida la prueba del script que necesita `.venv`).

### Resultado en WSL — `logs/pytest_e5_revision.log`, `logs/pytest_e5_revision.xml`
- Pytest completo con datos sintéticos: **239 passed**, 0 fallos, 0 errores y 0 omitidas (524,04 s). Son las 228 anteriores más las 11 regresiones nuevas, y todas dieron PASSED.

## E5. Cierre (2026-11-29, usuario)
**Estado: APROBADA CON OBSERVACIONES**, por decisión del usuario. Evidencia: `logs/etapa5_20261129_023315.log` (3 rondas, `fallos=0`, 228 passed) y `logs/pytest_e5_revision.log` (239 passed tras las correcciones). Todas las pruebas son sintéticas.

### Observaciones (se conservan)
1. **Para revisar en la integración (ETAPA 6): `FiltroRepeticiones` con un modo inválido.** La consulta devuelve `ERROR_INTERNO` (`modo_invalido`) y el filtro lo guarda como cualquier resultado. Si después se corrige el modo y la fuente efectiva no cambia, dentro de la ventana se reutilizaría ese error de configuración en lugar de consultar.
2. Ninguna causa de error se ha observado contra el SIMIT real; TLS solo se verifica con la clasificación de mensajes.
3. Una redirección legítima a otro host del SIMIT se reportaría como `redireccion_inesperada`.
4. Siguen PENDIENTES E3-14 / E4-17 (multas reales) y E3-15 (headless real); términos de uso sin revisar.
5. `FiltroRepeticiones` vive en la memoria del proceso.

Commit local de la ETAPA 5 autorizado por el usuario. ETAPA 6 autorizada solo con datos sintéticos; cualquier consulta real requiere autorización por separado.

---
# ETAPA 6 — Modularización e integración
Autorizada por el usuario el 2026-11-29, **solo con datos sintéticos**; cualquier consulta real requiere autorización por separado. Base: commit `fb123c2` (ETAPA 5). Plan maestro: función importable que devuelve un dict serializable, `main.py` con JSON en stdout y diagnósticos en stderr, documentación, ejemplo de integración y prueba desde un segundo script que simule al OCR, sin integrar el OCR ni la RAG.

## E6. Verificación previa
- Ya cumplido en etapas anteriores (no se rehace): `web_search.simit.consultar_simit()` devuelve un dict validado; importar no consulta; JSON en stdout y diagnósticos en stderr; modos visible y headless; `requirements.txt` fijado.
- Carencias: (1) `import web_search` cargaba Playwright; (2) la validación vivía dentro del módulo de navegación; (3) `main.py --placa` (forma del plan) no existía; (4) observación 1 de la ETAPA 5 (el filtro guardaba `ERROR_INTERNO`); (5) faltaban el ejemplo de integración con el OCR y la sección de uso del README.

## Decisión técnica D-08: integración
- `web_search/validacion.py` (nuevo): `validar_entrada`, `normalizar`, `placa_valida`, `enmascarar`; no importa Playwright. `consulta.py` los reexporta (compatibilidad).
- `web_search/__init__.py`: carga diferida (`__getattr__`). `from web_search import consultar_simit` sigue funcionando, pero importar el paquete ya no carga Playwright.
- `FiltroRepeticiones` no guarda `ERROR_INTERNO` (observación 1 de la ETAPA 5, resuelta). Sí guarda los demás fallos, también `navegador_no_inicia`, para no insistir en cada fotograma.
- `main.py --placa PLACA` equivale al posicional; dos placas distintas → error de uso (código 2).
- `examples/integracion_ocr.py`: simula 8 fotogramas del OCR (repetidas, `None`, minúsculas y espacios, inválidas) contra la página local, con `FiltroRepeticiones`.
- README: sección "Uso rápido e integración" (importación, CLI, códigos de salida, timeout, modo visible, pruebas).
- Sin `pyproject.toml` ni instalación del paquete en `.venv` (no se instala nada): otro programa usa `sys.path` o `PYTHONPATH`.

## E6. Archivos
| Archivo | Cambio |
|---|---|
| `web_search/validacion.py`, `examples/integracion_ocr.py`, `tests/test_integracion.py`, `scripts/etapa6_pruebas.sh` | nuevos |
| `web_search/consulta.py` | la validación se mueve a `validacion.py` (reexportada) |
| `web_search/__init__.py` | carga diferida |
| `web_search/repeticiones.py` | no guarda `ERROR_INTERNO` |
| `main.py` | `--placa` |
| `README.md` | uso rápido e integración; estado ETAPA 6 |

## E6. Prueba previa de Claude (contenedor, Chrome del sistema con `xvfb-run`; **no** es el WSL)
- `test_integracion.py`, primera ejecución: 6 fallos, todos del entorno del contenedor (su parche de Chrome va por `PYTHONPATH`, y `import web_search` cargaba Playwright). Se corrigió la carga del paquete (carga diferida) y la prueba ahora quita solo la carpeta del proyecto de `PYTHONPATH`. Segunda: **12 passed**.
- Suite sintética completa: **233 passed** (excluida la prueba del script que necesita `.venv`).
- `etapa6_pruebas.sh` adaptado (sin R1.7, R2 ni el paso visible): `fallos=0`; el ejemplo del OCR dio 8 fotogramas, 3 consultas con navegador, 3 reutilizadas y 2 lecturas inválidas.

## E6. Matriz de verificación
Todas las pruebas son **sintéticas**.

| ID | Requisito | Evidencia | Estado |
|---|---|---|---|
| E6-01 | Responsabilidades separadas sin abstracciones vacías | R1.3, R1.4; test_e6_08 | APROBADO (sintético, WSL) |
| E6-02 | `consultar_simit(placa)` → dict serializable; importar no consulta | test_e6_02, 06; R1.5 | APROBADO (sintético, WSL) |
| E6-03 | `main.py --placa`: JSON en stdout, diagnósticos en stderr, códigos de salida | test_e6_03, 04, 05; R3 | APROBADO (sintético, WSL) |
| E6-04 | Documentación: instalación, dependencias, limitaciones, modo visible, timeout | test_e6_10; README | APROBADO (sintético, WSL) |
| E6-05 | Modo de prueba independiente de la web real | todas las pruebas usan `tests/fixtures/` | APROBADO (sintético, WSL) |
| E6-06 | Segundo script que simula al OCR, desde otro directorio y sin `PYTHONPATH` | test_e6_01, 02; R3 | APROBADO (sintético, WSL) |
| E6-07 | Filtro de repeticiones sin `ERROR_INTERNO` (obs. 1 E5) | test_e6_07 | APROBADO (sintético, WSL) |
| E6-08 | `requirements.txt` = entorno instalado | test_e6_09; R1.6 | APROBADO (sintético, WSL) |
| E6-09 | Regresión de las ETAPAS 0 a 5 | pytest completo | APROBADO (sintético, WSL) |
| E6-10 | Consulta real | — | NO EJECUTADO (requiere autorización aparte) |
| E6-11 | Escaneo de secretos y placas reales (R1.7) | re-ejecución aislada de R1.7 y controles positivos (ver cierre) | APROBADO (sintético, WSL + re-ejecución de R1.7) |

## E6. Comando para el usuario (Ubuntu WSL)
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/etapa6_pruebas.sh
```
Deja `logs/etapa6_<fecha>.log` y `logs/pytest_etapa6_<fecha>.xml`. En el último paso (visible) compare y pulse Enter. No consulta el SIMIT.

## E6. Limitaciones
1. La integración solo se probó con páginas locales: no garantiza acceso real al SIMIT (E3-14, E3-15, E4-17 y E5-22 siguen pendientes; términos de uso sin revisar).
2. El paquete no se instala con `pip`; otro programa debe añadir la carpeta del proyecto a `sys.path` o `PYTHONPATH`.
3. Archivos de la ETAPA 6 sin commit. No se avanza a la ETAPA 7.

## E6. Ejecución en WSL (usuario, 2026-11-29 03:31)
`logs/etapa6_20261129_033156.log`, `logs/pytest_etapa6_20261129_033156.xml`. Resultado: **`fallos=1`**.
- R1.1–R1.6 y R1.8: exit 0. `validacion` importa sin Playwright (`python -S`); `requirements.txt` = entorno (playwright 1.65.2, pytest 9.2.0).
- R2 Pytest: **251 passed**, 0 failures, 0 errors, 0 skipped (591 s).
- R3: CLI `--placa MULTI01` con JSON válido en stdout y 3 líneas de diagnóstico en stderr; ejemplo OCR desde otro directorio con 8 fotogramas, 3 consultas, 3 reutilizadas y 2 inválidas; otro programa con los 4 estados esperados; modo visible CON_INFRACCIONES (3 registros, ventana informativa cerrada); ningún Chromium restante. Consulta real: no ejecutada.
- **R1.7 falló (exit 1) por un falso positivo**: el único archivo señalado fue `scripts/etapa6_pruebas.sh`, porque el texto `bearer ` del propio patrón coincide consigo mismo. No había secretos. En la prueba previa del contenedor R1.7 no se ejecutó (sin git), por eso no se detectó antes. Corrección: el patrón usa clases de un carácter (`beare[r] `, `passwor[d] *=`, `api[_-]?ke[y] *=`, `IUG9[5]`), que no coinciden con su propio texto. El escaneo corregido sobre los 75 archivos versionables o nuevos no devolvió ninguna coincidencia.

## E6. Cierre: corrección de R1.7 (2026-11-29)
Por indicación del usuario se re-ejecuta **solo R1.7**. Las **251 pruebas de WSL** (`logs/pytest_etapa6_20261129_033156.xml`) se conservan como evidencia: no cambió código de `web_search/`, `main.py`, pruebas ni ejemplos. Los md5 de esos 8 archivos coinciden con la versión probada.

**Qué cambió (solo el escaneo y esta bitácora).** `scripts/etapa6_pruebas.sh`, línea 33. Primer intento: clases de un carácter (`beare[r] `), para que el patrón no coincidiera consigo mismo. Al re-ejecutar R1.7, ese patrón señaló `PROGRESS.md`, porque la explicación anterior cita la palabra entre comillas invertidas seguida de un espacio. Patrón final: se exige un **valor** tras la palabra clave.
```
api[_-]?ke[y] *= *[^ ]|beare[r] +[A-Za-z0-9._~+/=-]{8,}|passwor[d] *= *[^ ]|IUG9[5]
```

**Qué se volvió a ejecutar y resultado**
| Control | Resultado |
|---|---|
| R1.7, cuerpo exacto del script, sobre los archivos versionables y nuevos del proyecto | exit 0, sin coincidencias |
| `PROGRESS.md` está en la lista escaneada y su mención del patrón se acepta | aceptado |
| Credencial ficticia en un archivo nuevo sin versionar (repositorio git temporal fuera del proyecto, mismo cuerpo de R1.7) | **detectada**: lista `cred_ficticia.txt`, exit 1 |
| Patrón: asignación de contraseña con valor, asignación de clave de API con valor, cabecera de autorización con token de 16 caracteres, placa real con el prefijo buscado (todas ficticias, en archivo temporal) | las 4 detectadas |
| Patrón: mención en documentación (palabra entre comillas invertidas), `password:` sin valor | no señaladas (esperado) |

Nota: la primera redacción de esta tabla citaba ejemplos literales de asignaciones y R1.7 la señaló; se reescribió de forma descriptiva y R1.7 volvió a dar exit 0 sobre la versión final de esta bitácora.

Limitación: el escaneo es heurístico. No detecta, por ejemplo, asignaciones con dos puntos en lugar de igual ni tokens de menos de 8 caracteres; tampoco señala esta bitácora, que describe los casos sin escribirlos literalmente. No sustituye una revisión del diff antes del commit.

**Estado de la ETAPA 6:** matriz E6-01 a E6-09 y E6-11 aprobadas con datos sintéticos; E6-10 (consulta real) no ejecutada. Pendiente: revisión externa, commit de la ETAPA 6 y autorización de la ETAPA 7.

---
# ETAPA 7 — Validación final, pruebas integrales y preparación para la entrega
Autorizada por el usuario el 2026-11-29, después del commit local de la ETAPA 6 (`537f54a`, 20 archivos, verificado). **Solo datos sintéticos**: ninguna consulta real; cualquiera requiere autorización expresa. No se implementa el OCR ni la RAG.

## E7. Revisión previa
- Revisados: `CLAUDE.md`, este archivo, `README.md`, código, `docs/`, pruebas (251 en la ETAPA 6), registros y auditorías de Codex (E4) y de la ETAPA 2.
- Modularización de la ETAPA 6: implementada (`validacion.py`, carga diferida, `--placa`, filtro sin `ERROR_INTERNO`).
- Los 30 escenarios de prueba pedidos ya tenían cobertura salvo: guarda de red, menú manual con página local, consumidor tipo RAG y consistencia de modos con ventana informativa. El mapa de cobertura está en `docs/validacion_final.md` §6.

## Decisión técnica D-09: validación final
1. `main.py`: el menú aparece **cuando no hay placa ni `--headless`**; antes solo aparecía sin ningún argumento, así que no se podía probar a mano sin consultar el SIMIT real. Ahora admite `--url`, que aparece en la ayuda. `python main.py` se comporta igual que antes.
2. `tests/conftest.py`: guarda autouse. Cada navegador abierto en las pruebas aborta cualquier petición a `*.fcm.org.co` antes de enviarla y la prueba falla. Se comprueba con el host centinela `guarda-simit.test`, sin tocar el sitio real.
3. `examples/consumidor_modulos.py`: `obtener_placa_simulada()` (sin OCR ficticio) → `consultar_simit()` → `interpretar()`, que clasifica el resultado como satisfactoria, parcial o fallida (lectura de referencia para la RAG).
4. `tests/test_validacion_final.py`: 21 pruebas (guarda, consumidor, todos los estados no satisfactorios, menú, modos, documentación sin archivos ni opciones inventadas, ejemplos JSON).
5. `CLAUDE.md` §8 apunta al contrato v1.1. Se mantienen los alias y los scripts históricos. Los ejemplos JSON se validan, pero no se regeneran (regenerarlos cambia la fecha y la duración).
6. Términos de uso (E1-14): la política de datos de la FCM y las preguntas frecuentes del SIMIT no incluyen términos de uso del portal ni mencionan el uso automatizado. Se registra como limitación (PARCIAL).

## E7. Archivos
| Archivo | Cambio |
|---|---|
| `tests/test_validacion_final.py`, `examples/consumidor_modulos.py`, `scripts/etapa7_pruebas.sh`, `docs/manual_pruebas.md`, `docs/manual_integracion.md`, `docs/validacion_final.md` | nuevos |
| `main.py` | menú con opciones (`--url`); ayuda v1.1 |
| `tests/conftest.py` | guarda de red |
| `README.md`, `CLAUDE.md`, `PROGRESS.md` | estado, documentación y contrato vigente |

## E7. Prueba previa de Claude (contenedor, Chrome del sistema con `xvfb-run`; **no** es el WSL)
- Suite sin `test_entorno.py` ni la autoprueba del script de la ETAPA 2: **250 passed**, 0 failed (308 s), con la guarda activa en todas las pruebas.
- `test_validacion_final.py`: **21 passed**. Primera ejecución: `test_e7_06` falló porque faltaban los manuales (aún no escritos) y porque el contenedor no tenía `scripts/etapa2_pruebas.sh`. Los dos son del entorno de prueba.
- `etapa7_pruebas.sh` adaptado: R1.1–R1.4 y R1.7–R1.9 OK; R3.2–R3.5, R3.8 y R3.9 OK. R3.1 falla en el contenedor (`.venv` es un enlace a otro entorno). Primer intento de R3.5: el modo visible no arrancó en `env -i` porque faltaba `XAUTHORITY`; ahora `limpio()` pasa las variables gráficas que existan. Menú manual simulado con `script`: opción inválida, `1`, ` multi 01 ` → CON_INFRACCIONES, `MUL****`, "Presione Enter".

## E7. Matriz
Matriz consolidada de las ETAPAS 0 a 7 (39 requisitos) en `docs/validacion_final.md` §6: 22 APROBADO, 4 PARCIAL, 0 FALLIDO, 11 NO VERIFICADO (8 pendientes solo de la ejecución en WSL, 3 de consultas reales autorizadas) y 2 NO APLICA.

## E7. Comando para el usuario (Ubuntu WSL, sesión nueva)
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/etapa7_pruebas.sh
```
Deja `logs/etapa7_<fecha>.log` y `logs/pytest_etapa7_<fecha>.xml`; se esperan 272 pruebas. Tiene 2 pasos manuales con el menú. No consulta el SIMIT.

## E7. Ejecución en WSL (usuario, 2026-11-29 11:02) — `logs/etapa7_20261129_110243.log`
Resultado: **`fallos=2`**, ambos en los pasos manuales del menú (ver abajo); ningún defecto del módulo.
- R1.1–R1.9: exit 0. `LOCK_COINCIDE`; exclusiones de Git correctas; sin secretos, placa real ni rutas absolutas; las pruebas solo citan el SIMIT en la guarda; entregables presentes.
- R2 Pytest: **272 pruebas, 272 aprobadas**, 0 fallidas, 0 omitidas, 0 errores (641,1 s), `logs/pytest_etapa7_20261129_110243.xml`. Las líneas `ERROR web_search.consulta` del registro son errores **simulados** a propósito por las pruebas.
- R3.1: activación desde `env -i` con `.venv/bin/python` y `browsers/` del proyecto. R3.2: 4 resultados procesados sin intervención. R3.3: filtro de repeticiones OK. R3.4: 5 errores con estado, causa, `null` y código 1. R3.5: mismo resultado en desarrollo y producción (CON_INFRACCIONES, C02, D12, B01). R3.8: `0` sale sin Chromium. R3.9: `NINGUN_PROCESO_RESTANTE`.
- **R3.6 y R3.7 (manuales) no siguieron las instrucciones:** en los dos se eligió directamente la opción 1 (no 9 y luego 1, ni 2) y se escribió una placa distinta de la sintética (registrada como `IUG***`). La página local no la reconoce y respondió con su error simulado, así que el resultado fue `ERROR_SITIO` (`mensaje_del_sitio`) y no CON_INFRACCIONES. Esto es correcto: una placa desconocida nunca da "sin infracciones". **No hubo contacto con el SIMIT**: todas las URL del registro son `file:///…/tests/fixtures/simit_simulado.html`, y la placa completa no aparece en el registro.
- Pendiente: repetir solo los dos pasos manuales con las placas sintéticas.

## E7. Pasos manuales repetidos (usuario, 2026-11-29 11:19) — `logs/etapa7_menu1.txt`, `logs/etapa7_menu2.txt`
- Menú 1 (desarrollo, `--url` local): ventana informativa cerrada; CON_INFRACCIONES, `MUL****`, C02, D12, B01; resumen en la terminal y espera de Enter; recursos liberados.
- Menú 2 (producción): solo el JSON, CON_INFRACCIONES con los mismos códigos, sin pedir Enter.
- Ambos con la URL local; sin la placa real. La opción inválida (`9`) no se escribió en el paso manual: queda verificada solo con entrada simulada (test_e2_menu_3_ya_no_sale y test_e7_04, aprobadas en WSL).

## E7. Cierre de la matriz
`docs/validacion_final.md` §6: **31 APROBADO, 3 PARCIAL, 0 FALLIDO, 3 NO VERIFICADO, 2 NO APLICA** (39 requisitos).
- PARCIAL: F-05 (contenedor de resultados con registros en el DOM real), F-07 (términos de uso), F-13 (CAPTCHA visible en el SIMIT real).
- NO VERIFICADO: F-15 (extracción con multas reales), F-16 (headless contra el SIMIT real) y F-38 (consultas reales de la ETAPA 7). Todos requieren consultas reales autorizadas.
- Archivos de la ETAPA 7 sin commit. Propuesta: commit local con la lista exacta y la etiqueta `v1.0-websearch`, sin push. Ambas cosas esperan la autorización del usuario.

---
# ETAPA 8 — Interfaz gráfica y validación funcional real
Autorizada por el usuario el 2026-11-29. Base: commit `9854039` y etiqueta `v1.0-websearch` (ETAPA 7, verificados). Las consultas reales solo se hacen con placa autorizada y con la autorización expresa del usuario.

## E8. Diagnóstico de "no entra al SIMIT"
- **Causa comprobada (1):** en la prueba manual de la ETAPA 7, el menú usaba a propósito la página local (`--url file:///…/simit_simulado.html`), pero la pantalla no lo indicaba. Con una placa que la página no conoce, la respuesta fue "Error simulado del sitio" (`ERROR_SITIO`). Evidencia: `logs/etapa7_20261129_110243.log` (R3.6/R3.7, todas las URL `file://`). **Defecto corregido:** `main.py` imprime `Fuente: SIMIT REAL` o `Fuente: SIMULADA (… NO es el SIMIT)`. La interfaz muestra una franja verde (real) o amarilla (simulada), y el registro dice `Entrando al SIMIT (portal oficial)` o `Entrando a la página local de prueba (SIMULADA…)`.
- **Sin comprobar todavía:** el código actual no se ha ejecutado contra el SIMIT real desde la ETAPA 2. URL por defecto: `https://www.fcm.org.co/simit/#/home-public` (`selectores.URL_SIMIT`). Playwright y Chromium se inician igual en los dos modos. No hay ninguna condición en el código que impida la consulta real. Herramienta: `scripts/diagnostico_simit.py` abre la portada, comprueba HTTP, URL final, formulario, ventanas informativas y CAPTCHA, guarda una captura **sin escribir ninguna placa ni pulsar Consultar** y comprueba Tkinter. **PENDIENTE** de ejecución por el usuario en WSL.

## Decisión técnica D-10: interfaz y registro
1. `gui.py` (Tkinter/ttk): capa de presentación sobre `consultar_simit()`. La consulta corre en un hilo de trabajo con Playwright dentro, y la interfaz se actualiza solo desde el hilo principal con `Queue` + `after()`. Nunca hay dos consultas a la vez. Al cerrar durante una consulta, se espera la liberación de Chromium. En modo desarrollo la página queda abierta hasta pulsar «Cerrar navegador» (máximo 10 min).
2. Registro: nivel `OK` (25) en `registro.py`, solo tras comprobar el paso. Los pasos de `consulta.py` pasan de DEBUG a INFO con los textos pedidos (Iniciando Chromium, Entrando…, Página cargada, Verificando ventana informativa, Digitando placa, Presionando botón, Esperando resultados, Revisando multas y comparendos, Extrayendo información). `simit.py` registra "Generando JSON" y, según el resultado, `OK Consulta completada` o `WARNING Consulta NO completada (causa, etapa)`. La placa siempre va enmascarada.
3. `web_search/` no importa Tkinter. El OCR sigue usando `consultar_simit()` sin interfaz.

## E8. Archivos
| Archivo | Cambio |
|---|---|
| `gui.py`, `tests/test_gui.py`, `docs/interfaz_grafica.md`, `scripts/diagnostico_simit.py` | nuevos |
| `web_search/consulta.py` | pasos a INFO/OK; mensaje de fuente real/simulada |
| `web_search/simit.py`, `web_search/registro.py` | Generando JSON / Consulta completada; nivel OK |
| `main.py` | línea `Fuente:` (real o simulada) en stderr |
| `README.md`, `PROGRESS.md` | estado y uso de la interfaz |

## E8. Prueba previa de Claude (contenedor, Python 3.13 con Tk 9.0, Chrome del sistema con `xvfb-run`; **no** es el WSL)
- `tests/test_gui.py`: primera ejecución, 4 fallos de la propia prueba. El registro de la terminal apuntaba a un `stderr` anterior a la captura de pytest; ahora `TerminalHandler` escribe siempre en el `sys.stderr` vigente. Además, el mensaje final de la ventana pisaba el estado "Consulta terminada"; los mensajes propios ya no lo hacen. Segunda ejecución: **18 passed** (75 s).
- Regresión completa (sin `test_entorno.py`, la autoprueba de la ETAPA 2 ni `test_e6_09`, que dependen de `.venv`): **271 passed** (387 s).
- `diagnostico_simit.py` contra la página local (`--url`): todos los pasos OK, ventana cerrada, sin escribir placa.

## E8. Matriz de verificación
| ID | Requisito | Evidencia | Estado |
|---|---|---|---|
| E8-01 | Causa comprobada del "no entra al SIMIT" | log de la ETAPA 7 (URL `file://`); indicador añadido | APROBADO (causa 1) |
| E8-02 | Acceso real a la portada con el código actual (sin consulta) | `diagnostico_simit.py` en WSL | NO VERIFICADO |
| E8-03 | Tkinter disponible en WSL | `diagnostico_simit.py` | NO VERIFICADO |
| E8-04 | Ventana con todos los componentes; Enter; mayúsculas | test_e8_01, 01b, 02 | APROBADO (contenedor) |
| E8-05 | Placa válida, inválida y campo vacío | test_e8_03, 06 | APROBADO (contenedor) |
| E8-06 | Selección de modos; ralentización y página abierta en desarrollo | test_e8_04, 12 | APROBADO (contenedor) |
| E8-07 | Consulta simulada con infracciones, sin infracciones y fallida; varios registros | test_e8_06, 07, 08, 08b | APROBADO (contenedor) |
| E8-08 | Estado, registro en la terminal ([INFO]/[OK]) y sin congelamiento | test_e8_06, 09 | APROBADO (contenedor) |
| E8-09 | Sin consultas simultáneas; cierre durante la consulta; recursos | test_e8_10, 11, 13; fixture de procesos | APROBADO (contenedor) |
| E8-10 | Función importable sin Tkinter; regresión | test_e8_14; 271 passed | APROBADO (contenedor) |
| E8-11 | Regresión y pruebas de la interfaz en WSL | pytest en WSL | NO VERIFICADO |
| E8-12 | Consulta real visual con placa autorizada (interfaz, desarrollo) | — | NO VERIFICADO (requiere autorización) |
| E8-13 | Consulta real headless (interfaz, producción) | — | NO VERIFICADO (requiere autorización) |

## E8. Diagnóstico real (usuario, 2026-11-29 11:44) — `logs/diagnostico_simit_20261129_114409.log`
- Chromium 159 visible: portada del SIMIT con HTTP 200 y sin redirecciones (`#/home-public`). Formulario `#txtBusqueda` listo a los 8,0 s. `#modalInformation` cerrada automáticamente a los 8,8 s.
- `#consultar` "no visible" a los 33,5 s: la captura muestra la página de resultados (`#/estado-cuenta`) con "No tienes comparendos ni multas registradas en Simit". Durante la observación, el usuario hizo **a mano** una consulta con su placa; el script no escribe placas. En la página de resultados el botón es `#btnNumDocPlaca`. No es un defecto. La captura (en `logs/`, no versionado) contiene la placa completa.
- **Bloqueante para la interfaz:** `ModuleNotFoundError: No module named 'tkinter'`. Falta el paquete del sistema `python3-tk`, que requiere sudo y lo instala el usuario.
- E8-02: APROBADO (acceso real a la portada, formulario y ventana informativa). E8-03: FALLIDO, pendiente de `python3-tk`.
- Por indicación del usuario no se hacen más pruebas simuladas. Siguiente paso: consulta real autorizada con su placa desde `gui.py`.

## E8. Consulta REAL desde la interfaz (usuario, 2026-11-29 12:06) — `logs/gui_real_20261129_120656.log`
- Producción (invisible): `Entrando al SIMIT (portal oficial)`, HTTP 200, formulario listo, placa digitada (`IUG***`), botón pulsado, ventana informativa cerrada sola. Resultado **SIN_INFRACCIONES** ("No tienes comparendos ni multas registradas en Simit"), `portal_oficial`, 11,9 s.
- Desarrollo (visible, slow_mo 500 ms): la misma secuencia y el mismo resultado, en 13,6 s. Resultados presentados en la interfaz.
- E8-12 y E8-13: **APROBADO** (consulta real sin infracciones, en los dos modos). El caso real **con** infracciones sigue NO VERIFICADO: la placa autorizada no tiene registros.

## E8. Corrección: cierre automático de Chromium (petición del usuario)
- Se quitan el botón «Cerrar navegador» y la casilla «Mantener abierta». En modo desarrollo hay una **pausa de observación de 3 s**, configurable en la ventana, y después Chromium se cierra solo. En producción se cierra de inmediato. La ventana conserva los resultados y admite otra consulta.
- `consulta._cerrar` (en el `finally`, también ante errores): `INFO Cerrando el navegador y liberando los recursos de Playwright` → `OK Navegador cerrado`, o un WARNING por cada recurso que no se pudo liberar. La lógica de consulta y extracción no cambia.
- Se ajustaron las 3 pruebas existentes que usaban el botón eliminado (sin pruebas nuevas). `tests/test_gui.py`: 18 passed en el contenedor.

## E8. Consulta REAL con cierre automático (usuario, 2026-11-29 12:14) — `logs/gui_real_20261129_121449.log`
Registrado en el cierre documental, a partir del registro existente (no se hizo ninguna consulta nueva).
- Producción: `Entrando al SIMIT (portal oficial)`, HTTP 200 a los 4,6 s, ventana informativa cerrada sola, **SIN_INFRACCIONES** a los 7,6 s; `Cerrando el navegador…` y `[OK] Navegador cerrado` a los 7,7 s.
- Desarrollo (`slow_mo` 500 ms): página cargada a los 6,0 s, **SIN_INFRACCIONES** a los 11,5 s, `Pausa de observación: 3 s`, página → contexto → navegador → Playwright liberados y `[OK] Navegador cerrado` a los 14,7 s. `Aplicación cerrada` al salir.
- El cierre automático de Chromium queda verificado en uso real (E8-14).

## E8. Matriz actualizada al cierre (las filas anteriores se conservan como historia)
| ID | Estado al cierre | Evidencia |
|---|---|---|
| E8-01 | APROBADO | causa 1 corregida con el indicador de fuente |
| E8-02 | APROBADO | `logs/diagnostico_simit_20261129_114409.log` |
| E8-03 | APROBADO | `python3-tk` instalado por el usuario; `gui.py` abrió en WSL (`logs/gui_real_*.log`) |
| E8-04 a E8-10 | APROBADO (solo contenedor) | `tests/test_gui.py`, 18 passed; regresión 271 passed |
| E8-11 | NO VERIFICADO | pruebas de la interfaz y regresión en WSL no ejecutadas |
| E8-12, E8-13 | APROBADO | consultas reales `SIN_INFRACCIONES` (12:06 y 12:14) |
| E8-14 | APROBADO | cierre automático de Chromium en uso real (12:14) |
| Caso real con infracciones | NO VERIFICADO | la placa autorizada no tiene registros |

## Cierre del desarrollo — documentación técnica integral (2026-11-29)
Petición del usuario: documentación exhaustiva y autosuficiente, sin funciones nuevas, sin pruebas nuevas, sin consultas al SIMIT y sin cambiar el comportamiento del código.
- **Nuevos:** `AGENTS.md`, `docs/CONTEXTO_MAESTRO.md`, `docs/ARQUITECTURA.md`, `docs/MANUAL_USUARIO.md`, `docs/MANUAL_TECNICO.md`, `docs/REPOSITORIO.md`, `docs/INFORME_FINAL.md`.
- **Renombrados (solo mayúsculas) y ampliados:** `docs/manual_pruebas.md` → `docs/MANUAL_PRUEBAS.md` (§15 interfaz, §16 inventario de 290 pruebas, §17 pruebas reales); `docs/manual_integracion.md` → `docs/MANUAL_INTEGRACION.md` (modos, evidencia real de la ETAPA 8, ejemplo JSON sintético).
- **Actualizados:** `README.md`, `CLAUDE.md` (lectura inicial, ETAPA 8, §8.2, §10 Git), `docs/README.md` (índice), `docs/interfaz_grafica.md` §8, `docs/validacion_final.md` (§11 añadida; la matriz de la ETAPA 7 no se reescribe).
- **Referencias de ruta** (por el cambio de nombre, sin cambiar ninguna comprobación): lista `DOCS` de `tests/test_validacion_final.py` y control R1.9 de `scripts/etapa7_pruebas.sh`.
- **Código funcional:** sin cambios.
- **Verificación documental** (sin pruebas funcionales ni consultas): rutas y opciones citadas en los documentos comprobadas con la misma regla de test_e7_06, firmas comprobadas contra el código, recolección de pytest (290) sin ejecutar, búsqueda de secretos y de la placa real.
- **Pendiente:** commits locales propuestos en `logs/commit_etapa8_y_docs.sh` (código de la ETAPA 8 y documentación), que el usuario debe autorizar y ejecutar.

## E8. Falso positivo de CAPTCHA (usuario, 2026-11-29 14:09) — `logs/gui_real_20261129_140910.log`
- **Hecho:** en la misma sesión de `gui.py`, la consulta en producción dio `SIN_INFRACCIONES` (11,0 s). La siguiente, en desarrollo, terminó a los 9,0 s con `REQUIERE_INTERVENCION_HUMANA` (causa `captcha`, etapa `carga`), justo después de cerrar `#modalInformation` y **antes de escribir la placa**.
- **Diagnóstico:** falso positivo. En el sitio real, `#whcModal` es el aviso automático de WeHateCaptcha: «¡Espera un momento! Estamos realizando algunas validaciones para la seguridad de tu información», con una barra de progreso animada y **sin ningún control** (DOM real, `logs/etapa1/20261128_220724/dom_renderizado.html`). El navegador resuelve la prueba de trabajo solo (ETAPA 1: los desafíos bajaron de 5 a 4 sin interacción). El código trataba cualquier aparición visible como CAPTCHA humano. Además, Playwright considera visible un modal en transición con opacidad 0.
- **Corrección (sin evadir nada):** `selectores.CONTROLES_CAPTCHA`; `consulta.manejar_captcha` se detiene de inmediato solo si `#whcModal` muestra un control interactivo; si no, espera a que **el propio sitio** cierre el aviso (`ESPERA_VALIDACION_MS` = 30 s, dentro del límite global) y, si no lo cierra, se detiene con `REQUIERE_INTERVENCION_HUMANA`. `estado.esperar_senal` usa el mismo criterio. No se pulsa, oculta ni resuelve nada.
- **Pruebas existentes (contenedor, no WSL):** las 10 de CAPTCHA (`-k captcha`, `e5_11`, `e8_08`, visibilidad) aprobadas; `test_consulta_simulada.py` + `test_extraccion.py`: 79 aprobadas y 1 fallida, la autoprueba de la ETAPA 2 que depende de `.venv` (ya excluida en el contenedor). Sin pruebas ni fixtures nuevos.
- **NO VERIFICADO en real:** requiere una consulta autorizada en modo desarrollo en la que vuelva a aparecer el aviso.

## E8. Verificación real de la corrección del CAPTCHA (usuario, 2026-11-29 14:33–14:35)
- Corrección confirmada en Git por el usuario: `a059115`.
- `logs/gui_real_20261129_143344.log` y `logs/gui_real_20261129_143529.log`: 5 consultas reales (2 en desarrollo y 3 en producción), todas `SIN_INFRACCIONES` desde `portal_oficial`. El aviso automático `#whcModal` apareció 3 veces y el propio sitio lo cerró en 3,2 s, 2,3 s y 1,3 s. Cierre de Chromium correcto en todas.
- E8-15 (sin falso positivo de CAPTCHA): **APROBADO**. Sigue sin verificar en real un CAPTCHA que pida interacción humana.
- Documentado en `docs/ERRORES_CORREGIDOS.md` (EC-01) y actualizado en `docs/CONTEXTO_MAESTRO.md`, `docs/INFORME_FINAL.md`, `docs/MANUAL_INTEGRACION.md`, `docs/MANUAL_USUARIO.md`, `docs/MANUAL_PRUEBAS.md`, `docs/interfaz_grafica.md`, `docs/README.md` y `README.md`.
