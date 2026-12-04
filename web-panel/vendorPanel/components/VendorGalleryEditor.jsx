import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ImagePlus,
  LoaderCircle,
  Star,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";

import { updateVendorGalleryApi } from "../../src/api/vendorApi";
import { buildImageUrl } from "../../src/utils/helpers";

const categories = [
  ["cover", "Cover"],
  ["exterior", "Exterior"],
  ["interior", "Interior"],
  ["dining", "Dining area"],
  ["food", "Food"],
  ["additional", "Additional"],
];
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxImageSize = 8 * 1024 * 1024;
const maxGallerySize = 20;

const createGalleryItem = (image, index) => ({
  key: image._id || `legacy-${index}`,
  _id: image._id,
  legacy: !image._id,
  serverUrl: image.url || image.coverImage,
  previewUrl: buildImageUrl(image.url || image.coverImage) || "",
  category: image.category || (index === 0 ? "cover" : "additional"),
  altText: image.altText || "",
  isCover: Boolean(image.isCover) || (!image._id && index === 0),
  moderationStatus: image.moderationStatus || "approved",
  moderationReason: image.moderationReason || "",
});

const getInitialGallery = (vendor) => {
  if (Array.isArray(vendor?.gallery) && vendor.gallery.length) {
    return vendor.gallery.map(createGalleryItem);
  }
  return vendor?.coverImage
    ? [
        createGalleryItem(
          { url: vendor.coverImage, category: "cover", isCover: true },
          0,
        ),
      ]
    : [];
};

