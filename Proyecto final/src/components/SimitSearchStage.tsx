import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type {
  SimitContratoV11,
  SimitEstadoConsulta,
  SimitInfraction,
} from "../types/pipeline";

interface SimitSearchStageProps {
  plate: string;
  searchResult: SimitContratoV11 | null;
  infractions: SimitInfraction[];
  isSearching: boolean;
  searchError: string | null;
  sourceMode: "portal_oficial" | "simulado";
  onSourceModeChange: (mode: "portal_oficial" | "simulado") => void;
  onRunSearch: (plateOverride?: string, options?: { sourceMode?: "portal_oficial" | "simulado"; forceRefresh?: boolean }) => void;
  onAddInfraction: (infraction: SimitInfraction) => void;
  onRemoveInfraction: (id: string) => void;
  onProceedToRag: () => void;
}

const SIMULATED_CASES = [
  { code: "MULTI01", label: "MULTI01 · 3 registros (C02, D12, B01)" },
  { code: "UNA0001", label: "UNA0001 · 1 comparendo (C02)" },
  { code: "ACUERD1", label: "ACUERD1 · Solo acuerdos de pago" },
  { code: "SINREG1", label: "SINREG1 · Sin infracciones" },
  { code: "PARCIA1", label: "PARCIA1 · Extracción parcial" },
  { code: "CAPTCHA1", label: "CAPTCHA1 · Verificación humana" },
];

const OFFICIAL_SIMIT_PRESETS: Array<Omit<SimitInfraction, "id">> = [
  {
    code: "C29",
    description: "Conducir un vehículo a velocidad superior a la máxima permitida (Fotomulta SAST)",
    status: "Notificada (Fotomulta)",
    amountCop: "$650.000",
    date: "2026-10-14",
    authority: "Secretaría de Movilidad de Bogotá",
  },
  {
    code: "C02",
    description: "Estacionar un vehículo en sitios prohibidos",
    status: "Pendiente de pago",
    amountCop: "$650.000",
    date: "2026-09-03",
    authority: "Secretaría de Movilidad de Medellín",
  },
  {
    code: "D04",
    description: "No detenerse ante una luz roja o amarilla de semáforo o señal de PARE",
    status: "En cobro coactivo",
    amountCop: "$1.300.000",
    date: "2025-11-22",
    authority: "Organismo de Tránsito Municipal",
  },
  {
    code: "C14",
    description: "Transitar por sitios restringidos o en horas prohibidas (Pico y Placa)",
    status: "Pendiente de pago",
    amountCop: "$650.000",
    date: "2026-11-08",
    authority: "Secretaría Distrital de Movilidad",
  },
];

function formatCop(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `$ ${value.toLocaleString("es-CO")}`;
}

function getEstadoBanner(estado: SimitEstadoConsulta): {
  title: string;
  tone: "success" | "warning" | "error";
} {
  switch (estado) {
    case "SIN_INFRACCIONES":
      return { title: "SIN_INFRACCIONES · El SIMIT confirma ausencia de multas y comparendos", tone: "success" };
    case "CON_INFRACCIONES":
      return { title: "CON_INFRACCIONES · Infracciones extraídas del SIMIT", tone: "warning" };
    case "SOLO_ACUERDOS_PAGO":
      return { title: "SOLO_ACUERDOS_PAGO · Sin comparendos nuevos, con acuerdos de pago vigentes", tone: "warning" };
    case "EXTRACCION_PARCIAL":
      return { title: "EXTRACCION_PARCIAL · Extracción incompleta; no equivale a «sin multas»", tone: "warning" };
    case "REQUIERE_INTERVENCION_HUMANA":
      return { title: "REQUIERE_INTERVENCION_HUMANA · El sitio solicitó verificación CAPTCHA", tone: "error" };
    case "ACCESO_RESTRINGIDO":
      return { title: "ACCESO_RESTRINGIDO · Bloqueo o límite del portal SIMIT", tone: "error" };
    case "ENTRADA_INVALIDA":
      return { title: "ENTRADA_INVALIDA · Formato de placa no aceptado por el validador", tone: "error" };
    default:
      return { title: `${estado} · La consulta no pudo completarse (no equivale a «sin multas»)`, tone: "error" };
  }
}

