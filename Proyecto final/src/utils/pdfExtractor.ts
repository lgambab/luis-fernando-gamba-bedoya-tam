import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedPdfPage {
  page: number;
  text: string;
}

export interface ExtractedPdfResult {
  totalPages: number;
  pages: ExtractedPdfPage[];
  totalChars: number;
}

export async function extractPdfPagesClient(
  file: File,
  onProgress?: (page: number, totalPages: number) => void
): Promise<ExtractedPdfResult> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  try {
    const totalPages = pdfDoc.numPages;
    const pages: ExtractedPdfPage[] = [];
    let totalChars = 0;

    for (let p = 1; p <= totalPages; p++) {
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      if (text.length > 0) {
        totalChars += text.length;
        pages.push({ page: p, text });
      }
      onProgress?.(p, totalPages);
    }

    return { totalPages, pages, totalChars };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}
