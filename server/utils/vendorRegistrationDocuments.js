import path from "node:path";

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
            ? file.filename
            : `/uploads/vendors/profiles/${file.filename}`
          : "",
      ];
    }),
  );

export const resolveVendorRegistrationDocumentPath = (storedPath) => {
  if (typeof storedPath !== "string" || !storedPath.trim()) {
    return null;
  }

  const legacyPrefix = "/uploads/vendors/documents/";
  const isLegacyPath = storedPath.startsWith(legacyPrefix);
  const filename = isLegacyPath
    ? storedPath.slice(legacyPrefix.length)
    : storedPath;
  if (
    !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(filename) ||
    filename.includes("..")
  ) {
    return null;
  }

  return path.join(
    isLegacyPath ? legacyPublicDirectory : privateDirectory,
    filename,
  );
};
