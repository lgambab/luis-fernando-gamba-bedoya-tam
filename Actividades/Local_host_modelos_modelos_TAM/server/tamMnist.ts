import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export class ImageValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ImageValidationError";
    this.status = status;
  }
}

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SegmentedDigit {
  index: number;
  bbox: BBox;
  mnist28x28: Uint8Array; // [0..255] length 784
  splitByProjection: boolean;
}

export interface PreprocessedResult {
  width: number;
  height: number;
  originalRgb: Buffer; // RGB raw buffer
  grayscale: Uint8Array;
  normalizedGray: Uint8Array;
  binaryMask: Uint8Array; // 0 or 255
  invertedPolarity: boolean;
  contrastRange: number;
}

export interface DigitPrediction {
  positionIndex: number;
  roleLabel: string;
  predictedDigit: number;
  confidence: number;
  probabilities: number[];
  bbox: BBox;
  splitByProjection: boolean;
  mnist28x28DataUrl: string;
  conv1Maps?: string[]; // Up to 32 feature maps (28x28 enlarged)
  pool1Maps?: string[]; // Up to 16 feature maps (14x14 enlarged)
  conv2Maps?: string[]; // Up to 16 feature maps (14x14 enlarged)
  pool2Maps?: string[]; // Up to 16 feature maps (7x7 enlarged)
}

export interface MnistRecognitionResponse {
  model: "mlp" | "cnn";
  recognizedNumber: number;
  formattedString: string;
  numDigits: number;
  jointConfidence: number;
  warnings: string[];
  annotatedImageUrl: string;
  binaryMaskUrl: string;
  normalizedGrayUrl: string;
  grayscaleUrl: string;
  invertedPolarity: boolean;
  digits: DigitPrediction[];
}

interface DenseLayer {
  name: string;
  activation: "relu" | "softmax";
  kernel: { shape: number[]; data: number[] };
  bias: { shape: number[]; data: number[] };
}

interface TamMlpWeights {
  layers: DenseLayer[];
}

interface TamCnnWeights {
  conv1: {
    kernel: { shape: number[]; data: number[] };
    bias: { shape: number[]; data: number[] };
  };
  conv2: {
    kernel: { shape: number[]; data: number[] };
    bias: { shape: number[]; data: number[] };
  };
  dense: {
    kernel: { shape: number[]; data: number[] };
    bias: { shape: number[]; data: number[] };
  };
}

const MODELS_DIR = path.resolve(
  process.cwd(),
  "assets/tam_lab/mnist/models"
);
const SAMPLES_DIR = path.resolve(
  process.cwd(),
  "assets/tam_lab/mnist/sample_images"
);
const PHOTOS_DIR = path.resolve(
  process.cwd(),
  "assets/tam_lab/mnist/images"
);
const REPORTS_DIR = path.resolve(
  process.cwd(),
  "assets/tam_lab/mnist/reports"
);

let cachedMlp: TamMlpWeights | null = null;
let cachedCnn: TamCnnWeights | null = null;

function getMlpWeights(): TamMlpWeights {
  if (!cachedMlp) {
    const p = path.join(MODELS_DIR, "tam_mlp_weights.json");
    cachedMlp = JSON.parse(fs.readFileSync(p, "utf-8")) as TamMlpWeights;
  }
  return cachedMlp;
}

function getCnnWeights(): TamCnnWeights {
  if (!cachedCnn) {
    const p = path.join(MODELS_DIR, "tam_cnn_weights.json");
    cachedCnn = JSON.parse(fs.readFileSync(p, "utf-8")) as TamCnnWeights;
  }
  return cachedCnn;
}

function medianSorted(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function gaussian3x3(gray: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      const sum =
        gray[ym * w + xm] +
        2 * gray[ym * w + x] +
        gray[ym * w + xp] +
        2 * gray[y * w + xm] +
        4 * gray[y * w + x] +
        2 * gray[y * w + xp] +
        gray[yp * w + xm] +
        2 * gray[yp * w + x] +
        gray[yp * w + xp];
      out[y * w + x] = (sum + 8) >> 4;
    }
  }
  return out;
}

function morphGrayOp(
  src: Uint8Array,
  w: number,
  h: number,
  rx: number,
  ry: number,
  mode: "min" | "max"
): Uint8Array {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  // Separable rectangle approximation for speed, ellipse-like smoothing
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let val = mode === "min" ? 255 : 0;
      const x0 = Math.max(0, x - rx);
      const x1 = Math.min(w - 1, x + rx);
      for (let xx = x0; xx <= x1; xx++) {
        const v = src[row + xx];
        if (mode === "min" ? v < val : v > val) val = v;
      }
      tmp[row + x] = val;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - ry);
    const y1 = Math.min(h - 1, y + ry);
    for (let x = 0; x < w; x++) {
      let val = mode === "min" ? 255 : 0;
      for (let yy = y0; yy <= y1; yy++) {
        const v = tmp[yy * w + x];
        if (mode === "min" ? v < val : v > val) val = v;
      }
      out[y * w + x] = val;
    }
  }
  return out;
}

