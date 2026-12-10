# PlacaSIMIT

**Autores:**
- Luis Fernando Gamba Gamba
- Philip Santiago Adarmes Aldana
- Juan Fernando Montoya Ortiz

Sistema unificado para el proyecto de **Teoría de Aprendizaje de Máquinas (TAM)** que integra tres etapas en una sola aplicación web:

1. **Etapa 01 — Detección de Matrículas (OBB + PDI + OCR):** Localización de placa en vehículos y motocicletas, recorte orientado (OBB), procesamiento digital de imágenes (escala de grises, CLAHE y umbralización Otsu), reconocimiento OCR y validación de formato colombiano.
2. **Etapa 02 — Búsqueda Web SIMIT:** Automatización con Playwright sobre el portal del SIMIT (y simulador local incluido bajo contrato JSON v1.1) para consultar comparendos, multas y acuerdos de pago vigentes.
3. **Etapa 03 — Asistente Legal RAG sobre PDF:** Carga e indexación vectorial de documentos normativos en PDF (por ejemplo, Ley 769 de 2002 / Código Nacional de Tránsito) con respuestas restringidas estrictamente a las infracciones encontradas en el SIMIT y citas verificadas por página.

---

## Guía para ejecutar en `localhost`

### 1. Requisitos previos
- **Node.js 22.13 o superior** (requerido por `pdfjs-dist` y la ejecución del servidor).
- **Una clave de API de Gemini (`GEMINI_API_KEY`)** para el reconocimiento/OCR, consulta de códigos y generación de embeddings/respuestas RAG.

### 2. Instalar dependencias y navegador Playwright
En la raíz del proyecto, abre una terminal y ejecuta:

```bash
npm install
npx playwright install chromium
```

> **Nota para Linux:** Si el sistema solicita librerías del sistema para ejecutar Chromium sin interfaz gráfica, ejecuta:
> ```bash
> npx playwright install --with-deps chromium
> ```

### 3. Configurar variables de entorno
Crea un archivo `.env` en la raíz del proyecto (puedes usar `.env.example` como base) con el siguiente contenido:

```env
GEMINI_API_KEY="tu_api_key_aqui"
PORT=3000
APP_URL="http://localhost:3000"
```

### 4. Iniciar la aplicación en modo desarrollo
Ejecuta el siguiente comando para levantar el backend (Express + Playwright + Gemini) junto con el frontend (Vite) en un solo servidor:

```bash
npm run dev
```

Cuando la consola muestre:
`Servidor PlacaSIMIT escuchando en http://0.0.0.0:3000`

Abre en tu navegador:
- **`http://localhost:3000`**

### 5. Ejecutar en modo producción (opcional)
```bash
npm run build
NODE_ENV=production npm start
```

---

## Pruebas rápidas y solución de problemas

- **Simulador local de SIMIT (Etapa 02):** Si el portal público del SIMIT solicita verificación CAPTCHA, puedes cambiar a **Simulador local** y probar con las placas sintéticas `MULTI01`, `UNA0001`, `SINREG1`, `ACUERD1`, `PARCIA1` o `CAPTCHA1`.
- **Puerto 3000 ocupado:** Cambia `PORT=3001` y `APP_URL="http://localhost:3001"` en tu archivo `.env` y accede desde `http://localhost:3001`.
- **Subida de PDF en Etapa 03:** Se admiten archivos `.pdf` con texto seleccionable (si un PDF es únicamente una imagen escaneada sin capa OCR, el sistema lo indicará). También puedes usar el botón **Cargar Manual Ley 769 / SIMIT de ejemplo** para probar de inmediato.
