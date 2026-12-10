import type { DetectedPlate, ObbPoint, ProcessedPlateViews } from "../types/pipeline";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen en el lienzo."));
    img.src = src;
  });
}

function orderPolygonClockwise(points: ObbPoint[]): [ObbPoint, ObbPoint, ObbPoint, ObbPoint] {
  const cx = points.reduce((acc, p) => acc + p.x, 0) / 4;
  const cy = points.reduce((acc, p) => acc + p.y, 0) / 4;

  const sorted = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  );

  // Rotate so top-left (smallest x + y) is index 0
  let bestIdx = 0;
  let bestSum = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const sum = sorted[i].x + sorted[i].y;
    if (sum < bestSum) {
      bestSum = sum;
      bestIdx = i;
    }
  }

  return [
    sorted[bestIdx],
    sorted[(bestIdx + 1) % 4],
    sorted[(bestIdx + 2) % 4],
    sorted[(bestIdx + 3) % 4],
  ];
}

export async function renderObbOverlay(
  imageSrc: string,
  plates: DetectedPlate[]
): Promise<string> {
  const img = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return imageSrc;

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const scaleFactor = Math.max(1, canvas.width / 640);
  const lineWidth = Math.max(2.5, Math.round(3 * scaleFactor));
  const cornerRadius = Math.max(4, Math.round(4.5 * scaleFactor));
  const fontSize = Math.max(14, Math.round(16 * scaleFactor));

  for (const plate of plates) {
    const ordered = orderPolygonClockwise(plate.obbPolygon).map((pt) => ({
      x: (pt.x / 1000) * canvas.width,
      y: (pt.y / 1000) * canvas.height,
    }));

    // Oriented bounding polygon
    ctx.strokeStyle = "#16a34a";
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(ordered[0].x, ordered[0].y);
    for (let i = 1; i < 4; i++) {
      ctx.lineTo(ordered[i].x, ordered[i].y);
    }
    ctx.closePath();
    ctx.stroke();

    // Subtle fill
    ctx.fillStyle = "rgba(22, 163, 74, 0.10)";
    ctx.fill();

    // Corner vertices
    ctx.fillStyle = "#1d4ed8";
    for (const pt of ordered) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, cornerRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Label tag above top-left corner
    const label = `${plate.plateText} · ${Math.round(plate.confidence * 100)}%`;
    ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
    const metrics = ctx.measureText(label);
    const padX = 8 * scaleFactor;
    const padY = 5 * scaleFactor;
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + padY * 2;
    const labelX = Math.max(4, Math.min(canvas.width - boxW - 4, ordered[0].x));
    const labelY = Math.max(4, ordered[0].y - boxH - 6);

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(labelX, labelY, boxW, boxH);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "top";
    ctx.fillText(label, labelX + padX, labelY + padY);
  }

  return canvas.toDataURL("image/jpeg", 0.92);
}

/**
 * Solves a 3x3 homography or bilinear quad warp from unit square (u, v) to ordered corners
 * and runs Etapa 07 PDI stages: ROI warp -> Gray -> CLAHE (8x8) -> Gaussian 3x3 + Otsu Binary.
 */
