export const formatMoney = amount =>
  `₹${Number(amount || 0).toFixed(2)}`;

export const normalizeTiffinOrder = order => {
  const createdAt = order?.createdAt ? new Date(order.createdAt) : null;
  const customerName =
    order?.customer?.name ||
    order?.deliveryAddress?.name ||
    order?.customer?.phone ||
    'Customer';
  const items = Array.isArray(order?.items) ? order.items : [];
  const itemSummary = items
    .map(item => `${item.quantity || 1} x ${item.name || 'Meal'}`)
    .join(' + ');
  const address = order?.deliveryAddress || {};

  return {
    ...order,
    id: String(order?._id || order?.id || ''),
    displayId: order?.orderNumber || String(order?._id || order?.id || ''),
    customerName,
    customerPhone: order?.customer?.phone || address.phone || '',
    itemsSummary: itemSummary || 'No item details',
    time: createdAt && !Number.isNaN(createdAt.getTime())
      ? createdAt.toLocaleString()
      : '',
    totalText: formatMoney(order?.pricing?.grandTotal),
    addressText: [
      address.addressLine,
      address.landmark,
      address.city,
      address.state,
      address.pincode,
    ]
      .filter(Boolean)
      .join(', '),
  };
};
