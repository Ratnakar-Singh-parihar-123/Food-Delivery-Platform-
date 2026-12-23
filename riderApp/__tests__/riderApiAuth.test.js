let mockRequestInterceptor;
let mockApi;

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    create: jest.fn(() => mockApi),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => 'persisted-rider-token'),
    removeItem: jest.fn(),
    setItem: jest.fn(),
  },
}));

mockApi = {
  defaults: { headers: { common: {} } },
  interceptors: {
    request: {
      use: jest.fn(handler => {
        mockRequestInterceptor = handler;
      }),
    },
    response: { use: jest.fn() },
  },
  post: jest.fn(),
};

describe('Rider API authentication headers', () => {
  test('does not send a stale token on the initial OTP request', async () => {
    mockApi.defaults.headers.common.Authorization = 'Bearer stale-token';
    let interceptedConfig;
    mockApi.post.mockImplementation(async (url, body) => {
      interceptedConfig = await mockRequestInterceptor({
        url,
        method: 'post',
        headers: { ...mockApi.defaults.headers.common },
      });
      return {
        data: { success: true, data: { riderId: 'rider-test-id' } },
      };
    });

    let riderSendOtp;
    jest.isolateModules(() => {
      ({ riderSendOtp } = require('../src/api/riderApi'));
    });

    await expect(riderSendOtp({ phone: '9876500000' })).resolves.toEqual({
      success: true,
      data: { riderId: 'rider-test-id' },
    });
    expect(mockApi.post).toHaveBeenCalledWith('/rider/send/otp', {
      phone: '9876500000',
    });
    expect(interceptedConfig.headers.Authorization).toBeUndefined();
    expect(interceptedConfig.headers.authorization).toBeUndefined();
  });
});
