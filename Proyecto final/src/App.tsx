import { useState } from "react";
import { PlateDetectorStage } from "./components/PlateDetectorStage";
import { RagAssistantStage } from "./components/RagAssistantStage";
import { SimitSearchStage } from "./components/SimitSearchStage";
import type {
  IndexedPdfMeta,
  PipelineStage,
  PlateDetectionResult,
  RagChatMessage,
  SimitContratoV11,
  SimitInfraction,
} from "./types/pipeline";

export default function App() {
  const [stage, setStage] = useState<PipelineStage>("detect");

  // Stage 01: Vision & OCR state
  const [sourceImageUrl, setSourceImageUrl] = useState<string | null>(null);
  const [detectionResult, setDetectionResult] = useState<PlateDetectionResult | null>(null);
  const [selectedPlateIndex, setSelectedPlateIndex] = useState(0);
  const [activePlateText, setActivePlateText] = useState("");

  // Stage 02: SIMIT Playwright WebSearch state (Contrato v1.1)
  const [simitSourceMode, setSimitSourceMode] = useState<"portal_oficial" | "simulado">(
    "portal_oficial"
  );
  const [simitResult, setSimitResult] = useState<SimitContratoV11 | null>(null);
  const [isSearchingSimit, setIsSearchingSimit] = useState(false);
  const [simitError, setSimitError] = useState<string | null>(null);
  const [infractions, setInfractions] = useState<SimitInfraction[]>([]);

  // Stage 03: PDF RAG state
  const [activePdf, setActivePdf] = useState<IndexedPdfMeta | null>(null);
  const [ragMessages, setRagMessages] = useState<RagChatMessage[]>([]);

  const selectedPlate = detectionResult?.plates[selectedPlateIndex] ?? null;

  function handleDetectionComplete(result: PlateDetectionResult) {
    setDetectionResult(result);
    setSelectedPlateIndex(0);
    const first = result.plates[0];
    if (first && first.plateText !== "NO RECONOCIDA") {
      setActivePlateText(first.plateText);
    }
  }

  function handleSelectPlateIndex(idx: number) {
    setSelectedPlateIndex(idx);
    const chosen = detectionResult?.plates[idx];
    if (chosen && chosen.plateText !== "NO RECONOCIDA") {
      setActivePlateText(chosen.plateText);
    }
  }

  async function runSimitSearch(
    plateOverride?: string,
    options?: { sourceMode?: "portal_oficial" | "simulado"; forceRefresh?: boolean }
  ) {
    const targetPlate = (plateOverride ?? activePlateText).trim().toUpperCase();
    if (!targetPlate) return;

    const effectiveMode = options?.sourceMode ?? simitSourceMode;
    setActivePlateText(targetPlate);
    setIsSearchingSimit(true);
    setSimitError(null);

    try {
      const res = await fetch("/api/simit/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plate: targetPlate,
          sourceMode: effectiveMode,
          forceRefresh: Boolean(options?.forceRefresh),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al consultar SIMIT.");
      }

      const contrato = data as SimitContratoV11;
      setSimitResult(contrato);

      // Sync extracted SIMIT infractions directly into the RAG context
      if (contrato.infracciones && contrato.infracciones.length > 0) {
        const mapped: SimitInfraction[] = contrato.infracciones.map((inf, idx) => ({
          id: `${inf.codigo_infraccion || "SIN"}-${inf.numero || idx}-${Date.now()}`,
          code: inf.codigo_infraccion || "N/D",
          description:
            inf.descripcion || `${inf.tipo_registro} #${inf.numero || "sin número"}`,
          status: inf.estado || "Pendiente",
          amountCop:
            inf.valor_a_pagar !== null
              ? `$ ${inf.valor_a_pagar.toLocaleString("es-CO")}`
              : inf.valor !== null
              ? `$ ${inf.valor.toLocaleString("es-CO")}`
              : "Por liquidar",
          date: inf.fecha || "Sin fecha",
          authority: inf.secretaria || "SIMIT",
          numero: inf.numero || undefined,
          tipoRegistro: inf.tipo_registro,
        }));
        setInfractions(mapped);
      } else if (contrato.estado_consulta === "SIN_INFRACCIONES") {
        setInfractions([]);
      }
    } catch (err) {
      setSimitError(err instanceof Error ? err.message : "Error en consulta web SIMIT.");
    } finally {
      setIsSearchingSimit(false);
    }
  }

  function handleProceedToSimit() {
    setStage("simit");
    void runSimitSearch(activePlateText, { sourceMode: simitSourceMode });
  }

  function handleResetAll() {
    setStage("detect");
    setSourceImageUrl(null);
    setDetectionResult(null);
    setSelectedPlateIndex(0);
    setActivePlateText("");
    setSimitResult(null);
    setSimitError(null);
    setInfractions([]);
    setRagMessages([]);
  }

  const stageTabs: Array<{ id: PipelineStage; label: string; meta: string }> = [
    {
      id: "detect",
      label: "01. Detección YOLO & OCR",
      meta: activePlateText ? `Placa ${activePlateText}` : "Sin imagen",
    },
    {
      id: "simit",
      label: "02. Búsqueda Web SIMIT",
      meta: simitResult ? simitResult.estado_consulta : "Pendiente",
    },
    {
      id: "rag",
      label: "03. Asistente Legal RAG",
      meta: activePdf ? `${activePdf.totalPages} págs.` : "Sin PDF",
    },
  ];

  const simitSummaryText = simitResult
    ? `Estado SIMIT: ${simitResult.estado_consulta} (${simitResult.fuente.origen}), infracciones extraídas: ${simitResult.cantidad_extraida ?? 0}`
    : "";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setStage("detect");
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            PlacaSIMIT
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setStage("detect")}
              className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
                stage === "detect" ? "text-slate-900 underline underline-offset-4" : ""
              }`}
            >
              Detección
            </button>
            <button
              type="button"
              onClick={() => setStage("simit")}
              className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
                stage === "simit" ? "text-slate-900 underline underline-offset-4" : ""
              }`}
            >
              Consulta SIMIT
            </button>
            <button
              type="button"
              onClick={() => setStage("rag")}
              className={`transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer ${
                stage === "rag" ? "text-slate-900 underline underline-offset-4" : ""
              }`}
            >
              Asistente RAG
            </button>
            <a
              href="https://www.fcm.org.co/simit/#/home-public"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Portal SIMIT
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleResetAll}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reiniciar flujo
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Stage Switcher */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-3">
          <div
            role="tablist"
            aria-label="Etapas del sistema de reconocimiento y consulta"
            className="grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {stageTabs.map((tab) => {
              const active = stage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStage(tab.id)}
                  className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-blue-700 bg-blue-50/60 text-slate-900"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  <span className="text-sm font-semibold whitespace-nowrap truncate">
                    {tab.label}
                  </span>
                  <span className="ml-3 font-mono text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                    {tab.meta}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        {stage === "detect" && (
          <PlateDetectorStage
            sourceImageUrl={sourceImageUrl}
            detectionResult={detectionResult}
            selectedPlateIndex={selectedPlateIndex}
            activePlateText={activePlateText}
            onImageSelected={setSourceImageUrl}
            onDetectionComplete={handleDetectionComplete}
            onSelectPlateIndex={handleSelectPlateIndex}
            onPlateTextChange={setActivePlateText}
            onProceedToSimit={handleProceedToSimit}
          />
        )}

        {stage === "simit" && (
          <SimitSearchStage
            plate={activePlateText}
            searchResult={simitResult}
            infractions={infractions}
            isSearching={isSearchingSimit}
            searchError={simitError}
            sourceMode={simitSourceMode}
            onSourceModeChange={setSimitSourceMode}
            onRunSearch={(p, opts) => void runSimitSearch(p, opts)}
            onAddInfraction={(inf) => setInfractions((prev) => [...prev, inf])}
            onRemoveInfraction={(id) =>
              setInfractions((prev) => prev.filter((item) => item.id !== id))
            }
            onProceedToRag={() => setStage("rag")}
          />
        )}

        {stage === "rag" && (
          <RagAssistantStage
            plate={activePlateText}
            vehicleCategory={selectedPlate?.vehicleCategory ?? "No verificada"}
            simitSummaryText={simitSummaryText}
            infractions={infractions}
            activePdf={activePdf}
            messages={ragMessages}
            onPdfIndexed={(meta) => {
              setActivePdf(meta);
              setRagMessages([]);
            }}
            onRemovePdf={() => {
              setActivePdf(null);
              setRagMessages([]);
            }}
            onClearChat={() => setRagMessages([])}
            onAppendMessages={(newMsgs) =>
              setRagMessages((prev) => [...prev, ...newMsgs])
            }
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            PlacaSIMIT · Proyecto Teoría de Aprendizaje de Máquinas (Detección OBB, OCR, SIMIT y
            RAG Documental)
          </span>
          <span className="font-mono">Normativa Colombia · Ley 769 de 2002 / SIMIT</span>
        </div>
      </footer>
    </div>
  );
}
