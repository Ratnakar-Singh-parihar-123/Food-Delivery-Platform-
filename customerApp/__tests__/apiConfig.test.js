jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {},
}));

import {
  API_BASE,
  SOCKET_BASE,
  resolveApiBaseUrl,
  resolveSocketBaseUrl,
} from '../src/config/api';

describe('API environment resolution', () => {
  const productionUrl =
    'https://food-delivery-platform-ypx6.onrender.com/api/2026';

  it('resolves the test app configuration to a local development endpoint', () => {
    expect([
      'http://10.0.2.2:9000/api/2026',
      'http://127.0.0.1:9000/api/2026',
    ]).toContain(API_BASE);
    expect(SOCKET_BASE).not.toContain('onrender.com');
  });

  it('uses the Android emulator host when development configuration is missing', () => {
    expect(resolveApiBaseUrl('', true, 'android')).toBe(
      'http://10.0.2.2:9000/api/2026',
    );
  });

  it('keeps development builds away from a configured production API', () => {
    expect(resolveApiBaseUrl(productionUrl, true, 'android')).toBe(
      'http://10.0.2.2:9000/api/2026',
    );
    expect(
      resolveSocketBaseUrl(
        'https://food-delivery-platform-ypx6.onrender.com',
        'http://10.0.2.2:9000/api/2026',
        true,
      ),
    ).toBe('http://10.0.2.2:9000');
  });

  it('honors an explicitly configured non-production environment', () => {
    const stagingUrl = 'https://foodmitra-staging.example.test/api/2026';
    expect(resolveApiBaseUrl(stagingUrl, true, 'android')).toBe(stagingUrl);
    expect(
      resolveSocketBaseUrl(
        'https://foodmitra-staging.example.test',
        stagingUrl,
        true,
      ),
    ).toBe('https://foodmitra-staging.example.test');
  });

  it('preserves the production fallback for release builds', () => {
    expect(resolveApiBaseUrl('', false, 'android')).toBe(productionUrl);
    expect(
      resolveSocketBaseUrl('', productionUrl, false),
    ).toBe('https://food-delivery-platform-ypx6.onrender.com');
  });

  it('uses loopback for local non-Android development platforms', () => {
    expect(resolveApiBaseUrl('', true, 'ios')).toBe(
      'http://127.0.0.1:9000/api/2026',
    );
  });
});
