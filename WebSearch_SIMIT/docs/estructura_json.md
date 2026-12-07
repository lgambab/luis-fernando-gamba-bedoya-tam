# Estructura de resultados JSON — ETAPA 4 (contrato v1.0, ampliado a v1.1 en la ETAPA 5)

> **v1.1 (ETAPA 5, cambios aditivos):** `version_esquema = "1.1"`; `error.causa` (str: catálogo en `docs/manejo_errores.md` §3); `diagnostico.http_pagina` (int | null), `diagnostico.reintentos` (int ≥ 0) y `diagnostico.reutilizado` (bool); nuevo estado fallido `ERROR_INTERNO`. `error.http_estado` es ahora el código HTTP de la causa (`http_<código>`), de la página o del servicio. El resto del contrato no cambia.

**Estado:** implementado y probado **solo con datos sintéticos** (página local `tests/fixtures/simit_simulado.html` y un servidor HTTP local). Los campos de las infracciones salen de la plantilla oficial del SIMIT (ETAPA 3), pero **nunca se han observado con multas reales** (E3-14 sigue PENDIENTE).

Código: `web_search/estructura.py` (construcción, validación, serialización y exportación) y `web_search/simit.py` (interfaz pública). Solo usa la biblioteca estándar.

## 1. Uso desde otro programa
```python
from web_search.simit import consultar_simit
from web_search.estructura import a_json, desde_json, exportar

resultado = consultar_simit(placa, headless=False)   # dict nativo y validado; sin input(), menús ni archivos
texto = a_json(resultado)                            # JSON UTF-8 (conserva tildes y ñ)
copia = desde_json(texto)                            # deserializa y valida (EstructuraInvalida si no cumple)
exportar(resultado, "resultado.json")                # solo si el usuario lo pide; no sobrescribe por defecto
```
- `headless=False`: modo desarrollo (visible, `slow_mo` 500 ms, mensajes en stderr). `headless=True`: modo producción (invisible, sin pausas ni mensajes). Los dos producen **la misma estructura** (prueba 14).
- `web_search.consultar_simit` (ETAPAS 2 y 3) se conserva y sigue devolviendo `ResultadoConsulta`. `estructurar(resultado)` lo convierte al contrato.
- Terminal: `python main.py PLACA [--headless] [--exportar RUTA [--sobrescribir]]` imprime el JSON en stdout. Sin `--exportar` no escribe ningún archivo. El menú (`python main.py` sin argumentos) queda solo como herramienta de pruebas.

## 2. Campos principales
| Campo | Tipo | Obligatorio | Significado | Valores |
|---|---|---|---|---|
| `version_esquema` | str | sí | versión del contrato | `"1.0"` |
| `placa` | str \| null | sí | placa **enmascarada** (3 primeros caracteres). El llamador ya tiene la placa completa | `"IUG***"`; `null` si la entrada fue rechazada |
| `fuente` | objeto | sí | `sistema` (`"SIMIT"`), `url` consultada, `origen` | `origen`: `portal_oficial` \| `pagina_local_prueba` |
| `fecha_consulta` | str | sí | fecha y hora de la consulta, ISO 8601 **con zona horaria** | `"2026-11-29T00:08:12-05:00"` |
| `estado_consulta` | str | sí | estado de la §4 | ver §4 |
| `consulta_exitosa` | bool | sí | `true` solo en `CON_INFRACCIONES`, `SIN_INFRACCIONES` y `SOLO_ACUERDOS_PAGO` | |
| `tiene_infracciones` | bool \| null | sí | si hay comparendos o multas | `null` = desconocido |
| `cantidad_infracciones` | int \| null | sí | cantidad **confirmada** de comparendos y multas | `null` = desconocida |
| `cantidad_extraida` | int \| null | sí | filas efectivamente extraídas | `null` si no hubo extracción |
| `cantidad_total_sitio` | int \| null | sí | comparendos + multas según el resumen del sitio | `null` si el resumen no existe o es ilegible |
| `moneda` | str | sí | moneda de todos los montos | `"COP"` |
| `infracciones` | lista \| null | sí | comparendos y multas (§3) | `null` en una consulta fallida |
| `acuerdos_pago` | lista \| null | sí | acuerdos de pago: `numero`, `secretaria`, `estado` (str \| null), `valor_acuerdo`, `pendiente` (int \| null) | `null` en una consulta fallida |
| `resumen_sitio` | objeto \| null | sí | contadores del sitio: `comparendos`, `multas`, `acuerdos`, `total` (int \| null) | `null` si no aparece |
| `advertencias` | lista de str | sí | anomalías de la extracción (resumen que no cuadra, duplicados, etc.) | `[]` |
| `error` | objeto \| null | sí | `tipo` (= `estado_consulta`), `mensaje`, `etapa`, `http_estado` | `null` **si y solo si** `consulta_exitosa` |
| `diagnostico` | objeto | sí | `etapa`, `duracion_s`, `modales_cerrados`, `http_backend`, `url_final` | no forma parte del resultado de negocio |

