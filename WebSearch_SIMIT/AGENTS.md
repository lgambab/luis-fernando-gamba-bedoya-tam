# AGENTS.md — Instrucciones para agentes de IA (Claude, Codex, ChatGPT u otros)

Este archivo resume las reglas de `CLAUDE.md` para cualquier agente. Si hay diferencias, mandan las instrucciones del usuario y después `CLAUDE.md`.

## Antes de tocar nada
1. Lea `docs/CONTEXTO_MAESTRO.md` (tarjeta de contexto y ruta de lectura).
2. Lea la sección final de `PROGRESS.md`: etapa actual, decisiones y lo que falta.
3. Revise `git status`: el código de la ETAPA 8 puede seguir sin confirmar (`docs/REPOSITORIO.md`).

## Reglas
- Responder y documentar en español.
- No avanzar de etapa ni desarrollar funciones nuevas sin autorización expresa del usuario.
- **Consultas reales al SIMIT:** solo con autorización expresa para cada caso, con placas autorizadas, bajo volumen, nunca masivas. No llamar directamente al servicio interno (`estadocuenta/consulta`).
- No evadir CAPTCHA, autenticación, límites ni bloqueos: detenerse (`REQUIERE_INTERVENCION_HUMANA` / `ACCESO_RESTRINGIDO`) y documentar.
- Sin API Keys, servicios comerciales ni IA en tiempo de ejecución.
- No inventar selectores, resultados, mediciones, comandos, opciones ni evidencias. Distinguir siempre: real, simulado, fallido, no verificado, hipótesis.
- No registrar ni publicar placas completas, documentos, nombres, credenciales, cookies ni DOM completos. La placa se enmascara.
- Pedir permiso antes de `sudo` o de instalar o reinstalar dependencias.
- Git: proponer el commit con la lista exacta de archivos; el usuario lo autoriza y lo ejecuta. Sin `push`, sin remotos, sin URL inventadas.
- No eliminar registros históricos de `PROGRESS.md`; añadir al final.
- Las pruebas nunca contactan el SIMIT (guarda de red en `tests/conftest.py`). Tras un cambio, ejecutar solo las pruebas afectadas; la suite completa (~10 min en WSL) solo para cambios en varios módulos o validaciones finales.

## Mapa rápido
| Necesito… | Archivo |
|---|---|
| la función que usa el OCR | `web_search/simit.py` → `consultar_simit()` |
| cambiar un selector del sitio | `web_search/selectores.py` (con evidencia real) |
| la navegación y los estados | `web_search/consulta.py` |
| el contrato JSON | `web_search/estructura.py`, `docs/estructura_json.md` |
| causas de error, tiempos, reintentos | `docs/manejo_errores.md` |
| la ventana | `gui.py`, `docs/interfaz_grafica.md` |
| la terminal | `main.py` |
| verificar sin el SIMIT | `docs/MANUAL_PRUEBAS.md` |

## Entorno
WSL2 + Ubuntu, proyecto en `/mnt/c/WebSearch_SIMIT`. Activación: `source scripts/activar_entorno.sh` (`.venv` + `PLAYWRIGHT_BROWSERS_PATH=…/browsers`). Si el agente no corre dentro del WSL del usuario, sus resultados no son evidencia de WSL: dígalo explícitamente.
