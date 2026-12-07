# Manual de integración — WebSearch_SIMIT (para el OCR y la futura RAG)

> Actualizado en el cierre documental (ETAPA 8). Antes se llamaba `manual_integracion.md`. Arquitectura: `docs/ARQUITECTURA.md`; detalle interno: `docs/MANUAL_TECNICO.md`.

Para usar el módulo **no** hace falta conocer Playwright ni la página del SIMIT: basta con llamar a una función y leer un `dict`.

## 1. Requisitos del entorno
- Ubuntu en WSL2; proyecto en `/mnt/c/WebSearch_SIMIT` (Windows: `C:\WebSearch_SIMIT`).
- Python del entorno del proyecto (`.venv`, Python 3.14.4 verificado) y Chromium en `browsers/`.
- Activación: `source /mnt/c/WebSearch_SIMIT/scripts/activar_entorno.sh` (define `PLAYWRIGHT_BROWSERS_PATH`). Sin ella, Playwright no encuentra Chromium.
- Modo visible: WSLg. Modo headless: sin requisitos gráficos.
- Sin API Keys, servicios comerciales, ni agentes de IA en tiempo de ejecución.

## 2. Dependencias
`requirements.txt` (directas, versión exacta): `playwright==1.65.2`, `pytest==9.2.0` (solo pruebas). `requirements-lock.txt` congela el árbol completo. El módulo solo usa la biblioteca estándar y Playwright.

## 3. Estructura
```
web_search/simit.py         interfaz pública: consultar_simit()
web_search/validacion.py    normalizar/validar la placa (no carga Playwright)
web_search/repeticiones.py  FiltroRepeticiones (varias lecturas de la misma placa)
web_search/estructura.py    contrato JSON v1.1: validar, a_json, desde_json, exportar
web_search/consulta.py      automatización con Playwright (interna)
web_search/estado.py, extraccion.py, selectores.py, presentacion.py, registro.py   (internos)
examples/consumidor_modulos.py   ejemplo OCR simulado → consulta → lectura para la RAG
examples/integracion_ocr.py      ejemplo con fotogramas repetidos
```
El paquete no se instala con `pip`: añada la carpeta del proyecto a `sys.path` o a `PYTHONPATH`. Importar `web_search` no abre Chromium, no consulta nada y no pide datos.

## 4. Función pública
```python
from web_search.simit import consultar_simit
resultado = consultar_simit(placa, headless=True)
```
| Parámetro | Tipo | Por defecto | Uso |
|---|---|---|---|
| `placa` | `str` o `None` | — | salida del OCR; `None` = sin reconocimiento |
| `headless` | `bool` | `False` | `True` producción (invisible, sin pausas); `False` desarrollo (visible, `slow_mo` 500 ms) |
| `timeout_ms` | `int` | 60000 | espera máxima por fase (navegación, formulario, resultado) |
| `tiempos` | `consulta.Tiempos` | ver `docs/manejo_errores.md` | ajuste fino por fase y límite global |
| `reintentos` | `int` | 1 | reintentos de la carga inicial ante errores temporales; nunca tras enviar la consulta |
| `url` | `str` | SIMIT | solo pruebas: página local (`tests/fixtures/simit_simulado.html`) |
| `slow_mo`, `verbose`, `modo`, `al_mostrar_resultado` | | | depuración |

Devuelve siempre un `dict` validado y serializable (`json.dumps`). **Nunca lanza excepciones** al llamador (salvo `KeyboardInterrupt`, tras cerrar el navegador): un fallo inesperado llega como `ERROR_INTERNO`. Cada llamada abre y cierra su propio Chromium (≈3–15 s): no la llame en cada fotograma; use la §9.

## 5. Formato de entrada
Letras A–Z y dígitos, 4 a 20 caracteres. Se normalizan mayúsculas y se quitan espacios (`"abc 123"` → `ABC123`). Guiones, puntos, saltos de línea y tildes **no** se corrigen: devuelven `ENTRADA_INVALIDA` sin abrir el navegador. Para validar antes de llamar: `from web_search.validacion import validar_entrada`.

