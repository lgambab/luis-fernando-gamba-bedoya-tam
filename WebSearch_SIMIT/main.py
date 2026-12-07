"""Interfaz de terminal de la consulta SIMIT.

Sin placa ni --headless: menú interactivo (1 visible, 2 headless, 0 salir) y luego la placa.
    python main.py                         # menú contra el SIMIT real (solo placas autorizadas)
    python main.py --url URL_LOCAL         # menú contra una página local de prueba (ETAPA 7)
                 Una placa vacía cancela sin consultar (código 2); no se vuelve a pedir.
Con argumentos:
    python main.py ABC123                  # visible: slow_mo 500 ms, espera Enter con los resultados
    python main.py --placa ABC123          # igual (forma del plan maestro)
    python main.py ABC123 --slow-mo 800
    python main.py ABC123 --no-keep-open   # visible, cierra sin esperar Enter
    python main.py ABC123 --headless       # sin ventana, sin pausas ni preguntas
    python main.py ABC123 --headless --exportar resultado.json   # además guarda el JSON (solo si se pide)
Solo consultar placas autorizadas. El menú y input() existen solo aquí, nunca en consultar_simit().
"""
from __future__ import annotations

import argparse
from dataclasses import replace
import sys
from typing import Callable

from web_search.consulta import EXITOSOS, SLOW_MO_VISIBLE, ModoEjecucion, ResultadoConsulta
from web_search import registro
from web_search.estructura import a_json, exportar
from web_search.simit import consultar_simit
from web_search.presentacion import formatear
from web_search.selectores import URL_SIMIT

OPCIONES_MENU = {"1": "visible", "2": "headless", "0": "salir"}


def crear_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description="Consulta del estado de cuenta en el SIMIT; imprime el JSON del contrato v1.1.")
    ap.add_argument("placa", nargs="?", help="placa autorizada para consultar")
    ap.add_argument("--placa", dest="placa_opcion", metavar="PLACA", help="equivale al argumento posicional")
    ap.add_argument("--headless", action="store_true", help="modo invisible: sin ventana, sin pausas ni preguntas")
    ap.add_argument("--slow-mo", type=int, default=None, metavar="MS",
                    help=f"ms entre acciones en modo visible ({SLOW_MO_VISIBLE})")
    ap.add_argument("--keep-open", dest="keep_open", action="store_true", default=True,
                    help="modo visible: mantener los resultados hasta pulsar Enter (predeterminado)")
    ap.add_argument("--no-keep-open", dest="keep_open", action="store_false", help="modo visible: cerrar al terminar")
    ap.add_argument("--timeout", type=int, default=60, metavar="S", help="espera máxima en segundos (60)")
    ap.add_argument("--url", default=URL_SIMIT, metavar="URL",
                    help="página a consultar; por defecto, el SIMIT. Para pruebas: tests/fixtures/simit_simulado.html")
    ap.add_argument("--quiet", action="store_true", help="sin mensajes de progreso")
    ap.add_argument("--exportar", metavar="RUTA", help="guardar también el JSON en RUTA (no sobrescribe)")
    ap.add_argument("--sobrescribir", action="store_true", help="con --exportar: reemplazar RUTA si existe")
    ap.add_argument("--log-nivel", choices=registro.NIVELES, default=None,
                    help="nivel de registro en stderr (visible: DEBUG; headless: WARNING)")
    ap.add_argument("--log-archivo", metavar="RUTA", help="guardar el registro en RUTA (solo si se pide)")
    ap.add_argument("--reintentos", type=int, default=None, metavar="N",
                    help="reintentos de la carga inicial ante errores temporales (1; 0 = ninguno)")
    return ap


def menu_interactivo(entrada: Callable[[str], str] = input, salida: Callable[[str], None] = print
                     ) -> tuple[str, str] | None:
    """Devuelve (modo, placa) o None si el usuario elige salir (0). No abre el navegador."""
    salida("Consulta SIMIT — seleccione el modo:\n  [1] Desarrollo — Navegador visible\n  [2] Producción — Navegador invisible\n  [0] Salir")
    while True:
        opcion = OPCIONES_MENU.get(entrada("Opción [1, 2 o 0]: ").strip())
        if opcion == "salir":
            return None
        if opcion:
            break
        salida("Opción no válida.")
    placa = entrada("Placa autorizada a consultar: ").strip()
    return opcion, placa


