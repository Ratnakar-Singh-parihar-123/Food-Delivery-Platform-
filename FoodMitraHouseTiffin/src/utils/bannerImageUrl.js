export const resolveBannerImageUrl = (image, apiBaseUrl) => {
  if (typeof image !== 'string' || !image.trim()) return '';
  const apiOrigin = new URL(apiBaseUrl).origin;
  return new URL(image.trim(), `${apiOrigin}/`).href;
};
