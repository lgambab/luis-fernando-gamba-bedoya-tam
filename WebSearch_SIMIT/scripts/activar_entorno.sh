# Activación reproducible del entorno del proyecto WebSearch_SIMIT.
# Uso (desde Ubuntu/WSL):   source /mnt/c/WebSearch_SIMIT/scripts/activar_entorno.sh
#
# - Activa el entorno virtual del proyecto (.venv).
# - Define PLAYWRIGHT_BROWSERS_PATH para usar los navegadores en browsers/.
# No modifica ~/.bashrc ni ningún archivo global de Ubuntu.

if [ -n "${ZSH_VERSION:-}" ]; then
    _WS_SCRIPT="${(%):-%x}"
else
    _WS_SCRIPT="${BASH_SOURCE[0]}"
fi

if [ "${_WS_SCRIPT}" = "${0}" ]; then
    echo "ERROR: este archivo debe cargarse con 'source', no ejecutarse." >&2
    exit 1
fi

WEBSEARCH_SIMIT_ROOT="$(cd "$(dirname "${_WS_SCRIPT}")/.." && pwd)"
export WEBSEARCH_SIMIT_ROOT
unset _WS_SCRIPT

if [ ! -f "${WEBSEARCH_SIMIT_ROOT}/.venv/bin/activate" ]; then
    echo "ERROR: no existe ${WEBSEARCH_SIMIT_ROOT}/.venv. Ejecute scripts/etapa0_setup.sh." >&2
    return 1
fi

# shellcheck disable=SC1091
. "${WEBSEARCH_SIMIT_ROOT}/.venv/bin/activate"
export PLAYWRIGHT_BROWSERS_PATH="${WEBSEARCH_SIMIT_ROOT}/browsers"

echo "[WebSearch_SIMIT] entorno activo"
echo "  python                   : $(command -v python)"
echo "  PLAYWRIGHT_BROWSERS_PATH : ${PLAYWRIGHT_BROWSERS_PATH}"