## 6. Formato de salida (contrato v1.1; detalle en `docs/estructura_json.md`)
| Necesidad | Campo |
|---|---|
| Estado de la consulta | `estado_consulta` (str), `consulta_exitosa` (bool) |
| Existencia de infracciones | `tiene_infracciones`: `true` / `false` / `null` (desconocido) |
| Registros | `infracciones` (lista o `null`), `cantidad_infracciones`, `cantidad_extraida`, `cantidad_total_sitio`, `acuerdos_pago`, `resumen_sitio` |
| Códigos de infracción | `infracciones[i]["codigo_infraccion"]` (original, p. ej. `C02`; `null` si falta) |
| Campos complementarios | `tipo_registro`, `numero`, `descripcion`, `fecha` (ISO), `tipo_fecha`, `estado`, `secretaria`, `valor`, `valor_a_pagar` (COP enteros), `advertencias` |
| Errores y limitaciones | `error` (`tipo`, `causa`, `mensaje`, `etapa`, `http_estado`), `advertencias`, `diagnostico` |
| Trazabilidad | `version_esquema`, `fuente` (`url`, `origen`: `portal_oficial` o `pagina_local_prueba`), `fecha_consulta` (ISO con zona) |

`placa` viene **enmascarada** (`ABC***`): el llamador ya conoce la placa completa. No se leen datos personales del infractor.

## 7. Estados de respuesta
| Tipo para el consumidor | `estado_consulta` |
|---|---|
| **satisfactoria** (`consulta_exitosa = true`) | `CON_INFRACCIONES`, `SIN_INFRACCIONES`, `SOLO_ACUERDOS_PAGO` |
| **parcial** | `EXTRACCION_PARCIAL`: los registros extraídos son válidos, pero faltan datos o puede haber más |
| **fallida** | `ENTRADA_INVALIDA`, `ERROR_NAVEGACION`, `TIEMPO_AGOTADO`, `ACCESO_RESTRINGIDO`, `REQUIERE_INTERVENCION_HUMANA`, `ERROR_SITIO`, `ERROR_MODAL`, `RESULTADO_DESCONOCIDO`, `ERROR_INTERNO` |

**Regla:** una consulta fallida **nunca** significa "sin multas": en ella `tiene_infracciones`, `cantidad_infracciones` e `infracciones` son `null`. Decida por `estado_consulta`; `tiene_infracciones = false` aparece tanto en `SIN_INFRACCIONES` como en `SOLO_ACUERDOS_PAGO`.

## 8. Ejemplo de integración
```python
import sys
sys.path.insert(0, "/mnt/c/WebSearch_SIMIT")
from web_search.simit import consultar_simit

def procesar(placa_del_ocr):
    r = consultar_simit(placa_del_ocr, headless=True)
    if r["consulta_exitosa"]:
        return {"estado": r["estado_consulta"], "codigos": [g["codigo_infraccion"] for g in r["infracciones"]]}
    if r["estado_consulta"] == "EXTRACCION_PARCIAL":
        return {"estado": "parcial", "codigos_extraidos": [g["codigo_infraccion"] for g in r["infracciones"] or []]}
    return {"estado": "fallida", "causa": r["error"]["causa"]}   # reintentar más tarde o pedir revisión humana
```
Ejemplo ejecutable y sintético: `python examples/consumidor_modulos.py` (función `interpretar()`).

## 9. Modo gráfico o headless
- Producción / integración: `headless=True`. Sin ventana, sin pausas ni preguntas.
- Desarrollo / demostración: `headless=False`. Ventana visible; desde Python no espera Enter (eso solo lo hace `main.py`).
- Ambos usan el mismo código de consulta, extracción, errores y estructura (probado con páginas locales). Contra el SIMIT real, los dos modos dieron `SIN_INFRACCIONES` con la placa autorizada (ETAPA 8, 2026-11-29, desde `gui.py`).
- La visibilidad es independiente del **origen de datos**: con la URL por defecto se consulta el SIMIT real (`fuente.origen = "portal_oficial"`); con `url=` apuntando a `tests/fixtures/simit_simulado.html`, la página local simulada (`"pagina_local_prueba"`). Compruebe siempre `fuente.origen`.

## 10. Manejo de errores
- Lea `error["causa"]` (catálogo en `docs/manejo_errores.md`): p. ej. `sin_placa`, `caracteres_no_permitidos`, `sin_conexion`, `tiempo_resultado`, `http_429`, `captcha`.
- `ACCESO_RESTRINGIDO` y `REQUIERE_INTERVENCION_HUMANA`: no reintente; el módulo no evade CAPTCHA ni bloqueos.
- `TIEMPO_AGOTADO` / `ERROR_NAVEGACION`: puede reintentar más tarde, con pausas; nunca en bucle.
- Registro: logger estándar `web_search` (sin salida por defecto). Para verlo: `logging.basicConfig(level=logging.INFO)`.

