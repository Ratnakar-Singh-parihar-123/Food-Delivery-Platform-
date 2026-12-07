const formatVendorTypeLabel = businessType =>
  typeof businessType === 'string' && businessType.trim()
    ? businessType
        .trim()
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, character => character.toUpperCase())
    : null;

export default formatVendorTypeLabel;