async function computeTopHatBackground(
  fgGray: Uint8Array,
  w: number,
  h: number
): Promise<Uint8Array> {
  // Downscale to <= 128px max side for O(1)-fast morphological opening, then resize back
  const maxDim = Math.max(w, h);
  const scale = maxDim > 128 ? 128 / maxDim : 1;
  const sw = Math.max(8, Math.round(w * scale));
  const sh = Math.max(8, Math.round(h * scale));

  let smallBuf: Uint8Array;
  if (scale < 1) {
    const { data } = await sharp(Buffer.from(fgGray), {
      raw: { width: w, height: h, channels: 1 },
    })
      .resize(sw, sh, { fit: "fill", kernel: "linear" })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    smallBuf = new Uint8Array(data);
  } else {
    smallBuf = fgGray;
  }

  const k = Math.max(5, Math.floor(Math.min(sw, sh) * 0.22));
  const r = Math.max(2, Math.floor(k / 2));
  const eroded = morphGrayOp(smallBuf, sw, sh, r, r, "min");
  const opened = morphGrayOp(eroded, sw, sh, r, r, "max");

  if (scale < 1) {
    const { data } = await sharp(Buffer.from(opened), {
      raw: { width: sw, height: sh, channels: 1 },
    })
      .resize(w, h, { fit: "fill", kernel: "linear" })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return new Uint8Array(data);
  }
  return opened;
}

function otsuThreshold(img: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < img.length; i++) hist[img[i]]++;
  const total = img.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 0;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const varBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varBetween > maxVar) {
      maxVar = varBetween;
      threshold = t;
    }
  }
  return threshold;
}

function binaryOpen2x2(mask: Uint8Array, w: number, h: number): Uint8Array {
  const eroded = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      if (
        mask[y * w + x] &&
        mask[y * w + x + 1] &&
        mask[(y + 1) * w + x] &&
        mask[(y + 1) * w + x + 1]
      ) {
        eroded[y * w + x] = 255;
      }
    }
  }
  const dilated = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (eroded[y * w + x]) {
        dilated[y * w + x] = 255;
        if (x + 1 < w) dilated[y * w + x + 1] = 255;
        if (y + 1 < h) dilated[(y + 1) * w + x] = 255;
        if (x + 1 < w && y + 1 < h) dilated[(y + 1) * w + x + 1] = 255;
      }
    }
  }
  return dilated;
}

function dilate3x3(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let active = 0;
      for (let dy = -1; dy <= 1 && !active; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < w && mask[ny * w + nx] > 0) {
            active = 255;
            break;
          }
        }
      }
      out[y * w + x] = active;
    }
  }
  return out;
}

export async function preprocessFullImage(
  imageBuffer: Buffer
): Promise<PreprocessedResult> {
  const img = sharp(imageBuffer, { failOn: "error" });
  const meta = await img.metadata();
  if (!meta.width || !meta.height || meta.width < 2 || meta.height < 2) {
    throw new ImageValidationError("La imagen está vacía o es demasiado pequeña.");
  }

  // Cap huge smartphone photos to max 960px side for crisp interactive latency
  let pipeline = img.rotate().flatten({ background: "#ffffff" });
  if (Math.max(meta.width, meta.height) > 960) {
    pipeline = pipeline.resize(960, 960, {
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  const { data: rgbData, info } = await pipeline
    .removeAlpha()
    .toColorspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const gray = new Uint8Array(total);

  let minVal = 255;
  let maxVal = 0;
  let sum = 0;
  for (let i = 0; i < total; i++) {
    const r = rgbData[i * info.channels];
    const g = rgbData[i * info.channels + 1] ?? r;
    const b = rgbData[i * info.channels + 2] ?? r;
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    gray[i] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
    sum += lum;
  }

  const contrastRange = maxVal - minVal;
  const mean = sum / total;
  let sqDiffSum = 0;
  for (let i = 0; i < total; i++) {
    const d = gray[i] - mean;
    sqDiffSum += d * d;
  }
  const std = Math.sqrt(sqDiffSum / total);

  if (contrastRange < 15.0 || std < 1.5) {
    throw new ImageValidationError(
      "La imagen carece de contraste suficiente o está vacía. Asegúrese de que el número sea visible respecto al fondo."
    );
  }

  const blurred = gaussian3x3(gray, w, h);

  const borderPixels: number[] = [];
  for (let x = 0; x < w; x++) {
    borderPixels.push(blurred[x], blurred[(h - 1) * w + x]);
  }
  for (let y = 0; y < h; y++) {
    borderPixels.push(blurred[y * w], blurred[y * w + (w - 1)]);
  }
  const bgEstimate = medianSorted(borderPixels);
  const globalMedian = medianSorted(Array.from(blurred));

  const invertedPolarity = bgEstimate > 115.0 || globalMedian > 127.0;
  const fgGray = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    fgGray[i] = invertedPolarity ? 255 - blurred[i] : blurred[i];
  }

  const localBg = await computeTopHatBackground(fgGray, w, h);
  const fgCorrected = new Uint8Array(total);
  let fgMax = 0;
  for (let i = 0; i < total; i++) {
    const diff = Math.max(0, fgGray[i] - localBg[i]);
    fgCorrected[i] = diff;
    if (diff > fgMax) fgMax = diff;
  }

  if (fgMax < 10) {
    throw new ImageValidationError(
      "No se detectaron trazos distinguibles del fondo tras normalizar el contraste."
    );
  }

  const fgStretched = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    fgStretched[i] = Math.min(255, Math.round((fgCorrected[i] / fgMax) * 255));
  }

  const otsu = otsuThreshold(fgStretched);
  const effectiveThresh = Math.max(otsu, 55.0);
  let binaryMask: Uint8Array = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    binaryMask[i] = fgStretched[i] > effectiveThresh ? 255 : 0;
  }

  if (Math.min(h, w) >= 50) {
    binaryMask = binaryOpen2x2(binaryMask, w, h);
  }

  const maskDilated = dilate3x3(binaryMask, w, h);
  const normalizedGray = new Uint8Array(total);
  let activeCount = 0;
  for (let i = 0; i < total; i++) {
    if (binaryMask[i] > 0) activeCount++;
    normalizedGray[i] = maskDilated[i] > 0 ? fgStretched[i] : 0;
  }

  if (activeCount === 0) {
    throw new ImageValidationError(
      "No se encontraron trazos válidos en la imagen."
    );
  }

  // Build pure RGB buffer (3 channels)
  const rgbBuffer = Buffer.alloc(total * 3);
  for (let i = 0; i < total; i++) {
    rgbBuffer[i * 3] = rgbData[i * info.channels];
    rgbBuffer[i * 3 + 1] = rgbData[i * info.channels + 1] ?? rgbData[i * info.channels];
    rgbBuffer[i * 3 + 2] = rgbData[i * info.channels + 2] ?? rgbData[i * info.channels];
  }

  return {
    width: w,
    height: h,
    originalRgb: rgbBuffer,
    grayscale: gray,
    normalizedGray,
    binaryMask,
    invertedPolarity,
    contrastRange,
  };
}

