import { buildImageUrl } from '../utils/foodImageHelper';

export const toImagePromo = slide => {
  const image = slide.type === 'video' ? slide.poster : slide.source;
  if (image) return { ...slide, type: 'image', source: image };
  if (slide.type === 'video') return null;
  return { ...slide, type: 'image', source: null };
};

const addImageVersion = (url, version) => {
  if (!url || !version) return url;

  const fragmentIndex = url.indexOf('#');
  const imageUrl = fragmentIndex === -1 ? url : url.slice(0, fragmentIndex);
  const fragment = fragmentIndex === -1 ? '' : url.slice(fragmentIndex);
  const separator = imageUrl.includes('?') ? '&' : '?';

  return `${imageUrl}${separator}v=${encodeURIComponent(String(version))}${fragment}`;
};

export const mapCustomerBanners = banners =>
  banners
    .filter(banner => banner && typeof banner === 'object')
    .map((banner, index) => {
      const video = banner.video || banner.videoUrl;
      const imageVersion = banner.updatedAt || banner.updated_at;
      const image = banner.image
        ? addImageVersion(buildImageUrl(banner.image), imageVersion)
        : null;
      const poster = banner.poster
        ? addImageVersion(buildImageUrl(banner.poster), imageVersion)
        : image;

      return {
        id: String(banner._id || banner.id || `customer-banner-${index}`),
        type: video ? 'video' : 'image',
        bannerType: banner.type || 'general',
        source: image,
        poster,
        title: banner.title || '',
        description: banner.subtitle || banner.description || '',
        overlay: banner.overlay !== false,
        ctaLabel: banner.action?.label || banner.actionLabel || '',
        actionUrl: banner.action?.url || banner.actionUrl || '',
        couponCode: banner.couponCode || '',
        vendor: banner.vendor || null,
      };
    })
    .map(toImagePromo)
    .filter(Boolean);
