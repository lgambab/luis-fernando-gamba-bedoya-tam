import { useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  FileText,
  MessageSquareCode,
  Send,
  Trash2,
  Upload,
} from "lucide-react";

type CircuitSubtab = "chat" | "rag";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  classification?: "VALIDO" | "INVALIDO";
}

interface IndexedDocState {
  docId: string;
  filename: string;
  description: string;
  totalPages: number;
  chunkCount: number;
}

interface DocSource {
  page: number;
  excerpt: string;
}

interface DocMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: DocSource[];
}

const EXAMPLE_PROMPTS = [
  "¿Qué establece la ley de Ohm y cómo se calcula la potencia?",
  "Calcula la corriente para 12 V y una resistencia de 4 ohmios.",
  "¿Qué diferencia funcional hay entre un BJT y un MOSFET?",
  "¿Quién ganó el mundial de fútbol de 2018? (Prueba guardrail)",
];

export function CircuitAiView() {
  const [subtab, setSubtab] = useState<CircuitSubtab>("chat");

  // Chat 1: Circuitos y Dispositivos
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");

  // Chat 2: Consulta Documental RAG
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docDescription, setDocDescription] = useState("");
  const [indexing, setIndexing] = useState(false);
  const [ragError, setRagError] = useState("");
  const [activeDoc, setActiveDoc] = useState<IndexedDocState | null>(null);
  const [docMessages, setDocMessages] = useState<DocMessage[]>([]);
  const [docQuestion, setDocQuestion] = useState("");
  const [docAsking, setDocAsking] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const sendCircuitQuestion = async (overrideText?: string) => {
    const q = (overrideText ?? question).trim();
    if (!q || chatLoading) return;

    setChatError("");
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: q,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setQuestion("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/circuitai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          history: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error consultando a CircuitAI.");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: data.answer,
          classification: data.classification,
        },
      ]);
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Error al consultar CircuitAI."
      );
    } finally {
      setChatLoading(false);
    }
  };

  const handleIndexPdf = async () => {
    setRagError("");
    if (!selectedFile) {
      setRagError("Selecciona un archivo PDF primero.");
      return;
    }
    if (!docDescription.trim()) {
      setRagError("Ingresa una breve descripción del documento PDF.");
      return;
    }

    setIndexing(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Error leyendo el archivo."));
        reader.readAsDataURL(selectedFile);
      });

      const res = await fetch("/api/circuitai/pdf/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: selectedFile.name,
          description: docDescription.trim(),
          base64Data,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo indexar el PDF.");
      }
      setActiveDoc(data as IndexedDocState);
      setDocMessages([]);
    } catch (err) {
      setRagError(
        err instanceof Error ? err.message : "Error procesando el PDF."
      );
    } finally {
      setIndexing(false);
    }
  };

  const sendDocQuestion = async () => {
    const q = docQuestion.trim();
    if (!q || !activeDoc || docAsking) return;
    setRagError("");
    const userMsg: DocMessage = {
      id: `${Date.now()}-du`,
      role: "user",
      content: q,
    };
    setDocMessages((prev) => [...prev, userMsg]);
    setDocQuestion("");
    setDocAsking(true);

    try {
      const res = await fetch("/api/circuitai/pdf/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docId: activeDoc.docId,
          question: q,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error consultando el documento.");
      }
      setDocMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-da`,
          role: "assistant",
          content: data.answer,
          sources: data.sources,
        },
      ]);
    } catch (err) {
      setRagError(
        err instanceof Error ? err.message : "Error consultando el documento."
      );
    } finally {
      setDocAsking(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Subtab Bar */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setSubtab("chat")}
          className={`flex-1 min-w-52 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            subtab === "chat"
              ? "bg-emerald-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          1. Circuitos y Dispositivos
        </button>
        <button
          type="button"
          onClick={() => setSubtab("rag")}
          className={`flex-1 min-w-52 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            subtab === "rag"
              ? "bg-blue-600 text-white"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          2. Consulta Documental (RAG sobre PDF)
        </button>
      </div>

      {subtab === "chat" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Reference Column */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquareCode className="w-5 h-5 text-emerald-600" />
              <h3 className="text-base font-bold text-slate-900">
                Asistente CircuitAI
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Clasifica primero cada consulta con un filtro temático (
              <code>VALIDO</code> / <code>INVALIDO</code>) y responde
              únicamente preguntas relacionadas con circuitos eléctricos y
              dispositivos electrónicos.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1.5">
              <p className="font-bold text-slate-900">Temario de referencia</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Ley de Ohm (V = I · R) y Potencia eléctrica (P = V · I)</li>
                <li>Leyes de Kirchhoff de Corrientes (LCK) y Voltajes (LVK)</li>
                <li>Transistores BJT (Base, Colector, Emisor)</li>
                <li>Transistores MOSFET (Gate, Drain, Source, control por Vgs)</li>
              </ul>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Preguntas de prueba rápida:
              </p>
              <div className="space-y-1.5">
                {EXAMPLE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => sendCircuitQuestion(p)}
                    className="w-full text-left rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs text-slate-700 transition-colors cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Chat Panel */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col min-h-[480px]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <span className="text-sm font-bold text-slate-900">
                Conversación Técnica
              </span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setChatError("");
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpiar
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="flex h-full min-h-60 items-center justify-center text-center text-xs text-slate-400">
                  Formula una pregunta sobre circuitos eléctricos, Ley de Ohm,
                  Kirchhoff, BJT o MOSFET.
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${
                      m.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-4 py-3 text-sm space-y-1.5 ${
                        m.role === "user"
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-800"
                      }`}
                    >
                      {m.role === "assistant" && m.classification && (
                        <div>
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                              m.classification === "VALIDO"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            Guardrail: {m.classification}
                          </span>
                        </div>
                      )}
                      <div className="whitespace-pre-wrap leading-relaxed">
                        {m.content}
                      </div>
                    </div>
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="text-xs text-slate-500">
                  Evaluando temario y generando respuesta...
                </div>
              )}
            </div>

            {chatError && (
              <div className="mx-5 mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{chatError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendCircuitQuestion();
              }}
              className="border-t border-slate-200 p-3 flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Escribe tu pregunta sobre circuitos o dispositivos..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={chatLoading || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Enviar
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left PDF Uploader & Indexer */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900">
                Documento PDF (RAG)
              </h3>
            </div>

            {activeDoc ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 space-y-2">
                <div className="flex items-start gap-2">
                  <FileText className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950 space-y-0.5">
                    <p className="font-bold break-all">{activeDoc.filename}</p>
                    <p>
                      {activeDoc.totalPages} páginas · {activeDoc.chunkCount}{" "}
                      fragmentos indexados
                    </p>
                    <p className="text-emerald-800">{activeDoc.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDoc(null);
                    setDocMessages([]);
                    setSelectedFile(null);
                    setDocDescription("");
                  }}
                  className="w-full rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 py-1.5 text-xs font-semibold text-emerald-800 cursor-pointer"
                >
                  Retirar documento
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Archivo PDF
                  </label>
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-3 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    {selectedFile ? selectedFile.name : "Seleccionar archivo PDF"}
                  </button>
                  <input
                    ref={pdfInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setSelectedFile(f);
                      setRagError("");
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción obligatoria del documento
                  </label>
                  <textarea
                    rows={3}
                    value={docDescription}
                    onChange={(e) => setDocDescription(e.target.value)}
                    placeholder="Ej: Parcial 1 de Teoría del Aprendizaje de Máquina o guía de laboratorio de amplificadores."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <button
                  type="button"
                  disabled={indexing}
                  onClick={handleIndexPdf}
                  className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  {indexing ? "Extrayendo e indexando..." : "Procesar documento"}
                </button>
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Pipeline RAG: extracción de texto por páginas, segmentación con
              solapamiento (1500/300), embeddings semánticos y recuperación
              híbrida con expansión de fragmentos vecinos.
            </p>
          </div>

          {/* Right Document Q&A */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col min-h-[480px]">
            <div className="border-b border-slate-200 px-5 py-3">
              <span className="text-sm font-bold text-slate-900">
                Consultas sobre el Documento
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {!activeDoc ? (
                <div className="flex h-full min-h-60 items-center justify-center text-center text-xs text-slate-400">
                  Carga y procesa un PDF en el panel izquierdo para iniciar la
                  consulta documental.
                </div>
              ) : docMessages.length === 0 ? (
                <div className="flex h-full min-h-60 items-center justify-center text-center text-xs text-slate-400">
                  Documento listo ({activeDoc.filename}). Escribe una pregunta
                  específica sobre su contenido.
                </div>
              ) : (
                docMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${
                      m.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-xl px-4 py-3 text-sm space-y-2 ${
                        m.role === "user"
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 bg-slate-50 text-slate-800"
                      }`}
                    >
                      <div className="whitespace-pre-wrap leading-relaxed">
                        {m.content}
                      </div>
                      {m.sources && m.sources.length > 0 && (
                        <details className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                          <summary className="cursor-pointer font-semibold text-blue-700">
                            Información recuperada ({m.sources.length}{" "}
                            fragmentos)
                          </summary>
                          <div className="mt-2 space-y-2 max-h-56 overflow-y-auto">
                            {m.sources.map((src, sIdx) => (
                              <div
                                key={sIdx}
                                className="rounded border border-slate-100 bg-slate-50 p-2 text-[11px] text-slate-700"
                              >
                                <p className="font-bold text-slate-900 mb-0.5">
                                  Página {src.page}
                                </p>
                                <p className="leading-relaxed">{src.excerpt}</p>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  </div>
                ))
              )}
              {docAsking && (
                <div className="text-xs text-slate-500">
                  Buscando fragmentos relevantes y redactando respuesta...
                </div>
              )}
            </div>

            {ragError && (
              <div className="mx-5 mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{ragError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendDocQuestion();
              }}
              className="border-t border-slate-200 p-3 flex gap-2"
            >
              <input
                type="text"
                disabled={!activeDoc}
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder={
                  activeDoc
                    ? `Pregunta sobre ${activeDoc.filename}...`
                    : "Procesa un documento PDF primero..."
                }
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!activeDoc || docAsking || !docQuestion.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Consultar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
