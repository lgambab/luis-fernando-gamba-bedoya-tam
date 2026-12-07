#!/usr/bin/env bash
# ETAPA 7 — Verificación final en tres rondas (todo SINTÉTICO: páginas locales; no consulta el SIMIT).
# Uso (Ubuntu WSL):  bash /mnt/c/WebSearch_SIMIT/scripts/etapa7_pruebas.sh
# La ronda 3 se ejecuta en un entorno limpio (env -i) y tiene 2 pasos manuales con el menú: siga las instrucciones.
# Código de salida: 0 solo si todo pasa. No instala nada ni usa sudo. Registro: logs/etapa7_<fecha>.log
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh >/dev/null || exit 2
TS="$(date +%Y%m%d_%H%M%S)"; LOG="${ROOT}/logs/etapa7_${TS}.log"; mkdir -p logs
SIM="file://${ROOT}/tests/fixtures/simit_simulado.html?modal=carga"
OTRO="$(mktemp -d)"   # directorio ajeno al proyecto, como el de otro programa
FALLOS=0
paso() { local d="$1"; shift; printf '\n### %s\n' "$d" | tee -a "$LOG"; "$@" 2>&1 | tee -a "$LOG"; local rc=${PIPESTATUS[0]}; echo "[exit=$rc]" | tee -a "$LOG"; return "$rc"; }
# Sesión nueva: sin variables heredadas (solo las gráficas de WSLg), activación desde cero.
limpio() {
  local vars=(HOME="$HOME" USER="${USER:-}" PATH="/usr/local/bin:/usr/bin:/bin" LANG="${LANG:-C.UTF-8}" TERM="${TERM:-xterm}")
  local v; for v in DISPLAY WAYLAND_DISPLAY XDG_RUNTIME_DIR XAUTHORITY PULSE_SERVER; do [ -n "${!v:-}" ] && vars+=("$v=${!v}"); done
  env -i "${vars[@]}" bash --noprofile --norc -c "cd '${ROOT}' && source scripts/activar_entorno.sh >/dev/null && $1"; }