function connectedComponents(
  mask: Uint8Array,
  w: number,
  h: number
): Array<{ x: number; y: number; w: number; h: number; area: number }> {
  const visited = new Uint8Array(w * h);
  const components: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    area: number;
  }> = [];
  const queue = new Int32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (mask[start] === 0 || visited[start]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let area = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cy = Math.floor(idx / w);
        const cx = idx - cy * w;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = ny * w + nx;
            if (mask[nIdx] > 0 && !visited[nIdx]) {
              visited[nIdx] = 1;
              queue[tail++] = nIdx;
            }
          }
        }
      }

      components.push({
        x: minX,
        y: minY,
        w: maxX - minX + 1,
        h: maxY - minY + 1,
        area,
      });
    }
  }
  return components;
}

function horizontalOverlapRatio(b1: BBox, b2: BBox): number {
  const overlap = Math.max(
    0,
    Math.min(b1.x + b1.w, b2.x + b2.w) - Math.max(b1.x, b2.x)
  );
  const minW = Math.max(1, Math.min(b1.w, b2.w));
  return overlap / minW;
}

function mergeBoxes(b1: BBox, b2: BBox): BBox {
  const nx = Math.min(b1.x, b2.x);
  const ny = Math.min(b1.y, b2.y);
  const nw = Math.max(b1.x + b1.w, b2.x + b2.w) - nx;
  const nh = Math.max(b1.y + b1.h, b2.y + b2.h) - ny;
  return { x: nx, y: ny, w: nw, h: nh };
}

function boundingRectNonZero(
  mask: Uint8Array,
  imgW: number,
  x0: number,
  y0: number,
  w: number,
  h: number
): BBox | null {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      if (mask[(y0 + yy) * imgW + (x0 + xx)] > 0) {
        if (xx < minX) minX = xx;
        if (xx > maxX) maxX = xx;
        if (yy < minY) minY = yy;
        if (yy > maxY) maxY = yy;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: x0 + minX,
    y: y0 + minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  };
}

function tryVerticalProjectionSplit(
  bbox: BBox,
  mask: Uint8Array,
  imgW: number
): BBox[] {
  const { x, y, w, h } = bbox;
  const aspectRatio = w / Math.max(1, h);
  if (aspectRatio < 1.18 || w < 18) return [bbox];

  const colProfile = new Float32Array(w);
  for (let xx = 0; xx < w; xx++) {
    let sum = 0;
    for (let yy = 0; yy < h; yy++) {
      if (mask[(y + yy) * imgW + (x + xx)] > 0) sum++;
    }
    colProfile[xx] = sum;
  }

  const smooth = new Float32Array(w);
  for (let i = 0; i < w; i++) {
    const prev = i > 0 ? colProfile[i - 1] : 0;
    const curr = colProfile[i];
    const next = i + 1 < w ? colProfile[i + 1] : 0;
    smooth[i] = 0.25 * prev + 0.5 * curr + 0.25 * next;
  }

  const leftBound = Math.max(3, Math.round(w * 0.28));
  const rightBound = Math.min(w - 3, Math.round(w * 0.72));
  if (rightBound <= leftBound) return [bbox];

  let splitCol = leftBound;
  let minVal = smooth[leftBound];
  for (let i = leftBound + 1; i < rightBound; i++) {
    if (smooth[i] < minVal) {
      minVal = smooth[i];
      splitCol = i;
    }
  }

  let leftPeak = 0;
  for (let i = 0; i < splitCol; i++) {
    if (smooth[i] > leftPeak) leftPeak = smooth[i];
  }
  let rightPeak = 0;
  for (let i = splitCol + 1; i < w; i++) {
    if (smooth[i] > rightPeak) rightPeak = smooth[i];
  }
  const minPeak = Math.min(leftPeak, rightPeak);
  if (minPeak < 2.0 || minVal > 0.38 * minPeak) {
    return [bbox];
  }

  const leftEnd = Math.max(1, splitCol - 1);
  const rightStart = Math.min(w - 1, splitCol + 2);
  const boxLeft = boundingRectNonZero(mask, imgW, x, y, leftEnd, h);
  const boxRight = boundingRectNonZero(
    mask,
    imgW,
    x + rightStart,
    y,
    w - rightStart,
    h
  );
  if (!boxLeft || !boxRight) return [bbox];
  return [boxLeft, boxRight];
}

