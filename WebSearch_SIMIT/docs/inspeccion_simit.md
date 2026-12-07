# Inspección técnica del SIMIT — ETAPA 1

**Estado:** COMPLETADA, pendiente de la auditoría externa. Fuentes de la evidencia:
- **NB**: navegador integrado de la app de Claude en el equipo del usuario (2026-11-28, ~19:15, hora de Bogotá).
- **PW-1**: `logs/etapa1_20261128_191914.log`, ejecución fallida en el paso 3.
- **PW-2**: `logs/etapa1_20261128_220721.log` y `logs/etapa1/20261128_220724/`, Playwright desde Ubuntu con Chromium 159 en modo gráfico.

Se hizo **una sola consulta real**, autorizada por el usuario, con su placa. En los registros la placa aparece enmascarada como `IUG***`.

## 1. URL verificada
| Aspecto | Resultado | Fuente |
|---|---|---|
| URL oficial | `https://www.fcm.org.co/simit/#/home-public` | NB |
| Título | "SIMIT \| Inicio Federación Colombiana de Municipios" | NB |
| Redirecciones | ninguna: `redirecciones_previas: []`, HTTP 200, la URL final coincide con la pedida. La ruta `#/home-public` es un fragmento del cliente | NB + PW-2 |
| Cabeceras | `server: nginx`, `x-frame-options: SAMEORIGIN`, `strict-transport-security: max-age=0` | PW-2 |
| robots.txt | `User-agent: *` sin reglas `Disallow`; declara un sitemap | NB |
| Acceso | Público. La consulta no exige autenticación (hay un login opcional "Ingresar" para el área privada) | NB |

## 2. Funcionamiento de la página
- Es una aplicación de una sola página (SPA) con **Vue** y **jQuery** (jquery-validate, select2, intro.js) y rutas por fragmento `#/…`. Las plantillas se cargan por JavaScript (`importar(...)`), así que el formulario no existe en el HTML inicial Confirmado en PW-2: `html_inicial.html` (8 718 B) no contiene `txtBusqueda` y el DOM renderizado sí. El campo tardó 10,98 s en estar disponible.
- Configuración global en `/simit/core/config/config.js` (`$CONFIG`). El backend de consultas está en otro dominio: `$ContextoBackend = https://consultasimit.fcm.org.co`.
- Servicio de consulta pública (`plugins.min.js`, `serviciosHome`): `getEstadoCuenta` → `POST {backend}/simit/microservices/estado-cuenta-simit/estadocuenta/consulta`, JSON, con cuerpo `{filtro, reCaptchaDTO}` (`EstadoCuentaControllerImpl.js`). Esta información **solo describe el flujo**: el proyecto no llamará al backend directamente (ver §6).
- Al cargar aparece un modal informativo (`#modalInformation`, clase `modal fade show`) que tapa la página y hay que cerrarlo.
- También aparecen un widget de terceros (`civii`), analítica (GTM, GA, Facebook, CrazyEgg) y un SDK de pagos (Paymentez).

## 3. Elementos HTML identificados (DOM renderizado)
```html
<form id="formGetEstadoCuenta" role="search" aria-label="Formulario consulta" data-step="2" novalidate="novalidate">
  <input id="txtBusqueda" name="txtBusqueda" type="text" data-step="4"
         placeholder="Número de identificación o placa del vehículo"
         aria-label="Número de identificación o placa del vehículo" class="form-control border-0">
  <button type="submit" id="consultar" aria-label="Consultar estado de cuenta" data-step="3"
          class="btn btn-primary font-weight-bold btn-sm py-1"><em class="bx bx-search ..."></em></button>
</form>
```
Validación del cliente (jquery-validate en `HomePublicControllerImpl.js`): `txtBusqueda` es obligatorio, con `minlength: 4`, `maxlength: 20` y la expresión `^[a-z0-9\\]+$` sin distinguir mayúsculas. Los espacios se eliminan antes de validar. El botón no tiene texto, solo un icono, así que su nombre accesible viene de `aria-label`.

## 4. Tabla de selectores reales
| Elemento | Selector recomendado | Alternativa | Visible al cargar | Fuente |
|---|---|---|---|---|
| Formulario | `#formGetEstadoCuenta` | `form[role=search]` | sí | NB |
| Campo placa/documento | `#txtBusqueda` | `get_by_role("textbox", name="Número de identificación o placa del vehículo")` | sí | NB |
| Botón consultar | `#consultar` | `get_by_role("button", name="Consultar estado de cuenta")` | sí | NB |
| Modal informativo | `#modalInformation` | — | sí (`show`) | NB |
| Cerrar modal | `#modalInformation .modal-info-close` | — | sí | NB |
| CAPTCHA (formulario oculto) | `form#wehatecaptchas` | — | inyectado por script | NB (código) |
| CAPTCHA (modal) | `#whcModal` | — | solo si se exige interacción | NB (código) |
| Cierre del modal (corregido) | `#modalInformation button.modal-info-close` | — | sí; 1 coincidencia | PW-2 (en PW-1 `.modal-info-close` daba 2 coincidencias) |
| **Página de resultados** (ruta) | `page.wait_for_url("**/#/estado-cuenta")` | — | tras la consulta | PW-2 |
| Raíz de la vista | `#mainView` | — | sí | PW-2 |
| Botón de búsqueda en resultados | `#btnNumDocPlaca` | `get_by_role("button", name="Realizar consulta")` | sí; **distinto** de `#consultar` | PW-2 |
| Mensaje de error del campo (resultados) | `#messageErrorTxtBusqueda` | — | vacío | PW-2 |
| Mensaje "sin multas" | `#mainView h3:has-text("No tienes comparendos ni multas")` | `get_by_role("heading", name=re.compile("No tienes comparendos"))` | sí | PW-2 |
| Tablas de multas o comparendos | **NO OBSERVADAS**: la placa consultada no tiene registros, así que el DOM solo tiene marcadores `<!---->` (v-if de Vue) | — | — | PW-2 |

