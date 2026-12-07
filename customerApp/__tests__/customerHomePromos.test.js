jest.mock('../src/config/api', () => ({
  API_BASE: 'http://localhost:9000/api/2026',
  SOCKET_BASE: 'http://localhost:9000',
}));

import {
  mapCustomerBanners,
  toImagePromo,
} from '../src/data/customerHomePromos';
import {
  hasBannerCta,
  performBannerDestination,
  resolveBannerDestination,
} from '../src/utils/bannerDestination';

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
        type: 'offer',
        title: 'A customer promotion',
        subtitle: 'A short description',
        image: '/uploads/customer-banner.jpg',
        couponCode: 'SAVE10',
        action: { label: 'Explore', url: 'https://foodmitra.example/menu' },
        vendor: { _id: 'vendor-1' },
      },
    ]);

    expect(slide).toMatchObject({
      id: 'banner-1',
      type: 'image',
      bannerType: 'offer',
      source:
        'http://localhost:9000/uploads/customer-banner.jpg',
      title: 'A customer promotion',
      description: 'A short description',
      couponCode: 'SAVE10',
      ctaLabel: 'Explore',
      actionUrl: 'https://foodmitra.example/menu',
      vendor: { _id: 'vendor-1' },
    });
  });

  it('uses the campaign update time to refresh cached uploaded images', () => {
    const [slide] = mapCustomerBanners([
      {
        id: 'updated-banner',
        image: '/uploads/banners/current.webp',
        updatedAt: '2026-04-03T12:30:00.000Z',
      },
    ]);

    expect(slide.source).toBe(
      'http://localhost:9000/uploads/banners/current.webp?v=2026-04-03T12%3A30%3A00.000Z',
    );
    expect(slide.source).not.toContain('/api/2026/uploads');
  });

  it('keeps records with missing or invalid images visible as image errors', () => {
    const slides = mapCustomerBanners([
      { id: 'missing-image', title: 'Missing image' },
      {
        id: 'invalid-image',
        title: 'Invalid image',
        image: 'file:///local/banner.png',
      },
    ]);

    expect(slides).toHaveLength(2);
    expect(slides.map(slide => slide.source)).toEqual([null, null]);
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

  it('resolves supported banner destinations without passing raw paths to navigation', () => {
    expect(
      resolveBannerDestination({
        actionUrl: '/offers',
      }),
    ).toEqual({ type: 'route', route: 'Coupons' });
    expect(
      resolveBannerDestination({
        actionUrl: '/home',
      }),
    ).toEqual({ type: 'route', route: 'MainTabs' });
    expect(
      resolveBannerDestination({
        actionUrl: '/category/64b7f4b783a3f6b122123456',
      }),
    ).toEqual({
      type: 'route',
      route: 'CategoryItems',
      params: { categoryId: '64b7f4b783a3f6b122123456' },
    });
    expect(
      resolveBannerDestination({
        actionUrl: 'vendor/64b7f4b783a3f6b122123456',
      }),
    ).toEqual({
      type: 'route',
      route: 'VendorDetail',
      params: { vendorId: '64b7f4b783a3f6b122123456' },
    });
    expect(
      resolveBannerDestination({
        vendor: { _id: '64b7f4b783a3f6b122123456' },
      }),
    ).toEqual({
      type: 'route',
      route: 'VendorDetail',
      params: { vendorId: '64b7f4b783a3f6b122123456' },
    });
  });

  it('opens validated absolute URLs and rejects unsupported or unsafe paths', () => {
    expect(
      resolveBannerDestination({
        actionUrl: 'https://foodmitra.example/offers',
      }),
    ).toEqual({
      type: 'external',
      url: 'https://foodmitra.example/offers',
    });
    expect(
      resolveBannerDestination({
        actionUrl: 'file:///tmp/banner',
      }).type,
    ).toBe('unsupported');
    expect(
      resolveBannerDestination({
        actionUrl: '//outside.example/path',
      }).type,
    ).toBe('unsupported');
    expect(
      resolveBannerDestination({
        actionUrl: '/vendor/not-an-id',
      }).type,
    ).toBe('unsupported');
  });

  it.each([
    ['/home', 'MainTabs'],
    ['/categories', 'AllCategories'],
    ['/coupons', 'Coupons'],
    ['/offers', 'Coupons'],
    ['/explore', 'ExploreScreen'],
    ['/fast-delivery', 'FastDelivery'],
    ['/popular-dishes', 'PopularFoods'],
    ['/popular-foods', 'PopularFoods'],
    ['/restaurants', 'NearbyVendors'],
    ['/tiffin-houses', 'TiffinHousesListScreen'],
    ['/vendors', 'NearbyVendors'],
  ])('resolves supported CTA route %s', (actionUrl, route) => {
    expect(resolveBannerDestination({ actionUrl })).toMatchObject({
      type: 'route',
      route,
    });
  });

  it.each([
    ['/offers', 'Coupons', undefined],
    [
      '/category/64b7f4b783a3f6b122123456',
      'CategoryItems',
      { categoryId: '64b7f4b783a3f6b122123456' },
    ],
    [
      '/vendor/64b7f4b783a3f6b122123456',
      'VendorDetail',
      { vendorId: '64b7f4b783a3f6b122123456' },
    ],
  ])('navigates through the mapped screen for %s', (actionUrl, route, params) => {
    const navigate = jest.fn();
    const openExternal = jest.fn();
    const onUnsupported = jest.fn();

    performBannerDestination(
      { actionUrl },
      { navigate, openExternal, onUnsupported },
    );

    expect(navigate).toHaveBeenCalledWith(route, params);
    expect(openExternal).not.toHaveBeenCalled();
    expect(onUnsupported).not.toHaveBeenCalled();
  });

  it('opens HTTPS CTAs externally and reports unsupported destinations', () => {
    const navigate = jest.fn();
    const openExternal = jest.fn();
    const onUnsupported = jest.fn();

    performBannerDestination(
      { actionUrl: 'https://foodmitra.example/offers' },
      { navigate, openExternal, onUnsupported },
    );
    expect(openExternal).toHaveBeenCalledWith(
      'https://foodmitra.example/offers',
    );

    performBannerDestination(
      { actionUrl: '/unsupported' },
      { navigate, openExternal, onUnsupported },
    );
    expect(onUnsupported).toHaveBeenCalledTimes(1);
  });

  it('does not advertise a CTA without both a label and a destination', () => {
    expect(hasBannerCta({ ctaLabel: 'Explore', actionUrl: '' })).toBe(false);
    expect(hasBannerCta({ ctaLabel: '', actionUrl: '/offers' })).toBe(false);
    expect(hasBannerCta({ ctaLabel: 'Explore', actionUrl: '/offers' })).toBe(
      true,
    );
    expect(
      hasBannerCta({ ctaLabel: 'Explore', actionUrl: '/unsupported' }),
    ).toBe(false);
    expect(resolveBannerDestination({ actionUrl: '' })).toEqual({
      type: 'empty',
    });
  });
});
