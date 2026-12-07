# Manejo de errores, tiempos y robustez — ETAPA 5

**Estado:** implementado y probado **solo con datos sintéticos**: páginas locales, servidores HTTP locales (`127.0.0.1`), un dominio reservado `.invalid` para DNS y dobles de Playwright. Ninguna prueba contacta el SIMIT ni provoca fallos en su servidor.

## 1. Mecanismos que ya existían (se conservan)
- Validación con `fullmatch` y enmascarado de la placa; la entrada inválida no abre Chromium (ETAPA 2).
- Ventanas informativas con `add_locator_handler`, cierre con su propio botón y verificación de que desaparezcan; CAPTCHA (`#whcModal`) detiene la consulta (ETAPA 2).
- Esperas explícitas (`wait_for`, `wait_for_function`) sin pausas fijas; estabilización del contenido (ETAPA 3).
- Estados que nunca confunden un fallo con "sin infracciones" y contrato JSON validado (ETAPAS 3 y 4).

## 2. Cambios de la ETAPA 5
| Archivo | Cambio |
|---|---|
| `web_search/consulta.py` | `validar_entrada()` con causa; `clasificar_causa()`; HTTP 4xx/5xx; redirección a otro origen; cierre inesperado; `Tiempos` por fase y límite global; reintento de la carga; contexto explícito y cierre ordenado; `ERROR_INTERNO`; logging |
| `web_search/registro.py` (nuevo) | logging de la biblioteca estándar: `NullHandler`, salida temporal en desarrollo, `configurar(nivel, archivo)` |
| `web_search/repeticiones.py` (nuevo) | `FiltroRepeticiones`: misma placa dentro de una ventana → resultado reutilizado, sin navegador |
| `web_search/simit.py` | nunca lanza excepciones al llamador; estructura inválida → `ERROR_INTERNO` |
| `web_search/estructura.py` | contrato **v1.1** (aditivo): `error.causa`, `diagnostico.http_pagina`, `reintentos`, `reutilizado`; estado `ERROR_INTERNO`; error de serialización → `EstructuraInvalida` |
| `web_search/estado.py` | el tiempo de estabilización es configurable (`extraccion_ms`) |
| `main.py` | `--log-nivel`, `--log-archivo`, `--reintentos`; Ctrl+C → código 130 tras liberar recursos |

## 3. Catálogo de estados y causas (`error.causa`)
Todos los estados distintos de `CON_INFRACCIONES`, `SIN_INFRACCIONES` y `SOLO_ACUERDOS_PAGO` son fallidos: `tiene_infracciones`, `cantidad_infracciones` e `infracciones` son `null`, salvo en `EXTRACCION_PARCIAL`, que conserva los datos extraídos.

| Estado | Causas posibles | ¿Se reintenta? |
|---|---|---|
| `ENTRADA_INVALIDA` | `sin_placa` (None, vacía o solo espacios: OCR sin reconocimiento), `tipo_invalido` (no es `str`), `caracteres_no_permitidos` (guion, punto, salto de línea, tildes), `formato_invalido` (longitud fuera de 4–20) | no; no abre Chromium |
| `ERROR_NAVEGACION` | `sin_conexion`, `dns`, `tls`, `conexion_rechazada`, `conexion_reiniciada`, `conexion_agotada`, `red_inalcanzable`, `red_cambiada`, `redireccion_inesperada`, `recurso_no_encontrado`, `navegador_no_inicia`, `navegador_cerrado`, `indeterminada` | solo `conexion_reiniciada`, `conexion_agotada`, `red_cambiada`, durante la carga |
| `TIEMPO_AGOTADO` | `tiempo_navegacion`, `tiempo_formulario`, `tiempo_resultado`, `tiempo_<etapa>`, `limite_global` | solo `tiempo_navegacion` y `tiempo_formulario` |
| `ERROR_SITIO` | `http_<código>` (4xx distinto de 401/403/429, o 5xx), `mensaje_del_sitio` | solo `http_502`, `http_503`, `http_504` |
| `ACCESO_RESTRINGIDO` | `http_401`, `http_403`, `http_429` (página o servicio de consulta) | **nunca** |
| `REQUIERE_INTERVENCION_HUMANA` | `captcha` (`#whcModal` con un control interactivo, o validación automática del sitio que no termina en 30 s; ETAPA 8) | **nunca** |
| `ERROR_MODAL` | `modal_no_cerrable` (sin botón reconocible, no desaparece o reaparece más de 5 veces) | no |
| `RESULTADO_DESCONOCIDO` | `sin_senal_en_resultados`, `estructura_no_reconocida`, `error_extraccion` | no |
| `EXTRACCION_PARCIAL` | `extraccion_incompleta`, `contenido_inestable`, `sin_registros_extraibles` | no |
| `ERROR_INTERNO` (nuevo) | `excepcion_<Tipo>`, `estructura_invalida`, `modo_invalido` (el `modo` no es `ModoEjecucion` o tiene tipos o rangos inválidos; no abre Chromium) | no |

- La causa sale del código de error de Chromium (`net::ERR_…`) o del código HTTP. Si no hay uno reconocible, es `indeterminada`: no se inventa un diagnóstico.
- `error.http_estado` es el código HTTP de la causa (`http_<código>`), o `null`. `diagnostico.http_pagina` guarda el de la página y `diagnostico.http_backend` el del servicio observado.
- "SIMIT no disponible" se reporta como `ERROR_SITIO` con `http_5xx`, o como `ERROR_NAVEGACION` con la causa de red, según lo que se observe.
- Redirección inesperada: la página terminó en otro esquema u otro host (`scheme` + `netloc`) que la URL pedida. Las rutas internas del sitio (`#/…`) no cuentan.