function dilateOrErodeCrop(
  crop: Uint8Array,
  w: number,
  h: number,
  mode: "dilate" | "erode",
  radius: number
): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = mode === "dilate" ? 0 : 255;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > radius * radius + 0.5) continue;
          const nx = x + dx;
          const val =
            ny >= 0 && ny < h && nx >= 0 && nx < w ? crop[ny * w + nx] : 0;
          if (mode === "dilate" ? val > best : val < best) best = val;
        }
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

async function formatDigitForMnist(
  normGray: Uint8Array,
  mask: Uint8Array,
  imgW: number,
  bbox: BBox
): Promise<Uint8Array> {
  // Extract crop
  let work: Uint8Array = new Uint8Array(bbox.w * bbox.h);
  let minX = bbox.w;
  let minY = bbox.h;
  let maxX = -1;
  let maxY = -1;
  for (let yy = 0; yy < bbox.h; yy++) {
    for (let xx = 0; xx < bbox.w; xx++) {
      const idx = (bbox.y + yy) * imgW + (bbox.x + xx);
      const val = mask[idx] > 0 ? normGray[idx] : 0;
      work[yy * bbox.w + xx] = val;
      if (val > 0) {
        if (xx < minX) minX = xx;
        if (xx > maxX) maxX = xx;
        if (yy < minY) minY = yy;
        if (yy > maxY) maxY = yy;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return new Uint8Array(28 * 28);
  }

  let cw = maxX - minX + 1;
  let ch = maxY - minY + 1;
  const trimmed = new Uint8Array(cw * ch);
  let activePixels = 0;
  for (let yy = 0; yy < ch; yy++) {
    for (let xx = 0; xx < cw; xx++) {
      const v = work[(minY + yy) * bbox.w + (minX + xx)];
      trimmed[yy * cw + xx] = v;
      if (v > 30) activePixels++;
    }
  }
  work = trimmed;

  const maxDim = Math.max(cw, ch);
  const fillRatio = activePixels / Math.max(1, cw * ch);
  // Estimate stroke width via area / perimeter proxy when maxDim > 24
  if (maxDim > 24) {
    let boundaryCount = 0;
    for (let yy = 0; yy < ch; yy++) {
      for (let xx = 0; xx < cw; xx++) {
        if (work[yy * cw + xx] <= 40) continue;
        const left = xx > 0 ? work[yy * cw + xx - 1] > 40 : false;
        const right = xx + 1 < cw ? work[yy * cw + xx + 1] > 40 : false;
        const up = yy > 0 ? work[(yy - 1) * cw + xx] > 40 : false;
        const down = yy + 1 < ch ? work[(yy + 1) * cw + xx] > 40 : false;
        if (!left || !right || !up || !down) boundaryCount++;
      }
    }
    const approxThickness = (2.0 * activePixels) / Math.max(1, boundaryCount);
    const estIn20 = approxThickness * (20.0 / maxDim);
    if (estIn20 < 1.8) {
      const r = Math.max(
        1,
        Math.min(3, Math.round((1.15 * maxDim) / 20.0 - approxThickness / 2))
      );
      work = dilateOrErodeCrop(work, cw, ch, "dilate", r);
    } else if (estIn20 > 3.8 && fillRatio > 0.5) {
      const eroded = dilateOrErodeCrop(work, cw, ch, "erode", 1);
      let erodedActive = 0;
      for (let i = 0; i < eroded.length; i++) if (eroded[i] > 30) erodedActive++;
      if (erodedActive > 0.2 * activePixels) work = eroded;
    }
  }

  const scale = 20.0 / maxDim;
  const newW = Math.max(1, Math.min(20, Math.round(cw * scale)));
  const newH = Math.max(1, Math.min(20, Math.round(ch * scale)));

  const { data: resizedBuf } = await sharp(Buffer.from(work), {
    raw: { width: cw, height: ch, channels: 1 },
  })
    .resize(newW, newH, { fit: "fill", kernel: "cubic" })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const canvas = new Float32Array(28 * 28);
  const padLeft = Math.floor((28 - newW) / 2);
  const padTop = Math.floor((28 - newH) / 2);
  for (let yy = 0; yy < newH; yy++) {
    for (let xx = 0; xx < newW; xx++) {
      canvas[(padTop + yy) * 28 + (padLeft + xx)] = resizedBuf[yy * newW + xx];
    }
  }

  // Center of mass alignment to (13.5, 13.5)
  let totalMass = 0;
  let sumY = 0;
  let sumX = 0;
  for (let yy = 0; yy < 28; yy++) {
    for (let xx = 0; xx < 28; xx++) {
      const val = canvas[yy * 28 + xx];
      totalMass += val;
      sumY += yy * val;
      sumX += xx * val;
    }
  }

  let shiftY = 0;
  let shiftX = 0;
  if (totalMass > 1e-6) {
    const cy = sumY / totalMass;
    const cx = sumX / totalMass;
    shiftY = Math.round(13.5 - cy);
    shiftX = Math.round(13.5 - cx);
  }

  let nzMinY = 28;
  let nzMaxY = -1;
  let nzMinX = 28;
  let nzMaxX = -1;
  for (let yy = 0; yy < 28; yy++) {
    for (let xx = 0; xx < 28; xx++) {
      if (canvas[yy * 28 + xx] > 15) {
        if (yy < nzMinY) nzMinY = yy;
        if (yy > nzMaxY) nzMaxY = yy;
        if (xx < nzMinX) nzMinX = xx;
        if (xx > nzMaxX) nzMaxX = xx;
      }
    }
  }
  if (nzMaxY >= nzMinY) {
    shiftY = Math.max(-nzMinY, Math.min(27 - nzMaxY, shiftY));
    shiftX = Math.max(-nzMinX, Math.min(27 - nzMaxX, shiftX));
  }

  const shifted = new Float32Array(28 * 28);
  let maxCanvas = 0;
  for (let yy = 0; yy < 28; yy++) {
    const sy = yy - shiftY;
    if (sy < 0 || sy >= 28) continue;
    for (let xx = 0; xx < 28; xx++) {
      const sx = xx - shiftX;
      if (sx < 0 || sx >= 28) continue;
      const val = canvas[sy * 28 + sx];
      shifted[yy * 28 + xx] = val;
      if (val > maxCanvas) maxCanvas = val;
    }
  }

  const out = new Uint8Array(28 * 28);
  for (let i = 0; i < 784; i++) {
    let val = maxCanvas > 0 ? (shifted[i] / maxCanvas) * 255.0 : 0;
    if (val < 12.0) val = 0;
    out[i] = Math.min(255, Math.max(0, Math.round(val)));
  }
  return out;
}

export async function segmentDigits(prep: PreprocessedResult): Promise<{
  digits: SegmentedDigit[];
  annotatedImageUrl: string;
  warnings: string[];
}> {
  const { width: imgW, height: imgH, binaryMask, normalizedGray } = prep;
  const rawComponents = connectedComponents(binaryMask, imgW, imgH);
  if (rawComponents.length === 0) {
    throw new ImageValidationError(
      "No se detectaron regiones de dígitos en la imagen."
    );
  }

  const maxArea = Math.max(...rawComponents.map((c) => c.area));
  const maxH = Math.max(...rawComponents.map((c) => c.h));

  const filteredBoxes: BBox[] = [];
  for (const c of rawComponents) {
    if (
      c.area < Math.max(6, Math.floor(0.03 * maxArea)) &&
      c.h < Math.floor(0.28 * maxH)
    ) {
      continue;
    }
    if (c.w < 2 && c.h < 4) continue;
    filteredBoxes.push({ x: c.x, y: c.y, w: c.w, h: c.h });
  }

  if (filteredBoxes.length === 0) {
    throw new ImageValidationError(
      "Los trazos detectados son demasiado pequeños o ruidosos."
    );
  }

  filteredBoxes.sort((a, b) => a.x - b.x);
  const mergedBoxes: BBox[] = [];
  for (const box of filteredBoxes) {
    if (mergedBoxes.length === 0) {
      mergedBoxes.push(box);
      continue;
    }
    const prev = mergedBoxes[mergedBoxes.length - 1];
    if (horizontalOverlapRatio(prev, box) >= 0.42) {
      mergedBoxes[mergedBoxes.length - 1] = mergeBoxes(prev, box);
    } else {
      mergedBoxes.push(box);
    }
  }

  const warnings: string[] = [];
  let finalBoxes: Array<{ bbox: BBox; split: boolean }> = [];

  if (mergedBoxes.length === 1) {
    const splitCandidates = tryVerticalProjectionSplit(
      mergedBoxes[0],
      binaryMask,
      imgW
    );
    if (splitCandidates.length === 2) {
      warnings.push(
        "Se detectaron dos dígitos muy próximos o en contacto; se separaron mediante perfil de proyección vertical."
      );
      for (const sb of splitCandidates) {
        finalBoxes.push({ bbox: sb, split: true });
      }
    } else {
      const { w, h } = mergedBoxes[0];
      if (w / Math.max(1, h) > 1.35) {
        warnings.push(
          "Se detectó una única región ancha que no pudo separarse limpiamente. Si escribió dos dígitos unidos, intente dejar una ligera separación entre ellos."
        );
      }
      finalBoxes.push({ bbox: mergedBoxes[0], split: false });
    }
  } else {
    for (const mb of mergedBoxes) {
      finalBoxes.push({ bbox: mb, split: false });
    }
  }

  if (finalBoxes.length > 2) {
    const areas = finalBoxes
      .map((b) => b.bbox.w * b.bbox.h)
      .sort((a, b) => b - a);
    const largestTwoMin = areas[1];
    const pruned = finalBoxes.filter(
      (b) => b.bbox.w * b.bbox.h >= 0.18 * largestTwoMin
    );
    if (pruned.length <= 2) {
      finalBoxes = pruned;
      warnings.push(
        "Se descartaron artefactos secundarios pequeños fuera de los dígitos principales."
      );
    } else {
      throw new ImageValidationError(
        `Se detectaron ${pruned.length} dígitos/regiones independientes, pero el sistema solo admite números entre 0 y 99 (máximo 2 dígitos).`
      );
    }
  }

  finalBoxes.sort((a, b) => a.bbox.x - b.bbox.x);

  const digits: SegmentedDigit[] = [];
  for (let i = 0; i < finalBoxes.length; i++) {
    const { bbox, split } = finalBoxes[i];
    const mnist28x28 = await formatDigitForMnist(
      normalizedGray,
      binaryMask,
      imgW,
      bbox
    );
    digits.push({
      index: i,
      bbox,
      mnist28x28,
      splitByProjection: split,
    });
  }

  // Build annotated image using SVG overlay on originalRgb
  const strokeWidth = Math.max(2, Math.min(4, Math.floor(Math.max(imgW, imgH) / 90)));
  const fontSize = Math.max(12, Math.min(22, Math.round(Math.max(imgW, imgH) / 14)));
  const rects = digits
    .map((d, idx) => {
      const color = d.splitByProjection ? "#e68c00" : "#00b45a";
      const labelY = Math.max(fontSize + 2, d.bbox.y - 4);
      return `
        <rect x="${d.bbox.x}" y="${d.bbox.y}" width="${d.bbox.w}" height="${d.bbox.h}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" />
        <text x="${d.bbox.x}" y="${labelY}" fill="${color}" font-family="sans-serif" font-size="${fontSize}" font-weight="bold">D${idx + 1}</text>
      `;
    })
    .join("\n");

  const overlaySvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${imgW}" height="${imgH}">${rects}</svg>`
  );
  const annotatedBuf = await sharp(prep.originalRgb, {
    raw: { width: imgW, height: imgH, channels: 3 },
  })
    .composite([{ input: overlaySvg, top: 0, left: 0 }])
    .png()
    .toBuffer();

  return {
    digits,
    annotatedImageUrl: `data:image/png;base64,${annotatedBuf.toString("base64")}`,
    warnings,
  };
}

function forwardDenseLayer(
  input: Float32Array,
  layer: DenseLayer
): Float32Array {
  const [inDim, outDim] = layer.kernel.shape;
  const kernel = layer.kernel.data;
  const bias = layer.bias.data;
  const out = new Float32Array(outDim);
  for (let j = 0; j < outDim; j++) {
    let sum = bias[j];
    for (let i = 0; i < inDim; i++) {
      sum += input[i] * kernel[i * outDim + j];
    }
    out[j] = layer.activation === "relu" ? (sum > 0 ? sum : 0) : sum;
  }
  if (layer.activation === "softmax") {
    let maxVal = -Infinity;
    for (let j = 0; j < outDim; j++) if (out[j] > maxVal) maxVal = out[j];
    let expSum = 0;
    for (let j = 0; j < outDim; j++) {
      const e = Math.exp(out[j] - maxVal);
      out[j] = e;
      expSum += e;
    }
    for (let j = 0; j < outDim; j++) out[j] /= expSum;
  }
  return out;
}

function predictMlpSingle(mnist28x28: Uint8Array): number[] {
  const weights = getMlpWeights();
  // Note: TAM_Lab's mnist_mlp.keras was trained on [0, 255] intensities!
  let cur: Float32Array = new Float32Array(784);
  for (let i = 0; i < 784; i++) cur[i] = mnist28x28[i];
  for (const layer of weights.layers) {
    cur = forwardDenseLayer(cur, layer);
  }
  return Array.from(cur);
}

interface CnnActivations {
  probabilities: number[];
  conv1: Float32Array; // 28 * 28 * 32
  pool1: Float32Array; // 14 * 14 * 32
  conv2: Float32Array; // 14 * 14 * 64
  pool2: Float32Array; // 7 * 7 * 64
}

function conv2dSameRelu(
  input: Float32Array,
  h: number,
  w: number,
  inCh: number,
  kernel: number[],
  bias: number[],
  outCh: number
): Float32Array {
  const out = new Float32Array(h * w * outCh);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const outBase = (y * w + x) * outCh;
      for (let c = 0; c < outCh; c++) {
        let sum = bias[c];
        for (let ky = -1; ky <= 1; ky++) {
          const iy = y + ky;
          if (iy < 0 || iy >= h) continue;
          for (let kx = -1; kx <= 1; kx++) {
            const ix = x + kx;
            if (ix < 0 || ix >= w) continue;
            const inBase = (iy * w + ix) * inCh;
            const kBase = ((ky + 1) * 3 + (kx + 1)) * inCh * outCh;
            for (let ic = 0; ic < inCh; ic++) {
              sum += input[inBase + ic] * kernel[kBase + ic * outCh + c];
            }
          }
        }
        out[outBase + c] = sum > 0 ? sum : 0;
      }
    }
  }
  return out;
}

