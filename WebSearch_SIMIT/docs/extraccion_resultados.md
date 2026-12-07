# Extracción de resultados del SIMIT — ETAPA 3

**Estado:** implementado y probado **solo con datos sintéticos**. La estructura con multas **no se ha observado renderizada** en el SIMIT real: hace falta una consulta autorizada con una placa que tenga registros.

## 1. Fuente de los selectores
| Fuente | Tipo de evidencia | Fecha |
|---|---|---|
| `/simit/modulos/estado-cuenta/EstadoCuenta.html` (plantilla Vue oficial, pública) | código del sitio, **sin datos** | 2026-11-28 |
| `/simit/modulos/estado-cuenta/EstadoCuentaControllerImpl.js` (paginación) | código del sitio | 2026-11-28 |
| `$MESSAGES.MensajesSimit.estadoCuenta` y `$UTIL.moneda` en la página pública | textos y formato reales | 2026-11-28 |
| ETAPA 1 y ETAPA 2 (consultas autorizadas `IUG***`) | DOM renderizado **sin multas** | 2026-11-28 |

No se hizo ninguna consulta nueva ni se llamó al backend.

## 2. Estructura de la página de resultados (`#/estado-cuenta`)
| Elemento | Selector | Observación |
|---|---|---|
| Contenedor | `#mainView` | verificado en el DOM real (sin multas) |
| Resumen | `#resumenEstadoCuenta` | etiquetas "Comparendos", "Multas", "Acuerdos de pago" y "Total", cada una seguida de `<span><strong>` |
| Tabla de comparendos y multas | `#multaTable` | encabezados: Tipo, Notificación, Placa, Secretaría, Infracción, Estado, Valor, Valor a pagar |
| Filas | `#multaTable tbody tr.page-row` | una por comparendo o multa (`v-for infoEstadoCuenta.multas`) |
| Celdas | `td[data-label="…"]` | mismos textos que los encabezados |
| Tipo y número | `td[data-label=Tipo] a u` + `p.font-weight-bold` ("Comparendo" / "Multa") | el número es de comparendo, de resolución o de coactivo según el caso |
| Fecha | `td[data-label=Tipo] span.fs-13` | "Fecha imposición / resolución / coactivo: DD/MM/AAAA" |
| Código de infracción | `span.popover-infraccion label` | texto `"C02... "`: **solo la primera infracción** (`infracciones[0]`) |
| Descripción | atributo `data-content` de `span.popover-infraccion` | |
| Estado | `td[data-label=Estado]` sin `<p>` | comparendo: `estadoComparendo`; multa: `estadoCartera` |
| Secretaría | `td[data-label=Secretaría]` sin `<p>` ("VÍA NACIONAL") | |
| Valor / Valor a pagar | celdas sin `<p>` (intereses) ni `<div>` oculto (desglose) | formato `$ 1.234.567` |
| Acuerdos de pago | `#acuerdoPagoTable tbody tr` | número, secretaría, estado, valor y pendiente |
| Sin registros | `h3` "No tienes comparendos ni multas registradas en Simit" | verificado en el DOM real |
| Carga | `#loader` con clase `active` | |
| Paginación | propia del sitio: con más de 15 filas oculta las demás (`display:none`) | se leen **todas** las filas del DOM |

**Datos personales:** cada fila contiene una "proyección" oculta con el documento enmascarado del infractor. **No se lee.** El código se busca solo dentro del popover de la infracción.

## 3. Campos disponibles
| Campo pedido | Disponible | Campo devuelto |
|---|---|---|
| Placa consultada | sí | `placa` (enmascarada) en el resultado y en cada registro |
| Código de infracción | sí (solo el primero) | `codigo_infraccion` |
| Descripción | sí | `descripcion` |
| Número de comparendo | sí (o el de resolución o coactivo) | `numero` + `tipo` |
| Fecha de infracción | sí (imposición; en multas, resolución o coactivo) | `fecha` (ISO) + `fecha_tipo` |
| Estado | sí | `estado` |
| Secretaría de tránsito | sí | `secretaria` |
| Valor de la multa | sí | `valor` (int, COP) |
| Saldo pendiente | "Valor a pagar" | `valor_a_pagar` (int, COP) |
| Tipo de registro | sí | `COMPARENDO` / `MULTA` / `DESCONOCIDO`; acuerdos aparte |
| Fecha y hora de consulta | la genera el programa | `fecha` del resultado |

Un campo ausente se devuelve como `None` y no se inventa. Las anomalías se registran en `advertencias`.

## 4. Estados
`CON_INFRACCIONES`, `SIN_INFRACCIONES`, `SOLO_ACUERDOS_PAGO`, `EXTRACCION_PARCIAL`, `RESULTADO_DESCONOCIDO`, `ERROR_NAVEGACION`, `TIEMPO_AGOTADO`, `ACCESO_RESTRINGIDO` (HTTP 401/403/429), `REQUIERE_INTERVENCION_HUMANA`, además de `ERROR_SITIO`, `ERROR_MODAL` y `ENTRADA_INVALIDA`.
- `SIN_INFRACCIONES` exige el mensaje explícito **y** 0 filas de multas y de acuerdos. Una tabla vacía, una tabla ajena, la falta de señal o un error nunca producen ese estado.
- `EXTRACCION_PARCIAL` aparece cuando falta el número, el tipo o el código de infracción, faltan celdas, el resumen no coincide con las filas leídas o el contenido no se estabiliza en 10 s.
- Solo acuerdos de pago → `SOLO_ACUERDOS_PAGO` (decisión del usuario, 2026-11-29); los acuerdos se conservan.
- Fila sin código de infracción → `EXTRACCION_PARCIAL`; la fila se conserva con `codigo_infraccion: None`.

## 5. Arquitectura
`consulta.py` (navegación) → `estado.py` (señal y estabilización) → `extraccion.py` (`leer_dom` + `interpretar`, que es pura) → `presentacion.py` / `main.py` (terminal). Los dos modos comparten la extracción. La función `consultar_simit()` devuelve `ResultadoConsulta`, con `registros`, `acuerdos`, `resumen` y `advertencias`.

## 6. Pruebas
**Sintéticas** (`tests/fixtures/simit_simulado.html`, que reproduce la estructura de la plantilla con datos ficticios): sin infracciones, una, varias, campos faltantes, formatos de moneda y fecha, código ausente, duplicados, contenido dinámico, resultado parcial, estructura inesperada, paginación (20 filas), solo acuerdos, tabla vacía o ajena, HTTP 403/429/503 y presentación en terminal.
**Reales:** ninguna en la ETAPA 3.

## 7. Pendientes
1. Una consulta real autorizada con multas para confirmar la estructura renderizada. Los textos de las celdas pueden tener espacios o formatos distintos.
2. Las infracciones adicionales de un mismo comparendo solo aparecen en el detalle (`DetalleMulta.html`), que no se consulta.
3. La consulta por documento (no por placa) muestra nombres en el resumen. No se usa, porque la entrada es una placa.
4. El modo headless contra el SIMIT real no está validado, y los términos de uso siguen sin revisar.