export default function VendorGalleryEditor({ vendor, onUpdated }) {
  const [images, setImages] = useState(() => getInitialGallery(vendor));
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const addInputRef = useRef(null);
  const replaceInputRefs = useRef(new Map());
  const imagesRef = useRef(images);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(
    () => () => {
      imagesRef.current.forEach((image) => {
        if (image.file && image.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(image.previewUrl);
        }
      });
    },
    [],
  );

  const validateFile = (file) => {
    if (!allowedTypes.has(file.type)) {
      toast.error(`${file.name}: choose a JPG, PNG or WEBP image`);
      return false;
    }
    if (file.size > maxImageSize) {
      toast.error(`${file.name}: image must be 8MB or smaller`);
      return false;
    }
    return true;
  };

  const makeNewItem = (file, index, isCover = false) => ({
    key: `new-${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
    file,
    previewUrl: URL.createObjectURL(file),
    category: "additional",
    altText: "",
    isCover,
    moderationStatus: "pending",
    moderationReason: "",
  });

  const addFiles = (fileList) => {
    const selected = Array.from(fileList || []).filter(validateFile);
    if (!selected.length) return;
    const available = maxGallerySize - images.length;
    if (available < selected.length) {
      toast.error(`The gallery can contain up to ${maxGallerySize} images`);
    }
    const accepted = selected.slice(0, Math.max(available, 0));
    setImages((current) => [
      ...current,
      ...accepted.map((file, index) =>
        makeNewItem(file, index, current.length === 0 && index === 0),
      ),
    ]);
  };

  const replaceImage = (key, file) => {
    if (!file || !validateFile(file)) return;
    setImages((current) =>
      current.map((image, index) => {
        if (image.key !== key) return image;
        if (image.file && image.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(image.previewUrl);
        }
        return {
          ...image,
          _id: undefined,
          legacy: false,
          serverUrl: undefined,
          file,
          previewUrl: URL.createObjectURL(file),
          moderationStatus: "pending",
          moderationReason: "",
          category: image.category || (index === 0 ? "cover" : "additional"),
        };
      }),
    );
  };

  const removeImage = (key) => {
    setImages((current) => {
      const removed = current.find((image) => image.key === key);
      if (removed?.file && removed.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      const remaining = current.filter((image) => image.key !== key);
      if (!remaining.some((image) => image.isCover) && remaining[0]) {
        remaining[0] = { ...remaining[0], isCover: true };
      }
      return remaining;
    });
  };

  const moveImage = (index, direction) => {
    setImages((current) => {
      const destination = index + direction;
      if (destination < 0 || destination >= current.length) return current;
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  };

  const selectCover = (key) => {
    setImages((current) =>
      current.map((image) => ({ ...image, isCover: image.key === key })),
    );
  };

  const updateImage = (key, property, value) => {
    setImages((current) =>
      current.map((image) =>
        image.key === key ? { ...image, [property]: value } : image,
      ),
    );
  };

  const saveGallery = async () => {
    if (!images.length) {
      toast.error("Add at least one restaurant photo");
      return;
    }
    if (!images.some((image) => image.isCover)) {
      toast.error("Choose a primary cover photo");
      return;
    }

    const formData = new FormData();
    const files = images.filter((image) => image.file);
    files.forEach((image) => formData.append("images", image.file));
    const fileIndexes = new Map(
      files.map((image, index) => [image.key, index]),
    );
    formData.append(
      "gallery",
      JSON.stringify(
        images.map((image) => ({
          ...(image._id ? { _id: image._id } : {}),
          ...(image.legacy
            ? { legacy: true, url: image.serverUrl }
            : {}),
          ...(image.file ? { uploadIndex: fileIndexes.get(image.key) } : {}),
          category: image.category,
          altText: image.altText,
          isCover: image.isCover,
        })),
      ),
    );

    try {
      setSaving(true);
      setUploadProgress(0);
      const response = await updateVendorGalleryApi(formData, (event) => {
        if (event.total) {
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
        }
      });
      const updatedVendor = response?.data?.vendor;
      if (!updatedVendor) throw new Error("Gallery update returned no vendor");
      images.forEach((image) => {
        if (image.file && image.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(image.previewUrl);
        }
      });
      setImages(getInitialGallery(updatedVendor));
      onUpdated?.(updatedVendor);
      toast.success("Restaurant gallery saved");
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Unable to save the restaurant gallery",
      );
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  return (
    <section className="space-y-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-orange-500" />
            <h2 className="text-base font-black text-slate-900">
              Restaurant photo gallery
            </h2>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Add exterior, dining, interior and food photos. The selected cover
            is shown first to customers.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={addInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = "";
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            disabled={saving || images.length >= maxGallerySize}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-orange-50 px-4 py-2 text-xs font-bold text-orange-700 transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" />
            Add photos
          </button>
          <button
            type="button"
            onClick={saveGallery}
            disabled={saving}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
          >
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : null}
            {saving ? `Uploading ${uploadProgress}%` : "Save gallery"}
          </button>
        </div>
      </div>

      {images.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((image, index) => (
            <article
              key={image.key}
              className="overflow-hidden rounded-2xl border border-slate-100 bg-white"
            >
              <div className="relative aspect-[16/10] bg-orange-50">
                <img
                  src={image.previewUrl}
                  alt={image.altText || "Restaurant gallery preview"}
                  className="h-full w-full object-cover"
                />
                {image.isCover ? (
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black text-orange-700 shadow-sm">
                    <Star className="h-3 w-3 fill-orange-500 text-orange-500" />
                    Primary cover
                  </span>
                ) : null}
                {image.file ? (
                  <span className="absolute bottom-3 left-3 rounded-full bg-slate-950/70 px-2.5 py-1 text-[10px] font-bold text-white">
                    Preview · not saved
                  </span>
                ) : (
                  <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold capitalize text-slate-700 shadow-sm">
                    {image.moderationStatus}
                  </span>
                )}
              </div>
              <div className="space-y-3 p-3.5">
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <select
                    aria-label="Photo category"
                    value={image.category}
                    onChange={(event) =>
                      updateImage(image.key, "category", event.target.value)
                    }
                    disabled={saving}
                    className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-orange-400"
                  >
                    {categories.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Move photo earlier"
                      onClick={() => moveImage(index, -1)}
                      disabled={saving || index === 0}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move photo later"
                      onClick={() => moveImage(index, 1)}
                      disabled={saving || index === images.length - 1}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={image.altText}
                  onChange={(event) =>
                    updateImage(image.key, "altText", event.target.value)
                  }
                  maxLength={120}
                  placeholder="Short image description (optional)"
                  aria-label="Image description"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-orange-400"
                />
                {image.moderationStatus === "rejected" &&
                image.moderationReason ? (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    Rejection reason: {image.moderationReason}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => selectCover(image.key)}
                    disabled={saving || image.isCover}
                    className="text-[11px] font-bold text-orange-700 hover:text-orange-800 disabled:cursor-default disabled:text-slate-400"
                  >
                    {image.isCover ? "Selected cover" : "Make cover"}
                  </button>
                  <div className="flex items-center gap-1">
                    <input
                      ref={(element) => {
                        if (element) replaceInputRefs.current.set(image.key, element);
                        else replaceInputRefs.current.delete(image.key);
                      }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        replaceImage(image.key, event.target.files?.[0]);
                        event.target.value = "";
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        replaceInputRefs.current.get(image.key)?.click()
                      }
                      disabled={saving}
                      className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => removeImage(image.key)}
                      disabled={saving || images.length === 1}
                      className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-orange-200 bg-orange-50/50 px-6 py-10 text-center">
          <ImagePlus className="mx-auto h-8 w-8 text-orange-400" />
          <p className="mt-3 text-sm font-bold text-slate-800">
            Give customers a first look at your restaurant
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Upload real photos of your space and dishes. JPG, PNG or WEBP up to
            8MB each.
          </p>
        </div>
      )}
    </section>
  );
}
