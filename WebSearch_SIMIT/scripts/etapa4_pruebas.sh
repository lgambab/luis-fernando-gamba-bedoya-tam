#!/usr/bin/env bash
# ETAPA 4 — Verificación en tres rondas del contrato JSON (todo con DATOS SINTÉTICOS; no consulta el SIMIT).
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/etapa4_pruebas.sh
# Código de salida: 0 solo si todo pasa. No instala nada, no usa sudo. Registro: logs/etapa4_<fecha>.log
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = "0" ] && { echo "No ejecutar como root."; exit 1; }
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh >/dev/null || exit 2
TS="$(date +%Y%m%d_%H%M%S)"; LOG="${ROOT}/logs/etapa4_${TS}.log"; mkdir -p logs
SIM="file://${ROOT}/tests/fixtures/simit_simulado.html?modal=retraso&ms=800"
TMP="$(mktemp -d)"
FALLOS=0
paso() { local d="$1"; shift; printf '\n### %s\n' "$d" | tee -a "$LOG"; "$@" 2>&1 | tee -a "$LOG"; local rc=${PIPESTATUS[0]}; echo "[exit=$rc]" | tee -a "$LOG"; return "$rc"; }
# Ejecuta main.py, valida el JSON de stdout con desde_json() y compara el estado.
espera() { local esperado="$1"; shift; local salida; salida="$("$@" 2>>"$LOG")"; echo "$salida" >>"$LOG"
  echo "$salida" | python -c "
import sys; from web_search.estructura import desde_json
d = desde_json(sys.stdin.read())
print('estado =', d['estado_consulta'], '| exitosa =', d['consulta_exitosa'], '| tiene =', d['tiene_infracciones'],
      '| cantidad =', d['cantidad_infracciones'], '| extraída =', d['cantidad_extraida'], '| total sitio =', d['cantidad_total_sitio'])
sys.exit(0 if d['estado_consulta'] == '$esperado' else 1)"; }

echo "ETAPA 4 — $(date --iso-8601=seconds)" | tee "$LOG"
echo -e "\n===== RONDA 1 — Revisión estática (código, tipos, esquema) =====" | tee -a "$LOG"
paso "R1.1 Compilación" python -m py_compile main.py web_search/*.py scripts/generar_ejemplos_json.py || FALLOS=$((FALLOS+1))
paso "R1.2 Sin input() en web_search/" bash -c '! grep -nE "\binput\(" web_search/*.py' || FALLOS=$((FALLOS+1))
paso "R1.3 Sin llamadas directas al backend ni bibliotecas externas en estructura/simit" bash -c '! grep -nE "import requests|urllib\.request|httpx|\.post\(|^import (jsonschema|pydantic)" web_search/*.py' || FALLOS=$((FALLOS+1))
paso "R1.4 Esquema: campos, estados y alias" python -c "
from web_search import estructura as E, consulta as C
print('campos   :', E.CAMPOS); print('infracción:', E.CAMPOS_INFRACCION); print('estados  :', E.ESTADOS)
assert C.PLACA_INVALIDA == C.ENTRADA_INVALIDA and C.SIN_REGISTROS == C.SIN_INFRACCIONES
assert len(set(E.ESTADOS)) == len(E.ESTADOS) == 12" || FALLOS=$((FALLOS+1))
paso "R1.5 Importar no abre el navegador; la interfaz devuelve dict" python -c "
import inspect, web_search, main; from web_search.simit import consultar_simit
print('firma:', inspect.signature(consultar_simit)); assert 'dict' in str(inspect.signature(consultar_simit).return_annotation)" || FALLOS=$((FALLOS+1))
paso "R1.6 Ejemplos sintéticos (página local; regenera examples/json/)" python scripts/generar_ejemplos_json.py || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 2 — Pytest (sintético) =====" | tee -a "$LOG"
paso "R2 Pytest completo" python -m pytest -v -rA -p no:cacheprovider --junitxml="logs/pytest_etapa4_${TS}.xml" tests || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 3 — Flujo completo placa → consulta → extracción → JSON (sintético) =====" | tee -a "$LOG"
for caso in "UNA0001 CON_INFRACCIONES" "MULTI01 CON_INFRACCIONES" "SINREG1 SIN_INFRACCIONES" "ACUERD1 SOLO_ACUERDOS_PAGO" \
            "PARCIA1 EXTRACCION_PARCIAL" "SINCOD1 EXTRACCION_PARCIAL" "VACIA01 RESULTADO_DESCONOCIDO" \
            "LENTO1 TIEMPO_AGOTADO" "CAPTCHA1 REQUIERE_INTERVENCION_HUMANA" "AB-12 ENTRADA_INVALIDA"; do
  set -- $caso
  paso "R3 headless $1 → $2" espera "$2" python main.py "$1" --headless --url "$SIM" --timeout 15 || FALLOS=$((FALLOS+1))
done
paso "R3 exportación opcional (--exportar) y deserialización" bash -c "
python main.py MULTI01 --headless --url '$SIM' --exportar '$TMP/r.json' >/dev/null &&
python -c \"from web_search.estructura import importar; d=importar('$TMP/r.json'); print('exportado y validado:', d['estado_consulta'], d['cantidad_infracciones'])\" &&
! python main.py MULTI01 --headless --url '$SIM' --exportar '$TMP/r.json' >/dev/null 2>&1 && echo 'no sobrescribe sin --sobrescribir: OK'" || FALLOS=$((FALLOS+1))
paso "R3 otro programa Python recibe el dict (sin entradas)" python -c "
from web_search.simit import consultar_simit
r = consultar_simit('MULTI01', headless=True, url='$SIM', timeout_ms=15000)
print(type(r).__name__, r['estado_consulta'], [g['codigo_infraccion'] for g in r['infracciones']])" </dev/null || FALLOS=$((FALLOS+1))
paso "R3 visible MULTI01 (modo desarrollo; compare la terminal con la ventana y pulse Enter)" python main.py MULTI01 --url "$SIM" || FALLOS=$((FALLOS+1))
echo -e "\n### R3 REAL: NO EJECUTADA (la ETAPA 4 no requiere consultas reales)" | tee -a "$LOG"
pgrep -af "[${ROOT:0:1}]${ROOT:1}/browsers" && { echo QUEDAN_PROCESOS | tee -a "$LOG"; FALLOS=$((FALLOS+1)); } || echo NINGUN_PROCESO_RESTANTE | tee -a "$LOG"
echo "FIN ETAPA 4 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
exit $(( FALLOS > 0 ? 1 : 0 ))
