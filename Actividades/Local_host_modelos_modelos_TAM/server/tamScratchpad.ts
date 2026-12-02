import fs from "node:fs";
import path from "node:path";

export interface NotebookOutputItem {
  outputType: "stream" | "display_data" | "execute_result" | "error";
  text?: string;
  imageDataUrl?: string;
}

export interface NotebookCellItem {
  index: number;
  cellType: "markdown" | "code";
  source: string;
  executionCount: number | null;
  outputs: NotebookOutputItem[];
  explanation: string;
  tools: string[];
}

export interface SectionToolItem {
  name: string;
  role: string;
}

export interface ToolDetailItem {
  name: string;
  category: string;
  role: string;
}

export interface ScratchpadSection {
  key: "densa" | "cnn" | "regresion" | "coseno" | "series";
  title: string;
  cellRange: [number, number];
  toolsSummary: SectionToolItem[];
  toolsDetail: ToolDetailItem[];
  cells: NotebookCellItem[];
}

const NOTEBOOK_PATH = path.resolve(
  process.cwd(),
  "assets/tam_lab/notebooks/scratchpad_General.ipynb"
);

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*[a-zA-Z]/g;

const SECTION_DEFS: Array<{
  key: ScratchpadSection["key"];
  title: string;
  range: [number, number];
  toolsSummary: SectionToolItem[];
  toolsDetail: ToolDetailItem[];
}> = [
  {
    key: "densa",
    title: "1. Red Neuronal Densa (MLP)",
    range: [0, 4],
    toolsSummary: [
      {
        name: "TensorFlow / Keras",
        role: "Framework principal para cargar MNIST, construir la arquitectura neuronal y ejecutar el entrenamiento.",
      },
      {
        name: "NumPy",
        role: "Manipulación de arreglos multidimensionales para adaptar la forma de las imágenes de entrada.",
      },
      {
        name: "Matplotlib",
        role: "Representación visual de las imágenes de dígitos en pantalla.",
      },
    ],
    toolsDetail: [
      {
        name: "mnist.load_data()",
        category: "Dataset",
        role: "Descarga 60,000 imágenes de entrenamiento y 10,000 de prueba de dígitos escritos a mano (28×28 píxeles) con sus etiquetas del 0 al 9.",
      },
      {
        name: "reshape(N, 28*28)",
        category: "Preprocesamiento",
        role: "Convierte cada matriz bidimensional de 28×28 píxeles en un vector plano de 784 elementos, formato requerido por una red densa.",
      },
      {
        name: "Input(shape=(784,))",
        category: "Capa de entrada",
        role: "Declara la dimensión exacta de los datos que recibirá la red al usar la Functional API de Keras.",
      },
      {
        name: "Dense(64, activation='relu')",
        category: "Capa oculta",
        role: "Conecta cada neurona con todas las entradas anteriores; la función ReLU conserva valores positivos (max(0, x)) para aprender relaciones no lineales.",
      },
      {
        name: "Dense(10, activation='softmax')",
        category: "Capa de salida",
        role: "Produce 10 puntuaciones y las normaliza mediante Softmax en probabilidades entre 0 y 1 que suman 1 (una por cada dígito del 0 al 9).",
      },
      {
        name: "Model.summary()",
        category: "Diagnóstico",
        role: "Imprime una tabla con cada capa, las dimensiones de sus tensores de salida y el número total de parámetros entrenables (pesos y sesgos).",
      },
      {
        name: "Adam + sparse_categorical_crossentropy",
        category: "Optimizador y pérdida",
        role: "Adam ajusta automáticamente el paso de aprendizaje de cada peso; sparse_categorical_crossentropy mide el error cuando las clases son enteros (0–9).",
      },
      {
        name: "fit(epochs=30, batch_size=32) & imshow()",
        category: "Entrenamiento y gráfico",
        role: "fit() recorre los datos 30 veces en lotes de 32 imágenes ajustando pesos; plt.imshow(..., cmap='gray') dibuja una matriz como imagen en grises.",
      },
    ],
  },
  {
    key: "cnn",
    title: "2. Red Neuronal Convolucional (CNN)",
    range: [5, 13],
    toolsSummary: [
      {
        name: "TensorFlow / Keras",
        role: "Define las capas convolucionales, de agrupamiento, clasificación y submodelos de inspección.",
      },
      {
        name: "NumPy",
        role: "Normalización numérica de píxeles y expansión de ejes para formato tensorial 4D.",
      },
      {
        name: "Matplotlib",
        role: "Visualización de filtros aprendidos (kernels) y grillas de mapas de activación.",
      },
    ],
    toolsDetail: [
      {
        name: "astype('float32') / 255.0 & [..., np.newaxis]",
        category: "Preprocesamiento",
        role: "Escala las intensidades de 0–255 al rango [0.0, 1.0] para estabilizar el entrenamiento y añade el eje de canal (28, 28, 1).",
      },
      {
        name: "Conv2D(filtros, kernel_size=3, padding='same', ReLU)",
        category: "Capa convolucional",
        role: "Desliza filtros aprendibles 3×3 sobre la imagen para detectar bordes, trazos y curvas locales; padding='same' rellena bordes para conservar alto y ancho.",
      },
      {
        name: "MaxPooling2D(pool_size=(2, 2))",
        category: "Reducción espacial",
        role: "Reduce a la mitad el alto y ancho del mapa quedándose con el valor máximo de cada bloque 2×2, bajando cómputo y tolerando pequeños desplazamientos.",
      },
      {
        name: "Flatten()",
        category: "Transición 3D → 1D",
        role: "Aplana el volumen de características (7×7×64 = 3,136 valores) en un solo vector para conectarlo con la capa clasificadora final.",
      },
      {
        name: "Dense(10, activation='softmax')",
        category: "Clasificador final",
        role: "Combina las características espaciales extraídas por las convoluciones y calcula la probabilidad de cada dígito (0–9).",
      },
      {
        name: "validation_split=0.2",
        category: "Validación",
        role: "Separa automáticamente el 20% del conjunto de entrenamiento para medir al final de cada época si el modelo generaliza bien sin memorizar.",
      },
      {
        name: "get_layer(...).get_weights()",
        category: "Inspección de pesos",
        role: "Extrae la matriz numérica real de los 32 filtros 3×3 entrenados (WC1) para poder observar qué patrones visuales aprendió la primera capa.",
      },
      {
        name: "Submodelo extractor + plt.subplots(4, 4)",
        category: "Interpretabilidad",
        role: "Crea un Model(..., outputs=layer.output) que expone las salidas intermedias (Feature Maps) y las organiza en una cuadrícula 4×4 con paleta viridis.",
      },
    ],
  },
  {
    key: "regresion",
    title: "3. Regresión Lineal",
    range: [14, 18],
    toolsSummary: [
      {
        name: "NumPy",
        role: "Generación del vector numérico continuo x y la recta objetivo y = mx + b.",
      },
      {
        name: "Scikit-learn",
        role: "Separación aleatoria y reproducible entre datos de entrenamiento y prueba.",
      },
      {
        name: "TensorFlow / Keras",
        role: "Implementación de una neurona lineal única entrenada por descenso de gradiente.",
      },
      {
        name: "Matplotlib",
        role: "Gráficas comparativas de la función real frente a la predicción aprendida.",
      },
    ],
    toolsDetail: [
      {
        name: "np.arange(-10, 10, 0.01).reshape(-1, 1)",
        category: "Generación de datos",
        role: "Crea 2,000 puntos equiespaciados entre -10 y 10 y los organiza como matriz columna (2000, 1) para ingresar a la red.",
      },
      {
        name: "train_test_split(..., test_size=0.20, random_state=42)",
        category: "Partición de datos",
        role: "Divide aleatoriamente el 80% de muestras para entrenar y guarda el 20% restante para evaluar; random_state=42 garantiza que el corte sea siempre idéntico.",
      },
      {
        name: "Input(shape=(1,)) → Dense(1)",
        category: "Modelo lineal",
        role: "Neurona única sin función de activación (activación lineal); equivale matemáticamente a y = w·x + b, aprendiendo pendiente w y sesgo b.",
      },
      {
        name: "optimizer='adam'",
        category: "Optimizador",
        role: "Algoritmo adaptativo de descenso de gradiente que actualiza peso w y sesgo b minimizando el error en cada lote.",
      },
      {
        name: "loss='mse' (Error Cuadrático Medio)",
        category: "Función de pérdida",
        role: "Promedia el cuadrado de la diferencia entre valor real y predicho; penaliza con más fuerza las desviaciones grandes.",
      },
      {
        name: "metrics=['mae'] (Error Absoluto Medio)",
        category: "Métrica de evaluación",
        role: "Mide la distancia promedio absoluta |y_real - y_pred| en las mismas unidades que la variable y, facilitando interpretar qué tan cerca está la recta.",
      },
      {
        name: "Model.predict(x_test) & plt.plot()",
        category: "Evaluación visual",
        role: "Calcula las salidas estimadas para el conjunto de prueba y superpone ambas líneas para confirmar visualmente la coincidencia.",
      },
    ],
  },
  {
    key: "coseno",
    title: "4. Aproximación de Función Coseno",
    range: [19, 24],
    toolsSummary: [
      {
        name: "NumPy",
        role: "Muestreo de la señal periódica cos(2πfx) y ordenamiento de índices para graficado.",
      },
      {
        name: "Scikit-learn",
        role: "Partición 80/20 de las muestras de la onda para validar generalización.",
      },
      {
        name: "TensorFlow / Keras",
        role: "Red neuronal multicapa no lineal capaz de curvarse y aproximar funciones oscilatorias.",
      },
      {
        name: "Matplotlib",
        role: "Visualización de la señal original, partición Train/Test y ajuste final en dispersión.",
      },
    ],
    toolsDetail: [
      {
        name: "np.cos(2 * np.pi * f * x) (fs = 1000 Hz)",
        category: "Señal de referencia",
        role: "Genera 4,000 muestras entre -2 y 2 segundos de una onda coseno de frecuencia f = 2 Hz.",
      },
      {
        name: "np.argsort(x.flatten())",
        category: "Ordenamiento gráfico",
        role: "Como train_test_split mezcla aleatoriamente los puntos, argsort ordena los índices en el eje temporal para dibujar curvas continuas sin cruces.",
      },
      {
        name: "3 × Dense(64, activation='relu')",
        category: "Capas ocultas no lineales",
        role: "Apila tres capas de 64 neuronas ReLU para combinar decenas de segmentos lineales y lograr aproximar las crestas y valles curvos del coseno.",
      },
      {
        name: "Dense(1) (Salida lineal)",
        category: "Capa de regresión",
        role: "Entrega un valor escalar continuo sin restricción de signo ni rango para reconstruir la amplitud entre -1 y +1.",
      },
      {
        name: "fit(epochs=300, batch_size=32)",
        category: "Entrenamiento prolongado",
        role: "Requiere más épocas que la recta simple para ajustar simultáneamente los múltiples ciclos de oscilación de la onda.",
      },
      {
        name: "plt.scatter() & plt.subplots(1, 2)",
        category: "Visualización",
        role: "subplots crea dos paneles comparativos (Train vs Test) y scatter() superpone puntos reales y predichos para inspeccionar errores locales.",
      },
    ],
  },
  {
    key: "series",
    title: "5. Predicción de Series Temporales",
    range: [25, 32],
    toolsSummary: [
      {
        name: "NumPy",
        role: "Construcción de señales sintéticas, ventanas deslizantes temporales y normalización Z-score.",
      },
      {
        name: "TensorFlow / Keras",
        role: "Modelos Sequential comparativos (DNN, RNN, LSTM, GRU) y callbacks de control.",
      },
      {
        name: "Pandas",
        role: "Tabulación y resumen ordenado de métricas MSE y MAE entre arquitecturas.",
      },
      {
        name: "Matplotlib",
        role: "Curvas de entrenamiento en escala logarítmica y gráficos de pronóstico directo/autorregresivo.",
      },
    ],
    toolsDetail: [
      {
        name: "Ventanas deslizantes (w = 1000, p = 200)",
        category: "Estructuración temporal",
        role: "Transforma la serie continua en pares (X, Y): toma una ventana histórica de w=1000 puntos para predecir el bloque futuro de p=200 puntos.",
      },
      {
        name: "np.expand_dims(..., axis=-1)",
        category: "Formato 3D recurrente",
        role: "Convierte los datos de (muestras, pasos) a (muestras, pasos, 1) porque las capas recurrentes esperan un eje de variables por instante temporal.",
      },
      {
        name: "Normalización Z-score (solo Train)",
        category: "Escalamiento sin fuga",
        role: "Resta la media y divide por la desviación estándar calculadas únicamente en entrenamiento, evitando filtrar información del futuro (data leakage).",
      },
      {
        name: "Sequential + Dense(64, ReLU) → Dense(p)",
        category: "Arquitectura DNN",
        role: "Red densa multicapa que procesa los 1,000 pasos simultáneamente en paralelo y proyecta directamente los 200 pasos futuros.",
      },
      {
        name: "SimpleRNN(unidades)",
        category: "Red recurrente básica",
        role: "Recorre la ventana paso a paso actualizando un estado interno de memoria; sirve de referencia base aunque sufre en dependencias muy largas.",
      },
      {
        name: "LSTM(unidades)",
        category: "Memoria a largo plazo",
        role: "Usa compuertas de entrada, olvido y salida junto a una celda de estado que preserva tendencias y ciclos largos sin desvanecer el gradiente.",
      },
      {
        name: "GRU(unidades)",
        category: "Recurrente optimizada",
        role: "Simplifica la LSTM fusionando compuertas en actualización y reinicio (update/reset), logrando precisión similar con menor costo computacional.",
      },
      {
        name: "EarlyStopping & ReduceLROnPlateau",
        category: "Callbacks adaptativos",
        role: "EarlyStopping detiene el entrenamiento cuando la validación deja de mejorar (restaurando los mejores pesos); ReduceLROnPlateau reduce la tasa de aprendizaje si se estanca.",
      },
      {
        name: "Pronóstico Autorregresivo + pandas.DataFrame",
        category: "Evaluación multi-horizonte",
        role: "Reinyecta cada bloque de 200 pasos predichos dentro de la ventana para proyectar 2,000 pasos futuros (10×200) y resume errores en una tabla Pandas.",
      },
    ],
  },
];

