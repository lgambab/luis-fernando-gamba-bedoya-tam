# Manual de usuario — WebSearch SIMIT

Para la persona que consulta una placa con la aplicación de escritorio o con la terminal. Solo consulte **placas autorizadas** y pocas veces: el programa usa el portal oficial del SIMIT como lo haría una persona.

## 1. Antes de empezar (una sola vez)
1. Windows con WSL2 y Ubuntu, y el proyecto en `C:\WebSearch_SIMIT`.
2. Entorno instalado: en Ubuntu, `bash /mnt/c/WebSearch_SIMIT/scripts/etapa0_setup.sh` (sin `sudo`; crea `.venv/` y descarga Chromium en `browsers/`). Si ya funciona, no lo repita.
3. Para la ventana: Tkinter (`sudo apt install python3-tk`, lo instala el usuario; requiere permisos de administrador).
4. Conexión a internet para consultar el SIMIT.

## 2. Abrir la aplicación
En una terminal de Ubuntu:
```bash
cd /mnt/c/WebSearch_SIMIT
source scripts/activar_entorno.sh
python gui.py
```
Para guardar también lo que se ve en la terminal (opcional; `logs/` no se sube a Git):
```bash
python gui.py 2>&1 | tee logs/gui_real_$(date +%Y%m%d_%H%M%S).log
```

## 3. La ventana
- **Franja de fuente:** verde `FUENTE: SIMIT REAL (portal oficial) — solo placas autorizadas`, o amarilla `MODO SIMULADO: página local de prueba — NO es el SIMIT`. Si es amarilla, los resultados **no** son del SIMIT.
- **Ingrese la placa del vehículo:** se escribe en mayúsculas automáticamente. **Enter** consulta.
- **Modo de ejecución:**
  - `Producción — navegador invisible` (predeterminado): no se abre ninguna ventana de Chromium.
  - `Desarrollo — navegador visible`: se ve Chromium trabajando. `Ralentización (ms)` (500 por defecto) hace más lenta cada acción para observarla. `Pausa de observación (s)` (3 por defecto) deja la página de resultados a la vista antes de que Chromium se cierre solo.
- **Consultar placa:** inicia la consulta; queda deshabilitado mientras dura.
- **Nueva consulta:** limpia la placa y los resultados.
- **Salir:** cierra la aplicación (si hay una consulta, espera a que Chromium se cierre).
- **Barra de progreso y línea de estado:** el último paso real informado.

## 4. Consultar
1. Escriba la placa (por ejemplo, `ABC123`; se aceptan minúsculas y espacios).
2. Elija el modo y pulse **Consultar placa** o Enter.
3. Espere: las consultas reales del 2026-11-29 tardaron entre 7,6 y 13,6 s, más la pausa de observación en desarrollo (ver `docs/INFORME_FINAL.md` §4).
4. Chromium se cierra solo (en producción, de inmediato; en desarrollo, tras la pausa). La ventana conserva los resultados y admite otra consulta.

## 5. Interpretar el resultado
| Lo que dice la ventana | Significado |
|---|---|
| "No se encontraron multas ni comparendos registrados." | el SIMIT mostró explícitamente que no hay registros |
| "Sin multas ni comparendos; hay acuerdos de pago." | no hay multas ni comparendos, pero sí acuerdos de pago |
| "Se encontraron N registro(s) de multas o comparendos." | tabla con tipo, número, código, descripción, fecha, estado, autoridad de tránsito, valor y saldo pendiente |
| "Resultado PARCIAL: …" | se extrajo una parte; puede haber más registros o faltar datos |
| "Consulta fallida — …" | la consulta **no** terminó. **Esto NO significa que el vehículo no tenga multas** |

La cabecera muestra si el origen es REAL o SIMULADO, la placa enmascarada (`ABC***`), la fecha y hora, la fuente y el estado. Una celda vacía significa que el sitio no mostró ese dato.

Fallos frecuentes:
| Mensaje | Qué hacer |
|---|---|
| "Placa no válida" | use solo letras y números, 4 a 20 caracteres |
| "El sitio pide verificación humana (CAPTCHA)." o "La validación de seguridad del sitio no terminó a tiempo" | deténgase; el programa no resuelve CAPTCHA. Intente más tarde o consulte a mano |

Si en modo desarrollo ve el aviso «¡Espera un momento! Estamos realizando algunas validaciones…», no haga nada: es la verificación automática del sitio y el programa espera a que termine (hasta 30 s).
| "El sitio restringió el acceso." | no insista; espere |
| "Tiempo de espera agotado." / "No se pudo cargar la página." | revise la conexión e intente más tarde, sin repetir en bucle |
| "Error interno del módulo." | guarde el registro de la terminal y repórtelo |

## 6. Usar la terminal en lugar de la ventana
```bash
python main.py                              # menú: [1] Desarrollo, [2] Producción, [0] Salir; luego pide la placa
python main.py --placa ABC123 --headless    # producción: imprime el JSON, sin ventana ni preguntas
python main.py --placa ABC123               # desarrollo: Chromium visible; Enter para cerrar
python main.py --placa ABC123 --headless --exportar resultado.json
```
La terminal imprime primero `Fuente: SIMIT REAL …` o `Fuente: SIMULADA …`. El JSON sale por la salida estándar. Códigos de salida: 0 satisfactoria, 1 fallida o placa inválida (**no** significa "sin multas"), 2 uso incorrecto, 3 no se pudo exportar, 130 Ctrl+C.

## 7. Comprobar el acceso al SIMIT sin consultar placas
```bash
python scripts/diagnostico_simit.py            # visible; abre la portada, no escribe ninguna placa
python scripts/diagnostico_simit.py --headless
```
Comprueba Tkinter, HTTP, formulario, ventana informativa y CAPTCHA, y guarda una captura en `logs/evidencia/`. `--espera N` fija los segundos de observación (25 por defecto). Durante la observación no haga consultas a mano: la captura las registraría.

## 8. Privacidad
- La placa aparece enmascarada en la ventana, en la terminal y en el JSON.
- No se guardan archivos salvo que usted lo pida (`--exportar`, `tee`, `--log-archivo`). Si lo hace, guárdelos en `logs/` o fuera del proyecto: pueden contener datos de consultas reales.
