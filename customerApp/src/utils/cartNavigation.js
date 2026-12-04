export const getCartBrowseTarget = cartItem => {
  const vendorReference =
    cartItem?.vendorId ||
    (typeof cartItem?.vendor === 'object'
      ? cartItem.vendor?._id || cartItem.vendor?.id
      : cartItem?.vendor);
  const vendorId =
    typeof vendorReference === 'object'
      ? vendorReference?._id || vendorReference?.id
      : vendorReference;

  if (!vendorId) {
    return {
      name: 'MainTabs',
      params: { screen: 'Home' },
    };
  }

  return {
    name: 'VendorMenuScreen',
    params: {
      vendorId,
      vendorName:
        cartItem.vendorName ||
        cartItem.vendor?.businessName ||
        'Restaurant Menu',
      vendorType:
        cartItem.vendorType ||
        cartItem.vendor?.vendorType ||
        (cartItem.tiffinHouse ? 'tiffinHouse' : 'vendor'),
    },
  };
};
