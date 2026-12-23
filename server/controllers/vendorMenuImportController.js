import fs from "node:fs/promises";
import crypto from "node:crypto";
import mongoose from "mongoose";
import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import MenuItem from "../models/MenuItem.js";
import VendorMenuImport from "../models/VendorMenuImport.js";
import VendorCategory from "../models/VendorCategory.js";
import FoodCategory from "../models/FoodCategory.js";
import { normalizeMenuText } from "../services/menuImportParsing.js";
import {
  hashMenuImportDocuments,
  safeMenuImportName,
  sha256,
  validateMenuImportFile,
} from "../services/menuImportSecurity.js";
import {
  ensureMenuImportStorage,
  removeMenuImportFiles,
  resolveMenuImportPath,
  readMenuImportFile,
} from "../services/menuImportStorage.js";
import { removeStoredMenuImage } from "../services/menuImageStorage.js";

const SOURCE_RETENTION_DAYS = 30;
const MAX_IMPORT_ITEMS = 100;

function serializeMenuImport(job) {
  const data = job.toObject ? job.toObject() : { ...job };
  data.documents = (data.documents || []).map((document) => {
    const { storagePath, ...safeDocument } = document;
    return safeDocument;
  });
  const items = data.items || [];
  data.results = {
    detected: items.length + Number(data.skippedCount || 0),
    saved: items.filter((item) => item.imported).length,
    drafts: items.filter(
      (item) =>
        !item.imported &&
        (!item.name?.trim() || !(Number(item.price) > 0) || !item.categoryId),
    ).length,
    skipped: Number(data.skippedCount || 0),
  };
  return data;
}