## 4. Tiempos de espera (`consulta.Tiempos`)
| Fase | Campo | Valor por defecto | Justificación |
|---|---|---|---|
| Navegación (`goto`) | `navegacion_ms` | 60 s | la SPA carga sus plantillas con `importar()`; la consulta real completa tardó 14,9 s (ETAPA 2); margen para redes lentas |
| Formulario y acciones | `formulario_ms` | 60 s | `#txtBusqueda` aparece tras cargar los scripts; también limita `fill` y `click` |
| Ventana informativa | `modal_ms` | 10 s | un botón de cierre responde en milisegundos; más tiempo indica un modal bloqueante |
| Resultado | `resultado_ms` | 60 s | incluye el CAPTCHA de prueba de trabajo, que el sitio resuelve solo, y la respuesta del servicio |
| Extracción | `extraccion_ms` | 10 s | estabilización (3 sondeos iguales y loader inactivo); la tabla aparece de una vez |
| Duración global | `global_ms` | 150 s | 2 × 60 s + 30 s; cubre un reintento de carga y evita esperas indefinidas |

- `timeout_ms` (ETAPAS 2 a 4) sigue funcionando: fija navegación, formulario y resultado, con `global_ms = 2 × timeout_ms + 30 s`. `--timeout S` en `main.py` usa esa vía.
- Cada fase usa `min(su tiempo, tiempo global restante)`; sin ciclos infinitos. Los únicos `wait_for_timeout` son el intervalo de sondeo (250 ms) y la pausa entre reintentos.
- `slow_mo` (500 ms en desarrollo, 0 en producción) es una **pausa de depuración visual**, no un tiempo de espera.

## 5. Reintentos
- Solo se reintenta la **carga inicial** (`goto` y la aparición del formulario), antes de escribir la placa. Una consulta que pudo enviarse nunca se repite.
- Máximo configurable: `ModoEjecucion(reintentos=1)` por defecto, o `--reintentos N` (0 = ninguno). Pausa: `n × 2 s` antes del reintento *n*, limitada por el tiempo global.
- Nunca se reintentan: CAPTCHA, HTTP 401/403/429, entradas inválidas, DNS, TLS, falta de conexión, 4xx ni errores después del envío.
- **Placas repetidas (OCR):** `FiltroRepeticiones(ventana_s=300, max_placas=100)` guarda en memoria el último resultado de cada par (placa normalizada, fuente efectiva). La fuente efectiva es `url`, o la de `modo`, o la del SIMIT, igual que en `simit.consultar_simit`: la misma placa en otra URL se consulta de nuevo. Dentro de la ventana devuelve una copia con `diagnostico.reutilizado = true` y no abre el navegador. Los fallos también se reutilizan, para no insistir ante un CAPTCHA o un bloqueo. No usa archivos ni bases de datos.

## 6. Registro de eventos
- Logger `web_search` (biblioteca estándar). Como biblioteca solo instala un `NullHandler`: si el programa no configura logging, no se imprime nada (prueba 19).
- Niveles: `DEBUG` (etapas, liberación de recursos), `INFO` (inicio, fin satisfactorio, ventana cerrada, resultado reutilizado), `WARNING` (reintentos, CAPTCHA, acceso restringido, extracción parcial, entrada inválida), `ERROR` (navegación, tiempo, sitio, modal), `CRITICAL` (solo `ERROR_INTERNO`).
- Cada mensaje lleva el tiempo transcurrido; el fin incluye estado, causa, etapa, duración y reintentos.
- Modo desarrollo: si nadie configuró logging, se muestra todo por stderr mientras dura la consulta. Terminal: `--log-nivel DEBUG|INFO|WARNING|ERROR|CRITICAL` (headless: `WARNING` por defecto) y `--log-archivo RUTA` (solo si se pide).
- Nunca se registran la placa completa (solo enmascarada), documentos, credenciales, cookies ni DOM. Los mensajes de Playwright se recortan a su primera línea y se enmascaran.

## 7. Recursos
- Orden de cierre en `finally`: página → contexto → navegador → Playwright. Cada cierre es independiente y un fallo al cerrar se registra como `WARNING` sin ocultar el resultado.
- Ctrl+C: `KeyboardInterrupt` atraviesa el `finally`, que libera los recursos; `main.py` sale con 130. Se probó con la señal enviada al proceso y al grupo completo, como hace la terminal.
- El proceso auxiliar de Playwright se arranca con SIGINT ignorado (lo hereda) y Chromium se lanza con `handle_sigint=False`. Así un Ctrl+C de la terminal, que llega a todo el grupo de procesos, no termina el proceso auxiliar antes de que Python cierre el navegador. Sin esto, el programa podía quedarse colgado (observado en WSL, 2026-11-29).
- Solo se cierran los recursos que abrió la consulta. No se termina ningún proceso de Chromium ajeno (no se usa `kill` ni `pkill`).
- Archivos: `exportar()` y `--log-archivo` cierran el archivo al terminar.

## 8. Limitaciones
1. Ninguna causa se ha observado contra el SIMIT real; TLS se verifica solo con la clasificación de mensajes (no hay servidor local con certificado inválido).
2. Si el SIMIT redirigiera legítimamente a otro host (por ejemplo, sin `www`), hoy se reportaría como `redireccion_inesperada`.
3. Siguen pendientes E3-14 / E4-17 (multas reales) y E3-15 (headless real), y la revisión de los términos de uso.
4. `FiltroRepeticiones` vive en la memoria del proceso: se pierde al reiniciar el programa.
