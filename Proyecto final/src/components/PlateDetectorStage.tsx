import React, { useRef, useState } from "react";
import { ArrowRight, CheckCircle2, ImagePlus, Loader2, ScanSearch, AlertCircle } from "lucide-react";
import type { DetectedPlate, PlateDetectionResult } from "../types/pipeline";
import { extractPlateRoiAndPreprocess, renderObbOverlay } from "../utils/plateImageProcessing";

interface PlateDetectorStageProps {
  sourceImageUrl: string | null;
  detectionResult: PlateDetectionResult | null;
  selectedPlateIndex: number;
  activePlateText: string;
  onImageSelected: (imageUrl: string) => void;
  onDetectionComplete: (result: PlateDetectionResult) => void;
  onSelectPlateIndex: (idx: number) => void;
  onPlateTextChange: (text: string) => void;
  onProceedToSimit: () => void;
}

const SAMPLE_VEHICLES = [
  {
    id: "car",
    label: "Automóvil (BNZ-320)",
    caption: "Placa particular · Bogotá D.C.",
    url: "/src/assets/images/sample_car_colombia_1796590286846.jpg",
  },
  {
    id: "moto",
    label: "Motocicleta (KLM-48D)",
    caption: "Placa moto · Vía urbana",
    url: "/src/assets/images/sample_moto_colombia_1796590286597.jpg",
  },
];

const COLOMBIAN_PLATE_PATTERN = /^[A-Z]{3}(?:[0-9]{3}|[0-9]{2}[A-Z])$/;

