# WebSearch_SIMIT

Módulo Python del proyecto TAM que consulta, para una placa entregada por el OCR, las infracciones registradas en el
SIMIT (Colombia) mediante Playwright + Chromium, sin API Keys, y devuelve un resultado JSON estructurado.

**Estado actual: ETAPA 8 (interfaz gráfica y operación real) lograda; cierre documental.** ETAPAS 0–7 confirmadas en Git (último commit `9854039`, etiqueta `v1.0-websearch`, 272/272 pruebas en WSL). El código de la ETAPA 8 está **pendiente de confirmar** en Git (`docs/REPOSITORIO.md`). Contra el SIMIT real, con una placa autorizada sin registros, la consulta dio `SIN_INFRACCIONES` en los modos visible e invisible, con cierre automático de Chromium. La extracción con multas reales **no está verificada**. Este módulo no incluye el OCR ni la RAG, y no usa IA en tiempo de ejecución.

**Empiece por `docs/CONTEXTO_MAESTRO.md`** (tarjeta de contexto y ruta de lectura). Documentación: `docs/ARQUITECTURA.md` (diagramas), `docs/MANUAL_USUARIO.md`, `docs/MANUAL_TECNICO.md`, `docs/MANUAL_INTEGRACION.md` (para los compañeros del OCR y la RAG), `docs/MANUAL_PRUEBAS.md`, `docs/INFORME_FINAL.md` (historia, rendimiento medido, limitaciones), `docs/REPOSITORIO.md` (Git), `docs/ERRORES_CORREGIDOS.md` (errores reales y su corrección), `docs/interfaz_grafica.md`, `docs/estructura_json.md` (contrato v1.1), `docs/manejo_errores.md` y `docs/validacion_final.md` (matriz de la ETAPA 7). Agentes de IA: `AGENTS.md` y `CLAUDE.md`.

## Uso rápido e integración
Requisitos: entorno instalado según **Instalación** (`.venv` con `requirements.txt`: Playwright 1.65.2 y Pytest 9.2.0, y Chromium en `browsers/`). No usa API Keys, servicios comerciales ni agentes de IA en tiempo de ejecución.

**Desde otro programa** (p. ej. el componente OCR); devuelve un `dict` validado y serializable a JSON, sin `input()` ni archivos:
```python
import sys; sys.path.insert(0, "/mnt/c/WebSearch_SIMIT")   # o PYTHONPATH=/mnt/c/WebSearch_SIMIT
from web_search.simit import consultar_simit
resultado = consultar_simit(placa_autorizada, headless=True)   # headless=False: modo desarrollo visible
if resultado["consulta_exitosa"]:
    codigos = [g["codigo_infraccion"] for g in resultado["infracciones"]]   # para la RAG
else:
    causa = resultado["error"]["causa"]   # un fallo nunca equivale a "sin infracciones"
```
Varias lecturas de la misma placa (fotogramas): `web_search.repeticiones.FiltroRepeticiones`. Ejemplos **sintéticos** contra la página local: `python examples/consumidor_modulos.py` (placa simulada → consulta → lectura para la RAG) y `python examples/integracion_ocr.py` (fotogramas repetidos).

**Terminal** (JSON en stdout; diagnósticos en stderr):
```bash
python main.py --placa ABC123 --headless              # producción: sin ventana ni preguntas
python main.py --placa ABC123                         # desarrollo: ventana visible, slow_mo 500 ms, Enter para cerrar
python main.py --placa ABC123 --headless --timeout 90 --reintentos 0 --log-nivel INFO --exportar r.json
```
**Menú manual** (`[1]` desarrollo, `[2]` producción, `[0]` salir): `python main.py` consulta el SIMIT real (solo placas autorizadas); para probarlo con la página local:
```bash
python main.py --url "file:///mnt/c/WebSearch_SIMIT/tests/fixtures/simit_simulado.html?modal=carga"
```
Códigos de salida: 0 consulta satisfactoria, 1 consulta fallida o placa inválida, 2 uso incorrecto, 3 no se pudo exportar, 130 Ctrl+C.
`--timeout S` fija navegación, formulario y resultado (60 s); desde Python, `consulta.Tiempos` permite ajustar cada fase y el límite global (`docs/manejo_errores.md`).
Las pruebas usan páginas locales (`tests/fixtures/`) y una guarda de red impide contactar el SIMIT: `python -m pytest -q`. Verificación final: `bash scripts/etapa7_pruebas.sh`. Solo consulte placas autorizadas.

