#!/usr/bin/env bash
# ETAPA 2 — Pruebas de los modos de ejecución.
# En los pasos C y E el navegador queda abierto hasta pulsar Enter en la terminal.
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/etapa2_pruebas.sh
#       ETAPA2_PLACA=XXX000 bash /mnt/c/WebSearch_SIMIT/scripts/etapa2_pruebas.sh   (añade UNA consulta real autorizada, modo desarrollo)
# Código de salida: 0 solo si todas las comprobaciones pasan; 1 si alguna falla.
# Autoprueba del código de salida: ETAPA2_FALLO_SIMULADO=1 bash scripts/etapa2_pruebas.sh  (debe salir con 1)
# No instala nada, no usa sudo. Registro en logs/etapa2_<fecha>.log (placa enmascarada).
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = "0" ] && { echo "No ejecutar como root."; exit 1; }
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh >/dev/null || exit 2
TS="$(date +%Y%m%d_%H%M%S)"; LOG="${ROOT}/logs/etapa2_${TS}.log"; mkdir -p logs
SIM="file://${ROOT}/tests/fixtures/simit_simulado.html"
FALLOS=0
paso() { local d="$1"; shift; printf '\n### %s\n' "$d" | tee -a "$LOG"; "$@" 2>&1 | tee -a "$LOG"; local rc=${PIPESTATUS[0]}; echo "[exit=$rc]" | tee -a "$LOG"; return "$rc"; }

echo "ETAPA 2 — $(date --iso-8601=seconds)" | tee "$LOG"
if [ -n "${ETAPA2_FALLO_SIMULADO:-}" ]; then   # autoprueba del código de salida
  paso "Fallo simulado (autoprueba del código de salida)" false || FALLOS=$((FALLOS+1))
  echo "FIN ETAPA 2 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
  exit $(( FALLOS > 0 ? 1 : 0 ))
fi
paso "A. Pytest: página local simulada (producción y desarrollo)" \
  python -m pytest -v -rA -p no:cacheprovider --junitxml="logs/pytest_etapa2_${TS}.xml" tests/test_consulta_simulada.py || FALLOS=$((FALLOS+1))
paso "B. Pytest completo (regresión ETAPA 0)" python -m pytest -q -p no:cacheprovider tests || FALLOS=$((FALLOS+1))
paso "C. Modo visible, página simulada con ventana informativa RETRASADA (0,8 s), slow_mo 500, espera Enter" python main.py SINREG1 --url "${SIM}?modal=retraso&ms=800" || FALLOS=$((FALLOS+1))
paso "D. Modo producción, página simulada, --headless" python main.py SINREG1 --url "$SIM" --headless || FALLOS=$((FALLOS+1))
if [ -n "${ETAPA2_PLACA:-}" ]; then
  paso "E. Consulta real ÚNICA autorizada en SIMIT, modo visible (slow_mo 500, espera Enter)" python main.py "$ETAPA2_PLACA" || FALLOS=$((FALLOS+1))
else
  echo -e "\n### E. Consulta real: NO EJECUTADA (ETAPA2_PLACA no definida)" | tee -a "$LOG"
fi
pgrep -af "[${ROOT:0:1}]${ROOT:1}/browsers" && { echo QUEDAN_PROCESOS | tee -a "$LOG"; FALLOS=$((FALLOS+1)); } || echo NINGUN_PROCESO_RESTANTE | tee -a "$LOG"
echo "FIN ETAPA 2 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
exit $(( FALLOS > 0 ? 1 : 0 ))
