#!/usr/bin/env bash
# =============================================================================
# ETAPA 0 — Inspección, instalación y verificación del entorno WebSearch_SIMIT
# Uso (en Ubuntu/WSL, como usuario normal, SIN sudo):
#     bash /mnt/c/WebSearch_SIMIT/scripts/etapa0_setup.sh
#
# Qué hace:
#   Fase A  Inspección del computador (solo lectura).
#   Fase B  Creación de carpetas y del entorno virtual .venv.
#   Fase C  Instalación de playwright y pytest DENTRO de .venv + Chromium en browsers/.
#   Fase D  Diagnóstico de dependencias del sistema para Chromium (no instala nada).
#   Ronda 1 Verificación de entorno y dependencias.
#   Ronda 2 Pruebas de funcionamiento (pytest).
#   Ronda 3 Reproducibilidad: proceso nuevo con entorno limpio (env -i).
#
# Qué NO hace: no usa sudo, no usa --break-system-packages, no modifica ~/.bashrc
# ni configuraciones globales, no borra archivos ajenos, no consulta el SIMIT.
# Toda la salida queda en logs/ para su revisión.
# =============================================================================
set -u

ROOT_ESPERADO="/mnt/c/WebSearch_SIMIT"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV="${ROOT}/.venv"
VPY="${VENV}/bin/python"
BROWSERS="${ROOT}/browsers"
# Patrón con corchetes para que pgrep no se detecte a sí mismo ni al bash -c que lo invoca
PAT_BROWSERS="[${BROWSERS:0:1}]${BROWSERS:1}"
TS="$(date +%Y%m%d_%H%M%S)"
LOGDIR="${ROOT}/logs"
mkdir -p "${LOGDIR}/evidencia" || { echo "No se puede crear ${LOGDIR}"; exit 1; }
LOG="${LOGDIR}/etapa0_${TS}.log"
CMDLOG="${LOGDIR}/comandos_${TS}.log"
RESUMEN="${LOGDIR}/resumen_etapa0.txt"
: > "${RESUMEN}"

FALLOS=0
BLOQUEOS=""

log()   { printf '%s\n' "$*" | tee -a "${LOG}"; }
fase()  { log ""; log "=============================================================="; log "== $*"; log "=============================================================="; }
dato()  { printf '%s=%s\n' "$1" "$2" >> "${RESUMEN}"; }
run() {
    # run "descripción" "comando"  -> registra comando, salida y código de salida
    local desc="$1" cmd="$2" rc
    printf '\n### %s\n$ %s\n' "${desc}" "${cmd}" | tee -a "${LOG}"
    printf '%s\n' "${cmd}" >> "${CMDLOG}"
    bash -c "${cmd}" 2>&1 | tee -a "${LOG}"
    rc=${PIPESTATUS[0]}
    log "[exit=${rc}]"
    return "${rc}"
}

log "Inicio ETAPA 0: $(date --iso-8601=seconds)"
log "Raíz del proyecto: ${ROOT}"
dato fecha_inicio "$(date --iso-8601=seconds)"
dato root "${ROOT}"
if [ "${ROOT}" != "${ROOT_ESPERADO}" ]; then
    log "ADVERTENCIA: la raíz (${ROOT}) no coincide con ${ROOT_ESPERADO}."
    dato root_coincide "no"
else
    dato root_coincide "si"
fi
if [ "$(id -u)" = "0" ]; then
    log "ERROR: no ejecute este script como root/sudo. Abortando."
    exit 1
fi