## 11. Uso de los códigos de infracción
`codigo_infraccion` conserva el código del sitio sin interpretarlo; solo se toma la primera infracción de cada fila (el sitio puede listar más en el detalle; lo indica `infracciones[i]["advertencias"]`). Si falta, es `null` y la consulta pasa a `EXTRACCION_PARCIAL`. La interpretación jurídica corresponde a la RAG (no implementada).

## 12. Prevención de consultas repetitivas
```python
from web_search.repeticiones import FiltroRepeticiones
filtro = FiltroRepeticiones(ventana_s=300, max_placas=100)
r = filtro.consultar(placa_del_ocr, headless=True)   # misma firma que consultar_simit
```
Reutiliza el resultado de la misma placa normalizada **y la misma fuente** durante `ventana_s` (`diagnostico.reutilizado = true`). No guarda `ERROR_INTERNO`. Use `filtro.olvidar(placa)` para forzar una consulta nueva. No haga consultas masivas.

## 13. Limitaciones conocidas
1. **La extracción de infracciones reales no está verificada**: los selectores de la tabla salen de la plantilla oficial del sitio y solo se probaron con páginas sintéticas. Si el SIMIT real difiere, el resultado será `RESULTADO_DESCONOCIDO` o `EXTRACCION_PARCIAL`, nunca un falso "sin infracciones".
2. Consultas reales realizadas con una sola placa autorizada y sin infracciones: 3 en modo visible (ETAPAS 1 y 2, código anterior) y 4 desde la interfaz de la ETAPA 8 (2 visibles y 2 invisibles). Todas sin registros: `SIN_REGISTROS` con la nomenclatura de la ETAPA 2 y `SIN_INFRACCIONES` en la ETAPA 8. Ninguna consulta real con multas.
3. El CAPTCHA del sitio (WeHateCaptcha) es una prueba de trabajo que resuelve el propio navegador; a veces muestra el aviso `#whcModal` «¡Espera un momento!» unos segundos. El módulo espera a que el sitio lo cierre (máx. 30 s). Solo devuelve `REQUIERE_INTERVENCION_HUMANA` si el aviso muestra un control interactivo o no termina a tiempo (`docs/ERRORES_CORREGIDOS.md`).
4. El SIMIT puede cambiar su página sin aviso; los selectores están en `web_search/selectores.py`.
5. No se encontraron términos de uso específicos del portal; la política de datos de la FCM no menciona el uso automatizado. Use solo placas autorizadas y bajo volumen.
6. Una consulta tarda varios segundos; no apta para tiempo real por fotograma sin `FiltroRepeticiones`.
7. La interfaz gráfica (`gui.py`) es solo una capa de presentación: el OCR **no** la necesita y `web_search/` no importa Tkinter.

## 14. Ejemplo sintético de salida
Extracto de `examples/json/con_infracciones.json` (generado contra la página local; **no** es un resultado del SIMIT):
```json
{
  "version_esquema": "1.1",
  "placa": "MUL****",
  "fuente": {"sistema": "SIMIT", "url": "file:///…/simit_simulado.html?modal=ninguno", "origen": "pagina_local_prueba"},
  "estado_consulta": "CON_INFRACCIONES",
  "consulta_exitosa": true,
  "tiene_infracciones": true,
  "cantidad_infracciones": 3,
  "infracciones": [
    {"tipo_registro": "COMPARENDO", "numero": "99999999000000000011", "codigo_infraccion": "C02",
     "descripcion": "Descripción sintética de prueba", "fecha": "2024-03-12", "tipo_fecha": "imposición",
     "estado": "Pendiente", "secretaria": "Secretaría Sintética", "valor": 604100, "valor_a_pagar": 302050,
     "placa": "MUL****", "advertencias": ["la tabla muestra solo la primera infracción; puede haber más en el detalle"]}
  ],
  "error": null
}
```
Extracto de un fallo (`examples/json/tiempo_agotado.json`): `"estado_consulta": "TIEMPO_AGOTADO"`, `"consulta_exitosa": false`, `"tiene_infracciones": null`, `"infracciones": null`, `"error": {"tipo": "TIEMPO_AGOTADO", "causa": "tiempo_resultado", "etapa": "espera_resultado", …}`. Los diez ejemplos están en `examples/json/` y el esquema completo en `docs/estructura_json.md`.
