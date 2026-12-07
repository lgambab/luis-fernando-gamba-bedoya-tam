# Repositorio — WebSearch_SIMIT

## 1. Ubicación y alcance
- Repositorio **Git local** en `C:\WebSearch_SIMIT` (`/mnt/c/WebSearch_SIMIT` en WSL).
- **Sin remotos** (`git remote -v` vacío). **No existe URL de GitHub ni de otro servicio.** Publicarlo requiere autorización expresa del usuario.
- Rama única: `master`. Autor de todos los commits: Phillip.
- `core.ignorecase = true` (sistema de archivos de Windows montado en WSL: no distingue mayúsculas de minúsculas).

## 2. Historial (verificado con `git log`, 2026-11-29)
| Commit | Fecha (America/Bogota) | Mensaje |
|---|---|---|
| `8f5a840` | 2026-11-28 19:19 | ETAPA 0 completada: entorno verificado |
| `1df3cec` | 2026-11-29 01:18 | ETAPAS 1 a 4: inspección, consulta, extracción y contrato JSON |
| `fb123c2` | 2026-11-29 03:26 | ETAPA 5: manejo de errores, tiempos, reintentos y logging |
| `537f54a` | 2026-11-29 10:42 | ETAPA 6: modularización e integración |
| `9854039` | 2026-11-29 11:25 | ETAPA 7: validación final, pruebas integrales y documentación de entrega |

Etiqueta anotada `v1.0-websearch` sobre `9854039`: "Web Search SIMIT v1.0: validado con datos sintéticos (272/272 en WSL); funcionamiento real parcial (ver docs/validacion_final.md)".

## 3. Qué se versiona y qué no
- 65 archivos versionados en `9854039`.
- Excluidos por `.gitignore`: `.venv/`, `browsers/`, `logs/`, `__pycache__/`, cachés de pytest, temporales, credenciales (`.env`, `*.key`, `*.pem`, `secrets*`), capturas, `*.har`, perfiles y sesiones de navegador.
- `logs/` guarda la evidencia real (registros, capturas, XML de pytest) y los guiones de commit (`logs/commit_*.sh`). Puede contener la placa completa: **no se versiona ni se publica**.
- `.gitattributes` fija finales de línea LF para `*.sh` y `*.py`.

## 4. Estado de trabajo antes del cierre documental
Cambios de la ETAPA 8 **sin confirmar** (según `git status`):
- Modificados: `main.py`, `web_search/consulta.py`, `web_search/registro.py`, `web_search/simit.py`, `README.md`, `PROGRESS.md`.
- Nuevos: `gui.py`, `scripts/diagnostico_simit.py`, `tests/test_gui.py`, `docs/interfaz_grafica.md`.

## 5. Commits propuestos (no ejecutados; requieren autorización)
Guion: `logs/commit_etapa8_y_docs.sh` (fuera de Git). Hace **dos commits locales**, sin `push`, después de comprobar que no hay secretos ni la placa real en los archivos:
1. **ETAPA 8 (código):** `gui.py`, `main.py`, `web_search/consulta.py`, `web_search/registro.py`, `web_search/simit.py`, `scripts/diagnostico_simit.py`, `tests/test_gui.py`.
2. **Documentación (cierre):** `README.md`, `CLAUDE.md`, `AGENTS.md`, `PROGRESS.md`, `docs/*.md` nuevos y actualizados, el cambio de nombre `docs/manual_pruebas.md` → `docs/MANUAL_PRUEBAS.md` y `docs/manual_integracion.md` → `docs/MANUAL_INTEGRACION.md`, y la actualización de esas dos rutas en `tests/test_validacion_final.py` y `scripts/etapa7_pruebas.sh`.

El cambio de nombre solo en mayúsculas se hace con `git mv` en dos pasos (a través de un nombre temporal), porque el sistema de archivos no distingue mayúsculas.

## 6. Convenciones
- Un commit por etapa cerrada, con mensaje `ETAPA N: …`. Claude propone; el usuario autoriza y ejecuta el guion en WSL.
- Antes de cada commit: búsqueda de secretos y de la placa real (control R1.6 de `scripts/etapa7_pruebas.sh`) y comprobación de que `logs/`, `.venv/` y `browsers/` no entran.
- Nunca reescribir el historial ni eliminar registros históricos de `PROGRESS.md`.
