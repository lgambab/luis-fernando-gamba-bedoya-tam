# TAM Lab · Laboratorio Integrado

Aplicación local para explorar modelos y experimentos de Teoría del
Aprendizaje de Máquina. Incluye un Scratchpad con simulaciones, reconocimiento
de dígitos MNIST del 0 al 99 con MLP y CNN, y CircuitAI para consultas sobre
circuitos y documentos PDF.

## Requisitos

- Node.js compatible con Vite 8.
- Una clave de Gemini API solo para las funciones de CircuitAI.

## Instalación y ejecución

Desde esta carpeta:

```powershell
npm install
npm run dev
```

Abre `http://localhost:3000`. El comando inicia Express y sirve la interfaz de
Vite durante el desarrollo.

Para compilar la versión de producción y ejecutarla:

```powershell
npm run build
$env:NODE_ENV = "production"
npm start
```

El servidor utiliza el puerto `3000` de forma predeterminada. Se puede cambiar
con la variable de entorno `PORT`.

## Configurar CircuitAI

La clave `GEMINI_API_KEY` se lee únicamente en el backend. En PowerShell,
defínela en la sesión antes de iniciar la aplicación:

```powershell
$env:GEMINI_API_KEY = "tu-clave-de-gemini"
npm run dev
```

No publiques ni compartas la clave. Las funciones MNIST y Scratchpad no
requieren una clave de Gemini.

## Secciones

- **Inicio**: guía de navegación del laboratorio.
- **Scratchpad**: ejemplos interactivos de MLP, CNN, regresión lineal,
  aproximación de coseno y series temporales.
- **MNIST (0 al 99)**: compara los modelos MLP y CNN, inspecciona las
  probabilidades y los mapas de características convolucionales, y prueba
  imágenes propias o ejemplos incluidos.
- **CircuitAI**: asistente de circuitos y consulta de PDF con recuperación
  documental; requiere `GEMINI_API_KEY`.

## Comprobaciones

```powershell
npm run lint
npm run build
```

Los modelos MNIST exportados, las imágenes de prueba, el notebook y el reporte
experimental están en `assets/tam_lab/`.
