jest.mock('react-native-config', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('../src/api/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

import api from '../src/api/axios';
import {
  getNearbyTiffinHouses,
  TIFFIN_SEARCH_RADIUS_KM,
} from '../src/api/houseTiffin';

test('uses the backend-authoritative 10 km Tiffin search default', async () => {
  api.get.mockResolvedValue({
    data: { success: true, data: { vendors: [] } },
  });

  await getNearbyTiffinHouses({ lat: 18.5, lng: 73.8 });

  expect(TIFFIN_SEARCH_RADIUS_KM).toBe(10);
  expect(api.get).toHaveBeenCalledWith('/house/tiffin/nearby', {
    params: {
      radius: 10,
      sortBy: 'distance',
      page: 1,
      limit: 20,
      lat: 18.5,
      lng: 73.8,
    },
  });
});

test('caps explicit Tiffin radius overrides at 10 km but keeps tighter requests', async () => {
  api.get.mockResolvedValue({
    data: { success: true, data: { vendors: [] } },
  });

  await getNearbyTiffinHouses({ lat: 18.5, lng: 73.8, radius: 50 });
  expect(api.get.mock.calls.at(-1)[1].params.radius).toBe(10);

  await getNearbyTiffinHouses({ lat: 18.5, lng: 73.8, radius: 5 });
  expect(api.get.mock.calls.at(-1)[1].params.radius).toBe(5);
});