function assertObjectId(value, label) {
  if (!mongoose.isValidObjectId(value)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
}

function sameItemKey(name, price) {
  return `${normalizeMenuText(name)}:${Number(price).toFixed(2)}`;
}

function getActiveGlobalCategoryFilter(id) {
  return {
    _id: id,
    $and: [
      { $or: [{ status: "Active" }, { isActive: true }] },
      { status: { $ne: "Inactive" } },
      { isActive: { $ne: false } },
    ],
  };
}

async function resolveVendorCategory(vendorId, categoryId, categoryKind) {
  if (!categoryId || !categoryKind) return null;

  if (categoryKind === "vendor") {
    const category = await VendorCategory.findOne({
      _id: categoryId,
      vendorId,
      isActive: true,
    });
    if (!category) return null;
    return {
      category,
      globalCategoryId: category.globalCategoryId || category.globalCategory || null,
    };
  }

  const globalCategory = await FoodCategory.findOne(
    getActiveGlobalCategoryFilter(categoryId),
  );
  if (!globalCategory) return null;

  let category = await VendorCategory.findOne({
    vendorId,
    $or: [
      { globalCategoryId: globalCategory._id },
      { globalCategory: globalCategory._id },
    ],
  });
  if (!category) {
    try {
      category = await VendorCategory.create({
        vendorId,
        globalCategoryId: globalCategory._id,
        globalCategory: globalCategory._id,
        name: globalCategory.name,
        description: globalCategory.description || "",
        icon: globalCategory.image || globalCategory.icon || null,
        isActive: true,
        sortOrder: globalCategory.displayOrder || 0,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      category = await VendorCategory.findOne({
        vendorId,
        $or: [
          { globalCategoryId: globalCategory._id },
          { globalCategory: globalCategory._id },
        ],
      });
    }
  }
  return category
    ? { category, globalCategoryId: globalCategory._id }
    : null;
}

function addItemDuplicate(item, duplicate) {
  item.reviewStatus = "possible_duplicate";
  item.approved = false;
  item.duplicateMenuItemId = duplicate?._id || null;
  item.importError = duplicate
    ? `An existing menu item matches this name and price.`
    : "Another extracted item has the same normalized name and price.";
}

export const createVendorMenuImport = asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw new ApiError(400, "Select at least one menu file.");
  if (files.length > 8) throw new ApiError(400, "Upload at most 8 menu files at a time.");

  const uploadedPaths = files.map((file) => file.key || file.path);
  try {
    await ensureMenuImportStorage();
    const documents = [];
    for (const file of files) {
      if (file.size < 1 || file.size > 15 * 1024 * 1024) {
        throw new ApiError(400, "Each menu file must be smaller than 15 MB.");
      }
      if (file.path) await fs.chmod(file.path, 0o600);
      const buffer = await readMenuImportFile(file.key || file.path);
      const mimeType = validateMenuImportFile(file, buffer);
      documents.push({
        originalName: safeMenuImportName(file.originalname),
        storagePath: resolveMenuImportPath(file.key || file.path),
        mimeType,
        size: file.size,
        sha256: sha256(buffer),
      });
    }

    const documentHash = hashMenuImportDocuments(
      documents.map((document) => document.sha256),
    );
    const vendorId = req.vendor._id;
    const existing = await VendorMenuImport.findOne({ vendorId, documentHash });
    if (existing) {
      await removeMenuImportFiles(uploadedPaths);
      res.status(200).json({
        success: true,
        message: "This menu document was already uploaded.",
        data: { import: serializeMenuImport(existing), duplicate: true },
      });
      return;
    }

    let job;
    try {
      job = await VendorMenuImport.create({
        vendorId,
        documentHash,
        documents,
        status: "queued",
        sourceExpiresAt: new Date(
          Date.now() + SOURCE_RETENTION_DAYS * 24 * 60 * 60 * 1000,
        ),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      job = await VendorMenuImport.findOne({ vendorId, documentHash });
      if (!job) throw error;
      await removeMenuImportFiles(uploadedPaths);
      res.status(200).json({
        success: true,
        message: "This menu document was already uploaded.",
        data: { import: serializeMenuImport(job), duplicate: true },
      });
      return;
    }

    res.status(202).json({
      success: true,
      message: "Menu uploaded and queued for processing.",
      data: { import: serializeMenuImport(job), duplicate: false },
    });
  } catch (error) {
    await removeMenuImportFiles(uploadedPaths).catch((cleanupError) => {
      console.error("Could not clean up rejected menu import upload:", {
        errorName: cleanupError.name,
      });
    });
    throw error;
  }
});

export const createManualVendorMenuImport = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const price =
    body.price === undefined || body.price === null || body.price === ""
      ? null
      : Number(body.price);

  if (!name || name.length > 120) {
    throw new ApiError(400, "Item names must contain 1–120 characters.");
  }
  if (description.length > 500) {
    throw new ApiError(400, "Descriptions must be 500 characters or fewer.");
  }
  if (
    price !== null &&
    (!Number.isFinite(price) || price < 0 || price > 1_000_000)
  ) {
    throw new ApiError(400, "Enter a valid item price.");
  }

  const item = {
    name,
    description,
    price,
    reviewStatus: price === null ? "missing_price" : "needs_review",
    selected: false,
    isVeg:
      typeof body.isVeg === "boolean"
        ? body.isVeg
        : null,
    pageNumber: null,
    documentIndex: 0,
    approved: false,
    imported: false,
  };
  const job = await VendorMenuImport.create({
    vendorId: req.vendor._id,
    sourceType: "manual",
    documentHash: sha256(
      Buffer.from(`manual:${req.vendor._id}:${crypto.randomUUID()}`),
    ),
    documents: [],
    items: [item],
    status: "review_ready",
    progress: 100,
    processingMessage: "Manual draft saved. Complete details when ready.",
    processedAt: new Date(),
  });

  res.status(201).json({
    success: true,
    message: "Incomplete menu draft saved.",
    data: { import: serializeMenuImport(job) },
  });
});

export const getVendorMenuImportHistory = asyncHandler(async (req, res) => {
  const requestedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(requestedLimit)
    ? Math.max(1, Math.min(requestedLimit, 50))
    : 20;
  const jobs = await VendorMenuImport.find({ vendorId: req.vendor._id })
    .sort({ createdAt: -1 })
    .limit(limit);
  res.json({
    success: true,
    data: { imports: jobs.map(serializeMenuImport) },
  });
});

export const createVendorMenuImportCategory = asyncHandler(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description =
    typeof req.body?.description === "string" ? req.body.description.trim() : "";
  const normalizedName = normalizeMenuText(name);
  if (name.length < 2 || name.length > 60 || !normalizedName) {
    throw new ApiError(400, "Category names must contain 2–60 valid characters.");
  }
  if (description.length > 250) {
    throw new ApiError(400, "Category descriptions must be 250 characters or fewer.");
  }

  const vendorId = req.vendor._id;
  const existingCategories = await VendorCategory.find({ vendorId })
    .select("name +normalizedName");
  const existing = existingCategories.find(
    (category) =>
      (category.normalizedName || normalizeMenuText(category.name)) ===
      normalizedName,
  );
  if (existing) {
    res.status(200).json({
      success: true,
      message: "An equivalent vendor category already exists.",
      data: { category: existing, duplicate: true },
    });
    return;
  }

  try {
    const category = await VendorCategory.create({
      vendorId,
      name,
      normalizedName,
      description,
      isActive: true,
    });
    res.status(201).json({
      success: true,
      data: { category, duplicate: false },
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const category = await VendorCategory.findOne({
      vendorId,
      normalizedName,
    }).select("+normalizedName");
    if (!category) throw error;
    res.status(200).json({
      success: true,
      message: "An equivalent vendor category already exists.",
      data: { category, duplicate: true },
    });
  }
});

export const getVendorMenuImport = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  const job = await VendorMenuImport.findOne({
    _id: req.params.importId,
    vendorId: req.vendor._id,
  }).populate({
    path: "items.importedMenuItemId",
    select: "image",
    match: { vendorId: req.vendor._id },
  });
  if (!job) throw new ApiError(404, "Menu import not found.");
  res.json({ success: true, data: { import: serializeMenuImport(job) } });
});

