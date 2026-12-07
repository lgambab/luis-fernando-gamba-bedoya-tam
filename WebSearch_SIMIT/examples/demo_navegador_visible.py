"""Demostración manual de la ETAPA 0 (no consulta el SIMIT).

Abre Chromium con ventana, rellena el formulario local sintético, pulsa el
botón, imprime el resultado y cierra el navegador.

Uso:
    source scripts/activar_entorno.sh
    python examples/demo_navegador_visible.py
"""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

PAGINA = (Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "formulario_prueba.html").as_uri()


def main() -> None:
    with sync_playwright() as p:
        navegador = p.chromium.launch(headless=False, slow_mo=400)
        try:
            pagina = navegador.new_page()
            pagina.goto(PAGINA)
            pagina.get_by_label("Texto de prueba").fill("demostracion etapa 0")
            pagina.get_by_role("button", name="Enviar").click()
            resultado = pagina.get_by_role("status")
            expect(resultado).to_have_attribute("data-estado", "listo")
            print("Resultado:", resultado.inner_text())
            pagina.wait_for_timeout(2000)  # pausa solo para observar la ventana
        finally:
            navegador.close()


if __name__ == "__main__":
    main()
