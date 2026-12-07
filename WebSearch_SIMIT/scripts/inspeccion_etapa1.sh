#!/usr/bin/env bash
# ETAPA 1 — Inspección del SIMIT (una sola carga de la página, sin consultar placas).
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/inspeccion_etapa1.sh
# Opcional: ETAPA1_HEADLESS=1 para no abrir ventana.
# No instala nada, no usa sudo. Salida en logs/etapa1/<fecha>/ y logs/etapa1_<fecha>.log
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = "0" ] && { echo "No ejecutar como root."; exit 1; }
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh || exit 2
LOG="${ROOT}/logs/etapa1_$(date +%Y%m%d_%H%M%S).log"
mkdir -p "${ROOT}/logs"
python scripts/inspeccion_simit.py 2>&1 | tee "${LOG}"
rc=${PIPESTATUS[0]}
echo "[exit=${rc}] registro: ${LOG}" | tee -a "${LOG}"
pgrep -af "[${ROOT:0:1}]${ROOT:1}/browsers" && echo "QUEDAN_PROCESOS" | tee -a "${LOG}" || echo "NINGUN_PROCESO_RESTANTE" | tee -a "${LOG}"
exit "${rc}"