function maxPool2x2(
  input: Float32Array,
  h: number,
  w: number,
  ch: number
): Float32Array {
  const oh = h >> 1;
  const ow = w >> 1;
  const out = new Float32Array(oh * ow * ch);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const oBase = (y * ow + x) * ch;
      const i00 = (y * 2 * w + x * 2) * ch;
      const i01 = (y * 2 * w + (x * 2 + 1)) * ch;
      const i10 = ((y * 2 + 1) * w + x * 2) * ch;
      const i11 = ((y * 2 + 1) * w + (x * 2 + 1)) * ch;
      for (let c = 0; c < ch; c++) {
        out[oBase + c] = Math.max(
          input[i00 + c],
          input[i01 + c],
          input[i10 + c],
          input[i11 + c]
        );
      }
    }
  }
  return out;
}

function predictCnnSingle(mnist28x28: Uint8Array): CnnActivations {
  const w = getCnnWeights();
  // TAM_Lab's mnist_cnn.keras expects [0.0, 1.0] normalized intensities
  const input = new Float32Array(28 * 28);
  for (let i = 0; i < 784; i++) input[i] = mnist28x28[i] / 255.0;

  const conv1 = conv2dSameRelu(
    input,
    28,
    28,
    1,
    w.conv1.kernel.data,
    w.conv1.bias.data,
    32
  );
  const pool1 = maxPool2x2(conv1, 28, 28, 32);
  const conv2 = conv2dSameRelu(
    pool1,
    14,
    14,
    32,
    w.conv2.kernel.data,
    w.conv2.bias.data,
    64
  );
  const pool2 = maxPool2x2(conv2, 14, 14, 64);

  // Dense(10, softmax) directly on flattened pool2 (7 * 7 * 64 = 3136)
  const [inDim, outDim] = w.dense.kernel.shape;
  const dKernel = w.dense.kernel.data;
  const dBias = w.dense.bias.data;
  const logits = new Float32Array(outDim);
  for (let j = 0; j < outDim; j++) {
    let sum = dBias[j];
    for (let i = 0; i < inDim; i++) {
      sum += pool2[i] * dKernel[i * outDim + j];
    }
    logits[j] = sum;
  }
  let maxL = -Infinity;
  for (let j = 0; j < outDim; j++) if (logits[j] > maxL) maxL = logits[j];
  let expSum = 0;
  const probs = new Array<number>(outDim);
  for (let j = 0; j < outDim; j++) {
    const e = Math.exp(logits[j] - maxL);
    probs[j] = e;
    expSum += e;
  }
  for (let j = 0; j < outDim; j++) probs[j] /= expSum;

  return { probabilities: probs, conv1, pool1, conv2, pool2 };
}

