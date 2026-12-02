import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  BarChart3,
  ClipboardPaste,
  FileText,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Upload,
} from "lucide-react";
import { ProbabilityBars } from "./SvgChart";

interface SampleItem {
  id: string;
  name: string;
  category: string;
  url: string;
}

interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DigitPrediction {
  positionIndex: number;
  roleLabel: string;
  predictedDigit: number;
  confidence: number;
  probabilities: number[];
  bbox: BBox;
  splitByProjection: boolean;
  mnist28x28DataUrl: string;
  conv1Maps?: string[];
  pool1Maps?: string[];
  conv2Maps?: string[];
  pool2Maps?: string[];
}

interface MnistRecognitionResponse {
  model: "mlp" | "cnn";
  recognizedNumber: number;
  formattedString: string;
  numDigits: number;
  jointConfidence: number;
  warnings: string[];
  annotatedImageUrl: string;
  binaryMaskUrl: string;
  normalizedGrayUrl: string;
  grayscaleUrl: string;
  invertedPolarity: boolean;
  digits: DigitPrediction[];
}

interface MlpMetrics {
  epochs: number;
  batch_size: number;
  total_params: number;
  input_intensity_range: [number, number];
  normalized_0_1: boolean;
  final_train_accuracy: number;
  final_train_loss: number;
  test_accuracy: number;
  test_loss: number;
  model_path: string;
}

interface CnnMetrics extends MlpMetrics {
  validation_split: number;
  final_val_accuracy: number;
  final_val_loss: number;
}

interface TestRecord {
  filename: string;
  category: string;
  description: string;
  expected_number: number | null;
  expect_error: boolean;
  status: string;
  predicted_number?: number;
  num_digits_detected?: number;
  joint_confidence?: number;
  error_message?: string;
  correct: boolean;
}

interface ComparisonPayload {
  mlpMetrics: MlpMetrics;
  cnnMetrics: CnnMetrics;
  testResults: {
    total_cases: number;
    valid_handwritten_cases: number;
    correct_predictions: number;
    accuracy_on_valid_cases: number;
    error_validation_cases: number;
    error_validation_caught: number;
    records: TestRecord[];
  };
  reportMarkdown: string;
  wc1Kernels: number[][][];
}

type MnistSubtab = "mlp" | "cnn" | "comparison";