# -----------------------------------------------------------------------------
fase "FASE A — Inspección del computador (solo lectura)"
# -----------------------------------------------------------------------------
run "Distribución"                 "cat /etc/os-release"
run "Versión LSB"                  "lsb_release -a 2>/dev/null || echo 'lsb_release no disponible'"
run "Kernel y arquitectura"        "uname -a; echo ARQ=\$(uname -m); cat /proc/version"
run "WSL: detección"               "grep -qi microsoft /proc/version && echo 'WSL detectado' || echo 'No parece WSL'; echo WSL_DISTRO_NAME=\${WSL_DISTRO_NAME:-}; echo WSL_INTEROP=\${WSL_INTEROP:-}"
run "WSL: versión (interop)"       "timeout 15 wsl.exe --version 2>/dev/null | tr -d '\\000\\r' || echo 'wsl.exe no accesible desde Linux'"
run "Python del sistema"           "command -v python3; python3 --version; python3 -c 'import sys;print(sys.executable, sys.version)'"
run "pip del sistema"              "python3 -m pip --version 2>&1 || echo 'pip no disponible para python3 del sistema'"
run "Módulo venv / ensurepip"      "python3 -c 'import venv, ensurepip; print(\"venv y ensurepip disponibles\")'"
run "Git"                          "command -v git && git --version || echo 'git no instalado'"
run "Claude Code"                  "command -v claude && timeout 20 claude --version || echo 'claude no encontrado en PATH'"
run "Soporte gráfico"              "echo DISPLAY=\${DISPLAY:-}; echo WAYLAND_DISPLAY=\${WAYLAND_DISPLAY:-}; echo XDG_RUNTIME_DIR=\${XDG_RUNTIME_DIR:-}; ls -ld /mnt/wslg 2>/dev/null && echo 'WSLg presente' || echo 'WSLg (/mnt/wslg) no presente'; ls -la /tmp/.X11-unix 2>/dev/null || true"
run "Montaje de /mnt/c"            "mount | grep ' /mnt/c ' || echo '/mnt/c no aparece montado'; stat -f -c 'tipo_fs=%T' /mnt/c"
run "Espacio en C:"                "df -h /mnt/c"
run "Espacio en raíz Linux"        "df -h /"
run "Permisos de escritura /mnt/c/WebSearch_SIMIT" "f=\$(mktemp '${ROOT}/.prueba_escritura.XXXX') && echo ok > \"\$f\" && cat \"\$f\" && rm -f \"\$f\" && echo 'ESCRITURA_OK'"
run "Contenido previo del proyecto" "ls -la '${ROOT}'"
run "Playwright/Chromium previos (global, solo lectura)" "python3 -c 'import playwright,sys;print(\"playwright global:\", playwright.__file__)' 2>&1 || true; ls -la \"\$HOME/.cache/ms-playwright\" 2>/dev/null || echo 'sin ~/.cache/ms-playwright'; for b in chromium chromium-browser google-chrome google-chrome-stable; do command -v \$b && echo \"\$b encontrado\"; done; echo 'fin búsqueda navegadores'"
run "Paquetes globales relevantes (solo lectura)" "python3 -m pip list 2>/dev/null | grep -iE '^(playwright|pytest|greenlet|pyee) ' || echo 'ninguno de playwright/pytest/greenlet/pyee en pip global'"

# Huellas para comprobar independencia (E0-23) al final
HUELLA_ANTES="$( (python3 -m pip list 2>/dev/null; ls -la --time-style=full-iso "$HOME/.cache/ms-playwright" 2>/dev/null) | sha256sum | cut -d' ' -f1)"
dato huella_global_antes "${HUELLA_ANTES}"

PYV="$(python3 -c 'import sys;print("%d.%d"%sys.version_info[:2])' 2>/dev/null || echo 0)"
dato python_sistema "${PYV}"
if ! python3 -c 'import sys;sys.exit(0 if sys.version_info>=(3,9) else 1)'; then
    log "BLOQUEO: Python ${PYV} < 3.9; Playwright actual requiere 3.9+. Se requiere un Python aislado compatible (solicite aprobación)."
    dato bloqueo "python_incompatible"; exit 2
fi

# -----------------------------------------------------------------------------
fase "FASE B — Estructura y entorno virtual"
# -----------------------------------------------------------------------------
run "Crear carpetas del proyecto" "mkdir -p '${ROOT}/browsers' '${ROOT}/web_search' '${ROOT}/tests' '${ROOT}/docs' '${ROOT}/examples' && echo carpetas_ok"

