export type PipelineStage = "detect" | "simit" | "rag";

export interface ObbPoint {
  x: number;
  y: number;
}

export interface ProcessedPlateViews {
  roi: string;
  original: string;
  gray: string;
  clahe: string;
  binary: string;
}

export interface DetectedPlate {
  plateText: string;
  rawText: string;
  regionText: string;
  letters: string;
  digits: string;
  validFormat: boolean;
  vehicleCategory: "Automóvil" | "Motocicleta" | "No verificada";
  confidence: number;
  obbPolygon: ObbPoint[];
  processedViews?: ProcessedPlateViews;
}

export interface PlateDetectionResult {
  plates: DetectedPlate[];
  processingTimeMs: number;
  notes: string;
  overlayDataUrl?: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export type SimitEstadoConsulta =
  | "CON_INFRACCIONES"
  | "SIN_INFRACCIONES"
  | "SOLO_ACUERDOS_PAGO"
  | "EXTRACCION_PARCIAL"
  | "ENTRADA_INVALIDA"
  | "ERROR_NAVEGACION"
  | "TIEMPO_AGOTADO"
  | "ACCESO_RESTRINGIDO"
  | "REQUIERE_INTERVENCION_HUMANA"
  | "ERROR_SITIO"
  | "ERROR_MODAL"
  | "RESULTADO_DESCONOCIDO"
  | "ERROR_INTERNO";

export interface SimitInfraccionContrato {
  tipo_registro: "COMPARENDO" | "MULTA" | "DESCONOCIDO";
  numero: string | null;
  codigo_infraccion: string | null;
  descripcion: string | null;
  fecha: string | null;
  tipo_fecha: string | null;
  estado: string | null;
  secretaria: string | null;
  valor: number | null;
  valor_a_pagar: number | null;
  placa: string | null;
  advertencias: string[];
}

export interface SimitAcuerdoPagoContrato {
  numero: string | null;
  secretaria: string | null;
  estado: string | null;
  valor_acuerdo: number | null;
  pendiente: number | null;
}

export interface SimitResumenSitio {
  comparendos: number | null;
  multas: number | null;
  acuerdos: number | null;
  total: number | null;
}

export interface SimitContratoV11 {
  version_esquema: "1.1";
  placa: string | null;
  fuente: {
    sistema: "SIMIT";
    url: string;
    origen: "portal_oficial" | "pagina_local_prueba";
  };
  fecha_consulta: string;
  estado_consulta: SimitEstadoConsulta;
  consulta_exitosa: boolean;
  tiene_infracciones: boolean | null;
  cantidad_infracciones: number | null;
  cantidad_extraida: number | null;
  cantidad_total_sitio: number | null;
  moneda: "COP";
  infracciones: SimitInfraccionContrato[] | null;
  acuerdos_pago: SimitAcuerdoPagoContrato[] | null;
  resumen_sitio: SimitResumenSitio | null;
  advertencias: string[];
  error: {
    tipo: SimitEstadoConsulta;
    causa: string;
    mensaje: string;
    etapa: string | null;
    http_estado: number | null;
  } | null;
  diagnostico: {
    etapa: string | null;
    duracion_s: number;
    modales_cerrados: number;
    http_backend: number | null;
    http_pagina: number | null;
    url_final: string | null;
    reintentos: number;
    reutilizado: boolean;
  };
}

export interface SimitInfraction {
  id: string;
  code: string;
  description: string;
  status: string;
  amountCop: string;
  date: string;
  authority: string;
  numero?: string;
  tipoRegistro?: string;
}

export interface IndexedPdfMeta {
  docId: string;
  filename: string;
  totalPages: number;
  totalChunks: number;
  indexedAt: string;
}

export interface RagCitation {
  chunkIndex: number;
  page: number;
  score: number;
  semanticScore: number;
  lexicalScore: number;
  excerpt: string;
}

export interface RagDiagnostics {
  queryType: "especifica" | "resumen" | "general";
  scopeDecision: string;
  scopeReason: string;
  chunksEvaluated: number;
  chunksSelected: number;
  topScore: number;
  activePlate: string;
  activeInfractions: string[];
}

export interface RagChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  scopeStatus?: "valid" | "out_of_scope" | "insufficient_evidence";
  citations?: RagCitation[];
  pagesCited?: number[];
  diagnostics?: RagDiagnostics;
  error?: boolean;
}
