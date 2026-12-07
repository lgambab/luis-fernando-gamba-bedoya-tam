"""ETAPA 8 — Interfaz gráfica (Tkinter/ttk) del módulo Web Search. Solo PRESENTACIÓN: la consulta la hace
web_search.simit.consultar_simit(), exactamente igual que desde main.py u otro programa.

    python gui.py                                   # consulta el SIMIT real (solo placas autorizadas)
    python gui.py --url "file:///…/tests/fixtures/simit_simulado.html?modal=carga"   # página local (SIMULADA)

La consulta corre en un hilo de trabajo (Playwright se crea y se usa dentro de ese hilo); la ventana solo se
actualiza desde el hilo principal, con una cola (queue.Queue) leída con after(). Ningún módulo de web_search
importa Tkinter: el OCR puede seguir usando consultar_simit() sin interfaz.
"""
from __future__ import annotations

import argparse
import logging
import queue
import sys
import threading
from typing import Callable

from web_search import registro
from web_search.consulta import ModoEjecucion, SLOW_MO_VISIBLE
from web_search.estructura import estructurar
from web_search.selectores import URL_SIMIT
from web_search.simit import consultar_simit
from web_search.validacion import enmascarar, validar_entrada

LOG = logging.getLogger("web_search.gui")
TITULO = "WebSearch SIMIT — Proyecto TAM"
PAUSA_VISIBLE_S = 3  # modo desarrollo: segundos con los resultados a la vista antes de cerrar Chromium
COLUMNAS = (("tipo_registro", "Tipo", 95), ("numero", "Número", 150), ("codigo_infraccion", "Código", 65),
            ("descripcion", "Descripción", 260), ("fecha", "Fecha", 90), ("estado", "Estado", 110),
            ("secretaria", "Autoridad de tránsito", 170), ("valor", "Valor", 95), ("valor_a_pagar", "Saldo pendiente", 110))
MENSAJE_FALLO = "Esto NO significa que el vehículo no tenga multas: la consulta no se completó."


def es_real(url: str) -> bool:
    return (url or URL_SIMIT).startswith(URL_SIMIT.split("#")[0])


def moneda(v) -> str:
    return "" if v is None else "$ " + f"{v:,}".replace(",", ".")


def texto_resultado(d: dict) -> tuple[str, str, str]:
    """(nivel, titular, detalle) para presentar un resultado del contrato v1.1. Nunca dice «sin multas» si falló."""
    e = d["estado_consulta"]
    if e == "SIN_INFRACCIONES":
        return "ok", "No se encontraron multas ni comparendos registrados.", "El sitio mostró explícitamente la ausencia de registros."
    if e == "SOLO_ACUERDOS_PAGO":
        return "ok", "Sin multas ni comparendos; hay acuerdos de pago.", f"Acuerdos de pago: {len(d['acuerdos_pago'] or [])}."
    if e == "CON_INFRACCIONES":
        return "aviso", f"Se encontraron {len(d['infracciones'])} registro(s) de multas o comparendos.", ""
    err = d["error"] or {}
    if e == "EXTRACCION_PARCIAL":
        n = len(d["infracciones"] or [])
        return "aviso", f"Resultado PARCIAL: {n} registro(s) extraído(s); puede haber más o faltar datos.", \
            f"{err.get('mensaje') or ''} (causa: {err.get('causa')})"
    titulares = {"ENTRADA_INVALIDA": "Placa no válida.", "REQUIERE_INTERVENCION_HUMANA": "El sitio pide verificación humana (CAPTCHA).",
                 "ACCESO_RESTRINGIDO": "El sitio restringió el acceso.", "TIEMPO_AGOTADO": "Tiempo de espera agotado.",
                 "ERROR_NAVEGACION": "No se pudo cargar la página.", "ERROR_SITIO": "El sitio respondió con un error.",
                 "ERROR_MODAL": "No se pudo cerrar una ventana del sitio.", "RESULTADO_DESCONOCIDO": "Resultado no reconocible.",
                 "ERROR_INTERNO": "Error interno del módulo."}
    detalle = f"{err.get('mensaje') or ''}\nCausa: {err.get('causa')} · Etapa: {err.get('etapa')}"
    return "error", f"Consulta fallida — {titulares.get(e, e)}", detalle + ("" if e == "ENTRADA_INVALIDA" else "\n" + MENSAJE_FALLO)


