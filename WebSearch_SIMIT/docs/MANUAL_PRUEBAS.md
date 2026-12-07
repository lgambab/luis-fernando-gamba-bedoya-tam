# Manual práctico de pruebas — WebSearch_SIMIT (ETAPAS 7 y 8)

> Actualizado en el cierre documental (ETAPA 8). Antes se llamaba `manual_pruebas.md`. Las secciones 1–14 son las de la ETAPA 7; la 15 (interfaz gráfica), la 16 (inventario) y la 17 (pruebas reales) se añadieron al cierre.

Todo lo que sigue usa la página **local y sintética** `tests/fixtures/simit_simulado.html`, salvo donde se indica **SIMIT real**. Una consulta real solo se hace con una placa autorizada y con autorización expresa; nunca en masa.

Variable usada en los ejemplos (cópiela tal cual en la terminal):
```bash
LOCAL="file:///mnt/c/WebSearch_SIMIT/tests/fixtures/simit_simulado.html?modal=carga"
```

## 1. Abrir Ubuntu
Menú Inicio de Windows → **Ubuntu** (o, en PowerShell, `wsl`). **Aprobación:** aparece el indicador `$` de Ubuntu.

## 2. Ir a la carpeta del proyecto
```bash
cd /mnt/c/WebSearch_SIMIT
```
**Aprobación:** `ls` muestra `main.py`, `web_search/`, `tests/`, `docs/`.

## 3. Activar el entorno (cada sesión nueva)
```bash
source scripts/activar_entorno.sh
```
**Esperado:** `[WebSearch_SIMIT] entorno activo`, con `python` dentro de `.venv` y `PLAYWRIGHT_BROWSERS_PATH` en `browsers/`. **Aprobación:** `python -c "import playwright; print('ok')"` imprime `ok`. Si dice *no existe .venv*, ejecute `bash scripts/etapa0_setup.sh` (sección 14).

## 4. Ejecutar el programa
| Uso | Comando |
|---|---|
| Menú contra la página local (pruebas) | `python main.py --url "$LOCAL"` |
| Menú contra el **SIMIT real** (solo placa autorizada) | `python main.py` |
| Directo, producción | `python main.py --placa MULTI01 --headless --url "$LOCAL"` |
| Directo, desarrollo | `python main.py --placa MULTI01 --url "$LOCAL"` |

El menú muestra `[1] Desarrollo — Navegador visible`, `[2] Producción — Navegador invisible`, `[0] Salir`. Cualquier otra opción responde `Opción no válida.` y vuelve a preguntar. `0` sale con código 0 sin abrir Chromium.

## 5. Modo desarrollo (opción 1)
Se abre Chromium **visible** con `slow_mo` de 500 ms; en la terminal (stderr) aparecen los pasos: carga, ventana informativa detectada y cerrada, placa escrita, consulta y fin. Al terminar se imprime el resumen legible y la página queda abierta hasta pulsar **Enter**.
**Aprobación:** se ve cada acción en la ventana; el resumen coincide con la página; tras Enter el navegador se cierra y se imprime el JSON.

## 6. Modo producción (opción 2)
No abre ventana ni hace pausas ni preguntas tras la placa; solo imprime el JSON (avisos en stderr si los hay).
**Aprobación:** el JSON aparece sin pedir Enter; con la misma placa, `estado_consulta`, `infracciones` y demás campos coinciden con el modo desarrollo (solo cambian `fecha_consulta` y `diagnostico`).

## 7. Introducir manualmente una placa
Tras elegir el modo, escriba la placa y pulse Enter. Se aceptan minúsculas y espacios (`" multi 01 "` → `MULTI01`). Guiones, puntos o tildes se rechazan sin abrir Chromium (`ENTRADA_INVALIDA`, causa `caracteres_no_permitidos`). Placa vacía: `Placa vacía: consulta cancelada.` (código 2).

Placas sintéticas de la página local:
| Placa | Resultado esperado |
|---|---|
| `MULTI01` | `CON_INFRACCIONES`, códigos `C02`, `D12`, `B01` |
| `UNA0001` | `CON_INFRACCIONES`, 1 registro (`C02`) |
| `SINREG1` | `SIN_INFRACCIONES` |
| `ACUERD1` | `SOLO_ACUERDOS_PAGO` |
| `PARCIA1` | `EXTRACCION_PARCIAL` (el resumen no cuadra) |
| `VACIA01`, `DESCONOCIDO1` | `RESULTADO_DESCONOCIDO` |
| `CAPTCHA1` | `REQUIERE_INTERVENCION_HUMANA` |
| `LENTO1` | `TIEMPO_AGOTADO` (use `--timeout 5`) |
| `AB-12` | `ENTRADA_INVALIDA` |