async function validateCategorySelection(item, vendorId) {
  if (!item.categoryId || !item.categoryKind) {
    throw new ApiError(400, `Select a category for "${item.name}".`);
  }
  const resolved = await resolveVendorCategory(
    vendorId,
    item.categoryId,
    item.categoryKind,
  );
  if (!resolved) {
    throw new ApiError(400, `The selected category for "${item.name}" is unavailable.`);
  }
  return resolved;
}

export const updateVendorMenuImportItem = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  assertObjectId(req.params.itemId, "item ID");
  const job = await VendorMenuImport.findOne({
    _id: req.params.importId,
    vendorId: req.vendor._id,
    status: { $in: ["review_ready", "partially_imported", "imported"] },
  });
  if (!job) throw new ApiError(404, "Menu import not found or is not editable.");

  const item = job.items.id(req.params.itemId);
  if (!item) throw new ApiError(404, "Extracted item not found.");
  if (item.imported) throw new ApiError(409, "Imported menu items cannot be edited here.");
  const body = req.body || {};
  const editableFields = [
    "name",
    "description",
    "price",
    "categoryId",
    "isVeg",
    "variants",
    "addOns",
    "preparationTime",
    "removeImage",
  ];
  const changed = editableFields.some((field) => body[field] !== undefined);
  const previousImage = item.image;

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 120) {
      throw new ApiError(400, "Item names must contain 1–120 characters.");
    }
    item.name = body.name.trim();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string" || body.description.length > 500) {
      throw new ApiError(400, "Descriptions must be 500 characters or fewer.");
    }
    item.description = body.description.trim();
  }
  if (body.price !== undefined) {
    if (body.price === null || body.price === "") {
      item.price = null;
    } else {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0 || price > 1_000_000) {
        throw new ApiError(400, "Enter a valid item price.");
      }
      item.price = price;
    }
  }
  if (body.preparationTime !== undefined) {
    if (body.preparationTime === null || body.preparationTime === "") {
      item.preparationTime = null;
    } else {
      const preparationTime = Number(body.preparationTime);
      if (
        !Number.isInteger(preparationTime) ||
        preparationTime < 1 ||
        preparationTime > 1440
      ) {
        throw new ApiError(400, "Preparation time must be between 1 and 1440 minutes.");
      }
      item.preparationTime = preparationTime;
    }
  }
  if (body.removeImage !== undefined) {
    if (typeof body.removeImage !== "boolean") {
      throw new ApiError(400, "Image removal must be a boolean.");
    }
    if (body.removeImage) item.image = "";
  }
  if (body.categoryId !== undefined) {
    if (body.categoryId === null || body.categoryId === "") {
      item.categoryId = null;
      item.categoryKind = null;
      item.categoryConfidence = 0;
    } else {
      assertObjectId(body.categoryId, "category ID");
      if (!["vendor", "global"].includes(body.categoryKind)) {
        throw new ApiError(400, "Category type must be vendor or global.");
      }
      const vendorCategory =
        body.categoryKind === "vendor"
          ? await VendorCategory.findOne({
              _id: body.categoryId,
              vendorId: req.vendor._id,
              isActive: true,
            }).select("_id")
          : null;
      if (body.categoryKind === "vendor" && !vendorCategory) {
        throw new ApiError(400, "Selected vendor category is not available.");
      }
      if (body.categoryKind === "vendor") {
        item.categoryId = vendorCategory._id;
        item.categoryKind = "vendor";
      } else {
        const globalCategory = await FoodCategory.findOne(
          getActiveGlobalCategoryFilter(body.categoryId),
        ).select("_id");
        if (!globalCategory) throw new ApiError(400, "Selected category is not available.");
        item.categoryId = globalCategory._id;
        item.categoryKind = "global";
      }
      item.categoryConfidence = 1;
    }
  }
  if (body.selected !== undefined) {
    if (typeof body.selected !== "boolean") {
      throw new ApiError(400, "Selection state must be a boolean.");
    }
    item.selected = body.selected;
  }
  if (body.isVeg !== undefined) {
    if (body.isVeg !== null && typeof body.isVeg !== "boolean") {
      throw new ApiError(400, "Dietary type must be vegetarian, non-vegetarian, or unset.");
    }
    item.isVeg = body.isVeg;
  }
  for (const field of ["variants", "addOns"]) {
    if (body[field] === undefined) continue;
    if (!Array.isArray(body[field]) || body[field].length > 20) {
      throw new ApiError(400, `${field} must contain no more than 20 entries.`);
    }
    item[field] = body[field].map((entry) => {
      if (
        !entry ||
        typeof entry.name !== "string" ||
        !entry.name.trim() ||
        entry.name.length > 60 ||
        !Number.isFinite(Number(entry.price)) ||
        Number(entry.price) < 0
      ) {
        throw new ApiError(400, `Each ${field} entry needs a name and valid price.`);
      }
      return { name: entry.name.trim(), price: Number(entry.price) };
    });
  }

  if (changed) {
    item.approved = false;
    item.importError = "";
    item.duplicateMenuItemId = null;
    item.duplicateInDocument = false;
    item.reviewStatus =
      item.price === null || item.price === undefined
        ? "missing_price"
        : "needs_review";
  }

  if (body.approved !== undefined) {
    if (typeof body.approved !== "boolean") {
      throw new ApiError(400, "Approval must be a boolean.");
    }
    if (body.approved) {
      if (!item.name.trim() || !(Number(item.price) > 0)) {
        throw new ApiError(400, "Add an item name and a price greater than zero before approving.");
      }
      await validateCategorySelection(item, req.vendor._id);
      item.approved = true;
    } else {
      item.approved = false;
    }
  }

  if (changed && item.price > 0) {
    const key = sameItemKey(item.name, item.price);
    const inDocumentDuplicate = job.items.find(
      (candidate) =>
        String(candidate._id) !== String(item._id) &&
        sameItemKey(candidate.name, candidate.price || 0) === key,
    );
    const existingItems = await MenuItem.find({ vendorId: req.vendor._id })
      .select("name price")
      .lean();
    const existingDuplicate = existingItems.find(
      (candidate) => sameItemKey(candidate.name, candidate.price) === key,
    );
    if (inDocumentDuplicate || existingDuplicate) {
      addItemDuplicate(item, existingDuplicate);
      item.duplicateInDocument = Boolean(inDocumentDuplicate);
      item.approved = false;
      await job.save();
      if (body.removeImage && previousImage) {
        await removeStoredMenuImage(previousImage).catch((error) => {
          console.error("Could not remove replaced menu import image:", {
            importId: String(job._id),
            itemId: String(item._id),
            errorName: error.name,
          });
        });
      }
      res.status(409).json({
        success: false,
        message: "A possible duplicate with the same normalized name and price was found.",
        data: { import: serializeMenuImport(job) },
      });
      return;
    }
  }

  if (item.approved) {
    await validateCategorySelection(item, req.vendor._id);
    item.reviewStatus = "needs_review";
  }
  if (job.status === "imported" && item.approved) job.status = "partially_imported";
  await job.save();
  if (body.removeImage && previousImage) {
    await removeStoredMenuImage(previousImage).catch((error) => {
      console.error("Could not remove menu import image:", {
        importId: String(job._id),
        itemId: String(item._id),
        errorName: error.name,
      });
    });
  }
  res.json({ success: true, data: { import: serializeMenuImport(job) } });
});