def filas(d: dict) -> list[tuple]:
    """Filas de la tabla: solo valores recuperados; lo ausente queda vacío (nunca se inventa)."""
    out = []
    for g in d["infracciones"] or []:
        fila = []
        for clave, _, _ in COLUMNAS:
            v = g.get(clave)
            fila.append(moneda(v) if clave in ("valor", "valor_a_pagar") else ("" if v is None else str(v)))
        out.append(tuple(fila))
    return out


class Trabajo(threading.Thread):
    """Ejecuta UNA consulta. Todo Playwright vive dentro de este hilo; solo se comunica por la cola."""

    def __init__(self, placa: str, modo: ModoEjecucion, cola: queue.Queue, pausa_s: float = 0,
                 consultar: Callable = consultar_simit):
        super().__init__(name="consulta-simit", daemon=False)
        self.placa, self.modo, self.cola, self.pausa_s = placa, modo, cola, max(0.0, pausa_s)
        self.consultar = consultar
        self.cerrar_navegador = threading.Event()

    def _al_mostrar(self, _pagina, resultado) -> None:
        """Modo visible: muestra el resultado y deja la página a la vista `pausa_s` segundos; luego el módulo
        cierra Chromium solo (finally de consultar_simit). Cerrar la aplicación interrumpe la pausa."""
        if not self.pausa_s:
            return
        self.cola.put(("previo", estructurar(resultado, url=self.modo.url)))
        LOG.info("Pausa de observación: %g s antes de cerrar el navegador", self.pausa_s)
        self.cerrar_navegador.wait(timeout=self.pausa_s)

    def run(self) -> None:
        try:
            d = self.consultar(self.placa, modo=self.modo, al_mostrar_resultado=self._al_mostrar)
            self.cola.put(("resultado", d))
        except BaseException as exc:  # noqa: BLE001 — consultar_simit no lanza, pero el hilo nunca debe morir en silencio
            self.cola.put(("excepcion", f"{type(exc).__name__}: {exc}"))


class ColaHandler(logging.Handler):
    """Lleva los mensajes del módulo a la barra de estado de la ventana (a través de la cola)."""

    def __init__(self, cola: queue.Queue):
        super().__init__(logging.INFO)
        self.cola = cola

    def emit(self, record: logging.LogRecord) -> None:
        if not record.name.startswith(LOG.name):   # los mensajes propios de la ventana no pisan el estado final
            self.cola.put(("log", (record.levelname, record.getMessage())))


class TerminalHandler(logging.StreamHandler):
    """Escribe siempre en el sys.stderr vigente (la terminal desde la que se abrió la aplicación)."""

    def __init__(self):
        super().__init__(sys.stderr)

    @property
    def stream(self):
        return sys.stderr

    @stream.setter
    def stream(self, _valor):
        pass


