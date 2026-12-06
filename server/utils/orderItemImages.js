const getProductId = product => {
  const id = product?._id || product?.id || product;
  return id === null || id === undefined ? '' : String(id);
};

const hasImage = image =>
  (typeof image === 'string' && image.trim().length > 0) ||
  (image !== null && typeof image === 'object');

export const applyMissingOrderItemImages = (
  orders,
  menuItemImages = new Map(),
  tiffinItemImages = new Map(),
) =>
  orders.map(order => ({
    ...order,
    items: Array.isArray(order.items)
      ? order.items.map(item => {
          if (hasImage(item?.image)) return item;
          const itemImages =
            order.vendorType === 'tiffinHouse'
              ? tiffinItemImages
              : menuItemImages;
          return {
            ...item,
            image: itemImages.get(getProductId(item?.product)) || '',
          };
        })
      : order.items,
  }));