export const uploadVendorMenuImportItemImage = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  assertObjectId(req.params.itemId, "item ID");
  if (!req.file) throw new ApiError(400, "Choose a JPG, PNG, or WEBP item image.");

  let saved = false;
  const uploadedPath = req.file.path;
  try {
    const buffer = req.file.key
      ? await readMenuImportFile(req.file.key)
      : await fs.readFile(uploadedPath);
    validateMenuImportFile(req.file, buffer);

    const job = await VendorMenuImport.findOne({
      _id: req.params.importId,
      vendorId: req.vendor._id,
      status: { $in: ["review_ready", "partially_imported", "imported"] },
    });
    if (!job) throw new ApiError(404, "Menu import not found or is not editable.");

    const item = job.items.id(req.params.itemId);
    if (!item) throw new ApiError(404, "Extracted item not found.");
    if (item.imported) {
      throw new ApiError(409, "Imported menu items cannot be edited here.");
    }

    const previousImage = item.image;
    item.image = req.file.url || `/uploads/vendors/menu/${req.file.filename}`;
    item.approved = false;
    item.importError = "";
    await job.save();
    saved = true;

    if (previousImage) {
      await removeStoredMenuImage(previousImage).catch((error) => {
        console.error("Could not remove replaced menu import image:", {
          importId: String(job._id),
          itemId: String(item._id),
          errorName: error.name,
        });
      });
    }

    res.json({
      success: true,
      data: { import: serializeMenuImport(job) },
    });
  } catch (error) {
    if (!saved) {
      if (uploadedPath) await fs.unlink(uploadedPath).catch((cleanupError) => {
        if (cleanupError.code !== "ENOENT") {
          console.error("Could not clean up rejected menu item image:", {
            errorName: cleanupError.name,
          });
        }
      });
    }
    throw error;
  }
});