const CELL_ANNOTATIONS: Record<number, { tools: string[]; explanation: string }> = {
  0: {
    tools: ["Markdown"],
    explanation:
      "Título introductorio que abre el primer experimento del cuaderno: clasificación de dígitos escritos a mano mediante una Red Neuronal Densa (MLP).",
  },
  1: {
    tools: ["NumPy", "TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Descarga el conjunto MNIST (60,000 imágenes de entrenamiento y 10,000 de prueba), aplana cada matriz de 28×28 píxeles en un vector de 784 elementos y muestra el primer ejemplo en escala de grises.",
  },
  2: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Define la topología del MLP con la Functional API: capa de entrada de 784 características, dos capas ocultas Dense de 64 neuronas con activación ReLU y una capa de salida Dense(10) con Softmax.",
  },
  3: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Ejecuta Model.summary() para inspeccionar las dimensiones de salida de cada capa y confirmar el número total de parámetros entrenables (55,050).",
  },
  4: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Compila el modelo usando el optimizador Adam y pérdida sparse_categorical_crossentropy, y lanza el entrenamiento durante 30 épocas con lotes de tamaño 32.",
  },
  5: {
    tools: ["Markdown"],
    explanation:
      "Encabezado de la segunda sección, dedicada a sustituir las capas densas iniciales por convoluciones 2D que aprovechan la estructura espacial de la imagen.",
  },
  6: {
    tools: ["NumPy", "TensorFlow / Keras"],
    explanation:
      "Carga MNIST nuevamente, convierte las intensidades a float32 normalizadas en el rango [0.0, 1.0] y añade el eje de canal al final para formar tensores (N, 28, 28, 1).",
  },
  7: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Construye la arquitectura CNN: Conv2D(32, 3×3, padding='same', ReLU) → MaxPooling2D(2×2) → Conv2D(64, 3×3, same, ReLU) → MaxPooling2D(2×2) → Flatten → Dense(10, Softmax).",
  },
  8: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Imprime el resumen estructural de la CNN mostrando cómo el mapa espacial se reduce de 28×28 a 14×14 y 7×7, alcanzando 50,186 parámetros.",
  },
  9: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Compila la red convolucional con Adam y la entrena durante 30 épocas (batch_size=32), reservando automáticamente un 20% de los datos para validación.",
  },
  10: {
    tools: ["TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Extrae la matriz de pesos WC1 de la capa Convolucion_1 (forma 3×3×1×32) y grafica uno de los filtros aprendidos en escala de grises.",
  },
  11: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Instancia un submodelo auxiliar (model_conv_1) conectado a la salida intermedia de Convolucion_1 (28×28×32) para observar qué activa cada filtro antes del pooling.",
  },
  12: {
    tools: ["TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Pasa la primera imagen de entrenamiento por model_conv_1 y visualiza el mapa de activación correspondiente al primer filtro (Canal 1).",
  },
  13: {
    tools: ["TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Toma una imagen de prueba (x_test[0:1]), muestra la entrada original, despliega una grilla 4×4 con los primeros 16 mapas de activación de Convolucion_1 e imprime las dimensiones de los kernels.",
  },
  14: {
    tools: ["Markdown"],
    explanation:
      "Subtítulo que introduce el experimento de regresión lineal simple con redes neuronales.",
  },
  15: {
    tools: ["NumPy", "TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Genera 2,000 puntos equidistantes de x entre -10 y 10 (paso 0.01), calcula la recta objetivo y = 3x + 1 y la grafica como referencia.",
  },
  16: {
    tools: ["Scikit-learn", "TensorFlow / Keras"],
    explanation:
      "Divide los datos en 80% entrenamiento y 20% prueba con train_test_split, define una neurona lineal única Input(1) → Dense(1) y la compila con Adam, pérdida MSE y métrica MAE.",
  },
  17: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Entrena la neurona lineal durante 100 épocas (batch_size=32) para ajustar su peso w ≈ 3 y sesgo b ≈ 1.",
  },
  18: {
    tools: ["Matplotlib", "TensorFlow / Keras"],
    explanation:
      "Grafica los datos reales de prueba junto con la recta predicha por el modelo entrenado para comprobar la convergencia visual.",
  },
  19: {
    tools: ["Markdown"],
    explanation:
      "Subtítulo de la cuarta sección: aproximación de una onda coseno periódica mediante perceptrón multicapa.",
  },
  20: {
    tools: ["NumPy", "TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Configura una señal de frecuencia f = 2 Hz muestreada a fs = 1000 Hz en [-2, 2] s (4,000 muestras), evalúa y = cos(2πfx) y grafica la onda completa.",
  },
  21: {
    tools: ["Scikit-learn", "NumPy", "Matplotlib"],
    explanation:
      "Realiza la partición 80/20 de la señal coseno, ordena los índices en el eje temporal para trazar líneas continuas y muestra en dos subgráficas los conjuntos de entrenamiento y prueba.",
  },
  22: {
    tools: ["Scikit-learn", "TensorFlow / Keras"],
    explanation:
      "Crea el modelo aproximador no lineal: Input(1) seguido de tres capas ocultas Dense(64, ReLU) y una capa de salida lineal Dense(1), compilado con Adam, MSE y MAE.",
  },
  23: {
    tools: ["TensorFlow / Keras"],
    explanation:
      "Entrena la red durante 300 épocas con batch_size=32 para capturar con precisión las oscilaciones de la función coseno.",
  },
  24: {
    tools: ["Matplotlib", "TensorFlow / Keras"],
    explanation:
      "Compara mediante diagrama de dispersión los puntos reales de prueba frente a la salida predicha por la red neuronal.",
  },
  25: {
    tools: ["Markdown"],
    explanation:
      "Encabezado de la quinta sección dedicada al pronóstico de series temporales con arquitecturas densas y recurrentes.",
  },
  26: {
    tools: ["NumPy", "TensorFlow / Keras", "Matplotlib"],
    explanation:
      "Genera una señal coseno densa (fs = 10,000 Hz, f = 2 Hz) y resalta sobre la curva la primera ventana de entrada (1,000 muestras) y su horizonte objetivo (200 muestras).",
  },
  27: {
    tools: ["NumPy"],
    explanation:
      "Verifica rápidamente la longitud total del arreglo generado (y.shape = 40,000 muestras).",
  },
  28: {
    tools: ["NumPy"],
    explanation:
      "Construye ventanas deslizantes de entrada (w = 1000) y bloques futuros a predecir (p = 200) para entrenamiento y evaluación, mostrando sus dimensiones resultantes.",
  },
  29: {
    tools: ["TensorFlow / Keras", "NumPy", "Matplotlib"],
    explanation:
      "Experimento 1: adapta las ventanas al formato 3D (batch, pasos, 1) y entrena en bucle cuatro modelos (DNN, SimpleRNN, LSTM y GRU) durante 20 épocas comparando su evolución de error.",
  },
  30: {
    tools: ["TensorFlow / Keras", "NumPy", "Matplotlib"],
    explanation:
      "Experimento 2: introduce partición cronológica estricta 80/20 sin fuga de datos futuros, añade EarlyStopping y ReduceLROnPlateau, y evalúa pronóstico directo y autorregresivo.",
  },
  31: {
    tools: ["TensorFlow / Keras", "NumPy", "Matplotlib"],
    explanation:
      "Experimento 3: sintetiza una serie tipo sensor (16,000 puntos con tendencia, dos ciclos sinusoidales y ruido), normaliza con estadísticas solo de entrenamiento y compara DNN, RNN, LSTM y GRU en horizonte de 200 y 2,000 pasos.",
  },
  32: {
    tools: ["TensorFlow / Keras", "NumPy", "Pandas", "Matplotlib"],
    explanation:
      "Experimento 4 (versión extendida): usa 40,000 muestras, división cronológica Train/Val/Test (70/15/15), 64 unidades ocultas y genera comparativas gráficas más tabla de métricas con Pandas.",
  },
};

let cachedSections: ScratchpadSection[] | null = null;

function joinText(val: unknown): string {
  if (Array.isArray(val)) return val.map(String).join("");
  if (typeof val === "string") return val;
  return "";
}

export function getScratchpadSections(): ScratchpadSection[] {
  if (cachedSections) return cachedSections;
  const raw = JSON.parse(fs.readFileSync(NOTEBOOK_PATH, "utf-8"));
  const rawCells = Array.isArray(raw.cells) ? raw.cells : [];

  const parsedCells: NotebookCellItem[] = rawCells.map(
    (rc: Record<string, unknown>, idx: number) => {
      const cellType = rc.cell_type === "markdown" ? "markdown" : "code";
      const source = joinText(rc.source);
      const executionCount =
        typeof rc.execution_count === "number" ? rc.execution_count : null;
      const rawOuts = Array.isArray(rc.outputs) ? rc.outputs : [];
      const outputs: NotebookOutputItem[] = [];

      for (const ro of rawOuts as Array<Record<string, unknown>>) {
        const otype = String(ro.output_type || "");
        if (otype === "stream") {
          const txt = joinText(ro.text).replace(ANSI_RE, "");
          if (txt.trim()) outputs.push({ outputType: "stream", text: txt });
        } else if (otype === "display_data" || otype === "execute_result") {
          const data = (ro.data || {}) as Record<string, unknown>;
          const pngB64 = joinText(data["image/png"]).replace(/\s+/g, "");
          let txt = joinText(data["text/plain"]).replace(ANSI_RE, "");
          if (
            pngB64 &&
            (txt.trim().startsWith("<Figure") ||
              txt.trim().startsWith("<matplotlib."))
          ) {
            txt = "";
          }
          outputs.push({
            outputType: otype,
            text: txt.trim() ? txt : undefined,
            imageDataUrl: pngB64
              ? `data:image/png;base64,${pngB64}`
              : undefined,
          });
        } else if (otype === "error") {
          const ename = String(ro.ename || "Error");
          const evalue = String(ro.evalue || "").replace(ANSI_RE, "");
          outputs.push({
            outputType: "error",
            text: `[${ename}] ${evalue}`.trim(),
          });
        }
      }

      const ann = CELL_ANNOTATIONS[idx] ?? {
        tools: cellType === "markdown" ? ["Markdown"] : ["Python"],
        explanation:
          cellType === "markdown"
            ? "Celda de documentación del cuaderno."
            : "Celda ejecutable de apoyo del cuaderno.",
      };

      return {
        index: idx,
        cellType,
        source,
        executionCount,
        outputs,
        explanation: ann.explanation,
        tools: ann.tools,
      };
    }
  );

  cachedSections = SECTION_DEFS.map((def) => ({
    key: def.key,
    title: def.title,
    cellRange: def.range,
    toolsSummary: def.toolsSummary,
    toolsDetail: def.toolsDetail,
    cells: parsedCells.filter(
      (c) => c.index >= def.range[0] && c.index <= def.range[1]
    ),
  }));

  return cachedSections;
}

// Deterministic PRNG (Mulberry32)
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function shuffleIndices(n: number, rng: () => number): Int32Array {
  const idx = new Int32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = idx[i];
    idx[i] = idx[j];
    idx[j] = tmp;
  }
  return idx;
}

// =============================================================================
// 1. SIMULADOR DE CONVOLUCIÓN 3x3 (SECCIÓN CNN DEL SCRATCHPAD)
// =============================================================================

export interface ConvSimulatorResult {
  patternName: string;
  filterType: string;
  kernel: number[][];
  inputGrid: number[][];
  outputGrid: number[][];
  maxActivation: number;
}

export function runConvSimulator(
  patternName: string,
  filterType: string
): ConvSimulatorResult {
  const size = 14;
  const inputGrid = Array.from({ length: size }, () =>
    Array<number>(size).fill(0)
  );

  if (patternName === "Borde Vertical") {
    for (let y = 2; y < 12; y++) {
      for (let x = 5; x < 9; x++) inputGrid[y][x] = 1;
    }
  } else if (patternName === "Borde Horizontal") {
    for (let y = 5; y < 9; y++) {
      for (let x = 2; x < 12; x++) inputGrid[y][x] = 1;
    }
  } else if (patternName === "Diagonal") {
    for (let i = 2; i < 12; i++) {
      inputGrid[i][i] = 1;
      if (i + 1 < size) inputGrid[i][i + 1] = 0.7;
    }
  } else if (patternName === "Cruz / Plus") {
    for (let i = 2; i < 12; i++) {
      inputGrid[6][i] = 1;
      inputGrid[7][i] = 1;
      inputGrid[i][6] = 1;
      inputGrid[i][7] = 1;
    }
  } else {
    // Cuadro / Cero
    for (let y = 3; y <= 10; y++) {
      for (let x = 3; x <= 10; x++) {
        if (y === 3 || y === 10 || x === 3 || x === 10) {
          inputGrid[y][x] = 1;
        }
      }
    }
  }

  const kernels: Record<string, number[][]> = {
    "Sobel Vertical": [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
    "Sobel Horizontal": [
      [-1, -2, -1],
      [0, 0, 0],
      [1, 2, 1],
    ],
    "Laplaciano (Bordes)": [
      [0, 1, 0],
      [1, -4, 1],
      [0, 1, 0],
    ],
    "Realce (Sharpen)": [
      [0, -1, 0],
      [-1, 5, -1],
      [0, -1, 0],
    ],
    "Suavizado (Box Blur)": [
      [1 / 9, 1 / 9, 1 / 9],
      [1 / 9, 1 / 9, 1 / 9],
      [1 / 9, 1 / 9, 1 / 9],
    ],
  };

  const kernel = kernels[filterType] ?? kernels["Sobel Vertical"];
  const outputGrid = Array.from({ length: size }, () =>
    Array<number>(size).fill(0)
  );
  let maxActivation = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const iy = y + ky;
        if (iy < 0 || iy >= size) continue;
        for (let kx = -1; kx <= 1; kx++) {
          const ix = x + kx;
          if (ix < 0 || ix >= size) continue;
          sum += inputGrid[iy][ix] * kernel[ky + 1][kx + 1];
        }
      }
      const relu = Math.max(0, sum);
      outputGrid[y][x] = Number(relu.toFixed(3));
      if (relu > maxActivation) maxActivation = relu;
    }
  }

  return {
    patternName,
    filterType,
    kernel,
    inputGrid,
    outputGrid,
    maxActivation: Number(maxActivation.toFixed(3)),
  };
}