export async function extractPlateRoiAndPreprocess(
  imageSrc: string,
  obbPolygon: ObbPoint[]
): Promise<ProcessedPlateViews> {
  const img = await loadImage(imageSrc);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext("2d");
  if (!srcCtx) {
    throw new Error("Contexto 2D no disponible.");
  }
  srcCtx.drawImage(img, 0, 0, srcW, srcH);
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const [tl, tr, br, bl] = orderPolygonClockwise(obbPolygon).map((pt) => ({
    x: (pt.x / 1000) * srcW,
    y: (pt.y / 1000) * srcH,
  }));

  const rawW = Math.max(
    Math.hypot(tr.x - tl.x, tr.y - tl.y),
    Math.hypot(br.x - bl.x, br.y - bl.y)
  );
  const rawH = Math.max(
    Math.hypot(bl.x - tl.x, bl.y - tl.y),
    Math.hypot(br.x - tr.x, br.y - tr.y)
  );

  // Upscale to target_width = 400 (mirroring preprocess_plate in Python)
  const targetW = 400;
  const aspect = Math.max(0.25, Math.min(1.2, rawH / Math.max(1, rawW)));
  const targetH = Math.max(80, Math.round(targetW * aspect));

  const roiCanvas = document.createElement("canvas");
  roiCanvas.width = targetW;
  roiCanvas.height = targetH;
  const roiCtx = roiCanvas.getContext("2d")!;
  const roiImgData = roiCtx.createImageData(targetW, targetH);
  const dst = roiImgData.data;

  // Bilinear quad interpolation + bilinear pixel sampling
  for (let y = 0; y < targetH; y++) {
    const v = y / Math.max(1, targetH - 1);
    for (let x = 0; x < targetW; x++) {
      const u = x / Math.max(1, targetW - 1);
      const sx =
        (1 - u) * (1 - v) * tl.x +
        u * (1 - v) * tr.x +
        u * v * br.x +
        (1 - u) * v * bl.x;
      const sy =
        (1 - u) * (1 - v) * tl.y +
        u * (1 - v) * tr.y +
        u * v * br.y +
        (1 - u) * v * bl.y;

      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
      const x1 = Math.min(srcW - 1, x0 + 1);
      const y1 = Math.min(srcH - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const outIdx = (y * targetW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const val =
          srcData[i00 + c] * (1 - fx) * (1 - fy) +
          srcData[i10 + c] * fx * (1 - fy) +
          srcData[i01 + c] * (1 - fx) * fy +
          srcData[i11 + c] * fx * fy;
        dst[outIdx + c] = Math.round(val);
      }
      dst[outIdx + 3] = 255;
    }
  }

  roiCtx.putImageData(roiImgData, 0, 0);
  const roiDataUrl = roiCanvas.toDataURL("image/png");

  // Grayscale stage
  const totalPixels = targetW * targetH;
  const gray = new Uint8ClampedArray(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    gray[i] = Math.round(0.299 * dst[p] + 0.587 * dst[p + 1] + 0.114 * dst[p + 2]);
  }
  const grayDataUrl = grayToDataUrl(gray, targetW, targetH);

  // CLAHE stage (8x8 grid, clipLimit = 2.0)
  const clahe = applyClahe(gray, targetW, targetH, 8, 8, 2.0);
  const claheDataUrl = grayToDataUrl(clahe, targetW, targetH);

  // Gaussian Blur 3x3 + Otsu Thresholding
  const blurred = applyGaussian3x3(clahe, targetW, targetH);
  const binary = applyOtsuBinary(blurred);
  const binaryDataUrl = grayToDataUrl(binary, targetW, targetH);

  return {
    roi: roiDataUrl,
    original: roiDataUrl,
    gray: grayDataUrl,
    clahe: claheDataUrl,
    binary: binaryDataUrl,
  };
}

function grayToDataUrl(gray: Uint8ClampedArray, width: number, height: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const imgData = ctx.createImageData(width, height);
  const out = imgData.data;
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i];
    const p = i * 4;
    out[p] = v;
    out[p + 1] = v;
    out[p + 2] = v;
    out[p + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}

function applyClahe(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  tilesX: number,
  tilesY: number,
  clipFactor: number
): Uint8ClampedArray {
  const tileW = width / tilesX;
  const tileH = height / tilesY;
  const cdfs: Uint8ClampedArray[][] = [];

  for (let ty = 0; ty < tilesY; ty++) {
    const rowCdfs: Uint8ClampedArray[] = [];
    const yStart = Math.floor(ty * tileH);
    const yEnd = Math.min(height, Math.floor((ty + 1) * tileH));

    for (let tx = 0; tx < tilesX; tx++) {
      const xStart = Math.floor(tx * tileW);
      const xEnd = Math.min(width, Math.floor((tx + 1) * tileW));

      const hist = new Int32Array(256);
      let count = 0;
      for (let y = yStart; y < yEnd; y++) {
        for (let x = xStart; x < xEnd; x++) {
          hist[gray[y * width + x]]++;
          count++;
        }
      }

      const clipLimit = Math.max(1, Math.floor((clipFactor * count) / 256));
      let excess = 0;
      for (let b = 0; b < 256; b++) {
        if (hist[b] > clipLimit) {
          excess += hist[b] - clipLimit;
          hist[b] = clipLimit;
        }
      }
      const redist = Math.floor(excess / 256);
      for (let b = 0; b < 256; b++) {
        hist[b] += redist;
      }

      const cdf = new Uint8ClampedArray(256);
      let cum = 0;
      const denom = Math.max(1, count);
      for (let b = 0; b < 256; b++) {
        cum += hist[b];
        cdf[b] = Math.min(255, Math.round((cum * 255) / denom));
      }
      rowCdfs.push(cdf);
    }
    cdfs.push(rowCdfs);
  }

  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const gy = (y + 0.5) / tileH - 0.5;
    const ty0 = Math.max(0, Math.min(tilesY - 1, Math.floor(gy)));
    const ty1 = Math.max(0, Math.min(tilesY - 1, ty0 + 1));
    const fy = Math.max(0, Math.min(1, gy - ty0));

    for (let x = 0; x < width; x++) {
      const gx = (x + 0.5) / tileW - 0.5;
      const tx0 = Math.max(0, Math.min(tilesX - 1, Math.floor(gx)));
      const tx1 = Math.max(0, Math.min(tilesX - 1, tx0 + 1));
      const fx = Math.max(0, Math.min(1, gx - tx0));

      const val = gray[y * width + x];
      const v00 = cdfs[ty0][tx0][val];
      const v10 = cdfs[ty0][tx1][val];
      const v01 = cdfs[ty1][tx0][val];
      const v11 = cdfs[ty1][tx1][val];

      const interp =
        v00 * (1 - fx) * (1 - fy) +
        v10 * fx * (1 - fy) +
        v01 * (1 - fx) * fy +
        v11 * fx * fy;
      out[y * width + x] = Math.round(interp);
    }
  }
  return out;
}

function applyGaussian3x3(gray: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const ym1 = Math.max(0, y - 1);
    const yp1 = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const xm1 = Math.max(0, x - 1);
      const xp1 = Math.min(width - 1, x + 1);

      const sum =
        gray[ym1 * width + xm1] * 1 +
        gray[ym1 * width + x] * 2 +
        gray[ym1 * width + xp1] * 1 +
        gray[y * width + xm1] * 2 +
        gray[y * width + x] * 4 +
        gray[y * width + xp1] * 2 +
        gray[yp1 * width + xm1] * 1 +
        gray[yp1 * width + x] * 2 +
        gray[yp1 * width + xp1] * 1;
      out[y * width + x] = Math.round(sum / 16);
    }
  }
  return out;
}

function applyOtsuBinary(gray: Uint8ClampedArray): Uint8ClampedArray {
  const hist = new Int32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }

  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 127;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }

  const out = new Uint8ClampedArray(total);
  for (let i = 0; i < total; i++) {
    out[i] = gray[i] > threshold ? 255 : 0;
  }
  return out;
}