export const bulkUpdateVendorMenuImportItems = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  const { itemIds, selected, approved, categoryId, categoryKind } = req.body || {};
  if (!Array.isArray(itemIds) || itemIds.length < 1 || itemIds.length > 500) {
    throw new ApiError(400, "Select between 1 and 500 extracted items.");
  }
  if (new Set(itemIds.map(String)).size !== itemIds.length) {
    throw new ApiError(400, "The selected item list contains duplicates.");
  }
  itemIds.forEach((itemId) => assertObjectId(itemId, "item ID"));
  if (
    selected === undefined &&
    approved === undefined &&
    categoryId === undefined
  ) {
    throw new ApiError(400, "Provide a bulk selection, approval, or category update.");
  }
  if (
    selected !== undefined &&
    typeof selected !== "boolean"
  ) {
    throw new ApiError(400, "Selection state must be a boolean.");
  }
  if (approved !== undefined && typeof approved !== "boolean") {
    throw new ApiError(400, "Approval state must be a boolean.");
  }

  const job = await VendorMenuImport.findOne({
    _id: req.params.importId,
    vendorId: req.vendor._id,
    status: { $in: ["review_ready", "partially_imported", "imported"] },
  });
  if (!job) throw new ApiError(404, "Menu import not found or is not editable.");
  const items = itemIds.map((itemId) => {
    const item = job.items.id(itemId);
    if (!item) throw new ApiError(404, "One or more extracted items were not found.");
    if (item.imported) throw new ApiError(409, "Imported menu items cannot be bulk edited.");
    return item;
  });

  let resolvedCategory;
  if (categoryId !== undefined) {
    assertObjectId(categoryId, "category ID");
    if (!["vendor", "global"].includes(categoryKind)) {
      throw new ApiError(400, "Category type must be vendor or global.");
    }
    resolvedCategory = await resolveVendorCategory(
      req.vendor._id,
      categoryId,
      categoryKind,
    );
    if (!resolvedCategory) throw new ApiError(400, "Selected category is not available.");
  }

  if (categoryId !== undefined) {
    for (const item of items) {
      item.categoryId = categoryId;
      item.categoryKind = categoryKind;
      item.categoryConfidence = 1;
      item.reviewStatus =
        item.price === null || item.price === undefined
          ? "missing_price"
          : "needs_review";
      item.approved = false;
      item.importError = "";
      item.duplicateMenuItemId = null;
      item.duplicateInDocument = false;
    }
  }
  if (selected !== undefined) {
    for (const item of items) item.selected = selected;
  }

  const blocked = [];
  if (approved === true) {
    const menuKeys = await loadVendorMenuKeys(req.vendor._id);
    const seen = new Set(menuKeys.keys());
    for (const item of items) {
      if (!item.name.trim() || !(Number(item.price) > 0) || !item.categoryId) {
        item.approved = false;
        blocked.push({ itemId: String(item._id), reason: "Add a name, price, and category first." });
        continue;
      }
      const key = sameItemKey(item.name, item.price);
      if (seen.has(key)) {
        addItemDuplicate(item, menuKeys.get(key));
        blocked.push({ itemId: String(item._id), reason: item.importError });
        continue;
      }
      seen.add(key);
      item.approved = true;
      item.reviewStatus = "needs_review";
      item.importError = "";
    }
  } else if (approved === false) {
    for (const item of items) item.approved = false;
  }

  if (job.status === "imported" && items.some((item) => item.approved)) {
    job.status = "partially_imported";
  }
  await job.save();
  res.status(blocked.length ? 207 : 200).json({
    success: blocked.length === 0,
    data: { import: serializeMenuImport(job), blocked },
  });
});