async function grayToDataUrl(
  buf: Uint8Array,
  w: number,
  h: number,
  scale = 1
): Promise<string> {
  let pipeline = sharp(Buffer.from(buf), {
    raw: { width: w, height: h, channels: 1 },
  });
  if (scale > 1) {
    pipeline = pipeline.resize(w * scale, h * scale, { kernel: "nearest" });
  }
  const png = await pipeline.png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

async function featureMapToDataUrl(
  tensor: Float32Array,
  h: number,
  w: number,
  channels: number,
  channelIdx: number,
  targetScale: number
): Promise<string> {
  let maxV = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = tensor[(y * w + x) * channels + channelIdx];
      if (v > maxV) maxV = v;
    }
  }
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = tensor[(y * w + x) * channels + channelIdx];
      gray[y * w + x] =
        maxV > 1e-8 ? Math.min(255, Math.round((v / maxV) * 255)) : 0;
    }
  }
  return grayToDataUrl(gray, w, h, targetScale);
}

export async function recognizeNumberTam(
  imageBuffer: Buffer,
  model: "mlp" | "cnn",
  includeFeatureMaps = true
): Promise<MnistRecognitionResponse> {
  const prep = await preprocessFullImage(imageBuffer);
  const seg = await segmentDigits(prep);
  const numDigits = seg.digits.length;
  const warnings = [...seg.warnings];

  const [binaryMaskUrl, normalizedGrayUrl, grayscaleUrl] = await Promise.all([
    grayToDataUrl(prep.binaryMask, prep.width, prep.height),
    grayToDataUrl(prep.normalizedGray, prep.width, prep.height),
    grayToDataUrl(prep.grayscale, prep.width, prep.height),
  ]);

  const digitPredictions: DigitPrediction[] = [];
  let recognizedNumber = 0;
  let formattedString = "";
  let jointConfidence = 1.0;

  for (let idx = 0; idx < numDigits; idx++) {
    const d = seg.digits[idx];
    let probs: number[];
    let conv1Maps: string[] | undefined;
    let pool1Maps: string[] | undefined;
    let conv2Maps: string[] | undefined;
    let pool2Maps: string[] | undefined;

    if (model === "cnn") {
      const acts = predictCnnSingle(d.mnist28x28);
      probs = acts.probabilities;
      if (includeFeatureMaps) {
        conv1Maps = await Promise.all(
          Array.from({ length: 16 }, (_, c) =>
            featureMapToDataUrl(acts.conv1, 28, 28, 32, c, 3)
          )
        );
        pool1Maps = await Promise.all(
          Array.from({ length: 16 }, (_, c) =>
            featureMapToDataUrl(acts.pool1, 14, 14, 32, c, 5)
          )
        );
        conv2Maps = await Promise.all(
          Array.from({ length: 16 }, (_, c) =>
            featureMapToDataUrl(acts.conv2, 14, 14, 64, c, 5)
          )
        );
        pool2Maps = await Promise.all(
          Array.from({ length: 16 }, (_, c) =>
            featureMapToDataUrl(acts.pool2, 7, 7, 64, c, 8)
          )
        );
      }
    } else {
      probs = predictMlpSingle(d.mnist28x28);
    }

    let predClass = 0;
    let conf = probs[0];
    for (let c = 1; c < probs.length; c++) {
      if (probs[c] > conf) {
        conf = probs[c];
        predClass = c;
      }
    }

    const roleLabel =
      numDigits === 1
        ? "Dígito único (Unidades)"
        : idx === 0
          ? "Decenas (Izquierda)"
          : "Unidades (Derecha)";

    if (conf < 0.75) {
      warnings.push(
        `Confianza moderada/baja en ${roleLabel}: ${(conf * 100).toFixed(1)}% para el dígito '${predClass}'. Verifique las probabilidades secundarias.`
      );
    }

    recognizedNumber = recognizedNumber * 10 + predClass;
    formattedString += String(predClass);
    jointConfidence *= conf;

    const mnist28x28DataUrl = await grayToDataUrl(d.mnist28x28, 28, 28, 5);
    digitPredictions.push({
      positionIndex: idx,
      roleLabel,
      predictedDigit: predClass,
      confidence: conf,
      probabilities: probs,
      bbox: d.bbox,
      splitByProjection: d.splitByProjection,
      mnist28x28DataUrl,
      conv1Maps,
      pool1Maps,
      conv2Maps,
      pool2Maps,
    });
  }

  if (numDigits === 2 && digitPredictions[0].predictedDigit === 0) {
    warnings.push(
      `Se reconocieron los dígitos '${formattedString}' (con cero inicial); su valor numérico entero es ${recognizedNumber}.`
    );
  }

  return {
    model,
    recognizedNumber,
    formattedString,
    numDigits,
    jointConfidence,
    warnings,
    annotatedImageUrl: seg.annotatedImageUrl,
    binaryMaskUrl,
    normalizedGrayUrl,
    grayscaleUrl,
    invertedPolarity: prep.invertedPolarity,
    digits: digitPredictions,
  };
}