class App:
    def __init__(self, raiz, url: str = URL_SIMIT, consultar: Callable = consultar_simit, nivel_terminal: str = "INFO"):
        import tkinter as tk
        from tkinter import ttk
        self.tk, self.ttk, self.raiz, self.url, self.consultar = tk, ttk, raiz, url, consultar
        self.nivel_terminal = getattr(logging, nivel_terminal)
        self.cola: queue.Queue = queue.Queue()
        self.trabajo: Trabajo | None = None
        self.cerrando = False
        self.ultimo: dict | None = None
        self.handler = ColaHandler(self.cola)
        logging.getLogger(registro.RAIZ).addHandler(self.handler)

        raiz.title(TITULO)
        raiz.geometry("1100x680")
        raiz.minsize(900, 560)
        raiz.protocol("WM_DELETE_WINDOW", self.cerrar)
        est = ttk.Style(raiz)
        est.configure("Titulo.TLabel", font=("TkDefaultFont", 16, "bold"))
        est.configure("Real.TLabel", foreground="white", background="#1b5e20", padding=6, font=("TkDefaultFont", 10, "bold"))
        est.configure("Simulado.TLabel", foreground="black", background="#ffca28", padding=6, font=("TkDefaultFont", 10, "bold"))
        est.configure("ok.TLabel", foreground="#1b5e20", font=("TkDefaultFont", 12, "bold"))
        est.configure("aviso.TLabel", foreground="#e65100", font=("TkDefaultFont", 12, "bold"))
        est.configure("error.TLabel", foreground="#b71c1c", font=("TkDefaultFont", 12, "bold"))

        marco = ttk.Frame(raiz, padding=12)
        marco.pack(fill="both", expand=True)
        ttk.Label(marco, text="Consulta vehicular SIMIT", style="Titulo.TLabel").pack(anchor="w")
        self.fuente = ttk.Label(marco, style="Real.TLabel" if es_real(url) else "Simulado.TLabel",
                                text="FUENTE: SIMIT REAL (portal oficial) — solo placas autorizadas" if es_real(url)
                                else "MODO SIMULADO: página local de prueba — NO es el SIMIT")
        self.fuente.pack(fill="x", pady=(6, 10))

        fila1 = ttk.Frame(marco)
        fila1.pack(fill="x")
        ttk.Label(fila1, text="Ingrese la placa del vehículo:").pack(side="left")
        self.placa = tk.StringVar()
        self.placa.trace_add("write", self._mayusculas)
        self.entrada = ttk.Entry(fila1, textvariable=self.placa, width=16, font=("TkFixedFont", 14))
        self.entrada.pack(side="left", padx=8)
        self.entrada.bind("<Return>", lambda _e: self.consultar_placa())
        self.boton = ttk.Button(fila1, text="Consultar placa", command=self.consultar_placa)
        self.boton.pack(side="left", padx=4)
        self.nueva = ttk.Button(fila1, text="Nueva consulta", command=self.nueva_consulta)
        self.nueva.pack(side="left", padx=4)
        ttk.Button(fila1, text="Salir", command=self.cerrar).pack(side="right")

        fila2 = ttk.LabelFrame(marco, text="Modo de ejecución", padding=8)
        fila2.pack(fill="x", pady=10)
        self.modo = tk.StringVar(value="produccion")
        ttk.Radiobutton(fila2, text="Desarrollo — navegador visible", value="desarrollo", variable=self.modo,
                        command=self._modo_cambiado).pack(side="left")
        ttk.Radiobutton(fila2, text="Producción — navegador invisible", value="produccion", variable=self.modo,
                        command=self._modo_cambiado).pack(side="left", padx=16)
        ttk.Label(fila2, text="Ralentización (ms):").pack(side="left")
        self.slow_mo = tk.IntVar(value=SLOW_MO_VISIBLE)
        self.slow_spin = ttk.Spinbox(fila2, from_=0, to=3000, increment=100, textvariable=self.slow_mo, width=6)
        self.slow_spin.pack(side="left", padx=4)
        ttk.Label(fila2, text="Pausa de observación (s):").pack(side="left", padx=(12, 0))
        self.pausa = tk.DoubleVar(value=PAUSA_VISIBLE_S)
        self.pausa_spin = ttk.Spinbox(fila2, from_=0, to=60, increment=1, textvariable=self.pausa, width=4)
        self.pausa_spin.pack(side="left", padx=4)

        fila3 = ttk.Frame(marco)
        fila3.pack(fill="x")
        self.progreso = ttk.Progressbar(fila3, mode="indeterminate", length=220)
        self.progreso.pack(side="left")
        self.estado = tk.StringVar(value="Listo. Escriba una placa y pulse Consultar (o Enter).")
        ttk.Label(fila3, textvariable=self.estado).pack(side="left", padx=10)

        res = ttk.LabelFrame(marco, text="Resultados", padding=8)
        res.pack(fill="both", expand=True, pady=(10, 0))
        self.titular = ttk.Label(res, text="", style="ok.TLabel", wraplength=1000, justify="left")
        self.titular.pack(anchor="w")
        self.detalle = tk.StringVar()
        ttk.Label(res, textvariable=self.detalle, wraplength=1000, justify="left").pack(anchor="w", pady=(2, 6))
        tabla = ttk.Frame(res)
        tabla.pack(fill="both", expand=True)
        self.tabla = ttk.Treeview(tabla, columns=[c for c, _, _ in COLUMNAS], show="headings", height=8)
        for c, t, w in COLUMNAS:
            self.tabla.heading(c, text=t)
            self.tabla.column(c, width=w, anchor="w", stretch=c == "descripcion")
        sy = ttk.Scrollbar(tabla, orient="vertical", command=self.tabla.yview)
        sx = ttk.Scrollbar(tabla, orient="horizontal", command=self.tabla.xview)
        self.tabla.configure(yscrollcommand=sy.set, xscrollcommand=sx.set)
        self.tabla.grid(row=0, column=0, sticky="nsew")
        sy.grid(row=0, column=1, sticky="ns")
        sx.grid(row=1, column=0, sticky="ew")
        tabla.rowconfigure(0, weight=1)
        tabla.columnconfigure(0, weight=1)

        self._modo_cambiado()
        self.entrada.focus_set()
        LOG.info("Aplicación iniciada (%s)", "SIMIT real" if es_real(url) else "página local SIMULADA")
        self.raiz.after(100, self._leer_cola)

    # --- entrada -----------------------------------------------------------------------------------
    def _mayusculas(self, *_):
        v = self.placa.get()
        if v != v.upper():
            self.placa.set(v.upper())

    def _modo_cambiado(self):
        dev = self.modo.get() == "desarrollo"
        for w in (self.slow_spin, self.pausa_spin):
            w.configure(state="normal" if dev else "disabled")

    def _bloquear(self, activa: bool):
        estado = "disabled" if activa else "normal"
        for w in (self.boton, self.nueva, self.entrada):
            w.configure(state=estado)
        if activa:
            self.progreso.start(12)
        else:
            self.progreso.stop()

    def consultar_placa(self):
        if self.trabajo is not None or self.cerrando:  # nunca dos consultas a la vez
            LOG.warning("Consulta ya en curso: se ignora la nueva petición")
            return
        LOG.info("Validando placa")
        normalizada, causa, mensaje = validar_entrada(self.placa.get())
        if causa:
            self._limpiar()
            self._mostrar_titular("error", "Placa no válida: " + ("ingrese una placa." if causa == "sin_placa" else mensaje), "")
            self.estado.set("Corrija la placa e intente de nuevo.")
            LOG.warning("Placa rechazada (%s); no se abre el navegador", causa)
            return
        dev = self.modo.get() == "desarrollo"
        try:
            slow = max(0, int(self.slow_mo.get())) if dev else 0
        except (ValueError, self.tk.TclError):
            slow = SLOW_MO_VISIBLE
        try:
            pausa = max(0.0, float(self.pausa.get())) if dev else 0.0   # producción: cierre inmediato
        except (ValueError, self.tk.TclError):
            pausa = PAUSA_VISIBLE_S
        modo = (ModoEjecucion.visible(slow_mo=slow, url=self.url, verbose=False) if dev
                else ModoEjecucion.headless_(url=self.url))
        logging.getLogger(registro.RAIZ).setLevel(logging.DEBUG if dev else self.nivel_terminal)  # desarrollo: detalle
        self._limpiar()
        self._bloquear(True)
        self.estado.set(f"Consultando {enmascarar(normalizada)} en modo {'desarrollo' if dev else 'producción'}…")
        self.trabajo = Trabajo(normalizada, modo, self.cola, pausa_s=pausa, consultar=self.consultar)
        self.trabajo.start()

    def nueva_consulta(self):
        if self.trabajo is not None:
            return
        self.placa.set("")
        self._limpiar()
        self.estado.set("Listo. Escriba una placa y pulse Consultar (o Enter).")
        self.entrada.focus_set()

    # --- presentación (solo en el hilo principal) ------------------------------------------------------
    def _limpiar(self):
        self.ultimo = None
        self.titular.configure(text="")
        self.detalle.set("")
        self.tabla.delete(*self.tabla.get_children())

    def _mostrar_titular(self, nivel: str, titular: str, detalle: str):
        self.titular.configure(text=titular, style=f"{nivel}.TLabel")
        self.detalle.set(detalle)

    def mostrar(self, d: dict, preliminar: bool = False):
        self._limpiar()
        self.ultimo = d
        nivel, titular, detalle = texto_resultado(d)
        origen = "RESULTADO REAL — SIMIT" if d["fuente"]["origen"] == "portal_oficial" else "RESULTADO SIMULADO — página local"
        cab = (f"{origen} · Placa: {d['placa'] or '(rechazada)'} · Consulta: {d['fecha_consulta']} · "
               f"Fuente: {d['fuente']['sistema']} ({d['fuente']['url'].split('?')[0]}) · Estado: {d['estado_consulta']}")
        self._mostrar_titular(nivel, titular, cab + ("\n" + detalle if detalle else ""))
        for f in filas(d):
            self.tabla.insert("", "end", values=f)
        if not preliminar:
            LOG.log(registro.OK, "Resultados presentados en la interfaz (%s)", d["estado_consulta"])

    def _leer_cola(self):
        try:
            while True:
                tipo, dato = self.cola.get_nowait()
                if tipo == "log":
                    nivel, texto = dato
                    self.estado.set(f"[{nivel}] {texto.split('] ', 1)[-1]}"[:160])
                elif tipo == "previo":
                    self.mostrar(dato, preliminar=True)
                elif tipo in ("resultado", "excepcion"):
                    self.trabajo = None
                    self._bloquear(False)
                    if tipo == "resultado":
                        self.mostrar(dato)
                        self.estado.set(f"Consulta terminada: {dato['estado_consulta']}.")
                    else:
                        self._mostrar_titular("error", "Error interno de la interfaz.", dato + "\n" + MENSAJE_FALLO)
                        LOG.error("Excepción en el hilo de consulta: %s", dato)
                    if self.cerrando:
                        self._destruir()
                        return
        except queue.Empty:
            pass
        self.raiz.after(100, self._leer_cola)

    # --- cierre --------------------------------------------------------------------------------------
    def _liberar_navegador(self):
        if self.trabajo is not None:
            self.trabajo.cerrar_navegador.set()   # interrumpe la pausa de observación
            self.estado.set("Cerrando el navegador…")

    def cerrar(self):
        if self.trabajo is None:
            self._destruir()
            return
        if self.cerrando:
            return
        self.cerrando = True  # espera a que el hilo libere Chromium (tiempos máximos de la consulta)
        self._liberar_navegador()
        self.estado.set("Cerrando: esperando a que la consulta libere el navegador…")
        LOG.info("Cierre solicitado durante una consulta: se espera la liberación de recursos")

    def _destruir(self):
        logging.getLogger(registro.RAIZ).removeHandler(self.handler)
        LOG.info("Aplicación cerrada")
        self.raiz.destroy()


