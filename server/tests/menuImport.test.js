import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import mongoose from "mongoose";
import {
  createVendorMenuImport,
  createManualVendorMenuImport,
  getVendorMenuImport,
  commitVendorMenuImport,
  updateVendorMenuImportItem,
  uploadVendorMenuImportItemImage,
} from "../controllers/vendorMenuImportController.js";
import MenuItem from "../models/MenuItem.js";
import VendorMenuImport from "../models/VendorMenuImport.js";
import VendorCategory from "../models/VendorCategory.js";
import FoodCategory from "../models/FoodCategory.js";
import {
  createMenuOcrWorker,
  extractImageMenuPage,
  extractPdfMenuPages,
} from "../services/menuDocumentExtractor.js";
import {
  normalizeMenuText,
  parseMenuPages,
  suggestMenuCategory,
} from "../services/menuImportParsing.js";
import {
  hashMenuImportDocuments,
  validateMenuImportFile,
} from "../services/menuImportSecurity.js";
import {
  ensureMenuImportStorage,
  menuImportStorageDirectory,
  removeMenuImportFile,
  resolveMenuImportPath,
} from "../services/menuImportStorage.js";
import { removeStoredMenuImage } from "../services/menuImageStorage.js";

function makePdf(objects) {
  const chunks = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let length = chunks[0].length;
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(length);
    const object = Buffer.isBuffer(objects[index])
      ? objects[index]
      : Buffer.from(objects[index], "ascii");
    const chunk = Buffer.concat([
      Buffer.from(`${index + 1} 0 obj\n`, "ascii"),
      object,
      Buffer.from("\nendobj\n", "ascii"),
    ]);
    chunks.push(chunk);
    length += chunk.length;
  }
  const xrefOffset = length;
  const xref = [
    `xref\n0 ${objects.length + 1}\n`,
    "0000000000 65535 f \n",
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`),
  ].join("");
  chunks.push(
    Buffer.from(
      `${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
      "ascii",
    ),
  );
  return Buffer.concat(chunks);
}

function makeTextPdf(text) {
  const escaped = text.replace(/[\\()]/g, "\\$&");
  const stream = `BT /F1 22 Tf 48 720 Td (${escaped}) Tj ET`;
  return makePdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ]);
}