export function getCnnKernelsWC1(): number[][][] {
  const w = getCnnWeights();
  const data = w.conv1.kernel.data; // shape [3, 3, 1, 32]
  const kernels: number[][][] = [];
  for (let f = 0; f < 32; f++) {
    const mat: number[][] = [];
    for (let ky = 0; ky < 3; ky++) {
      const row: number[] = [];
      for (let kx = 0; kx < 3; kx++) {
        row.push(data[(ky * 3 + kx) * 32 + f]);
      }
      mat.push(row);
    }
    kernels.push(mat);
  }
  return kernels;
}

export function listMnistGallery() {
  const samples = fs.existsSync(SAMPLES_DIR)
    ? fs
        .readdirSync(SAMPLES_DIR)
        .filter((f) => f.endsWith(".png"))
        .sort()
        .map((f) => ({
          id: `sample_images/${f}`,
          name: f,
          category: "Muestra sintética (0-99)",
          url: `/api/mnist/sample-image?file=${encodeURIComponent(`sample_images/${f}`)}`,
        }))
    : [];
  const photos = fs.existsSync(PHOTOS_DIR)
    ? fs
        .readdirSync(PHOTOS_DIR)
        .filter((f) => /\.(jpg|jpeg|png)$/i.test(f))
        .sort()
        .map((f) => ({
          id: `images/${f}`,
          name: f,
          category: "Fotografía manuscrita real",
          url: `/api/mnist/sample-image?file=${encodeURIComponent(`images/${f}`)}`,
        }))
    : [];
  return [...samples, ...photos];
}