`error.http_estado` y `diagnostico.http_backend` son el código HTTP **observado** del servicio de consulta del sitio (no se llama directamente). Si el bloqueo ocurre al cargar la página, el código aparece en `error.mensaje` y `http_estado` es `null`.

## 3. Campos de cada infracción
Todos son obligatorios como claves; el valor es `null` cuando el dato no aparece o es ilegible (nunca 0 ni "").

| Campo | Tipo | Fuente (plantilla oficial, ETAPA 3) | Notas |
|---|---|---|---|
| `tipo_registro` | str | `td[data-label=Tipo] p.font-weight-bold` | `COMPARENDO` \| `MULTA` \| `DESCONOCIDO` |
| `numero` | str \| null | `td[data-label=Tipo] a u` | número de comparendo; en multas puede ser el de resolución o coactivo |
| `codigo_infraccion` | str \| null | `span.popover-infraccion label` | **original** (p. ej. `C02`); solo la primera infracción de la fila |
| `descripcion` | str \| null | `data-content` del popover | texto original con tildes |
| `fecha` | str \| null | `span.fs-13` | ISO 8601 `AAAA-MM-DD`; `null` si es inválida (p. ej. 31/02/2024), con advertencia |
| `tipo_fecha` | str \| null | etiqueta de la fecha | `imposición` \| `resolución` \| `coactivo` |
| `estado` | str \| null | `td[data-label=Estado]` | texto del sitio (p. ej. "Pendiente") |
| `secretaria` | str \| null | `td[data-label=Secretaría]` | sin la etiqueta "VÍA NACIONAL" |
| `valor` | int \| null | `td[data-label=Valor]` | COP, entero ≥ 0; redondeo comercial como `$UTIL.moneda` |
| `valor_a_pagar` | int \| null | `td[data-label="Valor a pagar"]` | saldo pendiente en COP; `0` solo si el sitio muestra `$ 0` |
| `placa` | str \| null | `td[data-label=Placa]` | enmascarada |
| `advertencias` | lista de str | — | p. ej. "código de infracción ausente", "valor ilegible: 'No disponible'" |

No se incluye ningún dato personal: la "proyección" de cada fila (documento del infractor) no se lee.

## 4. Estados y coherencia
| `estado_consulta` | Significado | exitosa | `tiene_infracciones` / `cantidad_infracciones` / `infracciones` | `error` |
|---|---|---|---|---|
| `CON_INFRACCIONES` | consulta satisfactoria con comparendos o multas | true | `true` / `len(infracciones)` ≥ 1 / lista | null |
| `SIN_INFRACCIONES` | mensaje explícito del sitio y 0 filas | true | `false` / `0` / `[]` (y `acuerdos_pago` = `[]`) | null |
| `SOLO_ACUERDOS_PAGO` | sin comparendos ni multas, con acuerdos (D-05) | true | `false` / `0` / `[]`; `acuerdos_pago` no vacío | null |
| `EXTRACCION_PARCIAL` | faltan datos esenciales o no cuadran con el resumen | false | `true` solo si se extrajo un COMPARENDO o MULTA, si no `null` / `cantidad_total_sitio` (o `null`) / lista conservada | objeto |
| `RESULTADO_DESCONOCIDO` | página sin señal reconocible (tabla vacía o ajena) | false | `null` / `null` / `null` | objeto |
| `ENTRADA_INVALIDA` (alias `PLACA_INVALIDA`) | placa inválida; no se abre el navegador | false | `null` / `null` / `null`; `placa` = `null` | objeto |
| `ERROR_NAVEGACION` | fallo del navegador o de la carga | false | null | objeto |
| `TIEMPO_AGOTADO` | sin señal dentro del límite | false | null | objeto |
| `ACCESO_RESTRINGIDO` | HTTP 401, 403 o 429 | false | null | objeto |
| `REQUIERE_INTERVENCION_HUMANA` | CAPTCHA visible; la consulta se detiene | false | null | objeto |
| `ERROR_SITIO`, `ERROR_MODAL` | error mostrado por el sitio o ventana que no cierra | false | null | objeto |

