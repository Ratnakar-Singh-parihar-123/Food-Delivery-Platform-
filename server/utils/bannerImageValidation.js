import path from "node:path";

export const BANNER_MIME_BY_EXTENSION = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
]);

export const getBannerImageMimeType = filename =>
  BANNER_MIME_BY_EXTENSION.get(path.extname(filename || "").toLowerCase()) ||
  null;

export const isValidBannerImageBuffer = (buffer, mimetype) => {
  if (!Buffer.isBuffer(buffer)) return false;
  return (
    (mimetype === "image/jpeg" &&
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff) ||
    (mimetype === "image/png" &&
      buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )) ||
    (mimetype === "image/webp" &&
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP")
  );
};
