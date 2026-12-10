import { Type } from "@google/genai";
import { getGeminiClient } from "./gemini.ts";

export interface ObbPoint {
  x: number; // normalized 0..1000
  y: number; // normalized 0..1000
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
}

export interface PlateDetectionResponse {
  plates: DetectedPlate[];
  processingTimeMs: number;
  notes: string;
}

const COLOMBIAN_PLATE_REGEX = /^[A-Z]{3}(?:[0-9]{3}|[0-9]{2}[A-Z])$/;
const CAR_REGEX = /^[A-Z]{3}[0-9]{3}$/;
const MOTO_REGEX = /^[A-Z]{3}[0-9]{2}[A-Z]$/;

function normalizePlateCandidate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function classifyColombianPlate(clean: string): {
  validFormat: boolean;
  vehicleCategory: "Automóvil" | "Motocicleta" | "No verificada";
  letters: string;
  digits: string;
} {
  const validFormat = COLOMBIAN_PLATE_REGEX.test(clean);
  if (CAR_REGEX.test(clean)) {
    return {
      validFormat: true,
      vehicleCategory: "Automóvil",
      letters: clean.slice(0, 3),
      digits: clean.slice(3, 6),
    };
  }
  if (MOTO_REGEX.test(clean)) {
    return {
      validFormat: true,
      vehicleCategory: "Motocicleta",
      letters: `${clean.slice(0, 3)}${clean.slice(5, 6)}`,
      digits: clean.slice(3, 5),
    };
  }
  return {
    validFormat,
    vehicleCategory: "No verificada",
    letters: clean.replace(/[^A-Z]/g, ""),
    digits: clean.replace(/[^0-9]/g, ""),
  };
}

export async function detectLicensePlates(
  base64Image: string,
  mimeType: string
): Promise<PlateDetectionResponse> {
  const start = Date.now();
  const ai = getGeminiClient();

  const prompt = `Analiza esta fotografía vehicular como un sistema experto de detección de matrículas orientadas (OBB) y reconocimiento óptico de caracteres (OCR) especializado en placas colombianas.

Instrucciones estrictas:
1. Localiza todas las matrículas vehiculares visibles (máximo 3).
2. Para cada matrícula, devuelve exactamente 4 vértices normalizados en coordenadas de 0 a 1000 formando un polígono orientado (OBB) alrededor del borde completo de la placa, en orden horario empezando por la esquina superior izquierda: [superior-izquierda, superior-derecha, inferior-derecha, inferior-izquierda].
3. Extrae los caracteres principales de la placa en mayúsculas sin guiones ni espacios (ej. BNZ320 o KLM48D). Ignora el texto secundario del municipio (como "BOGOTA D.C.", "ENVIGADO", "PARTICULAR") al armar plateText, y repórtalo por separado en regionText.
4. Estima la confianza de detección y lectura entre 0.0 y 1.0.
5. Si no hay ninguna matrícula visible, devuelve plates vacío y explica brevemente en notes.`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Image,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          plates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                plateText: {
                  type: Type.STRING,
                  description: "Caracteres principales de la matrícula sin guiones ni espacios, p. ej. BNZ320",
                },
                rawText: {
                  type: Type.STRING,
                  description: "Texto completo leído incluyendo separadores si los hay",
                },
                regionText: {
                  type: Type.STRING,
                  description: "Texto secundario del municipio o servicio si es legible, p. ej. BOGOTA D.C.",
                },
                confidence: {
                  type: Type.NUMBER,
                  description: "Confianza estimada entre 0 y 1",
                },
                obbPolygon: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                    },
                    required: ["x", "y"],
                  },
                  description: "Exactamente 4 vértices (x, y) en rango 0..1000 en orden horario",
                },
              },
              required: ["plateText", "rawText", "regionText", "confidence", "obbPolygon"],
            },
          },
          notes: {
            type: Type.STRING,
            description: "Observación técnica breve sobre visibilidad, iluminación o ángulo de la placa",
          },
        },
        required: ["plates", "notes"],
      },
    },
  });

  const rawJson = (response.text ?? "{}").trim();
  const parsed = JSON.parse(rawJson) as {
    plates?: Array<{
      plateText?: string;
      rawText?: string;
      regionText?: string;
      confidence?: number;
      obbPolygon?: Array<{ x: number; y: number }>;
    }>;
    notes?: string;
  };

  const plates: DetectedPlate[] = (parsed.plates ?? []).map((item) => {
    const clean = normalizePlateCandidate(item.plateText ?? "");
    const classification = classifyColombianPlate(clean);
    const polygon = Array.isArray(item.obbPolygon) && item.obbPolygon.length === 4
      ? item.obbPolygon.map((pt) => ({
          x: Math.max(0, Math.min(1000, Number(pt.x) || 0)),
          y: Math.max(0, Math.min(1000, Number(pt.y) || 0)),
        }))
      : [
          { x: 350, y: 400 },
          { x: 650, y: 400 },
          { x: 650, y: 520 },
          { x: 350, y: 520 },
        ];

    return {
      plateText: clean || "NO RECONOCIDA",
      rawText: item.rawText ?? clean,
      regionText: (item.regionText ?? "").trim(),
      letters: classification.letters,
      digits: classification.digits,
      validFormat: classification.validFormat,
      vehicleCategory: classification.vehicleCategory,
      confidence: Math.max(0, Math.min(1, Number(item.confidence) || 0)),
      obbPolygon: polygon,
    };
  });

  return {
    plates,
    processingTimeMs: Date.now() - start,
    notes: parsed.notes ?? "",
  };
}