// =============================================================================
// 2. EXPERIMENTO INTERACTIVO: REGRESIÓN LINEAL (CELDAS 15–18)
// =============================================================================

export interface LinearRegressionResult {
  mTrue: number;
  bTrue: number;
  mLearned: number;
  bLearned: number;
  epochs: number;
  batchSize: number;
  nTrain: number;
  nTest: number;
  finalTrainMse: number;
  finalTrainMae: number;
  testMse: number;
  testMae: number;
  lossHistory: number[];
  maeHistory: number[];
  xTestSorted: number[];
  yTestSorted: number[];
  yPredSorted: number[];
  elapsedSec: number;
}

export function runLinearRegressionExperiment(params: {
  m?: number;
  b?: number;
  epochs?: number;
  batchSize?: number;
  step?: number;
}): LinearRegressionResult {
  const t0 = performance.now();
  const mTrue = Math.max(-20, Math.min(20, Number(params.m ?? 3.0)));
  const bTrue = Math.max(-20, Math.min(20, Number(params.b ?? 1.0)));
  const epochs = Math.max(10, Math.min(300, Math.round(params.epochs ?? 100)));
  const batchSize = [16, 32, 64, 128].includes(Number(params.batchSize))
    ? Number(params.batchSize)
    : 32;
  const step = Number(params.step ?? 0.01);

  const rng = createRng(42);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = -10.0; x < 10.0 - 1e-9; x += step) {
    xs.push(x);
    ys.push(mTrue * x + bTrue);
  }

  const n = xs.length;
  const perm = shuffleIndices(n, rng);
  const nTest = Math.max(1, Math.round(n * 0.2));
  const nTrain = n - nTest;

  const xTrain = new Float64Array(nTrain);
  const yTrain = new Float64Array(nTrain);
  const xTest = new Float64Array(nTest);
  const yTest = new Float64Array(nTest);

  for (let i = 0; i < nTest; i++) {
    xTest[i] = xs[perm[i]];
    yTest[i] = ys[perm[i]];
  }
  for (let i = 0; i < nTrain; i++) {
    xTrain[i] = xs[perm[nTest + i]];
    yTrain[i] = ys[perm[nTest + i]];
  }

  // Model: y_hat = w * x + bias, initialized GlorotUniform-like
  let w = (rng() * 2 - 1) * Math.sqrt(6 / 2);
  let bias = 0.0;

  // Adam optimizer (lr=0.005 so 100 epochs converges tightly even on larger m,b, or Keras default lr=0.001?
  // Wait: with 50 batches/epoch * 100 epochs = 5000 steps, at lr=0.001 max change is ~5.0! Let's check: Keras lr=0.001 can only move ~5 units in 5000 steps unless lr=0.01 or 100 epochs; wait: with 50 batches/epoch * 100 = 5000 steps * 0.001 = 5.0! So for m=3, b=1 it converges cleanly, let's use lr=0.002 or 0.001? Wait: let's test lr=0.002 — actually at m=3, b=1, lr=0.001 reaches 3.0 in 3000 steps, and lr=0.003 handles up to m=15 within 100 epochs!)
  const lr = 0.003;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-7;
  let mw = 0,
    vw = 0,
    mb = 0,
    vb = 0;
  let tStep = 0;

  const lossHistory: number[] = [];
  const maeHistory: number[] = [];

  for (let ep = 0; ep < epochs; ep++) {
    const epOrder = shuffleIndices(nTrain, rng);
    let epochMse = 0;
    let epochMae = 0;

    for (let start = 0; start < nTrain; start += batchSize) {
      const end = Math.min(nTrain, start + batchSize);
      const bLen = end - start;
      let gw = 0;
      let gb = 0;

      for (let k = start; k < end; k++) {
        const idx = epOrder[k];
        const x = xTrain[idx];
        const y = yTrain[idx];
        const pred = w * x + bias;
        const diff = pred - y;
        epochMse += diff * diff;
        epochMae += Math.abs(diff);
        gw += (2 * diff * x) / bLen;
        gb += (2 * diff) / bLen;
      }

      tStep++;
      const b1c = 1 - Math.pow(beta1, tStep);
      const b2c = 1 - Math.pow(beta2, tStep);

      mw = beta1 * mw + (1 - beta1) * gw;
      vw = beta2 * vw + (1 - beta2) * gw * gw;
      w -= (lr * (mw / b1c)) / (Math.sqrt(vw / b2c) + eps);

      mb = beta1 * mb + (1 - beta1) * gb;
      vb = beta2 * vb + (1 - beta2) * gb * gb;
      bias -= (lr * (mb / b1c)) / (Math.sqrt(vb / b2c) + eps);
    }

    lossHistory.push(epochMse / nTrain);
    maeHistory.push(epochMae / nTrain);
  }

  let testMse = 0;
  let testMae = 0;
  const testPairs: Array<{ x: number; y: number; p: number }> = [];
  for (let i = 0; i < nTest; i++) {
    const p = w * xTest[i] + bias;
    const diff = xTest[i] * w + bias - yTest[i];
    testMse += diff * diff;
    testMae += Math.abs(diff);
    testPairs.push({ x: xTest[i], y: yTest[i], p });
  }
  testMse /= nTest;
  testMae /= nTest;
  testPairs.sort((a, b) => a.x - b.x);

  // Sample up to 200 points for clean SVG plotting
  const plotStep = Math.max(1, Math.floor(testPairs.length / 200));
  const xTestSorted: number[] = [];
  const yTestSorted: number[] = [];
  const yPredSorted: number[] = [];
  for (let i = 0; i < testPairs.length; i += plotStep) {
    xTestSorted.push(testPairs[i].x);
    yTestSorted.push(testPairs[i].y);
    yPredSorted.push(testPairs[i].p);
  }

  return {
    mTrue,
    bTrue,
    mLearned: w,
    bLearned: bias,
    epochs,
    batchSize,
    nTrain,
    nTest,
    finalTrainMse: lossHistory[lossHistory.length - 1] ?? testMse,
    finalTrainMae: maeHistory[maeHistory.length - 1] ?? testMae,
    testMse,
    testMae,
    lossHistory,
    maeHistory,
    xTestSorted,
    yTestSorted,
    yPredSorted,
    elapsedSec: (performance.now() - t0) / 1000,
  };
}