function KernelMatrixCard({
  index,
  matrix,
}: {
  index: number;
  matrix: number[][];
}) {
  let maxAbs = 0.001;
  for (const row of matrix) {
    for (const v of row) {
      if (Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
    }
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2">
      <p className="mb-1 text-[10px] font-semibold text-slate-500 text-center">
        Filtro {index + 1}
      </p>
      <div className="grid grid-cols-3 gap-0.5">
        {matrix.flatMap((row, ry) =>
          row.map((val, rx) => {
            const norm = Math.max(-1, Math.min(1, val / maxAbs));
            const alpha = (Math.abs(norm) * 0.82).toFixed(2);
            const bg =
              norm >= 0
                ? `rgba(37, 99, 235, ${alpha})`
                : `rgba(220, 38, 38, ${alpha})`;
            const textLight = Math.abs(norm) > 0.55;
            return (
              <div
                key={`${ry}-${rx}`}
                className={`flex h-6 items-center justify-center rounded-xs font-mono text-[9px] ${
                  textLight ? "text-white font-semibold" : "text-slate-700"
                }`}
                style={{ backgroundColor: bg }}
                title={val.toFixed(4)}
              >
                {val.toFixed(1)}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function RecognitionPanel({
  model,
  samples,
  wc1Kernels,
  selectedSampleId,
  onSelectSampleId,
  uploadedImage,
  onUploadImage,
}: {
  model: "mlp" | "cnn";
  samples: SampleItem[];
  wc1Kernels: number[][][];
  selectedSampleId: string;
  onSelectSampleId: (id: string) => void;
  uploadedImage: string | null;
  onUploadImage: (dataUrl: string | null) => void;
}) {
  const isCnn = model === "cnn";
  const [sourceMode, setSourceMode] = useState<"gallery" | "upload">(
    uploadedImage ? "upload" : "gallery"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MnistRecognitionResponse | null>(null);
  const [showKernels, setShowKernels] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (uploadedImage) setSourceMode("upload");
  }, [uploadedImage]);

  const acceptFile = (file: File) => {
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError("Formato inválido. Usa una imagen PNG, JPG o JPEG.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onUploadImage(String(reader.result));
      setSourceMode("upload");
      setResult(null);
      setError("");
    };
    reader.readAsDataURL(file);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) acceptFile(file);
  };

  const pasteFromClipboard = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((v) =>
          /^image\/(png|jpeg|jpg|webp)$/i.test(v)
        );
        if (type) {
          acceptFile(
            new File([await item.getType(type)], "clipboard.png", { type })
          );
          return;
        }
      }
      setError("El portapapeles no contiene una imagen PNG o JPG.");
    } catch {
      setError("No se pudo acceder al portapapeles del navegador.");
    }
  };

  const runRecognition = async () => {
    setError("");
    if (sourceMode === "upload" && !uploadedImage) {
      setError("Carga o pega una imagen antes de ejecutar la inferencia.");
      return;
    }
    if (sourceMode === "gallery" && !selectedSampleId) {
      setError("Selecciona una muestra de la galería.");
      return;
    }
    setLoading(true);
    try {
      const payload =
        sourceMode === "upload"
          ? {
              model,
              imageDataUrl: uploadedImage,
              includeFeatureMaps: isCnn,
            }
          : {
              model,
              sampleId: selectedSampleId,
              includeFeatureMaps: isCnn,
            };
      const res = await fetch("/api/mnist/recognize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error procesando la imagen.");
      }
      setResult(data as MnistRecognitionResponse);
    } catch (err) {
      setResult(null);
      setError(
        err instanceof Error ? err.message : "Error al reconocer el número."
      );
    } finally {
      setLoading(false);
    }
  };

  const currentSample = samples.find((s) => s.id === selectedSampleId);
  const previewUrl =
    sourceMode === "upload" ? uploadedImage : currentSample?.url;

  return (
    <div className="space-y-6">
      {/* Architecture Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            {isCnn
              ? "Motor Convolucional (CNN · mnist_cnn.keras)"
              : "Motor Denso Original (MLP · mnist_mlp.keras)"}
          </h3>
          <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            Resultado Complementario task_MNIST
          </span>
        </div>
        <p className="text-sm text-slate-600">
          {isCnn
            ? "Entrada 28×28×1 normalizada en [0.0, 1.0] → Conv2D(32, 3×3, ReLU) → MaxPooling(2×2) → Conv2D(64, 3×3, ReLU) → MaxPooling(2×2) → Flatten(3136) → Dense(10, Softmax). Precisión en test MNIST: 99.05% (50,186 parámetros)."
            : "Entrada aplanada 784 en rango [0, 255] → Dense(64, ReLU) → Dense(64, ReLU) → Dense(10, Softmax). Precisión en test MNIST: 95.66% (55,050 parámetros)."}
        </p>
      </div>

      {/* Input Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setSourceMode("gallery")}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                sourceMode === "gallery"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Galería de muestras
            </button>
            <button
              type="button"
              onClick={() => setSourceMode("upload")}
              className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                sourceMode === "upload"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Subir / Pegar imagen
            </button>
          </div>

          {sourceMode === "gallery" ? (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Selecciona una muestra o fotografía real ({samples.length}{" "}
                disponibles)
              </label>
              <select
                value={selectedSampleId}
                onChange={(e) => {
                  onSelectSampleId(e.target.value);
                  setResult(null);
                  setError("");
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
              >
                {samples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.category}
                  </option>
                ))}
              </select>
              {currentSample && (
                <div className="flex h-48 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <img
                    src={currentSample.url}
                    alt={currentSample.name}
                    className="max-h-40 max-w-full object-contain rounded"
                  />
                </div>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center space-y-3"
            >
              {previewUrl ? (
                <div className="flex h-40 items-center justify-center">
                  <img
                    src={previewUrl}
                    alt="Imagen cargada"
                    className="max-h-36 max-w-full rounded object-contain"
                  />
                </div>
              ) : (
                <div className="py-6 text-slate-500">
                  <ImageIcon className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                  <p className="text-xs">
                    Arrastra una imagen PNG/JPG con un número del 0 al 99
                  </p>
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Seleccionar archivo
                </button>
                <button
                  type="button"
                  onClick={pasteFromClipboard}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Pegar portapapeles
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) acceptFile(file);
                }}
              />
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={runRecognition}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-2.5 px-4 text-sm font-bold text-white transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {loading
              ? "Procesando pipeline..."
              : isCnn
                ? "Ejecutar Inferencia CNN"
                : "Ejecutar Inferencia MLP"}
          </button>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Metrics & Pipeline Summary */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-900 p-4 text-white shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Número Identificado
              </p>
              <p className="mt-1 text-3xl font-extrabold">
                {result ? result.recognizedNumber : "—"}
              </p>
              {result && result.formattedString !== String(result.recognizedNumber) && (
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Cadena: &quot;{result.formattedString}&quot;
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Dígitos Detectados
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900">
                {result ? result.numDigits : "—"}
              </p>
              {result && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Polaridad:{" "}
                  {result.invertedPolarity
                    ? "Fondo claro invertido"
                    : "Trazo claro"}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Confianza Softmax Conjunta
              </p>
              <p className="mt-1 text-3xl font-extrabold text-blue-700">
                {result ? `${(result.jointConfidence * 100).toFixed(2)}%` : "—"}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Producto por dígito
              </p>
            </div>
          </div>

          {result && result.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
              {result.warnings.map((w, idx) => (
                <p
                  key={idx}
                  className="text-xs text-amber-900 flex items-start gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Preprocessing Stages */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h4 className="text-sm font-bold text-slate-900">
              Etapas de Visión por Computador y Segmentación
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Segmentación Anotada
                </p>
                <div className="flex h-32 items-center justify-center bg-white rounded border border-slate-100">
                  {result ? (
                    <img
                      src={result.annotatedImageUrl}
                      alt="Segmentación anotada"
                      className="max-h-28 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">Sin datos</span>
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Máscara Binaria (Otsu)
                </p>
                <div className="flex h-32 items-center justify-center bg-white rounded border border-slate-100">
                  {result ? (
                    <img
                      src={result.binaryMaskUrl}
                      alt="Máscara Otsu"
                      className="max-h-28 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">Sin datos</span>
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Normalizada Top-Hat
                </p>
                <div className="flex h-32 items-center justify-center bg-white rounded border border-slate-100">
                  {result ? (
                    <img
                      src={result.normalizedGrayUrl}
                      alt="Normalizada Top-Hat"
                      className="max-h-28 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">Sin datos</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Digit Analysis */}
      {result && (
        <div className="space-y-4">
          <h4 className="text-base font-bold text-slate-900">
            Desglose por Dígito Segmentado (Tensor MNIST 28×28)
          </h4>
          <div
            className={`grid grid-cols-1 ${
              result.digits.length > 1 ? "xl:grid-cols-2" : ""
            } gap-5`}
          >
            {result.digits.map((digit) => (
              <div
                key={digit.positionIndex}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      D{digit.positionIndex + 1} · {digit.roleLabel}
                    </p>
                    <p className="text-lg font-bold text-slate-900">
                      Predicción: {digit.predictedDigit}{" "}
                      <span className="text-sm font-semibold text-blue-700">
                        ({(digit.confidence * 100).toFixed(2)}%)
                      </span>
                    </p>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-600">
                    bbox: ({digit.bbox.x}, {digit.bbox.y}) {digit.bbox.w}×
                    {digit.bbox.h}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4 flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-950 p-3">
                    <img
                      src={digit.mnist28x28DataUrl}
                      alt={`Dígito 28x28 ${digit.positionIndex + 1}`}
                      className="h-32 w-32 object-contain"
                      style={{ imageRendering: "pixelated" }}
                    />
                    <span className="mt-2 text-[11px] text-slate-300">
                      Entrada 28×28 centrada
                    </span>
                  </div>
                  <div className="sm:col-span-8">
                    <ProbabilityBars
                      probabilities={digit.probabilities}
                      predictedDigit={digit.predictedDigit}
                    />
                  </div>
                </div>

                {/* CNN Feature Maps */}
                {isCnn &&
                  digit.conv1Maps &&
                  digit.pool1Maps &&
                  digit.conv2Maps &&
                  digit.pool2Maps && (
                    <div className="border-t border-slate-100 pt-4 space-y-4">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                        <Layers className="w-4 h-4 text-blue-600" />
                        Mapas de Activación Convolucionales (Feature Maps)
                      </div>
                      {(
                        [
                          {
                            label: "Conv2D 1 (28×28, primeros 16 filtros)",
                            maps: digit.conv1Maps,
                          },
                          {
                            label: "MaxPooling 1 (14×14, primeros 16 filtros)",
                            maps: digit.pool1Maps,
                          },
                          {
                            label: "Conv2D 2 (14×14, primeros 16 filtros)",
                            maps: digit.conv2Maps,
                          },
                          {
                            label: "MaxPooling 2 (7×7, primeros 16 filtros)",
                            maps: digit.pool2Maps,
                          },
                        ] as const
                      ).map((stage) => (
                        <div key={stage.label} className="space-y-1.5">
                          <p className="text-xs font-semibold text-slate-600">
                            {stage.label}
                          </p>
                          <div className="grid grid-cols-8 gap-1.5">
                            {stage.maps.map((src, fIdx) => (
                              <div
                                key={fIdx}
                                className="rounded border border-slate-200 bg-slate-950 p-0.5 text-center"
                                title={`Filtro ${fIdx + 1}`}
                              >
                                <img
                                  src={src}
                                  alt={`${stage.label} f${fIdx + 1}`}
                                  className="w-full h-auto"
                                  style={{ imageRendering: "pixelated" }}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real 3x3 WC1 Kernels Inspector for CNN */}
      {isCnn && wc1Kernels.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Filtros 3×3 Aprendidos por la Primera Capa Convolucional (WC1)
              </h4>
              <p className="text-xs text-slate-500">
                32 kernels 3×3 extraídos directamente de{" "}
                <code>mnist_cnn.keras</code> (azul = positivo, rojo = negativo).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowKernels((prev) => !prev)}
              className="rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {showKernels ? "Ocultar los 32 filtros" : "Inspeccionar 32 kernels WC1"}
            </button>
          </div>
          {showKernels && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2 pt-2">
              {wc1Kernels.map((mat, idx) => (
                <KernelMatrixCard key={idx} index={idx} matrix={mat} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function MnistView() {
  const [subtab, setSubtab] = useState<MnistSubtab>("mlp");
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string>("");
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [comparison, setComparison] = useState<ComparisonPayload | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState("");
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [samplesRes, compRes] = await Promise.all([
          fetch("/api/mnist/samples"),
          fetch("/api/mnist/comparison"),
        ]);
        const sJson = (await samplesRes.json()) as { samples: SampleItem[] };
        const cJson = (await compRes.json()) as ComparisonPayload;
        if (!active) return;
        const list = sJson.samples ?? [];
        setSamples(list);
        if (list.length > 0) {
          const preferred =
            list.find((s) => s.name === "two_digits_47.png") ?? list[0];
          setSelectedSampleId(preferred.id);
        }
        setComparison(cJson);
      } catch (err) {
        if (!active) return;
        setMetaError(
          err instanceof Error
            ? err.message
            : "Error cargando datos del módulo MNIST."
        );
      } finally {
        if (active) setLoadingMeta(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-5">
      {/* Subtab Bar */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setSubtab("mlp")}
          className={`flex-1 min-w-44 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            subtab === "mlp"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          1. Red Densa Original (MLP, 0 al 99)
        </button>
        <button
          type="button"
          onClick={() => setSubtab("cnn")}
          className={`flex-1 min-w-44 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            subtab === "cnn"
              ? "bg-blue-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          2. Red Convolucional (CNN, 0 al 99)
        </button>
        <button
          type="button"
          onClick={() => setSubtab("comparison")}
          className={`flex-1 min-w-44 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            subtab === "comparison"
              ? "bg-amber-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          3. Comparación Experimental y Reporte
        </button>
      </div>

      {metaError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {metaError}
        </div>
      )}

      {loadingMeta ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando modelos y galería MNIST...
        </div>
      ) : subtab === "mlp" ? (
        <RecognitionPanel
          model="mlp"
          samples={samples}
          wc1Kernels={comparison?.wc1Kernels ?? []}
          selectedSampleId={selectedSampleId}
          onSelectSampleId={setSelectedSampleId}
          uploadedImage={uploadedImage}
          onUploadImage={setUploadedImage}
        />
      ) : subtab === "cnn" ? (
        <RecognitionPanel
          model="cnn"
          samples={samples}
          wc1Kernels={comparison?.wc1Kernels ?? []}
          selectedSampleId={selectedSampleId}
          onSelectSampleId={setSelectedSampleId}
          uploadedImage={uploadedImage}
          onUploadImage={setUploadedImage}
        />
      ) : comparison ? (
        <div className="space-y-6">
          {/* MLP vs CNN Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Comparación Cuantitativa: Red Densa (MLP) vs Red Convolucional
                  (CNN)
                </h3>
              </div>
              <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Resultado Complementario task_MNIST
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-left text-xs font-semibold text-slate-700">
                    <th className="px-4 py-2.5 border-b border-slate-200">
                      Métrica / Propiedad
                    </th>
                    <th className="px-4 py-2.5 border-b border-slate-200">
                      Red Densa (MLP)
                    </th>
                    <th className="px-4 py-2.5 border-b border-slate-200">
                      Red Convolucional (CNN)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  <tr>
                    <td className="px-4 py-2 font-medium">Modelo Keras</td>
                    <td className="px-4 py-2 font-mono text-xs">
                      {comparison.mlpMetrics.model_path}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs">
                      {comparison.cnnMetrics.model_path}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium">
                      Parámetros entrenables
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {comparison.mlpMetrics.total_params.toLocaleString()}
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {comparison.cnnMetrics.total_params.toLocaleString()}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium">
                      Rango de entrada esperado
                    </td>
                    <td className="px-4 py-2 font-mono">
                      [{comparison.mlpMetrics.input_intensity_range[0]},{" "}
                      {comparison.mlpMetrics.input_intensity_range[1]}]
                    </td>
                    <td className="px-4 py-2 font-mono">
                      [{comparison.cnnMetrics.input_intensity_range[0]},{" "}
                      {comparison.cnnMetrics.input_intensity_range[1]}]
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium">
                      Épocas / Batch size
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {comparison.mlpMetrics.epochs} /{" "}
                      {comparison.mlpMetrics.batch_size}
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {comparison.cnnMetrics.epochs} /{" "}
                      {comparison.cnnMetrics.batch_size}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium">
                      Accuracy entrenamiento final
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {(comparison.mlpMetrics.final_train_accuracy * 100).toFixed(
                        2
                      )}
                      %
                    </td>
                    <td className="px-4 py-2 font-mono font-semibold text-emerald-700">
                      {(comparison.cnnMetrics.final_train_accuracy * 100).toFixed(
                        2
                      )}
                      %
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium">
                      Accuracy Test MNIST (10,000 dígitos)
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {(comparison.mlpMetrics.test_accuracy * 100).toFixed(2)}%
                    </td>
                    <td className="px-4 py-2 font-mono font-bold text-blue-700">
                      {(comparison.cnnMetrics.test_accuracy * 100).toFixed(2)}%
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium">Loss Test MNIST</td>
                    <td className="px-4 py-2 font-mono">
                      {comparison.mlpMetrics.test_loss.toFixed(4)}
                    </td>
                    <td className="px-4 py-2 font-mono">
                      {comparison.cnnMetrics.test_loss.toFixed(4)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowRawJson((p) => !p)}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                {showRawJson
                  ? "Ocultar JSON originales de métricas"
                  : "Ver JSON originales (training_metrics.json y cnn_training_metrics.json)"}
              </button>
              {showRawJson && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <pre className="rounded-lg bg-slate-900 p-3 text-[11px] text-slate-100 overflow-x-auto">
                    {JSON.stringify(comparison.mlpMetrics, null, 2)}
                  </pre>
                  <pre className="rounded-lg bg-slate-900 p-3 text-[11px] text-slate-100 overflow-x-auto">
                    {JSON.stringify(comparison.cnnMetrics, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* 26 Experimental Test Cases */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Batería Experimental de Pruebas ({comparison.testResults.total_cases}{" "}
              casos)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Casos manuscritos válidos</p>
                <p className="text-xl font-bold text-slate-900">
                  {comparison.testResults.correct_predictions} /{" "}
                  {comparison.testResults.valid_handwritten_cases} (
                  {(
                    comparison.testResults.accuracy_on_valid_cases * 100
                  ).toFixed(2)}
                  %)
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">
                  Errores controlados capturados
                </p>
                <p className="text-xl font-bold text-slate-900">
                  {comparison.testResults.error_validation_caught} /{" "}
                  {comparison.testResults.error_validation_cases}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Total suite</p>
                <p className="text-xl font-bold text-slate-900">
                  {comparison.testResults.total_cases} escenarios
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 sticky top-0 text-left text-slate-700">
                  <tr>
                    <th className="px-3 py-2">Archivo</th>
                    <th className="px-3 py-2">Categoría</th>
                    <th className="px-3 py-2">Esperado</th>
                    <th className="px-3 py-2">Predicción</th>
                    <th className="px-3 py-2">Confianza</th>
                    <th className="px-3 py-2">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparison.testResults.records.map((rec) => (
                    <tr key={rec.filename} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-slate-800">
                        {rec.filename}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {rec.category}
                      </td>
                      <td className="px-3 py-2 font-mono">
                        {rec.expect_error
                          ? "Error controlado"
                          : rec.expected_number}
                      </td>
                      <td className="px-3 py-2 font-mono">
                        {rec.expect_error
                          ? rec.status
                          : rec.predicted_number ?? "—"}
                      </td>
                      <td className="px-3 py-2 font-mono">
                        {rec.joint_confidence !== undefined
                          ? `${(rec.joint_confidence * 100).toFixed(2)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-semibold ${
                            rec.correct
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {rec.correct ? "Correcto" : "Fallo límite"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* REPORTE_PRUEBAS.md */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-slate-700" />
              <h3 className="text-base font-bold text-slate-900">
                Reporte Técnico Documental (REPORTE_PRUEBAS.md)
              </h3>
            </div>
            <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-800 leading-relaxed font-sans">
              {comparison.reportMarkdown}
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}