**Actualización (ETAPA 2, R1):** `#modalInformation` puede aparecer **después** de que el formulario ya está visible. En R1, el campo estaba listo a los 7,7 s y el modal apareció más tarde, bloqueando el clic. Por eso hay que manejarlo antes de cada acción (`add_locator_handler`) y no con una única comprobación inicial. Su botón real es `button.close.modal-info-close[data-dismiss="modal"]`.

## 5. Restricciones detectadas
| Mecanismo | Estado en `config.js` | Observación |
|---|---|---|
| reCAPTCHA de Google (web y app) | `enabled: false` | — |
| Cloudflare Turnstile | `enabled: false` | — |
| Mosparo | `enabled: false` | — |
| **WeHateCaptcha** (`qxcaptcha.fcm.org.co/captcha.js`) | **`enabled: true`, `difficulty: "1"`** | Se carga `/simit/dist/scripts/wehatecaptcha.js`. Es un CAPTCHA de prueba de trabajo: el navegador resuelve unos desafíos, guarda hasta 5 en `sessionStorage.whcQuestions` y adjunta la verificación a la consulta. Si no hay desafíos resueltos, muestra el modal `#whcModal` |

Implicaciones:
- Una consulta legítima tiene que hacerse **desde la página real en un navegador**, dejando que el propio sitio ejecute su CAPTCHA. No se replicará, resolverá por fuera ni omitirá el CAPTCHA, y no se llamará a la API directamente.
- Si aparece `#whcModal` con interacción humana, la automatización se detiene y el usuario la resuelve en modo gráfico.
- Las condiciones de uso del sitio todavía no se han revisado (pendiente).

## 6. Información recuperable de forma autorizada
Según el flujo del código, la consulta pública devuelve el estado de cuenta asociado a una placa o documento: multas, comparendos, acuerdos de pago y si hay paz y salvo. Qué campos aparecen exactamente y en qué contenedores **no se ha verificado**: exige una consulta real, que necesita tu autorización explícita e incluye datos personales. Solo se conservarán los campos necesarios.

## 7. Resultados de las pruebas
| Prueba | Resultado | Fuente |
|---|---|---|
| Carga de la página y título | OK | NB |
| Selectores del formulario presentes y visibles | OK | NB |
| Detección del CAPTCHA (configuración y script cargado) | WeHateCaptcha activo | NB |
| Carga con Playwright, HTTP, redirecciones y cabeceras | OK: HTTP 200, sin redirecciones | PW-2 |
| Contenido dinámico (HTML inicial frente al DOM) | confirmado | PW-1, PW-2 |
| Selectores por ID y por rol ARIA | 1 coincidencia cada uno, visibles | PW-2 |
| Cierre del modal con Playwright | falló en PW-1 (modo estricto); OK en PW-2 tras la corrección | PW-1, PW-2 |
| Validación del cliente con "AB" | 0 peticiones al backend. No se capturó ningún mensaje visible con los selectores usados | PW-2 |
| CAPTCHA durante la consulta | resuelto por el propio sitio: `whcQuestions` bajó de 5 a 4 desafíos; POST a `qxcaptcha.fcm.org.co/api.php` (200); `#whcModal` no visible; sin interacción humana | PW-2 |
| Consulta real única (`IUG***`) | `POST .../estadocuenta/consulta` → 200 `application/json` en 1,5 s; navegación a `#/estado-cuenta`; mensaje "No tienes comparendos ni multas registradas en Simit" | PW-2 |
| Procesos de Chromium al terminar | `NINGUN_PROCESO_RESTANTE` | PW-1, PW-2 |

## 8. Limitaciones pendientes
1. **Estructura de resultados con multas o comparendos sin verificar.** Hace falta otra consulta autorizada con una placa o documento que tenga registros. Hasta entonces no se documenta ningún selector de tabla.
2. No se capturó el mensaje de la validación del cliente: probablemente usa `$UTIL.showMessage` con una clase que los selectores no cubrieron.
3. El CAPTCHA guarda como máximo 5 desafíos en `sessionStorage`. No se probó qué pasa cuando se agotan, ni en modo headless. No se debe forzar.
4. Los términos y condiciones de uso del SIMIT siguen sin revisarse.
5. La página carga 24 dominios de terceros (analítica y publicidad) y tarda unos 11 s en mostrar el campo. El scraper puede necesitar tiempos de espera amplios.

## 9. Conclusión sobre la viabilidad
**Es viable con Playwright, con condiciones.** La consulta se completó en el navegador real con el flujo propio del sitio. El CAPTCHA de prueba de trabajo lo resolvió la propia página sin interacción ni evasión. La respuesta tardó 1,5 s y el resultado se detecta por ruta y mensaje.

Condiciones para la ETAPA 2:
- Usar siempre la página real, nunca llamar a la API directamente.
- Hacer una consulta a la vez, con pausas y sin lotes.
- Detenerse y pedir intervención humana si `#whcModal` se vuelve visible.
- Cerrar `#modalInformation` antes de escribir.
- Tener en cuenta que el botón de búsqueda cambia entre la portada (`#consultar`) y la página de resultados (`#btnNumDocPlaca`).
- No guardar el DOM completo, porque contiene datos personales.