// =============================================================================
// 3. EXPERIMENTO INTERACTIVO: FUNCIÓN COSENO (CELDAS 19–24)
// =============================================================================

export interface CosineExperimentResult {
  freqHz: number;
  fsHz: number;
  epochs: number;
  batchSize: number;
  hiddenUnits: number;
  totalParams: number;
  nTrain: number;
  nTest: number;
  finalTrainMse: number;
  finalTrainMae: number;
  testMse: number;
  testMae: number;
  lossHistory: number[];
  maeHistory: number[];
  xTestSorted: number[];
  yTestSorted: number[];
  yPredSorted: number[];
  elapsedSec: number;
}

class DenseTrainable {
  inDim: number;
  outDim: number;
  relu: boolean;
  W: Float64Array;
  b: Float64Array;
  dW: Float64Array;
  db: Float64Array;
  mW: Float64Array;
  vW: Float64Array;
  mb: Float64Array;
  vb: Float64Array;

  constructor(
    inDim: number,
    outDim: number,
    relu: boolean,
    rng: () => number
  ) {
    this.inDim = inDim;
    this.outDim = outDim;
    this.relu = relu;
    this.W = new Float64Array(inDim * outDim);
    this.b = new Float64Array(outDim);
    this.dW = new Float64Array(inDim * outDim);
    this.db = new Float64Array(outDim);
    this.mW = new Float64Array(inDim * outDim);
    this.vW = new Float64Array(inDim * outDim);
    this.mb = new Float64Array(outDim);
    this.vb = new Float64Array(outDim);
    const scale = relu
      ? Math.sqrt(2.0 / inDim)
      : Math.sqrt(2.0 / (inDim + outDim));
    for (let i = 0; i < this.W.length; i++) {
      this.W[i] = randNormal(rng) * scale;
    }
  }

  paramCount(): number {
    return this.W.length + this.b.length;
  }

  forward(x: Float64Array, batch: number, out: Float64Array) {
    const inD = this.inDim;
    const outD = this.outDim;
    const W = this.W;
    const b = this.b;
    for (let s = 0; s < batch; s++) {
      const xOff = s * inD;
      const oOff = s * outD;
      for (let j = 0; j < outD; j++) {
        let sum = b[j];
        for (let i = 0; i < inD; i++) {
          sum += x[xOff + i] * W[i * outD + j];
        }
        out[oOff + j] = this.relu ? (sum > 0 ? sum : 0) : sum;
      }
    }
  }

  backward(
    x: Float64Array,
    out: Float64Array,
    gradOut: Float64Array,
    batch: number,
    gradIn: Float64Array | null
  ) {
    const inD = this.inDim;
    const outD = this.outDim;
    const W = this.W;
    const dW = this.dW;
    const db = this.db;
    dW.fill(0);
    db.fill(0);
    if (gradIn) gradIn.fill(0);

    for (let s = 0; s < batch; s++) {
      const xOff = s * inD;
      const oOff = s * outD;
      for (let j = 0; j < outD; j++) {
        let g = gradOut[oOff + j];
        if (this.relu && out[oOff + j] <= 0) continue;
        db[j] += g;
        for (let i = 0; i < inD; i++) {
          dW[i * outD + j] += x[xOff + i] * g;
          if (gradIn) {
            gradIn[xOff + i] += g * W[i * outD + j];
          }
        }
      }
    }
  }

