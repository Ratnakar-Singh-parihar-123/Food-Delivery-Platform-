import { resolveBannerImageUrl } from '../src/utils/bannerImageUrl';

describe('resolveBannerImageUrl', () => {
  it('resolves local upload paths against the backend origin', () => {
    expect(
      resolveBannerImageUrl(
        '/uploads/banners/banner-example.webp',
        'https://api.example.com/api/2026',
      ),
    ).toBe('https://api.example.com/uploads/banners/banner-example.webp');
  });

  it('preserves public object-storage URLs', () => {
    expect(
      resolveBannerImageUrl(
        'https://cdn.example.com/banners/banner-example.webp',
        'https://api.example.com/api/2026',
      ),
    ).toBe('https://cdn.example.com/banners/banner-example.webp');
  });
});
