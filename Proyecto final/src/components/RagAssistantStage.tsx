import React, { useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileUp,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type {
  IndexedPdfMeta,
  RagChatMessage,
  SimitInfraction,
} from "../types/pipeline";
import { SimpleMarkdown } from "../utils/markdown";
import { extractPdfPagesClient, type ExtractedPdfPage } from "../utils/pdfExtractor";

interface RagAssistantStageProps {
  plate: string;
  vehicleCategory: string;
  simitSummaryText: string;
  infractions: SimitInfraction[];
  activePdf: IndexedPdfMeta | null;
  messages: RagChatMessage[];
  onPdfIndexed: (meta: IndexedPdfMeta) => void;
  onRemovePdf: () => void;
  onClearChat: () => void;
  onAppendMessages: (newMessages: RagChatMessage[]) => void;
}

export function RagAssistantStage({
  plate,
  vehicleCategory,
  simitSummaryText,
  infractions,
  activePdf,
  messages,
  onPdfIndexed,
  onRemovePdf,
  onClearChat,
  onAppendMessages,
}: RagAssistantStageProps) {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexingProgress, setIndexingProgress] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [questionInput, setQuestionInput] = useState("");
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});

  async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
    const raw = await res.text();
    try {
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      return {
        error: `El servidor respondió HTTP ${res.status} con formato inesperado.`,
      };
    }
  }

  async function indexViaBatches(
    filename: string,
    totalPages: number,
    pages: ExtractedPdfPage[]
  ): Promise<IndexedPdfMeta> {
    const startRes = await fetch("/api/rag/index-start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, totalPages }),
    });
    const startData = await parseJsonSafe(startRes);
    if (!startRes.ok || typeof startData.docId !== "string") {
      throw new Error(String(startData.error || "No se pudo iniciar la indexación del PDF."));
    }
    const docId = startData.docId;

    let currentBatch: ExtractedPdfPage[] = [];
    let currentBytes = 0;
    let processedPages = 0;

    const flushBatch = async () => {
      if (currentBatch.length === 0) return;
      const batchToSend = currentBatch;
      currentBatch = [];
      currentBytes = 0;

      const batchRes = await fetch("/api/rag/index-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docId, pages: batchToSend }),
      });
      const batchData = await parseJsonSafe(batchRes);
      if (!batchRes.ok) {
        throw new Error(String(batchData.error || "Error indexando lote de páginas."));
      }
      processedPages += batchToSend.length;
      setIndexingProgress(`Indexando ${processedPages}/${pages.length} págs...`);
    };

    for (const p of pages) {
      currentBatch.push(p);
      currentBytes += p.text.length;
      if (currentBatch.length >= 20 || currentBytes >= 120_000) {
        await flushBatch();
      }
    }
    await flushBatch();

    const finishRes = await fetch("/api/rag/index-finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ docId }),
    });
    const finishData = await parseJsonSafe(finishRes);
    if (!finishRes.ok) {
      throw new Error(String(finishData.error || "Error finalizando la indexación del PDF."));
    }
    return finishData as unknown as IndexedPdfMeta;
  }

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setUploadError("Solo se permiten archivos PDF (.pdf).");
      if (pdfInputRef.current) pdfInputRef.current.value = "";
      return;
    }

    setIsIndexing(true);
    setIndexingProgress("Leyendo PDF...");
    setUploadError(null);

    try {
      let clientExtracted: Awaited<ReturnType<typeof extractPdfPagesClient>> | null = null;
      let clientExtractFailed = false;

      try {
        clientExtracted = await extractPdfPagesClient(file, (page, total) => {
          setIndexingProgress(`Extrayendo texto (${page}/${total})...`);
        });
      } catch {
        clientExtractFailed = true;
      }

      if (!clientExtractFailed && clientExtracted) {
        if (clientExtracted.pages.length === 0 || clientExtracted.totalChars < 25) {
          throw new Error(
            "El PDF no contiene texto extraíble (posiblemente es un documento escaneado sin capa OCR). Sube un PDF con texto seleccionable."
          );
        }
        setIndexingProgress(`Indexando 0/${clientExtracted.pages.length} págs...`);
        const meta = await indexViaBatches(
          file.name,
          clientExtracted.totalPages,
          clientExtracted.pages
        );
        onPdfIndexed(meta);
        return;
      }

      // Fallback: direct multipart upload if client extraction could not run
      if (file.size > 20 * 1024 * 1024) {
        throw new Error(
          "El PDF supera los 20 MB y no pudo procesarse localmente en el navegador."
        );
      }

      setIndexingProgress("Subiendo PDF al servidor...");
      const formData = new FormData();
      formData.append("pdf", file);
      const res = await fetch("/api/rag/upload", {
        method: "POST",
        body: formData,
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(String(data.error || "Error al indexar el archivo PDF."));
      }
      onPdfIndexed(data as unknown as IndexedPdfMeta);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "No se pudo procesar el PDF.";
      const friendlyMsg =
        rawMsg.toLowerCase().includes("failed to fetch") ||
        rawMsg.toLowerCase().includes("networkerror")
          ? "No se pudo completar la conexión con el servidor al subir el PDF. Verifica tu conexión o intenta con un PDF más liviano / con texto seleccionable."
          : rawMsg;
      setUploadError(friendlyMsg);
    } finally {
      setIsIndexing(false);
      setIndexingProgress(null);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  async function handleLoadSampleManual() {
    setIsIndexing(true);
    setUploadError(null);
    try {
      const res = await fetch("/api/rag/load-sample", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo cargar el manual de ejemplo.");
      }
      onPdfIndexed(data as IndexedPdfMeta);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Error cargando manual.");
    } finally {
      setIsIndexing(false);
    }
  }

  async function handleDeleteDoc() {
    if (!activePdf) return;
    try {
      await fetch(`/api/rag/document/${encodeURIComponent(activePdf.docId)}`, {
        method: "DELETE",
      });
    } catch {
      // Ignore cleanup errors
    }
    onRemovePdf();
  }

  async function sendQuestion(promptText: string) {
    const clean = promptText.trim();
    if (!clean || !activePdf || isAsking) return;

    const userMsg: RagChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: clean,
    };

    onAppendMessages([userMsg]);
    setQuestionInput("");
    setIsAsking(true);

    try {
      const res = await fetch("/api/rag/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docId: activePdf.docId,
          question: clean,
          simitContext: {
            plate,
            vehicleCategory,
            webSearchSummary: simitSummaryText,
            infractions: infractions.map((i) => ({
              code: i.code,
              description: i.description,
              status: i.status,
              amountCop: i.amountCop,
              date: i.date,
              authority: i.authority,
            })),
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al consultar el documento.");
      }

      const assistantMsg: RagChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.answer,
        scopeStatus: data.scopeStatus,
        citations: data.citations ?? [],
        pagesCited: data.pagesCited ?? [],
        diagnostics: data.diagnostics,
      };
      onAppendMessages([assistantMsg]);
    } catch (err) {
      onAppendMessages([
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: err instanceof Error ? err.message : "Error interno en consulta RAG.",
          error: true,
        },
      ]);
    } finally {
      setIsAsking(false);
    }
  }

  const suggestedQuestions = infractions.length
    ? [
        `¿Cómo debo proceder ante la infracción ${infractions[0].code} de la placa ${plate || "consultada"}?`,
        `¿Qué plazos tengo para descuento del 50% o 25% con curso pedagógico según el PDF?`,
        `¿Cómo puedo impugnar el comparendo ${infractions[0].code} o solicitar prescripción?`,
      ]
    : [
        `¿Cómo proceder si la placa ${plate || "consultada"} presenta un comparendo o fotomulta en SIMIT?`,
        "¿Cuáles son los plazos para obtener descuento del 50% y 25% mediante curso pedagógico?",
        "¿Cuándo prescribe una multa de tránsito y qué requisitos pide la ley según el documento?",
      ];

  return (
    <section aria-labelledby="stage-rag-title" className="space-y-8">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Etapa 03 · RAG Documental Acotado al SIMIT
          </p>
          <h2
            id="stage-rag-title"
            className="mt-1 text-2xl font-semibold tracking-tight text-slate-900"
          >
            Asistente Jurídico-Procedimental sobre PDF
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Consulta basada en recuperación híbrida (embeddings vectoriales + coincidencia léxica)
            y citas verificadas por página. Las preguntas están restringidas estrictamente a los
            hallazgos del SIMIT y las normas del PDF cargado.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left column: PDF Ingestion, Active SIMIT Scope & Technical Diagnostics */}
        <aside className="space-y-6 lg:col-span-4">
          {/* PDF Loader Card */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">Documento normativo (PDF)</h3>
            </div>

            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handlePdfUpload}
              className="hidden"
            />

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isIndexing}
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {isIndexing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
                {isIndexing ? (indexingProgress || "Indexando PDF...") : "Subir documento PDF"}
              </button>

              <button
                type="button"
                disabled={isIndexing}
                onClick={() => void handleLoadSampleManual()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Cargar Manual Ley 769 / SIMIT de ejemplo
              </button>
            </div>

            {uploadError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{uploadError}</span>
              </div>
            )}

            {activePdf ? (
              <div className="space-y-3 border-t border-slate-100 pt-4 text-xs">
                <div>
                  <p className="text-slate-500">Archivo activo</p>
                  <p className="mt-0.5 font-medium text-slate-900 break-all">
                    {activePdf.filename}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-slate-500">Páginas</p>
                    <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {activePdf.totalPages}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Fragmentos</p>
                    <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {activePdf.totalChunks}
                    </p>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  Indexación vectorial: <span className="font-mono">gemini-embedding-2</span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDeleteDoc()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Retirar PDF
                  </button>
                  <button
                    type="button"
                    onClick={onClearChat}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpiar chat
                  </button>
                </div>
              </div>
            ) : (
              <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                Sube el Código Nacional de Tránsito, un manual de comparendos o el documento legal
                de referencia para habilitar las consultas.
              </p>
            )}
          </div>

          {/* Linked SIMIT Scope Card */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Alcance vinculado del SIMIT
            </h3>
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Matrícula activa</span>
                <span className="font-mono font-semibold text-slate-900">
                  {plate || "Sin placa"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Comparendos vinculados</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {infractions.length}
                </span>
              </div>
            </div>

            {infractions.length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                {infractions.map((inf) => (
                  <div key={inf.id} className="text-xs text-slate-700">
                    <span className="font-mono font-semibold text-slate-900">{inf.code}</span>
                    <span className="text-slate-400"> · </span>
                    <span>{inf.status}</span>
                  </div>
                ))}
              </div>
            )}

            <label className="flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDiagnostics}
                onChange={(e) => setShowDiagnostics(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Diagnóstico técnico documental
            </label>
          </div>
        </aside>

        {/* Right column: Scoped Chat Interface */}
        <div className="lg:col-span-8">
          <div className="flex min-h-[540px] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Consulta documental restringida al SIMIT
                </h3>
                <p className="text-xs text-slate-500">
                  Preguntas fuera de las infracciones o del PDF son bloqueadas por el filtro de alcance.
                </p>
              </div>
            </div>

            {/* Chat message history */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5 max-h-[520px]">
              {messages.length === 0 ? (
                <div className="space-y-6 py-8">
                  <div className="text-center space-y-2 max-w-lg mx-auto">
                    <p className="text-sm font-medium text-slate-900">
                      {activePdf
                        ? "Documento indexado. Pregunta cómo proceder ante las infracciones del SIMIT."
                        : "Carga un documento PDF en el panel izquierdo para iniciar la consulta."}
                    </p>
                    <p className="text-xs text-slate-500">
                      Cada respuesta incluye únicamente información verificada del PDF con su
                      número de página correspondiente.
                    </p>
                  </div>

                  {activePdf && (
                    <div className="space-y-2 max-w-xl mx-auto">
                      <p className="text-xs font-medium text-slate-500 text-center">
                        Consultas sugeridas según tu contexto SIMIT:
                      </p>
                      <div className="space-y-2">
                        {suggestedQuestions.map((q, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void sendQuestion(q)}
                            className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const citationsOpen = !!expandedCitations[msg.id];
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-lg px-4 py-3 text-sm ${
                          isUser
                            ? "bg-slate-900 text-white"
                            : msg.error
                            ? "border border-red-200 bg-red-50 text-red-900"
                            : msg.scopeStatus === "out_of_scope"
                            ? "border border-amber-200 bg-amber-50 text-amber-950"
                            : "border border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        {msg.scopeStatus === "out_of_scope" && (
                          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                            <ShieldAlert className="h-4 w-4" />
                            Consulta fuera de alcance SIMIT
                          </div>
                        )}

                        {isUser ? (
                          <p className="leading-relaxed">{msg.content}</p>
                        ) : (
                          <SimpleMarkdown content={msg.content} />
                        )}

                        {/* Verified Textual Evidence Accordion */}
                        {!isUser && msg.citations && msg.citations.length > 0 && (
                          <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCitations((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                            >
                              {citationsOpen ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              Evidencia textual verificada (Págs.{" "}
                              {msg.pagesCited?.join(", ") || "—"})
                            </button>

                            {citationsOpen && (
                              <div className="mt-2.5 space-y-2">
                                {msg.citations.map((cit, idx) => (
                                  <div
                                    key={`${msg.id}-cit-${idx}`}
                                    className="rounded border border-slate-200 bg-white p-3 text-xs text-slate-700"
                                  >
                                    <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                                      <span className="font-semibold text-slate-900">
                                        Página {cit.page}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">
                                        Relevancia {(cit.score * 100).toFixed(1)}%
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="tabular-nums">
                                        Semántica {cit.semanticScore.toFixed(3)} / Léxica{" "}
                                        {cit.lexicalScore.toFixed(3)}
                                      </span>
                                    </div>
                                    <p className="leading-relaxed text-slate-600">{cit.excerpt}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Optional Technical Diagnostics */}
                        {!isUser && showDiagnostics && msg.diagnostics && (
                          <div className="mt-2.5 border-t border-slate-200 pt-2.5">
                            <p className="mb-1 font-mono text-[11px] font-semibold text-slate-600">
                              Diagnóstico técnico RAG
                            </p>
                            <pre className="overflow-x-auto rounded bg-slate-900 p-2.5 font-mono text-[11px] text-slate-100">
                              {JSON.stringify(msg.diagnostics, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {isAsking && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                  <span>Verificando alcance SIMIT, recuperando fragmentos y citando páginas...</span>
                </div>
              )}
            </div>

            {/* Chat input bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(questionInput);
              }}
              className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 p-3.5"
            >
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                disabled={!activePdf || isAsking}
                placeholder={
                  activePdf
                    ? `Pregunta cómo proceder ante el resultado del SIMIT (${plate || "placa"})...`
                    : "Carga primero un documento PDF para habilitar la consulta..."
                }
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
              />
              <button
                type="submit"
                disabled={!activePdf || isAsking || !questionInput.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Consultar
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
