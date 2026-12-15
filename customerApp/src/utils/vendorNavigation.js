const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

export const normalizeVendorId = value => {
  const candidate =
    value && typeof value === 'object'
      ? value._id || value.id || value.vendorId
      : value;
  const nestedCandidate =
    candidate && typeof candidate === 'object'
      ? candidate._id || candidate.id
      : candidate;

  if (typeof nestedCandidate !== 'string') return null;
  const vendorId = nestedCandidate.trim();
  return OBJECT_ID_PATTERN.test(vendorId) ? vendorId : null;
};

export const getVendorDetailParams = (value, vendorType = 'vendor') => {
  const vendorId = normalizeVendorId(value);
  if (!vendorId) return null;

  return {
    vendorId,
    ...(vendorType === 'tiffinHouse' ? { vendorType } : {}),
  };
};
