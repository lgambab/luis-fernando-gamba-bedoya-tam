# Arquitectura — WebSearch_SIMIT

Estado: describe el código presente en `C:\WebSearch_SIMIT` al cierre de la ETAPA 8. Los componentes marcados **FUTURO** no existen en este repositorio.

## 1. Contexto del sistema TAM

```mermaid
flowchart LR
    CAM[Cámara / imagen] --> OCR["OCR de placas<br/>(FUTURO, otro componente)"]
    OCR -- "placa: str o None" --> WS["WebSearch_SIMIT<br/>(este módulo, EXISTE)"]
    WS -- "dict JSON v1.1<br/>codigo_infraccion" --> RAG["RAG de normativa<br/>(FUTURO, otro componente)"]
    WS -- "Playwright + Chromium<br/>(consulta por la página)" --> SIMIT[(Portal oficial SIMIT<br/>fcm.org.co)]
    USR[Persona] -- "gui.py / main.py" --> WS
```

- El módulo **no** llama al servicio interno del SIMIT: usa la página pública como lo haría una persona.
- No hay IA en tiempo de ejecución dentro de WebSearch_SIMIT.

## 2. Componentes (existentes)

```mermaid
flowchart TB
    subgraph Presentacion["Capa de presentación"]
        GUI["gui.py<br/>Tkinter/ttk + hilo Trabajo"]
        CLI["main.py<br/>argparse, menú, JSON a stdout"]
        EX["examples/*.py<br/>consumidores sintéticos"]
    end
    subgraph Publica["Interfaz pública"]
        SIM["web_search/simit.py<br/>consultar_simit() → dict"]
        REP["web_search/repeticiones.py<br/>FiltroRepeticiones"]
    end
    subgraph Nucleo["Núcleo (interno)"]
        CON["web_search/consulta.py<br/>Playwright, modos, tiempos, estados"]
        VAL["web_search/validacion.py<br/>normalizar, validar, enmascarar"]
        EST["web_search/estado.py<br/>esperar_senal()"]
        EXT["web_search/extraccion.py<br/>leer_dom(), interpretar()"]
        STR["web_search/estructura.py<br/>contrato v1.1, validar, JSON"]
        SEL["web_search/selectores.py<br/>URL y selectores"]
        REG["web_search/registro.py<br/>logging, nivel OK"]
        PRE["web_search/presentacion.py<br/>texto legible"]
    end
    GUI --> SIM
    CLI --> SIM
    CLI --> PRE
    EX --> SIM
    EX --> REP
    REP --> SIM
    SIM --> CON
    SIM --> STR
    CON --> VAL
    CON --> EST
    CON --> EXT
    CON --> SEL
    CON --> REG
    EST --> SEL
    EXT --> SEL
    STR --> CON
```

| Componente | Responsabilidad | Depende de |
|---|---|---|
| `gui.py` | ventana, validación previa, hilo de consulta, presentación del `dict` | `simit`, `consulta.ModoEjecucion`, `estructura.estructurar`, `validacion`, `registro`, Tkinter |
| `main.py` | terminal: argumentos, menú `[1]/[2]/[0]`, JSON en stdout, códigos de salida | `simit`, `consulta`, `estructura`, `presentacion`, `registro` |
| `web_search/simit.py` | **interfaz pública**: una consulta → `dict` validado; nunca lanza excepciones | `consulta`, `estructura`, `registro` |
| `web_search/consulta.py` | navegación con Playwright, ventanas, CAPTCHA, tiempos, reintentos de carga, estados, cierre de recursos | Playwright, `validacion`, `estado`, `extraccion`, `selectores`, `registro` |
| `web_search/estado.py` | sondeo de la señal de resultado y estabilización | `selectores`, Playwright |
| `web_search/extraccion.py` | lectura del DOM y conversión pura (moneda, fecha, código) | `selectores` |
| `web_search/estructura.py` | contrato JSON v1.1: construir, validar, serializar, exportar | `consulta` (constantes), `selectores` |
| `web_search/repeticiones.py` | reutilizar el resultado de la misma placa y fuente dentro de una ventana | `validacion`, `selectores`, `simit` (función inyectable) |
| `web_search/registro.py` | logger `web_search`, `NullHandler`, nivel `OK` = 25 | biblioteca estándar |
| `web_search/selectores.py` | URL del SIMIT y todos los selectores CSS | — |
| `web_search/presentacion.py` | resumen legible para la terminal | — |
| `web_search/validacion.py` | validación de la placa sin Playwright | biblioteca estándar |

