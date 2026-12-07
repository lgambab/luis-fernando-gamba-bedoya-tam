#!/usr/bin/env bash
# =============================================================================
# ETAPA 0 — Verificación SIN instalación (rondas 1, 2 y 3)
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/verificar_etapa0.sh
# No crea ni modifica .venv, no instala paquetes, no usa sudo, no consulta el SIMIT.
# Única escritura: logs/ y, si no existe, un repositorio Git local (git init, sin commits).
# =============================================================================
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VPY="${ROOT}/.venv/bin/python"
BROWSERS="${ROOT}/browsers"
PAT="[${BROWSERS:0:1}]${BROWSERS:1}"
TS="$(date +%Y%m%d_%H%M%S)"
LOG="${ROOT}/logs/verificacion_${TS}.log"
mkdir -p "${ROOT}/logs/evidencia"
FALLOS=0

log() { printf '%s\n' "$*" | tee -a "${LOG}"; }
run() {
    local desc="$1" cmd="$2" rc
    printf '\n### %s\n$ %s\n' "${desc}" "${cmd}" | tee -a "${LOG}"
    bash -c "${cmd}" 2>&1 | tee -a "${LOG}"; rc=${PIPESTATUS[0]}
    log "[exit=${rc}]"; return "${rc}"
}
chk() { run "$@" || FALLOS=$((FALLOS+1)); }

log "Verificación ETAPA 0 — $(date --iso-8601=seconds) — ROOT=${ROOT}"
[ "$(id -u)" = "0" ] && { log "No ejecutar como root."; exit 1; }
[ -x "${VPY}" ] || { log "BLOQUEO: no existe ${VPY}"; exit 2; }

log ""; log "===== RONDA 1 — Entorno y dependencias ====="
chk "Procesos de instalación activos" "pgrep -af '[p]ip install|[p]laywright install|[e]tapa0_setup' || echo 'NINGUNA_INSTALACION_ACTIVA'"
chk "Sistema" "grep PRETTY_NAME /etc/os-release; uname -srm; echo DISPLAY=\${DISPLAY:-} WAYLAND_DISPLAY=\${WAYLAND_DISPLAY:-}"
chk "Intérprete y pip del venv" "'${VPY}' -c 'import sys;print(sys.executable);print(sys.version);print(\"prefix=\",sys.prefix,\"base=\",sys.base_prefix)'; '${VPY}' -m pip --version; cat '${ROOT}/.venv/pyvenv.cfg'"
chk "pip check" "'${VPY}' -m pip check"
chk "pip freeze vs requirements-lock.txt (nombres normalizados PEP 503)" "'${VPY}' '${ROOT}/scripts/comparar_lock.py'"
chk "Versiones Playwright (paquete Python vs driver)" "'${VPY}' -c 'import importlib.metadata as m,json,playwright,pathlib as p;d=p.Path(playwright.__file__).parent/\"driver/package\";print(\"python-pkg\",m.version(\"playwright\"));print(\"driver(playwright-core)\",json.load(open(d/\"package.json\"))[\"version\"]);print(\"revisiones\",{b[\"name\"]:b[\"revision\"] for b in json.load(open(d/\"browsers.json\"))[\"browsers\"]})'; '${VPY}' -m playwright --version"
chk "Navegadores en browsers/ y ejecutable resuelto" "export PLAYWRIGHT_BROWSERS_PATH='${BROWSERS}'; ls -1 '${BROWSERS}'; du -sh '${BROWSERS}'; '${VPY}' -c 'from playwright.sync_api import sync_playwright as s;p=s().start();print(p.chromium.executable_path);p.stop()'"
chk "ldd Chromium y Headless Shell" "for f in \$(find '${BROWSERS}' -maxdepth 4 -type f \\( -name chrome -o -name chrome-headless-shell -o -name headless_shell \\)); do echo \"\$f\"; ldd \"\$f\" | grep 'not found' && echo FALTAN || echo SIN_FALTANTES; \"\$f\" --version 2>/dev/null; done"
chk "Configuración global intacta" "grep -n 'WebSearch_SIMIT\\|PLAYWRIGHT_BROWSERS_PATH' \"\$HOME/.bashrc\" \"\$HOME/.profile\" 2>/dev/null && echo 'REFERENCIA_GLOBAL_ENCONTRADA' || echo 'SIN_REFERENCIAS_GLOBALES'; python3 -c 'import playwright' 2>&1 | tail -1; ls -d \"\$HOME/.cache/ms-playwright\" 2>/dev/null || echo 'sin ~/.cache/ms-playwright'"

log ""; log "===== RONDA 2 — Funcionamiento (pytest, sesión actual) ====="
cd "${ROOT}" || exit 1
chk "pytest ronda 2" "export PLAYWRIGHT_BROWSERS_PATH='${BROWSERS}'; '${VPY}' -m pytest -v -rA -p no:cacheprovider --junitxml='${ROOT}/logs/pytest_ronda2_${TS}.xml' tests"
chk "Procesos Chromium restantes" "pgrep -af '${PAT}' && echo 'QUEDAN_PROCESOS' && exit 1 || echo 'NINGUN_PROCESO_RESTANTE'"

log ""; log "===== RONDA 3 — Reproducibilidad (proceso nuevo con env -i) ====="
LIMPIO="env -i HOME=\"\$HOME\" USER=\"\$USER\" LANG=C.UTF-8 PATH=/usr/local/bin:/usr/bin:/bin DISPLAY=\"\${DISPLAY:-}\" WAYLAND_DISPLAY=\"\${WAYLAND_DISPLAY:-}\" XDG_RUNTIME_DIR=\"\${XDG_RUNTIME_DIR:-}\""
chk "Variables heredadas en el proceso limpio" "${LIMPIO} bash --noprofile --norc -c 'echo VIRTUAL_ENV=\${VIRTUAL_ENV:-VACIO} PLAYWRIGHT_BROWSERS_PATH=\${PLAYWRIGHT_BROWSERS_PATH:-VACIO}; command -v python || echo python_no_en_PATH'"
chk "pytest ronda 3 tras activar_entorno.sh" "${LIMPIO} bash --noprofile --norc -c 'cd \"${ROOT}\" && source scripts/activar_entorno.sh && python -m pytest -v -rA -p no:cacheprovider --junitxml=\"${ROOT}/logs/pytest_ronda3_${TS}.xml\" tests'"
chk "Procesos Chromium restantes" "pgrep -af '${PAT}' && echo 'QUEDAN_PROCESOS' && exit 1 || echo 'NINGUN_PROCESO_RESTANTE'"

log ""; log "===== Git local y árbol ====="
if git -C "${ROOT}" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    run "Git existente" "git -C '${ROOT}' rev-parse --show-toplevel; git -C '${ROOT}' remote -v"
else
    run "Git: inicializar repositorio local (sin commits ni remotos)" "git -C '${ROOT}' init -q && git -C '${ROOT}' status --short"
fi
run "Árbol del proyecto" "cd '${ROOT}' && find . \\( -path ./.venv -o -path ./browsers -o -path ./.git -o -name __pycache__ -o -name .pytest_cache \\) -prune -o -print | sort; echo '-- browsers/'; ls -1 browsers"

log ""; log "===== FIN verificación: comprobaciones_fallidas=${FALLOS} — registro: ${LOG} ====="
exit $(( FALLOS > 0 ? 1 : 0 ))