function makeScannedPdf(jpeg, width, height) {
  const pageContent = "q 500 0 0 180 56 330 cm /Im0 Do Q";
  return makePdf([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(pageContent)} >>\nstream\n${pageContent}\nendstream`,
    Buffer.concat([
      Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
        "ascii",
      ),
      jpeg,
      Buffer.from("\nendstream", "ascii"),
    ]),
  ]);
}

function invoke(handler, req) {
  return new Promise((resolve, reject) => {
    handler(
      req,
      {
        status(statusCode) {
          this.statusCode = statusCode;
          return this;
        },
        json(body) {
          resolve({ statusCode: this.statusCode || 200, body });
        },
      },
      reject,
    );
  });
}

assert.equal(normalizeMenuText("  BÉVERAGES & Snacks "), "beverages and snacks");
assert.equal(
  suggestMenuCategory("Beverges", [
    { id: "category-1", kind: "vendor", name: "Beverages" },
  ])?.id,
  "category-1",
);

const parsed = parseMenuPages(
  [
    {
      documentIndex: 0,
      pageNumber: 3,
      source: "text",
      text: [
        "STARTERS",
        "Paneer Tikka ₹ 240",
        "Chargrilled cottage cheese with spices.",
        "Extra cheese ₹ 30",
        "Kadai Paneer",
        "Paneer Tikka ₹240",
        "Paneer Tikka Regular 180 Large 260",
        "Chicken Kebab (non-veg) 300",
      ].join("\n"),
    },
  ],
  [{ id: "starters-1", kind: "global", name: "Starters" }],
);
assert.equal(parsed.find((item) => item.name === "Paneer Tikka").price, 240);
assert.equal(
  parsed.find((item) => item.name === "Paneer Tikka").description,
  "Chargrilled cottage cheese with spices.",
);
assert.equal(parsed.find((item) => item.addOns.length)?.addOns[0].name, "Extra cheese");
assert.equal(parsed.find((item) => item.name === "Kadai Paneer").reviewStatus, "missing_price");
assert.equal(parsed.find((item) => item.name === "Kadai Paneer").price, null);
assert.equal(parsed.find((item) => item.name === "Kadai Paneer").preparationTime, null);
assert.equal(parsed.find((item) => item.variants.length)?.variants.length, 2);
assert.equal(parsed.find((item) => item.name === "Chicken Kebab").isVeg, false);
assert.ok(parsed.some((item) => item.reviewStatus === "possible_duplicate"));

const labeledFields = parseMenuPages([
  {
    documentIndex: 0,
    pageNumber: 1,
    source: "text",
    text: [
      "Item Name: Margherita Pizza",
      "Description: Classic cheese pizza with tomato sauce.",
      "Price: ₹149",
      "Making Time: 18 minutes",
      "Item Name: Garlic Bread",
    ].join("\n"),
  },
]);
assert.deepEqual(
  {
    name: labeledFields[0].name,
    description: labeledFields[0].description,
    price: labeledFields[0].price,
    preparationTime: labeledFields[0].preparationTime,
  },
  {
    name: "Margherita Pizza",
    description: "Classic cheese pizza with tomato sauce.",
    price: 149,
    preparationTime: 18,
  },
);
assert.equal(labeledFields[1].name, "Garlic Bread");
assert.equal(labeledFields[1].price, null);
assert.equal(parsed[0].pageNumber, 3);

const preparedItem = parseMenuPages([
  {
    pageNumber: 1,
    source: "text",
    text: "Margherita Pizza ₹149 Prep time: 18 min",
  },
]);
assert.equal(preparedItem[0].name, "Margherita Pizza");
assert.equal(preparedItem[0].price, 149);
assert.equal(preparedItem[0].preparationTime, 18);

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpegSignature = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const webpSignature = Buffer.from("RIFF0000WEBP", "ascii");
assert.equal(
  validateMenuImportFile(
    { originalname: "menu.pdf", mimetype: "application/pdf" },
    Buffer.from("%PDF-1.4"),
  ),
  "application/pdf",
);
assert.equal(
  validateMenuImportFile(
    { originalname: "menu.jpg", mimetype: "image/jpeg" },
    jpegSignature,
  ),
  "image/jpeg",
);
assert.equal(
  validateMenuImportFile(
    { originalname: "menu.png", mimetype: "image/png" },
    pngSignature,
  ),
  "image/png",
);
assert.equal(
  validateMenuImportFile(
    { originalname: "menu.webp", mimetype: "image/webp" },
    webpSignature,
  ),
  "image/webp",
);
const menuItemDefaults = new MenuItem({
  vendorId: new mongoose.Types.ObjectId(),
  categoryId: new mongoose.Types.ObjectId(),
  name: "Test item",
  price: 100,
});
assert.equal(menuItemDefaults.preparationTime, null);
assert.throws(
  () =>
    validateMenuImportFile(
      { originalname: "menu.png", mimetype: "image/png" },
      Buffer.from("%PDF-1.4"),
    ),
  /not a valid PDF, JPG, or PNG/,
);
assert.equal(
  hashMenuImportDocuments(["a".repeat(64), "b".repeat(64)]),
  hashMenuImportDocuments(["b".repeat(64), "a".repeat(64)]),
);

const menuImagePath = path.resolve(
  "uploads",
  "vendors",
  "menu",
  `menu-image-test-${crypto.randomUUID()}.jpg`,
);
await fs.mkdir(path.dirname(menuImagePath), { recursive: true });
await fs.writeFile(menuImagePath, Buffer.from("menu image"));
try {
  await removeStoredMenuImage(
    `/uploads/vendors/menu/${path.basename(menuImagePath)}`,
  );
  await assert.rejects(fs.access(menuImagePath), { code: "ENOENT" });
} finally {
  await fs.rm(menuImagePath, { force: true });
}

const pdf = makeTextPdf("Paneer Tikka Rs 250 | Masala Dosa Rs 180");
const textPdf = await extractPdfMenuPages(pdf, async () => {
  throw new Error("Text PDF must not invoke OCR.");
});
assert.equal(textPdf.pageCount, 1);
assert.match(textPdf.pages[0].text, /Paneer Tikka/);
assert.equal(textPdf.pages[0].source, "text");

const multiPagePdf = makePdf([
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 6 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 7 0 R >>",
  `<< /Length ${Buffer.byteLength("BT /F1 22 Tf 48 720 Td (Paneer Tikka Special Meal Rs 250) Tj ET")} >>\nstream\nBT /F1 22 Tf 48 720 Td (Paneer Tikka Special Meal Rs 250) Tj ET\nendstream`,
  `<< /Length ${Buffer.byteLength("BT /F1 22 Tf 48 720 Td (Masala Dosa with Butter Rs 180) Tj ET")} >>\nstream\nBT /F1 22 Tf 48 720 Td (Masala Dosa with Butter Rs 180) Tj ET\nendstream`,
]);
const multiPageText = await extractPdfMenuPages(multiPagePdf, async () => {
  throw new Error("Selectable text on every page must not invoke OCR.");
});
assert.equal(multiPageText.pageCount, 2);
assert.match(multiPageText.pages[0].text, /Paneer Tikka Special Meal/);
assert.match(multiPageText.pages[1].text, /Masala Dosa with Butter/);

const canvas = createCanvas(1400, 320);
const context = canvas.getContext("2d");
context.fillStyle = "#ffffff";
context.fillRect(0, 0, canvas.width, canvas.height);
context.fillStyle = "#000000";
context.font = "bold 84px Arial";
context.fillText("Paneer Tikka Rs 250", 60, 190);
const imageBuffer = canvas.toBuffer("image/jpeg", 90);

const ocrWorker = await createMenuOcrWorker();
try {
  const imagePage = await extractImageMenuPage(imageBuffer, async () => ocrWorker);
  assert.match(imagePage.pages[0].text.toLowerCase(), /paneer/);
  const imageItems = parseMenuPages(imagePage.pages);
  assert.ok(imageItems.some((item) => item.name.toLowerCase().includes("paneer") && item.price === 250));

  const scannedPdf = makeScannedPdf(imageBuffer, canvas.width, canvas.height);
  const scannedPages = await extractPdfMenuPages(scannedPdf, async () => ocrWorker);
  assert.equal(scannedPages.pages[0].source, "ocr");
  assert.match(scannedPages.pages[0].text.toLowerCase(), /paneer/);
  console.log("PDF text extraction, scanned PDF OCR, and image OCR checks ok");
} finally {
  await ocrWorker.terminate();
}

const originalImportFindOne = VendorMenuImport.findOne;
const vendorId = new mongoose.Types.ObjectId();
let capturedImportFilter;
try {
  VendorMenuImport.findOne = (filter) => ({
    populate: async () => {
      capturedImportFilter = filter;
      return null;
    },
  });
  await assert.rejects(
    invoke(getVendorMenuImport, {
      params: { importId: new mongoose.Types.ObjectId().toString() },
      vendor: { _id: vendorId },
    }),
    (error) => error.statusCode === 404,
  );
  assert.equal(String(capturedImportFilter.vendorId), String(vendorId));

} finally {
  VendorMenuImport.findOne = originalImportFindOne;
}

const originalImportFindOneForCategory = VendorMenuImport.findOne;
const originalVendorCategoryFindOne = VendorCategory.findOne;
const originalFoodCategoryFindOne = FoodCategory.findOne;
const categoryVendorId = new mongoose.Types.ObjectId();
const categoryId = new mongoose.Types.ObjectId();
const categoryJob = new VendorMenuImport({
  vendorId: categoryVendorId,
  documentHash: "c".repeat(64),
  documents: [
    {
      originalName: "menu.png",
      storagePath: "/private/menu.png",
      mimeType: "image/png",
      size: 10,
      sha256: "f".repeat(64),
    },
  ],
  status: "review_ready",
  items: [{ name: "Paneer Tikka", price: null }],
});
let queriedGlobalCategory = false;
categoryJob.save = async () => categoryJob;
try {
  VendorMenuImport.findOne = async () => categoryJob;
  VendorCategory.findOne = () => ({ select: async () => null });
  FoodCategory.findOne = async () => {
    queriedGlobalCategory = true;
    return { _id: categoryId };
  };
  await assert.rejects(
    invoke(updateVendorMenuImportItem, {
      params: {
        importId: new mongoose.Types.ObjectId().toString(),
        itemId: String(categoryJob.items[0]._id),
      },
      vendor: { _id: categoryVendorId },
      body: { categoryId: String(categoryId), categoryKind: "vendor" },
    }),
    (error) => error.statusCode === 400,
  );
  assert.equal(queriedGlobalCategory, false);
} finally {
  VendorMenuImport.findOne = originalImportFindOneForCategory;
  VendorCategory.findOne = originalVendorCategoryFindOne;
  FoodCategory.findOne = originalFoodCategoryFindOne;
}

const originalFindOneForUpload = VendorMenuImport.findOne;
const testUploadPath = resolveMenuImportPath(
  path.join(menuImportStorageDirectory, `menu-import-test-${crypto.randomUUID()}.png`),
);
await ensureMenuImportStorage();
await fs.writeFile(testUploadPath, Buffer.concat([pngSignature, Buffer.alloc(8)]));
const uploadVendorId = new mongoose.Types.ObjectId();
let uploadFilter;
try {
  VendorMenuImport.findOne = async (filter) => {
    uploadFilter = filter;
    return {
      toObject: () => ({
        _id: new mongoose.Types.ObjectId(),
        vendorId: uploadVendorId,
        documents: [{ originalName: "previous.png", storagePath: "/private/file" }],
        items: [],
        status: "queued",
      }),
    };
  };
  const response = await invoke(createVendorMenuImport, {
    vendor: { _id: uploadVendorId },
    body: { vendorId: new mongoose.Types.ObjectId().toString() },
    files: [
      {
        path: testUploadPath,
        size: pngSignature.length + 8,
        originalname: "menu.png",
        mimetype: "image/png",
      },
    ],
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.duplicate, true);
  assert.equal(String(uploadFilter.vendorId), String(uploadVendorId));
  await assert.rejects(fs.access(testUploadPath), { code: "ENOENT" });
} finally {
  VendorMenuImport.findOne = originalFindOneForUpload;
  await removeMenuImportFile(testUploadPath);
}

const originalManualCreate = VendorMenuImport.create;
const manualVendorId = new mongoose.Types.ObjectId();
try {
  VendorMenuImport.create = async (record) => new VendorMenuImport(record);
  const response = await invoke(createManualVendorMenuImport, {
    vendor: { _id: manualVendorId },
    body: { name: "Margherita Pizza", description: "Tomato and cheese." },
  });
  assert.equal(response.statusCode, 201);
  const manualImport = response.body.data.import;
  assert.equal(manualImport.sourceType, "manual");
  assert.equal(manualImport.documents.length, 0);
  assert.equal(manualImport.items[0].price, null);
  assert.equal(manualImport.items[0].preparationTime, null);
  assert.equal(manualImport.results.detected, 1);
  assert.equal(manualImport.results.drafts, 1);
} finally {
  VendorMenuImport.create = originalManualCreate;
}

const originalFindOneForImage = VendorMenuImport.findOne;
const imageVendorId = new mongoose.Types.ObjectId();
const imageImport = new VendorMenuImport({
  vendorId: imageVendorId,
  sourceType: "manual",
  documentHash: "b".repeat(64),
  documents: [],
  status: "review_ready",
  items: [{ name: "Margherita Pizza" }],
});
imageImport.save = async () => imageImport;
const uploadedMenuImagePath = path.resolve(
  "uploads",
  "vendors",
  "menu",
  `menu-import-image-test-${crypto.randomUUID()}.png`,
);
await fs.mkdir(path.dirname(uploadedMenuImagePath), { recursive: true });
await fs.writeFile(uploadedMenuImagePath, Buffer.concat([pngSignature, Buffer.alloc(8)]));
let imageQuery;
try {
  VendorMenuImport.findOne = async (filter) => {
    imageQuery = filter;
    return imageImport;
  };
  const response = await invoke(uploadVendorMenuImportItemImage, {
    params: {
      importId: String(imageImport._id),
      itemId: String(imageImport.items[0]._id),
    },
    vendor: { _id: imageVendorId },
    file: {
      path: uploadedMenuImagePath,
      filename: path.basename(uploadedMenuImagePath),
      originalname: "dish.png",
      mimetype: "image/png",
    },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(String(imageQuery.vendorId), String(imageVendorId));
  assert.equal(
    imageImport.items[0].image,
    `/uploads/vendors/menu/${path.basename(uploadedMenuImagePath)}`,
  );
  await removeStoredMenuImage(imageImport.items[0].image);
} finally {
  VendorMenuImport.findOne = originalFindOneForImage;
  await fs.rm(uploadedMenuImagePath, { force: true });
}

const originalImportFindOneForCommit = VendorMenuImport.findOne;
const originalFindOneAndUpdate = VendorMenuImport.findOneAndUpdate;
const originalUpdateOne = VendorMenuImport.updateOne;
const originalMenuItemFind = MenuItem.find;
const originalMenuItemFindOneForCommit = MenuItem.findOne;
const commitVendorId = new mongoose.Types.ObjectId();
const existingMenuItemId = new mongoose.Types.ObjectId();
const commitJob = new VendorMenuImport({
  vendorId: commitVendorId,
  documentHash: "d".repeat(64),
  documents: [
    {
      originalName: "menu.pdf",
      storagePath: "/private/menu.pdf",
      mimeType: "application/pdf",
      size: 10,
      sha256: "e".repeat(64),
    },
  ],
  status: "review_ready",
  items: [
    {
      name: "Paneer Tikka",
      price: 250,
      approved: true,
      categoryId: new mongoose.Types.ObjectId(),
      categoryKind: "vendor",
    },
  ],
});
commitJob.save = async () => commitJob;
try {
  VendorMenuImport.findOne = async () => commitJob;
  VendorMenuImport.findOneAndUpdate = async () => commitJob;
  VendorMenuImport.updateOne = async () => ({ matchedCount: 1 });
  MenuItem.find = () => ({
    select() {
      return this;
    },
    lean: async () => [],
  });
  MenuItem.findOne = () => ({
    select: async () => ({ _id: existingMenuItemId }),
  });
  const response = await invoke(commitVendorMenuImport, {
    params: {
      importId: new mongoose.Types.ObjectId().toString(),
    },
    vendor: { _id: commitVendorId },
    body: { itemIds: [String(commitJob.items[0]._id)] },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.imported[0].idempotent, true);
  assert.equal(commitJob.status, "imported");
  assert.equal(String(commitJob.items[0].importedMenuItemId), String(existingMenuItemId));
  console.log("Vendor ownership scoping, document dedupe, and idempotent retry checks ok");
} finally {
  VendorMenuImport.findOne = originalImportFindOneForCommit;
  VendorMenuImport.findOneAndUpdate = originalFindOneAndUpdate;
  VendorMenuImport.updateOne = originalUpdateOne;
  MenuItem.find = originalMenuItemFind;
  MenuItem.findOne = originalMenuItemFindOneForCommit;
}