## Interfaz gráfica (ETAPA 8)
```bash
python gui.py                                                                                   # SIMIT REAL (solo placas autorizadas)
python gui.py --url "file:///mnt/c/WebSearch_SIMIT/tests/fixtures/simit_simulado.html?modal=carga"   # página local SIMULADA
```
Placa (mayúsculas y Enter), modo desarrollo (Chromium visible, ralentización y pausa de observación de 3 s antes del cierre automático) o producción (invisible), progreso y resultados con tabla. Una franja indica si la fuente es el **SIMIT REAL** o una página **SIMULADA**. Requiere Tkinter (`python3-tk`, con sudo). Detalle: `docs/interfaz_grafica.md`. Diagnóstico de acceso al SIMIT sin consultar placas: `python scripts/diagnostico_simit.py`.

## Ubicación
- Windows: `C:\WebSearch_SIMIT`
- Ubuntu/WSL: `/mnt/c/WebSearch_SIMIT`

## Requisitos del entorno
- Windows con WSL2 y Ubuntu.
- Python 3.9 o superior con el módulo `venv` (paquete `python3-venv` en Ubuntu).
- Git (opcional, para el control de versiones local).
- Soporte gráfico WSLg (incluido en WSL de Windows 11 / Windows 10 actualizado) para ver el navegador.
- Conexión a internet para instalar dependencias y descargar Chromium.
- Bibliotecas del sistema para Chromium (libnspr4, libnss3, etc.): `python -m playwright install-deps chromium`, que requiere sudo y aprobación previa.

## Estructura
```
.venv/            entorno virtual (no versionado)
browsers/         Chromium descargado por Playwright (no versionado)
gui.py            interfaz gráfica (Tkinter), solo presentación
web_search/       paquete: simit (interfaz pública), consulta, validacion, estado, extraccion, estructura, registro, repeticiones, presentacion, selectores
tests/            pruebas de pytest y fixtures sintéticos
examples/         demostraciones ejecutables
docs/             documentación y evidencia redactada
scripts/          instalación (etapa0_setup.sh), activación (activar_entorno.sh) y verificación por etapa (etapa7_pruebas.sh: final)
logs/             registros de ejecución (no versionado)
CLAUDE.md         instrucciones permanentes para el agente
AGENTS.md         resumen de reglas para cualquier agente de IA
PROGRESS.md       bitácora de avance por etapas
requirements.txt  dependencias directas con versión exacta
requirements-lock.txt  árbol completo congelado (pip freeze)
```