def mostrar_y_esperar(entrada: Callable[[str], str] | None) -> Callable:
    """Modo visible: imprime lo extraído para compararlo con la página y, si hay terminal, espera Enter."""
    def _cb(_pagina, resultado: ResultadoConsulta) -> None:
        print("\n" + formatear(resultado) + "\n", file=sys.stderr, flush=True)
        if entrada is not None:
            entrada("Compare con la página en Chromium. Presione Enter para cerrar el navegador... ")
    return _cb


def main(argv: list[str] | None = None, entrada: Callable[[str], str] = input) -> int:
    try:
        return _main(argv, entrada)
    except KeyboardInterrupt:  # los recursos ya se liberaron en consultar_simit (finally)
        print("\nConsulta interrumpida (Ctrl+C). Navegador cerrado.", file=sys.stderr)
        return 130


def _main(argv: list[str] | None, entrada: Callable[[str], str]) -> int:
    argv = sys.argv[1:] if argv is None else argv
    ap = crear_parser()
    args = ap.parse_args(argv)
    if args.placa_opcion is not None:
        if args.placa is not None and args.placa != args.placa_opcion:
            ap.error("indique la placa una sola vez (posicional o --placa)")
        args.placa = args.placa_opcion
    interactivo = sys.stdin.isatty() or entrada is not input
    if not args.quiet:  # ETAPA 8: siempre visible si la consulta va al SIMIT real o a una página simulada
        real = args.url.startswith(URL_SIMIT.split("#")[0])
        print("Fuente: SIMIT REAL (portal oficial; solo placas autorizadas)" if real else
              "Fuente: SIMULADA (página local de prueba; NO es el SIMIT)", file=sys.stderr)

    if args.placa is None and not args.headless:  # sin placa: menú (ETAPA 7: admite --url y otras opciones)
        if not interactivo:
            print("Error: sin terminal interactiva; indique la placa como argumento.", file=sys.stderr)
            return 2
        eleccion = menu_interactivo(entrada)
        if eleccion is None:
            print("Saliendo sin consultar.")
            return 0
        modo_txt, args.placa = eleccion
        args.headless = modo_txt == "headless"
        if not args.placa:
            print("Placa vacía: consulta cancelada.", file=sys.stderr)
            return 2

    if not args.placa:
        if args.headless or not interactivo:
            print("Error: indique la placa como argumento.", file=sys.stderr)
            return 2
        args.placa = entrada("Placa autorizada a consultar: ").strip()

    if args.headless:
        modo = ModoEjecucion.headless_(timeout_ms=args.timeout * 1000, url=args.url)
        callback = None
    else:
        modo = ModoEjecucion.visible(slow_mo=SLOW_MO_VISIBLE if args.slow_mo is None else max(0, args.slow_mo),
                                     timeout_ms=args.timeout * 1000, url=args.url, verbose=not args.quiet)
        callback = mostrar_y_esperar(entrada if args.keep_open and interactivo else None) if not args.quiet else None

    if args.reintentos is not None:
        modo = replace(modo, reintentos=max(0, args.reintentos))
    nivel = args.log_nivel or ("WARNING" if args.headless or args.quiet else None)
    if nivel or args.log_archivo:
        with registro.configurar(nivel or "INFO", args.log_archivo):
            resultado = consultar_simit(args.placa, modo=modo, al_mostrar_resultado=callback)
    else:  # visible: salida de desarrollo (DEBUG) por stderr
        resultado = consultar_simit(args.placa, modo=modo, al_mostrar_resultado=callback)
    print(a_json(resultado))
    if args.exportar:
        try:
            print(f"JSON exportado en {exportar(resultado, args.exportar, args.sobrescribir)}", file=sys.stderr)
        except OSError as exc:  # p. ej. el archivo ya existe: el resultado ya se mostró
            print(f"No se exportó el JSON: {exc}", file=sys.stderr)
            return 3
    return 0 if resultado["estado_consulta"] in EXITOSOS else 1


if __name__ == "__main__":
    sys.exit(main())
