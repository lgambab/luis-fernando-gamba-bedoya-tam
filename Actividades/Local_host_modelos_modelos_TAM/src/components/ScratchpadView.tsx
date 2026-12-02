import { useEffect, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Cpu,
  Grid,
  Info,
  Play,
  TrendingUp,
  Wrench,
} from "lucide-react";
import { ProbabilityBars, SvgLineChart } from "./SvgChart";

interface NotebookOutputItem {
  outputType: "stream" | "display_data" | "execute_result" | "error";
  text?: string;
  imageDataUrl?: string;
}

interface NotebookCellItem {
  index: number;
  cellType: "markdown" | "code";
  source: string;
  executionCount: number | null;
  outputs: NotebookOutputItem[];
  explanation: string;
  tools: string[];
}

interface SectionToolItem {
  name: string;
  role: string;
}

interface ToolDetailItem {
  name: string;
  category: string;
  role: string;
}

type ScratchpadSectionKey = "densa" | "cnn" | "regresion" | "coseno" | "series";

interface ScratchpadSection {
  key: ScratchpadSectionKey;
  title: string;
  cellRange: [number, number];
  toolsSummary: SectionToolItem[];
  toolsDetail: ToolDetailItem[];
  cells: NotebookCellItem[];
}

interface SampleItem {
  id: string;
  name: string;
  category: string;
  url: string;
}

interface ConvSimulatorResult {
  patternName: string;
  filterType: string;
  kernel: number[][];
  inputGrid: number[][];
  outputGrid: number[][];
  maxActivation: number;
}