if [ -x "${VPY}" ]; then
    log "El entorno .venv ya existe; se reutiliza (no se recrea ni se borra)."
    dato venv_creado "reutilizado"
else
    if run "Crear entorno virtual (symlinks)" "python3 -m venv '${VENV}'"; then
        dato venv_modo "symlinks"
    else
        log "La creación con enlaces simbólicos falló en /mnt/c. Diagnóstico y reintento con --copies en LA MISMA ruta."
        run "Diagnóstico de enlaces simbólicos en /mnt/c" "cd '${ROOT}' && ln -s README.md .prueba_symlink && ls -la .prueba_symlink && rm -f .prueba_symlink || echo 'symlinks NO soportados en este montaje'"
        if [ -d "${VENV}" ] && [ ! -x "${VPY}" ]; then
            log "Existe un .venv incompleto del intento fallido; se renombra (no se borra)."
            mv "${VENV}" "${VENV}.fallido_${TS}"
        fi
        if run "Crear entorno virtual (--copies)" "python3 -m venv --copies '${VENV}'"; then
            dato venv_modo "copies"
        else
            log "BLOQUEO: no fue posible crear el entorno virtual. Posible falta del paquete python${PYV}-venv."
            log "SOLICITUD DE APROBACIÓN: instalar con: sudo apt install python${PYV}-venv"
            dato bloqueo "venv"; exit 3
        fi
    fi
    dato venv_creado "si"
fi

run "Rutas efectivas del entorno (antes de instalar)" "'${VPY}' -c 'import sys;print(\"executable=\",sys.executable);print(\"prefix=\",sys.prefix);print(\"base_prefix=\",sys.base_prefix);print(\"en_venv=\",sys.prefix!=sys.base_prefix)'; '${VPY}' -m pip --version; ls -la '${VENV}/bin/' | head -20"
if ! "${VPY}" -c "import sys; sys.exit(0 if sys.prefix != sys.base_prefix and sys.prefix.startswith('${ROOT}') else 1)"; then
    log "BLOQUEO: el intérprete no pertenece al entorno virtual del proyecto. No se instala nada."
    dato bloqueo "venv_no_aislado"; exit 4
fi
if ! "${VPY}" -m pip --version | grep -q "${VENV}"; then
    log "BLOQUEO: pip no pertenece a .venv. No se instala nada."
    dato bloqueo "pip_no_aislado"; exit 4
fi

# -----------------------------------------------------------------------------
fase "FASE C — Dependencias Python (solo dentro de .venv) y Chromium"
# -----------------------------------------------------------------------------
export PLAYWRIGHT_BROWSERS_PATH="${BROWSERS}"
export PIP_DISABLE_PIP_VERSION_CHECK=1
run "Actualizar pip SOLO en .venv" "'${VPY}' -m pip install --upgrade pip" || FALLOS=$((FALLOS+1))
run "Instalar playwright y pytest en .venv" "'${VPY}' -m pip install playwright pytest" || { FALLOS=$((FALLOS+1)); BLOQUEOS="${BLOQUEOS} pip_install"; }
run "Versiones instaladas" "'${VPY}' -m pip show playwright pytest | grep -E '^(Name|Version|Location|Requires-Python)'"
run "pip check" "'${VPY}' -m pip check" || FALLOS=$((FALLOS+1))

run "Generar requirements.txt (dependencias directas)" "'${VPY}' -m pip freeze | grep -iE '^(playwright|pytest)==' > '${ROOT}/requirements.txt' && cat '${ROOT}/requirements.txt'"
run "Generar requirements-lock.txt (árbol completo)" "'${VPY}' -m pip freeze > '${ROOT}/requirements-lock.txt' && cat '${ROOT}/requirements-lock.txt'"

