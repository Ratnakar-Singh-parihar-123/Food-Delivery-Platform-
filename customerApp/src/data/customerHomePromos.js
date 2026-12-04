import { buildImageUrl, getFoodFallbackImage } from '../utils/foodImageHelper';

export const CUSTOMER_HOME_PROMOS = [
  {
    id: 'local-burger',
    type: 'image',
    source: getFoodFallbackImage('burger'),
    title: 'Find your next favorite',
    description: 'Explore freshly made meals from kitchens nearby.',
  },
  {
    id: 'local-pizza',
    type: 'image',
    source: getFoodFallbackImage('pizza'),
    title: 'A little extra comfort',
    description: 'Discover something delicious for today.',
  },
  {
    id: 'local-fries',
    type: 'image',
    source: getFoodFallbackImage('fries'),
    title: 'Made for a good day',
    description: 'Browse the flavors waiting around the corner.',
  },
  {
    id: 'local-tacos',
    type: 'image',
    source: getFoodFallbackImage('tacos'),
    title: 'Fresh picks, close by',
    description: 'Meet local favorites on FoodMitra.',
  },
];

export const toImagePromo = slide =>
  slide.type === 'video'
    ? {
        ...slide,
        type: 'image',
        source: slide.poster || getFoodFallbackImage(slide.title),
      }
    : slide;

export const mapCustomerBanners = banners =>
  banners
    .filter(
      banner => banner && (banner.image || banner.video || banner.videoUrl),
    )
    .map((banner, index) => {
      const video = banner.video || banner.videoUrl;
      const videoSource =
        typeof video === 'string' ? buildImageUrl(video) : video;

      return {
        id: String(banner._id || banner.id || `customer-banner-${index}`),
        type: video ? 'video' : 'image',
        source: videoSource || buildImageUrl(banner.image),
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
    });
