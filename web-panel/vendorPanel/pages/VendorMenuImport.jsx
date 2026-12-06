import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Check,
  CheckCheck,
  CircleHelp,
  FileImage,
  FileText,
  LoaderCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  bulkUpdateVendorMenuImportItemsApi,
  commitVendorMenuImportApi,
  createVendorMenuImportCategoryApi,
  deleteVendorMenuImportItemApi,
  getVendorGlobalCategories,
  getVendorMenuImportApi,
  getVendorMenuImportHistoryApi,
  getVendorMyCategories,
  retryVendorMenuImportApi,
  updateVendorMenuImportItemApi,
  uploadVendorMenuImportApi,
} from "../../src/api/vendorApi";
import { getApiError } from "../../src/api/getApiError";
import {
  VendorEmptyState,
  VendorPageHeader,
  VendorStatusBadge,
  VendorSurface,
  vendorInputClass,
  vendorPrimaryButton,
  vendorSecondaryButton,
} from "../components/VendorUI";
import "./VendorMenuImport.css";

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_FILES = 8;
const ACTIVE_STATUSES = new Set(["queued", "processing", "importing"]);

function getArray(response, key) {
  const data = response?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data?.[key])) return data.data[key];
  return [];
}

function getJob(response) {
  return response?.data?.import || response?.import || null;
}