run "Instalar Chromium con Playwright en browsers/" "'${VPY}' -m playwright install chromium" || { FALLOS=$((FALLOS+1)); BLOQUEOS="${BLOQUEOS} chromium_install"; }
run "Contenido de browsers/" "ls -la '${BROWSERS}'; du -sh '${BROWSERS}'"
CHROME="$("${VPY}" -c 'from playwright.sync_api import sync_playwright
with sync_playwright() as p: print(p.chromium.executable_path)' 2>/dev/null)"
log "Ejecutable de Chromium según Playwright: ${CHROME}"
dato chromium_executable "${CHROME}"
case "${CHROME}" in "${BROWSERS}"/*) dato chromium_en_browsers "si";; *) dato chromium_en_browsers "no";; esac

# -----------------------------------------------------------------------------
fase "FASE D — Dependencias del sistema para Chromium (diagnóstico, sin sudo)"
# -----------------------------------------------------------------------------
DEPS_FALTAN="no"
if [ -n "${CHROME}" ] && [ -f "${CHROME}" ]; then
    run "Bibliotecas compartidas faltantes (ldd)" "ldd '${CHROME}' | grep 'not found' && echo 'HAY_BIBLIOTECAS_FALTANTES' || echo 'SIN_BIBLIOTECAS_FALTANTES'"
    ldd "${CHROME}" 2>/dev/null | grep -q 'not found' && DEPS_FALTAN="si"
fi
run "Comando apt que propondría Playwright (dry-run, NO se ejecuta)" "'${VPY}' -m playwright install-deps --dry-run chromium"
dato deps_sistema_faltan "${DEPS_FALTAN}"
if [ "${DEPS_FALTAN}" = "si" ]; then
    log "SOLICITUD DE APROBACIÓN: faltan bibliotecas del sistema. Revise el comando dry-run anterior."
    log "No se ejecutó sudo. Las pruebas de navegador probablemente fallarán hasta su aprobación."
    BLOQUEOS="${BLOQUEOS} deps_sistema"
fi

# -----------------------------------------------------------------------------
fase "RONDA 1 — Entorno y dependencias"
# -----------------------------------------------------------------------------
run "R1 intérprete y pip efectivos" "'${VPY}' -c 'import sys;print(sys.executable);print(sys.version)'; '${VPY}' -m pip --version"
run "R1 tipo de enlaces de .venv/bin/python" "ls -la '${VENV}/bin/' | grep -E 'python'; readlink -f '${VPY}'"
run "R1 importaciones" "'${VPY}' -c 'import playwright, pytest, importlib.metadata as m; print(\"playwright\", m.version(\"playwright\"), playwright.__file__); print(\"pytest\", pytest.__version__, pytest.__file__)'"
run "R1 versión de Playwright CLI y navegador" "'${VPY}' -m playwright --version; '${CHROME}' --version 2>&1 || true"
run "R1 tipo de sistema de archivos del proyecto" "stat -f -c 'tipo_fs=%T' '${ROOT}'; stat -f -c 'tipo_fs=%T' '${BROWSERS}'"
run "R1 activación documentada" "bash --noprofile --norc -c 'source \"${ROOT}/scripts/activar_entorno.sh\" && test \"\$PLAYWRIGHT_BROWSERS_PATH\" = \"${BROWSERS}\" && echo ACTIVACION_OK'"
run "R1 configuración global intacta (~/.bashrc sin referencias)" "grep -n 'WebSearch_SIMIT\\|PLAYWRIGHT_BROWSERS_PATH' \"\$HOME/.bashrc\" \"\$HOME/.profile\" 2>/dev/null || echo 'sin referencias en ~/.bashrc ni ~/.profile'"

# -----------------------------------------------------------------------------
fase "RONDA 2 — Funcionamiento (pytest)"
# -----------------------------------------------------------------------------
cd "${ROOT}" || exit 1
run "R2 pytest" "'${VPY}' -m pytest -v -rA --junitxml='${LOGDIR}/pytest_ronda2.xml' tests" ; R2=$?
dato pytest_ronda2_exit "${R2}"
[ "${R2}" -ne 0 ] && FALLOS=$((FALLOS+1))
run "R2 procesos Chromium del proyecto restantes" "pgrep -af '${PAT_BROWSERS}' || echo 'NINGUN_PROCESO_RESTANTE'"

# -----------------------------------------------------------------------------
fase "RONDA 3 — Reproducibilidad (proceso nuevo, entorno limpio)"
# -----------------------------------------------------------------------------
# Solo se transmiten variables que el sistema da a cualquier terminal nueva
# (HOME, USER, gráficos). Se excluyen VIRTUAL_ENV y PLAYWRIGHT_BROWSERS_PATH.
LIMPIO="env -i HOME=\"\$HOME\" USER=\"\$USER\" LANG=C.UTF-8 PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin DISPLAY=\"\${DISPLAY:-}\" WAYLAND_DISPLAY=\"\${WAYLAND_DISPLAY:-}\" XDG_RUNTIME_DIR=\"\${XDG_RUNTIME_DIR:-}\" PULSE_SERVER=\"\${PULSE_SERVER:-}\""
run "R3 entorno limpio sin variables previas" "${LIMPIO} bash --noprofile --norc -c 'echo VIRTUAL_ENV=\${VIRTUAL_ENV:-<vacío>}; echo PLAYWRIGHT_BROWSERS_PATH=\${PLAYWRIGHT_BROWSERS_PATH:-<vacío>}'"
run "R3 activar y repetir pruebas principales" "${LIMPIO} bash --noprofile --norc -c 'cd \"${ROOT}\" && source scripts/activar_entorno.sh && command -v python && python -m pytest -v -rA --junitxml=\"${LOGDIR}/pytest_ronda3.xml\" tests'" ; R3=$?
dato pytest_ronda3_exit "${R3}"
[ "${R3}" -ne 0 ] && FALLOS=$((FALLOS+1))
run "R3 procesos Chromium del proyecto restantes" "pgrep -af '${PAT_BROWSERS}' || echo 'NINGUN_PROCESO_RESTANTE'"

# Independencia (E0-23)
HUELLA_DESPUES="$( (python3 -m pip list 2>/dev/null; ls -la --time-style=full-iso "$HOME/.cache/ms-playwright" 2>/dev/null) | sha256sum | cut -d' ' -f1)"
dato huella_global_despues "${HUELLA_DESPUES}"
if [ "${HUELLA_ANTES}" = "${HUELLA_DESPUES}" ]; then
    log "Independencia: pip global y ~/.cache/ms-playwright sin cambios."
    dato independencia "sin_cambios_globales"
else
    log "ATENCIÓN: cambió la huella de pip global o ~/.cache/ms-playwright."
    dato independencia "cambio_detectado"
fi

# Git local (sin remotos, sin commits automáticos)
if git -C "${ROOT}" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    run "Git: repositorio existente" "git -C '${ROOT}' rev-parse --show-toplevel; git -C '${ROOT}' remote -v"
else
    run "Git: inicializar repositorio local" "git -C '${ROOT}' init && git -C '${ROOT}' status --short" || true
fi

run "Árbol final del proyecto (sin .venv ni browsers internos)" "cd '${ROOT}' && find . -path ./.venv -prune -o -path ./browsers -prune -o -path ./.git -prune -o -name __pycache__ -prune -o -name .pytest_cache -prune -o -print | sort; echo '--- browsers/ (nivel 1) ---'; ls -1 browsers; echo '--- .venv/ (nivel 1) ---'; ls -1 .venv"

dato fallos "${FALLOS}"
dato bloqueos "${BLOQUEOS:-ninguno}"
dato fecha_fin "$(date --iso-8601=seconds)"
dato log "${LOG}"
fase "FIN — fallos=${FALLOS} bloqueos=${BLOQUEOS:-ninguno}"
log "Registro completo: ${LOG}"
log "Resumen: ${RESUMEN}"
exit $(( FALLOS > 0 ? 1 : 0 ))
