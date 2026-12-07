# CLAUDE.md — Instrucciones permanentes del proyecto WebSearch_SIMIT

> Fuente: `Plan_WebSearch_SIMIT_Claude.pdf` (Especificación v1.0, Proyecto TAM).
> **Al comenzar cada sesión, lee primero `docs/CONTEXTO_MAESTRO.md` y la sección final de `PROGRESS.md`** para conocer la etapa actual y su estado. Resumen para cualquier agente: `AGENTS.md`.

## 1. Objetivo
Módulo Python local que, dada una placa colombiana (salida del OCR del proyecto grupal),
consulta las infracciones registradas en el portal oficial del SIMIT
(https://www.fcm.org.co/simit) con Playwright + Chromium y devuelve un resultado JSON estructurado.
Contexto: Teoría de Aprendizaje de Máquinas, Ingeniería Electrónica, Universidad Nacional de Colombia.

**Excluido:** OCR, entrenamiento, RAG, modelos locales, API comerciales,
API Keys, API de Claude y servicios de scraping de pago.
La especificación original excluía también una interfaz gráfica propia; en la ETAPA 8 el usuario pidió expresamente
`gui.py` (Tkinter), que es solo una capa de presentación sobre `consultar_simit()` (`docs/interfaz_grafica.md`).

Claude Code es una herramienta de desarrollo, **no** una dependencia del producto final.

## 2. Ubicación
| Vista | Ruta |
|---|---|
| Windows | `C:\WebSearch_SIMIT` |
| Ubuntu/WSL | `/mnt/c/WebSearch_SIMIT` |

Todo el proyecto (código, `.venv`, `browsers/`, docs, pruebas, logs) vive en esa ruta.
No crear un segundo proyecto en el directorio personal de Ubuntu.
Activación: `source /mnt/c/WebSearch_SIMIT/scripts/activar_entorno.sh`.

## 3. Tecnologías
Python + venv · Playwright + Chromium (en `browsers/`, vía `PLAYWRIGHT_BROWSERS_PATH`) · Pytest · JSON · Tkinter (solo `gui.py`) · Git local.
Versiones verificadas: `docs/CONTEXTO_MAESTRO.md` §3.

## 4. Restricciones
- Inspeccionar antes de instalar o modificar. No alterar otros proyectos del equipo (Zephyr, ESP-IDF, otros venvs).
- Sin `sudo pip install`, sin `--break-system-packages`, sin actualizaciones globales.
- Pedir aprobación para: paquetes del sistema (sudo), cambios globales, permisos elevados, acciones externas relevantes.
- Usar solo el portal oficial, con consultas de bajo volumen y placas autorizadas por el usuario.
- **No evadir** CAPTCHA, autenticación, límites de frecuencia ni bloqueos: detenerse y documentar.
- No usar interfaces internas no autorizadas, servicios de pago, claves ni agentes de IA en tiempo de ejecución.
- No recopilar ni publicar datos personales (nombres, cédulas, domicilios). Redactar capturas y HTML.
- Código simple y modular; dependencias justificadas.

## 5. Metodología por etapas
| Etapa | Resultado verificable |
|---|---|
| 0. Entorno | Navegador controlado desde Python en entorno aislado |
| 1. Inspección | Formulario real identificado; acceso y restricciones documentados |
| 2. Automatización | Consulta autorizada reproducible en navegador visible |
| 3. Extracción | Datos recuperados coinciden con lo visible |
| 4. JSON | Contrato estable, sin ambigüedad entre éxito y error |
| 5. Robustez | Errores y entradas inválidas sin falsos negativos |
| 6. Integración | `consultar_simit(placa)` importable + `main.py` CLI |
| 7. Validación | Pruebas diferenciadas, documentación y límites explícitos |
| 8. Interfaz y operación real | `gui.py`, diagnóstico y consulta real autorizada (petición del usuario, fuera del plan original) |

Ciclo de cada etapa: objetivo → inspección → cambios mínimos → implementar y ejecutar →
revisar y corregir → registrar evidencia y matriz → **detenerse para revisión**.

## 6. Reglas de avance
- **Prohibido avanzar de etapa sin autorización expresa del usuario**, aunque todas las pruebas pasen.
- Corregir los errores dentro de la etapa actual.
- Los bloqueos de acceso real permiten pruebas locales simuladas, pero nunca se afirmará que la consulta real funciona.

## 7. Verificación y honestidad
- **Obligación de ejecutar y verificar** el código; no basta con escribirlo.
- **Prohibido inventar** selectores, endpoints, resultados, códigos, salidas o pruebas.
- Distinguir siempre pruebas reales, simuladas, fallidas, bloqueadas y no ejecutadas.
- Estados de la matriz: APROBADO, FALLIDO, PENDIENTE, NO EJECUTADO, BLOQUEADO.
  Nunca marcar APROBADO sin evidencia real.
- Registrar en `PROGRESS.md`: comandos, salidas, decisiones, errores, soluciones y archivos modificados.

## 8. Contrato de resultados (vigente: JSON v1.1, `docs/estructura_json.md`)
Estados: `CON_INFRACCIONES`, `SIN_INFRACCIONES`, `SOLO_ACUERDOS_PAGO` (únicos con `consulta_exitosa = true`),
`EXTRACCION_PARCIAL`, `RESULTADO_DESCONOCIDO`, `ENTRADA_INVALIDA`, `ERROR_NAVEGACION`, `TIEMPO_AGOTADO`, `ACCESO_RESTRINGIDO`,
`REQUIERE_INTERVENCION_HUMANA`, `ERROR_SITIO`, `ERROR_MODAL`, `ERROR_INTERNO`.
Referencia original del plan → v1.1: `ok` = los 3 exitosos; `invalid_plate` = `ENTRADA_INVALIDA`; `network_error` = `ERROR_NAVEGACION`;
`server_error` = `ERROR_SITIO`; `timeout` = `TIEMPO_AGOTADO`; `access_restricted` = `ACCESO_RESTRINGIDO`; `parsing_error` ≈ `EXTRACCION_PARCIAL` / `RESULTADO_DESCONOCIDO`.
En una consulta fallida, `tiene_infracciones`, `cantidad_infracciones` e `infracciones` son `null` (nunca falsos ceros);
`error` es `null` si y solo si `consulta_exitosa`. Fecha de consulta en ISO 8601 con zona horaria.
Errores sin cookies, tokens, datos personales ni HTML completo; placa siempre enmascarada.

## 8.1 Pruebas y matriz final (ETAPA 7)
- Las pruebas nunca contactan el SIMIT: guarda de red autouse en `tests/conftest.py`.
- Matriz consolidada (`docs/validacion_final.md`): estados APROBADO, FALLIDO, PARCIAL, NO VERIFICADO, NO APLICA.
  Los resultados sintéticos nunca son evidencia de funcionamiento real.

## 8.2 Interfaz y registro (ETAPA 8)
- `gui.py` no contiene lógica de consulta; `web_search/` no importa Tkinter.
- Playwright vive en el hilo de trabajo; la ventana se actualiza solo desde el hilo principal (`Queue` + `after()`).
- Chromium se cierra solo: de inmediato en producción, tras la pausa de observación (3 s) en desarrollo.
- Nivel de registro `OK` (25) solo tras comprobar un paso. Fuente siempre visible: SIMIT REAL o SIMULADA.

## 9. Roles
Claude implementa, ejecuta, depura y documenta. El usuario autoriza, observa, comparte evidencia y ejecuta los commits.
ChatGPT revisa de forma independiente con el material que el usuario le comparta; Codex auditó la ETAPA 4.

## 10. Git
Repositorio local sin remoto (`docs/REPOSITORIO.md`). Claude propone el commit con la lista exacta de archivos y no lo ejecuta;
el usuario lo autoriza y lo ejecuta en WSL. Sin `push` ni URL de GitHub.
