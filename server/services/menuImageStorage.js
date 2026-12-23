import { createUploadStorage } from "./uploadStorage.js";

export async function removeStoredMenuImage(imagePath) {
  if (typeof imagePath !== "string" || !imagePath) return;
  await createUploadStorage().delete(imagePath);
}