## Instalación o reproducción desde cero
En una terminal de Ubuntu, **sin sudo**:
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/etapa0_setup.sh
```
El script inspecciona el equipo, crea `.venv` (o lo reutiliza si ya existe), instala
`requirements` dentro de él, descarga Chromium en `browsers/`, diagnostica las bibliotecas
del sistema que falten (sin instalarlas) y ejecuta las tres rondas de verificación.
Todo queda registrado en `logs/`.

Instalación manual equivalente:
```bash
cd /mnt/c/WebSearch_SIMIT
python3 -m venv .venv
source scripts/activar_entorno.sh
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m playwright install chromium
```
Si faltan bibliotecas del sistema, `python -m playwright install-deps --dry-run chromium`
muestra el comando `apt` necesario. Ese comando requiere sudo y aprobación previa.

## Verificación sin reinstalar
```bash
bash /mnt/c/WebSearch_SIMIT/scripts/verificar_etapa0.sh
```
Ejecuta tres rondas: entorno y dependencias, pytest, y pytest en un proceso limpio con `env -i`. No instala nada y guarda el registro en `logs/verificacion_*.log`.

## Activación del entorno (cada sesión nueva)
```bash
source /mnt/c/WebSearch_SIMIT/scripts/activar_entorno.sh
```
Activa `.venv` y define `PLAYWRIGHT_BROWSERS_PATH=/mnt/c/WebSearch_SIMIT/browsers`.
No modifica `~/.bashrc` ni ningún archivo global. Para salir: `deactivate`.

## Configuración de Playwright y ubicación de Chromium
Playwright busca los navegadores en la ruta de `PLAYWRIGHT_BROWSERS_PATH`. Para comprobarlo:
```bash
python -c "from playwright.sync_api import sync_playwright as s; p=s().start(); print(p.chromium.executable_path); p.stop()"
```
La ruta debe empezar por `/mnt/c/WebSearch_SIMIT/browsers/`.

## Pruebas
```bash
source /mnt/c/WebSearch_SIMIT/scripts/activar_entorno.sh
cd /mnt/c/WebSearch_SIMIT
python -m pytest -v -rA
python examples/demo_navegador_visible.py      # demostración visual
```
Las pruebas de la ETAPA 0 (`tests/test_entorno.py`) usan solo `tests/fixtures/formulario_prueba.html` (sintético) y `https://example.com`. Inventario completo (290 pruebas): `docs/MANUAL_PRUEBAS.md` §16.
`ETAPA0_PAUSA_VISUAL=5 python -m pytest -k modo_grafico` mantiene la ventana abierta 5 s.

> Las secciones siguientes, por etapa, se conservan como historia de cada entrega. El comportamiento vigente está en `docs/MANUAL_TECNICO.md` y en los demás manuales.

## Consulta básica (ETAPA 2)
**Terminal (`main.py`):**

| Comando | Comportamiento |
|---|---|
| `python main.py` | menú: 1. visible, 2. headless, 0. salir (sin abrir Chromium); luego pide la placa (vacía = cancelar, código 2) |
| `python main.py PLACA` | visible: slow_mo de 500 ms, mensajes de cada paso, resultados abiertos hasta pulsar Enter |
| `python main.py PLACA --slow-mo 800` / `--no-keep-open` | visible con otra ralentización / cierra sin esperar |
| `python main.py PLACA --headless` | sin ventana, sin pausas ni preguntas; imprime JSON |

**Desde otro programa** (sin menús ni `input()`):
```python
from web_search import consultar_simit
r = consultar_simit("ABC123", headless=True)   # r.estado, r.mensaje, r.etapa, r.modales_cerrados ...
```
Las ventanas informativas (`.modal.show` distintas de `#whcModal`) se cierran con su propio botón (`button.modal-info-close`, `button.close`, `[data-dismiss=modal]`) mediante `page.add_locator_handler`, también si aparecen con retraso. Después se verifica que hayan desaparecido.
Si `#whcModal` (CAPTCHA) aparece, la consulta se detiene con `REQUIERE_INTERVENCION_HUMANA` (desde la ETAPA 8, solo si muestra un control interactivo o la validación automática del sitio no termina en 30 s; ver `docs/ERRORES_CORREGIDOS.md`). Si una ventana informativa no se puede cerrar, termina con `ERROR_MODAL` e indica la etapa.

Estados provisionales: `SIN_REGISTROS`, `CON_REGISTROS` (solo con un selector de tabla verificado; por ahora ninguno), `RESULTADO_NO_VERIFICADO`, `REQUIERE_INTERVENCION_HUMANA`, `ERROR_MODAL`, `ERROR_SITIO`, `TIEMPO_AGOTADO`, `ENTRADA_INVALIDA` y `ERROR_NAVEGADOR`.
Pruebas (la página local es simulada, no el SIMIT): `bash scripts/etapa2_pruebas.sh`. Sale con 1 si falla alguna comprobación.

