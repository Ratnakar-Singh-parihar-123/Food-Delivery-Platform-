import { createRequire } from "node:module";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createWorker } from "tesseract.js";

const require = createRequire(import.meta.url);
const bundledEnglishData = require("@tesseract.js-data/eng");
const MAX_PDF_PAGES = 30;
const MAX_RENDER_PIXELS = 5_000_000;

export async function createMenuOcrWorker(logger = () => {}) {
  const tessdataDirectory =
    process.env.MENU_IMPORT_TESSDATA_DIR || bundledEnglishData.langPath;
  return createWorker("eng", 1, {
    langPath: tessdataDirectory,
    gzip: true,
    cacheMethod: "none",
    logger,
  });
}

function extractTextLines(items) {
  const lines = [];
  let current = "";
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    current += `${current && !current.endsWith(" ") ? " " : ""}${item.str}`;
    if (item.hasEOL) {
      if (current.trim()) lines.push(current.trim());
      current = "";
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines.join("\n");
}

function hasUsablePdfText(text) {
  const compact = text.replace(/\s/g, "");
  const letters = compact.match(/[\p{L}]/gu)?.length || 0;
  return compact.length >= 24 && letters >= 8;
}

async function ocrPng(worker, image) {
  const result = await worker.recognize(image);
  return {
    text: result.data.text || "",
    confidence: Math.max(0, Math.min(1, Number(result.data.confidence || 0) / 100)),
  };
}

export async function extractImageMenuPage(buffer, getOcrWorker, documentIndex = 0) {
  const worker = await getOcrWorker();
  const image = await loadImage(buffer);
  const scale = Math.min(
    1,
    1800 / Math.max(image.width, image.height),
    Math.sqrt(
      MAX_RENDER_PIXELS / Math.max(1, image.width * image.height),
    ),
  );
  const canvas = createCanvas(
    Math.max(1, Math.ceil(image.width * scale)),
    Math.max(1, Math.ceil(image.height * scale)),
  );
  canvas.getContext("2d").drawImage(
    image,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const result = await ocrPng(worker, canvas.toBuffer("image/png"));
  return {
    pages: [
      {
        documentIndex,
        pageNumber: 1,
        source: "ocr",
        confidence: result.confidence,
        text: result.text,
      },
    ],
    pageCount: 1,
  };
}

export async function extractPdfMenuPages(
  buffer,
  getOcrWorker,
  documentIndex = 0,
  onPage = () => {},
) {
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  });
  const pdf = await loadingTask.promise;
  try {
    if (!pdf.numPages || pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`PDFs must contain between 1 and ${MAX_PDF_PAGES} pages.`);
    }

    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = extractTextLines(content.items);
      let pageResult = {
        documentIndex,
        pageNumber,
        source: "text",
        confidence: 1,
        text,
      };

      if (!hasUsablePdfText(text)) {
        const worker = await getOcrWorker();
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          2,
          1800 / baseViewport.width,
          Math.sqrt(
            MAX_RENDER_PIXELS /
              Math.max(1, baseViewport.width * baseViewport.height),
          ),
        );
        const viewport = page.getViewport({ scale });
        const canvas = createCanvas(
          Math.max(1, Math.ceil(viewport.width)),
          Math.max(1, Math.ceil(viewport.height)),
        );
        await page.render({
          canvasContext: canvas.getContext("2d"),
          viewport,
        }).promise;
        const ocrResult = await ocrPng(worker, canvas.toBuffer("image/png"));
        pageResult = {
          ...pageResult,
          source: "ocr",
          confidence: ocrResult.confidence,
          text: ocrResult.text,
        };
      }

      pages.push(pageResult);
      await onPage(pageNumber, pdf.numPages);
      page.cleanup();
    }
    return { pages, pageCount: pdf.numPages };
  } finally {
    await pdf.destroy();
  }
}
