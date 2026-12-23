import path from "node:path";
import { fileURLToPath } from "node:url";

const documentFields = {
  fssaiCertificate: "private",
  ownerIdProof: "private",
  panCard: "private",
  businessFrontPhoto: "profiles",
};

const privateDirectory = path.resolve("private/vendors/registration-documents");
const legacyPublicDirectory = path.resolve("uploads/vendors/documents");

export const buildVendorRegistrationDocuments = (files = {}) =>
  Object.fromEntries(
    Object.entries(documentFields).map(([field, storage]) => {
      const file = files[field]?.[0];
      return [
        field,
        file
          ? storage === "private"
            ? file.key || file.filename
            : file.url || `/uploads/vendors/profiles/${file.filename}`
          : "",
      ];
    }),
  );

export const buildVendorRegistrationDocumentStorage = (files = {}) =>
  Object.fromEntries(
    Object.keys(documentFields).map((field) => {
      const file = files[field]?.[0];
      return [
        field,
        file
          ? {
              provider: file.storageProvider || "",
              bucket: file.storageBucket || "",
              key: file.storageKey || file.key || "",
            }
          : { provider: "", bucket: "", key: "" },
      ];
    }),
  );

export const resolveVendorRegistrationDocumentPath = (storedPath) => {
  if (typeof storedPath !== "string" || !storedPath.trim()) {
    return null;
  }

  const legacyPrefix = "/uploads/vendors/documents/";
  const isLegacyPath = storedPath.startsWith(legacyPrefix);
  const storageKeyPrefix = "private/vendors/registration-documents/";
  const isStorageKey = storedPath.startsWith(storageKeyPrefix);
  const filename = isLegacyPath
    ? storedPath.slice(legacyPrefix.length)
    : isStorageKey
      ? storedPath.slice(storageKeyPrefix.length)
      : storedPath;
  if (
    !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(filename) ||
    filename.includes("..")
  ) {
    return null;
  }

  if (isStorageKey) {
    const serverDirectory = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
    );
    return path.join(
      serverDirectory,
      "uploads",
      storageKeyPrefix,
      filename,
    );
  }
  return path.join(
    isLegacyPath ? legacyPublicDirectory : privateDirectory,
    filename,
  );
};