- Una consulta fallida **nunca** produce `false`, `0` ni `[]`: `validar()` rechaza esas combinaciones.
- **Regla para el consumidor:** decida siempre a partir de `estado_consulta`, no solo de `tiene_infracciones`. En particular, `tiene_infracciones = false` aparece tanto en `SIN_INFRACCIONES` como en `SOLO_ACUERDOS_PAGO` (que trae `acuerdos_pago` no vacío).
- En `EXTRACCION_PARCIAL`, `cantidad_extraida` cuenta lo extraído y `cantidad_total_sitio` lo que declara el sitio; `cantidad_infracciones` solo toma ese total verificado.
- Los nombres son los de las ETAPAS 2 y 3 (compatibilidad). Los alias `SIN_REGISTROS`, `CON_REGISTROS`, `RESULTADO_NO_VERIFICADO` y `ERROR_NAVEGADOR` siguen definidos en `consulta.py`.
- Equivalencia con la referencia en inglés de `CLAUDE.md` §8: `ok` = los 3 exitosos; `invalid_plate` = `ENTRADA_INVALIDA`; `network_error` = `ERROR_NAVEGACION`; `server_error` = `ERROR_SITIO`; `timeout` = `TIEMPO_AGOTADO`; `access_restricted` = `ACCESO_RESTRINGIDO`; `parsing_error` ≈ `EXTRACCION_PARCIAL` / `RESULTADO_DESCONOCIDO`.

## 5. Normalización
- Fechas en ISO 8601; las inválidas dan `null` con advertencia. `fecha_consulta` lleva siempre zona horaria (`datetime.now().astimezone()`).
- Montos: enteros en COP; texto ilegible → `null` con advertencia.
- Códigos y textos: se conservan sin modificar; la serialización usa `ensure_ascii=False`.
- Duplicados (cambio en `extraccion.py`): solo se omite una fila **idéntica en todos sus campos**, con advertencia. Dos registros con el mismo número y distinto estado o valor se conservan (prueba 16b).
- `validar(d)` comprueba claves, tipos (un `bool` no cuenta como entero), valores permitidos, fechas, montos ≥ 0 y la coherencia de la §4. `a_json`, `desde_json`, `exportar` e `importar` validan siempre.

## 6. Ejemplos sintéticos
`examples/json/*.json`, generados con `python scripts/generar_ejemplos_json.py`, que ejecuta la consulta del módulo contra la página local y un servidor HTTP local (403). No son resultados del SIMIT: todos llevan `fuente.origen = "pagina_local_prueba"`.

| Archivo | Estado |
|---|---|
| `con_infracciones.json` | `CON_INFRACCIONES` (3 registros) |
| `sin_infracciones.json` | `SIN_INFRACCIONES` |
| `solo_acuerdos_pago.json` | `SOLO_ACUERDOS_PAGO` |
| `extraccion_parcial.json` | `EXTRACCION_PARCIAL` (2 extraídos de 3) |
| `resultado_desconocido.json` | `RESULTADO_DESCONOCIDO` |
| `placa_invalida.json` | `ENTRADA_INVALIDA` |
| `error_navegacion.json` | `ERROR_NAVEGACION` |
| `tiempo_agotado.json` | `TIEMPO_AGOTADO` |
| `intervencion_humana.json` | `REQUIERE_INTERVENCION_HUMANA` |
| `acceso_restringido.json` | `ACCESO_RESTRINGIDO` |

## 7. Limitaciones
1. Sin validación con multas reales (E3-14) ni headless contra el SIMIT real (E3-15).
2. `SOLO_ACUERDOS_PAGO` usa `tiene_infracciones = false` (decisión del usuario, 2026-11-29) porque la tabla de comparendos y multas está vacía. Un acuerdo de pago proviene de multas anteriores, así que **el consumidor debe leer también `estado_consulta`** (y `acuerdos_pago`): `tiene_infracciones = false` por sí solo no distingue `SIN_INFRACCIONES` de `SOLO_ACUERDOS_PAGO`.
3. Solo se devuelve la primera infracción de cada comparendo (la tabla no muestra las demás; el detalle no se consulta).
4. `fuente.url` de las páginas locales contiene la ruta del proyecto.