async function loadVendorMenuKeys(vendorId) {
  const items = await MenuItem.find({ vendorId }).select("name price").lean();
  return new Map(
    items.map((item) => [sameItemKey(item.name, item.price), item]),
  );
}

export const commitVendorMenuImport = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  const itemIds = req.body?.itemIds;
  if (!Array.isArray(itemIds) || itemIds.length < 1 || itemIds.length > MAX_IMPORT_ITEMS) {
    throw new ApiError(400, `Select between 1 and ${MAX_IMPORT_ITEMS} items to import.`);
  }
  if (new Set(itemIds.map(String)).size !== itemIds.length) {
    throw new ApiError(400, "The selected item list contains duplicates.");
  }
  itemIds.forEach((itemId) => assertObjectId(itemId, "item ID"));

  const reviewJob = await VendorMenuImport.findOne({
    _id: req.params.importId,
    vendorId: req.vendor._id,
    status: { $in: ["review_ready", "partially_imported", "imported"] },
  });
  if (!reviewJob) throw new ApiError(404, "Menu import is not ready to import.");
  itemIds.forEach((itemId) => {
    const item = reviewJob.items.id(itemId);
    if (!item) throw new ApiError(404, "One or more selected items were not found.");
    if (!item.approved && !item.imported) {
      throw new ApiError(400, `Review and approve "${item.name}" before importing it.`);
    }
    if (!item.imported && !(Number(item.price) > 0)) {
      throw new ApiError(400, `Add a price greater than zero for "${item.name}".`);
    }
  });

  const commitWorkerId = `commit:${crypto.randomUUID()}`;
  const job = await VendorMenuImport.findOneAndUpdate(
    {
      _id: req.params.importId,
      vendorId: req.vendor._id,
      $or: [
        { status: { $in: ["review_ready", "partially_imported", "imported"] } },
        { status: "importing", leaseExpiresAt: { $lte: new Date() } },
      ],
    },
    {
      $set: {
        status: "importing",
        workerId: commitWorkerId,
        leaseExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
        processingMessage: "Importing approved menu items",
      },
    },
    { returnDocument: "after" },
  );
  if (!job) throw new ApiError(409, "This menu import is already being committed.");
  const selectedItems = itemIds.map((itemId) => {
    return job.items.id(itemId);
  });
  if (
    selectedItems.some(
      (item) =>
        !item ||
        (!item.approved && !item.imported) ||
        (!item.imported && !(Number(item.price) > 0)),
    )
  ) {
    await VendorMenuImport.updateOne(
      { _id: job._id, vendorId: req.vendor._id, workerId: commitWorkerId },
      {
        $set: {
          status: reviewJob.status,
          processingMessage: "",
          workerId: "",
          leaseExpiresAt: null,
        },
      },
    );
    throw new ApiError(409, "The selected items changed while the import was starting. Review and retry.");
  }

  const menuKeys = await loadVendorMenuKeys(req.vendor._id);
  const importedResults = [];
  const blockedResults = [];
  for (const item of selectedItems) {
    const lease = await VendorMenuImport.updateOne(
      { _id: job._id, vendorId: req.vendor._id, workerId: commitWorkerId },
      { $set: { leaseExpiresAt: new Date(Date.now() + 5 * 60 * 1000) } },
    );
    if (!lease.matchedCount) {
      throw new ApiError(409, "The menu import commit lease expired. Retry the import.");
    }
    job.leaseExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const existingSourceItem = await MenuItem.findOne({
      vendorId: req.vendor._id,
      smartImportId: job._id,
      smartImportItemId: item._id,
    }).select("_id");
    if (existingSourceItem) {
      item.imported = true;
      item.importedMenuItemId = existingSourceItem._id;
      item.importError = "";
      importedResults.push({ itemId: String(item._id), idempotent: true });
      await job.save();
      continue;
    }

    const itemKey = sameItemKey(item.name, item.price);
    const duplicateCandidate = job.items.find(
      (candidate) =>
        String(candidate._id) !== String(item._id) &&
        sameItemKey(candidate.name, candidate.price || 0) === itemKey,
    );
    if (duplicateCandidate) {
      addItemDuplicate(item, null);
      item.duplicateInDocument = true;
      blockedResults.push({
        itemId: String(item._id),
        reason: item.importError,
      });
      continue;
    }

    const duplicate = menuKeys.get(itemKey);
    if (duplicate) {
      addItemDuplicate(item, duplicate);
      blockedResults.push({
        itemId: String(item._id),
        reason: item.importError,
      });
      continue;
    }

    let resolvedCategory;
    try {
      resolvedCategory = await validateCategorySelection(item, req.vendor._id);
    } catch (error) {
      if (error instanceof ApiError) {
        item.importError = error.message;
        blockedResults.push({ itemId: String(item._id), reason: error.message });
        continue;
      }
      throw error;
    }

    let created;
    try {
      created = await MenuItem.create({
        vendorId: req.vendor._id,
        categoryId: resolvedCategory.category._id,
        category: resolvedCategory.category._id,
        foodCategory: resolvedCategory.globalCategoryId,
        name: item.name.trim(),
        description: item.description || "",
        price: Number(item.price),
        preparationTime: item.preparationTime ?? null,
        image: item.image || "",
        isAvailable: false,
        isVeg: item.isVeg,
        variants: item.variants,
        addOns: item.addOns,
        smartImportId: job._id,
        smartImportItemId: item._id,
      });
    } catch (error) {
      if (error.code === 11000) {
        created = await MenuItem.findOne({
          vendorId: req.vendor._id,
          smartImportId: job._id,
          smartImportItemId: item._id,
        }).select("_id");
      }
      if (!created) {
        item.importError = "This item could not be saved. Retry the import.";
        console.error("Vendor menu import item save failed:", {
          importId: String(job._id),
          itemId: String(item._id),
          errorName: error.name,
        });
        blockedResults.push({ itemId: String(item._id), reason: item.importError });
        continue;
      }
    }

    item.imported = true;
    item.importedMenuItemId = created._id;
    item.importError = "";
    menuKeys.set(itemKey, { _id: created._id, name: item.name, price: item.price });
    importedResults.push({ itemId: String(item._id), idempotent: false });
    await job.save();
  }

  const hasImportedItems = job.items.some((item) => item.imported);
  const hasApprovedItemsRemaining = job.items.some(
    (item) => item.approved && !item.imported,
  );
  job.status = hasApprovedItemsRemaining
    ? "partially_imported"
    : hasImportedItems
      ? "imported"
      : "review_ready";
  job.processingMessage = "";
  job.workerId = "";
  job.leaseExpiresAt = null;
  await job.save();

  res.status(blockedResults.length ? 207 : 200).json({
    success: blockedResults.length === 0,
    message: blockedResults.length
      ? "Some selected items were not imported. Review the item-level results."
      : "Approved menu items imported as unavailable drafts.",
    data: {
      import: serializeMenuImport(job),
      imported: importedResults,
      blocked: blockedResults,
    },
  });
});