Variantes de la ventana informativa en la URL: `?modal=carga` (inmediata), `?modal=retraso&ms=700` (tardía), `?modal=ninguno`, `?modal=reaparece`, `?modal=sincierre` (no se puede cerrar → `ERROR_MODAL`).

## 8. Comprobar visualmente la consulta
En modo desarrollo, compare la tabla de Chromium con el resumen impreso: tipo, número, código, fecha, estado, secretaría y valores. **Aprobación:** coinciden registro a registro.

## 9. Ver el resultado JSON
El JSON (contrato v1.1, `docs/estructura_json.md`) sale por **stdout**; los diagnósticos por stderr. Para verlo solo:
```bash
python main.py --placa MULTI01 --headless --url "$LOCAL" 2>/dev/null | python -m json.tool
```
**Aprobación:** `estado_consulta` es `CON_INFRACCIONES`, `consulta_exitosa` es `true`, `placa` sale enmascarada (`MUL****`).

## 10. Exportar resultados
```bash
python main.py --placa MULTI01 --headless --url "$LOCAL" --exportar /tmp/resultado.json
```
No sobrescribe un archivo existente (código 3) salvo con `--sobrescribir`. Guarde fuera del proyecto o en `logs/` (no versionado) cualquier resultado real.

## 11. Prueba automática simulada (otro programa, sin intervención)
```bash
python examples/consumidor_modulos.py      # placa simulada → consultar_simit → lectura para la RAG
python examples/integracion_ocr.py         # 8 fotogramas con repeticiones, filtradas por FiltroRepeticiones
```
**Aprobación:** el primero imprime 4 líneas: `satisfactoria` (C02, D12, B01), `satisfactoria` (sin infracciones), `parcial` y `fallida` (`sin_placa`, `tiene_infracciones: null`). El segundo termina con 3 consultas con navegador, 3 reutilizadas y 2 lecturas inválidas. Ninguno pide nada por teclado.

## 12. Todas las pruebas automatizadas
```bash
python -m pytest -q                                   # suite completa (sintética; ~10 min)
python -m pytest -q tests/test_validacion_final.py    # solo las de la ETAPA 7
bash scripts/etapa7_pruebas.sh                        # verificación final en 3 rondas, con registro
```
**Aprobación:** `0 failed`; el script termina con `FIN ETAPA 7 — fallos=0`. Una guarda de red (`tests/conftest.py`) hace fallar cualquier prueba que intente contactar el SIMIT. Las pruebas `test_07*` de la ETAPA 0 sí usan internet (`example.com`), no el SIMIT.

## 13. Registros
- `logs/etapa7_<fecha>.log` y `logs/pytest_etapa7_<fecha>.xml`: verificación final.
- `--log-nivel DEBUG|INFO|WARNING|ERROR|CRITICAL` cambia el detalle en stderr; `--log-archivo RUTA` lo guarda (solo si se pide).
- Formato: `[SIMIT NIVEL] [segundos] etapa: mensaje`. La placa nunca aparece completa. La línea `fin: ESTADO (causa: …)` resume cada consulta.
- `logs/` está excluido de Git: puede contener datos de consultas reales.

## 14. Errores frecuentes
| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| `no existe .venv` | entorno sin instalar | `bash scripts/etapa0_setup.sh` (no reinstale si ya funciona) |
| `Executable doesn't exist` | falta Chromium en `browsers/` | active el entorno con `source scripts/activar_entorno.sh` |
| No aparece la ventana | WSLg no disponible | use `--headless` o revise WSLg |
| `Error: sin terminal interactiva` | menú sin terminal | pase la placa con `--placa` |
| `TIEMPO_AGOTADO` | red lenta o sitio sin respuesta | `--timeout 90`; no repita en bucle |
| `ACCESO_RESTRINGIDO` / `REQUIERE_INTERVENCION_HUMANA` | bloqueo o CAPTCHA del sitio | deténgase; no se reintenta ni se evade |
| `ERROR_INTERNO` | defecto no previsto | revise el log con `--log-nivel DEBUG` |
| Código de salida 1 | consulta fallida o placa inválida: **no** significa "sin multas" | lea `estado_consulta` y `error.causa` |

Códigos de salida de `main.py`: 0 satisfactoria · 1 fallida o placa inválida · 2 uso incorrecto · 3 exportación fallida · 130 Ctrl+C (navegador cerrado).

