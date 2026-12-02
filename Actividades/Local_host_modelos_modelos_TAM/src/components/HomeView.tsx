import { BookOpen, Cpu, MessageSquareCode, ArrowRight } from "lucide-react";

export type MainSection = "Inicio" | "Scratchpad" | "MNIST" | "CircuitAI";

export function HomeView({
  onNavigate,
}: {
  onNavigate: (section: MainSection) => void;
}) {
  return (
    <div className="space-y-6">
      {/* Institutional Metadata Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Institución</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            Universidad Nacional de Colombia
          </p>
          <p className="text-xs text-slate-600">Sede Manizales</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">
            Programa Académico
          </p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            Ingeniería Electrónica
          </p>
          <p className="text-xs text-slate-600">
            Facultad de Ingeniería y Arquitectura
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Asignatura</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            Teoría del Aprendizaje de Máquina
          </p>
          <p className="text-xs text-slate-600">
            Laboratorio Integrado (TAM Lab)
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">
            Periodo Académico
          </p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">2026-II</p>
          <p className="text-xs text-slate-600">Plataforma Web Unificada</p>
        </div>
      </div>

      {/* 3 Module Cards */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Módulos Integrados
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    1. Scratchpad
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cuaderno Experimental de Redes Neuronales y Series de Tiempo
                  </p>
                </div>
              </div>
              <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Red Densa y CNN:</strong> Arquitecturas sobre MNIST (
                  <code className="text-xs bg-slate-100 px-1 rounded">
                    784 → 64 → 64 → 10
                  </code>{" "}
                  y{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">
                    Conv2D
                  </code>{" "}
                  con mapas de activación).
                </li>
                <li>
                  <strong>Regresión Lineal y Coseno:</strong> Aproximación en
                  vivo de <code className="text-xs">y = mx + b</code> y{" "}
                  <code className="text-xs">y = cos(2πfx)</code>.
                </li>
                <li>
                  <strong>Series Temporales:</strong> Comparación de{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">DNN</code>
                  ,{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">
                    SimpleRNN
                  </code>
                  ,{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">
                    LSTM
                  </code>{" "}
                  y{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">GRU</code>{" "}
                  en predicción directa y autorregresiva.
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Scratchpad")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 text-sm transition-colors cursor-pointer"
            >
              Abrir módulo Scratchpad
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    2. MNIST (0 al 99)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Visión por Computador e Inferencia con MLP y CNN
                  </p>
                </div>
              </div>
              <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Preprocesamiento Morfológico:</strong> Detección de
                  polaridad, filtro <em>Top-Hat</em>, umbral de Otsu y centro de
                  masa (28×28).
                </li>
                <li>
                  <strong>Segmentación Espacial:</strong> Aislamiento de 1 o 2
                  dígitos manuscritos y corte por proyección vertical.
                </li>
                <li>
                  <strong>Doble Motor e Interpretabilidad:</strong> Inferencia
                  con{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">
                    mnist_mlp.keras
                  </code>{" "}
                  y{" "}
                  <code className="text-xs bg-slate-100 px-1 rounded">
                    mnist_cnn.keras
                  </code>
                  , <em>Feature Maps</em> y filtros 3×3.
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("MNIST")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 text-sm transition-colors cursor-pointer"
            >
              Abrir módulo MNIST
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                  <MessageSquareCode className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    3. CircuitAI
                  </h3>
                  <p className="text-xs text-slate-500">
                    Agente Conversacional Especializado y RAG Documental
                  </p>
                </div>
              </div>
              <ul className="text-sm text-slate-700 space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Circuitos y Dispositivos:</strong> Clasificación
                  temática (guardrail VALIDO/INVALIDO) y respuestas técnicas
                  sobre circuitos eléctricos y electrónicos.
                </li>
                <li>
                  <strong>Consulta Documental RAG:</strong> Extracción de texto
                  desde PDF e indexación semántica con embeddings vectoriales.
                </li>
                <li>
                  <strong>Recuperación Híbrida:</strong> Similitud coseno,
                  coincidencia léxica y expansión de fragmentos vecinos con citas
                  por página.
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("CircuitAI")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 px-4 text-sm transition-colors cursor-pointer"
            >
              Abrir módulo CircuitAI
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scientific Traceability Convention */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Convención de Trazabilidad Científica de Resultados
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
            <span className="inline-block rounded-md border border-blue-300 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              Resultado Original Scratchpad
            </span>
            <p className="text-xs text-slate-600 leading-relaxed">
              Código fuente, salidas de consola y gráficas PNG almacenadas
              directamente en las celdas del cuaderno{" "}
              <code>scratchpad_General.ipynb</code>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
            <span className="inline-block rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              Resultado Complementario task_MNIST
            </span>
            <p className="text-xs text-slate-600 leading-relaxed">
              Pesos preentrenados (<code>.keras</code>), métricas registradas en
              JSON y reportes de evaluación provenientes del proyecto{" "}
              <code>task_MNIST</code>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
            <span className="inline-block rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              Nuevo Experimento Interactivo
            </span>
            <p className="text-xs text-slate-600 leading-relaxed">
              Resultados calculados bajo demanda por el usuario dentro de{" "}
              <strong>TAM Lab</strong> al ajustar parámetros y ejecutar
              simulaciones en vivo.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