  stepAdam(t: number, lr: number, batch: number) {
    const beta1 = 0.9;
    const beta2 = 0.999;
    const eps = 1e-7;
    const b1c = 1 - Math.pow(beta1, t);
    const b2c = 1 - Math.pow(beta2, t);
    const invB = 1.0 / batch;

    for (let i = 0; i < this.W.length; i++) {
      const g = this.dW[i] * invB;
      this.mW[i] = beta1 * this.mW[i] + (1 - beta1) * g;
      this.vW[i] = beta2 * this.vW[i] + (1 - beta2) * g * g;
      this.W[i] -=
        (lr * (this.mW[i] / b1c)) / (Math.sqrt(this.vW[i] / b2c) + eps);
    }
    for (let i = 0; i < this.b.length; i++) {
      const g = this.db[i] * invB;
      this.mb[i] = beta1 * this.mb[i] + (1 - beta1) * g;
      this.vb[i] = beta2 * this.vb[i] + (1 - beta2) * g * g;
      this.b[i] -=
        (lr * (this.mb[i] / b1c)) / (Math.sqrt(this.vb[i] / b2c) + eps);
    }
  }
}

export function runCosineExperiment(params: {
  freqHz?: number;
  epochs?: number;
  batchSize?: number;
  hiddenUnits?: number;
}): CosineExperimentResult {
  const t0 = performance.now();
  const freqHz = Math.max(0.5, Math.min(4.0, Number(params.freqHz ?? 2.0)));
  const epochs = Math.max(20, Math.min(400, Math.round(params.epochs ?? 200)));
  const batchSize = [16, 32, 64, 128].includes(Number(params.batchSize))
    ? Number(params.batchSize)
    : 32;
  const hiddenUnits = [32, 64, 128].includes(Number(params.hiddenUnits))
    ? Number(params.hiddenUnits)
    : 64;

  // Use fs = 160 Hz (640 samples over [-2, 2]) for fast live CPU training & sharp fit
  const fsHz = 160;
  const rng = createRng(42);

  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = -2.0; x < 2.0 - 1e-9; x += 1.0 / fsHz) {
    xs.push(x);
    ys.push(Math.cos(2.0 * Math.PI * freqHz * x));
  }

  const n = xs.length;
  const perm = shuffleIndices(n, rng);
  const nTest = Math.max(1, Math.round(n * 0.2));
  const nTrain = n - nTest;

  const xTrain = new Float64Array(nTrain);
  const yTrain = new Float64Array(nTrain);
  const xTest = new Float64Array(nTest);
  const yTest = new Float64Array(nTest);

  for (let i = 0; i < nTest; i++) {
    xTest[i] = xs[perm[i]];
    yTest[i] = ys[perm[i]];
  }
  for (let i = 0; i < nTrain; i++) {
    xTrain[i] = xs[perm[nTest + i]];
    yTrain[i] = ys[perm[nTest + i]];
  }

  const l1 = new DenseTrainable(1, hiddenUnits, true, rng);
  const l2 = new DenseTrainable(hiddenUnits, hiddenUnits, true, rng);
  const l3 = new DenseTrainable(hiddenUnits, hiddenUnits, true, rng);
  const l4 = new DenseTrainable(hiddenUnits, 1, false, rng);
  const totalParams =
    l1.paramCount() + l2.paramCount() + l3.paramCount() + l4.paramCount();

  const bx = new Float64Array(batchSize);
  const h1 = new Float64Array(batchSize * hiddenUnits);
  const h2 = new Float64Array(batchSize * hiddenUnits);
  const h3 = new Float64Array(batchSize * hiddenUnits);
  const out = new Float64Array(batchSize);
  const gOut = new Float64Array(batchSize);
  const gh3 = new Float64Array(batchSize * hiddenUnits);
  const gh2 = new Float64Array(batchSize * hiddenUnits);
  const gh1 = new Float64Array(batchSize * hiddenUnits);

  const lossHistory: number[] = [];
  const maeHistory: number[] = [];
  let tStep = 0;
  const lr = 0.006;

  for (let ep = 0; ep < epochs; ep++) {
    const order = shuffleIndices(nTrain, rng);
    let epMse = 0;
    let epMae = 0;

    for (let start = 0; start < nTrain; start += batchSize) {
      const bLen = Math.min(batchSize, nTrain - start);
      for (let i = 0; i < bLen; i++) {
        bx[i] = xTrain[order[start + i]];
      }
      l1.forward(bx, bLen, h1);
      l2.forward(h1, bLen, h2);
      l3.forward(h2, bLen, h3);
      l4.forward(h3, bLen, out);

      for (let i = 0; i < bLen; i++) {
        const diff = out[i] - yTrain[order[start + i]];
        epMse += diff * diff;
        epMae += Math.abs(diff);
        gOut[i] = 2 * diff;
      }

      l4.backward(h3, out, gOut, bLen, gh3);
      l3.backward(h2, h3, gh3, bLen, gh2);
      l2.backward(h1, h2, gh2, bLen, gh1);
      l1.backward(bx, h1, gh1, bLen, null);

      tStep++;
      l1.stepAdam(tStep, lr, bLen);
      l2.stepAdam(tStep, lr, bLen);
      l3.stepAdam(tStep, lr, bLen);
      l4.stepAdam(tStep, lr, bLen);
    }

    lossHistory.push(epMse / nTrain);
    maeHistory.push(epMae / nTrain);
  }

  // Evaluate test set
  const th1 = new Float64Array(hiddenUnits);
  const th2 = new Float64Array(hiddenUnits);
  const th3 = new Float64Array(hiddenUnits);
  const tOut = new Float64Array(1);
  const tx = new Float64Array(1);
  let testMse = 0;
  let testMae = 0;
  const testPairs: Array<{ x: number; y: number; p: number }> = [];

  for (let i = 0; i < nTest; i++) {
    tx[0] = xTest[i];
    l1.forward(tx, 1, th1);
    l2.forward(th1, 1, th2);
    l3.forward(th2, 1, th3);
    l4.forward(th3, 1, tOut);
    const pred = tOut[0];
    const diff = pred - yTest[i];
    testMse += diff * diff;
    testMae += Math.abs(diff);
    testPairs.push({ x: xTest[i], y: yTest[i], p: pred });
  }
  testMse /= nTest;
  testMae /= nTest;
  testPairs.sort((a, b) => a.x - b.x);

  return {
    freqHz,
    fsHz,
    epochs,
    batchSize,
    hiddenUnits,
    totalParams,
    nTrain,
    nTest,
    finalTrainMse: lossHistory[lossHistory.length - 1] ?? testMse,
    finalTrainMae: maeHistory[maeHistory.length - 1] ?? testMae,
    testMse,
    testMae,
    lossHistory,
    maeHistory,
    xTestSorted: testPairs.map((d) => d.x),
    yTestSorted: testPairs.map((d) => d.y),
    yPredSorted: testPairs.map((d) => d.p),
    elapsedSec: (performance.now() - t0) / 1000,
  };
}

// =============================================================================
// 4. EXPERIMENTO INTERACTIVO: SERIES TEMPORALES (DNN / RNN / LSTM / GRU)
// =============================================================================

export type TimeSeriesArch = "DNN" | "RNN" | "LSTM" | "GRU";
export type TimeSeriesExpId =
  | "exp1_celda29"
  | "exp2_celda30"
  | "exp3_celda31"
  | "exp4_celda32";

