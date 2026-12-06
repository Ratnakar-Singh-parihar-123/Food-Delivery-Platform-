import { buildImageUrl } from '../utils/foodImageHelper';

export const toImagePromo = slide => {
  const image = slide.type === 'video' ? slide.poster : slide.source;
  return image ? { ...slide, type: 'image', source: image } : null;
};

export const mapCustomerBanners = banners =>
  banners
    .filter(
      banner =>
        banner &&
        (banner.image || banner.poster || banner.video || banner.videoUrl),
    )
    .map((banner, index) => {
      const video = banner.video || banner.videoUrl;

      return {
        id: String(banner._id || banner.id || `customer-banner-${index}`),
        type: video ? 'video' : 'image',
        source: banner.image ? buildImageUrl(banner.image) : null,
        poster: banner.poster
          ? buildImageUrl(banner.poster)
          : banner.image
          ? buildImageUrl(banner.image)
          : null,
        title: banner.title || '',
        description: banner.subtitle || banner.description || '',
        overlay: banner.overlay !== false,
        ctaLabel: banner.action?.label || banner.actionLabel || '',
        actionUrl: banner.action?.url || banner.actionUrl || '',
        vendor: banner.vendor || null,
      };
    })
    .map(toImagePromo)
    .filter(Boolean);