## Extracción de resultados (ETAPA 3)
`consultar_simit()` devuelve además `registros` (comparendos y multas: tipo, número, fecha, código de infracción, descripción, estado, secretaría, valor y valor a pagar), `acuerdos`, `resumen` y `advertencias`. Un campo ausente es `None`.
Estados: `CON_INFRACCIONES`, `SIN_INFRACCIONES`, `SOLO_ACUERDOS_PAGO`, `EXTRACCION_PARCIAL` (también si falta el código de infracción), `RESULTADO_DESCONOCIDO`, `ERROR_NAVEGACION`, `TIEMPO_AGOTADO`, `ACCESO_RESTRINGIDO` y `REQUIERE_INTERVENCION_HUMANA`, además de `ERROR_SITIO`, `ERROR_MODAL` y `ENTRADA_INVALIDA`.
En modo visible, la terminal muestra cada registro extraído para compararlo con la página antes de pulsar Enter.
Selectores y supuestos: `docs/extraccion_resultados.md`. Verificación en 3 rondas, con datos sintéticos: `bash scripts/etapa3_pruebas.sh`.

## Resultados JSON (ETAPA 4)
**Interfaz para otros módulos** (devuelve un `dict` nativo y validado, serializable a JSON; sin `input()`, menús ni archivos):
```python
from web_search.simit import consultar_simit
from web_search.estructura import a_json, exportar
resultado = consultar_simit(placa, headless=False)   # headless=True: modo producción
print(a_json(resultado))                             # exportar(resultado, "r.json") solo si se pide
```
Campos: `placa` (enmascarada), `fuente`, `fecha_consulta` (ISO 8601 con zona), `estado_consulta`, `consulta_exitosa`, `tiene_infracciones`, `cantidad_infracciones`, `cantidad_extraida`, `cantidad_total_sitio`, `moneda` (COP), `infracciones`, `acuerdos_pago`, `resumen_sitio`, `advertencias`, `error` y `diagnostico`. En una consulta fallida, `tiene_infracciones`, `cantidad_infracciones` e `infracciones` son `null`, nunca `false`/`0`/`[]`.
Terminal: `python main.py PLACA [--headless] [--exportar RUTA [--sobrescribir]]` imprime el JSON; sin `--exportar` no guarda nada.
Esquema, estados y ejemplos sintéticos: `docs/estructura_json.md` y `examples/json/`. Verificación en 3 rondas, con datos sintéticos: `bash scripts/etapa4_pruebas.sh`.

## Errores y robustez (ETAPA 5)
- Cada fallo devuelve `estado_consulta` y `error.causa` (p. ej. `dns`, `tls`, `sin_conexion`, `http_503`, `redireccion_inesperada`, `navegador_cerrado`, `tiempo_resultado`, `captcha`). Catálogo, tiempos y reintentos: `docs/manejo_errores.md`.
- `consultar_simit()` (de `web_search.simit`) nunca lanza excepciones al programa que la llama; un fallo no previsto es `ERROR_INTERNO`.
- Tiempos por fase con `consulta.Tiempos` (navegación, formulario, modal, resultado, extracción y global). Solo se reintenta la carga inicial ante errores temporales (`--reintentos N`); nunca un CAPTCHA, un bloqueo, una entrada inválida ni una consulta ya enviada.
- Lecturas repetidas del OCR: `web_search.repeticiones.FiltroRepeticiones(ventana_s=300)` reutiliza el resultado de la misma placa sin abrir el navegador.
- Logging estándar (`web_search`): `--log-nivel DEBUG|INFO|WARNING|ERROR|CRITICAL` y `--log-archivo RUTA` (solo si se pide). Nunca registra la placa completa.
- Ctrl+C libera página, contexto, navegador y Playwright, y `main.py` sale con 130.
- Verificación en 3 rondas, con datos sintéticos: `bash scripts/etapa5_pruebas.sh`.

## Limitaciones
- Solo se ha consultado el SIMIT real con una placa autorizada sin registros: 3 veces en las ETAPAS 1 y 2 (visible, código anterior) y 4 desde `gui.py` en la ETAPA 8 (2 visibles y 2 invisibles), siempre sin registros. La estructura con multas no se ha observado renderizada. Lista completa: `docs/INFORME_FINAL.md` §6.
- `/mnt/c` es un sistema de archivos de Windows montado en WSL: la instalación y las pruebas son
  más lentas que en el disco Linux. Se mantiene ahí por requisito del proyecto.