export const retryVendorMenuImport = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  const job = await VendorMenuImport.findOne({
    _id: req.params.importId,
    vendorId: req.vendor._id,
    status: "failed",
  }).select("+documents.storagePath");
  if (!job) throw new ApiError(404, "Failed menu import not found.");

  const filePaths = job.documents.map((document) => document.storagePath);
  if (!filePaths.length || filePaths.some((filePath) => !filePath)) {
    throw new ApiError(410, "The source file expired. Upload the menu again to retry.");
  }
  for (const filePath of filePaths) {
    try {
      await fs.access(resolveMenuImportPath(filePath));
    } catch {
      throw new ApiError(410, "The source file expired. Upload the menu again to retry.");
    }
  }

  job.status = "queued";
  job.attempts = 0;
  job.progress = 0;
  job.errorMessage = "";
  job.processingMessage = "Queued for retry";
  job.workerId = "";
  job.leaseExpiresAt = null;
  await job.save();
  res.status(202).json({
    success: true,
    message: "Menu import queued for retry.",
    data: { import: serializeMenuImport(job) },
  });
});

export const deleteVendorMenuImportItem = asyncHandler(async (req, res) => {
  assertObjectId(req.params.importId, "import ID");
  assertObjectId(req.params.itemId, "item ID");
  const job = await VendorMenuImport.findOne({
    _id: req.params.importId,
    vendorId: req.vendor._id,
    status: { $in: ["review_ready", "partially_imported", "imported"] },
  });
  if (!job) throw new ApiError(404, "Menu import not found or is not editable.");
  const item = job.items.id(req.params.itemId);
  if (!item) throw new ApiError(404, "Extracted item not found.");
  if (item.imported) throw new ApiError(409, "Imported menu items cannot be removed here.");
  const image = item.image;
  item.deleteOne();
  await job.save();
  if (image) {
    await removeStoredMenuImage(image).catch((error) => {
      console.error("Could not remove deleted menu import image:", {
        importId: String(job._id),
        itemId: req.params.itemId,
        errorName: error.name,
      });
    });
  }
  res.json({ success: true, data: { import: serializeMenuImport(job) } });
});
