# TAM Lab · Laboratorio Integrado

Aplicación local para explorar modelos y experimentos de Teoría del
Aprendizaje de Máquina. Incluye un Scratchpad con simulaciones, reconocimiento
de dígitos MNIST del 0 al 99 con MLP y CNN, y CircuitAI para consultas sobre
circuitos y documentos PDF.

## Abrir la aplicación en localhost (Windows)

### 1. Instalar Node.js

Instala una versión de Node.js compatible con Vite 8. Después, abre una nueva
ventana de PowerShell y comprueba que Node y npm estén disponibles:

```powershell
node --version
npm --version
```

### 2. Abrir la carpeta del proyecto

En PowerShell, cambia a la carpeta que contiene este README:

```powershell
cd "D:\git\luis-fernando-gamba-bedoya-tam\Actividades\Local_host_modelos_modelos_TAM"
```

Si copiaste el proyecto a otra ubicación, usa esa ruta en el comando `cd`.

### 3. Instalar dependencias

Este paso solo es necesario la primera vez o cuando cambien las dependencias:

```powershell
npm install
```

### 4. Iniciar el servidor local

```powershell
npm run dev
```

Cuando aparezca el mensaje de que TAM Lab está escuchando en el puerto 3000,
abre esta dirección en el navegador:

**http://localhost:3000**

El comando inicia el backend y sirve la interfaz web; no hace falta ejecutar
otro servidor de frontend en una segunda terminal. Para detenerlo, vuelve a
PowerShell y presiona `Ctrl+C`.

### Cambiar el puerto

Si el puerto 3000 ya está ocupado, detén el proceso y ejecuta:

```powershell
$env:PORT = "3001"
npm run dev
```

En ese caso abre **http://localhost:3001**. La variable solo se aplica a la
ventana actual de PowerShell.

## CircuitAI (opcional)

Las secciones **Inicio**, **Scratchpad** y **MNIST** funcionan sin una clave
de Gemini. CircuitAI sí la requiere. Configúrala en la misma ventana de
PowerShell antes de iniciar la aplicación:

```powershell
$env:GEMINI_API_KEY = "tu-clave-de-gemini"
npm run dev
```

No escribas la clave en el código ni la subas a GitHub. Al cerrar PowerShell,
la variable de entorno de esa sesión deja de estar disponible.

## Compilar la interfaz

Para comprobar que el frontend se puede compilar:

```powershell
npm run lint
npm run build
```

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