def configurar_terminal(nivel: str = "INFO") -> logging.Handler:
    """Registro en la terminal: [NIVEL] mensaje (INFO, OK, WARNING, ERROR). Sin placas completas ni archivos."""
    h = TerminalHandler()
    h.setFormatter(logging.Formatter("[%(levelname)s] %(message)s"))
    lg = logging.getLogger(registro.RAIZ)
    lg.addHandler(h)
    lg.setLevel(getattr(logging, nivel))
    return h


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=TITULO)
    ap.add_argument("--url", default=URL_SIMIT, help="página a consultar; por defecto, el SIMIT real")
    ap.add_argument("--log-nivel", choices=registro.NIVELES, default="INFO", help="detalle en la terminal (INFO)")
    args = ap.parse_args(argv)
    try:
        import tkinter as tk
    except ImportError as exc:
        print(f"Tkinter no está disponible ({exc}). En Ubuntu: sudo apt install python3-tk", file=sys.stderr)
        return 2
    configurar_terminal(args.log_nivel)
    try:
        raiz = tk.Tk()
    except tk.TclError as exc:
        print(f"No se pudo abrir la ventana ({exc}). ¿Hay entorno gráfico (WSLg, DISPLAY)?", file=sys.stderr)
        return 2
    App(raiz, url=args.url, nivel_terminal=args.log_nivel)
    raiz.mainloop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