Ningún archivo de `web_search/` importa Tkinter (verificado por `test_e8_14`).

## 3. Flujo de datos

```mermaid
flowchart LR
    P["placa (str | None)"] --> V{"validar_entrada"}
    V -- inválida --> EI["ResultadoConsulta<br/>ENTRADA_INVALIDA"]
    V -- válida --> NAV["Chromium: goto URL<br/>cerrar ventana informativa<br/>fill + click"]
    NAV --> S{"esperar_senal"}
    S -- captcha --> RH[REQUIERE_INTERVENCION_HUMANA]
    S -- error del sitio --> ES[ERROR_SITIO]
    S -- sin registros --> SI[SIN_INFRACCIONES]
    S -- registros --> X["extraer → Extraccion"]
    X --> CI["CON_INFRACCIONES /<br/>SOLO_ACUERDOS_PAGO /<br/>EXTRACCION_PARCIAL"]
    S -- nada --> TA["TIEMPO_AGOTADO /<br/>RESULTADO_DESCONOCIDO"]
    EI & RH & ES & SI & CI & TA --> E["estructurar() + asegurar_valido()"]
    E --> D["dict v1.1<br/>(placa enmascarada)"]
    D --> OUT1["gui.py: tabla"]
    D --> OUT2["main.py: JSON stdout"]
    D --> OUT3["OCR/RAG: dict"]
```

## 4. Secuencia de una consulta desde la interfaz

```mermaid
sequenceDiagram
    actor U as Usuario
    participant G as gui.App (hilo principal)
    participant T as gui.Trabajo (hilo)
    participant S as simit.consultar_simit
    participant C as consulta.consultar_simit
    participant B as Chromium (Playwright)
    participant W as SIMIT
    U->>G: placa + Enter / «Consultar placa»
    G->>G: validar_entrada (sin navegador)
    G->>T: start() con ModoEjecucion
    T->>S: consultar(placa, modo, al_mostrar_resultado)
    S->>C: consultar_simit(placa, modo)
    C->>B: sync_playwright().start(), launch(headless?)
    B->>W: goto(URL_SIMIT)
    W-->>B: portada + #modalInformation
    C->>B: handler: clic en button.modal-info-close
    C->>B: fill #txtBusqueda, click #consultar
    C->>B: esperar_senal (sondeo 250 ms)
    W-->>B: #/estado-cuenta (mensaje o tabla)
    C->>B: extraer (si hay filas)
    C-->>T: al_mostrar_resultado (solo visible): pausa de observación
    C->>B: finally: page → context → browser → playwright
    C-->>S: ResultadoConsulta
    S-->>T: dict v1.1 validado
    T-->>G: queue.put(("resultado", dict))
    G->>G: after(100 ms) lee la cola y muestra la tabla
```

Durante la consulta los registros del logger `web_search` llegan a la ventana por `ColaHandler` (cola) y a la terminal por `TerminalHandler`.

## 5. Hilos y concurrencia (interfaz)
- Hilo principal: Tkinter (`mainloop`), nunca toca Playwright.
- Hilo `Trabajo` (`daemon=False`): crea y usa Playwright; solo escribe en una `queue.Queue`.
- La ventana lee la cola cada 100 ms con `after()`. Nunca hay dos consultas a la vez.
- Al cerrar la ventana durante una consulta, se activa el evento `cerrar_navegador` y se espera a que el hilo libere Chromium.
- `consulta._iniciar_playwright()` ignora SIGINT solo cuando corre en el hilo principal (terminal); en el hilo de la interfaz no toca señales.

## 6. Componentes existentes y futuros
| Componente | Estado |
|---|---|
| Consulta por la página del SIMIT, validación, estados, contrato v1.1, robustez | EXISTE |
| CLI `main.py` | EXISTE |
| Interfaz `gui.py` | EXISTE (ETAPA 8, sin confirmar en Git) |
| `FiltroRepeticiones` (lecturas repetidas del OCR) | EXISTE |
| Diagnóstico `scripts/diagnostico_simit.py` | EXISTE (ETAPA 8) |
| OCR de placas | FUTURO (otro componente del equipo) |
| RAG sobre normativa de tránsito | FUTURO (otro componente del equipo) |
| Persistencia de resultados, base de datos, servicio web | NO EXISTE y no está planeado en este módulo |
