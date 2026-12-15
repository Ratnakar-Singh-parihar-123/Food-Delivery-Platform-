import crypto from "node:crypto";
import path from "node:path";
import { ApiError } from "../utils/ApiError.js";

const MIME_BY_EXTENSION = new Map([
  [".pdf", "application/pdf"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
]);

export function safeMenuImportName(originalName) {
  const basename = path.basename(String(originalName || "menu-file"));
  const cleaned = basename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^\p{L}\p{N} ._()-]/gu, "_")
    .trim()
    .slice(0, 180);
  return cleaned || "menu-file";
}

export function validateMenuImportFile(file, buffer) {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const expectedMime = MIME_BY_EXTENSION.get(extension);
  if (!expectedMime || expectedMime !== file.mimetype) {
    throw new ApiError(400, "The file extension and file type do not match.");
  }

  const validSignature =
    (expectedMime === "application/pdf" &&
      buffer.subarray(0, 5).toString("ascii") === "%PDF-") ||
    (expectedMime === "image/jpeg" &&
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff) ||
    (expectedMime === "image/png" &&
      buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )) ||
    (expectedMime === "image/webp" &&
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP");

  if (!validSignature) {
    throw new ApiError(400, "The uploaded file is not a valid PDF, JPG, or PNG.");
  }
  return expectedMime;
}

export function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function hashMenuImportDocuments(hashes) {
  return sha256(Buffer.from([...hashes].sort().join(":")));
}
