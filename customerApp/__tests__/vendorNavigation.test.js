import {
  getVendorDetailParams,
  normalizeVendorId,
} from '../src/utils/vendorNavigation';

describe('vendor detail navigation parameters', () => {
  const vendorId = '64b7f4b783a3f6b122123456';

  it('normalizes IDs from vendor records and passes the route contract', () => {
    expect(normalizeVendorId(vendorId)).toBe(vendorId);
    expect(normalizeVendorId({ _id: vendorId })).toBe(vendorId);
    expect(normalizeVendorId({ id: { _id: vendorId } })).toBe(vendorId);
    expect(getVendorDetailParams({ id: vendorId })).toEqual({
      vendorId,
    });
    expect(getVendorDetailParams({ _id: vendorId }, 'tiffinHouse')).toEqual({
      vendorId,
      vendorType: 'tiffinHouse',
    });
  });

  it('rejects missing and malformed IDs instead of navigating with an invalid route', () => {
    expect(normalizeVendorId(null)).toBeNull();
    expect(normalizeVendorId({ name: 'No identifier' })).toBeNull();
    expect(normalizeVendorId('not-an-object-id')).toBeNull();
    expect(getVendorDetailParams(undefined)).toBeNull();
  });
});
