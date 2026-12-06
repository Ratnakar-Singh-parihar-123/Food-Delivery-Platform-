import {
  getAddressCoordinates,
  getAddressServiceabilityParams,
} from '../src/utils/locationUtils';

test('normalizes saved and manually selected map coordinates', () => {
  expect(
    getAddressCoordinates({
      location: { type: 'Point', coordinates: [-122.2, 37.5] },
    }),
  ).toEqual({ lat: 37.5, lng: -122.2 });
  expect(
    getAddressCoordinates({
      coordinates: { latitude: 37.6, longitude: -122.3 },
    }),
  ).toEqual({ lat: 37.6, lng: -122.3 });
});

test('uses saved postal/locality only when coordinates match the active location', () => {
  const address = {
    latitude: 37.5,
    longitude: -122.2,
    postalCode: '94016',
    locality: 'Oceanview',
  };

  expect(
    getAddressServiceabilityParams(address, { lat: 37.5, lng: -122.2 }),
  ).toEqual({ pinCode: '94016', locality: 'Oceanview' });
  expect(
    getAddressServiceabilityParams(address, { lat: 37.6, lng: -122.3 }),
  ).toEqual({});
});

test('omits unavailable address fields and rejects missing or invalid coordinates', () => {
  expect(
    getAddressServiceabilityParams(
      { latitude: 37.5, longitude: -122.2 },
      { lat: 37.5, lng: -122.2 },
    ),
  ).toEqual({});
  expect(getAddressCoordinates({ pincode: '94016' })).toBeNull();
  expect(
    getAddressCoordinates({ latitude: 0, longitude: 0 }),
  ).toBeNull();
});
