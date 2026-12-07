# Interfaz gráfica — WebSearch SIMIT (ETAPA 8)

`gui.py` es **solo una capa de presentación** (Tkinter/ttk) sobre `web_search.simit.consultar_simit()`. No duplica la lógica de consulta: los dos modos, la terminal (`main.py`) y otro programa (OCR) usan exactamente la misma función. Ningún archivo de `web_search/` importa Tkinter (test_e8_14).

## 1. Requisitos
- Entorno del proyecto activo: `source scripts/activar_entorno.sh`.
- **Tkinter** (`python3-tk` en Ubuntu, requiere `sudo`). Para comprobarlo: `python -c "import tkinter; print(tkinter.TkVersion)"`. `scripts/diagnostico_simit.py` también lo comprueba. Si falta, `gui.py` lo indica y termina con código 2; no instala nada.
- Entorno gráfico WSLg (ventana de la aplicación y, en modo desarrollo, la de Chromium).

## 2. Abrir la aplicación (Ubuntu WSL)
```bash
cd /mnt/c/WebSearch_SIMIT && source scripts/activar_entorno.sh
python gui.py                                                                                   # SIMIT REAL
python gui.py --url "file:///mnt/c/WebSearch_SIMIT/tests/fixtures/simit_simulado.html?modal=carga"   # SIMULADA
```
`--log-nivel DEBUG|INFO|WARNING|ERROR|CRITICAL` cambia el detalle de la terminal (INFO por defecto; el modo desarrollo usa DEBUG durante la consulta).

## 3. Ventana
| Elemento | Función |
|---|---|
| Título `WebSearch SIMIT — Proyecto TAM` y encabezado `Consulta vehicular SIMIT` | identificación |
| Franja de **fuente** | verde: `FUENTE: SIMIT REAL`; amarilla: `MODO SIMULADO: página local de prueba — NO es el SIMIT` |
| `Ingrese la placa del vehículo:` + campo | se convierte a mayúsculas al escribir; **Enter** consulta |
| Modo de ejecución | `Desarrollo — navegador visible` (ralentización en ms y pausa de observación, 3 s por defecto) o `Producción — navegador invisible` (predeterminado) |
| `Consultar placa` | se deshabilita mientras hay una consulta; nunca se lanzan dos |
| Barra de progreso y línea de estado | último paso real informado por el módulo |
| `Nueva consulta`, `Salir` | limpia el formulario; cierra (si hay consulta, espera a que se libere Chromium) |
| Resultados | titular, cabecera (REAL o SIMULADO, placa enmascarada, fecha y hora, fuente, estado) y tabla con desplazamiento |

## 4. Presentación de resultados (contrato v1.1)
| `estado_consulta` | Lo que se muestra |
|---|---|
| `SIN_INFRACCIONES` | "No se encontraron multas ni comparendos registrados." + placa, fecha y hora, fuente |
| `SOLO_ACUERDOS_PAGO` | sin multas ni comparendos, con el número de acuerdos de pago |
| `CON_INFRACCIONES` | cantidad de registros y tabla: tipo, número, código, descripción, fecha, estado, autoridad de tránsito, valor, saldo pendiente |
| `EXTRACCION_PARCIAL` | "Resultado PARCIAL" y los registros extraídos |
| cualquier otro | "Consulta fallida — …", causa, etapa y **"Esto NO significa que el vehículo no tenga multas"** |
Una celda vacía significa que el sitio no mostró ese dato: no se inventan valores.

## 5. Hilos y cierre
- La consulta corre en un hilo de trabajo (`Trabajo`); Playwright se crea y se usa **dentro** de ese hilo.
- El hilo solo escribe en una `queue.Queue`; la ventana la lee cada 100 ms con `after()` desde el hilo principal.
- Los tiempos máximos del módulo se conservan (60 s por fase, 150 s en total).
- Chromium se cierra **solo**: en desarrollo, tras la pausa de observación (3 s, configurable); en producción, inmediatamente. La ventana sigue mostrando los resultados y admite otra consulta. El cierre ocurre en el `finally` del módulo, también si hay error, y la terminal muestra `Cerrando el navegador…` y `[OK] Navegador cerrado`.
- Si se cierra la ventana durante una consulta, se libera el navegador y la aplicación se cierra cuando el hilo termina.

## 6. Registro en la terminal
Formato `[NIVEL] [segundos] etapa: mensaje`, con el nivel `OK` solo tras comprobar el paso. Ejemplo real de la página local (test_e8_06):
```
[INFO] Aplicación iniciada (página local SIMULADA)
[INFO] Validando placa
[INFO] [  0.0s] apertura: Iniciando Chromium (invisible, slow_mo 0 ms)
[INFO] [  0.9s] carga: Entrando a la página local de prueba (SIMULADA, no es el SIMIT)
[OK] [  1.0s] Página cargada (HTTP 200)
[INFO] [  1.0s] Verificando ventana informativa (se cierra automáticamente si aparece)
[INFO] [  1.0s] ventana informativa #modalInformation detectada; cerrando con 'button.modal-info-close'
[OK] [  1.0s] Formulario de placa disponible
[INFO] [  1.0s] escritura: Digitando placa MUL****
[INFO] [  1.1s] envio: Presionando botón de consulta
[INFO] [  1.1s] espera_resultado: Esperando resultados (registros, ausencia de registros, error o CAPTCHA)
[INFO] [  2.1s] Revisando multas y comparendos: señal 'registros'
[INFO] [  2.1s] extraccion: Extrayendo información: 3 fila(s) de multas y 0 de acuerdos
[INFO] Generando JSON (contrato v1.1)
[OK] Consulta completada: CON_INFRACCIONES (pagina_local_prueba)
[OK] Resultados presentados en la interfaz (CON_INFRACCIONES)
```
Con el SIMIT el paso de carga dice `Entrando al SIMIT (portal oficial)`. Si la consulta falla, la terminal muestra `fin: ESTADO (causa: …), etapa '…'` y `Consulta NO completada`. La placa aparece siempre enmascarada y no se escribe nada en disco.

## 7. Pruebas
`python -m pytest -q tests/test_gui.py` ejecuta 18 pruebas sintéticas. Se omiten si falta Tkinter o el entorno gráfico. Cubren:
- apertura, componentes y el indicador real o simulado;
- mayúsculas, placa inválida y campo vacío;
- selección de modos;
- consultas con infracciones (3 filas), sin infracciones y fallidas (CAPTCHA, resultado desconocido);
- que ningún estado fallido se muestre como "sin multas";
- actualización del estado y ventana sin congelarse (latido de 50 ms durante la consulta);
- que no haya consultas simultáneas (clic doble y Enter);
- cierre durante la consulta;
- modo desarrollo con cierre automático tras la pausa;
- que el módulo se pueda importar sin Tkinter.

## 8. Limitaciones
- Contra el **SIMIT real** se verificó solo el caso sin registros (placa autorizada): `SIN_INFRACCIONES` en desarrollo y producción, con cierre automático de Chromium (`logs/gui_real_20261129_121449.log`, `docs/INFORME_FINAL.md` §4). La tabla con multas reales no se ha visto. Las pruebas automáticas solo usan la página local y no se han ejecutado todavía en WSL.
- Si el sitio muestra un CAPTCHA con controles, o su validación automática no termina en 30 s, la consulta se detiene (`REQUIERE_INTERVENCION_HUMANA`) y no se intenta resolver. El aviso automático «¡Espera un momento!» ya no se confunde con un CAPTCHA (`docs/ERRORES_CORREGIDOS.md`).