## 15. Interfaz gráfica (ETAPA 8)
```bash
python -m pytest -q tests/test_gui.py     # 18 pruebas sintéticas; se omiten si falta Tkinter o el entorno gráfico
python gui.py --url "$LOCAL"              # prueba manual contra la página local (franja amarilla «MODO SIMULADO»)
```
**Aprobación:** `18 passed`. Estado de la evidencia: aprobadas **solo en el contenedor de Claude** (Python 3.13 con Tk 9.0, `xvfb-run`); **NO VERIFICADO en WSL**. Qué cubren: `docs/interfaz_grafica.md` §7.

## 16. Inventario de pruebas automatizadas
Recuento por recolección (`python -m pytest --collect-only -q`, sin ejecutar): **290 pruebas**.

| Archivo | Pruebas | Etapa | Qué verifica | Evidencia de ejecución |
|---|---|---|---|---|
| `tests/test_entorno.py` | 17 | 0 | entorno, Playwright, Chromium en `browsers/`, modo gráfico y headless; `test_07*` usan `example.com` | WSL (272/272, ETAPA 7) |
| `tests/test_consulta_simulada.py` | 44 | 2 | validación, ventanas informativas, CAPTCHA, modos, menú | WSL |
| `tests/test_extraccion.py` | 36 | 3 | señales, extracción, moneda, fechas, códigos, duplicados | WSL |
| `tests/test_estructura.py` | 57 | 4 | contrato JSON, coherencia, serialización, exportación | WSL |
| `tests/test_robustez.py` | 85 | 5 | causas, HTTP, tiempos, reintentos, recursos, Ctrl+C, logging, repeticiones | WSL |
| `tests/test_integracion.py` | 12 | 6 | interfaz pública, `main.py`, importación sin Playwright | WSL |
| `tests/test_validacion_final.py` | 21 | 7 | escenarios finales, documentación sin archivos ni opciones inventadas | WSL |
| `tests/test_gui.py` | 18 | 8 | interfaz gráfica (§15) | solo contenedor |

Evidencia de la última ejecución completa en WSL: `logs/pytest_etapa7_20261129_110243.xml`, **272 pruebas, 272 aprobadas**, 641,1 s (ETAPA 7, antes de la interfaz). En el contenedor (ETAPA 8): 271 de regresión (sin las 3 que dependen de `.venv`) y 18 de la interfaz, aprobadas. Historial por etapa: `docs/INFORME_FINAL.md` §3.

Al cierre documental solo se renombraron dos rutas en `tests/test_validacion_final.py` (lista `DOCS`) y en `scripts/etapa7_pruebas.sh` (R1.9), por el cambio de nombre de estos manuales; no se agregaron pruebas.

## 17. Pruebas reales (SIMIT)
No son automáticas: cada una requiere autorización expresa del usuario y una placa autorizada.
| Fecha | Herramienta | Modo | Resultado | Registro (no versionado) |
|---|---|---|---|---|
| 2026-11-28 | ETAPAS 1 y 2 (inspección y `main.py`) | visible | 3 consultas, sin registros (`SIN_REGISTROS`) | `logs/etapa1/`, `logs/etapa2_*` |
| 2026-11-29 11:44 | `scripts/diagnostico_simit.py` | visible | portada HTTP 200, formulario, ventana informativa cerrada; sin escribir placa | `logs/diagnostico_simit_20261129_114409.log` |
| 2026-11-29 12:06 | `gui.py` | producción | `SIN_INFRACCIONES`, `portal_oficial`, 11,9 s | `logs/gui_real_20261129_120656.log` |
| 2026-11-29 12:06 | `gui.py` | desarrollo (`slow_mo` 500) | `SIN_INFRACCIONES`, 13,6 s | ídem |
| 2026-11-29 12:14 | `gui.py` con cierre automático | producción | `SIN_INFRACCIONES`, 7,6 s; `Navegador cerrado` a los 7,7 s | `logs/gui_real_20261129_121449.log` |
| 2026-11-29 12:14 | `gui.py` con cierre automático | desarrollo (`slow_mo` 500, pausa 3 s) | `SIN_INFRACCIONES`, 11,5 s; pausa de 3 s; `Navegador cerrado` a los 14,7 s | ídem |
| 2026-11-29 14:09 | `gui.py` | desarrollo | **falso positivo**: `REQUIERE_INTERVENCION_HUMANA` por el aviso automático `#whcModal` (error corregido) | `logs/gui_real_20261129_140910.log` |
| 2026-11-29 14:33–14:35 | `gui.py` con la corrección | 2 desarrollo, 3 producción | 5 × `SIN_INFRACCIONES`; el aviso apareció 3 veces y el sitio lo cerró en 1,3–3,2 s | `logs/gui_real_20261129_143344.log`, `logs/gui_real_20261129_143529.log` |

No verificado contra el sitio real: una placa **con** multas y un CAPTCHA que pida interacción humana.
