#!/usr/bin/env bash
# ETAPA 3 — Verificación en tres rondas (todo con DATOS SINTÉTICOS salvo el paso real opcional).
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/etapa3_pruebas.sh
#       ETAPA3_PLACA=XXX000 bash ...   añade UNA consulta real autorizada en modo visible (comparar terminal vs página)
# Código de salida: 0 solo si todo pasa. No instala nada, no usa sudo. Registro: logs/etapa3_<fecha>.log
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = "0" ] && { echo "No ejecutar como root."; exit 1; }
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh >/dev/null || exit 2
TS="$(date +%Y%m%d_%H%M%S)"; LOG="${ROOT}/logs/etapa3_${TS}.log"; mkdir -p logs
SIM="file://${ROOT}/tests/fixtures/simit_simulado.html?modal=retraso&ms=800"
FALLOS=0
paso() { local d="$1"; shift; printf '\n### %s\n' "$d" | tee -a "$LOG"; "$@" 2>&1 | tee -a "$LOG"; local rc=${PIPESTATUS[0]}; echo "[exit=$rc]" | tee -a "$LOG"; return "$rc"; }
espera() { local esperado="$1"; shift; local salida; salida="$("$@" 2>>"$LOG")"; echo "$salida" | tee -a "$LOG" >/dev/null
  echo "$salida" | python -c "import json,sys; d=json.load(sys.stdin); e=d.get('estado_consulta', d.get('estado')); print('estado =', e); sys.exit(0 if e=='$esperado' else 1)"; }

echo "ETAPA 3 — $(date --iso-8601=seconds)" | tee "$LOG"
echo -e "\n===== RONDA 1 — Revisión estática =====" | tee -a "$LOG"
paso "R1.1 Compilación" python -m py_compile main.py web_search/*.py || FALLOS=$((FALLOS+1))
paso "R1.2 Sin input() en consulta/estado/extracción/presentación" bash -c '! grep -nE "\binput\(" web_search/*.py' || FALLOS=$((FALLOS+1))
paso "R1.3 Sin llamadas directas al backend (requests/urllib/fetch)" bash -c '! grep -nE "import requests|urllib\.request|httpx|\.post\(" web_search/*.py' || FALLOS=$((FALLOS+1))
paso "R1.4 Selectores de resultados" python -c "from web_search import selectores as S; [print(k, '=', getattr(S,k)) for k in ('TABLA_MULTAS','FILAS_MULTAS','TABLA_ACUERDOS','RESUMEN','LOADER','CELDA')]" || FALLOS=$((FALLOS+1))
paso "R1.5 Importar no abre el navegador" python -c "import web_search, main; print('importación OK')" || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 2 — Pytest (sintético) =====" | tee -a "$LOG"
paso "R2 Pytest completo" python -m pytest -v -rA -p no:cacheprovider --junitxml="logs/pytest_etapa3_${TS}.xml" tests || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 3 — Integración consulta → extracción → presentación (sintético) =====" | tee -a "$LOG"
for caso in "UNA0001 CON_INFRACCIONES" "MULTI01 CON_INFRACCIONES" "PAGIN01 CON_INFRACCIONES" "PARCIA1 EXTRACCION_PARCIAL" "VACIA01 RESULTADO_DESCONOCIDO" "SINREG1 SIN_INFRACCIONES"; do
  set -- $caso
  paso "R3 headless $1 → $2" espera "$2" python main.py "$1" --headless --url "$SIM" --timeout 15 || FALLOS=$((FALLOS+1))
done
paso "R3 visible MULTI01 (slow_mo 500; compare la terminal con la ventana y pulse Enter)" python main.py MULTI01 --url "$SIM" || FALLOS=$((FALLOS+1))
if [ -n "${ETAPA3_PLACA:-}" ]; then
  paso "R3 REAL: consulta ÚNICA autorizada en SIMIT (visible; compare y pulse Enter)" python main.py "$ETAPA3_PLACA" || FALLOS=$((FALLOS+1))
else
  echo -e "\n### R3 REAL: NO EJECUTADA (ETAPA3_PLACA no definida)" | tee -a "$LOG"
fi
pgrep -af "[${ROOT:0:1}]${ROOT:1}/browsers" && { echo QUEDAN_PROCESOS | tee -a "$LOG"; FALLOS=$((FALLOS+1)); } || echo NINGUN_PROCESO_RESTANTE | tee -a "$LOG"
echo "FIN ETAPA 3 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
exit $(( FALLOS > 0 ? 1 : 0 ))
