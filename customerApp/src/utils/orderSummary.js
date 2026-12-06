export const calculateItemSubtotal = items => {
  if (!Array.isArray(items) || items.length === 0) return null;

  let total = 0;
  for (const item of items) {
    const rawPrice = item?.price;
    const rawQuantity = item?.quantity;
    if (rawPrice === null || rawPrice === undefined || rawPrice === '') {
      return null;
    }

    const price = Number(rawPrice);
    const quantity =
      rawQuantity === null || rawQuantity === undefined || rawQuantity === ''
        ? 1
        : Number(rawQuantity);
    if (
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      return null;
    }

    total += price * quantity;
  }

  return total;
};

export const getOrderItems = order => {
  if (Array.isArray(order?.items)) return order.items;
  if (Array.isArray(order?.orderItems)) return order.orderItems;
  return [];
};

export const getOrderItemName = item =>
  item?.name ||
  item?.product?.name ||
  item?.menuItem?.name ||
  item?.dish?.name ||
  item?.item?.name ||
  'Food item';

export const getOrderItemTotal = item => {
  if (item?.totalPrice !== undefined && item?.totalPrice !== null) {
    return item.totalPrice;
  }
  const unitPrice = item?.unitPrice ?? item?.price;
  return unitPrice === undefined || unitPrice === null
    ? null
    : Number(unitPrice) * Number(item?.quantity || 1);
};

export const getOrderItemOptions = item => {
  const options = [];
  const variant = item?.variant;
  if (typeof variant === 'string' && variant.trim()) {
    options.push(variant.trim());
  } else if (variant && typeof variant === 'object') {
    const variantName = variant.name?.trim();
    const variantValue = variant.value?.trim();
    const label = [variantName, variantValue].filter(Boolean).join(': ');
    if (label) options.push(label);
  }
  if (Array.isArray(item?.addons)) {
    item.addons.forEach(addon => {
      if (addon?.name?.trim()) {
        const quantity = Number(addon.quantity);
        options.push(
          quantity > 1
            ? `${addon.name.trim()} x ${quantity}`
            : addon.name.trim(),
        );
      }
    });
  }
  return options.join(' · ');
};

export const getOrderItemKey = (item, index, prefix = 'order-item') => {
  const productId =
    typeof item?.product === 'object'
      ? item.product?._id || item.product?.id
      : item?.product;
  const id = item?._id || item?.id || productId;
  return id ? String(id) : `${prefix}-${index}`;
};

export const getOrderCardSummary = order => {
  const items = getOrderItems(order);
  const vendors = Array.isArray(order?.vendors) ? order.vendors : [];
  const firstVendor = vendors[0];
  const vendorId = firstVendor?.vendorId;
  const vendorName =
    firstVendor?.businessName ||
    (typeof vendorId === 'object' ? vendorId?.businessName : null) ||
    order?.vendor?.businessName ||
    items[0]?.vendorName ||
    (vendors.length > 1
      ? `${vendors.length} kitchens`
      : 'Kitchen details unavailable');
  const totalAmount =
    order?.totalAmount ??
    order?.pricing?.grandTotal ??
    order?.pricing?.total ??
    order?.grandTotal ??
    order?.amount;

  return {
    items,
    vendorName,
    primaryDishName: items[0]?.name || 'Order details',
    extraItemsCount: Math.max(items.length - 1, 0),
    itemsSummary: items.length
      ? items.map(item => `${item.quantity || 1}x ${item.name}`).join(' • ')
      : vendors.length
        ? 'Open details to view the ordered items.'
        : 'Item details are unavailable.',
    totalAmount,
  };
};