export function SimitSearchStage({
  plate,
  searchResult,
  infractions,
  isSearching,
  searchError,
  sourceMode,
  onSourceModeChange,
  onRunSearch,
  onAddInfraction,
  onRemoveInfraction,
  onProceedToRag,
}: SimitSearchStageProps) {
  const [plateInput, setPlateInput] = useState(plate);
  const [showRawJson, setShowRawJson] = useState(false);

  const [newCode, setNewCode] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newStatus, setNewStatus] = useState("Pendiente de pago");
  const [newAmount, setNewAmount] = useState("");
  const [newDate, setNewDate] = useState("");
  const [codeLookupLoading, setCodeLookupLoading] = useState(false);
  const [codeLookupError, setCodeLookupError] = useState<string | null>(null);

  React.useEffect(() => {
    if (plate && plate !== plateInput) {
      setPlateInput(plate);
    }
  }, [plate]);

  async function handleLookupCode() {
    const clean = newCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!clean) return;
    setCodeLookupLoading(true);
    setCodeLookupError(null);
    try {
      const res = await fetch("/api/simit/code-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean, plate: plateInput || plate }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo consultar el código.");
      const firstLine = (data.descriptionMarkdown as string)
        .split("\n")
        .map((l) => l.replace(/^[#*\-\s]+/, "").trim())
        .find((l) => l.length > 20);
      if (firstLine) {
        setNewDesc(firstLine.slice(0, 220));
      }
    } catch (err) {
      setCodeLookupError(err instanceof Error ? err.message : "Error consultando código.");
    } finally {
      setCodeLookupLoading(false);
    }
  }

  function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = newCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!cleanCode || !newDesc.trim()) return;
    onAddInfraction({
      id: `${cleanCode}-${Date.now()}`,
      code: cleanCode,
      description: newDesc.trim(),
      status: newStatus,
      amountCop: newAmount.trim() || "Por liquidar",
      date: newDate || new Date().toISOString().slice(0, 10),
      authority: "Registro SIMIT ingresado",
    });
    setNewCode("");
    setNewDesc("");
    setNewAmount("");
    setNewDate("");
  }

  const banner = searchResult ? getEstadoBanner(searchResult.estado_consulta) : null;

  return (
    <section aria-labelledby="stage-simit-title" className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Etapa 02 · Motor WebSearch SIMIT (Playwright + Contrato v1.1)
          </p>
          <h2
            id="stage-simit-title"
            className="mt-1 text-2xl font-semibold tracking-tight text-slate-900"
          >
            Consulta Automatizada en SIMIT
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Navegador automatizado sobre el portal oficial del SIMIT (cierre de modales, espera de
            validación de seguridad y extracción de tablas) o sobre el simulador local de pruebas.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
          {/* Source mode toggle */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onSourceModeChange("portal_oficial")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceMode === "portal_oficial"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Portal oficial SIMIT
            </button>
            <button
              type="button"
              onClick={() => onSourceModeChange("simulado")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceMode === "simulado"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Simulador local
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onRunSearch(plateInput, { sourceMode, forceRefresh: false });
            }}
            className="flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              maxLength={20}
              value={plateInput}
              onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
              placeholder="Placa (ej. BNZ320)"
              aria-label="Placa para consultar en SIMIT"
              className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold uppercase tracking-wider text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSearching || !plateInput.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              {isSearching ? "Consultando..." : "Consultar SIMIT"}
            </button>
          </form>
        </div>
      </div>

      {/* Simulated mode helper bar */}
      {sourceMode === "simulado" && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800">
              Casos de prueba del simulador local (WebSearch_SIMIT)
            </p>
            <span className="text-xs text-slate-500">
              Ejecuta Playwright contra la página simulada oficial del proyecto
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SIMULATED_CASES.map((item) => (
              <button
                key={item.code}
                type="button"
                disabled={isSearching}
                onClick={() => {
                  setPlateInput(item.code);
                  onRunSearch(item.code, { sourceMode: "simulado", forceRefresh: false });
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {searchError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{searchError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left column: SIMIT Contrato v1.1 Extraction Report */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <Globe className="h-4 w-4 text-blue-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Resultado Contrato SIMIT {searchResult?.version_esquema || "1.1"}
                </h3>
              </div>
              <div className="flex items-center gap-4">
                {searchResult && (
                  <button
                    type="button"
                    disabled={isSearching}
                    onClick={() =>
                      onRunSearch(plateInput, { sourceMode, forceRefresh: true })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Forzar consulta nueva
                  </button>
                )}
                <a
                  href="https://www.fcm.org.co/simit/#/home-public"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Portal SIMIT
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {isSearching ? (
              <div className="py-10 text-center space-y-3">
                <Loader2 className="mx-auto h-7 w-7 animate-spin text-blue-700" />
                <p className="text-sm font-medium text-slate-800">
                  Ejecutando navegador Chromium sobre{" "}
                  {sourceMode === "simulado" ? "el simulador local SIMIT" : "fcm.org.co/simit"}...
                </p>
                <p className="text-xs text-slate-500">
                  Cerrando modales informativos, esperando validación de seguridad (#whcModal) y
                  extrayendo tabla de comparendos.
                </p>
              </div>
            ) : searchResult && banner ? (
              <div className="space-y-5">
                {/* Explicit Status Banner */}
                <div
                  className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
                    banner.tone === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : banner.tone === "warning"
                      ? "border-amber-200 bg-amber-50 text-amber-950"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {banner.tone === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  ) : banner.tone === "warning" ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  )}
                  <div className="space-y-1">
                    <p className="font-mono text-xs font-semibold">{banner.title}</p>
                    {searchResult.error?.mensaje && (
                      <p className="text-xs opacity-90">{searchResult.error.mensaje}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] opacity-80">
                      <span>Placa: {searchResult.placa || "null"}</span>
                      <span aria-hidden="true">·</span>
                      <span>Origen: {searchResult.fuente.origen}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {searchResult.diagnostico.duracion_s} s
                      </span>
                      {searchResult.diagnostico.reutilizado && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Caché FiltroRepeticiones (reutilizado)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Resumen del sitio */}
                {searchResult.resumen_sitio && (
                  <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-500">Comparendos</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {searchResult.resumen_sitio.comparendos ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Multas</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {searchResult.resumen_sitio.multas ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Acuerdos de pago</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {searchResult.resumen_sitio.acuerdos ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Total sitio</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                        {formatCop(searchResult.resumen_sitio.total)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Tabla de infracciones extraídas */}
                {searchResult.infracciones && searchResult.infracciones.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700">
                      Comparendos y multas extraídos ({searchResult.infracciones.length})
                    </h4>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 font-medium">Tipo / N°</th>
                            <th className="px-3 py-2 font-medium">Código</th>
                            <th className="px-3 py-2 font-medium">Fecha</th>
                            <th className="px-3 py-2 font-medium">Estado</th>
                            <th className="px-3 py-2 font-medium text-right">Valor a pagar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {searchResult.infracciones.map((inf, idx) => (
                            <tr key={`${inf.numero}-${idx}`} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2.5">
                                <p className="font-semibold text-slate-900">{inf.tipo_registro}</p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  {inf.numero || "Sin número"}
                                </p>
                              </td>
                              <td className="px-3 py-2.5">
                                <span className="font-mono font-bold text-slate-900">
                                  {inf.codigo_infraccion || "N/D"}
                                </span>
                                {inf.descripcion && (
                                  <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-slate-500" title={inf.descripcion}>
                                    {inf.descripcion}
                                  </p>
                                )}
                              </td>
                              <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700">
                                {inf.fecha || "—"}
                              </td>
                              <td className="px-3 py-2.5 text-slate-700">
                                {inf.estado || "—"}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                                {formatCop(inf.valor_a_pagar ?? inf.valor)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Acuerdos de pago */}
                {searchResult.acuerdos_pago && searchResult.acuerdos_pago.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700">
                      Acuerdos de pago ({searchResult.acuerdos_pago.length})
                    </h4>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 font-medium">Acuerdo</th>
                            <th className="px-3 py-2 font-medium">Secretaría</th>
                            <th className="px-3 py-2 font-medium">Estado</th>
                            <th className="px-3 py-2 font-medium text-right">Pendiente</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {searchResult.acuerdos_pago.map((ac, idx) => (
                            <tr key={`${ac.numero}-${idx}`}>
                              <td className="px-3 py-2 font-mono font-medium text-slate-900">
                                {ac.numero || "—"}
                              </td>
                              <td className="px-3 py-2 text-slate-700">{ac.secretaria || "—"}</td>
                              <td className="px-3 py-2 text-slate-700">{ac.estado || "—"}</td>
                              <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                                {formatCop(ac.pendiente)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Advertencias */}
                {searchResult.advertencias.length > 0 && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                    <p className="font-semibold text-slate-800">Advertencias de extracción:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {searchResult.advertencias.map((adv, idx) => (
                        <li key={idx}>{adv}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Contrato JSON v1.1 Inspector */}
                <div className="border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowRawJson((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                  >
                    {showRawJson ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    Ver Contrato JSON v1.1 y diagnóstico completo
                  </button>

                  {showRawJson && (
                    <pre className="mt-2.5 max-h-80 overflow-auto rounded-lg bg-slate-900 p-3.5 font-mono text-[11px] text-slate-100">
                      {JSON.stringify(searchResult, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Ejecuta la consulta automatizada para verificar el estado en SIMIT de la placa{" "}
                  <span className="font-mono font-semibold text-slate-900">
                    {plateInput || "ingresada"}
                  </span>
                  .
                </p>
                <button
                  type="button"
                  disabled={!plateInput.trim()}
                  onClick={() => onRunSearch(plateInput, { sourceMode, forceRefresh: false })}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <Search className="h-4 w-4" />
                  Iniciar consulta Playwright SIMIT
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Active Infractions linked to RAG */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Infracciones activas vinculadas al RAG
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Se cargan automáticamente cuando el motor SIMIT extrae comparendos, o puedes
                agregar códigos manualmente si el sitio solicitó CAPTCHA.
              </p>
            </div>

            {infractions.length > 0 ? (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {infractions.map((inf) => (
                  <div key={inf.id} className="flex items-start justify-between gap-3 p-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">
                          Código {inf.code}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-medium text-amber-700">{inf.status}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-slate-700">
                          {inf.amountCop}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700">{inf.description}</p>
                      <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {inf.date} · {inf.authority}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveInfraction(inf.id)}
                      aria-label={`Eliminar comparendo ${inf.code}`}
                      className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
                Aún no hay infracciones vinculadas. Ejecuta el simulador (ej.{" "}
                <span className="font-mono">MULTI01</span>), consulta en el portal oficial o
                agrega un código manualmente.
              </div>
            )}

            {/* Quick presets */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600">
                Agregar código frecuente manualmente:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {OFFICIAL_SIMIT_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() =>
                      onAddInfraction({
                        ...preset,
                        id: `${preset.code}-${Date.now()}`,
                      })
                    }
                    className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-xs transition-colors hover:border-blue-300 hover:bg-blue-50/40 cursor-pointer"
                  >
                    <span className="font-mono font-semibold text-slate-900">{preset.code}</span>
                    <span className="truncate pl-2 text-[11px] text-slate-500">
                      {preset.amountCop}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Manual add form */}
            <form onSubmit={handleAddManual} className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-700">
                Registrar comparendo manualmente
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="Código (ej. C29)"
                  className="w-28 rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newCode.trim() || codeLookupLoading}
                  onClick={() => void handleLookupCode()}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {codeLookupLoading ? "Consultando..." : "Autocompletar descripción"}
                </button>
              </div>
              {codeLookupError && <p className="text-xs text-red-600">{codeLookupError}</p>}
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Descripción de la infracción..."
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Pendiente de pago">Pendiente de pago</option>
                  <option value="Notificada (Fotomulta)">Notificada (Fotomulta)</option>
                  <option value="En cobro coactivo">En cobro coactivo</option>
                  <option value="En audiencia / impugnación">En audiencia / impugnación</option>
                </select>
                <input
                  type="text"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder="Valor (ej. $650.000)"
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newCode.trim() || !newDesc.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Registrar
                </button>
              </div>
            </form>

            <div className="border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onProceedToRag}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 cursor-pointer"
              >
                Consultar procedimiento en Asistente RAG (PDF)
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