export function PlateDetectorStage({
  sourceImageUrl,
  detectionResult,
  selectedPlateIndex,
  activePlateText,
  onImageSelected,
  onDetectionComplete,
  onSelectPlateIndex,
  onPlateTextChange,
  onProceedToSimit,
}: PlateDetectorStageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"overlay" | "original">("overlay");

  const activePlate: DetectedPlate | null =
    detectionResult?.plates[selectedPlateIndex] ?? null;

  async function runDetectionFromUrl(dataUrl: string, mimeType: string) {
    setIsAnalyzing(true);
    setErrorMsg(null);
    onImageSelected(dataUrl);

    try {
      const base64 = dataUrl.split(",")[1] ?? dataUrl;
      const response = await fetch("/api/plate/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || "Error al detectar la matrícula.");
      }

      const plates = (payload.plates ?? []) as DetectedPlate[];
      const enrichedPlates: DetectedPlate[] = await Promise.all(
        plates.map(async (plate) => {
          const processedViews = await extractPlateRoiAndPreprocess(dataUrl, plate.obbPolygon);
          return { ...plate, processedViews };
        })
      );

      const overlayDataUrl =
        enrichedPlates.length > 0
          ? await renderObbOverlay(dataUrl, enrichedPlates)
          : dataUrl;

      onDetectionComplete({
        plates: enrichedPlates,
        processingTimeMs: payload.processingTimeMs ?? 0,
        notes: payload.notes ?? "",
        overlayDataUrl,
      });
      setViewMode("overlay");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo procesar la fotografía.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("Selecciona un archivo de imagen válido (JPG, PNG o WebP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void runDetectionFromUrl(reader.result, file.type || "image/jpeg");
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSampleLoad(sampleUrl: string) {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(sampleUrl);
      if (!res.ok) throw new Error("No se pudo cargar la imagen de muestra.");
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          void runDetectionFromUrl(reader.result, blob.type || "image/jpeg");
        }
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      setIsAnalyzing(false);
      setErrorMsg(err instanceof Error ? err.message : "Error cargando muestra.");
    }
  }

  const cleanManualPlate = activePlateText.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const isManualValid = COLOMBIAN_PLATE_PATTERN.test(cleanManualPlate);

  return (
    <section aria-labelledby="stage-detect-title" className="space-y-8">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Etapa 01 · Visión por Computador y PDI
          </p>
          <h2
            id="stage-detect-title"
            className="mt-1 text-2xl font-semibold tracking-tight text-slate-900"
          >
            Detección OBB, Preprocesamiento y Reconocimiento OCR
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Carga la fotografía del vehículo para localizar la región orientada de la matrícula,
            aplicar transformación de perspectiva con mejora de contraste (Grises, CLAHE y
            binarización Otsu) y validar el formato colombiano.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAnalyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            {isAnalyzing ? "Analizando imagen..." : "Subir fotografía"}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left column: Image viewport & Sample gallery */}
        <div className="space-y-6 lg:col-span-6">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="text-sm font-medium text-slate-900">
                Captura vehicular y región orientada (OBB)
              </span>
              {detectionResult && sourceImageUrl && (
                <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("overlay")}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === "overlay"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Detección OBB
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("original")}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === "original"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Original
                  </button>
                </div>
              )}
            </div>

            <div className="relative flex min-h-[320px] items-center justify-center bg-slate-100">
              {!sourceImageUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full min-h-[320px] flex-col items-center justify-center gap-3 p-8 text-center transition-colors hover:bg-slate-200/60 cursor-pointer"
                >
                  <ScanSearch className="h-10 w-10 text-slate-400" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-900">
                      Selecciona una fotografía o usa una muestra de prueba
                    </p>
                    <p className="text-xs text-slate-500">
                      Formatos soportados: JPG, PNG o WebP · Placas de automóvil y motocicleta
                    </p>
                  </div>
                </button>
              ) : (
                <img
                  src={
                    viewMode === "overlay" && detectionResult?.overlayDataUrl
                      ? detectionResult.overlayDataUrl
                      : sourceImageUrl
                  }
                  alt="Fotografía del vehículo analizado para detección de matrícula"
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-full object-contain"
                />
              )}

              {isAnalyzing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/55 text-white backdrop-blur-[2px]">
                  <Loader2 className="h-7 w-7 animate-spin" />
                  <span className="text-sm font-medium">
                    Ejecutando detección OBB, extracción ROI y OCR...
                  </span>
                </div>
              )}
            </div>

            {detectionResult && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Matrículas detectadas:{" "}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {detectionResult.plates.length}
                  </strong>
                </span>
                <span>
                  Tiempo de inferencia:{" "}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {detectionResult.processingTimeMs} ms
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Sample Gallery */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-900">
                Muestras de prueba colombianas
              </h3>
              <span className="text-xs text-slate-500">Prueba en un clic</span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {SAMPLE_VEHICLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleSampleLoad(sample.url)}
                  className="group flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30 disabled:opacity-50 cursor-pointer"
                >
                  <img
                    src={sample.url}
                    alt={sample.label}
                    referrerPolicy="no-referrer"
                    className="h-16 w-20 shrink-0 rounded object-cover bg-slate-100"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 group-hover:text-blue-800">
                      {sample.label}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {sample.caption}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: PDI Stages + OCR Validation + Next Stage CTA */}
        <div className="space-y-6 lg:col-span-6">
          {/* Multiple plates selector if >1 */}
          {detectionResult && detectionResult.plates.length > 1 && (
            <div className="flex items-center gap-2 border-b border-slate-200 pb-4">
              <span className="text-xs font-medium text-slate-600">Matrícula seleccionada:</span>
              <div className="flex flex-wrap gap-1.5">
                {detectionResult.plates.map((p, idx) => (
                  <button
                    key={`${p.plateText}-${idx}`}
                    type="button"
                    onClick={() => onSelectPlateIndex(idx)}
                    className={`rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      idx === selectedPlateIndex
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    #{idx + 1} · {p.plateText}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* PDI 4-stage visual pipeline */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Procesamiento Digital de Imágenes (ROI extraída)
                </h3>
                <p className="text-xs text-slate-500">
                  Rectificación de perspectiva · Escala de grises · CLAHE 8×8 · Binarización Otsu
                </p>
              </div>
            </div>

            {activePlate?.processedViews ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(
                    [
                      { key: "original", label: "Original ROI" },
                      { key: "gray", label: "Grises" },
                      { key: "clahe", label: "CLAHE" },
                      { key: "binary", label: "Otsu Binaria" },
                    ] as const
                  ).map((stage) => (
                    <div key={stage.key} className="space-y-1.5">
                      <div className="overflow-hidden rounded border border-slate-200 bg-slate-900">
                        <img
                          src={activePlate.processedViews![stage.key]}
                          alt={`Etapa PDI: ${stage.label}`}
                          referrerPolicy="no-referrer"
                          className="h-20 w-full object-contain"
                        />
                      </div>
                      <p className="text-center font-mono text-[11px] font-medium text-slate-600">
                        {stage.label}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Extracted Plate Result & Colombian Validation */}
                <div className="border-t border-slate-200 pt-4 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">Matrícula reconocida (OCR)</p>
                      <div className="mt-1 flex items-baseline gap-3">
                        <span className="font-mono text-3xl font-bold tracking-wider text-slate-900 tabular-nums">
                          {activePlate.plateText}
                        </span>
                        {activePlate.regionText && (
                          <span className="text-xs font-medium text-slate-500">
                            {activePlate.regionText}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-medium">
                      {activePlate.validFormat ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Formato colombiano válido
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-700">
                          <AlertCircle className="h-4 w-4" />
                          Lectura no verificada
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Structured metrics table (clean hairline grid, tabular numerals) */}
                  <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-500">Categoría</p>
                      <p className="mt-0.5 text-sm font-medium text-slate-900">
                        {activePlate.vehicleCategory}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Letras</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {activePlate.letters || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Dígitos</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {activePlate.digits || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Confianza OBB/OCR</p>
                      <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {(activePlate.confidence * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-slate-500">
                {detectionResult && detectionResult.plates.length === 0
                  ? detectionResult.notes || "No se detectaron matrículas en la fotografía."
                  : "Los recortes de ROI y filtros de procesamiento digital aparecerán aquí tras analizar una fotografía."}
              </div>
            )}
          </div>

          {/* Direct / Editable Plate Verification + SIMIT Handoff */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <label
                htmlFor="plate-input"
                className="block text-sm font-medium text-slate-900"
              >
                Placa para consulta en SIMIT
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                Se completa automáticamente desde el OCR o puedes ajustarla manualmente antes de
                buscar en el SIMIT.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="plate-input"
                type="text"
                maxLength={7}
                value={activePlateText}
                onChange={(e) =>
                  onPlateTextChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                }
                placeholder="Ej. BNZ320"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-semibold uppercase tracking-widest text-slate-900 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none sm:max-w-[200px]"
              />

              <button
                type="button"
                disabled={!cleanManualPlate || cleanManualPlate.length < 5}
                onClick={onProceedToSimit}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Consultar placa en SIMIT
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {cleanManualPlate.length > 0 && (
              <p className="text-xs text-slate-500">
                Formato detectado:{" "}
                <span className={isManualValid ? "font-medium text-emerald-700" : "font-medium text-amber-700"}>
                  {isManualValid
                    ? /^[A-Z]{3}[0-9]{3}$/.test(cleanManualPlate)
                      ? "Estándar Automóvil (3 letras + 3 dígitos)"
                      : "Estándar Motocicleta (3 letras + 2 dígitos + 1 letra)"
                    : "Formato no estándar (puedes consultar igualmente)"}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