export function resolveGalleryImageBuffer(relFile: string): Buffer {
  const clean = relFile.replace(/^\/+/, "");
  let target: string;
  if (clean.startsWith("sample_images/")) {
    target = path.resolve(SAMPLES_DIR, path.basename(clean));
    if (!target.startsWith(SAMPLES_DIR)) {
      throw new ImageValidationError("Ruta de imagen inválida.");
    }
  } else if (clean.startsWith("images/")) {
    target = path.resolve(PHOTOS_DIR, path.basename(clean));
    if (!target.startsWith(PHOTOS_DIR)) {
      throw new ImageValidationError("Ruta de imagen inválida.");
    }
  } else {
    throw new ImageValidationError("Origen de imagen no permitido.");
  }
  if (!fs.existsSync(target)) {
    throw new ImageValidationError("Imagen de galería no encontrada.", 404);
  }
  return fs.readFileSync(target);
}

export function getMnistComparisonData() {
  const mlpMetrics = JSON.parse(
    fs.readFileSync(path.join(MODELS_DIR, "training_metrics.json"), "utf-8")
  );
  const cnnMetrics = JSON.parse(
    fs.readFileSync(path.join(MODELS_DIR, "cnn_training_metrics.json"), "utf-8")
  );
  const testResults = JSON.parse(
    fs.readFileSync(path.join(REPORTS_DIR, "test_results.json"), "utf-8")
  );
  const reportMarkdown = fs.readFileSync(
    path.join(REPORTS_DIR, "REPORTE_PRUEBAS.md"),
    "utf-8"
  );
  return { mlpMetrics, cnnMetrics, testResults, reportMarkdown };
}
