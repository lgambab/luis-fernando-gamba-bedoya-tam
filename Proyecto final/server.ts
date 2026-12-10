import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { formatGeminiError } from "./src/server/gemini.ts";
import { detectLicensePlates } from "./src/server/plateService.ts";
import {
  appendPagesToDocument,
  createPendingDocument,
  deleteDocument,
  finalizePendingDocument,
  indexPdfBuffer,
  indexSampleTrafficManual,
  queryRagDocument,
  type SimitContextPayload,
} from "./src/server/ragService.ts";
import {
  consultarSimitPlaywright,
  lookupInfractionCodeWeb,
} from "./src/server/simitService.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MiB max PDF
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === "application/pdf";
    const isPdfExt = path.extname(file.originalname).toLowerCase() === ".pdf";
    if (isPdfMime || isPdfExt) {
      cb(null, true);
    } else {
      cb(new Error("Solo se permiten archivos PDF (.pdf)."));
    }
  },
});

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "20mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Plate Detection (YOLOv8-OBB style localization + OCR + Colombian validation)
  app.post("/api/plate/detect", async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== "string") {
        res.status(400).json({ error: "Se requiere una imagen en formato base64." });
        return;
      }

      const safeMime = typeof mimeType === "string" && ALLOWED_IMAGE_MIME.has(mimeType)
        ? mimeType
        : "image/jpeg";

      // Strip optional data URI prefix if present
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
      if (cleanBase64.length > 20 * 1024 * 1024) {
        res.status(413).json({ error: "La imagen excede el tamaño máximo permitido." });
        return;
      }

      const detection = await detectLicensePlates(cleanBase64, safeMime);
      res.json(detection);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. SIMIT Web Search (Playwright + Contrato v1.1)
  app.post("/api/simit/search", async (req, res) => {
    try {
      const { plate, sourceMode, forceRefresh } = req.body as {
        plate?: string;
        sourceMode?: "portal_oficial" | "simulado";
        forceRefresh?: boolean;
      };
      if (typeof plate !== "string") {
        res.status(400).json({ error: "Debes proporcionar una placa vehicular." });
        return;
      }

      const mode = sourceMode === "simulado" ? "simulado" : "portal_oficial";
      const result = await consultarSimitPlaywright(plate, {
        sourceMode: mode,
        forceRefresh: Boolean(forceRefresh),
      });
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/simit/code-info", async (req, res) => {
    try {
      const { code, plate } = req.body as { code?: string; plate?: string };
      if (!code || typeof code !== "string") {
        res.status(400).json({ error: "Debes proporcionar un código de infracción." });
        return;
      }

      const info = await lookupInfractionCodeWeb(code, typeof plate === "string" ? plate : undefined);
      res.json(info);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. PDF RAG Ingestion & Scoped Query
  app.post("/api/rag/index-start", (req, res) => {
    try {
      const { filename, totalPages } = req.body as {
        filename?: string;
        totalPages?: number;
      };
      if (!filename || typeof filename !== "string") {
        res.status(400).json({ error: "Se requiere el nombre del archivo PDF." });
        return;
      }
      const pagesCount = typeof totalPages === "number" && Number.isFinite(totalPages)
        ? Math.min(Math.max(1, Math.floor(totalPages)), 5000)
        : 1;
      const safeName = path.basename(filename).replace(/[^\w.\-() ]+/g, "_").slice(0, 140) || "documento.pdf";
      const created = createPendingDocument(safeName, pagesCount);
      res.json(created);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/rag/index-batch", async (req, res) => {
    try {
      const { docId, pages } = req.body as {
        docId?: string;
        pages?: Array<{ page?: number; text?: string }>;
      };
      if (!docId || typeof docId !== "string") {
        res.status(400).json({ error: "Falta el identificador de sesión docId." });
        return;
      }
      if (!Array.isArray(pages) || pages.length === 0) {
        res.status(400).json({ error: "El lote de páginas está vacío." });
        return;
      }
      const safePages = pages.slice(0, 100).map((p, i) => ({
        page: typeof p?.page === "number" && Number.isFinite(p.page) ? Math.max(1, Math.floor(p.page)) : i + 1,
        text: typeof p?.text === "string" ? p.text.slice(0, 200_000) : "",
      }));
      const progress = await appendPagesToDocument(docId, safePages);
      res.json(progress);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/rag/index-finish", (req, res) => {
    try {
      const { docId } = req.body as { docId?: string };
      if (!docId || typeof docId !== "string") {
        res.status(400).json({ error: "Falta el identificador de sesión docId." });
        return;
      }
      const doc = finalizePendingDocument(docId);
      res.json({
        docId: doc.docId,
        filename: doc.filename,
        totalPages: doc.totalPages,
        totalChunks: doc.totalChunks,
        indexedAt: doc.indexedAt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/rag/upload", (req, res) => {
    upload.single("pdf")(req, res, async (uploadErr) => {
      if (uploadErr) {
        const isTooLarge =
          uploadErr instanceof multer.MulterError && uploadErr.code === "LIMIT_FILE_SIZE";
        res.status(isTooLarge ? 413 : 400).json({
          error: isTooLarge
            ? "El PDF supera el límite de 20 MB para envío directo."
            : uploadErr instanceof Error
            ? uploadErr.message
            : "Error al subir el archivo PDF.",
        });
        return;
      }

      try {
        if (!req.file) {
          res.status(400).json({ error: "No se adjuntó ningún archivo PDF." });
          return;
        }

        const safeName = path.basename(req.file.originalname).replace(/[^\w.\-() ]+/g, "_");
        const doc = await indexPdfBuffer(new Uint8Array(req.file.buffer), safeName);

        res.json({
          docId: doc.docId,
          filename: doc.filename,
          totalPages: doc.totalPages,
          totalChunks: doc.totalChunks,
          indexedAt: doc.indexedAt,
        });
      } catch (error) {
        const formatted = formatGeminiError(error);
        res.status(formatted.status).json({ error: formatted.message });
      }
    });
  });

  app.post("/api/rag/load-sample", async (_req, res) => {
    try {
      const doc = await indexSampleTrafficManual();
      res.json({
        docId: doc.docId,
        filename: doc.filename,
        totalPages: doc.totalPages,
        totalChunks: doc.totalChunks,
        indexedAt: doc.indexedAt,
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/rag/chat", async (req, res) => {
    try {
      const { docId, question, simitContext } = req.body as {
        docId?: string;
        question?: string;
        simitContext?: SimitContextPayload;
      };

      if (!docId || typeof docId !== "string") {
        res.status(400).json({ error: "Carga primero un documento PDF para consultar." });
        return;
      }
      if (!question || typeof question !== "string") {
        res.status(400).json({ error: "Escribe una pregunta sobre las infracciones del SIMIT." });
        return;
      }

      const safeContext: SimitContextPayload = {
        plate: typeof simitContext?.plate === "string" ? simitContext.plate.slice(0, 12) : "",
        vehicleCategory:
          typeof simitContext?.vehicleCategory === "string"
            ? simitContext.vehicleCategory.slice(0, 40)
            : "",
        webSearchSummary:
          typeof simitContext?.webSearchSummary === "string"
            ? simitContext.webSearchSummary.slice(0, 2000)
            : "",
        infractions: Array.isArray(simitContext?.infractions)
          ? simitContext.infractions.slice(0, 15).map((inf) => ({
              code: String(inf.code ?? "").slice(0, 10),
              description: String(inf.description ?? "").slice(0, 300),
              status: inf.status ? String(inf.status).slice(0, 40) : undefined,
              amountCop: inf.amountCop ? String(inf.amountCop).slice(0, 40) : undefined,
              date: inf.date ? String(inf.date).slice(0, 30) : undefined,
              authority: inf.authority ? String(inf.authority).slice(0, 80) : undefined,
            }))
          : [],
      };

      const result = await queryRagDocument(docId, question, safeContext);
      res.json(result);
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.delete("/api/rag/document/:docId", (req, res) => {
    const { docId } = req.params;
    const deleted = deleteDocument(docId);
    res.json({ deleted });
  });

  // Vite middleware in development; static serving in production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor PlacaSIMIT escuchando en http://0.0.0.0:${PORT}`);
  });
  httpServer.requestTimeout = 300_000;
  httpServer.keepAliveTimeout = 65_000;
}

startServer();
