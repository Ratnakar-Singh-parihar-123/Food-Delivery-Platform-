export const resolveBannerImageUrl = (image, apiOrigin) => {
  if (typeof image !== "string" || !image.trim()) return "";
  return new URL(image.trim(), `${apiOrigin.replace(/\/+$/, "")}/`).href;
};
