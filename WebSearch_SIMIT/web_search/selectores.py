"""Selectores del portal SIMIT verificados en la ETAPA 1 (docs/inspeccion_simit.md §4).

No añadir selectores sin evidencia de inspección.
"""
URL_SIMIT = "https://www.fcm.org.co/simit/#/home-public"
URL_BACKEND_CONSULTA = "estadocuenta/consulta"  # solo se observa la respuesta; nunca se llama directamente

MODAL_INFORMATIVO = "#modalInformation"
CERRAR_MODAL = "#modalInformation button.modal-info-close"
# Ventanas informativas ordinarias (Bootstrap): cualquier .modal visible que NO sea el CAPTCHA.
MODALES_INFORMATIVOS = ".modal.show:not(#whcModal)"
# Botones de cierre normales dentro del modal, en orden de preferencia (el primero verificado en ETAPA 1).
BOTONES_CIERRE_MODAL = ("button.modal-info-close", "button.close", "button[data-dismiss='modal']")
FORMULARIO = "#formGetEstadoCuenta"
CAMPO_BUSQUEDA = "#txtBusqueda"
BOTON_CONSULTAR = "#consultar"              # portada (#/home-public)
BOTON_CONSULTAR_RESULTADOS = "#btnNumDocPlaca"  # página de resultados (#/estado-cuenta)
RUTA_RESULTADOS = "#/estado-cuenta"
MENSAJE_ERROR_CAMPO = "#messageErrorTxtBusqueda"
TEXTO_SIN_REGISTROS = "No tienes comparendos ni multas registradas en Simit"
MODAL_CAPTCHA = "#whcModal"  # WeHateCaptcha (prueba de trabajo). Ver CONTROLES_CAPTCHA.
# ETAPA 8 (falso positivo del 2026-11-29 14:09): en el sitio real, #whcModal es el aviso automático
# «¡Espera un momento! Estamos realizando algunas validaciones…» con una barra de progreso y SIN controles
# (DOM real de la ETAPA 1, logs/etapa1/). Solo pide intervención humana si muestra un control interactivo
# o si la validación del propio sitio no termina a tiempo.
CONTROLES_CAPTCHA = "input, select, textarea, button, iframe, a[href], canvas, [contenteditable]"

# --- Página de resultados (ETAPA 3) -------------------------------------------
# Fuente: plantilla oficial pública /simit/modulos/estado-cuenta/EstadoCuenta.html y
# EstadoCuentaControllerImpl.js (leídas el 2026-11-28 sin consultar placas). La estructura
# RENDERIZADA con multas reales aún no se ha observado (pendiente de consulta autorizada).
TABLA_MULTAS = "#multaTable"                      # comparendos y multas
FILAS_MULTAS = "#multaTable tbody tr.page-row"    # la paginación propia (>15 filas) solo oculta filas
TABLA_ACUERDOS = "#acuerdoPagoTable"
FILAS_ACUERDOS = "#acuerdoPagoTable tbody tr"
RESUMEN = "#resumenEstadoCuenta"                  # Comparendos / Multas / Acuerdos de pago / Total
LOADER = "#loader"                                # activo = clase "active"
# Celdas por atributo data-label (texto de la plantilla)
CELDA = {"tipo": "Tipo", "notificacion": "Notificación", "placa": "Placa", "secretaria": "Secretaría",
         "infraccion": "Infracción", "estado": "Estado", "valor": "Valor", "valor_pagar": "Valor a pagar"}
TEXTO_TIPO = {"Comparendo": "COMPARENDO", "Multa": "MULTA"}
# Compatibilidad con la ETAPA 2: tabla cuyas filas cuentan como infracciones.
TABLA_RESULTADOS: str | None = TABLA_MULTAS
