jest.mock('../src/config/api', () => ({
  API_BASE: 'http://localhost:9000/api/2026',
  SOCKET_BASE: 'http://localhost:9000',
}));

import {
  mapCustomerBanners,
  toImagePromo,
} from '../src/data/customerHomePromos';

describe('customer home promotions', () => {
  it('uses only supplied image or poster assets', () => {
    expect(
      toImagePromo({
        id: 'api-video',
        type: 'video',
        source: 'https://example.test/promo.mp4',
        poster: 'https://example.test/promo-poster.jpg',
      }),
    ).toMatchObject({
      id: 'api-video',
      type: 'image',
      source: 'https://example.test/promo-poster.jpg',
    });
    expect(
      toImagePromo({
        id: 'video-without-poster',
        type: 'video',
        source: 'https://example.test/promo.mp4',
      }),
    ).toBeNull();
  });

  it('maps customer image banners and their optional call to action', () => {
    const [slide] = mapCustomerBanners([
      {
        _id: 'banner-1',
        title: 'A customer promotion',
        subtitle: 'A short description',
        image: '/uploads/customer-banner.jpg',
        action: { label: 'Explore', url: 'https://foodmitra.example/menu' },
        vendor: { _id: 'vendor-1' },
      },
    ]);

    expect(slide).toMatchObject({
      id: 'banner-1',
      type: 'image',
      source: expect.stringContaining('/uploads/customer-banner.jpg'),
      title: 'A customer promotion',
      description: 'A short description',
      ctaLabel: 'Explore',
      actionUrl: 'https://foodmitra.example/menu',
      vendor: { _id: 'vendor-1' },
    });
  });

  it('uses an API video poster as an image and omits video-only banners', () => {
    const [slide] = mapCustomerBanners([
      {
        id: 'video-banner',
        video: 'https://foodmitra.example/promo.mp4',
        image: '/uploads/video-poster.jpg',
      },
    ]);

    expect(slide).toMatchObject({
      id: 'video-banner',
      type: 'image',
      source: expect.stringContaining('/uploads/video-poster.jpg'),
      poster: expect.stringContaining('/uploads/video-poster.jpg'),
    });
    expect(
      mapCustomerBanners([
        {
          id: 'video-without-poster',
          video: 'https://foodmitra.example/promo.mp4',
        },
      ]),
    ).toEqual([]);
  });
});