echo "ETAPA 7 — $(date --iso-8601=seconds) — commit $(git rev-parse --short HEAD 2>/dev/null)" | tee "$LOG"
echo -e "\n===== RONDA 1 — Revisión estática =====" | tee -a "$LOG"
paso "R1.1 Compilación" python -m py_compile main.py web_search/*.py examples/*.py scripts/*.py tests/*.py || FALLOS=$((FALLOS+1))
paso "R1.2 Sin input() en web_search/ ni en los ejemplos de integración" bash -c '! grep -nE "\binput\(" web_search/*.py examples/integracion_ocr.py examples/consumidor_modulos.py' || FALLOS=$((FALLOS+1))
paso "R1.3 Importar el paquete no abre el navegador, no consulta ni imprime" bash -c 'out=$(python -c "import web_search, web_search.simit, web_search.repeticiones, main" 2>&1 </dev/null); [ -z "$out" ] && echo "importación silenciosa OK"' || FALLOS=$((FALLOS+1))
paso "R1.4 requirements.txt y requirements-lock.txt = entorno instalado" bash -c 'python -c "
import importlib.metadata as m
for l in open(\"requirements.txt\"):
    if l.strip() and not l.startswith(\"#\"):
        p, v = l.strip().split(\"==\"); print(p, v, \"→ instalado\", m.version(p)); assert m.version(p) == v" && python scripts/comparar_lock.py' || FALLOS=$((FALLOS+1))
paso "R1.5 Git: entorno, navegadores, cachés y registros excluidos; nada de eso versionado" bash -c '
for r in .venv/x browsers/x logs/x.log web_search/__pycache__/x.pyc .pytest_cache/x .env; do git check-ignore -q "$r" && echo "ignorado: $r" || { echo "NO IGNORADO: $r"; exit 1; }; done
! git ls-files | grep -E "^(\.venv|browsers|logs)/|__pycache__|\.env$"' || FALLOS=$((FALLOS+1))
paso "R1.6 Sin secretos ni placas reales en los archivos versionables" bash -c '
F=$(git ls-files; git status --porcelain --untracked-files=all | cut -c4-)
! echo "$F" | sort -u | grep -vE "^(logs/|browsers/|\.venv/)" | xargs grep -l -i -E "api[_-]?ke[y] *= *[^ ]|beare[r] +[A-Za-z0-9._~+/=-]{8,}|passwor[d] *= *[^ ]|IUG9[5]" 2>/dev/null' || FALLOS=$((FALLOS+1))
paso "R1.7 Sin rutas absolutas en el código del módulo" bash -c '! grep -nE "/mnt/c|/home/" web_search/*.py main.py examples/*.py' || FALLOS=$((FALLOS+1))
paso "R1.8 Las pruebas no apuntan al SIMIT salvo la guarda de red" bash -c '! grep -lE "fcm\.org\.co" tests/*.py | grep -vE "tests/(conftest|test_validacion_final)\.py"' || FALLOS=$((FALLOS+1))
paso "R1.9 Entregables de documentación presentes" bash -c 'for f in README.md CLAUDE.md PROGRESS.md docs/MANUAL_PRUEBAS.md docs/MANUAL_INTEGRACION.md docs/validacion_final.md docs/estructura_json.md docs/manejo_errores.md; do [ -s "$f" ] && echo "ok $f" || { echo "FALTA $f"; exit 1; }; done' || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 2 — Pytest completo (sintético; regresión de las ETAPAS 0 a 7) =====" | tee -a "$LOG"
paso "R2 python -m pytest -v -rA --junitxml=logs/pytest_etapa7_${TS}.xml tests" python -m pytest -v -rA -p no:cacheprovider --junitxml="logs/pytest_etapa7_${TS}.xml" tests || FALLOS=$((FALLOS+1))
python - "logs/pytest_etapa7_${TS}.xml" <<'PY' 2>&1 | tee -a "$LOG"
import sys, xml.etree.ElementTree as ET
s = ET.parse(sys.argv[1]).getroot(); s = s if s.tag == "testsuite" else s[0]
t, f, e, k = (int(s.get(x)) for x in ("tests", "failures", "errors", "skipped"))
print(f"R2 resumen: {t} pruebas, {t-f-e-k} aprobadas, {f} fallidas, {k} omitidas, {e} errores, {float(s.get('time')):.1f} s")
PY

echo -e "\n===== RONDA 3 — Validación integral en una sesión nueva (env -i; sintética) =====" | tee -a "$LOG"
paso "R3.1 Activación desde un entorno limpio" limpio 'echo "python: $(command -v python)"; echo "PLAYWRIGHT_BROWSERS_PATH: $PLAYWRIGHT_BROWSERS_PATH"; [ "$(command -v python)" = "'"${ROOT}"'/.venv/bin/python" ] && [ "$PLAYWRIGHT_BROWSERS_PATH" = "'"${ROOT}"'/browsers" ]' || FALLOS=$((FALLOS+1))
paso "R3.2 Ejecución automática simulada: otro programa (placa sintética → consultar_simit → lectura)" limpio "cd '${OTRO}' && python '${ROOT}/examples/consumidor_modulos.py' </dev/null | tee '${OTRO}/consumidor.jsonl' && python -c '
import json; f = [json.loads(l) for l in open(\"${OTRO}/consumidor.jsonl\")]
assert [(x[\"estado\"], x[\"tipo_resultado\"]) for x in f] == [(\"CON_INFRACCIONES\", \"satisfactoria\"), (\"SIN_INFRACCIONES\", \"satisfactoria\"), (\"EXTRACCION_PARCIAL\", \"parcial\"), (\"ENTRADA_INVALIDA\", \"fallida\")], f
assert f[0][\"codigos\"] == [\"C02\", \"D12\", \"B01\"] and f[3][\"tiene_infracciones\"] is None
print(\"4 resultados procesados sin intervención: OK\")'" || FALLOS=$((FALLOS+1))
paso "R3.3 Detecciones repetidas (FiltroRepeticiones, estrategia de la ETAPA 6)" limpio "cd '${OTRO}' && python '${ROOT}/examples/integracion_ocr.py' </dev/null 2>/dev/null | tail -1 | tee '${OTRO}/ocr.txt'; python -c '
import json; u = json.loads(open(\"${OTRO}/ocr.txt\").read()); assert u[\"fotograma\"] == 8 and u[\"reutilizado\"] is True; print(\"8 fotogramas, último reutilizado: OK\")'" || FALLOS=$((FALLOS+1))
cat > "${OTRO}/espera.py" <<'PY'
import json, subprocess, sys
estado, causa, *args = sys.argv[1:]
p = subprocess.run([sys.executable, "main.py", *args], capture_output=True, text=True, stdin=subprocess.DEVNULL)
d = json.loads(p.stdout)
print(f"{args[1]:10} → {d['estado_consulta']} (causa: {(d['error'] or {}).get('causa')}), código de salida {p.returncode}")
assert d["estado_consulta"] == estado and d["error"]["causa"] == causa and d["tiene_infracciones"] is None and p.returncode == 1
PY
paso "R3.4 Manejo de errores desde la terminal (estado, causa, null y código 1)" limpio "
PUERTO=\$(python -c 'import socket; s=socket.socket(); s.bind((\"127.0.0.1\",0)); print(s.getsockname()[1]); s.close()')
python '${OTRO}/espera.py' ENTRADA_INVALIDA caracteres_no_permitidos --placa AB-12 --headless --url '${SIM}' &&
python '${OTRO}/espera.py' ERROR_NAVEGACION conexion_rechazada --placa ABC123 --headless --url http://127.0.0.1:\$PUERTO/ --timeout 5 &&
python '${OTRO}/espera.py' TIEMPO_AGOTADO tiempo_resultado --placa LENTO1 --headless --url '${SIM}' --timeout 3 &&
python '${OTRO}/espera.py' REQUIERE_INTERVENCION_HUMANA captcha --placa CAPTCHA1 --headless --url '${SIM}' &&
python '${OTRO}/espera.py' ERROR_MODAL modal_no_cerrable --placa SINREG1 --headless --url '${SIM/modal=carga/modal=sincierre}'" || FALLOS=$((FALLOS+1))
paso "R3.5 Consistencia JSON entre desarrollo (visible) y producción (headless)" limpio "
python main.py --placa MULTI01 --url '${SIM}' --no-keep-open --quiet </dev/null > '${OTRO}/dev.json' &&
python main.py --placa MULTI01 --url '${SIM}' --headless </dev/null 2>/dev/null > '${OTRO}/prod.json' && python -c '
import json; from web_search.estructura import desde_json
a, b = (desde_json(open(f\"${OTRO}/{n}.json\").read()) for n in (\"dev\", \"prod\"))
q = lambda d: {k: v for k, v in d.items() if k not in (\"fecha_consulta\", \"diagnostico\")}
assert q(a) == q(b) and a[\"estado_consulta\"] == \"CON_INFRACCIONES\", (a[\"estado_consulta\"], b[\"estado_consulta\"])
print(\"mismo resultado en ambos modos:\", a[\"estado_consulta\"], [g[\"codigo_infraccion\"] for g in a[\"infracciones\"]])'" || FALLOS=$((FALLOS+1))

cat <<TXT | tee -a "$LOG"

>>> PASO MANUAL 1 de 2 (menú, modo desarrollo). Cuando aparezca el menú:
    escriba 9 (opción inválida), luego 1, y como placa:  multi 01   (con minúsculas y espacio)
    Observe Chromium: ventana informativa cerrada, placa escrita, 3 registros (C02, D12, B01).
    Compare con el resumen de la terminal y pulse Enter para cerrar.
TXT
paso "R3.6 Menú manual, desarrollo: python main.py --url <página local>" limpio "python -u main.py --url '${SIM}' | tee '${OTRO}/menu1.txt'; grep -q 'Opción no válida' '${OTRO}/menu1.txt' && grep -q '\"estado_consulta\": \"CON_INFRACCIONES\"' '${OTRO}/menu1.txt' && grep -q '\"placa\": \"MUL\*\*\*\*\"' '${OTRO}/menu1.txt'" || FALLOS=$((FALLOS+1))
cat <<TXT | tee -a "$LOG"

>>> PASO MANUAL 2 de 2 (menú, modo producción). Escriba 2 y como placa: MULTI01
    No debe abrirse ninguna ventana ni pedirse Enter: solo se imprime el JSON.
TXT
paso "R3.7 Menú manual, producción" limpio "python -u main.py --url '${SIM}' | tee '${OTRO}/menu2.txt'; grep -q '\"estado_consulta\": \"CON_INFRACCIONES\"' '${OTRO}/menu2.txt' && ! grep -q 'Presione Enter' '${OTRO}/menu2.txt'" || FALLOS=$((FALLOS+1))
paso "R3.8 Menú: 0 sale sin abrir Chromium" limpio "echo 0 | script -qec \"python main.py --url '${SIM}'\" /dev/null | tee '${OTRO}/menu0.txt'; grep -q 'Saliendo sin consultar' '${OTRO}/menu0.txt'" || FALLOS=$((FALLOS+1))
echo -e "\n### R3 SIMIT REAL: NO EJECUTADA (requiere autorización expresa del usuario y placa autorizada)" | tee -a "$LOG"
paso "R3.9 Liberación de recursos" bash -c "! pgrep -af '[${ROOT:0:1}]${ROOT:1}/browsers' && echo NINGUN_PROCESO_RESTANTE" || FALLOS=$((FALLOS+1))
echo "FIN ETAPA 7 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
exit $(( FALLOS > 0 ? 1 : 0 ))
