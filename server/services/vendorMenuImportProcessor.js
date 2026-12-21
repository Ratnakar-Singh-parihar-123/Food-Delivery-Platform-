import os from "node:os";
import fs from "node:fs/promises";
import VendorMenuImport from "../models/VendorMenuImport.js";
import MenuItem from "../models/MenuItem.js";
import { getMenuImportCategoryOptions } from "./menuImportCategories.js";
import {
  createMenuOcrWorker,
  extractImageMenuPage,
  extractPdfMenuPages,
} from "./menuDocumentExtractor.js";
import { normalizeMenuText, parseMenuPages } from "./menuImportParsing.js";
import {
  menuImportStorageDirectory,
  removeMenuImportFiles,
  resolveMenuImportPath,
} from "./menuImportStorage.js";

const LEASE_MILLISECONDS = 5 * 60 * 1000;
const MAX_PROCESSING_ATTEMPTS = 3;

const workerId = `${os.hostname()}:${process.pid}`;

export async function processNextVendorMenuImport() {
  const now = new Date();
  const job = await VendorMenuImport.findOneAndUpdate(
    {
      attempts: { $lt: MAX_PROCESSING_ATTEMPTS },
      $or: [
        { status: "queued" },
        { status: "processing", leaseExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "processing",
        workerId,
        leaseExpiresAt: new Date(now.getTime() + LEASE_MILLISECONDS),
        progress: 1,
        processingMessage: "Preparing uploaded documents",
        errorMessage: "",
      },
      $inc: { attempts: 1 },
    },
    { returnDocument: "after", sort: { createdAt: 1 } },
  ).select("+documents.storagePath");

  if (!job) return false;

  let ocrWorker = null;
  let lastProgressWrite = 0;
  const getOcrWorker = async () => {
    if (!ocrWorker) {
      ocrWorker = await createMenuOcrWorker((message) => {
        if (message.status !== "recognizing text") return;
        const nowMs = Date.now();
        if (nowMs - lastProgressWrite < 2500) return;
        lastProgressWrite = nowMs;
        void updateLease(job, {
          progress: Math.max(job.progress, 20),
          processingMessage: "Reading menu text",
        }).catch((error) => {
          console.error("Vendor menu import OCR progress update failed:", {
            importId: String(job._id),
            errorName: error.name,
          });
        });
      });
    }
    return ocrWorker;
  };

  const heartbeat = setInterval(() => {
    updateLease(job).catch((error) => {
      console.error("Vendor menu import worker heartbeat failed:", {
        importId: String(job._id),
        errorName: error.name,
      });
    });
  }, 60_000);
  heartbeat.unref();

  try {
    await fs.access(menuImportStorageDirectory);
    const categoryOptions = await getMenuImportCategoryOptions(job.vendorId);
    const pages = [];
    let skippedCount = 0;
    const skippedReasons = [];

    for (const [documentIndex, document] of job.documents.entries()) {
      const filePath = resolveMenuImportPath(document.storagePath);
      const buffer = await fs.readFile(filePath);
      const progressBase = 10 + Math.floor((documentIndex / job.documents.length) * 70);
      await updateLease(job, {
        progress: progressBase,
        processingMessage: `Reading ${document.originalName}`,
      });

      const extracted =
        document.mimeType === "application/pdf"
          ? await extractPdfMenuPages(
              buffer,
              getOcrWorker,
              documentIndex,
              async (pageNumber, pageCount) => {
                document.pageCount = pageCount;
                await updateLease(job, {
                  progress:
                    progressBase +
                    Math.floor((pageNumber / pageCount) * (70 / job.documents.length)),
                  processingMessage: `Reading page ${pageNumber} of ${pageCount}`,
                });
              },
            )
          : await extractImageMenuPage(buffer, getOcrWorker, documentIndex);

      document.pageCount = extracted.pageCount;
      pages.push(...extracted.pages);
    }

    const extractedItems = parseMenuPages(
      pages,
      categoryOptions,
      ({ pageNumber }) => {
        skippedCount += 1;
        if (skippedReasons.length < 50) {
          skippedReasons.push(
            `Page ${pageNumber || "unknown"}: an extracted line did not contain a valid item name.`,
          );
        }
      },
    );
    const existingItems = await MenuItem.find({ vendorId: job.vendorId })
      .select("name price")
      .lean();
    const existingKeys = new Map(
      existingItems.map((item) => [
        `${normalizeMenuText(item.name)}:${Number(item.price).toFixed(2)}`,
        item._id,
      ]),
    );
    for (const item of extractedItems) {
      if (item.price === null) continue;
      const key = `${normalizeMenuText(item.name)}:${Number(item.price).toFixed(2)}`;
      const duplicateId = existingKeys.get(key);
      if (duplicateId) {
        item.reviewStatus = "possible_duplicate";
        item.approved = false;
        item.duplicateMenuItemId = duplicateId;
        item.importError = "An existing menu item matches this name and price.";
      }
    }

    const result = await VendorMenuImport.updateOne(
      { _id: job._id, status: "processing", workerId },
      {
        $set: {
          items: extractedItems,
          skippedCount,
          skippedReasons,
          status: "review_ready",
          progress: 100,
          processingMessage: extractedItems.length
            ? "Extraction complete. Review every item before importing."
            : "No menu items were detected. Add items manually or upload a clearer menu.",
          workerId: "",
          leaseExpiresAt: null,
          processedAt: new Date(),
          errorMessage: "",
        },
      },
    );
    if (!result.matchedCount) {
      throw new Error("Menu import processing lease was lost.");
    }
    return true;
  } catch (error) {
    console.error("Vendor menu import processing failed:", {
      importId: String(job._id),
      errorName: error.name,
      message: error.message,
    });
    await VendorMenuImport.updateOne(
      { _id: job._id, status: "processing", workerId },
      {
        $set: {
          status: "failed",
          progress: 0,
          processingMessage: "",
          errorMessage: getSafeProcessingError(error),
          workerId: "",
          leaseExpiresAt: null,
        },
      },
    );
    return true;
  } finally {
    clearInterval(heartbeat);
    if (ocrWorker) {
      await ocrWorker.terminate().catch((error) => {
        console.error("Could not terminate menu OCR worker:", {
          errorName: error.name,
        });
      });
    }
  }
}

async function updateLease(job, updates = {}) {
  const result = await VendorMenuImport.updateOne(
    { _id: job._id, status: "processing", workerId },
    {
      $set: {
        ...updates,
        leaseExpiresAt: new Date(Date.now() + LEASE_MILLISECONDS),
      },
    },
  );
  if (!result.matchedCount) {
    throw new Error("Menu import processing lease was lost.");
  }
  Object.assign(job, updates);
}

function getSafeProcessingError(error) {
  if (/between 1 and 30 pages/.test(error.message)) return error.message;
  if (/limited to 500 item candidates/.test(error.message)) return error.message;
  if (error.code === "ENOENT") {
    return "The private source file is no longer available. Upload the menu again.";
  }
  if (/invalid private menu import file path/i.test(error.message)) {
    return "The private source file could not be located. Re-upload the menu.";
  }
  return "Could not read this menu. It may be damaged, encrypted, or unreadable; retry or upload a clearer file.";
}

export async function cleanupExpiredVendorMenuImportSources(now = new Date()) {
  const jobs = await VendorMenuImport.find({
    sourceExpiresAt: { $lte: now },
    status: { $in: ["review_ready", "partially_imported", "imported", "failed"] },
    "documents.storagePath": { $ne: "" },
  })
    .select("+documents.storagePath")
    .limit(50);

  for (const job of jobs) {
    await removeMenuImportFiles(
      job.documents
        .map((document) => document.storagePath)
        .filter(Boolean),
    );
    await VendorMenuImport.updateOne(
      { _id: job._id, status: { $ne: "processing" } },
      {
        $set: {
          "documents.$[].storagePath": "",
          sourceExpiresAt: null,
        },
      },
    );
  }
  return jobs.length;
}