interface LinearRegressionResult {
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

interface CosineExperimentResult {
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

interface TimeSeriesExperimentResult {
  experimentId: string;
  architecture: "DNN" | "RNN" | "LSTM" | "GRU";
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

interface QuickMnistDigit {
  positionIndex: number;
  roleLabel: string;
  predictedDigit: number;
  confidence: number;
  probabilities: number[];
  mnist28x28DataUrl: string;
  conv1Maps?: string[];
  pool1Maps?: string[];
}

interface QuickMnistResult {
  recognizedNumber: number;
  jointConfidence: number;
  digits: QuickMnistDigit[];
}

function NotebookCellsDrawer({ section }: { section: ScratchpadSection }) {
  const [open, setOpen] = useState(true);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2">
          {open ? (
            <ChevronDown className="w-4 h-4 text-slate-600" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-600" />
          )}
          <span className="text-sm font-bold text-slate-900">
            Código original y guía comentada de casillas (Celdas{" "}
            {section.cellRange[0]}–{section.cellRange[1]})
          </span>
          <span className="rounded-md border border-blue-300 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
            Resultado Original Scratchpad
          </span>
        </div>
        <span className="text-xs text-slate-500">
          {section.cells.length} casillas
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-4">
          {/* Tools & Libraries Summary Section */}
          {(section.toolsSummary?.length > 0 ||
            section.toolsDetail?.length > 0) && (
            <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-indigo-900">
                <Wrench className="w-4 h-4 text-indigo-600" />
                <span>
                  Herramientas, capas y funciones usadas en {section.title}
                </span>
              </div>

              {section.toolsSummary && section.toolsSummary.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {section.toolsSummary.map((tool) => (
                    <div
                      key={tool.name}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1"
                    >
                      <span className="inline-block rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                        {tool.name}
                      </span>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {tool.role}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {section.toolsDetail && section.toolsDetail.length > 0 && (
                <div className="border-t border-indigo-100 pt-3 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">
                    ¿Qué hace cada capa, función o método específico?
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {section.toolsDetail.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <code className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-100">
                            {item.name}
                          </code>
                          <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                            {item.category}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {item.role}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Individual Annotated Cells */}
          {section.cells.map((cell) => (
            <div
              key={cell.index}
              className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-800 font-bold">
                    Casilla #{cell.index} (
                    {cell.cellType === "markdown" ? "Markdown" : "Código Python"})
                  </span>
                  {cell.tools?.map((t) => (
                    <span
                      key={t}
                      className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                {cell.executionCount !== null && (
                  <span className="font-mono">In [{cell.executionCount}]</span>
                )}
              </div>

              {/* Per-Cell Explanatory Comment */}
              {cell.explanation && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-950 leading-relaxed">
                    <span className="font-bold">¿Qué hace esta casilla? </span>
                    {cell.explanation}
                  </div>
                </div>
              )}

              {cell.cellType === "markdown" ? (
                <pre className="whitespace-pre-wrap text-xs text-slate-700 font-sans leading-relaxed">
                  {cell.source}
                </pre>
              ) : (
                <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100 font-mono leading-relaxed">
                  {cell.source}
                </pre>
              )}

              {cell.outputs.length > 0 && (
                <div className="space-y-2 pt-1">
                  {cell.outputs.map((out, oIdx) => (
                    <div key={oIdx} className="space-y-2">
                      {out.text && (
                        <pre className="max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-800 font-mono whitespace-pre-wrap">
                          {out.text}
                        </pre>
                      )}
                      {out.imageDataUrl && (
                        <div className="rounded-lg border border-slate-200 bg-white p-2 flex justify-center">
                          <img
                            src={out.imageDataUrl}
                            alt={`Salida gráfica casilla ${cell.index}`}
                            className="max-h-80 max-w-full object-contain"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MatrixGrid({
  title,
  grid,
  maxVal,
  accent,
}: {
  title: string;
  grid: number[][];
  maxVal: number;
  accent: "slate" | "blue";
}) {
  const denom = Math.max(0.001, maxVal);
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
      <p className="text-xs font-bold text-slate-800">{title}</p>
      <div
        className="grid gap-0.5"
        style={{
          gridTemplateColumns: `repeat(${grid[0]?.length ?? 14}, minmax(0, 1fr))`,
        }}
      >
        {grid.flatMap((row, y) =>
          row.map((val, x) => {
            const intensity = Math.max(0, Math.min(1, val / denom));
            const bg =
              accent === "blue"
                ? `rgba(37, 99, 235, ${intensity.toFixed(2)})`
                : `rgba(15, 23, 42, ${intensity.toFixed(2)})`;
            return (
              <div
                key={`${y}-${x}`}
                className="aspect-square rounded-[2px] border border-slate-100"
                style={{ backgroundColor: bg }}
                title={`(${x},${y}): ${val.toFixed(2)}`}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

export function ScratchpadView() {
  const [activeTab, setActiveTab] = useState<ScratchpadSectionKey>("densa");
  const [sections, setSections] = useState<ScratchpadSection[]>([]);
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // Quick MNIST verification state (tabs 1 & 2)
  const [quickSampleId, setQuickSampleId] = useState("");
  const [quickLoading, setQuickLoading] = useState(false);
  const [quickResult, setQuickResult] = useState<QuickMnistResult | null>(null);
  const [quickError, setQuickError] = useState("");

  // Tab 2: Conv 3x3 simulator
  const [patternName, setPatternName] = useState("Cruz / Plus");
  const [filterType, setFilterType] = useState("Sobel Vertical");
  const [convSim, setConvSim] = useState<ConvSimulatorResult | null>(null);

  // Tab 3: Linear Regression
  const [linM, setLinM] = useState(3.0);
  const [linB, setLinB] = useState(1.0);
  const [linEpochs, setLinEpochs] = useState(100);
  const [linBatch, setLinBatch] = useState(32);
  const [linLoading, setLinLoading] = useState(false);
  const [linResult, setLinResult] = useState<LinearRegressionResult | null>(
    null
  );

  // Tab 4: Cosine approximation
  const [cosFreq, setCosFreq] = useState(2.0);
  const [cosEpochs, setCosEpochs] = useState(200);
  const [cosBatch, setCosBatch] = useState(32);
  const [cosUnits, setCosUnits] = useState(64);
  const [cosLoading, setCosLoading] = useState(false);
  const [cosResult, setCosResult] = useState<CosineExperimentResult | null>(
    null
  );

  // Tab 5: Time Series
  const [tsExpId, setTsExpId] = useState("exp3_celda31");
  const [tsArch, setTsArch] = useState<"DNN" | "RNN" | "LSTM" | "GRU">("DNN");
  const [tsEpochs, setTsEpochs] = useState(40);
  const [tsBatch, setTsBatch] = useState(16);
  const [tsLoading, setTsLoading] = useState(false);
  const [tsResult, setTsResult] = useState<TimeSeriesExperimentResult | null>(
    null
  );

  const [expError, setExpError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [secRes, samRes, convRes] = await Promise.all([
          fetch("/api/scratchpad/sections"),
          fetch("/api/mnist/samples"),
          fetch("/api/scratchpad/conv-sim", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              patternName: "Cruz / Plus",
              filterType: "Sobel Vertical",
            }),
          }),
        ]);
        const secJson = (await secRes.json()) as {
          sections: ScratchpadSection[];
        };
        const samJson = (await samRes.json()) as { samples: SampleItem[] };
        const convJson = (await convRes.json()) as ConvSimulatorResult;
        if (!active) return;
        setSections(secJson.sections ?? []);
        const list = samJson.samples ?? [];
        setSamples(list);
        if (list.length > 0) {
          const single =
            list.find((s) => s.name === "single_digit_5.png") ?? list[0];
          setQuickSampleId(single.id);
        }
        setConvSim(convJson);
      } finally {
        if (active) setLoadingInit(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const runQuickMnist = async (model: "mlp" | "cnn") => {
    if (!quickSampleId) return;
    setQuickLoading(true);
    setQuickError("");
    try {
      const res = await fetch("/api/mnist/recognize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          sampleId: quickSampleId,
          includeFeatureMaps: model === "cnn",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en inferencia.");
      setQuickResult(data as QuickMnistResult);
    } catch (err) {
      setQuickError(
        err instanceof Error ? err.message : "Error ejecutando inferencia."
      );
    } finally {
      setQuickLoading(false);
    }
  };

  const runConv = async (nextPattern: string, nextFilter: string) => {
    setPatternName(nextPattern);
    setFilterType(nextFilter);
    const res = await fetch("/api/scratchpad/conv-sim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patternName: nextPattern,
        filterType: nextFilter,
      }),
    });
    if (res.ok) {
      setConvSim((await res.json()) as ConvSimulatorResult);
    }
  };

  const runLinear = async () => {
    setLinLoading(true);
    setExpError("");
    try {
      const res = await fetch("/api/scratchpad/linear-regression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          m: linM,
          b: linB,
          epochs: linEpochs,
          batchSize: linBatch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en regresión.");
      setLinResult(data as LinearRegressionResult);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : "Error en regresión.");
    } finally {
      setLinLoading(false);
    }
  };

  const runCosine = async () => {
    setCosLoading(true);
    setExpError("");
    try {
      const res = await fetch("/api/scratchpad/cosine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          freqHz: cosFreq,
          epochs: cosEpochs,
          batchSize: cosBatch,
          hiddenUnits: cosUnits,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en coseno.");
      setCosResult(data as CosineExperimentResult);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : "Error en coseno.");
    } finally {
      setCosLoading(false);
    }
  };

  const runTimeSeries = async () => {
    setTsLoading(true);
    setExpError("");
    try {
      const res = await fetch("/api/scratchpad/time-series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          experimentId: tsExpId,
          architecture: tsArch,
          epochs: tsEpochs,
          batchSize: tsBatch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en series temporales.");
      setTsResult(data as TimeSeriesExperimentResult);
    } catch (err) {
      setExpError(
        err instanceof Error ? err.message : "Error en series temporales."
      );
    } finally {
      setTsLoading(false);
    }
  };

  const currentSection = sections.find((s) => s.key === activeTab);

  const subtabs: Array<{ key: ScratchpadSectionKey; label: string }> = [
    { key: "densa", label: "1. Red Densa (MLP)" },
    { key: "cnn", label: "2. Red Convolucional (CNN)" },
    { key: "regresion", label: "3. Regresión Lineal" },
    { key: "coseno", label: "4. Función Coseno" },
    { key: "series", label: "5. Series Temporales" },
  ];

  return (
    <div className="space-y-5">
      {/* Subtabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
        {subtabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setActiveTab(t.key);
              setExpError("");
            }}
            className={`flex-1 min-w-36 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === t.key
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {expError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {expError}
        </div>
      )}

      {loadingInit ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando cuaderno Scratchpad...
        </div>
      ) : (
        <div className="space-y-5">
          {currentSection && <NotebookCellsDrawer section={currentSection} />}

          {/* 1. RED DENSA MLP */}
          {activeTab === "densa" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-blue-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Verificación Rápida con Modelo Preentrenado (mnist_mlp.keras)
                  </h3>
                </div>
                <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  Nuevo Experimento Interactivo
                </span>
              </div>
              <p className="text-sm text-slate-600">
                Arquitectura equivalente a las celdas 0–4 del Scratchpad:{" "}
                <code>784 → Dense(64, ReLU) → Dense(64, ReLU) → Dense(10, Softmax)</code>
                .
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={quickSampleId}
                  onChange={(e) => {
                    setQuickSampleId(e.target.value);
                    setQuickResult(null);
                  }}
                  className="flex-1 min-w-60 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                >
                  {samples.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={quickLoading}
                  onClick={() => runQuickMnist("mlp")}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  {quickLoading ? "Evaluando..." : "Probar en Red Densa"}
                </button>
              </div>
              {quickError && (
                <p className="text-xs text-red-600">{quickError}</p>
              )}
              {quickResult && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {quickResult.digits.map((d) => (
                    <div
                      key={d.positionIndex}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {d.roleLabel}: {d.predictedDigit}
                        </span>
                        <span className="text-xs font-semibold text-blue-700">
                          {(d.confidence * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <img
                          src={d.mnist28x28DataUrl}
                          alt="28x28"
                          className="h-20 w-20 rounded border border-slate-300 bg-slate-950"
                          style={{ imageRendering: "pixelated" }}
                        />
                        <div className="flex-1">
                          <ProbabilityBars
                            probabilities={d.probabilities}
                            predictedDigit={d.predictedDigit}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. RED CONVOLUCIONAL CNN */}
          {activeTab === "cnn" && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Grid className="w-5 h-5 text-blue-600" />
                    <h3 className="text-base font-bold text-slate-900">
                      Simulador Didáctico de Convolución 2D (Kernel 3×3 + ReLU)
                    </h3>
                  </div>
                  <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Nuevo Experimento Interactivo
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Patrón de entrada 14×14
                    </label>
                    <select
                      value={patternName}
                      onChange={(e) => runConv(e.target.value, filterType)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                    >
                      {[
                        "Cruz / Plus",
                        "Borde Vertical",
                        "Borde Horizontal",
                        "Diagonal",
                        "Cuadro / Cero",
                      ].map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Filtro convolucional 3×3
                    </label>
                    <select
                      value={filterType}
                      onChange={(e) => runConv(patternName, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                    >
                      {[
                        "Sobel Vertical",
                        "Sobel Horizontal",
                        "Laplaciano (Bordes)",
                        "Realce (Sharpen)",
                        "Suavizado (Box Blur)",
                      ].map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {convSim && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                    <MatrixGrid
                      title="Entrada 14×14"
                      grid={convSim.inputGrid}
                      maxVal={1}
                      accent="slate"
                    />
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-center">
                      <p className="text-xs font-bold text-slate-800">
                        Kernel 3×3: {convSim.filterType}
                      </p>
                      <div className="grid grid-cols-3 gap-1 max-w-44 mx-auto">
                        {convSim.kernel.flatMap((row, r) =>
                          row.map((v, c) => (
                            <div
                              key={`${r}-${c}`}
                              className="rounded border border-slate-300 bg-white py-2 font-mono text-xs font-bold text-slate-800"
                            >
                              {Number.isInteger(v) ? v : v.toFixed(2)}
                            </div>
                          ))
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Activación máxima tras ReLU: {convSim.maxActivation}
                      </p>
                    </div>
                    <MatrixGrid
                      title="Mapa de Activación ReLU (14×14)"
                      grid={convSim.outputGrid}
                      maxVal={convSim.maxActivation}
                      accent="blue"
                    />
                  </div>
                )}
              </div>

              {/* Real CNN Feature Maps Check */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <h4 className="text-sm font-bold text-slate-900">
                  Inspección rápida de Feature Maps reales (mnist_cnn.keras)
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={quickSampleId}
                    onChange={(e) => {
                      setQuickSampleId(e.target.value);
                      setQuickResult(null);
                    }}
                    className="flex-1 min-w-60 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
                  >
                    {samples.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.category})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={quickLoading}
                    onClick={() => runQuickMnist("cnn")}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    {quickLoading ? "Evaluando..." : "Extraer Feature Maps CNN"}
                  </button>
                </div>
                {quickResult &&
                  quickResult.digits[0]?.conv1Maps &&
                  quickResult.digits[0]?.pool1Maps && (
                    <div className="space-y-3 pt-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Dígito predicho: {quickResult.recognizedNumber} (
                        {(quickResult.jointConfidence * 100).toFixed(2)}%) —
                        Primeros 8 mapas Conv2D 1 y MaxPool 1
                      </p>
                      <div className="grid grid-cols-8 gap-2">
                        {quickResult.digits[0].conv1Maps
                          .slice(0, 8)
                          .map((src, i) => (
                            <img
                              key={i}
                              src={src}
                              alt={`Conv1-${i}`}
                              className="w-full rounded border border-slate-200 bg-slate-950"
                              style={{ imageRendering: "pixelated" }}
                            />
                          ))}
                      </div>
                      <div className="grid grid-cols-8 gap-2">
                        {quickResult.digits[0].pool1Maps
                          .slice(0, 8)
                          .map((src, i) => (
                            <img
                              key={i}
                              src={src}
                              alt={`Pool1-${i}`}
                              className="w-full rounded border border-slate-200 bg-slate-950"
                              style={{ imageRendering: "pixelated" }}
                            />
                          ))}
                      </div>
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* 3. REGRESION LINEAL */}
          {activeTab === "regresion" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-blue-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Entrenamiento Interactivo: Regresión Lineal (Dense 1 → 1)
                  </h3>
                </div>
                <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  Nuevo Experimento Interactivo
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pendiente m ({linM})
                  </label>
                  <input
                    type="range"
                    min={-10}
                    max={10}
                    step={0.5}
                    value={linM}
                    onChange={(e) => setLinM(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Intercepto b ({linB})
                  </label>
                  <input
                    type="range"
                    min={-10}
                    max={10}
                    step={0.5}
                    value={linB}
                    onChange={(e) => setLinB(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Épocas ({linEpochs})
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={250}
                    step={10}
                    value={linEpochs}
                    onChange={(e) => setLinEpochs(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch size
                  </label>
                  <select
                    value={linBatch}
                    onChange={(e) => setLinBatch(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {[16, 32, 64, 128].map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={linLoading}
                onClick={runLinear}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {linLoading
                  ? "Entrenando neurona lineal..."
                  : "Entrenar modelo lineal (Adam)"}
              </button>

              {linResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">m aprendido</p>
                      <p className="text-lg font-bold text-slate-900">
                        {linResult.mLearned.toFixed(4)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Real: {linResult.mTrue}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">b aprendido</p>
                      <p className="text-lg font-bold text-slate-900">
                        {linResult.bLearned.toFixed(4)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Real: {linResult.bTrue}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">MSE Test</p>
                      <p className="text-lg font-bold text-blue-700">
                        {linResult.testMse.toExponential(2)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">MAE Test</p>
                      <p className="text-lg font-bold text-emerald-700">
                        {linResult.testMae.toExponential(2)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <SvgLineChart
                      title="Curvas de Entrenamiento (MSE / MAE)"
                      xLabel="Época"
                      yLabel="Error"
                      series={[
                        {
                          label: "MSE",
                          color: "#2563eb",
                          x: linResult.lossHistory.map((_, i) => i + 1),
                          y: linResult.lossHistory,
                        },
                        {
                          label: "MAE",
                          color: "#059669",
                          x: linResult.maeHistory.map((_, i) => i + 1),
                          y: linResult.maeHistory,
                        },
                      ]}
                    />
                    <SvgLineChart
                      title="Recta Real vs Predicción (Conjunto Test)"
                      xLabel="x"
                      yLabel="y"
                      series={[
                        {
                          label: "y real",
                          color: "#0f172a",
                          x: linResult.xTestSorted,
                          y: linResult.yTestSorted,
                        },
                        {
                          label: "y predicha",
                          color: "#dc2626",
                          x: linResult.xTestSorted,
                          y: linResult.yPredSorted,
                          dashed: true,
                        },
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. FUNCION COSENO */}
          {activeTab === "coseno" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-blue-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Entrenamiento Interactivo: Aproximación de cos(2πfx)
                  </h3>
                </div>
                <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  Nuevo Experimento Interactivo
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Frecuencia f ({cosFreq} Hz)
                  </label>
                  <input
                    type="range"
                    min={0.5}
                    max={4.0}
                    step={0.5}
                    value={cosFreq}
                    onChange={(e) => setCosFreq(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Épocas ({cosEpochs})
                  </label>
                  <input
                    type="range"
                    min={50}
                    max={350}
                    step={25}
                    value={cosEpochs}
                    onChange={(e) => setCosEpochs(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Neuronas por capa oculta
                  </label>
                  <select
                    value={cosUnits}
                    onChange={(e) => setCosUnits(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {[32, 64, 128].map((u) => (
                      <option key={u} value={u}>
                        {u} (3 capas ReLU)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch size
                  </label>
                  <select
                    value={cosBatch}
                    onChange={(e) => setCosBatch(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {[16, 32, 64, 128].map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={cosLoading}
                onClick={runCosine}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {cosLoading
                  ? "Entrenando MLP aproximador..."
                  : "Entrenar aproximación de Coseno"}
              </button>

              {cosResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Parámetros</p>
                      <p className="text-lg font-bold text-slate-900">
                        {cosResult.totalParams.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">MSE Test</p>
                      <p className="text-lg font-bold text-blue-700">
                        {cosResult.testMse.toFixed(5)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">MAE Test</p>
                      <p className="text-lg font-bold text-emerald-700">
                        {cosResult.testMae.toFixed(5)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Tiempo CPU</p>
                      <p className="text-lg font-bold text-slate-900">
                        {cosResult.elapsedSec.toFixed(2)} s
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <SvgLineChart
                      title="Evolución de Pérdida (MSE / MAE)"
                      xLabel="Época"
                      yLabel="Error"
                      logY
                      series={[
                        {
                          label: "MSE",
                          color: "#2563eb",
                          x: cosResult.lossHistory.map((_, i) => i + 1),
                          y: cosResult.lossHistory,
                        },
                        {
                          label: "MAE",
                          color: "#059669",
                          x: cosResult.maeHistory.map((_, i) => i + 1),
                          y: cosResult.maeHistory,
                        },
                      ]}
                    />
                    <SvgLineChart
                      title={`Señal Real cos(2π·${cosResult.freqHz}·x) vs Predicción`}
                      xLabel="x"
                      yLabel="y"
                      series={[
                        {
                          label: "Real",
                          color: "#0f172a",
                          x: cosResult.xTestSorted,
                          y: cosResult.yTestSorted,
                        },
                        {
                          label: "MLP Pred",
                          color: "#dc2626",
                          x: cosResult.xTestSorted,
                          y: cosResult.yPredSorted,
                          dashed: true,
                        },
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. SERIES TEMPORALES */}
          {activeTab === "series" && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-blue-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Predicción de Series Temporales: DNN vs RNN vs LSTM vs GRU
                  </h3>
                </div>
                <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  Nuevo Experimento Interactivo
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Escenario / Celda base
                  </label>
                  <select
                    value={tsExpId}
                    onChange={(e) => setTsExpId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="exp1_celda29">
                      Exp 1 (Celda 29): Coseno limpio corto
                    </option>
                    <option value="exp2_celda30">
                      Exp 2 (Celda 30): Coseno limpio largo
                    </option>
                    <option value="exp3_celda31">
                      Exp 3 (Celda 31): Sensor sintético c/ tendencia y ruido
                    </option>
                    <option value="exp4_celda32">
                      Exp 4 (Celda 32): Sensor extenso (40k muestras)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Arquitectura neuronal
                  </label>
                  <select
                    value={tsArch}
                    onChange={(e) =>
                      setTsArch(
                        e.target.value as "DNN" | "RNN" | "LSTM" | "GRU"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="DNN">DNN (Densa Multi-Step)</option>
                    <option value="RNN">SimpleRNN (Recurrente)</option>
                    <option value="LSTM">LSTM (Long Short-Term Memory)</option>
                    <option value="GRU">GRU (Gated Recurrent Unit)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Épocas máx ({tsEpochs})
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={80}
                    step={5}
                    value={tsEpochs}
                    onChange={(e) => setTsEpochs(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch size
                  </label>
                  <select
                    value={tsBatch}
                    onChange={(e) => setTsBatch(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    {[16, 32, 64].map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={tsLoading}
                onClick={runTimeSeries}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {tsLoading
                  ? `Entrenando ${tsArch}...`
                  : `Entrenar y Evaluar (${tsArch})`}
              </button>

              {tsResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">
                        Arquitectura / Parámetros
                      </p>
                      <p className="text-base font-bold text-slate-900">
                        {tsResult.architecture} ({tsResult.totalParams.toLocaleString()})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Épocas ejecutadas: {tsResult.epochsRun}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">
                        Mejor Val MSE (norm.)
                      </p>
                      <p className="text-lg font-bold text-blue-700">
                        {tsResult.bestValMse.toFixed(5)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">
                        Directo (200 pasos) MSE
                      </p>
                      <p className="text-lg font-bold text-emerald-700">
                        {typeof tsResult.directMse === "number"
                          ? tsResult.directMse.toFixed(5)
                          : "N/A"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        MAE:{" "}
                        {typeof tsResult.directMae === "number"
                          ? tsResult.directMae.toFixed(4)
                          : "N/A"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">
                        Autorregresivo (2000) MSE
                      </p>
                      <p className="text-lg font-bold text-amber-700">
                        {tsResult.autoregMse !== null
                          ? tsResult.autoregMse.toFixed(5)
                          : "N/A"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tiempo: {tsResult.elapsedSec.toFixed(2)} s
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <SvgLineChart
                      title="Curva de Entrenamiento y Validación (MSE)"
                      xLabel="Época"
                      yLabel="MSE"
                      logY
                      series={[
                        {
                          label: "Train MSE",
                          color: "#2563eb",
                          x: tsResult.trainLossHistory.map((_, i) => i + 1),
                          y: tsResult.trainLossHistory,
                        },
                        {
                          label: "Val MSE",
                          color: "#f59e0b",
                          x: tsResult.valLossHistory.map((_, i) => i + 1),
                          y: tsResult.valLossHistory,
                        },
                      ]}
                    />
                    <SvgLineChart
                      title="Pronóstico Directo (Horizonte p = 200 pasos)"
                      xLabel="Índice temporal t"
                      yLabel="Amplitud"
                      vLineX={tsResult.w}
                      series={[
                        {
                          label: "Ventana inicial",
                          color: "#64748b",
                          x: tsResult.tInitial,
                          y: tsResult.yInitial,
                        },
                        {
                          label: "Real futuro",
                          color: "#0f172a",
                          x: tsResult.tDirect,
                          y: tsResult.yTrueDirect,
                        },
                        {
                          label: "Predicción directa",
                          color: "#2563eb",
                          x: tsResult.tDirect,
                          y: tsResult.yPredDirect,
                          dashed: true,
                        },
                      ]}
                    />
                  </div>

                  {tsResult.tAutoreg &&
                    tsResult.yTrueAutoreg &&
                    tsResult.yPredAutoreg && (
                      <SvgLineChart
                        title="Pronóstico Autorregresivo (10 pasos × 200 = 2000 muestras)"
                        xLabel="Índice temporal t"
                        yLabel="Amplitud"
                        vLineX={tsResult.w}
                        height={220}
                        series={[
                          {
                            label: "Ventana inicial",
                            color: "#64748b",
                            x: tsResult.tInitial,
                            y: tsResult.yInitial,
                          },
                          {
                            label: "Real (2000 pasos)",
                            color: "#0f172a",
                            x: tsResult.tAutoreg,
                            y: tsResult.yTrueAutoreg,
                          },
                          {
                            label: "Predicción autorregresiva",
                            color: "#dc2626",
                            x: tsResult.tAutoreg,
                            y: tsResult.yPredAutoreg,
                            dashed: true,
                          },
                        ]}
                      />
                    )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
