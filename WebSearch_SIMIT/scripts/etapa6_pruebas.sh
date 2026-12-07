#!/usr/bin/env bash
# ETAPA 6 — Verificación en tres rondas de la integración (todo SINTÉTICO: páginas locales; no consulta el SIMIT).
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/etapa6_pruebas.sh
# Código de salida: 0 solo si todo pasa. No instala nada, no usa sudo. Registro: logs/etapa6_<fecha>.log
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = "0" ] && { echo "No ejecutar como root."; exit 1; }
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh >/dev/null || exit 2
TS="$(date +%Y%m%d_%H%M%S)"; LOG="${ROOT}/logs/etapa6_${TS}.log"; mkdir -p logs
SIM="file://${ROOT}/tests/fixtures/simit_simulado.html?modal=carga"
OTRO="$(mktemp -d)"   # directorio ajeno al proyecto, como el de otro programa
FALLOS=0
paso() { local d="$1"; shift; printf '\n### %s\n' "$d" | tee -a "$LOG"; "$@" 2>&1 | tee -a "$LOG"; local rc=${PIPESTATUS[0]}; echo "[exit=$rc]" | tee -a "$LOG"; return "$rc"; }

echo "ETAPA 6 — $(date --iso-8601=seconds)" | tee "$LOG"
echo -e "\n===== RONDA 1 — Revisión estática =====" | tee -a "$LOG"
paso "R1.1 Compilación" python -m py_compile main.py web_search/*.py examples/*.py scripts/generar_ejemplos_json.py || FALLOS=$((FALLOS+1))
paso "R1.2 Sin input() en web_search/ ni en el ejemplo de integración" bash -c '! grep -nE "\binput\(" web_search/*.py examples/integracion_ocr.py' || FALLOS=$((FALLOS+1))
paso "R1.3 Estructura del paquete" bash -c 'ls -1 web_search/*.py; wc -l web_search/*.py | tail -1'
paso "R1.4 La validación no carga Playwright (python -S, sin site-packages)" python -S -c "
import sys; sys.path.insert(0, '${ROOT}'); from web_search.validacion import validar_entrada
assert 'playwright' not in sys.modules; print('validacion independiente:', validar_entrada(' abc123 '))" || FALLOS=$((FALLOS+1))
paso "R1.5 Importar el paquete no abre el navegador ni imprime nada" bash -c 'out=$(python -c "import web_search, web_search.simit, web_search.repeticiones, main" 2>&1); [ -z "$out" ] && echo "importación silenciosa OK"' || FALLOS=$((FALLOS+1))
paso "R1.6 requirements.txt coincide con el entorno instalado" python -c "
import importlib.metadata as m
for l in open('requirements.txt'):
    if l.strip() and not l.startswith('#'):
        p, v = l.strip().split('=='); print(p, v, '→ instalado', m.version(p)); assert m.version(p) == v" || FALLOS=$((FALLOS+1))
paso "R1.7 Sin secretos ni placas reales en los archivos versionables" bash -c '
F=$(git ls-files; git status --porcelain --untracked-files=all | cut -c4-)
! echo "$F" | sort -u | grep -vE "^(logs/|browsers/|\.venv/)" | xargs grep -l -i -E "api[_-]?ke[y] *= *[^ ]|beare[r] +[A-Za-z0-9._~+/=-]{8,}|passwor[d] *= *[^ ]|IUG9[5]" 2>/dev/null' || FALLOS=$((FALLOS+1))
paso "R1.8 Ejemplos JSON sintéticos (regenera examples/json/)" python scripts/generar_ejemplos_json.py || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 2 — Pytest (sintético; incluye regresión de las ETAPAS 0 a 5) =====" | tee -a "$LOG"
paso "R2 Pytest completo" python -m pytest -v -rA -p no:cacheprovider --junitxml="logs/pytest_etapa6_${TS}.xml" tests || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 3 — Integración: CLI, otro programa y contrato JSON (sintético) =====" | tee -a "$LOG"
paso "R3 CLI: python main.py --placa (headless; stdout = un único JSON válido)" bash -c "
python main.py --placa MULTI01 --headless --url '$SIM' --log-nivel INFO 2>'$OTRO/err.txt' |
python -c 'import sys; from web_search.estructura import desde_json; d=desde_json(sys.stdin.read()); print(\"estado =\", d[\"estado_consulta\"], \"| códigos =\", [g[\"codigo_infraccion\"] for g in d[\"infracciones\"]]); assert d[\"estado_consulta\"]==\"CON_INFRACCIONES\"' &&
echo \"diagnósticos en stderr: \$(grep -c SIMIT '$OTRO/err.txt') líneas\"" || FALLOS=$((FALLOS+1))
paso "R3 Ejemplo que simula al OCR, ejecutado desde otro directorio" bash -c "cd '$OTRO' && env -u PYTHONPATH python '${ROOT}/examples/integracion_ocr.py' | tee '$OTRO/ocr.jsonl' && python -c '
import json; f = [json.loads(l) for l in open(\"$OTRO/ocr.jsonl\")]
esperado = [(\"CON_INFRACCIONES\", False), (\"CON_INFRACCIONES\", True), (\"ENTRADA_INVALIDA\", False), (\"CON_INFRACCIONES\", True),
            (\"SIN_INFRACCIONES\", False), (\"ENTRADA_INVALIDA\", False), (\"CON_INFRACCIONES\", False), (\"SIN_INFRACCIONES\", True)]
assert [(x[\"estado\"], x[\"reutilizado\"]) for x in f] == esperado, f
print(\"8 fotogramas, 3 consultas con navegador, 3 reutilizadas, 2 lecturas inválidas: OK\")'" || FALLOS=$((FALLOS+1))
cat > "$OTRO/componente_ocr.py" <<PY
import json, sys
sys.path.insert(0, "${ROOT}")
from web_search.simit import consultar_simit
from web_search.estructura import validar
estados = []
for placa in (None, "UNA0001", "SINREG1", "CAPTCHA1"):          # sustituto sintético del OCR
    r = consultar_simit(placa, headless=True, url="${SIM}", timeout_ms=15000)
    assert isinstance(r, dict) and validar(r) == [] and json.loads(json.dumps(r)) == r
    estados.append(r["estado_consulta"])
    print(json.dumps({"placa": r["placa"], "estado": r["estado_consulta"], "tiene": r["tiene_infracciones"],
                      "causa": (r["error"] or {}).get("causa")}, ensure_ascii=False))
assert estados == ["ENTRADA_INVALIDA", "CON_INFRACCIONES", "SIN_INFRACCIONES", "REQUIERE_INTERVENCION_HUMANA"], estados
PY
paso "R3 Otro programa importa consultar_simit (sin PYTHONPATH, sin entradas, contrato validado)" bash -c "cd '$OTRO' && env -u PYTHONPATH python componente_ocr.py </dev/null" || FALLOS=$((FALLOS+1))
paso "R3 Visible (modo desarrollo): python main.py --placa MULTI01; compare y pulse Enter" python main.py --placa MULTI01 --url "$SIM" || FALLOS=$((FALLOS+1))
echo -e "\n### R3 REAL: NO EJECUTADA (la ETAPA 6 usa solo datos sintéticos; requiere autorización aparte)" | tee -a "$LOG"
pgrep -af "[${ROOT:0:1}]${ROOT:1}/browsers" && { echo QUEDAN_PROCESOS | tee -a "$LOG"; FALLOS=$((FALLOS+1)); } || echo NINGUN_PROCESO_RESTANTE | tee -a "$LOG"
echo "FIN ETAPA 6 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
exit $(( FALLOS > 0 ? 1 : 0 ))
