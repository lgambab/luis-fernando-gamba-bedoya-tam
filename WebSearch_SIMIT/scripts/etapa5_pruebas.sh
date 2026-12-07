#!/usr/bin/env bash
# ETAPA 5 — Verificación en tres rondas de robustez (todo SINTÉTICO: páginas y servidores locales; no consulta el SIMIT).
# Uso:  bash /mnt/c/WebSearch_SIMIT/scripts/etapa5_pruebas.sh
# Código de salida: 0 solo si todo pasa. No instala nada, no usa sudo. Registro: logs/etapa5_<fecha>.log
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ "$(id -u)" = "0" ] && { echo "No ejecutar como root."; exit 1; }
cd "${ROOT}" || exit 1
# shellcheck disable=SC1091
source scripts/activar_entorno.sh >/dev/null || exit 2
TS="$(date +%Y%m%d_%H%M%S)"; LOG="${ROOT}/logs/etapa5_${TS}.log"; mkdir -p logs
SIM="file://${ROOT}/tests/fixtures/simit_simulado.html"
TMP="$(mktemp -d)"
FALLOS=0
paso() { local d="$1"; shift; printf '\n### %s\n' "$d" | tee -a "$LOG"; "$@" 2>&1 | tee -a "$LOG"; local rc=${PIPESTATUS[0]}; echo "[exit=$rc]" | tee -a "$LOG"; return "$rc"; }
# espera ESTADO CAUSA comando...: valida el JSON de stdout (desde_json) y compara estado y causa ('-' = sin error).
espera() { local estado="$1" causa="$2"; shift 2; local salida; salida="$("$@" 2>>"$LOG")"; echo "$salida" >>"$LOG"
  echo "$salida" | python -c "
import sys; from web_search.estructura import desde_json
d = desde_json(sys.stdin.read()); c = (d['error'] or {}).get('causa') or '-'
print('estado =', d['estado_consulta'], '| causa =', c, '| tiene =', d['tiene_infracciones'], '| reintentos =', d['diagnostico']['reintentos'])
sys.exit(0 if (d['estado_consulta'], c) == ('$estado', '$causa') else 1)"; }

echo "ETAPA 5 — $(date --iso-8601=seconds)" | tee "$LOG"
echo -e "\n===== RONDA 1 — Auditoría estática =====" | tee -a "$LOG"
paso "R1.1 Compilación" python -m py_compile main.py web_search/*.py scripts/generar_ejemplos_json.py || FALLOS=$((FALLOS+1))
paso "R1.2 Sin input() en web_search/" bash -c '! grep -nE "\binput\(" web_search/*.py' || FALLOS=$((FALLOS+1))
paso "R1.3 Sin backend directo, clics forzados, time.sleep ni terminación de procesos ajenos" \
  bash -c '! grep -nE "import requests|urllib\.request|httpx|\.post\(|force=True|time\.sleep|os\.kill|pkill|killall|subprocess" web_search/*.py' || FALLOS=$((FALLOS+1))
paso "R1.4 Ciclos y esperas (revisión: cada while debe estar acotado)" bash -c 'grep -nE "while |wait_for_timeout" web_search/*.py; true'
paso "R1.5 Estados, causas temporales, tiempos y contrato" python -c "
from web_search import consulta as C, estructura as E
print('estados   :', E.ESTADOS); print('temporales:', sorted(C.CAUSAS_TEMPORALES)); print('tiempos   :', C.Tiempos())
print('modo prod :', C.ModoEjecucion.headless_()); print('esquema   :', E.VERSION_ESQUEMA)
assert not ({'captcha','http_401','http_403','http_429','dns','tls','sin_conexion'} & C.CAUSAS_TEMPORALES)
assert E.VERSION_ESQUEMA == '1.1' and C.ERROR_INTERNO in E.ESTADOS" || FALLOS=$((FALLOS+1))
paso "R1.6 Importar no abre el navegador ni imprime nada" bash -c 'out=$(python -c "import web_search, web_search.simit, web_search.repeticiones, main" 2>&1); [ -z "$out" ] && echo "importación silenciosa OK"' || FALLOS=$((FALLOS+1))
paso "R1.7 Ejemplos JSON sintéticos (regenera examples/json/ con el contrato 1.1)" python scripts/generar_ejemplos_json.py || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 2 — Pytest (sintético; incluye regresión de las ETAPAS 0 a 4) =====" | tee -a "$LOG"
paso "R2 Pytest completo" python -m pytest -v -rA -p no:cacheprovider --junitxml="logs/pytest_etapa5_${TS}.xml" tests || FALLOS=$((FALLOS+1))

echo -e "\n===== RONDA 3 — Robustez desde la terminal (errores controlados y casos límite, sintéticos) =====" | tee -a "$LOG"
PUERTO=$(python -c "import socket; s=socket.socket(); s.bind(('127.0.0.1',0)); print(s.getsockname()[1]); s.close()")
paso "R3 placa con guion → ENTRADA_INVALIDA" espera ENTRADA_INVALIDA caracteres_no_permitidos python main.py "AB-123" --headless --url "$SIM" || FALLOS=$((FALLOS+1))
paso "R3 placa vacía de espacios → ENTRADA_INVALIDA" espera ENTRADA_INVALIDA sin_placa python main.py "   " --headless --url "$SIM" || FALLOS=$((FALLOS+1))
paso "R3 minúsculas y espacios se normalizan" espera SIN_INFRACCIONES - python main.py "sin reg1" --headless --url "$SIM?modal=carga" || FALLOS=$((FALLOS+1))
paso "R3 archivo inexistente" espera ERROR_NAVEGACION recurso_no_encontrado python main.py ABC123 --headless --url "file:///no/existe.html" --timeout 5 || FALLOS=$((FALLOS+1))
paso "R3 puerto local cerrado" espera ERROR_NAVEGACION conexion_rechazada python main.py ABC123 --headless --url "http://127.0.0.1:${PUERTO}/" --timeout 5 || FALLOS=$((FALLOS+1))
paso "R3 tiempo de resultado agotado" espera TIEMPO_AGOTADO tiempo_resultado python main.py LENTO1 --headless --url "$SIM?modal=ninguno" --timeout 3 || FALLOS=$((FALLOS+1))
paso "R3 CAPTCHA → intervención humana, sin reintento" espera REQUIERE_INTERVENCION_HUMANA captcha python main.py CAPTCHA1 --headless --url "$SIM?modal=ninguno" --reintentos 3 || FALLOS=$((FALLOS+1))
paso "R3 modal sin botón de cierre" espera ERROR_MODAL modal_no_cerrable python main.py SINREG1 --headless --url "$SIM?modal=sincierre" --timeout 10 || FALLOS=$((FALLOS+1))
paso "R3 modal tardío se cierra" espera SIN_INFRACCIONES - python main.py SINREG1 --headless --slow-mo 400 --url "$SIM?modal=retraso&ms=600" --timeout 10 || FALLOS=$((FALLOS+1))
paso "R3 extracción parcial conserva datos" espera EXTRACCION_PARCIAL extraccion_incompleta python main.py PARCIA1 --headless --url "$SIM?modal=ninguno" || FALLOS=$((FALLOS+1))
paso "R3 reintento limitado (503 y luego 200) y sin reintento ante 403" python - "$ROOT" <<'PY' || FALLOS=$((FALLOS+1))
import http.server, sys, threading
from web_search.simit import consultar_simit
html = open(sys.argv[1] + "/tests/fixtures/simit_simulado.html", "rb").read()
def servir(codigos):
    pedidos = []
    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path.startswith("/favicon"): self.send_response(404); self.end_headers(); return
            pedidos.append(1); c = codigos[min(len(pedidos), len(codigos)) - 1]
            self.send_response(c); self.send_header("Content-Type", "text/html"); self.end_headers()
            self.wfile.write(html if c == 200 else b"sintetico")
        def log_message(self, *a): pass
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, pedidos, f"http://127.0.0.1:{s.server_port}/?modal=ninguno"
ok = True
for codigos, esperado, n in (([503, 200], "SIN_INFRACCIONES", 2), ([403], "ACCESO_RESTRINGIDO", 1)):
    s, pedidos, url = servir(codigos)
    d = consultar_simit("SINREG1", headless=True, url=url, timeout_ms=10000, reintentos=2)
    s.shutdown()
    print(codigos, "→", d["estado_consulta"], "| reintentos =", d["diagnostico"]["reintentos"], "| peticiones =", len(pedidos))
    ok &= d["estado_consulta"] == esperado and len(pedidos) == n
sys.exit(0 if ok else 1)
PY
paso "R3 placas repetidas del OCR: una sola consulta" python -c "
from web_search.repeticiones import FiltroRepeticiones
f = FiltroRepeticiones(ventana_s=60)
r = [f.consultar(p, headless=True, url='$SIM?modal=ninguno', timeout_ms=10000) for p in ('UNA0001', 'una0001', ' UNA 0001')]
print([x['diagnostico']['reutilizado'] for x in r], [x['estado_consulta'] for x in r])
assert [x['diagnostico']['reutilizado'] for x in r] == [False, True, True]" </dev/null || FALLOS=$((FALLOS+1))
paso "R3 registro en archivo solo si se pide, sin placa completa" bash -c "
python main.py UNA0001 --headless --url '$SIM?modal=ninguno' --log-nivel DEBUG --log-archivo '$TMP/c.log' >/dev/null &&
grep -c . '$TMP/c.log' && ! grep -q UNA0001 '$TMP/c.log' && grep -E 'inicio:|fin:|recurso liberado' '$TMP/c.log'" || FALLOS=$((FALLOS+1))
paso "R3 Ctrl+C (SIGINT al grupo de procesos, como la terminal) libera el navegador" python - "$ROOT" "$SIM" <<'PY' || FALLOS=$((FALLOS+1))
import os, signal, subprocess, sys, time
root, sim = sys.argv[1], sys.argv[2]
def propios():
    marca = root + "/browsers"; n = set()
    for e in os.listdir("/proc"):
        if e.isdigit():
            try:
                if marca in open(f"/proc/{e}/cmdline", "rb").read().decode(errors="replace"): n.add(int(e))
            except OSError: pass
    return n
antes = propios()
p = subprocess.Popen([sys.executable, "main.py", "LENTO1", "--headless", "--url", sim + "?modal=ninguno", "--timeout", "60",
                      "--log-nivel", "DEBUG"], cwd=root, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                     start_new_session=True)
fin = time.monotonic() + 30
while time.monotonic() < fin and "espera_resultado" not in p.stderr.readline(): pass
print("Chromium abierto durante la espera:", len(propios() - antes) > 0)
os.killpg(p.pid, signal.SIGINT)
_, err = p.communicate(timeout=30)
fin = time.monotonic() + 10
while time.monotonic() < fin and propios() - antes: time.sleep(0.3)
print("código =", p.returncode, "| mensaje de interrupción:", "interrumpida" in err, "| procesos restantes:", len(propios() - antes))
sys.exit(0 if p.returncode == 130 and "interrumpida" in err and not (propios() - antes) else 1)
PY
paso "R3 visible (modo desarrollo): modal al cargar, UNA0001; compare y pulse Enter" python main.py UNA0001 --url "$SIM?modal=carga" || FALLOS=$((FALLOS+1))
echo -e "\n### R3 REAL: NO EJECUTADA (la ETAPA 5 no requiere consultas reales)" | tee -a "$LOG"
pgrep -af "[${ROOT:0:1}]${ROOT:1}/browsers" && { echo QUEDAN_PROCESOS | tee -a "$LOG"; FALLOS=$((FALLOS+1)); } || echo NINGUN_PROCESO_RESTANTE | tee -a "$LOG"
echo "FIN ETAPA 5 — fallos=${FALLOS} — ${LOG}" | tee -a "$LOG"
exit $(( FALLOS > 0 ? 1 : 0 ))