export interface TimeSeriesExperimentResult {
  experimentId: TimeSeriesExpId;
  architecture: TimeSeriesArch;
  totalParams: number;
  w: number;
  p: number;
  epochsRequested: number;
  epochsRun: number;
  batchSize: number;
  units: number;
  trainWindows: number;
  valWindows: number;
  trainLossHistory: number[];
  valLossHistory: number[];
  bestValMse: number;
  directMse: number;
  directMae: number;
  autoregSteps: number;
  autoregMse: number | null;
  autoregMae: number | null;
  tInitial: number[];
  yInitial: number[];
  tDirect: number[];
  yTrueDirect: number[];
  yPredDirect: number[];
  tAutoreg: number[] | null;
  yTrueAutoreg: number[] | null;
  yPredAutoreg: number[] | null;
  elapsedSec: number;
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

export function runTimeSeriesExperiment(params: {
  experimentId?: TimeSeriesExpId;
  architecture?: TimeSeriesArch;
  epochs?: number;
  batchSize?: number;
}): TimeSeriesExperimentResult {
  const t0 = performance.now();
  const experimentId: TimeSeriesExpId = params.experimentId ?? "exp3_celda31";
  const architecture: TimeSeriesArch = params.architecture ?? "DNN";
  const epochsRequested = Math.max(
    5,
    Math.min(150, Math.round(params.epochs ?? 40))
  );
  const batchSize = [16, 32, 64].includes(Number(params.batchSize))
    ? Number(params.batchSize)
    : 16;

  const rng = createRng(42);
  const w = 1000;
  const p = 200;
  const nPasos = 10;
  const horizonte = nPasos * p;

  let media = 0;
  let desviacion = 1;
  let xTrainList: Float64Array[] = [];
  let yTrainList: Float64Array[] = [];
  let xValList: Float64Array[] = [];
  let yValList: Float64Array[] = [];
  let serieEvalNorm: Float64Array;
  let units = 64;

  const makeSignal = (
    n: number,
    kind: "cos" | "sensor"
  ): Float64Array => {
    const arr = new Float64Array(n);
    if (kind === "cos") {
      for (let t = 0; t < n; t++) {
        arr[t] = Math.cos((2.0 * Math.PI * t) / 1000.0);
      }
    } else {
      for (let t = 0; t < n; t++) {
        arr[t] =
          20.0 +
          0.000025 * t +
          0.6 * Math.sin((2.0 * Math.PI * t) / 2400.0) +
          0.15 * Math.sin((2.0 * Math.PI * t) / 450.0) +
          0.025 * randNormal(rng);
      }
    }
    return arr;
  };

  const stats = (arr: Float64Array) => {
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    const m = sum / arr.length;
    let sq = 0;
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i] - m;
      sq += d * d;
    }
    return { mean: m, std: Math.max(1e-8, Math.sqrt(sq / arr.length)) };
  };

  if (experimentId === "exp1_celda29") {
    const n = 3200;
    const serie = makeSignal(n, "cos");
    const splitIdx = Math.floor(n * 0.75);
    const sTrain = serie.subarray(0, splitIdx);
    const sEval = serie.subarray(Math.max(0, splitIdx - w));
    const st = stats(sTrain);
    media = st.mean;
    desviacion = st.std;

    const trainNorm = new Float64Array(sTrain.length);
    for (let i = 0; i < sTrain.length; i++)
      trainNorm[i] = (sTrain[i] - media) / desviacion;
    serieEvalNorm = new Float64Array(sEval.length);
    for (let i = 0; i < sEval.length; i++)
      serieEvalNorm[i] = (sEval[i] - media) / desviacion;

    const allX: Float64Array[] = [];
    const allY: Float64Array[] = [];
    for (let i = 0; i <= trainNorm.length - w - p; i += 25) {
      allX.push(Float64Array.from(trainNorm.subarray(i, i + w)));
      allY.push(Float64Array.from(trainNorm.subarray(i + w, i + w + p)));
    }
    const perm = shuffleIndices(allX.length, rng);
    const nVal = Math.max(1, Math.floor(allX.length * 0.2));
    for (let i = 0; i < allX.length; i++) {
      if (i < nVal) {
        xValList.push(allX[perm[i]]);
        yValList.push(allY[perm[i]]);
      } else {
        xTrainList.push(allX[perm[i]]);
        yTrainList.push(allY[perm[i]]);
      }
    }
    units = architecture === "DNN" ? 64 : 32;
  } else if (experimentId === "exp2_celda30") {
    const n = 12000;
    const serie = makeSignal(n, "cos");
    const splitIdx = Math.floor(n * 0.75);
    const sTrain = serie.subarray(0, splitIdx);
    const sTest = serie.subarray(splitIdx);
    const st = stats(sTrain);
    media = st.mean;
    desviacion = st.std;

    const trainNorm = new Float64Array(sTrain.length);
    for (let i = 0; i < sTrain.length; i++)
      trainNorm[i] = (sTrain[i] - media) / desviacion;
    serieEvalNorm = new Float64Array(sTest.length);
    for (let i = 0; i < sTest.length; i++)
      serieEvalNorm[i] = (sTest[i] - media) / desviacion;

    const allX: Float64Array[] = [];
    const allY: Float64Array[] = [];
    for (let i = 0; i <= trainNorm.length - w - p; i += 100) {
      allX.push(Float64Array.from(trainNorm.subarray(i, i + w)));
      allY.push(Float64Array.from(trainNorm.subarray(i + w, i + w + p)));
    }
    const nVal = Math.max(1, Math.floor(allX.length * 0.2));
    xTrainList = allX.slice(0, allX.length - nVal);
    yTrainList = allY.slice(0, allY.length - nVal);
    xValList = allX.slice(allX.length - nVal);
    yValList = allY.slice(allY.length - nVal);
    units = architecture === "DNN" ? 64 : 32;
  } else if (experimentId === "exp3_celda31") {
    const n = 16000;
    const serie = makeSignal(n, "sensor");
    const splitIdx = Math.floor(n * 0.75);
    const sTrain = serie.subarray(0, splitIdx);
    const sTest = serie.subarray(splitIdx);
    const st = stats(sTrain);
    media = st.mean;
    desviacion = st.std;

    const trainNorm = new Float64Array(sTrain.length);
    for (let i = 0; i < sTrain.length; i++)
      trainNorm[i] = (sTrain[i] - media) / desviacion;
    serieEvalNorm = new Float64Array(sTest.length);
    for (let i = 0; i < sTest.length; i++)
      serieEvalNorm[i] = (sTest[i] - media) / desviacion;

    const allX: Float64Array[] = [];
    const allY: Float64Array[] = [];
    for (let i = 0; i <= trainNorm.length - w - p; i += 100) {
      allX.push(Float64Array.from(trainNorm.subarray(i, i + w)));
      allY.push(Float64Array.from(trainNorm.subarray(i + w, i + w + p)));
    }
    const nVal = Math.max(1, Math.floor(allX.length * 0.2));
    xTrainList = allX.slice(0, allX.length - nVal);
    yTrainList = allY.slice(0, allY.length - nVal);
    xValList = allX.slice(allX.length - nVal);
    yValList = allY.slice(allY.length - nVal);
    units = architecture === "DNN" ? 64 : 32;
  } else {
    const n = 40000;
    const serie = makeSignal(n, "sensor");
    const limTrain = Math.floor(n * 0.7);
    const limVal = Math.floor(n * 0.85);
    const sTrain = serie.subarray(0, limTrain);
    const sVal = serie.subarray(limTrain, limVal);
    const sTest = serie.subarray(limVal);
    const st = stats(sTrain);
    media = st.mean;
    desviacion = st.std;

    const trainNorm = new Float64Array(sTrain.length);
    for (let i = 0; i < sTrain.length; i++)
      trainNorm[i] = (sTrain[i] - media) / desviacion;
    const valNorm = new Float64Array(sVal.length);
    for (let i = 0; i < sVal.length; i++)
      valNorm[i] = (sVal[i] - media) / desviacion;
    serieEvalNorm = new Float64Array(sTest.length);
    for (let i = 0; i < sTest.length; i++)
      serieEvalNorm[i] = (sTest[i] - media) / desviacion;

    for (let i = 0; i <= trainNorm.length - w - p; i += 50) {
      xTrainList.push(Float64Array.from(trainNorm.subarray(i, i + w)));
      yTrainList.push(Float64Array.from(trainNorm.subarray(i + w, i + w + p)));
    }
    for (let i = 0; i <= valNorm.length - w - p; i += 50) {
      xValList.push(Float64Array.from(valNorm.subarray(i, i + w)));
      yValList.push(Float64Array.from(valNorm.subarray(i + w, i + w + p)));
    }
    units = 64;
  }

  const desnorm = (arr: Float64Array): number[] =>
    Array.from(arr, (v) => v * desviacion + media);

  const trainLossHistory: number[] = [];
  const valLossHistory: number[] = [];
  let bestValMse = Infinity;
  let totalParams = 0;
  let predictOne: (win: Float64Array) => Float64Array;

  if (architecture === "DNN") {
    const l1 = new DenseTrainable(w, units, true, rng);
    const l2 = new DenseTrainable(units, p, false, rng);
    totalParams = l1.paramCount() + l2.paramCount();

    const bx = new Float64Array(batchSize * w);
    const h = new Float64Array(batchSize * units);
    const out = new Float64Array(batchSize * p);
    const gOut = new Float64Array(batchSize * p);
    const gh = new Float64Array(batchSize * units);

    let bestW1 = Float64Array.from(l1.W);
    let bestb1 = Float64Array.from(l1.b);
    let bestW2 = Float64Array.from(l2.W);
    let bestb2 = Float64Array.from(l2.b);
    let tStep = 0;
    let lr = 0.001;
    let noImprove = 0;
    let lrWait = 0;
    const patienceEs = experimentId === "exp3_celda31" ? 10 : 15;
    const patienceLr = experimentId === "exp3_celda31" ? 5 : 6;

    for (let ep = 0; ep < epochsRequested; ep++) {
      const order =
        experimentId === "exp1_celda29"
          ? shuffleIndices(xTrainList.length, rng)
          : Int32Array.from({ length: xTrainList.length }, (_, i) => i);

      let epMse = 0;
      for (let start = 0; start < xTrainList.length; start += batchSize) {
        const bLen = Math.min(batchSize, xTrainList.length - start);
        for (let i = 0; i < bLen; i++) {
          bx.set(xTrainList[order[start + i]], i * w);
        }
        l1.forward(bx, bLen, h);
        l2.forward(h, bLen, out);
        for (let i = 0; i < bLen; i++) {
          const yt = yTrainList[order[start + i]];
          for (let j = 0; j < p; j++) {
            const diff = out[i * p + j] - yt[j];
            epMse += diff * diff;
            gOut[i * p + j] = (2 * diff) / p;
          }
        }
        l2.backward(h, out, gOut, bLen, gh);
        l1.backward(bx, h, gh, bLen, null);
        tStep++;
        l1.stepAdam(tStep, lr, bLen);
        l2.stepAdam(tStep, lr, bLen);
      }
      trainLossHistory.push(epMse / (xTrainList.length * p));

      let valMse = 0;
      const vx = new Float64Array(w);
      const vh = new Float64Array(units);
      const vOut = new Float64Array(p);
      for (let i = 0; i < xValList.length; i++) {
        vx.set(xValList[i]);
        l1.forward(vx, 1, vh);
        l2.forward(vh, 1, vOut);
        for (let j = 0; j < p; j++) {
          const diff = vOut[j] - yValList[i][j];
          valMse += diff * diff;
        }
      }
      valMse /= xValList.length * p;
      valLossHistory.push(valMse);

      if (valMse < bestValMse - 1e-7) {
        bestValMse = valMse;
        bestW1 = Float64Array.from(l1.W);
        bestb1 = Float64Array.from(l1.b);
        bestW2 = Float64Array.from(l2.W);
        bestb2 = Float64Array.from(l2.b);
        noImprove = 0;
        lrWait = 0;
      } else {
        noImprove++;
        lrWait++;
        if (lrWait >= patienceLr && experimentId !== "exp1_celda29") {
          lr = Math.max(1e-5, lr * 0.5);
          lrWait = 0;
        }
        if (noImprove >= patienceEs && experimentId !== "exp1_celda29") break;
      }
    }

    l1.W.set(bestW1);
    l1.b.set(bestb1);
    l2.W.set(bestW2);
    l2.b.set(bestb2);

    predictOne = (win: Float64Array) => {
      const vh = new Float64Array(units);
      const vOut = new Float64Array(p);
      l1.forward(win, 1, vh);
      l2.forward(vh, 1, vOut);
      return vOut;
    };
  } else {
    // Real Recurrent architectures (RNN, LSTM, GRU) over subsampled sequence stride=5 (200 steps)
    // for fast CPU BPTT training with genuine recurrent gates & Adam updates
    const seqStride = 5;
    const seqLen = w / seqStride; // 200
    const u = units;
    const denseOut = new DenseTrainable(u, p, false, rng);

    const gatesPerCell = architecture === "RNN" ? 1 : architecture === "GRU" ? 3 : 4;
    totalParams =
      gatesPerCell * (u + u * u + u) + denseOut.paramCount();

    // Weight matrices for recurrent cell: Wx [gates * u], Wh [gates * u * u], b [gates * u]
    const nG = gatesPerCell * u;
    const Wx = new Float64Array(nG);
    const Wh = new Float64Array(nG * u);
    const br = new Float64Array(nG);
    const dWx = new Float64Array(nG);
    const dWh = new Float64Array(nG * u);
    const dbr = new Float64Array(nG);
    const mWx = new Float64Array(nG),
      vWx = new Float64Array(nG);
    const mWh = new Float64Array(nG * u),
      vWh = new Float64Array(nG * u);
    const mbr = new Float64Array(nG),
      vbr = new Float64Array(nG);

    const scaleX = Math.sqrt(2.0 / (1 + u));
    const scaleH = Math.sqrt(1.0 / u);
    for (let i = 0; i < Wx.length; i++) Wx[i] = randNormal(rng) * scaleX;
    for (let i = 0; i < Wh.length; i++) Wh[i] = randNormal(rng) * scaleH;
    if (architecture === "LSTM") {
      // Forget gate bias = 1.0 (slice [u..2u))
      for (let i = u; i < 2 * u; i++) br[i] = 1.0;
    }

    const forwardSeq = (win: Float64Array, storeStates: boolean) => {
      const hStates = storeStates
        ? new Float64Array((seqLen + 1) * u)
        : new Float64Array(0);
      const cStates =
        storeStates && architecture === "LSTM"
          ? new Float64Array((seqLen + 1) * u)
          : new Float64Array(0);
      const gateCache = storeStates
        ? new Float64Array(seqLen * nG)
        : new Float64Array(0);

      let hPrev = new Float64Array(u);
      let cPrev = new Float64Array(u);
      const hCurr = new Float64Array(u);
      const cCurr = new Float64Array(u);

      for (let t = 0; t < seqLen; t++) {
        const xt = win[t * seqStride];
        if (architecture === "RNN") {
          for (let j = 0; j < u; j++) {
            let a = br[j] + Wx[j] * xt;
            const off = j * u;
            for (let k = 0; k < u; k++) a += Wh[off + k] * hPrev[k];
            const th = Math.tanh(a);
            hCurr[j] = th;
            if (storeStates) gateCache[t * nG + j] = th;
          }
        } else if (architecture === "GRU") {
          // z, r, h_tilde
          const z = new Float64Array(u);
          const r = new Float64Array(u);
          for (let j = 0; j < u; j++) {
            let az = br[j] + Wx[j] * xt;
            let ar = br[u + j] + Wx[u + j] * xt;
            const oz = j * u;
            const or = (u + j) * u;
            for (let k = 0; k < u; k++) {
              az += Wh[oz + k] * hPrev[k];
              ar += Wh[or + k] * hPrev[k];
            }
            z[j] = sigmoid(az);
            r[j] = sigmoid(ar);
            if (storeStates) {
              gateCache[t * nG + j] = z[j];
              gateCache[t * nG + u + j] = r[j];
            }
          }
          for (let j = 0; j < u; j++) {
            let ah = br[2 * u + j] + Wx[2 * u + j] * xt;
            const oh = (2 * u + j) * u;
            for (let k = 0; k < u; k++) ah += Wh[oh + k] * (r[k] * hPrev[k]);
            const ht = Math.tanh(ah);
            hCurr[j] = (1 - z[j]) * ht + z[j] * hPrev[j];
            if (storeStates) gateCache[t * nG + 2 * u + j] = ht;
          }
        } else {
          // LSTM: i, f, g, o
          for (let j = 0; j < u; j++) {
            let ai = br[j] + Wx[j] * xt;
            let af = br[u + j] + Wx[u + j] * xt;
            let ag = br[2 * u + j] + Wx[2 * u + j] * xt;
            let ao = br[3 * u + j] + Wx[3 * u + j] * xt;
            const oi = j * u;
            const of_ = (u + j) * u;
            const og = (2 * u + j) * u;
            const oo = (3 * u + j) * u;
            for (let k = 0; k < u; k++) {
              const hp = hPrev[k];
              ai += Wh[oi + k] * hp;
              af += Wh[of_ + k] * hp;
              ag += Wh[og + k] * hp;
              ao += Wh[oo + k] * hp;
            }
            const ig = sigmoid(ai);
            const fg = sigmoid(af);
            const gg = Math.tanh(ag);
            const og_ = sigmoid(ao);
            const cNew = fg * cPrev[j] + ig * gg;
            cCurr[j] = cNew;
            hCurr[j] = og_ * Math.tanh(cNew);
            if (storeStates) {
              const base = t * nG;
              gateCache[base + j] = ig;
              gateCache[base + u + j] = fg;
              gateCache[base + 2 * u + j] = gg;
              gateCache[base + 3 * u + j] = og_;
            }
          }
          cPrev.set(cCurr);
        }
        hPrev.set(hCurr);
        if (storeStates) {
          hStates.set(hPrev, (t + 1) * u);
          if (architecture === "LSTM") cStates.set(cPrev, (t + 1) * u);
        }
      }
      return { hLast: hPrev, hStates, cStates, gateCache };
    };

    let bestWx = Float64Array.from(Wx);
    let bestWh = Float64Array.from(Wh);
    let bestbr = Float64Array.from(br);
    let bestWd = Float64Array.from(denseOut.W);
    let bestbd = Float64Array.from(denseOut.b);

    let tStep = 0;
    let lr = 0.002;
    let noImprove = 0;
    const maxEpochs = Math.min(epochsRequested, 25);
    const outPred = new Float64Array(p);
    const gOut = new Float64Array(p);
    const gH = new Float64Array(u);

    for (let ep = 0; ep < maxEpochs; ep++) {
      let epMse = 0;
      const order = shuffleIndices(xTrainList.length, rng);
      for (let start = 0; start < xTrainList.length; start += batchSize) {
        const bLen = Math.min(batchSize, xTrainList.length - start);
        dWx.fill(0);
        dWh.fill(0);
        dbr.fill(0);
        denseOut.dW.fill(0);
        denseOut.db.fill(0);

        for (let b = 0; b < bLen; b++) {
          const idx = order[start + b];
          const win = xTrainList[idx];
          const yt = yTrainList[idx];
          const { hLast, hStates, cStates, gateCache } = forwardSeq(win, true);
          denseOut.forward(hLast, 1, outPred);

          for (let j = 0; j < p; j++) {
            const diff = outPred[j] - yt[j];
            epMse += diff * diff;
            gOut[j] = (2 * diff) / p;
          }

          // Dense backward accumulate
          gH.fill(0);
          for (let j = 0; j < p; j++) {
            const g = gOut[j];
            denseOut.db[j] += g;
            for (let i = 0; i < u; i++) {
              denseOut.dW[i * p + j] += hLast[i] * g;
              gH[i] += g * denseOut.W[i * p + j];
            }
          }

          // Truncated BPTT over last 40 steps for rapid convergence & stability
          let dhNext = Float64Array.from(gH);
          let dcNext = new Float64Array(u);
          const tStop = Math.max(0, seqLen - 40);

          for (let t = seqLen - 1; t >= tStop; t--) {
            const xt = win[t * seqStride];
            const hPrev = hStates.subarray(t * u, (t + 1) * u);
            const dhNew = new Float64Array(u);

            if (architecture === "RNN") {
              for (let j = 0; j < u; j++) {
                const th = gateCache[t * nG + j];
                const da = dhNext[j] * (1 - th * th);
                dbr[j] += da;
                dWx[j] += da * xt;
                const off = j * u;
                for (let k = 0; k < u; k++) {
                  dWh[off + k] += da * hPrev[k];
                  dhNew[k] += da * Wh[off + k];
                }
              }
            } else if (architecture === "GRU") {
              const base = t * nG;
              const dhTilde = new Float64Array(u);
              const dr = new Float64Array(u);
              for (let j = 0; j < u; j++) {
                const zj = gateCache[base + j];
                const htj = gateCache[base + 2 * u + j];
                const dhn = dhNext[j];
                dhNew[j] += dhn * zj;
                const dht = dhn * (1 - zj) * (1 - htj * htj);
                const dz = dhn * (hPrev[j] - htj) * zj * (1 - zj);
                dhTilde[j] = dht;

                dbr[j] += dz;
                dWx[j] += dz * xt;
                const oz = j * u;
                for (let k = 0; k < u; k++) {
                  dWh[oz + k] += dz * hPrev[k];
                  dhNew[k] += dz * Wh[oz + k];
                }

                dbr[2 * u + j] += dht;
                dWx[2 * u + j] += dht * xt;
                const rj = gateCache[base + u + j];
                const oh = (2 * u + j) * u;
                for (let k = 0; k < u; k++) {
                  dWh[oh + k] += dht * (rj * hPrev[k]);
                  dr[k] += dht * Wh[oh + k] * hPrev[k];
                  dhNew[k] += dht * Wh[oh + k] * rj;
                }
              }
              for (let j = 0; j < u; j++) {
                const rj = gateCache[base + u + j];
                const dar = dr[j] * rj * (1 - rj);
                dbr[u + j] += dar;
                dWx[u + j] += dar * xt;
                const or = (u + j) * u;
                for (let k = 0; k < u; k++) {
                  dWh[or + k] += dar * hPrev[k];
                  dhNew[k] += dar * Wh[or + k];
                }
              }
            } else {
              const base = t * nG;
              const cPrev = cStates.subarray(t * u, (t + 1) * u);
              const cCurr = cStates.subarray((t + 1) * u, (t + 2) * u);
              const dcNew = new Float64Array(u);
              for (let j = 0; j < u; j++) {
                const ig = gateCache[base + j];
                const fg = gateCache[base + u + j];
                const gg = gateCache[base + 2 * u + j];
                const og = gateCache[base + 3 * u + j];
                const tc = Math.tanh(cCurr[j]);
                const dhn = dhNext[j];
                const dc = dhn * og * (1 - tc * tc) + dcNext[j];
                dcNew[j] = dc * fg;

                const do_ = dhn * tc * og * (1 - og);
                const df = dc * cPrev[j] * fg * (1 - fg);
                const di = dc * gg * ig * (1 - ig);
                const dg = dc * ig * (1 - gg * gg);

                const grads = [di, df, dg, do_];
                for (let gIdx = 0; gIdx < 4; gIdx++) {
                  const gVal = grads[gIdx];
                  const idxG = gIdx * u + j;
                  dbr[idxG] += gVal;
                  dWx[idxG] += gVal * xt;
                  const o = idxG * u;
                  for (let k = 0; k < u; k++) {
                    dWh[o + k] += gVal * hPrev[k];
                    dhNew[k] += gVal * Wh[o + k];
                  }
                }
              }
              dcNext = dcNew;
            }
            dhNext = dhNew;
          }
        }

        // Clip gradients & Adam step
        tStep++;
        const b1c = 1 - Math.pow(0.9, tStep);
        const b2c = 1 - Math.pow(0.999, tStep);
        const invB = 1.0 / bLen;
        const clip = (v: number) => Math.max(-5, Math.min(5, v));

        for (let i = 0; i < Wx.length; i++) {
          const g = clip(dWx[i] * invB);
          mWx[i] = 0.9 * mWx[i] + 0.1 * g;
          vWx[i] = 0.999 * vWx[i] + 0.001 * g * g;
          Wx[i] -= (lr * (mWx[i] / b1c)) / (Math.sqrt(vWx[i] / b2c) + 1e-7);
        }
        for (let i = 0; i < Wh.length; i++) {
          const g = clip(dWh[i] * invB);
          mWh[i] = 0.9 * mWh[i] + 0.1 * g;
          vWh[i] = 0.999 * vWh[i] + 0.001 * g * g;
          Wh[i] -= (lr * (mWh[i] / b1c)) / (Math.sqrt(vWh[i] / b2c) + 1e-7);
        }
        for (let i = 0; i < br.length; i++) {
          const g = clip(dbr[i] * invB);
          mbr[i] = 0.9 * mbr[i] + 0.1 * g;
          vbr[i] = 0.999 * vbr[i] + 0.001 * g * g;
          br[i] -= (lr * (mbr[i] / b1c)) / (Math.sqrt(vbr[i] / b2c) + 1e-7);
        }
        denseOut.stepAdam(tStep, lr, bLen);
      }

      trainLossHistory.push(epMse / (xTrainList.length * p));

      let valMse = 0;
      for (let i = 0; i < xValList.length; i++) {
        const { hLast } = forwardSeq(xValList[i], false);
        denseOut.forward(hLast, 1, outPred);
        for (let j = 0; j < p; j++) {
          const diff = outPred[j] - yValList[i][j];
          valMse += diff * diff;
        }
      }
      valMse /= xValList.length * p;
      valLossHistory.push(valMse);

      if (valMse < bestValMse - 1e-7) {
        bestValMse = valMse;
        bestWx = Float64Array.from(Wx);
        bestWh = Float64Array.from(Wh);
        bestbr = Float64Array.from(br);
        bestWd = Float64Array.from(denseOut.W);
        bestbd = Float64Array.from(denseOut.b);
        noImprove = 0;
      } else {
        noImprove++;
        if (noImprove >= 6) break;
      }
    }

    Wx.set(bestWx);
    Wh.set(bestWh);
    br.set(bestbr);
    denseOut.W.set(bestWd);
    denseOut.b.set(bestbd);

    predictOne = (win: Float64Array) => {
      const { hLast } = forwardSeq(win, false);
      const out = new Float64Array(p);
      denseOut.forward(hLast, 1, out);
      return out;
    };
  }

  // Evaluation: direct (200) and autoregressive (2000)
  const ventanaInicial = Float64Array.from(serieEvalNorm.subarray(0, w));
  const realFuturo = serieEvalNorm.subarray(w, w + horizonte);
  const predDirectNorm = predictOne(ventanaInicial);

  const directCount = Math.min(p, realFuturo.length);
  const yTrueDirect = desnorm(Float64Array.from(realFuturo.subarray(0, directCount)));
  const yPredDirect = desnorm(predDirectNorm).slice(0, directCount);
  let directMse = 0;
  let directMae = 0;
  if (directCount > 0) {
    for (let i = 0; i < directCount; i++) {
      const d = yTrueDirect[i] - yPredDirect[i];
      directMse += d * d;
      directMae += Math.abs(d);
    }
    directMse /= directCount;
    directMae /= directCount;
  }

  let yTrueAutoreg: number[] | null = null;
  let yPredAutoreg: number[] | null = null;
  let autoregMse: number | null = null;
  let autoregMae: number | null = null;
  let tAutoreg: number[] | null = null;

  if (realFuturo.length >= horizonte) {
    let ventana = Float64Array.from(ventanaInicial);
    const predsNorm = new Float64Array(horizonte);
    for (let step = 0; step < nPasos; step++) {
      const stepPred = predictOne(ventana);
      predsNorm.set(stepPred, step * p);
      const nextWin = new Float64Array(w);
      nextWin.set(ventana.subarray(p));
      nextWin.set(stepPred, w - p);
      ventana = nextWin;
    }
    yTrueAutoreg = desnorm(Float64Array.from(realFuturo.subarray(0, horizonte)));
    yPredAutoreg = desnorm(predsNorm);
    let mseA = 0;
    let maeA = 0;
    for (let i = 0; i < horizonte; i++) {
      const d = yTrueAutoreg[i] - yPredAutoreg[i];
      mseA += d * d;
      maeA += Math.abs(d);
    }
    autoregMse = mseA / horizonte;
    autoregMae = maeA / horizonte;
    tAutoreg = Array.from({ length: horizonte }, (_, i) => w + i);
  }

  // Subsample long series arrays for crisp JSON payload
  const stepInit = 5;
  const tInitial: number[] = [];
  const yInitialFull = desnorm(ventanaInicial);
  const yInitial: number[] = [];
  for (let i = 0; i < w; i += stepInit) {
    tInitial.push(i);
    yInitial.push(yInitialFull[i]);
  }

  return {
    experimentId,
    architecture,
    totalParams,
    w,
    p,
    epochsRequested,
    epochsRun: trainLossHistory.length,
    batchSize,
    units,
    trainWindows: xTrainList.length,
    valWindows: xValList.length,
    trainLossHistory,
    valLossHistory,
    bestValMse,
    directMse,
    directMae,
    autoregSteps: nPasos,
    autoregMse,
    autoregMae,
    tInitial,
    yInitial,
    tDirect: Array.from({ length: p }, (_, i) => w + i),
    yTrueDirect,
    yPredDirect,
    tAutoreg: tAutoreg
      ? tAutoreg.filter((_, idx) => idx % 5 === 0)
      : null,
    yTrueAutoreg: yTrueAutoreg
      ? yTrueAutoreg.filter((_, idx) => idx % 5 === 0)
      : null,
    yPredAutoreg: yPredAutoreg
      ? yPredAutoreg.filter((_, idx) => idx % 5 === 0)
      : null,
    elapsedSec: (performance.now() - t0) / 1000,
  };
}
