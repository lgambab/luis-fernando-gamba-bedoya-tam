import fs from "node:fs";
import path from "node:path";
import express from "express";
import { createServer as createViteServer } from "vite";
import {
  askCircuitAi,
  askPdfDocument,
  CircuitAiError,
  indexPdfDocument,
} from "./server/circuitAi.ts";
import {
  getCnnKernelsWC1,
  getMnistComparisonData,
  ImageValidationError,
  listMnistGallery,
  recognizeNumberTam,
  resolveGalleryImageBuffer,
} from "./server/tamMnist.ts";
import {
  getScratchpadSections,
  runConvSimulator,
  runCosineExperiment,
  runLinearRegressionExperiment,
  runTimeSeriesExperiment,
} from "./server/tamScratchpad.ts";

const PORT = Number(process.env.PORT || 3000);

function extractImageBuffer(imageDataUrl: unknown): Buffer {
  if (
    typeof imageDataUrl !== "string" ||
    !imageDataUrl.startsWith("data:image/")
  ) {
    throw new ImageValidationError(
      "Formato de imagen inválido. Use PNG, JPG o JPEG."
    );
  }
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(
    imageDataUrl.trim()
  );
  if (!match) {
    throw new ImageValidationError(
      "Formato de imagen inválido. Use PNG, JPG o JPEG."
    );
  }
  const buf = Buffer.from(match[2], "base64");
  if (!buf.length) {
    throw new ImageValidationError("La imagen está vacía.");
  }
  return buf;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "30mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // =========================================================================
  // MNIST ROUTES (TAM_Lab / task_MNIST)
  // =========================================================================

  app.get("/api/mnist/samples", (_req, res) => {
    res.json({ samples: listMnistGallery() });
  });

  app.get("/api/mnist/sample-image", (req, res) => {
    try {
      const file = String(req.query.file || "");
      const buf = resolveGalleryImageBuffer(file);
      const ext = path.extname(file).toLowerCase();
      res.setHeader(
        "Content-Type",
        ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/png"
      );
      res.send(buf);
    } catch (error) {
      const status =
        error instanceof ImageValidationError ? error.status : 400;
      res.status(status).json({
        error: error instanceof Error ? error.message : "Error cargando imagen",
      });
    }
  });

  app.get("/api/mnist/comparison", (_req, res) => {
    try {
      const data = getMnistComparisonData();
      res.json({
        ...data,
        wc1Kernels: getCnnKernelsWC1(),
      });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : "Error cargando comparación MNIST.",
      });
    }
  });

  app.post("/api/mnist/recognize", async (req, res) => {
    try {
      const model = req.body?.model === "cnn" ? "cnn" : "mlp";
      const includeFeatureMaps = req.body?.includeFeatureMaps !== false;
      const sampleId = req.body?.sampleId;
      const buffer =
        typeof sampleId === "string" && sampleId.trim()
          ? resolveGalleryImageBuffer(sampleId.trim())
          : extractImageBuffer(req.body?.imageDataUrl);
      const result = await recognizeNumberTam(
        buffer,
        model,
        includeFeatureMaps
      );
      res.json(result);
    } catch (error) {
      const status =
        error instanceof ImageValidationError ? error.status : 500;
      res.status(status).json({
        error:
          error instanceof Error
            ? error.message
            : "Error al procesar la imagen.",
      });
    }
  });

  // =========================================================================
  // SCRATCHPAD ROUTES
  // =========================================================================

  app.get("/api/scratchpad/sections", (_req, res) => {
    try {
      res.json({ sections: getScratchpadSections() });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : "Error cargando secciones de Scratchpad.",
      });
    }
  });

  app.post("/api/scratchpad/conv-sim", (req, res) => {
    try {
      const patternName = String(req.body?.patternName || "Cruz / Plus");
      const filterType = String(req.body?.filterType || "Sobel Vertical");
      res.json(runConvSimulator(patternName, filterType));
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : "Error en simulador convolucional.",
      });
    }
  });

  app.post("/api/scratchpad/linear-regression", (req, res) => {
    try {
      const result = runLinearRegressionExperiment({
        m: req.body?.m,
        b: req.body?.b,
        epochs: req.body?.epochs,
        batchSize: req.body?.batchSize,
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : "Error ejecutando regresión lineal.",
      });
    }
  });

  app.post("/api/scratchpad/cosine", (req, res) => {
    try {
      const result = runCosineExperiment({
        freqHz: req.body?.freqHz,
        epochs: req.body?.epochs,
        batchSize: req.body?.batchSize,
        hiddenUnits: req.body?.hiddenUnits,
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : "Error ejecutando aproximación de coseno.",
      });
    }
  });

  app.post("/api/scratchpad/time-series", (req, res) => {
    try {
      const result = runTimeSeriesExperiment({
        experimentId: req.body?.experimentId,
        architecture: req.body?.architecture,
        epochs: req.body?.epochs,
        batchSize: req.body?.batchSize,
      });
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : "Error ejecutando experimento de series temporales.",
      });
    }
  });

  // =========================================================================
  // CIRCUITAI ROUTES (Gemini API + PDF RAG)
  // =========================================================================

  app.post("/api/circuitai/chat", async (req, res) => {
    try {
      const question = String(req.body?.question || "");
      const history = Array.isArray(req.body?.history)
        ? req.body.history
        : [];
      const result = await askCircuitAi(question, history);
      res.json(result);
    } catch (error) {
      const status = error instanceof CircuitAiError ? error.status : 500;
      res.status(status).json({
        error:
          error instanceof Error
            ? error.message
            : "Error al consultar CircuitAI.",
      });
    }
  });

  app.post("/api/circuitai/pdf/index", async (req, res) => {
    try {
      const result = await indexPdfDocument({
        filename: String(req.body?.filename || "documento.pdf"),
        description: String(req.body?.description || ""),
        base64Data: String(req.body?.base64Data || ""),
      });
      res.json(result);
    } catch (error) {
      const status = error instanceof CircuitAiError ? error.status : 500;
      res.status(status).json({
        error:
          error instanceof Error
            ? error.message
            : "Error al indexar el documento PDF.",
      });
    }
  });

  app.post("/api/circuitai/pdf/ask", async (req, res) => {
    try {
      const result = await askPdfDocument({
        docId: String(req.body?.docId || ""),
        question: String(req.body?.question || ""),
      });
      res.json(result);
    } catch (error) {
      const status = error instanceof CircuitAiError ? error.status : 500;
      res.status(status).json({
        error:
          error instanceof Error
            ? error.message
            : "Error al consultar el documento.",
      });
    }
  });

  // =========================================================================
  // VITE / STATIC SERVING
  // =========================================================================

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TAM Lab server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