function EditablePriceOptions({ title, values = [], disabled, onChange }) {
  const updateEntry = (index, key, value) => {
    onChange(
      values.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [key]: value } : entry,
      ),
    );
  };

  return (
    <div className="menu-import-edit-options">
      <div className="menu-import-edit-options-heading">
        <strong>{title}</strong>
        <button
          type="button"
          disabled={disabled || values.length >= 20}
          onClick={() => onChange([...values, { name: "", price: "" }])}
        >
          <Plus size={13} /> Add
        </button>
      </div>
      {values.map((entry, index) => (
        <div className="menu-import-edit-option" key={`${title}-${index}`}>
          <input
            aria-label={`${title} ${index + 1} name`}
            value={entry.name || ""}
            disabled={disabled}
            maxLength={60}
            placeholder="Name"
            onChange={(event) => updateEntry(index, "name", event.target.value)}
          />
          <input
            aria-label={`${title} ${index + 1} price`}
            type="number"
            min="0"
            step="0.01"
            value={entry.price ?? ""}
            disabled={disabled}
            placeholder="Price"
            onChange={(event) => updateEntry(index, "price", event.target.value)}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={`Remove ${title.toLowerCase()} ${index + 1}`}
            onClick={() => onChange(values.filter((_, entryIndex) => entryIndex !== index))}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

function statusLabel(status) {
  return String(status || "unknown").replace(/_/g, " ");
}

export default function VendorMenuImport() {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState([]);
  const [activeImport, setActiveImport] = useState(null);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState({});
  const [busyItemId, setBusyItemId] = useState("");
  const [committing, setCommitting] = useState(false);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [historyResult, vendorResult, globalResult] = await Promise.all([
        getVendorMenuImportHistoryApi(),
        getVendorMyCategories(),
        getVendorGlobalCategories(),
      ]);
      const imports = getArray(historyResult, "imports");
      const vendorCategories = getArray(vendorResult, "categories");
      const globalCategories = getArray(globalResult, "categories").length
        ? getArray(globalResult, "categories")
        : getArray(globalResult, "data");
      const vendorOptions = vendorCategories
        .filter((category) => category.isActive !== false)
        .map((category) => ({
          id: String(category._id),
          kind: "vendor",
          name: category.name,
          globalId:
            category.globalCategoryId?._id ||
            category.globalCategory?._id ||
            category.globalCategoryId ||
            category.globalCategory ||
            "",
        }));
      const assignedGlobalIds = new Set(
        vendorOptions.map((category) => String(category.globalId)).filter(Boolean),
      );
      const globalOptions = globalCategories
        .filter(
          (category) =>
            category.status !== "Inactive" &&
            category.isActive !== false &&
            !category.isAssigned &&
            !assignedGlobalIds.has(String(category._id)),
        )
        .map((category) => ({
          id: String(category._id),
          kind: "global",
          name: category.name,
        }));
      setHistory(imports);
      setCategories([...vendorOptions, ...globalOptions]);
      setActiveImport((current) => {
        if (current && imports.some((item) => String(item._id) === String(current._id))) {
          return current;
        }
        return imports[0] || null;
      });
    } catch (loadError) {
      console.error("Could not load smart menu import data:", loadError);
      setError(getApiError(loadError, "Could not load import history or categories."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPage(), 0);
    return () => window.clearTimeout(timer);
  }, [loadPage]);

  const refreshImport = useCallback(async () => {
    if (!activeImport?._id) return;
    try {
      const response = await getVendorMenuImportApi(activeImport._id);
      const nextImport = getJob(response);
      if (nextImport) {
        setActiveImport(nextImport);
        setHistory((previous) =>
          previous.map((entry) =>
            String(entry._id) === String(nextImport._id) ? nextImport : entry,
          ),
        );
      }
    } catch (pollError) {
      console.error("Could not refresh menu import status:", pollError);
      setError(getApiError(pollError, "Could not refresh processing status."));
    }
  }, [activeImport]);

  useEffect(() => {
    if (!activeImport?._id || !ACTIVE_STATUSES.has(activeImport.status)) return undefined;
    const interval = window.setInterval(() => void refreshImport(), 2000);
    return () => window.clearInterval(interval);
  }, [activeImport?._id, activeImport?.status, refreshImport]);

  const items = activeImport?.items || [];
  const selectedItems = items.filter((item) => item.selected && !item.imported);
  const approvedItems = items.filter((item) => item.approved && !item.imported);
  const importedItems = items.filter((item) => item.imported);
  const missingImageCount = importedItems.filter((item) => {
    const menuItem = item.importedMenuItemId;
    return !menuItem || typeof menuItem !== "object" || !menuItem.image;
  }).length;
  const isEditable = ["review_ready", "partially_imported", "imported"].includes(
    activeImport?.status,
  );

  const historyLabel = useMemo(
    () =>
      new Map(
        history.map((entry) => [
          String(entry._id),
          entry.documents?.map((document) => document.originalName).join(", ") ||
            "Menu import",
        ]),
      ),
    [history],
  );

  const setActiveFromResponse = (response) => {
    const nextImport = getJob(response);
    if (!nextImport) return;
    setActiveImport(nextImport);
    setHistory((previous) => {
      const existing = previous.some(
        (entry) => String(entry._id) === String(nextImport._id),
      );
      return existing
        ? previous.map((entry) =>
            String(entry._id) === String(nextImport._id) ? nextImport : entry,
          )
        : [nextImport, ...previous];
    });
  };

  const handleFiles = (fileList) => {
    const nextFiles = Array.from(fileList || []);
    if (!nextFiles.length) return;
    if (nextFiles.length > MAX_FILES) {
      toast.error(`Select up to ${MAX_FILES} files at a time.`);
      return;
    }
    const allowed = /\.(pdf|jpe?g|png)$/i;
    const invalid = nextFiles.find(
      (file) =>
        !allowed.test(file.name) ||
        (file.type &&
          !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) ||
        file.size > MAX_FILE_BYTES ||
        file.size === 0,
    );
    if (invalid) {
      toast.error(
        `${invalid.name} is not a supported file or exceeds the 15 MB limit.`,
      );
      return;
    }
    setFiles(nextFiles);
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!files.length) {
      toast.error("Choose at least one PDF or menu image.");
      return;
    }
    const formData = new FormData();
    files.forEach((file) => formData.append("documents", file));
    setUploading(true);
    setUploadProgress(0);
    setError("");
    try {
      const response = await uploadVendorMenuImportApi(formData, (progress) => {
        if (progress.total) {
          setUploadProgress(
            Math.round((progress.loaded / progress.total) * 100),
          );
        }
      });
      setActiveFromResponse(response);
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      toast.success(
        response.data?.duplicate
          ? "This document is already in your import history."
          : "Menu uploaded. Extraction is running in the background.",
      );
      void loadPage();
    } catch (uploadError) {
      console.error("Menu upload failed:", uploadError);
      setError(getApiError(uploadError, "Menu upload failed."));
      toast.error(getApiError(uploadError, "Menu upload failed."));
    } finally {
      setUploading(false);
    }
  };

  const selectImport = async (importId) => {
    try {
      const response = await getVendorMenuImportApi(importId);
      setActiveFromResponse(response);
      setDrafts({});
      setError("");
      return getJob(response);
    } catch (selectError) {
      console.error("Could not open menu import:", selectError);
      setError(getApiError(selectError, "Could not open this import."));
      return null;
    }
  };

  const refreshPage = async () => {
    await loadPage();
    if (activeImport?._id) await selectImport(activeImport._id);
  };

  const updateDraft = (item, key, value) => {
    setDrafts((previous) => ({
      ...previous,
      [item._id]: {
        ...item,
        ...(previous[item._id] || {}),
        [key]: value,
      },
    }));
  };

  const updateItem = async (item, data) => {
    if (!activeImport?._id) return null;
    setBusyItemId(String(item._id));
    try {
      const response = await updateVendorMenuImportItemApi(
        activeImport._id,
        item._id,
        data,
      );
      setActiveFromResponse(response);
      return getJob(response);
    } catch (updateError) {
      const returnedImport = updateError.response?.data?.data?.import;
      if (returnedImport) setActiveImport(returnedImport);
      console.error("Could not update extracted menu item:", updateError);
      toast.error(getApiError(updateError, "Could not update this extracted item."));
      return null;
    } finally {
      setBusyItemId("");
    }
  };

  const saveItem = async (item) => {
    const draft = drafts[item._id];
    if (!draft) return item;
    const saved = await updateItem(item, {
      name: draft.name,
      description: draft.description,
      price: draft.price === "" ? null : Number(draft.price),
      categoryId: draft.categoryId || null,
      categoryKind: draft.categoryKind || null,
      isVeg: draft.isVeg === "" ? null : draft.isVeg === "true",
      variants: draft.variants || [],
      addOns: draft.addOns || [],
    });
    if (saved) {
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[item._id];
        return next;
      });
      toast.success("Item review changes saved.");
    }
    return saved;
  };

  const approveItem = async (item) => {
    let currentItem = item;
    if (drafts[item._id]) {
      const saved = await saveItem(item);
      if (!saved) return;
      currentItem =
        saved.items.find((candidate) => String(candidate._id) === String(item._id)) ||
        item;
    }
    await updateItem(currentItem, { approved: !currentItem.approved });
  };

  const updateSelection = async (item, selected) => {
    await updateItem(item, { selected });
  };

  const bulkUpdate = async (payload) => {
    if (!activeImport?._id) return;
    try {
      const response = await bulkUpdateVendorMenuImportItemsApi(
        activeImport._id,
        payload,
      );
      setActiveFromResponse(response);
      if (response.data?.blocked?.length) {
        toast.error(
          `${response.data.blocked.length} item(s) need corrections before approval.`,
        );
      } else {
        toast.success("Selected items updated.");
      }
    } catch (bulkError) {
      const returnedImport = bulkError.response?.data?.data?.import;
      if (returnedImport) setActiveImport(returnedImport);
      console.error("Could not bulk update extracted items:", bulkError);
      toast.error(getApiError(bulkError, "Bulk update failed."));
    }
  };

  const addCategory = async (event) => {
    event.preventDefault();
    if (!newCategoryName.trim()) return;
    setCreatingCategory(true);
    try {
      const response = await createVendorMenuImportCategoryApi({
        name: newCategoryName.trim(),
      });
      const category = response.data?.category;
      if (category) {
        const option = {
          id: String(category._id),
          kind: "vendor",
          name: category.name,
        };
        setCategories((previous) => [
          option,
          ...previous.filter(
            (entry) =>
              !(entry.kind === option.kind && entry.id === option.id) &&
              entry.name.toLowerCase() !== option.name.toLowerCase(),
          ),
        ]);
        setSelectedCategory(`${option.kind}:${option.id}`);
      }
      setNewCategoryName("");
      toast.success(
        response.data?.duplicate
          ? "An equivalent category already exists."
          : "Vendor category created.",
      );
      void loadPage();
    } catch (categoryError) {
      console.error("Could not create vendor category:", categoryError);
      toast.error(getApiError(categoryError, "Could not create category."));
    } finally {
      setCreatingCategory(false);
    }
  };

  const deleteItem = async (item) => {
    if (!window.confirm(`Remove "${item.name}" from this extraction preview?`)) {
      return;
    }
    setBusyItemId(String(item._id));
    try {
      const response = await deleteVendorMenuImportItemApi(
        activeImport._id,
        item._id,
      );
      setActiveFromResponse(response);
      toast.success("Extracted candidate removed.");
    } catch (deleteError) {
      console.error("Could not remove extracted item:", deleteError);
      toast.error(getApiError(deleteError, "Could not remove this candidate."));
    } finally {
      setBusyItemId("");
    }
  };

  const commitItems = async (toImport) => {
    if (!activeImport?._id || !toImport.length) return;
    if (
      !window.confirm(
        `Import ${toImport.length} approved item(s) as unavailable drafts? They will not appear to customers until you enable them in Menu Management.`,
      )
    ) {
      return;
    }
    setCommitting(true);
    setError("");
    try {
      for (let offset = 0; offset < toImport.length; offset += 100) {
        const chunk = toImport.slice(offset, offset + 100);
        const response = await commitVendorMenuImportApi(
          activeImport._id,
          chunk.map((item) => String(item._id)),
        );
        setActiveFromResponse(response);
        if (response.data?.blocked?.length) {
          setError(
            `${response.data.blocked.length} item(s) were not imported; inspect their review status and try again.`,
          );
        }
      }
      toast.success("Import finished. Imported items remain unavailable drafts.");
      await refreshImport();
      void loadPage();
    } catch (commitError) {
      console.error("Menu item import failed:", commitError);
      setError(getApiError(commitError, "Import could not be completed."));
      toast.error(getApiError(commitError, "Import could not be completed."));
    } finally {
      setCommitting(false);
    }
  };

  const retryImport = async () => {
    try {
      const response = await retryVendorMenuImportApi(activeImport._id);
      setActiveFromResponse(response);
      toast.success("Extraction retry queued.");
    } catch (retryError) {
      console.error("Could not retry menu extraction:", retryError);
      setError(getApiError(retryError, "Could not retry this extraction."));
    }
  };

  const selectAll = async (selected) => {
    const ids = items.filter((item) => !item.imported).map((item) => String(item._id));
    if (ids.length) await bulkUpdate({ itemIds: ids, selected });
  };

  const approveSelected = async () => {
    const ids = selectedItems.map((item) => String(item._id));
    if (ids.length) await bulkUpdate({ itemIds: ids, approved: true });
  };

  const applyCategoryToSelected = async () => {
    const category = categories.find(
      (entry) => `${entry.kind}:${entry.id}` === selectedCategory,
    );
    if (!category || !selectedItems.length) return;
    await bulkUpdate({
      itemIds: selectedItems.map((item) => String(item._id)),
      categoryId: category.id,
      categoryKind: category.kind,
    });
  };

  const retryable = activeImport?.status === "failed";
  const processing = activeImport && ACTIVE_STATUSES.has(activeImport.status);

  return (
    <div className="menu-import-page">
      <VendorPageHeader
        eyebrow="Catalog tools"
        title="Smart menu import"
        subtitle="Extract menu text into a private review queue. Nothing is published automatically."
        icon={FileText}
        actions={
          <button
            type="button"
            className={vendorSecondaryButton}
            onClick={() => void refreshPage()}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      {error ? (
        <div className="menu-import-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="menu-import-layout">
        <div className="menu-import-main">
          <VendorSurface>
            <div className="menu-import-section-heading">
              <div>
                <p className="menu-import-eyebrow">Start an import</p>
                <h2>Upload PDF or menu images</h2>
                <p>Up to 8 PDF, JPG/JPEG, or PNG files; 15 MB maximum per file.</p>
              </div>
              <FileImage className="menu-import-heading-icon" size={22} />
            </div>
            <form onSubmit={handleUpload}>
              <button
                type="button"
                className="menu-import-dropzone"
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  handleFiles(event.dataTransfer.files);
                }}
                aria-label="Choose or drop menu documents"
              >
                <span className="menu-import-upload-icon"><Upload size={22} /></span>
                <strong>Choose files or drop them here</strong>
                <span>Multiple images can be uploaded together with a PDF.</span>
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                multiple
                className="sr-only"
                onChange={(event) => handleFiles(event.target.files)}
              />
              {files.length ? (
                <div className="menu-import-file-list">
                  {files.map((file) => (
                    <span key={`${file.name}-${file.lastModified}`}>
                      <FileText size={14} /> {file.name}
                    </span>
                  ))}
                </div>
              ) : null}
              {uploading ? (
                <div className="menu-import-progress" aria-live="polite">
                  <div><span style={{ width: `${uploadProgress}%` }} /></div>
                  <small>Uploading documents · {uploadProgress}%</small>
                </div>
              ) : null}
              <div className="menu-import-upload-footer">
                <span>Files stay private and are deleted after 30 days.</span>
                <button
                  type="submit"
                  className={vendorPrimaryButton}
                  disabled={uploading || !files.length}
                >
                  {uploading ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
                  {uploading ? "Uploading…" : "Upload & process"}
                </button>
              </div>
            </form>
          </VendorSurface>

          {processing ? (
            <VendorSurface className="menu-import-processing">
              <div className="menu-import-processing-copy">
                <LoaderCircle size={20} className="animate-spin" />
                <div>
                  <strong>{activeImport.processingMessage || "Processing menu…"}</strong>
                  <span>{historyLabel.get(String(activeImport._id)) || "Uploaded menu"}</span>
                </div>
                <b>{activeImport.progress || 0}%</b>
              </div>
              <div className="menu-import-progress">
                <div><span style={{ width: `${activeImport.progress || 0}%` }} /></div>
              </div>
            </VendorSurface>
          ) : null}

          {retryable ? (
            <VendorSurface className="menu-import-failure">
              <AlertCircle size={20} />
              <div>
                <strong>Extraction did not complete</strong>
                <p>{activeImport.errorMessage || "Retry the same source or upload a clearer file."}</p>
              </div>
              <button type="button" className={vendorSecondaryButton} onClick={() => void retryImport()}>
                <RotateCcw size={15} /> Retry
              </button>
            </VendorSurface>
          ) : null}

          {isEditable ? (
            <>
              <VendorSurface>
                <div className="menu-import-preview-heading">
                  <div>
                    <p className="menu-import-eyebrow">Manual review required</p>
                    <h2>Extracted items <span>{items.length}</span></h2>
                    <p>Review the OCR fields, assign categories, and approve each item before importing.</p>
                  </div>
                  <VendorStatusBadge status={activeImport.status} label={statusLabel(activeImport.status)} />
                </div>
                <div className="menu-import-bulkbar">
                  <div className="menu-import-bulk-buttons">
                    <button type="button" className={vendorSecondaryButton} onClick={() => void selectAll(true)}>
                      Select all
                    </button>
                    <button type="button" className={vendorSecondaryButton} onClick={() => void selectAll(false)}>
                      Clear
                    </button>
                    <button
                      type="button"
                      className={vendorSecondaryButton}
                      disabled={!selectedItems.length}
                      onClick={() => void approveSelected()}
                    >
                      <CheckCheck size={15} /> Approve selected
                    </button>
                  </div>
                  <div className="menu-import-category-bulk">
                    <select
                      value={selectedCategory}
                      onChange={(event) => setSelectedCategory(event.target.value)}
                      aria-label="Category to assign to selected items"
                    >
                      <option value="">Bulk category…</option>
                      {categories.map((category) => (
                        <option
                          key={`${category.kind}:${category.id}`}
                          value={`${category.kind}:${category.id}`}
                        >
                          {category.name}{category.kind === "global" ? " · global" : ""}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={vendorSecondaryButton}
                      disabled={!selectedItems.length || !selectedCategory}
                      onClick={() => void applyCategoryToSelected()}
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {items.length ? (
                  <div className="menu-import-item-list">
                    {items.map((item) => {
                      const draft = { ...item, ...(drafts[item._id] || {}) };
                      const categoryChoice =
                        draft.categoryId && draft.categoryKind
                          ? `${draft.categoryKind}:${draft.categoryId}`
                          : "";
                      const incompleteOptions = ["variants", "addOns"].some((field) =>
                        (draft[field] || []).some(
                          (entry) =>
                            !entry.name?.trim() ||
                            entry.price === "" ||
                            !Number.isFinite(Number(entry.price)) ||
                            Number(entry.price) < 0,
                        ),
                      );
                      return (
                        <article className="menu-import-item" key={item._id}>
                          <div className="menu-import-item-topline">
                            <label className="menu-import-select">
                              <input
                                type="checkbox"
                                checked={Boolean(item.selected)}
                                disabled={item.imported || busyItemId === String(item._id)}
                                onChange={(event) => void updateSelection(item, event.target.checked)}
                              />
                              <span>Select</span>
                            </label>
                            <div className="menu-import-review-labels">
                              <VendorStatusBadge status={item.reviewStatus} label={statusLabel(item.reviewStatus)} />
                              <span className="menu-import-confidence">
                                Confidence {Math.round((item.confidence || 0) * 100)}%
                              </span>
                              {item.pageNumber ? (
                                <span className="menu-import-page">File {Number(item.documentIndex || 0) + 1} · page {item.pageNumber}</span>
                              ) : null}
                            </div>
                          </div>

                          <div className="menu-import-fields">
                            <label>
                              <span>Item name</span>
                              <input
                                className={vendorInputClass}
                                value={draft.name || ""}
                                disabled={item.imported}
                                maxLength={120}
                                onChange={(event) => updateDraft(item, "name", event.target.value)}
                              />
                            </label>
                            <label>
                              <span>Price (₹)</span>
                              <input
                                className={vendorInputClass}
                                type="number"
                                min="0"
                                step="0.01"
                                value={draft.price ?? ""}
                                disabled={item.imported}
                                onChange={(event) => updateDraft(item, "price", event.target.value)}
                              />
                            </label>
                            <label>
                              <span>Suggested / assigned category</span>
                              <select
                                className={vendorInputClass}
                                value={categoryChoice}
                                disabled={item.imported}
                                onChange={(event) => {
                                  const [kind, id] = event.target.value.split(":");
                                  updateDraft(item, "categoryId", id || "");
                                  updateDraft(item, "categoryKind", kind || "");
                                }}
                              >
                                <option value="">Choose category</option>
                                {categories.map((category) => (
                                  <option
                                    key={`${category.kind}:${category.id}`}
                                    value={`${category.kind}:${category.id}`}
                                  >
                                    {category.name}{category.kind === "global" ? " · global" : ""}
                                  </option>
                                ))}
                              </select>
                              {item.categoryConfidence ? (
                                <small>Match confidence {Math.round(item.categoryConfidence * 100)}%</small>
                              ) : null}
                            </label>
                            <label>
                              <span>Dietary type</span>
                              <select
                                className={vendorInputClass}
                                value={draft.isVeg === true ? "true" : draft.isVeg === false ? "false" : ""}
                                disabled={item.imported}
                                onChange={(event) => updateDraft(item, "isVeg", event.target.value)}
                              >
                                <option value="">Not identified</option>
                                <option value="true">Vegetarian</option>
                                <option value="false">Non-vegetarian</option>
                              </select>
                            </label>
                            <label className="menu-import-description-field">
                              <span>Description</span>
                              <textarea
                                value={draft.description || ""}
                                disabled={item.imported}
                                maxLength={500}
                                rows={2}
                                onChange={(event) => updateDraft(item, "description", event.target.value)}
                              />
                            </label>
                          </div>

                          <div className="menu-import-edit-option-lists">
                            <EditablePriceOptions
                              title="Variants"
                              values={draft.variants || []}
                              disabled={item.imported}
                              onChange={(values) => updateDraft(item, "variants", values)}
                            />
                            <EditablePriceOptions
                              title="Add-ons"
                              values={draft.addOns || []}
                              disabled={item.imported}
                              onChange={(values) => updateDraft(item, "addOns", values)}
                            />
                          </div>
                          {incompleteOptions ? (
                            <p className="menu-import-option-error">
                              Complete or remove every variant and add-on before saving.
                            </p>
                          ) : null}
                          {item.duplicateMenuItemId || item.duplicateInDocument ? (
                            <p className="menu-import-duplicate">
                              <AlertCircle size={14} />
                              {item.importError || "Possible duplicate. Change the name or price to proceed."}
                            </p>
                          ) : null}

                          <div className="menu-import-item-actions">
                            <button
                              type="button"
                              className={vendorSecondaryButton}
                              disabled={
                                item.imported ||
                                !drafts[item._id] ||
                                incompleteOptions ||
                                busyItemId === String(item._id)
                              }
                              onClick={() => void saveItem(item)}
                            >
                              Save edits
                            </button>
                            <button
                              type="button"
                              className={item.approved ? vendorSecondaryButton : vendorPrimaryButton}
                              disabled={
                                item.imported ||
                                busyItemId === String(item._id) ||
                                (!(Number(draft.price) > 0) && !item.approved)
                              }
                              onClick={() => void approveItem(item)}
                            >
                              <Check size={15} /> {item.approved ? "Unapprove" : "Approve"}
                            </button>
                            {item.imported ? (
                              <VendorStatusBadge status="imported" label="Imported draft" />
                            ) : (
                              <button
                                type="button"
                                className="menu-import-delete-button"
                                disabled={busyItemId === String(item._id)}
                                onClick={() => void deleteItem(item)}
                                aria-label={`Remove ${item.name}`}
                              >
                                <Trash2 size={15} /> Remove
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <VendorEmptyState
                    icon={CircleHelp}
                    title="No menu items were recognized"
                    description="Try a clearer scan or upload a PDF with selectable text."
                  />
                )}

                {categories.length === 0 ? (
                  <div className="menu-import-create-category">
                    <form onSubmit={addCategory}>
                      <label htmlFor="menu-import-new-category">Create a vendor category</label>
                      <input
                        id="menu-import-new-category"
                        className={vendorInputClass}
                        value={newCategoryName}
                        onChange={(event) => setNewCategoryName(event.target.value)}
                        maxLength={60}
                        placeholder="e.g. House specials"
                      />
                      <button
                        type="submit"
                        className={vendorSecondaryButton}
                        disabled={creatingCategory || !newCategoryName.trim()}
                      >
                        {creatingCategory ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
                        Create category
                      </button>
                    </form>
                  </div>
                ) : (
                  <details className="menu-import-create-category">
                    <summary>Create a vendor category if none fit</summary>
                    <form onSubmit={addCategory}>
                      <input
                        className={vendorInputClass}
                        value={newCategoryName}
                        onChange={(event) => setNewCategoryName(event.target.value)}
                        maxLength={60}
                        placeholder="e.g. House specials"
                        aria-label="New vendor category name"
                      />
                      <button
                        type="submit"
                        className={vendorSecondaryButton}
                        disabled={creatingCategory || !newCategoryName.trim()}
                      >
                        {creatingCategory ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
                        Create category
                      </button>
                    </form>
                  </details>
                )}

                {importedItems.length ? (
                  <div className="menu-import-image-status">
                    <FileImage size={18} />
                    <span>
                      {missingImageCount} imported item(s) are missing product photos. Add, replace, or remove images later in{" "}
                      <Link to="/vendor/menu">Menu Management</Link>.
                    </span>
                  </div>
                ) : null}

                <div className="menu-import-commit-bar">
                  <div>
                    <strong>{selectedItems.length} selected · {approvedItems.length} approved</strong>
                    <span>All OCR candidates require manual approval. Imported items stay unavailable until enabled.</span>
                  </div>
                  <div>
                    <button
                      type="button"
                      className={vendorSecondaryButton}
                      disabled={committing || !selectedItems.some((item) => item.approved)}
                      onClick={() =>
                        void commitItems(selectedItems.filter((item) => item.approved))
                      }
                    >
                      Import selected
                    </button>
                    <button
                      type="button"
                      className={vendorPrimaryButton}
                      disabled={committing || !approvedItems.length}
                      onClick={() => void commitItems(approvedItems)}
                    >
                      {committing ? <LoaderCircle size={15} className="animate-spin" /> : <CheckCheck size={15} />}
                      Import all approved
                    </button>
                  </div>
                </div>
              </VendorSurface>
            </>
          ) : null}

          {!activeImport && !loading ? (
            <VendorSurface padding={false}>
              <VendorEmptyState
                icon={FileText}
                title="No menu import selected"
                description="Upload a PDF menu or one or more menu images to begin."
              />
            </VendorSurface>
          ) : null}
        </div>

        <aside className="menu-import-history">
          <VendorSurface>
            <div className="menu-import-history-heading">
              <div>
                <p className="menu-import-eyebrow">Your documents</p>
                <h2>Import history</h2>
              </div>
              <button
                type="button"
                aria-label="Refresh import history"
                className="menu-import-icon-button"
                onClick={() => void refreshPage()}
                disabled={loading}
              >
                <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
            {history.length ? (
              <div className="menu-import-history-list">
                {history.map((entry) => (
                  <button
                    type="button"
                    key={entry._id}
                    className={`menu-import-history-entry ${
                      String(entry._id) === String(activeImport?._id) ? "is-active" : ""
                    }`}
                    onClick={() => void selectImport(entry._id)}
                  >
                    <span className="menu-import-history-icon"><FileText size={17} /></span>
                    <span className="menu-import-history-copy">
                      <strong>{historyLabel.get(String(entry._id)) || "Menu import"}</strong>
                      <small>
                        {entry.createdAt
                          ? new Date(entry.createdAt).toLocaleDateString("en-IN")
                          : "Date unavailable"}
                      </small>
                    </span>
                    <VendorStatusBadge status={entry.status} label={statusLabel(entry.status)} />
                  </button>
                ))}
              </div>
            ) : loading ? (
              <div className="menu-import-history-loading">
                <LoaderCircle size={17} className="animate-spin" /> Loading…
              </div>
            ) : (
              <p className="menu-import-history-empty">Your uploaded menus will appear here.</p>
            )}
          </VendorSurface>
          <VendorSurface className="menu-import-safety-note">
            <h3>Review before publishing</h3>
            <p>OCR suggestions are never added to your customer-facing menu automatically. Imported items start as unavailable drafts.</p>
            <Link to="/vendor/menu">Open Menu Management</Link>
          </VendorSurface>
        </aside>
      </div>
    </div>
  );
}
